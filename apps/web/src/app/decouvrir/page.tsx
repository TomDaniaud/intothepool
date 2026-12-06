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
  PhoneFrame,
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
 * Page de présentation, envoyée aux clubs et aux parents. Les visuels sont faits avec les vrais
 * composants de l'app (frise, cases, courbe) et les vraies courses de Nora Daniaud, majeure ;
 * aucune donnée réelle de nageur mineur : les autres sont fictifs ou anonymisés.
 */

const NAT = levelStyle("NATIONAL");

// ---------------------------------------------------------------------------
// Maquettes
// ---------------------------------------------------------------------------

/** Téléphone : la fiche d'une nageuse fictive le jour J, comme la vraie (en-tête, journée, frise) */
function PhoneMock() {
  return (
    <div className="relative mx-auto w-full max-w-[320px]">
      <PhoneFrame open dark>
        <div aria-hidden="true">
          <div className="flex flex-col gap-0.5 bg-[linear-gradient(180deg,var(--color-ink)_0%,var(--color-ink-deep)_100%)] px-4 pt-2 pb-4 text-on-ink">
            <span className="display-m uppercase">Nora Daniaud</span>
            <span className="text-[0.8125rem] text-on-ink-secondary">
              Meeting national de Lyon · 25 m
            </span>
          </div>
          <LiveStrip>Compétition en cours</LiveStrip>
          <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-1">
            <DayHeading day="Dimanche 22" />
          </div>
          <div className="pb-24">
            <TimelineRow
              time="10:11"
              dot="done"
              level={NAT}
              lineTop="bg-transparent"
              lineBottom="bg-ink"
              title="100 NL · Séries"
              detail="Série 7 · couloir 3"
              result={{ big: "56.93", small: "3e · +1.53", tone: "worse" }}
            />
            <TimelineRow
              time="11:25"
              dot="done"
              level={NAT}
              lineTop="bg-ink"
              lineBottom="bg-ink"
              title="100 4 Nages · Séries"
              detail="Série 4 · couloir 3"
              result={{ big: "1:07.71", small: "8e · −0.34", tone: "better" }}
            />
            <TimelineRow
              time="16:05"
              dot="next"
              level={NAT}
              lineTop="bg-ink"
              lineBottom="bg-transparent"
              title="200 NL · Séries"
              detail="Série 3 · couloir 5"
              note={
                <span>
                  <StatusBadge tone="live">Dans 20 min</StatusBadge>
                </span>
              }
            />
          </div>
        </div>
      </PhoneFrame>
      {/* La notification déborde du téléphone, comme sur l'écran verrouillé */}
      <div className="absolute inset-x-[-6px] bottom-5 min-[400px]:inset-x-[-28px]">
        <Notif title="Nora Daniaud nage à 16:05" body="200 NL · série 3 · couloir 5" when="15:45" />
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
            Nageur, compétition, club : tout au même endroit.
          </p>
          <SiteSearch placeholder="Un nageur, une compétition…" hideLabel />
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
