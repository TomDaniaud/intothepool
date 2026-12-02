import { canAccess, getSwimmer, targetQualification } from "@intothepool/core";
import { getViewer } from "@/lib/auth/server";
import { loadQualifications } from "@/lib/qualifications";
import { getDb } from "@/lib/server";

const noStore = { headers: { "Cache-Control": "private, no-store" } };

/**
 * Épreuve cible du nageur pour la fiche (lue dans le navigateur : la fiche reste une page
 * publique en cache). Réservée aux comptes premium : elle peut relire l'historique Extranat.
 */
export async function GET(_: Request, { params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^\d+$/.test(iuf)) return Response.json({ state: "none" }, { status: 404 });
  const { user, viewer } = await getViewer();
  if (!user) return Response.json({ state: "anonymous" }, noStore);
  if (!canAccess("premium", viewer)) return Response.json({ state: "locked" }, noStore);
  const swimmer = await getSwimmer(getDb(), iuf);
  if (!swimmer) return Response.json({ state: "none" }, { status: 404 });
  const { list, since } = await loadQualifications(iuf, swimmer, user.id);
  const target = targetQualification(list);
  if (!target) return Response.json({ state: "empty" }, noStore);
  return Response.json(
    { state: "ok", target, since, qualified: list.filter((q) => q.qualified).length },
    noStore,
  );
}
