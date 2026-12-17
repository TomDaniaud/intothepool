import type { QualificationGrid } from "@intothepool/ffn";

/**
 * Temps de sélection en équipe de France pour les championnats d'Europe et du monde, recopiés
 * du document de la FFN « Critères de sélection 2027 » (natation course, mis à jour le
 * 23 octobre 2026). Extranat ne publie que les grilles nationales : celles-ci sont saisies à la
 * main, à reprendre chaque saison. Les championnats d'Europe en petit bassin n'y figurent pas
 * encore (critères annoncés une fois le programme connu).
 */
export const SELECTION_CRITERIA_URL = "https://www.ffnatation.fr/criteres-de-selection";

/** Saison des critères (2027 = 2026-2027) */
export const INTERNATIONAL_SEASON = 2027;

export interface InternationalGrid extends QualificationGrid {
  scope: "monde" | "europe";
  place: string;
  dates: string;
  /** Âges admis, en clair */
  ages: string | null;
  /** Comment se lit la grille : une phrase par colonne ou par règle */
  rules: string[];
}

type Stroke = QualificationGrid["sections"][number]["rows"][number]["stroke"];

const STROKES: Record<string, Stroke> = {
  NL: "NL",
  DOS: "DOS",
  BR: "BRASSE",
  PAP: "PAP",
  "4N": "4N",
};

function toCs(value: string): number {
  const m = /^(?:(\d+):)?(\d{1,2})\.(\d{2})$/.exec(value);
  if (!m) throw new Error(`Temps illisible : ${value}`);
  return (Number(m[1] ?? 0) * 60 + Number(m[2])) * 100 + Number(m[3]);
}

/**
 * Tableau saisi comme dans le document : « 50 NL  24.65 24.56 | 21.83 21.69 », dames à gauche
 * du « | », messieurs à droite, une valeur par colonne.
 */
function sections(
  table: string,
  columns: QualificationGrid["sections"][number]["columns"],
  quota: number | null,
): QualificationGrid["sections"] {
  const rows = table
    .trim()
    .split("\n")
    .map((line) => {
      const [event = "", women = "", men = ""] = line.trim().split(/\s{2,}|\s*\|\s*/);
      const [distance, stroke] = event.split(" ");
      const code = STROKES[stroke ?? ""];
      if (!code) throw new Error(`Épreuve illisible : ${line}`);
      const cells = (times: string) => {
        const values = times.trim().split(/\s+/);
        if (values.length !== columns.length) throw new Error(`Colonnes en trop : ${line}`);
        return values.map((t) => ({ timeCs: toCs(t), quota }));
      };
      return { distance: Number(distance), stroke: code, women: cells(women), men: cells(men) };
    });
  return [
    {
      gender: "F",
      columns,
      rows: rows.map((r) => ({ distance: r.distance, stroke: r.stroke, cells: r.women })),
    },
    {
      gender: "M",
      columns,
      rows: rows.map((r) => ({ distance: r.distance, stroke: r.stroke, cells: r.men })),
    },
  ];
}

const open = (label: string) => ({ label, minBirthYear: null, maxBirthYear: null });
const born = (label: string, min: number, max: number) => ({
  label: `${label}(${min} - ${max})`,
  minBirthYear: min,
  maxBirthYear: max,
});

export const INTERNATIONAL_GRIDS: InternationalGrid[] = [
  {
    id: "monde-2027",
    name: "Championnats du monde",
    scope: "monde",
    season: INTERNATIONAL_SEASON,
    poolSize: 50,
    place: "Budapest (HUN)",
    dates: "du 10 au 18 juillet 2027",
    ages: null,
    rules: [
      "T1 : temps à réaliser en finale A des championnats de France Élite (Dunkerque, du 29 mai au 3 juin), en séries pour les 800 et 1500 nage libre. La participation à ces championnats est obligatoire.",
      "T2 : meilleur temps réalisé du 1er septembre 2026 au 23 mai 2027, sur une compétition au calendrier World Aquatics ; un seul nageur par épreuve peut être retenu ainsi.",
      "Les deux meilleures performances de chaque épreuve sont proposées à la sélection.",
    ],
    sections: sections(
      `
      50 NL     24.65 24.56 | 21.83 21.69
      100 NL    53.61 53.60 | 48.08 47.86
      200 NL    1:57.26 1:56.43 | 1:46.26 1:45.83
      400 NL    4:07.70 4:06.27 | 3:46.68 3:45.46
      800 NL    8:26.71 8:26.71 | 7:48.66 7:47.04
      1500 NL   16:09.09 16:08.65 | 14:59.09 14:51.62
      50 DOS    27.72 27.57 | 24.61 24.53
      100 DOS   59.86 59.49 | 53.59 53.00
      200 DOS   2:10.07 2:08.95 | 1:56.79 1:56.05
      50 BR     30.35 30.35 | 27.01 26.93
      100 BR    1:06.79 1:06.10 | 59.49 59.27
      200 BR    2:23.91 2:23.49 | 2:09.68 2:09.35
      50 PAP    25.75 25.62 | 23.04 22.91
      100 PAP   57.62 57.38 | 51.36 51.06
      200 PAP   2:08.43 2:08.15 | 1:55.68 1:54.69
      200 4N    2:11.47 2:09.90 | 1:57.94 1:57.54
      400 4N    4:38.53 4:37.33 | 4:12.50 4:11.52
      `,
      [open("T1(France Élite)"), open("T2(saison)")],
      2,
    ),
  },
  {
    id: "europe-u23-2027",
    name: "Championnats d'Europe U23",
    scope: "europe",
    season: INTERNATIONAL_SEASON,
    poolSize: 50,
    place: "Istanbul (TUR)",
    dates: "du 19 au 23 juin 2027",
    ages: "19 à 23 ans (nés de 2004 à 2008)",
    rules: [
      "Temps à réaliser du 1er janvier au 13 mai 2027 ; quatre nageurs au plus par épreuve.",
      "Standard A : les deux premiers nageurs de chaque épreuve sous ce temps, sans restriction d'âge.",
      "Standard B : deux places réservées aux deux premiers nageurs de 19 et 20 ans (nés en 2007 et 2008) sous ce temps.",
    ],
    sections: sections(
      `
      50 NL     25.06 25.46 | 22.22 22.51
      100 NL    54.62 55.37 | 48.97 49.66
      200 NL    1:58.88 2:00.04 | 1:47.87 1:49.11
      400 NL    4:11.27 4:12.66 | 3:48.94 3:50.98
      800 NL    8:32.32 8:36.44 | 7:53.41 7:58.74
      1500 NL   16:23.18 16:34.86 | 15:07.69 15:17.00
      50 DOS    28.10 28.40 | 25.06 25.32
      100 DOS   1:00.63 1:01.34 | 54.28 54.87
      200 DOS   2:11.58 2:13.05 | 1:59.21 2:00.29
      50 BR     30.95 31.32 | 27.49 27.80
      100 BR    1:07.54 1:08.60 | 1:00.30 1:01.21
      200 BR    2:26.06 2:27.64 | 2:11.41 2:13.15
      50 PAP    26.22 26.40 | 23.47 23.80
      100 PAP   58.78 59.48 | 52.26 53.00
      200 PAP   2:11.16 2:12.26 | 1:57.46 1:58.97
      200 4N    2:13.43 2:15.33 | 1:59.97 2:00.35
      400 4N    4:42.95 4:45.71 | 4:17.03 4:20.47
      `,
      [born("A", 2004, 2008), born("B", 2007, 2008)],
      2,
    ),
  },
  {
    id: "europe-juniors-2027",
    name: "Championnats d'Europe juniors",
    scope: "europe",
    season: INTERNATIONAL_SEASON,
    poolSize: 50,
    place: "Bjelovar (CRO)",
    dates: "du 29 juin au 4 juillet 2027",
    ages: "14 à 18 ans (nés de 2009 à 2013)",
    rules: [
      "Temps à réaliser aux championnats de France U18 (du 27 avril au 2 mai), en finale A uniquement (en séries pour les 800 et 1500 nage libre) ; quatre nageurs au plus par épreuve.",
      "Standard A : sans restriction d'âge.",
      "Standard B : pour compléter les places restantes, nageurs de 14 à 16 ans (nés de 2011 à 2013).",
    ],
    sections: sections(
      `
      50 NL     25.85 25.91 | 22.81 22.93
      100 NL    56.16 56.69 | 50.19 50.58
      200 NL    2:01.83 2:03.14 | 1:50.17 1:51.44
      400 NL    4:16.52 4:18.32 | 3:53.76 3:57.08
      800 NL    8:43.58 8:53.84 | 8:06.70 8:11.69
      1500 NL   16:50.28 17:01.35 | 15:30.19 15:40.24
      50 DOS    28.78 29.18 | 25.77 26.10
      100 DOS   1:02.53 1:03.20 | 56.02 56.53
      200 DOS   2:15.37 2:18.95 | 2:01.88 2:04.25
      50 BR     31.80 32.18 | 28.12 28.40
      100 BR    1:10.07 1:11.00 | 1:02.58 1:03.24
      200 BR    2:31.34 2:34.11 | 2:16.01 2:18.03
      50 PAP    27.14 27.43 | 24.12 24.48
      100 PAP   1:00.63 1:01.47 | 53.94 54.41
      200 PAP   2:14.07 2:17.08 | 2:01.66 2:03.00
      200 4N    2:18.21 2:19.63 | 2:03.93 2:05.16
      400 4N    4:51.60 4:54.81 | 4:25.54 4:27.92
      `,
      [born("A", 2009, 2013), born("B", 2011, 2013)],
      4,
    ),
  },
  {
    id: "monde-juniors-2027",
    name: "Championnats du monde juniors",
    scope: "monde",
    season: INTERNATIONAL_SEASON,
    poolSize: 50,
    place: "Lieu à déterminer",
    dates: "dates à déterminer",
    ages: "14 à 18 ans (nés de 2009 à 2013)",
    rules: [
      "Temps à réaliser aux championnats de France U18 (du 27 avril au 2 mai) ; deux nageurs au plus par épreuve.",
      "Places restées libres : complétées avec les temps réalisés aux championnats d'Europe juniors (Bjelovar, du 29 juin au 4 juillet).",
      "La participation de l'équipe de France dépend encore du lieu retenu.",
    ],
    sections: sections(
      `
      50 NL     25.64 | 22.71
      100 NL    56.02 | 50.05
      200 NL    2:01.30 | 1:49.62
      400 NL    4:13.57 | 3:52.05
      800 NL    8:38.75 | 8:01.85
      1500 NL   16:43.53 | 15:23.33
      50 DOS    28.68 | 25.62
      100 DOS   1:01.70 | 55.63
      200 DOS   2:14.05 | 2:01.13
      50 BR     31.65 | 28.06
      100 BR    1:09.49 | 1:01.65
      200 BR    2:29.44 | 2:14.98
      50 PAP    26.76 | 24.01
      100 PAP   1:00.06 | 53.36
      200 PAP   2:12.33 | 1:59.63
      200 4N    2:16.14 | 2:01.57
      400 4N    4:48.93 | 4:22.04
      `,
      [born("14-18 ans", 2009, 2013)],
      2,
    ),
  },
];

export const findInternationalGrid = (id: string) => INTERNATIONAL_GRIDS.find((g) => g.id === id);

/**
 * Grilles internationales ramenées à une colonne par tranche d'âge, pour situer un nageur
 * (`qualificationStatus` prend la première colonne qui couvre son année de naissance) : le
 * standard le plus large qui lui est ouvert, ou T2 pour les Mondiaux (temps réalisé n'importe
 * où dans la saison, T1 ne comptant qu'en finale des France Élite).
 */
const SWIMMER_COLUMNS: Record<
  string,
  Array<{ from: number; label: string; minBirthYear: number | null; maxBirthYear: number | null }>
> = {
  "monde-2027": [{ from: 1, label: "T2", minBirthYear: null, maxBirthYear: null }],
  "europe-u23-2027": [
    { from: 0, label: "A", minBirthYear: 2004, maxBirthYear: 2006 },
    { from: 1, label: "B", minBirthYear: 2007, maxBirthYear: 2008 },
  ],
  "europe-juniors-2027": [
    { from: 0, label: "A", minBirthYear: 2009, maxBirthYear: 2010 },
    { from: 1, label: "B", minBirthYear: 2011, maxBirthYear: 2013 },
  ],
};

export const SWIMMER_INTERNATIONAL_GRIDS: QualificationGrid[] = INTERNATIONAL_GRIDS.map((g) => {
  const columns = SWIMMER_COLUMNS[g.id];
  if (!columns) return g;
  return {
    ...g,
    sections: g.sections.map((s) => ({
      ...s,
      columns: columns.map(({ label, minBirthYear, maxBirthYear }) => ({
        label,
        minBirthYear,
        maxBirthYear,
      })),
      rows: s.rows.map((r) => ({ ...r, cells: columns.map((c) => r.cells[c.from] ?? null) })),
    })),
  };
});

/** Ce que mesure la grille d'un nageur, sous son tableau */
export const SWIMMER_GRID_NOTES: Record<string, string> = {
  "monde-2027":
    "Critères de sélection FFN 2027, temps T2 (meilleur temps de la saison) ; en finale A des France Élite, le temps T1 suffit.",
  "europe-u23-2027":
    "Critères de sélection FFN 2027 : standard A, ou B pour les nageurs nés en 2007 et 2008 ; temps à réaliser du 1er janvier au 13 mai.",
  "europe-juniors-2027":
    "Critères de sélection FFN 2027 : standard A, ou B pour les 14-16 ans ; temps à réaliser en finale A des France U18.",
  "monde-juniors-2027":
    "Critères de sélection FFN 2027 : temps à réaliser aux France U18 (ou aux Europe juniors).",
};
