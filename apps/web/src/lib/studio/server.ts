import "server-only";
import {
  canAccess,
  consumeRateLimit,
  getAccount,
  getSwimmer,
  getSwimmerHistory,
  getSwimmerRaces,
  hasSwimmerRecord,
  listFollowedSwimmers,
  type RateLimitRule,
  type StoredPerformance,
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
import type { StudioData, StudioSwimmer } from "./types";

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

/** Limite par compte, commune aux pages qui lisent un historique (progression, studio) */
const HISTORY_LIMITS: RateLimitRule[] = [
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

/** Historique d'un nageur pour le studio, ou le message à montrer */
export async function loadHistory(iuf: string, userId: string) {
  if (!(await allowRead(userId, HISTORY_LIMITS)))
    return { error: "Beaucoup de consultations d'affilée : réessayez dans une minute." } as const;
  try {
    const history = await getSwimmerHistory({ db: getDb(), extranat: getFfn().extranat }, iuf, {
      withSplits: true,
    });
    return { history } as const;
  } catch (error) {
    return {
      error:
        isFfnError(error) && error.code === "NOT_FOUND"
          ? "Aucun historique trouvé sur Extranat pour ce nageur."
          : "Extranat est momentanément indisponible. Réessayez dans quelques minutes.",
    } as const;
  }
}

/**
 * Nageur du site, ou nageur d'un classement que le site n'a jamais vu : sa fiche naît alors de son
 * historique. null s'il est inconnu de la FFN ou retiré à sa demande.
 */
export async function findSwimmer(iuf: string, userId: string): Promise<Swimmer | null> {
  const known = await getSwimmer(getDb(), iuf);
  if (known || (await hasSwimmerRecord(getDb(), iuf))) return known;
  await loadHistory(iuf, userId);
  return getSwimmer(getDb(), iuf);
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

export async function loadStudio(
  swimmer: Swimmer,
  userId: string,
): Promise<{ data: StudioData } | { error: string }> {
  const { iuf } = swimmer;
  const result = await loadHistory(iuf, userId);
  if ("error" in result) return { error: result.error as string };
  const { history } = result;
  if (history.performances.length === 0)
    return { error: "Aucune performance individuelle enregistrée." };
  const today = todayInParis();
  // L'historique vient de compléter l'identité (année, genre) d'un nageur connu par LiveFFN seul
  const [current, live, grids, followed] = await Promise.all([
    getSwimmer(getDb(), iuf),
    getSwimmerRaces(getDb(), iuf).catch(() => []),
    getQualificationGrids(),
    listFollowed(userId),
  ]);
  const identity = current ?? swimmer;
  return {
    data: {
      swimmer: toStudioSwimmer(identity, identity.club?.name ?? null),
      races: history.performances.map(toRace),
      grids: swimmerGrids(iuf, identity, grids, live, history.performances, seasonStart(today)).map(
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
      ),
      followed,
      syncedAt: history.syncedAt.toISOString(),
      today,
    },
  };
}
