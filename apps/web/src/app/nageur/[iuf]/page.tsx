import { getSwimmer, getSwimmerCompetitions, todayInParis } from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowButton, ShareButton } from "@/components/follow-button";
import { Chevron, CompetitionRow, LiveBand, PageHeader, SectionTitle } from "@/components/ui";
import { formatShortRange } from "@/lib/format";
import { getDb } from "@/lib/server";

export const revalidate = 300;

// Aucune page générée au build : chacune l'est à la première visite, puis servie depuis le cache
// et régénérée au plus une fois par période de revalidation (protège la base et LiveFFN)
export function generateStaticParams() {
  return [];
}

// Fiches de nageurs (souvent mineurs) : jamais indexées par les moteurs de recherche
export const metadata: Metadata = { robots: { index: false, follow: false } };

function capitalize(word: string) {
  return word.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
}

export default async function SwimmerPage({ params }: { params: Promise<{ iuf: string }> }) {
  const { iuf } = await params;
  if (!/^-?\d+$/.test(iuf)) notFound();
  const db = getDb();
  const swimmer = await getSwimmer(db, iuf);
  if (!swimmer) notFound();
  const competitions = await getSwimmerCompetitions(db, iuf);
  const today = todayInParis();
  const isLive = (c: (typeof competitions)[number]) =>
    c.status !== "frozen" && c.startDate <= today && (c.endDate ?? c.startDate) >= today;
  const live = competitions.find(isLive) ?? null;
  const upcoming = competitions
    .filter((c) => c !== live && (c.endDate ?? c.startDate) >= today && c.status !== "frozen")
    .reverse();
  const past = competitions.filter((c) => c !== live && !upcoming.includes(c));
  // IUF négatif = nageur étranger sans historique FFN : pas de suivi ni de progression
  const ffn = !iuf.startsWith("-");
  const name = `${capitalize(swimmer.firstName)} ${capitalize(swimmer.lastName)}`;

  return (
    <main>
      <PageHeader
        back={{ href: "/recherche", label: "Recherche" }}
        tiles={
          <div className={`grid gap-0.5 ${ffn ? "grid-cols-[1.3fr_1fr_1fr]" : "grid-cols-1"}`}>
            {ffn && <FollowButton iuf={iuf} gender={swimmer.gender} />}
            {ffn && (
              <Link
                href={`/nageur/${iuf}/progression`}
                className="flex min-h-12 items-center justify-center bg-ink-raised px-2 text-[15px] font-semibold text-on-ink"
              >
                Progression
              </Link>
            )}
            <ShareButton title={name} />
          </div>
        }
      >
        <h1 className="display-xl mt-1 uppercase">
          {capitalize(swimmer.firstName)}
          <br />
          {capitalize(swimmer.lastName)}
        </h1>
        <p className="pb-1 text-[15px] text-on-ink-secondary">
          {swimmer.birthYear}
          {swimmer.birthYear && swimmer.club ? " · " : ""}
          {swimmer.club ? (
            <Link href={`/club/${encodeURIComponent(swimmer.club.id)}`} className="underline">
              {swimmer.club.name}
            </Link>
          ) : null}
        </p>
      </PageHeader>

      {live && (
        <section className="flex flex-col gap-0.5 pt-0.5">
          <LiveBand>En compétition · {live.location ?? live.name}</LiveBand>
          <CompetitionRow
            href={`/nageur/${iuf}/${live.id}`}
            level={live.level}
            title={live.location ?? live.name}
            subtitle={live.name}
            dates={formatShortRange(live.startDate, live.endDate)}
            striped
          />
        </section>
      )}

      {ffn && (
        <Link
          href={`/nageur/${iuf}/progression`}
          className="flex items-center justify-between gap-3 border-b border-line px-4 py-4"
        >
          <span className="flex flex-col gap-0.5">
            <span className="display-xs uppercase">Records et progression</span>
            <span className="text-[13px] text-text-muted">
              Meilleurs temps et évolution par épreuve (avec un compte)
            </span>
          </span>
          <Chevron />
        </Link>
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
