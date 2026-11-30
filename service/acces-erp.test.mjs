// Tests de l'assertion de l'ERP et du préfixe /studio : `node --test 'service/*.test.mjs'`.
// Une paire Ed25519 fabriquée ici joue l'ERP ; aucune clé de la prod n'est lue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { verificateurErp, cleErpDepuisEnv, EMETTEUR_ERP, AUD_ERP } from './acces.mjs';
import { prefixe, page, PREFIXES, BALISE } from './prefixe.mjs';

const paire = () => generateKeyPairSync('ed25519');
const { privateKey, publicKey } = paire();
const pem = publicKey.export({ format: 'pem', type: 'spki' });

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const maintenant = () => Math.floor(Date.now() / 1000);

/** Une assertion comme l'ERP la signe : EdDSA, 60 s de vie. */
function assertion(corps = {}, { entete = {}, cle = privateKey } = {}) {
  const t = maintenant();
  const h = b64({ alg: 'EdDSA', typ: 'JWT', ...entete });
  const p = b64({ iss: EMETTEUR_ERP, aud: AUD_ERP, sub: 'utilisateur-1', email: 'Quelqu.un@otomata.tech',
    iat: t, exp: t + 60, ...corps });
  return `${h}.${p}.${sign(null, Buffer.from(`${h}.${p}`), cle).toString('base64url')}`;
}

const erp = verificateurErp({ cle: publicKey });

test('assertion valide : acceptée, email et sub rendus', () => {
  assert.deepEqual(erp.verifie(assertion()), { ok: true, email: 'quelqu.un@otomata.tech', sub: 'utilisateur-1' });
});

test('assertions refusées, chacune pour sa raison', () => {
  const t = maintenant();
  const [, p] = assertion().split('.');
  const cas = {
    'assertion absente': undefined,
    'assertion mal formée': 'abc.def',
    'assertion illisible': 'pas.du.json',
    'assertion trop longue': 'a'.repeat(5000),
    'algorithme refusé (none)': `${b64({ alg: 'none' })}.${p}.`,
    'algorithme refusé (HS256)': assertion({}, { entete: { alg: 'HS256' } }),
    'algorithme refusé (RS256)': assertion({}, { entete: { alg: 'RS256' } }),
    'signature invalide': assertion({}, { cle: paire().privateKey }),
    'assertion expirée': assertion({ iat: t - 200, exp: t - 140 }),
    'audience inattendue': assertion({ aud: 'autre-service' }),
    'émetteur inattendu': assertion({ iss: 'ailleurs.example' }),
    'exp ou iat absent': assertion({ iat: undefined }),
    'durée de vie trop longue': assertion({ exp: t + 3600 }),
    'assertion datée du futur': assertion({ iat: t + 600, exp: t + 660 }),
    'sub absent': assertion({ sub: undefined }),
    'email absent': assertion({ email: '' }),
  };
  for (const [raison, a] of Object.entries(cas))
    assert.deepEqual(erp.verifie(a), { ok: false, raison }, raison);
  // aud en tableau : exacte veut dire exacte.
  assert.equal(erp.verifie(assertion({ aud: [AUD_ERP] })).raison, 'audience inattendue');
});

test('signature : corps altéré refusé', () => {
  const [h, , s] = assertion().split('.');
  const faux = b64({ iss: EMETTEUR_ERP, aud: AUD_ERP, sub: 'x', email: 'x@otomata.tech', iat: maintenant(), exp: maintenant() + 60 });
  assert.equal(erp.verifie(`${h}.${faux}.${s}`).raison, 'signature invalide');
});

test('tolérance d\'horloge : 30 s après exp passent, 2 min non', () => {
  const t = maintenant();
  assert.equal(erp.verifie(assertion({ iat: t - 90, exp: t - 30 })).ok, true);
  assert.equal(erp.verifie(assertion({ iat: t - 180, exp: t - 120 })).ok, false);
});

test('clé de l\'environnement : obligatoire, Ed25519 exigée', () => {
  assert.throws(() => cleErpDepuisEnv({}), /STUDIO_CLE_ERP absente/);
  assert.throws(() => cleErpDepuisEnv({ STUDIO_CLE_ERP: '' }), /STUDIO_CLE_ERP absente/);
  assert.equal(cleErpDepuisEnv({ STUDIO_CLE_ERP: pem }).asymmetricKeyType, 'ed25519');
  // Un EnvironmentFile tient sur une ligne : les \n littéraux sont admis.
  assert.equal(cleErpDepuisEnv({ STUDIO_CLE_ERP: pem.replace(/\n/g, '\\n') }).asymmetricKeyType, 'ed25519');
  assert.throws(() => cleErpDepuisEnv({ STUDIO_CLE_ERP: 'pas une clé' }), /STUDIO_CLE_ERP illisible/);
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ format: 'pem', type: 'spki' });
  assert.throws(() => cleErpDepuisEnv({ STUDIO_CLE_ERP: rsa }), /Ed25519 attendue/);
});

test('préfixe : absent = racine, /studio admis depuis le loopback seulement', () => {
  assert.equal(prefixe('127.0.0.1', undefined), '');
  assert.equal(prefixe('172.16.16.5', undefined), '');
  assert.equal(prefixe('127.0.0.1', '/studio'), '/studio');
  assert.equal(prefixe('::ffff:127.0.0.1', '/studio'), '/studio');
  assert.equal(PREFIXES.get('/studio'), 'https://admin.otomata.tech/studio');
  for (const [pair, valeur] of [['172.16.16.5', '/studio'], ['51.15.225.121', '/studio'],
    ['127.0.0.1', '/autre'], ['127.0.0.1', '/studio/'], ['127.0.0.1', ''], ['127.0.0.1', '"><script>']])
    assert.throws(() => prefixe(pair, valeur), e => e.status === 400, `${pair} ${valeur}`);
});

test('page : sans préfixe inchangée, avec préfixe balise remplie et chemins en dur préfixés', () => {
  const html = `<!doctype html><head>${BALISE}<link rel="icon" href="/favicon.svg">` +
    `<link href="//fonts.example/x.css"><a href="/">a</a><img src="/kit/x.png"><a href="https://x/y">b</a>`;
  assert.equal(page(html, ''), html);
  assert.equal(page(html, '/studio'),
    `<!doctype html><head><meta name="studio-prefixe" content="/studio"><link rel="icon" href="/studio/favicon.svg">` +
    `<link href="//fonts.example/x.css"><a href="/studio/">a</a><img src="/studio/kit/x.png"><a href="https://x/y">b</a>`);
  assert.throws(() => page('<html>sans balise</html>', ''), /sans balise/);
});
