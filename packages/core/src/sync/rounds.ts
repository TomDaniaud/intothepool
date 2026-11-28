/**
 * Clé d'un tour d'épreuve, commune au programme et aux résultats.
 * Le programme dit "200 Nage Libre Dames Finale A U15", les résultats
 * "200 Nage Libre Dames - Finale A U15 : 6-15 ans" : on compare des champs structurés
 * (distance, nage, genre, relais, tour, catégorie) plutôt que des libellés.
 */
import { normalizeSearchText } from "../search";

export interface RaceFields {
  distance: number;
  stroke: string;
  gender: string;
  relayLegs: number | null;
}

export function roundKey(
  race: RaceFields | null,
  round: string | null,
  category: string | null,
  label: string,
): string {
  if (!race) return `label:${normalizeSearchText(label)}`;
  return [
    race.relayLegs ?? 1,
    race.distance,
    race.stroke,
    race.gender,
    normalizeSearchText(round ?? ""),
    normalizeSearchText(category ?? ""),
  ].join("|");
}
