import {
  canAccess,
  computeProgression,
  getStoredHistory,
  getSwimmer,
  todayInParis,
} from "@intothepool/core";
import { getViewer } from "@/lib/auth/server";
import { getDb } from "@/lib/server";

/** Épreuves montrées en aperçu (la courbe garde toute la carrière, comme la page Progression) */
const EVENTS = 3;
const noStore = { headers: { "Cache-Control": "private, no-store" } };

/**
 * Aperçu de la progression pour la fiche nageur : la courbe des temps de ses épreuves les plus
 * nagées récemment. Réservé aux comptes premium, lu en base seulement (jamais de requête
 * Extranat ici : c'est l'ouverture de la page Progression qui récupère l'historique).
 */
export async function GET(_: Request, { params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^\d+$/.test(iuf)) return Response.json({ state: "none" }, { status: 404 });
  const { user, viewer } = await getViewer();
  if (!user) return Response.json({ state: "anonymous" }, noStore);
  if (!canAccess("premium", viewer)) return Response.json({ state: "locked" }, noStore);
  const db = getDb();
  if (!(await getSwimmer(db, iuf))) return Response.json({ state: "none" }, { status: 404 });
  const history = await getStoredHistory(db, iuf);
  // Seules les épreuves nagées plusieurs fois font une courbe ; les plus récentes d'abord
  const events = computeProgression(
    history.map((h) => ({ ...h, level: "OTHER", points: null })),
    todayInParis(),
  )
    .filter((e) => e.count >= 2)
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.count - a.count)
    .slice(0, EVENTS)
    .map((e) => ({
      distance: e.distance,
      stroke: e.stroke,
      poolSize: e.poolSize,
      personalBest: e.personalBest,
      yearImprovementCs: e.yearImprovementCs,
      points: e.points.map((p) => ({
        date: p.date,
        timeCs: p.timeCs,
        personalBest: p.personalBest,
      })),
    }));
  if (events.length === 0) return Response.json({ state: "empty" }, noStore);
  return Response.json({ state: "ok", events }, noStore);
}
