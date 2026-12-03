"""Deux schémas « sans oto » / « avec oto » pour la fiche Bpifrance du 03/12/2026 (otom inno).

Même cadre, mêmes rangées : le second répond au premier. SVG sans filtre (WeasyPrint),
lisible en noir et blanc : le sens tient aux traits (pointillés / pleins) et aux numéros,
jamais à la seule couleur. Cadre 1200 × 640, prévu pour ~17 × 9 cm en A4 portrait.

    python3 schemas.py <dossier de sortie>
"""
import sys
from pathlib import Path

W, H = 1200, 640
ENCRE, ENCRE_DOUCE, MUTE = '#2c2112', '#4a3a23', '#6c5e44'
SAFFRAN, SAFFRAN_DOUX, FOND = '#f0b41e', '#fbe7a8', '#fefcf5'
SANS = "'Hanken Grotesk', 'Bricolage Grotesque', Arial, sans-serif"
TITRE = "'Bricolage Grotesque', 'Hanken Grotesk', Arial, sans-serif"

PERSONNES = ['Comptable · Claude', 'Commercial · ChatGPT', 'Direction · Le Chat']
LOGICIELS = ['Comptabilité', 'CRM', 'Messagerie', 'Documents', 'Logiciel métier']

# Rangée du haut : trois cartes de 360, rangée du bas : cinq boîtes de 216.
P_Y, P_H, P_W = 52, 92, 360
P_X = [0, 420, 840]
P_CX = [x + P_W / 2 for x in P_X]
L_Y, L_H, L_W = 468, 66, 216
L_X = [i * (L_W + 30) for i in range(5)]
L_CX = [x + L_W / 2 for x in L_X]
A_Y = 566  # annotations


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace("'", '’')


def texte(x, y, t, taille=20, poids=400, couleur=ENCRE, ancre='middle', famille=SANS):
    return (f'<text x="{x}" y="{y}" font-family="{famille}" font-size="{taille}" '
            f'font-weight="{poids}" fill="{couleur}" text-anchor="{ancre}">{esc(t)}</text>')


def boite(x, y, w, h, fond='#ffffff', trait=2.5, ombre=5):
    s = ''
    if ombre:
        s += f'<rect x="{x + ombre}" y="{y + ombre}" width="{w}" height="{h}" fill="{ENCRE}"/>'
    s += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fond}" stroke="{ENCRE}" stroke-width="{trait}"/>'
    return s


def personne(cx, y):
    """Pictogramme simple : tête et épaules."""
    return (f'<circle cx="{cx}" cy="{y + 11}" r="10" fill="{SAFFRAN}" stroke="{ENCRE}" stroke-width="2.5"/>'
            f'<path d="M{cx - 19} {y + 42} Q{cx - 19} {y + 25} {cx} {y + 25} Q{cx + 19} {y + 25} {cx + 19} {y + 42} Z" '
            f'fill="{SAFFRAN}" stroke="{ENCRE}" stroke-width="2.5" stroke-linejoin="round"/>')


def rangees():
    s = ''
    for x, cx, t in zip(P_X, P_CX, PERSONNES):
        s += boite(x, P_Y, P_W - 6, P_H)
        s += personne(cx - 3, P_Y + 12)
        s += texte(cx - 3, P_Y + 80, t, 22, 700)
    for x, cx, t in zip(L_X, L_CX, LOGICIELS):
        s += boite(x, L_Y, L_W - 6, L_H, fond=FOND)
        s += texte(cx - 3, L_Y + 41, t, 21, 600)
    return s


def numero(cx, cy, n):
    return (f'<circle cx="{cx}" cy="{cy}" r="17" fill="{SAFFRAN}" stroke="{ENCRE}" stroke-width="2.5"/>'
            + texte(cx, cy + 7, str(n), 20, 700, famille=TITRE))


def annotations(lignes):
    """Trois annotations numérotées en bas, chacune sur deux lignes au plus."""
    s = f'<line x1="0" y1="{A_Y - 14}" x2="{W}" y2="{A_Y - 14}" stroke="{ENCRE}" stroke-width="1.5"/>'
    for i, morceaux in enumerate(lignes):
        x = i * 410
        s += numero(x + 18, A_Y + 18, i + 1)
        for j, m in enumerate(morceaux):
            s += texte(x + 46, A_Y + 14 + j * 25, m, 20, 600 if j == 0 else 400, ENCRE_DOUCE, 'start')
    return s


def entete(titre):
    return texte(0, 26, titre.upper(), 19, 700, MUTE, 'start',
                 "'JetBrains Mono', 'DejaVu Sans Mono', monospace").replace('<text ', '<text letter-spacing="3" ')


def svg(corps, titre):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -4 {W + 16} {H + 8}" '
            f'width="{W + 16}" height="{H + 8}" role="img" aria-label="{esc(titre)}">'
            f'<title>{esc(titre)}</title>{corps}</svg>\n')


def sans_oto():
    bas, haut = L_Y, P_Y + P_H
    # Chaque personne branchée à la main vers quelques logiciels seulement.
    liens = [(0, 0, -40), (0, 3, -20), (1, 1, -20), (1, 2, 0), (2, 2, 20), (2, 3, 40)]
    s = ''
    for p, l, d in liens:
        x1, x2 = P_CX[p] - 3 + d, L_CX[l] - 3 + d / 2
        s += (f'<path d="M{x1} {haut} C{x1} {haut + 170} {x2} {bas - 170} {x2} {bas}" fill="none" '
              f'stroke="{ENCRE}" stroke-width="2.5" stroke-dasharray="9 7" stroke-linecap="round"/>')
    for x, y in [(250, 250), (600, 330), (930, 270)]:
        s += (f'<rect x="{x - 70}" y="{y - 19}" width="140" height="28" fill="{FOND}" stroke="{ENCRE}" '
              f'stroke-width="1.5" stroke-dasharray="4 3"/>' + texte(x, y + 1, 'copier-coller', 18, 600, ENCRE_DOUCE))
    s += rangees()
    s += numero(P_X[0] + P_W - 6, P_Y, 1) + numero(P_X[2] + P_W - 6, P_Y, 2) + numero(760, 360, 3)
    s += annotations([['Chacun réexplique ses procédures', 'à chaque conversation'],
                      ['Le savoir reste chez', 'l’éditeur de l’assistant'],
                      ['Personne ne sait', 'ce que l’IA a fait']])
    return svg(entete('Sans oto') + s, 'Sans oto')


def avec_oto():
    B_Y, B_H = 232, 168
    s = ''
    for cx in P_CX:  # un seul lien par assistant, vers oto
        s += f'<line x1="{cx - 3}" y1="{P_Y + P_H}" x2="{cx - 3}" y2="{B_Y}" stroke="{ENCRE}" stroke-width="4"/>'
    for cx in L_CX:  # un seul lien par logiciel, vers oto
        s += f'<line x1="{cx - 3}" y1="{B_Y + B_H}" x2="{cx - 3}" y2="{L_Y}" stroke="{ENCRE}" stroke-width="4"/>'
    s += boite(0, B_Y, W - 6, B_H, fond=SAFFRAN_DOUX, trait=3, ombre=6)
    s += texte(18, B_Y + 34, 'oto, l’espace IA de l’entreprise', 25, 700, ENCRE, 'start', TITRE)
    blocs = [('Ce que l’entreprise sait', 'procédures, règles, dossiers'),
             ('Ce que l’IA a le droit de faire', 'droits de chacun, accord avant d’écrire'),
             ('Ce que l’IA a fait', 'la trace de chaque geste')]
    bw = (W - 6 - 2 * 18 - 2 * 16) / 3
    for i, (t, st) in enumerate(blocs):
        x = 18 + i * (bw + 16)
        s += boite(x, B_Y + 52, bw, 98, ombre=0, trait=2)
        s += texte(x + bw / 2, B_Y + 92, t, 21, 700)
        s += texte(x + bw / 2, B_Y + 124, st, 19, 400, ENCRE_DOUCE)
    s += rangees()
    x2 = 18 + bw + 16
    s += numero(P_CX[1] + 40, B_Y, 1) + numero(x2 + bw, B_Y + 52, 2) + numero(18 + 2 * (bw + 16) + bw, B_Y + 52, 3)
    s += annotations([['Branché une fois,', 'pour toutes les IA'],
                      ['L’entreprise possède', 'son savoir et ses règles'],
                      ['Chaque geste est tracé']])
    return svg(entete('Avec oto') + s, 'Avec oto')


if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    (out / '2026-12-03-schema-sans-oto.svg').write_text(sans_oto(), encoding='utf-8')
    (out / '2026-12-03-schema-avec-oto.svg').write_text(avec_oto(), encoding='utf-8')
    print(out)
