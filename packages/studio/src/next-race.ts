/** Que viser à la prochaine course : l'écart habituel du nageur à son meilleur de l'année */
import { eventKey, fastest, type Race, shiftYears } from "./race";

/**
 * Bornes de la fourchette. Réglées sur 1 567 courses passées de 13 nageurs (décembre 2026) : 51 %
 * tombaient dedans, et la chance de battre son meilleur de l'année était juste à 2 points près.
 */
const LOW = 0.2;
const HIGH = 0.8;
/** Courses passées retenues : deux ans, au-delà le niveau a trop changé */
const YEARS = 2;
const MIN_RACES = 5;

export interface NextRace {
  /** Meilleur temps des 12 derniers mois, d'où part l'estimation */
  referenceCs: number;
  /** Une course sur deux environ tombe dans cette fourchette */
  fastCs: number;
  slowCs: number;
  /** Part des courses qui ont battu le meilleur des 12 mois d'avant, en % */
  beatPercent: number;
  races: number;
  /** Estimé sur toutes les épreuves : trop peu de courses dans celle-ci */
  allEvents: boolean;
}

/** Écart de chaque course au meilleur temps des 12 mois qui la précèdent, même épreuve */
function gaps(races: Race[], since: string): number[] {
  return races
    .filter((r) => r.date > since)
    .flatMap((race) => {
      const from = shiftYears(race.date, -1);
      const key = eventKey(race);
      const before = fastest(
        races.filter((r) => r.date < race.date && r.date >= from && eventKey(r) === key),
      );
      return before ? [race.timeCs / before.timeCs - 1] : [];
    });
}

const quantile = (sorted: number[], q: number) => {
  const at = (sorted.length - 1) * q;
  const low = sorted[Math.floor(at)] as number;
  return low + ((sorted[Math.ceil(at)] as number) - low) * (at % 1);
};

/** Fourchette de la prochaine course dans une épreuve ; null sans course cette année */
export function nextRace(races: Race[], event: string, today: string): NextRace | null {
  const list = races.filter((r) => eventKey(r) === event);
  const reference = fastest(list.filter((r) => r.date > shiftYears(today, -1)));
  if (!reference) return null;
  const since = shiftYears(today, -YEARS);
  const own = gaps(list, since);
  const allEvents = own.length < MIN_RACES;
  const used = (allEvents ? gaps(races, since) : own).sort((a, b) => a - b);
  if (used.length < MIN_RACES) return null;
  const at = (q: number) => Math.round(reference.timeCs * (1 + quantile(used, q)));
  return {
    referenceCs: reference.timeCs,
    fastCs: at(LOW),
    slowCs: at(HIGH),
    beatPercent: (used.filter((g) => g < 0).length / used.length) * 100,
    races: used.length,
    allEvents,
  };
}
