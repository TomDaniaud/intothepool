import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "drizzle-kit";

// Le .env est à la racine du monorepo ; en CI/Vercel les variables sont déjà dans l'environnement.
// drizzle-kit charge ce fichier en CommonJS (pas d'import.meta) et s'exécute depuis packages/core.
const rootEnv = resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    // Les migrations passent par la connexion directe (non poolée), recommandée par Neon pour le DDL.
    url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "",
  },
  strict: true,
});
