"use client";

import { level, type Standing } from "@intothepool/studio";
import { QUIET_ACTION } from "@/components/ui";
import { formatTime } from "@/lib/format";
import type { RankingKey } from "@/lib/studio/types";
import { type RankingState, requestRanking } from "@/lib/studio/use-rankings";
import { Delta } from "./parts";
import { Pending } from "./standing-cell";

const PERCENTS = [1, 5, 10, 25, 50];
const PLACES = [1, 10, 25, 50, 100];

/** Temps à réaliser pour entrer dans chaque top, et ce qu'il reste à gagner */
export function LevelsTable({
  query,
  state,
  timeCs,
  standing,
}: {
  query: RankingKey;
  state: RankingState;
  timeCs: number | null;
  standing?: Standing | null;
}) {
  const { data } = state;
  if (!data) return null;
  // Toutes catégories, les 100 premiers ne font pas 1 % : des places plutôt que des parts
  const rows =
    query.age === null
      ? PLACES.filter((n) => n <= data.times.length).map((n) => ({
          label: n === 1 ? "1re place" : `${n} premiers`,
          level: { count: n, entryCs: data.times[n - 1] as number },
        }))
      : PERCENTS.map((percent) => ({ label: `top ${percent} %`, level: level(data, percent) }));
  const missing = query.age !== null && rows.some((r) => !r.level);
  return (
    <>
      <table className="w-full text-[0.8125rem] tabular-nums">
        <thead>
          <tr className="text-xs text-text-muted [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-semibold">
            <th scope="col" className="!pl-4 text-left">
              {query.age === null ? "Place visée" : "Pour entrer dans le"}
            </th>
            <th scope="col" className="text-right">
              Nageurs
            </th>
            <th scope="col" className="text-right">
              Temps
            </th>
            <th scope="col" className="!pr-4 text-right">
              Vous
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, level: l }) => {
            const inside = standing?.rank != null && l !== null && standing.rank <= l.count;
            return (
              <tr key={label} className="border-t border-line [&>td]:px-2 [&>td]:py-2">
                <th scope="row" className="py-2 pl-4 text-left font-medium">
                  {label}
                </th>
                <td className="text-right text-text-secondary">{l?.count ?? "—"}</td>
                <td className="text-right font-semibold">
                  {l ? formatTime(l.entryCs) : state.loading ? <Pending /> : "—"}
                </td>
                <td className="!pr-4 text-right">
                  {!l || timeCs === null ? (
                    "—"
                  ) : inside || timeCs <= l.entryCs ? (
                    <span className="font-semibold text-better-text">atteint</span>
                  ) : (
                    <Delta cs={timeCs - l.entryCs} />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {missing && !state.loading ? (
        <button
          type="button"
          className={`${QUIET_ACTION} mx-1.5 mt-1`}
          onClick={() => requestRanking(query, "full", true)}
        >
          Lire tout le classement (une dizaine de secondes)
        </button>
      ) : null}
    </>
  );
}
