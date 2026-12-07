/**
 * Synchronisation LiveFFN → base.
 *
 * - liste : compétitions en cours / à venir / récemment terminées ;
 * - index : participants et clubs d'une compétition (alimente la recherche de nageurs) ;
 * - archivage : programme et résultats complets d'une compétition terminée, puis gel définitif.
 */
import { randomUUID } from "node:crypto";
import {
  type ExtranatClient,
  isFfnError,
  type LiveFfnClient,
  liveffnUrls,
  type Result,
} from "@intothepool/ffn";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  competitionSwimmers,
  competitions,
  events,
  relayLegs,
  relayTeams,
  results,
  splits,
  swimmers,
} from "../db/schema";
import { type FfnIssue, purgeFfnIssues } from "../ffn-issues";
import { listFollowedNeedingHistory } from "../follows";
import { getSwimmerHistory, HISTORY_MAX_AGE_MS } from "../history";
import { purgeRateLimits } from "../rate-limit";
import { addDays, parisDateTime, todayInParis } from "./dates";
import { createSwimmerMatcher } from "./match";
import { type RaceFields, roundKey } from "./rounds";
import {
  inChunks,
  type StructureRow,
  type SwimmerRow,
  structureRow,
  upsertCompetitions,
  upsertStructures,
  upsertSwimmers,
} from "./store";

export interface SyncDeps {
  db: Database;
  liveffn: LiveFfnClient;
  /** Si fourni, l'historique Extranat des nageurs suivis est rafraîchi */
  extranat?: ExtranatClient;
  log?: (message: string) => void;
  /**
   * Requêtes envoyées aux sources depuis le début du passage (fourni par le client HTTP).
   * Sans lui, le budget de requêtes ne s'applique pas : seuls les plafonds par nombre comptent.
   */
  requestCounts?: () => RequestCounts;
  /** Journal des échecs silencieux (résultats écartés à l'archivage…), voir ffn-issues */
  issues?: (issue: FfnIssue) => void;
}

export interface RequestCounts {
  liveffn: number;
  extranat: number;
}

// ---------------------------------------------------------------------------
// Liste des compétitions
// ---------------------------------------------------------------------------

export interface CompetitionListReport {
  live: number;
  finished: number;
  removed: number;
  /** Compétitions terminées (fin passée) et pas encore figées : à archiver */
  toArchive: string[];
}

export async function syncCompetitionList({
  db,
  liveffn,
}: SyncDeps): Promise<CompetitionListReport> {
  const [live, finished] = await Promise.all([
    liveffn.listCompetitions(),
    liveffn.listFinishedCompetitions(),
  ]);
  await upsertCompetitions(db, [...finished, ...live]);

  // Disparue de LiveFFN sans avoir été figée : marquée retirée (ses données restent)
  const seen = [...new Set([...live, ...finished].map((c) => c.id))];
  const removed = await db
    .update(competitions)
    .set({ status: "removed", updatedAt: sql`now()` })
    .where(and(eq(competitions.status, "active"), notInArray(competitions.id, seen)))
    .returning({ id: competitions.id });

  const today = todayInParis();
  const finishedIds = finished.filter((c) => c.endDate < today).map((c) => c.id);
  const notFrozen =
    finishedIds.length === 0
      ? []
      : await db
          .select({ id: competitions.id })
          .from(competitions)
          .where(and(inArray(competitions.id, finishedIds), eq(competitions.status, "active")))
          // Moins récemment tentées d'abord : une archive en échec passe en fin de file
          // au lieu de bloquer les suivantes à chaque passage
          .orderBy(sql`${competitions.lastSyncedAt} asc nulls first`, competitions.endDate);

  return {
    live: live.length,
    finished: finished.length,
    removed: removed.length,
    toArchive: notFrozen.map((c) => c.id),
  };
}

// ---------------------------------------------------------------------------
// Index d'une compétition : participants et clubs
// ---------------------------------------------------------------------------

/**
 * Index d'une compétition. La liste des clubs (code FFN, région) ne change pas :
 * `withClubs: false` l'omet lors des réindexations et économise une requête.
 */
export async function indexCompetition(
  { db, liveffn }: SyncDeps,
  competitionId: string,
  { withClubs = true }: { withClubs?: boolean } = {},
): Promise<number> {
  const [participants, clubs] = await Promise.all([
    liveffn.getParticipants(competitionId),
    withClubs ? liveffn.getStructures(competitionId) : Promise.resolve([]),
  ]);

  await upsertStructures(db, [
    ...clubs,
    ...participants.flatMap((p) => (p.structure ? [structureRow(p.structure)] : [])),
  ]);
  await upsertSwimmers(
    db,
    participants.map((p) => ({
      iuf: p.iuf,
      lastName: p.lastName,
      firstName: p.firstName,
      birthYear: p.birthYear,
      structureId: p.structure?.id ?? null,
    })),
  );

  // Liste des inscrits remplacée : les forfaits retirés de LiveFFN disparaissent de l'index
  const iufs = [...new Set(participants.map((p) => p.iuf))];
  if (iufs.length > 0) {
    await db
      .delete(competitionSwimmers)
      .where(
        and(
          eq(competitionSwimmers.competitionId, competitionId),
          notInArray(competitionSwimmers.swimmerIuf, iufs),
        ),
      );
    await inChunks(iufs, 1000, (chunk) =>
      db
        .insert(competitionSwimmers)
        .values(chunk.map((swimmerIuf) => ({ competitionId, swimmerIuf })))
        .onConflictDoNothing(),
    );
  }

  await db
    .update(competitions)
    .set({ lastSyncedAt: new Date() })
    .where(eq(competitions.id, competitionId));
  return iufs.length;
}

// ---------------------------------------------------------------------------
// Programme : tours d'épreuve et paramètres des séries
// ---------------------------------------------------------------------------

/**
 * Enregistre les tours du programme (idempotent). Pour une compétition active, cela permet
 * de retrouver la page des séries d'un engagement sans relire le programme sur LiveFFN.
 */
export async function syncProgramme(
  { db, liveffn }: SyncDeps,
  competitionId: string,
): Promise<number> {
  const programme = await liveffn.getProgramme(competitionId);
  const programmeRows = programme.flatMap((session) =>
    session.events.flatMap((e) =>
      e.race
        ? [
            {
              competitionId,
              ffnEventId: e.eventId,
              label: e.label,
              distance: e.race.distance,
              stroke: e.race.stroke,
              gender: e.race.gender,
              isRelay: e.race.relayLegs !== null,
              round: e.round,
              category: e.category,
              startsAt: parisDateTime(session.date, e.time),
              heatsRef: e.heatsRef,
            },
          ]
        : [],
    ),
  );
  if (programmeRows.length > 0) {
    await db
      .insert(events)
      .values(programmeRows)
      .onConflictDoUpdate({
        target: [events.competitionId, events.label],
        set: {
          ffnEventId: sql`coalesce(excluded.ffn_event_id, ${events.ffnEventId})`,
          round: sql`excluded.round`,
          category: sql`excluded.category`,
          startsAt: sql`excluded.starts_at`,
          heatsRef: sql`coalesce(excluded.heats_ref, ${events.heatsRef})`,
          updatedAt: sql`now()`,
        },
      });
  }

  return programmeRows.length;
}

// ---------------------------------------------------------------------------
// Archivage d'une compétition terminée
// ---------------------------------------------------------------------------

export interface ArchiveReport {
  events: number;
  results: number;
  relayTeams: number;
  /** Résultats ignorés faute d'IUF et de correspondance fiable */
  unmatched: number;
  /** Libellés des tours de résultats sans tour correspondant en base (non enregistrés) */
  dropped: string[];
}

export async function archiveCompetition(
  deps: SyncDeps,
  competitionId: string,
): Promise<ArchiveReport> {
  const { db, liveffn } = deps;
  const [competition] = await db
    .select()
    .from(competitions)
    .where(eq(competitions.id, competitionId));
  if (!competition) throw new Error(`Compétition ${competitionId} inconnue en base`);

  // 1. Tours du programme
  await syncProgramme(deps, competitionId);

  // 2. Résultats de toutes les épreuves
  const index = await liveffn.getResultsIndex(competitionId);
  const pages = [];
  for (const entry of index) pages.push(await liveffn.getResults(competitionId, entry.eventId));
  const groups = pages.flatMap((page) =>
    page.groups.map((group) => ({ eventId: page.eventId, group })),
  );

  const report = await storeResultGroups(db, competitionId, groups, "competition");
  // Données publiées mais perdues en route : signalées à l'administration
  const resource = liveffnResultsResource(competitionId);
  if (report.unmatched > 0) {
    deps.issues?.({
      source: "liveffn",
      kind: "UNMATCHED_RESULTS",
      resource,
      operation: "archive",
      message: `${report.unmatched} résultat${report.unmatched > 1 ? "s" : ""} individuel${report.unmatched > 1 ? "s" : ""} sans IUF ni nageur reconnu, non archivé${report.unmatched > 1 ? "s" : ""} (sur ${report.results})`,
      details: { competitionId, unmatched: report.unmatched, results: report.results },
    });
  }
  if (report.dropped.length > 0) {
    deps.issues?.({
      source: "liveffn",
      kind: "GROUP_DROPPED",
      resource,
      operation: "archive",
      message: `${report.dropped.length} tour${report.dropped.length > 1 ? "s" : ""} de résultats sans tour en base : ${report.dropped.slice(0, 5).join(", ")}${report.dropped.length > 5 ? "…" : ""}`,
      details: { competitionId, dropped: report.dropped.slice(0, 50) },
    });
  }
  return report;
}

/** Ressource d'un échec d'archivage : la page d'index des résultats de la compétition */
const liveffnResultsResource = (competitionId: string) => liveffnUrls.resultsIndex(competitionId);

/** Une page de résultats LiveFFN : tous les tours d'une épreuve */
type ResultsPage = Awaited<ReturnType<LiveFfnClient["getResults"]>>;
export type ResultGroupInput = { eventId: string; group: ResultsPage["groups"][number] };

/**
 * Enregistre les classements lus sur LiveFFN, en remplaçant ceux déjà en base.
 * - "competition" (archivage) : remplace les résultats de tous les tours de la compétition ;
 * - "groups" (lecture en direct) : remplace seulement les tours présents dans `groups`.
 * Avant l'archivage, ces résultats sont provisoires : l'archive les réécrit tous à la fin.
 */
export async function storeResultGroups(
  db: Database,
  competitionId: string,
  groups: ResultGroupInput[],
  scope: "competition" | "groups",
): Promise<ArchiveReport> {
  // En direct, un tour sans résultat publié n'efface rien
  if (scope === "groups") groups = groups.filter(({ group }) => group.results.length > 0);
  // 3. Tours absents du programme (hors-concours…) créés à partir des résultats
  const existing = await db.select().from(events).where(eq(events.competitionId, competitionId));
  const eventIdByKey = new Map(
    existing.map((e) => [roundKey(raceOf(e), e.round, e.category, e.label), e.id]),
  );
  const missing = groups.filter(
    ({ group }) =>
      group.race &&
      !eventIdByKey.has(roundKey(group.race, group.round, group.category, group.label)),
  );
  if (missing.length > 0) {
    const created = await db
      .insert(events)
      .values(
        dedupeBy(missing, ({ group }) => group.label).map(({ eventId, group }) => ({
          competitionId,
          ffnEventId: eventId,
          label: group.label,
          distance: group.race?.distance ?? 0,
          stroke: group.race?.stroke ?? "NL",
          gender: group.race?.gender ?? "X",
          isRelay: group.race?.relayLegs != null,
          round: group.round,
          category: group.category,
          startsAt: parisDateTime(group.date, group.time),
        })),
      )
      .onConflictDoNothing()
      .returning();
    for (const e of created)
      eventIdByKey.set(roundKey(raceOf(e), e.round, e.category, e.label), e.id);
  }

  // 4. Nageurs et clubs vus dans les résultats (clés étrangères), rapprochement des résultats sans IUF
  const participants = await db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
      structureId: swimmers.structureId,
    })
    .from(competitionSwimmers)
    .innerJoin(swimmers, eq(swimmers.iuf, competitionSwimmers.swimmerIuf))
    .where(eq(competitionSwimmers.competitionId, competitionId));
  const match = createSwimmerMatcher(participants);
  const resolveIuf = (s: Result["swimmer"], structureId: string | null) =>
    s.iuf ??
    match({ lastName: s.lastName, firstName: s.firstName, birthYear: s.birthYear, structureId });

  const structureRows: StructureRow[] = [];
  const swimmerRows: SwimmerRow[] = [];
  for (const { group } of groups) {
    for (const r of group.results) {
      if (r.structure) structureRows.push(structureRow(r.structure));
      const people = r.relayLegs.length > 0 ? r.relayLegs.map((l) => l.swimmer) : [r.swimmer];
      for (const s of people) {
        if (!s.iuf) continue;
        swimmerRows.push({
          iuf: s.iuf,
          lastName: s.lastName,
          firstName: s.firstName,
          birthYear: s.birthYear,
          gender: group.race && group.race.gender !== "X" ? group.race.gender : null,
          structureId: r.structure?.id ?? null,
        });
      }
    }
  }
  await upsertStructures(db, structureRows);
  await upsertSwimmers(db, swimmerRows);

  // 5. Remplacement des résultats (idempotent). Un résultat individuel déjà en base garde son
  // identifiant (les cartes de partage y renvoient) ; les relais sont recréés.
  const touched = groups.flatMap(({ group }) => {
    const id = eventIdByKey.get(roundKey(group.race, group.round, group.category, group.label));
    return id ? [id] : [];
  });
  const eventIds = [...new Set(scope === "competition" ? eventIdByKey.values() : touched)];
  const existingIds = new Map<string, string>();
  if (eventIds.length > 0) {
    await db.delete(relayTeams).where(inArray(relayTeams.eventId, eventIds));
    const existing = await db
      .select({ id: results.id, eventId: results.eventId, swimmerIuf: results.swimmerIuf })
      .from(results)
      .where(inArray(results.eventId, eventIds));
    for (const r of existing)
      if (r.swimmerIuf) existingIds.set(`${r.eventId}|${r.swimmerIuf}`, r.id);
  }

  const resultRows: (typeof results.$inferInsert)[] = [];
  const splitRows: (typeof splits.$inferInsert)[] = [];
  const teamRows: (typeof relayTeams.$inferInsert)[] = [];
  const legRows: (typeof relayLegs.$inferInsert)[] = [];
  let unmatched = 0;
  const dropped = new Set<string>();

  for (const { group } of groups) {
    const eventId = eventIdByKey.get(
      roundKey(group.race, group.round, group.category, group.label),
    );
    if (!eventId) {
      if (group.results.length > 0) dropped.add(group.label);
      continue;
    }
    for (const r of group.results) {
      const id = randomUUID();
      const base = baseResult(id, eventId, r);
      if (group.race?.relayLegs != null) {
        const teamId = randomUUID();
        teamRows.push({
          id: teamId,
          eventId,
          structureId: r.structure?.id ?? null,
          name: r.structure?.name ?? "Relais",
        });
        for (const leg of r.relayLegs) {
          legRows.push({
            relayTeamId: teamId,
            legOrder: leg.order,
            swimmerIuf: resolveIuf(leg.swimmer, r.structure?.id ?? null),
            swimmerName: `${leg.swimmer.lastName} ${leg.swimmer.firstName}`.trim(),
            legTimeCs: leg.legTimeCs,
          });
        }
        resultRows.push({ ...base, relayTeamId: teamId });
      } else {
        const iuf = resolveIuf(r.swimmer, r.structure?.id ?? null);
        if (!iuf) {
          unmatched++;
          continue;
        }
        resultRows.push({ ...base, swimmerIuf: iuf });
      }
      for (const s of r.splits)
        splitRows.push({ resultId: id, distance: s.distance, cumulativeCs: s.cumulativeCs });
    }
  }

  // Un même nageur ne peut avoir qu'un résultat par tour (doublons éventuels de la source ignorés)
  const uniqueResults = dedupeBy(
    resultRows,
    (r) => `${r.eventId}|${r.swimmerIuf ?? r.relayTeamId}`,
  );
  // Identifiants repris des résultats déjà en base
  const reused = new Map<string, string>();
  for (const r of uniqueResults) {
    const previous = r.swimmerIuf ? existingIds.get(`${r.eventId}|${r.swimmerIuf}`) : undefined;
    if (previous && r.id) {
      reused.set(r.id, previous);
      r.id = previous;
    }
  }
  for (const sp of splitRows) sp.resultId = reused.get(sp.resultId) ?? sp.resultId;
  const keptIds = new Set(uniqueResults.map((r) => r.id));
  const stale = [...existingIds.values()].filter((id) => !keptIds.has(id));
  await inChunks(stale, 500, (chunk) => db.delete(results).where(inArray(results.id, chunk)));
  await inChunks([...reused.values()], 500, (chunk) =>
    db.delete(splits).where(inArray(splits.resultId, chunk)),
  );
  await inChunks(teamRows, 500, (chunk) => db.insert(relayTeams).values(chunk));
  await inChunks(
    dedupeBy(legRows, (l) => `${l.relayTeamId}|${l.legOrder}`),
    500,
    (chunk) => db.insert(relayLegs).values(chunk),
  );
  await inChunks(uniqueResults, 400, (chunk) =>
    db
      .insert(results)
      .values(chunk)
      .onConflictDoUpdate({
        target: results.id,
        set: {
          status: sql`excluded.status`,
          statusDetail: sql`excluded.status_detail`,
          horsConcours: sql`excluded.hors_concours`,
          rank: sql`excluded.rank`,
          timeCs: sql`excluded.time_cs`,
          points: sql`excluded.points`,
          reactionCs: sql`excluded.reaction_cs`,
          qualification: sql`excluded.qualification`,
          remark: sql`excluded.remark`,
          updatedAt: sql`now()`,
        },
      }),
  );
  await inChunks(
    dedupeBy(
      splitRows.filter((s) => keptIds.has(s.resultId)),
      (s) => `${s.resultId}|${s.distance}`,
    ),
    1000,
    (chunk) => db.insert(splits).values(chunk),
  );

  return {
    events: eventIds.length,
    results: uniqueResults.length,
    relayTeams: teamRows.length,
    unmatched,
    dropped: [...dropped],
  };
}

/** Gèle une compétition : elle ne sera plus jamais redemandée à LiveFFN */
export async function freezeCompetition(db: Database, competitionId: string) {
  await db
    .update(competitions)
    .set({ status: "frozen", frozenAt: new Date(), updatedAt: sql`now()` })
    .where(eq(competitions.id, competitionId));
}

function raceOf(e: typeof events.$inferSelect): RaceFields {
  const legs = e.isRelay ? e.label.match(/^(\d+)\s*x/i)?.[1] : undefined;
  return {
    distance: e.distance,
    stroke: e.stroke,
    gender: e.gender,
    relayLegs: legs ? Number(legs) : null,
  };
}

function baseResult(id: string, eventId: string, r: Result): typeof results.$inferInsert {
  return {
    id,
    eventId,
    status: r.status,
    statusDetail: r.statusDetail,
    horsConcours: r.horsConcours,
    rank: r.rank,
    timeCs: r.timeCs,
    points: r.points,
    qualification: r.qualification,
    remark: r.remark,
  };
}

function dedupeBy<T>(rows: T[], key: (row: T) => string): T[] {
  return [...new Map(rows.map((r) => [key(r), r])).values()];
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export interface SyncOptions {
  /**
   * Budget de requêtes LiveFFN par passage. Au-delà d'environ 150 requêtes d'affilée
   * (2 s d'écart), LiveFFN a répondu 403 : le budget reste en dessous.
   */
  maxRequests?: number;
  /** Plafond de compétitions indexées par passage */
  maxIndex?: number;
  /** Compétitions archivées par passage (une archive coûte 4 requêtes + 1 par épreuve) */
  maxArchive?: number;
  /**
   * Délai avant réindexation d'une compétition active, selon son urgence :
   * en cours, qui commence dans la semaine, plus lointaine
   */
  reindexAfterMs?: { ongoing: number; soon: number; later: number };
  /** Nageurs suivis dont l'historique Extranat est rafraîchi par passage (2 requêtes chacun) */
  maxHistory?: number;
}

export interface SyncReport {
  list: CompetitionListReport;
  indexed: Array<{ id: string; swimmers: number }>;
  /** `dropped` : nombre de tours non enregistrés (le détail est dans le journal FFN) */
  archived: Array<{ id: string; dropped: number } & Omit<ArchiveReport, "dropped">>;
  histories: number;
  errors: Array<{ id: string; step: string; message: string }>;
  /** La source a refusé l'accès : le passage s'est arrêté pour ne pas aggraver le blocage */
  blocked: boolean;
  /** Requêtes envoyées aux sources pendant le passage */
  requests?: RequestCounts;
  /** Requêtes LiveFFN envoyées au moment du blocage (pour situer le seuil de la source) */
  blockedAfterRequests?: number;
  /** Compétitions à indexer laissées au passage suivant faute de budget */
  deferred: number;
  /** Compétitions fermées sur LiveFFN : ignorées, ce n'est pas une erreur */
  closed: string[];
}

const isBlocked = (error: unknown) => isFfnError(error) && error.code === "BLOCKED";

const HOUR_MS = 60 * 60 * 1000;

/** En cours : à chaque passage horaire ; dans la semaine : toutes les 3 h ; au-delà : chaque jour */
export const DEFAULT_REINDEX_AFTER_MS = {
  ongoing: 50 * 60 * 1000,
  soon: 3 * HOUR_MS,
  later: 24 * HOUR_MS,
};

export const DEFAULT_MAX_REQUESTS = 120;

/** Budget minimal restant pour entamer une archive (une compétition compte souvent 30 à 80 épreuves) */
const ARCHIVE_MIN_BUDGET = 40;

/** Urgence d'une compétition active : 0 en cours, 1 dans la semaine, 2 plus tard */
export type Urgency = 0 | 1 | 2;

export interface IndexCandidate {
  id: string;
  urgency: Urgency;
  neverIndexed: boolean;
  hasProgramme: boolean;
}

/**
 * Ce qu'il faut relire pour indexer une compétition : les participants toujours ; les clubs
 * au premier passage seulement ; le programme s'il manque ou si la compétition est proche
 * (séries publiées, horaires ajustés).
 */
export function indexPlan(c: IndexCandidate): {
  withClubs: boolean;
  withProgramme: boolean;
  cost: number;
} {
  const withClubs = c.neverIndexed;
  const withProgramme = c.neverIndexed || !c.hasProgramme || c.urgency < 2;
  return { withClubs, withProgramme, cost: 1 + Number(withClubs) + Number(withProgramme) };
}

export async function runSync(deps: SyncDeps, options: SyncOptions = {}): Promise<SyncReport> {
  const {
    maxRequests = DEFAULT_MAX_REQUESTS,
    maxIndex = 60,
    maxArchive = 1,
    reindexAfterMs = DEFAULT_REINDEX_AFTER_MS,
    maxHistory = 10,
  } = options;
  const log = deps.log ?? (() => {});
  const spent = () => deps.requestCounts?.().liveffn ?? 0;
  const remaining = () => maxRequests - spent();
  const report: SyncReport = {
    list: await syncCompetitionList(deps),
    indexed: [],
    archived: [],
    histories: 0,
    errors: [],
    blocked: false,
    deferred: 0,
    closed: [],
  };
  const done = () => {
    if (deps.requestCounts) report.requests = deps.requestCounts();
    return report;
  };
  /** Enregistre l'erreur ; renvoie true si la source bloque et qu'il faut tout arrêter */
  const failed = (id: string, step: string, error: unknown) => {
    report.errors.push({ id, step, message: errorMessage(error) });
    if (!isBlocked(error)) return false;
    report.blocked = true;
    report.blockedAfterRequests = spent();
    log(`source bloquée après ${spent()} requêtes : arrêt du passage`);
    return true;
  };
  log(
    `liste : ${report.list.live} en cours/à venir, ${report.list.finished} terminées, ${report.list.removed} retirées`,
  );

  // Compétitions actives à (ré)indexer, par urgence ; à urgence égale, jamais indexées d'abord
  const today = todayInParis();
  const weekAhead = addDays(today, 7);
  const now = Date.now();
  const ongoing = sql`${competitions.startDate} <= ${today} and coalesce(${competitions.endDate}, ${competitions.startDate}) >= ${today}`;
  const soon = sql`${competitions.startDate} <= ${weekAhead}`;
  const staleSince = (ms: number) => sql`${competitions.lastSyncedAt} < ${new Date(now - ms)}`;
  const candidates: IndexCandidate[] = (
    await deps.db
      .select({
        id: competitions.id,
        urgency: sql<number>`case when ${ongoing} then 0 when ${soon} then 1 else 2 end`,
        neverIndexed: sql<boolean>`${competitions.lastSyncedAt} is null`,
        // Noms qualifiés à la main : Drizzle ne préfixe pas les colonnes dans une sous-requête
        hasProgramme: sql<boolean>`exists (select 1 from "events" as e where e.competition_id = "competitions"."id")`,
      })
      .from(competitions)
      .where(
        and(
          eq(competitions.status, "active"),
          sql`(${competitions.lastSyncedAt} is null
            or (${ongoing} and ${staleSince(reindexAfterMs.ongoing)})
            or (not (${ongoing}) and ${soon} and ${staleSince(reindexAfterMs.soon)})
            or (not (${soon}) and ${staleSince(reindexAfterMs.later)}))`,
        ),
      )
      .orderBy(
        sql`case when ${ongoing} then 0 when ${soon} then 1 else 2 end`,
        sql`${competitions.lastSyncedAt} asc nulls first`,
        competitions.startDate,
      )
      .limit(maxIndex)
  ).map((c) => ({ ...c, urgency: Number(c.urgency) as Urgency }));

  /** Indexe tant que le budget le permet ; renvoie false si la source bloque */
  const indexAll = async (list: IndexCandidate[]) => {
    for (const [position, candidate] of list.entries()) {
      const plan = indexPlan(candidate);
      if (plan.cost > remaining()) {
        report.deferred += list.length - position;
        return true;
      }
      try {
        const swimmers = await indexCompetition(deps, candidate.id, { withClubs: plan.withClubs });
        // Programme en base : la page d'un nageur retrouve ses séries sans relire LiveFFN
        if (plan.withProgramme) await syncProgramme(deps, candidate.id);
        report.indexed.push({ id: candidate.id, swimmers });
      } catch (error) {
        if (isFfnError(error) && error.code === "COMPETITION_CLOSED")
          report.closed.push(candidate.id);
        else if (failed(candidate.id, "index", error)) return false;
        // Une compétition fermée ou en erreur n'est pas retentée immédiatement
        await deps.db
          .update(competitions)
          .set({ lastSyncedAt: new Date() })
          .where(eq(competitions.id, candidate.id));
      }
    }
    return true;
  };

  // 1. Compétitions en cours : ce que les visiteurs consultent en ce moment
  if (!(await indexAll(candidates.filter((c) => c.urgency === 0)))) return done();

  // 2. Archivage : les compétitions terminées ne bougeront plus, mais une archive coûte cher
  for (const id of report.list.toArchive.slice(0, maxArchive)) {
    if (remaining() < ARCHIVE_MIN_BUDGET) break;
    try {
      await indexCompetition(deps, id, { withClubs: false });
      const archived = await archiveCompetition(deps, id);
      await freezeCompetition(deps.db, id);
      const { dropped, ...counts } = archived;
      report.archived.push({ id, ...counts, dropped: dropped.length });
      log(
        `archivée ${id} : ${archived.results} résultats, ${archived.unmatched} sans correspondance`,
      );
    } catch (error) {
      if (isFfnError(error) && error.code === "COMPETITION_CLOSED") report.closed.push(id);
      else if (failed(id, "archive", error)) return done();
      // Retentée après les autres compétitions à archiver
      await deps.db
        .update(competitions)
        .set({ lastSyncedAt: new Date() })
        .where(eq(competitions.id, id));
    }
  }

  // 3. Compétitions à venir, avec le budget restant
  if (!(await indexAll(candidates.filter((c) => c.urgency > 0)))) return done();
  log(
    `indexées : ${report.indexed.length}, reportées : ${report.deferred}, fermées : ${report.closed.length}, erreurs : ${report.errors.length}, archives en attente : ${report.list.toArchive.length - report.archived.length}`,
  );

  // Historique Extranat des nageurs suivis, au plus une fois par semaine chacun
  if (deps.extranat) {
    const stale = await listFollowedNeedingHistory(
      deps.db,
      new Date(Date.now() - HISTORY_MAX_AGE_MS),
      maxHistory,
    );
    for (const iuf of stale) {
      try {
        await getSwimmerHistory({ db: deps.db, extranat: deps.extranat }, iuf, { force: true });
        report.histories++;
      } catch (error) {
        report.errors.push({ id: iuf, step: "history", message: errorMessage(error) });
        if (isBlocked(error)) {
          report.blocked = true;
          log("Extranat bloqué : arrêt des historiques");
          break;
        }
      }
    }
    log(`historiques Extranat rafraîchis : ${report.histories}`);
  }

  // Ménage : compteurs de limitation de débit de plus d'un jour
  await purgeRateLimits(deps.db).catch(() => undefined);
  await purgeFfnIssues(deps.db).catch(() => undefined);
  return done();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
