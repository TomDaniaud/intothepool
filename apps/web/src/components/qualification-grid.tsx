"use client";

import type { QualificationGrid } from "@intothepool/ffn";
import { useState } from "react";
import { Toggle } from "@/components/toggle";
import { formatTime, raceLabel } from "@/lib/format";

function Choice({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: number; label: string }>;
  value: number;
  onChange: (v: number) => void;
  label: string;
}) {
  // Deux options : une bascule A ⇄ B, avec la double flèche sur la jointure
  const [a, b, ...rest] = options;
  if (a && b && rest.length === 0)
    return <Toggle label={label} value={value} onChange={onChange} options={[a, b]} />;
  return (
    <fieldset
      aria-label={label}
      className="m-0 grid min-w-0 gap-0.5 border-0 p-0"
      style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 4)}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 px-1 text-sm ${
            value === o.value
              ? "bg-ink font-extrabold text-on-ink"
              : "bg-tile-soft font-semibold text-text-secondary"
          }`}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

/** « 14 ans(2012) » → « 14 ans · 2012 » */
const ageLabel = (label: string) => label.replace(/\s*\(/, " · ").replace(/\)$/, "");

/** Grille de qualification lisible sur téléphone : choix du sexe et de l'âge, une ligne par épreuve */
export function QualificationGridView({ grid }: { grid: QualificationGrid }) {
  const [sectionIndex, setSection] = useState(0);
  const [column, setColumn] = useState(0);
  const section = grid.sections[sectionIndex];
  if (!section) return null;
  const columns = section.columns;
  const col = Math.min(column, columns.length - 1);

  return (
    <div className="flex flex-col gap-0.5 pt-0.5">
      {grid.sections.length > 1 && (
        <Choice
          label="Sexe"
          value={sectionIndex}
          onChange={(v) => {
            setSection(v);
            setColumn(0);
          }}
          options={grid.sections.map((s, i) => ({
            value: i,
            label: s.gender === "F" ? "Dames" : "Messieurs",
          }))}
        />
      )}
      {columns.length > 1 && (
        <Choice
          label="Âge"
          value={col}
          onChange={setColumn}
          options={columns.map((c, i) => ({ value: i, label: ageLabel(c.label) }))}
        />
      )}
      <ul className="flex flex-col">
        {section.rows.map((r) => {
          const cell = r.cells[col];
          return (
            <li
              key={`${r.stroke}-${r.distance}`}
              className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3"
            >
              <span className="display-xs uppercase">
                {raceLabel({ distance: r.distance, stroke: r.stroke, isRelay: false })}
              </span>
              {cell ? (
                <span className="flex items-baseline gap-3">
                  {cell.quota !== null && (
                    <span className="text-xs text-text-muted">{cell.quota} places</span>
                  )}
                  <span className="display-s">
                    {cell.timeCs !== null ? formatTime(cell.timeCs) : "au classement"}
                  </span>
                </span>
              ) : (
                <span className="text-[0.8125rem] text-text-muted">non ouverte</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
