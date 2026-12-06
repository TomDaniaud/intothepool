/**
 * Sections commerciales de la page Découvrir, sous l'en-tête. Une idée tenue de haut en bas :
 * chaque section est un objet du bassin (tableau d'affichage, écran verrouillé, cartes story,
 * courbe et grille), séparées par des lignes d'eau. Nageurs, clubs et temps fictifs.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { DiscoverActions, SharePageButton } from "./actions";
import { EventDemo } from "./event-demo";
import { Typewriter } from "./typewriter";

// ---------------------------------------------------------------------------
// Motifs
// ---------------------------------------------------------------------------

/** Ligne d'eau : flotteurs rouges, blancs, bleus enfilés sur un câble */
export function LaneRope({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`relative h-3 overflow-hidden ${className}`}>
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/40" />
      <span className="absolute inset-0 bg-[repeating-linear-gradient(90deg,var(--color-level-nat)_0_22px,transparent_22px_25px,#ffffff_25px_47px,transparent_47px_50px,var(--color-level-reg)_50px_72px,transparent_72px_75px)] [mask-image:radial-gradient(ellipse_11px_6px_at_center,#000_98%,transparent)] [mask-size:25px_12px]" />
    </div>
  );
}

/**
 * Coque de téléphone : bordure épaisse, encoche, lueur turquoise. `open` coupe le bas (le
 * téléphone sort du cadre, comme dans l'en-tête) ; `dark` met la barre d'état sur fond encre.
 */
export function PhoneFrame({
  children,
  open = false,
  dark = false,
  className = "",
}: {
  children: ReactNode;
  open?: boolean;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden border-[10px] border-ink-raised-3 bg-surface text-ink shadow-[0_-8px_60px_rgba(0,191,179,0.18)] ${open ? "rounded-t-[2.25rem] border-b-0" : "rounded-[2.25rem]"} ${className}`}
    >
      <div className={`flex justify-center pt-2 pb-1 ${dark ? "bg-ink" : "bg-surface"}`}>
        <span className={`h-[18px] w-[86px] rounded-full ${dark ? "bg-black/60" : "bg-ink"}`} />
      </div>
      {children}
    </div>
  );
}

function Title({
  id,
  children,
  light = false,
}: {
  id: string;
  children: ReactNode;
  light?: boolean;
}) {
  return (
    <h2
      id={id}
      className={`font-display text-[2.125rem] leading-[1.02] font-extrabold tracking-[-0.02em] uppercase ${light ? "text-on-ink" : "text-ink"}`}
    >
      {children}
    </h2>
  );
}

function Lead({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p
      className={`text-[1.0625rem] leading-relaxed ${light ? "text-on-ink-secondary" : "text-text-secondary"}`}
    >
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Chiffres
// ---------------------------------------------------------------------------

export function Figures() {
  return (
    <section aria-label="En bref" className="bg-ink-deep text-on-ink">
      <ul className="grid grid-cols-3 divide-x divide-white/10 px-2 py-6">
        {[
          { big: "0 €", small: "sans pub, sans abonnement" },
          { big: "Live", small: "résultats LiveFFN" },
          { big: "2", small: "gestes pour l'installer" },
        ].map((f) => (
          <li key={f.big} className="flex flex-col items-center gap-1 px-2 text-center">
            <span className="font-display text-[2rem] leading-none font-extrabold tracking-[-0.02em]">
              {f.big}
            </span>
            <span className="text-[0.8125rem] leading-snug text-on-ink-secondary">{f.small}</span>
          </li>
        ))}
      </ul>
      <LaneRope />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Le jour J : tableau d'affichage
// ---------------------------------------------------------------------------

export function RaceDay() {
  return (
    <section
      aria-labelledby="jour-j"
      className="flex flex-col gap-5 bg-surface-sunken px-4 pt-10 pb-11"
    >
      <Title id="jour-j">Toute sa série, couloir par couloir</Title>
      <Lead>
        Avant le départ, ses sept adversaires et leurs temps d'engagement. À la touche, son chrono
        et sa place.
      </Lead>
      <div className="isolate overflow-hidden rounded-md border border-line bg-surface shadow-[0_12px_40px_rgba(14,31,51,0.12)] max-[420px]:[zoom:0.9]">
        <EventDemo />
      </div>
      <p className="flex justify-center">
        <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-text-secondary motion-safe:animate-[itp-shake_2.4s_ease-in-out_infinite]">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
          Interactive
        </span>
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Notifications : écran verrouillé
// ---------------------------------------------------------------------------

/** Notification façon écran verrouillé (texte au format des vraies notifications) */
export function Notif({ title, body, when }: { title: string; body: string; when: string }) {
  return (
    <div className="flex gap-3 rounded-2xl bg-surface/95 p-3 text-ink shadow-[0_12px_32px_rgba(14,31,51,0.28)] ring-1 ring-ink/5">
      {/* biome-ignore lint/performance/noImgElement: logo SVG statique */}
      <img
        src="/logo.svg"
        alt=""
        width={36}
        height={36}
        className="size-9 shrink-0 rounded-lg bg-ink p-1"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[0.8125rem] font-extrabold">{title}</span>
          <span className="shrink-0 text-[0.6875rem] text-text-muted">{when}</span>
        </div>
        <span className="text-[0.8125rem] leading-snug text-text-secondary">{body}</span>
      </div>
    </div>
  );
}

const NOTIFS = [
  {
    title: "Demain à Lyon : Nora Daniaud",
    body: "100 NL 10:11 · 100 4 Nages 11:25 · 200 NL 16:05",
    when: "sam.",
  },
  { title: "Nora Daniaud nage à 16:05", body: "200 NL · série 3 · couloir 5", when: "15:45" },
  {
    title: "Nora Daniaud : 2:03.12",
    body: "200 NL · 2e de sa série et du classement",
    when: "16:09",
  },
];

export function Notifications() {
  return (
    <section
      aria-labelledby="notifications"
      className="relative overflow-hidden bg-ink px-4 pt-10 pb-11 text-on-ink"
    >
      {/* Fond d'écran : reflets d'eau */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_45%_at_85%_30%,rgb(31_158_137/0.35),transparent),radial-gradient(70%_50%_at_10%_90%,rgb(58_108_204/0.4),transparent)]"
      />
      <div className="relative flex flex-col gap-5">
        <Title id="notifications" light>
          Les résultats viennent à vous
        </Title>
        <Lead light>
          Mais aussi les engagements, les séries et plus, pour être toujours au jus de la
          compétition.
        </Lead>
        <div aria-hidden="true" className="flex flex-col items-center pt-3 pb-1">
          <span className="text-[0.9375rem] font-semibold text-on-ink-secondary">
            Dimanche 22 novembre
          </span>
          <span className="font-display text-[4.5rem] leading-none font-semibold tracking-[-0.03em] tabular-nums">
            16:10
          </span>
        </div>
        <ol className="flex flex-col gap-2">
          {/* La plus récente en haut, comme sur un écran verrouillé */}
          {[...NOTIFS].reverse().map((n) => (
            <li key={n.title}>
              <Notif {...n} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Moments : éventail de cartes story
// ---------------------------------------------------------------------------

interface Story {
  first: string;
  last: string;
  race: string;
  round: string;
  time: string;
  level: string;
  levelBg: string;
  badge: { label: string; value: string; bg: string; ink: string };
}

/** Carte à partager (format story 9:16), réduite, sur le modèle de la vraie carte */
function StoryCard({ s, className = "" }: { s: Story; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`flex aspect-[9/16] w-[150px] shrink-0 flex-col overflow-hidden rounded-md bg-ink text-on-ink shadow-[0_18px_40px_rgba(14,31,51,0.45)] ${className}`}
    >
      <span className={`h-1.5 ${s.levelBg}`} />
      <div className="flex flex-1 flex-col px-3 pt-3.5">
        <span
          className={`self-start px-1.5 py-0.5 text-[0.5rem] font-extrabold tracking-wider uppercase ${s.levelBg}`}
        >
          {s.level}
        </span>
        <span className="mt-4 font-display text-[1.25rem] leading-[0.92] font-extrabold">
          {s.first}
        </span>
        <span className="font-display text-[1.5rem] leading-[0.92] font-extrabold uppercase">
          {s.last}
        </span>
        <span className="mt-3 font-display text-[0.8125rem] font-extrabold uppercase">
          {s.race}
        </span>
        <span className="text-[0.5625rem] text-on-ink-secondary">{s.round}</span>
        <span className="mt-2 font-display text-[2rem] leading-[0.9] font-extrabold tracking-tight">
          {s.time}
        </span>
        <span
          className={`mt-2.5 flex items-center justify-between px-2 py-1 font-display text-[0.625rem] font-extrabold uppercase ${s.badge.bg} ${s.badge.ink}`}
        >
          {s.badge.label} <span>{s.badge.value}</span>
        </span>
        <span className="mt-auto pb-3 font-display text-[0.5rem] font-extrabold tracking-widest text-on-ink-muted uppercase">
          Intothepool
        </span>
      </div>
    </div>
  );
}

const STORIES: Story[] = [
  {
    first: "Titouan",
    last: "Daniaud",
    race: "200 4 Nages",
    round: "Finale A · 15 ans",
    time: "2:21.06",
    level: "National",
    levelBg: "bg-level-nat",
    badge: { label: "Médaille", value: "1er", bg: "bg-medal-gold", ink: "text-ink" },
  },
  {
    first: "Nora",
    last: "Daniaud",
    race: "200 NL",
    round: "Séries · 18 ans",
    time: "2:03.12",
    level: "Départemental",
    levelBg: "bg-level-dep text-on-level-dep",
    badge: { label: "Médaille", value: "2e", bg: "bg-medal-silver", ink: "text-ink" },
  },
  {
    first: "Nina",
    last: "Caron",
    race: "50 NL",
    round: "Finale · 16 ans",
    time: "27.48",
    level: "Régional",
    levelBg: "bg-level-reg",
    badge: { label: "Qualifiée", value: "France", bg: "bg-level-nat", ink: "text-on-ink" },
  },
];

/** Logo Instagram, au trait, de la couleur du texte */
function InstagramLogo() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.3" />
      <circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Moments() {
  const [a, b, c] = STORIES as [Story, Story, Story];
  return (
    <section
      aria-labelledby="moments"
      className="flex flex-col gap-5 overflow-hidden bg-level-dep px-4 pt-10 pb-12 text-ink"
    >
      <Title id="moments">Des moments exceptionnels, pour toujours</Title>
      <p className="text-[1.0625rem] leading-relaxed">
        Médaille, record, qualification : un exploit mérite d'être partagé, et de rester.
      </p>
      {/* Éventail : la carte du milieu devant, les deux autres inclinées derrière */}
      <div className="relative flex h-[300px] items-center justify-center pt-2">
        <StoryCard s={b} className="absolute -translate-x-[88px] translate-y-3 -rotate-[9deg]" />
        <StoryCard s={c} className="absolute translate-x-[88px] translate-y-3 rotate-[9deg]" />
        <StoryCard s={a} className="relative z-10 scale-105" />
      </div>
      <p className="flex items-center justify-center gap-2.5 pt-2 text-[0.9375rem] font-semibold">
        <InstagramLogo />
        <Typewriter text="Vos records en story en un clic." />
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Progression : courbe et grille
// ---------------------------------------------------------------------------

/** 200 NL en bassin de 50 m, meilleur temps de chaque compétition, de février 2025 à juillet 2026 */
const CURVE = [13105, 13048, 13028, 12879, 12889, 12719, 12643, 12659];
/** Grille des championnats de France Elite (2025-2026, à son âge) */
const GRID_CS = 12650;

/** Courbe d'une épreuve : le temps descend et passe sous la grille des France, en pointillé */
function ProgressionChart() {
  const W = 340;
  const H = 190;
  const top = 18;
  const bottom = 26;
  const [lo, hi] = [12560, 13140];
  const x = (i: number) => 8 + (i * (W - 70)) / (CURVE.length - 1);
  // Temps plus court = plus haut : la courbe monte vers la droite
  const y = (cs: number) => top + ((cs - lo) / (hi - lo)) * (H - top - bottom);
  const line = CURVE.map((cs, i) => `${i ? "L" : "M"}${x(i)},${y(cs)}`).join(" ");
  const area = `${line} L${x(CURVE.length - 1)},${H - bottom} L${x(0)},${H - bottom} Z`;
  const best = CURVE.indexOf(Math.min(...CURVE));
  const bests = CURVE.map((cs, i) => CURVE.slice(0, i + 1).every((v) => v >= cs));
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="200 NL en bassin de 50 m : de 2:11.05 en février 2025 à 2:06.43 en mai 2026, sous la grille des championnats de France Elite (2:06.50)"
    >
      <defs>
        <linearGradient id="prog-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-level-reg)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-level-reg)" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#prog-fill)" />
      <line
        x1={0}
        x2={W}
        y1={y(GRID_CS)}
        y2={y(GRID_CS)}
        stroke="var(--color-level-nat)"
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
      <text x={0} y={y(GRID_CS) - 6} fontSize={11} fontWeight={700} fill="var(--color-level-nat)">
        France Elite 2:06.50
      </text>
      <path
        d={line}
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      {CURVE.map((cs, i) => (
        <circle
          // biome-ignore lint/suspicious/noArrayIndexKey: points fixes, dans l'ordre
          key={i}
          cx={x(i)}
          cy={y(cs)}
          r={bests[i] ? 4 : 3}
          fill={bests[i] ? "var(--color-ink)" : "var(--color-surface)"}
          stroke="var(--color-ink)"
          strokeWidth={2}
        />
      ))}
      {/* Le record qui passe sous la grille */}
      <text
        x={x(best) + 2}
        y={y(CURVE[best] ?? 0) + 32}
        fontSize={13}
        fontWeight={800}
        fill="var(--color-ink)"
      >
        2:06.43
      </text>
      <text
        x={x(best) + 2}
        y={y(CURVE[best] ?? 0) + 46}
        fontSize={11}
        fontWeight={700}
        fill="var(--color-level-nat)"
      >
        −0.07 · qualifiée
      </text>
      <text x={0} y={H - 6} fontSize={11} fill="var(--color-text-muted)">
        févr. 2025
      </text>
      <text
        x={x(CURVE.length - 1)}
        y={H - 6}
        fontSize={11}
        textAnchor="end"
        fill="var(--color-text-muted)"
      >
        juil. 2026
      </text>
    </svg>
  );
}

export function Progression() {
  return (
    <section
      aria-labelledby="progression"
      className="flex flex-col gap-5 bg-surface px-4 pt-10 pb-11"
    >
      <Title id="progression">Voir la progression et fixer ses objectifs</Title>
      <Lead>
        L'évolution de tous ses records, mise en parallèle avec les grilles de qualification de la
        FFN, sur un même graphique.
      </Lead>
      <div className="flex flex-col gap-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-base font-bold">200 NL · 50 m</span>
          <span className="text-[0.8125rem] text-text-muted">Nora Daniaud</span>
        </span>
        <ProgressionChart />
      </div>
      <Link
        href="/qualifications"
        className="self-start text-[0.9375rem] font-bold underline underline-offset-4"
      >
        Voir les grilles de qualification
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Installation
// ---------------------------------------------------------------------------

const ShareIcon = () => (
  <svg
    viewBox="0 0 24 24"
    className="size-6"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);
const MenuIcon = () => (
  <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="12" cy="19" r="2" />
  </svg>
);

export function Install() {
  return (
    <section
      aria-labelledby="installer"
      className="flex flex-col gap-5 bg-surface-sunken px-4 pt-10 pb-11"
    >
      <Title id="installer">Sans passer par un store</Title>
      <Lead>
        Elle s'installe depuis le navigateur. Sur iPhone, c'est ce qui active les notifications.
      </Lead>
      <div className="grid grid-cols-2 gap-2.5">
        {[
          {
            os: "iPhone",
            app: "Safari",
            icon: <ShareIcon />,
            steps: ["Partager", "Sur l'écran d'accueil"],
          },
          {
            os: "Android",
            app: "Chrome",
            icon: <MenuIcon />,
            steps: ["Menu", "Installer l'application"],
          },
        ].map((d) => (
          <div key={d.os} className="flex flex-col gap-3 rounded-lg bg-surface p-4">
            <span className="flex items-center justify-between">
              <span className="flex flex-col">
                <span className="text-base font-bold">{d.os}</span>
                <span className="text-[0.8125rem] text-text-muted">{d.app}</span>
              </span>
              <span className="grid size-11 place-items-center rounded-full bg-ink text-on-ink">
                {d.icon}
              </span>
            </span>
            <ol className="flex flex-col gap-1.5 border-t border-line pt-3 text-[0.9375rem]">
              {d.steps.map((step, i) => (
                <li key={step} className="flex gap-2">
                  <span className="font-bold text-level-dep">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <DiscoverActions tone="light" withSearch={false} />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Confiance et clubs
// ---------------------------------------------------------------------------

const Check = () => (
  <span
    className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-level-dep text-ink"
    aria-hidden="true"
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);

export function Trust() {
  return (
    <section
      aria-labelledby="confiance"
      className="flex flex-col gap-5 bg-surface px-4 pt-10 pb-11"
    >
      <Title id="confiance">Rien de plus que ce qui est public</Title>
      <ul className="flex flex-col gap-3.5">
        {[
          "Uniquement les données publiques de la FFN.",
          "Fiches de nageurs absentes des moteurs de recherche.",
          "Retrait d'une fiche sur simple demande d'un parent.",
        ].map((t) => (
          <li key={t} className="flex gap-3 text-base leading-snug font-semibold">
            <Check />
            {t}
          </li>
        ))}
      </ul>
      <Link
        href="/confidentialite"
        className="self-start text-[0.9375rem] font-bold underline underline-offset-4"
      >
        Mentions légales et confidentialité
      </Link>
    </section>
  );
}

export function Clubs() {
  return (
    <section
      aria-labelledby="club"
      className="flex flex-col gap-5 bg-level-reg px-4 pt-10 pb-11 text-on-ink"
    >
      <Title id="club" light>
        Entraîneur, nageur ?
      </Title>
      <Lead light>
        <span className="text-on-ink">
          Envoyez cette app à vos proches avant la prochaine compétition, qu'ils la vivent avec
          vous.
        </span>
      </Lead>
      <div className="[&_button]:bg-surface [&_button]:text-ink">
        <SharePageButton />
      </div>
    </section>
  );
}
