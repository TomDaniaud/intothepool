/**
 * Progression par épreuve : pour chaque épreuve et chaque bassin, l'évolution des temps
 * et du record personnel. Fonction pure : elle ne lit que des performances.
 */

import { capitalizePlace } from "./moments";

export interface PerformanceInput {
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  timeCs: number;
  performedOn: string;
  level: string;
  points: number | null;
  /** Ville de la compétition (historique Extranat, souvent en capitales) */
  city?: string | null;
}

export interface ProgressionPoint {
  date: string;
  timeCs: number;
  points: number | null;
  level: string;
  city: string | null;
  /** Nouveau record personnel à cette date */
  personalBest: boolean;
}

export interface EventProgression {
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  count: number;
  personalBest: { timeCs: number; date: string };
  /** Les records personnels successifs, du plus ancien au plus récent */
  bestHistory: Array<{ timeCs: number; date: string }>;
  /** Meilleur temps des 12 derniers mois et son écart au record (≥ 0) */
  lastYear: { bestCs: number; gapToPbCs: number } | null;
  /** Gain sur 12 mois : meilleur temps d'il y a plus d'un an − meilleur temps de l'année (> 0 = progrès) */
  yearImprovementCs: number | null;
  lastDate: string;
  points: ProgressionPoint[];
}

const STROKE_ORDER = ["NL", "DOS", "BRASSE", "PAP", "4N"];

export function computeProgression(list: PerformanceInput[], today: string): EventProgression[] {
  const groups = new Map<string, PerformanceInput[]>();
  for (const p of list) {
    const key = `${p.poolSize}|${p.stroke}|${p.distance}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }

  const yearAgo = shiftYear(today, -1);
  const result: EventProgression[] = [];
  for (const items of groups.values()) {
    const sorted = [...items].sort(
      (a, b) => a.performedOn.localeCompare(b.performedOn) || a.timeCs - b.timeCs,
    );
    let best = Number.POSITIVE_INFINITY;
    const bestHistory: Array<{ timeCs: number; date: string }> = [];
    const points = sorted.map((p) => {
      const personalBest = p.timeCs < best;
      if (personalBest) {
        best = p.timeCs;
        bestHistory.push({ timeCs: p.timeCs, date: p.performedOn });
      }
      return {
        date: p.performedOn,
        timeCs: p.timeCs,
        points: p.points,
        level: p.level,
        city: p.city ? capitalizePlace(p.city) : null,
        personalBest,
      };
    });

    const recent = sorted.filter((p) => p.performedOn > yearAgo);
    const older = sorted.filter((p) => p.performedOn <= yearAgo);
    const bestOf = (xs: PerformanceInput[]) =>
      xs.length ? Math.min(...xs.map((x) => x.timeCs)) : null;
    const recentBest = bestOf(recent);
    const olderBest = bestOf(older);
    const first = sorted[0];
    const pb = bestHistory.at(-1);
    if (!first || !pb) continue;

    result.push({
      distance: first.distance,
      stroke: first.stroke,
      poolSize: first.poolSize,
      count: sorted.length,
      personalBest: pb,
      bestHistory,
      lastYear:
        recentBest === null ? null : { bestCs: recentBest, gapToPbCs: recentBest - pb.timeCs },
      yearImprovementCs: recentBest !== null && olderBest !== null ? olderBest - recentBest : null,
      lastDate: sorted.at(-1)?.performedOn ?? first.performedOn,
      points,
    });
  }

  return result.sort(
    (a, b) =>
      a.poolSize.localeCompare(b.poolSize) ||
      STROKE_ORDER.indexOf(a.stroke) - STROKE_ORDER.indexOf(b.stroke) ||
      a.distance - b.distance,
  );
}

export interface SeasonSummary {
  /** Records battus depuis `since` : courses sous le record d'avant (une première course n'en est pas un) */
  recordsBeaten: number;
  /** Épreuves (épreuve et bassin) nagées depuis `since` */
  eventsSwum: number;
  /** Parmi elles, celles où un record a été battu depuis `since` */
  eventsWithRecord: number;
  /**
   * Forme : gain moyen sur 12 mois, en % du meilleur temps d'avant (> 0 = progrès), sur les
   * épreuves nagées dans les 12 derniers mois et avant ; null sans comparaison possible
   */
  formPercent: number | null;
  /** Course la mieux cotée (points FFN) depuis `since`, null sans points */
  bestPerformance: {
    distance: number;
    stroke: string;
    poolSize: "25" | "50";
    timeCs: number;
    date: string;
    points: number;
  } | null;
}

/** Bilan de la saison commencée à `since` (AAAA-MM-JJ), tous bassins */
export function seasonSummary(events: EventProgression[], since: string): SeasonSummary {
  let recordsBeaten = 0;
  let eventsSwum = 0;
  let eventsWithRecord = 0;
  const gains: number[] = [];
  let bestPerformance: SeasonSummary["bestPerformance"] = null;
  for (const e of events) {
    let swum = false;
    let beaten = false;
    if (e.yearImprovementCs !== null && e.lastYear) {
      const olderBest = e.lastYear.bestCs + e.yearImprovementCs;
      if (olderBest > 0) gains.push((e.yearImprovementCs / olderBest) * 100);
    }
    e.points.forEach((p, i) => {
      if (p.date < since) return;
      swum = true;
      if (p.personalBest && i > 0) {
        recordsBeaten++;
        beaten = true;
      }
      if (p.points !== null && (!bestPerformance || p.points > bestPerformance.points)) {
        bestPerformance = {
          distance: e.distance,
          stroke: e.stroke,
          poolSize: e.poolSize,
          timeCs: p.timeCs,
          date: p.date,
          points: p.points,
        };
      }
    });
    if (swum) eventsSwum++;
    if (beaten) eventsWithRecord++;
  }
  const formPercent = gains.length ? gains.reduce((a, b) => a + b, 0) / gains.length : null;
  return { recordsBeaten, eventsSwum, eventsWithRecord, formPercent, bestPerformance };
}

function shiftYear(iso: string, years: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${(y ?? 0) + years}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
