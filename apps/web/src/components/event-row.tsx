"use client";

import type { HeatsPage } from "@intothepool/ffn";
import Link from "next/link";
import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { Chevron } from "@/components/ui";
import { formatTime, statusLabel } from "@/lib/format";
import type { LiveRoundResults } from "@/lib/live-results";

type Loaded =
  | { kind: "results"; data: LiveRoundResults }
  | { kind: "heats"; data: HeatsPage }
  | { kind: "none" }
  | { kind: "error" };

/**
 * Une épreuve du programme d'une compétition ; un toucher ouvre le panneau du bas :
 * le classement si elle est nagée, sinon la composition des séries.
 */
export function EventRow({
  eventId,
  time,
  title,
  subtitle,
  swum,
  heatsPublished,
  gender,
}: {
  eventId: string;
  time: string;
  title: string;
  subtitle: string;
  swum: boolean;
  heatsPublished: boolean;
  gender: string;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  async function load() {
    if (loaded && loaded.kind !== "error") return;
    try {
      if (swum) {
        const res = await fetch(`/api/results/${eventId}`);
        if (res.ok) {
          setLoaded({ kind: "results", data: (await res.json()) as LiveRoundResults });
          return;
        }
      }
      if (heatsPublished) {
        const res = await fetch(`/api/heats/${eventId}`);
        if (res.ok) {
          setLoaded({ kind: "heats", data: (await res.json()) as HeatsPage });
          return;
        }
      }
      setLoaded({ kind: "none" });
    } catch {
      setLoaded({ kind: "error" });
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          load();
        }}
        className={`grid w-full grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-3 pr-4 pl-1.5 text-left`}
      >
        <span className={`display-xs text-right ${swum ? "text-ink" : "text-text-secondary"}`}>
          {time}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="display-xs truncate uppercase">{title}</span>
          <span className="truncate text-[13px] text-text-muted">{subtitle}</span>
        </span>
        <Chevron />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} subtitle={subtitle}>
        {loaded === null && <p className="px-4 py-3 text-[15px] text-text-muted">Chargement…</p>}
        {loaded?.kind === "error" && (
          <p className="px-4 py-3 text-[15px] text-text-secondary">
            LiveFFN est momentanément indisponible.
          </p>
        )}
        {loaded?.kind === "none" && (
          <p className="px-4 py-3 text-[15px] text-text-secondary">
            {swum ? "Résultats pas encore publiés." : "Composition des séries pas encore publiée."}
          </p>
        )}
        {loaded?.kind === "results" && <Ranking data={loaded.data} gender={gender} />}
        {loaded?.kind === "heats" && <Heats data={loaded.data} />}
      </Sheet>
    </>
  );
}

function SwimmerName({ iuf, name, meta }: { iuf: string | null; name: string; meta: string }) {
  const inner = (
    <>
      <span className="truncate text-[15px] font-semibold">{name}</span>
      <span className="truncate text-xs text-text-muted">{meta}</span>
    </>
  );
  return iuf ? (
    <Link
      href={`/nageur/${iuf}`}
      className="flex min-w-0 flex-col justify-center gap-0.5 px-3 py-2"
    >
      {inner}
    </Link>
  ) : (
    <span className="flex min-w-0 flex-col justify-center gap-0.5 px-3 py-2">{inner}</span>
  );
}

function Ranking({ data, gender }: { data: LiveRoundResults; gender: string }) {
  return (
    <ol className="flex flex-col gap-0.5">
      {data.results.map((r, i) => {
        const relay = r.relayLegs.length > 0;
        const stripe = i % 2 === 0;
        return (
          <li
            key={[
              r.rank,
              r.swimmer.iuf,
              r.swimmer.lastName,
              r.swimmer.firstName,
              r.structureName,
              r.timeCs,
              r.status,
            ].join("|")}
            className={`grid grid-cols-[44px_minmax(0,1fr)_auto] ${stripe ? "bg-surface-sunken" : "bg-surface"}`}
          >
            <span
              className={`display-s grid place-items-center ${stripe ? "bg-tile-strong" : "bg-tile-soft"}`}
            >
              {r.rank ?? "–"}
            </span>
            <SwimmerName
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
            />
            <span className="flex flex-col items-end justify-center py-2 pr-4">
              <span className="display-s">
                {r.status === "OK" ? formatTime(r.timeCs) : statusLabel(r.status, gender)}
              </span>
              <span className="text-[11px] text-text-muted">
                {[r.points ? `${r.points} pts` : null, r.qualification].filter(Boolean).join(" · ")}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Heats({ data }: { data: HeatsPage }) {
  return (
    <div className="flex flex-col">
      {data.heats.map((h) => (
        <section key={h.number} className="flex flex-col gap-0.5">
          <h3 className="label-band bg-tile-soft px-4 pt-2.5 pb-2">Série {h.number}</h3>
          {h.lanes.map((l, i) => {
            const relay = l.relayMembers.length > 0;
            const stripe = i % 2 === 0;
            return (
              <div
                key={l.lane}
                className={`grid grid-cols-[44px_minmax(0,1fr)_auto] ${stripe ? "bg-surface-sunken" : "bg-surface"}`}
              >
                <span
                  className={`display-s grid place-items-center ${stripe ? "bg-tile-strong" : "bg-tile-soft"}`}
                >
                  {l.lane}
                </span>
                <SwimmerName
                  iuf={null}
                  name={relay ? (l.structureName ?? "Relais") : l.swimmer.name}
                  meta={
                    relay
                      ? [l.swimmer, ...l.relayMembers].map((m) => m.name).join(", ")
                      : [l.swimmer.birthYear, l.structureName].filter(Boolean).join(" · ")
                  }
                />
                <span className="display-s flex items-center pr-4">
                  {formatTime(l.entryTimeCs)}
                </span>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
