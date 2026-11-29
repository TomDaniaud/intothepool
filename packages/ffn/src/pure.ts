/**
 * Point d'entrée sans dépendance serveur (ni cheerio ni réseau) : utilisable dans le navigateur.
 * Tours, qualifications, catégories d'âge et rapprochement couloir ↔ résultat.
 */
export { type LaneIdentity, matchLaneToResult, type ResultIdentity } from "./liveffn/reconcile";
export {
  type AgeCategory,
  categoryIncludesAge,
  isRoundLabel,
  laterRounds,
  parseCategory,
  parseQualification,
  parseRound,
  type PotentialRound,
  potentialRounds,
  type QualificationTarget,
  type Round,
  type RoundEvent,
  type RoundKind,
  roundsForQualification,
  sameRaceSameDay,
} from "./liveffn/rounds";
