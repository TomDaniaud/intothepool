import "server-only";
import { getRanking, type StoredPerformance, todayInParis } from "@intothepool/core";
import type { RankingQuery } from "@intothepool/ffn";
import { type Standing, standing } from "@intothepool/studio";
import { getDb, getStudioFfn } from "@/lib/server";
import { toRace } from "./server";
import { latestSeasonBests } from "./standing";

export interface FrenchStanding extends Standing {
  /** Classement de son âge, ou toutes catégories après 24 ans */
  sameAge: boolean;
}

/**
 * Place d'un nageur parmi les Français de son âge dans une épreuve, pour sa dernière saison de
 * classement ; null si la FFN ne le classe pas. Une lecture d'Extranat au plus, gardée en base.
 */
export async function frenchStanding(
  swimmer: { iuf: string; birthYear: number | null; gender: string | null },
  performances: StoredPerformance[],
  event: { distance: number; stroke: string; poolSize: "25" | "50" },
): Promise<FrenchStanding | null> {
  const races = performances
    .filter(
      (p) =>
        p.distance === event.distance && p.stroke === event.stroke && p.poolSize === event.poolSize,
    )
    .map(toRace);
  const { birthYear } = swimmer;
  const gender = swimmer.gender === "F" || swimmer.gender === "M" ? swimmer.gender : null;
  const [best] = latestSeasonBests({ birthYear, gender }, races, todayInParis()).values();
  if (!best) return null;
  const { pool, stroke, ...query } = best.ranking;
  const ranking = await getRanking(
    { db: getDb(), extranat: getStudioFfn().extranat },
    { ...query, poolSize: pool, stroke: stroke as RankingQuery["stroke"] },
  );
  const place = standing(ranking, best.race.timeCs);
  return place && { ...place, sameAge: query.age !== null };
}
