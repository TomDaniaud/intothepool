import {
  MIN_SEARCH_LENGTH,
  searchClubs,
  searchCompetitions,
  searchSwimmers,
} from "@intothepool/core";
import { rateLimit } from "@/lib/rate-limit";
import type { SearchHit } from "@/lib/search";
import { getDb } from "@/lib/server";

const MAX_HITS = 10;
/** À pertinence égale : nageurs, puis compétitions, puis clubs */
const TYPE_ORDER = { swimmer: 0, competition: 1, club: 2 } as const;

/** Recherche de l'accueil : nageurs, compétitions et clubs mêlés, les plus pertinents d'abord */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 60);
  if (q.trim().length < MIN_SEARCH_LENGTH) {
    return Response.json({ hits: [] }, { headers: { "Cache-Control": "public, s-maxage=3600" } });
  }
  const limited = await rateLimit(request, "search");
  if (limited) return limited;
  const db = getDb();
  const [swimmers, competitions, clubs] = await Promise.all([
    searchSwimmers(db, q, MAX_HITS),
    searchCompetitions(db, q, 6),
    searchClubs(db, q, 6),
  ]);
  const hits: SearchHit[] = [
    ...swimmers.map((s) => ({ type: "swimmer" as const, ...s })),
    ...competitions.map((c) => ({ type: "competition" as const, ...c })),
    ...clubs.map((c) => ({ type: "club" as const, ...c })),
  ]
    .sort((a, b) => b.score - a.score || TYPE_ORDER[a.type] - TYPE_ORDER[b.type])
    .slice(0, MAX_HITS);
  // Le CDN absorbe les recherches répétées ; l'index ne bouge qu'au passage de la synchro
  return Response.json(
    { hits },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
