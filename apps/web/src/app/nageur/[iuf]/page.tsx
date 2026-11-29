import {
  computeMoments,
  countFollowers,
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
import { Chevron, CompetitionRow, LiveStrip, SectionTitle } from "@/components/ui";
import { formatIsoDate, formatShortRange, formatTime, raceLabel } from "@/lib/format";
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
  const [competitions, races, history, followers] = await Promise.all([
    getSwimmerCompetitions(db, iuf),
    getSwimmerRaces(db, iuf),
    getStoredHistory(db, iuf),
    countFollowers(db, iuf).catch(() => 0),
  ]);
  const since = seasonStart(today);
  const moments = computeMoments(races, history, since);
  const isLive = (c: (typeof competitions)[number]) =>
    c.status !== "frozen" && c.startDate <= today && (c.endDate ?? c.startDate) >= today;
  const live = competitions.find(isLive) ?? null;
  const upcoming = competitions
    .filter((c) => c !== live && (c.endDate ?? c.startDate) >= today && c.status !== "frozen")
    .reverse();
  const past = competitions.filter((c) => c !== live && !upcoming.includes(c));

  return (
    <main>
      <SwimmerHeader iuf={iuf} swimmer={swimmer} followers={followers} />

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

      {moments.length > 0 && <Moments moments={moments} gender={swimmer.gender} since={since} />}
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
function Moments({
  moments,
  gender,
  since,
}: {
  moments: Moment[];
  gender: string | null;
  since: string;
}) {
  const months = groupByMonth(moments);
  return (
    <section>
      <SectionTitle aside={`saison ${season(since)}`}>Moments</SectionTitle>
      {months.map(({ label, items }) => (
        <div key={label}>
          <div className="bg-tile-soft px-4 pt-2.5 pb-2">
            <span className="label-band">{label}</span>
          </div>
          <ul className="flex flex-col">
            {items.map(({ race, kinds, previousBestCs }) => (
              <li
                key={
                  race.resultId ?? `${race.poolSize}-${race.stroke}-${race.distance}-${race.date}`
                }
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
        </div>
      ))}
    </section>
  );
}

const monthFormat = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** Moments regroupés par mois, dans l'ordre reçu (du plus récent au plus ancien) */
function groupByMonth(moments: Moment[]) {
  const groups: Array<{ label: string; items: Moment[] }> = [];
  for (const m of moments) {
    const raw = monthFormat.format(new Date(`${m.race.date.slice(0, 7)}-01T00:00:00Z`));
    const label = raw.charAt(0).toUpperCase() + raw.slice(1);
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(m);
    else groups.push({ label, items: [m] });
  }
  return groups;
}

/** « 2026-09-01 » → « 2026-2027 » */
function season(since: string) {
  const y = Number(since.slice(0, 4));
  return `${y}-${y + 1}`;
}
