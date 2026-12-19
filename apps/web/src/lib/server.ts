import "server-only";
import {
  consumeRateLimit,
  createFfnIssueRecorder,
  type FfnIssue,
  issueFromError,
  type RateLimitRule,
} from "@intothepool/core";
import { createDb, type Database } from "@intothepool/core/db";
import { createFfnClient, PLAFOND_MESSAGE } from "@intothepool/ffn";
import { after } from "next/server";

// Instances partagées par toutes les requêtes d'une même instance serveur
let db: Database | undefined;
let ffn: ReturnType<typeof createFfnClient> | undefined;
let issues: ReturnType<typeof createFfnIssueRecorder> | undefined;

export function getDb(): Database {
  db ??= createDb();
  return db;
}

/**
 * Note une lecture FFN ratée dans le journal de l'administration. L'écriture en base a lieu
 * après la réponse (`after`), regroupée avec les autres échecs de l'instance : jamais bloquante.
 */
export function recordFfnIssue(issue: FfnIssue) {
  issues ??= createFfnIssueRecorder(getDb(), "web");
  issues.record(issue);
  const recorder = issues;
  try {
    after(() => recorder.flush());
  } catch {
    // Hors d'une requête (ou dans un cache) : écriture immédiate, sans attendre
    void recorder.flush();
  }
}

/**
 * Plafond des lectures LiveFFN et Extranat du site, toutes instances confondues. La file
 * d'attente du client ne règle le rythme que par instance serveur : la nuit du 16 au 17/12,
 * un robot qui parcourait toutes les fiches nageur (~20 lectures LiveFFN par minute pendant
 * des heures) a fait bloquer le site par LiveFFN pendant 3 h. Au-delà du plafond, les pages
 * se rabattent sur la base (séries et engagements gardés au fil des lectures).
 */
const READ_CAP: RateLimitRule[] = [
  { name: "ffn-site-min", limit: 30, windowSeconds: 60 },
  { name: "ffn-site-hour", limit: 400, windowSeconds: 3_600 },
];

async function acquireRead(): Promise<boolean> {
  try {
    return (await consumeRateLimit(getDb(), "site", READ_CAP)).allowed;
  } catch {
    // Base indisponible : le plafond ne doit pas empêcher de lire la source
    return true;
  }
}

/** Client LiveFFN de l'app : une file d'attente par instance, un plafond global en base */
export function getFfn() {
  ffn ??= createFfnClient({
    ...(process.env.FFN_USER_AGENT ? { userAgent: process.env.FFN_USER_AGENT } : {}),
    acquire: acquireRead,
    // Toute lecture ratée (résultats, séries, inscrits, Extranat…) est journalisée
    onError: (event) => recordFfnIssue(issueFromError(event)),
  });
  return ffn;
}

/**
 * Part du plafond laissée au studio : une page y demande jusqu'à une trentaine de classements. Le
 * reste est gardé aux résultats en direct.
 */
const STUDIO_CAP: RateLimitRule[] = [
  { name: "ffn-studio-min", limit: 12, windowSeconds: 60 },
  { name: "ffn-studio-hour", limit: 160, windowSeconds: 3_600 },
];
let studioFfn: ReturnType<typeof createFfnClient> | undefined;

/** Client du studio : sa file à part (pages lourdes) et sa part du plafond commun */
export function getStudioFfn() {
  studioFfn ??= createFfnClient({
    ...(process.env.FFN_USER_AGENT ? { userAgent: process.env.FFN_USER_AGENT } : {}),
    acquire: async () => {
      // Règle par règle : une demande refusée à la minute ne doit pas entamer le quota de l'heure
      for (const rule of STUDIO_CAP) {
        const share = await consumeRateLimit(getDb(), "site", [rule]).catch(() => null);
        if (share?.allowed === false) return false;
      }
      return acquireRead();
    },
    // Le studio attend son tour quand sa part est épuisée : rien d'anormal à journaliser
    onError: (event) => {
      const issue = issueFromError(event);
      if (issue.message !== PLAFOND_MESSAGE) recordFfnIssue(issue);
    },
  });
  return studioFfn;
}
