/**
 * Courses individuelles d'un nageur, toutes compétitions confondues : base des records
 * personnels, des moments de la saison et de la carte de résultat à partager.
 * Ne lit que la base (aucune requête vers la FFN).
 */
import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { capitalizePlace, type HistoryTime, type RaceRecord } from "./analysis/moments";
import type { Database } from "./db/client";
import { competitions, events, performances, results, swimmers } from "./db/schema";

const raceDay = sql<string>`coalesce(to_char(${events.startsAt} at time zone 'Europe/Paris', 'YYYY-MM-DD'), ${competitions.startDate}::text)`;

/** Un tour à qualification suit ce tour, le même jour, pour la même épreuve */
const laterRound = sql<boolean>`exists (
  select 1 from ${events} as later
  where later.competition_id = ${events.competitionId}
    and later.distance = ${events.distance}
    and later.stroke = ${events.stroke}
    and later.gender = ${events.gender}
    and later.is_relay = false
    and later.starts_at > ${events.startsAt}
    and (later.starts_at at time zone 'Europe/Paris')::date = (${events.startsAt} at time zone 'Europe/Paris')::date
    and later.round ~* 'finale|barrage'
)`;

const raceColumns = {
  resultId: results.id,
  eventId: events.id,
  competitionId: competitions.id,
  competitionName: competitions.name,
  location: competitions.location,
  level: competitions.level,
  poolSize: competitions.poolSize,
  startsAt: events.startsAt,
  date: raceDay,
  distance: events.distance,
  stroke: events.stroke,
  gender: events.gender,
  round: events.round,
  category: events.category,
  rank: results.rank,
  timeCs: results.timeCs,
  points: results.points,
  hasLaterRound: laterRound,
  provisional: sql<boolean>`${competitions.status} <> 'frozen'`,
};

type RaceRow = {
  [K in keyof typeof raceColumns]: unknown;
} & { poolSize: number | null; timeCs: number | null };

function toRace(row: RaceRow): RaceRecord | null {
  if (row.timeCs === null) return null;
  const race = row as unknown as RaceRecord;
  return {
    ...race,
    // LiveFFN écrit les villes en capitales : « ROMANS-SUR-ISÈRE » → « Romans-sur-Isère »
    location: race.location ? capitalizePlace(race.location) : null,
    poolSize:
      row.poolSize === 25 || row.poolSize === 50 ? (String(row.poolSize) as "25" | "50") : null,
    timeCs: row.timeCs,
  };
}

/** Courses individuelles nagées (temps valide, hors concours exclus), des plus anciennes aux plus récentes */
export async function getSwimmerRaces(db: Database, iuf: string): Promise<RaceRecord[]> {
  const rows = await db
    .select(raceColumns)
    .from(results)
    .innerJoin(events, eq(events.id, results.eventId))
    .innerJoin(competitions, eq(competitions.id, events.competitionId))
    .where(
      and(
        eq(results.swimmerIuf, iuf),
        eq(results.status, "OK"),
        eq(results.horsConcours, false),
        isNotNull(results.timeCs),
        eq(events.isRelay, false),
      ),
    )
    .orderBy(asc(events.startsAt));
  return rows.map((r) => toRace(r as RaceRow)).filter((r): r is RaceRecord => r !== null);
}

/** Historique Extranat déjà en base (aucune lecture sur Extranat) ; vide s'il n'a jamais été lu */
export async function getStoredHistory(
  db: Database,
  iuf: string,
): Promise<Array<HistoryTime & { city: string | null }>> {
  return db
    .select({
      distance: performances.distance,
      stroke: performances.stroke,
      poolSize: performances.poolSize,
      timeCs: performances.timeCs,
      performedOn: performances.performedOn,
      city: performances.city,
    })
    .from(performances)
    .where(eq(performances.swimmerIuf, iuf));
}

export interface ResultCard {
  race: RaceRecord;
  swimmer: {
    iuf: string;
    lastName: string;
    firstName: string;
    gender: string | null;
    birthYear: number | null;
  };
  /** Nombre de classés dans le tour */
  rankedCount: number;
}

/**
 * Un résultat individuel pour la carte à partager. Null si le résultat n'existe pas, n'est pas
 * individuel, n'a pas de temps valide ou si le nageur a demandé le retrait de sa fiche.
 */
export async function getResultCard(db: Database, resultId: string): Promise<ResultCard | null> {
  const [row] = await db
    .select({
      ...raceColumns,
      iuf: swimmers.iuf,
      lastName: swimmers.lastName,
      firstName: swimmers.firstName,
      swimmerGender: swimmers.gender,
      birthYear: swimmers.birthYear,
      eventId: events.id,
    })
    .from(results)
    .innerJoin(events, eq(events.id, results.eventId))
    .innerJoin(competitions, eq(competitions.id, events.competitionId))
    .innerJoin(swimmers, eq(swimmers.iuf, results.swimmerIuf))
    .where(
      and(
        eq(results.id, resultId),
        eq(results.status, "OK"),
        eq(results.horsConcours, false),
        eq(events.isRelay, false),
        isNull(swimmers.hiddenAt),
      ),
    );
  if (!row) return null;
  const race = toRace(row as RaceRow);
  if (!race) return null;
  const [count] = await db
    .select({ n: sql<number>`count(${results.rank})::int` })
    .from(results)
    .where(eq(results.eventId, row.eventId));
  return {
    race,
    swimmer: {
      iuf: row.iuf,
      lastName: row.lastName,
      firstName: row.firstName,
      gender: row.swimmerGender,
      birthYear: row.birthYear,
    },
    rankedCount: count?.n ?? 0,
  };
}
