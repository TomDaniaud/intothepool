import { getClub, listClubCompetitions, listClubSwimmers, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  CompetitionCard,
  CompetitionList,
  LiveStrip,
  Notice,
  SectionTitle,
  StatusBadge,
} from "@/components/ui";
import { formatShortRange, humanizeCategories, titleCase } from "@/lib/format";
import { clubBreadcrumbs, clubMetadata, clubPath } from "@/lib/seo-club";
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
  } : engagements, programmes et résultats en direct, médailles et nageurs du club.`;
  return {
    ...clubMetadata(club, {
      title: `${club.name} · club de natation`,
      description,
      path: clubPath(club),
      extraKeywords: ["compétitions du club"],
    }),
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
  const row = (c: (typeof competitions)[number]) => (
    <CompetitionCard
      key={c.id}
      href={`/competition/${c.id}`}
      level={c.level}
      title={c.location ?? c.name}
      subtitle={`${c.swimmers} nageur${c.swimmers > 1 ? "s" : ""} du club · ${c.name}`}
      dates={formatShortRange(c.startDate, c.endDate)}
      live={live.includes(c) ? <LiveStrip>En compétition</LiveStrip> : undefined}
    />
  );

  return (
    <main>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SportsOrganization",
          "@id": `${absoluteUrl(clubPath(club))}#club`,
          name: club.name,
          sport: "Natation",
          url: absoluteUrl(clubPath(club)),
          image: absoluteUrl(`${clubPath(club)}/apercu`),
          ...(club.region
            ? {
                areaServed: club.region,
                address: {
                  "@type": "PostalAddress",
                  addressRegion: club.region,
                  addressCountry: "FR",
                },
              }
            : {}),
          // Compétitions où le club engage des nageurs (participation, pas organisation)
          ...(competitions.length
            ? {
                event: competitions.slice(0, 20).map((c) => ({
                  "@type": "SportsEvent",
                  name: humanizeCategories(c.name),
                  url: absoluteUrl(`/competition/${c.id}`),
                  startDate: c.startDate,
                  endDate: c.endDate ?? c.startDate,
                  sport: "Natation",
                  ...(c.location
                    ? {
                        location: {
                          "@type": "Place",
                          name: titleCase(c.location),
                          address: {
                            "@type": "PostalAddress",
                            addressLocality: titleCase(c.location),
                            addressCountry: "FR",
                          },
                        },
                      }
                    : {}),
                })),
              }
            : {}),
        }}
      />
      <JsonLd data={clubBreadcrumbs(club)} />
      <ClubHeader club={club} view="competitions" swimmers={swimmers.length} />

      {live.length > 0 && (
        <section>
          <SectionTitle aside={<StatusBadge tone="live">Live</StatusBadge>}>
            En compétition
          </SectionTitle>
          <CompetitionList>{live.map(row)}</CompetitionList>
        </section>
      )}
      {upcoming.length > 0 && (
        <section>
          <SectionTitle>À venir</SectionTitle>
          <CompetitionList>{upcoming.map(row)}</CompetitionList>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <SectionTitle>Compétitions</SectionTitle>
          <CompetitionList className="pb-6">{past.map(row)}</CompetitionList>
        </section>
      )}
      {competitions.length === 0 && (
        <Notice>Aucune compétition de ce club n'est encore référencée.</Notice>
      )}
    </main>
  );
}
