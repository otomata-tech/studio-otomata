// Le préfixe sous lequel un humain voit le studio. Sur studio.otomata.tech, aucun : le studio
// est à la racine. Sous admin.otomata.tech/studio, Caddy retire `/studio` avant de nous passer
// la requête (`handle_path`) et le dit par `X-Forwarded-Prefix: /studio` : le routage reste
// celui d'aujourd'hui, seuls les liens rendus au navigateur doivent remettre le préfixe.
//
// Liste blanche, et loopback seulement : un préfixe libre écrit dans nos pages et nos liens
// serait une injection, et seul Caddy (le loopback) a le droit de le poser.
import { depuisLoopback } from './acces.mjs';

/** Préfixe admis → l'adresse publique sous laquelle il est servi (les liens absolus des
 *  rendus et des fichiers, qu'un humain ouvre). */
export const PREFIXES = new Map([['/studio', 'https://admin.otomata.tech/studio']]);

/** Le préfixe de la requête : '' sans en-tête, sinon une valeur de PREFIXES. Un en-tête posé
 *  par un autre pair que le loopback, ou une valeur hors liste, lève un 400 : ce n'est pas
 *  Caddy qui parle, ou Caddy est mal réglé, et on ne devine pas. */
export function prefixe(pair, entete) {
  if (entete === undefined) return '';
  if (!depuisLoopback(pair))
    throw Object.assign(new Error('préfixe refusé'), { status: 400, raison: `préfixe posé par pair=${pair}` });
  if (!PREFIXES.has(entete))
    throw Object.assign(new Error('préfixe refusé'), { status: 400, raison: `préfixe hors liste (${entete})` });
  return entete;
}

/** La balise que porte chaque page de web/ : ses scripts y lisent le préfixe. */
export const BALISE = '<meta name="studio-prefixe" content="">';

/** Une page de web/ pour ce préfixe : la balise `studio-prefixe` remplie, et les `href="/…"` /
 *  `src="/…"` écrits en dur dans le HTML (icône, liens de retour) préfixés. Sans préfixe, la
 *  page part telle quelle. Une page sans la balise lève : ses scripts ne sauraient pas où
 *  appeler l'API, et on ne le découvrirait qu'en production sous /studio. */
export function page(html, p) {
  if (!html.includes(BALISE)) throw new Error('page sans balise studio-prefixe');
  if (!p) return html;
  return html.replace(BALISE, `<meta name="studio-prefixe" content="${p}">`)
    .replace(/\b(href|src)="\/(?!\/)/g, `$1="${p}/`);
}
