import { getCompetition, listCompetitionSwimmers } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SwimmerFilter } from "@/components/swimmer-filter";
import { Notice } from "@/components/ui";
import { humanizeCategories, titleCase } from "@/lib/format";
import { competitionMetadata, competitionPlace } from "@/lib/seo-competition";
import { getDb } from "@/lib/server";
import { CompetitionHeader } from "../header";

export const revalidate = 300;
export function generateStaticParams() {
  return [];
}
// La liste nomme des nageurs (souvent mineurs) : jamais indexée, mais le lien a son aperçu
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const noindex = { robots: { index: false, follow: false } };
  const { id } = await params;
  const competition = /^\d+$/.test(id) ? await getCompetition(getDb(), id) : null;
  if (!competition) return noindex;
  const place = competitionPlace(competition) ?? humanizeCategories(competition.name);
  return {
    ...competitionMetadata(competition, {
      title: `Engagés · ${place}`,
      description: `Nageurs engagés à ${humanizeCategories(competition.name)}, ${place} : retrouvez leurs courses, séries et résultats.`,
      path: `/competition/${id}/nageurs`,
      extraKeywords: ["engagés", "liste des nageurs"],
    }),
    ...noindex,
  };
}

export default async function CompetitionSwimmersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const db = getDb();
  const competition = await getCompetition(db, id);
  if (!competition) notFound();
  const swimmers = await listCompetitionSwimmers(db, id);

  return (
    <main>
      <CompetitionHeader competition={competition} view="nageurs" swimmers={swimmers.length} />
      {swimmers.length === 0 ? (
        <Notice>La liste des engagés n'est pas encore connue.</Notice>
      ) : (
        <SwimmerFilter
          suffix={`/${id}`}
          swimmers={swimmers.map((s) => ({
            iuf: s.iuf,
            name: titleCase(`${s.lastName} ${s.firstName}`),
            meta: [s.birthYear, s.clubName ? titleCase(s.clubName) : null]
              .filter(Boolean)
              .join(" · "),
          }))}
        />
      )}
    </main>
  );
}
