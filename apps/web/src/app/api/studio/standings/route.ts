import { getSwimmer, listStoredRankingTimes, todayInParis } from "@intothepool/core";
import { rankingSeasonOf } from "@intothepool/studio";
import { getDb } from "@/lib/server";
import { studioAccess } from "@/lib/studio/server";
import { type RankingData, rankingKey } from "@/lib/studio/types";

const noStore = { "Cache-Control": "private, no-store" };

/**
 * Classements déjà en base pour l'âge d'un nageur, cette saison et la précédente : remplit d'un
 * coup les tableaux, qui ne demandent ensuite un par un que ceux qui manquent.
 */
export async function GET(request: Request) {
  const access = await studioAccess();
  if (access.state !== "ok") return Response.json({}, { status: 401, headers: noStore });
  const iuf = new URL(request.url).searchParams.get("iuf") ?? "";
  const swimmer = /^\d+$/.test(iuf) ? await getSwimmer(getDb(), iuf) : null;
  const { birthYear, gender } = swimmer ?? {};
  if (!birthYear || (gender !== "F" && gender !== "M"))
    return Response.json({}, { headers: noStore });
  const season = rankingSeasonOf(todayInParis());
  const stored = await listStoredRankingTimes(getDb(), {
    gender,
    seasons: [season, season - 1],
    ages: [season - birthYear, season - 1 - birthYear],
  });
  const out: Record<string, RankingData> = {};
  for (const { query, total, times, readAt } of stored) {
    if (query.age !== query.season - birthYear) continue;
    const { poolSize, ...q } = query;
    out[rankingKey({ ...q, pool: poolSize })] = { total, times, readAt: readAt.toISOString() };
  }
  return Response.json(out, { headers: noStore });
}
