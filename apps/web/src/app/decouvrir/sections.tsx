/**
 * Sections commerciales de la page Découvrir, sous l'en-tête. Une idée tenue de haut en bas :
 * chaque section est un objet du bassin (tableau d'affichage, écran verrouillé, cartes story,
 * courbe et grille), séparées par des lignes d'eau. Nageurs, clubs et temps fictifs.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { DiscoverActions, SharePageButton } from "./actions";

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

const BOARD = [
  { lane: 1, name: "Chloé Bernard", time: "1:17.92", place: 6 },
  { lane: 2, name: "Inès Garcia", time: "1:16.40", place: 4 },
  { lane: 3, name: "Manon Petit", time: "1:15.03", place: 3 },
  { lane: 4, name: "Jade Roux", time: "1:13.88", place: 1 },
  { lane: 5, name: "Léa Martin", time: "1:14.37", place: 2, you: true },
  { lane: 6, name: "Emma Faure", time: "1:16.11", place: 5 },
  { lane: 7, name: "Lina Morel", time: "1:18.45", place: 7 },
];

/**
 * Résultats d'une série aux couleurs de l'app : en-tête encre en dégradé, lignes claires, la
 * nageuse suivie en surbrillance verte
 */
function Scoreboard() {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-lg bg-surface ring-1 ring-line shadow-[0_18px_36px_-22px_rgba(14,31,51,0.45)]"
    >
      <div className="flex items-baseline justify-between gap-3 bg-[linear-gradient(180deg,var(--color-ink)_0%,var(--color-ink-deep)_100%)] px-4 pt-3.5 pb-3 text-on-ink">
        <span className="text-[0.9375rem] font-bold">100 Dos Dames · Série 3</span>
        <span className="text-[0.8125rem] font-semibold text-on-ink-secondary tabular-nums">
          10:44
        </span>
      </div>
      <ol>
        {BOARD.map((r) => (
          <li
            key={r.lane}
            className={`grid grid-cols-[1.75rem_minmax(0,1fr)_auto_1.75rem] items-center gap-2 border-b border-line px-4 py-[7px] text-[0.9375rem] tabular-nums last:border-b-0 ${
              r.you ? "bg-level-dep-tint font-bold text-ink" : "text-ink"
            }`}
          >
            <span className={r.you ? "" : "text-text-muted"}>{r.lane}</span>
            <span className="truncate">{r.name}</span>
            <span className="font-semibold">{r.time}</span>
            <span className={`text-right ${r.you ? "" : "text-text-secondary"}`}>{r.place}</span>
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-3 border-t border-line bg-tile-soft px-4 py-2 text-[0.8125rem]">
        <span>Léa Martin · record personnel</span>
        <span className="font-bold text-better-text tabular-nums">−0.81</span>
      </div>
    </div>
  );
}

export function RaceDay() {
  return (
    <section aria-labelledby="jour-j" className="flex flex-col gap-5 bg-surface px-4 pt-10 pb-11">
      <Title id="jour-j">Le jour J, couloir par couloir</Title>
      <Lead>Ses courses, sa série, son couloir. Puis son temps et sa place dès l'arrivée.</Lead>
      <Scoreboard />
      <ul className="grid grid-cols-3 gap-3 pt-1">
        {[
          { big: "Heure", small: "et couloir de chaque course" },
          { big: "Temps", small: "et place, à l'arrivée" },
          { big: "Finales", small: "prévues dès le matin" },
        ].map((p) => (
          <li key={p.big} className="flex flex-col gap-0.5">
            <span className="text-base font-bold">{p.big}</span>
            <span className="text-[0.8125rem] leading-snug text-text-secondary">{p.small}</span>
          </li>
        ))}
      </ul>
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
  { title: "Demain à Bellerive : Léa Martin", body: "50 NL 09:14 · 100 Dos 10:42", when: "hier" },
  { title: "Léa Martin nage à 10:42", body: "100 Dos · série 3 · couloir 5", when: "10:22" },
  {
    title: "Léa Martin : 1:14.37 · record personnel",
    body: "100 Dos · 2e de sa série · −0.81",
    when: "10:46",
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
          Le téléphone vibre au bon moment
        </Title>
        <Lead light>La veille, une heure avant, et juste après sa course.</Lead>
        <div aria-hidden="true" className="flex flex-col items-center pt-3 pb-1">
          <span className="text-[0.9375rem] font-semibold text-on-ink-secondary">
            Samedi 14 décembre
          </span>
          <span className="font-display text-[4.5rem] leading-none font-semibold tracking-[-0.03em] tabular-nums">
            10:46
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
    first: "Hugo",
    last: "Lemoine",
    race: "200 4 Nages",
    round: "Finale A · 15 ans",
    time: "2:21.06",
    level: "National",
    levelBg: "bg-level-nat",
    badge: { label: "Médaille", value: "2e", bg: "bg-medal-silver", ink: "text-ink" },
  },
  {
    first: "Léa",
    last: "Martin",
    race: "100 Dos",
    round: "Séries · 14 ans",
    time: "1:14.37",
    level: "Régional",
    levelBg: "bg-level-reg",
    badge: { label: "Record perso", value: "−0.81", bg: "bg-medal-gold", ink: "text-ink" },
  },
  {
    first: "Nina",
    last: "Caron",
    race: "50 NL",
    round: "Finale · 16 ans",
    time: "27.48",
    level: "National",
    levelBg: "bg-level-nat",
    badge: { label: "Qualifiée", value: "France", bg: "bg-level-nat", ink: "text-on-ink" },
  },
];

export function Moments() {
  const [a, b, c] = STORIES as [Story, Story, Story];
  return (
    <section
      aria-labelledby="moments"
      className="flex flex-col gap-5 overflow-hidden bg-level-dep px-4 pt-10 pb-12 text-ink"
    >
      <Title id="moments">Ses exploits, prêts à partager</Title>
      <p className="text-[1.0625rem] leading-relaxed">
        Médailles, records, qualifications : l'app les repère et en fait une carte story.
      </p>
      {/* Éventail : la carte du milieu devant, les deux autres inclinées derrière */}
      <div className="relative flex h-[300px] items-center justify-center pt-2">
        <StoryCard s={b} className="absolute -translate-x-[88px] translate-y-3 -rotate-[9deg]" />
        <StoryCard s={c} className="absolute translate-x-[88px] translate-y-3 rotate-[9deg]" />
        <StoryCard s={a} className="relative z-10 scale-105" />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Progression : courbe et grille
// ---------------------------------------------------------------------------

const CURVE = [7412, 7365, 7298, 7334, 7241, 7180, 7206, 7155, 7102];
const GRID_CS = 7008;

/** Courbe d'une épreuve sur la saison : le temps descend, la grille des France en pointillé */
function ProgressionChart() {
  const W = 340;
  const H = 190;
  const top = 18;
  const bottom = 26;
  const [lo, hi] = [6960, 7440];
  const x = (i: number) => 8 + (i * (W - 70)) / (CURVE.length - 1);
  // Temps plus court = plus haut : la courbe monte vers la droite
  const y = (cs: number) => top + ((cs - lo) / (hi - lo)) * (H - top - bottom);
  const line = CURVE.map((cs, i) => `${i ? "L" : "M"}${x(i)},${y(cs)}`).join(" ");
  const area = `${line} L${x(CURVE.length - 1)},${H - bottom} L${x(0)},${H - bottom} Z`;
  const last = CURVE.length - 1;
  const bests = CURVE.map((cs, i) => CURVE.slice(0, i + 1).every((v) => v >= cs));
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="100 Brasse : de 1:14.12 à 1:11.02 sur la saison, 0.94 s au-dessus de la grille des championnats de France"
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
        Grille France 1:10.08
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
      {/* Écart à la grille, du dernier record à la ligne */}
      <line
        x1={x(last) + 14}
        x2={x(last) + 14}
        y1={y(GRID_CS) + 3}
        y2={y(CURVE[last] ?? 0) - 3}
        stroke="var(--color-level-nat)"
        strokeWidth={1.5}
      />
      <text
        x={x(last) + 20}
        y={(y(GRID_CS) + y(CURVE[last] ?? 0)) / 2 + 4}
        fontSize={12}
        fontWeight={800}
        fill="var(--color-level-nat)"
      >
        0.94 s
      </text>
      <text
        x={x(last) + 8}
        y={y(CURVE[last] ?? 0) + 26}
        fontSize={13}
        fontWeight={800}
        fill="var(--color-ink)"
      >
        1:11.02
      </text>
      <text x={0} y={H - 6} fontSize={11} fill="var(--color-text-muted)">
        oct.
      </text>
      <text x={x(last)} y={H - 6} fontSize={11} textAnchor="end" fill="var(--color-text-muted)">
        nov.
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
      <Title id="progression">Voir le chemin parcouru</Title>
      <Lead>Tous ses temps depuis Extranat, et ce qui lui manque pour les France.</Lead>
      <div className="flex flex-col gap-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-base font-bold">100 Brasse · 25 m</span>
          <span className="text-[0.8125rem] text-text-muted">saison 2026-2027</span>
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
        Entraîneur, dirigeant ?
      </Title>
      <Lead light>
        <span className="text-on-ink">
          Envoyez cette page aux familles du club avant la prochaine compétition.
        </span>
      </Lead>
      <div className="[&_button]:bg-surface [&_button]:text-ink">
        <SharePageButton />
      </div>
    </section>
  );
}
