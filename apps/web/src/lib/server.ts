import "server-only";
import { createDb, type Database } from "@intothepool/core/db";
import { createFfnClient } from "@intothepool/ffn";

// Instances partagées par toutes les requêtes d'une même instance serveur
let db: Database | undefined;
let ffn: ReturnType<typeof createFfnClient> | undefined;

export function getDb(): Database {
  db ??= createDb();
  return db;
}

/** Client LiveFFN de l'app : une seule file d'attente, donc un rythme global maîtrisé */
export function getFfn() {
  ffn ??= createFfnClient(
    process.env.FFN_USER_AGENT ? { userAgent: process.env.FFN_USER_AGENT } : {},
  );
  return ffn;
}
