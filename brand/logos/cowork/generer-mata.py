"""Logos de Mata Cowork (piste B « le papier et l'encre mer », retenue par Alexis le 04/12/2026).

Le nom est vectorisé depuis Bricolage Grotesque (police variable, opsz 96) : « Mata » en 800,
« Cowork » en 400, interlettrage -0,03 em, crénage de la police appliqué par HarfBuzz. Le logo ne
dépend donc d'aucune police installée. À droite, le demi-soleil saffran posé sur la ligne de base.

Les marks (carré nuit, demi-soleil sur l'horizon) sont dessinés à la main, en trois tracés : un
par taille de rendu, parce qu'à 16 px l'horizon doit tomber sur un pixel entier.

Usage : uv run --with fonttools --with brotli --with uharfbuzz python brand/logos/cowork/generer-mata.py
"""
from io import BytesIO
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ICI = Path(__file__).parent
POLICE = ICI.parents[1] / 'cowork/polices/BricolageGrotesque-variable.woff2'

NUIT = '#0b2e54'
CREME = '#fefcf5'
SOLEIL = '#f0b41e'
MER = '#1f6dba'
MER_VIVE = '#2a87d8'

EM = 1000
INTERLETTRE = -30          # -0,03 em
ESPACE_MOTS = 250          # entre « Mata » et « Cowork »
ESPACE_SOLEIL = 200        # entre « Cowork » et le demi-soleil
RAYON_SOLEIL = 380         # le demi-soleil : 0,76 em de large, 0,38 em de haut
MARGE = 60


def charger():
    if not POLICE.exists():
        raise SystemExit(f'police absente : {POLICE} (brand/cowork/polices/, licence OFL)')
    ttf = TTFont(POLICE)
    ttf.flavor = None              # HarfBuzz ne lit pas le WOFF2 : on lui passe le TTF décompressé
    brut = BytesIO()
    ttf.save(brut)
    return TTFont(BytesIO(brut.getvalue())), brut.getvalue()


def mot(ttf, octets, texte, graisse, x0):
    """Les tracés d'un mot, posé sur la ligne de base y=0 à partir de x0 (repère SVG, y vers le bas)."""
    lieu = {'wght': graisse, 'opsz': 96, 'wdth': 100}
    face = hb.Face(octets)
    police = hb.Font(face)
    police.set_variations(lieu)
    tampon = hb.Buffer()
    tampon.add_str(texte)
    tampon.guess_segment_properties()
    hb.shape(police, tampon, {'kern': True, 'liga': False})
    glyphes = ttf.getGlyphSet(location=lieu)
    noms = ttf.getGlyphOrder()
    chemins, x = [], x0
    for i, (info, pos) in enumerate(zip(tampon.glyph_infos, tampon.glyph_positions)):
        stylo = SVGPathPen(glyphes)
        glyphes[noms[info.codepoint]].draw(TransformPen(stylo, (1, 0, 0, -1, x + pos.x_offset, -pos.y_offset)))
        chemins.append(stylo.getCommands())
        x += pos.x_advance + (INTERLETTRE if i < len(tampon.glyph_infos) - 1 else 0)
    return ' '.join(chemins), x


def logo(texte_couleur, fichier, titre):
    ttf, octets = charger()
    hauteur_cap = ttf['OS/2'].sCapHeight
    mata, x = mot(ttf, octets, 'Mata', 800, 0)
    cowork, x = mot(ttf, octets, 'Cowork', 400, x + ESPACE_MOTS)
    cx = x + ESPACE_SOLEIL + RAYON_SOLEIL
    soleil = f'M{cx - RAYON_SOLEIL} 0 A{RAYON_SOLEIL} {RAYON_SOLEIL} 0 0 1 {cx + RAYON_SOLEIL} 0 Z'
    largeur = cx + RAYON_SOLEIL + MARGE
    haut = -hauteur_cap - MARGE - 20
    bas = MARGE                # aucune lettre ne descend sous la ligne de base
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-MARGE} {haut} {largeur + MARGE} {bas - haut}" '
           f'role="img" aria-label="{titre}">\n'
           f'  <!-- {titre} — généré par generer-mata.py, ne pas retoucher à la main -->\n'
           f'  <path fill="{texte_couleur}" d="{mata}"/>\n'
           f'  <path fill="{texte_couleur}" d="{cowork}"/>\n'
           f'  <path fill="{SOLEIL}" d="{soleil}"/>\n'
           f'</svg>\n')
    (ICI / fichier).write_text(svg)
    print('→', fichier)


# Le mark : le demi-soleil posé sur l'horizon, sur un carré nuit. Une variante par taille de rendu.
MARKS = {
    'mata-cowork-mark.svg':    dict(rx=12, soleil='M10 42 A22 22 0 0 1 54 42 Z', horizon=(6, 44, 52, 8)),
    'mata-cowork-mark-16.svg': dict(rx=10, soleil='M8 40 A24 24 0 0 1 56 40 Z', horizon=(4, 44, 56, 12)),
}


def marks():
    for fichier, m in MARKS.items():
        x, y, l, h = m['horizon']
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Mata Cowork">\n'
               f'  <rect width="64" height="64" rx="{m["rx"]}" fill="{NUIT}"/>\n'
               f'  <path fill="{SOLEIL}" d="{m["soleil"]}"/>\n'
               f'  <rect x="{x}" y="{y}" width="{l}" height="{h}" fill="{MER_VIVE}"/>\n'
               f'</svg>\n')
        (ICI / fichier).write_text(svg)
        print('→', fichier)
    # Le demi-soleil seul, sans fond, pour un papier clair : horizon en bleu mer.
    (ICI / 'mata-cowork-soleil.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40" role="img" aria-label="Mata Cowork">\n'
        f'  <path fill="{SOLEIL}" d="M8 32 A24 24 0 0 1 56 32 Z"/>\n'
        f'  <rect x="2" y="34" width="60" height="5" fill="{MER}"/>\n'
        f'</svg>\n')
    print('→ mata-cowork-soleil.svg')


if __name__ == '__main__':
    logo(NUIT, 'mata-cowork-logo.svg', 'Mata Cowork')
    logo(CREME, 'mata-cowork-logo-sur-sombre.svg', 'Mata Cowork')
    marks()
