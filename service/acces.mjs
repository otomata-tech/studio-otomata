// Contrôle d'accès du studio : QUI peut appeler QUOI, décidé sur le pair TCP et, pour les
// humains, sur l'assertion signée de l'ERP.
//
// Pourquoi le service vérifie lui-même : Caddy ne protège que ce qui passe par Caddy. Le
// 13/10/2026, l'API privée répondait 200 en appelant l'origine en direct (IP de la box, Host
// forcé). Seule une preuve signée par l'ERP, pour ce service, dit que la personne a été admise.
// (Jusqu'au 30/11/2026, cette preuve était le jeton de Cloudflare Access ; depuis, la connexion
// de l'ERP.)
import { createPublicKey, verify } from 'node:crypto';

/* ---------- les agents ----------
   Les adresses EXACTES d'où le connecteur oto `org:2:http:studio` appelle le service, en direct
   sur le réseau privé (http://172.16.16.3:8100). Relevée le 13/10/2026 sur otomata-0 pendant un
   appel `http_get(_instance="org:2:http:studio", path="/api/marques")` :
   - 172.16.16.5 : oto-platform (fr-par-2), qui porte le backend mcp.oto.cx — les deux couleurs
     du bleu/vert y tournent, même adresse (/data/infra/docs/serveurs.md).
   Pas tout 172.16.0.0/12 : la box y a aussi ses réseaux Docker (172.17–172.20), et d'autres
   machines partagent le réseau privé. Le backend change de box → relever la nouvelle adresse
   (le journal la montre : « [accès] … pair=<ip> → refusé : pair non autorisé »). */
const AGENTS = new Set(['172.16.16.5']);

/* ---------- la règle ---------- */

/** Ce qu'exige une requête, d'après son pair TCP et son chemin :
 *  - 'libre' : passe sans preuve ;
 *  - 'assertion' : exige une assertion de l'ERP valide ;
 *  - 'refus' : n'a rien à faire ici.
 *  Le pair TCP et lui seul : un en-tête (X-Forwarded-For…) se forge, une connexion non. */
export function exigence(pair, chemin) {
  // La sonde du déploiement (update.sh appelle 127.0.0.1:8100/healthz) : ne dit rien.
  if (chemin === '/healthz') return 'libre';
  const ip = normalise(pair);
  // Loopback = Caddy. /brand est la charte publique, servie en direct par studio.otomata.tech :
  // aucune assertion n'arrive. Tout le reste passe par admin.otomata.tech/studio et l'ERP.
  if (estLoopback(ip)) return chemin === '/brand' || chemin.startsWith('/brand/') ? 'libre' : 'assertion';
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

/* ---------- l'assertion de l'ERP ----------
   Caddy sur admin.otomata.tech demande à l'ERP (forward_auth) si la personne connectée a droit
   au studio. Si oui, l'ERP rend un en-tête `X-Studio-Assertion`, un JWT EdDSA (Ed25519) à 60 s
   de vie, que Caddy recopie sur la requête. Le service vérifie la signature lui-même : un
   en-tête qui n'est pas signé par l'ERP se forge.
   La clé publique de l'ERP arrive par l'environnement (`STUDIO_CLE_ERP`, PEM SPKI). Elle est
   obligatoire : sans elle, aucun humain ne peut entrer, et le service refuse de démarrer. */
export const EMETTEUR_ERP = 'admin.otomata.tech';
export const AUD_ERP = 'studio';
const TOLERANCE_S = 60;        // décalage d'horloge admis sur exp / iat
const VIE_MAX_ERP_S = 60;      // l'ERP signe pour 60 s : un exp plus lointain n'est pas de lui
const TAILLE_MAX_ERP = 4_096;  // une assertion fait ~400 o ; au-delà, on ne décode pas

/** La clé publique de l'ERP, lue dans l'environnement. Absente, illisible ou pas une clé
 *  Ed25519 : on lève, et le service ne démarre pas.
 *  Les `\n` littéraux sont admis : un EnvironmentFile de systemd tient sur une ligne. */
export function cleErpDepuisEnv(env = process.env) {
  const pem = env.STUDIO_CLE_ERP;
  if (pem === undefined || pem === '')
    throw new Error('STUDIO_CLE_ERP absente : la clé publique de l\'ERP (PEM SPKI, Ed25519) est obligatoire');
  let cle;
  try {
    cle = createPublicKey({ key: pem.replace(/\\n/g, '\n'), format: 'pem', type: 'spki' });
  } catch (e) {
    throw new Error(`STUDIO_CLE_ERP illisible (${e.message}) : PEM SPKI Ed25519 attendu`);
  }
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

const refus = raison => ({ ok: false, raison });

function json(b64) {
  try {
    const v = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}
