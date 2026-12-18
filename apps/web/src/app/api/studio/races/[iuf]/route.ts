import { getSwimmer } from "@intothepool/core";
import { getDb } from "@/lib/server";
import {
  findSwimmer,
  loadHistory,
  studioAccess,
  toRace,
  toStudioSwimmer,
} from "@/lib/studio/server";

export const maxDuration = 60;
const noStore = { "Cache-Control": "private, no-store" };

/** Historique d'un autre nageur, pour les comparaisons et le tableau des nageurs suivis */
export async function GET(_: Request, { params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  const access = await studioAccess();
  const fail = (status: number, error: string) =>
    Response.json({ error }, { status, headers: noStore });
  if (access.state !== "ok") return fail(401, "Compte requis");
  if (!/^\d+$/.test(iuf) || !(await findSwimmer(iuf, access.user.id)))
    return fail(404, "Nageur inconnu");
  const result = await loadHistory(iuf, access.user.id);
  if ("error" in result) return fail(503, result.error as string);
  const swimmer = await getSwimmer(getDb(), iuf);
  if (!swimmer) return fail(404, "Nageur inconnu");
  return Response.json(
    {
      swimmer: toStudioSwimmer(swimmer, swimmer.club?.name ?? null),
      races: result.history.performances.map(toRace),
    },
    { headers: noStore },
  );
}
