/**
 * Sections de la fiche nageur, en aperçu sur la fiche et en entier sur leur propre page :
 * compétitions, moments de la saison. Sans état : utilisables côté serveur comme dans un
 * composant client (filtres des moments).
 */
import type { MomentKind, MomentRace } from "@intothepool/core/moments";
import Link from "next/link";
import type { ReactNode } from "react";
import { OwnCardTile } from "@/components/own-swimmer";
import { Chevron, CompetitionRow, LiveStrip } from "@/components/ui";
import {
  categoryLabel,
  formatIsoDate,
  formatShortRange,
  formatTime,
  raceLabel,
} from "@/lib/format";

/** Titre de section cliquable : ouvre la page complète de la section */
export function SectionLink({
  href,
  children,
  aside,
}: {
  href: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 px-4 pt-5 pb-2.5">
      <h2 className="display-s uppercase">{children}</h2>
      <span className="flex shrink-0 items-center gap-1 text-[0.8125rem] font-bold text-text-secondary">
        {/* Toujours souligné : la section s'ouvre en entier. L'info utile, sinon « Voir tout » */}
        <span className="text-ink underline underline-offset-2">{aside ?? "Voir tout"}</span>
        <Chevron className="text-ink" />
      </span>
    </Link>
  );
}

export interface CompetitionItem {
  id: string;
  name: string;
  location: string | null;
  level: string;
  poolSize: number | null;
  startDate: string;
  endDate: string | null;
}

/** Lignes de compétitions d'un nageur, chacune vers sa frise ; `live` ajoute le bandeau direct */
export function CompetitionRows({
  iuf,
  items,
  live = false,
}: {
  iuf: string;
  items: CompetitionItem[];
  live?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5 px-3">
      {items.map((c, i) => (
        <div key={c.id} className="flex flex-col overflow-hidden rounded-md">
          <CompetitionRow
            href={`/nageur/${iuf}/${c.id}`}
            level={c.level}
            title={c.location ?? c.name}
            subtitle={[c.name, c.poolSize ? `${c.poolSize} m` : null].filter(Boolean).join(" · ")}
            dates={formatShortRange(c.startDate, c.endDate)}
            striped={live || i % 2 === 0}
          />
          {live && <LiveStrip>En compétition</LiveStrip>}
        </div>
      ))}
    </div>
  );
}

export interface MomentItem {
  race: MomentRace;
  kinds: MomentKind[];
  previousBestCs: number | null;
  /** Championnats auxquels la course qualifie */
  championships?: string[];
}

const PLACE_BG = ["bg-medal-gold", "bg-medal-silver", "bg-medal-bronze"];
/**
 * Médailles d'abord (de l'or au bronze), puis qualifications ; à importance égale, les plus
 * récents devant
 */
export function byImportance(a: MomentItem, b: MomentItem) {
  const weight = (m: MomentItem) => (m.kinds.includes("podium") ? (m.race.rank ?? 3) : 4);
  return weight(a) - weight(b) || b.race.date.localeCompare(a.race.date);
}

/**
 * Moments en cases : médailles et qualifications aux championnats, avec la finale et le record
 * battu en étiquettes. Une case de médaille prend la couleur de son métal, une qualification la
 * teinte nationale. La place est celle du tour LiveFFN : par catégorie quand le tour en a une,
 * toutes catégories sinon. Pour son propre nageur, chaque moment en base mène à sa carte.
 */
export function MomentTiles({
  iuf,
  moments,
  gender,
}: {
  iuf: string;
  moments: MomentItem[];
  gender: string | null;
}) {
  return (
    <ul className="grid grid-cols-2 gap-1.5 px-3">
      {moments.map(({ race, kinds, previousBestCs, championships }) => {
        const podium = kinds.includes("podium") && race.rank ? race.rank : null;
        const qualified = kinds.includes("qualification") && championships?.length;
        // Médaille : couleur du métal ; qualification : teinte du niveau national
        const className = `flex min-w-0 flex-1 flex-col gap-1 rounded-md bg-[linear-gradient(135deg,rgb(255_255_255/0.45)_0%,rgb(255_255_255/0)_60%)] px-3 pt-3 pb-3.5 ${
          podium ? `${PLACE_BG[podium - 1]} text-ink` : qualified ? "bg-level-nat-tint" : "bg-tile"
        }`;
        const content = (
          <>
            <span className="flex items-baseline justify-between gap-2">
              <span className="display-xs truncate font-medium">
                {raceLabel({ ...race, isRelay: false })}
              </span>
              <span className="shrink-0 text-[0.8125rem]">
                {[
                  podium ? (podium === 1 ? (gender === "F" ? "1re" : "1er") : `${podium}e`) : null,
                  qualified ? "qualifié" : null,
                  kinds.includes("final") ? race.round : null,
                  kinds.includes("record") ? "record" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <span className="flex items-baseline gap-2">
              <span className="figure-m">{formatTime(race.timeCs)}</span>
              {previousBestCs !== null && (
                <span
                  className={`text-xs font-extrabold ${podium ? "text-ink" : "text-better-text"}`}
                >
                  −{formatTime(previousBestCs - race.timeCs)}
                </span>
              )}
            </span>
            {qualified ? (
              <span className="truncate text-xs font-extrabold text-ink">
                {championships?.join(" · ")}
              </span>
            ) : null}
            <span className="flex items-end justify-between gap-2">
              <span className={`truncate text-xs ${podium ? "text-ink/80" : "text-text-muted"}`}>
                {[
                  podium ? categoryLabel(race.category) : null,
                  race.location ?? race.competitionName,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {" · "}
                {/* Date courte sur mobile (22/11/26), longue au-delà */}
                <span className="sm:hidden">
                  {race.date.slice(8, 10)}/{race.date.slice(5, 7)}/{race.date.slice(2, 4)}
                </span>
                <span className="hidden sm:inline">{formatIsoDate(race.date)}</span>
              </span>
              {/* Bassin en sigle, encadré */}
              {race.poolSize ? (
                <span className="shrink-0 rounded border border-ink px-1 text-[0.6875rem] leading-4 font-semibold">
                  {race.poolSize} m
                </span>
              ) : null}
            </span>
          </>
        );
        return (
          <li
            key={race.resultId ?? `${race.poolSize}-${race.stroke}-${race.distance}-${race.date}`}
            className="flex"
          >
            {/* La carte à partager : son propre nageur ; tout moment est une médaille ou une
                qualification */}
            <OwnCardTile iuf={iuf} resultId={race.resultId} className={className}>
              {content}
            </OwnCardTile>
          </li>
        );
      })}
    </ul>
  );
}
