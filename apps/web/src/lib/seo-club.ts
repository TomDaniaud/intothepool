import type { Metadata } from "next";
import { breadcrumbs, keywords, shareMetadata } from "./seo";

export interface ClubInfo {
  id: string;
  name: string;
  region: string | null;
}

export const clubPath = (c: ClubInfo) => `/club/${encodeURIComponent(c.id)}`;

/** Métadonnées d'une page de club : titre, description, mots-clés, aperçu du lien */
export function clubMetadata(
  c: ClubInfo,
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
    keywords: keywords(
      ...extraKeywords,
      c.name,
      `${c.name} natation`,
      `résultats ${c.name}`,
      c.region && `club de natation ${c.region}`,
      c.region && `natation ${c.region}`,
    ),
    ...shareMetadata({
      title,
      description,
      path,
      image: `${clubPath(c)}/apercu`,
      imageAlt: `${c.name}${c.region ? `, ${c.region}` : ""} : compétitions de natation`,
    }),
  };
}

export const clubBreadcrumbs = (c: ClubInfo, sub?: { name: string; path: string }) =>
  breadcrumbs([{ name: c.name, path: clubPath(c) }, ...(sub ? [sub] : [])]);
