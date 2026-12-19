import "server-only";
import {
  type EventQualification,
  qualificationStatus,
  type seasonStart,
  seasonTimes,
} from "@intothepool/core";
import type { QualificationGrid } from "@intothepool/ffn";
import type { ProgressionEvent } from "@/components/progression-events";
import { gridShortName } from "@/lib/format";
import { SWIMMER_INTERNATIONAL_GRIDS } from "@/lib/international-grids";

/** Grille de l'épreuve et la page Qualifications où la retrouver (onglet national ou international) */
export type Graded = EventQualification & { href: string };

/**
 * Deux grilles tracées sur le graphique d'une épreuve, nationales et internationales, dans ce
 * bassin : la plus dure déjà réussie (sous le record de toute la carrière) et la prochaine à
 * franchir (la plus accessible au-dessus du record). Avec une seule des deux, une seule ligne.
 */
export function eventTargets(
  list: Graded[],
  e: { distance: number; stroke: string; poolSize: "25" | "50" },
  recordCs: number,
): ProgressionEvent["targets"] {
  const same = list.filter(
    (q) => q.distance === e.distance && q.stroke === e.stroke && q.poolSize === e.poolSize,
  );
  const pick = (qs: Graded[], better: (a: Graded, b: Graded) => boolean) =>
    qs.reduce<Graded | null>((a, q) => (!a || better(q, a) ? q : a), null);
  const done = pick(
    same.filter((q) => q.targetCs >= recordCs),
    (q, a) => q.targetCs < a.targetCs,
  );
  const next = pick(
    same.filter((q) => q.targetCs < recordCs),
    (q, a) => q.targetCs > a.targetCs,
  );
  return [next, done]
    .filter((q): q is Graded => q !== null)
    .map((q) => ({ label: gridShortName(q.gridName), timeCs: q.targetCs, href: q.href }));
}

/** Grilles nationales et internationales ouvertes au nageur : même calcul que la page Qualifications */
export function swimmerGrids(
  iuf: string,
  swimmer: Parameters<typeof qualificationStatus>[1],
  grids: QualificationGrid[],
  races: Parameters<typeof seasonTimes>[0],
  performances: Parameters<typeof seasonTimes>[1],
  since: ReturnType<typeof seasonStart>,
): Graded[] {
  const times = seasonTimes(races, performances);
  const href = `/nageur/${iuf}/qualifications`;
  return [
    ...qualificationStatus(grids, swimmer, times, since).map((q) => ({ ...q, href })),
    ...qualificationStatus(SWIMMER_INTERNATIONAL_GRIDS, swimmer, times, since).map((q) => ({
      ...q,
      href: `${href}#international`,
    })),
  ];
}
