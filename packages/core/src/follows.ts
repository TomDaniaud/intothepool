/**
 * Suivi de nageurs par un compte : liste, ajout, retrait.
 * Un nageur suivi voit son historique Extranat rafraîchi par la synchro.
 */
import { and, asc, count, eq, gte, isNull, lt, or, sql } from "drizzle-orm";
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
  const [row] = await db.select({ n: count() }).from(follows).where(eq(follows.userId, userId));
  if ((row?.n ?? 0) >= MAX_FOLLOWS_PER_USER) throw new FollowLimitError();
  await db.insert(follows).values({ userId, swimmerIuf: iuf }).onConflictDoNothing();
}

export async function unfollowSwimmer(db: Database, userId: string, iuf: string): Promise<void> {
  await db.delete(follows).where(and(eq(follows.userId, userId), eq(follows.swimmerIuf, iuf)));
}

/** Nageurs suivis, avec leur prochaine compétition (aujourd'hui ou plus tard) */
export async function listFollowedSwimmers(db: Database, userId: string, today: string) {
  const rows = await db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
      clubName: structures.name,
    })
    .from(follows)
    .innerJoin(swimmers, eq(swimmers.iuf, follows.swimmerIuf))
    .leftJoin(structures, eq(structures.id, swimmers.structureId))
    .where(eq(follows.userId, userId))
    .orderBy(asc(swimmers.lastName), asc(swimmers.firstName));
  if (rows.length === 0) return [];

  const upcoming = await db
    .select({
      iuf: competitionSwimmers.swimmerIuf,
      id: competitions.id,
      name: competitions.name,
      location: competitions.location,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
    })
    .from(competitionSwimmers)
    .innerJoin(competitions, eq(competitions.id, competitionSwimmers.competitionId))
    .innerJoin(
      follows,
      and(eq(follows.swimmerIuf, competitionSwimmers.swimmerIuf), eq(follows.userId, userId)),
    )
    .where(gte(sql`coalesce(${competitions.endDate}, ${competitions.startDate})`, today))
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
