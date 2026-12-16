import {
  computeMoments,
  getCompetition,
  getCompetitionEvents,
  getStoredHistory,
  getSwimmer,
  getSwimmerRaces,
  getSwimmerResults,
  matchEntryToEvent,
  parisDateTime,
  qualificationStatus,
  qualifyingSwims,
  readSwimmerEntries,
  type SwimmerResult,
  seasonStart,
  seasonTimes,
  todayInParis,
} from "@intothepool/core";
import { isFfnError, liveffnUrls, type SwimmerEntry } from "@intothepool/ffn";
import { parseRound, potentialRounds, sameRaceSameDay } from "@intothepool/ffn/pure";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ShareCardLink } from "@/components/own-swimmer";
import { PotentialRow } from "@/components/potential-row";
import { RaceCard, RoundAccess, type RoundData, type SwimmerRef } from "@/components/race-card";
import { sessionStarts, Timeline, type TimelineItem } from "@/components/timeline";
import {
  LevelChip,
  ListRow,
  LiveBand,
  levelStyle,
  Notice,
  PageHeader,
  PageTitle,
  Tile,
  Tiles,
} from "@/components/ui";
import {
  accord,
  categoryLabel,
  formatClock,
  formatShortRange,
  formatTime,
  humanizeCategories,
  statusLabel,
  waitLabel,
} from "@/lib/format";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb, getFfn } from "@/lib/server";
import { swimmerMetadata } from "../meta";

// Rendu à chaque demande, sans cache ISR (des dizaines de milliers de fiches, presque jamais
// relues : chaque écriture ISR était perdue). Le CDN garde la page quelques minutes, voir
// next.config.ts
export const dynamic = "force-dynamic";
type Params = Promise<{ iuf: string; competitionId: string }>;

// Fiches de nageurs (souvent mineurs) : jamais indexées ; titre et aperçu du lien, voir meta.ts
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { iuf, competitionId } = await params;
  return swimmerMetadata(iuf, "fiche", competitionId);
}

export default async function SwimmerCompetitionPage({ params }: { params: Params }) {
  const { iuf, competitionId } = await params;
  if (!/^-?\d+$/.test(iuf) || !/^\d+$/.test(competitionId)) notFound();
  const db = getDb();
  const [swimmer, competition] = await Promise.all([
    getSwimmer(db, iuf),
    getCompetition(db, competitionId),
  ]);
  if (!swimmer || !competition) notFound();

  const [results, programme, races, history, grids] = await Promise.all([
    competition.status === "frozen" ? getSwimmerResults(db, iuf, competitionId) : [],
    getCompetitionEvents(db, competitionId).catch(() => []),
    getSwimmerRaces(db, iuf).catch(() => []),
    getStoredHistory(db, iuf).catch(() => []),
    getQualificationGrids(),
  ]);
  // Cartes à partager : médailles et qualifications de cette compétition déjà en base (un record
  // ou une finale seuls n'en ont plus) ; le lien ne s'affiche que pour son propre nageur
  const since = seasonStart(competition.startDate);
  const qualifying = qualifyingSwims(
    qualificationStatus(grids, swimmer, seasonTimes(races, history), since),
  );
  const cards = new Map(
    computeMoments(races, history, since, qualifying)
      .filter((m) => m.race.competitionId === competitionId && m.race.eventId && m.race.resultId)
      .map((m) => [m.race.eventId as string, m.race.resultId as string]),
  );
  // Heures d'ouverture des demi-journées, d'après tout le programme de la compétition
  const starts = sessionStarts(programme.map((e) => e.startsAt));
  const level = levelStyle(competition.level);
  const swimmerRef: SwimmerRef = {
    iuf,
    lastName: swimmer.lastName,
    firstName: swimmer.firstName,
    birthYear: swimmer.birthYear,
  };
  // Avant l'archivage, les résultats en base sont provisoires : on lit LiveFFN
  const archived = competition.status === "frozen";
  const live = archived
    ? null
    : await loadLive(
        competitionId,
        swimmerRef,
        Number(competition.startDate.slice(0, 4)),
        competition.level,
        cards,
      );
  const now = new Date();
  const next = live?.ok ? live.items.find((i) => i.state === "next") : undefined;

  const today = todayInParis();
  const ongoing =
    !archived &&
    competition.startDate <= today &&
    (competition.endDate ?? competition.startDate) >= today;

  return (
    <main>
      <AutoRefresh active={ongoing} />
      <PageHeader
        back={{ href: `/nageur/${iuf}`, label: displayName(swimmer.firstName, swimmer.lastName) }}
        aside={
          // Page gardée une minute au plus par le CDN : l'heure de rendu est celle de la lecture
          archived ? "résultats définitifs" : `mis à jour à ${formatClock(now)}`
        }
        tiles={
          next?.nextTiles ? (
            <div className="flex flex-col gap-0.5">
              <div className="text-ink">
                <LiveBand compact>Prochaine course</LiveBand>
              </div>
              <Tiles columns="1.3fr 1fr 1fr">
                <Tile
                  bigClassName="display-m text-[1.5rem]"
                  compact
                  className={level.solid}
                  big={next.nextTiles.race}
                  small={next.nextTiles.round}
                  smallClassName=""
                />
                <Tile
                  bigClassName="display-m text-[1.5rem]"
                  compact
                  className="bg-ink-raised"
                  big={next.nextTiles.entry}
                  small={next.nextTiles.lane}
                />
                <Tile
                  bigClassName="display-m text-[1.5rem]"
                  compact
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
        <PageTitle
          sub={[
            humanizeCategories(competition.name),
            competition.poolSize ? `${competition.poolSize} m` : null,
            formatShortRange(competition.startDate, competition.endDate),
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          {humanizeCategories(competition.location ?? competition.name)}
        </PageTitle>
      </PageHeader>

      <div className="pt-0.5">
        {archived && results.length > 0 ? (
          <Timeline
            items={archivedItems(
              results,
              await archivedEntryTimes(competitionId, iuf, competition.startDate),
              programme,
              swimmerRef,
              competition.level,
              cards,
            )}
            level={level}
            starts={starts}
          />
        ) : competition.status === "frozen" ? (
          <Notice>Aucun résultat enregistré pour ce nageur sur cette compétition.</Notice>
        ) : live && !live.ok ? (
          <Notice tone="warning">{live.message}</Notice>
        ) : live && live.items.length === 0 ? (
          <Notice>Aucun engagement publié pour l'instant.</Notice>
        ) : live ? (
          <Timeline items={live.items} level={level} starts={starts} />
        ) : null}
      </div>

      <div className="mt-2 border-t border-line">
        <ListRow
          href={`/competition/${competitionId}`}
          title="Programme et engagés"
          meta="Toutes les épreuves de la compétition"
        />
        <ListRow
          href={liveffnUrls.swimmerEntries(competitionId, iuf)}
          external
          title="Voir sur LiveFFN"
          meta="La fiche officielle des engagements"
        />
      </div>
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
  return r.status === "OK" ? formatTime(r.isRelay ? r.legTimeCs : r.timeCs) : statusLabel(r.status);
}

/**
 * Temps d'engagement d'une compétition terminée (la base ne garde que les résultats) : lus une
 * fois sur LiveFFN et gardés une semaine. Sans eux, le résultat reste souligné en neutre.
 */
const archivedEntryTimes = (competitionId: string, iuf: string, startDate: string) =>
  unstable_cache(
    async () => {
      try {
        const { entries } = await readSwimmerEntries(
          getDb(),
          getFfn().liveffn,
          competitionId,
          iuf,
          {
            year: Number(startDate.slice(0, 4)),
            maxAgeMs: 7 * 24 * 3600_000,
          },
        );
        return entries.map((e) => ({
          distance: e.race?.distance ?? null,
          stroke: e.race?.stroke ?? null,
          relay: (e.race?.relayLegs ?? null) !== null,
          at: parisDateTime(e.date, e.time)?.getTime() ?? null,
          entryTimeCs: e.entryTimeCs,
          heat: e.heat ?? null,
        }));
      } catch {
        return [];
      }
    },
    ["archived-entry-times-2", competitionId, iuf],
    { revalidate: 7 * 24 * 3600 },
  )();

type ArchivedEntry = Awaited<ReturnType<typeof archivedEntryTimes>>[number];

/** Engagement d'un résultat : même course, au plus près de son heure (séries ou finale) */
function engagementOf(r: SwimmerResult, entries: ArchivedEntry[]): ArchivedEntry | null {
  const at = r.startsAt?.getTime() ?? null;
  const same = entries.filter(
    (e) => e.distance === r.distance && e.stroke === r.stroke && e.relay === r.isRelay,
  );
  same.sort((a, b) => Math.abs((a.at ?? 0) - (at ?? 0)) - Math.abs((b.at ?? 0) - (at ?? 0)));
  return same[0] ?? null;
}

/**
 * Heure de la série du nageur (lue sur sa fiche d'engagements) plutôt que celle du début de
 * l'épreuve : retenue seulement si elle tombe dans les heures qui suivent ce début, sinon
 * l'engagement trouvé est celui d'un autre tour.
 */
function heatStart(r: SwimmerResult, entries: ArchivedEntry[]): Date | null {
  const at = engagementOf(r, entries)?.at ?? null;
  const start = r.startsAt?.getTime() ?? null;
  if (at === null || start === null) return r.startsAt;
  return at >= start && at - start < 4 * 3600 * 1000 ? new Date(at) : r.startsAt;
}

const entryFor = (r: SwimmerResult, entries: ArchivedEntry[]) =>
  engagementOf(
    r,
    entries.filter((e) => e.entryTimeCs !== null),
  )?.entryTimeCs ?? null;

/** Compétition archivée : une ligne par tour, chacun à son heure (la finale l'après-midi) */
function archivedItems(
  results: SwimmerResult[],
  entries: ArchivedEntry[],
  programme: CompetitionEvent[],
  swimmer: SwimmerRef,
  level: string,
  cards: Map<string, string>,
): TimelineItem[] {
  const byId = new Map(programme.map((e) => [e.id, e]));
  return results.map((r) => {
    const event = byId.get(r.eventId);
    return {
      key: `${r.eventLabel}|${r.relayLeg ?? 0}`,
      startsAt: heatStart(r, entries),
      title: [raceName(r.distance, r.stroke, r.isRelay, true), r.round].filter(Boolean).join(" · "),
      detail:
        [
          categoryLabel(r.category),
          r.relayLeg ? `relayeur ${r.relayLeg}` : null,
          r.points ? `${r.points} pts` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      result: { big: shownTime(r), small: rankLine(r), tone: archivedTone(r, entries, results) },
      note: cards.get(r.eventId) ? (
        <ShareCardLink iuf={swimmer.iuf} resultId={cards.get(r.eventId) as string} />
      ) : undefined,
      state: "done" as const,
      // Séries et classement du tour : résultats lus en base, composition des séries sur LiveFFN
      body: event ? (
        <RoundAccess
          root={{
            ...toRoundData(event, null),
            swum: true,
            // Série du nageur connue par son engagement aux séries ; une finale n'en a qu'une
            heat:
              r.isRelay || (parseRound(r.round)?.stage ?? 1) > 1
                ? null
                : (engagementOf(r, entries)?.heat ?? null),
          }}
          swimmer={swimmer}
          level={level}
        />
      ) : undefined,
    };
  });
}

/**
 * Pour une finale (ou demi-finale), le temps du tour qui l'a qualifiée : le dernier tour de la
 * même course nagé plus tôt le même jour. Null pour des séries.
 */
function qualifyingTime(r: SwimmerResult, all: SwimmerResult[]): number | null {
  const stage = parseRound(r.round)?.stage ?? 1;
  if (stage <= 1 || !r.startsAt) return null;
  const day = r.startsAt.toISOString().slice(0, 10);
  const before = all
    .filter(
      (o) =>
        o !== r &&
        o.distance === r.distance &&
        o.stroke === r.stroke &&
        !o.isRelay &&
        o.status === "OK" &&
        o.timeCs !== null &&
        o.startsAt !== null &&
        o.startsAt < (r.startsAt as Date) &&
        o.startsAt.toISOString().slice(0, 10) === day,
    )
    .sort((a, b) => (b.startsAt?.getTime() ?? 0) - (a.startsAt?.getTime() ?? 0));
  return before[0]?.timeCs ?? null;
}

/** Vert plus rapide que l'engagement, rouge plus lent (un relais n'a pas d'engagement individuel) */
function archivedTone(r: SwimmerResult, entries: ArchivedEntry[], all: SwimmerResult[]) {
  const entry =
    r.isRelay || r.status !== "OK" ? null : (qualifyingTime(r, all) ?? entryFor(r, entries));
  if (entry === null || r.timeCs === null) return "neutral" as const;
  return r.timeCs <= entry ? ("better" as const) : ("worse" as const);
}

// ---------------------------------------------------------------------------
// Engagements (compétition en cours ou à venir), lus en direct sur LiveFFN
// ---------------------------------------------------------------------------

type CompetitionEvent = Awaited<ReturnType<typeof getCompetitionEvents>>[number];

function toRoundData(event: CompetitionEvent, entry: SwimmerEntry | null): RoundData {
  return {
    eventId: event.id,
    competitionId: event.competitionId,
    entryTimeCs: entry?.entryTimeCs ?? null,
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
  shareCards: Map<string, string>,
): Promise<{ ok: true; items: LiveItem[] } | { ok: false; message: string }> {
  let entries: SwimmerEntry[];
  try {
    // Fiche gardée en base : relue sur LiveFFN au plus toutes les 2 min, secours si LiveFFN échoue
    entries = (
      await readSwimmerEntries(getDb(), getFfn().liveffn, competitionId, swimmer.iuf, {
        year,
        maxAgeMs: 2 * 60_000,
      })
    ).entries;
  } catch (error) {
    const code = isFfnError(error) ? error.code : null;
    return {
      ok: false,
      message:
        code === "COMPETITION_CLOSED"
          ? "Les engagements ne sont pas encore publiés sur LiveFFN."
          : code === "SOURCE_CHANGED"
            ? "Nous n'arrivons pas à lire les engagements de ce nageur sur LiveFFN. Le problème est signalé, consultez la fiche officielle en attendant."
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
        {
          race: entry.race,
          at: parisDateTime(entry.date, entry.time),
          age: swimmer.birthYear ? year - swimmer.birthYear : null,
        },
        events,
      ),
    }))
    .sort((a, b) => (a.event?.startsAt?.getTime() ?? 0) - (b.event?.startsAt?.getTime() ?? 0));

  // Une ligne par tour engagé ; les tours suivants possibles sont ajoutés plus bas (potentiels)
  const cards = rows;
  const age = swimmer.birthYear ? year - swimmer.birthYear : null;
  const now = Date.now();
  let nextFound = false;

  const items = cards.map(({ entry: e, event }): LiveItem => {
    // Heure de la série du nageur (fiche d'engagements LiveFFN), sinon celle de l'épreuve
    const startsAt = parisDateTime(e.date, e.time) ?? event?.startsAt ?? null;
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
          categoryLabel(event?.category),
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
      note:
        event && shareCards.get(event.id) ? (
          <ShareCardLink iuf={swimmer.iuf} resultId={shareCards.get(event.id) as string} />
        ) : undefined,
      nextTiles:
        state === "next" && event
          ? {
              race: raceName(event.distance, event.stroke, event.isRelay, false),
              round: [event.round, categoryLabel(event.category)].filter(Boolean).join(" · "),
              entry: e.entryTimeCs ? formatTime(e.entryTimeCs) : "—",
              lane: e.lane ? `couloir ${e.lane}` : e.heat ? `série ${e.heat}` : "",
              at: startsAt ? formatClock(startsAt).replace(":", "h") : "",
            }
          : undefined,
      body: event ? (
        <RaceCard root={toRoundData(event, e)} swimmer={swimmer} level={level} />
      ) : undefined,
    };
  });
  // Tours potentiels (finale, demi-finale…) affichés dès le départ, résolus dans le navigateur
  // selon la qualification ; une étape déjà dans les engagements n'est pas dupliquée
  const potentials: LiveItem[] = [];
  for (const { entry: e, event } of cards) {
    if (!event) continue;
    const listed = (stage: number) =>
      cards.some(
        (c) =>
          c.event !== null &&
          sameRaceSameDay(c.event, event) &&
          (c.event.roundInfo?.stage ?? 1) === stage,
      );
    let source = toRoundData(event, e);
    for (const step of potentialRounds(event, events, age)) {
      if (listed(step.stage)) break;
      const skeleton = toRoundData(step.skeleton, null);
      const from = source;
      const fromAt = from.time ?? "";
      potentials.push({
        key: `potential-${step.skeleton.id}-${e.label}`,
        startsAt: step.skeleton.startsAt,
        title: "",
        // Pour le trait : un tour potentiel dont l'heure est passée compte comme nagé
        state: step.skeleton.startsAt && step.skeleton.startsAt.getTime() <= now ? "done" : "later",
        render: (lines) => (
          <PotentialRow
            source={from}
            sourceLabel={`${(from.round ?? "tour").toLowerCase()} de ${fromAt}`}
            skeleton={skeleton}
            candidates={step.candidates.map((c) => toRoundData(c, null))}
            race={raceName(event.distance, event.stroke, event.isRelay, true)}
            swimmer={swimmer}
            age={age}
            level={level}
            {...lines}
          />
        ),
      });
      source = skeleton;
    }
  }
  const all = [...items, ...potentials].sort(
    (a, b) => (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0),
  );
  return { ok: true, items: all };
}
