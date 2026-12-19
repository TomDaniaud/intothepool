/** Course d'un nageur, telle que le studio la manipule (historique Extranat) */
export interface Passage {
  distance: number;
  /** Temps cumulé, en centièmes */
  cumulativeCs: number;
}

export type Pool = 25 | 50;

export interface EventRef {
  distance: number;
  stroke: string;
  pool: Pool;
}

export interface Race extends EventRef {
  timeCs: number;
  /** AAAA-MM-JJ */
  date: string;
  points: number | null;
  /** INT, NAT, ZON, REG, DEP, OTHER */
  level: string;
  city: string | null;
  club: string | null;
  /** Temps de passage cumulés, arrivée exclue */
  splits: Passage[];
}

const STROKE_ORDER = ["NL", "DOS", "BRASSE", "PAP", "4N"];

/** Clé d'une épreuve, aussi utilisée dans les adresses : « 25-NL-100 » */
export const eventKey = (e: EventRef) => `${e.pool}-${e.stroke}-${e.distance}`;

export function parseEventKey(key: string | null | undefined): EventRef | null {
  const m = key?.match(/^(25|50)-(NL|DOS|BRASSE|PAP|4N)-(\d{2,4})$/);
  return m ? { pool: Number(m[1]) as Pool, stroke: m[2] as string, distance: Number(m[3]) } : null;
}

/** Ordre habituel des programmes : bassin, nage, distance */
export function compareEvents(a: EventRef, b: EventRef): number {
  return (
    a.pool - b.pool ||
    STROKE_ORDER.indexOf(a.stroke) - STROKE_ORDER.indexOf(b.stroke) ||
    a.distance - b.distance
  );
}

export const byDate = (a: { date: string; timeCs: number }, b: { date: string; timeCs: number }) =>
  a.date.localeCompare(b.date) || a.timeCs - b.timeCs;

export const fastest = <T extends { timeCs: number }>(list: T[]): T | null =>
  list.reduce<T | null>((best, r) => (!best || r.timeCs < best.timeCs ? r : best), null);

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/** Date décalée d'un nombre d'années (le 29 février devient le 28) */
export function shiftYears(iso: string, years: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const day = m === 2 && d === 29 ? 28 : d;
  return `${y + years}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
