import "server-only";
import {
  computeMoments,
  countFollowers,
  getStoredHistory,
  getSwimmer,
  getSwimmerCompetitions,
  getSwimmerRaces,
  qualificationStatus,
  qualifyingSwims,
  seasonStart,
  seasonTimes,
  todayInParis,
} from "@intothepool/core";
import { notFound } from "next/navigation";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb } from "@/lib/server";

export type SwimmerCompetition = Awaited<ReturnType<typeof getSwimmerCompetitions>>[number];

/**
 * Données communes aux pages d'un nageur (fiche, compétitions, moments) : la base, plus les
 * grilles de qualification nationales (en cache un jour). 404 pour un IUF invalide ou une fiche
 * retirée.
 */
export async function loadSwimmer(iuf: string) {
  if (!/^-?\d+$/.test(iuf)) notFound();
  const db = getDb();
  const swimmer = await getSwimmer(db, iuf);
  if (!swimmer) notFound();
  const today = todayInParis();
  const [competitions, races, history, followers, grids] = await Promise.all([
    getSwimmerCompetitions(db, iuf),
    getSwimmerRaces(db, iuf),
    getStoredHistory(db, iuf),
    countFollowers(db, iuf).catch(() => 0),
    getQualificationGrids(),
  ]);
  const since = seasonStart(today);
  const isLive = (c: SwimmerCompetition) =>
    c.status !== "frozen" && c.startDate <= today && (c.endDate ?? c.startDate) >= today;
  const live = competitions.find(isLive) ?? null;
  const upcoming = competitions
    .filter((c) => c !== live && (c.endDate ?? c.startDate) >= today && c.status !== "frozen")
    .reverse();
  const past = competitions.filter((c) => c !== live && !upcoming.includes(c));
  // Qualifications aux championnats : temps de la saison face aux grilles nationales
  const qualifications = qualificationStatus(grids, swimmer, seasonTimes(races, history), since);
  return {
    swimmer,
    followers,
    live,
    upcoming,
    past,
    since,
    qualifications,
    moments: computeMoments(races, history, since, qualifyingSwims(qualifications)),
  };
}

/** « 2026-09-01 » → « 2026-2027 » */
export function season(since: string) {
  const y = Number(since.slice(0, 4));
  return `${y}-${y + 1}`;
}
