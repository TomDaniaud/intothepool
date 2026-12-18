/**
 * Historique Extranat d'un nageur : lu à la demande, gardé en base, rafraîchi au plus
 * une fois par période (une semaine par défaut). Deux requêtes par nageur (bassins 25 et 50 m).
 */
import type { ExtranatClient, Performance } from "@intothepool/ffn";
import { asc, eq, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import { performances, swimmerHistorySync, swimmers } from "./db/schema";
import { buildSwimmerSearchName } from "./search";
import { inChunks } from "./sync/store";

export const HISTORY_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export interface HistoryDeps {
  db: Database;
  extranat: ExtranatClient;
}

export type StoredPerformance = typeof performances.$inferSelect;

export interface SwimmerHistory {
  syncedAt: Date;
  /** true si l'historique vient d'être relu sur Extranat */
  refreshed: boolean;
  performances: StoredPerformance[];
}

/** Lecture d'Extranat refusée par `allowRead`, sans historique gardé à servir à la place */
export class HistoryLimitError extends Error {}

export async function getSwimmerHistory(
  { db, extranat }: HistoryDeps,
  iuf: string,
  options: {
    maxAgeMs?: number;
    force?: boolean;
    /** Relit un historique gardé avant la prise en charge des temps de passage (une seule fois) */
    withSplits?: boolean;
    /** Demandée avant toute lecture d'Extranat, jamais pour un historique déjà en base */
    allowRead?: () => Promise<boolean>;
  } = {},
): Promise<SwimmerHistory> {
  const maxAgeMs = options.maxAgeMs ?? HISTORY_MAX_AGE_MS;
  const [sync] = await db
    .select()
    .from(swimmerHistorySync)
    .where(eq(swimmerHistorySync.swimmerIuf, iuf));
  const fresh = sync && Date.now() - sync.syncedAt.getTime() < maxAgeMs;
  if (fresh && !options.force) {
    const stored = await readPerformances(db, iuf);
    const kept = { syncedAt: sync.syncedAt, refreshed: false, performances: stored };
    if (!options.withSplits || !stored.some((p) => p.splits === null)) return kept;
    // Passages manquants : relecture ; en cas d'échec, l'historique gardé suffit
    const { allowRead } = options;
    return getSwimmerHistory(
      { db, extranat },
      iuf,
      allowRead ? { force: true, allowRead } : { force: true },
    ).catch(() => kept);
  }

  if (options.allowRead && !(await options.allowRead())) {
    if (!sync) throw new HistoryLimitError("Limite de lectures atteinte");
    return {
      syncedAt: sync.syncedAt,
      refreshed: false,
      performances: await readPerformances(db, iuf),
    };
  }

  // Bassins lus l'un après l'autre : la file d'attente de la librairie espace déjà les requêtes
  const pool50 = await extranat.getPerformances(iuf, 50);
  const pool25 = await extranat.getPerformances(iuf, 25);
  const identity = pool50.swimmer;

  await db
    .insert(swimmers)
    .values({
      iuf,
      lastName: identity.lastName,
      firstName: identity.firstName,
      birthYear: identity.birthYear,
      gender: identity.gender === "X" ? null : identity.gender,
      searchName: buildSwimmerSearchName(identity.lastName, identity.firstName),
    })
    .onConflictDoUpdate({
      target: swimmers.iuf,
      set: {
        birthYear: sql`coalesce(excluded.birth_year, ${swimmers.birthYear})`,
        gender: sql`coalesce(excluded.gender, ${swimmers.gender})`,
      },
    });

  const rows = dedupe([...pool50.performances, ...pool25.performances]).map((p) => toRow(iuf, p));
  await db.delete(performances).where(eq(performances.swimmerIuf, iuf));
  await inChunks(rows, 500, (chunk) => db.insert(performances).values(chunk).onConflictDoNothing());

  const syncedAt = new Date();
  await db
    .insert(swimmerHistorySync)
    .values({ swimmerIuf: iuf, syncedAt, performanceCount: rows.length })
    .onConflictDoUpdate({
      target: swimmerHistorySync.swimmerIuf,
      set: { syncedAt, performanceCount: rows.length },
    });

  return { syncedAt, refreshed: true, performances: await readPerformances(db, iuf) };
}

function readPerformances(db: Database, iuf: string) {
  return db
    .select()
    .from(performances)
    .where(eq(performances.swimmerIuf, iuf))
    .orderBy(asc(performances.performedOn));
}

function toRow(iuf: string, p: Performance): typeof performances.$inferInsert {
  return {
    swimmerIuf: iuf,
    distance: p.race.distance,
    stroke: p.race.stroke,
    poolSize: String(p.poolSize) as "25" | "50",
    timeCs: p.timeCs,
    performedOn: p.date,
    age: p.age,
    points: p.points,
    city: p.city,
    country: p.country,
    level: p.level,
    extranatCompetitionId: p.competitionId,
    extranatEventId: p.eventId,
    clubName: p.clubName,
    splits: p.splits,
  };
}

function dedupe(list: Performance[]): Performance[] {
  const key = (p: Performance) =>
    [p.race.distance, p.race.stroke, p.poolSize, p.date, p.timeCs, p.competitionId].join("|");
  return [...new Map(list.map((p) => [key(p), p])).values()];
}
