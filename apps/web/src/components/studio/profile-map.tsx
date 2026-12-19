"use client";

import { formatPercent, type Pool, type Standing } from "@intothepool/studio";
import { formatTime, strokeShort } from "@/lib/format";
import type { RankingState } from "@/lib/studio/use-rankings";
import { Choice, Hint } from "./parts";
import { Pending } from "./standing-cell";

const STROKES = ["NL", "DOS", "BRASSE", "PAP", "4N"];
const DISTANCES = [50, 100, 200, 400, 800, 1500];

export interface ProfileCell {
  key: string;
  distance: number;
  stroke: string;
  pool: Pool;
  best: { timeCs: number };
  ranking: RankingState;
  standing: Standing | null;
}

/** Part de la teinte : pleine au top 1 %, nulle au top 50 %, en échelle logarithmique */
const strength = (percent: number) =>
  Math.round(Math.max(0, Math.min(1, 1 - Math.log(Math.max(1, percent)) / Math.log(50))) * 55);

/**
 * « Quel est mon profil ? » : nages en lignes, distances en colonnes, d'autant plus foncé que la
 * place en France est bonne. La case ouvre le détail de l'épreuve.
 */
export function ProfileMap({
  cells,
  pool,
  onPool,
  selected,
  onOpen,
}: {
  cells: ProfileCell[];
  pool: Pool;
  onPool: (pool: Pool) => void;
  selected: string | null;
  onOpen: (key: string) => void;
}) {
  const shown = cells.filter((c) => c.pool === pool);
  const distances = DISTANCES.filter((d) => shown.some((c) => c.distance === d));
  return (
    <>
      <div className="flex px-4 py-2">
        <Choice
          label="Bassin"
          value={pool}
          onChange={onPool}
          options={[
            { value: 25, label: "25 m" },
            { value: 50, label: "50 m" },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <Hint>Aucune course dans ce bassin.</Hint>
      ) : (
        <div className="overflow-x-auto px-4">
          <table className="w-full min-w-[34rem] border-separate border-spacing-0.5 tabular-nums">
            <caption className="sr-only">
              Place en France par nage et par distance, bassin de {pool} m
            </caption>
            <thead>
              <tr className="text-xs text-text-muted">
                <td />
                {distances.map((d) => (
                  <th key={d} scope="col" className="py-1 font-semibold">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {STROKES.filter((s) => shown.some((c) => c.stroke === s)).map((stroke) => (
                <tr key={stroke}>
                  <th scope="row" className="w-12 pr-2 text-left text-sm font-semibold">
                    {strokeShort(stroke)}
                  </th>
                  {distances.map((distance) => {
                    const cell = shown.find((c) => c.stroke === stroke && c.distance === distance);
                    return (
                      <td key={distance} className="p-0">
                        {cell ? (
                          <MapCell
                            cell={cell}
                            active={cell.key === selected}
                            onOpen={() => onOpen(cell.key)}
                          />
                        ) : (
                          <span className="block h-16 rounded-md" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Hint>
        Plus la case est foncée, meilleure est votre place parmi les Français de votre âge. Sans
        teinte : au-delà du top 50 %, ou épreuve non classée cette saison et la précédente.
      </Hint>
    </>
  );
}

function MapCell({
  cell,
  active,
  onOpen,
}: {
  cell: ProfileCell;
  active: boolean;
  onOpen: () => void;
}) {
  const { standing, ranking } = cell;
  const tint = standing ? strength(standing.topPercent) : 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-pressed={active}
      className={`flex h-16 w-full flex-col items-center justify-center rounded-md text-ink hover:outline-2 hover:outline-ink ${active ? "outline-2 outline-ink" : ""}`}
      style={{
        background: `color-mix(in srgb, var(--color-level-reg) ${tint}%, var(--color-surface-sunken))`,
      }}
    >
      <span className="text-[0.9375rem] font-bold">
        {standing ? (
          standing.rank === null ? (
            `> ${Math.floor(standing.topPercent)} %`
          ) : (
            `${formatPercent(standing.topPercent)} %`
          )
        ) : ranking.loading ? (
          <Pending />
        ) : (
          "—"
        )}
      </span>
      <span className="text-xs">{formatTime(cell.best.timeCs)}</span>
    </button>
  );
}
