import { listSitemapEntries } from "@intothepool/core";
import type { MetadataRoute } from "next";
import { INTERNATIONAL_GRIDS } from "@/lib/international-grids";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb } from "@/lib/server";
import { absoluteUrl } from "@/lib/site";

// Recalculé au plus une fois par jour ; les fiches nageurs n'y figurent pas (souvent des mineurs)
export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const home: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "hourly", priority: 1 },
    { url: absoluteUrl("/decouvrir"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/nouveautes"), changeFrequency: "weekly", priority: 0.3 },
    { url: absoluteUrl("/qualifications"), changeFrequency: "monthly", priority: 0.7 },
  ];
  // Grilles de la saison (nationales en cache un jour, aucune si Extranat est indisponible) et
  // grilles Europe et monde
  const grids = [...(await getQualificationGrids()), ...INTERNATIONAL_GRIDS].map((g) => ({
    url: absoluteUrl(`/qualifications/${g.id}`),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));
  let entries: Awaited<ReturnType<typeof listSitemapEntries>>;
  try {
    entries = await listSitemapEntries(getDb());
  } catch {
    // Build sans base : le plan se remplira au premier recalcul
    return [...home, ...grids];
  }
  return [
    ...home,
    ...grids,
    ...entries.competitions.map((c) => ({
      url: absoluteUrl(`/competition/${c.id}`),
      lastModified: c.updatedAt,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...entries.clubs.map((c) => ({
      url: absoluteUrl(`/club/${encodeURIComponent(c.id)}`),
      lastModified: c.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
  ];
}
