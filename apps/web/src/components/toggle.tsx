import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Bascule à deux options (A ⇄ B) : deux cases jointives, la case choisie en encre, l'autre
 * en tuile douce, et deux flèches fines et décalées (→ en haut, ← en bas) à cheval sur la jointure.
 * Les flèches laissent passer les touchers vers les cases et s'atténuent quand une option est
 * fermée. Réservée aux choix entre exactement deux options : à trois et plus, sans flèches.
 */

/** Flèche → en haut, ← en bas, décalées comme deux voies de circulation */
function Arrows({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 16"
      className={`absolute inset-0 size-full ${className}`}
    >
      <path d="M4 4h26M10 12h29" stroke="currentColor" strokeWidth="1.75" />
      <path d="M29 0.5l8 3.5-8 3.5zM11 8.5l-8 3.5 8 3.5z" fill="currentColor" />
    </svg>
  );
}

/**
 * Deux flèches opposées centrées sur la jointure. Chaque moitié prend la couleur du texte de sa
 * case : blanche sur la case choisie (encre), encre sur l'autre.
 */
function SwapMark({
  active,
  dim,
  size,
}: {
  active: 0 | 1 | null;
  dim: boolean;
  size: "sm" | "xs";
}) {
  const tone = (i: 0 | 1) => (active === i ? "text-on-ink" : "text-ink");
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${
        size === "sm" ? "h-4 w-10" : "h-[11px] w-7"
      } ${dim ? "opacity-40" : ""}`}
    >
      <Arrows className={`${tone(0)} [clip-path:inset(0_50%_0_0)]`} />
      <Arrows className={`${tone(1)} [clip-path:inset(0_0_0_50%)]`} />
    </span>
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
  active,
  dim,
  size = "sm",
  children,
}: {
  label?: string;
  active: 0 | 1 | null;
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
      <SwapMark active={active} dim={dim} size={size} />
    </fieldset>
  );
}

const indexOf = (i: number): 0 | 1 | null => (i === 0 || i === 1 ? i : null);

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
    <Frame
      label={label}
      active={indexOf(options.findIndex((o) => o.value === value))}
      dim={options.some((o) => o.disabled)}
      size={size}
    >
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
    <Frame label={label} active={indexOf(options.findIndex((o) => o.active))} dim={false}>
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
