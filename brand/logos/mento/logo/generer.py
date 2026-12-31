#!/usr/bin/env python3
"""Logo de mento (piste A : 2 barres, 2 lignes, choisie par Alexis le 22/12/2026), fichiers définitifs.

Sort site/ et app/ aux chemins des dépôts mento, l'image de partage et une planche de contrôle.
Usage : python3 generer.py (il faut google-chrome, Pillow et /data/mento/website).
"""
import base64
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ICI = Path(__file__).resolve().parent
MENTO = Path("/data/mento/website")
PUBLIC, ASSETS, APP = ICI / "site/public", ICI / "site/server/mento/assets", ICI / "app/src/mento/icons"
CUIVRE, VERT, CREME, FOND = "#c87941", "#2a5a4a", "#f2ebe0", "#1e3a32"
# mot « mento » déjà tracé du logotype : il ne dépend pas du symbole
MOT = re.compile(r'<g transform="translate\([\d.]+ 0\)"><path fill="#[0-9a-f]{6}" d="([^"]+)"/></g></svg>')


def r(x, y, w, h, c):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{min(w, h) / 2:g}" fill="{c}"/>'


def pastille():
    """Sur 64, tout tombe sur des multiples de 4 (sauf la fin de la 2e ligne) : net dès 16 px."""
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="mento">'
            f'<rect width="64" height="64" rx="14" fill="{FOND}"/>'
            + r(8, 20, 8, 24, CUIVRE) + r(20, 12, 8, 40, CUIVRE)
            + r(36, 20, 20, 8, CREME) + r(36, 36, 14, 8, CREME) + "</svg>\n")


def logotype(texte):
    d = MOT.search((MENTO / "public/mento-logotype.svg").read_text()).group(1)
    k = 59.8 / 14
    x = 16 * k + 22
    symbole = r(0, 4, 3, 8, CUIVRE) + r(4, 1, 3, 14, CUIVRE) + r(9, 4, 7, 3, texte) + r(9, 9, 5, 3, texte)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -76 {x + 299.4:.2f} 80" role="img" aria-label="mento">'
            f'<g transform="translate(0 {-56.6 - k:.2f}) scale({k:.4f})">{symbole}</g>'
            f'<g transform="translate({x:.2f} 0)"><path fill="{texte}" d="{d}"/></g></svg>\n')


def chrome(html, l, h, sortie):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "page.html"
        page.write_text('<meta charset="utf-8"><style>*{margin:0}</style>' + html)
        subprocess.run(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", f"--user-data-dir={tmp}/p",
                        "--default-background-color=00000000", "--force-device-scale-factor=1", "--virtual-time-budget=2000",
                        f"--window-size={max(l, 600)},{max(h, 600)}", f"--screenshot={sortie}", page.as_uri()],
                       check=True, capture_output=True)
    image = Image.open(sortie).convert("RGBA").crop((0, 0, l, h))
    image.save(sortie, optimize=True)
    return image


def carre(svg, px, sortie):
    return chrome(svg.replace("<svg ", f'<svg style="display:block;width:{px}px;height:{px}px" ', 1), px, px, sortie)


def ico(images, tailles, sortie):
    lot = [images[t] for t in sorted(tailles, reverse=True)]
    lot[0].save(sortie, sizes=[i.size for i in lot], append_images=lot[1:])


def partage(sortie):
    police = base64.b64encode((MENTO / "server/mento/assets/fonts/Alice-Regular.ttf").read_bytes()).decode()
    chrome(f"""<style>@font-face{{font-family:Alice;src:url(data:font/ttf;base64,{police})}}
      body{{width:1200px;height:630px;background:{FOND};color:{CREME};position:relative}}
      svg{{position:absolute;left:96px;top:150px;height:112px}}
      p{{position:absolute;left:96px;top:330px;font:84px/1.12 Alice}}</style>
      {logotype(CREME)}<p>Vos réunions,<br>transcrites en direct.</p>""", 1200, 630, sortie)
    Image.open(sortie).convert("RGB").save(sortie, optimize=True)


def planche(tmp):
    b = lambda p, e="": f'<img src="data:image/{"svg+xml" if p.suffix == ".svg" else "png"};base64,{base64.b64encode(p.read_bytes()).decode()}" {e}>'
    zoom = "".join(f'<figure>{b(tmp / f"{t}.png")} {b(tmp / f"{t}.png", f"width={z} class=z")}<figcaption>{t} px</figcaption></figure>'
                   for t, z in ((16, 160), (24, 168), (32, 160), (48, 144)))
    chrome(f"""<style>body{{background:#fff;padding:28px;width:1144px;font:14px sans-serif}} figure{{display:inline-block;margin-right:36px}}
      .z{{image-rendering:pixelated}} img{{vertical-align:middle}} figcaption{{margin:8px 0 24px}}
      .l{{display:inline-block;padding:24px 32px;margin-right:16px}}</style>{zoom}<br>
      <div class="l" style="background:{CREME}">{b(PUBLIC / "mento-logotype.svg", "height=56")}</div>
      <div class="l" style="background:{FOND}">{b(PUBLIC / "mento-logotype-inverse.svg", "height=56")}</div>
      <div class="l">{b(PUBLIC / "apple-touch-icon.png", "height=90")}</div>""", 1200, 420, ICI / "planche.png")


def main():
    for d in (PUBLIC, ASSETS, APP):
        d.mkdir(parents=True, exist_ok=True)
    carreau = pastille()
    (PUBLIC / "favicon.svg").write_text(carreau)
    (APP / "mento.svg").write_text(carreau)
    (PUBLIC / "mento-logotype.svg").write_text(logotype(VERT))
    (ASSETS / "mento-logotype.svg").write_text(logotype(VERT))
    (PUBLIC / "mento-logotype-inverse.svg").write_text(logotype(CREME))
    tailles = (16, 24, 32, 48, 64, 128, 256)
    with tempfile.TemporaryDirectory() as t, ThreadPoolExecutor(4) as fils:
        t = Path(t)
        # iOS arrondit lui-même : carré plein, sans transparence aux coins
        fils.submit(carre, carreau.replace(' rx="14"', "", 1), 180, PUBLIC / "apple-touch-icon.png")
        fini = fils.submit(partage, PUBLIC / "og-image.png")
        images = dict(zip(tailles, fils.map(lambda px: carre(carreau, px, t / f"{px}.png"), tailles)))
        fini.result()
        images[32].save(PUBLIC / "favicon-32.png", optimize=True)
        ico(images, (16, 32, 48), PUBLIC / "favicon.ico")
        ico(images, tailles, APP / "mento.ico")
        fils.shutdown(wait=True)
        planche(t)


if __name__ == "__main__":
    main()
