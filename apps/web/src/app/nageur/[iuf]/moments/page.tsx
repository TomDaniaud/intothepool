import type { Metadata } from "next";
import { MomentsFilter } from "@/components/moments-filter";
import { byImportance } from "@/components/swimmer-sections";
import { PageTitle } from "@/components/ui";
import { displayName } from "@/lib/format";
import { loadSwimmer, season } from "../data";
import { swimmerMetadata } from "../meta";

// Rendu à chaque demande, sans cache ISR (des dizaines de milliers de fiches, presque jamais
// relues : chaque écriture ISR était perdue). Le CDN garde la page quelques minutes, voir
// next.config.ts
export const dynamic = "force-dynamic";
// Fiches de nageurs (souvent mineurs) : jamais indexées par les moteurs de recherche
export async function generateMetadata({
  params,
}: {
  params: Promise<{ iuf: string }>;
}): Promise<Metadata> {
  return swimmerMetadata((await params).iuf, "moments");
}

/** Tous les moments de la saison d'un nageur, filtrables */
export default async function SwimmerMomentsPage({ params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  const { swimmer, since, moments } = await loadSwimmer(iuf);
  const name = displayName(swimmer.lastName, swimmer.firstName);

  return (
    <main className="pb-6">
      <MomentsFilter
        iuf={iuf}
        moments={[...moments].sort(byImportance)}
        gender={swimmer.gender}
        back={{ href: `/nageur/${iuf}`, label: name }}
      >
        <PageTitle sub={`${name} · saison ${season(since)} : médailles et qualifications`}>
          Moments
        </PageTitle>
      </MomentsFilter>
    </main>
  );
}
