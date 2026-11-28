/**
 * Rapprochement d'un couloir de la page des séries avec son résultat.
 * La page des séries ne donne pas l'IUF et abrège parfois les noms
 * ("MOREL �.L.Z." pour "MOREL À L'HUISSIER Zoé…", caractère tronqué inclus).
 */

export interface LaneIdentity {
  name: string;
  birthYear: number | null;
  structureName: string | null;
  isRelay: boolean;
}

export interface ResultIdentity {
  lastName: string;
  firstName: string;
  birthYear: number | null;
  structureName: string | null;
}

const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const firstWord = (v: string) => norm(v).split(" ")[0] ?? "";

/**
 * Trouve le résultat d'un couloir parmi ceux pas encore attribués (`used` est complété).
 * 1. nom complet identique (et même année) ;
 * 2. sinon même premier mot du nom de famille, même année et même club ;
 * relais : même club (première équipe non attribuée).
 */
export function matchLaneToResult<R>(
  lane: LaneIdentity,
  results: R[],
  identity: (r: R) => ResultIdentity,
  used: Set<R>,
): R | null {
  const laneName = norm(lane.name);
  const club = lane.structureName ? norm(lane.structureName) : null;
  const free = results.filter((r) => !used.has(r));
  const take = (r: R | undefined) => {
    if (r === undefined) return null;
    used.add(r);
    return r;
  };
  const sameClub = (r: R) => {
    const c = identity(r).structureName;
    return club !== null && c !== null && norm(c) === club;
  };

  if (lane.isRelay) return take(free.find(sameClub));

  const exact = free.find((r) => {
    const id = identity(r);
    return (
      norm(`${id.lastName} ${id.firstName}`) === laneName &&
      (lane.birthYear === null || id.birthYear === lane.birthYear)
    );
  });
  if (exact !== undefined) return take(exact);

  const laneFirst = laneName.split(" ")[0] ?? "";
  return take(
    free.find((r) => {
      const id = identity(r);
      return (
        laneFirst !== "" &&
        firstWord(id.lastName) === laneFirst &&
        id.birthYear === lane.birthYear &&
        (club === null || sameClub(r))
      );
    }),
  );
}
