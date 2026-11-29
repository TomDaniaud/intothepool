/**
 * Une ligne de la frise : heure, point et trait, contenu. Sans état : utilisée par la frise
 * (serveur) et par les tours potentiels résolus dans le navigateur.
 */
import type { ReactNode } from "react";
import type { LevelStyle } from "@/components/ui";

export type DotState = "done" | "next" | "later" | "potential" | "out";

export function TimelineRow({
  time,
  dot,
  level,
  lineTop,
  lineBottom,
  title,
  detail,
  result,
  note,
  body,
}: {
  time: string;
  dot: DotState;
  level: LevelStyle;
  /** Classes de couleur des segments de trait au-dessus et au-dessous du point */
  lineTop: string;
  lineBottom: string;
  title: string;
  detail?: ReactNode;
  result?: { big: string; small?: string };
  note?: ReactNode;
  body?: ReactNode;
}) {
  const muted = dot === "later" || dot === "potential" || dot === "out";
  return (
    <div className="grid grid-cols-[56px_20px_minmax(0,1fr)] gap-x-2.5 pr-4 pl-1.5">
      <span
        className={`display-xs pt-3.5 text-right ${muted ? "text-text-disabled" : "text-ink"} ${dot === "out" ? "line-through" : ""}`}
      >
        {time}
      </span>
      <span className="flex flex-col items-center self-stretch" aria-hidden="true">
        <span className={`h-3 w-[5px] ${lineTop}`} />
        <span
          className={`size-[18px] shrink-0 rounded-full border-4 ${
            dot === "done"
              ? "border-ink bg-ink"
              : dot === "next"
                ? `${level.border} ${level.fill}`
                : dot === "potential"
                  ? "border-dashed border-line-strong bg-surface"
                  : "border-line-strong bg-surface"
          }`}
        />
        <span className={`w-[5px] flex-1 ${lineBottom}`} />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5 pt-[11px] pb-3.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span
              className={`display-xs uppercase ${muted ? "text-text-muted" : ""} ${dot === "out" ? "line-through decoration-2" : ""}`}
            >
              {title}
            </span>
            {detail ? <span className="text-[13px] text-text-muted">{detail}</span> : null}
          </div>
          {result ? (
            <div className="flex shrink-0 flex-col items-end">
              <span className="display-s">{result.big}</span>
              {result.small ? (
                <span className="text-xs font-semibold text-text-secondary">{result.small}</span>
              ) : null}
            </div>
          ) : null}
        </div>
        {note}
        {body}
      </div>
    </div>
  );
}
