import type { Gender, SwimmerEntries, SwimmerEntry } from "../models";
import { SwimmerEntriesSchema } from "../models";
import { assertCompetitionOpen, load } from "./dom";
import {
  clean,
  isoDate,
  nullable,
  parseClock,
  parseFrenchDate,
  parseRaceLabel,
  parseTimeCs,
  splitDisplayName,
  toInt,
  validate,
} from "./text";

export interface ParseEntriesOptions {
  /** Année de la compétition : LiveFFN n'affiche que le jour et le mois sur cette page */
  year?: number;
}

/**
 * Série : LiveFFN affiche « série 0 couloir 0 » tant que l'engagé n'est pas placé
 * (relais composé plus tard, par exemple) ; c'est alors inconnu.
 */
function heatNumber(text: string): number | null {
  const n = toInt(text);
  return n !== null && n > 0 ? n : null;
}

/** Couloir : le 0 est un vrai couloir dans certaines piscines, sauf si la série est inconnue */
function laneNumber(text: string, heat: number | null): number | null {
  const n = toInt(text);
  return heat !== null && n !== null && n >= 0 ? n : null;
}

/** Engagements d'un nageur dans une compétition (individuels et relais) */
export function parseSwimmerEntries(
  html: string,
  options: ParseEntriesOptions = {},
  url?: string,
): SwimmerEntries {
  const $ = load(html);
  assertCompetitionOpen($, url);
  const table = $("table.tableau").first();

  // En-tête : "NOM Prénom (2010) FRA - CLUB" ; la classe indique le genre (1 = homme, 2 = femme)
  const header = table.find("td[class^='resStructureIndividu']").first();
  const headerClass = header.attr("class") ?? "";
  const gender: Gender | null = headerClass.endsWith("1")
    ? "M"
    : headerClass.endsWith("2")
      ? "F"
      : null;
  const headerMatch = clean(header.text()).match(
    /^(.*?)\s*\((\d{4})\)\s*([A-Z]{3})?\s*(?:-\s*(.*))?$/,
  );
  const name = splitDisplayName(headerMatch?.[1] ?? header.text());

  const entries: SwimmerEntry[] = [];
  table.find("tr.survol").each((_, element) => {
    const row = $(element);
    const label = clean(row.find("td").first().text());
    const date = parseFrenchDate(row.find(".startlist_date").text());
    const year = date?.year ?? options.year ?? null;
    const heat = heatNumber(row.find(".startlist_serie").text());
    entries.push({
      label,
      race: parseRaceLabel(label).race,
      relayLeg: toInt(row.find(".resStructureRelayeur").text()),
      heat,
      lane: laneNumber(row.find(".startlist_couloir").text(), heat),
      entryTimeCs: parseTimeCs(row.find(".temps").text()),
      day: date?.day ?? null,
      month: date?.month ?? null,
      date: date && year ? isoDate(year, date.month, date.day) : null,
      time: parseClock(row.find(".startlist_horaire").text()),
    });
  });

  return validate(
    SwimmerEntriesSchema,
    {
      swimmer: {
        ...name,
        birthYear: headerMatch?.[2] ? Number(headerMatch[2]) : null,
        nationality: nullable(headerMatch?.[3]),
        structureName: nullable(headerMatch?.[4]),
        gender,
      },
      entries,
    },
    "Engagements du nageur",
    url,
  );
}
