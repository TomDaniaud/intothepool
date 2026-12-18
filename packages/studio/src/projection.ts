/** Projections prudentes : une fourchette tirée des dernières saisons du nageur, jamais une date */
import type { SeasonRow } from "./events";

export interface Pace {
  /** Gains annuels retenus, en % : le plus faible et le plus fort des trois dernières saisons */
  slowPercent: number;
  fastPercent: number;
  seasons: number;
}

/** Rythme de progression ; null sous trois saisons nagées (deux gains) */
export function pace(seasons: SeasonRow[]): Pace | null {
  // Deux saisons séparées par une année blanche : le gain est ramené à une année
  const gains = seasons.flatMap((s, i) => {
    const before = seasons[i - 1];
    return before && s.gainPercent !== null ? [s.gainPercent / (s.season - before.season)] : [];
  });
  if (gains.length < 2) return null;
  const last = gains.slice(-3);
  return {
    slowPercent: Math.max(0, Math.min(...last)),
    fastPercent: Math.max(0, ...last),
    seasons: last.length,
  };
}

/** Fourchette de temps dans `years` saisons : [le plus rapide, le plus lent] */
export function projectTime(bestCs: number, p: Pace, years: number): [number, number] {
  const at = (percent: number) => Math.round(bestCs * (1 - percent / 100) ** years);
  return [at(p.fastPercent), at(p.slowPercent)];
}

export interface Reach {
  missingCs: number;
  missingPercent: number;
  /** Saisons nécessaires au rythme le plus fort et au plus faible ; null : jamais à ce rythme */
  fastYears: number | null;
  slowYears: number | null;
}

/** Ce qu'il reste à gagner pour un temps visé, et en combien de saisons au rythme récent */
export function reach(bestCs: number, targetCs: number, p: Pace | null): Reach {
  const missingCs = Math.max(0, bestCs - targetCs);
  const years = (percent: number | undefined) => {
    if (missingCs === 0) return 0;
    if (!percent) return null;
    const n = Math.log(targetCs / bestCs) / Math.log(1 - percent / 100);
    // Au-delà de huit saisons, une projection n'a plus de sens
    return n > 8 ? null : Math.ceil(n - 1e-9);
  };
  return {
    missingCs,
    missingPercent: (missingCs / bestCs) * 100,
    fastYears: years(p?.fastPercent),
    slowYears: years(p?.slowPercent),
  };
}
