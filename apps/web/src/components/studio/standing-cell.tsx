import { formatPercent, type Standing } from "@intothepool/studio";
import type { RankingState } from "@/lib/studio/use-rankings";

/** « Top 4,9 % », ou « hors top 22 % » quand le rang exact n'est pas encore connu */
export function TopPercent({
  state,
  standing,
}: {
  state: RankingState;
  standing: Standing | null;
}) {
  if (standing)
    return standing.rank === null ? (
      <span
        className="text-text-muted"
        title="Rang exact au-delà des 100 premiers : ouvrez l'épreuve"
      >
        {standing.topPercent < 1
          ? "hors des 100 premiers"
          : `hors top ${Math.floor(standing.topPercent)} %`}
      </span>
    ) : (
      <span className={standing.topPercent <= 5 ? "font-bold" : ""}>
        top {formatPercent(standing.topPercent)} %
      </span>
    );
  if (state.error)
    return (
      <span className="text-text-muted" title={state.error}>
        indisponible
      </span>
    );
  return state.loading ? <Pending /> : <span className="text-text-disabled">—</span>;
}

export function Rank({ standing }: { standing: Standing | null }) {
  if (!standing) return <span className="text-text-disabled">—</span>;
  return (
    <>
      {standing.rank === null ? (
        <span className="text-text-muted">&gt; 100</span>
      ) : (
        <span className="font-semibold">{standing.rank}</span>
      )}
      <span className="text-text-muted"> / {standing.total.toLocaleString("fr-FR")}</span>
    </>
  );
}

export const Pending = () => (
  <span className="inline-block h-3 w-10 animate-pulse rounded bg-tile-strong motion-reduce:animate-none">
    <span className="sr-only">Chargement</span>
  </span>
);
