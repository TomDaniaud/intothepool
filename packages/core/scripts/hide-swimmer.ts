/**
 * Retrait d'un nageur à sa demande (voir la page /confidentialite).
 *
 *   pnpm --filter @intothepool/core hide-swimmer 1234567          retire le nageur
 *   pnpm --filter @intothepool/core hide-swimmer 1234567 --undo   annule le retrait
 *
 * Variable : DATABASE_URL (la base visée : dev par défaut via .env, production à la main).
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createDb } from "../src/db/client";
import { hideSwimmer, unhideSwimmer } from "../src/removal";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { values, positionals } = parseArgs({
  options: { undo: { type: "boolean" } },
  allowPositionals: true,
});
const iuf = positionals[0];
if (!iuf || !/^-?\d+$/.test(iuf)) {
  console.error("Usage : hide-swimmer <iuf> [--undo]");
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante");
  process.exit(2);
}
const db = createDb(url);
const done = values.undo ? await unhideSwimmer(db, iuf) : await hideSwimmer(db, iuf);
if (!done) {
  console.error(`IUF ${iuf} inconnu`);
  process.exit(1);
}
console.log(values.undo ? `Retrait annulé pour ${iuf}` : `Nageur ${iuf} retiré`);
