"use client";

import { useId, useMemo, useState } from "react";
import { inputClass, ListRow } from "@/components/ui";

const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Engagés d'une compétition, filtrables par nom ou par club */
export function SwimmerFilter({
  suffix = "",
  swimmers,
  label = "Filtrer par nom ou par club",
  placeholder = "Ex. Dauphins",
}: {
  label?: string;
  placeholder?: string;
  /** Ajouté au lien de chaque nageur (« /95053 » : sa page dans cette compétition) */
  suffix?: string;
  swimmers: Array<{ iuf: string; name: string; meta: string }>;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return swimmers;
    return swimmers.filter((s) => norm(`${s.name} ${s.meta}`).includes(q));
  }, [query, swimmers]);

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 px-3 pt-4 pb-3">
        <label htmlFor={id} className="px-1 text-sm font-semibold text-text-secondary">
          {label}
        </label>
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className={inputClass}
        />
        <span className="px-1 text-xs text-text-muted" aria-live="polite">
          {shown.length} nageur{shown.length > 1 ? "s" : ""}
        </span>
      </div>
      <ul className="flex flex-col pb-6">
        {shown.map((s) => (
          <li key={s.iuf}>
            <ListRow href={`/nageur/${s.iuf}${suffix}`} title={s.name} meta={s.meta} />
          </li>
        ))}
      </ul>
    </div>
  );
}
