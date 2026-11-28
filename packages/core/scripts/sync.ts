/**
 * Synchronisation LiveFFN → base, en ligne de commande.
 *
 *   pnpm --filter @intothepool/core sync                 passage complet (liste, archivage, index)
 *   pnpm --filter @intothepool/core sync --list          liste des compétitions seulement
 *   pnpm --filter @intothepool/core sync --index 95053   indexe une compétition
 *   pnpm --filter @intothepool/core sync --archive 95039 archive et fige une compétition
 *
 * Options : --max-index N, --max-archive N. Variables : DATABASE_URL, FFN_USER_AGENT.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createFfnClient } from "@intothepool/ffn";
import { createDb } from "../src/db/client";
import {
  archiveCompetition,
  finishRun,
  freezeCompetition,
  indexCompetition,
  MIN_INTERVAL_BETWEEN_RUNS_MS,
  recentRun,
  runSync,
  startRun,
  syncCompetitionList,
  syncProgramme,
} from "../src/sync";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { values } = parseArgs({
  options: {
    list: { type: "boolean" },
    index: { type: "string" },
    archive: { type: "string" },
    "max-index": { type: "string" },
    "max-archive": { type: "string" },
    "max-history": { type: "string" },
    force: { type: "boolean" },
    trigger: { type: "string" },
  },
});

const log = (message: string) => console.log(`[sync] ${message}`);
const db = createDb();
const { liveffn, extranat } = createFfnClient({
  ...(process.env.FFN_USER_AGENT ? { userAgent: process.env.FFN_USER_AGENT } : {}),
});
const deps = { db, liveffn, extranat, log };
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
  const runId = await startRun(db, values.trigger ?? "manuel");
  const report = await runSync(deps, {
    ...(values["max-index"] ? { maxIndex: Number(values["max-index"]) } : {}),
    ...(values["max-archive"] ? { maxArchive: Number(values["max-archive"]) } : {}),
    ...(values["max-history"] ? { maxHistory: Number(values["max-history"]) } : {}),
  });
  for (const e of report.errors) log(`ERREUR ${e.step} ${e.id} : ${e.message}`);
  await finishRun(db, runId, report.errors.length === 0, report);
  if (report.errors.length > 0) process.exitCode = 1;
}
log(`terminé en ${((Date.now() - started) / 1000).toFixed(1)} s`);
