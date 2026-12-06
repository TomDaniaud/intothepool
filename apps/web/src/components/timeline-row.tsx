/**
 * Une ligne de la frise : heure, point et trait, contenu. Sans état : utilisée par la frise
 * (serveur) et par les tours potentiels résolus dans le navigateur.
 */
import type { ReactNode } from "react";
import type { LevelStyle } from "@/components/ui";
import { CLOCK, RACE_TITLE, RESULT_TIME } from "@/components/ui";

export type DotState = "done" | "next" | "later" | "potential" | "out";
export type ResultTone = "better" | "worse" | "neutral";

/** Temps souligné d'un trait épais : vert plus rapide que l'engagement, rouge plus lent */
export function ResultTime({
  text,
  tone,
  size = "display-m",
}: {
  text: string;
  tone: ResultTone;
  size?: string;
}) {
  const color =
    tone === "better"
      ? "var(--color-better)"
      : tone === "worse"
        ? "var(--color-worse)"
        : "var(--color-tile-strong)";
  return (
    <span
      className={`${size} px-1`}
      style={{ backgroundImage: `linear-gradient(transparent 52%, ${color} 52%)` }}
    >
      {text}
    </span>
  );
}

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
  result?: { big: string; small?: string; tone?: ResultTone };
  note?: ReactNode;
  body?: ReactNode;
}) {
  // Seules les finales hypothétiques et les courses perdues s'effacent ; le programme à venir reste lisible
  const muted = dot === "potential" || dot === "out";
  return (
    <div className="grid grid-cols-[56px_20px_minmax(0,1fr)] gap-x-2.5 pr-4 pl-1.5">
      <span
        className={`${CLOCK} pt-3 text-right ${muted ? "text-text-muted" : "text-ink"} ${dot === "out" ? "line-through" : ""}`}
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
                  ? "border-dashed border-ink bg-surface"
                  : dot === "out"
                    ? "border-line-strong bg-surface"
                    : "border-ink bg-surface"
          }`}
        />
        <span className={`w-[5px] flex-1 ${lineBottom}`} />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5 pt-[11px] pb-3.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span
              className={`${RACE_TITLE} ${muted ? "text-text-muted" : ""} ${dot === "out" ? "line-through decoration-2" : ""}`}
            >
              {title}
            </span>
            {detail ? <span className="text-xs text-text-muted">{detail}</span> : null}
          </div>
          {result ? (
            <div className="flex shrink-0 flex-col items-end">
              {result.tone ? (
                <ResultTime text={result.big} tone={result.tone} size={RESULT_TIME} />
              ) : (
                <span className={RESULT_TIME}>{result.big}</span>
              )}
              {result.small ? (
                <span className="text-xs text-text-secondary">{result.small}</span>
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
