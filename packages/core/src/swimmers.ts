/**
 * Lecture des nageurs : recherche, fiche, compétitions et résultats.
 * Consultation ouverte (niveau d'accès public).
 */
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "./db/client";
import {
  competitionSwimmers,
  competitions,
  events,
  relayLegs,
  relayTeams,
  results,
  splits,
  structures,
  swimmers,
} from "./db/schema";
import { containsEvery, normalizeSearchText, searchScore } from "./search";

/** En dessous, une recherche renverrait trop de monde (et ressemblerait à un annuaire) */
export const MIN_SEARCH_LENGTH = 3;

export interface SwimmerSearchHit {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
  clubName: string | null;
  /** Pertinence, comparable entre nageurs, clubs et compétitions (voir `searchScore`) */
  score: number;
}

/**
 * Recherche tolérante (accents, casse, fautes de frappe) sur "nom prénom".
 * Les correspondances en début de nom passent devant, puis par ressemblance.
 */
export async function searchSwimmers(
  db: Database,
  query: string,
  limit = 10,
): Promise<SwimmerSearchHit[]> {
  const q = normalizeSearchText(query);
  if (q.length < MIN_SEARCH_LENGTH) return [];
  const safeLimit = Math.min(Math.max(limit, 1), 20);
  const score = searchScore(sql`${swimmers.searchName}`, q);

  const rows = await db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
      clubName: structures.name,
      score,
    })
    .from(swimmers)
    .leftJoin(structures, eq(structures.id, swimmers.structureId))
    .where(
      and(
        sql`(${containsEvery(sql`${swimmers.searchName}`, q)} or ${swimmers.searchName} % ${q})`,
        isNull(swimmers.hiddenAt),
      ),
    )
    .orderBy(desc(score), asc(swimmers.searchName))
    .limit(safeLimit);
  return rows;
}

export async function getSwimmer(db: Database, iuf: string) {
  const [row] = await db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
      gender: swimmers.gender,
      club: { id: structures.id, name: structures.name, region: structures.region },
    })
    .from(swimmers)
    .leftJoin(structures, eq(structures.id, swimmers.structureId))
    .where(and(eq(swimmers.iuf, iuf), isNull(swimmers.hiddenAt)));
  return row ?? null;
}

/** Ce nageur a-t-il une fiche en base, même retirée du site ? */
export async function hasSwimmerRecord(db: Database, iuf: string): Promise<boolean> {
  const [row] = await db.select({ iuf: swimmers.iuf }).from(swimmers).where(eq(swimmers.iuf, iuf));
  return row !== undefined;
}

/** Compétitions d'un nageur, des plus récentes aux plus anciennes */
export async function getSwimmerCompetitions(db: Database, iuf: string) {
  return db
    .select({
      id: competitions.id,
      name: competitions.name,
      location: competitions.location,
      level: competitions.level,
      poolSize: competitions.poolSize,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
      status: competitions.status,
    })
    .from(competitionSwimmers)
    .innerJoin(competitions, eq(competitions.id, competitionSwimmers.competitionId))
    .where(eq(competitionSwimmers.swimmerIuf, iuf))
    .orderBy(desc(competitions.startDate));
}

/** Nageurs engagés à une compétition (index de la synchro), par ordre alphabétique */
export async function listCompetitionSwimmers(db: Database, competitionId: string) {
  return db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
      gender: swimmers.gender,
      clubName: structures.name,
    })
    .from(competitionSwimmers)
    .innerJoin(swimmers, eq(swimmers.iuf, competitionSwimmers.swimmerIuf))
    .leftJoin(structures, eq(structures.id, swimmers.structureId))
    .where(and(eq(competitionSwimmers.competitionId, competitionId), isNull(swimmers.hiddenAt)))
    .orderBy(asc(swimmers.lastName), asc(swimmers.firstName));
}

export async function getCompetition(db: Database, id: string) {
  const [row] = await db.select().from(competitions).where(eq(competitions.id, id));
  return row ?? null;
}

export interface SwimmerResult {
  /** Identifiant du résultat (carte à partager) */
  resultId: string;
  /** Tour de la compétition (ouvre ses séries et son classement) */
  eventId: string;
  eventLabel: string;
  round: string | null;
  category: string | null;
  startsAt: Date | null;
  distance: number;
  stroke: string;
  /** Genre de l'épreuve : F, M ou X (mixte) */
  gender: string;
  isRelay: boolean;
  /** Position dans le relais, null en individuel */
  relayLeg: number | null;
  /** Temps du relayeur, null en individuel */
  legTimeCs: number | null;
  rank: number | null;
  /** Nombre de classés dans le tour */
  rankedCount: number;
  timeCs: number | null;
  points: number | null;
  status: "OK" | "DSQ" | "DNS" | "DNF";
  statusDetail: string | null;
  horsConcours: boolean;
  qualification: string | null;
  splits: Array<{ distance: number; cumulativeCs: number }>;
}

/** Résultats d'un nageur dans une compétition (individuels et relais), dans l'ordre chronologique */
export async function getSwimmerResults(
  db: Database,
  iuf: string,
  competitionId: string,
): Promise<SwimmerResult[]> {
  const individual = await db
    .select({
      result: results,
      event: events,
      relayLeg: sql<number | null>`null`,
      legTimeCs: sql<number | null>`null`,
    })
    .from(results)
    .innerJoin(events, eq(events.id, results.eventId))
    .where(and(eq(results.swimmerIuf, iuf), eq(events.competitionId, competitionId)));

  const relay = await db
    .select({
      result: results,
      event: events,
      relayLeg: relayLegs.legOrder,
      legTimeCs: relayLegs.legTimeCs,
    })
    .from(relayLegs)
    .innerJoin(relayTeams, eq(relayTeams.id, relayLegs.relayTeamId))
    .innerJoin(results, eq(results.relayTeamId, relayTeams.id))
    .innerJoin(events, eq(events.id, results.eventId))
    .where(and(eq(relayLegs.swimmerIuf, iuf), eq(events.competitionId, competitionId)));

  const rows = [...individual, ...relay];
  if (rows.length === 0) return [];

  const eventIds = [...new Set(rows.map((r) => r.event.id))];
  const counts = await db
    .select({ eventId: results.eventId, n: sql<number>`count(${results.rank})::int` })
    .from(results)
    .where(inArray(results.eventId, eventIds))
    .groupBy(results.eventId);
  const rankedCount = new Map(counts.map((c) => [c.eventId, c.n]));

  const splitRows = await db
    .select()
    .from(splits)
    .where(
      inArray(
        splits.resultId,
        rows.map((r) => r.result.id),
      ),
    )
    .orderBy(asc(splits.distance));

  return rows
    .map(({ result, event, relayLeg, legTimeCs }) => ({
      resultId: result.id,
      eventId: event.id,
      eventLabel: event.label,
      round: event.round,
      category: event.category,
      startsAt: event.startsAt,
      distance: event.distance,
      stroke: event.stroke,
      gender: event.gender,
      isRelay: event.isRelay,
      relayLeg,
      legTimeCs,
      rank: result.rank,
      rankedCount: rankedCount.get(event.id) ?? 0,
      timeCs: result.timeCs,
      points: result.points,
      status: result.status,
      statusDetail: result.statusDetail,
      horsConcours: result.horsConcours,
      qualification: result.qualification,
      splits: splitRows
        .filter((s) => s.resultId === result.id)
        .map((s) => ({ distance: s.distance, cumulativeCs: s.cumulativeCs })),
    }))
    .sort((a, b) => (a.startsAt?.getTime() ?? 0) - (b.startsAt?.getTime() ?? 0));
}

/** Compétitions en cours aujourd'hui (heure de Paris) */
export type CompetitionPhase = "live" | "published" | "soon";

/**
 * Compétitions en cours et à venir, dans l'ordre de LiveFFN (niveau, puis lieu) : « en cours »,
 * « publiée » (engagés connus) ou « bientôt » (engagés pas encore publiés).
 */
export async function listUpcomingCompetitions(db: Database, today: string) {
  const rows = await db
    .select({
      id: competitions.id,
      name: competitions.name,
      location: competitions.location,
      level: competitions.level,
      poolSize: competitions.poolSize,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
      swimmers: sql<number>`(select count(*)::int from ${competitionSwimmers} cs where cs.competition_id = ${competitions.id})`,
    })
    .from(competitions)
    .where(
      and(
        eq(competitions.status, "active"),
        sql`coalesce(${competitions.endDate}, ${competitions.startDate}) >= ${today}`,
      ),
    )
    .orderBy(competitions.level);
  // Lieu par ordre alphabétique français (les accents ne repoussent pas « Nîmes » après « Nouméa »)
  const collator = new Intl.Collator("fr", { sensitivity: "base" });
  const levels = ["INTERNATIONAL", "NATIONAL", "REGIONAL", "DEPARTEMENTAL"];
  rows.sort(
    (a, b) =>
      levels.indexOf(a.level) - levels.indexOf(b.level) ||
      collator.compare(a.location ?? a.name, b.location ?? b.name) ||
      collator.compare(a.name, b.name),
  );
  return rows.map((c) => ({
    ...c,
    phase: (c.startDate <= today
      ? "live"
      : Number(c.swimmers) > 0
        ? "published"
        : "soon") as CompetitionPhase,
  }));
}

export async function listCurrentCompetitions(db: Database, today: string) {
  return db
    .select({
      id: competitions.id,
      name: competitions.name,
      location: competitions.location,
      level: competitions.level,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
    })
    .from(competitions)
    .where(
      and(
        eq(competitions.status, "active"),
        sql`${competitions.startDate} <= ${today}`,
        sql`coalesce(${competitions.endDate}, ${competitions.startDate}) >= ${today}`,
      ),
    )
    .orderBy(competitions.level, competitions.startDate);
}

/** Personne telle que l'affiche un classement */
export interface RankedPerson {
  iuf: string | null;
  lastName: string;
  firstName: string;
  birthYear: number | null;
}

/** Une ligne de classement archivé (même forme que les résultats lus en direct) */
export interface ArchivedResult {
  rank: number | null;
  status: "OK" | "DSQ" | "DNS" | "DNF";
  statusDetail: string | null;
  timeCs: number | null;
  points: number | null;
  qualification: string | null;
  horsConcours: boolean;
  structureName: string | null;
  swimmer: RankedPerson;
  splits: Array<{ distance: number; cumulativeCs: number }>;
  relayLegs: Array<{ order: number; legTimeCs: number | null; swimmer: RankedPerson }>;
}

/**
 * Classement complet d'un tour archivé (compétition figée), lu en base : la vue d'épreuve d'une
 * compétition terminée n'a plus besoin de LiveFFN. Null si la compétition n'est pas figée ou si
 * le tour n'a pas de résultats.
 */
export async function getArchivedEventResults(
  db: Database,
  eventId: string,
): Promise<{ label: string; rankedCount: number; results: ArchivedResult[] } | null> {
  // Avant l'archivage, les résultats en base sont provisoires : on ne les sert pas comme définitifs
  const [event] = await db
    .select({ label: events.label })
    .from(events)
    .innerJoin(competitions, eq(competitions.id, events.competitionId))
    .where(and(eq(events.id, eventId), eq(competitions.status, "frozen")));
  if (!event) return null;
  const rows = await db
    .select({
      result: results,
      swimmer: {
        iuf: swimmers.iuf,
        lastName: swimmers.lastName,
        firstName: swimmers.firstName,
        birthYear: swimmers.birthYear,
      },
      club: structures.name,
      team: { id: relayTeams.id, name: relayTeams.name },
    })
    .from(results)
    .leftJoin(swimmers, eq(swimmers.iuf, results.swimmerIuf))
    .leftJoin(structures, eq(structures.id, swimmers.structureId))
    .leftJoin(relayTeams, eq(relayTeams.id, results.relayTeamId))
    .where(eq(results.eventId, eventId));
  if (rows.length === 0) return null;

  const teamIds = rows.flatMap((r) => (r.team?.id ? [r.team.id] : []));
  const legs =
    teamIds.length > 0
      ? await db
          .select()
          .from(relayLegs)
          .where(inArray(relayLegs.relayTeamId, teamIds))
          .orderBy(asc(relayLegs.legOrder))
      : [];
  const splitRows = await db
    .select()
    .from(splits)
    .where(
      inArray(
        splits.resultId,
        rows.map((r) => r.result.id),
      ),
    )
    .orderBy(asc(splits.distance));

  const list = rows
    .map(({ result, swimmer, club, team }) => ({
      rank: result.rank,
      status: result.status,
      statusDetail: result.statusDetail,
      timeCs: result.timeCs,
      points: result.points,
      qualification: result.qualification,
      horsConcours: result.horsConcours,
      structureName: team?.name ?? club ?? null,
      swimmer: swimmer?.iuf
        ? { ...swimmer }
        : { iuf: null, lastName: team?.name ?? "", firstName: "", birthYear: null },
      splits: splitRows
        .filter((sp) => sp.resultId === result.id)
        .map((sp) => ({ distance: sp.distance, cumulativeCs: sp.cumulativeCs })),
      relayLegs: legs
        .filter((l) => l.relayTeamId === team?.id)
        .map((l) => ({
          order: l.legOrder,
          legTimeCs: l.legTimeCs,
          swimmer: { iuf: l.swimmerIuf, lastName: l.swimmerName, firstName: "", birthYear: null },
        })),
    }))
    .sort(
      (a, b) =>
        (a.rank ?? Number.POSITIVE_INFINITY) - (b.rank ?? Number.POSITIVE_INFINITY) ||
        (a.timeCs ?? Number.POSITIVE_INFINITY) - (b.timeCs ?? Number.POSITIVE_INFINITY),
    );
  return {
    label: event.label,
    rankedCount: list.filter((r) => r.rank !== null).length,
    results: list,
  };
}

/** Fiche d'un club (structure LiveFFN) */
export async function getClub(db: Database, id: string) {
  const [row] = await db.select().from(structures).where(eq(structures.id, id));
  return row ?? null;
}

/** Nageurs d'un club connus de l'index, par ordre alphabétique */
export async function listClubSwimmers(db: Database, clubId: string) {
  return db
    .select({
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      birthYear: swimmers.birthYear,
    })
    .from(swimmers)
    .where(and(eq(swimmers.structureId, clubId), isNull(swimmers.hiddenAt)))
    .orderBy(asc(swimmers.lastName), asc(swimmers.firstName));
}

/** Compétitions où le club engage des nageurs, les plus récentes d'abord, avec leur nombre */
export async function listClubCompetitions(db: Database, clubId: string, limit = 30) {
  return db
    .select({
      id: competitions.id,
      name: competitions.name,
      location: competitions.location,
      level: competitions.level,
      poolSize: competitions.poolSize,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
      status: competitions.status,
      swimmers: sql<number>`count(*)::int`,
    })
    .from(competitionSwimmers)
    .innerJoin(swimmers, eq(swimmers.iuf, competitionSwimmers.swimmerIuf))
    .innerJoin(competitions, eq(competitions.id, competitionSwimmers.competitionId))
    .where(eq(swimmers.structureId, clubId))
    .groupBy(competitions.id)
    .orderBy(desc(competitions.startDate))
    .limit(limit);
}
