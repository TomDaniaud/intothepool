import type { RankingRow } from "@intothepool/ffn";
import type { Cohort, Pool, Race } from "@intothepool/studio";

export interface StudioSwimmer {
  iuf: string;
  name: string;
  birthYear: number | null;
  gender: "F" | "M" | null;
  clubName: string | null;
}

/** Temps de qualification ouvert au nageur, dans une épreuve */
export interface StudioGrid {
  key: string;
  label: string;
  timeCs: number;
  href: string;
}

/** Tout ce que les pages du studio partagent sur le nageur affiché */
export interface StudioData {
  swimmer: StudioSwimmer;
  /** Identifiant FFN de son club, null sans club français connu */
  clubId: string | null;
  races: Race[];
  grids: StudioGrid[];
  /** Nageurs suivis par le compte, pour changer de nageur et comparer */
  followed: StudioSwimmer[];
  syncedAt: string;
  today: string;
}

export interface RankingKey {
  season: number;
  pool: Pool;
  gender: "F" | "M";
  distance: number;
  stroke: string;
  /** null : toutes catégories */
  age: number | null;
  /** Région ou département ; absent : toute la France */
  area?: number | null;
}

/**
 * `times` : les temps connus (100 premiers au moins) ; `rows` : les 100 premiers en détail ;
 * `full` : tous les temps classés, lecture lourde la première fois.
 */
export type RankingDepth = "times" | "rows" | "full";

export interface RankingData {
  total: number;
  times: number[];
  rows?: RankingRow[];
  readAt: string;
}

export const rankingKey = (k: RankingKey) =>
  [k.season, k.pool, k.gender, k.stroke, k.distance, k.age ?? 0, k.area ?? 0].join("|");

/** Ce que sont devenus les nageurs du même niveau, `from` étant leur saison de départ */
export interface PathsData {
  cohort: Cohort | null;
  from: number;
}

/** Nageur du même âge, à moins de 3 % sur `close` épreuves, devant sur `ahead` d'entre elles */
export interface RivalData {
  iuf: string;
  name: string;
  clubName: string | null;
  close: number;
  ahead: number;
}
