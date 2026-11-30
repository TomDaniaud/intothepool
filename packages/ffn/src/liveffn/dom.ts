import * as cheerio from "cheerio";
import { FfnError } from "../errors";

export type Doc = cheerio.CheerioAPI;

export function load(html: string): Doc {
  return cheerio.load(html);
}

/**
 * Alertes d'information, qui ne signifient pas que la compétition est fermée : ex. sur la page
 * du programme, « Le programme de la compétition (détail des séries/finales) n'est pas
 * disponible actuellement », affiché avant la réunion technique puis après la compétition
 * quand les séries n'ont jamais été publiées.
 */
const INFORMATION_ALERTS = [/programme de la comp[ée]tition .* n'est pas disponible/i];

/** LiveFFN affiche une boîte d'alerte quand une compétition n'est pas (ou plus) ouverte */
export function assertCompetitionOpen($: Doc, url?: string): void {
  const alerts = $("#boxAlert")
    .toArray()
    .map((element) => $(element).text().replace(/\s+/g, " ").trim());
  if (alerts.some((text) => !INFORMATION_ALERTS.some((re) => re.test(text)))) {
    throw new FfnError("COMPETITION_CLOSED", "La compétition n'est pas ouverte sur LiveFFN", {
      ...(url ? { url } : {}),
    });
  }
}

/** Sélection cheerio (type dérivé pour ne pas dépendre de domhandler) */
export type Selection = ReturnType<Doc>;
