/**
 * Écritures en base utilisées par la synchronisation. Toutes idempotentes (upserts).
 */
import type { CompetitionSummary, StructureRef } from "@intothepool/ffn";
import { sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { competitions, structures, swimmers } from "../db/schema";
import { buildSwimmerSearchName } from "../search";

/** Découpe les insertions volumineuses (limite de paramètres de Postgres) */
export async function inChunks<T>(
  rows: T[],
  size: number,
  write: (chunk: T[]) => Promise<unknown>,
) {
  for (let i = 0; i < rows.length; i += size) await write(rows.slice(i, i + size));
}

function dedupe<T>(rows: T[], key: (row: T) => string): T[] {
  return [...new Map(rows.map((r) => [key(r), r])).values()];
}

export interface StructureRow {
  id: string;
  name: string;
  foreign: boolean;
  ffnCode?: string | null;
  region?: string | null;
}

export function structureRow(ref: StructureRef): StructureRow {
  return { id: ref.id, name: ref.name, foreign: ref.foreign };
}

export async function upsertStructures(db: Database, rows: StructureRow[]) {
  const unique = dedupe(
    rows.filter((r) => r.name !== ""),
    (r) => r.id,
  );
  await inChunks(unique, 500, (chunk) =>
    db
      .insert(structures)
      .values(
        chunk.map((r) => ({
          id: r.id,
          name: r.name,
          kind: r.foreign ? ("foreign" as const) : ("club" as const),
          ffnCode: r.ffnCode ?? null,
          region: r.region ?? null,
        })),
      )
      .onConflictDoUpdate({
        target: structures.id,
        set: {
          name: sql`excluded.name`,
          ffnCode: sql`coalesce(excluded.ffn_code, ${structures.ffnCode})`,
          region: sql`coalesce(excluded.region, ${structures.region})`,
          updatedAt: sql`now()`,
        },
      }),
  );
}

export interface SwimmerRow {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
  gender?: "F" | "M" | null;
  structureId: string | null;
}

export async function upsertSwimmers(db: Database, rows: SwimmerRow[]) {
  const unique = dedupe(rows, (r) => r.iuf);
  await inChunks(unique, 500, (chunk) =>
    db
      .insert(swimmers)
      .values(
        chunk.map((r) => ({
          iuf: r.iuf,
          lastName: r.lastName,
          firstName: r.firstName,
          birthYear: r.birthYear,
          gender: r.gender ?? null,
          structureId: r.structureId,
          searchName: buildSwimmerSearchName(r.lastName, r.firstName),
        })),
      )
      .onConflictDoUpdate({
        target: swimmers.iuf,
        set: {
          lastName: sql`excluded.last_name`,
          firstName: sql`excluded.first_name`,
          searchName: sql`excluded.search_name`,
          birthYear: sql`coalesce(excluded.birth_year, ${swimmers.birthYear})`,
          gender: sql`coalesce(excluded.gender, ${swimmers.gender})`,
          structureId: sql`coalesce(excluded.structure_id, ${swimmers.structureId})`,
          updatedAt: sql`now()`,
        },
      }),
  );
}

/** Enregistre les compétitions vues sur LiveFFN ; une compétition figée le reste */
export async function upsertCompetitions(db: Database, list: CompetitionSummary[]) {
  const unique = dedupe(list, (c) => c.id);
  await inChunks(unique, 200, (chunk) =>
    db
      .insert(competitions)
      .values(
        chunk.map((c) => ({
          id: c.id,
          name: c.name,
          location: c.location,
          level: c.level,
          poolSize: c.poolSize,
          startDate: c.startDate,
          endDate: c.endDate,
          imageUrl: c.imageUrl,
          listedSwimmers: c.swimmerCount,
          status: "active" as const,
        })),
      )
      .onConflictDoUpdate({
        target: competitions.id,
        set: {
          name: sql`excluded.name`,
          location: sql`excluded.location`,
          level: sql`excluded.level`,
          poolSize: sql`excluded.pool_size`,
          startDate: sql`excluded.start_date`,
          endDate: sql`excluded.end_date`,
          imageUrl: sql`excluded.image_url`,
          // Liste « récemment terminé » sans compteur : on garde le dernier connu
          listedSwimmers: sql`coalesce(excluded.listed_swimmers, ${competitions.listedSwimmers})`,
          status: sql`case when ${competitions.status} = 'frozen' then 'frozen'::competition_status else 'active'::competition_status end`,
          updatedAt: sql`now()`,
        },
      }),
  );
}
