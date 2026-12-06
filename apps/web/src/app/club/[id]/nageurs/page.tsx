import { getClub, listClubSwimmers } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SwimmerFilter } from "@/components/swimmer-filter";
import { Notice } from "@/components/ui";
import { titleCase } from "@/lib/format";
import { clubMetadata, clubPath } from "@/lib/seo-club";
import { getDb } from "@/lib/server";
import { ClubHeader, clubIdFrom } from "../header";

// Rendu à chaque demande, sans cache ISR (des dizaines de milliers de fiches, presque jamais
// relues : chaque écriture ISR était perdue). Le CDN garde la page quelques minutes, voir
// next.config.ts
export const dynamic = "force-dynamic";
// La liste des nageurs nomme des mineurs : pas d'indexation, mais le lien partagé a son aperçu
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const noindex = { robots: { index: false, follow: false } };
  const id = clubIdFrom((await params).id);
  const club = id ? await getClub(getDb(), id) : null;
  if (!club) return noindex;
  return {
    ...clubMetadata(club, {
      title: `Nageurs · ${club.name}`,
      description: `Les nageurs du club ${club.name} : compétitions, courses et résultats de chacun.`,
      path: `${clubPath(club)}/nageurs`,
    }),
    ...noindex,
  };
}

export default async function ClubSwimmersPage({ params }: { params: Promise<{ id: string }> }) {
  const id = clubIdFrom((await params).id);
  if (!id) notFound();
  const db = getDb();
  const club = await getClub(db, id);
  if (!club) notFound();
  const swimmers = await listClubSwimmers(db, id);

  return (
    <main>
      <ClubHeader club={club} view="nageurs" swimmers={swimmers.length} />
      {swimmers.length === 0 ? (
        <Notice>Aucun nageur de ce club n'est encore référencé.</Notice>
      ) : (
        <SwimmerFilter
          label="Filtrer par nom"
          placeholder="Ex. Martin"
          swimmers={swimmers.map((s) => ({
            iuf: s.iuf,
            name: titleCase(`${s.lastName} ${s.firstName}`),
            meta: s.birthYear ? String(s.birthYear) : "",
          }))}
        />
      )}
    </main>
  );
}
