import { and, type SQL, sql } from "drizzle-orm";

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

const escapeLike = (v: string) => v.replace(/[\\%_]/g, "\\$&");

/**
 * Score de pertinence d'un texte normalisé, commun aux nageurs, clubs et compétitions, pour
 * classer leurs résultats ensemble : 3 si le texte commence par la recherche, 2 si un de ses
 * mots commence par elle, 1 si tous les mots de la recherche y figurent ; plus la ressemblance
 * trigramme (0 à 1), qui départage et rattrape les fautes de frappe.
 */
export function searchScore(text: SQL, q: string): SQL<number> {
  const e = escapeLike(q);
  return sql<number>`((case when ${text} like ${`${e}%`} then 3
    when ${text} like ${`% ${e}%`} then 2
    when ${containsEvery(text, q)} then 1 else 0 end) + similarity(${text}, ${q}))::float8`;
}

/** Chaque mot de la recherche figure dans le texte, dans n'importe quel ordre */
export function containsEvery(text: SQL, q: string): SQL {
  return and(...q.split(" ").map((w) => sql`${text} like ${`%${escapeLike(w)}%`}`)) as SQL;
}
