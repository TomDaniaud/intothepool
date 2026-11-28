/**
 * Journal des passages de synchro. Un passage est ignoré si un autre a démarré
 * récemment : le déclencheur externe et le cron GitHub peuvent coexister sans
 * doubler la charge sur LiveFFN.
 */
import { desc, eq, gte } from "drizzle-orm";
import type { Database } from "../db/client";
import { syncRuns } from "../db/schema";

export const MIN_INTERVAL_BETWEEN_RUNS_MS = 45 * 60 * 1000;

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
