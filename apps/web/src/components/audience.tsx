"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

/**
 * Adresse envoyée à la mesure d'audience, sans donnée sur un nageur : beaucoup sont mineurs.
 * Le numéro de licence (fiche, carte de résultat) est remplacé par un gabarit, et la partie
 * après « ? » (recherche tapée, page de retour) est retirée. Compétitions et clubs restent.
 */
export function anonymizeUrl(url: string): string {
  const u = new URL(url);
  u.pathname = u.pathname
    .replace(/^\/nageur\/[^/]+\/[^/]+/, "/nageur/[iuf]/[competitionId]")
    .replace(/^\/nageur\/[^/]+$/, "/nageur/[iuf]")
    .replace(/^\/carte\/[^/]+/, "/carte/[resultId]");
  u.search = "";
  u.hash = "";
  return u.toString();
}

/**
 * Mesure d'audience et de rapidité de Vercel : sans cookie ni identifiant stocké sur l'appareil,
 * donc sans bandeau de consentement. Inactives hors de Vercel (en local, rien n'est envoyé).
 */
export function Audience() {
  return (
    <>
      <Analytics beforeSend={(event) => ({ ...event, url: anonymizeUrl(event.url) })} />
      <SpeedInsights beforeSend={(event) => ({ ...event, url: anonymizeUrl(event.url) })} />
    </>
  );
}
