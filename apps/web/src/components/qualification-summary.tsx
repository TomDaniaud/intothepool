/**
 * Qualifications d'un nageur face aux grilles nationales de la FFN. Sur la fiche, l'épreuve
 * cible ; sur sa page, une grille nage × distance par championnat. Sans état : composant serveur.
 */
import type { EventQualification } from "@intothepool/core";
import Link from "next/link";
import { Chevron } from "@/components/ui";
import { formatIsoDate, formatTime } from "@/lib/format";

/** Écart sous lequel une épreuve est « à portée » (mise en avant dans la grille) */
export const NEAR_GAP_CS = 300;

const STROKES = ["NL", "DOS", "BRASSE", "PAP", "4N"] as const;
const STROKE_SHORT: Record<string, string> = {
  NL: "NL",
  DOS: "Dos",
  BRASSE: "BR",
  PAP: "PAP",
  "4N": "4N",
};

/** « 50 PAP », « 200 BR » */
export const shortRace = (q: { distance: number; stroke: string }) =>
  `${q.distance} ${STROKE_SHORT[q.stroke] ?? q.stroke}`;

/** Nombre d'épreuves qualifiées, toutes grilles confondues */
export function qualifiedCount(list: EventQualification[]) {
  return list.filter((q) => q.qualified).length;
}

/**
 * Épreuve cible : la plus proche du temps de la grille parmi celles pas encore validées (un
 * temps nagé cette saison) ; si toutes sont validées, la dernière validée. Null sans aucun temps.
 */
export function targetQualification(list: EventQualification[]): EventQualification | null {
  const open = list
    .filter((q) => !q.qualified && q.gapCs !== null)
    .sort((a, b) => (a.gapCs ?? 0) - (b.gapCs ?? 0));
  if (open[0]) return open[0];
  const done = list
    .filter((q) => q.qualified)
    .sort((a, b) => (b.qualifyingSwim?.date ?? "").localeCompare(a.qualifyingSwim?.date ?? ""));
  return done[0] ?? null;
}

/** « Grille FFN 2025-2026, appliquée à âge égal en attendant celle de 2026-2027 » */
function seasonNote(gridSeason: number, since: string) {
  const seasonEnd = Number(since.slice(0, 4)) + 1;
  return gridSeason < seasonEnd
    ? `Grille FFN ${gridSeason - 1}-${gridSeason}, appliquée à âge égal en attendant celle de ${seasonEnd - 1}-${seasonEnd}.`
    : `Grille FFN ${gridSeason - 1}-${gridSeason}.`;
}

function Empty() {
  return (
    <p className="px-4 text-[0.9375rem] text-text-muted">
      Aucune grille nationale à portée cette saison ·{" "}
      <Link href="/qualifications" className="font-bold text-ink underline">
        Voir les grilles
      </Link>
    </p>
  );
}

/** Aperçu de la fiche : l'épreuve cible, en une case vers la grille du championnat */
export function QualificationTarget({
  list,
  since,
}: {
  list: EventQualification[];
  since: string;
}) {
  const q = targetQualification(list);
  if (!q) return <Empty />;
  return (
    <div className="flex flex-col gap-1.5">
      <Link
        href={`/qualifications/${q.gridId}`}
        className={`flex items-center justify-between gap-3 px-4 pt-3 pb-3.5 ${
          q.qualified ? "bg-level-nat-tint" : "bg-tile"
        }`}
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="eyebrow truncate">
            {q.qualified ? "qualifié" : "objectif"} · {q.gridName}
          </span>
          <span className="display-xs uppercase">
            {shortRace(q)} · {q.poolSize} m
          </span>
          <span className="flex items-baseline gap-2">
            <span className="display-m">{formatTime(q.bestCs)}</span>
            <span className="text-xs font-extrabold">
              grille {formatTime(q.targetCs)}
              {q.qualified ? null : (
                <span className="text-text-secondary"> · manque {formatTime(q.gapCs)}</span>
              )}
            </span>
          </span>
          {q.qualified && q.qualifyingSwim ? (
            <span className="truncate text-xs text-text-muted">
              {[q.qualifyingSwim.place, formatIsoDate(q.qualifyingSwim.date)]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : null}
        </span>
        <Chevron className="text-ink" />
      </Link>
      <p className="px-4 text-xs text-text-muted">{seasonNote(q.gridSeason, since)}</p>
    </div>
  );
}

interface GridGroup {
  id: string;
  name: string;
  season: number;
  poolSize: "25" | "50";
  items: EventQualification[];
}

/** Épreuves groupées par championnat ; les plus avancés devant (qualifications, puis écart) */
function groupByGrid(list: EventQualification[]): GridGroup[] {
  const byGrid = new Map<string, GridGroup>();
  for (const q of list) {
    const group = byGrid.get(q.gridId) ?? {
      id: q.gridId,
      name: q.gridName,
      season: q.gridSeason,
      poolSize: q.poolSize,
      items: [],
    };
    group.items.push(q);
    byGrid.set(q.gridId, group);
  }
  const qualified = (g: GridGroup) => qualifiedCount(g.items);
  const closest = (g: GridGroup) =>
    Math.min(
      ...g.items.map((q) =>
        q.qualified ? Number.POSITIVE_INFINITY : (q.gapCs ?? Number.POSITIVE_INFINITY),
      ),
    );
  return [...byGrid.values()].sort(
    (a, b) => qualified(b) - qualified(a) || closest(a) - closest(b),
  );
}

/** Case d'une épreuve : qualifié (temps nagé), sinon temps de la grille et écart */
function EventCell({ q }: { q: EventQualification | undefined }) {
  if (!q) return <span className="bg-surface-sunken" />;
  const near = !q.qualified && q.gapCs !== null && q.gapCs <= NEAR_GAP_CS;
  return (
    <span
      className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-center ${
        q.qualified ? "bg-level-nat-tint" : near ? "bg-tile-strong" : "bg-tile"
      }`}
    >
      <span className="text-[0.75rem] leading-tight font-extrabold tabular-nums">
        {formatTime(q.qualified ? q.bestCs : q.targetCs)}
      </span>
      <span
        className={`text-[0.6875rem] leading-tight tabular-nums ${
          q.qualified ? "font-extrabold text-better-text" : near ? "font-bold" : "text-text-muted"
        }`}
      >
        {q.qualified ? "qualifié" : q.gapCs !== null ? `+${formatTime(q.gapCs)}` : "–"}
      </span>
    </span>
  );
}

/**
 * Page complète : pour chaque championnat, une grille nage × distance de ses épreuves. Une case
 * qualifiée montre le temps nagé ; les autres, le temps de la grille et ce qui manque.
 */
export function QualificationGrids({ list, since }: { list: EventQualification[]; since: string }) {
  const groups = groupByGrid(list);
  if (groups.length === 0) return <Empty />;
  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => {
        const distances = [...new Set(g.items.map((q) => q.distance))].sort((a, b) => a - b);
        const strokes = STROKES.filter((s) => g.items.some((q) => q.stroke === s));
        const find = (stroke: string, distance: number) =>
          g.items.find((q) => q.stroke === stroke && q.distance === distance);
        const count = qualifiedCount(g.items);
        return (
          <section key={g.id} className="flex flex-col gap-0.5">
            <Link
              href={`/qualifications/${g.id}`}
              className="flex items-center justify-between gap-3 bg-tile px-4 py-3"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="display-xs truncate uppercase">{g.name}</span>
                <span className="text-xs text-text-muted">
                  Bassin de {g.poolSize} m
                  {count > 0 ? ` · ${count} qualif${count > 1 ? "s" : ""}` : ""}
                </span>
              </span>
              <Chevron className="text-ink" />
            </Link>
            <div
              className="grid gap-0.5"
              style={{ gridTemplateColumns: `2.5rem repeat(${distances.length}, minmax(0, 1fr))` }}
            >
              <span />
              {distances.map((d) => (
                <span key={d} className="eyebrow py-1.5 text-center">
                  {d}
                </span>
              ))}
              {strokes.map((s) => (
                <div key={s} className="contents">
                  <span className="eyebrow flex items-center pl-4">{STROKE_SHORT[s]}</span>
                  {distances.map((d) => (
                    <EventCell key={d} q={find(s, d)} />
                  ))}
                </div>
              ))}
            </div>
            <p className="px-4 pt-1 text-xs text-text-muted">{seasonNote(g.season, since)}</p>
          </section>
        );
      })}
    </div>
  );
}
