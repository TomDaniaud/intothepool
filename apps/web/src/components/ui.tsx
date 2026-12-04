/**
 * Composants de base du Design System Intothepool (artifact « Intothepool — Design System »).
 * Règle des tuiles : cases jointives (2 px) pour les chiffres d'une même course, les grilles de
 * compétitions, les choix exclusifs et les actions ; lignes simples partout ailleurs.
 */

import { capitalizePlace } from "@intothepool/core/moments";
import Link from "next/link";
import type { ReactNode } from "react";
import { humanizeCategories } from "@/lib/format";

/** « ROMANS-SUR-ISÈRE » (écrit en capitales par la FFN) → « Romans-sur-Isère » */
const placeCase = (text: string) =>
  text === text.toUpperCase() && /\p{L}/u.test(text) ? capitalizePlace(text) : text;

import { BackLink } from "./back-link";
import { ToggleLinks } from "./toggle";

export { BackLink };

// ---------------------------------------------------------------------------
// Niveaux de compétition : une couleur par niveau, toujours accompagnée de son libellé
// ---------------------------------------------------------------------------

export interface LevelStyle {
  label: string;
  short: string;
  /** Fond + texte de la couleur du niveau */
  solid: string;
  /** Teinte claire (ligne du nageur suivi) */
  tint: string;
  /** Couleur seule, pour un trait, un point ou une bande */
  fill: string;
  border: string;
  shadowTop: string;
}

const LEVELS: Record<string, LevelStyle> = {
  DEPARTEMENTAL: {
    label: "Départemental",
    short: "Dép",
    solid: "bg-level-dep text-on-level-dep",
    tint: "bg-level-dep-tint",
    fill: "bg-level-dep",
    border: "border-level-dep",
    shadowTop: "shadow-[inset_0_6px_0_var(--color-level-dep)]",
  },
  REGIONAL: {
    label: "Régional",
    short: "Rég",
    solid: "bg-level-reg text-on-level-reg",
    tint: "bg-level-reg-tint",
    fill: "bg-level-reg",
    border: "border-level-reg",
    shadowTop: "shadow-[inset_0_6px_0_var(--color-level-reg)]",
  },
  NATIONAL: {
    label: "National",
    short: "Nat",
    solid: "bg-level-nat text-on-level-nat",
    tint: "bg-level-nat-tint",
    fill: "bg-level-nat",
    border: "border-level-nat",
    shadowTop: "shadow-[inset_0_6px_0_var(--color-level-nat)]",
  },
  INTERNATIONAL: {
    label: "International",
    short: "Int",
    solid: "bg-level-int text-on-level-int",
    tint: "bg-level-int-tint",
    fill: "bg-level-int",
    border: "border-level-int",
    shadowTop: "shadow-[inset_0_6px_0_var(--color-level-int)]",
  },
};

export function levelStyle(level: string | null | undefined): LevelStyle {
  return LEVELS[level ?? ""] ?? (LEVELS.REGIONAL as LevelStyle);
}

export function LevelChip({ level }: { level: string }) {
  const s = levelStyle(level);
  return <span className={`eyebrow self-start rounded px-2 py-[3px] ${s.solid}`}>{s.label}</span>;
}

// ---------------------------------------------------------------------------
// En-tête de page
// ---------------------------------------------------------------------------

/** En-tête sombre : retour, mention à droite, contenu ; les rangées de cases se posent en bas */
export function PageHeader({
  back,
  aside,
  children,
  tiles,
}: {
  back?: { href: string; label: string };
  aside?: ReactNode;
  children: ReactNode;
  /** Rangée de cases collée au bas de l'en-tête, de bord à bord */
  tiles?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 bg-ink bg-[linear-gradient(180deg,var(--color-ink)_0%,#1a3763_100%)] px-4 pt-3.5 text-on-ink">
      {(back || aside) && (
        <div className="flex items-center justify-between gap-3">
          {back ? <BackLink {...back} /> : <span />}
          {aside ? <span className="text-xs text-on-ink-muted">{aside}</span> : null}
        </div>
      )}
      <div className={`flex flex-col gap-1.5 ${tiles ? "" : "pb-5"}`}>{children}</div>
      {tiles ? <div className="-mx-1 mt-1 mb-3 overflow-hidden rounded-md">{tiles}</div> : null}
    </header>
  );
}

// ---------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------

export function Tiles({ columns, children }: { columns: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5" style={{ gridTemplateColumns: columns }}>
      {children}
    </div>
  );
}

/** Une case : gros chiffre, petit texte dessous */
export function Tile({
  big,
  small,
  className,
  smallClassName = "text-on-ink-secondary",
  bigClassName = "display-m",
}: {
  big: ReactNode;
  small?: ReactNode;
  className: string;
  smallClassName?: string;
  bigClassName?: string;
}) {
  return (
    <span className={`flex min-w-0 flex-col gap-0.5 px-2.5 pt-2.5 pb-3 first:pl-4 ${className}`}>
      <span className={`${bigClassName} truncate`}>{big}</span>
      {small ? (
        <span className={`truncate text-[0.8125rem] font-semibold ${smallClassName}`}>{small}</span>
      ) : null}
    </span>
  );
}

/** Choix exclusif en cases jointives, sous forme de liens (état dans l'URL) */
export function SegmentedLinks({
  options,
}: {
  options: Array<{ href: string; label: string; active: boolean }>;
}) {
  // Deux entrées : une bascule A ⇄ B, avec la double flèche sur la jointure
  const [a, b, ...rest] = options;
  if (a && b && rest.length === 0) return <ToggleLinks options={[a, b]} />;
  return (
    <div
      className="grid gap-0.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          // Onglets d'une même page : pas d'entrée d'historique, le retour quitte la page
          replace
          data-history="replace"
          aria-current={o.active ? "true" : undefined}
          className={`flex min-h-11 items-center justify-center px-2 text-sm ${
            o.active
              ? "bg-ink font-extrabold text-on-ink"
              : "bg-tile-soft font-semibold text-text-secondary"
          }`}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Direct, sections, états
// ---------------------------------------------------------------------------

/** Bandeau « en direct » : réservé à ce qui se passe maintenant */
export function LiveBand({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between bg-live px-4 py-2.5 text-ink">
      <span className="label-band">{children}</span>
      <span className="live-dot mr-1" role="img" aria-label="En direct" />
    </div>
  );
}

/** Bandeau « en direct » étroit, collé sous la ligne qu'il qualifie */
export function LiveStrip({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 bg-live px-4 py-1 text-ink">
      <span className="live-dot scale-75" role="img" aria-label="En direct" />
      <span className="eyebrow">{children}</span>
    </div>
  );
}

/**
 * Case grisée qui pulse pendant un chargement, à la taille de ce qui va s'afficher (la page ne
 * saute pas à l'arrivée des données). Avec un texte insécable et un style de texte, elle prend
 * exactement la hauteur d'une ligne de ce style. Sans pulsation si l'animation est réduite.
 */
export function Skeleton({
  className = "",
  dark = false,
  children,
}: {
  className?: string;
  /** Sur un en-tête sombre */
  dark?: boolean;
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse select-none text-transparent motion-reduce:animate-none ${dark ? "bg-ink-raised" : "bg-tile"} ${className}`}
    >
      {children}
    </span>
  );
}

/** Ligne de squelette d'un style de texte donné (« display-xs », « text-xs »…) */
export const SkeletonLine = ({ className, dark }: { className: string; dark?: boolean }) => (
  <Skeleton className={className} dark={dark}>
    {"\u00a0"}
  </Skeleton>
);

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 pt-5 pb-2.5">
      <h2 className="display-s uppercase">{children}</h2>
      {aside ? <span className="text-[0.8125rem] text-text-muted">{aside}</span> : null}
    </div>
  );
}

/** Message sur fond clair (aucun résultat, source indisponible…) */
export function Notice({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "warning";
}) {
  return (
    <p
      className={`px-4 py-3 text-[0.9375rem] ${
        tone === "warning" ? "bg-level-int-tint text-ink" : "bg-surface-sunken text-text-secondary"
      }`}
    >
      {children}
    </p>
  );
}

export function Chevron({ className = "text-text-muted" }: { className?: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/** Ligne de compétition : case de niveau à gauche, ville et nom, dates à droite */
export function CompetitionRow({
  href,
  level,
  title,
  subtitle,
  dates,
  striped,
}: {
  href: string;
  level: string;
  title: string;
  subtitle: string;
  dates: string;
  striped: boolean;
}) {
  const s = levelStyle(level);
  return (
    <Link
      href={href}
      className={`grid grid-cols-[56px_minmax(0,1fr)_auto] overflow-hidden rounded-md ${striped ? "bg-surface-sunken" : "bg-surface-sunken"}`}
    >
      <span
        className={`grid place-items-center font-display text-[0.9375rem] font-extrabold uppercase tracking-wide ${s.solid}`}
        title={s.label}
      >
        {s.short}
      </span>
      <span className="flex min-w-0 flex-col px-3 py-2.5">
        <span className="truncate text-[1rem] font-medium">
          {humanizeCategories(placeCase(title))}
        </span>
        <span className="truncate text-xs text-text-muted">{humanizeCategories(subtitle)}</span>
      </span>
      <span className="flex items-center gap-2 pr-3.5 text-[0.8125rem] font-semibold">
        {dates}
        <Chevron />
      </span>
    </Link>
  );
}

/** Tuile de compétition pour une grille de 2 colonnes */
/** Sigle d'état : en cours (direct), publié, bientôt, terminé, partiel */
export type BadgeTone = "live" | "published" | "soon" | "done" | "partial";

export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  const styles: Record<BadgeTone, string> = {
    live: "bg-signal-live text-on-ink [--live-dot-color:var(--color-on-ink)]",
    published: "bg-signal-soon text-on-ink",
    soon: "bg-signal-soon-tint text-signal-soon",
    done: "bg-signal-done text-on-ink",
    partial: "bg-level-int text-on-level-int",
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 px-1 py-px text-[0.625rem] font-extrabold uppercase tracking-wider ${styles[tone]}`}
    >
      {tone === "live" && <span className="live-dot size-1.5" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function CompetitionTile({
  href,
  level,
  pool,
  title,
  subtitle,
  dates,
  badge,
}: {
  href: string;
  level: string;
  pool: number | null;
  title: string;
  subtitle: string;
  dates: string;
  badge?: { tone: BadgeTone; label: string };
}) {
  const s = levelStyle(level);
  return (
    <Link href={href} className={`flex min-h-[150px] flex-col bg-tile ${s.shadowTop}`}>
      <span className="eyebrow px-3.5 pt-3.5 text-text-secondary">
        {s.label}
        {pool ? ` · ${pool} m` : ""}
      </span>
      <span className="display-s px-3.5 pt-1.5 uppercase">{humanizeCategories(title)}</span>
      <span className="px-3.5 pt-1 text-[0.8125rem] leading-snug text-text-secondary">
        {humanizeCategories(subtitle)}
      </span>
      <span className="mt-auto flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-3">
        <span className="font-display text-lg font-bold">{dates}</span>
        {badge ? <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge> : null}
      </span>
    </Link>
  );
}
