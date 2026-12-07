"use client";

import {
  type AgeCategory,
  matchLaneToResult,
  type Round,
  type RoundEvent,
} from "@intothepool/ffn/pure";
import { useEffect, useMemo, useState } from "react";
import { useLiveTick } from "@/components/auto-refresh";
import { EventView } from "@/components/event-view";
import { Sheet } from "@/components/sheet";
import { ResultTime } from "@/components/timeline-row";
import { SkeletonLine } from "@/components/ui";
import { categoryLabel, formatTime, raceLabel, statusLabel } from "@/lib/format";
import { type LiveResult, type LiveRoundResults, roundContaining } from "@/lib/live-results";

/** Un tour d'épreuve, sérialisable (dates en ISO) */
export interface RoundData {
  eventId: string;
  competitionId: string;
  /** Temps d'engagement du nageur (pour colorer le résultat : mieux ou moins bien) */
  entryTimeCs: number | null;
  round: string | null;
  category: string | null;
  time: string | null;
  startsAt: string | null;
  swum: boolean;
  heatsPublished: boolean;
  /** Série et couloir du nageur s'ils sont connus (engagement LiveFFN) */
  heat: number | null;
  lane: number | null;
  distance: number;
  stroke: string;
  gender: string;
  isRelay: boolean;
  roundInfo: Round | null;
  categoryInfo: AgeCategory | null;
}

export interface SwimmerRef {
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
}

interface CardProps {
  root: RoundData;
  swimmer: SwimmerRef;
  /** Niveau de la compétition (couleur du nageur suivi dans la série) */
  level: string;
  /**
   * Temps de référence du soulignement : par défaut l'engagement ; pour une finale ou une
   * demi-finale, le temps du tour qui a qualifié
   */
  reference?: { timeCs: number | null; label: string };
}

export const toEvent = (r: RoundData): RoundEvent & { data: RoundData } => ({
  id: r.eventId,
  distance: r.distance,
  stroke: r.stroke,
  gender: r.gender,
  isRelay: r.isRelay,
  roundInfo: r.roundInfo,
  categoryInfo: r.categoryInfo,
  startsAt: r.startsAt ? new Date(r.startsAt) : null,
  data: r,
});

const identity = (r: LiveResult) => ({
  lastName: r.swimmer.lastName,
  firstName: r.swimmer.firstName,
  birthYear: r.swimmer.birthYear,
  structureName: r.structureName,
});

function ordinal(n: number, gender: string) {
  return `${n}${n === 1 ? (gender === "F" ? "re" : "er") : "e"}`;
}

/** Résultat du nageur dans un tour (individuel ou relais) */
export function findMine(round: LiveRoundResults | null, swimmer: SwimmerRef) {
  if (!round) return null;
  const me = {
    lastName: swimmer.lastName,
    firstName: swimmer.firstName,
    birthYear: swimmer.birthYear,
  };
  const isMe = (s: LiveResult["swimmer"]) =>
    (s.iuf !== null && s.iuf === swimmer.iuf) ||
    matchLaneToResult(
      {
        name: `${s.lastName} ${s.firstName}`,
        birthYear: s.birthYear,
        structureName: null,
        isRelay: false,
      },
      [me],
      (x) => ({ ...x, structureName: null }),
      new Set(),
    ) !== null;
  const mine = (r: LiveResult) =>
    r.relayLegs.length > 0 ? r.relayLegs.some((l) => isMe(l.swimmer)) : isMe(r.swimmer);
  // Classement de sa catégorie d'âge quand LiveFFN en sépare plusieurs (Maîtres)
  const group = roundContaining(round, mine);
  const result = group?.results.find(mine);
  if (!group || !result) return null;
  const leg = result.relayLegs.find((l) => isMe(l.swimmer));
  return {
    result,
    leg: leg ? (leg.order as number | null) : null,
    legTimeCs: leg ? leg.legTimeCs : null,
    rankedCount: group.rankedCount,
  };
}

/** Un tour reste « en direct » 4 h après son départ : ses résultats sont relus chaque minute */
const LIVE_WINDOW_MS = 4 * 60 * 60 * 1000;

/**
 * Résultats d'un tour nagé, relus chaque minute tant qu'il est en direct. `loading` : la
 * première lecture n'a pas encore répondu (place réservée pour le temps).
 */
export function useRoundResults(round: RoundData) {
  const [results, setResults] = useState<LiveRoundResults | null>(null);
  const [settled, setSettled] = useState(false);
  const started = round.startsAt ? Date.parse(round.startsAt) : null;
  const live = round.swum && started !== null && Date.now() - started < LIVE_WINDOW_MS;
  const tick = useLiveTick(live);
  useEffect(() => {
    void tick;
    if (!round.swum) return;
    const controller = new AbortController();
    fetch(`/api/results/${round.eventId}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<LiveRoundResults>) : null))
      .then((r) => {
        setResults(r);
        setSettled(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSettled(true);
      });
    return () => controller.abort();
  }, [round.eventId, round.swum, tick]);
  return { results, loading: round.swum && !settled };
}

/** Résultat du nageur dans un tour et accès à sa série (les tours suivants ont leur propre ligne) */
export function RaceCard({ root, swimmer, level, reference }: CardProps) {
  const { results, loading } = useRoundResults(root);
  const mine = useMemo(() => findMine(results, swimmer), [results, swimmer]);
  const r = mine?.result;
  const rank = r
    ? r.horsConcours
      ? "hors concours"
      : r.rank
        ? `${ordinal(r.rank, root.gender)} / ${mine.rankedCount}`
        : null
    : null;
  const time = r && r.status === "OK" ? r.timeCs : null;
  const ref = reference ?? { timeCs: root.entryTimeCs, label: "sur l'engagement" };
  const delta = time !== null && ref.timeCs !== null ? time - ref.timeCs : null;
  return (
    <div className="flex flex-col gap-1.5">
      {/* Squelette du temps et de la ligne d'écart, le temps de lire les résultats */}
      {loading && !r && (
        <div className="flex flex-col gap-1">
          <div className="flex items-end justify-between gap-3">
            <SkeletonLine className="display-m w-32" />
            <SkeletonLine className="mb-1 w-20 text-[0.8125rem]" />
          </div>
          <SkeletonLine className="w-48 text-xs" />
        </div>
      )}
      {r && (
        <div className="flex flex-col gap-1">
          <div className="flex items-end justify-between gap-3">
            <ResultTime
              text={r.status === "OK" ? formatTime(r.timeCs) : statusLabel(r.status)}
              tone={delta === null ? "neutral" : delta <= 0 ? "better" : "worse"}
            />
            <span className="pb-1 text-right text-[0.8125rem] font-semibold text-text-secondary">
              {[rank, r.points ? `${r.points} pts` : null].filter(Boolean).join(" · ")}
            </span>
          </div>
          <span className="text-xs text-text-muted">
            {[
              delta !== null
                ? `${delta <= 0 ? "−" : "+"}${formatTime(Math.abs(delta))} ${ref.label}`
                : null,
              mine.leg !== null && mine.legTimeCs !== null
                ? `relayeur ${mine.leg} en ${formatTime(mine.legTimeCs)}`
                : null,
              r.statusDetail,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
      )}
      {root.heatsPublished && <RoundAccess root={root} swimmer={swimmer} level={level} />}
    </div>
  );
}

/**
 * Accès aux séries et au classement d'un tour, dans une feuille. Sans composition des séries
 * (non publiée ou plus lisible), la feuille s'ouvre sur le classement.
 */
export function RoundAccess({
  root,
  swimmer,
  level,
}: {
  root: RoundData;
  swimmer: SwimmerRef;
  level: string;
}) {
  const [open, setOpen] = useState(false);
  const title = !root.heatsPublished
    ? "Voir le classement"
    : root.heat !== null
      ? `Voir la série ${root.heat}`
      : root.roundInfo?.kind === "heats" || !root.round
        ? "Voir les séries"
        : `Voir la ${root.round.charAt(0).toLowerCase()}${root.round.slice(1)}`;
  const hint = !root.heatsPublished
    ? "Tous les résultats du tour"
    : root.heat !== null
      ? "Toutes les séries et le classement"
      : "Couloirs et classement";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 flex min-h-11 w-full items-center justify-between gap-3 rounded-md bg-tile-soft px-3 text-left"
      >
        <span className="flex min-w-0 flex-col">
          <span className="text-[0.875rem] font-semibold">{title}</span>
          <span className="truncate text-xs text-text-muted">{hint}</span>
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={raceLabel(root, true)}
        subtitle={[root.round, categoryLabel(root.category), root.time?.replace(":", "h")]
          .filter(Boolean)
          .join(" · ")}
      >
        <EventView
          eventId={root.eventId}
          swum={root.swum}
          heatsPublished={root.heatsPublished}
          isRelay={root.isRelay}
          level={level}
          highlight={{
            lastName: swimmer.lastName,
            firstName: swimmer.firstName,
            birthYear: swimmer.birthYear,
          }}
          focusHeat={root.heat}
        />
      </Sheet>
    </>
  );
}
