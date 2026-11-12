// Rend les visuels de la présentation au CIC (visuels.html, un visuel par ?v=) dans out/presentation-cic/, en PNG ×2,5.
// Données : donnees.js, à régénérer par donnees.py quand le classeur change.
// Usage : node site/presentation-cic/visuels.mjs
import { mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const ODIR = join(DIR, '..', '..', 'out', 'presentation-cic');
mkdirSync(ODIR, { recursive: true });

const VISUELS = { 'trois-pieds': 500, tresorerie: 470, 'besoins-ressources': 440, ambiance: 300 };

for (const [v, h] of Object.entries(VISUELS)) {
  const out = join(ODIR, `cic-${v}.png`);
  const r = spawnSync('google-chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2.5',
    `--window-size=1000,${h}`, '--virtual-time-budget=3000', `--screenshot=${out}`, `file://${DIR}/visuels.html?v=${v}`],
    { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${v} : Chrome a échoué — ${r.stderr}`);
  console.log(`${out}  ${Math.round(statSync(out).size / 1024)} Ko`);
}
