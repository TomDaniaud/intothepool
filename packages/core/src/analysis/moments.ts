/**
 * Records personnels et « moments » d'un nageur : médailles et qualifications aux championnats.
 * Fonctions pures : elles ne lisent que des courses (résultats LiveFFN en base) et,
 * quand il est connu, l'historique Extranat.
 */
import { parseRound } from "@intothepool/ffn/pure";

/** Une course individuelle terminée (temps valide), telle qu'enregistrée par la synchro */
export interface RaceRecord {
  resultId: string;
  /** Tour en base (absent pour une course connue seulement d'Extranat) */
  eventId?: string;
  competitionId: string;
  competitionName: string;
  location: string | null;
  level: string;
  poolSize: "25" | "50" | null;
  /** Heure du tour ; null si inconnue */
  startsAt: Date | null;
  /** Jour de la course (heure de Paris), "2026-11-28" */
  date: string;
  distance: number;
  stroke: string;
  gender: string;
  round: string | null;
  category: string | null;
  rank: number | null;
  timeCs: number;
  points: number | null;
  /** Un tour à qualification (demi-finale, finale) suit ce tour le même jour */
  hasLaterRound: boolean;
  /**
   * Compétition pas encore archivée : le temps est acquis, mais la place peut encore changer
   * (résultats enregistrés au fil des lectures, avant la fin des séries)
   */
  provisional: boolean;
}

/** Temps de l'historique Extranat (dates seulement) */
export interface HistoryTime {
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  timeCs: number;
  performedOn: string;
  city?: string | null;
}

export type MomentKind = "record" | "podium" | "final" | "qualification";

/** Course d'un moment : en base (avec sa carte), ou seulement connue d'Extranat (resultId null) */
export type MomentRace = Omit<RaceRecord, "resultId" | "competitionId"> & {
  resultId: string | null;
  competitionId: string | null;
};

export interface Moment {
  race: MomentRace;
  kinds: MomentKind[];
  /** Record précédent, quand la course en bat un */
  previousBestCs: number | null;
  /** Championnats auxquels cette course qualifie (première course sous le temps de la grille) */
  championships?: string[];
}

/** Une qualification obtenue : la course qui l'a donnée et le championnat */
export interface QualifyingSwim {
  gridName: string;
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  timeCs: number;
  date: string;
  resultId?: string | null;
  place?: string | null;
}

const sameEvent = (
  a: { distance: number; stroke: string; poolSize: string | null },
  b: { distance: number; stroke: string; poolSize: string | null },
) => a.distance === b.distance && a.stroke === b.stroke && a.poolSize === b.poolSize;

/** Ordre chronologique d'une course : son heure, sinon son jour */
const instant = (r: { startsAt: Date | null; date: string }) =>
  r.startsAt?.getTime() ?? Date.parse(`${r.date}T00:00:00Z`);

/**
 * Meilleur temps connu avant cette course, sur la même épreuve et le même bassin.
 * L'historique Extranat ne donne que des dates : seuls les jours précédents comptent
 * (il contient aussi la course elle-même). Les courses en base départagent le même jour.
 */
export function previousBest(
  race: RaceRecord,
  races: RaceRecord[],
  history: HistoryTime[] = [],
): number | null {
  if (!race.poolSize) return null;
  let best = Number.POSITIVE_INFINITY;
  for (const r of races) {
    if (r.resultId !== race.resultId && sameEvent(r, race) && instant(r) < instant(race)) {
      best = Math.min(best, r.timeCs);
    }
  }
  for (const h of history) {
    if (sameEvent(h, race) && h.performedOn < race.date) best = Math.min(best, h.timeCs);
  }
  return Number.isFinite(best) ? best : null;
}

/** Record battu : un temps antérieur est connu et la course fait mieux */
export function isPersonalBest(race: RaceRecord, previous: number | null): boolean {
  return previous !== null && race.timeCs < previous;
}

/** Tour de finale (A, B…) ; une série finale ou un tour unique n'en est pas une */
export function isFinal(race: RaceRecord): boolean {
  return parseRound(race.round)?.kind === "final";
}

/**
 * Podium : place 1 à 3 d'un classement définitif. Finale A (ou finale sans lettre), ou tour
 * sans tour qualificatif ensuite (série finale, classement au temps). Une finale B n'en est pas un,
 * ni une place provisoire (compétition pas encore archivée).
 */
export function isPodium(
  race: Pick<RaceRecord, "rank" | "round" | "hasLaterRound" | "provisional">,
): boolean {
  if (race.provisional) return false;
  if (race.rank === null || race.rank < 1 || race.rank > 3) return false;
  const round = parseRound(race.round);
  if (round?.kind === "final") return round.letter === null || round.letter === "A";
  if (round && ["semi_final", "quarter_final", "swim_off", "exhibition"].includes(round.kind)) {
    return false;
  }
  return !race.hasLaterRound;
}

/**
 * Moments d'une période (une saison), du plus récent au plus ancien : une médaille (podium) ou
 * une qualification à un championnat. Un record battu ou une finale n'en crée pas à lui seul,
 * mais reste une étiquette du moment (« 1er · Finale A · record 25 m »). Les records sont jugés
 * sur toutes les courses connues, pas seulement celles de la période.
 */
export function computeMoments(
  races: RaceRecord[],
  history: HistoryTime[],
  since: string,
  /** Courses qui qualifient à un championnat (voir qualificationStatus) */
  qualifying: QualifyingSwim[] = [],
): Moment[] {
  const moments: Moment[] = [];
  for (const race of races) {
    if (race.date < since) continue;
    const previous = previousBest(race, races, history);
    const kinds: MomentKind[] = [];
    if (isPersonalBest(race, previous)) kinds.push("record");
    if (isPodium(race)) kinds.push("podium");
    if (isFinal(race)) kinds.push("final");
    if (kinds.length > 0) {
      moments.push({ race, kinds, previousBestCs: kinds.includes("record") ? previous : null });
    }
  }
  moments.push(...historyRecords(races, history, since));
  addQualifications(
    moments,
    races,
    qualifying.filter((q) => q.date >= since),
  );
  return moments
    .filter((m) => m.kinds.includes("podium") || m.kinds.includes("qualification"))
    .sort((a, b) => instant(b.race) - instant(a.race));
}

/**
 * Ajoute les qualifications aux moments : la course qui a qualifié devient (ou complète) un
 * moment « qualification », avec le nom des championnats.
 */
function addQualifications(moments: Moment[], races: RaceRecord[], qualifying: QualifyingSwim[]) {
  for (const q of qualifying) {
    const same = (m: Moment) =>
      q.resultId
        ? m.race.resultId === q.resultId
        : m.race.distance === q.distance &&
          m.race.stroke === q.stroke &&
          m.race.poolSize === q.poolSize &&
          m.race.date === q.date &&
          m.race.timeCs === q.timeCs;
    let moment = moments.find(same);
    if (!moment) {
      const race = q.resultId ? races.find((r) => r.resultId === q.resultId) : undefined;
      moment = {
        race: race ?? {
          resultId: null,
          competitionId: null,
          competitionName: "",
          location: q.place ? capitalizePlace(q.place) : null,
          level: "",
          poolSize: q.poolSize,
          startsAt: null,
          date: q.date,
          distance: q.distance,
          stroke: q.stroke,
          gender: "",
          round: null,
          category: null,
          rank: null,
          timeCs: q.timeCs,
          points: null,
          hasLaterRound: false,
          provisional: false,
        },
        kinds: [],
        previousBestCs: null,
      };
      moments.push(moment);
    }
    if (!moment.kinds.includes("qualification")) moment.kinds.push("qualification");
    moment.championships = [...new Set([...(moment.championships ?? []), q.gridName])];
  }
}

/**
 * Records battus connus seulement d'Extranat (compétition absente de la base, ou pas encore
 * figée) : le meilleur temps du jour sur chaque épreuve, s'il bat tout ce qui précède. Ils ne
 * restent des moments que si la course qualifie aussi à un championnat.
 */
function historyRecords(races: RaceRecord[], history: HistoryTime[], since: string): Moment[] {
  const bestOfDay = new Map<string, HistoryTime>();
  for (const h of history) {
    if (h.performedOn < since) continue;
    const key = `${h.poolSize}|${h.stroke}|${h.distance}|${h.performedOn}`;
    const known = bestOfDay.get(key);
    if (!known || h.timeCs < known.timeCs) bestOfDay.set(key, h);
  }
  const moments: Moment[] = [];
  for (const h of bestOfDay.values()) {
    // Déjà jugée depuis la base (avec sa place et sa carte)
    if (races.some((r) => sameEvent(r, h) && r.date === h.performedOn && r.timeCs === h.timeCs)) {
      continue;
    }
    let previous = Number.POSITIVE_INFINITY;
    for (const o of history) {
      if (sameEvent(o, h) && o.performedOn < h.performedOn) previous = Math.min(previous, o.timeCs);
    }
    for (const r of races) {
      if (sameEvent(r, h) && r.date < h.performedOn) previous = Math.min(previous, r.timeCs);
    }
    if (!Number.isFinite(previous) || h.timeCs >= previous) continue;
    moments.push({
      race: {
        resultId: null,
        competitionId: null,
        competitionName: "",
        location: h.city ? capitalizePlace(h.city) : null,
        level: "",
        poolSize: h.poolSize,
        startsAt: null,
        date: h.performedOn,
        distance: h.distance,
        stroke: h.stroke,
        gender: "",
        round: null,
        category: null,
        rank: null,
        timeCs: h.timeCs,
        points: null,
        hasLaterRound: false,
        provisional: false,
      },
      kinds: ["record"],
      previousBestCs: previous,
    });
  }
  return moments;
}

/** Début de la saison sportive (1er septembre) qui contient ce jour */
export function seasonStart(today: string): string {
  const [y, m] = today.split("-").map(Number);
  return `${(m ?? 1) >= 9 ? y : (y ?? 0) - 1}-09-01`;
}

export interface PersonalRecord {
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  timeCs: number;
  date: string;
  /** Lieu (ville de la compétition) */
  place: string | null;
  /** Compétition en base, quand le record y a été nagé */
  competitionId: string | null;
}

const STROKE_ORDER = ["NL", "DOS", "BRASSE", "PAP", "4N"];

/**
 * Record personnel de chaque épreuve, par bassin, à partir des courses en base et de
 * l'historique Extranat (qui porte la ville). À temps égal, le plus ancien compte.
 */
export function personalRecords(
  races: RaceRecord[],
  history: Array<HistoryTime & { city?: string | null }>,
): PersonalRecord[] {
  const best = new Map<string, PersonalRecord>();
  const offer = (r: PersonalRecord) => {
    const key = `${r.poolSize}|${r.stroke}|${r.distance}`;
    const known = best.get(key);
    if (
      !known ||
      r.timeCs < known.timeCs ||
      (r.timeCs === known.timeCs && r.date < known.date) ||
      // Même course des deux côtés : on garde le lien vers la compétition en base
      (r.timeCs === known.timeCs &&
        r.date === known.date &&
        r.competitionId &&
        !known.competitionId)
    ) {
      best.set(key, { ...r, place: r.place ?? known?.place ?? null });
    }
  };
  for (const h of history) {
    offer({
      distance: h.distance,
      stroke: h.stroke,
      poolSize: h.poolSize,
      timeCs: h.timeCs,
      date: h.performedOn,
      place: h.city ? capitalizePlace(h.city) : null,
      competitionId: null,
    });
  }
  for (const r of races) {
    if (!r.poolSize) continue;
    offer({
      distance: r.distance,
      stroke: r.stroke,
      poolSize: r.poolSize,
      timeCs: r.timeCs,
      date: r.date,
      place: r.location,
      competitionId: r.competitionId,
    });
  }
  return [...best.values()].sort(
    (a, b) =>
      a.poolSize.localeCompare(b.poolSize) ||
      STROKE_ORDER.indexOf(a.stroke) - STROKE_ORDER.indexOf(b.stroke) ||
      a.distance - b.distance,
  );
}

/** « SAINT-MALO » → « Saint-Malo » (Extranat écrit les villes en capitales) */
export function capitalizePlace(city: string): string {
  const small = new Set([
    "sur",
    "sous",
    "en",
    "de",
    "des",
    "du",
    "la",
    "le",
    "les",
    "lès",
    "et",
    "aux",
  ]);
  return city
    .toLowerCase()
    .replace(/\p{L}+/gu, (w, offset: number) =>
      offset > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1),
    );
}
