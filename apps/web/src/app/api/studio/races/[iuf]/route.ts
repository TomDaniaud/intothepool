import { todayInParis } from "@intothepool/core";
import { fail, noStore } from "@/lib/studio/api";
import {
  openSwimmer,
  studioAccess,
  studioGrids,
  toRace,
  toStudioSwimmer,
} from "@/lib/studio/server";

export const maxDuration = 60;

/** Historique d'un autre nageur, pour les comparaisons et le tableau des nageurs suivis */
export async function GET(_: Request, { params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  const access = await studioAccess();
  if (access.state !== "ok") return fail(401, "Compte requis");
  if (!/^\d+$/.test(iuf)) return fail(404, "Nageur inconnu");
  const opened = await openSwimmer(iuf, access.user.id);
  if ("error" in opened) return fail(503, opened.error);
  const { swimmer, history } = opened;
  return Response.json(
    {
      swimmer: toStudioSwimmer(swimmer, swimmer.club?.name ?? null),
      races: history.performances.map(toRace),
      // Sans les grilles, la comparaison reste possible
      grids: await studioGrids(swimmer, history, todayInParis()).catch(() => []),
    },
    { headers: noStore },
  );
}
