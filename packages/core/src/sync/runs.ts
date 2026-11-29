/**
 * Journal des passages de synchro. Un passage est ignoré si un autre a démarré
 * récemment : le déclencheur externe et le cron GitHub peuvent coexister sans
 * doubler la charge sur LiveFFN.
 */
import { desc, eq, gte, isNotNull } from "drizzle-orm";
import type { Database } from "../db/client";
import { syncRuns } from "../db/schema";

export const MIN_INTERVAL_BETWEEN_RUNS_MS = 45 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;
/**
 * Le refus de LiveFFN sanctionne le volume d'un passage, pas une adresse : le passage horaire
 * suivant réussit d'ordinaire. Un blocage isolé n'impose donc aucune pause ; à partir de deux
 * blocages consécutifs, 1 h, puis doublée à chaque blocage supplémentaire, 4 h au plus.
 */
const BLOCKS_BEFORE_PAUSE = 2;
const FIRST_PAUSE_MS = HOUR_MS;
const MAX_PAUSE_MS = 4 * HOUR_MS;

export interface FinishedRun {
  finishedAt: Date;
  /** Le passage s'est arrêté sur un refus d'accès de la source */
  blocked: boolean;
}

/**
 * Fin de la pause imposée par les derniers blocages (passages du plus récent au plus ancien),
 * ou null si la source peut être sollicitée. Un passage sans blocage remet le compteur à zéro.
 */
export function pauseUntil(runs: FinishedRun[], now: Date = new Date()): Date | null {
  let consecutive = 0;
  for (const run of runs) {
    if (!run.blocked) break;
    consecutive++;
  }
  const last = runs[0];
  if (consecutive < BLOCKS_BEFORE_PAUSE || !last) return null;
  const pause = Math.min(FIRST_PAUSE_MS * 2 ** (consecutive - BLOCKS_BEFORE_PAUSE), MAX_PAUSE_MS);
  const until = new Date(last.finishedAt.getTime() + pause);
  return until > now ? until : null;
}

/** Derniers passages terminés, du plus récent au plus ancien */
export async function lastFinishedRuns(db: Database, limit = 5): Promise<FinishedRun[]> {
  const rows = await db
    .select({ finishedAt: syncRuns.finishedAt, report: syncRuns.report })
    .from(syncRuns)
    .where(isNotNull(syncRuns.finishedAt))
    .orderBy(desc(syncRuns.startedAt))
    .limit(limit);
  return rows.map((r) => ({
    finishedAt: r.finishedAt ?? new Date(0),
    blocked: (r.report as { blocked?: boolean } | null)?.blocked === true,
  }));
}

/** Dernier passage démarré depuis `since`, s'il y en a un */
export async function recentRun(db: Database, since: Date) {
  const [row] = await db
    .select()
    .from(syncRuns)
    .where(gte(syncRuns.startedAt, since))
    .orderBy(desc(syncRuns.startedAt))
    .limit(1);
  return row ?? null;
}

export async function startRun(db: Database, trigger: string): Promise<string> {
  const [row] = await db.insert(syncRuns).values({ trigger }).returning({ id: syncRuns.id });
  if (!row) throw new Error("Impossible d'enregistrer le passage de synchro");
  return row.id;
}

export async function finishRun(
  db: Database,
  id: string,
  ok: boolean,
  report: unknown,
): Promise<void> {
  await db
    .update(syncRuns)
    .set({ finishedAt: new Date(), ok, report: report as object })
    .where(eq(syncRuns.id, id));
}
