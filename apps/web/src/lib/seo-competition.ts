import type { Metadata } from "next";
import { formatShortRange, humanizeCategories, levelLabel, titleCase } from "./format";
import { breadcrumbs, keywords, ORGANIZATION_ID, shareMetadata } from "./seo";
import { absoluteUrl } from "./site";

/** Ce qu'il faut d'une compétition pour la décrire aux moteurs et aux messageries */
export interface CompetitionInfo {
  id: string;
  name: string;
  location: string | null;
  level: string;
  poolSize: number | null;
  startDate: string;
  endDate: string | null;
  imageUrl?: string | null;
}

export const competitionPlace = (c: CompetitionInfo) => (c.location ? titleCase(c.location) : null);

/** « régionale », « nationale »… */
const levelAdjective = (level: string) =>
  `${levelLabel[level]?.toLowerCase() ?? ""}e`.replace(/^e$/, "");

/** Description pour les moteurs : niveau, nom, lieu, dates, bassin */
export function describeCompetition(c: CompetitionInfo) {
  const place = competitionPlace(c);
  return `Programme, séries et résultats de la compétition ${levelAdjective(c.level)} « ${humanizeCategories(c.name)} »${
    place ? ` à ${place}` : ""
  }, ${formatShortRange(c.startDate, c.endDate)}${c.poolSize ? `, bassin de ${c.poolSize} m` : ""}`.replace(
    /\.?$/,
    ".",
  );
}

export function competitionKeywords(c: CompetitionInfo, ...more: string[]) {
  const place = competitionPlace(c);
  const year = c.startDate.slice(0, 4);
  return keywords(
    ...more,
    humanizeCategories(c.name),
    place && `natation ${place}`,
    place && `compétition natation ${place}`,
    c.name.includes(year) ? null : `${humanizeCategories(c.name)} ${year}`,
    `résultats ${humanizeCategories(c.name)}`,
    levelLabel[c.level] && `compétition ${levelAdjective(c.level)} natation`,
    c.poolSize ? `bassin de ${c.poolSize} m` : null,
  );
}

/** Le visuel par défaut de LiveFFN n'apprend rien : l'aperçu généré le remplace */
const ownVisual = (c: CompetitionInfo) =>
  c.imageUrl && !c.imageUrl.includes("visuel_default") ? c.imageUrl : null;

export const competitionImage = (id: string) => `/competition/${id}/apercu`;

/**
 * Métadonnées d'une page de compétition (programme, médailles, épreuve…) : titre, description,
 * mots-clés, aperçu du lien avec l'image générée.
 */
export function competitionMetadata(
  c: CompetitionInfo,
  {
    title,
    description,
    path,
    extraKeywords = [],
  }: { title: string; description: string; path: string; extraKeywords?: string[] },
): Metadata {
  return {
    title,
    description,
    keywords: competitionKeywords(c, ...extraKeywords),
    ...shareMetadata({
      title,
      description,
      path,
      image: competitionImage(c.id),
      imageAlt: `${humanizeCategories(c.name)}${competitionPlace(c) ? `, ${competitionPlace(c)}` : ""}, ${formatShortRange(c.startDate, c.endDate)}`,
    }),
  };
}

/** Balisage schema.org SportsEvent d'une compétition */
export function sportsEvent(c: CompetitionInfo, extra: Record<string, unknown> = {}) {
  const place = competitionPlace(c);
  const url = absoluteUrl(`/competition/${c.id}`);
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    "@id": `${url}#evenement`,
    name: humanizeCategories(c.name),
    description: describeCompetition(c),
    sport: "Natation",
    url,
    inLanguage: "fr-FR",
    startDate: c.startDate,
    endDate: c.endDate ?? c.startDate,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    isAccessibleForFree: true,
    image: [ownVisual(c), absoluteUrl(competitionImage(c.id))].filter(Boolean),
    ...(place
      ? {
          location: {
            "@type": "Place",
            name: c.poolSize ? `Piscine de ${place} (bassin de ${c.poolSize} m)` : place,
            address: {
              "@type": "PostalAddress",
              addressLocality: place,
              addressCountry: "FR",
            },
          },
        }
      : {}),
    // Page de résultats publiée par Intothepool (l'organisateur réel n'est pas connu)
    subjectOf: {
      "@type": "WebPage",
      url,
      publisher: { "@id": ORGANIZATION_ID },
    },
    ...extra,
  };
}

/** Fil d'Ariane : Accueil › Compétition › (sous-page) */
export function competitionBreadcrumbs(c: CompetitionInfo, sub?: { name: string; path: string }) {
  const place = competitionPlace(c) ?? humanizeCategories(c.name);
  return breadcrumbs([{ name: place, path: `/competition/${c.id}` }, ...(sub ? [sub] : [])]);
}
