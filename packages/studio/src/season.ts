/**
 * Saisons des classements FFN (Extranat). Constaté sur les dates des classements :
 * - jusqu'à 2020 : de septembre à août, nommée par son année de fin ;
 * - 2021 : transition, du 1er septembre 2020 au 31 décembre 2021 ;
 * - depuis 2022 : l'année civile.
 * L'âge d'un nageur dans un classement est l'année de la saison moins son année de naissance.
 */
export const FIRST_RANKING_SEASON = 2004;

export function rankingSeasonOf(date: string): number {
  const year = Number(date.slice(0, 4));
  if (date >= "2022-01-01") return year;
  if (date >= "2020-09-01") return 2021;
  return date.slice(5, 7) >= "09" ? year + 1 : year;
}

export function rankingSeasonBounds(season: number): { start: string; end: string } {
  if (season >= 2022) return { start: `${season}-01-01`, end: `${season}-12-31` };
  if (season === 2021) return { start: "2020-09-01", end: "2021-12-31" };
  return { start: `${season - 1}-09-01`, end: `${season}-08-31` };
}

/** « 2026 », « sept. 2020 – déc. 2021 » ou « 2018-19 » */
export function rankingSeasonLabel(season: number): string {
  if (season >= 2022) return String(season);
  if (season === 2021) return "2020-21";
  return `${season - 1}-${String(season).slice(2)}`;
}

/** Période couverte, en toutes lettres courtes : « janvier à décembre 2026 » */
export function rankingSeasonPeriod(season: number): string {
  if (season >= 2022) return `janvier à décembre ${season}`;
  if (season === 2021) return "septembre 2020 à décembre 2021";
  return `septembre ${season - 1} à août ${season}`;
}

export const ageInSeason = (season: number, birthYear: number) => season - birthYear;
