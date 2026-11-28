"use client";

import { useEffect, useState } from "react";
import { formatTime, statusLabel } from "@/lib/format";
import type { LiveResult, LiveRoundResults } from "@/lib/live-results";

interface Props {
  eventId: string;
  iuf: string;
  lastName: string;
  firstName: string;
  birthYear: number | null;
}

const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

type Found = { result: LiveResult; legTimeCs: number | null; leg: number | null };

/** Résultat du nageur dans un tour déjà nagé, lu en direct (réponse partagée en cache) */
export function LiveResultLine(props: Props) {
  const [state, setState] = useState<
    { kind: "loading" } | { kind: "none" } | { kind: "found"; rankedCount: number; found: Found }
  >({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/results/${props.eventId}`, { signal: controller.signal });
        if (!res.ok) return setState({ kind: "none" });
        const round = (await res.json()) as LiveRoundResults;
        const isMe = (s: LiveResult["swimmer"]) =>
          (s.iuf !== null && s.iuf === props.iuf) ||
          (norm(`${s.lastName} ${s.firstName}`) === norm(`${props.lastName} ${props.firstName}`) &&
            (props.birthYear === null || s.birthYear === props.birthYear));
        let found: Found | null = null;
        for (const result of round.results) {
          if (result.relayLegs.length > 0) {
            const leg = result.relayLegs.find((l) => isMe(l.swimmer));
            if (leg) found = { result, legTimeCs: leg.legTimeCs, leg: leg.order };
          } else if (isMe(result.swimmer)) {
            found = { result, legTimeCs: null, leg: null };
          }
          if (found) break;
        }
        setState(
          found ? { kind: "found", rankedCount: round.rankedCount, found } : { kind: "none" },
        );
      } catch {
        if (!controller.signal.aborted) setState({ kind: "none" });
      }
    })();
    return () => controller.abort();
  }, [props.eventId, props.iuf, props.lastName, props.firstName, props.birthYear]);

  if (state.kind !== "found") return null;
  const { result: r, legTimeCs, leg } = state.found;
  const time = r.status === "OK" ? formatTime(r.timeCs) : statusLabel[r.status];

  return (
    <div className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
      <p>
        <span className="font-semibold tabular-nums">{time}</span>
        {leg !== null && legTimeCs !== null && (
          <span className="tabular-nums">
            {" "}
            · relayeur {leg} en {formatTime(legTimeCs)}
          </span>
        )}
        {[
          r.horsConcours
            ? "hors concours"
            : r.rank
              ? `${r.rank}${r.rank === 1 ? "er" : "e"} / ${state.rankedCount}`
              : null,
          r.points ? `${r.points} pts` : null,
          r.qualification,
          r.statusDetail,
        ]
          .filter(Boolean)
          .map((part) => ` · ${part}`)
          .join("")}
      </p>
      {r.splits.length > 1 && leg === null && (
        <p className="mt-0.5 text-xs tabular-nums text-emerald-900/70">
          {r.splits.map((s) => `${s.distance} m ${formatTime(s.cumulativeCs)}`).join(" · ")}
        </p>
      )}
    </div>
  );
}
