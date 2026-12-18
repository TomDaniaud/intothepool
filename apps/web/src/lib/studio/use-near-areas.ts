import { findRankingArea, type RankingArea } from "@intothepool/ffn/pure";
import type { RankingKey, StudioSwimmer } from "./types";
import { useRankings } from "./use-rankings";

/**
 * Région et département d'un nageur, d'après sa ligne dans un classement national ou celle d'un
 * nageur du même club : la FFN ne les donne nulle part ailleurs. Vide si aucun des deux n'y est.
 */
export function useNearAreas(swimmer: StudioSwimmer, national: RankingKey): RankingArea[] {
  const rows = useRankings([national], "rows")(national).data?.rows ?? [];
  const near =
    rows.find((r) => r.iuf === swimmer.iuf) ??
    rows.find((r) => r.clubName !== null && r.clubName === swimmer.clubName);
  return [
    findRankingArea("region", near?.region),
    findRankingArea("department", near?.department),
  ].filter((a) => a !== null);
}
