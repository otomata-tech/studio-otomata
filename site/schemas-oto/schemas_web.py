"""Schéma « oto, c'est le serveur web de l'IA » pour le dossier Bourse French Tech (03/12/2026).

Commande d'otom inno : fond validé par Alexis sur tableau blanc, textes arrêtés (recopiés
tels quels). Trois bandes sur les MÊMES quatre colonnes : la personne → le client → le
serveur → ce qu'il y a derrière (en haut ce qu'on lit, en bas les données).

Ce qui doit se voir sans lire :
- bandes 1 et 3 : même silhouette, un serveur au milieu ; bande 2 : pas de serveur ;
- oto est le SEUL bloc en couleur (saffran) ;
- bande 2 = pointillés et désordre ; bande 3 = traits pleins et ordre.

SVG sans filtre (WeasyPrint), fond blanc, lisible en A4 pleine largeur et en noir et blanc.

    python3 schemas_web.py <dossier de sortie>      → SVG ; les PNG 2x se font avec Chrome
"""
import sys
from pathlib import Path

W = 1200
ENCRE, DOUCE, MUTE = '#2c2112', '#4a3a23', '#6c5e44'
SAFFRAN, PAPIER, BLANC = '#f0b41e', '#f4ecd2', '#ffffff'
SANS = "'Hanken Grotesk', Arial, sans-serif"
TITRE = "'Bricolage Grotesque', 'Hanken Grotesk', Arial, sans-serif"

# Les quatre colonnes, identiques dans les trois bandes.
C1 = (0, 130)        # la personne
C2 = (178, 408)      # le client
C3 = (562, 850)      # le serveur
C4 = (902, 1200)     # ce qu'il y a derrière
BODY_H = 300         # hauteur du corps d'une bande
LANE = 64            # couloir au-dessus du corps (la mention d'oto en bande 3)


# ---------------------------------------------------------------- texte

def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace("'", '’')


def largeur(t, taille, gras=False):
    """Estimation de la chasse de Hanken Grotesk (mesurée à l'œil sur le rendu Chrome)."""
    return len(t) * taille * (0.5 if gras else 0.48)


def coupe(t, maxw, taille, gras=False):
    a, _, b = t.partition(' = ')
    if b and largeur(t, taille, gras) > maxw and largeur(b, taille, gras) <= maxw:
        return [a + ' =', b]
    lignes, cur = [], ''
    for mot in t.split(' '):
        essai = (cur + ' ' + mot).strip()
        if cur and largeur(essai, taille, gras) > maxw:
            lignes.append(cur)
            cur = mot
        else:
            cur = essai
    if cur:
        lignes.append(cur)
    return lignes


def texte(x, y, t, taille=18, poids=400, couleur=ENCRE, ancre='start', famille=SANS):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{famille}" font-size="{taille}" '
            f'font-weight="{poids}" fill="{couleur}" text-anchor="{ancre}">{esc(t)}</text>')


def bloc_texte(x, y, t, maxw, taille=18, poids=400, couleur=ENCRE, ancre='start', interligne=1.25,
               famille=SANS):
    """Texte coupé en lignes ; rend (svg, hauteur)."""
    lignes = coupe(t, maxw, taille, poids >= 600)
    s = ''.join(texte(x, y + i * taille * interligne, l, taille, poids, couleur, ancre, famille)
                for i, l in enumerate(lignes))
    return s, len(lignes) * taille * interligne


def phrase(y, morceaux, taille=22, maxw=W):
    """Phrase sous une bande, avec des passages en gras : [(texte, gras), …]."""
    mots = [(m, g) for t, g in morceaux for m in t.split(' ') if m]
    lignes, cur, w = [], [], 0
    for m, g in mots:
        mw = largeur(m + ' ', taille, g)
        if cur and w + mw > maxw:
            lignes.append(cur)
            cur, w = [], 0
        cur.append((m, g))
        w += mw
    lignes.append(cur)
    s = ''
    for i, l in enumerate(lignes):
        spans = ''.join(f'<tspan font-weight="{700 if g else 400}">{esc(m)} </tspan>' for m, g in l)
        s += (f'<text x="0" y="{y + i * taille * 1.35:.1f}" font-family="{SANS}" font-size="{taille}" '
              f'fill="{DOUCE}">{spans}</text>')
    return s, len(lignes) * taille * 1.35


# ---------------------------------------------------------------- formes

def boite(x, y, w, h, fond=BLANC, trait=2.5, ombre=5, pointilles=False):
    s = f'<rect x="{x + ombre}" y="{y + ombre}" width="{w}" height="{h}" fill="{ENCRE}"/>' if ombre else ''
    tiret = ' stroke-dasharray="10 7"' if pointilles else ''
    return s + (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fond}" stroke="{ENCRE}" '
                f'stroke-width="{trait}"{tiret}/>')


def document(x, y, w, h, fond=PAPIER):
    """Une page au coin replié : « ce qu'on lit »."""
    c = 26
    return (f'<path d="M{x} {y} H{x + w - c} L{x + w} {y + c} V{y + h} H{x} Z" fill="{fond}" '
            f'stroke="{ENCRE}" stroke-width="2.5" stroke-linejoin="round"/>'
            f'<path d="M{x + w - c} {y} V{y + c} H{x + w}" fill="none" stroke="{ENCRE}" stroke-width="2.5" '
            f'stroke-linejoin="round"/>')


def base(x, y, w, h, fond=PAPIER):
    """Un cylindre : « les données »."""
    r = 13
    return (f'<path d="M{x} {y + r} A{w / 2} {r} 0 0 0 {x + w} {y + r} V{y + h - r} '
            f'A{w / 2} {r} 0 0 1 {x} {y + h - r} Z" fill="{fond}" stroke="{ENCRE}" stroke-width="2.5"/>'
            f'<ellipse cx="{x + w / 2}" cy="{y + r}" rx="{w / 2}" ry="{r}" fill="{fond}" stroke="{ENCRE}" '
            f'stroke-width="2.5"/>')


def personne(cx, y):
    return (f'<circle cx="{cx}" cy="{y + 16}" r="15" fill="{BLANC}" stroke="{ENCRE}" stroke-width="3"/>'
            f'<path d="M{cx - 28} {y + 62} Q{cx - 28} {y + 37} {cx} {y + 37} Q{cx + 28} {y + 37} '
            f'{cx + 28} {y + 62} Z" fill="{BLANC}" stroke="{ENCRE}" stroke-width="3" stroke-linejoin="round"/>')


def pastille(x, y, t, taille=16, rot=0):
    w = largeur(t, taille, True) + 26
    tr = f' transform="rotate({rot} {x + w / 2} {y + 15})"' if rot else ''
    return (f'<g{tr}><rect x="{x}" y="{y}" width="{w:.1f}" height="30" rx="15" fill="{BLANC}" '
            f'stroke="{ENCRE}" stroke-width="2"/>'
            + texte(x + w / 2, y + 21, t, taille, 600, ENCRE, 'middle') + '</g>'), w


def fleche(x1, x2, y, libelle, pointilles=False):
    """Flèche double entre le client et le serveur, libellé au-dessus."""
    tiret = ' stroke-dasharray="9 7"' if pointilles else ''
    ep = 3 if pointilles else 4
    s = (f'<line x1="{x1 + 14}" y1="{y}" x2="{x2 - 14}" y2="{y}" stroke="{ENCRE}" stroke-width="{ep}"{tiret}/>'
         f'<path d="M{x1} {y} l16 -10 v20 Z" fill="{ENCRE}"/>'
         f'<path d="M{x2} {y} l-16 -10 v20 Z" fill="{ENCRE}"/>')
    l1, l2 = libelle
    s += texte((x1 + x2) / 2, y - 40, l1, 20, 700, ENCRE, 'middle')
    s += texte((x1 + x2) / 2 + 3, y - 16, l2, 17, 400, DOUCE, 'middle')
    return s


def liaison(x1, x2, y, pointilles=False):
    """Flèche double courte, sans libellé : la personne et son client, le serveur et ce qu'il sert."""
    tiret = ' stroke-dasharray="7 6"' if pointilles else ''
    return (f'<line x1="{x1 + 10}" y1="{y}" x2="{x2 - 10}" y2="{y}" stroke="{ENCRE}" stroke-width="3.5"{tiret}/>'
            f'<path d="M{x1} {y} l12 -8 v16 Z" fill="{ENCRE}"/><path d="M{x2} {y} l-12 -8 v16 Z" fill="{ENCRE}"/>')


def liaisons(y0, serveur=True):
    """Les flèches communes aux bandes : personne ↔ client ; serveur ↔ étage haut et étage bas."""
    s = liaison(C1[1] + 2, C2[0] - 4, y0 + BODY_H / 2)
    if serveur:
        s += liaison(C3[1] + 6, C4[0] - 3, y0 + 53)
        s += liaison(C3[1] + 6, C4[0] - 3, y0 + 106 + 18 + (BODY_H - 106 - 18) / 2)
    return s


# ---------------------------------------------------------------- colonnes

def col_personne(y0, nom, sous=None):
    cx = (C1[0] + C1[1]) / 2
    yi = y0 + BODY_H / 2 - 60
    s = personne(cx, yi)
    s += texte(cx, yi + 98, nom, 23, 700, ENCRE, 'middle', TITRE)
    if sous:
        s += texte(cx, yi + 124, sous, 18, 400, MUTE, 'middle')
    return s


def col_client(y0, titre, sous):
    x, w = C2[0], C2[1] - C2[0]
    h = 160
    y = y0 + (BODY_H - h) / 2
    s = boite(x, y, w - 5, h)
    t, th = bloc_texte(x + 18, y + 38, titre, w - 44, 23, 700, ENCRE, famille=TITRE)
    st, _ = bloc_texte(x + 18, y + 46 + th, sous, w - 44, 18, 400, MUTE)
    return s + t + st


def col_serveur(y0, titre, sous, points, accent=False, mention=None):
    x, w = C3[0], C3[1] - C3[0] - 5
    s = boite(x, y0, w, BODY_H, fond=SAFFRAN if accent else BLANC, trait=3 if accent else 2.5,
              ombre=7 if accent else 5)
    t, th = bloc_texte(x + 20, y0 + 40, titre, w - 40, 24, 700, ENCRE, famille=TITRE)
    s += t
    y = y0 + 38 + th
    if sous:
        st, sh = bloc_texte(x + 20, y + 2, sous, w - 40, 18, 400, ENCRE if accent else MUTE)
        s += st
        y += sh + 4
    y += 14
    for p in points:
        s += f'<rect x="{x + 20}" y="{y - 11}" width="9" height="9" fill="{ENCRE}"/>'
        pt, ph = bloc_texte(x + 38, y, p, w - 58, 20, 500 if accent else 400, ENCRE)
        s += pt
        y += ph + 8
    if mention:
        l1, l2 = mention.split(', ', 1)
        s += (f'<rect x="{x}" y="{y0 - LANE + 4}" width="{w}" height="50" fill="{ENCRE}"/>'
              + texte(x + w / 2, y0 - LANE + 25, l1 + ',', 17, 700, SAFFRAN, 'middle')
              + texte(x + w / 2, y0 - LANE + 46, l2, 17, 700, SAFFRAN, 'middle'))
    return s


def col_derriere(y0, haut, bas, pastilles=()):
    """Deux étages : en haut ce qu'on lit (document), en bas les données (cylindre)."""
    x, w = C4[0], C4[1] - C4[0] - 4
    h_haut = 106
    s = document(x, y0, w, h_haut)
    t, th = bloc_texte(x + 18, y0 + 34, haut[0], w - 50, 22, 700, ENCRE, famille=TITRE)
    st, _ = bloc_texte(x + 18, y0 + 40 + th, haut[1], w - 36, 18, 400, DOUCE)
    s += t + st
    yb = y0 + h_haut + 18
    hb = BODY_H - h_haut - 18
    s += base(x, yb, w, hb)
    t, th = bloc_texte(x + 18, yb + 46, bas[0], w - 36, 22, 700, ENCRE, famille=TITRE)
    st, sh = bloc_texte(x + 18, yb + 50 + th, bas[1], w - 36, 18, 400, DOUCE)
    s += t + st
    if pastilles:  # rangées, en grille régulière : l'ordre
        py = yb + 50 + th + sh - 8
        px = x + 18
        for p in pastilles:
            g, pw = pastille(px, py, p, 17)
            if px + pw > x + w - 10:
                px, py = x + 18, py + 36
                g, pw = pastille(px, py, p, 17)
            s += g
            px += pw + 8
    return s


# ---------------------------------------------------------------- bandes

def entete_bande(y, titre):
    return (f'<line x1="0" y1="{y}" x2="{W}" y2="{y}" stroke="{ENCRE}" stroke-width="3"/>'
            + texte(0, y + 40, titre, 31, 700, ENCRE, 'start', TITRE)), 58


def bande_web(y):
    s, h = entete_bande(y, '1. Le web classique')
    y0 = y + h + LANE
    s += liaisons(y0)
    s += col_personne(y0, 'Vous', 'l’internaute')
    s += col_client(y0, 'Navigateur = le client', 'Chrome, Firefox, Safari…')
    s += fleche(C2[1] + 4, C3[0] - 6, y0 + BODY_H / 2, ('HTTP,', 'la langue commune'))
    s += col_serveur(y0, 'Serveur web = le serveur', '(par exemple, celui de la banque)',
                     ['vérifie qui vous êtes', 'applique les règles du site', 'garde une trace de chaque action'])
    s += col_derriere(y0, ('Pages HTML = ce qu’on lit', 'pages, articles, aide'),
                      ('API = les données', 'comptes, paiement, stock'))
    p, ph = phrase(y0 + BODY_H + 46, [
        ('N’importe quel navigateur ouvre n’importe quel site, parce qu’ils parlent la même langue. '
         'Et le navigateur n’entre jamais lui-même dans la base :', False),
        ('c’est le serveur qui décide', True), ('ce qu’on voit et ce qu’on fait.', False)])
    return s + p, h + LANE + BODY_H + 46 + ph


def bande_sans(y):
    s, h = entete_bande(y, '2. L’IA aujourd’hui : un client, pas de serveur')
    y0 = y + h + LANE
    s += liaisons(y0, serveur=False)
    s += col_personne(y0, 'Le salarié')
    s += col_client(y0, 'Assistant IA = le client MCP', 'Claude, ChatGPT, Le Chat…')
    s += fleche(C2[1] + 4, C3[0] - 6, y0 + BODY_H / 2, ('un connecteur', 'à la fois'), pointilles=True)
    # Pas de serveur : à sa place et jusqu'au bord, le harnais bricolé, cadre sans fond.
    x, w = C3[0], W - C3[0] - 2
    s += boite(x, y0, w, BODY_H, fond='none', trait=2.5, ombre=0, pointilles=True)
    s += texte(x + 20, y0 + 36, 'Le harnais, monté par chaque salarié dans son assistant', 20, 700, ENCRE,
               famille=TITRE)
    # Étage haut : des feuilles empilées de travers, et le texte.
    yh = y0 + 54
    for i, (dx, dy, r) in enumerate([(0, 6, -6), (10, 0, 4), (4, 10, -1)]):
        s += (f'<g transform="rotate({r} {x + 52} {yh + 50})">'
              + document(x + 24 + dx, yh + 12 + dy, 56, 72, fond=BLANC) + '</g>')
    t, _ = bloc_texte(x + 116, yh + 38, 'Contexte : consignes et documents copiés-collés, conversation après '
                      'conversation', w - 140, 20, 400, ENCRE)
    s += t
    s += f'<line x1="{x + 20}" y1="{y0 + 160}" x2="{x + w - 20}" y2="{y0 + 160}" stroke="{ENCRE}" ' \
         f'stroke-width="1.5" stroke-dasharray="5 5"/>'
    # Étage bas : le texte, puis huit pastilles en vrac.
    t, _ = bloc_texte(x + 20, y0 + 192, 'Données : une foison de connecteurs, branchés un à un', w - 40, 20,
                      400, ENCRE)
    s += t
    vrac = [('Drive', 0, 0, -6), ('Gmail', 100, 14, 5), ('Pennylane', 205, -2, -3), ('CRM', 355, 12, 8),
            ('Slack', 445, -4, -5), ('Notion', 470, 50, 4), ('Logiciel métier', 30, 52, 3),
            ('… et d’autres', 260, 50, -4)]
    for t_, dx, dy, r in vrac:
        g, _ = pastille(x + 22 + dx, y0 + 212 + dy, t_, 17, r)
        s += g
    p, ph = phrase(y0 + BODY_H + 46, [
        ('Chaque salarié se fait son harnais : les connecteurs vivent dans son assistant, sans droits communs '
         'ni trace, et', False), ('tout est à refaire', True), ('si on change d’assistant. Il manque le serveur.',
                                                                 False)])
    return s + p, h + LANE + BODY_H + 46 + ph


def bande_avec(y):
    s, h = entete_bande(y, '3. L’IA avec oto : un serveur, comme pour le web')
    y0 = y + h + LANE
    s += liaisons(y0)
    s += col_personne(y0, 'Le salarié')
    s += col_client(y0, 'Assistant IA = le client MCP', 'Claude, ChatGPT, Le Chat…')
    s += fleche(C2[1] + 4, C3[0] - 6, y0 + BODY_H / 2, ('MCP,', 'la langue commune'))
    s += col_serveur(y0, 'oto = le serveur MCP de l’entreprise', None,
                     ['vérifie qui demande, et pour qui', 'applique les procédures de l’entreprise',
                      'garde une trace de chaque action'],
                     accent=True, mention='La brique nouvelle, l’innovation d’Otomata')
    s += col_derriere(y0, ('Contexte = le HTML', 'procédures, règles, savoir de l’entreprise'),
                      ('Données = les API', 'connecteurs maîtrisés par oto'),
                      pastilles=('Compta', 'CRM', 'Messagerie', 'Métier'))
    p, ph = phrase(y0 + BODY_H + 46, [
        ('Comme un serveur web sert ses pages et ses API, oto sert', False), ('le contexte', True),
        ('de l’entreprise et ouvre', False), ('ses données,', True),
        ('selon les droits de chacun et avec une trace. N’importe quel assistant s’y branche.', False)])
    return s + p, h + LANE + BODY_H + 46 + ph


# ---------------------------------------------------------------- assemblage

M = 28  # marge blanche autour


def svg(corps, h, titre):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-M} {-M} {W + 2 * M} {h + 2 * M}" '
            f'width="{W + 2 * M}" height="{h + 2 * M:.0f}" role="img" aria-label="{esc(titre)}">'
            f'<title>{esc(titre)}</title>'
            f'<rect x="{-M}" y="{-M}" width="{W + 2 * M}" height="{h + 2 * M}" fill="{BLANC}"/>'
            f'{corps}</svg>\n')


def complet():
    s = texte(0, 44, 'oto, c’est le serveur web de l’IA', 46, 700, ENCRE, famille=TITRE)
    c, ch = phrase(92, [('Le parallèle : l’assistant IA est le navigateur (le client), MCP joue le rôle de HTTP, '
                         'et oto celui du serveur web. Le contexte de l’entreprise tient la place des pages HTML, '
                         'ses données celle des API. Aujourd’hui, l’IA fonctionne sans serveur : oto est la brique '
                         'qui manque.', False)], taille=23)
    s += c
    y = 92 + ch + 24
    for f in (bande_web, bande_sans, bande_avec):
        b, bh = f(y)
        s += b
        y += bh + 34
    return svg(s, y - 34, 'oto, c’est le serveur web de l’IA')


def seule(f, titre):
    b, bh = f(0)
    return svg(b, bh, titre)


if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    p = '2026-12-03-schema-web-ia'
    (out / f'{p}-complet.svg').write_text(complet(), encoding='utf-8')
    (out / f'{p}-1-web.svg').write_text(seule(bande_web, 'Le web classique'), encoding='utf-8')
    (out / f'{p}-2-ia-sans-oto.svg').write_text(seule(bande_sans, 'L’IA aujourd’hui'), encoding='utf-8')
    (out / f'{p}-3-ia-avec-oto.svg').write_text(seule(bande_avec, 'L’IA avec oto'), encoding='utf-8')
    print(out)
