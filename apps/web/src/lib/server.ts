import "server-only";
import { createFfnIssueRecorder, type FfnIssue, issueFromError } from "@intothepool/core";
import { createDb, type Database } from "@intothepool/core/db";
import { createFfnClient } from "@intothepool/ffn";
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

/** Client LiveFFN de l'app : une seule file d'attente, donc un rythme global maîtrisé */
export function getFfn() {
  ffn ??= createFfnClient({
    ...(process.env.FFN_USER_AGENT ? { userAgent: process.env.FFN_USER_AGENT } : {}),
    // Toute lecture ratée (résultats, séries, inscrits, Extranat…) est journalisée
    onError: (event) => recordFfnIssue(issueFromError(event)),
  });
  return ffn;
}
