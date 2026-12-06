/**
 * Tableau de bord du propriétaire : passages de synchro, état de l'index, comptes.
 * Lecture seule ; le contrôle d'accès est fait par l'app (liste d'administrateurs).
 */
import { and, count, countDistinct, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import {
  competitionSwimmers,
  competitions,
  events,
  follows,
  pushSent,
  pushSubscriptions,
  results,
  swimmerHistorySync,
  swimmers,
  syncRuns,
} from "./db/schema";

/** Un passage de synchro, avec les chiffres utiles de son rapport */
export interface SyncRunSummary {
  id: string;
  startedAt: Date;
  finishedAt: Date | null;
  /** null tant que le passage tourne (ou s'il a été interrompu sans se terminer) */
  ok: boolean | null;
  trigger: string | null;
  durationMs: number | null;
  liveffnRequests: number | null;
  extranatRequests: number | null;
  indexed: number;
  archived: number;
  deferred: number;
  closed: number;
  errors: number;
  /** Premier message d'erreur, pour situer le problème sans ouvrir le journal */
  firstError: string | null;
  blocked: boolean;
  blockedAfterRequests: number | null;
  /** Compétitions terminées encore à archiver à l'issue du passage */
  toArchive: number | null;
}

interface StoredReport {
  list?: { toArchive?: unknown[] };
  indexed?: unknown[];
  archived?: unknown[];
  deferred?: number;
  closed?: unknown[];
  errors?: Array<{ id?: string; step?: string; message?: string }>;
  blocked?: boolean;
  blockedAfterRequests?: number;
  requests?: { liveffn?: number; extranat?: number };
}

const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Le rapport est stocké tel quel (jsonb) : on le lit prudemment, les anciens passages peuvent différer */
export function summarizeSyncRun(row: {
  id: string;
  startedAt: Date;
  finishedAt: Date | null;
  ok: boolean | null;
  trigger: string | null;
  report: unknown;
}): SyncRunSummary {
  const r = (row.report && typeof row.report === "object" ? row.report : {}) as StoredReport;
  const errors = Array.isArray(r.errors) ? r.errors : [];
  const first = errors[0];
  const archived = len(r.archived);
  const toArchive = Array.isArray(r.list?.toArchive) ? r.list.toArchive.length - archived : null;
  return {
    id: row.id,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    ok: row.ok,
    trigger: row.trigger,
    durationMs: row.finishedAt ? row.finishedAt.getTime() - row.startedAt.getTime() : null,
    liveffnRequests: num(r.requests?.liveffn),
    extranatRequests: num(r.requests?.extranat),
    indexed: len(r.indexed),
    archived,
    deferred: num(r.deferred) ?? 0,
    closed: len(r.closed),
    errors: errors.length,
    firstError: first
      ? [first.step, first.id, first.message].filter(Boolean).join(" · ") || null
      : null,
    blocked: r.blocked === true,
    blockedAfterRequests: num(r.blockedAfterRequests),
    toArchive: toArchive === null ? null : Math.max(0, toArchive),
  };
}

/** Derniers passages de synchro, du plus récent au plus ancien */
export async function listRecentSyncRuns(db: Database, limit = 30): Promise<SyncRunSummary[]> {
  const rows = await db.select().from(syncRuns).orderBy(desc(syncRuns.startedAt)).limit(limit);
  return rows.map(summarizeSyncRun);
}

export interface IndexStats {
  competitions: { active: number; frozen: number; removed: number };
  /** Compétitions actives dont la fin est passée : terminées, pas encore figées */
  finishedToArchive: number;
  /** Nageurs connus (inscrits à au moins une compétition indexée) */
  swimmers: number;
  /** Nageurs retirés à leur demande */
  hiddenSwimmers: number;
  /** Résultats des compétitions figées */
  archivedResults: number;
}

/** État de l'index ; `today` au format AAAA-MM-JJ (heure de Paris) */
export async function getIndexStats(db: Database, today: string): Promise<IndexStats> {
  const [byStatus, [toArchive], [swimmerCounts], [archived]] = await Promise.all([
    db
      .select({ status: competitions.status, n: count() })
      .from(competitions)
      .groupBy(competitions.status),
    db
      .select({ n: count() })
      .from(competitions)
      .where(
        and(
          eq(competitions.status, "active"),
          lt(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, today),
        ),
      ),
    db
      .select({
        total: countDistinct(competitionSwimmers.swimmerIuf),
        hidden:
          sql<number>`(select count(*) from ${swimmers} where ${swimmers.hiddenAt} is not null)`.mapWith(
            Number,
          ),
      })
      .from(competitionSwimmers),
    db
      .select({ n: count() })
      .from(results)
      .innerJoin(events, eq(events.id, results.eventId))
      .innerJoin(competitions, eq(competitions.id, events.competitionId))
      .where(eq(competitions.status, "frozen")),
  ]);
  const statusCount = (s: string) => byStatus.find((r) => r.status === s)?.n ?? 0;
  return {
    competitions: {
      active: statusCount("active"),
      frozen: statusCount("frozen"),
      removed: statusCount("removed"),
    },
    finishedToArchive: toArchive?.n ?? 0,
    swimmers: swimmerCounts?.total ?? 0,
    hiddenSwimmers: swimmerCounts?.hidden ?? 0,
    archivedResults: archived?.n ?? 0,
  };
}

export interface AccountStats {
  /** Comptes qui suivent au moins un nageur */
  accountsWithFollows: number;
  /** Nageurs distincts suivis */
  followedSwimmers: number;
  /** Suivis au total (compte × nageur) */
  follows: number;
  /** Appareils abonnés aux notifications */
  pushDevices: number;
  /** Comptes ayant au moins un appareil abonné */
  pushAccounts: number;
  pushSentLast24h: number;
  pushSentLast7d: number;
}

export async function getAccountStats(db: Database, now: Date = new Date()): Promise<AccountStats> {
  const day = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const week = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [[f], [p], [sent]] = await Promise.all([
    db
      .select({
        accounts: countDistinct(follows.userId),
        swimmers: countDistinct(follows.swimmerIuf),
        total: count(),
      })
      .from(follows),
    db
      .select({ devices: count(), accounts: countDistinct(pushSubscriptions.userId) })
      .from(pushSubscriptions),
    db
      .select({
        day: sql<number>`count(*) filter (where ${pushSent.sentAt} >= ${day.toISOString()})`.mapWith(
          Number,
        ),
        week: count(),
      })
      .from(pushSent)
      .where(gte(pushSent.sentAt, week)),
  ]);
  return {
    accountsWithFollows: f?.accounts ?? 0,
    followedSwimmers: f?.swimmers ?? 0,
    follows: f?.total ?? 0,
    pushDevices: p?.devices ?? 0,
    pushAccounts: p?.accounts ?? 0,
    pushSentLast24h: sent?.day ?? 0,
    pushSentLast7d: sent?.week ?? 0,
  };
}

// ---------------------------------------------------------------------------
// État de la synchro : fraîcheur par source et par compétition en cours
// ---------------------------------------------------------------------------

/** Les passages sont déclenchés chaque heure (:17) ; au-delà de ce délai, il en manque un */
export const SYNC_EXPECTED_EVERY_MS = 60 * 60 * 1000;
const SYNC_LATE_AFTER_MS = 75 * 60 * 1000;
/** Une épreuve commencée depuis ce délai devrait avoir ses premiers résultats sur LiveFFN */
const RESULTS_EXPECTED_AFTER_MS = 20 * 60 * 1000;
/** Budget de requêtes LiveFFN d'un passage (`DEFAULT_MAX_REQUESTS` de la synchro) */
const RUN_BUDGET = 120;

export type SyncHealthTone = "ok" | "late" | "saturated" | "blocked" | "failing";

export interface SyncErrorEntry {
  at: Date;
  step: string | null;
  id: string | null;
  message: string;
}

export interface LiveFfnHealth {
  tone: SyncHealthTone;
  /** Dernier passage terminé sans erreur ni blocage */
  lastSuccessAt: Date | null;
  /** Dernier passage terminé, quel qu'en soit l'issue */
  lastFinishedAt: Date | null;
  /** Passages manqués depuis le dernier terminé (attendus toutes les heures) */
  missedRuns: number;
  /** Requêtes LiveFFN du dernier passage, sur le budget */
  lastRequests: number | null;
  budget: number;
  /** Compétitions laissées au passage suivant, au dernier passage */
  lastDeferred: number;
  /** Passages des dernières 24 h qui ont épuisé leur budget avant la fin */
  saturatedRuns24h: number;
  runs24h: number;
  /** Compétitions terminées en attente d'archivage, au dernier passage */
  toArchive: number | null;
  /** Archivées sur les dernières 24 h */
  archived24h: number;
  /** Dernière archive réussie */
  lastArchiveAt: Date | null;
}

/**
 * Bilan des derniers passages (du plus récent au plus ancien). Pur : `now` fixe l'heure.
 * Bloqué > en échec > en retard > saturé > OK : le pire état l'emporte.
 */
export function assessLiveFfn(runs: SyncRunSummary[], now: Date): LiveFfnHealth {
  const finished = runs.filter((r) => r.finishedAt);
  const last = finished[0];
  const success = finished.find((r) => r.ok === true && !r.blocked);
  const day = runs.filter((r) => now.getTime() - r.startedAt.getTime() <= 24 * 3600 * 1000);
  const saturated = (r: SyncRunSummary) => r.finishedAt !== null && r.deferred > 0;
  const lastArchive = finished.find((r) => r.archived > 0);
  const age = last?.finishedAt ? now.getTime() - last.finishedAt.getTime() : Infinity;
  const tone: SyncHealthTone = last?.blocked
    ? "blocked"
    : last && last.ok === false
      ? "failing"
      : age > SYNC_LATE_AFTER_MS
        ? "late"
        : last && saturated(last)
          ? "saturated"
          : "ok";
  return {
    tone,
    lastSuccessAt: success?.finishedAt ?? null,
    lastFinishedAt: last?.finishedAt ?? null,
    missedRuns: Number.isFinite(age) ? Math.max(0, Math.floor(age / SYNC_EXPECTED_EVERY_MS)) : 0,
    lastRequests: last?.liveffnRequests ?? null,
    budget: RUN_BUDGET,
    lastDeferred: last?.deferred ?? 0,
    saturatedRuns24h: day.filter(saturated).length,
    runs24h: day.filter((r) => r.finishedAt).length,
    toArchive: last?.toArchive ?? null,
    archived24h: day.reduce((n, r) => n + r.archived, 0),
    lastArchiveAt: lastArchive?.finishedAt ?? null,
  };
}

/** Erreurs des passages, les plus récentes d'abord */
export function collectSyncErrors(
  rows: Array<{ startedAt: Date; report: unknown }>,
  limit = 10,
): SyncErrorEntry[] {
  const out: SyncErrorEntry[] = [];
  for (const row of rows) {
    const r = (row.report && typeof row.report === "object" ? row.report : {}) as StoredReport;
    for (const e of Array.isArray(r.errors) ? r.errors : []) {
      out.push({
        at: row.startedAt,
        step: e.step ?? null,
        id: e.id ?? null,
        message: e.message ?? "erreur sans message",
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

export interface CompetitionFreshness {
  id: string;
  name: string;
  location: string | null;
  level: string;
  /** Dernière relecture des inscrits et du programme sur LiveFFN */
  lastSyncedAt: Date | null;
  events: number;
  /** Tours commencés depuis assez longtemps pour avoir des résultats sur LiveFFN */
  startedEvents: number;
  /** Parmi eux, ceux dont des résultats sont en base */
  startedWithResults: number;
  /** Dernier résultat écrit en base (lecture en direct ou archivage) */
  lastResultAt: Date | null;
}

export interface SyncHealth {
  liveffn: LiveFfnHealth;
  extranat: {
    /** Dernier historique de nageur lu sur Extranat */
    lastSyncedAt: Date | null;
    /** Historiques lus sur les dernières 24 h */
    synced24h: number;
  };
  errors: SyncErrorEntry[];
  /** Compétitions en cours aujourd'hui, les moins fraîches d'abord */
  ongoing: CompetitionFreshness[];
}

/** État de la synchro ; `today` au format AAAA-MM-JJ (heure de Paris) */
export async function getSyncHealth(
  db: Database,
  today: string,
  now: Date = new Date(),
  errorLimit = 10,
): Promise<SyncHealth> {
  const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
  const expected = new Date(now.getTime() - RESULTS_EXPECTED_AFTER_MS);
  const [runRows, [extranat], ongoing] = await Promise.all([
    db
      .select()
      .from(syncRuns)
      .where(gte(syncRuns.startedAt, new Date(now.getTime() - 7 * 24 * 3600 * 1000)))
      .orderBy(desc(syncRuns.startedAt))
      .limit(200),
    db
      .select({
        last: sql<string | null>`max(${swimmerHistorySync.syncedAt})`,
        day: sql<number>`count(*) filter (where ${swimmerHistorySync.syncedAt} >= ${dayAgo.toISOString()})`.mapWith(
          Number,
        ),
      })
      .from(swimmerHistorySync),
    db
      .select({
        id: competitions.id,
        name: competitions.name,
        location: competitions.location,
        level: competitions.level,
        lastSyncedAt: competitions.lastSyncedAt,
        events: count(events.id),
        startedEvents:
          sql<number>`count(${events.id}) filter (where ${events.startsAt} <= ${expected.toISOString()})`.mapWith(
            Number,
          ),
        startedWithResults:
          sql<number>`count(${events.id}) filter (where ${events.startsAt} <= ${expected.toISOString()} and exists (select 1 from "results" as r where r.event_id = "events"."id"))`.mapWith(
            Number,
          ),
        lastResultAt: sql<
          string | null
        >`(select max(r.updated_at) from "results" as r join "events" as e on e.id = r.event_id where e.competition_id = "competitions"."id")`,
      })
      .from(competitions)
      .leftJoin(events, eq(events.competitionId, competitions.id))
      .where(
        and(
          eq(competitions.status, "active"),
          lte(competitions.startDate, today),
          gte(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, today),
        ),
      )
      .groupBy(competitions.id)
      .orderBy(sql`${competitions.lastSyncedAt} asc nulls first`),
  ]);
  const date = (v: string | Date | null) => (v ? new Date(v) : null);
  return {
    liveffn: assessLiveFfn(runRows.map(summarizeSyncRun), now),
    extranat: { lastSyncedAt: date(extranat?.last ?? null), synced24h: extranat?.day ?? 0 },
    errors: collectSyncErrors(runRows, errorLimit),
    ongoing: ongoing.map((c) => ({ ...c, lastResultAt: date(c.lastResultAt) })),
  };
}
