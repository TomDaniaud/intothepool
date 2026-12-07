/**
 * Lecture du journal des lectures FFN ratées (table ffn_issues), pour l'analyse quotidienne.
 *
 *   pnpm --filter @intothepool/core issues              entrées vues dans les dernières 24 h
 *   pnpm --filter @intothepool/core issues --hours 72   autre fenêtre
 *   pnpm --filter @intothepool/core issues --all        y compris les types courants (introuvable, fermée)
 *
 * En production : workflow « Journal FFN » (Actions), qui lit la base de production.
 * Variable : DATABASE_URL.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { desc, gte } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { ffnIssues } from "../src/db/schema";
import { FFN_ISSUE_KINDS, type FfnIssueKind } from "../src/ffn-issues";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { values } = parseArgs({
  options: { hours: { type: "string" }, all: { type: "boolean" } },
});
const hours = Number(values.hours ?? 24);
const since = new Date(Date.now() - hours * 3_600_000);
const info = (kind: string) =>
  FFN_ISSUE_KINDS[kind as FfnIssueKind] ?? { label: kind, expected: false };

const rows = await createDb()
  .select()
  .from(ffnIssues)
  .where(gte(ffnIssues.lastSeenAt, since))
  .orderBy(desc(ffnIssues.lastSeenAt));

console.log(`Journal FFN : ${rows.length} entrées vues depuis ${since.toISOString()} (${hours} h)`);

// Synthèse par type, les anomalies d'abord
const byKind = new Map<string, { entries: number; count: number; fresh: number }>();
for (const r of rows) {
  const k = byKind.get(r.kind) ?? { entries: 0, count: 0, fresh: 0 };
  k.entries++;
  k.count += r.count;
  if (r.firstSeenAt >= since) k.fresh++;
  byKind.set(r.kind, k);
}
const kinds = [...byKind].sort(
  ([a], [b]) => Number(info(a).expected) - Number(info(b).expected) || a.localeCompare(b),
);
for (const [kind, k] of kinds) {
  console.log(
    `  ${kind.padEnd(19)} ${String(k.entries).padStart(4)} ressources, ${String(k.fresh).padStart(4)} nouvelles, ${k.count} occurrences au total${info(kind).expected ? " (souvent normal)" : ""}`,
  );
}

// Détail, sans les types courants sauf --all
const shown = rows.filter((r) => values.all || !info(r.kind).expected);
console.log(`\nDétail (${shown.length}${values.all ? "" : ", sans les types courants"}) :`);
for (const r of shown) {
  console.log(
    [
      `- [${r.kind}] ${r.source}${r.operation ? ` ${r.operation}` : ""}${r.status ? ` ${r.status}` : ""} · ${r.context} · ×${r.count}`,
      `  dernière ${r.lastSeenAt.toISOString()} · première ${r.firstSeenAt.toISOString()}`,
      `  ${r.message}`,
      `  ${r.resource}`,
      r.details ? `  ${JSON.stringify(r.details)}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  );
}
