/**
 * Classements nationaux Extranat : lus à la demande, gardés en base. Une saison terminée ne
 * bouge plus et n'est lue qu'une fois ; celle en cours est relue au plus une fois par semaine.
 */
import type {
  ClubRanking,
  ClubRankingQuery,
  ExtranatClient,
  Ranking,
  RankingField,
  RankingQuery,
  RankingRow,
} from "@intothepool/ffn";
import { rankingSeasonBounds } from "@intothepool/studio";
import { and, eq, gt, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import { clubRankings, rankings, swimmers } from "./db/schema";

export const RANKING_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
/** Résultats encore homologués quelque temps après la fin d'une saison */
const SETTLING_MS = 45 * 24 * 3600 * 1000;

export interface StoredRanking {
  query: RankingQuery;
  total: number;
  /** Les 100 premiers, sans les nageurs retirés du site */
  rows: RankingRow[];
  /** Temps connus, nageurs retirés compris : sans eux, les rangs seraient décalés */
  times: number[];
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
    eq(rankings.area, q.area ?? 0),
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
  const [row] = await db.select().from(rankings).where(where(query));
  let stored = row;
  let current: Ranking & { readAt: Date };
  if (stored && isRankingFresh(query.season, stored.readAt)) current = stored;
  else {
    try {
      const read = await extranat.getRanking(query);
      const readAt = new Date();
      current = { ...read, readAt };
      // La liste complète d'une lecture plus ancienne contredirait les nouveaux temps
      const values = {
        total: read.total,
        rows: read.rows,
        readAt,
        field: null,
        fieldReadAt: null,
      };
      await db
        .insert(rankings)
        .values({ ...key(query), ...values })
        .onConflictDoUpdate({ target: keyColumns, set: values });
      stored = undefined;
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
    times: field?.times ?? current.rows.map((r) => r.timeCs),
    field,
    readAt: current.readAt,
  };
}

/** Durée de garde d'un classement de région, de département ou de club, relu à la demande ensuite */
const LOCAL_RANKING_KEEP_MS = 60 * 24 * 3600 * 1000;

/**
 * Retire les classements locaux anciens : régions, départements et clubs multiplient les combinaisons,
 * la base gratuite est petite. Les classements nationaux, eux, servent à tous et restent.
 */
export async function purgeLocalRankings(db: Database, now: Date = new Date()): Promise<void> {
  const before = new Date(now.getTime() - LOCAL_RANKING_KEEP_MS);
  await db.delete(rankings).where(and(gt(rankings.area, 0), lt(rankings.readAt, before)));
  await db.delete(clubRankings).where(lt(clubRankings.readAt, before));
}

/** Nageurs classés d'un club, gardés et relus comme les classements nationaux */
export async function getClubRanking(
  { db, extranat }: { db: Database; extranat: Pick<ExtranatClient, "getClubRanking"> },
  query: ClubRankingQuery,
): Promise<ClubRanking> {
  const id = {
    clubId: query.clubId,
    season: query.season,
    poolSize: String(query.poolSize) as "25" | "50",
    gender: query.gender,
  };
  const [stored] = await db
    .select()
    .from(clubRankings)
    .where(
      and(
        eq(clubRankings.clubId, id.clubId),
        eq(clubRankings.season, id.season),
        eq(clubRankings.poolSize, id.poolSize),
        eq(clubRankings.gender, id.gender),
      ),
    );
  let content = stored?.content;
  if (!stored || !isRankingFresh(query.season, stored.readAt)) {
    try {
      content = await extranat.getClubRanking(query);
      const values = { content, readAt: new Date() };
      await db
        .insert(clubRankings)
        .values({ ...id, ...values })
        .onConflictDoUpdate({
          target: [
            clubRankings.clubId,
            clubRankings.season,
            clubRankings.poolSize,
            clubRankings.gender,
          ],
          set: values,
        });
    } catch (error) {
      if (!content) throw error;
    }
  }
  const { rows, ...place } = content as ClubRanking;
  return { ...place, rows: await withoutHidden(db, rows) };
}

export interface StoredRankingTimes {
  query: RankingQuery;
  total: number;
  /** Temps connus, du plus rapide au plus lent : tous, ou les 100 premiers */
  times: number[];
  readAt: Date;
}

/**
 * Temps des classements nationaux déjà en base, sans lecture d'Extranat ni chargement des nageurs : sert aux
 * tableaux qui couvrent toutes les épreuves d'un nageur.
 */
export async function listStoredRankingTimes(
  db: Database,
  query: { gender: "F" | "M"; seasons: number[]; ages: number[] },
): Promise<StoredRankingTimes[]> {
  if (query.seasons.length === 0 || query.ages.length === 0) return [];
  const stored = await db
    .select({
      season: rankings.season,
      poolSize: rankings.poolSize,
      distance: rankings.distance,
      stroke: rankings.stroke,
      age: rankings.age,
      total: rankings.total,
      times: sql<
        number[]
      >`coalesce(${rankings.field}->'times', jsonb_path_query_array(${rankings.rows}, '$[*].timeCs'))`,
      readAt: rankings.readAt,
    })
    .from(rankings)
    .where(
      and(
        eq(rankings.gender, query.gender),
        inArray(rankings.season, query.seasons),
        inArray(rankings.age, query.ages),
        eq(rankings.area, 0),
      ),
    );
  return stored.map(({ total, times, readAt, ...r }) => ({
    query: {
      season: r.season,
      poolSize: Number(r.poolSize) as 25 | 50,
      gender: query.gender,
      distance: r.distance,
      stroke: r.stroke,
      age: r.age || null,
    },
    total,
    times,
    readAt,
  }));
}

/** Nageurs retirés du site à leur demande : absents des classements affichés */
async function withoutHidden<T extends { iuf: string }>(db: Database, rows: T[]): Promise<T[]> {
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
  rankings.area,
];

const key = (q: RankingQuery) => ({
  season: q.season,
  poolSize: String(q.poolSize) as "25" | "50",
  gender: q.gender,
  distance: q.distance,
  stroke: q.stroke,
  age: q.age ?? 0,
  area: q.area ?? 0,
});

export interface Rival {
  iuf: string;
  name: { lastName: string; firstName: string };
  clubName: string | null;
  /** Épreuves où les deux nageurs sont à moins de 3 % l'un de l'autre */
  close: number;
  /** Parmi elles, celles où ce nageur est devant */
  ahead: number;
}

/** Écart (part du temps) au-delà duquel deux nageurs ne se disputent plus une épreuve */
const RIVAL_GAP = 0.03;

/**
 * Nageurs les plus proches d'un autre sur le plus d'épreuves, d'après les classements déjà en base.
 * Le tri se fait en base : les listes complètes pèsent trop lourd pour être rapatriées.
 */
export async function findRivals(
  db: Database,
  iuf: string,
  bests: Array<{ ranking: RankingQuery; timeCs: number }>,
  limit = 6,
): Promise<Rival[]> {
  if (bests.length === 0) return [];
  const mine = sql.join(
    bests.map(
      ({ ranking: q, timeCs }) =>
        sql`(${q.season}::int, ${String(q.poolSize)}::text, ${q.gender}::text, ${q.distance}::int, ${q.stroke}::text, ${q.age ?? 0}::int, ${timeCs}::int)`,
    ),
    sql`, `,
  );
  const { rows } = await db.execute<{
    iuf: string;
    last_name: string;
    first_name: string;
    club_name: string | null;
    close: number;
    ahead: number;
  }>(sql`
    with mine(season, pool, gender, distance, stroke, age, time) as (values ${mine}),
    near as (
      select x.iuf, count(*)::int as close, (count(*) filter (where x.time < mine.time))::int as ahead,
        sum(1 - abs(x.time - mine.time) / (mine.time * ${RIVAL_GAP}::float)) as score
      from mine
      join rankings r on r.season = mine.season and r.pool_size::text = mine.pool
        and r.gender::text = mine.gender and r.distance = mine.distance
        and r.stroke::text = mine.stroke and r.age = mine.age and r.area = 0
      cross join lateral (
        select f.iuf, f.time::int as time
        from rows from (
          jsonb_array_elements_text(r.field->'iufs'), jsonb_array_elements_text(r.field->'times')
        ) as f(iuf, time)
        where r.field is not null
        union all
        select e->>'iuf', (e->>'timeCs')::int from jsonb_array_elements(r.rows) e
        where r.field is null
      ) x
      where x.iuf <> ${iuf} and abs(x.time - mine.time) < mine.time * ${RIVAL_GAP}::float
      group by x.iuf
    )
    select near.iuf, s.last_name, s.first_name, st.name as club_name, near.close, near.ahead
    from near
    join swimmers s on s.iuf = near.iuf and s.hidden_at is null
    left join structures st on st.id = s.structure_id
    order by near.score desc
    limit ${limit}`);
  return rows.map((r) => ({
    iuf: r.iuf,
    name: { lastName: r.last_name, firstName: r.first_name },
    clubName: r.club_name,
    close: r.close,
    ahead: r.ahead,
  }));
}
