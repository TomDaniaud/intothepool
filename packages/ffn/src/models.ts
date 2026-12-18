/**
 * Modèles métier renvoyés par la librairie.
 * Tous les parseurs valident leur sortie avec ces schémas : si LiveFFN change
 * son HTML, on obtient une erreur SOURCE_CHANGED plutôt que des données fausses.
 *
 * Conventions :
 * - temps en centièmes de seconde (entiers), suffixe `Cs` ;
 * - dates au format ISO `YYYY-MM-DD`, heures au format `HH:MM` ;
 * - identifiants FFN en chaînes.
 */
import { z } from "zod";

export const GenderSchema = z.enum(["F", "M", "X"]);
export const StrokeSchema = z.enum(["NL", "DOS", "BRASSE", "PAP", "4N"]);
export const LevelSchema = z.enum(["INTERNATIONAL", "NATIONAL", "REGIONAL", "DEPARTEMENTAL"]);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const clockTime = z.string().regex(/^\d{2}:\d{2}$/);
const centiseconds = z.number().int().nonnegative();

// ---------------------------------------------------------------------------
// Référentiel
// ---------------------------------------------------------------------------

/**
 * Structure (club, sélection…). Les équipes étrangères sont identifiées côté LiveFFN
 * par un autre paramètre (`ban_id`) : leur id est préfixé par `ban:` pour éviter toute collision.
 */
export const StructureRefSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  foreign: z.boolean(),
});

/** Description d'une épreuve déduite de son libellé, ex. "4x100 4 Nages Dames" */
export const RaceSchema = z.object({
  /** Libellé source, ex. "200 Nage Libre Dames" */
  label: z.string().min(1),
  /** Distance par nageur (100 pour un 4x100) */
  distance: z.number().int().positive(),
  stroke: StrokeSchema,
  gender: GenderSchema,
  /** Nombre de relayeurs, null pour une course individuelle */
  relayLegs: z.number().int().positive().nullable(),
});

/** Tour structuré : voir parseRound */
export const RoundSchema = z.object({
  kind: z.enum([
    "heats",
    "slow_heats",
    "timed_final",
    "quarter_final",
    "semi_final",
    "final",
    "swim_off",
    "exhibition",
    "other",
  ]),
  letter: z.string().nullable(),
  stage: z.number().int().positive(),
  label: z.string(),
});

/** Catégorie d'âge avec bornes incluses (null si non déductibles) */
export const AgeCategorySchema = z.object({
  label: z.string(),
  minAge: z.number().int().nullable(),
  maxAge: z.number().int().nullable(),
});

/** Tour visé par un code de qualification (QFA → finale A…) */
export const QualificationTargetSchema = z.object({
  kind: z.enum(["final", "semi_final", "quarter_final", "next"]),
  letter: z.string().nullable(),
});

// ---------------------------------------------------------------------------
// Compétitions
// ---------------------------------------------------------------------------

export const CompetitionSummarySchema = z.object({
  id: z.string().regex(/^\d+$/),
  name: z.string().min(1),
  location: z.string().nullable(),
  level: LevelSchema,
  poolSize: z.number().int().positive().nullable(),
  startDate: isoDate,
  endDate: isoDate,
  imageUrl: z.string().url().nullable(),
  entryCount: z.number().int().nonnegative().nullable(),
  swimmerCount: z.number().int().nonnegative().nullable(),
});

export const ParticipantSchema = z.object({
  iuf: z.string().regex(/^-?\d+$/),
  lastName: z.string(),
  firstName: z.string(),
  birthYear: z.number().int().nullable(),
  nationality: z.string().nullable(),
  structure: StructureRefSchema.nullable(),
});

export const StructureSchema = StructureRefSchema.extend({
  /** Numéro FFN de la structure, ex. "33507400628" */
  ffnCode: z.string().nullable(),
  region: z.string().nullable(),
});

// ---------------------------------------------------------------------------
// Programme et séries
// ---------------------------------------------------------------------------

/** Paramètres LiveFFN permettant d'ouvrir la page des séries d'une épreuve */
export const HeatsRefSchema = z.object({
  catId: z.string(),
  eprId: z.string(),
  typId: z.string(),
  numEpreuve: z.string(),
});

export const ProgrammeEventSchema = z.object({
  /** Identifiant d'épreuve LiveFFN, commun au programme et aux résultats */
  eventId: z.string().nullable(),
  time: clockTime.nullable(),
  label: z.string().min(1),
  race: RaceSchema.nullable(),
  /** Tour : "Séries", "Finale A", "Série finale"… */
  round: z.string().nullable(),
  /** Catégorie d'âge du tour, ex. "U15", "U16 et +" */
  category: z.string().nullable(),
  roundInfo: RoundSchema.nullable(),
  categoryInfo: AgeCategorySchema.nullable(),
  /** false tant que la composition des séries n'est pas publiée */
  published: z.boolean(),
  heatsRef: HeatsRefSchema.nullable(),
  heatCount: z.number().int().nonnegative().nullable(),
  participantCount: z.number().int().nonnegative().nullable(),
});

export const ProgrammeSessionSchema = z.object({
  number: z.number().int().positive(),
  date: isoDate,
  events: z.array(ProgrammeEventSchema),
});

export const HeatSwimmerSchema = z.object({
  name: z.string(),
  birthYear: z.number().int().nullable(),
  nationality: z.string().nullable(),
});

export const HeatLaneSchema = z.object({
  /** Numéro de couloir : certaines piscines numérotent à partir de 0 */
  lane: z.number().int().nonnegative(),
  /** Nageur (course individuelle) ou premier relayeur */
  swimmer: HeatSwimmerSchema,
  structureName: z.string().nullable(),
  entryTimeCs: centiseconds.nullable(),
  /** Relayeurs suivants, vide pour une course individuelle */
  relayMembers: z.array(HeatSwimmerSchema),
});

export const HeatSchema = z.object({
  number: z.number().int().positive(),
  total: z.number().int().positive(),
  time: clockTime.nullable(),
  lanes: z.array(HeatLaneSchema),
});

export const HeatsPageSchema = z.object({
  label: z.string(),
  race: RaceSchema.nullable(),
  round: z.string().nullable(),
  roundInfo: RoundSchema.nullable(),
  heats: z.array(HeatSchema),
});

// ---------------------------------------------------------------------------
// Engagements d'un nageur
// ---------------------------------------------------------------------------

export const SwimmerEntrySchema = z.object({
  label: z.string().min(1),
  race: RaceSchema.nullable(),
  /** Position dans le relais (1 = premier relayeur), null en individuel */
  relayLeg: z.number().int().positive().nullable(),
  heat: z.number().int().positive().nullable(),
  /** Couloir 0 possible (piscines numérotées à partir de 0) */
  lane: z.number().int().nonnegative().nullable(),
  entryTimeCs: centiseconds.nullable(),
  /** Jour et mois tels qu'affichés (LiveFFN n'indique pas l'année ici) */
  day: z.number().int().min(1).max(31).nullable(),
  month: z.number().int().min(1).max(12).nullable(),
  /** Date complète si l'année a été fournie au parseur */
  date: isoDate.nullable(),
  time: clockTime.nullable(),
});

export const SwimmerEntriesSchema = z.object({
  swimmer: z.object({
    lastName: z.string(),
    firstName: z.string(),
    birthYear: z.number().int().nullable(),
    nationality: z.string().nullable(),
    structureName: z.string().nullable(),
    gender: GenderSchema.nullable(),
  }),
  entries: z.array(SwimmerEntrySchema),
});

// ---------------------------------------------------------------------------
// Résultats
// ---------------------------------------------------------------------------

export const ResultStatusSchema = z.enum(["OK", "DSQ", "DNS", "DNF"]);

export const SplitSchema = z.object({
  distance: z.number().int().positive(),
  cumulativeCs: centiseconds,
  lapCs: centiseconds.nullable(),
});

export const ResultSwimmerSchema = z.object({
  /**
   * IUF du nageur. Absent sur certaines compétitions (ex. Maîtres : LiveFFN ne publie
   * pas l'IUF dans les résultats) : rapprocher alors via nom, année et club.
   */
  iuf: z
    .string()
    .regex(/^-?\d+$/)
    .nullable(),
  lastName: z.string(),
  firstName: z.string(),
  birthYear: z.number().int().nullable(),
  nationality: z.string().nullable(),
});

export const RelayLegSchema = z.object({
  order: z.number().int().positive(),
  swimmer: ResultSwimmerSchema,
  legTimeCs: centiseconds.nullable(),
});

export const ResultSchema = z.object({
  rank: z.number().int().positive().nullable(),
  /** Nageur (individuel) ou premier relayeur */
  swimmer: ResultSwimmerSchema,
  structure: StructureRefSchema.nullable(),
  status: ResultStatusSchema,
  /** Motif affiché pour un forfait ou une disqualification */
  statusDetail: z.string().nullable(),
  timeCs: centiseconds.nullable(),
  points: z.number().int().nonnegative().nullable(),
  qualification: z.string().nullable(),
  /** Tour visé par la qualification, structuré */
  qualifiedTo: QualificationTargetSchema.nullable(),
  remark: z.string().nullable(),
  horsConcours: z.boolean(),
  splits: z.array(SplitSchema),
  /** Relayeurs dans l'ordre, vide pour une course individuelle */
  relayLegs: z.array(RelayLegSchema),
});

export const ResultGroupSchema = z.object({
  /** Libellé du tour, ex. "200 Nage Libre Dames - Finale A U16 et + : 16 ans et plus" */
  label: z.string(),
  race: RaceSchema.nullable(),
  round: z.string().nullable(),
  category: z.string().nullable(),
  roundInfo: RoundSchema.nullable(),
  categoryInfo: AgeCategorySchema.nullable(),
  date: isoDate.nullable(),
  time: clockTime.nullable(),
  results: z.array(ResultSchema),
});

export const ResultsPageSchema = z.object({
  eventId: z.string(),
  groups: z.array(ResultGroupSchema),
});

export const ResultsIndexEntrySchema = z.object({
  eventId: z.string(),
  label: z.string(),
  race: RaceSchema.nullable(),
});

export type Gender = z.infer<typeof GenderSchema>;
export type RoundInfo = z.infer<typeof RoundSchema>;
export type AgeCategoryInfo = z.infer<typeof AgeCategorySchema>;
export type QualificationTargetInfo = z.infer<typeof QualificationTargetSchema>;
export type Stroke = z.infer<typeof StrokeSchema>;
export type Level = z.infer<typeof LevelSchema>;
export type StructureRef = z.infer<typeof StructureRefSchema>;
export type Race = z.infer<typeof RaceSchema>;
export type CompetitionSummary = z.infer<typeof CompetitionSummarySchema>;
export type Participant = z.infer<typeof ParticipantSchema>;
export type Structure = z.infer<typeof StructureSchema>;
export type HeatsRef = z.infer<typeof HeatsRefSchema>;
export type ProgrammeEvent = z.infer<typeof ProgrammeEventSchema>;
export type ProgrammeSession = z.infer<typeof ProgrammeSessionSchema>;
export type HeatSwimmer = z.infer<typeof HeatSwimmerSchema>;
export type HeatLane = z.infer<typeof HeatLaneSchema>;
export type Heat = z.infer<typeof HeatSchema>;
export type HeatsPage = z.infer<typeof HeatsPageSchema>;
export type SwimmerEntry = z.infer<typeof SwimmerEntrySchema>;
export type SwimmerEntries = z.infer<typeof SwimmerEntriesSchema>;
export type ResultStatus = z.infer<typeof ResultStatusSchema>;
export type Split = z.infer<typeof SplitSchema>;
export type ResultSwimmer = z.infer<typeof ResultSwimmerSchema>;
export type RelayLeg = z.infer<typeof RelayLegSchema>;
export type Result = z.infer<typeof ResultSchema>;
export type ResultGroup = z.infer<typeof ResultGroupSchema>;
export type ResultsPage = z.infer<typeof ResultsPageSchema>;
export type ResultsIndexEntry = z.infer<typeof ResultsIndexEntrySchema>;

// ---------------------------------------------------------------------------
// Extranat
// ---------------------------------------------------------------------------

export const CompetitionLevelCodeSchema = z.enum(["INT", "NAT", "ZON", "REG", "DEP", "OTHER"]);

export const ExtranatSwimmerSchema = z.object({
  iuf: z.string().regex(/^-?\d+$/),
  lastName: z.string(),
  firstName: z.string(),
  birthYear: z.number().int().nullable(),
  gender: GenderSchema.nullable(),
  nationality: z.string().nullable(),
  clubName: z.string().nullable(),
});

/** Temps de passage cumulé à une distance */
export const PassageSchema = z.object({
  distance: z.number().int().positive(),
  cumulativeCs: centiseconds,
});
export type Passage = z.infer<typeof PassageSchema>;

export const PerformanceSchema = z.object({
  race: RaceSchema,
  poolSize: z.union([z.literal(25), z.literal(50)]),
  timeCs: centiseconds,
  /** Âge du nageur le jour de la performance */
  age: z.number().int().nullable(),
  points: z.number().int().nonnegative().nullable(),
  city: z.string().nullable(),
  country: z.string().nullable(),
  date: isoDate,
  level: CompetitionLevelCodeSchema,
  /** Identifiants Extranat de la compétition et de l'épreuve (différents de ceux de LiveFFN) */
  competitionId: z.string().nullable(),
  eventId: z.string().nullable(),
  clubName: z.string().nullable(),
  /** Temps de passage cumulés, arrivée exclue ; vide quand Extranat n'en publie pas */
  splits: z.array(PassageSchema),
});

export const SwimmerPerformancesSchema = z.object({
  swimmer: ExtranatSwimmerSchema.omit({ clubName: true }),
  poolSize: z.union([z.literal(25), z.literal(50)]),
  /** Nombre total de performances du nageur annoncé par Extranat (tous bassins, relais compris) */
  totalPerformances: z.number().int().nonnegative().nullable(),
  performances: z.array(PerformanceSchema),
});

export type CompetitionLevelCode = z.infer<typeof CompetitionLevelCodeSchema>;
export type ExtranatSwimmer = z.infer<typeof ExtranatSwimmerSchema>;
export type Performance = z.infer<typeof PerformanceSchema>;
export type SwimmerPerformances = z.infer<typeof SwimmerPerformancesSchema>;

// ---------------------------------------------------------------------------
// Classements nationaux par épreuve, saison et âge (Extranat)
// ---------------------------------------------------------------------------

/** Critères d'un classement ; `age` null = toutes catégories */
export interface RankingQuery {
  /** Saison Extranat (`idsai`) : année civile depuis 2022, voir `rankingSeasonBounds` */
  season: number;
  poolSize: 25 | 50;
  gender: "F" | "M";
  distance: number;
  stroke: "NL" | "DOS" | "BRASSE" | "PAP" | "4N";
  age: number | null;
  /** Région ou département (voir `RANKING_AREAS`) ; absent : toute la France */
  area?: number | null;
}

export const RankingRowSchema = z.object({
  rank: z.number().int().positive(),
  iuf: z.string().regex(/^\d+$/),
  lastName: z.string().min(1),
  firstName: z.string(),
  birthYear: z.number().int().nullable(),
  nationality: z.string().nullable(),
  clubName: z.string().nullable(),
  timeCs: centiseconds,
  points: z.number().int().nonnegative().nullable(),
  /** Rangs dans la région et le département : dans la catégorie d'âge, sinon toutes catégories */
  region: z.string().nullable(),
  regionRank: z.number().int().positive().nullable(),
  department: z.string().nullable(),
  departmentRank: z.number().int().positive().nullable(),
  competitionName: z.string().nullable(),
  city: z.string().nullable(),
  /** Premier jour de la compétition (Extranat ne donne pas le jour de la course) */
  date: isoDate.nullable(),
  splits: z.array(PassageSchema),
});

export const RankingSchema = z.object({
  /** Nombre de nageurs classés ; Extranat n'en montre que les 100 premiers */
  total: z.number().int().nonnegative(),
  rows: z.array(RankingRowSchema),
});

/** Tous les classés, du plus rapide au plus lent : identifiants et temps, dans le même ordre */
export interface RankingField {
  iufs: string[];
  times: number[];
}

/** Critères du classement d'un club */
export interface ClubRankingQuery {
  /** Identifiant FFN du club, le même sur LiveFFN et Extranat */
  clubId: string;
  season: number;
  poolSize: 25 | 50;
  gender: "F" | "M";
}

export const ClubRankingSchema = z.object({
  /** Région et département du club, tels qu'écrits par Extranat ; null sans nageur classé */
  region: z.string().nullable(),
  department: z.string().nullable(),
  rows: z.array(
    z.object({
      iuf: z.string().regex(/^\d+$/),
      lastName: z.string().min(1),
      firstName: z.string(),
      birthYear: z.number().int().nullable(),
      distance: z.number().int().positive(),
      stroke: StrokeSchema,
      timeCs: centiseconds,
      points: z.number().int().nonnegative().nullable(),
      city: z.string().nullable(),
      date: isoDate.nullable(),
      /** Rang français toutes catégories */
      rank: z.number().int().positive().nullable(),
      /** Rang français à son âge ; null quand la FFN ne classe pas cet âge */
      ageRank: z.number().int().positive().nullable(),
    }),
  ),
});
export type ClubRanking = z.infer<typeof ClubRankingSchema>;
export type ClubRankingRow = ClubRanking["rows"][number];

export type RankingRow = z.infer<typeof RankingRowSchema>;
export type Ranking = z.infer<typeof RankingSchema>;

// ---------------------------------------------------------------------------
// Grilles de qualification aux championnats nationaux (Extranat)
// ---------------------------------------------------------------------------

/** Une grille publiée pour une saison : identifiant Extranat (idclt) et nom */
export const QualificationGridRefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Année de fin de saison : 2026 pour 2025 / 2026 */
  season: z.number().int(),
});

/** Colonne d'âge d'une grille : années de naissance couvertes (bornes incluses, null = ouverte) */
export const QualificationColumnSchema = z.object({
  label: z.string(),
  minBirthYear: z.number().int().nullable(),
  maxBirthYear: z.number().int().nullable(),
});

export const QualificationCellSchema = z.object({
  /** Temps à réaliser ; null quand la sélection se fait seulement au classement */
  timeCs: centiseconds.nullable(),
  /** Nombre de places (« effectif ») */
  quota: z.number().int().nonnegative().nullable(),
});

export const QualificationSectionSchema = z.object({
  gender: z.enum(["F", "M"]),
  columns: z.array(QualificationColumnSchema),
  rows: z.array(
    z.object({
      distance: z.number().int().positive(),
      stroke: StrokeSchema,
      /** Une cellule par colonne, dans l'ordre ; null si l'épreuve n'est pas ouverte à cet âge */
      cells: z.array(QualificationCellSchema.nullable()),
    }),
  ),
});

export const QualificationGridSchema = QualificationGridRefSchema.extend({
  /** Bassin où les temps doivent être réalisés */
  poolSize: z.union([z.literal(25), z.literal(50)]).nullable(),
  sections: z.array(QualificationSectionSchema),
});

export type QualificationGridRef = z.infer<typeof QualificationGridRefSchema>;
export type QualificationColumn = z.infer<typeof QualificationColumnSchema>;
export type QualificationGrid = z.infer<typeof QualificationGridSchema>;
