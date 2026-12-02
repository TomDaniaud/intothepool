import type { Metadata } from "next";
import { QualificationSummary } from "@/components/qualification-summary";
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

/** Qualifications de la saison d'un nageur face aux grilles nationales, championnat par championnat */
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
          {name} · saison {season(since)} : épreuves qualifiées et à moins de 3 secondes des grilles
          nationales de la FFN
        </p>
      </PageHeader>
      <div className="pt-0.5">
        <QualificationSummary list={qualifications} since={since} />
      </div>
    </main>
  );
}
