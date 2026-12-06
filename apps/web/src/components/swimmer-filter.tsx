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
          className="h-12 w-full rounded-md bg-surface-sunken px-3.5 text-base font-medium text-ink outline-offset-[-2px] placeholder:font-normal placeholder:text-text-muted"
        />
        <span className="px-1 text-xs text-text-muted" aria-live="polite">
          {shown.length} nageur{shown.length > 1 ? "s" : ""}
        </span>
      </div>
      <ul className="flex flex-col pb-6">
        {shown.map((s) => (
          <li key={s.iuf} className="border-b border-line">
            <Link
              href={`/nageur/${s.iuf}${suffix}`}
              className="flex items-center gap-3 py-3 pr-3 pl-4"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="display-xs truncate font-semibold">{s.name}</span>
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
