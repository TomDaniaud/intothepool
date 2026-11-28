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

function ordinal(n: number) {
  return `${n}${n === 1 ? "er" : "e"}`;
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
      <p className="mt-3 text-sm text-neutral-600">
        {accord(first?.gender, "Qualifié", "Qualifiée")} pour la {first?.round ?? "suite"} — tour
        exact à confirmer à la publication.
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
}: {
  round: RoundData;
  results: LiveRoundResults | null;
  mine: ReturnType<typeof findMine>;
  nested: boolean;
  swimmer: SwimmerRef;
}) {
  const r = mine?.result;
  const body = (
    <div className="flex flex-col gap-2">
      {r && (
        <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
          <p>
            <span className="font-semibold tabular-nums">
              {r.status === "OK" ? formatTime(r.timeCs) : statusLabel(r.status, round.gender)}
            </span>
            {mine.leg !== null && mine.legTimeCs !== null && (
              <span className="tabular-nums">
                {" "}
                · relayeur {mine.leg} en {formatTime(mine.legTimeCs)}
              </span>
            )}
            {[
              r.horsConcours
                ? "hors concours"
                : r.rank
                  ? `${ordinal(r.rank)} / ${results?.rankedCount ?? "?"}`
                  : null,
              r.points ? `${r.points} pts` : null,
              r.statusDetail,
            ]
              .filter(Boolean)
              .map((part) => ` · ${part}`)
              .join("")}
          </p>
          {r.splits.length > 1 && mine.leg === null && (
            <p className="mt-0.5 text-xs tabular-nums text-emerald-900/70">
              {r.splits.map((s) => `${s.distance} m ${formatTime(s.cumulativeCs)}`).join(" · ")}
            </p>
          )}
        </div>
      )}
      {nested && !round.swum && !round.heatsPublished && (
        <p className="text-sm text-neutral-500">Composition pas encore publiée.</p>
      )}
      {round.heatsPublished && <HeatPanel round={round} results={results} swimmer={swimmer} />}
    </div>
  );

  if (!nested) return <div className="mt-2">{body}</div>;
  return (
    <div className="mt-3 border-t border-neutral-100 pt-3">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="font-medium">
          {round.round}
          {round.category ? (
            <span className="font-normal text-neutral-600"> · {round.category}</span>
          ) : null}
        </p>
        <p className="shrink-0 tabular-nums text-neutral-700">
          {round.time?.replace(":", "h") ?? ""}
        </p>
      </div>
      {body}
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
}: {
  round: RoundData;
  results: LiveRoundResults | null;
  swimmer: SwimmerRef;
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
    <details onToggle={(e) => (e.currentTarget.open ? load() : undefined)}>
      <summary className="cursor-pointer text-sm text-sky-700 hover:underline">
        {round.heat !== null ? `Voir la série ${round.heat}` : "Voir la course"}
      </summary>
      <div className="mt-2">
        {state === "loading" && <p className="text-sm text-neutral-500">Chargement…</p>}
        {state === "error" && (
          <p className="text-sm text-amber-800">LiveFFN est momentanément indisponible.</p>
        )}
        {page &&
          (heat ? (
            <HeatTable
              heat={heat}
              lane={lane}
              results={results?.results ?? []}
              isRelay={round.isRelay}
              gender={round.gender}
            />
          ) : (
            <p className="text-sm text-neutral-500">Série introuvable.</p>
          ))}
      </div>
    </details>
  );
}

type TimeMode = "entry" | "result";
type OrderMode = "lane" | "time";

function Toggle<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<[T, string, boolean?]>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-full border border-neutral-200 bg-neutral-50 p-0.5 text-xs">
      {options.map(([key, label, disabled]) => (
        <button
          key={key}
          type="button"
          disabled={disabled}
          onClick={() => onChange(key)}
          className={`rounded-full px-2.5 py-1 ${
            value === key ? "bg-white font-medium text-neutral-900 shadow-sm" : "text-neutral-500"
          } disabled:opacity-40`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Composition d'une série : une seule colonne de temps, choisie par l'utilisateur */
function HeatTable({
  heat,
  lane,
  results,
  isRelay,
  gender,
}: {
  heat: NonNullable<ReturnType<typeof locate>["heat"]>;
  lane: number | null;
  results: LiveResult[];
  isRelay: boolean;
  /** Genre de l'épreuve, pour accorder les statuts */
  gender: string;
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
  const sorted =
    order === "lane"
      ? rows
      : [...rows].sort(
          (a, b) =>
            (a.valueCs ?? Number.POSITIVE_INFINITY) - (b.valueCs ?? Number.POSITIVE_INFINITY),
        );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Toggle
          value={mode}
          onChange={setTime}
          options={[
            ["entry", "Engagement"],
            ["result", "Réalisé", !hasResults],
          ]}
        />
        <Toggle
          value={order}
          onChange={setOrder}
          options={[
            ["lane", "Couloir"],
            ["time", "Classement"],
          ]}
        />
      </div>
      <ol className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200 text-sm">
        {sorted.map(({ lane: l, result, valueCs }, index) => {
          const mine = l.lane === lane;
          const position = order === "time" && valueCs !== null ? index + 1 : null;
          return (
            <li
              key={l.lane}
              className={`flex items-center gap-3 px-3 py-2 ${mine ? "bg-sky-50 font-medium" : ""}`}
            >
              <span className="w-6 shrink-0 text-right tabular-nums text-neutral-500">
                {order === "lane" ? l.lane : (position ?? "–")}
              </span>
              <span className="min-w-0 flex-1">
                {l.relayMembers.length > 0 ? l.structureName : l.swimmer.name}
                <span className="block text-xs font-normal text-neutral-500">
                  {l.relayMembers.length > 0
                    ? [l.swimmer, ...l.relayMembers].map((m) => m.name).join(", ")
                    : [
                        l.swimmer.birthYear,
                        l.structureName,
                        order === "time" ? `couloir ${l.lane}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">
                {mode === "result" && result && result.status !== "OK"
                  ? statusLabel(result.status, gender)
                  : formatTime(valueCs)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
