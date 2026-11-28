import { MIN_SEARCH_LENGTH, searchSwimmers } from "@intothepool/core";
import { rateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/server";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  if (q.trim().length < MIN_SEARCH_LENGTH) {
    return Response.json({ hits: [] }, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  }
  const limited = await rateLimit(request, "search");
  if (limited) return limited;
  const hits = await searchSwimmers(getDb(), q.slice(0, 60));
  // Le CDN absorbe les recherches répétées ; l'index ne bouge qu'au passage de la synchro
  return Response.json(
    { hits },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
