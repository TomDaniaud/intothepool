import {
  ageInSeason,
  type EventRef,
  eventKey,
  fastest,
  groupBy,
  type Race,
  rankingSeasonOf,
  type Standing,
  standing,
} from "@intothepool/studio";
import type { RankingData, RankingKey, StudioSwimmer } from "./types";

/** Âges classés par Extranat */
const MIN_AGE = 12;
const MAX_AGE = 24;

/** Classement où situer un nageur pour une saison ; null si la FFN n'en publie pas */
export function swimmerRanking(
  swimmer: Pick<StudioSwimmer, "birthYear" | "gender">,
  event: EventRef,
  season: number,
): RankingKey | null {
  const { birthYear, gender } = swimmer;
  if (!birthYear || !gender || event.distance < 50 || season < 2004) return null;
  const age = ageInSeason(season, birthYear);
  if (age < MIN_AGE) return null;
  const { distance, stroke, pool } = event;
  return { season, pool, gender, distance, stroke, age: age > MAX_AGE ? null : age };
}

export interface SeasonBest {
  season: number;
  race: Race;
  ranking: RankingKey;
}

/**
 * Meilleure course de chaque épreuve dans sa dernière saison classée, cette année ou la
 * précédente : en janvier, une épreuve pas encore renagée garde son rang de l'an passé.
 */
export function latestSeasonBests(
  swimmer: Pick<StudioSwimmer, "birthYear" | "gender">,
  races: Race[],
  today: string,
): Map<string, SeasonBest> {
  const current = rankingSeasonOf(today);
  const out = new Map<string, SeasonBest>();
  for (const [key, list] of groupBy(races, eventKey)) {
    const season = Math.max(...list.map((r) => rankingSeasonOf(r.date)));
    if (season < current - 1) continue;
    const race = fastest(list.filter((r) => rankingSeasonOf(r.date) === season));
    const ranking = race && swimmerRanking(swimmer, race, season);
    if (race && ranking) out.set(key, { season, race, ranking });
  }
  return out;
}

export const standingOf = (data: RankingData | null, timeCs: number): Standing | null =>
  data ? standing(data, timeCs) : null;
