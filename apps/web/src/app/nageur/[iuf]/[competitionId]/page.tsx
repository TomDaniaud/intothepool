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
import { notFound } from "next/navigation";
import { RaceCard, type RoundData, type SwimmerRef } from "@/components/race-card";
import { Timeline, type TimelineItem, waitLabel } from "@/components/timeline";
import { LevelChip, LiveBand, levelStyle, Notice, PageHeader, Tile, Tiles } from "@/components/ui";
import { accord, formatClock, formatShortRange, formatTime, statusLabel } from "@/lib/format";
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
  const level = levelStyle(competition.level);
  const swimmerRef: SwimmerRef = {
    iuf,
    lastName: swimmer.lastName,
    firstName: swimmer.firstName,
    birthYear: swimmer.birthYear,
  };
  const archived = results.length > 0 || competition.status === "frozen";
  const live = archived
    ? null
    : await loadLive(
        competitionId,
        swimmerRef,
        Number(competition.startDate.slice(0, 4)),
        competition.level,
      );
  const now = new Date();
  const next = live?.ok ? live.items.find((i) => i.state === "next") : undefined;

  return (
    <main>
      <PageHeader
        back={{ href: `/nageur/${iuf}`, label: displayName(swimmer.firstName, swimmer.lastName) }}
        aside={
          // Page régénérée au plus toutes les 2 min : l'heure de génération est celle de la lecture
          archived ? "résultats définitifs" : `mis à jour à ${formatClock(now)}`
        }
        tiles={
          next?.nextTiles ? (
            <div className="flex flex-col gap-0.5">
              <div className="text-ink">
                <LiveBand>Prochaine course</LiveBand>
              </div>
              <Tiles columns="1fr 1fr 1fr">
                <Tile
                  bigClassName="display-m text-[28px]"
                  className={level.solid}
                  big={next.nextTiles.race}
                  small={next.nextTiles.round}
                  smallClassName=""
                />
                <Tile
                  bigClassName="display-m text-[28px]"
                  className="bg-ink-raised"
                  big={next.nextTiles.entry}
                  small={next.nextTiles.lane}
                />
                <Tile
                  bigClassName="display-m text-[28px]"
                  className="bg-ink-raised-3"
                  big={next.nextTiles.at}
                  small={next.startsAt ? waitLabel(next.startsAt, now) : undefined}
                />
              </Tiles>
            </div>
          ) : undefined
        }
      >
        <LevelChip level={competition.level} />
        <h1 className="display-l mt-1 uppercase">{competition.location ?? competition.name}</h1>
        <p className="text-[15px] text-on-ink-secondary">
          {[
            competition.name,
            competition.poolSize ? `${competition.poolSize} m` : null,
            formatShortRange(competition.startDate, competition.endDate),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </PageHeader>

      <div className="pt-0.5">
        {results.length > 0 ? (
          <Timeline items={archivedItems(results)} level={level} />
        ) : competition.status === "frozen" ? (
          <Notice>Aucun résultat enregistré pour ce nageur sur cette compétition.</Notice>
        ) : live && !live.ok ? (
          <Notice tone="warning">{live.message}</Notice>
        ) : live && live.items.length === 0 ? (
          <Notice>Aucun engagement publié pour l'instant.</Notice>
        ) : live ? (
          <Timeline items={live.items} level={level} />
        ) : null}
      </div>

      <p className="px-4 pt-4 text-xs text-text-muted">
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

/** « Léa Vernay » à partir de « VERNAY » et « Léa » */
function displayName(firstName: string, lastName: string) {
  const cap = (w: string) => w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
  return `${cap(firstName)} ${cap(lastName)}`;
}

const STROKE_SHORT: Record<string, string> = {
  NL: "NL",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Pap",
  "4N": "4 N",
};
const STROKE_LONG: Record<string, string> = {
  NL: "Nage libre",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Papillon",
  "4N": "4 Nages",
};
function raceName(distance: number, stroke: string, isRelay: boolean, long: boolean) {
  const s = (long ? STROKE_LONG : STROKE_SHORT)[stroke] ?? stroke;
  return `${isRelay ? "Relais " : ""}${distance} ${s}`;
}

// ---------------------------------------------------------------------------
// Résultats (compétition archivée)
// ---------------------------------------------------------------------------

function rankLine(r: SwimmerResult) {
  if (r.horsConcours) return "hors concours";
  if (!r.rank) return r.statusDetail ?? "";
  return `${r.rank}${r.rank === 1 ? (r.gender === "F" ? "re" : "er") : "e"} / ${r.rankedCount}`;
}

function shownTime(r: SwimmerResult) {
  return r.status === "OK"
    ? formatTime(r.isRelay ? r.legTimeCs : r.timeCs)
    : statusLabel(r.status, r.gender);
}

/** Compétition archivée : une ligne par épreuve, les tours suivants (finale…) dessous */
function archivedItems(results: SwimmerResult[]): TimelineItem[] {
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
  const items: TimelineItem[] = [];
  for (const root of rounds) {
    if (nestedIds.has(root.event.id)) continue;
    const later = laterRounds(
      root.event,
      rounds.map((x) => x.event),
    ).map((e) => rounds.find((x) => x.event.id === e.id) as (typeof rounds)[number]);
    for (const l of later) nestedIds.add(l.event.id);
    const r = root.result;
    items.push({
      key: root.event.id,
      startsAt: r.startsAt,
      title: [raceName(r.distance, r.stroke, r.isRelay, true), r.round].filter(Boolean).join(" · "),
      detail:
        [
          r.category,
          r.relayLeg ? `relayeur ${r.relayLeg}` : null,
          r.points ? `${r.points} pts` : null,
          r.splits.length > 1
            ? r.splits.map((sp) => `${sp.distance} m ${formatTime(sp.cumulativeCs)}`).join(" · ")
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      result: { big: shownTime(r), small: rankLine(r) },
      state: "done",
      body:
        later.length > 0 ? (
          <div className="flex flex-col">
            {later.map(({ result: l }) => (
              <div
                key={l.eventLabel}
                className="flex items-start justify-between gap-2.5 border-t border-line pt-2.5"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="display-xs uppercase">
                    {[l.round, l.category].filter(Boolean).join(" · ")}
                  </span>
                  <span className="text-[13px] text-text-muted">
                    {[
                      l.startsAt ? formatClock(l.startsAt) : null,
                      l.points ? `${l.points} pts` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end">
                  <span className="display-s">{shownTime(l)}</span>
                  <span className="text-xs font-semibold text-text-secondary">{rankLine(l)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : undefined,
    });
  }
  return items;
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

type LiveItem = TimelineItem & {
  nextTiles?: { race: string; round: string; entry: string; lane: string; at: string };
};

async function loadLive(
  competitionId: string,
  swimmer: SwimmerRef,
  year: number,
  level: string,
): Promise<{ ok: true; items: LiveItem[] } | { ok: false; message: string }> {
  let entries: SwimmerEntry[];
  try {
    entries = (await getFfn().liveffn.getSwimmerEntries(competitionId, swimmer.iuf, { year }))
      .entries;
  } catch (error) {
    return {
      ok: false,
      message:
        isFfnError(error) && error.code === "COMPETITION_CLOSED"
          ? "Les engagements ne sont pas encore publiés sur LiveFFN."
          : "LiveFFN est momentanément indisponible. Réessayez dans quelques minutes.",
    };
  }
  if (entries.length === 0) return { ok: true, items: [] };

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

  // Une ligne par épreuve : le premier tour ; les tours suivants des engagements s'y imbriquent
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
  const now = Date.now();
  let nextFound = false;

  const items = cards.map(({ entry: e, event, nested }): LiveItem => {
    const startsAt = event?.startsAt ?? parisDateTime(e.date, e.time);
    const started = startsAt !== null && startsAt.getTime() <= now;
    let state: LiveItem["state"] = started ? "done" : "later";
    if (!started && !nextFound) {
      state = "next";
      nextFound = true;
    }
    const engaged = e.entryTimeCs
      ? `${accord(e.race?.gender, "engagé", "engagée")} en ${formatTime(e.entryTimeCs)}`
      : null;
    return {
      key: `${e.label}-${e.date}-${e.time}`,
      startsAt,
      title: event
        ? [raceName(event.distance, event.stroke, event.isRelay, true), event.round]
            .filter(Boolean)
            .join(" · ")
        : e.label,
      detail:
        [
          event?.category ?? null,
          e.heat ? `série ${e.heat}` : null,
          e.lane ? `couloir ${e.lane}` : null,
          e.relayLeg ? `relayeur ${e.relayLeg}` : null,
          engaged,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      result:
        state === "next" && startsAt
          ? {
              big: waitLabel(startsAt, new Date(now)).replace("dans ", ""),
              small: "avant le départ",
            }
          : undefined,
      state,
      nextTiles:
        state === "next" && event
          ? {
              race: raceName(event.distance, event.stroke, event.isRelay, false),
              round: [event.round, event.category].filter(Boolean).join(" · "),
              entry: e.entryTimeCs ? formatTime(e.entryTimeCs) : "—",
              lane: e.lane ? `couloir ${e.lane}` : e.heat ? `série ${e.heat}` : "",
              at: startsAt ? formatClock(startsAt).replace(":", "h") : "",
            }
          : undefined,
      body: event ? (
        <RaceCard
          root={toRoundData(event, e)}
          entryRounds={nested.flatMap((n) => (n.event ? [toRoundData(n.event, n.entry)] : []))}
          laterRounds={laterRounds(event, events).map((l) => toRoundData(l, null))}
          swimmer={swimmer}
          age={age}
          level={level}
        />
      ) : undefined,
    };
  });
  return { ok: true, items };
}
