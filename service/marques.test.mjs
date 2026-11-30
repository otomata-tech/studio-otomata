// Tests de l'aiguillage des chartes par domaine : `node --test 'service/*.test.mjs'`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiguille, adresseCharte, get, liste } from './marques.mjs';
import { etat } from './brand.mjs';

test('aiguille : la charte du Cowork vit sur cowork.otomata.tech/brand, et seulement là', () => {
  const cas = [
    ['cowork.otomata.tech', '/brand', { chemin: '/brand/cowork' }],
    ['cowork.otomata.tech', '/brand/api', { chemin: '/brand/cowork/api' }],
    ['cowork.otomata.tech', '/brand/logo/mark-256.png', { chemin: '/brand/cowork/logo/mark-256.png' }],
    ['cowork.otomata.tech', '/brandx', { chemin: '/brandx' }],
    ['otomata.tech', '/brand', { chemin: '/brand' }],
    ['otomata.tech', '/brand/logo/mark-256.png', { chemin: '/brand/logo/mark-256.png' }],
    ['otomata.tech', '/brand/cowork', { redirection: 'https://cowork.otomata.tech/brand' }],
    ['otomata.tech', '/brand/cowork/logo/mark.svg', { redirection: 'https://cowork.otomata.tech/brand/logo/mark.svg' }],
    ['admin.otomata.tech', '/brand/cowork/api', { redirection: 'https://cowork.otomata.tech/brand/api' }],
    ['otomata.tech', '/brand/coworking', { chemin: '/brand/coworking' }],
    ['admin.otomata.tech', '/kit/cowork', { chemin: '/kit/cowork' }],
    [undefined, '/brand/cowork', { redirection: 'https://cowork.otomata.tech/brand' }],
  ];
  for (const [hote, p, attendu] of cas) assert.deepEqual(aiguille(hote, p), attendu, `${hote} ${p}`);
});

test('charte du Cowork : URL relatives à cowork.otomata.tech/brand, sans passage vers Otomata', () => {
  const b = etat(get('cowork'));
  assert.deepEqual(b.marques, []);
  for (const l of b.logos) {
    assert.match(l.svg, /^\/brand\/logo\//);
    for (const p of l.png) assert.match(p.url, /^\/brand\/logo\//);
  }
  assert.equal(adresseCharte(get('cowork')), 'https://cowork.otomata.tech/brand');
  assert.equal(liste().find(m => m.id === 'cowork').charte, 'https://cowork.otomata.tech/brand');
  assert.equal(etat(get('otomata')).marques.find(m => m.id === 'cowork').charte, 'https://cowork.otomata.tech/brand');
});
