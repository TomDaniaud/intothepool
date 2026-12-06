"use client";

import { useEffect, useState } from "react";
import { LiveStrip } from "@/components/ui";
import { shortRaceLabel, waitLabel } from "@/lib/format";

interface NextRace {
  distance: number;
  stroke: string;
  startsAt: string | null;
}

/**
 * Bandeau d'un nageur en compétition : « En compétition · 50 NL dans 15 min », qui défile. La
 * prochaine course est lue dans le navigateur (la fiche reste en cache), relue toutes les deux
 * minutes ; le délai se recalcule chaque minute.
 */
export function NextRaceStrip({ competitionId, iuf }: { competitionId: string; iuf: string }) {
  const [next, setNext] = useState<NextRace | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      fetch(`/api/next-race/${competitionId}/${iuf}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((b: { next: NextRace | null }) => setNext(b.next))
        .catch(() => {});
    load();
    const reload = setInterval(load, 120_000);
    const tick = setInterval(() => setNow(new Date()), 60_000);
    return () => {
      controller.abort();
      clearInterval(reload);
      clearInterval(tick);
    };
  }, [competitionId, iuf]);

  const at = next?.startsAt ? new Date(next.startsAt) : null;
  return (
    <LiveStrip scroll>
      <span className="uppercase">En compétition</span>
      {next && at && at > now ? (
        <>
          <span className="mx-2">·</span>
          {shortRaceLabel(next)} {waitLabel(at, now)}
        </>
      ) : null}
    </LiveStrip>
  );
}
