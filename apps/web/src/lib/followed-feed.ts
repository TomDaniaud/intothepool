import "server-only";
import {
  buildFeed,
  FEED_DAYS,
  type FeedCompetition,
  type FeedItem,
  getStoredHistory,
  getSwimmerRaces,
  parisDateTime,
  qualificationStatus,
  qualifyingSwims,
  readSwimmerEntries,
  recentHighlights,
  seasonStart,
  seasonTimes,
  shiftDay,
} from "@intothepool/core";
import { unstable_cache } from "next/cache";
import { shortRaceLabel } from "@/lib/format";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb, getFfn } from "@/lib/server";

/**
 * Engagements d'un nageur à une compétition à venir, lus sur LiveFFN au plus une fois par heure
 * (fiche gardée en base) : partagés par tous les comptes qui le suivent.
 */
const upcomingEntries = (competitionId: string, iuf: string, startDate: string) =>
  unstable_cache(
    async () => {
      try {
        const { entries } = await readSwimmerEntries(
          getDb(),
          getFfn().liveffn,
          competitionId,
          iuf,
          {
            year: Number(startDate.slice(0, 4)),
            maxAgeMs: 3600_000,
          },
        );
        return entries.flatMap((e) => {
          const at = parisDateTime(e.date, e.time);
          if (!at) return [];
          const race = e.race
            ? `${e.race.relayLegs ? "Relais " : ""}${shortRaceLabel(e.race)}`
            : e.label;
          return [{ iuf, race, at: at.getTime() }];
        });
      } catch {
        return [];
      }
    },
    ["feed-upcoming-entries-1", competitionId, iuf],
    { revalidate: 3600 },
  )();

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
    const feed = buildFeed(entries, today);
    // Rendez-vous : courses engagées et la première, lues pour la seule compétition annoncée
    const upcoming = feed[0]?.kind === "upcoming" ? feed[0] : null;
    if (upcoming) {
      const c = upcoming.competition;
      const races = (
        await Promise.all(upcoming.swimmers.map((s) => upcomingEntries(c.id, s.iuf, c.startDate)))
      )
        .flat()
        .sort((a, b) => a.at - b.at);
      const first = races[0];
      upcoming.entries = {
        count: races.length,
        first: first ? { iuf: first.iuf, race: first.race, startsAt: new Date(first.at) } : null,
      };
    }
    return feed;
  } catch (error) {
    console.error("Fil de Mes nageurs indisponible", error);
    return [];
  }
}
