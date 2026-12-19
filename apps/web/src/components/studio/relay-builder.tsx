"use client";

import {
  bestRelay,
  FREE_LEGS,
  MEDLEY_LEGS,
  type Race,
  type RelaySwimmer,
  shiftYears,
} from "@intothepool/studio";
import { useState } from "react";
import { formatIsoDate, formatTime, strokeShort } from "@/lib/format";
import type { StudioSwimmer } from "@/lib/studio/types";
import { BlockTitle, Choice, Delta, Figures, Hint, Select, useUrlState } from "./parts";

const RELAYS = [
  { value: "50-NL", label: "4 × 50 NL", distance: 50, strokes: FREE_LEGS },
  { value: "100-NL", label: "4 × 100 NL", distance: 100, strokes: FREE_LEGS },
  { value: "200-NL", label: "4 × 200 NL", distance: 200, strokes: FREE_LEGS },
  { value: "50-4N", label: "4 × 50 4 nages", distance: 50, strokes: MEDLEY_LEGS },
  { value: "100-4N", label: "4 × 100 4 nages", distance: 100, strokes: MEDLEY_LEGS },
];

type RelayRace = Pick<Race, "pool" | "distance" | "stroke" | "timeCs"> & { date: string | null };

/** « Quel est notre meilleur relais ? », et ce que coûterait l'absence de chacun */
export function RelayBuilder({
  swimmers,
  today,
}: {
  swimmers: Array<Pick<StudioSwimmer, "iuf" | "name" | "gender"> & { races: RelayRace[] }>;
  /** Absent : les courses sont déjà celles d'une saison, sans choix « 12 mois / Records » */
  today?: string;
}) {
  const url = useUrlState();
  const relay =
    RELAYS.find((r) => r.value === url.get("relais")) ?? (RELAYS[1] as (typeof RELAYS)[0]);
  const pool = url.get("bassin") === "50" ? 50 : 25;
  const team = url.get("equipe") ?? "mixte";
  const career = url.get("temps") === "records";
  const [absent, setAbsent] = useState<ReadonlySet<string>>(new Set());
  const since = career || !today ? null : shiftYears(today, -1);

  const pool4: RelaySwimmer<RelayRace>[] = swimmers
    .filter((s) => team === "mixte" || team === "libre" || s.gender === team)
    .map((s) => {
      const swims: RelaySwimmer<RelayRace>["swims"] = {};
      for (const race of s.races) {
        if (race.distance !== relay.distance || race.pool !== pool) continue;
        if (since && (race.date ?? "") <= since) continue;
        const known = swims[race.stroke];
        if (!known || race.timeCs < known.timeCs)
          swims[race.stroke] = { timeCs: race.timeCs, source: race };
      }
      return { id: s.iuf, gender: s.gender, swims };
    })
    .filter((s) => relay.strokes.some((stroke) => s.swims[stroke]));
  const present = pool4.filter((s) => !absent.has(s.id));
  const solve = (list: RelaySwimmer<RelayRace>[]) =>
    bestRelay(list, relay.strokes, team === "mixte");
  const best = solve(present);
  const name = (iuf: string) => swimmers.find((s) => s.iuf === iuf)?.name ?? iuf;
  const without = (id: string) => {
    const other = solve(present.filter((s) => s.id !== id));
    return other && best ? other.timeCs - best.timeCs : null;
  };

  return (
    <>
      <div className="flex flex-wrap gap-2 border-t border-line px-4 py-2">
        <Select
          label="Relais"
          value={relay.value}
          options={RELAYS}
          onChange={(v) => url.set({ relais: v })}
        />
        <Choice
          label="Bassin"
          value={pool}
          onChange={(v) => url.set({ bassin: String(v) })}
          options={[
            { value: 25, label: "25 m" },
            { value: 50, label: "50 m" },
          ]}
        />
        <Choice
          label="Équipe"
          value={team}
          onChange={(v) => url.set({ equipe: v })}
          options={[
            { value: "F", label: "Dames" },
            { value: "M", label: "Messieurs" },
            { value: "mixte", label: "Mixte" },
            { value: "libre", label: "Libre" },
          ]}
        />
        {today ? (
          <Choice
            label="Temps pris en compte"
            value={career ? "records" : "annee"}
            onChange={(v) => url.set({ temps: v === "records" ? v : null })}
            options={[
              { value: "annee", label: "12 mois" },
              { value: "records", label: "Records" },
            ]}
          />
        ) : null}
      </div>
      {best ? (
        <>
          <Figures
            items={[
              { label: `${relay.label}, départs arrêtés`, value: formatTime(best.timeCs) },
              { label: "Nageurs disponibles", value: String(present.length) },
            ]}
          />
          <table className="w-full max-w-3xl text-[0.8125rem] tabular-nums">
            <thead>
              <tr className="text-xs text-text-muted [&>th]:px-2 [&>th]:py-1.5 [&>th]:font-semibold">
                <th scope="col" className="!pl-4 text-left">
                  Parcours
                </th>
                <th scope="col" className="text-left">
                  Nageur
                </th>
                <th scope="col" className="text-right">
                  Temps
                </th>
                <th scope="col" className="text-right max-sm:hidden">
                  Nagé le
                </th>
                <th
                  scope="col"
                  className="!pr-4 text-right"
                  title="Temps perdu par le relais s'il est absent, équipe réorganisée au mieux"
                >
                  S'il manque
                </th>
              </tr>
            </thead>
            <tbody>
              {best.legs.map((leg, i) => {
                const cost = without(leg.swimmer.id);
                return (
                  <tr
                    key={leg.swimmer.id}
                    className="border-t border-line [&>td]:px-2 [&>td]:py-2.5"
                  >
                    <th scope="row" className="py-2.5 pl-4 text-left font-medium text-text-muted">
                      {i + 1} · {strokeShort(leg.stroke)}
                    </th>
                    <td className="font-semibold">{name(leg.swimmer.id)}</td>
                    <td className="text-right font-semibold">{formatTime(leg.timeCs)}</td>
                    <td className="text-right text-text-secondary max-sm:hidden">
                      {leg.source.date ? formatIsoDate(leg.source.date) : "—"}
                    </td>
                    <td className="!pr-4 text-right">
                      {cost === null ? (
                        <span className="text-text-muted">pas de relais</span>
                      ) : (
                        <Delta cs={cost} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : (
        <Hint>
          Pas assez de nageurs pour ce relais : il en faut quatre qui ont nagé la distance
          {relay.strokes === MEDLEY_LEGS ? ", un par nage" : ""}
          {team === "mixte" ? ", deux femmes et deux hommes" : ""}.
          {today ? " Suivez-en d'autres, ou passez à « Records »." : ""}
        </Hint>
      )}
      {pool4.length > 0 ? (
        <>
          <BlockTitle aside="touchez pour retirer ou remettre">Qui est là ?</BlockTitle>
          <div className="flex flex-wrap gap-1.5 px-4">
            {pool4.map((s) => {
              const here = !absent.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={here}
                  onClick={() => {
                    const next = new Set(absent);
                    if (here) next.add(s.id);
                    else next.delete(s.id);
                    setAbsent(next);
                  }}
                  className={`min-h-9 rounded-md px-3 text-[0.8125rem] font-semibold ${here ? "bg-ink text-on-ink" : "bg-tile-soft text-text-muted line-through"}`}
                >
                  {name(s.id)}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
      <Hint>
        Somme des meilleurs temps individuels. Un départ lancé fait gagner environ une demi-seconde
        par relayeur, sauf au premier.
      </Hint>
    </>
  );
}
