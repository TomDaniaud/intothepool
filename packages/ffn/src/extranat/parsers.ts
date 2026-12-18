import { z } from "zod";
import { FfnError } from "../errors";
import { load } from "../liveffn/dom";
import {
  clean,
  nullable,
  parseRaceLabel,
  parseSlashDate,
  parseTimeCs,
  queryParam,
  splitDisplayName,
  toInt,
  validate,
} from "../liveffn/text";
import type {
  CompetitionLevelCode,
  ExtranatSwimmer,
  Passage,
  Performance,
  SwimmerPerformances,
} from "../models";
import { ExtranatSwimmerSchema, SwimmerPerformancesSchema } from "../models";

// "Individu non trouvé !" arrive comme une entrée sans IUF : elle est ignorée
const RawHitSchema = z.object({
  iuf: z.string().optional(),
  ind: z.string(),
  clb: z.string().optional(),
});

/**
 * Réponse JSON de l'autocomplétion Extranat.
 * `ind` : "NOM Prénom (1990) H FRA - CLUB" (H = homme, F = femme)
 */
export function parseSwimmerSearch(json: string, url?: string): ExtranatSwimmer[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json || "[]");
  } catch (cause) {
    throw new FfnError("SOURCE_CHANGED", "Recherche Extranat : réponse non JSON", {
      ...(url ? { url } : {}),
      cause,
    });
  }
  const hits = validate(z.array(RawHitSchema), raw ?? [], "Recherche Extranat", url);
  const swimmers = hits.flatMap((hit) => {
    if (!hit.iuf) return [];
    const match = hit.ind.match(/^(.*?)\s*\((\d{4})\)\s*([HF])?\s*([A-Z]{3})?\s*(?:-\s*(.*))?$/);
    const gender = match?.[3] === "H" ? "M" : match?.[3] === "F" ? "F" : null;
    return {
      iuf: hit.iuf,
      ...splitDisplayName(match?.[1] ?? hit.ind),
      birthYear: match?.[2] ? Number(match[2]) : null,
      gender,
      nationality: nullable(match?.[4]),
      clubName: nullable(hit.clb ?? match?.[5]),
    };
  });
  return validate(z.array(ExtranatSwimmerSchema), swimmers, "Recherche Extranat", url);
}

/**
 * Temps de passage, dans l'infobulle du temps : une ligne « 50 m : 00:26.49 (00:26.49) » par
 * passage. L'arrivée est écartée, comme un passage incohérent (hors distance, temps qui recule).
 */
export function parsePassages(
  tooltip: string | undefined,
  raceDistance: number,
  timeCs: number,
): Passage[] {
  if (!tooltip) return [];
  const $ = load(tooltip);
  const passages: Passage[] = [];
  $("tr").each((_, element) => {
    const cells = $(element).children("td");
    const distance = toInt(cells.eq(0).text());
    const cumulativeCs = parseTimeCs(cells.eq(1).text());
    const last = passages.at(-1);
    if (!distance || !cumulativeCs || distance >= raceDistance || cumulativeCs >= timeCs) return;
    if (last && (distance <= last.distance || cumulativeCs <= last.cumulativeCs)) return;
    passages.push({ distance, cumulativeCs });
  });
  return passages;
}

const LEVELS: CompetitionLevelCode[] = ["INT", "NAT", "ZON", "REG", "DEP"];

/** Historique des performances d'un nageur dans un bassin (onglet « Performances » d'Extranat) */
export function parsePerformances(html: string, url?: string): SwimmerPerformances {
  const $ = load(html);
  const header = $("h5").first();
  // Numéro inconnu : Extranat rend la page d'un nageur sans nom, titrée « [] »
  if (header.length === 0 || clean(header.text()) === "[]")
    throw new FfnError("NOT_FOUND", "Nageur introuvable sur Extranat", { ...(url ? { url } : {}) });

  const headerText = clean(header.text());
  const headerMatch = headerText.match(/^(.*?)\s*\((\d{4})\)\s*([A-Z]{3})?/);
  const gender =
    header.find(".fa-venus").length > 0 ? "F" : header.find(".fa-mars").length > 0 ? "M" : null;
  const iuf = headerText.match(/\[(-?\d+)\]/)?.[1] ?? queryParam(url, "idrch_id") ?? "";
  const total = toInt(header.parent().find("p b").first().text());

  const performances: Performance[] = [];
  let race = null as ReturnType<typeof parseRaceLabel>["race"];
  let poolSize: 25 | 50 | null = null;

  $("table tr").each((_, element) => {
    const row = $(element);
    const section = row.children("th[colspan]");
    if (section.length > 0) {
      const paragraphs = section.find("p");
      race = parseRaceLabel(paragraphs.eq(0).text()).race;
      const pool = toInt(paragraphs.eq(1).text());
      poolSize = pool === 25 || pool === 50 ? pool : null;
      return;
    }
    const cells = row.children("td");
    if (!race || !poolSize || cells.length < 8) return;
    const timeCs = parseTimeCs(cells.eq(0).text());
    const date = parseSlashDate(clean(cells.eq(4).text()));
    if (timeCs === null || !date) return;
    const location = cells.eq(3).find("p");
    const levelText = clean(cells.eq(5).text()).replace(/[[\]]/g, "");
    const link = cells.eq(6).find("a").attr("href");
    performances.push({
      race,
      poolSize,
      timeCs,
      age: toInt(cells.eq(1).text()),
      points: toInt(cells.eq(2).text()),
      city: nullable(location.eq(0).text()),
      country: nullable(location.eq(1).text().replace(/[()]/g, "")),
      date,
      level: (LEVELS as string[]).includes(levelText)
        ? (levelText as CompetitionLevelCode)
        : "OTHER",
      competitionId: queryParam(link, "idcpt"),
      eventId: queryParam(link, "idepr"),
      clubName: nullable(cells.eq(7).text()),
      splits: parsePassages(
        cells.eq(0).find("[data-tippy-content]").attr("data-tippy-content"),
        race.distance,
        timeCs,
      ),
    });
  });

  const pools = new Set(performances.map((p) => p.poolSize));
  return validate(
    SwimmerPerformancesSchema,
    {
      swimmer: {
        iuf,
        ...splitDisplayName(headerMatch?.[1] ?? headerText),
        birthYear: headerMatch?.[2] ? Number(headerMatch[2]) : null,
        gender,
        nationality: nullable(headerMatch?.[3]),
      },
      poolSize: pools.size === 1 ? [...pools][0] : (toInt(queryParam(url, "idbas")) ?? 50),
      totalPerformances: total,
      performances,
    },
    "Performances Extranat",
    url,
  );
}
