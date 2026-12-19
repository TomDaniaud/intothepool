export { createFfnClient, type FfnClient } from "./client";
export { FfnError, type FfnErrorCode, isFfnError } from "./errors";
export { findRankingArea, RANKING_AREAS, type RankingArea, rankingArea } from "./extranat/areas";
export {
  createExtranatClient,
  type ExtranatClient,
  type ExtranatClientOptions,
  extranatUrls,
} from "./extranat/client";
export { parsePerformances, parseSwimmerSearch } from "./extranat/parsers";
export {
  parseQualificationColumn,
  parseQualificationGrid,
  parseQualificationGridList,
} from "./extranat/qualifications";
export {
  parseRanking,
  parseRankingField,
  RANKING_MAX_AGE,
  RANKING_MIN_AGE,
  rankingEventId,
} from "./extranat/rankings";
export {
  createHttpClient,
  DEFAULT_USER_AGENT,
  type FfnErrorEvent,
  type HttpClient,
  type HttpClientOptions,
  PLAFOND_MESSAGE,
  type RequestEvent,
} from "./http/client";
export { createDeduper } from "./http/dedupe";
export { createQueue, type QueueOptions } from "./http/queue";
export {
  createLiveFfnClient,
  type LiveFfnClient,
  type LiveFfnClientOptions,
  liveffnUrls,
} from "./liveffn/client";
export { parseCompetitions } from "./liveffn/competitions";
export { parseSwimmerEntries } from "./liveffn/entries";
export { parseHeats } from "./liveffn/heats";
export { parseParticipants, parseStructures } from "./liveffn/participants";
export { parseProgramme } from "./liveffn/programme";
export { parseResults, parseResultsIndex } from "./liveffn/results";
export { parseRaceLabel, parseTimeCs, splitDisplayName } from "./liveffn/text";
export * from "./models";
// Tours, qualifications, catégories, rapprochement : aussi disponibles sans dépendance serveur via "./pure"
export * from "./pure";
export { EXTRANAT_ORIGIN, LIVEFFN_ORIGIN } from "./sources";
