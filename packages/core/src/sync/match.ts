/**
 * Rapprochement d'un nageur de résultat avec les participants de la compétition.
 * Nécessaire quand LiveFFN ne publie pas l'IUF dans les résultats (ex. compétitions Maîtres).
 */
import { normalizeSearchText } from "../search";

export interface MatchCandidate {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
  structureId: string | null;
}

export interface MatchQuery {
  lastName: string;
  firstName: string;
  birthYear: number | null;
  structureId: string | null;
}

const key = (lastName: string, firstName: string) =>
  normalizeSearchText(`${lastName} ${firstName}`);

/**
 * Index des participants pour retrouver un IUF.
 * Règle : même nom complet normalisé ET même année ; en cas d'homonymes, le club départage.
 * Si l'ambiguïté persiste, on renvoie null plutôt que de deviner.
 */
export function createSwimmerMatcher(candidates: MatchCandidate[]) {
  const byName = new Map<string, MatchCandidate[]>();
  for (const c of candidates) {
    const k = key(c.lastName, c.firstName);
    byName.set(k, [...(byName.get(k) ?? []), c]);
  }

  return function match(query: MatchQuery): string | null {
    const sameName = byName.get(key(query.lastName, query.firstName)) ?? [];
    const sameYear = sameName.filter(
      (c) => query.birthYear === null || c.birthYear === query.birthYear,
    );
    if (sameYear.length === 1) return sameYear[0]?.iuf ?? null;
    if (sameYear.length > 1 && query.structureId) {
      const sameClub = sameYear.filter((c) => c.structureId === query.structureId);
      if (sameClub.length === 1) return sameClub[0]?.iuf ?? null;
    }
    return null;
  };
}
