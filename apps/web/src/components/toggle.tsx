import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Bascule à deux options (A ⇄ B) : deux cases jointives, la case choisie en encre, l'autre
 * en tuile douce, et une double flèche grise (→ en haut, ← en bas) à cheval sur la jointure.
 * Elle laisse passer les touchers vers les cases et s'atténue quand une option est fermée.
 * Réservée aux choix entre exactement deux options : à trois et plus, sans flèche.
 */

/**
 * Double flèche centrée sur la jointure, d'un seul gris lisible sur l'encre comme sur la tuile
 * douce (#7a8999 : environ 4,7:1 sur l'encre, 3:1 sur la tuile)
 */
function SwapMark({ dim, size }: { dim: boolean; size: "sm" | "xs" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 26 18"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinejoin="round"
      className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-text-disabled ${
        size === "sm" ? "h-[18px] w-[26px]" : "h-[14px] w-5"
      } ${dim ? "opacity-40" : ""}`}
    >
      <path d="M2 5h16M8 13h16" fill="none" />
      <path d="M18 1.5l5.5 3.5-5.5 3.5zM8 9.5l-5.5 3.5 5.5 3.5z" />
    </svg>
  );
}

/** Classes d'une case : le texte s'écarte des flèches posées sur la jointure */
const tileClass = (active: boolean, side: 0 | 1, size: "sm" | "xs") =>
  `flex min-h-11 items-center justify-center text-center ${
    size === "sm" ? "text-sm" : "text-[0.8125rem]"
  } ${
    size === "sm"
      ? side === 0
        ? "pr-5 pl-1"
        : "pr-1 pl-5"
      : side === 0
        ? "pr-4 pl-0.5"
        : "pr-0.5 pl-4"
  } ${
    active ? "bg-ink font-extrabold text-on-ink" : "bg-tile-soft font-semibold text-text-secondary"
  }`;

function Frame({
  label,
  dim,
  size = "sm",
  children,
}: {
  label?: string;
  dim: boolean;
  size?: "sm" | "xs";
  children: ReactNode;
}) {
  return (
    <fieldset
      aria-label={label}
      className="relative m-0 grid min-w-0 grid-cols-2 gap-0.5 border-0 p-0"
    >
      {children}
      <SwapMark dim={dim} size={size} />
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
    <Frame label={label} dim={options.some((o) => o.disabled)} size={size}>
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
