/**
 * Listes de réglages en style allégé : un petit intitulé de groupe, puis des lignes en texte
 * normal (pas de capitales, pas de gras appuyé), séparées d'un filet. Base du style allégé
 * que l'app adoptera ailleurs après validation.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Chevron } from "@/components/ui";

export function SettingsGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      {/* Bandeau de section du Design System (comme les journées de la frise) */}
      <h2 className="bg-tile-soft px-4 pt-2.5 pb-2">
        <span className="label-band">{label}</span>
      </h2>
      <div className="flex flex-col border-b border-line bg-surface">{children}</div>
    </section>
  );
}

export const rowClass =
  "flex min-h-13 w-full items-center justify-between gap-3 px-4 py-3 text-left [&+&]:border-t [&+&]:border-line";

/** Contenu d'une ligne : libellé, précision facultative, valeur à droite */
export function RowContent({
  label,
  detail,
  value,
  tone,
  chevron = true,
}: {
  label: ReactNode;
  detail?: ReactNode;
  value?: ReactNode;
  tone?: "danger";
  chevron?: boolean;
}) {
  return (
    <>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          className={`text-[1rem] font-medium ${tone === "danger" ? "text-danger" : "text-ink"}`}
        >
          {label}
        </span>
        {detail ? <span className="text-[0.8125rem] text-text-muted">{detail}</span> : null}
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-[0.875rem] text-text-secondary">
        {value}
        {chevron ? <Chevron /> : null}
      </span>
    </>
  );
}

export function SettingsLink({
  href,
  ...content
}: { href: string } & Parameters<typeof RowContent>[0]) {
  return (
    <Link href={href} className={rowClass}>
      <RowContent {...content} />
    </Link>
  );
}
