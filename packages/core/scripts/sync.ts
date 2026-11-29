/**
 * Synchronisation LiveFFN → base, en ligne de commande.
 *
 *   pnpm --filter @intothepool/core sync                 passage complet (liste, archivage, index)
 *   pnpm --filter @intothepool/core sync --list          liste des compétitions seulement
 *   pnpm --filter @intothepool/core sync --index 95053   indexe une compétition
 *   pnpm --filter @intothepool/core sync --archive 95039 archive et fige une compétition
 *
 * Options : --max-requests N (budget LiveFFN, défaut 120), --max-index N, --max-archive N,
 * --force (ignore la garde des 45 min et la pause après blocage), --trigger nom.
 * Variables : DATABASE_URL, FFN_USER_AGENT.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createFfnClient, EXTRANAT_ORIGIN, LIVEFFN_ORIGIN } from "@intothepool/ffn";
import webpush from "web-push";
import { createDb } from "../src/db/client";
import type { PushSender } from "../src/push";
import {
  archiveCompetition,
  finishRun,
  freezeCompetition,
  indexCompetition,
  lastFinishedRuns,
  MIN_INTERVAL_BETWEEN_RUNS_MS,
  pauseUntil,
  type RequestCounts,
  recentRun,
  runSync,
  startRun,
  syncCompetitionList,
  syncProgramme,
} from "../src/sync";
import { notifyFollowers } from "../src/sync/notify";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { values } = parseArgs({
  options: {
    list: { type: "boolean" },
    index: { type: "string" },
    archive: { type: "string" },
    "max-requests": { type: "string" },
    "max-index": { type: "string" },
    "max-archive": { type: "string" },
    "max-history": { type: "string" },
    force: { type: "boolean" },
    trigger: { type: "string" },
  },
});

const log = (message: string) => console.log(`[sync] ${message}`);
const db = createDb();
// Requêtes réellement envoyées, par source : budget du passage et seuil de blocage de LiveFFN
const counts: RequestCounts = { liveffn: 0, extranat: 0 };
const { liveffn, extranat } = createFfnClient({
  ...(process.env.FFN_USER_AGENT ? { userAgent: process.env.FFN_USER_AGENT } : {}),
  onRequest: ({ url }) => {
    if (url.startsWith(LIVEFFN_ORIGIN)) counts.liveffn++;
    else if (url.startsWith(EXTRANAT_ORIGIN)) counts.extranat++;
  },
});
const deps = { db, liveffn, extranat, log, requestCounts: () => ({ ...counts }) };
const started = Date.now();

if (values.list) {
  console.log(await syncCompetitionList(deps));
} else if (values.index) {
  log(`${await indexCompetition(deps, values.index)} nageurs indexés`);
  log(`${await syncProgramme(deps, values.index)} tours du programme enregistrés`);
} else if (values.archive) {
  await indexCompetition(deps, values.archive);
  const report = await archiveCompetition(deps, values.archive);
  await freezeCompetition(db, values.archive);
  console.log(report);
} else {
  // Un passage a démarré il y a moins de 45 min (autre déclencheur) : on ne double pas la charge
  const recent = await recentRun(db, new Date(Date.now() - MIN_INTERVAL_BETWEEN_RUNS_MS));
  if (recent && !values.force) {
    log(
      `passage ignoré : un autre a démarré à ${recent.startedAt.toISOString()} (--force pour passer outre)`,
    );
    process.exit(0);
  }
  // La source a refusé l'accès aux derniers passages : on la laisse tranquille un moment
  const paused = pauseUntil(await lastFinishedRuns(db));
  if (paused && !values.force) {
    log(`passage ignoré : pause après blocage de la source jusqu'à ${paused.toISOString()}`);
    process.exit(0);
  }
  const runId = await startRun(db, values.trigger ?? "manuel");
  const report = await runSync(deps, {
    ...(values["max-requests"] ? { maxRequests: Number(values["max-requests"]) } : {}),
    ...(values["max-index"] ? { maxIndex: Number(values["max-index"]) } : {}),
    ...(values["max-archive"] ? { maxArchive: Number(values["max-archive"]) } : {}),
    ...(values["max-history"] ? { maxHistory: Number(values["max-history"]) } : {}),
  });
  // Notifications des nageurs suivis (budget à part), si les clés VAPID sont configurées
  if (
    !report.blocked &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  ) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT ?? "https://intothepool.vercel.app",
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY,
    );
    const send: PushSender = async (subscription, message) => {
      try {
        await webpush.sendNotification(subscription, JSON.stringify(message), { TTL: 3600 });
        return "ok";
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return "gone";
        throw error;
      }
    };
    try {
      await notifyFollowers(deps, send);
    } catch (error) {
      report.errors.push({ id: "-", step: "notify", message: String(error) });
    }
  }
  for (const e of report.errors) log(`ERREUR ${e.step} ${e.id} : ${e.message}`);
  log(`requêtes : LiveFFN ${counts.liveffn}, Extranat ${counts.extranat}`);
  await finishRun(db, runId, report.errors.length === 0, report);
  if (report.errors.length > 0) process.exitCode = 1;
}
log(`terminé en ${((Date.now() - started) / 1000).toFixed(1)} s`);
