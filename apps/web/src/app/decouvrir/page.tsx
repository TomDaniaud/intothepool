import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteSearch } from "@/components/site-search";
import { Sparkline } from "@/components/sparkline";
import { TimelineRow } from "@/components/timeline-row";
import {
  cardClass,
  DAY_ASIDE,
  DayHeading,
  ITEM_TITLE,
  LiveStrip,
  levelStyle,
  StatusBadge,
  Tile,
  Tiles,
} from "@/components/ui";
import { breadcrumbs, keywords, ORGANIZATION_ID } from "@/lib/seo";
import { absoluteUrl, JsonLd } from "@/lib/site";
import { DiscoverActions, SharePageButton } from "./actions";

const DESCRIPTION =
  "Nageur ou parent, ne ratez plus une seule course FFN : heure, série, couloir, temps et place en direct, notifications et progression de la saison. Gratuit, sans publicité.";

export const metadata: Metadata = {
  title: "Découvrir l'app",
  description: DESCRIPTION,
  alternates: { canonical: "/decouvrir" },
  keywords: keywords(
    "application natation",
    "app résultats natation",
    "suivre un nageur",
    "notifications compétition natation",
    "heure de passage natation",
    "parent nageur",
  ),
  openGraph: {
    type: "website",
    url: "/decouvrir",
    siteName: "Intothepool",
    locale: "fr_FR",
    title: "Intothepool · Ne ratez plus une seule course FFN",
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
};

/*
 * Page de présentation, envoyée aux clubs et aux parents. Les visuels sont des maquettes faites
 * avec les vrais composants de l'app (frise, cases, courbe) et des nageurs fictifs : aucune donnée
 * réelle de nageur mineur.
 */

const REG = levelStyle("REGIONAL");

// ---------------------------------------------------------------------------
// Petits morceaux de mise en page
// ---------------------------------------------------------------------------

/** Section : titre en capitales, une phrase au plus, puis le contenu */
function Section({
  id,
  title,
  lead,
  children,
  tone = "light",
}: {
  id: string;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
  tone?: "light" | "sunken" | "ink";
}) {
  const bg =
    tone === "ink" ? "bg-ink text-on-ink" : tone === "sunken" ? "bg-surface-sunken" : "bg-surface";
  return (
    <section aria-labelledby={id} className={`flex flex-col gap-4 px-4 py-9 ${bg}`}>
      <div className="flex flex-col gap-2">
        <h2 id={id} className="display-l uppercase">
          {title}
        </h2>
        {lead ? (
          <p
            className={`text-base leading-relaxed ${tone === "ink" ? "text-on-ink-secondary" : "text-ink"}`}
          >
            {lead}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** Ligne de bénéfice : une pastille de couleur et une phrase courte */
function Point({ color, children }: { color: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={`mt-[7px] size-2.5 shrink-0 rounded-full ${color}`} aria-hidden="true" />
      <span className="text-base leading-relaxed font-semibold">{children}</span>
    </li>
  );
}

/** Notification façon écran verrouillé (texte au format des vraies notifications) */
function Notif({ title, body, when }: { title: string; body: string; when: string }) {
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

// ---------------------------------------------------------------------------
// Maquettes
// ---------------------------------------------------------------------------

/** Téléphone : la fiche d'une nageuse fictive le jour J, comme la vraie (en-tête, journée, frise) */
function PhoneMock() {
  return (
    <div className="relative mx-auto w-full max-w-[320px]">
      <div
        className="overflow-hidden rounded-t-[2.25rem] border-[10px] border-b-0 border-ink-raised-3 bg-surface text-ink shadow-[0_-8px_60px_rgba(0,191,179,0.18)]"
        aria-hidden="true"
      >
        <div className="flex justify-center bg-ink pt-2 pb-1">
          <span className="h-[18px] w-[86px] rounded-full bg-black/60" />
        </div>
        <div className="flex flex-col gap-0.5 bg-[linear-gradient(180deg,var(--color-ink)_0%,var(--color-ink-deep)_100%)] px-4 pt-2 pb-4 text-on-ink">
          <span className="display-m uppercase">Léa Martin</span>
          <span className="text-[0.8125rem] text-on-ink-secondary">
            Régional d'hiver · Bellerive · 25 m
          </span>
        </div>
        <LiveStrip>Compétition en cours</LiveStrip>
        <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-1">
          <DayHeading day="Samedi 14" aside="Ouverture 08h30" />
        </div>
        <div className="pb-24">
          <TimelineRow
            time="09:14"
            dot="done"
            level={REG}
            lineTop="bg-transparent"
            lineBottom="bg-ink"
            title="50 NL · Séries"
            detail="Série 4 · couloir 3"
            result={{ big: "31.84", small: "5e · −0.42", tone: "better" }}
          />
          <TimelineRow
            time="10:42"
            dot="next"
            level={REG}
            lineTop="bg-ink"
            lineBottom="bg-ink"
            title="100 Dos · Séries"
            detail="Série 3 · couloir 5"
            note={
              <span>
                <StatusBadge tone="live">Dans 20 min</StatusBadge>
              </span>
            }
          />
          <TimelineRow
            time="16:48"
            dot="potential"
            level={REG}
            lineTop="bg-ink"
            lineBottom="bg-transparent"
            title="100 Dos · Finale"
            detail="Finale potentielle"
          />
        </div>
      </div>
      {/* La notification déborde du téléphone, comme sur l'écran verrouillé */}
      <div className="absolute inset-x-[-6px] bottom-5 min-[400px]:inset-x-[-28px]">
        <Notif title="Léa Martin nage à 10:42" body="100 Dos · série 3 · couloir 5" when="10:22" />
      </div>
    </div>
  );
}

/** Carte à partager (format story 9:16), réduite, sur le modèle de la vraie carte */
function StoryCardMock() {
  return (
    <div
      className="flex aspect-[9/16] w-[164px] shrink-0 flex-col bg-ink text-on-ink shadow-[0_18px_40px_rgba(14,31,51,0.35)]"
      aria-hidden="true"
    >
      <span className="h-1.5 bg-level-nat" />
      <div className="flex flex-1 flex-col px-3.5 pt-4">
        <div className="flex items-center justify-between">
          <span className="bg-level-nat px-1.5 py-0.5 text-[0.5rem] font-extrabold uppercase tracking-wider">
            National
          </span>
          <span className="text-[0.5rem] text-on-ink-muted">15 nov.</span>
        </div>
        <span className="mt-5 font-display text-[1.375rem] leading-[0.92] font-extrabold">
          Hugo
        </span>
        <span className="font-display text-[1.625rem] leading-[0.92] font-extrabold">LEMOINE</span>
        <span className="mt-3.5 font-display text-[0.875rem] font-extrabold">200 4 NAGES</span>
        <span className="text-[0.5625rem] text-on-ink-secondary">Finale A · 15 ans</span>
        <span className="mt-2.5 font-display text-[2.875rem] leading-[0.9] font-extrabold tracking-tight">
          2:21.06
        </span>
        <div className="mt-2.5 flex gap-px">
          <span className="flex flex-col bg-medal-silver px-2 py-1 text-ink">
            <span className="font-display text-[1.125rem] leading-none font-extrabold">2e</span>
            <span className="text-[0.4375rem]">médaille d'argent</span>
          </span>
          <span className="flex flex-col bg-ink-raised-3 px-2 py-1">
            <span className="font-display text-[1.125rem] leading-none font-extrabold">684</span>
            <span className="text-[0.4375rem] text-on-ink-secondary">points</span>
          </span>
        </div>
        <span className="mt-1.5 flex items-center justify-between bg-medal-gold px-2 py-1 font-display text-[0.6875rem] font-extrabold text-ink uppercase">
          Record personnel <span>−1.84</span>
        </span>
        <span className="mt-px flex flex-col bg-level-nat px-2 py-1">
          <span className="font-display text-[0.6875rem] font-extrabold uppercase">Qualifié</span>
          <span className="text-[0.4375rem]">Championnats de France</span>
        </span>
        <span className="mt-auto pb-3 font-display text-[0.5625rem] font-extrabold tracking-widest text-on-ink-muted uppercase">
          Intothepool
        </span>
      </div>
    </div>
  );
}

const CURVE = [
  { date: "2025-10-12", timeCs: 7412, personalBest: false },
  { date: "2025-11-23", timeCs: 7365, personalBest: true },
  { date: "2026-01-18", timeCs: 7298, personalBest: true },
  { date: "2026-02-15", timeCs: 7334, personalBest: false },
  { date: "2026-03-29", timeCs: 7241, personalBest: true },
  { date: "2026-05-17", timeCs: 7180, personalBest: true },
  { date: "2026-06-21", timeCs: 7206, personalBest: false },
  { date: "2026-10-11", timeCs: 7155, personalBest: true },
  { date: "2026-11-15", timeCs: 7102, personalBest: true },
];

/** Progression d'une épreuve, comme l'aperçu de la fiche : courbe, record, écart à la grille */
function ProgressionMock() {
  return (
    <div className={`gap-2 ${cardClass()}`} aria-hidden="true">
      <span className="flex items-baseline justify-between gap-3">
        <span className={ITEM_TITLE}>
          100 Brasse<span className="text-text-muted"> · 25 m</span>
        </span>
        <span className="figure-s">1:11.02</span>
      </span>
      <Sparkline points={CURVE} />
      <span className="text-xs text-text-muted">
        Record le 15 nov. 2026 ·{" "}
        <span className="font-bold text-level-nat">0.94 s à gagner pour les France</span>
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const NOTIFS: { moment: string; title: string; body: string; when: string }[] = [
  {
    moment: "La veille",
    title: "Demain à Bellerive : Léa Martin",
    body: "50 NL 09:14 · 100 Dos 10:42",
    when: "ven. 19:00",
  },
  {
    moment: "Une heure avant",
    title: "Léa Martin nage à 10:42",
    body: "100 Dos · série 3 · couloir 5",
    when: "10:22",
  },
  {
    moment: "Juste après",
    title: "Léa Martin : 1:14.37 · record personnel",
    body: "100 Dos · Séries · 2e · −0.81 sur son record",
    when: "10:46",
  },
];

export default function DiscoverPage() {
  return (
    <main className="overflow-hidden">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: "Intothepool",
          url: absoluteUrl("/"),
          description: DESCRIPTION,
          applicationCategory: "SportsApplication",
          operatingSystem: "iOS, Android, Web",
          inLanguage: "fr-FR",
          browserRequirements: "Navigateur récent ; installable sur l'écran d'accueil",
          offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
          featureList: [
            "Engagements, séries et couloirs des compétitions FFN",
            "Résultats et classements en direct",
            "Notifications avant chaque course et à chaque résultat",
            "Suivi de nageurs et progression de la saison",
            "Grilles de qualification aux championnats de France",
            "Cartes de résultat à partager en story",
          ],
          screenshot: absoluteUrl("/decouvrir/opengraph-image"),
          publisher: { "@id": ORGANIZATION_ID },
        }}
      />
      <JsonLd data={breadcrumbs([{ name: "Découvrir l'app", path: "/decouvrir" }])} />
      {/* -------------------------------------------------------------- Promesse */}
      <header className="relative bg-ink text-on-ink">
        {/* Lignes d'eau : les couloirs du bassin en fond, discrets */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(90deg,transparent_0,transparent_calc(12.5%-2px),#ffffff_calc(12.5%-2px),#ffffff_12.5%)]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 px-4 pt-9 pb-8">
          <h1 className="font-display text-[3.25rem] leading-[0.88] font-extrabold uppercase min-[420px]:text-[4rem]">
            Ne ratez plus <span className="text-level-dep">une seule</span> course FFN
          </h1>
          <p className="text-[1.0625rem] leading-relaxed text-on-ink-secondary">
            Heure, série, couloir, résultat en direct.
          </p>
          <SiteSearch placeholder="Un nageur, une compétition…" />
          <DiscoverActions withSearch={false} />
        </div>
        <div className="relative px-4">
          <PhoneMock />
        </div>
      </header>

      {/* -------------------------------------------------------------- Preuves rapides */}
      <Tiles columns="repeat(3, minmax(0, 1fr))">
        {[
          { big: "0 €", small: "sans pub" },
          { big: "Direct", small: "LiveFFN" },
          { big: "2 gestes", small: "pour l'installer" },
        ].map((t) => (
          <Tile
            key={t.big}
            big={t.big}
            small={t.small}
            className="bg-tile"
            bigClassName="display-s uppercase"
            smallClassName="text-text-secondary"
          />
        ))}
      </Tiles>

      {/* -------------------------------------------------------------- Le jour J */}
      <Section id="jour-j" title="Toute sa journée sur une frise">
        <ul className="flex flex-col gap-3">
          <Point color="bg-level-reg">Ses courses, l'heure, la série, le couloir.</Point>
          <Point color="bg-signal-live">Son temps et sa place dès l'arrivée.</Point>
          <Point color="bg-level-nat">Ses finales possibles, prévues d'avance.</Point>
        </ul>
      </Section>

      {/* -------------------------------------------------------------- Notifications */}
      <Section id="notifications" tone="ink" title="Le téléphone vibre au bon moment">
        <ol className="flex flex-col gap-4">
          {NOTIFS.map((n) => (
            <li key={n.moment} className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-on-ink-muted">{n.moment}</span>
              <Notif title={n.title} body={n.body} when={n.when} />
            </li>
          ))}
        </ol>
      </Section>

      {/* -------------------------------------------------------------- Moments */}
      <Section id="moments" tone="sunken" title="Ses exploits, prêts à partager">
        <div className="flex items-center gap-5">
          <StoryCardMock />
          <ul className="flex flex-col gap-3">
            <Point color="bg-medal-gold">Médailles, records, qualifs : repérés tout seuls.</Point>
            <Point color="bg-level-nat">Une carte au format story.</Point>
          </ul>
        </div>
      </Section>

      {/* -------------------------------------------------------------- Progression */}
      <Section
        id="progression"
        title="Voir le chemin parcouru"
        lead="Ses temps, ses records et ce qui lui manque pour les France."
      >
        <ProgressionMock />
        <Link
          href="/qualifications"
          className="self-start text-[0.9375rem] font-bold underline underline-offset-4"
        >
          Voir les grilles de qualification
        </Link>
      </Section>

      {/* -------------------------------------------------------------- Installation */}
      <Section
        id="installer"
        tone="sunken"
        title="Sans passer par un store"
        lead="S'installe depuis le navigateur, en deux gestes."
      >
        <div className="grid gap-2 min-[420px]:grid-cols-2">
          {[
            { os: "iPhone · Safari", steps: ["Bouton Partager", "Sur l'écran d'accueil"] },
            { os: "Android · Chrome", steps: ["Menu ⋮", "Installer l'application"] },
          ].map((d) => (
            <div key={d.os} className={`gap-1.5 bg-surface ${cardClass()}`}>
              <span className={DAY_ASIDE}>{d.os}</span>
              <ol className="flex flex-col gap-1 text-[0.9375rem]">
                {d.steps.map((step, i) => (
                  <li key={step}>
                    <strong>{i + 1}.</strong> {step}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <DiscoverActions tone="light" withSearch={false} />
      </Section>

      {/* -------------------------------------------------------------- Confiance */}
      <Section id="confiance" title="Rien de plus que ce qui est public">
        <ul className="flex flex-col gap-3">
          <Point color="bg-ink">Données publiques de la FFN.</Point>
          <Point color="bg-ink">Fiches de nageurs absentes des moteurs de recherche.</Point>
          <Point color="bg-ink">Retrait d'une fiche sur simple demande.</Point>
        </ul>
        <Link
          href="/confidentialite"
          className="self-start text-[0.9375rem] font-bold underline underline-offset-4"
        >
          Mentions légales et confidentialité
        </Link>
      </Section>

      {/* -------------------------------------------------------------- Clubs */}
      <Section
        id="club"
        tone="sunken"
        title="Pour les clubs"
        lead="Envoyez cette page aux familles avant la prochaine compétition."
      >
        <SharePageButton />
      </Section>

      {/* -------------------------------------------------------------- Dernier appel */}
      <section
        aria-labelledby="pret"
        className="relative flex flex-col gap-5 bg-ink px-4 pt-11 pb-12 text-on-ink"
      >
        <span className="absolute inset-x-0 bottom-0 grid h-1.5 grid-cols-4" aria-hidden="true">
          <span className="bg-level-dep" />
          <span className="bg-level-reg" />
          <span className="bg-level-nat" />
          <span className="bg-level-int" />
        </span>
        <h2 id="pret" className="display-l uppercase">
          Prêt pour la prochaine compétition ?
        </h2>
        <SiteSearch placeholder="Un nageur, une compétition…" />
        <DiscoverActions withSearch={false} />
      </section>
    </main>
  );
}
