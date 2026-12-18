import { INTERNATIONAL_GRIDS } from "@/lib/international-grids";
import { LEVEL, ogImage } from "@/lib/og";
import { getQualificationGrids } from "@/lib/qualification-grids";

/** Aperçu de la liste des grilles de qualification quand son lien est partagé (1200 × 630) */
export async function GET() {
  const grids = [...(await getQualificationGrids()), ...INTERNATIONAL_GRIDS];
  const national = LEVEL.NATIONAL as (typeof LEVEL)[string];
  const season = grids[0]?.season;
  return ogImage({
    band: [national.bg],
    chip: { label: "Qualifications", bg: national.bg, fg: national.fg },
    eyebrow: season ? `Saison ${season - 1}-${season}` : undefined,
    title: ["France, Europe", "et monde"],
    subtitle: "Les temps à réaliser, par épreuve",
    stats: grids.length
      ? [{ value: String(grids.length), label: grids.length > 1 ? "grilles" : "grille" }]
      : [],
    footer: "D'après les grilles de la FFN",
    frozen: true,
  });
}
