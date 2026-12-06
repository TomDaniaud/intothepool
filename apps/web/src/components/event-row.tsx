"use client";

import { type ReactNode, useState } from "react";
import { EventView } from "@/components/event-view";
import { Sheet } from "@/components/sheet";
import { CLOCK, THICK_RULE } from "@/components/ui";

/** Une épreuve du programme ; un toucher l'ouvre en plein écran (toutes les séries) */
export function EventRow({
  time,
  title,
  subtitle,
  badge,
  muted,
  thick = false,
  event,
}: {
  time: string;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  muted: boolean;
  /** Filet épais en bas : fin d'une demi-journée */
  thick?: boolean;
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
        className={`grid w-full grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-3 py-3 pr-4 pl-4 text-left ${
          thick ? THICK_RULE : "border-b border-line"
        }`}
      >
        {/* Heure en chiffres tabulaires, épreuve en texte normal */}
        <span className={`${CLOCK} ${muted ? "text-text-secondary" : "text-ink"}`}>{time}</span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span
            className={`text-[1rem] font-medium leading-snug ${muted ? "text-text-secondary" : "text-ink"}`}
          >
            {title}
          </span>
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
          isRelay={event.isRelay}
          level={event.level}
        />
      </Sheet>
    </>
  );
}
