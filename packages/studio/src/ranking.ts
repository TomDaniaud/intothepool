/**
 * Position dans un classement et repères de niveau (premier, médiane et temps d'entrée du top n %).
 * Le classement donne le nombre total de nageurs, et au moins les 100 premiers.
 */
import { median, type Passage } from "./race";

export interface RankingTimes {
  total: number;
  /** Temps connus, du plus rapide au plus lent : tous, ou les premiers seulement */
  times: number[];
}

export interface Standing {
  total: number;
  /** Rang exact, null au-delà des temps connus */
  rank: number | null;
  /** Top n % : exact si `rank` l'est, sinon la part dont le nageur est déjà exclu */
  topPercent: number;
}

/** Rang d'un temps : 1 + nombre de nageurs strictement plus rapides */
export function standing(ranking: RankingTimes, timeCs: number): Standing | null {
  const { times, total } = ranking;
  if (total === 0 || times.length === 0) return null;
  const last = times.at(-1) as number;
  if (timeCs > last && times.length < total)
    return { total, rank: null, topPercent: (times.length / total) * 100 };
  let faster = 0;
  while (faster < times.length && (times[faster] as number) < timeCs) faster++;
  const rank = Math.min(faster + 1, total);
  return { total, rank, topPercent: (rank / total) * 100 };
}

/** « 4,9 » sous 10, « 12 » au-delà ; arrondi vers le haut : jamais un meilleur top qu'en vrai */
export function formatPercent(value: number): string {
  if (value >= 10) return String(Math.ceil(value - 1e-9));
  return (Math.ceil(value * 10 - 1e-9) / 10).toLocaleString("fr-FR");
}

export interface Level {
  percent: number;
  /** Nombre de nageurs dans ce top */
  count: number;
  firstCs: number;
  medianCs: number;
  /** Temps du dernier nageur de ce top : celui qu'il faut égaler pour y entrer */
  entryCs: number;
}

/** Repères du top n % ; null quand les temps connus ne vont pas assez loin */
export function level(ranking: RankingTimes, percent: number): Level | null {
  const count = Math.max(1, Math.ceil((ranking.total * percent) / 100 - 1e-9));
  if (ranking.total === 0 || count > ranking.times.length) return null;
  const top = ranking.times.slice(0, count);
  return {
    percent,
    count,
    firstCs: top[0] as number,
    medianCs: Math.round(median(top) as number),
    entryCs: top.at(-1) as number,
  };
}

/** Plus grand top n % entièrement connu : 100 si tout le classement l'est */
export const knownPercent = (r: RankingTimes) =>
  r.total === 0 ? 0 : Math.min(100, (r.times.length / r.total) * 100);

export interface RankedSwim {
  rank: number;
  clubName: string | null;
  region: string | null;
  timeCs: number;
  splits: Passage[];
}

/** Les mieux représentés parmi les premiers : clubs ou régions, avec leur meilleur rang */
export function topGroups(
  rows: RankedSwim[],
  by: "clubName" | "region",
): Array<{ name: string; count: number; bestRank: number }> {
  const groups = new Map<string, { name: string; count: number; bestRank: number }>();
  for (const row of rows) {
    const name = row[by];
    if (!name) continue;
    const g = groups.get(name);
    if (g) {
      g.count++;
      g.bestRank = Math.min(g.bestRank, row.rank);
    } else groups.set(name, { name, count: 1, bestRank: row.rank });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.bestRank - b.bestRank);
}

export interface ClubRow<T> {
  name: string;
  /** 100 points au premier d'une épreuve, 1 au centième */
  points: number;
  swimmers: number;
  bestRank: number;
  /** Places parmi les 100 premiers, de la meilleure à la moins bonne */
  places: T[];
}

/** Clubs d'un âge sur plusieurs épreuves : chaque place dans les 100 premiers rapporte */
export function rankClubs<T extends { iuf: string; rank: number; clubName: string | null }>(
  places: T[],
): Array<ClubRow<T>> {
  const clubs = new Map<string, T[]>();
  for (const place of places) {
    if (!place.clubName || place.rank > 100) continue;
    clubs.set(place.clubName, [...(clubs.get(place.clubName) ?? []), place]);
  }
  return [...clubs.entries()]
    .map(([name, list]) => ({
      name,
      points: list.reduce((sum, p) => sum + 101 - p.rank, 0),
      swimmers: new Set(list.map((p) => p.iuf)).size,
      bestRank: Math.min(...list.map((p) => p.rank)),
      places: [...list].sort((a, b) => a.rank - b.rank),
    }))
    .sort((a, b) => b.points - a.points);
}

interface SeasonSwim {
  iuf: string;
  distance: number;
  stroke: string;
  timeCs: number;
}

/**
 * Progression de chaque nageur entre deux saisons : gain médian (en %, positif si plus rapide) sur
 * les épreuves nagées les deux fois. Absent du résultat sans épreuve commune.
 */
export function seasonGains(now: SeasonSwim[], before: SeasonSwim[]): Map<string, number> {
  const key = (s: SeasonSwim) => `${s.iuf}|${s.stroke}|${s.distance}`;
  const previous = new Map(before.map((s) => [key(s), s.timeCs]));
  const gains = new Map<string, number[]>();
  for (const swim of now) {
    const old = previous.get(key(swim));
    if (!old) continue;
    const list = gains.get(swim.iuf) ?? [];
    list.push(((old - swim.timeCs) / old) * 100);
    gains.set(swim.iuf, list);
  }
  return new Map([...gains].map(([iuf, list]) => [iuf, median(list) as number]));
}
