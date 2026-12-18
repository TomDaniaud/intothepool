/**
 * Classement d'un club sur Extranat (`nat_rankings.php?go=clb`) : toutes les épreuves individuelles
 * d'une saison, d'un bassin et d'un genre, chaque nageur avec ses rangs français. Dès 12 ans.
 */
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
import { type ClubRanking, type ClubRankingQuery, ClubRankingSchema } from "../models";

export function clubRankingParams(q: ClubRankingQuery): string {
  if (!/^\d+$/.test(q.clubId)) throw new FfnError("NOT_FOUND", `Club invalide : "${q.clubId}"`);
  return new URLSearchParams({
    idact: "nat",
    idopt: "sai",
    go: "clb",
    idsai: String(q.season),
    idbas: String(q.poolSize),
    idsex: q.gender === "M" ? "1" : "2",
    idclb: q.clubId,
  }).toString();
}

export function parseClubRanking(html: string, url?: string): ClubRanking {
  const $ = load(html);
  const rows: ClubRanking["rows"] = [];
  let region: string | null = null;
  let department: string | null = null;
  let race: ReturnType<typeof parseRaceLabel>["race"] = null;
  $("table tr").each((_, element) => {
    const row = $(element);
    const cells = row.children("td");
    const who = cells.find("a[href*='idrch_id=']").first();
    if (who.length === 0) {
      // « 50 Nage Libre Messieurs - Saison : 2026 - Bassin : 25m » ouvre chaque épreuve
      const label = clean(row.text()).match(/^\d+ .+? (?:dames|messieurs)\b/i)?.[0];
      if (label) race = parseRaceLabel(label).race;
      return;
    }
    const iuf = queryParam(who.attr("href"), "idrch_id");
    const timeCs = parseTimeCs(cells.eq(2).text());
    if (!race || !iuf || !/^\d+$/.test(iuf) || timeCs === null) return;
    const name = clean(who.text()).match(/^(.*?)\s*\((\d{4})\/\d+ ans\)/);
    const ranks = parseAllRanks(cells.find("p[data-tippy-content]").attr("data-tippy-content"));
    region ??= ranks.region;
    department ??= ranks.department;
    rows.push({
      iuf,
      ...splitDisplayName(name?.[1] ?? who.text()),
      birthYear: name?.[2] ? Number(name[2]) : null,
      distance: race.distance,
      stroke: race.stroke,
      timeCs,
      points: toInt(cells.eq(5).text()),
      city: nullable(clean(cells.eq(3).text()).replace(/\s*\([A-Z]{3}\)$/, "")),
      date: parseSlashDate(clean(cells.eq(4).text())),
      rank: ranks.rank,
      ageRank: ranks.ageRank,
    });
  });
  // Club sans classé : le formulaire est là, sans un seul nageur. Sinon, la page a changé
  if (rows.length === 0 && ($("#idclb").length === 0 || html.includes("idrch_id=")))
    throw new FfnError("SOURCE_CHANGED", "Classement d'un club : tableau introuvable", {
      ...(url ? { url } : {}),
    });
  return validate(ClubRankingSchema, { region, department, rows }, "Classement d'un club", url);
}

/** « Rang national par catégories → 4e : 17 ans » ; « -- » quand la FFN ne classe pas l'âge */
function parseAllRanks(tooltip: string | undefined) {
  const out = {
    region: null as string | null,
    department: null as string | null,
    rank: null as number | null,
    ageRank: null as number | null,
  };
  if (!tooltip) return out;
  const $ = load(tooltip);
  $("p").each((_, el) => {
    const text = clean($(el).text().replace(/\\/g, ""));
    const rank = text.match(/→\s*(\d+)/)?.[1];
    if (/^Rang national/.test(text)) {
      if (/par cat/.test(text)) out.ageRank = rank ? Number(rank) : null;
      else out.rank = rank ? Number(rank) : null;
    } else if (/^Rang r[ée]g/.test(text)) out.region ??= text.match(/\((.+?)\)/)?.[1] ?? null;
    else if (/^Rang d[ée]p/.test(text)) out.department ??= text.match(/\((.+?)\)/)?.[1] ?? null;
  });
  return out;
}
