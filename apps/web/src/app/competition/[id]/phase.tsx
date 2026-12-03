import type { EventSummary } from "@intothepool/core";
import { StatusBadge } from "@/components/ui";

export type EventPhase = "live" | "done";

/**
 * État d'une épreuve d'après l'horaire : terminée dès que l'épreuve suivante du même jour a
 * commencé (ou compétition figée), en cours si elle a commencé ; rien avant son départ.
 */
export function eventPhase(
  event: EventSummary,
  events: EventSummary[],
  frozen: boolean,
): EventPhase | null {
  if (frozen) return "done";
  const now = Date.now();
  if (!event.startsAt || event.startsAt.getTime() > now) return null;
  const day = event.startsAt.toISOString().slice(0, 10);
  const next = events.find(
    (e) =>
      e.startsAt !== null &&
      e.startsAt.getTime() > (event.startsAt?.getTime() ?? 0) &&
      e.startsAt.toISOString().slice(0, 10) === day,
  );
  if (next?.startsAt) return next.startsAt.getTime() <= now ? "done" : "live";
  // Dernière épreuve du jour : en cours pendant une vingtaine de minutes après son départ
  return now - event.startsAt.getTime() < 20 * 60 * 1000 ? "live" : "done";
}

/**
 * « En cours » reste un badge plein (c'est maintenant) ; dans les listes (`quiet`), « Résultats »
 * reste un sigle mais seulement encadré, sinon toutes les lignes d'une journée finie crient en vert.
 */
export function PhaseBadge({ phase, quiet = false }: { phase: EventPhase; quiet?: boolean }) {
  if (phase === "live") return <StatusBadge tone="live">En cours</StatusBadge>;
  return quiet ? (
    <span className="inline-flex shrink-0 items-center border border-signal-done px-1 py-px text-[0.625rem] font-extrabold uppercase tracking-wider text-signal-done">
      Résultats
    </span>
  ) : (
    <StatusBadge tone="done">Résultats</StatusBadge>
  );
}
