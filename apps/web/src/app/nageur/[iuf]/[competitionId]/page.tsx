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
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RaceRound, type RoundLink } from "@/components/race-round";
import {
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

function Results({ results }: { results: SwimmerResult[] }) {
  // Tours successifs d'une même épreuve, le même jour (séries → finale) : liens entre les cartes
  const anchor = (r: SwimmerResult) => `res-${results.indexOf(r)}`;
  const sameRace = (a: SwimmerResult, b: SwimmerResult) =>
    a.distance === b.distance &&
    a.stroke === b.stroke &&
    a.isRelay === b.isRelay &&
    a.startsAt?.toISOString().slice(0, 10) === b.startsAt?.toISOString().slice(0, 10);
  const nextRound = (r: SwimmerResult) =>
    results.find(
      (o) =>
        o !== r && sameRace(o, r) && (o.startsAt?.getTime() ?? 0) > (r.startsAt?.getTime() ?? 0),
    );
  const previousRound = (r: SwimmerResult) =>
    [...results]
      .reverse()
      .find(
        (o) =>
          o !== r && sameRace(o, r) && (o.startsAt?.getTime() ?? 0) < (r.startsAt?.getTime() ?? 0),
      );

  return (
    <section className="flex flex-col gap-6">
      {groupByDay(results, (r) => r.startsAt).map(([day, items]) => (
        <div key={day}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">
            {day}
          </h2>
          <ul className="flex flex-col gap-2">
            {items.map((r) => (
              <li
                key={`${r.eventLabel}-${r.relayLeg ?? 0}`}
                id={anchor(r)}
                className="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-3 target:border-sky-500 target:ring-2 target:ring-sky-200"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium">
                    {r.eventLabel}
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
                      : statusLabel[r.status]}
                  </p>
                </div>
                <p className="mt-1 text-sm text-neutral-600">
                  {[
                    r.startsAt ? formatClock(r.startsAt) : null,
                    r.horsConcours
                      ? "hors concours"
                      : r.rank
                        ? `${r.rank}${r.rank === 1 ? "er" : "e"} / ${r.rankedCount}`
                        : null,
                    r.points ? `${r.points} pts` : null,
                    r.qualification,
                    r.statusDetail,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <RoundLinks next={nextRound(r)} previous={previousRound(r)} anchor={anchor} />
                {r.splits.length > 1 && (
                  <p className="mt-1 text-xs tabular-nums text-neutral-500">
                    Passages :{" "}
                    {r.splits
                      .map((s) => `${s.distance} m ${formatTime(s.cumulativeCs)}`)
                      .join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function RoundLinks({
  next,
  previous,
  anchor,
}: {
  next: SwimmerResult | undefined;
  previous: SwimmerResult | undefined;
  anchor: (r: SwimmerResult) => string;
}) {
  if (!next && !previous) return null;
  return (
    <p className="mt-2 flex flex-wrap gap-2 text-xs">
      {previous && (
        <a href={`#${anchor(previous)}`} className="text-sky-700 hover:underline">
          ← depuis les {previous.round?.toLowerCase() ?? "tours précédents"}
        </a>
      )}
      {next && (
        <a
          href={`#${anchor(next)}`}
          className="rounded-full bg-sky-700 px-3 py-1 font-medium text-white hover:bg-sky-800"
        >
          Qualifié·e → {next.round}
          {next.category ? ` ${next.category}` : ""}
        </a>
      )}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Engagements (compétition en cours ou à venir), lus en direct sur LiveFFN
// ---------------------------------------------------------------------------

interface SwimmerIdentity {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
}

type CompetitionEvent = Awaited<ReturnType<typeof getCompetitionEvents>>[number];

const raceKey = (r: { distance: number; stroke: string; isRelay: boolean }) =>
  `${r.isRelay ? "R" : "I"}-${r.distance}-${r.stroke}`;
const anchorFor = (eventId: string) => `tour-${eventId}`;
const clock = (d: Date | null) => (d ? formatClock(d) : null);

async function LiveEntries({
  competitionId,
  swimmer,
  year,
}: {
  competitionId: string;
  swimmer: SwimmerIdentity;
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

  // Tours enregistrés par la synchro : séries, finales… avec leurs paramètres de séries
  const events = await getCompetitionEvents(getDb(), competitionId).catch(
    () => [] as CompetitionEvent[],
  );
  const rows = entries.map((entry) => ({
    entry,
    event: matchEntryToEvent(
      { race: entry.race, at: parisDateTime(entry.date, entry.time) },
      events,
    ),
  }));

  // Enchaînement des tours d'une même épreuve dans les engagements du nageur (séries → finale)
  const chain = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!row.event) continue;
    const key = raceKey(row.event);
    chain.set(
      key,
      [...(chain.get(key) ?? []), row].sort(
        (a, b) => (a.event?.startsAt?.getTime() ?? 0) - (b.event?.startsAt?.getTime() ?? 0),
      ),
    );
  }
  const link = (event: CompetitionEvent, anchor: string | null): RoundLink => ({
    anchor,
    round: event.round,
    category: event.category,
    time: clock(event.startsAt),
    eventId: event.id,
    heatsPublished: event.heatsPublished,
    swum: event.startsAt !== null && event.startsAt.getTime() <= Date.now(),
  });
  const age = swimmer.birthYear ? year - swimmer.birthYear : null;

  const toDate = (e: SwimmerEntry) => (e.date ? new Date(`${e.date}T12:00:00Z`) : null);
  return (
    <section className="flex flex-col gap-6">
      {groupByDay(rows, (row) => toDate(row.entry)).map(([day, items]) => (
        <div key={day}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">
            {day}
          </h2>
          <ul className="flex flex-col gap-2">
            {items.map(({ entry: e, event }) => {
              const siblings = event ? (chain.get(raceKey(event)) ?? []) : [];
              const index = siblings.findIndex((row) => row.event?.id === event?.id);
              const previous = index > 0 ? siblings[index - 1]?.event : null;
              const next = index >= 0 ? siblings[index + 1]?.event : null;
              // Finales programmées après ce tour, le même jour : pour annoncer une qualification
              const finals = event
                ? events
                    .filter(
                      (f) =>
                        raceKey(f) === raceKey(event) &&
                        /finale/i.test(f.round ?? "") &&
                        f.startsAt !== null &&
                        event.startsAt !== null &&
                        f.startsAt > event.startsAt &&
                        f.startsAt.toISOString().slice(0, 10) ===
                          event.startsAt.toISOString().slice(0, 10),
                    )
                    .map((f) => link(f, null))
                : [];
              return (
                <li
                  key={`${e.label}-${e.time}`}
                  id={event ? anchorFor(event.id) : undefined}
                  className="scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-3 target:border-sky-500 target:ring-2 target:ring-sky-200"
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
                      e.entryTimeCs ? `engagé·e en ${formatTime(e.entryTimeCs)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {event && (
                    <RaceRound
                      eventId={event.id}
                      swum={event.startsAt !== null && event.startsAt.getTime() <= Date.now()}
                      heatsPublished={event.heatsPublished}
                      heat={e.heat}
                      lane={e.lane}
                      isRelay={event.isRelay}
                      swimmer={swimmer}
                      age={age}
                      previous={previous ? link(previous, anchorFor(previous.id)) : null}
                      next={next ? link(next, anchorFor(next.id)) : null}
                      finals={finals}
                      self={link(event, anchorFor(event.id))}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
