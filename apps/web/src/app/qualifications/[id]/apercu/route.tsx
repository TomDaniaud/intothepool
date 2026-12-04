import { LEVEL, ogImage } from "@/lib/og";
import { getQualificationGrids } from "@/lib/qualification-grids";

/** Aperçu d'une grille de qualification quand son lien est partagé (1200 × 630) */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const grid = (await getQualificationGrids()).find((g) => g.id === id);
  if (!grid) return new Response("Not found", { status: 404 });
  const national = LEVEL.NATIONAL as (typeof LEVEL)[string];
  const events = new Set(
    grid.sections.flatMap((s) => s.rows.map((r) => `${r.distance}${r.stroke}`)),
  );
  const ages = new Set(grid.sections.flatMap((s) => s.columns.map((c) => c.label)));
  return ogImage({
    band: [national.bg],
    chip: { label: "Qualifications", bg: national.bg, fg: national.fg },
    eyebrow: `Saison ${grid.season - 1}-${grid.season}`,
    title: [grid.name],
    subtitle: "Les temps à réaliser, par âge et par épreuve",
    stats: [
      ...(grid.poolSize ? [{ value: `${grid.poolSize} m`, label: "bassin" }] : []),
      ...(events.size
        ? [{ value: String(events.size), label: events.size > 1 ? "épreuves" : "épreuve" }]
        : []),
      ...(ages.size
        ? [
            {
              value: String(ages.size),
              label: ages.size > 1 ? "catégories d'âge" : "catégorie d'âge",
            },
          ]
        : []),
    ],
    footer: "D'après les grilles de la FFN",
    frozen: true,
  });
}
