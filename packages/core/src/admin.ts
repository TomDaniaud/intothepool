/**
 * Tableau de bord du propriétaire : passages de synchro, état de l'index, comptes.
 * Lecture seule ; le contrôle d'accès est fait par l'app (liste d'administrateurs).
 */
import { and, count, countDistinct, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import {
  competitionSwimmers,
  competitions,
  events,
  follows,
  pushSent,
  pushSubscriptions,
  results,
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
