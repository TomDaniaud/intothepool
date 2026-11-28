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
