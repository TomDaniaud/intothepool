import {
  computeMoments,
  getStoredHistory,
  getSwimmer,
  getSwimmerCompetitions,
  getSwimmerRaces,
  seasonStart,
  todayInParis,
} from "@intothepool/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompetitionRow, LiveStrip, SectionTitle } from "@/components/ui";
import { formatShortRange } from "@/lib/format";
import { getDb } from "@/lib/server";
import { SwimmerHeader } from "./swimmer-header";

export const revalidate = 300;

// Aucune page générée au build : chacune l'est à la première visite, puis servie depuis le cache
// et régénérée au plus une fois par période de revalidation (protège la base et LiveFFN)
export function generateStaticParams() {
  return [];
}

// Fiches de nageurs (souvent mineurs) : jamais indexées par les moteurs de recherche
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function SwimmerPage({ params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^-?\d+$/.test(iuf)) notFound();
  const db = getDb();
  const swimmer = await getSwimmer(db, iuf);
  if (!swimmer) notFound();
  const today = todayInParis();
  const [competitions, races, history] = await Promise.all([
    getSwimmerCompetitions(db, iuf),
    getSwimmerRaces(db, iuf),
    getStoredHistory(db, iuf),
  ]);
  const moments = computeMoments(races, history, seasonStart(today));
  const isLive = (c: (typeof competitions)[number]) =>
    c.status !== "frozen" && c.startDate <= today && (c.endDate ?? c.startDate) >= today;
  const live = competitions.find(isLive) ?? null;
  const upcoming = competitions
    .filter((c) => c !== live && (c.endDate ?? c.startDate) >= today && c.status !== "frozen")
    .reverse();
  const past = competitions.filter((c) => c !== live && !upcoming.includes(c));

  return (
    <main>
      <SwimmerHeader iuf={iuf} swimmer={swimmer} tab="competitions" momentCount={moments.length} />

      {live && (
        <section>
          <SectionTitle>En cours</SectionTitle>
          <CompetitionRow
            href={`/nageur/${iuf}/${live.id}`}
            level={live.level}
            title={live.location ?? live.name}
            subtitle={live.name}
            dates={formatShortRange(live.startDate, live.endDate)}
            striped
          />
          <LiveStrip>En compétition</LiveStrip>
        </section>
      )}

      <CompetitionList
        title="À venir"
        iuf={iuf}
        items={upcoming}
        empty="Aucune compétition à venir."
      />
      <CompetitionList
        title="Compétitions"
        iuf={iuf}
        items={past}
        empty="Aucune compétition passée référencée."
      />
    </main>
  );
}

function CompetitionList({
  title,
  iuf,
  items,
  empty,
}: {
  title: string;
  iuf: string;
  items: Awaited<ReturnType<typeof getSwimmerCompetitions>>;
  empty: string;
}) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      {items.length === 0 ? (
        <p className="px-4 text-[15px] text-text-muted">{empty}</p>
      ) : (
        <div className="flex flex-col gap-0.5">
          {items.map((c, i) => (
            <CompetitionRow
              key={c.id}
              href={`/nageur/${iuf}/${c.id}`}
              level={c.level}
              title={c.location ?? c.name}
              subtitle={[c.name, c.poolSize ? `${c.poolSize} m` : null].filter(Boolean).join(" · ")}
              dates={formatShortRange(c.startDate, c.endDate)}
              striped={i % 2 === 0}
            />
          ))}
        </div>
      )}
    </section>
  );
}
