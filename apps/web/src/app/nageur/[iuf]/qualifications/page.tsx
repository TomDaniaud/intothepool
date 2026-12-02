import type { Metadata } from "next";
import { QualificationGrids } from "@/components/qualification-summary";
import { PageHeader } from "@/components/ui";
import { displayName } from "@/lib/format";
import { loadSwimmer, season } from "../data";

export const revalidate = 300;
export function generateStaticParams() {
  return [];
}
// Fiches de nageurs (souvent mineurs) : jamais indexées par les moteurs de recherche
export const metadata: Metadata = {
  title: "Qualifications",
  robots: { index: false, follow: false },
};

/** Qualifications de la saison d'un nageur : une grille nage × distance par championnat */
export default async function SwimmerQualificationsPage({
  params,
}: {
  params: Promise<{ iuf: string }>;
}) {
  const { iuf } = await params;
  const { swimmer, since, qualifications } = await loadSwimmer(iuf);
  const name = displayName(swimmer.lastName, swimmer.firstName);

  return (
    <main>
      <PageHeader back={{ href: `/nageur/${iuf}`, label: name }}>
        <h1 className="display-l mt-1 uppercase">Qualifications</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          {name} · saison {season(since)} : chaque épreuve des grilles nationales de la FFN,
          qualifiée ou avec le temps qui manque
        </p>
      </PageHeader>
      <div className="pt-5">
        <QualificationGrids list={qualifications} since={since} />
      </div>
    </main>
  );
}
