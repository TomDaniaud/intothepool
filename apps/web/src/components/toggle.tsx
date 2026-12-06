import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Bascule à deux options (A ⇄ B) : deux cases jointives, la case choisie en encre, l'autre
 * en tuile douce, et un rond encre cerclé de blanc, double flèche blanche, à cheval sur la
 * jointure. Il laisse passer les touchers vers les cases et s'atténue quand une option est
 * fermée. Réservée aux choix entre exactement deux options : à trois et plus, sans rond.
 */

/**
 * Rond encre, liseré blanc et double flèche blanche (dessin « arrows-exchange » de Tabler
 * Icons, licence MIT), centré sur la jointure : le liseré le détache de la case encre.
 */
export function SwapMark({
  dim,
  size,
  left = "50%",
  deep = false,
}: {
  dim: boolean;
  size: "sm" | "xs";
  /** Bleu du bas du dégradé, quand la bascule est posée sous l'en-tête */
  deep?: boolean;
  /** Position de la jointure (milieu par défaut) */
  left?: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ left }}
      className={`pointer-events-none absolute top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-surface text-on-ink ${deep ? "bg-ink-deep" : "bg-ink"} ${
        size === "sm" ? "size-7" : "size-6"
      } ${dim ? "opacity-40" : ""}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={size === "sm" ? "size-4" : "size-3.5"}
      >
        <path d="M7 10h14l-4 -4" />
        <path d="M17 14h-14l4 4" />
      </svg>
    </span>
  );
}

/**
 * Jointures blanches de cases jointives (2 px) peintes en fond, de toute la hauteur des cases.
 * Sous l'en-tête, le fond posé derrière les cases commence en marine (voir PageHeader) : sans
 * cela, la jointure démarrerait un pixel plus bas que les cases.
 */
export function jointsBackground(count: number): string {
  const stops = Array.from({ length: count - 1 }, (_, i) => {
    const at = `calc(${i + 1} * (100% + 2px) / ${count})`;
    return `transparent calc(${at} - 2px), var(--color-surface) calc(${at} - 2px) ${at}, transparent ${at}`;
  });
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

/** Classes d'une case : le texte s'écarte du rond posé sur la jointure */
const tileClass = (active: boolean, side: 0 | 1, size: "sm" | "xs", deep = false) =>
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
    active
      ? `${deep ? "bg-ink-deep" : "bg-ink"} font-extrabold text-on-ink`
      : "bg-tile-soft font-semibold text-text-secondary"
  }`;

function Frame({
  label,
  dim,
  size = "sm",
  deep = false,
  children,
}: {
  label?: string;
  dim: boolean;
  size?: "sm" | "xs";
  deep?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset
      aria-label={label}
      className="relative m-0 grid min-w-0 grid-cols-2 gap-0.5 border-0 p-0"
      style={deep ? { backgroundImage: jointsBackground(2) } : undefined}
    >
      {children}
      <SwapMark dim={dim} size={size} deep={deep} />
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
  deep = false,
}: {
  options: readonly [ToggleOption<T>, ToggleOption<T>];
  value: T;
  onChange: (v: T) => void;
  /** Nom du choix pour les lecteurs d'écran */
  label?: string;
  size?: "sm" | "xs";
  /** Sous l'en-tête (PageHeader tabs) : case choisie et rond du bleu du bas du dégradé */
  deep?: boolean;
}) {
  return (
    <Frame label={label} dim={options.some((o) => o.disabled)} size={size} deep={deep}>
      {options.map((o, i) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          disabled={o.disabled}
          onClick={() => onChange(o.value)}
          className={`${tileClass(value === o.value, i as 0 | 1, size, deep)} disabled:opacity-40`}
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
  deep = false,
}: {
  options: readonly [
    { href: string; label: string; active: boolean },
    { href: string; label: string; active: boolean },
  ];
  label?: string;
  /** Sous l'en-tête : case choisie et rond du bleu du bas du dégradé */
  deep?: boolean;
}) {
  return (
    <Frame label={label} dim={false} deep={deep}>
      {options.map((o, i) => (
        <Link
          key={o.href}
          href={o.href}
          // Onglets d'une même page : pas d'entrée d'historique, le retour quitte la page
          replace
          data-history="replace"
          aria-current={o.active ? "true" : undefined}
          className={tileClass(o.active, i as 0 | 1, "sm", deep)}
        >
          {o.label}
        </Link>
      ))}
    </Frame>
  );
}
