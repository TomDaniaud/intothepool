import "server-only";
import type { QualificationGrid } from "@intothepool/ffn";
import { unstable_cache } from "next/cache";
import { getFfn } from "@/lib/server";

/**
 * Grilles de qualification nationales les plus récentes publiées sur Extranat (une requête pour
 * la liste, puis une par championnat), gardées un jour : elles ne changent qu'en début de saison.
 * Un échec lève une erreur, pour ne jamais être mis en cache : le 17/12, deux lectures en délai
 * dépassé ont fait garder une liste vide pendant un jour. Une fois remplies, les grilles restent
 * servies si leur relecture échoue.
 */
const fetchQualificationGrids = unstable_cache(
  async (): Promise<QualificationGrid[]> => {
    const { extranat } = getFfn();
    const refs = await extranat.getQualificationGrids();
    if (refs.length === 0) throw new Error("Aucune grille de qualification sur Extranat");
    const grids: QualificationGrid[] = [];
    for (const ref of refs) {
      grids.push(await extranat.getQualificationGrid(ref.season, ref.id));
    }
    return grids;
  },
  // v2 : écarte la liste vide gardée en cache par la v1 après un échec
  ["qualification-grids-v2"],
  { revalidate: 24 * 3600 },
);

/** Grilles nationales ; en cas d'indisponibilité, aucune : les pages s'affichent sans elles */
export async function getQualificationGrids(): Promise<QualificationGrid[]> {
  try {
    return await fetchQualificationGrids();
  } catch (error) {
    console.error("Grilles de qualification indisponibles", error);
    return [];
  }
}
