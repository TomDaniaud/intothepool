import type { Metadata } from "next";
import { ProgressionPreview } from "@/components/progression-preview";
import { QualificationSummary, qualifiedCount } from "@/components/qualification-summary";
import {
  byImportance,
  CompetitionRows,
  MomentTiles,
  SectionLink,
} from "@/components/swimmer-sections";
import { loadSwimmer, season } from "./data";
import { SwimmerHeader } from "./swimmer-header";

export const revalidate = 300;

// Aucune page générée au build : chacune l'est à la première visite, puis servie depuis le cache
// et régénérée au plus une fois par période de revalidation (protège la base et LiveFFN)
export function generateStaticParams() {
  return [];
}

// Fiches de nageurs (souvent mineurs) : jamais indexées par les moteurs de recherche
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Compétitions passées, moments et épreuves par championnat montrés en aperçu ; le reste est
 * sur la page de la section */
const PAST_PREVIEW = 3;
const MOMENTS_PREVIEW = 4;
const QUALIFICATIONS_PREVIEW = 3;

/**
 * Fiche nageur : quatre sections en aperçu, Compétitions, Moments, Qualifications, Progression.
 * Toucher le titre d'une section ouvre sa page complète.
 */
export default async function SwimmerPage({ params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  const { swimmer, followers, live, upcoming, past, since, moments, qualifications } =
    await loadSwimmer(iuf);
  const qualified = qualifiedCount(qualifications);
  const total = (live ? 1 : 0) + upcoming.length + past.length;
  // IUF négatif = nageur étranger sans historique FFN : pas de progression
  const ffn = !iuf.startsWith("-");

  return (
    <main>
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

      {/* Grilles nationales françaises : pas pour un nageur étranger sans historique FFN */}
      {ffn && (
        <section>
          <SectionLink
            href={`/nageur/${iuf}/qualifications`}
            aside={qualified > 0 ? `${qualified} qualif${qualified > 1 ? "s" : ""}` : undefined}
          >
            Qualifications
          </SectionLink>
          <QualificationSummary
            list={qualifications}
            since={since}
            limit={QUALIFICATIONS_PREVIEW}
          />
        </section>
      )}

      {ffn && (
        <section>
          <SectionLink href={`/nageur/${iuf}/progression`}>Progression</SectionLink>
          <ProgressionPreview iuf={iuf} />
        </section>
      )}
    </main>
  );
}
