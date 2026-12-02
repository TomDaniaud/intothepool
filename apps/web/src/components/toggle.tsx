import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Bascule à deux options (A ⇄ B) : deux cases jointives, la case choisie en encre, l'autre
 * en tuile douce, et une double flèche bleue dans un rond blanc posée à cheval sur la jointure.
 * Le rond laisse passer les touchers vers les cases et s'atténue quand une option est fermée.
 * Réservée aux choix entre exactement deux options : à trois et plus, des cases sans flèche.
 */

/** Rond blanc à double flèche, centré sur la jointure des deux cases */
function SwapMark({ dim }: { dim: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-1/2 left-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-surface text-level-reg ring-2 ring-surface ${
        dim ? "opacity-40" : ""
      }`}
    >
      <svg
        width="11"
        height="11"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
      </svg>
    </span>
  );
}

/** Classes d'une case : le texte s'écarte du rond posé sur la jointure */
const tileClass = (active: boolean, side: 0 | 1, size: "sm" | "xs") =>
  `flex min-h-11 items-center justify-center text-center ${
    size === "sm" ? "text-sm" : "text-[0.8125rem]"
  } ${side === 0 ? "pr-3.5 pl-1" : "pr-1 pl-3.5"} ${
    active ? "bg-ink font-extrabold text-on-ink" : "bg-tile-soft font-semibold text-text-secondary"
  }`;

function Frame({ label, dim, children }: { label?: string; dim: boolean; children: ReactNode }) {
  return (
    <fieldset
      aria-label={label}
      className="relative m-0 grid min-w-0 grid-cols-2 gap-0.5 border-0 p-0"
    >
      {children}
      <SwapMark dim={dim} />
    </fieldset>
  );
}

export interface ToggleOption<T> {
  value: T;
  label: string;
  disabled?: boolean;
}

/** Bascule à état local : deux boutons (aria-pressed sur celui qui est choisi) */
export function Toggle<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = "sm",
}: {
  options: readonly [ToggleOption<T>, ToggleOption<T>];
  value: T;
  onChange: (v: T) => void;
  /** Nom du choix pour les lecteurs d'écran */
  label?: string;
  size?: "sm" | "xs";
}) {
  return (
    <Frame label={label} dim={options.some((o) => o.disabled)}>
      {options.map((o, i) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`${tileClass(value === o.value, i as 0 | 1, size)} disabled:opacity-40`}
        >
          {o.label}
        </button>
      ))}
    </Frame>
  );
}

/** Bascule dont l'état est dans l'URL : deux liens (aria-current sur la page montrée) */
export function ToggleLinks({
  options,
  label,
}: {
  options: readonly [
    { href: string; label: string; active: boolean },
    { href: string; label: string; active: boolean },
  ];
  label?: string;
}) {
  return (
    <Frame label={label} dim={false}>
      {options.map((o, i) => (
        <Link
          key={o.href}
          href={o.href}
          // Onglets d'une même page : pas d'entrée d'historique, le retour quitte la page
          replace
          data-history="replace"
          aria-current={o.active ? "true" : undefined}
          className={tileClass(o.active, i as 0 | 1, "sm")}
        >
          {o.label}
        </Link>
      ))}
    </Frame>
  );
}
