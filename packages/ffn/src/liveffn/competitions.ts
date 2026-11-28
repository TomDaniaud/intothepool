import { z } from "zod";
import type { CompetitionSummary, Level } from "../models";
import { CompetitionSummarySchema } from "../models";
import { LIVEFFN_ORIGIN } from "../sources";
import { load } from "./dom";
import { clean, nullable, parseSlashDate, queryParam, toInt, validate } from "./text";

const LEVELS: Array<[string, Level]> = [
  ["N", "NATIONAL"],
  ["R", "REGIONAL"],
  ["D", "DEPARTEMENTAL"],
  ["I", "INTERNATIONAL"],
];

/** Liste des compétitions (page « en cours / à venir » ou « récemment terminés ») */
export function parseCompetitions(html: string, url?: string): CompetitionSummary[] {
  const $ = load(html);
  const competitions: CompetitionSummary[] = [];

  for (const [key, level] of LEVELS) {
    $(`.containeur_niveau${key}`).each((_, element) => {
      const block = $(element);
      const href =
        block.find(`.competition_nom${key} a`).attr("href") ?? block.find("a").attr("href");
      const id = queryParam(href, "competition");
      const info = clean(block.find(`.date${key}`).text());
      const dates = [...info.matchAll(/\d{2}\/\d{2}\/\d{4}/g)].map((m) => parseSlashDate(m[0]));
      const stats = info.match(/(\d+)\s*engagements?\s*\/\s*(\d+)\s*nageurs?/i);
      const image = block.find(".visuel_img img").attr("src");

      competitions.push({
        id: id ?? "",
        name: clean(block.find(`.competition_nom${key}`).text()),
        location: nullable(block.find(`.competition_lieu${key}`).text()),
        level,
        poolSize: toInt(block.find(`.bassin${key}`).text()),
        startDate: dates[0] ?? "",
        endDate: dates[1] ?? dates[0] ?? "",
        imageUrl: image ? new URL(image, LIVEFFN_ORIGIN).toString() : null,
        entryCount: stats ? Number(stats[1]) : null,
        swimmerCount: stats ? Number(stats[2]) : null,
      });
    });
  }

  return validate(z.array(CompetitionSummarySchema), competitions, "Liste des compétitions", url);
}
