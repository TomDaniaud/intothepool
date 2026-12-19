import { findRivals, todayInParis } from "@intothepool/core";
import type { RankingQuery } from "@intothepool/ffn";
import { displayName, titleCase } from "@/lib/format";
import { getDb } from "@/lib/server";
import { fail, noStore } from "@/lib/studio/api";
import { openSwimmer, studioAccess, toRace } from "@/lib/studio/server";
import { latestSeasonBests } from "@/lib/studio/standing";
import type { RivalData } from "@/lib/studio/types";

export const maxDuration = 60;

/** Nageurs du même âge les plus proches d'un nageur, d'après les classements déjà lus */
export async function GET(request: Request) {
  const access = await studioAccess();
  if (access.state !== "ok") return fail(401, "Compte requis");
  const iuf = new URL(request.url).searchParams.get("iuf") ?? "";
  if (!/^\d+$/.test(iuf)) return fail(404, "Nageur inconnu");
  const opened = await openSwimmer(iuf, access.user.id);
  if ("error" in opened) return fail(503, opened.error);
  const { birthYear, gender } = opened.swimmer;
  const bests = latestSeasonBests(
    { birthYear, gender: gender === "X" ? null : gender },
    opened.history.performances.map(toRace),
    todayInParis(),
  );
  const rivals = await findRivals(
    getDb(),
    iuf,
    [...bests.values()].map(({ race, ranking: { pool, stroke, ...q } }) => ({
      timeCs: race.timeCs,
      ranking: { ...q, poolSize: pool, stroke: stroke as RankingQuery["stroke"] },
    })),
  );
  const data: RivalData[] = rivals.map(({ name, clubName, ...r }) => ({
    ...r,
    name: displayName(name.lastName, name.firstName),
    clubName: clubName && titleCase(clubName),
  }));
  return Response.json(data, { headers: noStore });
}
