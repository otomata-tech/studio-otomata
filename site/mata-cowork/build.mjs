// Rend les fichiers de marque que le site mata.work sert : image de partage (1200×630 et ×2) et
// favicons, à partir des logos de brand/logos/cowork/ (générés par generer-mata.py).
// Sortie : out/site/cowork/mata/ — à livrer à « web cowork » pour public/.
// Usage : node site/mata-cowork/build.mjs
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(DIR, '..', '..');
const LOGOS = join(ROOT, 'brand', 'logos', 'cowork');
const ODIR = join(ROOT, 'out', 'site', 'cowork', 'mata');
const TMP = join(ROOT, '.gen', 'mata-cowork');
mkdirSync(ODIR, { recursive: true });
mkdirSync(TMP, { recursive: true });

function lancer(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} a échoué : ${r.stderr || r.stdout}`);
}

// L'image de partage : Chrome capture og.html, magick la compresse en JPG.
for (const [echelle, nom] of [[1, 'og-mata.jpg'], [2, 'og-mata@2x.jpg']]) {
  const png = join(TMP, `og-${echelle}.png`);
  lancer('google-chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1200,630',
    `--force-device-scale-factor=${echelle}`, '--virtual-time-budget=3000', `--screenshot=${png}`, `file://${DIR}/og.html`]);
  lancer('magick', [png, '-quality', '88', join(ODIR, nom)]);
}

// Les favicons : une variante dessinée pour 16 px, le mark courant au-delà.
const png = (svg, taille, nom, fond) => {
  const sortie = join(TMP, nom);
  lancer('inkscape', [join(LOGOS, svg), '-w', String(taille), '-h', String(taille), ...(fond ? ['-b', fond] : []), '-o', sortie]);
  return sortie;
};
const p16 = png('mata-cowork-mark-16.svg', 16, 'favicon-16.png');
const p32 = png('mata-cowork-mark.svg', 32, 'favicon-32.png');
const p48 = png('mata-cowork-mark.svg', 48, 'favicon-48.png');
lancer('magick', [p16, p32, p48, join(ODIR, 'favicon.ico')]);
copyFileSync(p32, join(ODIR, 'favicon-32.png'));
copyFileSync(join(LOGOS, 'mata-cowork-mark.svg'), join(ODIR, 'favicon.svg'));
// iOS arrondit lui-même les coins : l'icône est pleine, fond nuit jusqu'au bord.
copyFileSync(png('mata-cowork-mark.svg', 180, 'apple-touch-icon.png', '#0b2e54'), join(ODIR, 'apple-touch-icon.png'));
copyFileSync(png('mata-cowork-mark.svg', 512, 'icon-512.png', '#0b2e54'), join(ODIR, 'icon-512.png'));
for (const f of ['mata-cowork-logo.svg', 'mata-cowork-logo-sur-sombre.svg']) copyFileSync(join(LOGOS, f), join(ODIR, f));
rmSync(TMP, { recursive: true });
console.log(`→ ${ODIR}`);
