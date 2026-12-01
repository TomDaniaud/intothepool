import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QualificationGridView } from "@/components/qualification-grid";
import { PageHeader } from "@/components/ui";
import { getQualificationGrids } from "@/lib/qualification-grids";

export const revalidate = 86400;
export function generateStaticParams() {
  return [];
}

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const grid = (await getQualificationGrids()).find((g) => g.id === id);
  return grid
    ? {
        title: `Qualifications · ${grid.name}`,
        description: `Temps de qualification ${grid.name}, saison ${grid.season - 1}-${grid.season}, par âge et par épreuve.`,
      }
    : {};
}

/** Une grille : temps à réaliser et places, par sexe et par âge */
export default async function QualificationGridPage({ params }: { params: Params }) {
  const { id } = await params;
  const grid = (await getQualificationGrids()).find((g) => g.id === id);
  if (!grid) notFound();
  return (
    <main>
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
