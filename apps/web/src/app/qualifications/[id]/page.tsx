import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QualificationGridView } from "@/components/qualification-grid";
import { PageHeader } from "@/components/ui";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { breadcrumbs, keywords, ORGANIZATION_ID, shareMetadata } from "@/lib/seo";
import { absoluteUrl, JsonLd } from "@/lib/site";

export const revalidate = 86400;
export function generateStaticParams() {
  return [];
}

type Params = Promise<{ id: string }>;
type Grid = Awaited<ReturnType<typeof getQualificationGrids>>[number];

function describeGrid(grid: Grid) {
  return `Temps de qualification ${grid.name}, saison ${grid.season - 1}-${grid.season} : les temps à réaliser${
    grid.poolSize ? ` en bassin de ${grid.poolSize} m` : ""
  }, par sexe, par âge et par épreuve, et le nombre de places.`;
}

/** Balisage schema.org Dataset : une grille est un jeu de données publié par la FFN */
function gridDataset(grid: Grid) {
  const url = absoluteUrl(`/qualifications/${grid.id}`);
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: `Grille de qualification ${grid.name} ${grid.season - 1}-${grid.season}`,
    description: describeGrid(grid),
    url,
    inLanguage: "fr-FR",
    temporalCoverage: `${grid.season - 1}-09-01/${grid.season}-08-31`,
    keywords: ["natation", "temps de qualification", grid.name, "FFN"],
    creator: {
      "@type": "SportsOrganization",
      name: "Fédération Française de Natation",
      url: "https://www.ffnatation.fr",
    },
    publisher: { "@id": ORGANIZATION_ID },
    isAccessibleForFree: true,
    variableMeasured: ["Temps à réaliser", "Nombre de places", "Âge", "Épreuve"],
    image: absoluteUrl(`/qualifications/${grid.id}/apercu`),
  };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const grid = (await getQualificationGrids()).find((g) => g.id === id);
  if (!grid) return {};
  const title = `Qualifications · ${grid.name}`;
  const description = describeGrid(grid);
  return {
    title,
    description,
    alternates: { canonical: `/qualifications/${id}` },
    keywords: keywords(
      `temps de qualification ${grid.name}`,
      `grille de qualification ${grid.name}`,
      `${grid.name} ${grid.season}`,
      `temps qualificatifs saison ${grid.season - 1}-${grid.season}`,
      grid.poolSize ? `bassin de ${grid.poolSize} m` : null,
      "grilles FFN",
    ),
    ...shareMetadata({
      title,
      description,
      path: `/qualifications/${id}`,
      image: `/qualifications/${id}/apercu`,
      imageAlt: `Grille de qualification ${grid.name}, saison ${grid.season - 1}-${grid.season}`,
    }),
  };
}

/** Une grille : temps à réaliser et places, par sexe et par âge */
export default async function QualificationGridPage({ params }: { params: Params }) {
  const { id } = await params;
  const grid = (await getQualificationGrids()).find((g) => g.id === id);
  if (!grid) notFound();
  return (
    <main>
      <JsonLd data={gridDataset(grid)} />
      <JsonLd
        data={breadcrumbs([
          { name: "Grilles de qualification", path: "/qualifications" },
          { name: grid.name, path: `/qualifications/${grid.id}` },
        ])}
      />
      <PageHeader back={{ href: "/qualifications", label: "Grilles" }}>
        <h1 className="display-l mt-1 uppercase">{grid.name}</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          Saison {grid.season - 1}-{grid.season}
          {grid.poolSize ? ` · temps à réaliser en bassin de ${grid.poolSize} m` : ""}
        </p>
      </PageHeader>
      <QualificationGridView grid={grid} />
    </main>
  );
}
