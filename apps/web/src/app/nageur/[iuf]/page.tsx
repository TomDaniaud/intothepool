import type { Metadata } from "next";
import { ProgressionPreview } from "@/components/progression-preview";
import { QualificationPreview } from "@/components/qualification-preview";
import {
  byImportance,
  CompetitionRows,
  MomentTiles,
  SectionLink,
} from "@/components/swimmer-sections";
import { loadSwimmer, season } from "./data";
import { swimmerMetadata } from "./meta";
import { SwimmerHeader } from "./swimmer-header";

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
  return swimmerMetadata((await params).iuf, "fiche");
}

/** Compétitions passées et moments montrés en aperçu ; le reste est sur la page de la section */
const PAST_PREVIEW = 3;
const MOMENTS_PREVIEW = 4;

/**
 * Fiche nageur : quatre sections en aperçu, Compétitions, Moments, Progression, Qualifications
 * (l'épreuve cible). Toucher le titre d'une section ouvre sa page complète.
 */
export default async function SwimmerPage({ params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  const { swimmer, followers, live, upcoming, past, since, moments } = await loadSwimmer(iuf);
  const total = (live ? 1 : 0) + upcoming.length + past.length;
  // IUF négatif = nageur étranger sans historique FFN : pas de progression
  const ffn = !iuf.startsWith("-");

  return (
    <main className="pb-6">
      <SwimmerHeader iuf={iuf} swimmer={swimmer} followers={followers} />

      <section>
        <SectionLink href={`/nageur/${iuf}/competitions`} aside={total > 0 ? total : undefined}>
          Compétitions
        </SectionLink>
        {total === 0 ? (
          <p className="px-4 text-[0.9375rem] text-text-muted">Aucune compétition.</p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {live && <CompetitionRows iuf={iuf} items={[live]} live />}
            {/* La plus proche des compétitions à venir, puis les dernières passées */}
            <CompetitionRows iuf={iuf} items={upcoming.slice(0, 1)} />
            <CompetitionRows iuf={iuf} items={past.slice(0, PAST_PREVIEW)} />
          </div>
        )}
      </section>

      {moments.length > 0 && (
        <section>
          <SectionLink href={`/nageur/${iuf}/moments`} aside={`saison ${season(since)}`}>
            Moments
          </SectionLink>
          <MomentTiles
            iuf={iuf}
            moments={[...moments].sort(byImportance).slice(0, MOMENTS_PREVIEW)}
            gender={swimmer.gender}
          />
        </section>
      )}

      {ffn && (
        <section>
          <SectionLink href={`/nageur/${iuf}/progression`}>Progression</SectionLink>
          <ProgressionPreview iuf={iuf} />
        </section>
      )}

      {/* Grilles nationales françaises : pas pour un nageur étranger sans historique FFN */}
      {ffn && (
        <section>
          <SectionLink href={`/nageur/${iuf}/qualifications`}>Qualifications</SectionLink>
          <QualificationPreview iuf={iuf} />
        </section>
      )}
    </main>
  );
}
