import {
  getCompetition,
  getCompetitionEvents,
  matchEntryToEvent,
  parisDateTime,
  readSwimmerEntries,
} from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import { rateLimit } from "@/lib/rate-limit";
import { getDb, getFfn } from "@/lib/server";

export interface NextRace {
  /** Épreuve : distance, nage, relais */
  distance: number;
  stroke: string;
  isRelay: boolean;
  round: string | null;
  heat: number | null;
  lane: number | null;
  entryTimeCs: number | null;
  /** ISO, heure prévue au programme */
  startsAt: string | null;
}

/**
 * Prochaine course d'un nageur sur une compétition (accueil, « Mes nageurs en compétition »).
 * Les tours suivants possibles (finales) ne sont pas comptés : ils dépendent des résultats.
 * Partagée par tous les comptes qui suivent ce nageur via le cache CDN (2 min).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ competitionId: string; iuf: string }> },
) {
  const { competitionId, iuf } = await params;
  if (!/^\d+$/.test(competitionId) || !/^-?\d+$/.test(iuf))
    return Response.json({ error: "not_found" }, { status: 404 });

  const limited = await rateLimit(request, "live");
  if (limited) return limited;

  const db = getDb();
  const competition = await getCompetition(db, competitionId);
  if (!competition) return Response.json({ error: "not_found" }, { status: 404 });

  try {
    const { entries } = await readSwimmerEntries(db, getFfn().liveffn, competitionId, iuf, {
      year: Number(competition.startDate.slice(0, 4)),
      maxAgeMs: 2 * 60_000,
    });
    const events = await getCompetitionEvents(db, competitionId).catch(() => []);
    const now = Date.now();
    const upcoming = entries
      .map((entry) => {
        const event = matchEntryToEvent(
          { race: entry.race, at: parisDateTime(entry.date, entry.time) },
          events,
        );
        return { entry, event, at: event?.startsAt ?? parisDateTime(entry.date, entry.time) };
      })
      .filter((r) => r.at !== null && r.at.getTime() > now)
      .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0));
    const first = upcoming[0];
    const next: NextRace | null =
      first?.event || first?.entry.race
        ? {
            distance: first.event?.distance ?? first.entry.race?.distance ?? 0,
            stroke: first.event?.stroke ?? first.entry.race?.stroke ?? "",
            isRelay: first.event?.isRelay ?? (first.entry.race?.relayLegs ?? null) !== null,
            round: first.event?.round ?? null,
            heat: first.entry.heat,
            lane: first.entry.lane,
            entryTimeCs: first.entry.entryTimeCs,
            startsAt: first.at?.toISOString() ?? null,
          }
        : null;
    return Response.json(
      { next },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=120" } },
    );
  } catch (error) {
    const closed = isFfnError(error) && error.code === "COMPETITION_CLOSED";
    return Response.json(
      { next: null, error: closed ? "not_published" : "source_unavailable" },
      { status: closed ? 200 : 503, headers: { "Cache-Control": "public, s-maxage=60" } },
    );
  }
}
