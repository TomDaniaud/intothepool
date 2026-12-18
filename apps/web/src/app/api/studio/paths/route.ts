import { getRanking } from "@intothepool/core";
import { isFfnError, RANKING_MAX_AGE, RANKING_MIN_AGE, rankingEventId } from "@intothepool/ffn";
import { FIRST_RANKING_SEASON, followCohort, rankingSeasonOf } from "@intothepool/studio";
import { z } from "zod";
import { getDb, getStudioFfn } from "@/lib/server";
import { allowRead, studioAccess } from "@/lib/studio/server";
import type { PathsData } from "@/lib/studio/types";

// Deux classements complets à lire la première fois, une dizaine de secondes chacun
export const maxDuration = 60;

const noStore = { "Cache-Control": "private, no-store" };
const Query = z.object({
  iuf: z.string().regex(/^\d+$/),
  season: z.coerce.number().int(),
  pool: z.enum(["25", "50"]),
  gender: z.enum(["F", "M"]),
  distance: z.coerce.number().int(),
  stroke: z.enum(["NL", "DOS", "BRASSE", "PAP", "4N"]),
  age: z.coerce.number().int().min(RANKING_MIN_AGE).max(RANKING_MAX_AGE),
  time: z.coerce.number().int().positive(),
  years: z.coerce.number().int().min(1).max(4),
});

const fail = (status: number, error: string) =>
  Response.json({ error }, { status, headers: noStore });

/**
 * Ce que sont devenus ceux qui nageaient ce temps au même âge, `years` saisons plus tôt. Seules
 * des valeurs de groupe sortent d'ici, jamais le nom d'un nageur.
 */
export async function GET(request: Request) {
  const access = await studioAccess();
  if (access.state !== "ok") return fail(access.state === "anonymous" ? 401 : 403, access.state);
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Critères invalides");
  const { iuf, pool, age, season, years, time, ...q } = parsed.data;
  const from = season - years;
  if (
    rankingEventId(q) === null ||
    season > rankingSeasonOf(new Date().toISOString().slice(0, 10)) ||
    from < FIRST_RANKING_SEASON ||
    age + years > RANKING_MAX_AGE
  )
    return fail(404, "Classement inexistant");
  const allowed = await allowRead(access.user.id, [
    { name: "studio-full-hour", limit: 60, windowSeconds: 3_600 },
  ]);
  if (!allowed) return fail(429, "Beaucoup de lectures d'affilée : réessayez plus tard");
  const deps = { db: getDb(), extranat: getStudioFfn().extranat };
  const read = (s: number, a: number) =>
    getRanking(
      deps,
      { ...q, poolSize: Number(pool) as 25 | 50, season: s, age: a },
      { full: true },
    );
  try {
    const [start, end] = await Promise.all([read(from, age), read(season, age + years)]);
    if (!start.field || !end.field) return fail(503, "Classement momentanément indisponible");
    const data: PathsData = { cohort: followCohort(start.field, end.field, time, iuf), from };
    return Response.json(data, { headers: noStore });
  } catch (error) {
    if (!isFfnError(error)) console.error("Trajectoires indisponibles", error);
    return fail(503, "Classement momentanément indisponible");
  }
}
