import { formatTime } from "@/lib/format";

interface Point {
  date: string;
  timeCs: number;
  personalBest: boolean;
}

/** Courbe des temps dans le temps (plus haut = plus rapide), records personnels en évidence */
export function Sparkline({ points, muted = false }: { points: Point[]; muted?: boolean }) {
  if (points.length < 2) return null;
  const width = 320;
  const height = 64;
  const pad = 4;
  const times = points.map((p) => p.timeCs);
  const min = Math.min(...times);
  const max = Math.max(...times);
  const start = Date.parse(points[0]?.date ?? "");
  const span = Math.max(Date.parse(points.at(-1)?.date ?? "") - start, 1);
  const x = (p: Point) => pad + ((Date.parse(p.date) - start) / span) * (width - 2 * pad);
  // Temps plus faible = meilleur = plus haut
  const y = (p: Point) =>
    pad + (max === min ? 0.5 : (p.timeCs - min) / (max - min)) * (height - 2 * pad);
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(p).toFixed(1)},${y(p).toFixed(1)}`)
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`h-16 w-full ${muted ? "text-line-strong" : "text-ink"}`}
      role="img"
      aria-label={`Évolution des temps, de ${formatTime(times[0])} à ${formatTime(times.at(-1))}, record ${formatTime(min)}`}
    >
      <path d={path} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" />
      {points
        .filter((p) => p.personalBest)
        .map((p) => (
          <circle
            key={`${p.date}-${p.timeCs}`}
            cx={x(p)}
            cy={y(p)}
            r={2.5}
            className={muted ? "fill-line-strong" : "fill-ink"}
          >
            {/* Un seul nœud texte : <title> n'accepte pas plusieurs enfants sans décalage d'hydratation */}
            <title>{`Record ${formatTime(p.timeCs)} le ${p.date}`}</title>
          </circle>
        ))}
    </svg>
  );
}
