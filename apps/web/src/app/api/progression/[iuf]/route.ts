import {
  canAccess,
  getStoredHistory,
  getSwimmer,
  getSwimmerRaces,
  personalRecords,
} from "@intothepool/core";
import { getViewer } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

const PREVIEW = 4;
const noStore = { headers: { "Cache-Control": "private, no-store" } };

/**
 * Aperçu de la progression pour la fiche nageur : les records personnels les plus récents.
 * Réservé aux comptes premium, lu en base seulement (jamais de requête Extranat ici : c'est
 * l'ouverture de la page Progression qui récupère l'historique).
 */
export async function GET(_: Request, { params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^\d+$/.test(iuf)) return Response.json({ state: "none" }, { status: 404 });
  const { user, viewer } = await getViewer();
  if (!user) return Response.json({ state: "anonymous" }, noStore);
  if (!canAccess("premium", viewer)) return Response.json({ state: "locked" }, noStore);
  const db = getDb();
  if (!(await getSwimmer(db, iuf))) return Response.json({ state: "none" }, { status: 404 });
  const [races, history] = await Promise.all([getSwimmerRaces(db, iuf), getStoredHistory(db, iuf)]);
  if (history.length === 0 && races.length === 0) return Response.json({ state: "empty" }, noStore);
  const records = personalRecords(races, history)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, PREVIEW);
  return Response.json({ state: "ok", records }, noStore);
}
