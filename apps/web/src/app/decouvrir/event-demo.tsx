"use client";

import { useState } from "react";
import { EventToggles, LaneLine, MEDALS, type Mode, type View } from "@/components/event-view";
import { SheetHeader } from "@/components/sheet";
import { levelStyle } from "@/components/ui";
import { formatTime } from "@/lib/format";

/**
 * La vraie fenêtre d'une épreuve (en-tête, bascules séries/classement et engagement/résultat,
 * lignes de couloir), sur une série fictive : on peut basculer comme dans l'app.
 */

const SWIMMERS = [
  { lane: 1, name: "BERNARD Chloé", year: 2012, club: "CN Bellerive", entry: 7840, time: 7792 },
  { lane: 2, name: "GARCIA Inès", year: 2011, club: "Dauphins de Riom", entry: 7652, time: 7640 },
  { lane: 3, name: "PETIT Manon", year: 2012, club: "AS Montluçon", entry: 7511, time: 7503 },
  { lane: 4, name: "ROUX Jade", year: 2011, club: "Vichy Natation", entry: 7420, time: 7388 },
  {
    lane: 5,
    name: "MARTIN Léa",
    year: 2012,
    club: "Dauphins de Bellerive",
    entry: 7518,
    time: 7437,
    mine: true,
  },
  { lane: 6, name: "FAURE Emma", year: 2012, club: "CN Bellerive", entry: 7590, time: 7611 },
  { lane: 7, name: "MOREL Lina", year: 2011, club: "AS Montluçon", entry: 7795, time: 7845 },
  { lane: 8, name: "CARON Zoé", year: 2012, club: "Vichy Natation", entry: 7901, time: 7866 },
];

const RANKED = [...SWIMMERS].sort((a, b) => a.time - b.time);
const rankOf = (lane: number) => RANKED.findIndex((s) => s.lane === lane) + 1;

export function EventDemo() {
  const [view, setView] = useState<View>("heats");
  const [mode, setMode] = useState<Mode>("result");
  const tint = levelStyle("REGIONAL").tint;
  const result = mode === "result";
  const rows =
    view === "heats" ? SWIMMERS : result ? RANKED : [...SWIMMERS].sort((a, b) => a.entry - b.entry);

  return (
    // Pleine largeur, comme la vraie fenêtre d'épreuve
    <div className="-mx-4 overflow-hidden bg-surface pb-0.5">
      <SheetHeader title="100 Dos Dames" subtitle="Séries · 10h42" />
      <EventToggles view={view} onView={setView} mode={mode} onMode={setMode} hasHeats hasResults />
      {view === "heats" ? <h3 className="display-s px-4 pt-4 pb-2 uppercase">Série 3</h3> : null}
      <div className={`flex flex-col gap-0.5 ${view === "heats" ? "" : "pt-0.5"}`}>
        {rows.map((s, i) => {
          const rank = rankOf(s.lane);
          return (
            <LaneLine
              key={s.lane}
              tint={tint}
              stripe={i % 2 === 0}
              mine={Boolean(s.mine)}
              badge={String(view === "heats" ? s.lane : i + 1)}
              medal={view === "ranking" && result && rank <= 3 ? MEDALS[rank - 1] : undefined}
              iuf={null}
              name={s.name}
              meta={
                view === "ranking" && !result
                  ? `série 3 · couloir ${s.lane}`
                  : `${s.year} · ${s.club}`
              }
              time={formatTime(result ? s.time : s.entry)}
              note={result && view === "heats" ? `${rank}e` : undefined}
              delta={result ? s.time - s.entry : null}
            />
          );
        })}
      </div>
    </div>
  );
}
