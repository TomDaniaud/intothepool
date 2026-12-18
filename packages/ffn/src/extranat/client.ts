import { FfnError } from "../errors";
import {
  type FfnErrorEvent,
  type HttpClient,
  type RequestLimits,
  reportingErrors,
} from "../http/client";
import type {
  ClubRanking,
  ClubRankingQuery,
  ExtranatSwimmer,
  QualificationGrid,
  QualificationGridRef,
  Ranking,
  RankingField,
  RankingQuery,
  SwimmerPerformances,
} from "../models";
import { EXTRANAT_ORIGIN } from "../sources";
import { clubRankingParams, parseClubRanking } from "./club";
import { parsePerformances, parseSwimmerSearch } from "./parsers";
import { parseQualificationGrid, parseQualificationGridList } from "./qualifications";
import { parseRanking, parseRankingField, rankingParams } from "./rankings";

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
  ranking: (query: RankingQuery, full = false) =>
    `${BASE}/nat_rankings.php?${rankingParams(query, full)}`,
  clubRanking: (query: ClubRankingQuery) => `${BASE}/nat_rankings.php?${clubRankingParams(query)}`,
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
  /** Les 100 premiers Français d'une épreuve, pour une saison et un âge */
  getRanking(query: RankingQuery): Promise<Ranking>;
  /** Tous les classés (identifiants et temps) : page lourde, à garder en base ; âge obligatoire */
  getRankingField(query: RankingQuery & { age: number }): Promise<RankingField>;
  /** Tous les nageurs classés d'un club, toutes épreuves réunies */
  getClubRanking(query: ClubRankingQuery): Promise<ClubRanking>;
}

export interface ExtranatClientOptions {
  /** Échecs de lecture (requête ou parseur), voir `HttpClientOptions.onError` */
  onError?: (event: FfnErrorEvent) => void;
}

export function createExtranatClient(
  http: HttpClient,
  options: ExtranatClientOptions = {},
): ExtranatClient {
  function get<T>(
    operation: keyof ExtranatClient,
    buildUrl: () => string,
    parse: (body: string, url: string) => T,
    limits?: RequestLimits,
  ): Promise<T> {
    return reportingErrors(
      options.onError,
      { source: "extranat", operation },
      buildUrl,
      async (url) => parse(await http.getText(url, limits), url),
    );
  }
  return {
    searchSwimmers: async (query) => {
      if (query.trim().length < 4) return [];
      return get("searchSwimmers", () => extranatUrls.search(query.trim()), parseSwimmerSearch);
    },
    getPerformances: (id, poolSize) =>
      get("getPerformances", () => extranatUrls.performances(id, poolSize), parsePerformances),
    getQualificationGrids: (season) =>
      get(
        "getQualificationGrids",
        () => extranatUrls.qualificationGrids(season),
        parseQualificationGridList,
      ),
    getQualificationGrid: (season, id) =>
      get(
        "getQualificationGrid",
        () => extranatUrls.qualificationGrid(season, id),
        (body, url) => parseQualificationGrid(body, { id, season }, url),
      ),
    getRanking: (query) =>
      get(
        "getRanking",
        () => extranatUrls.ranking(query),
        (body, url) => parseRanking(body, query, url),
      ),
    getRankingField: (query) =>
      get("getRankingField", () => extranatUrls.ranking(query, true), parseRankingField, {
        timeoutMs: 40_000,
        retries: 0,
      }),
    getClubRanking: (query) =>
      get("getClubRanking", () => extranatUrls.clubRanking(query), parseClubRanking),
  };
}
