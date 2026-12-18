/**
 * Nouveautés de l'app, affichées sur /nouveautes.
 *
 * Chaque PR visible pour l'utilisateur ajoute son entrée ici, EN TÊTE de la liste
 * (la plus récente d'abord). Ton : langage utilisateur, phrases courtes, chaleureux
 * et sportif ; pas de jargon technique, pas de numéro de PR, pas d'écriture inclusive.
 * Ce qui est purement interne (CI, outillage, refactor) n'a pas d'entrée, ou tient
 * dans une ligne « fiabilité ».
 */
export type ChangelogEntry = {
  /** Date de mise en ligne, "AAAA-MM-JJ" */
  date: string;
  /** Titre court */
  title: string;
  /** Ce qui change, une phrase par point */
  changes: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2026-12-19",
    title: "Le studio d'analyse est ouvert",
    changes: [
      "Depuis la progression d'un nageur, ouvrez le studio : toutes ses épreuves en un tableau, avec sa place parmi les Français de son âge.",
      "Pour chaque épreuve, sa courbe se compare au top 1, 5, 10 ou 25 % de son âge, et une projection indique quand viser la prochaine grille de qualification.",
      "La fourchette probable de la prochaine course, et les chances de battre le meilleur temps de l'année.",
      "Les passages montrent la portion où se perd le temps face aux dix meilleurs, et ceux à viser pour un objectif.",
      "Les classements de chaque âge depuis 2004, en France, dans votre région ou votre département ; et la place de votre club, toutes épreuves réunies.",
      "Une page pour votre club : qui nage quoi, le rang français de chacun à son âge, et le relais le plus rapide possible.",
      "Comparez jusqu'à quatre nageurs, aujourd'hui ou au même âge : le studio propose les rivaux les plus proches.",
      "Un bilan de chaque saison : progression, records battus et meilleure course.",
      "Les nageurs que vous suivez sont réunis : bilan de l'année, derniers records, qualifications à portée et meilleur relais possible.",
      "Le studio s'adapte au téléphone, et prend toute la place sur un ordinateur.",
    ],
  },
  {
    date: "2026-12-12",
    title: "Des notifications bien plus rapides pendant les compétitions",
    changes: [
      "Pendant une compétition, les nageurs que vous suivez sont vérifiés toutes les 5 minutes au lieu d'une fois par heure.",
      "Résultat, qualification en finale, séries publiées : vous êtes prévenu quelques minutes après LiveFFN.",
    ],
  },
  {
    date: "2026-12-06",
    title: "Vous savez quand le programme a été mis à jour",
    changes: [
      "Pendant une compétition en cours, l'en-tête indique depuis quand le programme et la liste des engagés ont été relus sur LiveFFN.",
    ],
  },
  {
    date: "2026-12-04",
    title: "De beaux aperçus quand vous partagez un lien",
    changes: [
      "Un lien de compétition, de club, de nageur ou de grille de qualification s'affiche avec sa propre image dans WhatsApp, Messages et sur les réseaux.",
      "Une carte de résultat partagée en lien montre le temps, la place, le record ou la qualification ; l'image à mettre en story reste au format vertical.",
      "Les compétitions et les clubs sont mieux décrits aux moteurs de recherche.",
    ],
  },
  {
    date: "2026-12-04",
    title: "Connexion avec Google",
    changes: [
      "Un bouton « Continuer avec Google » permet de se connecter ou de créer son compte en un geste.",
      "L'e-mail et le mot de passe restent possibles, comme avant.",
    ],
  },
  {
    date: "2026-12-03",
    title: "Des pages qui ne sautent plus",
    changes: [
      "Mes nageurs, sur l'accueil, garde sa place pendant le chargement : les compétitions ne descendent plus d'un coup.",
      "Le bouton Suivre, la progression, les qualifications, les résultats d'une course et les séries s'affichent d'abord en gris, à leur taille.",
      "Une fiche nageur ou la frise d'une compétition s'esquisse dès le toucher, le temps que les données arrivent.",
    ],
  },
  {
    date: "2026-12-03",
    title: "Plus léger à lire",
    changes: [
      "Le programme d'une compétition se lit plus facilement : les épreuves en texte normal, les résultats signalés par un simple sigle encadré.",
      "Les compétitions s'écrivent en minuscules (« Romans-sur-Isère ») dans les listes.",
      "La page Compte range ses groupes sous des bandeaux, comme les journées de compétition.",
      "Progression : une bascule pour passer du bassin de 25 m à celui de 50 m.",
      "Sur la fiche nageur, l'aperçu des qualifications ouvre ses qualifications, et non la grille générale.",
    ],
  },
  {
    date: "2026-12-03",
    title: "Connexion plus rapide",
    changes: [
      "Le téléphone propose de lui-même l'e-mail et le mot de passe enregistrés pour Intothepool.",
      "Les messages d'erreur de connexion sont lus par les lecteurs d'écran.",
    ],
  },
  {
    date: "2026-12-02",
    title: "Un compte plus simple",
    changes: [
      "La page Compte tient en deux groupes : l'app (qualifications, nouveautés, installation) et les paramètres.",
      "La suppression du compte se trouve dans Compte et données, à l'abri d'un geste malheureux.",
      "Un style plus léger : moins de capitales et de gras dans les listes.",
    ],
  },
  {
    date: "2026-12-02",
    title: "Médailles et qualifications à l'honneur",
    changes: [
      "Les moments de la saison, ce sont désormais les médailles et les qualifications aux championnats.",
      "Les records restent sur les courbes de Progression, les finales sur la frise de chaque compétition.",
      "Nouveau dans l'offre premium : la section Qualifications de la fiche nageur montre l'épreuve cible, la plus proche du temps de qualification.",
      "Sa page complète montre, pour chaque championnat, une grille nage par distance : qualifié, ou le temps qui manque.",
      "Pas encore nagé en 50 m cette saison ? L'écart se mesure à son record, d'après l'historique FFN.",
      "Les grilles de qualification tiennent en un seul tableau, une ligne par épreuve et une colonne par âge.",
    ],
  },
  {
    date: "2026-12-02",
    title: "Un seul geste pour basculer",
    changes: [
      "Partout où l'app propose deux choix (séries ou classement, engagement ou résultat, dames ou messieurs, compétitions ou nageurs d'un club), une double flèche sur la jointure rappelle qu'on passe de l'un à l'autre.",
    ],
  },
  {
    date: "2026-12-02",
    title: "Une nouvelle page Découvrir",
    changes: [
      "La page Découvrir montre l'app en images : la frise du jour de compétition, les notifications, les cartes à partager et la progression.",
      "La recherche est directement en haut de la page, avec un bouton pour installer l'app sur l'écran d'accueil.",
      "Un bouton pour envoyer la page aux familles de votre club.",
      "Le lien de la page s'affiche avec un bel aperçu quand vous le partagez dans une messagerie.",
      "Le nom Intothepool, en haut à gauche, ouvre désormais cette page ; l'onglet Accueil mène toujours à la recherche.",
    ],
  },
  {
    date: "2026-12-01",
    title: "Prêt pour la grande ouverture",
    changes: [
      "Une page Découvrir présente l'app en quelques lignes : à partager à votre club et aux autres parents.",
      "Vous pouvez supprimer votre compte vous-même, depuis la page Compte : tout est effacé aussitôt.",
      "Le texte suit la taille choisie dans les réglages de votre navigateur.",
      "L'accueil et les fiches nageurs s'ouvrent plus vite, surtout quand le réseau est faible au bord du bassin.",
      "Fiabilité : sécurité renforcée et mesure d'audience anonyme, sans cookie.",
    ],
  },
  {
    date: "2026-12-01",
    title: "Les qualifications aux championnats",
    changes: [
      "Les grilles de qualification des championnats de France, par âge et par épreuve, sur une page dédiée.",
      "Dans la progression d'un nageur : les épreuves où il est qualifié, et le temps qui lui manque ailleurs.",
      "Une qualification devient un moment de la saison, et sa carte à partager l'affiche.",
      "Les médailles et les qualifications ont aussi leur carte à partager, pas seulement les records.",
    ],
  },
  {
    date: "2026-11-30",
    title: "Vos notifications, à votre main",
    changes: [
      "Une page Notifications dans le compte réunit tout : l'activation sur l'appareil, vos propres courses et les nageurs que vous suivez.",
      "Nageur ? Vos courses ont leurs propres réglages, à part de ceux des nageurs suivis.",
      "Vous suivez beaucoup de monde ? Coupez les notifications d'un nageur sans arrêter de le suivre.",
      "Dans Mes nageurs, le bouton ⋯ de chaque nageur permet de couper ses notifications ou de le déplacer dans la liste.",
      "Vos premiers nageurs s'affichent sur l'accueil, au-dessus des compétitions.",
      "La page Compte s'organise en sections claires, et le guide d'installation s'y rouvre à tout moment.",
    ],
  },
  {
    date: "2026-11-30",
    title: "Une fiche nageur plus claire",
    changes: [
      "La fiche nageur s'organise en trois aperçus : Compétitions, Moments et Progression. Chaque titre ouvre la page complète.",
      "Toutes les compétitions d'un nageur sur une seule page.",
      "Les moments de la saison se filtrent : records, podiums, finales, bassin.",
      "Le bouton Retour ramène vraiment à la page d'où vous venez.",
      "L'aperçu Progression montre les courbes des épreuves récentes.",
      "Le bouton Suivi change de couleur quand vous suivez le nageur.",
      "Dans la barre du haut, Recherche devient Accueil.",
      "Les catégories s'écrivent en âges : « 13 ans et moins » plutôt que « U13 ».",
      "Un record précise son bassin, 25 m ou 50 m.",
      "La carte à partager s'ouvre depuis votre propre fiche de nageur, pour un record ou une finale, même pendant la compétition.",
      "L'icône de l'app n'est plus rognée sur l'écran d'accueil.",
      "Le guide d'installation se résume à deux gestes : toucher le bandeau pour voir les étapes, ou le fermer.",
    ],
  },
  {
    date: "2026-11-30",
    title: "Installez l'app en quelques gestes",
    changes: [
      "Sur téléphone, un petit guide montre comment ajouter Intothepool à l'écran d'accueil, étape par étape, selon votre appareil.",
      "Sur iPhone, c'est la clé pour recevoir les notifications de vos nageurs.",
      "Sur iPhone, le bouton Installer de la page Compte le rouvre à tout moment.",
    ],
  },
  {
    date: "2026-11-30",
    title: "Les séries des compétitions terminées",
    changes: [
      "Sur une compétition terminée, « Voir la série » et « Voir la finale » sont de retour sous chaque course.",
      "Dans la vue d'épreuve, une double flèche montre qu'on bascule d'un toucher entre Séries et Classement, Engagement et Résultat.",
      "Fiabilité : les compétitions dont le programme n'est pas encore publié sont de nouveau suivies normalement.",
    ],
  },
  {
    date: "2026-11-29",
    title: "Des notifications sur mesure",
    changes: [
      "Dix notifications pour vivre la compétition de vos nageurs : engagement, programme, veille, séries publiées, « nage bientôt », résultat, qualification, finale composée, bilan de la journée et résultats officiels.",
      "Record personnel, podium, qualification en finale : vous le savez dès que c'est publié.",
      "Plusieurs nageurs suivis dans la même compétition ? Un seul message les regroupe.",
      "Heures calmes de 22 h à 7 h : seuls les résultats et les qualifications vous réveillent.",
      "À l'inscription, dites si vous êtes nageur : votre fiche est suivie d'office et les notifications réglées pour vous. Chaque type se désactive dans Compte.",
    ],
  },
  {
    date: "2026-11-29",
    title: "La carte de résultat à partager",
    changes: [
      "Une belle carte au format story pour chaque course : temps, place, points et badge « Record personnel ».",
      "Sur téléphone, « Partager » envoie l'image directement dans vos stories ou vos messageries.",
      "Les moments de la saison s'affichent sur la fiche nageur : records battus, podiums, finales.",
      "Dans la progression, chaque record indique sa date et son lieu.",
    ],
  },
  {
    date: "2026-11-29",
    title: "Une recherche tout-en-un et les médailles par club",
    changes: [
      "Une seule barre pour trouver un nageur, une compétition ou un club, même avec une faute de frappe.",
      "Nouvel onglet « Médailles » sur chaque compétition : le classement des clubs, dès le premier jour.",
      "Les liens vers un résultat restent valables, du direct jusqu'aux résultats officiels.",
      "Les pages des compétitions et des clubs se trouvent maintenant sur les moteurs de recherche. Les fiches des nageurs, elles, restent discrètes.",
    ],
  },
  {
    date: "2026-11-29",
    title: "L'app s'installe sur votre téléphone",
    changes: [
      "Ajoutez Intothepool à votre écran d'accueil : elle s'ouvre comme une vraie app.",
      "Les pages déjà vues restent consultables sans réseau, pratique dans les gradins.",
      "Premières notifications : « nage à 14h49 » avec série et couloir, puis le temps et la place dès le résultat.",
      "Les notifications se règlent depuis la page Compte.",
    ],
  },
  {
    date: "2026-11-29",
    title: "Votre compagnon de compétition",
    changes: [
      "Sur l'accueil, la prochaine course de chacun de vos nageurs : épreuve, série, couloir, heure et compte à rebours.",
      "Pendant une compétition, tout se met à jour tout seul : programme, frise et résultats.",
      "La section « Mes nageurs en compétition » vous attend sur l'accueil.",
      "Nouvelles pages club : nageurs, compétitions en cours, à venir et passées. Le club d'un nageur mène à sa page.",
    ],
  },
  {
    date: "2026-11-29",
    title: "Les épreuves en grand",
    changes: [
      "Chaque épreuve s'ouvre en plein écran : toutes les séries, le classement, les engagements et les résultats, même partiels.",
      "Depuis la frise d'un nageur, la vue se centre sur sa série, sa ligne surlignée.",
      "Podium en or, argent et bronze, écart à l'engagement en vert ou en rouge.",
      "Les temps de passage se déplient d'un toucher.",
      "Catégories en clair : « 15 ans et moins » plutôt que « U15 ».",
      "Sur l'accueil, chaque compétition affiche son état : en cours, publiée ou bientôt.",
    ],
  },
  {
    date: "2026-11-29",
    title: "Le programme et les engagés de chaque compétition",
    changes: [
      "Nouvelle page compétition : le programme jour par jour, épreuve par épreuve.",
      "Un toucher sur une épreuve affiche le classement si elle est nagée, sinon la composition des séries.",
      "La liste des engagés, à filtrer par nom ou par club.",
    ],
  },
  {
    date: "2026-11-29",
    title: "Un nouveau look et une frise plus claire",
    changes: [
      "Toute l'app adopte la nouvelle identité Intothepool : plus lisible, pensée d'abord pour le téléphone.",
      "Navigation en haut de l'écran et un vrai pied de page.",
      "La frise d'un nageur relie toutes ses courses, journée après journée, avec un repère « Maintenant ».",
      "Les finales possibles apparaissent dès le départ, puis se confirment ou passent en grisé selon la qualification.",
      "Le résultat est souligné en vert si le nageur bat son temps d'engagement, en rouge sinon.",
    ],
  },
  {
    date: "2026-11-29",
    title: "Des données plus fraîches et plus fiables",
    changes: [
      "Les compétitions en cours sont mises à jour en priorité, puis celles de la semaine.",
      "La page d'une compétition indique l'heure de la dernière mise à jour, ou « résultats définitifs ».",
      "Fiabilité : la synchronisation avec LiveFFN est plus régulière et plus économe.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Mentions légales et retrait d'un nageur",
    changes: [
      "Une page claire sur l'origine des données, les cookies et vos droits.",
      "Un nageur peut demander à ne plus apparaître sur le site.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Suivez vos nageurs",
    changes: [
      "Bouton « Suivre » sur chaque fiche et page « Mes nageurs » : vos nageurs, leur prochaine compétition.",
      "Leur historique reste à jour automatiquement.",
      "Les courses se lisent tour par tour : séries, puis finales.",
      "Dans une série, basculez entre temps d'engagement et temps réalisé, par couloir ou par classement.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Comptes et progression",
    changes: [
      "Créez votre compte en quelques secondes.",
      "Pour chaque épreuve, la progression d'un nageur : records successifs, courbe des temps et progrès sur 12 mois.",
      "Tout l'historique des performances est repris d'Extranat.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Les séries et les résultats en direct",
    changes: [
      "« Voir la série » : la composition de la série du nageur, avec les vrais couloirs.",
      "Le résultat de chaque épreuve nagée apparaît dès sa publication : temps, place, points, qualification et passages.",
      "Fiabilité : le site se protège des abus pour rester rapide pour tous.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Intothepool fait peau neuve",
    changes: [
      "Une toute nouvelle version, plus rapide et plus fiable.",
      "Recherche instantanée d'un nageur dès 3 lettres, même sans accents.",
      "Fiche nageur : compétitions à venir et terminées.",
      "Page compétition : engagements en direct, puis résultats archivés pour toujours.",
      "La consultation reste libre, sans compte.",
    ],
  },
  {
    date: "2026-01-11",
    title: "Les premières longueurs",
    changes: [
      "Première version d'Intothepool : la fiche d'un nageur avec ses engagements et ses résultats.",
      "Les séries de chaque épreuve et les temps de qualification de la compétition.",
      "Une frise pour suivre la journée d'un nageur.",
    ],
  },
];
