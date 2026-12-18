/** Trajectoires : que sont devenus les nageurs qui avaient ce niveau au même âge ? */

export interface Field {
  iufs: string[];
  /** Du plus rapide au plus lent, dans l'ordre de `iufs` */
  times: number[];
}

/** Valeurs qui coupent le groupe : quart le plus rapide, milieu, quart le plus lent */
export interface Quartiles {
  fast: number;
  middle: number;
  slow: number;
}

export interface Cohort {
  /** Nageurs du même niveau au départ */
  count: number;
  /** Leur plus petit et plus grand temps au départ */
  fromCs: number;
  toCs: number;
  /** Encore classés dans l'épreuve à l'arrivée */
  still: number;
  /** Temps à l'arrivée, parmi ceux encore classés ; null sous cinq nageurs */
  times: Quartiles | null;
  /** Gain de chacun, en % de son temps de départ (positif : plus rapide) */
  gains: Quartiles | null;
  /** Part des encore classés qui ont fait mieux que leur temps de départ, en % */
  improvedPercent: number | null;
}

const HALF_GROUP = 20;
/** Au-delà de 2 % d'écart, un nageur n'a plus le même niveau */
const MAX_GAP = 0.02;
/** … et à plus de 6 %, plus du tout comparable */
const MAX_WIDE_GAP = 0.06;
const MIN_STILL = 5;
/** Tout en haut d'un classement, peu de nageurs se tiennent à 2 % : on prend les dix plus proches */
const MIN_GROUP = 10;

function quartiles(values: number[]): Quartiles {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.round((sorted.length - 1) * q)] as number;
  return { fast: at(0.25), middle: at(0.5), slow: at(0.75) };
}

/**
 * Les vingt nageurs juste devant et les vingt juste derrière `timeCs` dans le classement de
 * départ, retrouvés dans celui d'arrivée, quelques saisons plus tard.
 */
export function followCohort(
  start: Field,
  end: Field,
  timeCs: number,
  exclude?: string,
): Cohort | null {
  const gap = (s: { timeCs: number }) => Math.abs(s.timeCs - timeCs);
  const all = start.iufs
    .map((iuf, i) => ({ iuf, timeCs: start.times[i] as number }))
    .filter((s) => s.iuf !== exclude && gap(s) <= timeCs * MAX_WIDE_GAP);
  let near = all.filter((s) => gap(s) <= timeCs * MAX_GAP);
  if (near.length < MIN_GROUP)
    near = [...all]
      .sort((a, b) => gap(a) - gap(b))
      .slice(0, MIN_GROUP)
      .sort((a, b) => a.timeCs - b.timeCs);
  const faster = near.filter((s) => s.timeCs < timeCs).slice(-HALF_GROUP);
  const slower = near.filter((s) => s.timeCs >= timeCs).slice(0, HALF_GROUP);
  const group = [...faster, ...slower];
  const [first] = group;
  if (!first) return null;
  const later = new Map(end.iufs.map((iuf, i) => [iuf, end.times[i] as number]));
  const found = group.flatMap((s) => {
    const now = later.get(s.iuf);
    return now === undefined ? [] : [{ now, gain: ((s.timeCs - now) / s.timeCs) * 100 }];
  });
  const enough = found.length >= MIN_STILL;
  // Le quart « rapide » des gains est celui qui a le plus gagné
  const gains = enough ? quartiles(found.map((f) => -f.gain)) : null;
  return {
    count: group.length,
    fromCs: first.timeCs,
    toCs: (group.at(-1) as { timeCs: number }).timeCs,
    still: found.length,
    times: enough ? quartiles(found.map((f) => f.now)) : null,
    gains: gains && { fast: -gains.fast, middle: -gains.middle, slow: -gains.slow },
    improvedPercent: enough ? (found.filter((f) => f.gain > 0).length / found.length) * 100 : null,
  };
}
