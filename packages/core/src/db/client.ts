import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type Database = ReturnType<typeof createDb>;

/** Crée un client Drizzle sur Neon (HTTP, adapté au serverless) */
export function createDb(databaseUrl: string = process.env.DATABASE_URL ?? "") {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL manquant : impossible de se connecter à la base.");
  }
  return drizzle(neon(databaseUrl), { schema });
}
