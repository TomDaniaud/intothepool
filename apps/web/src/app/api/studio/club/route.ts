import { getClubRanking } from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import { FIRST_RANKING_SEASON, rankingSeasonOf } from "@intothepool/studio";
import { z } from "zod";
import { getDb, getStudioFfn } from "@/lib/server";
import { fail, noStore, RankingParams } from "@/lib/studio/api";
import { allowRead, studioAccess } from "@/lib/studio/server";

export const maxDuration = 60;

const Query = RankingParams.pick({ pool: true, gender: true }).extend({
  club: z.string().regex(/^\d{1,6}$/),
  season: RankingParams.shape.season.min(FIRST_RANKING_SEASON),
});

/** Nageurs classés d'un club (saison, bassin, genre), lus en base ou chez Extranat */
export async function GET(request: Request) {
  const access = await studioAccess();
  if (access.state !== "ok") return fail(access.state === "anonymous" ? 401 : 403, access.state);
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Critères invalides");
  const { club, pool, season, gender } = parsed.data;
  if (season > rankingSeasonOf(new Date().toISOString().slice(0, 10)))
    return fail(404, "Classement inexistant");
  const allowed = await allowRead(access.user.id, [
    { name: "studio-club-min", limit: 20, windowSeconds: 60 },
    { name: "studio-club-day", limit: 300, windowSeconds: 86_400 },
  ]);
  if (!allowed) return fail(429, "Beaucoup de lectures d'affilée");
  try {
    const ranking = await getClubRanking(
      { db: getDb(), extranat: getStudioFfn().extranat },
      { clubId: club, season, poolSize: Number(pool) as 25 | 50, gender },
    );
    return Response.json(ranking, { headers: noStore });
  } catch (error) {
    if (isFfnError(error) && error.code === "BLOCKED")
      return fail(429, "Extranat est très demandé : réessayez dans une minute");
    if (!isFfnError(error)) console.error("Classement du club indisponible", error);
    return fail(503, "Classement du club momentanément indisponible");
  }
}
