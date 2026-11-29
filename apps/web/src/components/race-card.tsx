"use client";

import type { HeatsPage } from "@intothepool/ffn";
import {
  type AgeCategory,
  matchLaneToResult,
  type Round,
  type RoundEvent,
} from "@intothepool/ffn/pure";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { type LevelStyle, levelStyle } from "@/components/ui";
import { formatTime, statusLabel } from "@/lib/format";
import type { LiveResult, LiveRoundResults } from "@/lib/live-results";

/** Un tour d'épreuve, sérialisable (dates en ISO) */
export interface RoundData {
  eventId: string;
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
  for (const result of round.results) {
    if (result.relayLegs.length > 0) {
      const leg = result.relayLegs.find((l) => isMe(l.swimmer));
      if (leg) return { result, leg: leg.order as number | null, legTimeCs: leg.legTimeCs };
    } else if (isMe(result.swimmer)) {
      return { result, leg: null as number | null, legTimeCs: null as number | null };
    }
  }
  return null;
}

export function useRoundResults(round: RoundData) {
  const [results, setResults] = useState<LiveRoundResults | null>(null);
  useEffect(() => {
    if (!round.swum) return;
    const controller = new AbortController();
    fetch(`/api/results/${round.eventId}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<LiveRoundResults>) : null))
      .then(setResults)
      .catch(() => undefined);
    return () => controller.abort();
  }, [round.eventId, round.swum]);
  return results;
}

/** Résultat du nageur dans un tour et accès à sa série (les tours suivants ont leur propre ligne) */
export function RaceCard({ root, swimmer, level }: CardProps) {
  const results = useRoundResults(root);
  const mine = useMemo(() => findMine(results, swimmer), [results, swimmer]);
  return (
    <RoundBlock
      round={root}
      results={results}
      mine={mine}
      nested={false}
      swimmer={swimmer}
      level={levelStyle(level)}
    />
  );
}

function RoundBlock({
  round,
  results,
  mine,
  nested,
  swimmer,
  level,
}: {
  round: RoundData;
  results: LiveRoundResults | null;
  mine: ReturnType<typeof findMine>;
  nested: boolean;
  swimmer: SwimmerRef;
  level: LevelStyle;
}) {
  const r = mine?.result;
  const rank = r
    ? r.horsConcours
      ? "hors concours"
      : r.rank
        ? `${ordinal(r.rank, round.gender)} / ${results?.rankedCount ?? "?"}`
        : null
    : null;
  return (
    <div className={`flex flex-col gap-2 ${nested ? "border-t border-line pt-2.5" : ""}`}>
      {nested && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="display-xs uppercase">
            {[round.round, round.category].filter(Boolean).join(" · ")}
          </span>
          <span className="display-xs shrink-0">{round.time?.replace(":", "h") ?? ""}</span>
        </div>
      )}
      {r && (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="display-m">
              {r.status === "OK" ? formatTime(r.timeCs) : statusLabel(r.status, round.gender)}
            </span>
            <span className="text-right text-[13px] font-semibold text-text-secondary">
              {[
                rank,
                r.points ? `${r.points} pts` : null,
                mine.leg !== null && mine.legTimeCs !== null
                  ? `relayeur ${mine.leg} en ${formatTime(mine.legTimeCs)}`
                  : null,
                r.statusDetail,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
          {r.splits.length > 1 && mine.leg === null && (
            <span className="text-xs text-text-muted">
              {r.splits.map((s) => `${s.distance} m ${formatTime(s.cumulativeCs)}`).join(" · ")}
            </span>
          )}
        </div>
      )}
      {nested && !round.swum && !round.heatsPublished && (
        <p className="text-[13px] text-text-muted">Composition pas encore publiée.</p>
      )}
      {round.heatsPublished && (
        <HeatPanel round={round} results={results} swimmer={swimmer} level={level} />
      )}
    </div>
  );
}

/** Série à afficher : celle de l'engagement, sinon celle où figure le nageur */
export function locate(
  page: HeatsPage | null,
  heat: number | null,
  lane: number | null,
  swimmer: SwimmerRef,
) {
  if (!page) return { heat: null, lane: null };
  if (heat !== null) return { heat: page.heats.find((h) => h.number === heat) ?? null, lane };
  const me = {
    lastName: swimmer.lastName,
    firstName: swimmer.firstName,
    birthYear: swimmer.birthYear,
    structureName: null,
  };
  for (const h of page.heats) {
    const found = h.lanes.find(
      (l) =>
        matchLaneToResult(
          {
            name: l.swimmer.name,
            birthYear: l.swimmer.birthYear,
            structureName: null,
            isRelay: false,
          },
          [me],
          (x) => x,
          new Set(),
        ) !== null,
    );
    if (found) return { heat: h, lane: found.lane };
  }
  return { heat: page.heats.length === 1 ? (page.heats[0] ?? null) : null, lane: null };
}

function HeatPanel({
  round,
  results,
  swimmer,
  level,
}: {
  round: RoundData;
  results: LiveRoundResults | null;
  swimmer: SwimmerRef;
  level: LevelStyle;
}) {
  const [page, setPage] = useState<HeatsPage | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  async function load() {
    if (page || state === "loading") return;
    setState("loading");
    try {
      const res = await fetch(`/api/heats/${round.eventId}`);
      if (!res.ok) throw new Error();
      setPage((await res.json()) as HeatsPage);
      setState("idle");
    } catch {
      setState("error");
    }
  }

  const { heat, lane } = locate(page, round.heat, round.lane, swimmer);
  const label = round.heat !== null ? `Série ${round.heat}` : "La course";
  return (
    <>
      <button
        type="button"
        className="flex min-h-9 items-center gap-1.5 self-start text-[15px] font-bold"
        onClick={() => {
          dialog.current?.showModal();
          load();
        }}
      >
        {round.heat !== null ? `Voir la série ${round.heat}` : "Voir la course"}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 15l6-6 6 6" />
        </svg>
      </button>
      {/* Panneau qui monte du bas et couvre 80 % de l'écran ; Échap ou le fond le ferment */}
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.close();
        }}
        className="mx-auto mt-auto mb-0 h-[80dvh] max-h-none w-full max-w-xl bg-surface p-0 text-ink backdrop:bg-ink/60 open:animate-[itp-sheet_220ms_ease-out]"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 bg-ink px-4 py-3 text-on-ink">
            <div className="flex min-w-0 flex-col">
              <span id={titleId} className="display-s truncate uppercase">
                {label}
              </span>
              <span className="truncate text-[13px] text-on-ink-secondary">
                {[round.round, round.category, round.time?.replace(":", "h")]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            <button
              type="button"
              aria-label="Fermer"
              className="grid size-11 shrink-0 place-items-center bg-ink-raised"
              onClick={() => dialog.current?.close()}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            {state === "loading" && (
              <p className="px-4 py-3 text-[15px] text-text-muted">Chargement…</p>
            )}
            {state === "error" && (
              <p className="px-4 py-3 text-[15px] text-text-secondary">
                LiveFFN est momentanément indisponible.
              </p>
            )}
            {page &&
              (heat ? (
                <HeatTable
                  heat={heat}
                  lane={lane}
                  results={results?.results ?? []}
                  isRelay={round.isRelay}
                  gender={round.gender}
                  level={level}
                />
              ) : (
                <p className="px-4 py-3 text-[15px] text-text-muted">Série introuvable.</p>
              ))}
          </div>
        </div>
      </dialog>
    </>
  );
}

type TimeMode = "entry" | "result";
type OrderMode = "lane" | "time";

/** Choix en cases jointives : case active foncée, les autres claires */
function ToggleTile({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-11 px-1 text-[13px] disabled:opacity-40 ${
        active
          ? "bg-ink font-extrabold text-on-ink"
          : "bg-tile-soft font-semibold text-text-secondary"
      }`}
    >
      {children}
    </button>
  );
}

/** Composition d'une série : une seule colonne de temps, choisie par l'utilisateur */
function HeatTable({
  heat,
  lane,
  results,
  isRelay,
  gender,
  level,
}: {
  heat: NonNullable<ReturnType<typeof locate>["heat"]>;
  lane: number | null;
  results: LiveResult[];
  isRelay: boolean;
  /** Genre de l'épreuve, pour accorder les statuts */
  gender: string;
  level: LevelStyle;
}) {
  const hasResults = results.length > 0;
  const [time, setTime] = useState<TimeMode>(hasResults ? "result" : "entry");
  const [order, setOrder] = useState<OrderMode>("lane");
  const mode: TimeMode = hasResults ? time : "entry";

  const used = new Set<LiveResult>();
  const rows = heat.lanes.map((l) => {
    const result = matchLaneToResult(
      {
        name: l.swimmer.name,
        birthYear: l.swimmer.birthYear,
        structureName: l.structureName,
        isRelay,
      },
      results,
      identity,
      used,
    );
    const valueCs =
      mode === "entry" ? l.entryTimeCs : result?.status === "OK" ? result.timeCs : null;
    return { lane: l, result, valueCs };
  });
  const values = rows.flatMap((r) => (r.valueCs === null ? [] : [r.valueCs])).sort((a, b) => a - b);
  const best = values[0] ?? null;
  const worst = values.at(-1) ?? null;
  const sorted =
    order === "lane"
      ? rows
      : [...rows].sort(
          (a, b) =>
            (a.valueCs ?? Number.POSITIVE_INFINITY) - (b.valueCs ?? Number.POSITIVE_INFINITY),
        );

  return (
    <div className="flex flex-col gap-0.5">
      <div className="grid grid-cols-4 gap-0.5">
        <ToggleTile
          active={mode === "result"}
          disabled={!hasResults}
          onClick={() => setTime("result")}
        >
          Réalisé
        </ToggleTile>
        <ToggleTile active={mode === "entry"} onClick={() => setTime("entry")}>
          Engagement
        </ToggleTile>
        <ToggleTile active={order === "lane"} onClick={() => setOrder("lane")}>
          Couloir
        </ToggleTile>
        <ToggleTile active={order === "time"} onClick={() => setOrder("time")}>
          Classement
        </ToggleTile>
      </div>
      <ol className="flex flex-col gap-0.5">
        {sorted.map(({ lane: l, result, valueCs }, index) => {
          const mine = l.lane === lane;
          const place = valueCs !== null && best !== null ? values.indexOf(valueCs) + 1 : null;
          const gap =
            valueCs !== null && best !== null
              ? valueCs === best
                ? mode === "result"
                  ? "meilleur temps"
                  : "meilleur engagement"
                : `+${((valueCs - best) / 100).toFixed(2)} s`
              : null;
          const width =
            valueCs !== null && best !== null && worst !== null && worst > best
              ? 8 + Math.round(((valueCs - best) / (worst - best)) * 100)
              : 8;
          const stripe = index % 2 === 0;
          return (
            <li
              key={l.lane}
              className={`grid grid-cols-[44px_minmax(0,1fr)_auto] ${
                mine ? level.tint : stripe ? "bg-surface-sunken" : "bg-surface"
              }`}
            >
              <span
                className={`display-s grid place-items-center ${
                  mine ? level.solid : stripe ? "bg-tile-strong" : "bg-tile-soft"
                }`}
              >
                {order === "lane" ? l.lane : (place ?? "–")}
              </span>
              <span className="flex min-w-0 flex-col justify-center gap-1 px-3 py-2">
                <span
                  className={`truncate text-[15px] ${mine ? "font-extrabold" : "font-semibold"}`}
                >
                  {l.relayMembers.length > 0 ? l.structureName : l.swimmer.name}{" "}
                  <span className="font-medium text-text-muted">
                    {l.relayMembers.length > 0
                      ? ""
                      : `· ${[l.swimmer.birthYear, order === "time" ? `couloir ${l.lane}` : null]
                          .filter(Boolean)
                          .join(" · ")}`}
                  </span>
                </span>
                {l.relayMembers.length > 0 ? (
                  <span className="truncate text-xs text-text-muted">
                    {[l.swimmer, ...l.relayMembers].map((m) => m.name).join(", ")}
                  </span>
                ) : gap ? (
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`h-1 rounded-sm ${mine ? level.fill : "bg-line-strong"}`}
                      style={{ width }}
                    />
                    <span className="text-xs text-text-muted">{gap}</span>
                  </span>
                ) : (
                  <span className="truncate text-xs text-text-muted">{l.structureName}</span>
                )}
              </span>
              <span className="flex flex-col items-end justify-center py-2 pr-4">
                <span className="display-s">
                  {mode === "result" && result && result.status !== "OK"
                    ? statusLabel(result.status, gender)
                    : formatTime(valueCs)}
                </span>
                {place !== null && order === "lane" && (
                  <span className="text-[11px] text-text-muted">
                    {mode === "result" ? `${place}e` : `${place}e à l'engagement`}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
