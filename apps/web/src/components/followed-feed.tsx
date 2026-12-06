/**
 * Fil d'actualité de Mes nageurs en carrousel : le prochain rendez-vous, puis les médailles,
 * qualifications et records récents des nageurs suivis, chacun vers sa fiche. Les cartes
 * reprennent les couleurs des moments de la fiche nageur (métal, teinte nationale).
 */
import type { FeedItem } from "@intothepool/core";
import { joinNames } from "@intothepool/core";
import Link from "next/link";
import { Carousel } from "@/components/carousel";
import { type CardTone, cardClass, ITEM_TITLE, PoolBadge } from "@/components/ui";
import {
  displayName,
  formatIsoDate,
  formatShortRange,
  formatTime,
  raceLabel,
  titleCase,
} from "@/lib/format";

const PLACE_TONE: CardTone[] = ["gold", "silver", "bronze"];
const MEDAL = ["Médaille d'or", "Médaille d'argent", "Médaille de bronze"];
// Reflet léger, comme les moments de la fiche nageur
const SHEEN = "bg-[linear-gradient(135deg,rgb(255_255_255/0.45)_0%,rgb(255_255_255/0)_60%)]";

/** À poser dans l'emplacement `feature` du PageHeader (fond encre) */
export function FollowedFeed({ items }: { items: FeedItem[] }) {
  if (items.length === 0) return null;
  return (
    <Carousel label="Actualité de mes nageurs" onInk>
      {items.map((item) =>
        item.kind === "upcoming" ? (
          <UpcomingCard key={`up-${item.competition.id}`} item={item} />
        ) : (
          <MomentCard
            key={`${item.swimmer.iuf}-${item.moment.race.resultId ?? item.moment.race.date}`}
            item={item}
          />
        ),
      )}
    </Carousel>
  );
}

/** « Dans 3 jours », « Demain », « Aujourd'hui » */
function countdown(days: number) {
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Demain";
  return `Dans ${days} jours`;
}

/**
 * Même trame que les cartes de moments : qui et quand (compte à rebours en étiquette), où et
 * les dates en gros (à la place de l'épreuve et du temps), la compétition en petit
 */
function UpcomingCard({ item }: { item: Extract<FeedItem, { kind: "upcoming" }> }) {
  const { competition: c, swimmers, days } = item;
  return (
    <Link href={`/competition/${c.id}`} className={`w-full gap-1 ${cardClass("neutral")}`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate font-semibold">
          {joinNames(swimmers.map((s) => s.firstName))}
          {swimmers.length > 1 ? " y nagent" : " y nage"}
        </span>
        <span className="eyebrow shrink-0">{countdown(days)}</span>
      </span>
      <span className="flex items-baseline justify-between gap-2">
        <span className={`truncate ${ITEM_TITLE}`}>
          {c.location ? titleCase(c.location) : c.name}
        </span>
        <span className="figure-m shrink-0">{formatShortRange(c.startDate, c.endDate)}</span>
      </span>
      {c.location ? <span className="truncate text-xs text-text-muted">{c.name}</span> : null}
    </Link>
  );
}

function MomentCard({ item }: { item: Extract<FeedItem, { kind: "moment" }> }) {
  const { swimmer, moment } = item;
  const { race, kinds, previousBestCs, championships } = moment;
  const podium = kinds.includes("podium") && race.rank ? race.rank : null;
  const qualified = kinds.includes("qualification") && championships?.length;
  const tone: CardTone = podium
    ? (PLACE_TONE[podium - 1] ?? "neutral")
    : qualified
      ? "qualified"
      : "neutral";
  const feminine = swimmer.gender === "F";
  const headline = podium
    ? MEDAL[podium - 1]
    : qualified
      ? feminine
        ? "Qualifiée"
        : "Qualifié"
      : "Record battu";
  const muted = podium ? "text-ink/80" : "text-text-muted";

  return (
    <Link href={`/nageur/${swimmer.iuf}`} className={`w-full gap-1 ${SHEEN} ${cardClass(tone)}`}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate font-semibold">
          {displayName(swimmer.lastName, swimmer.firstName)}
        </span>
        <span className="eyebrow shrink-0">{headline}</span>
      </span>
      <span className="flex items-baseline justify-between gap-2">
        <span className={`truncate ${ITEM_TITLE}`}>{raceLabel({ ...race, isRelay: false })}</span>
        <span className="flex shrink-0 items-baseline gap-2">
          <span className="figure-m">{formatTime(race.timeCs)}</span>
          {previousBestCs !== null && (
            <span className={`text-xs font-extrabold ${podium ? "text-ink" : "text-better-text"}`}>
              −{formatTime(previousBestCs - race.timeCs)}
            </span>
          )}
        </span>
      </span>
      <span className="truncate text-xs font-extrabold text-ink">
        {qualified ? championships?.join(" · ") : null}
        {!qualified && kinds.includes("record") && podium ? "Et record personnel" : null}
        {!qualified && !podium && previousBestCs !== null
          ? `Ancien record ${formatTime(previousBestCs)}`
          : null}
      </span>
      <span className="flex items-end justify-between gap-2">
        <span className={`truncate text-xs ${muted}`}>
          {[race.location ?? race.competitionName, formatIsoDate(race.date)]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {race.poolSize ? <PoolBadge size={race.poolSize} /> : null}
      </span>
    </Link>
  );
}
