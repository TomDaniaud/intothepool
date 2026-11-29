"use client";

import type { HeatsPage } from "@intothepool/ffn";
import { matchLaneToResult } from "@intothepool/ffn/pure";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
      className={`min-h-11 px-1 text-sm disabled:opacity-40 ${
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
}: {
  eventId: string;
  swum: boolean;
  heatsPublished: boolean;
  gender: string;
  isRelay: boolean;
  level: string;
}) {
  // Nageur suivi et série visée, transmis par la frise : ?nageur=NOM|Prénom|2011&serie=4
  const params = useSearchParams();
  const highlight = useMemo<Highlight | null>(() => {
    const [lastName, firstName, year] = (params.get("nageur") ?? "").split("|");
    if (!lastName || firstName === undefined) return null;
    return { lastName, firstName, birthYear: year ? Number(year) : null };
  }, [params]);
  const focusHeat = params.get("serie") ? Number(params.get("serie")) : null;
  const tint = levelStyle(level).tint;
  const [heats, setHeats] = useState<HeatsPage | null>(null);
  const [results, setResults] = useState<LiveRoundResults | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [view, setView] = useState<View>("heats");
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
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
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("error");
      });
    return () => controller.abort();
  }, [eventId, swum, heatsPublished]);

  const hasResults = (results?.results.length ?? 0) > 0;
  const shownMode: Mode = mode ?? (hasResults ? "result" : "entry");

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

  const totalLanes = rows.reduce((n, h) => n + h.lanes.length, 0);
  const partial = hasResults && results !== null && results.results.length < totalLanes;
  const myHeat = rows.find((h) => h.lanes.some((l) => l.mine))?.number ?? focusHeat;

  // Centrée sur la série du nageur une fois les données chargées
  useEffect(() => {
    if (state !== "ready" || view !== "heats" || myHeat === null) return;
    document.getElementById(`serie-${myHeat}`)?.scrollIntoView({ block: "start" });
  }, [state, view, myHeat]);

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
      <div className="sticky top-14 z-10 flex flex-col gap-0.5 bg-surface pb-0.5">
        <div className="grid grid-cols-4 gap-0.5">
          <ToggleTile active={view === "heats"} disabled={!heats} onClick={() => setView("heats")}>
            Séries
          </ToggleTile>
          <ToggleTile active={view === "ranking"} onClick={() => setView("ranking")}>
            Classement
          </ToggleTile>
          <ToggleTile
            active={shownMode === "entry"}
            disabled={!heats}
            onClick={() => setMode("entry")}
          >
            Engagement
          </ToggleTile>
          <ToggleTile
            active={shownMode === "result"}
            disabled={!hasResults}
            onClick={() => setMode("result")}
          >
            Résultat
          </ToggleTile>
        </div>
        {partial && (
          <div className="flex items-center gap-2 bg-level-int-tint px-4 py-2 text-[13px] font-semibold">
            <StatusBadge tone="partial">Partiels</StatusBadge>
            Résultats publiés au fur et à mesure des séries
          </div>
        )}
      </div>

      {view === "heats" && heats
        ? rows.map((h) => (
            <section key={h.number} id={`serie-${h.number}`} className="scroll-mt-32">
              <h2 className="label-band flex justify-between bg-tile-soft px-4 pt-2.5 pb-2">
                <span>Série {h.number}</span>
                {h.number === myHeat && highlight ? (
                  <span className="text-xs text-text-secondary normal-case tracking-normal">
                    {highlight.firstName} {highlight.lastName}
                  </span>
                ) : null}
              </h2>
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
                  />
                ))}
              </div>
            </section>
          ))
        : null}

      {view === "ranking" && (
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

function LaneLine({
  tint,
  stripe,
  mine,
  badge,
  iuf,
  name,
  meta,
  time,
  note,
}: {
  tint: string;
  stripe: boolean;
  mine: boolean;
  badge: string;
  iuf: string | null;
  name: string;
  meta: string;
  time: string;
  note?: string;
}) {
  const body = (
    <>
      <span className={`truncate text-[15px] ${mine ? "font-extrabold" : "font-semibold"}`}>
        {name}
      </span>
      <span className="truncate text-xs text-text-muted">{meta}</span>
    </>
  );
  return (
    <div
      className={`grid grid-cols-[44px_minmax(0,1fr)_auto] ${
        mine ? tint : stripe ? "bg-surface-sunken" : "bg-surface"
      }`}
    >
      <span
        className={`display-s grid place-items-center ${
          mine ? "bg-ink text-on-ink" : stripe ? "bg-tile-strong" : "bg-tile-soft"
        }`}
      >
        {badge}
      </span>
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
      <span className="flex flex-col items-end justify-center py-2 pr-4">
        <span className="display-s">{time}</span>
        {note ? <span className="text-[11px] text-text-muted">{note}</span> : null}
      </span>
    </div>
  );
}
