/**
 * Composants de base du Design System Intothepool (artifact « Intothepool — Design System »).
 * Règle des tuiles : cases jointives (2 px) pour les chiffres d'une même course, les grilles de
 * compétitions, les choix exclusifs et les actions ; lignes simples partout ailleurs.
 */

import { capitalizePlace } from "@intothepool/core/moments";
import type { ReactNode } from "react";
import Link from "@/components/link";
import { humanizeCategories } from "@/lib/format";

/** « ROMANS-SUR-ISÈRE » (écrit en capitales par la FFN) → « Romans-sur-Isère » */
const placeCase = (text: string) =>
  text === text.toUpperCase() && /\p{L}/u.test(text)
    ? // « Saint-Martin-D'Hères » → « Saint-Martin-d'Hères » : d' et l' restent en minuscules
      capitalizePlace(text).replace(
        /([\s-])([DL])'/g,
        (_, sep: string, l: string) => `${sep}${l.toLowerCase()}'`,
      )
    : text;

import { BackLink } from "./back-link";
import { SegmentedLinks } from "./toggle";

export { BackLink, SegmentedLinks };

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
  /** Texte de la couleur du niveau (sigle sans fond) */
  text: string;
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
    text: "text-level-dep-text",
    border: "border-level-dep",
    shadowTop: "shadow-[inset_0_6px_0_var(--color-level-dep)]",
  },
  REGIONAL: {
    label: "Régional",
    short: "Rég",
    solid: "bg-level-reg text-on-level-reg",
    tint: "bg-level-reg-tint",
    fill: "bg-level-reg",
    text: "text-level-reg-text",
    border: "border-level-reg",
    shadowTop: "shadow-[inset_0_6px_0_var(--color-level-reg)]",
  },
  NATIONAL: {
    label: "National",
    short: "Nat",
    solid: "bg-level-nat text-on-level-nat",
    tint: "bg-level-nat-tint",
    fill: "bg-level-nat",
    text: "text-level-nat-text",
    border: "border-level-nat",
    shadowTop: "shadow-[inset_0_6px_0_var(--color-level-nat)]",
  },
  INTERNATIONAL: {
    label: "International",
    short: "Int",
    solid: "bg-level-int text-on-level-int",
    tint: "bg-level-int-tint",
    fill: "bg-level-int",
    text: "text-level-int-text",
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
  tabs,
  feature,
}: {
  back?: { href: string; label: string };
  aside?: ReactNode;
  children: ReactNode;
  /** Bloc mis en avant sous le titre, de bord à bord (carrousel de Mes nageurs) */
  feature?: ReactNode;
  /** Rangée de cases collée au bas de l'en-tête, de bord à bord */
  tiles?: ReactNode;
  /**
   * Onglets collés au bas de l'en-tête, pleine largeur (SegmentedLinks, ou Toggle deep). Tout
   * choix posé sous un en-tête passe par ici, pour la couleur et les jointures.
   */
  tabs?: ReactNode;
}) {
  return (
    <header
      className={`flex flex-col gap-3 bg-ink px-4 pt-3.5 text-on-ink ${
        // Avec des onglets, le dégradé s'arrête juste au-dessus d'eux : l'onglet choisi, du bleu
        // du bas du dégradé, prolonge l'en-tête sans démarcation
        tabs
          ? "bg-[linear-gradient(180deg,var(--color-ink)_0%,var(--color-ink-deep)_calc(100%-50px),var(--color-ink-deep)_100%)]"
          : "bg-[linear-gradient(180deg,var(--color-ink)_0%,var(--color-ink-deep)_100%)]"
      }`}
    >
      {(back || aside) && (
        <div className="flex items-center justify-between gap-3">
          {back ? <BackLink {...back} /> : <span />}
          {aside ? <span className="text-xs text-on-ink-muted">{aside}</span> : null}
        </div>
      )}
      {/* Marge du bas réglée ici, jamais sur le titre : un peu d'air au-dessus des onglets ou des cases */}
      <div
        className={`flex flex-col gap-1.5 ${tabs ? "pb-2" : tiles || feature ? "pb-1" : "pb-5"}`}
      >
        {children}
      </div>
      {feature ? <div className="-mx-4 pb-3">{feature}</div> : null}
      {tiles ? <div className="-mx-1 mt-1 mb-3 overflow-hidden rounded-md">{tiles}</div> : null}
      {tabs ? (
        // Fond blanc (jointures, filet du bas) qui commence en marine sur 1 px, et ombre blanche
        // d'un pixel : une hauteur d'en-tête non entière ne laisse ni liseré blanc en haut, ni
        // liseré marine en bas
        <div className="relative z-10 -mx-4 mt-1 bg-[linear-gradient(var(--color-ink-deep)_0_1px,var(--color-surface)_1px)] pb-0.5 shadow-[0_1px_0_var(--color-surface)]">
          {tabs}
        </div>
      ) : null}
    </header>
  );
}

/** Titre d'une page dans son en-tête, et sa ligne d'explication facultative */
export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <h1 className="display-l mt-1 uppercase">{children}</h1>
      {sub ? <p className="text-[0.9375rem] text-on-ink-secondary">{sub}</p> : null}
    </>
  );
}

/** Heure de passage d'une course (programme, frise) : chiffres Inter, gras */
export const CLOCK = "text-[1.0625rem] font-bold tabular-nums";
/** Temps réalisé ou d'engagement dans une liste (fiche d'épreuve, frise) */
export const RESULT_TIME = "text-base font-semibold tabular-nums";
/**
 * Titre d'un élément de contenu (course, carte, ligne de liste, article) : casse normale, sans
 * gras appuyé. Les capitales Montserrat sont réservées aux titres de section.
 */
export const ITEM_TITLE = "text-base font-medium";
/** Titre d'un article ou d'un bloc de texte (Nouveautés, Découvrir) : gras, casse normale */
export const ARTICLE_TITLE = "text-lg leading-snug font-bold";

/** Trait épais entre le matin et l'après-midi d'une même journée (programme, frise) */
export const THICK_RULE = "border-b-4 border-line-strong";

/** Libellé de demi-journée à droite (« Matin », « Ouverture 09h00 », « Reprise 16h00 ») */
export const DAY_ASIDE = "text-xs font-semibold text-text-secondary";

/** Titre de journée (programme, frise) : jour en capitales, demi-journée ou ouverture à droite */
export function DayHeading({ day, aside }: { day: ReactNode; aside?: ReactNode }) {
  return (
    <>
      <span className="display-s uppercase">{day}</span>
      {aside ? <span className={DAY_ASIDE}>{aside}</span> : null}
    </>
  );
}

/** Champ de saisie du nouveau style (comme la recherche) : 48 px, coins de 6 px, fond gris */
export const inputClass =
  "h-12 w-full rounded-md bg-surface-sunken px-3.5 text-base font-medium text-ink outline-offset-[-2px] placeholder:font-normal placeholder:text-text-muted";

/**
 * Bouton pleine hauteur (48 px) du nouveau style : coins de 6 px, gras modéré. À poser sur un
 * <button> ou un <Link> ; jamais recopier ces classes à la main.
 */
export type ButtonTone = "primary" | "secondary" | "outline" | "danger" | "accent" | "onInk";
export function buttonClass(tone: ButtonTone = "primary") {
  const tones = {
    primary: "bg-ink text-on-ink",
    secondary: "bg-tile-soft text-ink",
    outline: "bg-surface text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]",
    danger: "bg-danger text-white",
    // Sur fond encre : l'action principale en couleur, la secondaire en encre relevée
    accent: "bg-level-dep text-ink",
    onInk: "bg-ink-raised text-on-ink",
  };
  return `flex min-h-12 items-center justify-center gap-2 rounded-md px-4 font-semibold disabled:opacity-60 ${tones[tone]}`;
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
  compact = false,
  wrap = false,
}: {
  big: ReactNode;
  small?: ReactNode;
  className: string;
  smallClassName?: string;
  bigClassName?: string;
  /** Moins de marge et un petit texte plus fin (rappel dans un en-tête) */
  compact?: boolean;
  /** Petit texte sur trois lignes au plus, au lieu d’être rogné */
  wrap?: boolean;
}) {
  return (
    <span
      className={`flex min-w-0 flex-col first:pl-4 ${
        compact ? "px-2.5 pt-2 pb-2.5" : "gap-0.5 px-2.5 pt-2.5 pb-3"
      } ${className}`}
    >
      <span className={`${bigClassName} truncate`}>{big}</span>
      {small ? (
        <span
          className={`${wrap ? "line-clamp-3 leading-snug" : "truncate"} font-semibold ${compact ? "text-xs" : "text-[0.8125rem]"} ${smallClassName}`}
        >
          {small}
        </span>
      ) : null}
    </span>
  );
}

/** Fonds de carte : neutre, qualification (teinte nationale), médailles */
const CARD_TONE = {
  neutral: "bg-tile",
  // Objectif à aller chercher : un voile bleu parti du coin haut droit (près d'« Objectif »),
  // qui s'étend sur la carte et s'efface vers le coin bas gauche
  objective: "bg-linear-to-bl from-signal-soon-tint from-0% via-tile via-75% to-tile",
  qualified: "bg-level-nat-tint",
  gold: "bg-medal-gold",
  silver: "bg-medal-silver",
  bronze: "bg-medal-bronze",
} as const;
export type CardTone = keyof typeof CARD_TONE;

/**
 * Carte d'aperçu (fiche nageur : moments, progression, qualification) : coins de 6 px, marge
 * intérieure commune. Les listes, elles, restent sans carte (ListRow).
 */
export const cardClass = (tone: CardTone = "neutral") =>
  // Texte encre explicite : la carte reste lisible posée dans un en-tête (texte clair hérité)
  `flex min-w-0 flex-col rounded-md px-3.5 pt-3 pb-3.5 text-ink ${CARD_TONE[tone]}`;

/** Bassin en sigle encadré : « 25 m » */
export function PoolBadge({ size }: { size: number | string }) {
  return (
    <span className="shrink-0 rounded border border-current px-1 text-[0.6875rem] leading-4 font-semibold">
      {size} m
    </span>
  );
}

/** Action discrète, sans fond au repos (« Ouvrir dans l'analyse ») : texte secondaire, icône à gauche */
export const QUIET_ACTION =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[0.8125rem] font-semibold text-text-secondary hover:bg-tile-soft hover:text-ink";

/** Icône plein écran : quatre coins tournés vers l'extérieur */
export function ExpandIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  );
}

/** Petit bouton d'action dans une carte (« Créer un compte », « Voir ») */
export const SMALL_ACTION =
  "shrink-0 rounded-md bg-ink px-3 py-2 text-sm font-semibold text-on-ink";

/**
 * Carte d'aperçu sans accès : un exemple grisé (masqué aux lecteurs d'écran), l'invitation et
 * son action. Toute la carte est le lien.
 */
export function LockedCard({
  href,
  sample,
  text,
  action,
}: {
  href: string;
  sample: ReactNode;
  text: ReactNode;
  action: string;
}) {
  return (
    <Link href={href} className={`mx-3 gap-2 ${cardClass()}`}>
      <span className="text-text-disabled" aria-hidden="true">
        {sample}
      </span>
      <span className="flex items-center justify-between gap-3">
        <span className="text-[0.875rem] text-text-secondary">{text}</span>
        <span className={SMALL_ACTION}>{action}</span>
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Direct, sections, états
// ---------------------------------------------------------------------------

/**
 * Point clignotant du direct, centré dans une case de la largeur du chevron : avec la même marge
 * à droite (pr-4), il tombe à l'aplomb des chevrons des lignes et des cartes
 */
function LiveDot({ small = false }: { small?: boolean }) {
  return (
    <span className="grid w-[18px] shrink-0 place-items-center">
      <span className={`live-dot ${small ? "scale-75" : ""}`} role="img" aria-label="En direct" />
    </span>
  );
}

/** Bandeau « en direct » : réservé à ce qui se passe maintenant */
export function LiveBand({
  children,
  compact = false,
}: {
  children: ReactNode;
  /** Bandeau plus bas, au-dessus de cases compactes */
  compact?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between bg-live px-4 text-ink ${compact ? "py-1.5" : "py-2.5"}`}
    >
      <span className={compact ? "eyebrow" : "label-band"}>{children}</span>
      <LiveDot small={compact} />
    </div>
  );
}

/**
 * Bandeau « en direct » étroit, collé sous la ligne qu'il qualifie ; point clignotant à droite,
 * comme LiveBand. `scroll` fait défiler le texte en boucle (arrêté si l'animation est réduite).
 */
export function LiveStrip({ children, scroll = false }: { children: ReactNode; scroll?: boolean }) {
  return (
    // Texte en casse normale (nouvelle DA). En défilement, pas de marge à gauche : le texte file
    // jusqu'au bord et passe sous ce qui borde le bandeau (case de niveau d'une carte)
    <div className={`flex items-center gap-3 bg-live py-1 pr-4 text-ink ${scroll ? "" : "pl-4"}`}>
      <span className="min-w-0 flex-1 overflow-hidden text-[0.8125rem] font-semibold">
        {scroll ? (
          <span className="marquee">
            <span>{children}</span>
            <span aria-hidden="true">{children}</span>
          </span>
        ) : (
          <span className="block truncate">{children}</span>
        )}
      </span>
      <LiveDot small />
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

/**
 * Titre de section, en capitales. Avec `href`, toute la ligne ouvre la page complète de la
 * section : l'info utile à droite (ou « Voir tout »), soulignée, et un chevron.
 */
export function SectionTitle({
  children,
  aside,
  href,
}: {
  children: ReactNode;
  aside?: ReactNode;
  href?: string;
}) {
  if (href)
    return (
      <Link href={href} className="flex items-center justify-between gap-3 px-4 pt-5 pb-2.5">
        <h2 className="display-s uppercase">{children}</h2>
        <span className="flex shrink-0 items-center gap-1 text-[0.8125rem] font-bold text-ink">
          <span className="underline underline-offset-2">{aside ?? "Voir tout"}</span>
          <Chevron className="text-ink" />
        </span>
      </Link>
    );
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
  role,
}: {
  children: ReactNode;
  tone?: "neutral" | "warning";
  /** Message qui apparaît en réponse à une action : annoncé aux lecteurs d'écran */
  role?: "status" | "alert";
}) {
  return (
    <p
      role={role}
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

/**
 * Compétition en carte : case de niveau à gauche, lieu et détail, dates et chevron à droite ;
 * `live` (un LiveStrip) se colle dessous, à droite de la case de niveau. Présentation « liste »
 * de toute compétition (fiche nageur, club…), dans un CompetitionList ; la présentation « bloc »
 * est CompetitionTile.
 */
/** Pile de CompetitionCard, avec leur marge et leur espacement */
export function CompetitionList({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`flex flex-col gap-1.5 px-3 ${className}`}>{children}</div>;
}

export function CompetitionCard({
  href,
  level,
  title,
  subtitle,
  dates,
  live,
}: {
  href: string;
  level: string;
  title: string;
  subtitle: string;
  dates: string;
  /** Bandeau direct collé dessous (LiveStrip, ou un bandeau qui lit la prochaine course) */
  live?: ReactNode;
}) {
  const s = levelStyle(level);
  return (
    // La case de niveau descend sur toute la hauteur, bandeau direct compris
    <Link
      href={href}
      className="grid grid-cols-[56px_minmax(0,1fr)_auto] overflow-hidden rounded-md bg-surface-sunken"
    >
      <span
        className={`row-span-2 grid place-items-center font-display text-[0.9375rem] font-extrabold uppercase tracking-wide ${s.solid}`}
        title={s.label}
      >
        {s.short}
      </span>
      <span className="flex min-w-0 flex-col px-3 py-2.5">
        <span className={`truncate ${ITEM_TITLE}`}>{humanizeCategories(placeCase(title))}</span>
        <span className="truncate text-xs text-text-muted">{humanizeCategories(subtitle)}</span>
      </span>
      <span className="flex items-center gap-2 pr-4 text-[0.8125rem] font-semibold">
        {dates}
        <Chevron />
      </span>
      {live ? <span className="col-span-2">{live}</span> : null}
    </Link>
  );
}

/**
 * Ligne de liste du nouveau style, sans carte : surtitre facultatif, titre en casse normale,
 * détail en petit, valeur et chevron à droite, filet en dessous. Toutes les listes de liens
 * passent par ici. Sans `href`, avec `onToggle`, la ligne déplie un panneau (`controls`) : un
 * bouton dont le chevron pointe vers le bas, ou vers le haut une fois ouvert (`expanded`).
 */
export function ListRow({
  href,
  title,
  meta,
  eyebrow,
  aside,
  external = false,
  expanded = false,
  onToggle,
  controls,
}: {
  href?: string;
  title: ReactNode;
  meta?: ReactNode;
  eyebrow?: ReactNode;
  /** Valeur à droite, avant le chevron (dates…) */
  aside?: ReactNode;
  /** Site extérieur, ouvert dans un nouvel onglet */
  external?: boolean;
  /** Ligne dépliable : panneau ouvert */
  expanded?: boolean;
  onToggle?: () => void;
  /** Identifiant du panneau déplié */
  controls?: string;
}) {
  const className =
    "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-3 pr-4 pl-4 text-left";
  const content = (
    <>
      <span className="flex min-w-0 flex-col gap-0.5">
        {eyebrow}
        <span className={`truncate ${ITEM_TITLE}`}>{title}</span>
        {meta ? <span className="truncate text-xs text-text-muted">{meta}</span> : null}
      </span>
      <span className="flex items-center gap-2 text-[0.8125rem] font-semibold text-text-secondary">
        {aside}
        <Chevron
          className={`text-text-muted ${onToggle ? (expanded ? "-rotate-90" : "rotate-90") : ""}`}
        />
      </span>
    </>
  );
  if (onToggle || !href)
    return (
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={controls}
        onClick={onToggle}
        className={className}
      >
        {content}
      </button>
    );
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {content}
    </a>
  ) : (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}

/** Tuile de compétition pour une grille de 2 colonnes */
/** Sigle d'état : en cours (direct), publié, bientôt, terminé, partiel */
export type BadgeTone = "live" | "open" | "published" | "soon" | "done" | "partial";

export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  const styles: Record<BadgeTone, string> = {
    // Teintes douces, texte foncé : le sigle informe sans crier
    live: "bg-[#fde6df] text-[#a3361c] [--live-dot-color:#a3361c]",
    // Compétition ouverte (en cours, accueil) : vert léger
    open: "bg-[#e3f4ea] text-better-text",
    published: "bg-[#dbe4f1] text-ink",
    soon: "bg-[#e4e9f0] text-[#2c3e55]",
    done: "bg-[#e9edf2] text-text-muted",
    partial: "bg-[#fbe8dc] text-[#94430f]",
  };
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded px-1 text-[0.625rem] leading-[15px] font-semibold uppercase tracking-normal ${styles[tone]}`}
    >
      {children}
      {tone === "live" && <span className="live-dot size-1.5" aria-hidden="true" />}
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
    <Link
      href={href}
      // Carte neutre, liseré de la couleur du niveau à gauche
      className="relative flex min-h-[132px] flex-col gap-1 overflow-hidden rounded-md bg-surface-sunken py-3 pr-3 pl-4"
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${s.fill}`} />
      <span className="flex items-start justify-between gap-2">
        <span className={`eyebrow ${s.text}`}>{s.label}</span>
        {badge ? <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge> : null}
      </span>
      <span className="display-xs font-semibold">{humanizeCategories(placeCase(title))}</span>
      <span className="line-clamp-2 text-[0.8125rem] leading-snug text-text-muted">
        {humanizeCategories(subtitle)}
      </span>
      {/* Dates à gauche, bassin en sigle encadré à droite */}
      <span className="mt-auto flex items-end justify-between gap-2 pt-1.5">
        <span className="text-[0.9375rem] font-semibold">{dates}</span>
        {pool ? (
          <span className="shrink-0 rounded border border-current px-1 text-[0.6875rem] leading-4 font-semibold">
            {pool} m
          </span>
        ) : null}
      </span>
    </Link>
  );
}
