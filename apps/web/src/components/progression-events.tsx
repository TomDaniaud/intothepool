"use client";

import { useState } from "react";
import {
  type ChartPoint,
  type ChartTarget,
  ProgressionChart,
} from "@/components/progression-chart";
import { Sparkline } from "@/components/sparkline";
import { Chevron } from "@/components/ui";
import { formatIsoDate, formatTime, strokeLabel } from "@/lib/format";

export interface ProgressionEvent {
  distance: number;
  stroke: string;
  poolSize: "25" | "50";
  count: number;
  /** Record : historique Extranat complété par les courses en base */
  record: { timeCs: number; date: string; place: string | null };
  /** Gain sur 12 mois (> 0 = progrès), null sans comparaison possible */
  yearImprovementCs: number | null;
  points: ChartPoint[];
  target: ChartTarget | null;
}

const SHORT: Record<string, string> = {
  NL: "NL",
  DOS: "Dos",
  BRASSE: "Brasse",
  PAP: "Pap",
  "4N": "4 Nages",
};

const eventName = (e: ProgressionEvent) => `${e.distance} ${SHORT[e.stroke] ?? e.stroke}`;

/** Écart sur 12 mois : vert s'il y a du progrès, rouge sinon, tiret sans comparaison */
function YearChip({ cs, size = "sm" }: { cs: number | null; size?: "sm" | "md" }) {
  const text = size === "md" ? "text-base" : "text-xs";
  if (cs === null)
    return (
      <span className={`bg-tile-soft px-1.5 py-0.5 font-semibold text-text-muted ${text}`}>—</span>
    );
  return (
    <span
      className={`px-1.5 py-0.5 font-bold tabular-nums ${text} ${cs > 0 ? "bg-better" : "bg-worse"}`}
    >
      {cs > 0 ? "−" : "+"}
      {formatTime(Math.abs(cs))} s
    </span>
  );
}

/**
 * Épreuves d'un bassin, groupées par nage : une ligne compacte chacune (record, écart sur 12
 * mois, petite courbe). Toucher une ligne la déplie : son en-tête se réorganise en trois
 * chiffres et la petite courbe laisse place au graphique, réglable aux doigts.
 */
export function ProgressionEvents({ events }: { events: ProgressionEvent[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const groups = new Map<string, ProgressionEvent[]>();
  for (const e of events) groups.set(e.stroke, [...(groups.get(e.stroke) ?? []), e]);

  return (
    <div className="flex flex-col">
      {[...groups].map(([stroke, list]) => (
        <section key={stroke}>
          <h2 className="eyebrow px-4 pt-5 pb-1.5 text-text-secondary">{strokeLabel(stroke)}</h2>
          <ul className="flex flex-col">
            {list.map((e) => {
              const key = `${e.stroke}-${e.distance}`;
              const isOpen = open === key;
              const panel = `epreuve-${e.poolSize}-${key}`;
              return (
                <li
                  key={key}
                  className={`border-line border-b ${isOpen ? "bg-surface-sunken" : ""}`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panel}
                    onClick={() => setOpen(isOpen ? null : key)}
                    className="flex w-full flex-col px-4 text-left"
                  >
                    {isOpen ? <OpenHeader e={e} /> : <ClosedHeader e={e} />}
                  </button>
                  {isOpen && (
                    <div id={panel} className="px-4 pb-4">
                      <ProgressionChart points={e.points} target={e.target} label={eventName(e)} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ClosedHeader({ e }: { e: ProgressionEvent }) {
  return (
    <span className="flex min-h-15 items-center gap-3 py-2.5">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[0.9375rem] font-bold">{eventName(e)}</span>
        <span className="truncate text-xs text-text-muted">
          record le {formatIsoDate(e.record.date)}
        </span>
      </span>
      {e.points.length > 1 ? (
        <Sparkline points={e.points} compact />
      ) : (
        <span className="w-16 shrink-0 text-center text-[0.6875rem] text-text-muted">1 course</span>
      )}
      <span className="flex w-[4.75rem] shrink-0 flex-col items-end gap-1">
        <span className="text-base font-bold tabular-nums">{formatTime(e.record.timeCs)}</span>
        <YearChip cs={e.yearImprovementCs} />
      </span>
      <Chevron className="rotate-90 text-text-muted" />
    </span>
  );
}

/** Ligne dépliée : le nom en titre, puis record, écart sur 12 mois et nombre de courses */
function OpenHeader({ e }: { e: ProgressionEvent }) {
  return (
    <span className="flex flex-col gap-2.5 pt-3.5 pb-3">
      <span className="flex items-center justify-between gap-3">
        <span className="display-s uppercase">{eventName(e)}</span>
        <Chevron className="-rotate-90 text-text-secondary" />
      </span>
      <span className="grid grid-cols-3 gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="figure-s">{formatTime(e.record.timeCs)}</span>
          <span className="text-[0.6875rem] leading-snug text-text-secondary">
            record · {formatIsoDate(e.record.date)}
            {e.record.place ? ` à ${e.record.place}` : ""}
          </span>
        </span>
        <span className="flex min-w-0 flex-col items-start gap-0.5">
          <YearChip cs={e.yearImprovementCs} size="md" />
          <span className="text-[0.6875rem] leading-snug text-text-secondary">sur 12 mois</span>
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="figure-s">{e.count}</span>
          <span className="text-[0.6875rem] leading-snug text-text-secondary">
            course{e.count > 1 ? "s" : ""} en {e.poolSize} m
          </span>
        </span>
      </span>
    </span>
  );
}
