import "server-only";
import type { QualificationGrid } from "@intothepool/ffn";
import { unstable_cache } from "next/cache";
import { getFfn } from "@/lib/server";

/**
 * Grilles de qualification nationales les plus récentes publiées sur Extranat (une requête pour
 * la liste, puis une par championnat), gardées un jour : elles ne changent qu'en début de saison.
 * En cas d'indisponibilité, aucune grille : les pages s'affichent sans les qualifications.
 */
export const getQualificationGrids = unstable_cache(
  async (): Promise<QualificationGrid[]> => {
    try {
      const { extranat } = getFfn();
      const refs = await extranat.getQualificationGrids();
      const grids: QualificationGrid[] = [];
      for (const ref of refs) {
        grids.push(await extranat.getQualificationGrid(ref.season, ref.id));
      }
      return grids;
    } catch (error) {
      console.error("Grilles de qualification indisponibles", error);
      return [];
    }
  },
  ["qualification-grids-v1"],
  { revalidate: 24 * 3600 },
);
