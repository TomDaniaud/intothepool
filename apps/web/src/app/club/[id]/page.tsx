import { getClub, listClubCompetitions, listClubSwimmers, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompetitionRow, LiveBand, Notice, SectionTitle } from "@/components/ui";
import { formatShortRange } from "@/lib/format";
import { getDb } from "@/lib/server";
import { absoluteUrl, JsonLd } from "@/lib/site";
import { ClubHeader, clubIdFrom } from "./header";

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

// Les compétitions du club ne nomment personne : page indexable (pas la liste des nageurs)
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const id = clubIdFrom((await params).id);
  const club = id ? await getClub(getDb(), id) : null;
  if (!club) return {};
  const description = `Compétitions de natation du club ${club.name}${
    club.region ? ` (${club.region})` : ""
  } : engagements, programmes et résultats.`;
  return {
    title: club.name,
    description,
    alternates: { canonical: `/club/${encodeURIComponent(club.id)}` },
    // Les équipes étrangères n'ont qu'une page de passage
    ...(club.kind === "club" ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function ClubPage({ params }: { params: Promise<{ id: string }> }) {
  const id = clubIdFrom((await params).id);
  if (!id) notFound();
  const db = getDb();
  const club = await getClub(db, id);
  if (!club) notFound();
  const [swimmers, competitions] = await Promise.all([
    listClubSwimmers(db, id),
    listClubCompetitions(db, id),
  ]);
  const today = todayInParis();
  const live = competitions.filter(
    (c) => c.status !== "frozen" && c.startDate <= today && (c.endDate ?? c.startDate) >= today,
  );
  const upcoming = competitions
    .filter((c) => c.startDate > today && c.status !== "frozen")
    .reverse();
  const past = competitions.filter((c) => !live.includes(c) && !upcoming.includes(c));
  const row = (c: (typeof competitions)[number], i: number) => (
    <CompetitionRow
      key={c.id}
      href={`/competition/${c.id}`}
      level={c.level}
      title={c.location ?? c.name}
      subtitle={`${c.swimmers} nageur${c.swimmers > 1 ? "s" : ""} du club · ${c.name}`}
      dates={formatShortRange(c.startDate, c.endDate)}
      striped={i % 2 === 0}
    />
  );

  return (
    <main>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SportsOrganization",
          name: club.name,
          sport: "Natation",
          url: absoluteUrl(`/club/${encodeURIComponent(club.id)}`),
          ...(club.region ? { areaServed: club.region } : {}),
        }}
      />
      <ClubHeader club={club} view="competitions" swimmers={swimmers.length} />

      {live.length > 0 && (
        <section className="flex flex-col gap-0.5 pt-0.5">
          <LiveBand>En compétition</LiveBand>
          {live.map(row)}
        </section>
      )}
      {upcoming.length > 0 && (
        <section>
          <SectionTitle>À venir</SectionTitle>
          <div className="flex flex-col gap-0.5">{upcoming.map(row)}</div>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <SectionTitle>Compétitions</SectionTitle>
          <div className="flex flex-col gap-0.5">{past.map(row)}</div>
        </section>
      )}
      {competitions.length === 0 && (
        <Notice>Aucune compétition de ce club n'est encore référencée.</Notice>
      )}
    </main>
  );
}
