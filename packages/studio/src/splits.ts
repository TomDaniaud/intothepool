/** Temps de passage : découpage d'une course, comparaison et répartition de l'effort */
import { median, type Passage } from "./race";

export interface Swim {
  distance: number;
  timeCs: number;
  splits: Passage[];
}

export interface Lap {
  from: number;
  to: number;
  lapCs: number;
  cumulativeCs: number;
}

/** Course découpée aux passages connus, arrivée comprise ; vide sans passage */
export function laps(swim: Swim): Lap[] {
  if (swim.splits.length === 0) return [];
  let from = 0;
  let before = 0;
  return [...swim.splits, { distance: swim.distance, cumulativeCs: swim.timeCs }].map((p) => {
    const lap = {
      from,
      to: p.distance,
      lapCs: p.cumulativeCs - before,
      cumulativeCs: p.cumulativeCs,
    };
    from = p.distance;
    before = p.cumulativeCs;
    return lap;
  });
}

/** Passages ramenés aux distances données ; null si l'un d'eux manque */
export function atDistances(swim: Swim, distances: number[]): Swim | null {
  const splits = distances
    .filter((d) => d < swim.distance)
    .map((d) => swim.splits.find((p) => p.distance === d));
  return splits.every((p) => p !== undefined) ? { ...swim, splits: splits as Passage[] } : null;
}

/** Distances de passage communes à toutes les courses */
export function commonDistances(swims: Swim[]): number[] {
  const [first, ...rest] = swims;
  if (!first) return [];
  return first.splits
    .map((p) => p.distance)
    .filter((d) => rest.every((s) => s.splits.some((p) => p.distance === d)));
}

/** Découpage standard d'une distance : tous les 50 m (25 m pour un 50) */
export function standardDistances(distance: number): number[] {
  const step = distance <= 50 ? 25 : 50;
  return Array.from({ length: Math.ceil(distance / step) - 1 }, (_, i) => (i + 1) * step);
}

export interface LapComparison {
  from: number;
  to: number;
  lapCs: number;
  otherCs: number;
  /** lapCs − otherCs : positif quand du temps est perdu sur cette portion */
  deltaCs: number;
  /** Écart cumulé à la fin de la portion */
  totalDeltaCs: number;
}

export function compareLaps(swim: Swim, other: Swim): LapComparison[] {
  const distances = commonDistances([swim, other]);
  if (swim.distance !== other.distance || distances.length === 0) return [];
  const mine = laps(atDistances(swim, distances) as Swim);
  const theirs = laps(atDistances(other, distances) as Swim);
  return mine.map((lap, i) => {
    const ref = theirs[i] as Lap;
    return {
      from: lap.from,
      to: lap.to,
      lapCs: lap.lapCs,
      otherCs: ref.lapCs,
      deltaCs: lap.lapCs - ref.lapCs,
      totalDeltaCs: lap.cumulativeCs - ref.cumulativeCs,
    };
  });
}

/**
 * Course de référence d'un groupe : médiane de chaque portion, aux passages standard. Seules les
 * courses qui ont tous ces passages comptent ; null sous trois courses.
 */
export function referenceSwim(swims: Swim[]): (Swim & { count: number }) | null {
  const distance = swims[0]?.distance;
  if (!distance) return null;
  const distances = standardDistances(distance);
  const usable = swims.flatMap((s) => atDistances(s, distances) ?? []);
  if (distances.length === 0 || usable.length < 3) return null;
  const cut = usable.map(laps);
  let cumulative = 0;
  const lapMedians = (cut[0] as Lap[]).map((_, i) =>
    Math.round(median(cut.map((l) => (l[i] as Lap).lapCs)) as number),
  );
  const all = lapMedians.map((lapCs) => {
    cumulative += lapCs;
    return cumulative;
  });
  return {
    distance,
    timeCs: all.at(-1) as number,
    splits: distances.map((d, i) => ({ distance: d, cumulativeCs: all[i] as number })),
    count: usable.length,
  };
}

/** Part de chaque portion dans le temps total, en % : compare la gestion de course, pas le niveau */
export const lapShares = (swim: Swim) => laps(swim).map((l) => (l.lapCs / swim.timeCs) * 100);

/** Seconde moitié − première moitié ; null sans passage à mi-course */
export function halfGapCs(swim: Swim): number | null {
  const half = swim.splits.find((p) => p.distance === swim.distance / 2);
  return half ? swim.timeCs - 2 * half.cumulativeCs : null;
}

/**
 * Course idéale : la meilleure portion de chaque course mise bout à bout, aux passages standard.
 * `from` donne la course d'où vient chaque portion ; null sous deux courses complètes.
 */
export function idealSwim<T extends Swim>(swims: T[]): (Swim & { from: T[] }) | null {
  const distance = swims[0]?.distance;
  if (!distance) return null;
  const distances = standardDistances(distance);
  const usable = swims.flatMap((source) => {
    const cut = atDistances(source, distances);
    return cut ? [{ source, laps: laps(cut) }] : [];
  });
  if (distances.length === 0 || usable.length < 2) return null;
  let cumulative = 0;
  const from: T[] = [];
  const all = [...distances, distance].map((to, i) => {
    const best = usable.reduce((a, b) =>
      (b.laps[i] as Lap).lapCs < (a.laps[i] as Lap).lapCs ? b : a,
    );
    from.push(best.source);
    cumulative += (best.laps[i] as Lap).lapCs;
    return { distance: to, cumulativeCs: cumulative };
  });
  return { distance, timeCs: cumulative, splits: all.slice(0, -1), from };
}

/** Course ramenée à un autre temps final, répartition inchangée : compare l'allure, pas le niveau */
export function scaleSwim(swim: Swim, timeCs: number): Swim {
  const ratio = timeCs / swim.timeCs;
  return {
    distance: swim.distance,
    timeCs,
    splits: swim.splits.map((p) => ({
      distance: p.distance,
      cumulativeCs: Math.round(p.cumulativeCs * ratio),
    })),
  };
}
