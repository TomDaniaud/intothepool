/**
 * Garantit que packages/ffn reste indépendant du reste du projet :
 * - aucune dépendance vers un paquet du workspace ;
 * - aucun import qui sort du dossier packages/ffn.
 * Condition pour pouvoir l'extraire et le publier tel quel.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = join(root, "packages/ffn");
const errors = [];

const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
for (const field of [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
]) {
  for (const [name, version] of Object.entries(pkg[field] ?? {})) {
    if (name.startsWith("@intothepool/") || String(version).startsWith("workspace:")) {
      errors.push(`package.json (${field}) : dépendance interdite "${name}"`);
    }
  }
}

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (/\.(c|m)?[jt]sx?$/.test(entry)) yield full;
  }
}

const importPattern =
  /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

for (const file of walk(pkgDir)) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(importPattern)) {
    const spec = match[1] ?? match[2];
    const where = relative(root, file);
    if (spec.startsWith("@intothepool/")) {
      errors.push(`${where} : import interdit "${spec}"`);
    } else if (spec.startsWith(".")) {
      const target = resolve(dirname(file), spec);
      if (!target.startsWith(pkgDir)) {
        errors.push(`${where} : import hors du paquet "${spec}"`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error(
    `✗ packages/ffn n'est plus indépendant :\n${errors.map((e) => `  - ${e}`).join("\n")}`,
  );
  process.exit(1);
}
console.log("✓ packages/ffn est indépendant du reste du projet");
