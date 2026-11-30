import { getCompetition, getEventHeatsRef } from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import { rateLimit } from "@/lib/rate-limit";
import { getDb, getFfn } from "@/lib/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Composition des séries d'un tour, lue sur LiveFFN (la base ne la garde pas, même archivée).
 * Une réponse par tour, partagée par tous les nageurs via le cache CDN.
 */
export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!UUID.test(eventId)) return Response.json({ error: "not_found" }, { status: 404 });

  const limited = await rateLimit(request, "live");
  if (limited) return limited;

  const event = await getEventHeatsRef(getDb(), eventId);
  if (!event) return Response.json({ error: "not_found" }, { status: 404 });
  if (!event.heatsRef) {
    return Response.json(
      { error: "not_published" },
      { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } },
    );
  }

  try {
    const [page, competition] = await Promise.all([
      getFfn().liveffn.getHeats(event.competitionId, event.heatsRef),
      getCompetition(getDb(), event.competitionId),
    ]);
    // Compétition archivée : la composition ne bouge plus, LiveFFN n'est relu qu'une fois par jour
    const cache =
      competition?.status === "frozen"
        ? "public, s-maxage=86400, stale-while-revalidate=604800"
        : "public, s-maxage=300, stale-while-revalidate=900";
    return Response.json(page, { headers: { "Cache-Control": cache } });
  } catch (error) {
    const blocked = isFfnError(error) && error.code === "BLOCKED";
    return Response.json(
      { error: blocked ? "source_paused" : "source_unavailable" },
      { status: 503, headers: { "Cache-Control": "public, s-maxage=30" } },
    );
  }
}
