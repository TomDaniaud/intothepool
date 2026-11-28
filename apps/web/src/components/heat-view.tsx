"use client";

import type { HeatsPage } from "@intothepool/ffn";
import { useState } from "react";
import { formatTime } from "@/lib/format";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; page: HeatsPage };

/** Composition de la série du nageur, chargée à l'ouverture */
export function HeatView({
  eventId,
  heat,
  lane,
}: {
  eventId: string;
  heat: number;
  lane: number | null;
}) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function load() {
    if (state.kind !== "idle") return;
    setState({ kind: "loading" });
    try {
      const res = await fetch(`/api/heats/${eventId}`);
      if (res.status === 404)
        throw new Error("La composition des séries n'est pas encore publiée.");
      if (!res.ok)
        throw new Error("LiveFFN est momentanément indisponible. Réessayez dans quelques minutes.");
      setState({ kind: "done", page: (await res.json()) as HeatsPage });
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "Erreur de chargement.",
      });
    }
  }

  const current =
    state.kind === "done" ? state.page.heats.find((h) => h.number === heat) : undefined;

  return (
    <details className="mt-2" onToggle={(e) => (e.currentTarget.open ? load() : undefined)}>
      <summary className="cursor-pointer text-sm text-sky-700 hover:underline">
        Voir la série {heat}
      </summary>
      <div className="mt-2">
        {state.kind === "loading" && <p className="text-sm text-neutral-500">Chargement…</p>}
        {state.kind === "error" && <p className="text-sm text-amber-800">{state.message}</p>}
        {state.kind === "done" && !current && (
          <p className="text-sm text-neutral-500">Série introuvable.</p>
        )}
        {current && (
          <ol className="divide-y divide-neutral-100 overflow-hidden rounded-lg border border-neutral-200 text-sm">
            {current.lanes.map((l) => {
              const mine = l.lane === lane;
              return (
                <li
                  key={l.lane}
                  className={`flex gap-3 px-3 py-2 ${mine ? "bg-sky-50 font-medium" : ""}`}
                >
                  <span className="w-5 shrink-0 tabular-nums text-neutral-500">{l.lane}</span>
                  <span className="min-w-0 flex-1">
                    {l.relayMembers.length > 0 ? (
                      <>
                        {l.structureName}
                        <span className="block text-xs font-normal text-neutral-500">
                          {[l.swimmer, ...l.relayMembers].map((m) => m.name).join(", ")}
                        </span>
                      </>
                    ) : (
                      <>
                        {l.swimmer.name}
                        <span className="block text-xs font-normal text-neutral-500">
                          {[l.swimmer.birthYear, l.structureName].filter(Boolean).join(" · ")}
                        </span>
                      </>
                    )}
                  </span>
                  <span className="shrink-0 tabular-nums text-neutral-600">
                    {formatTime(l.entryTimeCs)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </details>
  );
}
