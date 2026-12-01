"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Chevron } from "@/components/ui";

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
      <div className="flex flex-col gap-2 px-4 pt-4 pb-3">
        <label htmlFor={id} className="text-sm font-bold text-text-secondary">
          {label}
        </label>
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="h-14 w-full bg-surface-sunken px-4 text-[1.0625rem] font-semibold text-ink shadow-[inset_0_-3px_0_var(--color-line-strong)] focus:shadow-[inset_0_-3px_0_var(--color-ink)]"
        />
        <span className="text-xs text-text-muted" aria-live="polite">
          {shown.length} nageur{shown.length > 1 ? "s" : ""}
        </span>
      </div>
      <ul className="flex flex-col">
        {shown.map((s) => (
          <li key={s.iuf} className="border-b border-line">
            <Link href={`/nageur/${s.iuf}${suffix}`} className="flex items-center gap-3 px-4 py-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="display-xs truncate uppercase">{s.name}</span>
                <span className="truncate text-[0.8125rem] text-text-muted">{s.meta}</span>
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
