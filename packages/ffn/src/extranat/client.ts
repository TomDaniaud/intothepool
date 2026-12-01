import { FfnError } from "../errors";
import type { HttpClient } from "../http/client";
import type {
  ExtranatSwimmer,
  QualificationGrid,
  QualificationGridRef,
  SwimmerPerformances,
} from "../models";
import { EXTRANAT_ORIGIN } from "../sources";
import { parsePerformances, parseSwimmerSearch } from "./parsers";
import { parseQualificationGrid, parseQualificationGridList } from "./qualifications";

const BASE = `${EXTRANAT_ORIGIN}/webffn`;

function iuf(value: string): string {
  if (!/^\d+$/.test(value)) throw new FfnError("NOT_FOUND", `IUF invalide : "${value}"`);
  return value;
}

export const extranatUrls = {
  search: (query: string) => `${BASE}/_recherche.php?go=ind&idrch=${encodeURIComponent(query)}`,
  swimmer: (id: string) => `${BASE}/nat_recherche.php?idact=nat&idrch_id=${iuf(id)}`,
  performances: (id: string, poolSize: 25 | 50) =>
    `${BASE}/nat_recherche.php?idact=nat&idrch_id=${iuf(id)}&idopt=prf&idbas=${poolSize}`,
  /** Grilles de qualification : liste (saison en cours) ou grille d'un championnat */
  qualificationGrids: (season?: number) =>
    `${BASE}/nat_perfs.php?idact=nat&go=clt_tps${season ? `&idsai=${season}` : ""}`,
  qualificationGrid: (season: number, id: string) => {
    if (!/^\d+$/.test(id)) throw new FfnError("NOT_FOUND", `Grille invalide : "${id}"`);
    return `${BASE}/nat_perfs.php?idact=nat&go=clt_tps&idsai=${season}&idclt=${id}`;
  },
};

export interface ExtranatClient {
  /** Recherche par nom (4 caractères minimum côté Extranat) ou par IUF */
  searchSwimmers(query: string): Promise<ExtranatSwimmer[]>;
  /** Historique complet d'un nageur dans un bassin */
  getPerformances(iuf: string, poolSize: 25 | 50): Promise<SwimmerPerformances>;
  /** Grilles de qualification nationales publiées (saison en cours par défaut) */
  getQualificationGrids(season?: number): Promise<QualificationGridRef[]>;
  /** Temps de qualification d'un championnat pour une saison */
  getQualificationGrid(season: number, id: string): Promise<QualificationGrid>;
}

export function createExtranatClient(http: HttpClient): ExtranatClient {
  async function get<T>(
    buildUrl: () => string,
    parse: (body: string, url: string) => T,
  ): Promise<T> {
    const url = buildUrl();
    return parse(await http.getText(url), url);
  }
  return {
    searchSwimmers: async (query) => {
      if (query.trim().length < 4) return [];
      return get(() => extranatUrls.search(query.trim()), parseSwimmerSearch);
    },
    getPerformances: (id, poolSize) =>
      get(() => extranatUrls.performances(id, poolSize), parsePerformances),
    getQualificationGrids: (season) =>
      get(() => extranatUrls.qualificationGrids(season), parseQualificationGridList),
    getQualificationGrid: (season, id) =>
      get(
        () => extranatUrls.qualificationGrid(season, id),
        (body, url) => parseQualificationGrid(body, { id, season }, url),
      ),
  };
}
