import Link from "next/link";
import type { ReactNode } from "react";
import { Chevron } from "@/components/ui";

/** Une épreuve du programme d'une compétition, vers sa page (toutes les séries) */
export function EventRow({
  href,
  time,
  title,
  subtitle,
  badge,
  muted,
}: {
  href: string;
  time: string;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  muted: boolean;
}) {
  return (
    <Link
      href={href}
      className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-3 pr-4 pl-1.5"
    >
      <span className={`display-xs text-right ${muted ? "text-text-secondary" : "text-ink"}`}>
        {time}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="display-xs uppercase">{title}</span>
        <span className="truncate text-[13px] text-text-muted">{subtitle}</span>
      </span>
      <span className="flex items-center gap-1.5">
        {badge}
        <Chevron />
      </span>
    </Link>
  );
}
