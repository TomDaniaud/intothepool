"use client";

import type { QualificationGrid } from "@intothepool/ffn";
import type { ReactNode } from "react";
import { useState } from "react";
import { jointsBackground, Toggle } from "@/components/toggle";
import { PageHeader } from "@/components/ui";
import { formatTime, shortRaceLabel } from "@/lib/format";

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
  // Deux options : une bascule A ⇄ B, avec la double flèche sur la jointure ; posée sous l'en-tête
  const [a, b, ...rest] = options;
  if (a && b && rest.length === 0)
    return <Toggle label={label} value={value} onChange={onChange} options={[a, b]} deep />;
  return (
    <fieldset
      aria-label={label}
      className="m-0 grid min-w-0 gap-0.5 border-0 p-0"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        backgroundImage: jointsBackground(options.length),
      }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 px-1 text-sm ${
            value === o.value
              ? "bg-ink-deep font-extrabold text-on-ink"
              : "bg-tile-soft font-semibold text-text-secondary"
          }`}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

type Column = QualificationGrid["sections"][number]["columns"][number];

/**
 * En-tête d'une colonne d'âge : « 14 ans(2012) » → « 14 » / « 2012 » ;
 * « 19 ans et plus(2007 et avant) » → « 19+ » / « ≤ 2007 »
 */
function ageHeader(c: Column) {
  const [, name = c.label, years = ""] = /^([^(]*)\(?([^)]*)\)?$/.exec(c.label) ?? [];
  return {
    age: name
      .trim()
      .replace(/^(\d+) ans et plus$/, "$1+")
      .replace(/^(\d+) ans et moins$/, "$1−")
      .replace(/^(\d+) ans$/, "$1")
      // « 1-12 ans » : tous les plus jeunes ; « 10-14 ans » : une tranche
      .replace(/^[1-6]-(\d+) ans$/, "≤ $1")
      .replace(/^(\d+)-(\d+) ans$/, "$1-$2")
      .replace(/^Toutes catégories$/, "Toutes"),
    year: years
      .trim()
      .replace(/^(\d{4}) et avant$/, "≤ $1")
      .replace(/^(\d{4}) et après$/, "≥ $1")
      // « 2014 - 2025 » (borne haute ouverte) → « ≥ 2014 » ; « 2012 - 2016 » → « 2012-16 »
      .replace(/^(\d{4}) - 20[2-9]\d$/, "≥ $1")
      .replace(/^(\d{4}) - \d{2}(\d{2})$/, "$1-$2"),
  };
}

/**
 * Grille de qualification en tableau : choix du sexe, puis une ligne par épreuve et une colonne
 * par âge. Le nombre de places suit l'épreuve quand il ne dépend pas de l'âge.
 */
export function QualificationGridView({
  grid,
  back,
  children,
}: {
  grid: QualificationGrid;
  back: { href: string; label: string };
  /** Contenu de l'en-tête (titre, sous-titre) : le choix du sexe y est collé en onglets */
  children: ReactNode;
}) {
  const [sectionIndex, setSection] = useState(0);
  const section = grid.sections[sectionIndex];
  if (!section) return null;
  const columns = section.columns;
  const template = `4.75rem repeat(${columns.length}, minmax(2.75rem, 1fr))`;

  return (
    <>
      <PageHeader
        back={back}
        tabs={
          grid.sections.length > 1 ? (
            <Choice
              label="Sexe"
              value={sectionIndex}
              onChange={setSection}
              options={grid.sections.map((s, i) => ({
                value: i,
                label: s.gender === "F" ? "Dames" : "Messieurs",
              }))}
            />
          ) : undefined
        }
      >
        {children}
      </PageHeader>
      <div className="overflow-x-auto pb-6">
        <table
          className="grid min-w-full text-[0.8125rem]"
          style={{ gridTemplateColumns: template }}
        >
          <thead className="contents">
            <tr className="contents">
              <th className="flex items-end bg-tile-soft pb-2 pl-4 text-left">
                <span className="text-[0.6875rem] font-normal text-text-muted">âge</span>
              </th>
              {columns.map((c) => {
                const h = ageHeader(c);
                return (
                  <th
                    key={c.label}
                    scope="col"
                    className="flex flex-col items-center justify-center bg-tile-soft px-0.5 pt-2.5 pb-2 text-center"
                  >
                    <span className="text-sm leading-tight font-semibold">{h.age}</span>
                    {h.year && (
                      <span className="text-[0.6875rem] leading-tight font-normal text-text-muted">
                        {h.year}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="contents">
            {section.rows.map((r) => {
              const quotas = new Set(r.cells.map((c) => c?.quota ?? null));
              const quota = quotas.size === 1 ? [...quotas][0] : null;
              return (
                <tr key={`${r.stroke}-${r.distance}`} className="contents">
                  <th
                    scope="row"
                    className="flex flex-col justify-center border-b border-line pl-4 text-left whitespace-nowrap"
                  >
                    <span className="leading-tight font-semibold">{shortRaceLabel(r)}</span>
                    {quota !== null && (
                      <span className="text-[0.6875rem] leading-tight font-normal text-text-muted">
                        {quota} pl.
                      </span>
                    )}
                  </th>
                  {r.cells.map((cell, i) => (
                    <td
                      key={columns[i]?.label ?? i}
                      className="flex items-center justify-center border-b border-line py-3 text-center text-xs tracking-tight tabular-nums"
                    >
                      {!cell ? (
                        <span className="text-text-muted">–</span>
                      ) : cell.timeCs === null ? (
                        <span className="text-xs text-text-muted">classt</span>
                      ) : (
                        formatTime(cell.timeCs)
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
