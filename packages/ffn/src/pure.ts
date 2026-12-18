/**
 * Point d'entrée sans dépendance serveur (ni cheerio ni réseau) : utilisable dans le navigateur.
 * Tours, qualifications, catégories d'âge, zones des classements et rapprochement couloir ↔ résultat.
 */
export { findRankingArea, RANKING_AREAS, type RankingArea, rankingArea } from "./extranat/areas";
export { type LaneIdentity, matchLaneToResult, type ResultIdentity } from "./liveffn/reconcile";
export {
  type AgeCategory,
  categoryIncludesAge,
  isRoundLabel,
  laterRounds,
  type PotentialRound,
  parseCategory,
  parseQualification,
  parseRound,
  potentialRounds,
  type QualificationTarget,
  type Round,
  type RoundEvent,
  type RoundKind,
  roundsForQualification,
  sameRaceSameDay,
} from "./liveffn/rounds";
export type { ClubRanking } from "./models";
