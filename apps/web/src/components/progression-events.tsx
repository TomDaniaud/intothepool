"use client";

import { useState } from "react";
import {
  type ChartPoint,
  type ChartTarget,
  ProgressionChart,
} from "@/components/progression-chart";
import { Sparkline } from "@/components/sparkline";
import { ResultTime } from "@/components/timeline-row";
import { ListRow, RESULT_TIME, Tile, Tiles } from "@/components/ui";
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
 * (record, petite courbe, écart sur 12 mois). Toucher une ligne la déplie : la valeur à droite
 * laisse place à trois cases (record, écart, courses) et la petite courbe au graphique,
 * réglable aux doigts.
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
              meta={`record le ${formatIsoDate(e.record.date)}${isOpen && e.record.place ? ` à ${e.record.place}` : ""}`}
              expanded={isOpen}
              controls={panel}
              onToggle={() => setOpen(isOpen ? null : key)}
              aside={
                isOpen ? null : (
                  <>
                    {e.points.length > 1 ? (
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
                )
              }
            />
            {isOpen && (
              <div id={panel} className="flex flex-col gap-3 border-line border-b pb-4">
                <Tiles columns="repeat(3, minmax(0, 1fr))">
                  <Tile
                    wrap
                    className="bg-tile-strong text-ink"
                    bigClassName="figure-s"
                    smallClassName="text-text-secondary"
                    big={formatTime(e.record.timeCs)}
                    small="record"
                  />
                  <Tile
                    wrap
                    className="bg-tile-soft text-ink"
                    bigClassName="figure-s"
                    smallClassName="text-text-secondary"
                    big={<YearGap cs={e.yearImprovementCs} size="figure-s" />}
                    small="sur 12 mois"
                  />
                  <Tile
                    wrap
                    className="bg-tile-soft text-ink"
                    bigClassName="figure-s"
                    smallClassName="text-text-secondary"
                    big={e.count}
                    small={`course${e.count > 1 ? "s" : ""}`}
                  />
                </Tiles>
                <div className="px-4">
                  <ProgressionChart points={e.points} target={e.target} label={eventName(e)} />
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
