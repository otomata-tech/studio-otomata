// Tests de la règle d'accès et du démarrage : `node --test 'service/*.test.mjs'`.
// Le vrai serveur n'est lancé que pour vérifier qu'il refuse de démarrer sans clé : il s'arrête
// avant d'ouvrir un port ou d'écrire sur le disque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exigence } from './acces.mjs';

const DIR = dirname(fileURLToPath(import.meta.url));

test('règle : pair TCP × chemin', () => {
  const cas = [
    ['127.0.0.1', '/brand', 'libre'], ['127.0.0.1', '/brand/api', 'libre'],
    ['127.0.0.1', '/brand/logo/mark-256.png', 'libre'], ['::ffff:127.0.0.1', '/brand', 'libre'],
    ['127.0.0.1', '/brandx', 'assertion'], ['127.0.0.1', '/', 'assertion'], ['127.0.0.1', '/kit', 'assertion'],
    ['127.0.0.1', '/api/renders', 'assertion'], ['::1', '/openapi.json', 'assertion'],
    ['127.0.0.1', '/files/x/y.png', 'assertion'], ['127.0.0.1', '/r/abc', 'assertion'],
    ['172.16.16.5', '/api/renders', 'libre'], ['::ffff:172.16.16.5', '/', 'libre'],
    ['172.16.16.3', '/api/renders', 'refus'], ['172.16.16.11', '/kit', 'refus'],
    ['172.17.0.2', '/api/renders', 'refus'], ['172.19.0.5', '/', 'refus'], ['172.16.16.50', '/', 'refus'],
    ['172.32.0.1', '/api/renders', 'refus'], ['172.15.0.1', '/', 'refus'], ['10.0.0.1', '/', 'refus'],
    ['51.15.225.121', '/brand', 'refus'], ['162.158.1.1', '/api/renders', 'refus'], [undefined, '/', 'refus'],
    ['51.15.225.121', '/healthz', 'libre'], ['127.0.0.1', '/healthz', 'libre'],
  ];
  for (const [pair, chemin, attendu] of cas) assert.equal(exigence(pair, chemin), attendu, `${pair} ${chemin}`);
});

test('démarrage : sans STUDIO_CLE_ERP, ou avec une clé illisible, le service refuse de démarrer', () => {
  const { STUDIO_CLE_ERP, ...env } = process.env;
  for (const [cas, cle, attendu] of [
    ['absente', undefined, /\[accès\] démarrage refusé : STUDIO_CLE_ERP absente/],
    ['vide', '', /STUDIO_CLE_ERP absente/],
    ['illisible', 'pas une clé', /STUDIO_CLE_ERP illisible/],
  ]) {
    const r = spawnSync(process.execPath, [join(DIR, 'server.mjs')], {
      env: { ...env, STUDIO_PORT: '0', STUDIO_HOST: '127.0.0.1', ...(cle === undefined ? {} : { STUDIO_CLE_ERP: cle }) },
      encoding: 'utf8', timeout: 20_000 });
    assert.equal(r.status, 1, `${cas} : code de sortie (${r.stderr})`);
    assert.match(r.stderr, attendu, cas);
    assert.doesNotMatch(r.stderr, /prêt/, `${cas} : n'écoute pas`);
  }
});
