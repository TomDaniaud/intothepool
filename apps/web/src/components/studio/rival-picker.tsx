"use client";

import { useEffect, useState } from "react";
import { QUIET_ACTION, Skeleton } from "@/components/ui";
import type { RivalData } from "@/lib/studio/types";

/** « Qui sont mes rivaux ? » : les nageurs du même âge les plus proches, prêts à comparer */
export function RivalPicker({
  iuf,
  max,
  onPick,
}: {
  iuf: string;
  max: number;
  onPick: (iufs: string[]) => void;
}) {
  const [rivals, setRivals] = useState<RivalData[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/studio/rivals?iuf=${iuf}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then(setRivals)
      .catch(() => {
        if (!controller.signal.aborted) setRivals([]);
      });
    return () => controller.abort();
  }, [iuf]);
  // Aucun classement lu pour ce nageur, ou panne : la recherche par nom suffit
  if (rivals?.length === 0) return null;
  return (
    <section className="pt-5">
      <div className="flex items-center justify-between gap-3 pb-1">
        <h2 className="text-[0.9375rem] font-bold">Rivaux du même âge</h2>
        {rivals && rivals.length > 1 ? (
          <button
            type="button"
            className={`${QUIET_ACTION} shrink-0`}
            onClick={() => onPick(rivals.slice(0, max).map((r) => r.iuf))}
          >
            Comparer les {Math.min(max, rivals.length)}
          </button>
        ) : null}
      </div>
      <p className="pb-2 text-xs text-text-muted">
        À moins de 3 % de ses temps sur le plus d'épreuves, cette saison.
      </p>
      {rivals ? (
        <ul>
          {rivals.map((r) => (
            <li key={r.iuf} className="border-t border-line">
              <button
                type="button"
                onClick={() => onPick([r.iuf])}
                className="flex w-full items-center justify-between gap-3 px-1 py-2.5 text-left hover:bg-tile-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{r.name}</span>
                  <span className="block truncate text-xs text-text-muted">{r.clubName}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-text-secondary tabular-nums">
                  <span className="block">
                    {r.close} épreuve{r.close > 1 ? "s" : ""} proche{r.close > 1 ? "s" : ""}
                  </span>
                  <span className="block text-text-muted">
                    {r.ahead === 0 ? "jamais devant" : `devant sur ${r.ahead}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}
    </section>
  );
}
