import type { Result } from "@intothepool/ffn";

/** Résultat allégé renvoyé au navigateur (pas de club, pas de remarque) */
export interface LiveResult {
  rank: number | null;
  status: Result["status"];
  statusDetail: string | null;
  timeCs: number | null;
  points: number | null;
  qualification: string | null;
  horsConcours: boolean;
  /** Club ou équipe (sert à associer un couloir de la série à son résultat) */
  structureName: string | null;
  swimmer: { iuf: string | null; lastName: string; firstName: string; birthYear: number | null };
  splits: Array<{ distance: number; cumulativeCs: number }>;
  relayLegs: Array<{
    order: number;
    legTimeCs: number | null;
    swimmer: { iuf: string | null; lastName: string; firstName: string; birthYear: number | null };
  }>;
}

export interface LiveRoundResults {
  label: string;
  rankedCount: number;
  results: LiveResult[];
  /**
   * Classements du même tour par catégorie d'âge, quand LiveFFN les sépare (Maîtres : C1, C2…,
   * relais R1, R2…) alors que le programme et les engagements n'ont qu'une ligne par épreuve.
   * Le tour demandé peut alors être vide ou porter une autre catégorie que celle du nageur.
   */
  categories?: LiveRoundResults[];
}

/** Tous les résultats du tour, toutes catégories confondues (rapprochement des couloirs) */
export function allRoundResults(round: LiveRoundResults | null): LiveResult[] {
  if (!round) return [];
  if (!round.categories?.length) return round.results;
  return round.categories.flatMap((c) => c.results);
}

/**
 * Classement à montrer : celui qui contient le nageur cherché (tour demandé d'abord, puis les
 * autres catégories), sinon le tour demandé s'il a des résultats, sinon la première catégorie.
 */
export function roundContaining(
  round: LiveRoundResults | null,
  contains: ((r: LiveResult) => boolean) | null,
): LiveRoundResults | null {
  if (!round) return null;
  const groups = [round, ...(round.categories ?? [])];
  const found = contains ? groups.find((g) => g.results.some(contains)) : undefined;
  if (found) return found;
  if (round.results.length > 0) return round;
  return round.categories?.[0] ?? null;
}

const person = (s: Result["swimmer"]) => ({
  iuf: s.iuf,
  lastName: s.lastName,
  firstName: s.firstName,
  birthYear: s.birthYear,
});

export function slimResult(r: Result): LiveResult {
  return {
    rank: r.rank,
    status: r.status,
    statusDetail: r.statusDetail,
    timeCs: r.timeCs,
    points: r.points,
    qualification: r.qualification,
    horsConcours: r.horsConcours,
    structureName: r.structure?.name ?? null,
    swimmer: person(r.swimmer),
    splits: r.splits.map((s) => ({ distance: s.distance, cumulativeCs: s.cumulativeCs })),
    relayLegs: r.relayLegs.map((l) => ({
      order: l.order,
      legTimeCs: l.legTimeCs,
      swimmer: person(l.swimmer),
    })),
  };
}
