/**
 * Tours d'épreuve d'une compétition et rattachement d'un engagement à son tour.
 */
import {
  type AgeCategory,
  categoryIncludesAge,
  laterRounds,
  parseCategory,
  parseRound,
  type Round,
  sameRaceSameDay,
} from "@intothepool/ffn/pure";
import { asc, eq } from "drizzle-orm";
import type { Database } from "./db/client";
import { events } from "./db/schema";
import { type RaceFields, roundKey } from "./sync/rounds";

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
  /** Âge du nageur dans l'année de la compétition (départage les catégories d'un même départ) */
  age?: number | null;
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
  const latest = Math.max(...candidates.map((e) => e.startsAt?.getTime() ?? 0));
  const tied = candidates.filter((e) => e.startsAt?.getTime() === latest);
  if (tied.length <= 1) return tied[0] ?? null;
  // Plusieurs catégories d'âge au même départ (Maîtres : le programme a une ligne par épreuve,
  // les résultats une par catégorie) : la catégorie de l'âge du nageur si on la connaît, sinon
  // le tour sans catégorie plutôt qu'une catégorie prise au hasard
  const age = entry.race.relayLegs === null ? (entry.age ?? null) : null;
  return (
    tied.find((e) => categoryIncludesAge(e.categoryInfo, age) === true) ??
    tied.find((e) => !e.category) ??
    tied[0] ??
    null
  );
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
  return { ...row, race: eventRace(row) };
}

export { laterRounds, roundsForQualification, sameRaceSameDay } from "@intothepool/ffn/pure";

/** Épreuve d'un tour : le nombre de relayeurs se lit dans le libellé (« 4x100 … ») */
export function eventRace<S extends string, G extends string>(e: {
  distance: number;
  stroke: S;
  gender: G;
  isRelay: boolean;
  label: string;
}): RaceFields & { stroke: S; gender: G } {
  const legs = e.isRelay ? e.label.match(/^(\d+)\s*x/i)?.[1] : undefined;
  return {
    distance: e.distance,
    stroke: e.stroke,
    gender: e.gender,
    relayLegs: legs ? Number(legs) : null,
  };
}

/** Ce qui situe un tour : épreuve, tour, catégorie d'âge, libellé */
interface RoundRef {
  race: RaceFields | null;
  round: string | null;
  category: string | null;
  label: string;
}

/**
 * Classements d'un tour dans une page de résultats : celui du tour exact (`group`), et ceux du
 * même tour dans toutes les catégories d'âge qui ont des résultats (`categories`, le tour exact
 * compris). En Maîtres, le programme et les engagements n'ont qu'une ligne par épreuve
 * (« 100 NL Messieurs Séries ») alors que LiveFFN découpe les résultats par catégorie (C1, C2…,
 * relais R1, R2…) : le nageur est dans l'une d'elles. Seul endroit où se fait ce rapprochement.
 */
export function roundResultGroups<G extends RoundRef & { results: unknown[] }>(
  groups: G[],
  round: RoundRef,
): { group: G | undefined; categories: G[] } {
  const key = roundKey(round.race, round.round, round.category, round.label);
  const anyCategory = roundKey(round.race, round.round, null, round.label);
  return {
    group: groups.find((g) => g.race && roundKey(g.race, g.round, g.category, g.label) === key),
    categories: groups.filter(
      (g) =>
        g.race && g.results.length > 0 && roundKey(g.race, g.round, null, g.label) === anyCategory,
    ),
  };
}

/** Tours de la compétition qui sont ce même tour dans une autre catégorie d'âge (lui compris) */
export function sameRoundEvents<E extends EventSummary>(event: E, list: E[]): E[] {
  const anyCategory = roundKey(eventRace(event), event.round, null, event.label);
  return list.filter((e) => roundKey(eventRace(e), e.round, null, e.label) === anyCategory);
}

/**
 * Tours qui attribuent les médailles : finales A (ou finale sans lettre), et tout tour classant
 * qui n'a pas de tour à qualification après lui (finale directe, séries par catégorie
 * d'interclubs, série finale des 800/1500 m). Les « premières séries » d'un 800/1500 m
 * comptent seulement s'il n'y a pas de série finale ce jour-là. Hors-concours et barrages exclus.
 */
export function medalRounds<E extends EventSummary>(list: E[]): E[] {
  return list.filter((e) => {
    const r = e.roundInfo;
    if (!r) return laterRounds(e, list).length === 0;
    switch (r.kind) {
      case "final":
        return r.letter === null || r.letter === "A";
      case "heats":
      case "timed_final":
      case "other":
        return laterRounds(e, list).length === 0;
      case "slow_heats":
        return !list.some(
          (o) =>
            o.roundInfo?.kind === "timed_final" &&
            o.category === e.category &&
            sameRaceSameDay(o, e),
        );
      default:
        return false;
    }
  });
}
