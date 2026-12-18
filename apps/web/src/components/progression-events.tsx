"use client";

import { useState } from "react";
import {
  type ChartPoint,
  type ChartTarget,
  ProgressionChart,
} from "@/components/progression-chart";
import { Sparkline } from "@/components/sparkline";
import { ResultTime } from "@/components/timeline-row";
import { ListRow, RESULT_TIME } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";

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

/** Écart sur 12 mois, souligné comme un temps : vert s'il y a du progrès, rouge sinon */
function YearGap({ cs, size }: { cs: number | null; size: string }) {
  if (cs === null) return <ResultTime text="—" tone="neutral" size={size} />;
  return (
    <ResultTime
      text={`${cs > 0 ? "−" : "+"}${formatTime(Math.abs(cs))} s`}
      tone={cs > 0 ? "better" : "worse"}
      size={size}
    />
  );
}

/**
 * Épreuves d'un bassin, en une liste continue (par nage puis distance) : une ligne chacune
 * (record, petite courbe, écart sur 12 mois). Toucher une ligne la déplie : elle garde record et
 * écart à droite, ajoute le nombre de courses et le lieu du record, et la petite courbe laisse
 * place au graphique, réglable aux doigts.
 */
export function ProgressionEvents({ events }: { events: ProgressionEvent[] }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <ul className="flex flex-col">
      {events.map((e) => {
        const key = `${e.stroke}-${e.distance}`;
        const isOpen = open === key;
        const panel = `epreuve-${e.poolSize}-${key}`;
        return (
          <li key={key} className={isOpen ? "bg-surface-sunken" : undefined}>
            <ListRow
              title={eventName(e)}
              meta={
                isOpen
                  ? `${e.count} course${e.count > 1 ? "s" : ""} · record le ${formatIsoDate(e.record.date)}${e.record.place ? ` à ${e.record.place}` : ""}`
                  : `record le ${formatIsoDate(e.record.date)}`
              }
              expanded={isOpen}
              controls={panel}
              onToggle={() => setOpen(isOpen ? null : key)}
              aside={
                <>
                  {isOpen ? null : e.points.length > 1 ? (
                    <Sparkline points={e.points} compact />
                  ) : (
                    <span className="w-16 text-center text-xs font-normal text-text-muted">
                      1 course
                    </span>
                  )}
                  <span className="flex w-[4.75rem] flex-col items-end gap-1 text-ink">
                    <span className={RESULT_TIME}>{formatTime(e.record.timeCs)}</span>
                    <YearGap cs={e.yearImprovementCs} size="text-xs font-bold tabular-nums" />
                  </span>
                </>
              }
            />
            {isOpen && (
              <div id={panel} className="border-line border-b px-4 pt-3 pb-4">
                <ProgressionChart points={e.points} target={e.target} label={eventName(e)} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
