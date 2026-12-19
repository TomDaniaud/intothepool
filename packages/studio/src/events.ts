/** Bilan d'un nageur épreuve par épreuve, et d'une épreuve saison par saison */
import {
  byDate,
  compareEvents,
  type EventRef,
  eventKey,
  fastest,
  median,
  type Race,
  shiftYears,
} from "./race";
import { ageInSeason, rankingSeasonOf } from "./season";

/** Sous cet écart (0,5 %) entre deux années, le niveau est considéré comme stable */
export const STABLE_PERCENT = 0.5;

export type EventState =
  /** Record battu depuis moins de 12 mois */
  | "progress"
  /** Pas de record depuis 12 mois, niveau stable */
  | "plateau"
  /** Pas de record depuis 12 mois, niveau en baisse */
  | "behind"
  /** Découverte : première course il y a moins de 12 mois */
  | "new"
  /** Pas nagée depuis 12 mois */
  | "inactive";

export interface EventSummary extends EventRef {
  key: string;
  count: number;
  best: Race;
  /** Meilleur temps des 12 derniers mois */
  recent: Race | null;
  /** Meilleur temps des 12 mois précédents */
  previous: Race | null;
  /** previous − recent : positif quand le nageur va plus vite */
  gainCs: number | null;
  gainPercent: number | null;
  state: EventState;
  lastDate: string;
  /** Écart médian des courses de l'année à la meilleure de l'année, en % ; null sous 3 courses */
  spreadPercent: number | null;
}

export function summarizeEvents(races: Race[], today: string): EventSummary[] {
  const yearAgo = shiftYears(today, -1);
  const twoYearsAgo = shiftYears(today, -2);
  return [...groupBy(races, eventKey).entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort(byDate);
      const first = sorted[0] as Race;
      const best = fastest(sorted) as Race;
      const recentRaces = sorted.filter((r) => r.date > yearAgo);
      const recent = fastest(recentRaces);
      const previous = fastest(sorted.filter((r) => r.date > twoYearsAgo && r.date <= yearAgo));
      const gainCs = recent && previous ? previous.timeCs - recent.timeCs : null;
      const gainPercent = gainCs !== null && previous ? (gainCs / previous.timeCs) * 100 : null;
      const state: EventState = !recent
        ? "inactive"
        : first.date > yearAgo
          ? "new"
          : best.date > yearAgo
            ? "progress"
            : // Sans course l'année d'avant, la comparaison se fait au record
              (gainPercent ?? ((best.timeCs - recent.timeCs) / best.timeCs) * 100) < -STABLE_PERCENT
              ? "behind"
              : "plateau";
      return {
        key,
        distance: first.distance,
        stroke: first.stroke,
        pool: first.pool,
        count: sorted.length,
        best,
        recent,
        previous,
        gainCs,
        gainPercent,
        state,
        lastDate: (sorted.at(-1) as Race).date,
        spreadPercent:
          recent && recentRaces.length >= 3
            ? median(recentRaces.map((r) => ((r.timeCs - recent.timeCs) / recent.timeCs) * 100))
            : null,
      };
    })
    .sort(compareEvents);
}

export interface SeasonRow {
  season: number;
  age: number | null;
  count: number;
  best: Race;
  medianCs: number;
  /** Gain sur la saison nagée d'avant (positif : plus rapide) */
  gainCs: number | null;
  gainPercent: number | null;
  /** Record personnel battu pendant la saison */
  record: boolean;
}

/** Une épreuve, saison de classement par saison de classement, de la plus ancienne à la récente */
export function summarizeSeasons(races: Race[], birthYear: number | null): SeasonRow[] {
  const groups = groupBy([...races].sort(byDate), (r) => rankingSeasonOf(r.date));
  let record = Number.POSITIVE_INFINITY;
  let previous: number | null = null;
  return [...groups.entries()]
    .sort(([a], [b]) => a - b)
    .map(([season, list]) => {
      const best = fastest(list) as Race;
      const row: SeasonRow = {
        season,
        age: birthYear === null ? null : ageInSeason(season, birthYear),
        count: list.length,
        best,
        medianCs: Math.round(median(list.map((r) => r.timeCs)) as number),
        gainCs: previous === null ? null : previous - best.timeCs,
        gainPercent: previous === null ? null : ((previous - best.timeCs) / previous) * 100,
        record: best.timeCs < record,
      };
      record = Math.min(record, best.timeCs);
      previous = best.timeCs;
      return row;
    });
}

/** Courses qui ont battu le record personnel de leur épreuve, à leur date */
export function markRecords(
  races: Race[],
): Array<Race & { record: boolean; previousCs: number | null }> {
  const bests = new Map<string, number>();
  return [...races].sort(byDate).map((race) => {
    const key = eventKey(race);
    const previousCs = bests.get(key) ?? null;
    const record = previousCs === null || race.timeCs < previousCs;
    if (record) bests.set(key, race.timeCs);
    return { ...race, record, previousCs };
  });
}

/** Écart entre les bassins : record en 50 m − record en 25 m, nage et distance identiques */
export function poolGaps(events: EventSummary[]) {
  return events
    .filter((e) => e.pool === 25)
    .flatMap((short) => {
      const long = events.find(
        (e) => e.pool === 50 && e.stroke === short.stroke && e.distance === short.distance,
      );
      if (!long) return [];
      const gapCs = long.best.timeCs - short.best.timeCs;
      return [{ short, long, gapCs, gapPercent: (gapCs / short.best.timeCs) * 100 }];
    });
}

export interface FormGroup<K> {
  key: K;
  count: number;
  /** Écart médian au meilleur temps de la saison, en % : plus c'est bas, meilleure est la forme */
  gapPercent: number;
}

/**
 * Où et quand le nageur est le plus proche de son meilleur : chaque course est ramenée au meilleur
 * temps de sa saison (même épreuve), puis regroupée (mois, niveau…). Les saisons de moins de
 * trois courses sont écartées : leur meilleur temps ne dit rien de la forme.
 */
export function formBy<K>(races: Race[], keyOf: (race: Race) => K): Array<FormGroup<K>> {
  const seasons = groupBy(races, (r) => `${eventKey(r)}|${rankingSeasonOf(r.date)}`);
  const gaps = new Map<K, number[]>();
  for (const list of seasons.values()) {
    if (list.length < 3) continue;
    const best = (fastest(list) as Race).timeCs;
    for (const race of list) {
      const key = keyOf(race);
      gaps.set(key, [...(gaps.get(key) ?? []), ((race.timeCs - best) / best) * 100]);
    }
  }
  return [...gaps.entries()].map(([key, values]) => ({
    key,
    count: values.length,
    gapPercent: median(values) as number,
  }));
}

export function groupBy<T, K>(list: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of list) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export interface SwimmerSummary {
  /** Courses des 12 derniers mois */
  count: number;
  /** Épreuves dont le record date de moins de 12 mois (premières courses exclues) */
  records: number;
  /** Gain médian entre les deux dernières années, sur les épreuves nagées les deux, en % */
  gainPercent: number | null;
  /** Course la mieux cotée des 12 derniers mois */
  top: Race | null;
  /** Sa cote face à la meilleure des 12 mois d'avant */
  topGain: number | null;
  lastDate: string | null;
}

const bestPoints = (races: Race[]) =>
  races.reduce<Race | null>((a, r) => ((r.points ?? 0) > (a?.points ?? 0) ? r : a), null);

/** L'année d'un nageur en une ligne, pour le comparer à d'autres */
export function summarizeSwimmer(races: Race[], today: string): SwimmerSummary {
  const yearAgo = shiftYears(today, -1);
  const twoYearsAgo = shiftYears(today, -2);
  const events = summarizeEvents(races, today);
  const recent = races.filter((r) => r.date > yearAgo);
  const top = bestPoints(recent);
  const before = bestPoints(races.filter((r) => r.date > twoYearsAgo && r.date <= yearAgo));
  return {
    count: recent.length,
    records: events.filter((e) => e.state === "progress").length,
    gainPercent: median(events.map((e) => e.gainPercent).filter((g): g is number => g !== null)),
    top,
    topGain: top?.points && before?.points ? top.points - before.points : null,
    lastDate: races.reduce<string | null>((a, r) => (a && a > r.date ? a : r.date), null),
  };
}

export interface SeasonSummary {
  season: number;
  age: number | null;
  count: number;
  /** Jours de course */
  days: number;
  /** Records personnels battus, premières courses exclues */
  records: number;
  /** Gain médian sur la saison nagée d'avant, dans les épreuves communes, en % */
  gainPercent: number | null;
  /** Course la mieux cotée */
  top: Race | null;
  /** Meilleur temps de chaque épreuve, et gain sur la saison d'avant */
  events: Array<{ best: Race; gainCs: number | null; gainPercent: number | null; record: boolean }>;
}

/** Saisons d'un nageur, toutes épreuves confondues, de la plus récente à la plus ancienne */
export function summarizeYears(races: Race[], birthYear: number | null): SeasonSummary[] {
  const records = groupBy(
    markRecords(races).filter((r) => r.record && r.previousCs !== null),
    (r) => rankingSeasonOf(r.date),
  );
  const bySeason = groupBy(races, (r) => rankingSeasonOf(r.date));
  // Une saison manquée (blessure, 2020) ne se compare pas : seul l'an d'avant fait foi
  const bests = (season: number) =>
    new Map(
      [...groupBy(bySeason.get(season) ?? [], eventKey)].map(([k, l]) => [k, fastest(l) as Race]),
    );
  return [...bySeason.entries()]
    .sort(([a], [b]) => b - a)
    .map(([season, list]) => {
      const before = bests(season - 1);
      const beaten = new Set((records.get(season) ?? []).map(eventKey));
      const events = [...bests(season).entries()]
        .map(([key, best]) => {
          const previous = before.get(key);
          const gainCs = previous ? previous.timeCs - best.timeCs : null;
          return {
            best,
            gainCs,
            gainPercent: previous && gainCs !== null ? (gainCs / previous.timeCs) * 100 : null,
            record: beaten.has(key),
          };
        })
        .sort((a, b) => compareEvents(a.best, b.best));
      return {
        season,
        age: birthYear === null ? null : ageInSeason(season, birthYear),
        count: list.length,
        days: new Set(list.map((r) => r.date)).size,
        records: records.get(season)?.length ?? 0,
        gainPercent: median(events.flatMap((e) => (e.gainPercent === null ? [] : [e.gainPercent]))),
        top: bestPoints(list),
        events,
      };
    });
}
