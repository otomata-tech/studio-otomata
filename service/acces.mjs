// Contrôle d'accès du studio : QUI peut appeler QUOI, décidé sur le pair TCP et, pour les
// humains, sur le jeton Cloudflare Access.
//
// Pourquoi le service vérifie lui-même : Access ne protège que ce qui passe par Access. Le
// 13/10/2026, l'API privée répondait 200 en appelant l'origine en direct (IP de la box, Host
// forcé). Le snippet Caddy `(cloudflare_seulement)` ferme l'accès hors des plages Cloudflare,
// mais un tiers qui passe par SA propre zone Cloudflare y arrive encore. Seul le jeton signé
// par NOTRE équipe Access, pour NOTRE application, prouve qu'Access a laissé passer.
import { createPublicKey, verify } from 'node:crypto';

/* ---------- l'application Access ----------
   Relevés le 13/10/2026, rien de secret (l'AUD figure en clair dans chaque redirection vers
   l'écran de connexion) :
   - AUD : champ `aud` de GET /accounts/{compte}/access/apps/ace77468-868b-470f-a231-0abe127d2bad
     (app « studio.otomata.tech »), lu avec un jeton éphémère « Access: Apps and Policies Read »
     révoqué aussitôt (procédure : /data/infra/docs/cloudflare.md § Tokens API). Recréer l'app
     change l'AUD : il faut alors le relever à nouveau, sinon tout humain est refusé.
   - Émetteur : le domaine d'équipe Zero Trust, celui vers lequel studio.otomata.tech redirige
     pour la connexion, et qui publie les clés sous /cdn-cgi/access/certs. */
export const EMETTEUR = 'https://otomata-tech.cloudflareaccess.com';
export const AUD = 'e3d0829ae44d02381799a790bf965d3469fabb31888ee8d318d18ceef55fa74e';
export const DOMAINE = 'otomata.tech';
const CERTS = `${EMETTEUR}/cdn-cgi/access/certs`;

/* ---------- les agents ----------
   Les adresses EXACTES d'où le connecteur oto `org:2:http:studio` appelle le service, en direct
   sur le réseau privé (http://172.16.16.3:8100). Relevée le 13/10/2026 sur otomata-0 pendant un
   appel `http_get(_instance="org:2:http:studio", path="/api/marques")` :
   - 172.16.16.5 : oto-platform (fr-par-2), qui porte le backend mcp.oto.cx — les deux couleurs
     du bleu/vert y tournent, même adresse (/data/infra/docs/serveurs.md).
   Pas tout 172.16.0.0/12 : la box y a aussi ses réseaux Docker (172.17–172.20), et d'autres
   machines partagent le réseau privé. Le backend change de box → relever la nouvelle adresse
   (le journal la montre : « [accès] … pair=<ip> → invalide : pair non autorisé »). */
const AGENTS = new Set(['172.16.16.5']);

const TOLERANCE_S = 60;              // décalage d'horloge admis sur exp / nbf
const RECHARGE_MIN_MS = 30_000;      // un kid inconnu ne fait pas marteler Cloudflare
const AGE_MAX_MS = 12 * 3600_000;    // les clés retirées par une rotation finissent par sortir
const DELAI_CERTS_MS = 5_000;
const TAILLE_MAX = 16_384;           // un jeton Access fait ~1 Ko ; au-delà, on ne décode pas

/* ---------- la règle ---------- */

/** Ce qu'exige une requête, d'après son pair TCP et son chemin :
 *  - 'libre' : passe sans jeton ;
 *  - 'jeton' : exige un jeton Access valide ;
 *  - 'refus' : n'a rien à faire ici.
 *  Le pair TCP et lui seul : un en-tête (X-Forwarded-For…) se forge, une connexion non. */
export function exigence(pair, chemin) {
  // La sonde du déploiement (update.sh appelle 127.0.0.1:8100/healthz) : ne dit rien.
  if (chemin === '/healthz') return 'libre';
  const ip = normalise(pair);
  // Loopback = Caddy, donc Cloudflare. /brand est en bypass Access : aucun jeton n'arrive.
  if (estLoopback(ip)) return chemin === '/brand' || chemin.startsWith('/brand/') ? 'libre' : 'jeton';
  // Les agents (connecteur oto org:2:http:studio), à leur adresse exacte. Toute autre adresse,
  // réseau privé compris, est un pair inconnu.
  if (AGENTS.has(ip)) return 'libre';
  return 'refus';
}

/** `::ffff:127.0.0.1` est l'écriture IPv6 d'une IPv4 (socket à double pile). */
const normalise = pair => String(pair || '').replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');

function octets(ip) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  return m && m.slice(1).map(Number).every(n => n <= 255) ? m.slice(1).map(Number) : null;
}
const estLoopback = ip => ip === '::1' || octets(ip)?.[0] === 127;
/** Le pair TCP est-il le loopback, donc Caddy ? Partagé avec prefixe.mjs : même règle. */
export const depuisLoopback = pair => estLoopback(normalise(pair));

/* ---------- le jeton ---------- */

/** Un vérificateur de jetons Access. `cles` rend un jeu de clés JWKS ({ keys: [...] }) ; il
 *  est injecté pour que les tests signent avec leur propre paire, sans toucher à la prod.
 *  `verifie(jeton)` ne lève jamais : { ok: true, email } ou { ok: false, raison }. */
export function verificateur({ emetteur, aud, domaine, cles,
  maintenant = Date.now, rechargeMinMs = RECHARGE_MIN_MS, ageMaxMs = AGE_MAX_MS, journal = console.error }) {
  let parKid = new Map();
  let chargeA = -Infinity;     // dernière tentative, réussie ou non
  let reussiA = -Infinity;     // dernier chargement réussi
  let enCours = null;          // un seul chargement à la fois

  async function charge() {
    chargeA = maintenant();
    try {
      const jwks = await cles();
      if (!Array.isArray(jwks?.keys)) throw new Error('réponse sans « keys »');
      const neuves = new Map();
      for (const jwk of jwks.keys) {
        if (jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || (jwk.alg && jwk.alg !== 'RS256')) continue;
        neuves.set(jwk.kid, createPublicKey({ key: jwk, format: 'jwk' }));
      }
      if (!neuves.size) throw new Error('aucune clé RS256');
      parKid = neuves;
      reussiA = maintenant();
    } catch (e) {
      // Pas d'ouverture : sans clés, tout jeton est refusé. On le dit, c'est une panne.
      journal(`[accès] clés Access injoignables (${e.message}) : jetons refusés`);
    }
  }

  async function cle(kid) {
    const perime = maintenant() - reussiA > ageMaxMs;
    if ((perime || !parKid.has(kid)) && maintenant() - chargeA >= rechargeMinMs) {
      enCours ??= charge().finally(() => { enCours = null; });
      await enCours;
    }
    // Clés périmées et rechargement impossible : on refuse plutôt que de faire confiance à
    // un jeu qu'une rotation a peut-être déjà retiré.
    if (maintenant() - reussiA > ageMaxMs) return null;
    return parKid.get(kid) ?? null;
  }

  async function verifie(jeton) {
    try {
      if (!jeton) return refus('jeton absent');
      if (jeton.length > TAILLE_MAX) return refus('jeton trop long');
      const parts = jeton.split('.');
      if (parts.length !== 3) return refus('jeton mal formé');
      const [h, p, s] = parts;
      const entete = json(h), corps = json(p);
      if (!entete || !corps) return refus('jeton illisible');
      // RS256 et rien d'autre : ni « none », ni HS256 signé avec la clé publique.
      if (entete.alg !== 'RS256') return refus(`algorithme refusé (${entete.alg})`);
      if (typeof entete.kid !== 'string') return refus('kid absent');
      const k = await cle(entete.kid);
      if (!k) return refus('clé inconnue ou indisponible');
      if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), k, Buffer.from(s, 'base64url')))
        return refus('signature invalide');

      const t = maintenant() / 1000;
      if (corps.iss !== emetteur) return refus('émetteur inattendu');
      const auds = Array.isArray(corps.aud) ? corps.aud : [corps.aud];
      if (!auds.includes(aud)) return refus('audience inattendue');
      if (typeof corps.exp !== 'number') return refus('exp absent');
      if (t > corps.exp + TOLERANCE_S) return refus('jeton expiré');
      if (corps.nbf !== undefined && (typeof corps.nbf !== 'number' || t < corps.nbf - TOLERANCE_S))
        return refus('jeton pas encore valide');
      const email = typeof corps.email === 'string' ? corps.email.toLowerCase() : '';
      if (!email.endsWith(`@${domaine}`)) return refus('compte hors domaine');
      return { ok: true, email };
    } catch (e) {
      return refus(`erreur de vérification (${e.message})`);
    }
  }

  return { verifie };
}

const refus = raison => ({ ok: false, raison });

function json(b64) {
  try {
    const v = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}

async function certsCloudflare() {
  const r = await fetch(CERTS, { signal: AbortSignal.timeout(DELAI_CERTS_MS) });
  if (!r.ok) throw new Error(`HTTP ${r.status} sur ${CERTS}`);
  return r.json();
}

/** Le vérificateur de la prod : l'application « studio.otomata.tech », clés de Cloudflare. */
export const jetonAccess = verificateur({ emetteur: EMETTEUR, aud: AUD, domaine: DOMAINE, cles: certsCloudflare });

/* ---------- l'assertion de l'ERP ----------
   Le circuit qui remplacera Access : Caddy sur admin.otomata.tech demande à l'ERP (forward_auth)
   si la personne connectée a droit au studio. Si oui, l'ERP rend un en-tête `X-Studio-Assertion`,
   un JWT EdDSA (Ed25519) à 60 s de vie, que Caddy recopie sur la requête. Le service vérifie la
   signature lui-même, pour la même raison qu'il vérifie le jeton Access : un en-tête qui n'est
   pas signé par l'ERP se forge.
   La clé publique de l'ERP arrive par l'environnement (`STUDIO_CLE_ERP`, PEM SPKI). Absente, ce
   mode est coupé et Access reste seul : c'est ce qui rend le changement inerte tant qu'infra ne
   l'a pas posée (le service se redéploie tout seul depuis main). */
export const EMETTEUR_ERP = 'admin.otomata.tech';
export const AUD_ERP = 'studio';
const VIE_MAX_ERP_S = 60;      // l'ERP signe pour 60 s : un exp plus lointain n'est pas de lui
const TAILLE_MAX_ERP = 4_096;  // une assertion fait ~400 o ; au-delà, on ne décode pas

/** La clé publique de l'ERP, lue dans l'environnement. `null` si la variable est absente : le
 *  mode ERP est alors coupé, c'est voulu. Présente mais illisible, ou pas une clé Ed25519 : on
 *  lève, le service ne démarre pas — une clé posée de travers ne doit pas passer pour « coupé ».
 *  Les `\n` littéraux sont admis : un EnvironmentFile de systemd tient sur une ligne. */
export function cleErpDepuisEnv(env = process.env) {
  const pem = env.STUDIO_CLE_ERP;
  if (pem === undefined || pem === '') return null;
  const cle = createPublicKey({ key: pem.replace(/\\n/g, '\n'), format: 'pem', type: 'spki' });
  if (cle.asymmetricKeyType !== 'ed25519')
    throw new Error(`STUDIO_CLE_ERP : clé ${cle.asymmetricKeyType}, Ed25519 attendue`);
  return cle;
}

/** Un vérificateur d'assertions de l'ERP pour la clé publique `cle` (KeyObject Ed25519).
 *  `verifie(assertion)` ne lève jamais : { ok: true, email, sub } ou { ok: false, raison }. */
export function verificateurErp({ cle, emetteur = EMETTEUR_ERP, aud = AUD_ERP, maintenant = Date.now }) {
  if (cle?.asymmetricKeyType !== 'ed25519') throw new Error('verificateurErp : clé Ed25519 attendue');

  function verifie(assertion) {
    try {
      if (!assertion) return refus('assertion absente');
      if (assertion.length > TAILLE_MAX_ERP) return refus('assertion trop longue');
      const parts = assertion.split('.');
      if (parts.length !== 3) return refus('assertion mal formée');
      const [h, p, s] = parts;
      const entete = json(h), corps = json(p);
      if (!entete || !corps) return refus('assertion illisible');
      // EdDSA et rien d'autre : ni « none », ni un HMAC qui prendrait la clé publique pour secret.
      if (entete.alg !== 'EdDSA') return refus(`algorithme refusé (${entete.alg})`);
      // Ed25519 : pas de condensé à nommer, d'où `null`.
      if (!verify(null, Buffer.from(`${h}.${p}`), cle, Buffer.from(s, 'base64url')))
        return refus('signature invalide');

      const t = maintenant() / 1000;
      if (corps.iss !== emetteur) return refus('émetteur inattendu');
      // Audience exacte, en chaîne : une assertion émise pour un autre service ne vaut rien ici.
      if (corps.aud !== aud) return refus('audience inattendue');
      if (typeof corps.exp !== 'number' || typeof corps.iat !== 'number') return refus('exp ou iat absent');
      if (corps.exp - corps.iat > VIE_MAX_ERP_S) return refus('durée de vie trop longue');
      if (t > corps.exp + TOLERANCE_S) return refus('assertion expirée');
      if (corps.iat > t + TOLERANCE_S) return refus('assertion datée du futur');
      if (typeof corps.sub !== 'string' || !corps.sub) return refus('sub absent');
      if (typeof corps.email !== 'string' || !corps.email) return refus('email absent');
      return { ok: true, email: corps.email.toLowerCase(), sub: corps.sub };
    } catch (e) {
      return refus(`erreur de vérification (${e.message})`);
    }
  }

  return { verifie };
}

/** Le vérificateur de la prod : `null` tant que `STUDIO_CLE_ERP` n'est pas posée. */
const cleErp = cleErpDepuisEnv();
export const assertionErp = cleErp ? verificateurErp({ cle: cleErp }) : null;

/* ---------- l'humain derrière Caddy ---------- */

/** Ce qui prouve qu'un humain arrivé par Caddy a le droit d'entrer : l'assertion de l'ERP si
 *  elle est présente ET que le mode ERP est actif, sinon le jeton Access. Une seule preuve
 *  décide, celle du circuit d'où vient la requête : admin.otomata.tech pose l'assertion,
 *  studio.otomata.tech (Access) ne la pose pas. Mode ERP coupé : l'en-tête est ignoré, et
 *  sans jeton Access la requête est refusée comme aujourd'hui. */
export async function verifieHumain(entetes, { access = jetonAccess, erp = assertionErp } = {}) {
  const assertion = entetes['x-studio-assertion'];
  if (erp && assertion !== undefined) return erp.verifie(assertion);
  return access.verifie(entetes['cf-access-jwt-assertion']);
}
