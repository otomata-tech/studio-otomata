#!/usr/bin/env python3
"""Icônes de mento dans la barre du système : SVG 16 × 16, PNG 16 px et @2x, planche.

Une silhouette par état, pas seulement une couleur. Tracés calés sur la grille de 16 px.
Usage : python3 generer.py (il faut google-chrome et Pillow).
"""
import base64
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ICI = Path(__file__).resolve().parent
GRIS, ROUGE, ORANGE, BLEU = "#808080", "#e01b24", "#cb6c00", "#3584e4"


def rect(x, y, w, h, r, fill):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"/>'


def barres(c):
    return "".join(rect(x, y, 2, h, 1, c) for x, y, h in ((0, 5, 6), (3, 2, 12), (6, 4, 8)))


def lignes(c):
    return "".join(rect(10, y, w, 2, 1, c) for y, w in ((3, 6), (7, 4), (11, 5)))


def enregistre(c):
    son = "".join(rect(x, y, 2, h, 1, "#fff") for x, y, h in ((1, 6, 4), (4, 3, 10), (7, 5, 6)))
    texte = "".join(rect(10, y, w, 2, .5, "#fff") for y, w in ((4, 5), (7, 3), (10, 4)))
    return rect(0, 0, 16, 16, 3.5, c) + son + texte


def pause(c):
    return barres(c) + rect(10, 2, 6, 2, 1, c) + rect(10, 6, 2, 8, .5, c) + rect(14, 6, 2, 8, .5, c)


def interrompu(c):
    return barres(c) + rect(12, 2, 2, 8, .5, c) + rect(12, 12, 2, 2, .5, c)


def dictee(c):
    return (rect(2, 1, 4, 8, 2, c)
            + f'<path d="M.5 6v1a3.5 3.5 0 0 0 7 0V6" fill="none" stroke="{c}"/>'
            + rect(3, 10.5, 2, 3, 0, c) + rect(1, 13, 6, 2, .5, c) + lignes(c))


ICONES = {
    "mento-idle": ("Au repos", "logo gris", barres(GRIS) + lignes(GRIS)),
    "mento-recording": ("Réunion enregistrée", "logo blanc sur pastille rouge", enregistre(ROUGE)),
    "mento-paused": ("Réunion en pause", "barres de son et signe pause", pause(ORANGE)),
    "mento-interrupted": ("Interrompu ou erreur", "barres de son et « ! »", interrompu(ROUGE)),
    "mento-dictating": ("Dictée en cours", "micro et lignes de texte", dictee(BLEU)),
}
VARIANTES = {
    "mento-recording": ("Variante : réunion", "logo rouge, sans pastille", barres(ROUGE) + lignes(ROUGE)),
}


def chrome(html, largeur, hauteur, sortie):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "page.html"
        page.write_text('<meta charset="utf-8">' + html)
        subprocess.run(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu",
                        f"--user-data-dir={tmp}/profil", "--default-background-color=00000000",
                        "--force-device-scale-factor=1", f"--window-size={largeur},{hauteur}",
                        f"--screenshot={sortie}", page.as_uri()], check=True, capture_output=True)


def ecrire(dossier, nom, corps):
    dossier.mkdir(exist_ok=True)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" '
           f'role="img" aria-label="{nom.replace("-", " ")}">{corps}</svg>\n')
    (dossier / f"{nom}.svg").write_text(svg)
    for px, suffixe in ((16, ""), (32, "@2x")):
        sortie = dossier / f"{nom}{suffixe}.png"
        chrome(f"<style>*{{margin:0}}svg{{display:block;width:{px}px;height:{px}px}}</style>{svg}", 600, 600, sortie)
        Image.open(sortie).convert("RGBA").crop((0, 0, px, px)).save(sortie, optimize=True)


def planche(lots):
    def img(chemin, px, classe=""):
        data = base64.b64encode(chemin.read_bytes()).decode()
        return f'<img class="{classe}" src="data:image/png;base64,{data}" width="{px}" height="{px}">'

    def rangee(titre, fond, contenu, classe=""):
        cases = "".join(f"<td>{contenu(d, n)}</td>" for d, n, _, _ in lots)
        return f'<tr class="{fond} {classe}"><th>{titre}</th>{cases}</tr>'

    fichier = lambda d, n, s="": d / f"{n}{s}.png"
    tete = "".join(f"<td><b>{t}</b><br>{s}</td>" for _, _, t, s in lots)
    corps = f'<tr class="tete"><th></th>{tete}</tr>'
    for fond, nom in (("clair", "Barre claire"), ("sombre", "Barre sombre")):
        corps += rangee(f"{nom}<br>taille réelle, 16 px", fond, lambda d, n: img(fichier(d, n), 16))
        corps += rangee("haute densité, 32 px", fond, lambda d, n: img(fichier(d, n, "@2x"), 32))
        corps += rangee("agrandi 6 fois", fond, lambda d, n: img(fichier(d, n), 96, "pixels"), "grand")
    corps += rangee("Sans la couleur<br>32 px", "sombre", lambda d, n: img(fichier(d, n, "@2x"), 32, "nb"))
    chrome(f"""<style>
      body{{margin:0;padding:28px;background:#fff;font:14px/1.4 sans-serif;color:#222;width:1244px}}
      h1{{font-size:22px;margin:0 0 16px}} table{{border-collapse:collapse;width:100%}}
      td{{text-align:center;padding:10px 6px;width:172px;vertical-align:middle}}
      th{{text-align:left;font-weight:400;padding:10px 14px;width:190px}} img{{vertical-align:middle}}
      .clair{{background:#ebebeb}} .sombre{{background:#1d1d20;color:#ddd}} .grand td{{padding:14px 6px 20px}}
      .pixels{{image-rendering:pixelated}} .nb{{filter:grayscale(1)}}
    </style><h1>mento : icônes de la barre du système</h1><table>{corps}</table>""", 1300, 716, ICI / "planche.png")


if __name__ == "__main__":
    for nom, (_, _, corps) in ICONES.items():
        ecrire(ICI, nom, corps)
    for nom, (_, _, corps) in VARIANTES.items():
        ecrire(ICI / "variante-sans-pastille", nom, corps)
    planche([(ICI, n, t, s) for n, (t, s, _) in ICONES.items()]
            + [(ICI / "variante-sans-pastille", n, t, s) for n, (t, s, _) in VARIANTES.items()])
