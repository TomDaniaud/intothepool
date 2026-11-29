import { getClub, listClubCompetitions, listClubSwimmers, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SwimmerFilter } from "@/components/swimmer-filter";
import { CompetitionRow, LiveBand, PageHeader, SectionTitle } from "@/components/ui";
import { formatShortRange } from "@/lib/format";
import { getDb } from "@/lib/server";

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}
// La liste des nageurs nomme des mineurs : pas d'indexation
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ClubPage({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  if (!/^[\w:.-]{1,64}$/.test(id)) notFound();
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
      <PageHeader back={{ href: "/recherche", label: "Recherche" }}>
        <span className="eyebrow text-on-ink-muted">Club</span>
        <h1 className="display-l uppercase">{club.name}</h1>
        <p className="pb-2 text-[15px] text-on-ink-secondary">
          {[
            club.region,
            `${swimmers.length} nageur${swimmers.length > 1 ? "s" : ""} référencé${swimmers.length > 1 ? "s" : ""}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </PageHeader>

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
      <section>
        <SectionTitle>Nageurs</SectionTitle>
        <SwimmerFilter
          label="Filtrer par nom"
          placeholder="Ex. Martin"
          swimmers={swimmers.map((s) => ({
            iuf: s.iuf,
            name: `${s.lastName} ${s.firstName}`,
            meta: s.birthYear ? String(s.birthYear) : "",
          }))}
        />
      </section>
    </main>
  );
}
