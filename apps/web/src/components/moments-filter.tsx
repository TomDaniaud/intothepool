"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { type MomentItem, MomentTiles } from "@/components/swimmer-sections";
import { Segmented } from "@/components/toggle";
import { Notice, PageHeader } from "@/components/ui";

type Kind = "all" | "podium" | "qualification";
type Pool = "all" | "25" | "50";

/**
 * Page des moments : l'en-tête, avec les filtres par type (médailles, qualifications) et par
 * bassin collés dessous, puis les moments retenus
 */
export function MomentsFilter({
  iuf,
  moments,
  gender,
  back,
  children,
}: {
  iuf: string;
  moments: MomentItem[];
  gender: string | null;
  back: { href: string; label: string };
  /** Titre de l'en-tête */
  children: ReactNode;
}) {
  const [kind, setKind] = useState<Kind>("all");
  const [pool, setPool] = useState<Pool>("all");
  const byPool = moments.filter((m) => pool === "all" || m.race.poolSize === pool);
  const shown = byPool.filter((m) => kind === "all" || m.kinds.includes(kind));
  const count = (k: Exclude<Kind, "all">) => byPool.filter((m) => m.kinds.includes(k)).length;
  const pools = new Set(moments.map((m) => m.race.poolSize));

  return (
    <>
      <PageHeader
        back={back}
        tabs={
          moments.length > 0 ? (
            <div className="flex flex-col gap-0.5">
              <Segmented
                deep
                label="Type de moment"
                value={kind}
                onChange={setKind}
                options={[
                  { value: "all", label: "Tous" },
                  { value: "podium", label: "Médailles", count: count("podium") },
                  { value: "qualification", label: "Qualifs", count: count("qualification") },
                ]}
              />
              {pools.size > 1 && (
                <Segmented
                  deep
                  label="Bassin"
                  value={pool}
                  onChange={setPool}
                  options={[
                    { value: "all", label: "Tous bassins" },
                    { value: "25", label: "25 m" },
                    { value: "50", label: "50 m" },
                  ]}
                />
              )}
            </div>
          ) : undefined
        }
      >
        {children}
      </PageHeader>
      <div className="pt-3">
        {moments.length === 0 ? (
          <Notice>Aucun moment cette saison pour l'instant.</Notice>
        ) : shown.length === 0 ? (
          <p className="px-4 pt-1 text-[0.9375rem] text-text-muted">Aucun moment pour ce choix.</p>
        ) : (
          <MomentTiles iuf={iuf} moments={shown} gender={gender} />
        )}
      </div>
    </>
  );
}
