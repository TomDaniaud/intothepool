"use client";

import { type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from "react";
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
/** Plage la plus courte qu'on peut afficher en zoomant */
const MIN_SPAN = 45 * DAY;
// Repère du dessin (le SVG s'étire à la largeur de la page)
const W = 340;
const H = 190;
const L = 36;
const R = 6;
const T = 10;
const B = 22;
const PW = W - L - R;
const PH = H - T - B;
const MONTHS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const dot = (x: number, y: number, r: number) =>
  `M${(x - r).toFixed(1)},${y.toFixed(1)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;

/** Saison FFN d'une date : celle qui commence le 1er septembre précédent */
const seasonOf = (t: number) => {
  const d = new Date(t);
  return d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
};

/**
 * Courbe d'une épreuve, dans le temps : temps (plus haut = plus rapide), saisons en fond,
 * escalier vert du record en cours, temps visé en pointillé. Plage de dates réglée aux doigts :
 * pincer pour zoomer, glisser pour se déplacer, toucher une course pour son détail, toucher
 * deux fois pour revenir aux trois dernières saisons. Sur ordinateur : pincer le pavé tactile (ou Ctrl + molette),
 * cliquer-glisser, flèches et +/− au clavier.
 */
export function ProgressionChart({
  points,
  target,
  label,
}: {
  points: ChartPoint[];
  target: ChartTarget | null;
  /** Épreuve, pour le libellé lu par les lecteurs d'écran */
  label: string;
}) {
  const ts = points.map((p) => time(p.date));
  const first = ts[0] ?? 0;
  const last = ts.at(-1) ?? first;
  const pad = Math.max((last - first) * 0.05, 20 * DAY);
  const min = first - pad;
  const max = last + pad;

  // Vue de départ : les trois dernières saisons (tout l'historique s'il est plus court) ;
  // le reste s'atteint en dézoomant
  const home: [number, number] = [Math.max(min, Date.UTC(seasonOf(last) - 2, 8, 1)), max];
  const [range, setRange] = useState<[number, number]>(home);
  const [selected, setSelected] = useState(points.length - 1);
  const svgRef = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, number>());
  const gesture = useRef<{
    from: number;
    to: number;
    /** Position (fraction de la zone de tracé) et écart des doigts au début du geste */
    anchor: number;
    spread: number;
    moved: boolean;
    pinch: boolean;
  } | null>(null);
  const lastTap = useRef(0);
  // Identifiant sans caractères spéciaux : il sert dans url(#…)
  const clipId = `plot${useId().replace(/[^\w-]/g, "")}`;

  const clamp = (from: number, to: number): [number, number] => {
    const span = Math.min(Math.max(to - from, MIN_SPAN), max - min);
    const start = Math.min(Math.max(from, min), max - span);
    return [start, start + span];
  };

  // Fraction de la zone de tracé sous un x d'écran
  const fraction = (clientX: number) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return 0.5;
    return ((clientX - box.left) / box.width) * (W / PW) - L / PW;
  };

  // Pincement du pavé tactile (molette + Ctrl) : écouteur non passif pour garder la page fixe
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const f = fraction(e.clientX);
      setRange(([from, to]) => {
        const at = from + f * (to - from);
        const span = (to - from) * Math.exp(e.deltaY * 0.01);
        return clamp(at - f * span, at + (1 - f) * span);
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  });

  const startGesture = () => {
    const xs = [...pointers.current.values()];
    const pinch = xs.length >= 2;
    const a = xs[0] ?? 0;
    const b = xs[1] ?? a;
    gesture.current = {
      from: range[0],
      to: range[1],
      anchor: fraction((a + b) / 2),
      spread: Math.abs(a - b),
      moved: gesture.current?.moved ?? false,
      pinch,
    };
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    // Le geste continue hors du graphique ; sans capture possible (pointeur déjà levé), tant pis
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    pointers.current.set(e.pointerId, e.clientX);
    if (pointers.current.size === 1) gesture.current = null;
    startGesture();
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, e.clientX);
    const xs = [...pointers.current.values()];
    const a = xs[0] ?? 0;
    const b = xs[1] ?? a;
    const mid = fraction((a + b) / 2);
    const span = g.to - g.from;
    if (g.pinch && xs.length >= 2) {
      // L'instant sous le milieu des doigts y reste ; l'écart des doigts règle la plage
      const next = span * (g.spread / Math.max(Math.abs(a - b), 1));
      const at = g.from + g.anchor * span;
      g.moved = true;
      setRange(clamp(at - mid * next, at + (1 - mid) * next));
      return;
    }
    if (Math.abs(mid - g.anchor) * PW > 4) g.moved = true;
    if (!g.moved) return;
    const shift = (g.anchor - mid) * span;
    setRange(clamp(g.from + shift, g.to + shift));
  };

  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) {
      // Un doigt levé pendant un pincement : on continue à glisser avec l'autre
      startGesture();
      return;
    }
    gesture.current = null;
    if (!g || g.moved || e.type === "pointercancel") return;
    const now = Date.now();
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      setRange(home);
      return;
    }
    lastTap.current = now;
    // Toucher : la course la plus proche dans le temps
    const at = range[0] + fraction(e.clientX) * (range[1] - range[0]);
    let best = 0;
    ts.forEach((t, i) => {
      if (Math.abs(t - at) < Math.abs((ts[best] ?? 0) - at)) best = i;
    });
    setSelected(best);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const span = range[1] - range[0];
    const center = (range[0] + range[1]) / 2;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const next = Math.min(
        Math.max(selected + (e.key === "ArrowLeft" ? -1 : 1), 0),
        ts.length - 1,
      );
      setSelected(next);
      const t = ts[next] ?? center;
      if (t < range[0] || t > range[1]) setRange(clamp(t - span / 2, t + span / 2));
    } else if (e.key === "+" || e.key === "=" || e.key === "-") {
      e.preventDefault();
      const next = span * (e.key === "-" ? 1 / 0.7 : 0.7);
      setRange(clamp(center - next / 2, center + next / 2));
    } else if (e.key === "0") {
      setRange(home);
    }
  };

  // --- Dessin -----------------------------------------------------------------------------
  const [from, to] = range;
  const span = to - from;
  const x = (t: number) => L + ((t - from) / span) * PW;
  const inView = points.filter((_, i) => (ts[i] ?? 0) >= from && (ts[i] ?? 0) <= to);
  const shown = inView.length > 0 ? inView : points;
  const times = shown.map((p) => p.timeCs);
  let lo = Math.min(...times, target?.timeCs ?? Number.POSITIVE_INFINITY);
  let hi = Math.max(...times);
  const margin = Math.max(30, (hi - lo) * 0.12);
  lo -= margin;
  hi += margin;
  const y = (cs: number) => T + ((cs - lo) / (hi - lo)) * PH;

  // Graduations : 3 ou 4 lignes de temps rondes
  const step =
    [10, 20, 50, 100, 200, 500, 1000, 2000, 6000].find((s) => (hi - lo) / s <= 4) ?? 6000;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);

  // Saisons en fond, une sur deux teintée ; étiquettes de saison, ou de mois en zoomant
  const seasons: Array<{ year: number; x0: number; x1: number; label: string; tinted: boolean }> =
    [];
  for (let s = seasonOf(from); s <= seasonOf(to); s++) {
    const x0 = Math.max(L, x(Date.UTC(s, 8, 1)));
    const x1 = Math.min(W - R, x(Date.UTC(s + 1, 8, 1)));
    if (x1 > x0)
      seasons.push({
        year: s,
        x0,
        x1,
        label: `${s}-${String(s + 1).slice(2)}`,
        tinted: s % 2 === 0,
      });
  }
  // Largeur d'une saison entière : les étiquettes (≈ 40 px) en sautent au besoin
  const seasonWidth = ((365.25 * DAY) / span) * PW;
  const labelEvery = Math.ceil(44 / seasonWidth);
  // Étiquette d'axe gardée entière dans le cadre
  const labelX = (v: number) => Math.min(Math.max(v, L + 20), W - R - 20);
  const months: Array<{ x: number; label: string }> = [];
  if (span <= 300 * DAY) {
    const every = span > 150 * DAY ? 2 : 1;
    const start = new Date(from);
    for (let i = 0, m = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1); m < to; i++) {
      const d = new Date(m);
      if (i % every === 0)
        months.push({
          x: x(m),
          label: `${MONTHS[d.getUTCMonth()]}${d.getUTCMonth() === 0 ? ` ${d.getUTCFullYear()}` : ""}`,
        });
      m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
  }

  // Étiquettes de l'axe des dates : mois en zoomant, sinon saisons (une toutes les n saisons
  // quand elles sont étroites), gardées dans le cadre et sans chevauchement
  const axis: Array<{ x: number; label: string }> = [];
  for (const a of months.length > 0
    ? months
    : seasons
        .filter((s) => s.year % labelEvery === 0 && s.x1 - s.x0 > Math.min(30, seasonWidth * 0.6))
        .map((s) => ({ x: (s.x0 + s.x1) / 2, label: s.label }))) {
    const ax = labelX(a.x);
    const prev = axis.at(-1);
    if (!prev || ax - prev.x >= 42) axis.push({ x: ax, label: a.label });
  }

  // Courbe des temps lissée ; l'escalier du record garde ses marches nettes
  const line = smoothPath(points.map((p, i) => [x(ts[i] ?? 0), y(p.timeCs)]));
  let record = Number.POSITIVE_INFINITY;
  let stair = "";
  points.forEach((p, i) => {
    if (p.timeCs >= record) return;
    const px = x(ts[i] ?? 0).toFixed(1);
    stair += stair ? `H${px}V${y(p.timeCs).toFixed(1)}` : `M${px},${y(p.timeCs).toFixed(1)}`;
    record = p.timeCs;
  });
  stair += `H${(W - R).toFixed(1)}`;
  const records = points
    .map((p, i) => (p.personalBest ? dot(x(ts[i] ?? 0), y(p.timeCs), 4) : ""))
    .join("");
  const others = points
    .map((p, i) => (p.personalBest ? "" : dot(x(ts[i] ?? 0), y(p.timeCs), 3.5)))
    .join("");

  const sel = points[selected];
  const selT = ts[selected] ?? 0;
  const before = points.slice(0, selected).map((p) => p.timeCs);
  const previous = before.length ? Math.min(...before) : null;
  const targetY = target ? y(target.timeCs) : null;

  return (
    // Zone focusable : le graphique se règle aussi au clavier (flèches, +/−, 0)
    <div
      role="application"
      aria-label={`Graphique du ${label} : flèches pour changer de course, + et − pour zoomer`}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: rôle application, réglable au clavier
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-1.5 outline-offset-2 focus-visible:outline-3 focus-visible:outline-ink"
    >
      <div className="rounded-md bg-surface p-1.5">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
          role="img"
          aria-label={`${label} : ${shown.length} course${shown.length > 1 ? "s" : ""} du ${formatIsoDate(new Date(from).toISOString().slice(0, 10))} au ${formatIsoDate(new Date(to).toISOString().slice(0, 10))}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={L} y={0} width={PW} height={T + PH} />
            </clipPath>
          </defs>
          {seasons.map((s) =>
            s.tinted ? (
              <rect
                key={s.label}
                x={s.x0}
                y={T}
                width={s.x1 - s.x0}
                height={PH}
                className="fill-surface-sunken"
              />
            ) : null,
          )}
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="stroke-line" strokeWidth={1} />
              <text
                x={L - 5}
                y={y(v) + 3.5}
                textAnchor="end"
                fontSize={10}
                className="fill-text-muted tabular-nums"
              >
                {step >= 100 ? formatTime(v).slice(0, -3) : formatTime(v)}
              </text>
            </g>
          ))}
          {axis.map((a) => (
            <text
              key={a.label}
              x={a.x}
              y={H - 7}
              textAnchor="middle"
              fontSize={10}
              fontWeight={600}
              className="fill-text-muted"
            >
              {a.label}
            </text>
          ))}
          <g clipPath={`url(#${clipId})`}>
            {target && targetY !== null && (
              <line
                x1={L}
                x2={W - R}
                y1={targetY}
                y2={targetY}
                className="stroke-ink"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            )}
            <path d={stair} fill="none" className="stroke-better-text" strokeWidth={2} />
            <path d={line} fill="none" className="stroke-ink" strokeWidth={1.5} opacity={0.35} />
            <path d={others} className="fill-surface stroke-ink" strokeWidth={1.5} />
            <path d={records} className="fill-ink" />
            {sel && selT >= from && selT <= to && (
              <circle
                cx={x(selT)}
                cy={y(sel.timeCs)}
                r={7.5}
                fill="none"
                className="stroke-ink"
                strokeWidth={1.5}
              />
            )}
          </g>
          {target && targetY !== null && targetY >= T && targetY <= T + PH && (
            <text
              x={W - R - 3}
              y={targetY - 5}
              textAnchor="end"
              fontSize={10}
              fontWeight={700}
              className="fill-ink"
              paintOrder="stroke"
              stroke="var(--color-surface)"
              strokeWidth={3}
            >
              {target.label} · {formatTime(target.timeCs)}
            </text>
          )}
        </svg>
      </div>

      {/* Course choisie : date, temps, ville, écart au record d'avant */}
      {sel && (
        <p className="flex min-h-9 flex-col text-[0.8125rem]" aria-live="polite">
          <span className="font-bold tabular-nums">
            {formatIsoDate(sel.date)} · {formatTime(sel.timeCs)}
            {sel.personalBest && selected > 0 ? " · record" : ""}
          </span>
          <span className="text-xs text-text-muted">
            {[
              sel.city,
              previous !== null
                ? `${sel.timeCs < previous ? "−" : "+"}${formatTime(Math.abs(sel.timeCs - previous))} s / record d'avant`
                : "première course",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line border-t pt-1.5 text-[0.6875rem] text-text-secondary">
        <span className="flex items-center gap-1">
          <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true">
            <circle cx={5} cy={5} r={4} className="fill-ink" />
          </svg>
          Record
        </span>
        <span className="flex items-center gap-1">
          <svg viewBox="0 0 16 10" className="h-2.5 w-3.5" aria-hidden="true">
            <path d="M1 8H8V3H15" fill="none" className="stroke-better-text" strokeWidth={2} />
          </svg>
          Record en cours
        </span>
        {target && (
          <span className="flex items-center gap-1">
            <svg viewBox="0 0 16 10" className="h-2.5 w-3.5" aria-hidden="true">
              <path d="M1 5H15" className="stroke-ink" strokeWidth={1.5} strokeDasharray="4 3" />
            </svg>
            Grille
          </span>
        )}
        <span className="ml-auto text-text-muted">Pincer pour zoomer</span>
      </div>
    </div>
  );
}
