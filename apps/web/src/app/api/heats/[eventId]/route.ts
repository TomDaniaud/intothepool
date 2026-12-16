import { readHeats } from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import { rateLimit } from "@/lib/rate-limit";
import { getDb, getFfn } from "@/lib/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Composition des séries d'un tour : gardée en base à chaque lecture LiveFFN, relue au plus
 * toutes les 5 min (jamais une fois la compétition figée), servie depuis la base si LiveFFN échoue.
 * Une réponse par tour, partagée par tous les nageurs via le cache CDN.
 */
export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!UUID.test(eventId)) return Response.json({ error: "not_found" }, { status: 404 });

  const limited = await rateLimit(request, "live");
  if (limited) return limited;

  try {
    const read = await readHeats(getDb(), getFfn().liveffn, eventId);
    if (read.status === "not_found") return Response.json({ error: "not_found" }, { status: 404 });
    if (read.status === "not_published") {
      return Response.json(
        { error: "not_published" },
        { status: 404, headers: { "Cache-Control": "public, s-maxage=300" } },
      );
    }
    // Compétition figée : la composition ne bouge plus
    const cache = read.frozen
      ? "public, s-maxage=86400, stale-while-revalidate=604800"
      : "public, s-maxage=300, stale-while-revalidate=900";
    return Response.json(read.page, { headers: { "Cache-Control": cache } });
  } catch (error) {
    const blocked = isFfnError(error) && error.code === "BLOCKED";
    return Response.json(
      { error: blocked ? "source_paused" : "source_unavailable" },
      { status: 503, headers: { "Cache-Control": "public, s-maxage=30" } },
    );
  }
}
