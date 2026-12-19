/** Meilleur relais possible : un nageur par parcours, temps total le plus bas */

export interface RelaySwimmer<T> {
  id: string;
  gender: "F" | "M" | null;
  /** Temps et source pour chaque nage ; absent : il ne l'a pas nagée */
  swims: Partial<Record<string, { timeCs: number; source: T }>>;
}

export interface RelayLeg<T> {
  stroke: string;
  swimmer: RelaySwimmer<T>;
  timeCs: number;
  source: T;
}

export interface Relay<T> {
  legs: RelayLeg<T>[];
  timeCs: number;
}

export const MEDLEY_LEGS = ["DOS", "BRASSE", "PAP", "NL"];
export const FREE_LEGS = ["NL", "NL", "NL", "NL"];

/**
 * Cherche parmi toutes les répartitions : le meilleur nageur d'une nage peut être plus utile dans
 * une autre. `mixed` : deux femmes et deux hommes. null s'il manque un nageur pour un parcours.
 */
export function bestRelay<T>(
  swimmers: RelaySwimmer<T>[],
  strokes: string[],
  mixed = false,
): Relay<T> | null {
  // Meilleur total pour chaque ensemble de parcours pourvus et nombre de femmes
  let states = new Map<string, Relay<T>>([["0|0", { legs: [], timeCs: 0 }]]);
  for (const swimmer of swimmers) {
    if (mixed && !swimmer.gender) continue;
    const next = new Map(states);
    for (const [key, relay] of states) {
      const [mask, women] = key.split("|").map(Number) as [number, number];
      const nowWomen = women + (swimmer.gender === "F" ? 1 : 0);
      const nowMen = relay.legs.filter(Boolean).length + 1 - nowWomen;
      if (mixed && (nowWomen > 2 || nowMen > 2)) continue;
      strokes.forEach((stroke, i) => {
        const swim = swimmer.swims[stroke];
        if (!swim || mask & (1 << i)) return;
        const timeCs = relay.timeCs + swim.timeCs;
        const to = `${mask | (1 << i)}|${nowWomen}`;
        const known = next.get(to);
        if (known && known.timeCs <= timeCs) return;
        const legs = [...relay.legs];
        legs[i] = { stroke, swimmer, timeCs: swim.timeCs, source: swim.source };
        next.set(to, { legs, timeCs });
      });
    }
    states = next;
  }
  const full = (1 << strokes.length) - 1;
  let best: Relay<T> | null = null;
  for (const [key, relay] of states) {
    const [mask, women] = key.split("|").map(Number);
    if (mask !== full || (mixed && women !== 2)) continue;
    if (!best || relay.timeCs < best.timeCs) best = relay;
  }
  return best;
}
