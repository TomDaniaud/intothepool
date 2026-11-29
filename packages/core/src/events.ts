/**
 * Tours d'épreuve d'une compétition et rattachement d'un engagement à son tour.
 */
import { type AgeCategory, parseCategory, parseRound, type Round } from "@intothepool/ffn/pure";
import { asc, eq } from "drizzle-orm";
import type { Database } from "./db/client";
import { events } from "./db/schema";

export interface EventSummary {
  id: string;
  competitionId: string;
  label: string;
  distance: number;
  stroke: string;
  gender: string;
  isRelay: boolean;
  round: string | null;
  /** Catégorie d'âge du tour, ex. "U15" */
  category: string | null;
  /** Tour structuré (type, lettre, étape) et catégorie avec bornes d'âge */
  roundInfo: Round | null;
  categoryInfo: AgeCategory | null;
  startsAt: Date | null;
  /** true quand LiveFFN a publié la composition des séries */
  heatsPublished: boolean;
}

export async function getCompetitionEvents(
  db: Database,
  competitionId: string,
): Promise<EventSummary[]> {
  const rows = await db
    .select()
    .from(events)
    .where(eq(events.competitionId, competitionId))
    .orderBy(asc(events.startsAt));
  return rows.map((e) => ({
    id: e.id,
    competitionId: e.competitionId,
    label: e.label,
    distance: e.distance,
    stroke: e.stroke,
    gender: e.gender,
    isRelay: e.isRelay,
    round: e.round,
    category: e.category,
    roundInfo: parseRound(e.round),
    categoryInfo: parseCategory(e.category),
    startsAt: e.startsAt,
    heatsPublished: e.heatsRef !== null,
  }));
}

export interface EntryToMatch {
  race: { distance: number; stroke: string; gender: string; relayLegs: number | null } | null;
  /** Heure de la série du nageur */
  at: Date | null;
}

/**
 * Retrouve le tour d'un engagement : même épreuve, et le dernier tour commencé
 * avant (ou à) l'heure de la série du nageur, le même jour.
 */
export function matchEntryToEvent<E extends EventSummary>(
  entry: EntryToMatch,
  list: E[],
): E | null {
  if (!entry.race || !entry.at) return null;
  const at = entry.at.getTime();
  const sameDay = (d: Date) =>
    d.toISOString().slice(0, 10) === entry.at?.toISOString().slice(0, 10);
  const candidates = list.filter(
    (e) =>
      e.distance === entry.race?.distance &&
      e.stroke === entry.race.stroke &&
      e.gender === entry.race.gender &&
      e.isRelay === (entry.race.relayLegs !== null) &&
      e.startsAt !== null &&
      sameDay(e.startsAt) &&
      e.startsAt.getTime() <= at,
  );
  return (
    candidates.sort((a, b) => (b.startsAt?.getTime() ?? 0) - (a.startsAt?.getTime() ?? 0))[0] ??
    null
  );
}

export async function getEventHeatsRef(db: Database, eventId: string) {
  const [row] = await db
    .select({ competitionId: events.competitionId, heatsRef: events.heatsRef, label: events.label })
    .from(events)
    .where(eq(events.id, eventId));
  return row ?? null;
}

/** Ce qu'il faut pour lire les résultats d'un tour sur LiveFFN et retrouver son groupe */
export async function getEventResultsRef(db: Database, eventId: string) {
  const [row] = await db
    .select({
      competitionId: events.competitionId,
      ffnEventId: events.ffnEventId,
      label: events.label,
      round: events.round,
      category: events.category,
      distance: events.distance,
      stroke: events.stroke,
      gender: events.gender,
      isRelay: events.isRelay,
      startsAt: events.startsAt,
    })
    .from(events)
    .where(eq(events.id, eventId));
  if (!row) return null;
  const legs = row.isRelay ? row.label.match(/^(\d+)\s*x/i)?.[1] : undefined;
  return {
    ...row,
    race: {
      distance: row.distance,
      stroke: row.stroke,
      gender: row.gender,
      relayLegs: legs ? Number(legs) : null,
    },
  };
}

export { laterRounds, roundsForQualification, sameRaceSameDay } from "@intothepool/ffn/pure";
