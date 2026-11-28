import * as cheerio from "cheerio";
import { FfnError } from "../errors";

export type Doc = cheerio.CheerioAPI;

export function load(html: string): Doc {
  return cheerio.load(html);
}

/** LiveFFN affiche une boîte d'alerte quand une compétition n'est pas (ou plus) ouverte */
export function assertCompetitionOpen($: Doc, url?: string): void {
  if ($("#boxAlert").length > 0) {
    throw new FfnError("COMPETITION_CLOSED", "La compétition n'est pas ouverte sur LiveFFN", {
      ...(url ? { url } : {}),
    });
  }
}

/** Sélection cheerio (type dérivé pour ne pas dépendre de domhandler) */
export type Selection = ReturnType<Doc>;
