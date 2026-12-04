// Tests des en-têtes de sécurité (README § « Même origine que l'admin ») : `node --test 'service/*.test.mjs'`.
// Les familles de routes sont vérifiées sur le VRAI serveur, lancé sur un port libre avec la clé
// publique d'une paire Ed25519 fabriquée ici (comme acces-erp.test.mjs) : aucune clé de la prod,
// aucun rendu Chrome (les routes testées n'en déclenchent pas).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import http from 'node:http';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cspPage, empreintesScripts, CSP_CONTENU, CSP_APERCU } from './entetes.mjs';
import * as uploads from './uploads.mjs';
import { EMETTEUR_ERP, AUD_ERP } from './acces.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));
const WORK = join(DIR, '..', 'out', 'service');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(32)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(32)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), randomBytes(16)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(document.domain)</script></svg>');
const HTML = Buffer.from('<!doctype html><script>fetch("/api/moi")</script>');

/* ---------- les politiques ---------- */

test('politique de contenu : sandbox sans allow-same-origin, rien ne se charge', () => {
  assert.match(CSP_CONTENU, /(^|; )sandbox(;|$)/);
  assert.doesNotMatch(CSP_CONTENU, /allow-/);
  assert.match(CSP_CONTENU, /default-src 'none'/);
});

test('politique d\'aperçu : scripts admis, jamais l\'origine ni le réseau', () => {
  assert.match(CSP_APERCU, /(^|; )sandbox allow-scripts(;|$)/);
  assert.doesNotMatch(CSP_APERCU, /allow-same-origin|allow-top-navigation|allow-popups|allow-forms/);
  assert.match(CSP_APERCU, /default-src 'none'/);
  assert.doesNotMatch(CSP_APERCU, /connect-src/, 'connect-src retombe sur default-src : none');
});

test('politique de page : empreinte des seuls scripts en ligne, ni unsafe-eval ni unsafe-inline en script', () => {
  const code = 'console.log(1)';
  const html = `<script type="module">${code}</script><script src="/x.js"></script><p>`;
  const attendu = `'sha256-${createHash('sha256').update(code).digest('base64')}'`;
  assert.deepEqual(empreintesScripts(html), [attendu]);
  const csp = cspPage(html);
  assert.match(csp, new RegExp(`script-src ${attendu.replace(/[+/]/g, '\\$&')};`));
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'self'/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.doesNotMatch(csp.match(/script-src [^;]*/)[0], /unsafe-inline|'self'/);
  assert.match(cspPage('<p>sans script</p>'), /script-src 'none'/);
});

/* ---------- les dépôts : le type vient du contenu ---------- */

test('dépôt : le type est lu dans le contenu, sur liste blanche', () => {
  assert.equal(uploads.typeReel(PNG), '.png');
  assert.equal(uploads.typeReel(JPG), '.jpg');
  assert.equal(uploads.typeReel(WEBP), '.webp');
  for (const b of [SVG, HTML, Buffer.from('%PDF-1.7 et la suite'), Buffer.alloc(3)])
    assert.equal(uploads.typeReel(b), null);
});

test('dépôt : SVG et HTML refusés, quel que soit le type annoncé', () => {
  for (const [buf, type] of [[SVG, 'image/svg+xml'], [SVG, 'image/png'], [HTML, 'image/jpeg'], [HTML, 'text/html'],
    [PNG, 'image/svg+xml'], [PNG, undefined]])
    assert.throws(() => uploads.depose(buf, type), e => e.status === 415, `${type}`);
});

test('dépôt : l\'extension suit le contenu, pas l\'annonce', () => {
  const { id } = uploads.depose(JPG, 'image/png');
  try { assert.match(id, /^[0-9a-f]{16}\.jpg$/); }
  finally { rmSync(uploads.chemin(id), { force: true }); }
});

/* ---------- le vrai serveur, famille de routes par famille ---------- */

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function assertion() {
  const t = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'EdDSA', typ: 'JWT' });
  const p = b64({ iss: EMETTEUR_ERP, aud: AUD_ERP, sub: 'test', email: 'test@example.org', iat: t, exp: t + 60 });
  return `${h}.${p}.${sign(null, Buffer.from(`${h}.${p}`), privateKey).toString('base64url')}`;
}

let serveur, base;
const depots = [];
const travail = `test-entetes-${randomBytes(4).toString('hex')}`;

const portLibre = () => new Promise((ok, ko) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
  s.on('error', ko);
});

before(async () => {
  const port = await portLibre();
  base = `http://127.0.0.1:${port}`;
  serveur = spawn(process.execPath, [join(DIR, 'server.mjs')], {
    env: { ...process.env, STUDIO_PORT: String(port), STUDIO_HOST: '127.0.0.1',
      STUDIO_CLE_ERP: publicKey.export({ format: 'pem', type: 'spki' }), STUDIO_CHROME: '/nonexistent' },
    stdio: ['ignore', 'ignore', 'pipe'] });
  await new Promise((ok, ko) => {
    let journal = '';
    serveur.stderr.on('data', c => { journal += c; if (journal.includes('prêt')) ok(); });
    serveur.on('exit', code => ko(new Error(`serveur arrêté (${code}) : ${journal}`)));
  });
  // Un travail factice : un produit publiable, et la page du gabarit que le moteur écrit en route.
  mkdirSync(join(WORK, travail), { recursive: true });
  writeFileSync(join(WORK, travail, 'visuel.png'), PNG);
  writeFileSync(join(WORK, travail, 'page.html'), HTML);
});

after(() => {
  serveur?.kill();
  rmSync(join(WORK, travail), { recursive: true, force: true });
  for (const id of depots) rmSync(uploads.chemin(id), { force: true });
});

const appel = (chemin, opts = {}) => fetch(base + chemin,
  { ...opts, headers: { 'X-Studio-Assertion': assertion(), ...opts.headers } });

/** Une requête reçue sous un autre domaine : fetch ne laisse pas poser Host, http.get si. */
const surHote = (chemin, hote) => new Promise((ok, ko) => {
  http.get(base + chemin, { headers: { Host: hote } }, res => {
    const morceaux = [];
    res.on('data', c => morceaux.push(c));
    res.on('end', () => ok(new Response(res.statusCode === 301 ? null : Buffer.concat(morceaux), {
      status: res.statusCode, headers: Object.entries(res.headers).map(([k, v]) => [k, String(v)]) })));
  }).on('error', ko);
});

function contenu(r, quoi) {
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff', quoi);
  assert.equal(r.headers.get('content-security-policy'), CSP_CONTENU, quoi);
}

async function pageIhm(r, quoi) {
  assert.equal(r.status, 200, quoi);
  assert.match(r.headers.get('content-type'), /^text\/html/, quoi);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff', quoi);
  const html = await r.text();
  assert.equal(r.headers.get('content-security-policy'), cspPage(html), quoi);
  assert.ok(empreintesScripts(html).length, `${quoi} : ses scripts sont admis par empreinte`);
}

test('pages de l\'IHM : CSP de page, empreintes de l\'HTML servi, préfixe compris', async () => {
  for (const chemin of ['/', '/r/2026-01-01-x-abcdef', '/kit', '/kit/cowork', '/brand'])
    await pageIhm(await appel(chemin), chemin);
  // La charte du Cowork, sur son domaine (Host posé par Caddy), publique comme tout /brand.
  await pageIhm(await surHote('/brand', 'mata.work'), 'mata.work/brand');
  // Sous /studio, l'HTML change (préfixe) : les empreintes suivent.
  await pageIhm(await appel('/', { headers: { 'X-Forwarded-Prefix': '/studio' } }), '/ sous /studio');
  // /brand est public : sans assertion, même politique.
  await pageIhm(await fetch(base + '/brand'), '/brand sans connexion');
});

test('charte du Cowork : une seule adresse, mata.work/brand', async () => {
  const r = await surHote('/brand/api', 'mata.work');
  assert.equal(r.status, 200);
  const b = await r.json();
  assert.equal(b.marque.id, 'cowork');
  assert.equal((await surHote(b.logos[0].svg.split('?')[0], 'mata.work')).status, 200, 'logo SVG');
  // Ailleurs, l'ancienne adresse redirige, chemin et requête gardés.
  for (const hote of ['otomata.tech', 'admin.otomata.tech']) {
    const vieux = await surHote('/brand/cowork/logo/mark.svg?v=1', hote);
    assert.equal(vieux.status, 301, hote);
    assert.equal(vieux.headers.get('location'), 'https://mata.work/brand/logo/mark.svg?v=1', hote);
  }
  // L'ancien domaine du site renvoie vers le nouveau, chemin et requête gardés.
  const ancien = await surHote('/brand/api?x=1', 'cowork.otomata.tech');
  assert.equal(ancien.status, 301);
  assert.equal(ancien.headers.get('location'), 'https://mata.work/brand/api?x=1');
  // La charte d'Otomata ne bouge pas.
  const oto = await surHote('/brand/api', 'otomata.tech');
  assert.equal((await oto.json()).marque.id, 'otomata');
});

test('API, erreurs, favicon : politique de contenu', async () => {
  for (const chemin of ['/api/templates', '/openapi.json', '/api/renders', '/route-inconnue', '/favicon.svg']) {
    const r = await appel(chemin); await r.arrayBuffer();
    contenu(r, chemin);
  }
  const r = await fetch(base + '/api/templates');   // refusé (pas de preuve) : fermé aussi
  assert.equal(r.status, 403); contenu(r, '403');
  // L'ancien jeton de Cloudflare Access n'ouvre plus rien : seule l'assertion de l'ERP compte.
  const access = await fetch(base + '/api/templates', { headers: { 'Cf-Access-Jwt-Assertion': 'a.b.c' } });
  await access.arrayBuffer();
  assert.equal(access.status, 403);
});

test('aperçu de gabarit : sandbox allow-scripts, et l\'iframe de l\'IHM sans allow-same-origin', async () => {
  const { templates } = await (await appel('/api/templates')).json();
  const t = templates.find(x => x.id === 'carte-cas-usage') || templates[0];
  const { example } = await (await appel(`/api/templates/${t.id}`)).json();
  const { url } = await (await appel('/api/previews', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ template: t.id, data: example }) })).json();
  const r = await appel(url); await r.text();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-security-policy'), CSP_APERCU);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  const index = await (await appel('/')).text();
  assert.match(index, /<iframe id="view"[^>]*\ssandbox="allow-scripts"[^>]*>/);
});

test('dépôts : type fixé par le serveur, sandbox, nosniff, pièce jointe ; SVG et HTML refusés', async () => {
  const depot = (buf, type) => appel('/api/uploads', { method: 'POST', headers: { 'Content-Type': type }, body: buf });
  const ok = await depot(PNG, 'image/png');
  const { id, url } = await ok.json();
  depots.push(id);
  const r = await appel(url); await r.arrayBuffer();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal(r.headers.get('content-disposition'), 'attachment');
  contenu(r, url);
  for (const [buf, type] of [[SVG, 'image/svg+xml'], [SVG, 'image/png'], [HTML, 'image/jpeg']]) {
    const k = await depot(buf, type); await k.arrayBuffer();
    assert.equal(k.status, 415, `${type}`);
  }
  // Aucune route ne sert un dépôt sous une autre extension que la liste.
  const svg = await appel(`/uploads/${'0'.repeat(16)}.svg`); await svg.arrayBuffer();
  assert.equal(svg.status, 404);
});

test('fichiers rendus : image servie sous sandbox, page du gabarit et job.json jamais', async () => {
  const r = await appel(`/files/${travail}/visuel.png`); await r.arrayBuffer();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  contenu(r, 'visuel.png');
  for (const nom of ['page.html', 'job.json', 'visuel.svg']) {
    const k = await appel(`/files/${travail}/${nom}`); await k.arrayBuffer();
    assert.equal(k.status, 404, nom);
  }
});

test('logos SVG de la charte (public) et du kit : sandbox, nosniff, pièce jointe', async () => {
  const { logos } = await (await fetch(base + '/brand/api')).json();
  const svg = logos[0].svg.split('?')[0];
  for (const [chemin, opts] of [[svg, {}], [svg.replace(/^\/brand/, '/kit'), null]]) {
    const r = opts ? await fetch(base + chemin) : await appel(chemin); await r.arrayBuffer();
    assert.equal(r.status, 200, chemin);
    assert.equal(r.headers.get('content-type'), 'image/svg+xml', chemin);
    assert.equal(r.headers.get('content-disposition'), 'attachment', chemin);
    contenu(r, chemin);
  }
});
