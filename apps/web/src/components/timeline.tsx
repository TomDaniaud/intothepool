/**
 * Frise des courses d'un nageur sur toute la compétition (Design System : Timeline).
 * Journées en bandeaux, demi-journées en pointillés ; le trait passe sous les séparateurs.
 */
import type { ReactNode } from "react";
import { TimelineRow } from "@/components/timeline-row";
import type { LevelStyle } from "@/components/ui";
import { DAY_ASIDE, DayHeading } from "@/components/ui";
import { formatClock } from "@/lib/format";

export type TimelineState = "done" | "next" | "later";

/** Segments de trait autour du point, fournis à une ligne rendue ailleurs (tour potentiel) */
export interface RowLines {
  lineTop: string;
  lineBottom: string;
}

export interface TimelineItem {
  key: string;
  startsAt: Date | null;
  title: string;
  detail?: string;
  /** Résultat ou attente, aligné à droite, sans case */
  result?: { big: string; small?: string; tone?: "better" | "worse" | "neutral" };
  /** Ligne sous le titre (qualification…) */
  note?: ReactNode;
  /** Contenu dépliable sous la ligne (tours suivants, série) */
  body?: ReactNode;
  state: TimelineState;
  /** Ligne entièrement rendue ailleurs (ex. tour potentiel résolu dans le navigateur) */
  render?: (lines: RowLines) => ReactNode;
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

/** Clé d'une demi-journée (« Samedi 28 nov.|Après-midi ») pour retrouver l'heure d'ouverture */
export function sessionKey(d: Date): string {
  const { day, half } = slot(d);
  return `${day}|${half}`;
}

/** Heure d'ouverture de chaque demi-journée de la compétition (première épreuve), en « 16h30 » */
export function sessionStarts(dates: Array<Date | null>): Record<string, string> {
  const first = new Map<string, Date>();
  for (const d of dates) {
    if (!d) continue;
    const key = sessionKey(d);
    const known = first.get(key);
    if (!known || d < known) first.set(key, d);
  }
  return Object.fromEntries([...first].map(([k, d]) => [k, formatClock(d).replace(":", "h")]));
}

const INK = "bg-ink";

export function Timeline({
  items,
  level,
  now = new Date(),
  starts = {},
}: {
  items: TimelineItem[];
  level: LevelStyle;
  /** Heure de génération de la page (bille « Maintenant ») */
  now?: Date;
  /** Heures d'ouverture des demi-journées de la compétition (voir sessionStarts) */
  starts?: Record<string, string>;
}) {
  // Le trait reste encre sur tout le programme, à venir compris : l'avancement se lit aux billes
  // pleines, et seules les finales hypothétiques s'effacent (bille en pointillé, texte gris)
  const segment = (a: TimelineItem | undefined, b: TimelineItem | undefined) =>
    a && b ? INK : "bg-transparent";

  // Une journée par bloc repliable : seule celle d'aujourd'hui est ouverte (la première si la
  // compétition n'a pas commencé ou est finie)
  const groups: Array<{ day: string; half: string; rows: ReactNode[] }> = [];
  let rows: ReactNode[] = [];
  let previous: TimelineItem | undefined;
  items.forEach((item, index) => {
    const here = slot(item.startsAt);
    const before = previous ? slot(previous.startsAt) : null;
    if (!before || before.day !== here.day) {
      rows = [];
      groups.push({ day: here.day, half: here.half, rows });
    } else if (before.half !== here.half) {
      // Changement de demi-journée : un simple espace, le trait de la frise y passe en pointillé,
      // l'heure de reprise à droite comme l'ouverture
      rows.push(
        <div
          key={`half-${item.key}`}
          className="relative flex items-baseline justify-between gap-3 py-3 pr-4 pl-[102px]"
        >
          <span
            aria-hidden="true"
            className={`absolute inset-y-0 left-[79.5px] w-[5px] [mask-image:repeating-linear-gradient(to_bottom,#000_0_6px,transparent_6px_11px)] ${segment(previous, item)}`}
          />
          <span className={DAY_ASIDE}>Pause déjeuner</span>
          <span className={DAY_ASIDE}>
            {starts[`${here.day}|${here.half}`]
              ? `Reprise ${starts[`${here.day}|${here.half}`]}`
              : here.half}
          </span>
        </div>,
      );
    }
    // Bille de l'heure actuelle, entre la dernière course commencée et la suivante
    const nowMs = now.getTime();
    if (
      previous?.startsAt &&
      item.startsAt &&
      previous.startsAt.getTime() <= nowMs &&
      item.startsAt.getTime() > nowMs &&
      slot(previous.startsAt).day === here.day
    ) {
      rows.push(
        <div
          key={`now-${item.key}`}
          className="relative grid grid-cols-[56px_20px_minmax(0,1fr)] items-center gap-x-2.5 py-1 pr-4 pl-1.5"
        >
          <span className="text-right text-xs font-bold tabular-nums">{formatClock(now)}</span>
          <span className="relative flex h-6 items-center justify-center" aria-hidden="true">
            <span className={`absolute inset-y-[-4px] w-[5px] ${segment(previous, item)}`} />
            <span className="live-dot relative" />
          </span>
          <span className="eyebrow text-text-secondary">Maintenant</span>
        </div>,
      );
    }
    const next = items[index + 1];
    const lines: RowLines = {
      lineTop: previous ? segment(previous, item) : "bg-transparent",
      lineBottom: next ? segment(item, next) : "bg-transparent",
    };
    rows.push(
      item.render ? (
        <div key={item.key}>{item.render(lines)}</div>
      ) : (
        <TimelineRow
          key={item.key}
          time={item.startsAt ? formatClock(item.startsAt) : "–"}
          dot={item.state}
          level={level}
          {...lines}
          title={item.title}
          detail={item.detail}
          result={item.result}
          note={item.note}
          body={item.body}
        />
      ),
    );
    previous = item;
  });
  const todayLabel = slot(now).day;
  const openDay = groups.some((g) => g.day === todayLabel) ? todayLabel : groups[0]?.day;
  return (
    <div className="flex flex-col">
      {groups.map((g) => {
        const opening = starts[`${g.day}|${g.half}`];
        return (
          <details key={g.day} open={g.day === openDay} className="group/day">
            {/* Titre de journée, comme le programme ; le chevron dit qu'on peut la replier */}
            <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 px-4 pt-5 pb-2 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-1.5">
                <DayHeading day={g.day} />
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="shrink-0 text-text-muted transition-transform group-open/day:rotate-90"
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </span>
              <span className={DAY_ASIDE}>
                {opening ? `${g.half === "Matin" ? "Ouverture" : "Reprise"} ${opening}` : g.half}
              </span>
            </summary>
            <div className="flex flex-col">{g.rows}</div>
          </details>
        );
      })}
    </div>
  );
}

/** « dans 6 h 17 », « dans 23 min » */
export function waitLabel(at: Date, now: Date): string {
  const minutes = Math.max(0, Math.round((at.getTime() - now.getTime()) / 60000));
  if (minutes < 60) return `dans ${minutes} min`;
  const h = Math.floor(minutes / 60);
  if (h >= 24) return `dans ${Math.floor(h / 24)} j`;
  return `dans ${h} h ${String(minutes % 60).padStart(2, "0")}`;
}
