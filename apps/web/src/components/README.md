# Bibliothèque de composants

Toutes les pages de l'app sont faites de ces briques. **Règle : on corrige ou on étend une
brique partagée, jamais une page.** Si un style est recopié à la main dans une page, il manque
une brique ici (ou une option à une brique existante).

## Direction artistique

- **Titres de section seulement** en Montserrat capitales grasses (`display-*`) ; titres de
  contenu (épreuve, article, nageur) en casse normale, Inter.
- **Texte et chiffres** en Inter ; chiffres alignés (`tabular-nums`).
- **Coins de 6 px** (`rounded-md`) partout.
- **Listes et tableaux sans cartes** : lignes séparées par un filet ou une alternance de fond.
- **Pas de composant noir** : l'encre (`ink`, marine) sert aux en-têtes et aux actions
  principales.
- Largeur maximale `max-w-xl` (576 px).
- Couleurs de niveau (départemental, régional, national, international) : toujours via
  `levelStyle(level)`, jamais en dur.

La page commerciale Découvrir (`app/decouvrir/`) peut s'écarter de la bibliothèque.

## `link.tsx` : liens

`Link` (`@/components/link`) remplace `next/link` partout (la règle de lint l'impose). Il ne
précharge pas les fiches nageur (`/nageur/…`) : le pare-feu Vercel limite chaque IP à
60 requêtes par minute sur ces pages, et le préchargement des longues listes de nageurs la
ferait dépasser à un visiteur qui fait défiler. Un `prefetch` explicite reste prioritaire.

## `ui.tsx` : briques de base

### En-tête de page

| Brique       | Usage                                                                                                                                                                                                                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PageHeader` | En-tête sombre de chaque page : `back` (lien retour), `aside` (mention à droite), `tiles` (rangée de cases collée en bas), `tabs` (onglets collés en bas), `feature` (bloc mis en avant sous le titre, de bord à bord : carrousel de Mes nageurs). La marge du bas se règle ici selon `tiles`/`tabs`, jamais sur le titre. |
| `PageTitle`  | Le `<h1>` d'une page dans son `PageHeader`, avec `sub` (ligne d'explication). Seule façon de titrer une page.                                                                                                                                                                                                              |
| `LevelChip`  | Pastille du niveau d'une compétition, au-dessus du titre.                                                                                                                                                                                                                                                                  |

### Sections et listes

| Brique                     | Usage                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SectionTitle`             | Titre de section en capitales ; `aside` (info à droite) ou `href` (toute la ligne ouvre la page complète, « Voir tout » + chevron).                                  |
| `DayHeading`               | Jour d'un programme (« Samedi 21 ») et sa mention à droite.                                                                                                          |
| `ListRow`                  | Ligne de liste cliquable : titre, détail, mention, chevron. Sans `href`, avec `onToggle` : ligne dépliable (`expanded`, `controls`), chevron vers le bas ou le haut. |
| `CompetitionCard`          | Compétition en **liste** (fiche nageur, club…) : case de niveau à gauche, lieu, détail, dates, bandeau `live` facultatif. Toujours dans un `CompetitionList`.        |
| `CompetitionList`          | Pile de `CompetitionCard` (marge et espacement).                                                                                                                     |
| `CompetitionTile`          | Compétition en **bloc** (grille de l'accueil). Ce sont les deux seules présentations d'une compétition.                                                              |
| `Chevron`                  | Chevron de navigation.                                                                                                                                               |
| `ExpandIcon`               | Icône plein écran (quatre coins), pour ouvrir en grand.                                                                                                              |
| `Notice`                   | Message sur fond clair (vide, source indisponible) ; `tone="warning"` ; `role` quand il répond à une action.                                                         |
| `Skeleton`, `SkeletonLine` | Chargement.                                                                                                                                                          |

Une section en **aperçu** (fiche nageur, administration) montre ses premières lignes sous un
`SectionTitle` avec `href` ; sa **page complète** reprend les mêmes lignes dans un
`FilterList` (`filter-list.tsx`) : champ de recherche (sans accents ni casse), compteur, liste.
`SwimmerFilter` en est la version pour les engagés.

### Cases et cartes

| Brique            | Usage                                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Tiles`, `Tile`   | Rangée de cases chiffrées (en-têtes, admin, épreuve dépliée) ; `wrap` : petit texte sur trois lignes au plus au lieu d'être rogné.                                               |
| `cardClass(tone)` | Carte de contenu (`neutral`, `objective` : voile bleu du coin haut droit, étendu sur la carte, `qualified`, `gold`, `silver`, `bronze`), texte encre même posée dans un en-tête. |
| `PoolBadge`       | Taille du bassin (25 m / 50 m).                                                                                                                                                  |
| `LockedCard`      | Aperçu flouté d'une analyse réservée, avec son action.                                                                                                                           |

### Direct

| Brique        | Usage                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------- |
| `LiveBand`    | Bandeau « en direct » d'une compétition.                                                                |
| `LiveStrip`   | Bande verte sous une carte ; `scroll` pour faire défiler le texte (même défilement que l'accueil).      |
| `StatusBadge` | Pastille d'état d'une épreuve ou d'une course : `live`, `open`, `published`, `soon`, `done`, `partial`. |

### Formulaires et actions

| Brique              | Usage                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `buttonClass(tone)` | Bouton de 48 px : `primary`, `secondary`, `outline`, `danger`, `accent` et `onInk` (sur fond encre). À poser sur un `<button>` ou un `<Link>`. |
| `SMALL_ACTION`      | Petite action en ligne (celle de `LockedCard`).                                                                                                |
| `QUIET_ACTION`      | Action discrète sans fond, texte secondaire et icône (« Ouvrir dans l'analyse »).                                                              |
| `inputClass`        | Champ de saisie.                                                                                                                               |

### Typographie (constantes de classes)

| Constante       | Usage                                          |
| --------------- | ---------------------------------------------- |
| `ITEM_TITLE`    | Titre d'un élément de liste (épreuve, nageur). |
| `ARTICLE_TITLE` | Titre d'un article (Nouveautés).               |
| `CLOCK`         | Heure de passage.                              |
| `RESULT_TIME`   | Temps réalisé.                                 |
| `DAY_ASIDE`     | Petite mention grise (date, ouverture).        |
| `THICK_RULE`    | Filet épais entre deux blocs.                  |

## `toggle.tsx` : choix

| Brique                         | Usage                                                                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Toggle` / `ToggleLinks`       | Bascule à deux options (état local / état dans l'URL). Un libellé trop long est rogné (« Engagem… »). `deep` sous un `PageHeader`. |
| `Segmented` / `SegmentedLinks` | Choix de 3 options et plus (2 options donnent un `Toggle`). Sous un en-tête, passer par `PageHeader tabs`.                         |
| `TabbedPage`                   | En-tête et onglets de contenus rendus côté serveur ; l'onglet choisi va dans l'ancre (`#international`), la page reste en cache.   |
| `SwapMark`                     | Rond « ⇄ » sur les jointures.                                                                                                      |

## `carousel.tsx` : carrousel

| Brique     | Usage                                                                                                                                                                                                                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Carousel` | Cartes une à une : défilement aimanté au doigt, points de pagination, avance automatique (5 s, en boucle) arrêtée au toucher, au survol, au clavier ou si l'animation est réduite. `onInk` sur fond encre (points clairs, marge de l'en-tête). Utilisé par le fil de Mes nageurs (`followed-feed.tsx`), posé dans `PageHeader feature`. |

## Progression

| Brique              | Fichier                  | Usage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Sparkline`         | `sparkline.tsx`          | Courbe des temps d'une épreuve ; `compact` : petite courbe d'une ligne de liste, `muted` : exemple grisé, `transitionName` : se change en une autre courbe.                                                                                                                                                                                                                                                                                                                                        |
| `ProgressionEvents` | `progression-events.tsx` | Épreuves d'un bassin en `ListRow` dépliables : une fois ouvertes, nombre de courses et lieu du record sous le titre, graphique dessous.                                                                                                                                                                                                                                                                                                                                                            |
| `ProgressionChart`  | `progression-chart.tsx`  | Courbe d'une épreuve sur toute la carrière, à la manière d'une appli de bourse : record en gros titre à droite (`figure-l`), courbe nue, grilles de qualification en filet pointillé discret, nom en lien discret vers la page Qualifications ; glisser le doigt fait suivre au titre la course touchée. `transition` : la petite courbe et le temps de la ligne s'y changent à l'ouverture (View Transitions) ; `action` : bouton entre les dates. Au doigt, la page ne défile pas sur la courbe. |

## Épreuves et frise

| Brique                                            | Fichier               | Usage                                                                                                    |
| ------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------- |
| `Sheet`, `SheetHeader`                            | `sheet.tsx`           | Fenêtre plein écran (épreuve) et son en-tête ; sans `onClose`, la croix est décorative.                  |
| `EventView`, `EventToggles`, `LaneLine`, `MEDALS` | `event-view.tsx`      | Séries et classement d'une épreuve, bascules séries/classement et engagement/résultat, ligne de couloir. |
| `TimelineRow`, `ResultTime`                       | `timeline-row.tsx`    | Ligne de la frise du jour J et temps avec son écart.                                                     |
| `NextRaceStrip`                                   | `next-race-strip.tsx` | « En compétition · 50 NL dans 15 min » sous une carte de compétition.                                    |

## Studio d'analyse (`studio/`)

Pages pleine largeur sous `/studio/[iuf]`, premium et jamais indexées. Les calculs sont dans
`packages/studio` (fonctions pures, testées) ; ici, seulement l'affichage. Le nageur, ses courses et
ses grilles sont chargés une fois par le `layout` (`useStudio`), les réglages vivent dans l'adresse
(`useUrlState`).

| Brique                                       | Fichier             | Usage                                                                                                                                                |
| -------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DataTable`                                  | `data-table.tsx`    | Tableau trié, colonnes au choix, export CSV, clavier. Une colonne = `value` (tri), `cell` (rendu), `text` (export), `from` (largeur minimale).       |
| `LevelChart`                                 | `level-chart.tsx`   | Courbes de temps (rapide en haut) : un à quatre nageurs, bande de niveau, temps visés, survol. Toujours accompagnée d'un tableau des mêmes chiffres. |
| `LapTable`                                   | `lap-table.tsx`     | Course portion par portion, seule ou face à une référence (barre rouge : temps perdu).                                                               |
| `LevelsTable`                                | `levels-table.tsx`  | Temps d'entrée dans le top 1, 5, 10, 25 et 50 %.                                                                                                     |
| `ProfileMap`                                 | `profile-map.tsx`   | Nages × distances, teinte selon la place en France.                                                                                                  |
| `TopPercent`, `Rank`, `Pending`              | `standing-cell.tsx` | Place française dans une cellule, et son attente.                                                                                                    |
| `WithPanel`                                  | `parts.tsx`         | Contenu et détail : panneau à droite sur grand écran, `Sheet` ailleurs.                                                                              |
| `ViewTitle`, `BlockTitle`, `Figures`, `Hint` | `parts.tsx`         | Titre de page, titre de bloc, chiffres clés, note de bas de bloc.                                                                                    |
| `Choice`, `Select`, `TimeField`              | `parts.tsx`         | Choix court en boutons joints, liste au-delà de cinq options, saisie d'un temps.                                                                     |
| `Delta`, `EventName`                         | `parts.tsx`         | Écart signé (vert : plus rapide), nom d'épreuve avec son bassin.                                                                                     |
| `Figures`, `RivalPicker`, `ClubsTable`       | `studio/`           | Chiffres clés (la dernière case remplit la ligne), rivaux du même âge prêts à comparer, clubs toutes épreuves réunies.                               |
| `ClubView`, `LocalRanks`, `CloseGridsTable`  | `studio/`           | Club du nageur (nageurs, épreuves, relais) ; rang dans le club, le département et la région ; qualifications proches des nageurs suivis.             |
| `useClub`, `areasOf`                         | `lib/studio/`       | Nageurs classés d'un club, lus une fois par visite, et sa région et son département.                                                                 |
| `useRankings`, `useHistories`                | `lib/studio/`       | Classements et historiques d'autres nageurs, lus une seule fois par visite.                                                                          |

## Ajouter ou modifier une brique

1. Chercher d'abord ici et dans `ui.tsx` : la brique existe peut-être déjà, ou il lui manque une
   option.
2. Modifier la brique partagée, puis vérifier les pages qui l'utilisent
   (`grep -rn NomDeLaBrique src`).
3. Mettre ce fichier à jour.
