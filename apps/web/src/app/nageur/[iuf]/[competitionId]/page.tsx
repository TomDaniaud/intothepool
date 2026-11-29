import {
  getCompetition,
  getCompetitionEvents,
  getSwimmer,
  getSwimmerResults,
  matchEntryToEvent,
  parisDateTime,
  type SwimmerResult,
} from "@intothepool/core";
import { isFfnError, liveffnUrls, type SwimmerEntry } from "@intothepool/ffn";
import { laterRounds, parseRound, sameRaceSameDay } from "@intothepool/ffn/pure";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RaceCard, type RoundData, type SwimmerRef } from "@/components/race-card";
import {
  accord,
  displayName,
  formatClock,
  formatDateRange,
  formatDay,
  formatTime,
  levelLabel,
  statusLabel,
} from "@/lib/format";
import { getDb, getFfn } from "@/lib/server";

// Engagements en direct : la page est régénérée au plus toutes les 2 minutes (cache CDN)
export const revalidate = 120;

// Aucune page générée au build : chacune l'est à la première visite, puis servie depuis le cache
// et régénérée au plus une fois par période de revalidation (protège la base et LiveFFN)
export function generateStaticParams() {
  return [];
}
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Params = Promise<{ iuf: string; competitionId: string }>;

export default async function SwimmerCompetitionPage({ params }: { params: Params }) {
  const { iuf, competitionId } = await params;
  if (!/^-?\d+$/.test(iuf) || !/^\d+$/.test(competitionId)) notFound();
  const db = getDb();
  const [swimmer, competition] = await Promise.all([
    getSwimmer(db, iuf),
    getCompetition(db, competitionId),
  ]);
  if (!swimmer || !competition) notFound();

  const results = await getSwimmerResults(db, iuf, competitionId);

  return (
    <main className="flex flex-col gap-6">
      <nav className="text-sm">
        <Link href={`/nageur/${iuf}`} className="text-sky-700 hover:underline">
          ← {displayName(swimmer.lastName, swimmer.firstName)}
        </Link>
      </nav>
      <section>
        <h1 className="text-2xl font-semibold tracking-tight">
          {competition.location ?? competition.name}
        </h1>
        <p className="text-neutral-600">{competition.name}</p>
        <p className="mt-1 text-sm text-neutral-500">
          {levelLabel[competition.level]} ·{" "}
          {competition.poolSize ? `bassin de ${competition.poolSize} m · ` : ""}
          {formatDateRange(competition.startDate, competition.endDate)}
        </p>
      </section>

      {results.length > 0 ? (
        <Results results={results} />
      ) : competition.status === "frozen" ? (
        <p className="text-neutral-600">
          Aucun résultat enregistré pour ce nageur sur cette compétition.
        </p>
      ) : (
        <LiveEntries
          competitionId={competitionId}
          swimmer={{
            iuf,
            lastName: swimmer.lastName,
            firstName: swimmer.firstName,
            birthYear: swimmer.birthYear,
          }}
          year={Number(competition.startDate.slice(0, 4))}
        />
      )}

      <p className="text-xs text-neutral-500">
        Source :{" "}
        <a
          className="underline"
          href={liveffnUrls.swimmerEntries(competitionId, iuf)}
          target="_blank"
          rel="noreferrer"
        >
          fiche LiveFFN
        </a>
        {" · "}
        {competition.status === "frozen"
          ? "résultats définitifs"
          : // Page régénérée au plus toutes les 2 min : l'heure de génération est celle de la lecture
            `mise à jour à ${formatClock(new Date())}`}
      </p>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Résultats (compétition archivée)
// ---------------------------------------------------------------------------

function groupByDay<T>(items: T[], date: (item: T) => Date | null) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const d = date(item);
    const key = d ? formatDay(d) : "Date inconnue";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()];
}

function resultLine(r: SwimmerResult) {
  return [
    r.horsConcours
      ? "hors concours"
      : r.rank
        ? `${r.rank}${r.rank === 1 ? "er" : "e"} / ${r.rankedCount}`
        : null,
    r.points ? `${r.points} pts` : null,
    r.statusDetail,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Compétition archivée : une carte par épreuve, les tours suivants (finale…) imbriqués */
function Results({ results }: { results: SwimmerResult[] }) {
  const rounds = results.map((r) => ({
    result: r,
    event: {
      id: `${r.eventLabel}|${r.relayLeg ?? 0}`,
      distance: r.distance,
      stroke: r.stroke,
      gender: r.gender,
      isRelay: r.isRelay,
      roundInfo: parseRound(r.round),
      categoryInfo: null,
      startsAt: r.startsAt,
    },
  }));
  const nestedIds = new Set<string>();
  const cards = rounds
    .map((root) => {
      if (nestedIds.has(root.event.id)) return null;
      const later = laterRounds(
        root.event,
        rounds.map((x) => x.event),
      ).map((e) => rounds.find((x) => x.event.id === e.id) as (typeof rounds)[number]);
      for (const l of later) nestedIds.add(l.event.id);
      return { root, later };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  return (
    <section className="flex flex-col gap-6">
      {groupByDay(cards, (c) => c.root.result.startsAt).map(([day, items]) => (
        <div key={day}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">
            {day}
          </h2>
          <ul className="flex flex-col gap-2">
            {items.map(({ root, later }) => (
              <li key={root.event.id} className="rounded-xl border border-neutral-200 bg-white p-3">
                {[root, ...later].map(({ result: r }, index) => (
                  <div
                    key={r.eventLabel}
                    className={index > 0 ? "mt-3 border-t border-neutral-100 pt-3" : undefined}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-medium">
                        {index === 0
                          ? `${r.eventLabel.replace(/\s*-?\s*(S[ée]ries|Finale.*)$/i, "")} · `
                          : ""}
                        <span className={index === 0 ? "font-normal text-neutral-600" : undefined}>
                          {r.round}
                        </span>
                        {r.category ? (
                          <span className="font-normal text-neutral-600"> · {r.category}</span>
                        ) : null}
                        {r.relayLeg ? (
                          <span className="text-sm font-normal text-neutral-500">
                            {" "}
                            · relayeur {r.relayLeg}
                          </span>
                        ) : null}
                      </p>
                      <p className="shrink-0 font-semibold tabular-nums">
                        {r.status === "OK"
                          ? formatTime(r.isRelay ? r.legTimeCs : r.timeCs)
                          : statusLabel(r.status, r.gender)}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-neutral-600">
                      {[r.startsAt ? formatClock(r.startsAt) : null, resultLine(r)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {r.splits.length > 1 && (
                      <p className="mt-1 text-xs tabular-nums text-neutral-500">
                        Passages :{" "}
                        {r.splits
                          .map((sp) => `${sp.distance} m ${formatTime(sp.cumulativeCs)}`)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Engagements (compétition en cours ou à venir), lus en direct sur LiveFFN
// ---------------------------------------------------------------------------

type CompetitionEvent = Awaited<ReturnType<typeof getCompetitionEvents>>[number];

function toRoundData(event: CompetitionEvent, entry: SwimmerEntry | null): RoundData {
  return {
    eventId: event.id,
    round: event.round,
    category: event.category,
    time: event.startsAt ? formatClock(event.startsAt) : null,
    startsAt: event.startsAt?.toISOString() ?? null,
    swum: event.startsAt !== null && event.startsAt.getTime() <= Date.now(),
    heatsPublished: event.heatsPublished,
    heat: entry?.heat ?? null,
    lane: entry?.lane ?? null,
    distance: event.distance,
    stroke: event.stroke,
    gender: event.gender,
    isRelay: event.isRelay,
    roundInfo: event.roundInfo,
    categoryInfo: event.categoryInfo,
  };
}

async function LiveEntries({
  competitionId,
  swimmer,
  year,
}: {
  competitionId: string;
  swimmer: SwimmerRef;
  year: number;
}) {
  let entries: SwimmerEntry[];
  try {
    entries = (await getFfn().liveffn.getSwimmerEntries(competitionId, swimmer.iuf, { year }))
      .entries;
  } catch (error) {
    const message =
      isFfnError(error) && error.code === "COMPETITION_CLOSED"
        ? "Les engagements ne sont pas encore publiés sur LiveFFN."
        : "LiveFFN est momentanément indisponible. Réessayez dans quelques minutes.";
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        {message}
      </p>
    );
  }
  if (entries.length === 0)
    return <p className="text-neutral-600">Aucun engagement publié pour l'instant.</p>;

  // Tours enregistrés par la synchro (séries, finales…) avec leurs paramètres de séries
  const events = await getCompetitionEvents(getDb(), competitionId).catch(
    () => [] as CompetitionEvent[],
  );
  const rows = entries
    .map((entry) => ({
      entry,
      event: matchEntryToEvent(
        { race: entry.race, at: parisDateTime(entry.date, entry.time) },
        events,
      ),
    }))
    .sort((a, b) => (a.event?.startsAt?.getTime() ?? 0) - (b.event?.startsAt?.getTime() ?? 0));

  // Une carte par épreuve : le premier tour ; les tours suivants des engagements s'y imbriquent
  type Card = { entry: SwimmerEntry; event: CompetitionEvent | null; nested: typeof rows };
  const cards: Card[] = [];
  for (const row of rows) {
    const parent = row.event
      ? cards.find(
          (c) =>
            c.event !== null &&
            row.event !== null &&
            sameRaceSameDay(c.event, row.event) &&
            (row.event.roundInfo?.stage ?? 1) > (c.event.roundInfo?.stage ?? 1),
        )
      : undefined;
    if (parent) parent.nested.push(row);
    else cards.push({ ...row, nested: [] });
  }
  const age = swimmer.birthYear ? year - swimmer.birthYear : null;

  return (
    <section className="flex flex-col gap-6">
      {groupByDay(cards, (c) => (c.entry.date ? new Date(`${c.entry.date}T12:00:00Z`) : null)).map(
        ([day, items]) => (
          <div key={day}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">
              {day}
            </h2>
            <ul className="flex flex-col gap-2">
              {items.map(({ entry: e, event, nested }) => (
                <li
                  key={`${e.label}-${e.time}`}
                  className="rounded-xl border border-neutral-200 bg-white p-3"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-medium">
                      {e.label}
                      {event?.round ? (
                        <span className="font-normal text-neutral-600"> · {event.round}</span>
                      ) : null}
                      {e.relayLeg ? (
                        <span className="text-sm font-normal text-neutral-500">
                          {" "}
                          · relayeur {e.relayLeg}
                        </span>
                      ) : null}
                    </p>
                    <p className="shrink-0 tabular-nums text-neutral-700">
                      {e.time?.replace(":", "h") ?? ""}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-neutral-600">
                    {[
                      e.heat ? `série ${e.heat}` : null,
                      e.lane ? `couloir ${e.lane}` : null,
                      e.entryTimeCs
                        ? `${accord(e.race?.gender, "engagé", "engagée")} en ${formatTime(e.entryTimeCs)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {event && (
                    <RaceCard
                      root={toRoundData(event, e)}
                      entryRounds={nested.flatMap((n) =>
                        n.event ? [toRoundData(n.event, n.entry)] : [],
                      )}
                      laterRounds={laterRounds(event, events).map((l) => toRoundData(l, null))}
                      swimmer={swimmer}
                      age={age}
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ),
      )}
    </section>
  );
}
