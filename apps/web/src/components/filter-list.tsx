"use client";

import { type ReactNode, useId, useMemo, useState } from "react";
import { inputClass } from "@/components/ui";

const norm = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export interface FilterItem {
  key: string;
  /** Texte sur lequel porte la recherche (nom, club, message…) */
  text: string;
  /** La ligne affichée, rendue côté serveur (ListRow…) */
  node: ReactNode;
}

/**
 * Liste complète d'une section, avec un champ de recherche au-dessus : toutes les pages « voir
 * tout » filtrables passent par ici (engagés, administration…). Recherche sans accents ni casse.
 */
export function FilterList({
  items,
  label,
  placeholder,
  unit,
  empty = "Aucun élément ne correspond.",
}: {
  items: FilterItem[];
  label: string;
  placeholder?: string;
  /** Compteur sous le champ : [singulier, pluriel] */
  unit: [string, string];
  empty?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = norm(query.trim());
    return q ? items.filter((i) => norm(i.text).includes(q)) : items;
  }, [query, items]);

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
          {shown.length} {shown.length > 1 ? unit[1] : unit[0]}
        </span>
      </div>
      {shown.length === 0 ? (
        <p className="px-4 py-3 text-[0.9375rem] text-text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col pb-6">
          {shown.map((i) => (
            <li key={i.key}>{i.node}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
