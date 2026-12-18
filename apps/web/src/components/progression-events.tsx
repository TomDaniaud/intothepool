"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import Link from "@/components/link";
import {
  type ChartPoint,
  type ChartTarget,
  ProgressionChart,
} from "@/components/progression-chart";
import { Sparkline } from "@/components/sparkline";
import { ResultTime } from "@/components/timeline-row";
import { ExpandIcon, ListRow, QUIET_ACTION, RESULT_TIME } from "@/components/ui";
import { formatIsoDate, formatTime, progressionEventName } from "@/lib/format";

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
  /** Grilles de l'épreuve : la plus dure encore à faire, puis la plus dure déjà réussie */
  targets: ChartTarget[];
}

const eventName = progressionEventName;

/** Écart sur 12 mois, souligné comme un temps : vert s'il y a du progrès, rouge sinon */
export function YearGap({ cs, size }: { cs: number | null; size: string }) {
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
 * (record, petite courbe, écart sur 12 mois). Toucher une ligne la déplie : la petite courbe
 * glisse et grandit jusqu'au graphique, le temps et l'écart descendent en grossissant pour en
 * devenir le titre (View Transitions ; ouverture sans animation ailleurs ou si l'appareil
 * demande moins d'animations). Sous le titre restent le nombre de courses et le lieu du record.
 */
export function ProgressionEvents({
  iuf,
  events,
  initialOpen = null,
}: {
  iuf: string;
  events: ProgressionEvent[];
  /** Épreuve ouverte à l'arrivée (« NL-100 », depuis la fiche nageur), amenée à l'écran */
  initialOpen?: string | null;
}) {
  const [open, setOpen] = useState<string | null>(
    initialOpen && events.some((e) => `${e.stroke}-${e.distance}` === initialOpen)
      ? initialOpen
      : null,
  );

  // Arrivée sur une épreuve ouverte : sa ligne en haut de l'écran, sous la barre du site
  // biome-ignore lint/correctness/useExhaustiveDependencies: seulement à l'arrivée
  useEffect(() => {
    if (!open) return;
    const row = document.getElementById(`ligne-${events[0]?.poolSize}-${open}`);
    if (!row) return;
    const top = row.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top, behavior: "instant" });
  }, []);

  const toggle = (next: string | null) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm || !document.startViewTransition) {
      setOpen(next);
      return;
    }
    document.startViewTransition(() => flushSync(() => setOpen(next)));
  };

  return (
    <ul className="flex flex-col">
      {events.map((e) => {
        const key = `${e.stroke}-${e.distance}`;
        const isOpen = open === key;
        const panel = `epreuve-${e.poolSize}-${key}`;
        const name = `${e.poolSize}-${key}`;
        return (
          <li
            id={`ligne-${name}`}
            key={key}
            className={isOpen ? "bg-surface-sunken" : undefined}
            // Chaque ligne glisse à sa nouvelle place plutôt que de passer en fondu
            style={{ viewTransitionName: `ligne-${name}` }}
          >
            <ListRow
              title={eventName(e)}
              meta={
                isOpen
                  ? `${e.count} course${e.count > 1 ? "s" : ""} · record le ${formatIsoDate(e.record.date)}${e.record.place ? ` à ${e.record.place}` : ""}`
                  : `record le ${formatIsoDate(e.record.date)}`
              }
              expanded={isOpen}
              controls={panel}
              onToggle={() => toggle(isOpen ? null : key)}
              aside={
                isOpen ? null : (
                  <>
                    {e.points.length > 1 ? (
                      <Sparkline points={e.points} compact transitionName={`courbe-${name}`} />
                    ) : (
                      <span className="w-16 text-center text-xs font-normal text-text-muted">
                        1 course
                      </span>
                    )}
                    <span
                      className="flex w-[4.75rem] flex-col items-end gap-1 text-ink"
                      style={{ viewTransitionName: `temps-${name}` }}
                    >
                      <span className={RESULT_TIME}>{formatTime(e.record.timeCs)}</span>
                      <YearGap cs={e.yearImprovementCs} size="text-xs font-bold tabular-nums" />
                    </span>
                  </>
                )
              }
            />
            {isOpen && (
              <div id={panel} className="border-line border-b px-4 pt-1 pb-4">
                <ProgressionChart
                  points={e.points}
                  targets={e.targets}
                  label={eventName(e)}
                  transition={name}
                  action={
                    <Link
                      href={`/nageur/${iuf}/progression/${e.poolSize}-${e.stroke}-${e.distance}`}
                      className={`${QUIET_ACTION} -my-1.5`}
                    >
                      <ExpandIcon />
                      Ouvrir dans l'analyse
                    </Link>
                  }
                  rest={
                    <span className="flex items-baseline gap-1.5 text-[0.8125rem] text-text-muted">
                      <YearGap cs={e.yearImprovementCs} size="font-bold tabular-nums" />
                      sur 12 mois
                    </span>
                  }
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
