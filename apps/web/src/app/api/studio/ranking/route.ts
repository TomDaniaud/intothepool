import { getRanking } from "@intothepool/core";
import { isFfnError, rankingArea, rankingEventId } from "@intothepool/ffn";
import { FIRST_RANKING_SEASON, rankingSeasonOf } from "@intothepool/studio";
import { z } from "zod";
import { getDb, getStudioFfn } from "@/lib/server";
import { fail, noStore, RankingParams } from "@/lib/studio/api";
import { allowRead, studioAccess } from "@/lib/studio/server";
import type { RankingData } from "@/lib/studio/types";

// Un classement complet pèse plusieurs Mo chez Extranat : une dizaine de secondes la première fois
export const maxDuration = 60;

const Query = RankingParams.extend({
  season: RankingParams.shape.season.min(FIRST_RANKING_SEASON),
  age: RankingParams.shape.age.optional(),
  area: z.coerce
    .number()
    .int()
    .refine((id) => rankingArea(id) !== null)
    .optional(),
  depth: z.enum(["times", "rows", "full"]).default("times"),
});

/** Classement d'une épreuve (saison, bassin, âge), lu en base ou chez Extranat */
export async function GET(request: Request) {
  const access = await studioAccess();
  if (access.state !== "ok") return fail(access.state === "anonymous" ? 401 : 403, access.state);
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Critères invalides");
  const { pool, depth, age, area, ...q } = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (rankingEventId(q) === null || q.season > rankingSeasonOf(today))
    return fail(404, "Classement inexistant");
  const allowed = await allowRead(access.user.id, [
    { name: "studio-ranking-min", limit: 90, windowSeconds: 60 },
    { name: "studio-ranking-day", limit: 1_500, windowSeconds: 86_400 },
    ...(depth === "full" ? [{ name: "studio-full-hour", limit: 60, windowSeconds: 3_600 }] : []),
  ]);
  if (!allowed) return fail(429, "Beaucoup de lectures d'affilée");
  try {
    const ranking = await getRanking(
      { db: getDb(), extranat: getStudioFfn().extranat },
      { ...q, poolSize: Number(pool) as 25 | 50, age: age ?? null, area: area ?? null },
      { full: depth === "full" },
    );
    if (depth === "full" && age && ranking.times.length < ranking.total)
      return fail(503, "Classement complet momentanément indisponible");
    const data: RankingData = {
      total: ranking.total,
      times: ranking.times,
      ...(depth === "times" ? {} : { rows: ranking.rows }),
      readAt: ranking.readAt.toISOString(),
    };
    return Response.json(data, { headers: noStore });
  } catch (error) {
    // Part du studio épuisée : la page redemande un peu plus tard
    if (isFfnError(error) && error.code === "BLOCKED")
      return fail(429, "Extranat est très demandé : réessayez dans une minute");
    if (!isFfnError(error)) console.error("Classement indisponible", error);
    return fail(503, "Classement momentanément indisponible");
  }
}
