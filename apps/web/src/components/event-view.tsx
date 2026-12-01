"use client";

import type { HeatsPage } from "@intothepool/ffn";
import { matchLaneToResult } from "@intothepool/ffn/pure";
import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useLiveTick } from "@/components/auto-refresh";
import { ResultTime } from "@/components/timeline-row";
import { levelStyle, Notice, StatusBadge } from "@/components/ui";
import { formatTime, statusLabel } from "@/lib/format";
import type { LiveResult, LiveRoundResults } from "@/lib/live-results";

type View = "heats" | "ranking";
type Mode = "entry" | "result";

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

function ToggleTile({
  active,
  disabled,
  side,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  /** Côté de la case dans sa paire : le texte s'écarte du rond posé sur la jointure */
  side: "start" | "end";
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-11 text-[0.8125rem] disabled:opacity-40 ${
        side === "start" ? "pr-3 pl-0.5" : "pr-0.5 pl-3"
      } ${
        active
          ? "bg-ink font-extrabold text-on-ink"
          : "bg-tile-soft font-semibold text-text-secondary"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Deux cases jointives qui basculent de l'une à l'autre : un rond encre à cheval sur la jointure,
 * double flèche blanche, lisible sur la case active comme sur l'inactive. Il laisse passer les
 * touchers vers les cases.
 */
function TogglePair({ dim, children }: { dim: boolean; children: ReactNode }) {
  return (
    <div className="relative grid grid-cols-2 gap-0.5">
      {children}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 left-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink text-on-ink ring-2 ring-surface ${
          dim ? "opacity-40" : ""
        }`}
      >
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
        </svg>
      </span>
    </div>
  );
}

/**
 * Toutes les séries d'une épreuve, avec deux bascules : séries ou classement, temps
 * d'engagement ou résultat (dès qu'il est publié, même partiellement). Centrée sur la série
 * du nageur suivi quand on vient de sa frise.
 */
export function EventView({
  eventId,
  swum,
  heatsPublished,
  gender,
  isRelay,
  level,
  highlight = null,
  focusHeat = null,
}: {
  eventId: string;
  swum: boolean;
  heatsPublished: boolean;
  gender: string;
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
        if (r && lanes > 0 && r.results.length >= lanes) setComplete(true);
      })
      .catch(() => {
        // Une relecture ratée garde ce qui est affiché
        if (!controller.signal.aborted) setState((st) => (st === "ready" ? st : "error"));
      });
    return () => controller.abort();
  }, [eventId, swum, heatsPublished, tick]);

  const hasResults = (results?.results.length ?? 0) > 0;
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
          results?.results ?? [],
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
  }, [heats, results, isRelay, highlight]);

  // Temps d'engagement de chaque résultat (le classement n'en porte pas)
  const entryOf = useMemo(() => {
    const m = new Map<LiveResult, number | null>();
    for (const h of rows)
      for (const l of h.lanes) if (l.result) m.set(l.result, l.lane.entryTimeCs);
    return m;
  }, [rows]);

  const totalLanes = rows.reduce((n, h) => n + h.lanes.length, 0);
  const partial = hasResults && results !== null && results.results.length < totalLanes;
  const myHeat = rows.find((h) => h.lanes.some((l) => l.mine))?.number ?? focusHeat;

  // Centrée sur la série du nageur une fois les données chargées
  useEffect(() => {
    if (state !== "ready" || shownView !== "heats" || myHeat === null) return;
    document.getElementById(`serie-${myHeat}`)?.scrollIntoView({ block: "start" });
  }, [state, shownView, myHeat]);

  if (state === "loading") return <Notice>Chargement…</Notice>;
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
          : statusLabel(lane.result.status, gender)
        : "—"
      : formatTime(lane.lane.entryTimeCs);

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 flex flex-col gap-0.5 bg-surface pb-0.5">
        <div className="grid grid-cols-2 gap-0.5">
          <TogglePair dim={!heats}>
            <ToggleTile
              side="start"
              active={shownView === "heats"}
              disabled={!heats}
              onClick={() => setView("heats")}
            >
              Séries
            </ToggleTile>
            <ToggleTile
              side="end"
              active={shownView === "ranking"}
              onClick={() => setView("ranking")}
            >
              Classement
            </ToggleTile>
          </TogglePair>
          <TogglePair dim={!heats || !hasResults}>
            <ToggleTile
              side="start"
              active={shownMode === "entry"}
              disabled={!heats}
              onClick={() => setMode("entry")}
            >
              Engagement
            </ToggleTile>
            <ToggleTile
              side="end"
              active={shownMode === "result"}
              disabled={!hasResults}
              onClick={() => setMode("result")}
            >
              Résultat
            </ToggleTile>
          </TogglePair>
        </div>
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
                        ? (l.lane.structureName ?? "Relais")
                        : l.lane.swimmer.name
                    }
                    meta={
                      l.lane.relayMembers.length > 0
                        ? [l.lane.swimmer, ...l.lane.relayMembers].map((m) => m.name).join(", ")
                        : [l.lane.swimmer.birthYear, l.lane.structureName]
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
          {shownMode === "result" && results
            ? results.results.map((r, i) => {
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
                        ? (r.structureName ?? "Relais")
                        : `${r.swimmer.lastName} ${r.swimmer.firstName}`
                    }
                    meta={
                      relay
                        ? r.relayLegs.map((l) => l.swimmer.lastName).join(", ")
                        : [r.swimmer.birthYear, r.structureName].filter(Boolean).join(" · ")
                    }
                    time={r.status === "OK" ? formatTime(r.timeCs) : statusLabel(r.status, gender)}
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
                        ? (l.lane.structureName ?? "Relais")
                        : l.lane.swimmer.name
                    }
                    meta={[`série ${l.heat} · couloir ${l.lane.lane}`, l.lane.structureName]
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
const MEDALS = ["bg-medal-gold", "bg-medal-silver", "bg-medal-bronze"];

function LaneLine({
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
      <span className={`truncate text-[0.9375rem] ${mine ? "font-extrabold" : "font-semibold"}`}>
        {name}
      </span>
      <span className="truncate text-xs text-text-muted">{meta}</span>
    </>
  );
  const tone = delta === null ? null : delta < 0 ? "better" : delta > 0 ? "worse" : "neutral";
  const right = (
    <span className="flex flex-col items-end justify-center py-2 pr-4">
      {tone ? (
        <ResultTime text={time} tone={tone} size="display-s" />
      ) : (
        <span className="display-s">{time}</span>
      )}
      {note || delta !== null ? (
        <span className="text-[0.6875rem] text-text-muted">
          {delta !== null ? (
            <span
              className={`font-bold ${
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
      className={`display-s grid place-items-center ${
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
              <span className="font-bold">{formatTime(s.cumulativeCs)}</span>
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
