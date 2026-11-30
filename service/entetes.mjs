// Les en-têtes de sécurité de chaque réponse. Le studio partage l'ORIGINE de l'admin de l'ERP
// (admin.otomata.tech/studio) : un script qui s'exécute dans un contenu servi par le studio
// tourne chez l'admin, avec la session de la personne connectée, et peut appeler l'API de l'ERP.
// D'où trois politiques, et une seule règle : seule notre IHM exécute du script dans l'origine.
//
//   - CONTENU (par défaut, posée sur TOUTE réponse avant le routage) : fichiers déposés, rendus,
//     logos, JSON, erreurs. `sandbox` sans `allow-same-origin` : ouvert dans un onglet, le contenu
//     vit dans une origine opaque, sans script, sans formulaire. Une route oubliée reste fermée.
//   - APERÇU (/previews/*) : l'HTML d'un gabarit, construit avec des données saisies, affiché dans
//     l'<iframe sandbox="allow-scripts"> de l'IHM. Ses animations sont du script : il s'exécute,
//     mais dans une origine opaque, sans réseau (ni fetch, ni formulaire, ni navigation du haut).
//   - PAGE (les pages de web/) : notre IHM. Ses scripts en ligne sont admis par leur empreinte,
//     calculée sur la page telle qu'elle part (préfixe compris) ; rien d'autre ne s'exécute.
//
// Ces en-têtes ne dépendent pas du préfixe : ils valent sur studio.otomata.tech (dont /brand,
// public) comme sous admin.otomata.tech/studio, et pour les agents du réseau privé.
import { createHash } from 'node:crypto';

export const NOSNIFF = ['X-Content-Type-Options', 'nosniff'];

/** Tout ce qui n'est ni notre IHM ni un aperçu. Le motif de raw.githubusercontent.com : une image
 *  ou une vidéo ouverte dans un onglet s'affiche, un SVG ou un HTML n'y exécute rien. */
export const CSP_CONTENU = "sandbox; default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";

/** L'aperçu d'un gabarit : ses scripts tournent (animations), dans une origine opaque, sans
 *  aucune sortie réseau hors des polices. Les images des gabarits sont en data: (dépôts,
 *  logos de partenaires), les polices embarquées (assets/fonts.css) ou chez Google Fonts. */
export const CSP_APERCU = [
  'sandbox allow-scripts',
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src data: https://fonts.gstatic.com',
  'img-src data: blob:',
  'media-src data: blob:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

/** Les empreintes des scripts EN LIGNE d'une page (ceux sans `src`), au format CSP. */
export function empreintesScripts(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(([, attributs]) => !/\bsrc\s*=/i.test(attributs))
    .map(([, , code]) => `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`);
}

/** La CSP d'une page de notre IHM, pour l'HTML exact qui part. Les pages ne chargent aucun script
 *  externe ; leurs styles sont en ligne (balise et attributs), la charte charge Google Fonts.
 *  `frame-src 'self'` : l'aperçu ; `blob:`/`data:` : vignettes et SVG en ligne. */
export function cspPage(html) {
  const scripts = empreintesScripts(html);
  return [
    "default-src 'self'",
    `script-src ${scripts.length ? scripts.join(' ') : "'none'"}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join('; ');
}

/** Les en-têtes posés sur toute réponse, avant le routage : une route qui ne dit rien sert sous
 *  la politique la plus fermée. Une page de l'IHM ou un aperçu la remplace explicitement. */
export function parDefaut(res) {
  res.setHeader(...NOSNIFF);
  res.setHeader('Content-Security-Policy', CSP_CONTENU);
}

/** Un fichier à télécharger plutôt qu'à afficher : ouvert par un lien, il ne s'affiche pas dans
 *  l'origine. Sans effet sur un <img> ou un <video> de nos pages, qui l'ignorent. */
export const ATTACHEMENT = ['Content-Disposition', 'attachment'];
