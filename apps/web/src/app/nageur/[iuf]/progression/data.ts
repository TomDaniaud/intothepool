import "server-only";
import {
  computeProgression,
  consumeRateLimit,
  type EventQualification,
  type getSwimmer,
  getSwimmerHistory,
  getSwimmerRaces,
  personalRecords,
  qualificationStatus,
  referenceGap,
  seasonStart,
  seasonTimes,
  todayInParis,
} from "@intothepool/core";
import { isFfnError } from "@intothepool/ffn";
import type { ProgressionEvent } from "@/components/progression-events";
import { getQualificationGrids } from "@/lib/qualification-grids";
import { getDb, getFfn } from "@/lib/server";

export type Swimmer = NonNullable<Awaited<ReturnType<typeof getSwimmer>>>;
type Computed = ReturnType<typeof computeProgression>[number];

/**
 * Données de la progression d'un nageur, partagées par la page Progression et l'analyse d'une
 * épreuve : historique Extranat (limité par compte), épreuves, records et qualifications.
 * En cas d'échec, le message à montrer.
 */
export async function loadProgression(iuf: string, swimmer: Swimmer, userId: string) {
  // Chaque consultation peut déclencher 2 requêtes Extranat : limite par compte
  const limit = await consumeRateLimit(getDb(), `user:${userId}`, [
    { name: "history-min", limit: 10, windowSeconds: 60 },
    { name: "history-day", limit: 150, windowSeconds: 86_400 },
  ]).catch(() => ({ allowed: true, retryAfterSeconds: 0 }));
  if (!limit.allowed)
    return {
      error: "Beaucoup de consultations d'affilée : réessayez dans une minute.",
      tone: "warning",
    } as const;

  let history: Awaited<ReturnType<typeof getSwimmerHistory>>;
  try {
    history = await getSwimmerHistory({ db: getDb(), extranat: getFfn().extranat }, iuf);
  } catch (error) {
    return {
      error:
        isFfnError(error) && error.code === "NOT_FOUND"
          ? "Aucun historique trouvé sur Extranat pour ce nageur."
          : "Extranat est momentanément indisponible. Réessayez dans quelques minutes.",
      tone: "warning",
    } as const;
  }

  const today = todayInParis();
  const since = seasonStart(today);
  const events = computeProgression(history.performances, today);
  if (events.length === 0)
    return { error: "Aucune performance individuelle enregistrée.", tone: undefined } as const;

  // Records : historique Extranat complété par les courses en base (plus récentes parfois)
  const [races, grids] = await Promise.all([
    getSwimmerRaces(getDb(), iuf).catch(() => []),
    getQualificationGrids().catch(() => []),
  ]);
  const records = personalRecords(races, history.performances);
  // Même calcul que la page Qualifications (temps de la saison face aux grilles nationales)
  const qualifications = qualificationStatus(
    grids,
    swimmer,
    seasonTimes(races, history.performances),
    since,
  );

  /** Épreuve prête pour la liste et le graphique */
  const toEvent = (e: Computed): ProgressionEvent => {
    const record = records.find(
      (r) => r.poolSize === e.poolSize && r.stroke === e.stroke && r.distance === e.distance,
    );
    return {
      distance: e.distance,
      stroke: e.stroke,
      poolSize: e.poolSize,
      count: e.count,
      record: record
        ? { timeCs: record.timeCs, date: record.date, place: record.place }
        : { timeCs: e.personalBest.timeCs, date: e.personalBest.date, place: null },
      yearImprovementCs: e.yearImprovementCs,
      points: e.points.map((p) => ({
        date: p.date,
        timeCs: p.timeCs,
        personalBest: p.personalBest,
        city: p.city,
      })),
      target: eventTarget(qualifications, e),
    };
  };

  return { history, since, events, qualifications, toEvent };
}

/**
 * Grille tracée sur le graphique d'une épreuve : la plus proche encore à valider, sinon la plus
 * exigeante déjà validée. Aucune si l'épreuve n'a pas de grille dans ce bassin.
 */
function eventTarget(
  list: EventQualification[],
  e: { distance: number; stroke: string; poolSize: "25" | "50" },
): ProgressionEvent["target"] {
  const same = list.filter(
    (q) => q.distance === e.distance && q.stroke === e.stroke && q.poolSize === e.poolSize,
  );
  const ahead = same
    .filter((q) => !q.qualified && (referenceGap(q)?.gapCs ?? 0) > 0)
    .sort((a, b) => b.targetCs - a.targetCs)[0];
  const done = same.filter((q) => q.qualified).sort((a, b) => a.targetCs - b.targetCs)[0];
  const q = ahead ?? done;
  return q ? { label: q.gridName, timeCs: q.targetCs } : null;
}

/** Segment d'adresse d'une épreuve dans l'analyse : bassin, nage, distance (« 25-DOS-200 ») */
export const eventSlug = (e: { poolSize: string; stroke: string; distance: number }) =>
  `${e.poolSize}-${e.stroke}-${e.distance}`;
