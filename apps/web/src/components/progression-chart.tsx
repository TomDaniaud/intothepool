"use client";

import { type KeyboardEvent, type PointerEvent, useState } from "react";
import { formatIsoDate, formatTime } from "@/lib/format";
import { smoothPath } from "@/lib/smooth-path";

export interface ChartPoint {
  date: string;
  timeCs: number;
  personalBest: boolean;
  city: string | null;
}

/** Temps visé, tracé en pointillé (grille de qualification de l'épreuve) */
export interface ChartTarget {
  label: string;
  timeCs: number;
}

const DAY = 86_400_000;
/** Période montrée : les trois dernières années de l'épreuve */
const WINDOW = 3 * 365.25 * DAY;
// Repère du dessin (le SVG s'étire à la largeur de la page)
const W = 340;
const H = 150;
const PAD = 8;

const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/**
 * Courbe d'une épreuve, à la manière d'une appli de bourse : un gros temps en titre, une
 * courbe nue dessous. Glisser le doigt (ou survoler à la souris) sur la courbe : le titre suit
 * la course touchée, avec son écart au record d'avant, sa date et sa ville ; en lâchant, il
 * revient à la dernière course. Flèches au clavier. Trois dernières années de l'épreuve.
 */
export function ProgressionChart({
  points: all,
  target,
  label,
}: {
  points: ChartPoint[];
  target: ChartTarget | null;
  /** Épreuve, pour le libellé lu par les lecteurs d'écran */
  label: string;
}) {
  const lastT = time(all.at(-1)?.date ?? "1970-01-01");
  const firstIndex = Math.max(
    0,
    all.findIndex((p) => time(p.date) >= lastT - WINDOW),
  );
  const points = all.slice(firstIndex);
  const [selected, setSelected] = useState<number | null>(null);
  const current = Math.min(selected ?? points.length - 1, points.length - 1);

  const ts = points.map((p) => time(p.date));
  const from = ts[0] ?? lastT;
  const span = Math.max(lastT - from, DAY);
  const x = (t: number) => PAD + ((t - from) / span) * (W - 2 * PAD);
  const times = points.map((p) => p.timeCs);
  let lo = Math.min(...times);
  let hi = Math.max(...times);
  // Grille montrée si elle est à portée (pas plus loin que l'amplitude des temps)
  const showTarget = target !== null && target.timeCs >= lo - Math.max(hi - lo, 100);
  if (showTarget && target) lo = Math.min(lo, target.timeCs);
  const margin = Math.max(20, (hi - lo) * 0.08);
  lo -= margin;
  hi += margin;
  // Temps plus faible = meilleur = plus haut
  const y = (cs: number) => PAD + ((cs - lo) / (hi - lo)) * (H - 2 * PAD);
  const line = smoothPath(points.map((p, i) => [x(ts[i] ?? 0), y(p.timeCs)]));
  const targetY = showTarget && target ? y(target.timeCs) : null;

  // Course sous le curseur : écart au meilleur temps d'avant (toutes années)
  const shown = points[current];
  const before = all.slice(0, firstIndex + current).map((p) => p.timeCs);
  const previous = before.length ? Math.min(...before) : null;
  const diff = shown && previous !== null ? shown.timeCs - previous : null;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const at = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    ts.forEach((t, i) => {
      if (Math.abs(x(t) - at) < Math.abs(x(ts[best] ?? 0) - at)) best = i;
    });
    setSelected(best);
  };
  const release = () => setSelected(null);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const step = e.key === "ArrowLeft" ? -1 : 1;
    setSelected(Math.min(Math.max(current + step, 0), points.length - 1));
  };

  if (!shown) return null;
  const cx = x(ts[current] ?? 0);
  const cy = y(shown.timeCs);

  return (
    <div
      role="application"
      aria-label={`${label} : flèches pour parcourir les courses`}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: rôle application, réglable au clavier
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={release}
      className="flex flex-col gap-2.5 rounded-md outline-offset-2 focus-visible:outline-3 focus-visible:outline-ink"
    >
      {/* Course sous le curseur : temps en vedette, écart, date et ville */}
      <p className="flex min-h-16 flex-col gap-0.5" aria-live="polite">
        <span className="figure-l">{formatTime(shown.timeCs)}</span>
        <span className="flex flex-wrap items-baseline gap-x-1.5 text-[0.8125rem]">
          <span
            className={`font-bold tabular-nums ${
              diff === null ? "text-text-muted" : diff < 0 ? "text-better-text" : "text-worse-text"
            }`}
          >
            {diff === null
              ? "1re course"
              : `${diff < 0 ? "−" : "+"}${formatTime(Math.abs(diff))} s`}
          </span>
          <span className="text-text-muted">
            {[
              diff === null ? null : diff < 0 ? "nouveau record" : "sur le record",
              formatIsoDate(shown.date),
              shown.city,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </p>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full cursor-crosshair touch-pan-y select-none"
          role="img"
          aria-label={`${label} : ${points.length} course${points.length > 1 ? "s" : ""}, de ${formatTime(points[0]?.timeCs ?? 0)} à ${formatTime(points.at(-1)?.timeCs ?? 0)}`}
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerUp={(e) => {
            if (e.pointerType !== "mouse") release();
          }}
          onPointerLeave={release}
          onPointerCancel={release}
        >
          {targetY !== null && (
            <line
              x1={0}
              x2={W}
              y1={targetY}
              y2={targetY}
              className="stroke-text-muted"
              strokeWidth={1}
              strokeDasharray="2 4"
            />
          )}
          <path
            d={line}
            fill="none"
            className="stroke-ink"
            strokeWidth={2.25}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {selected !== null && (
            <line
              x1={cx}
              x2={cx}
              y1={0}
              y2={H}
              className="stroke-ink"
              strokeWidth={1}
              opacity={0.3}
            />
          )}
          <circle
            cx={cx}
            cy={cy}
            r={4.5}
            className="fill-ink stroke-surface-sunken"
            strokeWidth={2}
          />
        </svg>
        {target && targetY !== null && (
          <span
            className="pointer-events-none absolute right-0 -translate-y-full pb-0.5 text-[0.625rem] font-semibold text-text-muted"
            style={{ top: `${(targetY / H) * 100}%` }}
          >
            {target.label} · {formatTime(target.timeCs)}
          </span>
        )}
      </div>

      <div className="flex justify-between gap-2 text-[0.6875rem] text-text-muted">
        <span>{formatIsoDate(points[0]?.date ?? "")}</span>
        <span>Glisser le doigt sur la courbe</span>
        <span>{formatIsoDate(points.at(-1)?.date ?? "")}</span>
      </div>
    </div>
  );
}
