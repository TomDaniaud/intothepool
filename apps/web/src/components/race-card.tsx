"use client";

import type { HeatsPage } from "@intothepool/ffn";
import {
  type AgeCategory,
  matchLaneToResult,
  type Round,
  type RoundEvent,
  roundsForQualification,
} from "@intothepool/ffn/pure";
import { useEffect, useMemo, useState } from "react";
import { type LevelStyle, levelStyle } from "@/components/ui";
import { accord, formatTime, statusLabel } from "@/lib/format";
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
  /** Tours suivants présents dans les engagements du nageur */
  entryRounds: RoundData[];
  /** Tous les tours à qualification qui suivent (pour déduire la finale d'un qualifié) */
  laterRounds: RoundData[];
  swimmer: SwimmerRef;
  age: number | null;
  /** Niveau de la compétition (couleur du nageur suivi dans la série) */
  level: string;
}

const toEvent = (r: RoundData): RoundEvent & { data: RoundData } => ({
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
function findMine(round: LiveRoundResults | null, swimmer: SwimmerRef) {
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

function useRoundResults(round: RoundData) {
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

/** Carte d'une épreuve : le premier tour, puis les tours suivants imbriqués */
export function RaceCard(props: CardProps) {
  return <Chain round={props.root} nested={false} {...props} />;
}

function Chain({ round, nested, ...props }: CardProps & { round: RoundData; nested: boolean }) {
  const results = useRoundResults(round);
  const mine = useMemo(() => findMine(results, props.swimmer), [results, props.swimmer]);

  // Tour suivant : celui des engagements s'il y est, sinon celui que vise la qualification
  const stage = round.roundInfo?.stage ?? 1;
  const fromEntries = props.entryRounds.find((r) => (r.roundInfo?.stage ?? 1) > stage) ?? null;
  const candidates = useMemo(() => {
    if (fromEntries || !mine?.result.qualification) return [];
    return roundsForQualification(
      toEvent(round),
      props.laterRounds.map(toEvent),
      mine.result.qualification,
      props.age,
    ).map((e) => ({ ...e.data, ageMatch: e.ageMatch }));
  }, [fromEntries, mine, round, props.laterRounds, props.age]);

  return (
    <>
      <RoundBlock
        round={round}
        results={results}
        mine={mine}
        nested={nested}
        swimmer={props.swimmer}
        level={levelStyle(props.level)}
      />
      {fromEntries ? (
        <Chain {...props} round={fromEntries} nested />
      ) : candidates.length > 0 ? (
        <QualifiedRound {...props} candidates={candidates} />
      ) : null}
    </>
  );
}

/**
 * Plusieurs tours possibles (ex. une finale A par catégorie d'âge) : on garde celui où le nageur
 * figure (résultats ou composition) ; à défaut celui que désigne l'âge ; sinon une simple mention.
 */
function QualifiedRound({
  candidates,
  ...props
}: CardProps & { candidates: Array<RoundData & { ageMatch: boolean | null }> }) {
  const [chosen, setChosen] = useState<RoundData | null>(
    candidates.length === 1 ? (candidates[0] ?? null) : null,
  );
  const [settled, setSettled] = useState(candidates.length === 1);

  useEffect(() => {
    if (candidates.length <= 1) return;
    let cancelled = false;
    (async () => {
      for (const c of candidates) {
        const found = c.swum
          ? findMine(
              await fetch(`/api/results/${c.eventId}`).then((r) => (r.ok ? r.json() : null)),
              props.swimmer,
            )
          : c.heatsPublished
            ? locate(
                await fetch(`/api/heats/${c.eventId}`).then((r) => (r.ok ? r.json() : null)),
                null,
                null,
                props.swimmer,
              ).lane
            : null;
        if (found && !cancelled) {
          setChosen(c);
          setSettled(true);
          return;
        }
      }
      if (!cancelled) {
        setChosen(candidates.find((c) => c.ageMatch === true) ?? null);
        setSettled(true);
      }
    })().catch(() => setSettled(true));
    return () => {
      cancelled = true;
    };
  }, [candidates, props.swimmer]);

  if (!settled) return null;
  if (!chosen) {
    const first = candidates[0];
    return (
      <p className="border-t border-line pt-2.5 text-[13px] font-bold">
        {accord(first?.gender, "Qualifié", "Qualifiée")} pour la {first?.round ?? "suite"}
        <span className="font-medium text-text-muted">
          {" "}
          — tour exact à confirmer à la publication
        </span>
      </p>
    );
  }
  return <Chain {...props} entryRounds={[]} round={chosen} nested />;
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
function locate(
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
  return (
    <details className="group" onToggle={(e) => (e.currentTarget.open ? load() : undefined)}>
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-[15px] font-bold [&::-webkit-details-marker]:hidden">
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
          className="transition-transform group-open:rotate-180"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      {/* La série prend toute la largeur de l'écran : on sort de la colonne de la frise
          (102 px à gauche : marge, heure, point ; 16 px à droite) */}
      <div className="relative mt-1 mr-[-16px] ml-[-102px] bg-surface">
        {state === "loading" && <p className="text-[13px] text-text-muted">Chargement…</p>}
        {state === "error" && (
          <p className="text-[13px] text-text-secondary">LiveFFN est momentanément indisponible.</p>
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
            <p className="text-[13px] text-text-muted">Série introuvable.</p>
          ))}
      </div>
    </details>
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
