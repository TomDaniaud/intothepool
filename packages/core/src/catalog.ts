/**
 * Compétitions et clubs : recherche, tableau des médailles, plan du site.
 * Consultation ouverte (niveau d'accès public) ; rien ici ne nomme un nageur.
 */
import { and, desc, eq, inArray, lte, ne, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Database } from "./db/client";
import { competitions, relayTeams, results, structures, swimmers } from "./db/schema";
import { getCompetitionEvents, medalRounds } from "./events";
import { containsEvery, normalizeSearchText, searchScore } from "./search";
import { MIN_SEARCH_LENGTH } from "./swimmers";

const ACCENTED = "àáâäãåçèéêëìíîïñòóôöõùúûüýÿ";
const PLAIN = "aaaaaaceeeeiiiinooooouuuuyy";

/** Même normalisation que `normalizeSearchText`, côté Postgres (pas de colonne dédiée) */
function normalized(column: AnyPgColumn): SQL<string> {
  return sql<string>`trim(regexp_replace(translate(lower(${column}), ${ACCENTED}, ${PLAIN}), '[^a-z0-9]+', ' ', 'g'))`;
}

/** Recherche normalisée, ou null si elle est trop courte */
function prepare(query: string): string | null {
  const q = normalizeSearchText(query);
  return q.length < MIN_SEARCH_LENGTH ? null : q;
}

export interface ClubSearchHit {
  id: string;
  name: string;
  region: string | null;
  /** Pertinence, comparable entre nageurs, clubs et compétitions (voir `searchScore`) */
  score: number;
}

/** Clubs dont le nom contient tous les mots de la recherche, les plus pertinents d'abord */
export async function searchClubs(
  db: Database,
  query: string,
  limit = 5,
): Promise<ClubSearchHit[]> {
  const q = prepare(query);
  if (!q) return [];
  const name = normalized(structures.name);
  const score = searchScore(name, q);
  return db
    .select({ id: structures.id, name: structures.name, region: structures.region, score })
    .from(structures)
    .where(and(containsEvery(name, q), ne(structures.kind, "other")))
    .orderBy(desc(score), structures.name)
    .limit(Math.min(Math.max(limit, 1), 10));
}

export interface CompetitionSearchHit {
  id: string;
  name: string;
  location: string | null;
  level: string;
  startDate: string;
  endDate: string | null;
  score: number;
}

/** Compétitions dont le lieu et le nom contiennent tous les mots, les plus pertinentes d'abord */
export async function searchCompetitions(
  db: Database,
  query: string,
  limit = 5,
): Promise<CompetitionSearchHit[]> {
  const q = prepare(query);
  if (!q) return [];
  const location = sql`coalesce(${normalized(competitions.location)}, '')`;
  const name = normalized(competitions.name);
  const text = sql`${location} || ' ' || ${name}`;
  const score = sql<number>`greatest(${searchScore(location, q)}, ${searchScore(name, q)}, ${searchScore(text, q)})`;
  return db
    .select({
      id: competitions.id,
      name: competitions.name,
      location: competitions.location,
      level: competitions.level,
      startDate: competitions.startDate,
      endDate: competitions.endDate,
      score,
    })
    .from(competitions)
    .where(and(containsEvery(text, q), ne(competitions.status, "removed")))
    .orderBy(desc(score), desc(competitions.startDate))
    .limit(Math.min(Math.max(limit, 1), 10));
}

export interface ClubMedals {
  /** Identifiant de la structure, null pour une équipe que la source ne rattache à aucun club */
  id: string | null;
  name: string;
  gold: number;
  silver: number;
  bronze: number;
}

export interface CompetitionMedals {
  clubs: ClubMedals[];
  /** Tours qui attribuent des médailles, au programme */
  rounds: number;
  /** Parmi eux, ceux dont un classement est en base */
  ranked: number;
}

/**
 * Tableau des médailles par club : podiums des tours qui attribuent les médailles (voir
 * `medalRounds`), individuels et relais, d'après les résultats en base. Avant l'archivage, seuls
 * les tours déjà consultés y sont : le tableau est alors provisoire (`ranked` < `rounds`).
 * Le club d'un nageur est celui de l'index : le dernier connu.
 */
export async function getCompetitionMedals(
  db: Database,
  competitionId: string,
): Promise<CompetitionMedals> {
  const rounds = medalRounds(await getCompetitionEvents(db, competitionId));
  if (rounds.length === 0) return { clubs: [], rounds: 0, ranked: 0 };
  const rows = await db
    .select({
      eventId: results.eventId,
      rank: results.rank,
      clubId: sql<string | null>`coalesce(${relayTeams.structureId}, ${swimmers.structureId})`,
      clubName: sql<string | null>`coalesce(${structures.name}, ${relayTeams.name})`,
    })
    .from(results)
    .leftJoin(swimmers, eq(swimmers.iuf, results.swimmerIuf))
    .leftJoin(relayTeams, eq(relayTeams.id, results.relayTeamId))
    .leftJoin(
      structures,
      eq(structures.id, sql`coalesce(${relayTeams.structureId}, ${swimmers.structureId})`),
    )
    .where(
      and(
        inArray(
          results.eventId,
          rounds.map((r) => r.id),
        ),
        lte(results.rank, 3),
        eq(results.status, "OK"),
        eq(results.horsConcours, false),
      ),
    );
  return {
    clubs: tallyMedals(rows),
    rounds: rounds.length,
    ranked: new Set(rows.map((r) => r.eventId)).size,
  };
}

/** Compte les podiums par club (exporté pour les tests) */
export function tallyMedals(
  rows: Array<{ rank: number | null; clubId: string | null; clubName: string | null }>,
): ClubMedals[] {
  const byClub = new Map<string, ClubMedals>();
  for (const r of rows) {
    if (r.rank === null || r.rank < 1 || r.rank > 3 || !r.clubName) continue;
    const key = r.clubId ?? `name:${r.clubName}`;
    const club = byClub.get(key) ?? {
      id: r.clubId,
      name: r.clubName,
      gold: 0,
      silver: 0,
      bronze: 0,
    };
    if (r.rank === 1) club.gold++;
    else if (r.rank === 2) club.silver++;
    else club.bronze++;
    byClub.set(key, club);
  }
  const collator = new Intl.Collator("fr", { sensitivity: "base" });
  return [...byClub.values()].sort(
    (a, b) =>
      b.gold - a.gold ||
      b.silver - a.silver ||
      b.bronze - a.bronze ||
      collator.compare(a.name, b.name),
  );
}

/** Pages publiques à proposer aux moteurs de recherche : compétitions et clubs */
export async function listSitemapEntries(db: Database) {
  const [competitionRows, clubRows] = await Promise.all([
    db
      .select({ id: competitions.id, updatedAt: competitions.updatedAt })
      .from(competitions)
      .where(ne(competitions.status, "removed"))
      .orderBy(desc(competitions.startDate)),
    db
      .select({ id: structures.id, updatedAt: structures.updatedAt })
      .from(structures)
      .where(
        and(
          eq(structures.kind, "club"),
          // Seulement les clubs qui ont au moins un nageur visible dans l'index
          sql`exists (select 1 from ${swimmers} s where s.structure_id = ${structures.id} and s.hidden_at is null)`,
        ),
      ),
  ]);
  return { competitions: competitionRows, clubs: clubRows };
}
