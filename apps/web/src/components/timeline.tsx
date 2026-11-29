/**
 * Frise des courses d'un nageur sur toute la compétition (Design System : Timeline).
 * Journées en bandeaux, demi-journées en pointillés ; le trait passe sous les séparateurs.
 */
import type { ReactNode } from "react";
import type { LevelStyle } from "@/components/ui";
import { formatClock } from "@/lib/format";

export type TimelineState = "done" | "next" | "later";

export interface TimelineItem {
  key: string;
  startsAt: Date | null;
  title: string;
  detail?: string;
  /** Résultat ou attente, aligné à droite, sans case */
  result?: { big: string; small?: string };
  /** Ligne sous le titre (qualification…) */
  note?: ReactNode;
  /** Contenu dépliable sous la ligne (tours suivants, série) */
  body?: ReactNode;
  state: TimelineState;
}

const dayLabel = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});
const hourOf = new Intl.DateTimeFormat("fr-FR", {
  hour: "numeric",
  hour12: false,
  timeZone: "Europe/Paris",
});

function slot(d: Date | null) {
  if (!d) return { day: "Horaire à venir", half: "" };
  const day = dayLabel.format(d);
  return {
    day: day.charAt(0).toUpperCase() + day.slice(1),
    half: Number.parseInt(hourOf.format(d), 10) < 13 ? "Matin" : "Après-midi",
  };
}

const INK = "bg-ink";
const GREY = "bg-line-strong";

export function Timeline({ items, level }: { items: TimelineItem[]; level: LevelStyle }) {
  const segment = (a: TimelineItem | undefined, b: TimelineItem | undefined) =>
    a && b && a.state === "done" && b.state !== "later" ? INK : GREY;

  const rows: ReactNode[] = [];
  let previous: TimelineItem | undefined;
  items.forEach((item, index) => {
    const here = slot(item.startsAt);
    const before = previous ? slot(previous.startsAt) : null;
    if (!before || before.day !== here.day) {
      // Bandeau de journée : le trait de la frise le traverse, le libellé démarre à sa droite
      rows.push(
        <div
          key={`day-${item.key}`}
          className="relative flex items-baseline justify-between gap-3 bg-tile-soft pt-2.5 pr-4 pb-2 pl-[102px]"
        >
          {previous && (
            <span
              aria-hidden="true"
              className={`absolute inset-y-0 left-[81px] w-[3px] ${segment(previous, item)}`}
            />
          )}
          <span className="label-band">{here.day}</span>
          <span className="text-xs font-bold text-text-secondary">{here.half}</span>
        </div>,
      );
    } else if (before.half !== here.half) {
      rows.push(
        <div key={`half-${item.key}`} className="relative flex items-center gap-2.5 px-4 py-3">
          <span
            aria-hidden="true"
            className={`absolute inset-y-0 left-[81px] w-[3px] ${segment(previous, item)}`}
          />
          <span className="relative flex-1 border-t-4 border-dashed border-text-disabled" />
          <span className="relative font-display text-[15px] font-extrabold uppercase tracking-wider text-text-secondary">
            {here.half}
          </span>
          <span className="relative flex-1 border-t-4 border-dashed border-text-disabled" />
        </div>,
      );
    }
    const next = items[index + 1];
    const muted = item.state === "later";
    rows.push(
      <div
        key={item.key}
        className="grid grid-cols-[56px_20px_minmax(0,1fr)] gap-x-2.5 pr-4 pl-1.5"
      >
        <span
          className={`display-xs pt-3.5 text-right ${muted ? "text-text-disabled" : "text-ink"}`}
        >
          {item.startsAt ? formatClock(item.startsAt) : "–"}
        </span>
        <span className="flex flex-col items-center self-stretch" aria-hidden="true">
          <span
            className={`h-3 w-[3px] ${previous ? segment(previous, item) : "bg-transparent"}`}
          />
          <span
            className={`size-3.5 rounded-full border-[3px] ${
              item.state === "done"
                ? "border-ink bg-ink"
                : item.state === "next"
                  ? `${level.border} ${level.fill}`
                  : "border-line-strong bg-surface"
            }`}
          />
          <span className={`w-[3px] flex-1 ${next ? segment(item, next) : "bg-transparent"}`} />
        </span>
        <div className="flex min-w-0 flex-col gap-1.5 pt-[11px] pb-3.5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className={`display-xs uppercase ${muted ? "text-text-muted" : ""}`}>
                {item.title}
              </span>
              {item.detail ? (
                <span className="text-[13px] text-text-muted">{item.detail}</span>
              ) : null}
            </div>
            {item.result ? (
              <div className="flex shrink-0 flex-col items-end">
                <span className="display-s">{item.result.big}</span>
                {item.result.small ? (
                  <span className="text-xs font-semibold text-text-secondary">
                    {item.result.small}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
          {item.note}
          {item.body}
        </div>
      </div>,
    );
    previous = item;
  });
  return <div className="flex flex-col">{rows}</div>;
}

/** « dans 6 h 17 », « dans 23 min » */
export function waitLabel(at: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((at.getTime() - now.getTime()) / 60000));
  if (minutes < 60) return `dans ${minutes} min`;
  const h = Math.floor(minutes / 60);
  if (h >= 24) return `dans ${Math.floor(h / 24)} j`;
  return `dans ${h} h ${String(minutes % 60).padStart(2, "0")}`;
}
