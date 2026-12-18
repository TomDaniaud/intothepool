/**
 * Classements nationaux Extranat : lus à la demande, gardés en base. Une saison terminée ne
 * bouge plus et n'est lue qu'une fois ; celle en cours est relue au plus une fois par semaine.
 */
import type {
  ExtranatClient,
  Ranking,
  RankingField,
  RankingQuery,
  RankingRow,
} from "@intothepool/ffn";
import { rankingSeasonBounds } from "@intothepool/studio";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { Database } from "./db/client";
import { rankings, swimmers } from "./db/schema";

export const RANKING_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
/** Résultats encore homologués quelque temps après la fin d'une saison */
const SETTLING_MS = 45 * 24 * 3600 * 1000;

export interface StoredRanking {
  query: RankingQuery;
  total: number;
  /** Les 100 premiers, sans les nageurs retirés du site */
  rows: RankingRow[];
  /** Tous les classés quand la page complète a été lue */
  field: RankingField | null;
  readAt: Date;
}

export interface RankingDeps {
  db: Database;
  extranat: Pick<ExtranatClient, "getRanking" | "getRankingField">;
}

/** Une lecture est-elle encore bonne ? Définitive si elle suit d'assez loin la fin de la saison */
export function isRankingFresh(season: number, readAt: Date, now = Date.now()): boolean {
  const end = Date.parse(`${rankingSeasonBounds(season).end}T23:59:59Z`);
  return readAt.getTime() > end + SETTLING_MS || now - readAt.getTime() < RANKING_MAX_AGE_MS;
}

const where = (q: RankingQuery) =>
  and(
    eq(rankings.season, q.season),
    eq(rankings.poolSize, String(q.poolSize) as "25" | "50"),
    eq(rankings.gender, q.gender),
    eq(rankings.distance, q.distance),
    eq(rankings.stroke, q.stroke),
    eq(rankings.age, q.age ?? 0),
  );

/**
 * Classement d'une épreuve. `full` : complète avec tous les classés (lecture lourde, une dizaine
 * de secondes la première fois). Si Extranat ne répond pas, la dernière version gardée est servie.
 */
export async function getRanking(
  { db, extranat }: RankingDeps,
  query: RankingQuery,
  options: { full?: boolean } = {},
): Promise<StoredRanking> {
  const [stored] = await db.select().from(rankings).where(where(query));
  let current: Ranking & { readAt: Date };
  if (stored && isRankingFresh(query.season, stored.readAt)) current = stored;
  else {
    try {
      const read = await extranat.getRanking(query);
      const readAt = new Date();
      current = { ...read, readAt };
      const values = { total: read.total, rows: read.rows, readAt };
      await db
        .insert(rankings)
        .values({ ...key(query), ...values })
        .onConflictDoUpdate({ target: keyColumns, set: values });
    } catch (error) {
      if (!stored) throw error;
      current = stored;
    }
  }

  let field = stored?.field ?? null;
  const fieldFresh =
    field && stored?.fieldReadAt && isRankingFresh(query.season, stored.fieldReadAt);
  if (options.full && query.age !== null && !fieldFresh && current.total > 0) {
    if (current.rows.length >= current.total) {
      // Les 100 premiers suffisent : tout le monde y est
      field = { iufs: current.rows.map((r) => r.iuf), times: current.rows.map((r) => r.timeCs) };
    } else {
      field = await extranat
        .getRankingField({ ...query, age: query.age })
        .catch(() => stored?.field ?? null);
    }
    if (field && field !== stored?.field)
      await db.update(rankings).set({ field, fieldReadAt: new Date() }).where(where(query));
  }
  return {
    query,
    total: current.total,
    rows: await withoutHidden(db, current.rows),
    field,
    readAt: current.readAt,
  };
}

/** Classements déjà en base pour des critères donnés, sans aucune lecture d'Extranat */
export async function listStoredRankings(
  db: Database,
  query: Pick<RankingQuery, "gender"> & { seasons: number[]; ages: number[] },
): Promise<StoredRanking[]> {
  if (query.seasons.length === 0 || query.ages.length === 0) return [];
  const stored = await db
    .select()
    .from(rankings)
    .where(
      and(
        eq(rankings.gender, query.gender),
        inArray(rankings.season, query.seasons),
        inArray(rankings.age, query.ages),
      ),
    );
  return stored.map((r) => ({
    query: {
      season: r.season,
      poolSize: Number(r.poolSize) as 25 | 50,
      gender: query.gender,
      distance: r.distance,
      stroke: r.stroke,
      age: r.age || null,
    },
    total: r.total,
    rows: r.rows,
    field: r.field,
    readAt: r.readAt,
  }));
}

/** Nageurs retirés du site à leur demande : absents des classements affichés */
async function withoutHidden(db: Database, rows: RankingRow[]): Promise<RankingRow[]> {
  if (rows.length === 0) return rows;
  const hidden = await db
    .select({ iuf: swimmers.iuf })
    .from(swimmers)
    .where(
      and(
        isNotNull(swimmers.hiddenAt),
        inArray(
          swimmers.iuf,
          rows.map((r) => r.iuf),
        ),
      ),
    );
  if (hidden.length === 0) return rows;
  const set = new Set(hidden.map((h) => h.iuf));
  return rows.filter((r) => !set.has(r.iuf));
}

const keyColumns = [
  rankings.season,
  rankings.poolSize,
  rankings.gender,
  rankings.distance,
  rankings.stroke,
  rankings.age,
];

const key = (q: RankingQuery) => ({
  season: q.season,
  poolSize: String(q.poolSize) as "25" | "50",
  gender: q.gender,
  distance: q.distance,
  stroke: q.stroke,
  age: q.age ?? 0,
});
