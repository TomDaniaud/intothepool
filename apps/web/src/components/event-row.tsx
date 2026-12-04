"use client";

import { type ReactNode, useState } from "react";
import { EventView } from "@/components/event-view";
import { Sheet } from "@/components/sheet";

/** Une épreuve du programme ; un toucher l'ouvre en plein écran (toutes les séries) */
export function EventRow({
  time,
  title,
  subtitle,
  badge,
  muted,
  border = true,
  event,
}: {
  time: string;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  muted: boolean;
  /** Filet en bas (retiré avant un séparateur de demi-journée) */
  border?: boolean;
  event: {
    id: string;
    swum: boolean;
    heatsPublished: boolean;
    gender: string;
    isRelay: boolean;
    level: string;
  };
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`grid w-full grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 py-3 ${border ? "border-b border-line" : ""} pr-4 pl-1.5 text-left`}
      >
        {/* Style allégé : heure en chiffres condensés (donnée), épreuve en texte normal */}
        <span
          className={`text-right font-display text-[1.125rem] font-bold tabular-nums ${muted ? "text-text-secondary" : "text-ink"}`}
        >
          {time}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[1rem] font-medium leading-snug text-ink">{title}</span>
          <span className="truncate text-[0.8125rem] text-text-muted">{subtitle}</span>
        </span>
        {badge ?? <span />}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        subtitle={[subtitle, time].filter(Boolean).join(" · ")}
        aside={badge}
      >
        <EventView
          eventId={event.id}
          swum={event.swum}
          heatsPublished={event.heatsPublished}
          gender={event.gender}
          isRelay={event.isRelay}
          level={event.level}
        />
      </Sheet>
    </>
  );
}
