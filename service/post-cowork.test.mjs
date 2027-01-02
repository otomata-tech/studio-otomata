// Tests du gabarit `post-cowork` et du format `bandeau` du dessin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { get, validate } from './templates.mjs';
import { affiche } from './marques/cowork-affiche.mjs';

const t = get('post-cowork');
const refuse = (ecart, motif) => assert.throws(() => validate(t, { ...t.example, ...ecart }), motif);

test('post-cowork : l’exemple passe, et la page porte ses textes', () => {
  validate(t, t.example);
  assert.match(t.build(t.example), /nous rejoindre/);
});

test('post-cowork : trop ou pas assez de lignes, et le bleu hors du soleil, sont refusés', () => {
  refuse({ titre: 'a\nb\nc\nd' }, /titre : de 1 à 3/);
  refuse({ titre: ' \n ' }, /titre : de 1 à 3/);
  refuse({ liste: 'seule' }, /liste : de 2 à 5/);
  refuse({ pied: 'a\nb\nc' }, /pied : de 1 à 2/);
  refuse({ couleur: 'mer' }, /seulement avec le dessin « soleil »/);
});

test('post-cowork : une saisie ne peut pas refermer le script de la page', () => {
  assert.ok(!t.build({ ...t.example, titre: '</script><b>x' }).includes('</script><b>x'));
});

test('bandeau : le dessin sans texte, et un titre y est refusé', () => {
  assert.ok(!affiche({ format: 'bandeau', motif: 'soleil', ton: 'mer' }).includes('<text'));
  assert.throws(() => affiche({ format: 'bandeau', motif: 'soleil', ton: 'mer', titre: ['x'] }), /aucun texte/);
  assert.throws(() => affiche({ format: 'carre', motif: 'soleil', ton: 'mer' }), /il faut un titre/);
});
