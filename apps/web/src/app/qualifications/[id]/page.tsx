import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QualificationGridView } from "@/components/qualification-grid";
import { PageTitle } from "@/components/ui";
import {
  findInternationalGrid,
  type InternationalGrid,
  SELECTION_CRITERIA_URL,
} from "@/lib/international-grids";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { breadcrumbs, keywords, ORGANIZATION_ID, shareMetadata } from "@/lib/seo";
import { absoluteUrl, JsonLd } from "@/lib/site";

export const revalidate = 86400;
export function generateStaticParams() {
  return [];
}

type Params = Promise<{ id: string }>;
type Grid = Awaited<ReturnType<typeof getQualificationGrids>>[number] | InternationalGrid;

const isInternational = (grid: Grid): grid is InternationalGrid => "scope" in grid;

/** Grille nationale (Extranat) ou internationale (critères de sélection FFN) */
async function findGrid(id: string): Promise<Grid | undefined> {
  return findInternationalGrid(id) ?? (await getQualificationGrids()).find((g) => g.id === id);
}

function describeGrid(grid: Grid) {
  if (isInternational(grid))
    return `Temps de sélection en équipe de France pour les ${grid.name} ${grid.season} (${grid.place}, ${grid.dates}) : les temps à réaliser en bassin de 50 m, par sexe et par épreuve, d'après les critères de la FFN.`;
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
    keywords: [
      "natation",
      isInternational(grid) ? "temps de sélection" : "temps de qualification",
      grid.name,
      "FFN",
    ],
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
  const grid = await findGrid(id);
  if (!grid) return {};
  const title = `Qualifications · ${grid.name}${isInternational(grid) ? ` ${grid.season}` : ""}`;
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
  const grid = await findGrid(id);
  if (!grid) notFound();
  const international = isInternational(grid);
  return (
    <main>
      <JsonLd data={gridDataset(grid)} />
      <JsonLd
        data={breadcrumbs([
          { name: "Grilles de qualification", path: "/qualifications" },
          { name: grid.name, path: `/qualifications/${grid.id}` },
        ])}
      />
      <QualificationGridView
        grid={grid}
        back={{
          href: international ? "/qualifications#international" : "/qualifications",
          label: "Grilles",
        }}
        columnsLabel={international ? "temps" : "âge"}
        footer={international ? <SelectionRules grid={grid} /> : undefined}
      >
        <PageTitle
          sub={
            international ? (
              <>
                {grid.place} · {grid.dates}
                {grid.ages ? ` · ${grid.ages}` : ""} · bassin de 50 m
              </>
            ) : (
              <>
                Saison {grid.season - 1}-{grid.season}
                {grid.poolSize ? ` · temps à réaliser en bassin de ${grid.poolSize} m` : ""}
              </>
            )
          }
        >
          {grid.name}
        </PageTitle>
      </QualificationGridView>
    </main>
  );
}

/** Comment se lit une grille internationale : chaque colonne, les places, la source */
function SelectionRules({ grid }: { grid: InternationalGrid }) {
  return (
    <section className="flex flex-col gap-3 px-4 pb-8">
      <h2 className="eyebrow text-text-muted">Comment être sélectionné</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] text-text-secondary">
        {grid.rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      <p className="text-xs text-text-muted">
        D'après les{" "}
        <a
          href={SELECTION_CRITERIA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          critères de sélection {grid.season} de la FFN
        </a>
        . La sélection reste décidée par le directeur technique national.
      </p>
    </section>
  );
}
