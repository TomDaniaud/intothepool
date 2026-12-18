import Link from "@/components/link";
import { standingOf } from "@/lib/studio/standing";
import type { RankingKey } from "@/lib/studio/types";
import { useNearAreas } from "@/lib/studio/use-near-areas";
import { useRankings } from "@/lib/studio/use-rankings";
import { useStudio } from "./context";
import { BlockTitle } from "./parts";
import { Pending, Rank } from "./standing-cell";

/** « Où suis-je dans ma région, dans mon département ? » ; rien si la zone reste inconnue */
export function LocalRanks({ query, timeCs }: { query: RankingKey; timeCs: number }) {
  const { swimmer } = useStudio();
  const areas = useNearAreas(swimmer, query);
  const queries = areas.map((a) => ({ ...query, area: a.id }));
  const read = useRankings(queries, "rows");
  // Plus de 100 classés dans la région : la liste complète donne le rang exact
  const deep = queries.filter(
    (q) => q.age !== null && standingOf(read(q).data, timeCs)?.rank === null,
  );
  useRankings(deep, "full");
  if (areas.length === 0) return null;
  const event = `${query.pool}-${query.stroke}-${query.distance}`;
  return (
    <section>
      <BlockTitle aside={query.age ? `à ${query.age} ans` : "toutes catégories"}>
        Près de chez vous
      </BlockTitle>
      <ul className="border-t border-line">
        {queries.map((q, i) => {
          const { data, loading } = read(q);
          const params = new URLSearchParams({
            e: event,
            zone: String(q.area),
            saison: String(q.season),
          });
          return (
            <li key={q.area} className="border-b border-line">
              <Link
                href={`/studio/${swimmer.iuf}/classements?${params}`}
                className="flex min-h-11 items-center justify-between gap-3 px-4 text-sm hover:bg-tile-soft"
              >
                <span>{areas[i]?.name}</span>
                <span>
                  {data || !loading ? <Rank standing={standingOf(data, timeCs)} /> : <Pending />}
                  <span aria-hidden="true" className="ml-2 text-text-muted">
                    ›
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
