/**
 * Sections de la fiche nageur, en aperçu sur la fiche et en entier sur leur propre page :
 * compétitions, moments de la saison. Sans état : utilisables côté serveur comme dans un
 * composant client (filtres des moments).
 */
import type { MomentKind, MomentRace } from "@intothepool/core/moments";
import { NextRaceStrip } from "@/components/next-race-strip";
import { OwnCardTile } from "@/components/own-swimmer";
import {
  type CardTone,
  CompetitionCard,
  CompetitionList,
  cardClass,
  ITEM_TITLE,
  PoolBadge,
} from "@/components/ui";
import {
  categoryLabel,
  formatIsoDate,
  formatShortRange,
  formatTime,
  raceLabel,
} from "@/lib/format";

export interface CompetitionItem {
  id: string;
  name: string;
  location: string | null;
  level: string;
  poolSize: number | null;
  startDate: string;
  endDate: string | null;
}

/** Compétitions d'un nageur en cartes, chacune vers sa frise ; `live` ajoute le bandeau direct */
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
    <CompetitionList>
      {items.map((c) => (
        <CompetitionCard
          key={c.id}
          href={`/nageur/${iuf}/${c.id}`}
          level={c.level}
          title={c.location ?? c.name}
          subtitle={[c.name, c.poolSize ? `${c.poolSize} m` : null].filter(Boolean).join(" · ")}
          dates={formatShortRange(c.startDate, c.endDate)}
          live={live ? <NextRaceStrip competitionId={c.id} iuf={iuf} /> : undefined}
        />
      ))}
    </CompetitionList>
  );
}

export interface MomentItem {
  race: MomentRace;
  kinds: MomentKind[];
  previousBestCs: number | null;
  /** Championnats auxquels la course qualifie */
  championships?: string[];
}

const PLACE_TONE: CardTone[] = ["gold", "silver", "bronze"];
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
        const tone: CardTone = podium
          ? (PLACE_TONE[podium - 1] ?? "neutral")
          : qualified
            ? "qualified"
            : "neutral";
        // Reflet léger sur la carte
        const className = `flex-1 gap-1 bg-[linear-gradient(135deg,rgb(255_255_255/0.45)_0%,rgb(255_255_255/0)_60%)] ${cardClass(tone)}`;
        const content = (
          <>
            <span className="flex items-baseline justify-between gap-2">
              <span className={`truncate ${ITEM_TITLE}`}>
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
              {race.poolSize ? <PoolBadge size={race.poolSize} /> : null}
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
