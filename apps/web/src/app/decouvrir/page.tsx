import type { Metadata } from "next";
import { SiteSearch } from "@/components/site-search";
import { TimelineRow } from "@/components/timeline-row";
import { DayHeading, LiveStrip, levelStyle, StatusBadge } from "@/components/ui";
import { breadcrumbs, keywords, ORGANIZATION_ID } from "@/lib/seo";
import { absoluteUrl, JsonLd } from "@/lib/site";
import { DiscoverActions } from "./actions";
import {
  Clubs,
  Figures,
  Install,
  LaneRope,
  Moments,
  Notif,
  Notifications,
  Progression,
  RaceDay,
  Trust,
} from "./sections";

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

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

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
        </div>
        <div className="relative px-4">
          <PhoneMock />
        </div>
      </header>

      <Figures />
      <RaceDay />
      <Notifications />
      <Moments />
      <Progression />
      <Install />
      <Trust />
      <Clubs />

      {/* -------------------------------------------------------------- Dernier appel */}
      <section aria-labelledby="pret" className="relative bg-ink text-on-ink">
        <LaneRope />
        <div className="flex flex-col gap-5 px-4 pt-10 pb-12">
          <h2
            id="pret"
            className="font-display text-[2.125rem] leading-[1.02] font-extrabold tracking-[-0.02em] uppercase"
          >
            Prêt pour la prochaine compétition ?
          </h2>
          <SiteSearch placeholder="Un nageur, une compétition…" />
          <DiscoverActions withSearch={false} />
        </div>
      </section>
    </main>
  );
}
