import "server-only";
import {
  canAccess,
  consumeRateLimit,
  getAccount,
  getSwimmer,
  getSwimmerHistory,
  getSwimmerRaces,
  HistoryLimitError,
  hasSwimmerRecord,
  listFollowedSwimmers,
  type RateLimitRule,
  type StoredPerformance,
  type SwimmerHistory,
  seasonStart,
  todayInParis,
} from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import { eventKey, type Race } from "@intothepool/studio";
import { type CurrentUser, getViewer } from "@/lib/auth/server";
import { swimmerGrids } from "@/lib/event-targets";
import { displayName, gridShortName, titleCase } from "@/lib/format";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb, getFfn } from "@/lib/server";
import type { StudioData, StudioGrid, StudioSwimmer } from "./types";

type Access =
  | { state: "ok"; user: CurrentUser }
  | { state: "anonymous" | "locked"; user: CurrentUser | null };

/** Le studio est réservé aux comptes premium, pages et API comprises */
export async function studioAccess(): Promise<Access> {
  const { user, viewer } = await getViewer();
  if (!user) return { state: "anonymous", user: null };
  if (!canAccess("premium", viewer)) return { state: "locked", user };
  return { state: "ok", user };
}

/**
 * Lectures d'Extranat par compte, communes aux pages qui ouvrent un historique (progression,
 * studio). Un historique déjà en base ne compte pas.
 */
export const HISTORY_LIMITS: RateLimitRule[] = [
  { name: "history-min", limit: 20, windowSeconds: 60 },
  { name: "history-day", limit: 300, windowSeconds: 86_400 },
];

export async function allowRead(userId: string, rules: RateLimitRule[]): Promise<boolean> {
  return consumeRateLimit(getDb(), `user:${userId}`, rules).then(
    (r) => r.allowed,
    () => true,
  );
}

export function toRace(p: StoredPerformance): Race {
  return {
    distance: p.distance,
    stroke: p.stroke,
    pool: Number(p.poolSize) as 25 | 50,
    timeCs: p.timeCs,
    date: p.performedOn,
    points: p.points,
    level: p.level,
    city: p.city && titleCase(p.city),
    club: p.clubName && titleCase(p.clubName),
    splits: p.splits ?? [],
  };
}

type Swimmer = NonNullable<Awaited<ReturnType<typeof getSwimmer>>>;

export const toStudioSwimmer = (
  s: Pick<Swimmer, "iuf" | "lastName" | "firstName" | "birthYear" | "gender">,
  clubName: string | null,
): StudioSwimmer => ({
  iuf: s.iuf,
  name: displayName(s.lastName, s.firstName),
  birthYear: s.birthYear,
  gender: s.gender === "X" ? null : s.gender,
  clubName: clubName && titleCase(clubName),
});

/**
 * Nageur et historique, ou le message à montrer. Un nageur de classement que le site n'a jamais vu
 * reçoit sa fiche en lisant son historique ; un nageur retiré à sa demande reste introuvable.
 */
export async function openSwimmer(
  iuf: string,
  userId: string,
  /** Client à utiliser : celui du studio pour les lectures en nombre (nageurs suivis) */
  ffn = getFfn(),
): Promise<{ swimmer: Swimmer; history: SwimmerHistory } | { error: string; busy?: boolean }> {
  const unknown = { error: "Aucun historique FFN trouvé pour ce nageur." };
  if (!(await getSwimmer(getDb(), iuf)) && (await hasSwimmerRecord(getDb(), iuf))) return unknown;
  try {
    const history = await getSwimmerHistory({ db: getDb(), extranat: ffn.extranat }, iuf, {
      withSplits: true,
      allowRead: () => allowRead(userId, HISTORY_LIMITS),
    });
    // Relu après l'historique, qui complète l'identité (année, genre)
    const swimmer = await getSwimmer(getDb(), iuf);
    return swimmer ? { swimmer, history } : unknown;
  } catch (error) {
    if (error instanceof HistoryLimitError || (isFfnError(error) && error.code === "BLOCKED"))
      return {
        error: "Beaucoup de consultations d'affilée : réessayez dans une minute.",
        busy: true,
      };
    return isFfnError(error) && error.code === "NOT_FOUND"
      ? unknown
      : { error: "Extranat est momentanément indisponible. Réessayez dans quelques minutes." };
  }
}

export async function listFollowed(userId: string): Promise<StudioSwimmer[]> {
  const rows = await listFollowedSwimmers(getDb(), userId, todayInParis()).catch(() => []);
  return rows.map((r) => toStudioSwimmer(r, r.clubName));
}

/** Nageur ouvert par défaut : la fiche du compte, sinon le premier suivi */
export async function defaultSwimmer(userId: string): Promise<string | null> {
  const account = await getAccount(getDb(), userId).catch(() => null);
  return account?.swimmerIuf ?? (await listFollowed(userId))[0]?.iuf ?? null;
}

/** Temps de qualification ouverts à un nageur cette saison */
export async function studioGrids(
  swimmer: Swimmer,
  history: SwimmerHistory,
  today: string,
): Promise<StudioGrid[]> {
  const { iuf } = swimmer;
  const [live, grids] = await Promise.all([
    getSwimmerRaces(getDb(), iuf).catch(() => []),
    getQualificationGrids(),
  ]);
  return swimmerGrids(iuf, swimmer, grids, live, history.performances, seasonStart(today)).map(
    (g) => ({
      key: eventKey({
        distance: g.distance,
        stroke: g.stroke,
        pool: Number(g.poolSize) as 25 | 50,
      }),
      label: gridShortName(g.gridName),
      timeCs: g.targetCs,
      href: g.href,
    }),
  );
}

export async function loadStudio(
  iuf: string,
  userId: string,
): Promise<{ data: StudioData } | { error: string }> {
  const opened = await openSwimmer(iuf, userId);
  if ("error" in opened) return opened;
  const { swimmer, history } = opened;
  if (history.performances.length === 0)
    return { error: "Aucune performance individuelle enregistrée." };
  const today = todayInParis();
  const [grids, followed] = await Promise.all([
    studioGrids(swimmer, history, today),
    listFollowed(userId),
  ]);
  return {
    data: {
      swimmer: toStudioSwimmer(swimmer, swimmer.club?.name ?? null),
      clubId: swimmer.club && /^\d+$/.test(swimmer.club.id) ? swimmer.club.id : null,
      races: history.performances.map(toRace),
      grids,
      followed,
      syncedAt: history.syncedAt.toISOString(),
      today,
    },
  };
}
