"use client";

import type { Heat, HeatsPage } from "@intothepool/ffn";
import { useEffect, useMemo, useState } from "react";
import { formatTime, statusLabel } from "@/lib/format";
import {
  categoryMatchesAge,
  findLaneResult,
  type LiveResult,
  type LiveRoundResults,
} from "@/lib/live-results";

export interface RoundLink {
  /** Ancre de la carte du tour lié sur la page, si elle existe */
  anchor: string | null;
  round: string | null;
  category: string | null;
  time: string | null;
  eventId: string;
  heatsPublished: boolean;
  /** Le tour a déjà eu lieu (heure de début passée) */
  swum: boolean;
}

interface Props {
  eventId: string;
  swum: boolean;
  heatsPublished: boolean;
  heat: number | null;
  lane: number | null;
  isRelay: boolean;
  swimmer: { iuf: string; lastName: string; firstName: string; birthYear: number | null };
  /** Âge sportif (année de la compétition − année de naissance) */
  age: number | null;
  /** Tour suivant déjà présent dans les engagements (ex. la finale) */
  next: RoundLink | null;
  /** Tour précédent présent dans les engagements (ex. les séries) */
  previous: RoundLink | null;
  /** Finales programmées pour cette épreuve, pour annoncer une qualification */
  finals: RoundLink[];
  /** Ce tour-ci, pour le lien retour depuis une finale affichée en dessous */
  self?: RoundLink | null;
}

const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function ordinal(n: number) {
  return `${n}${n === 1 ? "er" : "e"}`;
}

export function RaceRound(props: Props) {
  const [round, setRound] = useState<LiveRoundResults | null>(null);
  const [heats, setHeats] = useState<HeatsPage | null>(null);
  const [heatsState, setHeatsState] = useState<"idle" | "loading" | "error">("idle");
  const { eventId, swum } = props;

  // Résultats du tour : chargés d'emblée s'il est nagé (réponse partagée en cache)
  useEffect(() => {
    if (!swum) return;
    const controller = new AbortController();
    fetch(`/api/results/${eventId}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<LiveRoundResults>) : null))
      .then(setRound)
      .catch(() => undefined);
    return () => controller.abort();
  }, [eventId, swum]);

  const mine = useMemo(() => findMine(round, props.swimmer), [round, props.swimmer]);

  async function loadHeats() {
    if (heats || heatsState === "loading") return;
    setHeatsState("loading");
    try {
      const res = await fetch(`/api/heats/${eventId}`);
      if (!res.ok) throw new Error();
      setHeats((await res.json()) as HeatsPage);
      setHeatsState("idle");
    } catch {
      setHeatsState("error");
    }
  }

  // Finale annoncée : qualifié·e mais la finale n'est pas encore dans les engagements
  const qualifiedFinal = useMemo(() => {
    const letter = mine?.result.qualification?.match(/^QF([A-Z])$/)?.[1];
    if (!letter || props.next) return null;
    const sameRound = props.finals.filter((f) => norm(f.round ?? "") === norm(`Finale ${letter}`));
    const byAge = sameRound.filter((f) => categoryMatchesAge(f.category, props.age) === true);
    return byAge[0] ?? (sameRound.length === 1 ? sameRound[0] : null) ?? null;
  }, [mine, props.next, props.finals, props.age]);

  const r = mine?.result;
  return (
    <div className="mt-2 flex flex-col gap-2">
      {props.previous && (
        <a
          href={`#${props.previous.anchor}`}
          className="w-fit text-xs text-sky-700 hover:underline"
        >
          ← depuis les {props.previous.round?.toLowerCase() ?? "tours précédents"}
        </a>
      )}

      {r && (
        <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
          <p>
            <span className="font-semibold tabular-nums">
              {r.status === "OK" ? formatTime(r.timeCs) : statusLabel[r.status]}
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
                  ? `${ordinal(r.rank)} / ${round?.rankedCount ?? "?"}`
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

      {props.next && (
        <a
          href={`#${props.next.anchor}`}
          className="w-fit rounded-full bg-sky-700 px-3 py-1 text-xs font-medium text-white hover:bg-sky-800"
        >
          Qualifié·e → {props.next.round}
          {props.next.time ? ` · ${props.next.time.replace(":", "h")}` : ""}
        </a>
      )}
      {qualifiedFinal &&
        (finalReady(qualifiedFinal) ? (
          <a
            href={`#tour-${qualifiedFinal.eventId}`}
            className="w-fit rounded-full bg-sky-700 px-3 py-1 text-xs font-medium text-white hover:bg-sky-800"
          >
            Qualifié·e → {qualifiedFinal.round}
            {qualifiedFinal.time ? ` · ${qualifiedFinal.time.replace(":", "h")}` : ""}
          </a>
        ) : (
          <p className="w-fit rounded-full bg-sky-100 px-3 py-1 text-xs font-medium text-sky-900">
            Qualifié·e pour la {qualifiedFinal.round}
            {qualifiedFinal.time ? ` · ${qualifiedFinal.time.replace(":", "h")}` : ""} — composition
            pas encore publiée
          </p>
        ))}

      {props.heatsPublished && (
        <details onToggle={(e) => (e.currentTarget.open ? loadHeats() : undefined)}>
          <summary className="cursor-pointer text-sm text-sky-700 hover:underline">
            {props.heat !== null ? `Voir la série ${props.heat}` : "Voir la course"}
            {swum ? " avec les temps réalisés" : ""}
          </summary>
          <div className="mt-2">
            {heatsState === "loading" && <p className="text-sm text-neutral-500">Chargement…</p>}
            {heatsState === "error" && (
              <p className="text-sm text-amber-800">LiveFFN est momentanément indisponible.</p>
            )}
            {heats && (
              <HeatTable
                {...locate(heats, props.heat, props.lane, props.swimmer)}
                results={round?.results ?? []}
                isRelay={props.isRelay}
              />
            )}
          </div>
        </details>
      )}

      {qualifiedFinal && finalReady(qualifiedFinal) && (
        <div
          id={`tour-${qualifiedFinal.eventId}`}
          className="mt-2 scroll-mt-6 rounded-xl border border-sky-200 bg-sky-50/40 p-3 target:border-sky-500 target:ring-2 target:ring-sky-200"
        >
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium">
              {qualifiedFinal.round}
              {qualifiedFinal.category ? (
                <span className="font-normal text-neutral-600"> · {qualifiedFinal.category}</span>
              ) : null}
            </p>
            <p className="shrink-0 tabular-nums text-neutral-700">
              {qualifiedFinal.time?.replace(":", "h") ?? ""}
            </p>
          </div>
          <RaceRound
            eventId={qualifiedFinal.eventId}
            swum={qualifiedFinal.swum}
            heatsPublished={qualifiedFinal.heatsPublished}
            heat={null}
            lane={null}
            isRelay={props.isRelay}
            swimmer={props.swimmer}
            age={props.age}
            next={null}
            previous={props.self ?? null}
            finals={[]}
          />
        </div>
      )}
    </div>
  );
}

/** Une finale s'affiche comme sa propre carte dès qu'elle est nagée ou que sa composition est publiée */
const finalReady = (f: RoundLink) => f.swum || f.heatsPublished;

/**
 * Série à afficher : celle indiquée par l'engagement, sinon celle où figure le nageur
 * (cas d'une finale absente de ses engagements sur LiveFFN).
 */
function locate(
  page: HeatsPage,
  heat: number | null,
  lane: number | null,
  swimmer: Props["swimmer"],
) {
  if (heat !== null) return { heat: page.heats.find((h) => h.number === heat) ?? null, lane };
  const target = norm(`${swimmer.lastName} ${swimmer.firstName}`);
  for (const h of page.heats) {
    const found = h.lanes.find(
      (l) =>
        norm(l.swimmer.name) === target ||
        (norm(l.swimmer.name).startsWith(norm(swimmer.lastName)) &&
          l.swimmer.birthYear === swimmer.birthYear),
    );
    if (found) return { heat: h, lane: found.lane };
  }
  return { heat: page.heats[0] ?? null, lane: null };
}

function findMine(round: LiveRoundResults | null, swimmer: Props["swimmer"]) {
  if (!round) return null;
  const isMe = (s: LiveResult["swimmer"]) =>
    (s.iuf !== null && s.iuf === swimmer.iuf) ||
    (norm(`${s.lastName} ${s.firstName}`) === norm(`${swimmer.lastName} ${swimmer.firstName}`) &&
      (swimmer.birthYear === null || s.birthYear === swimmer.birthYear));
  for (const result of round.results) {
    if (result.relayLegs.length > 0) {
      const leg = result.relayLegs.find((l) => isMe(l.swimmer));
      if (leg) return { result, leg: leg.order, legTimeCs: leg.legTimeCs };
    } else if (isMe(result.swimmer)) {
      return { result, leg: null as number | null, legTimeCs: null as number | null };
    }
  }
  return null;
}

/** Composition de la série, complétée des temps réalisés et de la place dans la série */
function HeatTable({
  heat,
  lane,
  results,
  isRelay,
}: {
  heat: Heat | null;
  lane: number | null;
  results: LiveResult[];
  isRelay: boolean;
}) {
  if (!heat) return <p className="text-sm text-neutral-500">Série introuvable.</p>;
  const used = new Set<LiveResult>();
  const rows = heat.lanes.map((l) => ({
    lane: l,
    result: findLaneResult(
      {
        name: l.swimmer.name,
        birthYear: l.swimmer.birthYear,
        structureName: l.structureName,
        isRelay,
      },
      results,
      used,
    ),
  }));
  // Place dans la série : temps valides, du plus rapide au plus lent
  const timed = rows
    .filter((row) => row.result?.status === "OK" && row.result.timeCs !== null)
    .sort((a, b) => (a.result?.timeCs ?? 0) - (b.result?.timeCs ?? 0));
  const heatPlace = new Map(timed.map((row, i) => [row.lane.lane, i + 1]));
  const anyResult = rows.some((row) => row.result);

  return (
    <ol className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200 text-sm">
      {rows.map(({ lane: l, result }) => {
        const mine = l.lane === lane;
        const place = heatPlace.get(l.lane);
        return (
          <li
            key={l.lane}
            className={`flex items-center gap-3 px-3 py-2 ${mine ? "bg-sky-50 font-medium" : ""}`}
          >
            <span className="w-5 shrink-0 tabular-nums text-neutral-500">{l.lane}</span>
            <span className="min-w-0 flex-1">
              {l.relayMembers.length > 0 ? l.structureName : l.swimmer.name}
              <span className="block text-xs font-normal text-neutral-500">
                {l.relayMembers.length > 0
                  ? [l.swimmer, ...l.relayMembers].map((m) => m.name).join(", ")
                  : [l.swimmer.birthYear, l.structureName].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              {anyResult ? (
                <>
                  <span className="block font-semibold">
                    {result
                      ? result.status === "OK"
                        ? formatTime(result.timeCs)
                        : statusLabel[result.status]
                      : "—"}
                  </span>
                  <span className="block text-xs font-normal text-neutral-500">
                    {place ? `${ordinal(place)} série` : ""}
                    {result?.rank ? ` · ${ordinal(result.rank)} tour` : ""}
                    {` · eng. ${formatTime(l.entryTimeCs)}`}
                  </span>
                </>
              ) : (
                <span className="text-neutral-600">{formatTime(l.entryTimeCs)}</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
