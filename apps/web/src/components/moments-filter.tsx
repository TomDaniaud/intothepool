"use client";

import { useState } from "react";
import { type MomentItem, MomentTiles } from "@/components/swimmer-sections";

type Kind = "all" | "record" | "podium" | "final" | "qualification";
type Pool = "all" | "25" | "50";

function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <fieldset
      aria-label={label}
      className="m-0 grid min-w-0 gap-0.5 border-0 p-0"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          disabled={o.count === 0}
          onClick={() => onChange(o.value)}
          className={`min-h-11 px-1 text-sm disabled:opacity-40 ${
            value === o.value
              ? "bg-ink font-extrabold text-on-ink"
              : "bg-tile-soft font-semibold text-text-secondary"
          }`}
        >
          {o.label}
          {o.count !== undefined && o.value !== "all" ? ` ${o.count}` : ""}
        </button>
      ))}
    </fieldset>
  );
}

/** Moments de la saison filtrés par type (records, podiums, finales, qualifications) et par bassin */
export function MomentsFilter({
  iuf,
  moments,
  gender,
}: {
  iuf: string;
  moments: MomentItem[];
  gender: string | null;
}) {
  const [kind, setKind] = useState<Kind>("all");
  const [pool, setPool] = useState<Pool>("all");
  const byPool = moments.filter((m) => pool === "all" || m.race.poolSize === pool);
  const shown = byPool.filter((m) => kind === "all" || m.kinds.includes(kind));
  const count = (k: Exclude<Kind, "all">) => byPool.filter((m) => m.kinds.includes(k)).length;
  const pools = new Set(moments.map((m) => m.race.poolSize));

  return (
    <div className="flex flex-col gap-0.5">
      <Choice
        label="Type de moment"
        value={kind}
        onChange={setKind}
        options={[
          { value: "all", label: "Tous" },
          { value: "record", label: "Records", count: count("record") },
          { value: "podium", label: "Podiums", count: count("podium") },
          { value: "final", label: "Finales", count: count("final") },
          { value: "qualification", label: "Qualifs", count: count("qualification") },
        ]}
      />
      {pools.size > 1 && (
        <Choice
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
      {shown.length === 0 ? (
        <p className="px-4 pt-4 text-[0.9375rem] text-text-muted">Aucun moment pour ce choix.</p>
      ) : (
        <MomentTiles iuf={iuf} moments={shown} gender={gender} />
      )}
    </div>
  );
}
