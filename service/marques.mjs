// Les marques du studio. Une marque porte ses logos, sa charte (palette, typo, ce qui lui est propre)
// et son kit de visuels fixes ; les moteurs des pages /kit et /brand (kit.mjs, brand.mjs) et leurs
// routes sont communs.
//
// Adresses : la marque par défaut, Otomata, garde les siennes (/kit, /brand, /api/kit, /brand/api) ;
// une autre marque les prend sous son identifiant (/kit/cowork, /brand/cowork, /api/kit/cowork,
// /brand/cowork/api). ⚠️ Tout ce qui est sous /brand est PUBLIC (servi sans connexion, cf. acces.mjs) :
// une marque ajoutée y publie sa charte, et rien d'autre.
//
// Forme d'une marque (cf. marques/otomata.mjs, marques/cowork.mjs) :
//   id, nom, fichiers (préfixe des noms de fichiers téléchargés),
//   logos   : { dossier, table: { clef: { fichier, nom, note, fond, tailles } } }
//   charte  : { titre, intro, sousTitreLogos, sousTitrePalette, palette(), typo | typo(),
//               empreinte(hash), extras(version) → sections propres, notes[] }
//   kit     : { titre, intro, identite(), visuels: { format: { width, height, scale, cible } },
//               html(format), diaporama?, photos?(version), sources[], donnees(), notes[] }
import { marque as otomata } from './marques/otomata.mjs';
import { marque as cowork } from './marques/cowork.mjs';

export const DEFAUT = otomata.id;
const MARQUES = new Map([otomata, cowork].map(m => [m.id, m]));

export const ids = () => [...MARQUES.keys()];

export function get(id) {
  const m = MARQUES.get(id);
  if (!m) throw Object.assign(new Error(`marque inconnue : ${id}`), { status: 404 });
  return m;
}

/** Le suffixe d'adresse d'une marque : '' pour la marque par défaut, '/cowork' pour les autres. */
export const chemin = m => (m.id === DEFAUT ? '' : `/${m.id}`);

/** L'adresse de la charte d'une marque. Une marque qui a son propre `domaine` y a sa charte, à
 *  la racine /brand, et nulle part ailleurs (le Cowork : mata.work/brand, décisions
 *  d'Alexis du 30/11 et du 04/12/2026) ; les autres l'ont sous le /brand du studio. */
export const adresseCharte = m => (m.domaine ? `https://${m.domaine}/brand` : `/brand${chemin(m)}`);

/** Le chemin de base des URL de la charte (logos, JSON), tel que la page les demande. */
export const baseCharte = m => (m.domaine ? '/brand' : `/brand${chemin(m)}`);

/** Où va une requête, selon le domaine qui l'a reçue (Host, posé par Caddy).
 *  - Sur le domaine propre d'une marque, /brand… est sa charte : on route /brand/<marque>….
 *  - Sur un ancien domaine d'une marque, /brand… redirige vers le même chemin sur le domaine
 *    actuel (les liens déjà diffusés restent bons).
 *  - Ailleurs, la charte d'une marque à domaine propre n'est pas servie : redirection vers
 *    l'adresse unique.
 *  Renvoie { chemin } (à router) ou { redirection } (URL absolue). */
export function aiguille(hote, p) {
  const propre = [...MARQUES.values()].find(m => m.domaine && m.domaine === hote);
  if (propre) return { chemin: p.replace(/^\/brand(?=\/|$)/, `/brand${chemin(propre)}`) };
  const quittee = [...MARQUES.values()].find(m => m.anciensDomaines?.includes(hote));
  if (quittee && /^\/brand(\/|$)/.test(p)) return { redirection: `https://${quittee.domaine}${p}` };
  for (const m of MARQUES.values()) {
    if (!m.domaine) continue;
    const base = `/brand${chemin(m)}`;
    if (p === base || p.startsWith(`${base}/`)) return { redirection: `https://${m.domaine}/brand${p.slice(base.length)}` };
  }
  return { chemin: p };
}

/** Ce que l'IHM affiche pour passer d'une marque à l'autre. */
export const liste = () => [...MARQUES.values()].map(m => ({
  id: m.id, nom: m.nom, kit: `/kit${chemin(m)}`, charte: adresseCharte(m),
}));
