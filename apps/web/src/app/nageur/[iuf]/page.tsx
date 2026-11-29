import {
  computeMoments,
  getStoredHistory,
  getSwimmer,
  getSwimmerCompetitions,
  getSwimmerRaces,
  type Moment,
  seasonStart,
  todayInParis,
} from "@intothepool/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { FollowButton, ShareButton } from "@/components/follow-button";
import { Chevron, CompetitionRow, LiveStrip, PageHeader, SectionTitle } from "@/components/ui";
import { formatIsoDate, formatShortRange, formatTime, raceLabel } from "@/lib/format";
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
  // IUF négatif = nageur étranger sans historique FFN : pas de suivi ni de progression
  const ffn = !iuf.startsWith("-");
  const name = `${capitalize(swimmer.firstName)} ${capitalize(swimmer.lastName)}`;

  return (
    <main>
      <PageHeader
        back={{ href: "/", label: "Accueil" }}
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
      {moments.length > 0 && <Moments moments={moments} gender={swimmer.gender} />}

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

const MAX_MOMENTS = 8;

/** Ligne cliquable vers la carte quand elle existe (course en base), simple ligne sinon */
function MomentLink({
  href,
  className,
  children,
}: {
  href: string | null;
  className: string;
  children: ReactNode;
}) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

/**
 * Moments de la saison : records battus, podiums, finales. Ceux d'une course en base mènent à
 * leur carte à partager ; les records connus seulement d'Extranat n'ont pas de carte.
 */
function Moments({ moments, gender }: { moments: Moment[]; gender: string | null }) {
  const shown = moments.slice(0, MAX_MOMENTS);
  return (
    <section>
      <SectionTitle
        aside={moments.length > MAX_MOMENTS ? `${MAX_MOMENTS} plus récents` : undefined}
      >
        Moments de la saison
      </SectionTitle>
      <ul className="flex flex-col border-t border-line">
        {shown.map(({ race, kinds, previousBestCs }) => (
          <li
            key={race.resultId ?? `${race.poolSize}-${race.stroke}-${race.distance}-${race.date}`}
          >
            <MomentLink
              href={race.resultId ? `/carte/${race.resultId}` : null}
              className="grid grid-cols-[minmax(0,1fr)_auto_24px] items-center gap-3 border-b border-line py-3 pr-3 pl-4"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex flex-wrap gap-1">
                  {kinds.includes("record") && (
                    <span className="eyebrow rounded bg-medal-gold px-1.5 py-0.5 text-ink">
                      Record
                    </span>
                  )}
                  {kinds.includes("podium") && race.rank && (
                    <span
                      className={`eyebrow rounded px-1.5 py-0.5 text-ink ${
                        race.rank === 1
                          ? "bg-medal-gold"
                          : race.rank === 2
                            ? "bg-medal-silver"
                            : "bg-medal-bronze"
                      }`}
                    >
                      {race.rank === 1 ? (gender === "F" ? "1re" : "1er") : `${race.rank}e`}
                    </span>
                  )}
                  {kinds.includes("final") && (
                    <span className="eyebrow rounded bg-tile-strong px-1.5 py-0.5 text-ink">
                      {race.round}
                    </span>
                  )}
                </span>
                <span className="display-xs truncate uppercase">
                  {raceLabel({ ...race, isRelay: false })}
                </span>
                <span className="truncate text-[13px] text-text-muted">
                  {[
                    race.location ?? race.competitionName,
                    race.poolSize ? `${race.poolSize} m` : null,
                    formatIsoDate(race.date),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="flex flex-col items-end">
                <span className="display-s">{formatTime(race.timeCs)}</span>
                {previousBestCs !== null && (
                  <span className="text-xs font-bold text-better-text">
                    −{formatTime(previousBestCs - race.timeCs)}
                  </span>
                )}
              </span>
              {race.resultId ? <Chevron /> : <span />}
            </MomentLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
