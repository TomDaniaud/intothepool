import type { ReactNode } from "react";
import Link from "@/components/link";
import { standingOf } from "@/lib/studio/standing";
import type { RankingKey } from "@/lib/studio/types";
import { areasOf, useClub } from "@/lib/studio/use-club";
import { useRankings } from "@/lib/studio/use-rankings";
import { useStudio } from "./context";
import { BlockTitle } from "./parts";
import { Pending, Rank } from "./standing-cell";

/** « Où suis-je dans mon club, mon département, ma région ? » ; rien sans club connu */
export function LocalRanks({ query, timeCs }: { query: RankingKey; timeCs: number }) {
  const { swimmer, clubId } = useStudio();
  const { season, pool, gender, distance, stroke } = query;
  const club = useClub(clubId ? { club: clubId, season, pool, gender } : null).data;
  const areas = areasOf(club);
  const queries = areas.map((a) => ({ ...query, area: a.id }));
  const read = useRankings(queries, "rows");
  // Plus de 100 classés dans la région : la liste complète donne le rang exact
  const deep = queries.filter(
    (q) => q.age !== null && standingOf(read(q).data, timeCs)?.rank === null,
  );
  useRankings(deep, "full");
  if (!club || areas.length === 0) return null;

  const event = `${pool}-${stroke}-${distance}`;
  const mates = club.rows.filter((r) => r.distance === distance && r.stroke === stroke);
  return (
    <section>
      <BlockTitle aside={`saison ${season}`}>Près de chez vous</BlockTitle>
      <ul className="border-t border-line">
        {/* Absent des classés du club : il nageait ailleurs cette saison-là */}
        {mates.some((r) => r.iuf === swimmer.iuf) ? (
          <Line
            href={`/studio/${swimmer.iuf}/club?${new URLSearchParams({ vue: "epreuves", bassin: String(pool), saison: String(season) })}`}
            name={swimmer.clubName ?? "Votre club"}
            detail="tous âges"
          >
            <span className="font-semibold">
              {1 + mates.filter((r) => r.iuf !== swimmer.iuf && r.timeCs < timeCs).length}
            </span>
            <span className="text-text-muted"> / {mates.length}</span>
          </Line>
        ) : null}
        {queries
          .map((q, i) => {
            const { data, loading } = read(q);
            const params = new URLSearchParams({
              e: event,
              zone: String(q.area),
              saison: String(season),
            });
            return (
              <Line
                key={q.area}
                href={`/studio/${swimmer.iuf}/classements?${params}`}
                name={areas[i]?.name ?? ""}
                detail={query.age ? `à ${query.age} ans` : "tous âges"}
              >
                {data || !loading ? <Rank standing={standingOf(data, timeCs)} /> : <Pending />}
              </Line>
            );
          })
          .reverse()}
      </ul>
    </section>
  );
}

function Line({
  href,
  name,
  detail,
  children,
}: {
  href: string;
  name: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <li className="border-b border-line">
      <Link
        href={href}
        className="flex min-h-11 items-center justify-between gap-3 px-4 text-sm hover:bg-tile-soft"
      >
        <span className="min-w-0 truncate">
          {name} <span className="text-xs text-text-muted">{detail}</span>
        </span>
        <span className="shrink-0 tabular-nums">
          {children}
          <span aria-hidden="true" className="ml-2 text-text-muted">
            ›
          </span>
        </span>
      </Link>
    </li>
  );
}
