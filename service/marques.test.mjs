// Tests de l'aiguillage des chartes par domaine : `node --test 'service/*.test.mjs'`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiguille, adresseCharte, get, liste } from './marques.mjs';
import { etat } from './brand.mjs';

test('aiguille : la charte du Cowork vit sur mata.work/brand, et seulement là', () => {
  const cas = [
    ['mata.work', '/brand', { chemin: '/brand/cowork' }],
    ['mata.work', '/brand/api', { chemin: '/brand/cowork/api' }],
    ['mata.work', '/brand/logo/mark-256.png', { chemin: '/brand/cowork/logo/mark-256.png' }],
    ['mata.work', '/brandx', { chemin: '/brandx' }],
    ['otomata.tech', '/brand', { chemin: '/brand' }],
    ['otomata.tech', '/brand/logo/mark-256.png', { chemin: '/brand/logo/mark-256.png' }],
    ['otomata.tech', '/brand/cowork', { redirection: 'https://mata.work/brand' }],
    ['otomata.tech', '/brand/cowork/logo/mark.svg', { redirection: 'https://mata.work/brand/logo/mark.svg' }],
    ['admin.otomata.tech', '/brand/cowork/api', { redirection: 'https://mata.work/brand/api' }],
    ['otomata.tech', '/brand/coworking', { chemin: '/brand/coworking' }],
    ['admin.otomata.tech', '/kit/cowork', { chemin: '/kit/cowork' }],
    [undefined, '/brand/cowork', { redirection: 'https://mata.work/brand' }],
    // L'ancien domaine du site (jusqu'au 04/12/2026) : sa charte redirige, chemin gardé.
    ['cowork.otomata.tech', '/brand', { redirection: 'https://mata.work/brand' }],
    ['cowork.otomata.tech', '/brand/logo/mark.svg', { redirection: 'https://mata.work/brand/logo/mark.svg' }],
    ['cowork.otomata.tech', '/brandx', { chemin: '/brandx' }],
  ];
  for (const [hote, p, attendu] of cas) assert.deepEqual(aiguille(hote, p), attendu, `${hote} ${p}`);
});

test('charte du Cowork : URL relatives à mata.work/brand, sans passage vers Otomata', () => {
  const b = etat(get('cowork'));
  assert.deepEqual(b.marques, []);
  for (const l of b.logos) {
    assert.match(l.svg, /^\/brand\/logo\//);
    for (const p of l.png) assert.match(p.url, /^\/brand\/logo\//);
  }
  assert.equal(adresseCharte(get('cowork')), 'https://mata.work/brand');
  assert.equal(liste().find(m => m.id === 'cowork').charte, 'https://mata.work/brand');
  assert.equal(etat(get('otomata')).marques.find(m => m.id === 'cowork').charte, 'https://mata.work/brand');
});

test('kit du Cowork : chaque visuel passe les contrôles de son gabarit', () => {
  const { kit } = get('cowork');
  for (const f of Object.keys(kit.visuels)) assert.match(kit.html(f), /<svg/, f);
});
