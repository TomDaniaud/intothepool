import { canAccess, getSwimmer, targetQualification } from "@intothepool/core";
import { getViewer } from "@/lib/auth/server";
import { loadQualifications } from "@/lib/qualifications";
import { getDb } from "@/lib/server";

const noStore = { headers: { "Cache-Control": "private, no-store" } };

/**
 * Épreuve cible du nageur pour la fiche (grilles nationales et internationales) (lue dans le navigateur : la fiche reste une page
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
  const { list, international, since } = await loadQualifications(iuf, swimmer, user.id);
  // Grilles nationales et sélections internationales : l'écart le plus petit l'emporte, une
  // grille internationale n'apparaît donc que pour un nageur proche d'une sélection
  const target = targetQualification([...list, ...international]);
  if (!target) return Response.json({ state: "empty" }, noStore);
  return Response.json(
    { state: "ok", target, since, qualified: list.filter((q) => q.qualified).length },
    noStore,
  );
}
