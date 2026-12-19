"use client";

import { toCsv } from "@intothepool/studio";
import { type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import { QUIET_ACTION } from "@/components/ui";

export interface Column<T> {
  id: string;
  label: string;
  /** Explication au survol de l'en-tête et dans le choix des colonnes */
  hint?: string;
  /** Valeur de tri et d'export ; null : rangé en dernier, dans les deux sens */
  value: (row: T) => number | string | null;
  cell?: (row: T) => ReactNode;
  /** Texte exporté quand la valeur de tri n'est pas lisible (centièmes) */
  text?: (row: T) => string | null;
  align?: "left" | "right";
  /** Largeur à partir de laquelle la colonne apparaît : toujours, tablette, ordinateur */
  from?: "all" | "sm" | "lg";
  /** Masquée tant qu'elle n'est pas choisie */
  optional?: boolean;
  /** Sens du premier clic sur l'en-tête */
  first?: "asc" | "desc";
}

const FROM = { all: "", sm: "max-sm:hidden", lg: "max-lg:hidden" };

type Sort = { id: string; dir: "asc" | "desc" };

function sortRows<T>(rows: T[], columns: Column<T>[], sort: Sort | null): T[] {
  const column = sort && columns.find((c) => c.id === sort.id);
  if (!column) return rows;
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = column.value(a);
    const y = column.value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (
      sign *
      (typeof x === "number" && typeof y === "number" ? x - y : `${x}`.localeCompare(`${y}`, "fr"))
    );
  });
}

/**
 * Tableau du studio : tri par colonne, choix des colonnes (gardé sur l'appareil), export CSV,
 * première colonne fixe au défilement, flèches et Entrée au clavier. Une ligne ouvre son détail.
 */
export function DataTable<T>({
  name,
  caption,
  rows,
  columns,
  rowKey,
  onOpen,
  selected,
  sort: initialSort = null,
  toolbar,
  empty = "Aucune ligne à montrer.",
  limit = 200,
  highlight,
}: {
  /** Nom stable : réglage des colonnes et fichier exporté */
  name: string;
  /** Contenu du tableau, pour les lecteurs d'écran */
  caption: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onOpen?: (row: T) => void;
  selected?: string | null;
  sort?: Sort | null;
  /** Filtres, à gauche de la barre d'outils */
  toolbar?: ReactNode;
  empty?: ReactNode;
  /** Lignes montrées avant « Tout afficher » */
  limit?: number;
  /** Ligne du nageur, teintée */
  highlight?: (row: T) => boolean;
}) {
  const [sort, setSort] = useState<Sort | null>(initialSort);
  const [choice, setChoice] = useState<Record<string, boolean>>({});
  const [all, setAll] = useState(false);
  const storage = `studio-colonnes-${name}`;

  useEffect(() => {
    try {
      setChoice(JSON.parse(localStorage.getItem(storage) ?? "{}"));
    } catch {
      // Stockage fermé (navigation privée) : colonnes par défaut
    }
  }, [storage]);

  const isShown = (c: Column<T>) => choice[c.id] ?? !c.optional;
  const shown = columns.filter((c, i) => i === 0 || isShown(c));
  const sorted = sortRows(rows, columns, sort);
  const visible = all ? sorted : sorted.slice(0, limit);

  function toggleColumn(c: Column<T>) {
    const next = { ...choice, [c.id]: !isShown(c) };
    setChoice(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      // Réglage non gardé, mais appliqué
    }
  }

  function sortBy(c: Column<T>) {
    const first = c.first ?? "asc";
    setSort(
      sort?.id !== c.id
        ? { id: c.id, dir: first }
        : sort.dir === first
          ? { id: c.id, dir: first === "asc" ? "desc" : "asc" }
          : initialSort,
    );
  }

  function download() {
    const csv = toCsv(
      shown.map((c) => c.label),
      sorted.map((row) => shown.map((c) => (c.text ? c.text(row) : c.value(row)))),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen?.(row);
    }
    const sibling =
      event.key === "ArrowDown"
        ? event.currentTarget.nextElementSibling
        : event.key === "ArrowUp"
          ? event.currentTarget.previousElementSibling
          : null;
    if (sibling instanceof HTMLElement) {
      event.preventDefault();
      sibling.focus();
    }
  }

  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{toolbar}</div>
        <div className="flex items-center">
          <details className="group relative">
            <summary className={`${QUIET_ACTION} cursor-pointer list-none`}>Colonnes</summary>
            <div className="absolute right-0 z-30 mt-1 flex max-h-80 w-64 flex-col overflow-y-auto rounded-md bg-surface py-1.5 shadow-[0_8px_30px_rgb(14_31_51/0.18),0_0_0_1px_var(--color-line)]">
              {columns.slice(1).map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-start gap-2.5 px-3 py-1.5 text-[0.8125rem] hover:bg-tile-soft"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-ink"
                    checked={isShown(c)}
                    onChange={() => toggleColumn(c)}
                  />
                  <span>
                    <span className="font-semibold">{c.label}</span>
                    {c.hint ? (
                      <span className="block text-xs text-text-muted">{c.hint}</span>
                    ) : null}
                  </span>
                </label>
              ))}
            </div>
          </details>
          <button
            type="button"
            className={QUIET_ACTION}
            onClick={download}
            disabled={rows.length === 0}
          >
            Exporter
          </button>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-text-muted">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-[0.8125rem] tabular-nums">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                {shown.map((c, i) => {
                  const active = sort?.id === c.id;
                  const right = (c.align ?? (i === 0 ? "left" : "right")) === "right";
                  return (
                    <th
                      key={c.id}
                      scope="col"
                      title={c.hint}
                      aria-sort={
                        active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
                      }
                      className={`border-b border-line-strong bg-surface p-0 align-bottom ${FROM[c.from ?? "all"]} ${
                        i === 0 ? "sticky left-0 z-10" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => sortBy(c)}
                        className={`flex w-full items-center gap-1 px-2.5 py-2 text-xs font-semibold whitespace-nowrap hover:text-ink ${
                          i === 0 ? "pl-4" : ""
                        } ${right ? "flex-row-reverse text-right" : "text-left"} ${
                          active ? "text-ink" : "text-text-muted"
                        }`}
                      >
                        {c.label}
                        <span aria-hidden="true" className={active ? "" : "opacity-0"}>
                          {sort?.dir === "desc" ? "↓" : "↑"}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, index) => {
                const key = rowKey(row);
                const tint =
                  selected === key
                    ? "bg-signal-soon-tint"
                    : highlight?.(row)
                      ? "bg-level-dep-tint"
                      : "bg-surface group-hover:bg-tile-soft";
                return (
                  <tr
                    key={key}
                    className={`group outline-offset-[-2px] ${onOpen ? "cursor-pointer" : ""}`}
                    {...(onOpen
                      ? {
                          tabIndex: selected === key || (!selected && index === 0) ? 0 : -1,
                          "aria-current": selected === key ? ("true" as const) : undefined,
                          onClick: () => onOpen(row),
                          onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>) => onKeyDown(e, row),
                        }
                      : {})}
                  >
                    {shown.map((c, i) => {
                      const right = (c.align ?? (i === 0 ? "left" : "right")) === "right";
                      const content = c.cell ? c.cell(row) : (c.value(row) ?? "—");
                      const className = `h-10 border-b border-line px-2.5 py-1.5 whitespace-nowrap ${FROM[c.from ?? "all"]} ${
                        i === 0 ? "sticky left-0 z-[1] pl-4 text-left font-medium" : ""
                      } ${right ? "text-right" : "text-left"} ${tint}`;
                      return i === 0 ? (
                        <th key={c.id} scope="row" className={className}>
                          {content}
                        </th>
                      ) : (
                        <td key={c.id} className={className}>
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {visible.length < sorted.length ? (
        <button
          type="button"
          className={`${QUIET_ACTION} self-center my-3`}
          onClick={() => setAll(true)}
        >
          Tout afficher ({sorted.length})
        </button>
      ) : null}
    </div>
  );
}
