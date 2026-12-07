import { FfnError } from "../errors";
import {
  createHttpClient,
  type HttpClient,
  type HttpClientOptions,
  reportingErrors,
} from "../http/client";
import type {
  CompetitionSummary,
  HeatsPage,
  HeatsRef,
  Participant,
  ProgrammeSession,
  ResultsIndexEntry,
  ResultsPage,
  Structure,
  SwimmerEntries,
} from "../models";
import { LIVEFFN_ORIGIN } from "../sources";
import { parseCompetitions } from "./competitions";
import { parseSwimmerEntries } from "./entries";
import { parseHeats } from "./heats";
import { parseParticipants, parseStructures } from "./participants";
import { parseProgramme } from "./programme";
import { parseResults, parseResultsIndex } from "./results";

const CGI = `${LIVEFFN_ORIGIN}/cgi-bin`;

/** Les identifiants sont injectés dans des URLs : on n'accepte que des nombres */
function id(value: string, what: string): string {
  if (!/^-?\d+$/.test(value)) throw new FfnError("NOT_FOUND", `${what} invalide : "${value}"`);
  return value;
}

/** URLs des pages LiveFFN (exposées pour le débogage et les liens vers la source) */
export const liveffnUrls = {
  competitions: () => `${CGI}/liste_live.php`,
  finishedCompetitions: () => `${CGI}/liste_live.php?page=recemment_termine`,
  participants: (competitionId: string) =>
    `${CGI}/startlist.php?competition=${id(competitionId, "Compétition")}&langue=fra&go=detail&action=participant`,
  structures: (competitionId: string) =>
    `${CGI}/startlist.php?competition=${id(competitionId, "Compétition")}&langue=fra&go=detail&action=structure`,
  swimmerEntries: (competitionId: string, iuf: string) =>
    `${liveffnUrls.participants(competitionId)}&iuf=${id(iuf, "IUF")}`,
  programme: (competitionId: string) =>
    `${CGI}/programme.php?competition=${id(competitionId, "Compétition")}&langue=fra`,
  heats: (competitionId: string, ref: HeatsRef) =>
    `${liveffnUrls.programme(competitionId)}&cat_id=${id(ref.catId, "cat_id")}&epr_id=${id(ref.eprId, "epr_id")}&typ_id=${id(ref.typId, "typ_id")}&num_epreuve=${id(ref.numEpreuve, "num_epreuve")}`,
  resultsIndex: (competitionId: string) =>
    `${CGI}/resultats.php?competition=${id(competitionId, "Compétition")}&langue=fra&go=epreuve`,
  results: (competitionId: string, eventId: string) =>
    `${liveffnUrls.resultsIndex(competitionId)}&epreuve=${id(eventId, "Épreuve")}`,
};

export interface LiveFfnClient {
  /** Compétitions en cours et à venir */
  listCompetitions(): Promise<CompetitionSummary[]>;
  /** Compétitions récemment terminées (candidates à l'archivage) */
  listFinishedCompetitions(): Promise<CompetitionSummary[]>;
  getParticipants(competitionId: string): Promise<Participant[]>;
  getStructures(competitionId: string): Promise<Structure[]>;
  getProgramme(competitionId: string): Promise<ProgrammeSession[]>;
  getHeats(competitionId: string, ref: HeatsRef): Promise<HeatsPage>;
  /** `year` : année de la compétition, pour obtenir des dates complètes */
  getSwimmerEntries(
    competitionId: string,
    iuf: string,
    options?: { year?: number },
  ): Promise<SwimmerEntries>;
  getResultsIndex(competitionId: string): Promise<ResultsIndexEntry[]>;
  getResults(competitionId: string, eventId: string): Promise<ResultsPage>;
}

export interface LiveFfnClientOptions extends HttpClientOptions {
  /** Client HTTP partagé (sinon un client est créé avec les options fournies) */
  http?: HttpClient;
}

export function createLiveFfnClient(options: LiveFfnClientOptions = {}): LiveFfnClient {
  const { http: provided, ...httpOptions } = options;
  const http = provided ?? createHttpClient(httpOptions);

  // L'URL est construite dans la fonction asynchrone : un identifiant invalide devient une promesse rejetée.
  // Échec de requête ou de parseur : signalé à `onError`, puis levé.
  function get<T>(
    operation: keyof LiveFfnClient,
    buildUrl: () => string,
    parse: (html: string, url: string) => T,
  ): Promise<T> {
    return reportingErrors(
      options.onError,
      { source: "liveffn", operation },
      buildUrl,
      async (url) => parse(await http.getText(url), url),
    );
  }

  return {
    listCompetitions: () =>
      get("listCompetitions", () => liveffnUrls.competitions(), parseCompetitions),
    listFinishedCompetitions: () =>
      get("listFinishedCompetitions", () => liveffnUrls.finishedCompetitions(), parseCompetitions),
    getParticipants: (c) =>
      get("getParticipants", () => liveffnUrls.participants(c), parseParticipants),
    getStructures: (c) => get("getStructures", () => liveffnUrls.structures(c), parseStructures),
    getProgramme: (c) => get("getProgramme", () => liveffnUrls.programme(c), parseProgramme),
    getHeats: (c, ref) => get("getHeats", () => liveffnUrls.heats(c, ref), parseHeats),
    getSwimmerEntries: (c, iuf, opts = {}) =>
      get(
        "getSwimmerEntries",
        () => liveffnUrls.swimmerEntries(c, iuf),
        (html, url) => parseSwimmerEntries(html, opts, url),
      ),
    getResultsIndex: (c) =>
      get("getResultsIndex", () => liveffnUrls.resultsIndex(c), parseResultsIndex),
    getResults: (c, eventId) =>
      get(
        "getResults",
        () => liveffnUrls.results(c, eventId),
        (html, url) => parseResults(html, eventId, url),
      ),
  };
}
