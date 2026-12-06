/**
 * Fil d'actualité des nageurs suivis (carrousel de Mes nageurs) : le prochain rendez-vous, puis
 * les faits récents de chacun (médaille, qualification à un championnat, record battu).
 * Fonctions pures : les courses, l'historique et les qualifications sont lus à part.
 */
import {
  computeMoments,
  type HistoryTime,
  isPersonalBest,
  type Moment,
  previousBest,
  type QualifyingSwim,
  type RaceRecord,
} from "./moments";

/** Fenêtre des faits récents, en jours */
export const FEED_DAYS = 30;
/** Rendez-vous annoncé jusqu'à ce nombre de jours avant la compétition */
export const FEED_UPCOMING_DAYS = 14;
/** Nombre de cartes au plus */
export const FEED_LIMIT = 8;

export interface FeedSwimmer {
  iuf: string;
  firstName: string;
  lastName: string;
  gender: string | null;
}

export interface FeedCompetition {
  id: string;
  name: string;
  location: string | null;
  poolSize?: number | null;
  startDate: string;
  endDate: string | null;
}

/** Engagements des nageurs suivis à la compétition annoncée */
export interface FeedEntries {
  /** Courses engagées (relais compris), tous nageurs suivis confondus */
  count: number;
  /** La première, quand le programme est connu */
  first: { iuf: string; race: string; startsAt: Date } | null;
}

export type FeedItem =
  | {
      kind: "upcoming";
      competition: FeedCompetition;
      /** Nageurs suivis engagés, dans l'ordre de la liste */
      swimmers: FeedSwimmer[];
      /** Jours avant le début (0 = commence aujourd'hui ou en cours) */
      days: number;
      /** Ajoutés après coup (lecture en base) ; absents si inconnus */
      entries?: FeedEntries;
    }
  | { kind: "moment"; swimmer: FeedSwimmer; moment: Moment };

/** « 2026-12-06 » moins n jours */
export function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/**
 * Faits récents d'un nageur depuis `since` : les moments (médaille, qualification), plus les
 * records battus en compétition, qui n'en créent pas à eux seuls sur la fiche.
 */
export function recentHighlights(
  races: RaceRecord[],
  history: HistoryTime[],
  since: string,
  qualifying: QualifyingSwim[] = [],
): Moment[] {
  // Les records sont jugés sur toutes les courses ; computeMoments ne garde que les moments
  const moments = computeMoments(races, history, since, qualifying);
  const known = new Set(moments.map((m) => m.race.resultId).filter(Boolean));
  // Un seul record par épreuve et bassin : le dernier (celui de la finale après celui des
  // séries), avec pour ancien record celui d'avant la période
  const records = new Map<string, Moment>();
  for (const race of races) {
    if (race.date < since) continue;
    const previous = previousBest(race, races, history);
    if (!isPersonalBest(race, previous)) continue;
    const key = `${race.poolSize}|${race.stroke}|${race.distance}`;
    const first = records.get(key);
    records.set(key, {
      race,
      kinds: ["record"],
      previousBestCs: first ? first.previousBestCs : previous,
    });
  }
  for (const record of records.values()) {
    if (!known.has(record.race.resultId)) moments.push(record);
  }
  return moments;
}

/** Poids d'un fait : or, argent, bronze, qualification, record */
const weight = (m: Moment) =>
  m.kinds.includes("podium") ? (m.race.rank ?? 3) : m.kinds.includes("qualification") ? 4 : 5;

/**
 * Cartes du carrousel : la compétition la plus proche (en cours ou dans les
 * FEED_UPCOMING_DAYS jours) avec les nageurs suivis qui y nagent, puis les faits récents de
 * tous, du plus récent au plus ancien (médailles avant qualifications et records le même jour).
 * Un nageur ne prend pas toute la place : au plus 3 cartes chacun.
 */
export function buildFeed(
  entries: Array<{
    swimmer: FeedSwimmer;
    nextCompetition: FeedCompetition | null;
    highlights: Moment[];
  }>,
  today: string,
  limit = FEED_LIMIT,
): FeedItem[] {
  const items: FeedItem[] = [];

  const soon = entries
    .map((e) => e.nextCompetition)
    .filter(
      (c): c is FeedCompetition =>
        c !== null && daysBetween(today, c.startDate) <= FEED_UPCOMING_DAYS,
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  if (soon) {
    items.push({
      kind: "upcoming",
      competition: soon,
      swimmers: entries.filter((e) => e.nextCompetition?.id === soon.id).map((e) => e.swimmer),
      days: Math.max(0, daysBetween(today, soon.startDate)),
    });
  }

  const perSwimmer = entries.flatMap((e) =>
    [...e.highlights]
      .sort((a, b) => b.race.date.localeCompare(a.race.date) || weight(a) - weight(b))
      .slice(0, 3)
      .map((moment) => ({ swimmer: e.swimmer, moment })),
  );
  perSwimmer.sort(
    (a, b) =>
      b.moment.race.date.localeCompare(a.moment.race.date) || weight(a.moment) - weight(b.moment),
  );
  for (const { swimmer, moment } of perSwimmer) {
    if (items.length >= limit) break;
    items.push({ kind: "moment", swimmer, moment });
  }
  return items;
}
