/** Comparaison de plusieurs nageurs, épreuve par épreuve */
import { compareEvents, type EventRef, eventKey, fastest, type Race, shiftYears } from "./race";
import { rankingSeasonOf } from "./season";

export interface Contender {
  iuf: string;
  birthYear: number | null;
  races: Race[];
}

/** Quelles courses comparer : toute la carrière, les 12 derniers mois, ou au même âge */
export type Scope = { kind: "career" } | { kind: "year" } | { kind: "age"; age: number };

/** Courses d'un nageur dans la portée ; « au même âge » = jusqu'à cet âge compris */
export function inScope(c: Contender, scope: Scope, today: string): Race[] {
  if (scope.kind === "career") return c.races;
  if (scope.kind === "year") {
    const since = shiftYears(today, -1);
    return c.races.filter((r) => r.date > since);
  }
  const { birthYear } = c;
  if (birthYear === null) return [];
  return c.races.filter((r) => rankingSeasonOf(r.date) - birthYear <= scope.age);
}

export interface ComparisonRow extends EventRef {
  key: string;
  /** Meilleure course de chaque nageur, dans l'ordre reçu */
  bests: Array<Race | null>;
  /** Indice du plus rapide ; null si un seul l'a nagée */
  leader: number | null;
  /** Écart de chacun au plus rapide */
  gaps: Array<number | null>;
}

export function compareSwimmers(
  contenders: Contender[],
  scope: Scope,
  today: string,
): ComparisonRow[] {
  const events = new Map<string, EventRef>();
  const bests = contenders.map((c) => {
    const map = new Map<string, Race>();
    for (const race of inScope(c, scope, today)) {
      const key = eventKey(race);
      events.set(key, { distance: race.distance, stroke: race.stroke, pool: race.pool });
      const best = map.get(key);
      if (!best || race.timeCs < best.timeCs) map.set(key, race);
    }
    return map;
  });
  return [...events.entries()]
    .map(([key, event]) => {
      const row = bests.map((m) => m.get(key) ?? null);
      const swum = row.filter((r): r is Race => r !== null);
      const best = fastest(swum);
      return {
        ...event,
        key,
        bests: row,
        leader: swum.length > 1 && best ? row.indexOf(best) : null,
        gaps: row.map((r) => (r && best ? r.timeCs - best.timeCs : null)),
      };
    })
    .sort(compareEvents);
}

/** Épreuves gagnées par chacun, parmi celles nagées par au moins deux nageurs */
export function tally(rows: ComparisonRow[], contenders: number): number[] {
  const wins = Array.from({ length: contenders }, () => 0);
  for (const row of rows) if (row.leader !== null) wins[row.leader] = (wins[row.leader] ?? 0) + 1;
  return wins;
}
