import { getCompetition, listCompetitionSwimmers } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SwimmerFilter } from "@/components/swimmer-filter";
import { Notice } from "@/components/ui";
import { getDb } from "@/lib/server";
import { CompetitionHeader } from "../header";

export const revalidate = 300;
export function generateStaticParams() {
  return [];
}
export const metadata: Metadata = { robots: { index: false, follow: false } };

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
          competitionId={id}
          swimmers={swimmers.map((s) => ({
            iuf: s.iuf,
            name: `${s.lastName} ${s.firstName}`,
            meta: [s.birthYear, s.clubName].filter(Boolean).join(" · "),
          }))}
        />
      )}
    </main>
  );
}
