# Mata Cowork — règles d'usage des composants

Piste B « le papier et l'encre mer », retenue par Alexis le 04/12/2026. Les valeurs sont dans
`tokens.json` (même dossier) ; ici, comment on s'en sert. Maquette de référence de l'accueil :
<https://claude.ai/artifact/Lim7m3FjWrPP17Qs3yiYxx> (artboard B).

## Le principe
La page est du **papier crème**, le texte de l'**encre bleu nuit**. La structure ne porte pas de
couleur vive : le saffran, le terra, l'olive et le bleu mer vivent dans les **affiches**. Une page
tient sur trois surfaces : la page (`color-fond`), la bande (`color-bande`) qui rythme la lecture,
et un seul bloc nuit (`color-nuit`) pour l'appel principal.

## Le nom et le logo
- On écrit toujours **« Mata Cowork »**, en deux mots, dans le texte comme dans le logo. « Mata »
  seul n'est pas la marque.
- En-tête : `mata-cowork-logo.svg`, 26 à 30 px de haut de capitale, jamais du texte recomposé.
  Sur la nuit : `mata-cowork-logo-sur-sombre.svg`.
- Le **mark** (demi-soleil sur l'horizon, carré nuit) sert au favicon, à l'icône et à l'avatar,
  pas à côté du logo. Le **médaillon** rond (`cowork-mark.svg`) reste aux affiches.
- Zone de protection autour du logo : la hauteur du demi-soleil. Ni ombre, ni contour, ni rotation.

## En-tête
Fond `color-fond` à 94 %, filet `color-encre-filet` dessous. Logo à gauche, navigation au centre
(Hanken 600, 15 px, casse normale, `color-texte`), un seul bouton plein à droite. Le lien actif est
souligné d'un filet saffran de 3 px (`trait-soleil`).

## Tête de page
Surtitre mono en capitales `color-repere` → titre Bricolage 800 (`titre-page`, sans ombre) → chapô
`color-texte-doux` 44 ch au plus → deux boutons. À droite, une affiche riso (rayon
`radius-affiche`, ombre `shadow-affiche`). Lieu et date : « centre de Marseille · ouverture en
février 2027 », jamais d'adresse, jamais de prix.

## Boutons
- **Plein** : fond `color-encre`, texte crème, 700, pilule. Un seul par écran visible.
- **Contour** : trait 2 px `color-encre`, texte `color-encre`, pilule.
- **Dans le bloc nuit** : fond saffran, texte `color-on-saffron`.
- Libellé écrit comme une phrase, la flèche `→` sur l'action principale.

## Cartes
Fond `color-papier` (blanc), rayon 8 px, `shadow-card` au repos, `shadow-pop` au survol, **pas de
bord**. En haut, l'affiche du sujet en 16:10, à fond perdu. Dessous : surtitre mono `color-repere`,
titre `titre-carte`, description `color-papier-texte-doux`, lien `color-papier-encre` avec `→`.
Les cartes se posent de préférence sur une bande `color-bande`.

## Programme (lignes)
Filet 2 px `color-encre` en tête de liste, puis une ligne par format : moment (mono capitales,
`color-repere`), titre (`titre-ligne`), description (`color-texte-doux`), séparées par un filet
`color-papier-filet`.

## Bloc nuit
Un seul par page : fond `color-nuit`, rayon 8 px. Surtitre `color-nuit-repere`, titre
`color-nuit-texte`, texte `color-nuit-texte-doux`, bouton plein saffran.

## Champs
Pilule, fond crème, bord 1 px ; libellé au-dessus en 700. Focus : halo `color-cobalt-soft`.
Erreur : texte `color-repere`, jamais le seul rouge.

## Pied de page
Bande `color-bande` ouverte par la ligne d'horizon bleu mer (`trait-horizon`, 5 px). Le logo en
grand à gauche ; à droite « centre de Marseille · ouverture février 2027 » et « un lieu Otomata ·
mata.work », en `color-texte-doux`.

## Ce qu'on ne fait pas
Pas de page en bleu (c'était la version du 14/10 au 04/12), pas d'ombre dure sur l'interface (elle
reste dans les affiches), pas de saffran en texte sur crème, pas d'emoji, pas de dégradé.
