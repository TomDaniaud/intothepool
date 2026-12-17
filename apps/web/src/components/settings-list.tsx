/**
 * Listes de réglages en style allégé : un petit intitulé de groupe, puis des lignes en texte
 * normal (pas de capitales, pas de gras appuyé), séparées d'un filet. Base du style allégé
 * que l'app adoptera ailleurs après validation.
 */

import type { ReactNode } from "react";
import Link from "@/components/link";
import { Chevron, SectionTitle } from "@/components/ui";

export function SettingsGroup({
  label,
  aside,
  intro,
  children,
}: {
  label: string;
  aside?: ReactNode;
  /** Phrase d'explication entre le titre et les lignes */
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <SectionTitle aside={aside}>{label}</SectionTitle>
      {intro ? <p className="px-4 pb-3 text-[0.8125rem] text-text-secondary">{intro}</p> : null}
      <div className="flex flex-col border-b border-line bg-surface">{children}</div>
    </section>
  );
}

/** Intertitre discret à l'intérieur d'un groupe (ex. avant / pendant / après) */
export function SettingsSubtitle({ children }: { children: ReactNode }) {
  return <h3 className="eyebrow px-4 pt-3 pb-1 text-text-muted">{children}</h3>;
}

/** Bouton d'action à droite d'une ligne (Activer, Installer…) : encre quand il est actif */
export const actionClass = (strong = true) =>
  `min-h-11 shrink-0 content-center rounded-md px-4 text-sm font-semibold disabled:opacity-50 ${
    strong ? "bg-ink text-on-ink" : "bg-tile-soft text-ink"
  }`;

/** Interrupteur : encre quand il est actif */
export function Switch({
  on,
  label,
  disabled,
  onChange,
}: {
  on: boolean;
  label: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-8 w-14 shrink-0 rounded-md transition-colors disabled:opacity-60 ${
        on ? "bg-ink" : "bg-tile-strong"
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-1 size-6 rounded bg-surface transition-[left] ${on ? "left-7" : "left-1"}`}
      />
    </button>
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
        <span className={`text-base font-medium ${tone === "danger" ? "text-danger" : "text-ink"}`}>
          {label}
        </span>
        {detail ? <span className="text-xs text-text-muted">{detail}</span> : null}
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
