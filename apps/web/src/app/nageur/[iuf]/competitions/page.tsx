import type { Metadata } from "next";
import { CompetitionRows } from "@/components/swimmer-sections";
import { PageHeader, SectionTitle } from "@/components/ui";
import { displayName } from "@/lib/format";
import { loadSwimmer } from "../data";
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
  return swimmerMetadata((await params).iuf, "competitions");
}

/** Toutes les compétitions d'un nageur : en cours, à venir, passées */
export default async function SwimmerCompetitionsPage({
  params,
}: {
  params: Promise<{ iuf: string }>;
}) {
  const { iuf } = await params;
  const { swimmer, live, upcoming, past } = await loadSwimmer(iuf);
  const name = displayName(swimmer.lastName, swimmer.firstName);

  return (
    <main>
      <PageHeader back={{ href: `/nageur/${iuf}`, label: name }}>
        <h1 className="display-l mt-1 uppercase">Compétitions</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">{name}</p>
      </PageHeader>
      {live && (
        <section>
          <SectionTitle>En cours</SectionTitle>
          <CompetitionRows iuf={iuf} items={[live]} live />
        </section>
      )}
      {upcoming.length > 0 && (
        <section>
          <SectionTitle>À venir</SectionTitle>
          <CompetitionRows iuf={iuf} items={upcoming} />
        </section>
      )}
      <section>
        <SectionTitle aside={past.length > 0 ? past.length : undefined}>Passées</SectionTitle>
        {past.length === 0 ? (
          <p className="px-4 text-[0.9375rem] text-text-muted">Aucune compétition.</p>
        ) : (
          <CompetitionRows iuf={iuf} items={past} />
        )}
      </section>
    </main>
  );
}
