/**
 * Synchronisation LiveFFN → base, en ligne de commande.
 *
 *   pnpm --filter @intothepool/core sync                 passage complet (liste, archivage, index)
 *   pnpm --filter @intothepool/core sync --list          liste des compétitions seulement
 *   pnpm --filter @intothepool/core sync --index 95053   indexe une compétition
 *   pnpm --filter @intothepool/core sync --archive 95039 archive (reprenable) puis fige une compétition
 *   pnpm --filter @intothepool/core sync --live          direct : notifications des compétitions en cours
 *                                    (avec --notify-preview N : aperçu du direct, rien n'est envoyé)
 *
 * Options : --max-requests N (budget LiveFFN, défaut 120 ; 10 en direct), --max-index N, --max-archive N,
 * --force (ignore la garde des 45 min et la pause après blocage), --trigger nom.
 * Variables : DATABASE_URL, FFN_USER_AGENT.
 */
import { appendFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createFfnClient, EXTRANAT_ORIGIN, LIVEFFN_ORIGIN } from "@intothepool/ffn";
import webpush from "web-push";
import { listSyncAlertRecipients } from "../src/accounts";
import { createDb } from "../src/db/client";
import { createFfnIssueRecorder, issueFromError } from "../src/ffn-issues";
import { type PushSender, pushOnce } from "../src/push";
import {
  archiveCompetition,
  completeArchive,
  DEFAULT_MAX_REQUESTS,
  finishRun,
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
import { todayInParis } from "../src/sync/dates";
import { hasLiveFollowers, notifyFollowers } from "../src/sync/notify";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { values } = parseArgs({
  options: {
    list: { type: "boolean" },
    index: { type: "string" },
    archive: { type: "string" },
    /** Passage du direct, toutes les 5 min : séries, nage bientôt, résultats des nageurs suivis */
    live: { type: "boolean" },
    "max-requests": { type: "string" },
    "max-index": { type: "string" },
    "max-archive": { type: "string" },
    "max-history": { type: "string" },
    force: { type: "boolean" },
    trigger: { type: "string" },
    /** Aperçu des notifications de ce moment (rien n'est envoyé ni marqué), ex. --notify-preview 10 */
    "notify-preview": { type: "string" },
    /** Avec --notify-preview : heure simulée (ISO) et tous les types activés */
    at: { type: "string" },
  },
});

const log = (message: string) => console.log(`[sync] ${message}`);
/** Direct : budget par passage (toutes les 5 min, loin du seuil de blocage vers 150) */
const LIVE_MAX_REQUESTS = 10;
/** Un passage horaire démarré depuis moins longtemps et pas terminé : le direct s'efface */
const LIVE_OVERLAP_MS = 20 * 60 * 1000;
/**
 * Plafond LiveFFN d'un passage horaire, synchro et notifications comprises : LiveFFN bloque
 * vers 150 requêtes d'affilée, et la synchro peut en prendre 120 avant les notifications (30).
 */
const HOURLY_LIVEFFN_CEILING = 140;
/** Budget des notifications du passage horaire */
const NOTIFY_MAX_REQUESTS = 30;
const db = createDb();
// Requêtes réellement envoyées, par source : budget du passage et seuil de blocage de LiveFFN
const counts: RequestCounts = { liveffn: 0, extranat: 0 };
// Lectures FFN ratées : regroupées en mémoire, écrites en fin de passage (journal de l'admin)
const issues = createFfnIssueRecorder(db, "sync", (error) =>
  log(`journal FFN non enregistré : ${String(error)}`),
);
const { liveffn, extranat } = createFfnClient({
  ...(process.env.FFN_USER_AGENT ? { userAgent: process.env.FFN_USER_AGENT } : {}),
  onRequest: ({ url }) => {
    if (url.startsWith(LIVEFFN_ORIGIN)) counts.liveffn++;
    else if (url.startsWith(EXTRANAT_ORIGIN)) counts.extranat++;
  },
  onError: (event) => issues.record(issueFromError(event)),
});
const deps = {
  db,
  liveffn,
  extranat,
  log,
  requestCounts: () => ({ ...counts }),
  issues: issues.record,
};
const started = Date.now();

// Notifications push (clés VAPID configurées) : nageurs suivis, alerte aux administrateurs
const vapid =
  process.env.VAPID_PRIVATE_KEY && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    ? {
        publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
        privateKey: process.env.VAPID_PRIVATE_KEY,
      }
    : null;
let send: PushSender | null = null;
if (vapid) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "https://intothepool.vercel.app",
    vapid.publicKey,
    vapid.privateKey,
  );
  send = async (subscription, message) => {
    try {
      await webpush.sendNotification(subscription, JSON.stringify(message), { TTL: 3600 });
      return "ok";
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return "gone";
      throw error;
    }
  };
}

if (values["notify-preview"]) {
  const report = await notifyFollowers(deps, async () => "ok", {
    dryRun: true,
    everyType: true,
    liveOnly: values.live === true,
    maxRequests: Number(values["notify-preview"]) || 10,
    ...(values.at ? { now: new Date(values.at) } : {}),
  });
  for (const m of report.preview ?? []) console.log(`\n— ${m.title}\n${m.body}\n→ ${m.url}`);
  log(`${report.preview?.length ?? 0} messages, ${report.requests} requêtes LiveFFN`);
} else if (values.live) {
  await live();
} else if (values.list) {
  console.log(await syncCompetitionList(deps));
} else if (values.index) {
  log(`${await indexCompetition(deps, values.index)} nageurs indexés`);
  log(`${await syncProgramme(deps, values.index)} tours du programme enregistrés`);
} else if (values.archive) {
  // Reprenable : relancer la commande poursuit l'archive là où le budget l'a arrêtée
  const budget = Number(values["max-requests"] ?? DEFAULT_MAX_REQUESTS);
  const report = await archiveCompetition(deps, values.archive, {
    canRead: (n) => counts.liveffn + n <= budget,
  });
  console.log(report);
  if (!report.complete)
    log(`archive incomplète (${report.pagesDone}/${report.pagesTotal}) : relancez pour reprendre`);
  else if (await completeArchive(deps, values.archive)) log("compétition figée");
  else log("aucun résultat en base : compétition non figée");
} else {
  await markLiveDay();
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
  if (send && !report.blocked) {
    try {
      await notifyFollowers(deps, send, {
        maxRequests: Math.max(
          0,
          Math.min(NOTIFY_MAX_REQUESTS, HOURLY_LIVEFFN_CEILING - counts.liveffn),
        ),
      });
    } catch (error) {
      report.errors.push({ id: "-", step: "notify", message: String(error) });
    }
  }
  for (const e of report.errors) log(`ERREUR ${e.step} ${e.id} : ${e.message}`);
  log(`requêtes : LiveFFN ${counts.liveffn}, Extranat ${counts.extranat}`);
  await finishRun(db, runId, report.errors.length === 0, report);
  if (send) {
    const failed = report.errors.length > 0 || report.blocked;
    const recipients = await listSyncAlertRecipients(db, failed);
    const sent = await pushOnce(db, send, recipients, `sync:${runId}`, {
      title: report.blocked
        ? "Synchro : LiveFFN a bloqué"
        : failed
          ? `Synchro : ${report.errors.length} erreur${report.errors.length > 1 ? "s" : ""}`
          : "Synchro terminée",
      body: [
        `${report.indexed.length} indexées`,
        `${report.archived.length} archivées`,
        `${report.deferred} reportées`,
        `${counts.liveffn} requêtes`,
        report.errors[0]
          ? `${report.errors[0].step} ${report.errors[0].id} : ${report.errors[0].message}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 240),
      url: "/compte/admin",
      tag: "sync",
    });
    log(`alerte de synchro : ${sent} appareil${sent > 1 ? "s" : ""} (${recipients.length} admin)`);
  }
  if (report.errors.length > 0) process.exitCode = 1;
}
await issues.flush();
log(`terminé en ${((Date.now() - started) / 1000).toFixed(1)} s`);

/**
 * Jour de direct : un nageur suivi est en compétition aujourd'hui. Le workflow en fait un marqueur
 * (cache GitHub `direct-<jour>`) que le passage du direct lit sans toucher la base : les autres
 * jours, la base n'est pas réveillée toutes les 5 min. Fait avant les gardes, la requête est légère.
 */
async function markLiveDay() {
  const day = todayInParis();
  const live = await hasLiveFollowers(db, day);
  log(`direct : ${live ? `jour de compétition (${day})` : "aucun nageur suivi en compétition"}`);
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, `live_day=${live ? day : ""}\n`);
}

/**
 * Passage du direct : notifications des nageurs suivis dans les compétitions en cours, sans
 * attendre le passage horaire. Sans nageur suivi en compétition, aucune requête à LiveFFN.
 */
async function live() {
  if (!send) {
    log("direct ignoré : clés VAPID absentes");
    return;
  }
  // Le passage horaire est en cours : il envoie lui-même les notifications
  const running = await recentRun(db, new Date(Date.now() - LIVE_OVERLAP_MS));
  if (running && !running.finishedAt) {
    log(`direct ignoré : passage horaire en cours depuis ${running.startedAt.toISOString()}`);
    return;
  }
  const paused = pauseUntil(await lastFinishedRuns(db));
  if (paused) {
    log(`direct ignoré : pause après blocage de la source jusqu'à ${paused.toISOString()}`);
    return;
  }
  try {
    await notifyFollowers(deps, send, {
      liveOnly: true,
      maxRequests: Number(values["max-requests"] ?? LIVE_MAX_REQUESTS),
    });
  } catch (error) {
    log(`ERREUR direct : ${String(error)}`);
    process.exitCode = 1;
  }
  log(`requêtes : LiveFFN ${counts.liveffn}`);
}
