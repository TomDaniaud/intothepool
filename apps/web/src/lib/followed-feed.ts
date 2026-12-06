import "server-only";
import {
  buildFeed,
  FEED_DAYS,
  type FeedCompetition,
  type FeedItem,
  getStoredHistory,
  getSwimmerRaces,
  qualificationStatus,
  qualifyingSwims,
  recentHighlights,
  seasonStart,
  seasonTimes,
  shiftDay,
} from "@intothepool/core";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb } from "@/lib/server";

interface Followed {
  iuf: string;
  firstName: string;
  lastName: string;
  gender: string | null;
  birthYear: number | null;
  nextCompetition: FeedCompetition | null;
}

/**
 * Fil d'actualité des nageurs suivis : courses et historique de chacun (en base, sans lecture
 * Extranat), qualifications jugées sur les grilles nationales en cache. Vide en cas d'erreur :
 * la liste de Mes nageurs s'affiche sans le carrousel.
 */
export async function loadFollowedFeed(followed: Followed[], today: string): Promise<FeedItem[]> {
  if (followed.length === 0) return [];
  try {
    const db = getDb();
    const since = shiftDay(today, -FEED_DAYS);
    const season = seasonStart(today);
    const grids = await getQualificationGrids();
    const entries = await Promise.all(
      followed.map(async (s) => {
        const [races, history] = await Promise.all([
          getSwimmerRaces(db, s.iuf),
          getStoredHistory(db, s.iuf),
        ]);
        const qualifying = qualifyingSwims(
          qualificationStatus(grids, s, seasonTimes(races, history), season),
        );
        return {
          swimmer: { iuf: s.iuf, firstName: s.firstName, lastName: s.lastName, gender: s.gender },
          nextCompetition: s.nextCompetition,
          highlights: recentHighlights(races, history, since, qualifying),
        };
      }),
    );
    return buildFeed(entries, today);
  } catch (error) {
    console.error("Fil de Mes nageurs indisponible", error);
    return [];
  }
}
