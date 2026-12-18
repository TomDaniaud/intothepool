"use client";

import { type KeyboardEvent, type PointerEvent, type ReactNode, useState } from "react";
import Link from "@/components/link";
import { formatIsoDate, formatTime } from "@/lib/format";
import { smoothPath } from "@/lib/smooth-path";

export interface ChartPoint {
  date: string;
  timeCs: number;
  personalBest: boolean;
  city: string | null;
}

/** Grille de qualification, tracée en pointillé rouge avec son nom court */
export interface ChartTarget {
  label: string;
  timeCs: number;
  /** Page Qualifications où retrouver la grille */
  href: string;
}

const DAY = 86_400_000;
// Repère du dessin (le SVG s'étire à la largeur de la page)
const W = 340;
const PAD = 8;

const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/**
 * Courbe d'une épreuve sur toute la carrière, à la manière d'une appli de bourse : un gros
 * temps en titre, aligné à droite, une courbe nue dessous. Au repos, le titre montre le record
 * (avec `rest`, l'écart sur 12 mois). Glisser le doigt (ou survoler à la souris) : le titre suit
 * la course touchée, avec son écart au record d'avant, sa date et sa ville ; en lâchant, il
 * revient au record. Flèches au clavier. `transition` nomme la courbe et le titre pour les
 * View Transitions : la petite courbe et le temps de la ligne s'y changent à l'ouverture.
 */
export function ProgressionChart({
  points,
  targets,
  label,
  rest,
  transition,
  shape = "row",
  action,
}: {
  points: ChartPoint[];
  /** Grilles de l'épreuve : la prochaine à franchir, puis la plus dure déjà réussie */
  targets: ChartTarget[];
  /** Épreuve, pour le libellé lu par les lecteurs d'écran */
  label: string;
  /** Ligne sous le temps au repos (écart sur 12 mois) */
  rest?: ReactNode;
  /** Suffixe des noms de View Transition (courbe-…, temps-…) */
  transition?: string;
  /** Proportions : `row` dans une ligne dépliée, `wide` plus allongée (studio en paysage) */
  shape?: "row" | "wide";
  /** Action sous la courbe, entre les dates (« Ouvrir dans l'analyse ») ; sinon l'aide au geste */
  action?: ReactNode;
}) {
  const H = shape === "wide" ? 110 : 150;
  const [selected, setSelected] = useState<number | null>(null);
  // Au repos : la course du record (la première à l'atteindre)
  let recordIndex = 0;
  points.forEach((p, i) => {
    if (p.timeCs < (points[recordIndex]?.timeCs ?? Number.POSITIVE_INFINITY)) recordIndex = i;
  });
  const current = Math.min(selected ?? recordIndex, points.length - 1);
  const lastT = time(points.at(-1)?.date ?? "1970-01-01");

  const ts = points.map((p) => time(p.date));
  const from = ts[0] ?? lastT;
  const span = Math.max(lastT - from, DAY);
  const x = (t: number) => PAD + ((t - from) / span) * (W - 2 * PAD);
  const times = points.map((p) => p.timeCs);
  let lo = Math.min(...times);
  let hi = Math.max(...times);
  // Grilles toujours tracées. Une grille encore à faire très loin du record écraserait la courbe :
  // elle est dessinée à une petite distance au-dessus (15 % de l'amplitude des temps), son
  // étiquette gardant le vrai temps
  const best = lo;
  const pull = Math.max((hi - lo) * 0.15, 30);
  const grids = targets.map((g) => ({ ...g, drawnCs: Math.max(g.timeCs, best - pull) }));
  for (const g of grids) {
    lo = Math.min(lo, g.drawnCs);
    hi = Math.max(hi, g.drawnCs);
  }
  const margin = Math.max(20, (hi - lo) * 0.08);
  lo -= margin;
  hi += margin;
  // Temps plus faible = meilleur = plus haut
  const y = (cs: number) => PAD + ((cs - lo) / (hi - lo)) * (H - 2 * PAD);
  const line = smoothPath(points.map((p, i) => [x(ts[i] ?? 0), y(p.timeCs)]));
  // Grilles en filet pointillé sur toute la largeur ; atteintes, elles s'effacent (la courbe les a
  // passées). Étiquettes trop proches d'une autre omises
  const placed: number[] = [];
  const gridLines = grids.map((g) => {
    const gy = y(g.drawnCs);
    const labelled = placed.every((other) => Math.abs(other - gy) >= 14);
    if (labelled) placed.push(gy);
    return { ...g, y: gy, reached: points.some((p) => p.timeCs <= g.timeCs), labelled };
  });

  // Course sous le curseur : écart au meilleur temps d'avant
  const shown = points[current];
  const before = points.slice(0, current).map((p) => p.timeCs);
  const previous = before.length ? Math.min(...before) : null;
  const diff = shown && previous !== null ? shown.timeCs - previous : null;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    // Position dans le repère de la courbe, même tournée (studio en paysage sur un téléphone en portrait)
    const ctm = e.currentTarget.getScreenCTM();
    if (!ctm) return;
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()).x;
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
  const recordX = x(ts[recordIndex] ?? 0);
  const recordY = y(points[recordIndex]?.timeCs ?? 0);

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
      {/* Course sous le curseur (au repos, le record) : date et ville à gauche, temps à droite */}
      <div className="flex min-h-16 items-end justify-between gap-3" aria-live="polite">
        <p className="flex min-w-0 flex-col gap-0.5 pb-0.5 text-[0.8125rem] text-text-muted">
          <span className="font-semibold text-text-secondary">
            {selected === null
              ? "Record"
              : diff === null
                ? "1re course"
                : diff < 0
                  ? "Nouveau record"
                  : "Sur le record"}
          </span>
          <span>{formatIsoDate(shown.date)}</span>
          {shown.city ? <span className="truncate">{shown.city}</span> : null}
        </p>
        <p
          className="flex shrink-0 flex-col items-end gap-1"
          style={transition ? { viewTransitionName: `temps-${transition}` } : undefined}
        >
          <span className="figure-l">{formatTime(shown.timeCs)}</span>
          {selected === null && rest !== undefined ? (
            rest
          ) : (
            <span
              className={`text-[0.8125rem] font-bold tabular-nums ${
                diff === null
                  ? "text-text-muted"
                  : diff < 0
                    ? "text-better-text"
                    : "text-worse-text"
              }`}
            >
              {diff === null ? "—" : `${diff < 0 ? "−" : "+"}${formatTime(Math.abs(diff))} s`}
            </span>
          )}
        </p>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full cursor-crosshair touch-none select-none"
          style={transition ? { viewTransitionName: `courbe-${transition}` } : undefined}
          role="img"
          aria-label={`${label} : ${points.length} course${points.length > 1 ? "s" : ""}, de ${formatTime(points[0]?.timeCs ?? 0)} à ${formatTime(points.at(-1)?.timeCs ?? 0)}`}
          onPointerDown={(e) => {
            // Doigt : la page ne défile pas sur la courbe, et le survol suit le doigt même
            // s'il sort de la courbe, jusqu'à ce qu'il se lève
            if (e.pointerType !== "mouse") {
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {}
            }
            pick(e);
          }}
          onPointerMove={pick}
          onPointerUp={(e) => {
            if (e.pointerType !== "mouse") release();
          }}
          onPointerLeave={release}
          onPointerCancel={release}
        >
          {gridLines.map((g) => (
            <line
              key={g.timeCs}
              x1={0}
              x2={W}
              y1={g.y}
              y2={g.y}
              className={g.reached ? "stroke-line-strong" : "stroke-text-muted"}
              strokeWidth={1}
              strokeDasharray="1 3"
              strokeLinecap="round"
            />
          ))}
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
          {/* Record : point vert dans un halo doux, toujours visible */}
          <circle cx={recordX} cy={recordY} r={9} className="fill-better" opacity={0.45} />
          <circle
            cx={recordX}
            cy={recordY}
            r={4}
            className="fill-better-text stroke-surface-sunken"
            strokeWidth={1.5}
          />
          {/* Curseur sur une autre course */}
          {current !== recordIndex && (
            <circle
              cx={cx}
              cy={cy}
              r={4.5}
              className="fill-ink stroke-surface-sunken"
              strokeWidth={2}
            />
          )}
        </svg>
        {/* Étiquette des grilles : nom court et temps, dans le style des pastilles de bassin */}
        {gridLines
          .filter((g) => g.labelled)
          .map((g) => (
            <span
              key={g.timeCs}
              className={`absolute left-0 -translate-y-1/2 rounded bg-surface-sunken px-1 text-[0.6875rem] leading-4 font-semibold ${g.reached ? "text-text-muted" : "text-text-secondary"}`}
              style={{ top: `${(g.y / H) * 100}%` }}
            >
              {/* Nom en lien (souligné au survol seulement) vers la grille sur la page Qualifications */}
              <Link href={g.href} prefetch={false} className="hover:text-ink hover:underline">
                {g.label}
              </Link>{" "}
              <span className="tabular-nums">{formatTime(g.timeCs)}</span>
            </span>
          ))}
      </div>

      <div className="flex items-center justify-between gap-2 text-[0.6875rem] text-text-muted">
        <span>{formatIsoDate(points[0]?.date ?? "")}</span>
        {action ?? <span>Glisser le doigt sur la courbe</span>}
        <span>{formatIsoDate(points.at(-1)?.date ?? "")}</span>
      </div>
    </div>
  );
}
