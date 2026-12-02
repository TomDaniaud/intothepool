"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useEffect } from "react";
import { isAudienceOff } from "@/lib/audience-off";
import { fetchMe } from "@/lib/me";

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
 * Les navigateurs de superadministrateurs sont ignorés (voir lib/audience-off.ts).
 */
export function Audience() {
  // Une vérification du compte par session de navigation, sur n'importe quelle page : si c'est un
  // superadministrateur, son navigateur est marqué et la suite de ses visites n'est plus comptée
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("itp-me-checked")) return;
      window.sessionStorage.setItem("itp-me-checked", "1");
    } catch {
      // stockage refusé : la vérification se fera à chaque page, sans conséquence
    }
    void fetchMe();
  }, []);
  return (
    <>
      <Analytics
        beforeSend={(event) =>
          isAudienceOff() ? null : { ...event, url: anonymizeUrl(event.url) }
        }
      />
      <SpeedInsights
        beforeSend={(event) =>
          isAudienceOff() ? null : { ...event, url: anonymizeUrl(event.url) }
        }
      />
    </>
  );
}
