import type { Metadata } from "next";
import { MomentsFilter } from "@/components/moments-filter";
import { byImportance } from "@/components/swimmer-sections";
import { Notice, PageHeader } from "@/components/ui";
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
    <main>
      <PageHeader back={{ href: `/nageur/${iuf}`, label: name }}>
        <h1 className="display-l mt-1 uppercase">Moments</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          {name} · saison {season(since)} : médailles et qualifications
        </p>
      </PageHeader>
      <div className="pt-0.5">
        {moments.length === 0 ? (
          <div className="pt-5">
            <Notice>Aucun moment cette saison pour l'instant.</Notice>
          </div>
        ) : (
          <MomentsFilter
            iuf={iuf}
            moments={[...moments].sort(byImportance)}
            gender={swimmer.gender}
          />
        )}
      </div>
    </main>
  );
}
