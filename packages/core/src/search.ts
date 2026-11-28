/**
 * Normalisation des noms pour la recherche : minuscules, sans accents,
 * ponctuation (tirets, apostrophes) remplacée par des espaces.
 * Appliquée à l'identique à l'indexation et à la requête.
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

export function buildSwimmerSearchName(lastName: string, firstName: string): string {
  return normalizeSearchText(`${lastName} ${firstName}`);
}
