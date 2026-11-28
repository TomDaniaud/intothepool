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

const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export interface LaneIdentity {
  name: string;
  birthYear: number | null;
  structureName: string | null;
  isRelay: boolean;
}

/**
 * Retrouve le résultat d'un couloir de série. Les noms de la page des séries sont parfois
 * abrégés ("MOREL É.L.Z.") : on accepte alors même nom de famille + même année + même club.
 */
export function findLaneResult(
  lane: LaneIdentity,
  results: LiveResult[],
  used: Set<LiveResult>,
): LiveResult | null {
  const laneName = norm(lane.name);
  const club = lane.structureName ? norm(lane.structureName) : null;
  const candidates = results.filter((r) => !used.has(r));
  const pick = (r: LiveResult | undefined) => {
    if (r) used.add(r);
    return r ?? null;
  };
  if (lane.isRelay) {
    return pick(
      candidates.find(
        (r) => club !== null && r.structureName !== null && norm(r.structureName) === club,
      ),
    );
  }
  const exact = candidates.find(
    (r) =>
      norm(`${r.swimmer.lastName} ${r.swimmer.firstName}`) === laneName &&
      (lane.birthYear === null || r.swimmer.birthYear === lane.birthYear),
  );
  if (exact) return pick(exact);
  return pick(
    candidates.find(
      (r) =>
        r.swimmer.lastName !== "" &&
        laneName.startsWith(norm(r.swimmer.lastName)) &&
        r.swimmer.birthYear === lane.birthYear &&
        (club === null || (r.structureName !== null && norm(r.structureName) === club)),
    ),
  );
}

/** "U15" → 15 ans et moins ; "U16 et +" → 16 ans et plus ; sinon inconnu */
export function categoryMatchesAge(category: string | null, age: number | null): boolean | null {
  if (!category || age === null) return null;
  const plus = category.match(/U\s*(\d+)\s*et\s*\+/i);
  if (plus?.[1]) return age >= Number(plus[1]);
  const under = category.match(/U\s*(\d+)/i);
  if (under?.[1]) return age <= Number(under[1]);
  return null;
}
