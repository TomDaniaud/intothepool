import {
  MIN_SEARCH_LENGTH,
  searchClubs,
  searchCompetitions,
  searchSwimmers,
} from "@intothepool/core";
import { rateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/server";

/** Recherche de l'accueil : nageurs, compétitions et clubs en une requête */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 60);
  if (q.trim().length < MIN_SEARCH_LENGTH) {
    return Response.json(
      { swimmers: [], competitions: [], clubs: [] },
      { headers: { "Cache-Control": "public, s-maxage=3600" } },
    );
  }
  const limited = await rateLimit(request, "search");
  if (limited) return limited;
  const db = getDb();
  const [swimmers, competitions, clubs] = await Promise.all([
    searchSwimmers(db, q, 8),
    searchCompetitions(db, q, 4),
    searchClubs(db, q, 4),
  ]);
  // Le CDN absorbe les recherches répétées ; l'index ne bouge qu'au passage de la synchro
  return Response.json(
    { swimmers, competitions, clubs },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
