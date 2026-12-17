import type { ReactNode } from "react";
import Link from "@/components/link";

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
          className={`${tileClass(value === o.value, i as 0 | 1, size, deep)} min-w-0 disabled:opacity-40`}
        >
          {/* Libellé trop long pour sa case (ex. « Engagement » en gras) : rogné, « Engagem… » */}
          <span className="min-w-0 truncate">{o.label}</span>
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
          className={`${tileClass(o.active, i as 0 | 1, "sm", deep)} min-w-0`}
        >
          <span className="min-w-0 truncate">{o.label}</span>
        </Link>
      ))}
    </Frame>
  );
}

/** Classes d'une case d'un choix à trois options et plus */
const segmentClass = (active: boolean, deep: boolean) =>
  `flex min-h-11 items-center justify-center whitespace-nowrap px-3.5 text-[0.8125rem] ${
    active
      ? `${deep ? "bg-ink-deep" : "bg-ink"} font-extrabold text-on-ink`
      : "bg-tile-soft font-semibold text-text-secondary"
  }`;

/** Cases jointives d'un choix à trois options et plus, double flèche sur chaque jointure */
function SegmentFrame({
  count,
  label,
  deep,
  children,
}: {
  count: number;
  label?: string;
  deep: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset
      aria-label={label}
      className="relative m-0 grid min-w-0 gap-0.5 border-0 p-0"
      style={{
        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
        backgroundImage: deep ? jointsBackground(count) : undefined,
      }}
    >
      {children}
      {Array.from({ length: count - 1 }, (_, i) => (
        <SwapMark
          // biome-ignore lint/suspicious/noArrayIndexKey: jointures fixes, dans l'ordre
          key={i}
          dim={false}
          size="xs"
          deep={deep}
          left={`${((i + 1) * 100) / count}%`}
        />
      ))}
    </fieldset>
  );
}

export interface SegmentOption<T> {
  value: T;
  label: string;
  /** Nombre d'éléments, affiché après le libellé ; à zéro, l'option est fermée */
  count?: number;
}

/**
 * Choix exclusif à état local, quel que soit le nombre d'options : à deux, la bascule A ⇄ B ;
 * au-delà, des cases jointives. Tous les choix en boutons du site passent par ici.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  deep = false,
  disabled = false,
}: {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (v: T) => void;
  /** Nom du choix pour les lecteurs d'écran */
  label?: string;
  /** Sous l'en-tête (PageHeader tabs) */
  deep?: boolean;
  /** Tout le choix fermé (enregistrement en cours…) */
  disabled?: boolean;
}) {
  const text = (o: SegmentOption<T>) => (o.count !== undefined ? `${o.label} ${o.count}` : o.label);
  const [a, b, ...rest] = options;
  if (a && b && rest.length === 0)
    return (
      <Toggle
        label={label}
        value={value}
        onChange={onChange}
        deep={deep}
        options={[
          { value: a.value, label: text(a), disabled: disabled || a.count === 0 },
          { value: b.value, label: text(b), disabled: disabled || b.count === 0 },
        ]}
      />
    );
  return (
    <SegmentFrame count={options.length} label={label} deep={deep}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          disabled={disabled || o.count === 0}
          onClick={() => onChange(o.value)}
          className={`${segmentClass(value === o.value, deep)} disabled:opacity-40`}
        >
          {text(o)}
        </button>
      ))}
    </SegmentFrame>
  );
}

/**
 * Choix exclusif dont l'état est dans l'URL, sous l'en-tête : à deux, la bascule A ⇄ B ; au-delà,
 * des cases jointives
 */
export function SegmentedLinks({
  options,
  label,
}: {
  options: Array<{ href: string; label: string; active: boolean }>;
  label?: string;
}) {
  const [a, b, ...rest] = options;
  if (a && b && rest.length === 0) return <ToggleLinks options={[a, b]} label={label} deep />;
  return (
    <SegmentFrame count={options.length} label={label} deep>
      {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          // Onglets d'une même page : pas d'entrée d'historique, le retour quitte la page
          replace
          data-history="replace"
          aria-current={o.active ? "true" : undefined}
          className={segmentClass(o.active, true)}
        >
          {o.label}
        </Link>
      ))}
    </SegmentFrame>
  );
}
