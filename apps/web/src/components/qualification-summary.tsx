/**
 * Qualifications d'un nageur face aux grilles nationales de la FFN : par championnat, les
 * épreuves qualifiées puis les plus proches (moins de 3 secondes). En aperçu sur la fiche nageur,
 * en entier sur sa page. Sans état : composant serveur.
 */
import type { EventQualification } from "@intothepool/core";
import Link from "next/link";
import { Chevron } from "@/components/ui";
import { formatTime, raceLabel } from "@/lib/format";

/** Écart affiché tant que la qualification n'est pas obtenue (au-delà, trop loin pour compter) */
export const NEAR_GAP_CS = 300;

interface GridGroup {
  id: string;
  name: string;
  season: number;
  poolSize: "25" | "50";
  items: EventQualification[];
}

/** Épreuves qualifiées ou proches, groupées par championnat ; les plus avancés devant */
export function groupQualifications(list: EventQualification[]): GridGroup[] {
  const byGrid = new Map<string, GridGroup>();
  for (const q of list) {
    if (!q.qualified && (q.gapCs === null || q.gapCs > NEAR_GAP_CS)) continue;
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
  const gap = (q: EventQualification) => q.gapCs ?? Number.POSITIVE_INFINITY;
  const qualified = (g: GridGroup) => g.items.filter((q) => q.qualified).length;
  const closest = (g: GridGroup) => Math.min(...g.items.map(gap));
  return [...byGrid.values()]
    .map((g) => ({
      ...g,
      items: g.items.sort((a, b) => Number(b.qualified) - Number(a.qualified) || gap(a) - gap(b)),
    }))
    .sort((a, b) => qualified(b) - qualified(a) || closest(a) - closest(b));
}

/** Nombre d'épreuves qualifiées, toutes grilles confondues */
export function qualifiedCount(list: EventQualification[]) {
  return list.filter((q) => q.qualified).length;
}

/**
 * Cases jointives : une case titre par championnat (vers sa grille), puis une ligne par
 * épreuve, teinte nationale quand la qualification est obtenue. `limit` borne les épreuves
 * montrées par championnat (aperçu de la fiche).
 */
export function QualificationSummary({
  list,
  since,
  limit,
}: {
  list: EventQualification[];
  /** Début de la saison des temps comptés (1er septembre) */
  since: string;
  limit?: number;
}) {
  const groups = groupQualifications(list);
  if (groups.length === 0) {
    return (
      <p className="px-4 text-[0.9375rem] text-text-muted">
        Aucune grille nationale à portée cette saison ·{" "}
        <Link href="/qualifications" className="font-bold text-ink underline">
          Voir les grilles
        </Link>
      </p>
    );
  }
  const seasonEnd = Number(since.slice(0, 4)) + 1;
  const gridSeason = Math.max(...groups.map((g) => g.season));
  return (
    <div className="flex flex-col gap-0.5">
      {groups.map((g) => {
        const shown = limit ? g.items.slice(0, limit) : g.items;
        const hidden = g.items.length - shown.length;
        return (
          <div key={g.id} className="flex flex-col gap-0.5">
            <Link
              href={`/qualifications/${g.id}`}
              className="flex items-center justify-between gap-3 bg-tile px-4 py-3"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="display-xs truncate uppercase">{g.name}</span>
                <span className="text-xs text-text-muted">
                  Bassin de {g.poolSize} m
                  {hidden > 0 ? ` · +${hidden} épreuve${hidden > 1 ? "s" : ""}` : ""}
                </span>
              </span>
              <Chevron className="text-ink" />
            </Link>
            <ul className="flex flex-col gap-0.5">
              {shown.map((q) => (
                <li
                  key={`${q.stroke}-${q.distance}`}
                  className={`flex items-baseline justify-between gap-3 px-4 py-2.5 text-[0.875rem] ${
                    q.qualified ? "bg-level-nat-tint" : "bg-tile-soft"
                  }`}
                >
                  <span
                    className={`truncate ${q.qualified ? "font-extrabold" : "font-semibold text-text-secondary"}`}
                  >
                    {raceLabel({ distance: q.distance, stroke: q.stroke, isRelay: false })}
                  </span>
                  <span className="shrink-0 text-right">
                    {q.qualified ? (
                      <>
                        <span className="eyebrow mr-2">qualifié</span>
                        <span className="font-extrabold">{formatTime(q.bestCs)}</span>
                      </>
                    ) : (
                      <>
                        <span className="font-bold">{formatTime(q.bestCs)}</span>
                        <span className="text-text-muted"> · manque {formatTime(q.gapCs)}</span>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <p className="px-4 pt-1.5 text-xs text-text-muted">
        {gridSeason < seasonEnd
          ? `Grilles FFN ${gridSeason - 1}-${gridSeason}, appliquées à âge égal en attendant celles de ${seasonEnd - 1}-${seasonEnd}.`
          : `Grilles FFN ${gridSeason - 1}-${gridSeason}.`}
      </p>
    </div>
  );
}
