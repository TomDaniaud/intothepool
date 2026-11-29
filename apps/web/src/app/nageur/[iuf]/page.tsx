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
import { CompetitionRow, LiveStrip, SectionTitle } from "@/components/ui";
import {
  categoryLabel,
  formatIsoDate,
  formatShortRange,
  formatTime,
  raceLabel,
} from "@/lib/format";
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

      {upcoming.length > 0 && (
        <CompetitionList title="À venir" iuf={iuf} items={upcoming} empty="" />
      )}
      {/* Section toujours présente, même vide */}
      <CompetitionList title="Compétitions" iuf={iuf} items={past} empty="Aucune compétition." />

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

const PLACE_BG = ["bg-medal-gold", "bg-medal-silver", "bg-medal-bronze"];
const KIND_ORDER: Record<string, number> = { podium: 0, final: 1, record: 2 };

/** Podiums d'abord (du meilleur rang), puis finales, puis records ; les plus récents devant */
function byImportance(a: Moment, b: Moment) {
  const weight = (m: Moment) =>
    Math.min(...m.kinds.map((k) => KIND_ORDER[k] ?? 9)) * 10 +
    (m.kinds.includes("podium") ? (m.race.rank ?? 9) : 0);
  return weight(a) - weight(b) || b.race.date.localeCompare(a.race.date);
}

/**
 * Moments de la saison, en cases : records battus, podiums, finales. Une case de podium prend la
 * couleur de sa médaille. Le classement est celui du tour LiveFFN : par catégorie quand le tour en
 * a une (finale « 15 ans et moins », catégories maîtres), toutes catégories sinon. Les courses en
 * base mènent à leur carte à partager ; les records connus seulement d'Extranat n'en ont pas.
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
  return (
    <section>
      <SectionTitle aside={`saison ${season(since)}`}>Moments</SectionTitle>
      <ul className="grid grid-cols-2 gap-0.5">
        {[...moments].sort(byImportance).map(({ race, kinds, previousBestCs }) => {
          const podium = kinds.includes("podium") && race.rank ? race.rank : null;
          return (
            <li
              key={race.resultId ?? `${race.poolSize}-${race.stroke}-${race.distance}-${race.date}`}
              className="flex odd:[&>*]:pl-4"
            >
              <MomentLink
                href={race.resultId ? `/carte/${race.resultId}` : null}
                className={`flex min-w-0 flex-1 flex-col gap-1 px-3 pt-3 pb-3.5 ${
                  podium ? `${PLACE_BG[podium - 1]} text-ink` : "bg-tile"
                }`}
              >
                <span className="eyebrow truncate">
                  {[
                    podium
                      ? podium === 1
                        ? gender === "F"
                          ? "1re"
                          : "1er"
                        : `${podium}e`
                      : null,
                    kinds.includes("final") ? race.round : null,
                    kinds.includes("record") ? "record" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span className="display-xs truncate uppercase">
                  {raceLabel({ ...race, isRelay: false })}
                </span>
                <span className="flex items-baseline gap-2">
                  <span className="display-m">{formatTime(race.timeCs)}</span>
                  {previousBestCs !== null && (
                    <span
                      className={`text-xs font-extrabold ${podium ? "text-ink" : "text-better-text"}`}
                    >
                      −{formatTime(previousBestCs - race.timeCs)}
                    </span>
                  )}
                </span>
                <span className={`truncate text-xs ${podium ? "text-ink/80" : "text-text-muted"}`}>
                  {[
                    podium ? categoryLabel(race.category) : null,
                    race.location ?? race.competitionName,
                    formatIsoDate(race.date),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </MomentLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** « 2026-09-01 » → « 2026-2027 » */
function season(since: string) {
  const y = Number(since.slice(0, 4));
  return `${y}-${y + 1}`;
}
