import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShareCard } from "@/components/share-card";
import { PageHeader } from "@/components/ui";
import { displayName, raceLabel } from "@/lib/format";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  capitalize,
  cardSummary,
  isResultId,
  loadCard,
} from "@/lib/result-card";
import { shareMetadata } from "@/lib/seo";

// Régénérée au plus toutes les 5 min : la place reste provisoire tant que la compétition
// n'est pas archivée (résultats enregistrés au fil des lectures)
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

type Params = Promise<{ resultId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { resultId } = await params;
  const card = isResultId(resultId) ? await loadCard(resultId) : null;
  if (!card) return { robots: { index: false, follow: false } };
  const title = `${displayName(card.swimmer.lastName, capitalize(card.swimmer.firstName))} · ${raceLabel({ ...card.race, isRelay: false })}`;
  return {
    title,
    description: cardSummary(card),
    // Fiche d'un nageur, souvent mineur : jamais indexée, mais l'aperçu du lien est permis.
    // L'aperçu est l'image paysage ; la story (9:16) est celle qu'on partage et enregistre.
    robots: { index: false, follow: false },
    ...shareMetadata({
      title,
      description: cardSummary(card),
      path: `/carte/${resultId}`,
      image: `/carte/${resultId}/apercu`,
      imageAlt: cardSummary(card),
      type: "article",
    }),
  };
}

export default async function ResultCardPage({ params }: { params: Params }) {
  const { resultId } = await params;
  const card = await loadCard(resultId);
  if (!card) notFound();
  const name = displayName(card.swimmer.lastName, capitalize(card.swimmer.firstName));
  const race = raceLabel({ ...card.race, isRelay: false });
  const imageUrl = `/carte/${resultId}/image`;
  const slug = `${name}-${race}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .toLowerCase();

  return (
    <main>
      <PageHeader
        back={{
          href: `/nageur/${card.swimmer.iuf}/${card.race.competitionId}`,
          label: card.race.location ?? card.race.competitionName,
        }}
      >
        <h1 className="display-l mt-1 uppercase">Carte de résultat</h1>
        <p className="text-[0.9375rem] text-on-ink-secondary">
          {name} · {race}
        </p>
      </PageHeader>

      <div className="flex flex-col gap-4 px-4 pt-5 pb-6">
        {/* biome-ignore lint/performance/noImgElement: image générée, déjà au bon format */}
        <img
          src={imageUrl}
          width={CARD_WIDTH}
          height={CARD_HEIGHT}
          alt={cardSummary(card)}
          className="mx-auto h-auto w-full max-w-[360px] bg-ink shadow-[0_12px_32px_rgba(14,31,51,0.25)]"
        />
        <ShareCard
          imageUrl={imageUrl}
          fileName={`${slug}.png`}
          title={`${name} · ${race}`}
          text={cardSummary(card)}
        />
      </div>
    </main>
  );
}
