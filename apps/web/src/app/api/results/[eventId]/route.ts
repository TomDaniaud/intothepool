import {
  findRoundGap,
  getArchivedEventResults,
  getCompetition,
  getEventResultsRef,
  roundKey,
  storeResultGroups,
} from "@intothepool/core";
import { isFfnError, liveffnUrls } from "@intothepool/ffn";
import { after } from "next/server";
import { type LiveRoundResults, slimResult } from "@/lib/live-results";
import { rateLimit } from "@/lib/rate-limit";
import { getDb, getFfn, recordFfnIssue } from "@/lib/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notYet = () =>
  Response.json(
    { error: "not_published" },
    { status: 404, headers: { "Cache-Control": "public, s-maxage=60" } },
  );

/**
 * Résultats d'un tour d'une compétition en cours, lus sur LiveFFN.
 * Une réponse par tour, partagée par tous les nageurs via le cache CDN (2 min).
 */
export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!UUID.test(eventId)) return Response.json({ error: "not_found" }, { status: 404 });

  const limited = await rateLimit(request, "live");
  if (limited) return limited;

  // Compétition terminée : le classement est archivé en base, LiveFFN n'est plus sollicité
  const archived = await getArchivedEventResults(getDb(), eventId);
  if (archived) {
    return Response.json(archived satisfies LiveRoundResults, {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  }

  const event = await getEventResultsRef(getDb(), eventId);
  if (!event) return Response.json({ error: "not_found" }, { status: 404 });
  if (!event.ffnEventId || (event.startsAt && event.startsAt.getTime() > Date.now()))
    return notYet();

  try {
    const page = await getFfn().liveffn.getResults(event.competitionId, event.ffnEventId);
    // La page lue contient tous les tours de l'épreuve : on les garde en base (provisoires,
    // réécrits à l'archivage), sans requête de plus à LiveFFN et sans retarder la réponse
    after(() => keepResults(event.competitionId, page));
    const key = roundKey(event.race, event.round, event.category, event.label);
    const group = page.groups.find(
      (g) => g.race && roundKey(g.race, g.round, g.category, g.label) === key,
    );
    // Même tour dans toutes les catégories d'âge (Maîtres : le programme dit « 100 NL Séries »,
    // les résultats « 100 NL Séries C1 », « … C2 »…) : le nageur peut être dans une autre
    const roundOnly = roundKey(event.race, event.round, null, event.label);
    const categories = page.groups.filter(
      (g) =>
        g.race && g.results.length > 0 && roundKey(g.race, g.round, null, g.label) === roundOnly,
    );
    const toRound = (g: (typeof page.groups)[number]): LiveRoundResults => ({
      label: g.label,
      rankedCount: g.results.filter((r) => r.rank !== null).length,
      results: g.results.map(slimResult),
    });
    if (!group?.results.length && categories.length === 0) {
      // « Pas encore publié » alors que le tour est passé depuis longtemps : échec silencieux,
      // signalé à l'administration
      const gap = findRoundGap(
        event,
        page.groups,
        liveffnUrls.results(event.competitionId, event.ffnEventId),
      );
      if (gap) recordFfnIssue(gap);
      return notYet();
    }

    const body: LiveRoundResults = {
      ...(group ? toRound(group) : { label: event.label, rankedCount: 0, results: [] }),
      ...(categories.length > 1 || (categories.length === 1 && categories[0] !== group)
        ? { categories: categories.map(toRound) }
        : {}),
    };
    return Response.json(body, {
      headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" },
    });
  } catch (error) {
    // Pas de page de résultats pour cette épreuve : pas encore publiés
    if (isFfnError(error) && (error.code === "NOT_FOUND" || error.code === "COMPETITION_CLOSED"))
      return notYet();
    const blocked = isFfnError(error) && error.code === "BLOCKED";
    return Response.json(
      { error: blocked ? "source_paused" : "source_unavailable" },
      { status: 503, headers: { "Cache-Control": "public, s-maxage=30" } },
    );
  }
}

/** Enregistre les tours d'une page de résultats lue en direct ; une erreur ne gêne pas l'affichage */
async function keepResults(
  competitionId: string,
  page: Awaited<ReturnType<ReturnType<typeof getFfn>["liveffn"]["getResults"]>>,
) {
  try {
    const db = getDb();
    const competition = await getCompetition(db, competitionId);
    if (competition?.status !== "active") return;
    await storeResultGroups(
      db,
      competitionId,
      page.groups.map((group) => ({ eventId: page.eventId, group })),
      "groups",
    );
  } catch (error) {
    console.error(`Résultats ${competitionId}/${page.eventId} non enregistrés`, error);
  }
}
