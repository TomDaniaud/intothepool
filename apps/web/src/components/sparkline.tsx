import { formatTime } from "@/lib/format";
import { smoothPath } from "@/lib/smooth-path";

interface Point {
  date: string;
  timeCs: number;
  personalBest: boolean;
}

/**
 * Courbe des temps dans le temps (plus haut = plus rapide), records personnels en évidence.
 * `compact` : petite courbe d'une ligne de liste, seul le meilleur temps est marqué (en vert).
 * `transitionName` : nom de View Transition, pour que la courbe se change en une autre.
 */
export function Sparkline({
  points,
  muted = false,
  compact = false,
  transitionName,
}: {
  points: Point[];
  muted?: boolean;
  compact?: boolean;
  transitionName?: string;
}) {
  if (points.length < 2) return null;
  const width = compact ? 64 : 320;
  const height = compact ? 24 : 64;
  const pad = compact ? 2.5 : 4;
  const times = points.map((p) => p.timeCs);
  const min = Math.min(...times);
  const max = Math.max(...times);
  const start = Date.parse(points[0]?.date ?? "");
  const span = Math.max(Date.parse(points.at(-1)?.date ?? "") - start, 1);
  const x = (p: Point) => pad + ((Date.parse(p.date) - start) / span) * (width - 2 * pad);
  // Temps plus faible = meilleur = plus haut
  const y = (p: Point) =>
    pad + (max === min ? 0.5 : (p.timeCs - min) / (max - min)) * (height - 2 * pad);
  const path = smoothPath(points.map((p) => [x(p), y(p)]));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`${compact ? "h-6 w-16 shrink-0" : "h-16 w-full"} ${muted ? "text-line-strong" : "text-ink"}`}
      style={transitionName ? { viewTransitionName: transitionName } : undefined}
      role="img"
      aria-label={`Évolution des temps, de ${formatTime(times[0])} à ${formatTime(times.at(-1))}, record ${formatTime(min)}`}
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={compact ? 1.75 : 2.5}
        strokeLinejoin="round"
      />
      {points
        .filter((p) => (compact ? p.timeCs === min : p.personalBest))
        .map((p) => (
          <circle
            key={`${p.date}-${p.timeCs}`}
            cx={x(p)}
            cy={y(p)}
            r={compact ? 2.25 : 2.5}
            className={muted ? "fill-line-strong" : compact ? "fill-better-text" : "fill-ink"}
          >
            {/* Un seul nœud texte : <title> n'accepte pas plusieurs enfants sans décalage d'hydratation */}
            <title>{`Record ${formatTime(p.timeCs)} le ${p.date}`}</title>
          </circle>
        ))}
    </svg>
  );
}
