"use client";

import type { HeatsPage } from "@intothepool/ffn";
import { matchLaneToResult } from "@intothepool/ffn/pure";
import { useEffect, useMemo, useState } from "react";
import { useLiveTick } from "@/components/auto-refresh";
import Link from "@/components/link";
import { ResultTime } from "@/components/timeline-row";
import { Toggle } from "@/components/toggle";
import {
  levelStyle,
  Notice,
  RESULT_TIME,
  Skeleton,
  SkeletonLine,
  StatusBadge,
} from "@/components/ui";
import { formatTime, statusLabel, titleCase } from "@/lib/format";
import {
  allRoundResults,
  type LiveResult,
  type LiveRoundResults,
  roundContaining,
} from "@/lib/live-results";

export type View = "heats" | "ranking";
export type Mode = "entry" | "result";

export interface Highlight {
  lastName: string;
  firstName: string;
  birthYear: number | null;
}

const identity = (r: LiveResult) => ({
  lastName: r.swimmer.lastName,
  firstName: r.swimmer.firstName,
  birthYear: r.swimmer.birthYear,
  structureName: r.structureName,
});

/**
 * Toutes les séries d'une épreuve, avec deux bascules : séries ou classement, temps
 * d'engagement ou résultat (dès qu'il est publié, même partiellement). Centrée sur la série
 * du nageur suivi quand on vient de sa frise.
 */
export function EventView({
  eventId,
  swum,
  heatsPublished,
  isRelay,
  level,
  highlight = null,
  focusHeat = null,
}: {
  eventId: string;
  swum: boolean;
  heatsPublished: boolean;
  isRelay: boolean;
  level: string;
  /** Nageur suivi (sa ligne surlignée) quand on vient de sa frise */
  highlight?: Highlight | null;
  /** Série à montrer d'abord */
  focusHeat?: number | null;
}) {
  const tint = levelStyle(level).tint;
  const [heats, setHeats] = useState<HeatsPage | null>(null);
  const [results, setResults] = useState<LiveRoundResults | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [view, setView] = useState<View>("heats");
  const [mode, setMode] = useState<Mode | null>(null);
  // Résultats incomplets d'un tour nagé : relus chaque minute tant que la fenêtre est ouverte
  const [complete, setComplete] = useState(false);
  const tick = useLiveTick(swum && !complete);

  useEffect(() => {
    void tick;
    const controller = new AbortController();
    const get = async <T,>(url: string): Promise<T | null> => {
      const res = await fetch(url, { signal: controller.signal });
      return res.ok ? ((await res.json()) as T) : null;
    };
    Promise.all([
      heatsPublished ? get<HeatsPage>(`/api/heats/${eventId}`) : Promise.resolve(null),
      swum ? get<LiveRoundResults>(`/api/results/${eventId}`) : Promise.resolve(null),
    ])
      .then(([h, r]) => {
        setHeats(h);
        setResults(r);
        setState("ready");
        const lanes = h?.heats.reduce((n, x) => n + x.lanes.length, 0) ?? 0;
        if (r && lanes > 0 && allRoundResults(r).length >= lanes) setComplete(true);
      })
      .catch(() => {
        // Une relecture ratée garde ce qui est affiché
        if (!controller.signal.aborted) setState((st) => (st === "ready" ? st : "error"));
      });
    return () => controller.abort();
  }, [eventId, swum, heatsPublished, tick]);

  // Toutes catégories d'âge confondues : en Maîtres, une série mêle plusieurs catégories
  const everyResult = useMemo(() => allRoundResults(results), [results]);
  const hasResults = everyResult.length > 0;
  // Classement montré : la catégorie du nageur suivi quand LiveFFN en sépare plusieurs
  const ranking = useMemo(() => {
    const isHighlight = (s: LiveResult["swimmer"]) =>
      highlight !== null &&
      s.lastName === highlight.lastName &&
      s.firstName === highlight.firstName;
    return roundContaining(
      results,
      highlight
        ? (r) => isHighlight(r.swimmer) || r.relayLegs.some((l) => isHighlight(l.swimmer))
        : null,
    );
  }, [results, highlight]);
  const shownMode: Mode = mode ?? (hasResults ? "result" : "entry");
  // Sans composition des séries (non publiée ou illisible), seul le classement se montre
  const shownView: View = heats ? view : "ranking";

  // Couloirs rapprochés de leur résultat, par série
  const rows = useMemo(() => {
    if (!heats) return [];
    const used = new Set<LiveResult>();
    return heats.heats.map((h) => ({
      number: h.number,
      lanes: h.lanes.map((l) => {
        const result = matchLaneToResult(
          {
            name: l.swimmer.name,
            birthYear: l.swimmer.birthYear,
            structureName: l.structureName,
            isRelay,
          },
          everyResult,
          identity,
          used,
        );
        const mine =
          highlight !== null &&
          matchLaneToResult(
            {
              name: l.swimmer.name,
              birthYear: l.swimmer.birthYear,
              structureName: null,
              isRelay: false,
            },
            [highlight],
            (x) => ({ ...x, structureName: null }),
            new Set(),
          ) !== null;
        return { lane: l, result, mine };
      }),
    }));
  }, [heats, everyResult, isRelay, highlight]);

  // Temps d'engagement de chaque résultat (le classement n'en porte pas)
  const entryOf = useMemo(() => {
    const m = new Map<LiveResult, number | null>();
    for (const h of rows)
      for (const l of h.lanes) if (l.result) m.set(l.result, l.lane.entryTimeCs);
    return m;
  }, [rows]);

  const totalLanes = rows.reduce((n, h) => n + h.lanes.length, 0);
  const partial = hasResults && everyResult.length < totalLanes;
  const myHeat = rows.find((h) => h.lanes.some((l) => l.mine))?.number ?? focusHeat;

  // Centrée sur la série du nageur une fois les données chargées
  useEffect(() => {
    if (state !== "ready" || shownView !== "heats" || myHeat === null) return;
    document.getElementById(`serie-${myHeat}`)?.scrollIntoView({ block: "start" });
  }, [state, shownView, myHeat]);

  if (state === "loading") return <EventSkeleton />;
  if (state === "error")
    return <Notice tone="warning">LiveFFN est momentanément indisponible.</Notice>;
  if (!heats && !hasResults)
    return (
      <Notice>
        {swum ? "Résultats pas encore publiés." : "Composition des séries pas encore publiée."}
      </Notice>
    );

  const time = (lane: (typeof rows)[number]["lanes"][number]) =>
    shownMode === "result"
      ? lane.result
        ? lane.result.status === "OK"
          ? formatTime(lane.result.timeCs)
          : statusLabel(lane.result.status)
        : "—"
      : formatTime(lane.lane.entryTimeCs);

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 flex flex-col gap-0.5 bg-surface">
        <EventToggles
          view={shownView}
          onView={setView}
          mode={shownMode}
          onMode={setMode}
          hasHeats={Boolean(heats)}
          hasResults={hasResults}
        />
        {partial && (
          <div className="flex items-center gap-2 bg-level-int-tint px-4 py-2 text-[0.8125rem] font-semibold">
            <StatusBadge tone="partial">Partiels</StatusBadge>
            Résultats publiés au fur et à mesure des séries
          </div>
        )}
      </div>

      {shownView === "heats" && heats
        ? rows.map((h) => (
            <section key={h.number} id={`serie-${h.number}`} className="scroll-mt-14 pt-5">
              <h2 className="display-s px-4 pb-2 uppercase">Série {h.number}</h2>
              <div className="flex flex-col gap-0.5">
                {h.lanes.map((l, i) => (
                  <LaneLine
                    key={l.lane.lane}
                    tint={tint}
                    stripe={i % 2 === 0}
                    mine={l.mine}
                    badge={String(l.lane.lane)}
                    iuf={l.result?.swimmer.iuf ?? null}
                    name={
                      l.lane.relayMembers.length > 0
                        ? l.lane.structureName
                          ? titleCase(l.lane.structureName)
                          : "Relais"
                        : l.lane.swimmer.name
                    }
                    meta={
                      l.lane.relayMembers.length > 0
                        ? [l.lane.swimmer, ...l.lane.relayMembers].map((m) => m.name).join(", ")
                        : [
                            l.lane.swimmer.birthYear,
                            l.lane.structureName && titleCase(l.lane.structureName),
                          ]
                            .filter(Boolean)
                            .join(" · ")
                    }
                    time={time(l)}
                    note={
                      shownMode === "result" && l.result?.rank ? `${l.result.rank}e` : undefined
                    }
                    delta={shownMode === "result" ? gap(l.result, l.lane.entryTimeCs) : null}
                    splits={shownMode === "result" ? (l.result?.splits ?? []) : []}
                  />
                ))}
              </div>
            </section>
          ))
        : null}

      {shownView === "ranking" && (
        <div className="flex flex-col gap-0.5">
          {shownMode === "result" && ranking
            ? ranking.results.map((r, i) => {
                const relay = r.relayLegs.length > 0;
                return (
                  <LaneLine
                    tint={tint}
                    key={[
                      r.rank,
                      r.swimmer.iuf,
                      r.swimmer.lastName,
                      r.swimmer.firstName,
                      r.structureName,
                      r.timeCs,
                    ].join("|")}
                    stripe={i % 2 === 0}
                    mine={
                      highlight !== null &&
                      r.swimmer.lastName === highlight.lastName &&
                      r.swimmer.firstName === highlight.firstName
                    }
                    badge={r.rank ? String(r.rank) : "–"}
                    medal={r.rank !== null && r.rank <= 3 ? MEDALS[r.rank - 1] : undefined}
                    iuf={relay ? null : r.swimmer.iuf}
                    name={
                      relay
                        ? r.structureName
                          ? titleCase(r.structureName)
                          : "Relais"
                        : `${r.swimmer.lastName} ${r.swimmer.firstName}`
                    }
                    meta={
                      relay
                        ? r.relayLegs.map((l) => l.swimmer.lastName).join(", ")
                        : [r.swimmer.birthYear, r.structureName && titleCase(r.structureName)]
                            .filter(Boolean)
                            .join(" · ")
                    }
                    time={r.status === "OK" ? formatTime(r.timeCs) : statusLabel(r.status)}
                    delta={gap(r, entryOf.get(r) ?? null)}
                    splits={r.splits}
                    note={
                      [r.points ? `${r.points} pts` : null, r.qualification]
                        .filter(Boolean)
                        .join(" · ") || undefined
                    }
                  />
                );
              })
            : rows
                .flatMap((h) => h.lanes.map((l) => ({ ...l, heat: h.number })))
                .sort(
                  (a, b) =>
                    (a.lane.entryTimeCs ?? Number.POSITIVE_INFINITY) -
                    (b.lane.entryTimeCs ?? Number.POSITIVE_INFINITY),
                )
                .map((l, i) => (
                  <LaneLine
                    key={`${l.heat}-${l.lane.lane}`}
                    tint={tint}
                    stripe={i % 2 === 0}
                    mine={l.mine}
                    badge={String(i + 1)}
                    iuf={null}
                    name={
                      l.lane.relayMembers.length > 0
                        ? l.lane.structureName
                          ? titleCase(l.lane.structureName)
                          : "Relais"
                        : l.lane.swimmer.name
                    }
                    meta={[
                      `série ${l.heat} · couloir ${l.lane.lane}`,
                      l.lane.structureName && titleCase(l.lane.structureName),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    time={formatTime(l.lane.entryTimeCs)}
                  />
                ))}
        </div>
      )}
    </div>
  );
}

/** Écart au temps d'engagement, en centièmes (négatif : plus rapide) */
function gap(result: LiveResult | null, entryCs: number | null): number | null {
  if (!result || result.status !== "OK" || result.timeCs === null || !entryCs) return null;
  return result.timeCs - entryCs;
}

/** Or, argent, bronze sur la case du rang */
export const MEDALS = ["bg-medal-gold", "bg-medal-silver", "bg-medal-bronze"];

/** Les deux bascules d'une épreuve : séries ou classement, engagement ou résultat */
export function EventToggles({
  view,
  onView,
  mode,
  onMode,
  hasHeats,
  hasResults,
}: {
  view: View;
  onView: (v: View) => void;
  mode: Mode;
  onMode: (m: Mode) => void;
  hasHeats: boolean;
  hasResults: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-0.5">
      <Toggle
        label="Affichage"
        size="xs"
        value={view}
        onChange={onView}
        options={[
          { value: "heats", label: "Séries", disabled: !hasHeats },
          { value: "ranking", label: "Classement" },
        ]}
      />
      <Toggle
        label="Temps"
        size="xs"
        value={mode}
        onChange={onMode}
        options={[
          { value: "entry", label: "Engagement", disabled: !hasHeats },
          { value: "result", label: "Résultat", disabled: !hasResults },
        ]}
      />
    </div>
  );
}

/** Squelette de la vue d'épreuve : les deux bascules, puis une série de huit couloirs */
function EventSkeleton() {
  return (
    <div className="flex flex-col" aria-busy="true">
      <span className="sr-only" role="status">
        Chargement de l'épreuve…
      </span>
      <div className="grid grid-cols-2 gap-0.5 pb-0.5">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
      <div className="pt-5">
        <SkeletonLine className="display-s mx-4 mb-2 w-28" />
        <div className="flex flex-col gap-0.5">
          {Array.from({ length: 8 }, (_, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: lignes vides, toutes pareilles
              key={i}
              className="grid grid-cols-[44px_minmax(0,1fr)_auto] bg-surface"
            >
              <Skeleton />
              <span className="flex min-w-0 flex-col justify-center gap-0.5 px-3 py-2">
                <SkeletonLine className="w-40 text-[0.9375rem]" />
                <SkeletonLine className="w-28 text-xs" />
              </span>
              <span className="flex flex-col items-end justify-center py-2 pr-4">
                <SkeletonLine className="display-s w-16" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Une ligne de série ou de classement : couloir (ou place), nageur, temps et écart */
export function LaneLine({
  tint,
  medal,
  stripe,
  mine,
  badge,
  iuf,
  name,
  meta,
  time,
  note,
  delta = null,
  splits = [],
}: {
  tint: string;
  medal?: string;
  stripe: boolean;
  mine: boolean;
  badge: string;
  iuf: string | null;
  name: string;
  meta: string;
  time: string;
  note?: string;
  /** Écart à l'engagement en centièmes */
  delta?: number | null;
  splits?: LiveResult["splits"];
}) {
  const [open, setOpen] = useState(false);
  const expandable = splits.length > 1;
  const body = (
    <>
      <span className={`truncate text-[0.9375rem] ${mine ? "font-semibold" : "font-medium"}`}>
        {name}
      </span>
      <span className="truncate text-xs text-text-muted">{meta}</span>
    </>
  );
  const tone = delta === null ? null : delta < 0 ? "better" : delta > 0 ? "worse" : "neutral";
  const right = (
    <span className="flex flex-col items-end justify-center py-2 pr-4">
      {tone ? (
        <ResultTime text={time} tone={tone} size={RESULT_TIME} />
      ) : (
        <span className={RESULT_TIME}>{time}</span>
      )}
      {note || delta !== null ? (
        <span className="text-[0.6875rem] text-text-muted">
          {delta !== null ? (
            <span
              className={`font-semibold ${
                delta < 0 ? "text-better-text" : delta > 0 ? "text-worse-text" : ""
              }`}
            >
              {delta <= 0 ? "−" : "+"}
              {formatTime(Math.abs(delta))}
            </span>
          ) : null}
          {delta !== null && note ? " · " : null}
          {note}
        </span>
      ) : null}
    </span>
  );
  const rowBg = mine ? tint : stripe ? "bg-surface-sunken" : "bg-surface";
  const badgeCell = (
    <span
      className={`grid place-items-center text-base font-semibold tabular-nums ${
        mine ? "bg-ink text-on-ink" : medal ? medal : stripe ? "bg-tile-strong" : "bg-tile-soft"
      }`}
    >
      {badge}
    </span>
  );

  if (!expandable)
    return (
      <div className={`grid grid-cols-[44px_minmax(0,1fr)_auto] ${rowBg}`}>
        {badgeCell}
        {iuf ? (
          <Link
            href={`/nageur/${iuf}`}
            className="flex min-w-0 flex-col justify-center gap-0.5 px-3 py-2"
          >
            {body}
          </Link>
        ) : (
          <span className="flex min-w-0 flex-col justify-center gap-0.5 px-3 py-2">{body}</span>
        )}
        {right}
      </div>
    );

  // Un toucher déplie les temps de passage (et le lien vers la fiche)
  return (
    <div className={rowBg}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid w-full grid-cols-[44px_minmax(0,1fr)_auto] text-left"
      >
        {badgeCell}
        <span className="flex min-w-0 flex-col justify-center gap-0.5 px-3 py-2">{body}</span>
        {right}
      </button>
      {open ? <SplitTable splits={splits} iuf={iuf} /> : null}
    </div>
  );
}

/**
 * Temps de passage façon LiveFFN : distance, temps cumulé, temps du tronçon entre parenthèses.
 * En colonnes pour qu'un 1500 (30 passages) reste lisible sans défiler longtemps.
 */
function SplitTable({ splits, iuf }: { splits: LiveResult["splits"]; iuf: string | null }) {
  const sorted = [...splits].sort((a, b) => a.distance - b.distance);
  return (
    <div className="border-t border-line px-4 py-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-1">
        {sorted.map((s, i) => {
          const lap = s.cumulativeCs - (sorted[i - 1]?.cumulativeCs ?? 0);
          return (
            <span
              key={s.distance}
              className="grid grid-cols-[44px_auto_1fr] items-baseline gap-x-2 text-[0.8125rem] tabular-nums"
            >
              <span className="text-right text-text-muted">{s.distance} m</span>
              <span className="font-semibold">{formatTime(s.cumulativeCs)}</span>
              <span className="text-text-muted">({formatTime(lap)})</span>
            </span>
          );
        })}
        {/* Dans la case libre qui suit le dernier passage */}
        {iuf ? (
          <Link href={`/nageur/${iuf}`} className="text-[0.8125rem] font-bold underline">
            Voir le nageur
          </Link>
        ) : null}
      </div>
    </div>
  );
}
