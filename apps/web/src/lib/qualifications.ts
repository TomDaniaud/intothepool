import "server-only";
import {
  consumeRateLimit,
  type EventQualification,
  getStoredHistory,
  getSwimmerHistory,
  getSwimmerRaces,
  qualificationStatus,
  qualificationWindowStart,
  seasonStart,
  seasonTimes,
  todayInParis,
} from "@intothepool/core";
import { cache } from "react";
import { SWIMMER_INTERNATIONAL_GRIDS } from "@/lib/international-grids";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb, getFfn } from "@/lib/server";

/**
 * Qualifications d'un nageur avec son historique Extranat (offre premium) : temps de la saison
 * face aux grilles, et record de chaque épreuve pour mesurer l'écart quand la saison n'a pas
 * encore de temps dans le bassin de la grille. L'historique est gardé en base une semaine ; la
 * relecture sur Extranat est limitée par compte (mêmes compteurs que la page Progression). Si
 * la limite est atteinte ou Extranat indisponible, l'historique déjà en base sert. Les grilles
 * internationales (critères de sélection FFN) sont rendues à part.
 */
export const loadQualifications = cache(async function loadQualifications(
  iuf: string,
  swimmer: { gender: string | null; birthYear: number | null },
  userId: string,
): Promise<{
  list: EventQualification[];
  international: EventQualification[];
  since: string;
  /** Début de la période où un temps qualifie aux championnats de France */
  validFrom: string;
}> {
  const db = getDb();
  const limit = await consumeRateLimit(db, `user:${userId}`, [
    { name: "history-min", limit: 10, windowSeconds: 60 },
    { name: "history-day", limit: 150, windowSeconds: 86_400 },
  ]).catch(() => ({ allowed: true, retryAfterSeconds: 0 }));
  const history = limit.allowed
    ? await getSwimmerHistory({ db, extranat: getFfn().extranat }, iuf)
        .then((h) => h.performances)
        .catch(() => getStoredHistory(db, iuf))
    : await getStoredHistory(db, iuf);
  const [races, grids] = await Promise.all([
    getSwimmerRaces(db, iuf).catch(() => []),
    getQualificationGrids(),
  ]);
  const since = seasonStart(todayInParis());
  const times = seasonTimes(races, history);
  const validFrom = qualificationWindowStart(since);
  return {
    // Championnats de France : les temps comptent depuis le 1er janvier (règlements FFN) ;
    // sélections internationales : depuis le début de saison, faute de règle commune
    list: qualificationStatus(grids, swimmer, times, since, validFrom),
    international: qualificationStatus(SWIMMER_INTERNATIONAL_GRIDS, swimmer, times, since),
    since,
    validFrom,
  };
});
