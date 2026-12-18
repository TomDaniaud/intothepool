"use client";

import { type PointerEvent, useEffect, useId, useRef, useState } from "react";
import { formatTime } from "@/lib/format";
import { smoothPath } from "@/lib/smooth-path";

export interface ChartDot {
  x: number;
  timeCs: number;
  /** Première ligne de l'infobulle (date et lieu) */
  label: string;
}

export interface ChartLine {
  id: string;
  name: string;
  color: string;
  /** Points reliés : meilleurs temps de saison */
  main: ChartDot[];
  /** Autres courses, en retrait */
  others?: ChartDot[];
}

export interface ChartBand {
  name: string;
  /** Bord rapide, médiane et bord lent à chaque position */
  points: Array<{ x: number; fastCs: number; midCs: number; slowCs: number }>;
}

export interface ChartTargetLine {
  label: string;
  timeCs: number;
}

const PAD = { top: 16, right: 24, bottom: 28, left: 52 };

/** Pas de graduation lisible : 4 à 6 repères, en valeurs rondes de natation */
function ticks(min: number, max: number): number[] {
  const steps = [10, 20, 50, 100, 200, 500, 1000, 1500, 3000, 6000, 12000];
  const step = steps.find((s) => (max - min) / s <= 6) ?? 30000;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v);
  return out;
}

/**
 * Courbes de temps, rapide en haut : un nageur ou plusieurs, une bande de niveau et des temps
 * visés. Survol ou doigt : la course la plus proche. Les mêmes chiffres sont dans un tableau.
 */
export function LevelChart({
  lines,
  band,
  targets = [],
  xTicks,
  label,
  height = 320,
}: {
  lines: ChartLine[];
  band?: ChartBand | null;
  targets?: ChartTargetLine[];
  xTicks: Array<{ x: number; label: string }>;
  /** Résumé pour les lecteurs d'écran */
  label: string;
  height?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [near, setNear] = useState<{ line: ChartLine; dot: ChartDot } | null>(null);
  const clip = useId();
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, entry.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const dots = lines.flatMap((l) => [...l.main, ...(l.others ?? [])]);
  if (dots.length === 0) return null;
  // Échelle : les meilleurs temps et la bande ; une contre-performance isolée sort du cadre
  const mains = lines.flatMap((l) => l.main.map((d) => d.timeCs));
  const bandTimes = band?.points.flatMap((p) => [p.fastCs, p.slowCs]) ?? [];
  const values = [...mains, ...bandTimes, ...targets.map((t) => t.timeCs)];
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const margin = Math.max(20, (rawMax - rawMin) * 0.08);
  const min = rawMin - margin;
  const max = rawMax + margin;
  const xs = [...xTicks.map((t) => t.x), ...dots.map((d) => d.x)];
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const innerW = width - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const xAt = (v: number) => PAD.left + (x1 === x0 ? 0.5 : (v - x0) / (x1 - x0)) * innerW;
  const yAt = (v: number) => PAD.top + ((v - min) / (max - min)) * innerH;

  // Libellés de l'axe : un sur deux, sur trois… quand la largeur manque
  const every = Math.max(1, Math.ceil((xTicks.length * 46) / innerW));
  const shownTicks = xTicks.filter((_, i) => (xTicks.length - 1 - i) % every === 0);

  const bandPath = band?.points.length
    ? `${band.points.map((p, i) => `${i ? "L" : "M"}${xAt(p.x).toFixed(1)},${yAt(p.fastCs).toFixed(1)}`).join("")}${[
        ...band.points,
      ]
        .reverse()
        .map((p) => `L${xAt(p.x).toFixed(1)},${yAt(p.slowCs).toFixed(1)}`)
        .join("")}Z`
    : null;
  const midPath = band
    ? band.points
        .map((p, i) => `${i ? "L" : "M"}${xAt(p.x).toFixed(1)},${yAt(p.midCs).toFixed(1)}`)
        .join("")
    : null;

  function onMove(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let best: typeof near = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const line of lines)
      for (const dot of [...line.main, ...(line.others ?? [])]) {
        if (dot.timeCs > max) continue;
        // L'horizontale compte plus : on lit d'abord une date
        const d = Math.hypot((xAt(dot.x) - px) * 1.6, yAt(dot.timeCs) - py);
        if (d < distance) {
          distance = d;
          best = { line, dot };
        }
      }
    setNear(best);
  }

  return (
    <div className="px-4">
      <div
        ref={box}
        className="relative touch-pan-y select-none"
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setNear(null)}
      >
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={label}
          className="block max-w-full"
        >
          <clipPath id={clip}>
            <rect x={PAD.left - 6} y={PAD.top - 6} width={innerW + 12} height={innerH + 12} />
          </clipPath>
          {ticks(min, max).map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={yAt(t)}
                y2={yAt(t)}
                stroke="var(--color-line)"
              />
              <text
                x={PAD.left - 8}
                y={yAt(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-text-muted text-[11px] tabular-nums"
              >
                {formatTime(t).replace(/\.00$/, "")}
              </text>
            </g>
          ))}
          {shownTicks.map((t) => (
            <text
              key={t.x}
              x={xAt(t.x)}
              y={height - 8}
              textAnchor="middle"
              className="fill-text-muted text-[11px] tabular-nums"
            >
              {t.label}
            </text>
          ))}
          <g clipPath={`url(#${clip})`}>
            {bandPath ? <path d={bandPath} fill="var(--color-level-reg-tint)" /> : null}
            {midPath ? (
              <path
                d={midPath}
                fill="none"
                stroke="var(--color-level-reg)"
                strokeWidth="1.5"
                opacity="0.55"
              />
            ) : null}
            {targets.map((t) => (
              <line
                key={`${t.label}-${t.timeCs}`}
                x1={PAD.left}
                x2={width - PAD.right}
                y1={yAt(t.timeCs)}
                y2={yAt(t.timeCs)}
                stroke="var(--color-text-secondary)"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
            ))}
            {lines.map((l) => (
              <g key={l.id}>
                {(l.others ?? []).map((d, i) => (
                  <circle
                    // biome-ignore lint/suspicious/noArrayIndexKey: courses du même jour, même temps
                    key={i}
                    cx={xAt(d.x)}
                    cy={yAt(d.timeCs)}
                    r="2.5"
                    fill={l.color}
                    opacity="0.28"
                  />
                ))}
                <path
                  d={smoothPath(l.main.map((d) => [xAt(d.x), yAt(d.timeCs)]))}
                  fill="none"
                  stroke={l.color}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {l.main.map((d) => (
                  <circle
                    key={d.x}
                    cx={xAt(d.x)}
                    cy={yAt(d.timeCs)}
                    r="4"
                    fill={l.color}
                    stroke="var(--color-surface)"
                    strokeWidth="2"
                  />
                ))}
              </g>
            ))}
          </g>
          {targets.map((t) => (
            <text
              key={`${t.label}-${t.timeCs}`}
              x={PAD.left + 6}
              y={yAt(t.timeCs) - 5}
              className="fill-text-secondary text-[11px] font-semibold"
            >
              {t.label} {formatTime(t.timeCs)}
            </text>
          ))}
          {near ? (
            <circle
              cx={xAt(near.dot.x)}
              cy={yAt(near.dot.timeCs)}
              r="6"
              fill="none"
              stroke={near.line.color}
              strokeWidth="2"
            />
          ) : null}
        </svg>
        {near ? (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-56 rounded-md bg-ink px-2.5 py-1.5 text-xs text-on-ink"
            style={{
              left: Math.min(Math.max(xAt(near.dot.x), 90), width - 90),
              top:
                yAt(near.dot.timeCs) < 80 ? yAt(near.dot.timeCs) + 14 : yAt(near.dot.timeCs) - 14,
              transform: `translate(-50%, ${yAt(near.dot.timeCs) < 80 ? "0" : "-100%"})`,
            }}
          >
            <span className="block text-sm font-bold tabular-nums">
              {formatTime(near.dot.timeCs)}
            </span>
            {lines.length > 1 ? <span className="block">{near.line.name}</span> : null}
            <span className="text-on-ink-muted">{near.dot.label}</span>
          </div>
        ) : null}
      </div>
      {lines.length > 1 || band ? (
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
          {lines.map((l) => (
            <li key={l.id} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-0.5 w-4 rounded"
                style={{ background: l.color }}
              />
              {l.name}
            </li>
          ))}
          {band ? (
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-3 w-4 rounded-sm bg-level-reg-tint" />
              {band.name}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
