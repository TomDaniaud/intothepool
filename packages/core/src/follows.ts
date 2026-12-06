/**
 * Suivi de nageurs par un compte : liste, ajout, retrait.
 * Un nageur suivi voit son historique Extranat rafraîchi par la synchro.
 */
import { and, asc, count, eq, gte, inArray, isNull, lt, max, or, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import {
  competitionSwimmers,
  competitions,
  follows,
  structures,
  swimmerHistorySync,
  swimmers,
} from "./db/schema";

/** Évite qu'un compte ne transforme le suivi en aspiration d'annuaire */
export const MAX_FOLLOWS_PER_USER = 30;

export class FollowLimitError extends Error {
  constructor() {
    super(
      `Vous suivez déjà ${MAX_FOLLOWS_PER_USER} nageurs : retirez-en un pour en ajouter un autre.`,
    );
    this.name = "FollowLimitError";
  }
}

export async function isFollowing(db: Database, userId: string, iuf: string): Promise<boolean> {
  const [row] = await db
    .select({ iuf: follows.swimmerIuf })
    .from(follows)
    .where(and(eq(follows.userId, userId), eq(follows.swimmerIuf, iuf)));
  return Boolean(row);
}

export async function followSwimmer(db: Database, userId: string, iuf: string): Promise<void> {
  if (await isFollowing(db, userId, iuf)) return;
  const [row] = await db
    .select({ n: count(), last: max(follows.position) })
    .from(follows)
    .where(eq(follows.userId, userId));
  if ((row?.n ?? 0) >= MAX_FOLLOWS_PER_USER) throw new FollowLimitError();
  // Un nouveau suivi arrive en fin de liste
  const position = row?.n ? (row.last ?? 0) + 1 : 0;
  await db.insert(follows).values({ userId, swimmerIuf: iuf, position }).onConflictDoNothing();
}

/** Coupe ou réactive les notifications d'un nageur suivi (le suivi reste) */
export async function setFollowMuted(
  db: Database,
  userId: string,
  iuf: string,
  muted: boolean,
): Promise<boolean> {
  const rows = await db
    .update(follows)
    .set({ muted })
    .where(and(eq(follows.userId, userId), eq(follows.swimmerIuf, iuf)))
    .returning({ iuf: follows.swimmerIuf });
  return rows.length > 0;
}

/**
 * Ordre des nageurs suivis, tel que choisi dans Mes nageurs : `iufs` dans l'ordre voulu.
 * Les nageurs suivis absents de la liste passent après, dans leur ordre actuel.
 */
export async function setFollowOrder(db: Database, userId: string, iufs: string[]) {
  const current = await db
    .select({ iuf: follows.swimmerIuf })
    .from(follows)
    .where(eq(follows.userId, userId))
    .orderBy(asc(follows.position), asc(follows.createdAt));
  const known = new Set(current.map((r) => r.iuf));
  const wanted = [...new Set(iufs)].filter((i) => known.has(i));
  const order = [...wanted, ...current.map((r) => r.iuf).filter((i) => !wanted.includes(i))];
  if (order.length === 0) return;
  // Une seule requête : position = rang dans la liste
  const cases = sql.join(
    order.map((iuf, i) => sql`when ${iuf} then ${i}::int`),
    sql` `,
  );
  await db
    .update(follows)
    .set({ position: sql`case ${follows.swimmerIuf} ${cases} end` })
    .where(and(eq(follows.userId, userId), inArray(follows.swimmerIuf, order)));
}

export async function unfollowSwimmer(db: Database, userId: string, iuf: string): Promise<void> {
  await db.delete(follows).where(and(eq(follows.userId, userId), eq(follows.swimmerIuf, iuf)));
}

/**
 * Nageurs suivis dans l'ordre choisi (puis alphabétique), avec leur prochaine compétition
 * (aujourd'hui ou plus tard). `limit` : les premiers seulement (page d'accueil).
 */
export async function listFollowedSwimmers(
  db: Database,
  userId: string,
  today: string,
  limit?: number,
) {
  const rows = await db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
      gender: swimmers.gender,
      clubName: structures.name,
      muted: follows.muted,
    })
    .from(follows)
    .innerJoin(swimmers, eq(swimmers.iuf, follows.swimmerIuf))
    .leftJoin(structures, eq(structures.id, swimmers.structureId))
    .where(eq(follows.userId, userId))
    .orderBy(asc(follows.position), asc(swimmers.lastName), asc(swimmers.firstName))
    .limit(limit ?? MAX_FOLLOWS_PER_USER);
  if (rows.length === 0) return [];

  const upcoming = await db
    .select({
      iuf: competitionSwimmers.swimmerIuf,
      id: competitions.id,
      name: competitions.name,
      location: competitions.location,
      poolSize: competitions.poolSize,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
    })
    .from(competitionSwimmers)
    .innerJoin(competitions, eq(competitions.id, competitionSwimmers.competitionId))
    .innerJoin(
      follows,
      and(eq(follows.swimmerIuf, competitionSwimmers.swimmerIuf), eq(follows.userId, userId)),
    )
    .where(
      and(
        inArray(
          competitionSwimmers.swimmerIuf,
          rows.map((r) => r.iuf),
        ),
        gte(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, today),
      ),
    )
    .orderBy(asc(competitions.startDate));

  return rows.map((r) => ({
    ...r,
    nextCompetition: upcoming.find((u) => u.iuf === r.iuf) ?? null,
  }));
}

/** Nombre de comptes qui suivent un nageur */
export async function countFollowers(db: Database, iuf: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(follows)
    .where(eq(follows.swimmerIuf, iuf));
  return row?.n ?? 0;
}

/** IUF suivis par au moins un compte (pour la synchro de leur historique) */
export async function listAllFollowedIufs(db: Database): Promise<string[]> {
  const rows = await db.selectDistinct({ iuf: follows.swimmerIuf }).from(follows);
  return rows.map((r) => r.iuf);
}

/** Nageurs suivis dont l'historique Extranat manque ou date d'avant `olderThan` (les plus anciens d'abord) */
export async function listFollowedNeedingHistory(
  db: Database,
  olderThan: Date,
  limit: number,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ iuf: follows.swimmerIuf, syncedAt: swimmerHistorySync.syncedAt })
    .from(follows)
    .leftJoin(swimmerHistorySync, eq(swimmerHistorySync.swimmerIuf, follows.swimmerIuf))
    .where(or(isNull(swimmerHistorySync.syncedAt), lt(swimmerHistorySync.syncedAt, olderThan)))
    .orderBy(sql`${swimmerHistorySync.syncedAt} asc nulls first`)
    .limit(limit);
  return rows.map((r) => r.iuf);
}
