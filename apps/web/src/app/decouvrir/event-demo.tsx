"use client";

import { useState } from "react";
import { EventToggles, LaneLine, MEDALS, type Mode, type View } from "@/components/event-view";
import { SheetHeader } from "@/components/sheet";
import { levelStyle } from "@/components/ui";
import { formatTime } from "@/lib/format";

/**
 * La vraie fenêtre d'une épreuve (en-tête, bascules séries/classement et engagement/résultat,
 * lignes de couloir), sur une vraie série : 200 NL Dames du Meeting national de Lyon
 * (22 novembre 2026), série 3/3. `rank` est la place au classement de l'épreuve, toutes séries. Nora Daniaud
 * et les nageuses majeures sont réelles ; les nageuses qui peuvent être mineures (nées en 2008
 * ou après) gardent leur temps sous un nom et un club fictifs.
 */

const SWIMMERS = [
  {
    lane: 1,
    name: "MOREL Lina",
    year: 2010,
    club: "AS Montluçon",
    entry: 13001,
    time: 13367,
    rank: 11,
  },
  {
    lane: 2,
    name: "GARCIA Inès",
    year: 2008,
    club: "Dauphins de Riom",
    entry: 12401,
    time: 12781,
    rank: 5,
  },
  {
    lane: 3,
    name: "BRIGNOLO Carlotta",
    year: 2007,
    club: "Team Dimensione Nuoto",
    entry: 12178,
    time: 12432,
    rank: 3,
  },
  {
    lane: 4,
    name: "COUSSON Bertille",
    year: 2002,
    club: "CN Marseille",
    entry: 11857,
    time: 12194,
    rank: 1,
  },
  {
    lane: 5,
    name: "DANIAUD Nora",
    year: 2008,
    club: "Dauphins d'Annecy",
    entry: 12074,
    time: 12312,
    rank: 2,
    mine: true,
  },
  {
    lane: 6,
    name: "GUITON Lou-Anne",
    year: 2003,
    club: "Olympic Nice Natation",
    entry: 12315,
    time: 12480,
    rank: 4,
  },
  {
    lane: 7,
    name: "FAURE Emma",
    year: 2009,
    club: "CN Bellerive",
    entry: 12977,
    time: 13134,
    rank: 6,
  },
  {
    lane: 8,
    name: "CARON Zoé",
    year: 2009,
    club: "Vichy Natation",
    entry: 13104,
    time: 13442,
    rank: 14,
  },
];

const RANKED = [...SWIMMERS].sort((a, b) => a.rank - b.rank);

export function EventDemo() {
  const [view, setView] = useState<View>("ranking");
  const [mode, setMode] = useState<Mode>("result");
  // Surlignage bleu, celui que les familles voient le plus dans l'app (compétitions régionales)
  const tint = levelStyle("REGIONAL").tint;
  const result = mode === "result";
  const rows =
    view === "heats" ? SWIMMERS : result ? RANKED : [...SWIMMERS].sort((a, b) => a.entry - b.entry);

  return (
    // Pleine largeur, comme la vraie fenêtre d'épreuve
    <div className="bg-surface pb-2">
      <SheetHeader title="200 NL Dames" subtitle="Séries · 16h05" />
      <EventToggles view={view} onView={setView} mode={mode} onMode={setMode} hasHeats hasResults />
      {view === "heats" ? <h3 className="display-s px-4 pt-4 pb-2 uppercase">Série 3</h3> : null}
      <div className={`flex flex-col gap-0.5 ${view === "heats" ? "" : "pt-0.5"}`}>
        {rows.map((s, i) => {
          const rank = s.rank;
          return (
            <LaneLine
              key={s.lane}
              tint={tint}
              stripe={i % 2 === 0}
              mine={Boolean(s.mine)}
              badge={String(view === "heats" ? s.lane : result ? rank : i + 1)}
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
