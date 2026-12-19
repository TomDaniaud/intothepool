/**
 * Classements nationaux d'Extranat (`nat_rankings.php`) : les 100 premiers d'une épreuve pour une
 * saison, un bassin et un âge, avec le nombre total de nageurs classés.
 */
import { FfnError } from "../errors";
import { load } from "../liveffn/dom";
import {
  clean,
  nullable,
  parseSlashDate,
  parseTimeCs,
  queryParam,
  splitDisplayName,
  toInt,
  validate,
} from "../liveffn/text";
import {
  type Ranking,
  type RankingField,
  type RankingQuery,
  type RankingRow,
  RankingSchema,
} from "../models";
import { rankingArea } from "./areas";
import { parsePassages } from "./parsers";

/** Identifiants Extranat des épreuves dames ; messieurs : +50 */
const EVENT_IDS: Record<RankingQuery["stroke"], Record<number, number>> = {
  NL: { 50: 1, 100: 2, 200: 3, 400: 4, 800: 5, 1500: 6 },
  DOS: { 50: 11, 100: 12, 200: 13 },
  BRASSE: { 50: 21, 100: 22, 200: 23 },
  PAP: { 50: 31, 100: 32, 200: 33 },
  "4N": { 100: 40, 200: 41, 400: 42 },
};

/** Âges proposés par Extranat : par année de 12 à 24 ans */
export const RANKING_MIN_AGE = 12;
export const RANKING_MAX_AGE = 24;

/** Numéro de l'épreuve dans les classements, null si Extranat ne la classe pas (25 m, 4 × …) */
export function rankingEventId(
  q: Pick<RankingQuery, "stroke" | "distance" | "gender">,
): number | null {
  const id = EVENT_IDS[q.stroke]?.[q.distance];
  return id === undefined ? null : q.gender === "M" ? id + 50 : id;
}

/**
 * Paramètres d'adresse d'un classement ; NOT_FOUND si Extranat ne le publie pas.
 * `full` : passe par la « catégorie personnalisée », où Extranat montre tous les classés au lieu
 * des 100 premiers (page de plusieurs Mo, une dizaine de secondes).
 */
export function rankingParams(q: RankingQuery, full = false): string {
  const event = rankingEventId(q);
  if (event === null)
    throw new FfnError("NOT_FOUND", `Épreuve sans classement : ${q.distance} ${q.stroke}`);
  const params = new URLSearchParams({
    idact: "nat",
    idopt: "sai",
    go: "epr",
    idsai: String(q.season),
    idbas: String(q.poolSize),
    idepr: String(event),
  });
  if (q.age !== null) {
    if (q.age < RANKING_MIN_AGE || q.age > RANKING_MAX_AGE)
      throw new FfnError("NOT_FOUND", `Âge sans classement : ${q.age}`);
    if (q.age <= 18 && !full) params.set("idcat", String(q.age));
    else {
      // Au-delà de 18 ans, Extranat n'a que la « catégorie personnalisée »
      params.set("idcat", "999");
      params.set("idmin", String(q.age));
      params.set("idmax", String(q.age));
    }
  }
  if (q.area) {
    const area = rankingArea(q.area);
    if (!area) throw new FfnError("NOT_FOUND", `Zone sans classement : ${q.area}`);
    params.set(area.kind === "region" ? "idreg" : "iddep", String(area.id));
  }
  return params.toString();
}

/**
 * Classement complet réduit à l'essentiel : qui, en combien. Lu sans arbre HTML : une page compte
 * jusqu'à 2 500 nageurs et 8 Mo, trop pour cheerio sur un serveur.
 */
export function parseRankingField(html: string, url?: string): RankingField {
  const field: RankingField = { iufs: [], times: [] };
  for (const row of html.split(/<tr[\s>]/).slice(1)) {
    const iuf = row.match(/idrch_id=(\d+)/)?.[1];
    // Temps nu, ou dans un bouton quand il a des passages (leur infobulle est encodée : &gt;)
    const time = row.match(/>\s*((?:\d+:)*\d+\.\d\d)\s*</)?.[1];
    const timeCs = parseTimeCs(time);
    if (!iuf || timeCs === null) continue;
    field.iufs.push(iuf);
    field.times.push(timeCs);
  }
  if (
    field.times.length === 0 ||
    field.times.some((t, i) => i > 0 && t < (field.times[i - 1] ?? 0))
  )
    throw new FfnError("SOURCE_CHANGED", "Classement complet Extranat : liste illisible", {
      ...(url ? { url } : {}),
    });
  return field;
}

export function parseRanking(html: string, query: RankingQuery, url?: string): Ranking {
  const $ = load(html);
  const heading = $("th[colspan]")
    .filter((_, el) => /class[ée]+e?s?\s+sur cette [ée]preuve/i.test($(el).text()))
    .first();
  const rows: RankingRow[] = [];
  $("table tr").each((_, element) => {
    const row = $(element);
    const cells = row.children("td");
    const who = row.children("th[scope=row]").find("a[href*='idrch_id=']").first();
    const rank = toInt(cells.eq(0).text());
    const iuf = queryParam(who.attr("href"), "idrch_id");
    if (who.length === 0 || !rank || !iuf || !/^\d+$/.test(iuf)) return;
    const timeCs = parseTimeCs(cells.eq(2).text());
    if (timeCs === null) return;
    const name = clean(who.text()).match(/^(.*?)\s*\((\d{4})\/\d+ ans\)\s*([A-Z]{3})?/);
    const ranks = parseRanks(cells.eq(4).find("[data-tippy-content]").attr("data-tippy-content"));
    const meet = parseMeet(cells.eq(5).find("[data-tippy-content]").attr("data-tippy-content"));
    rows.push({
      rank,
      iuf,
      ...splitDisplayName(name?.[1] ?? who.text()),
      birthYear: name?.[2] ? Number(name[2]) : null,
      nationality: nullable(name?.[3]),
      clubName: nullable(cells.eq(1).text()),
      timeCs,
      points: toInt(cells.eq(3).text()),
      ...ranks,
      ...meet,
      splits: parsePassages(
        cells.eq(2).find("[data-tippy-content]").attr("data-tippy-content"),
        query.distance,
        timeCs,
      ),
    });
  });
  // Sans en-tête ni ligne : un classement vide garde son en-tête, sinon la page a changé
  if (heading.length === 0 && rows.length === 0 && !/Ranking national/i.test($("body").text()))
    throw new FfnError("SOURCE_CHANGED", "Classement Extranat : tableau introuvable", {
      ...(url ? { url } : {}),
    });
  const total = Number(
    heading
      .text()
      .match(/([\d.\s\u00a0]+)nageu/)?.[1]
      ?.replace(/\D/g, "") ?? "",
  );
  return validate(
    RankingSchema,
    { total: Math.max(total || 0, rows.length), rows },
    "Classement Extranat",
    url,
  );
}

/** « Rang régional (OCCITANIE) par catégories → 1ère : 16 ans » ; sans catégorie, le rang général */
function parseRanks(tooltip: string | undefined) {
  const out = {
    region: null as string | null,
    regionRank: null as number | null,
    department: null as string | null,
    departmentRank: null as number | null,
  };
  if (!tooltip) return out;
  const $ = load(tooltip);
  $("p").each((_, el) => {
    const m = clean($(el).text().replace(/\\/g, "")).match(
      /^Rang (r[ée]gional|d[ée]part\.?) \((.+)\) .*→\s*(\d+)?/,
    );
    if (!m) return;
    const rank = m[3] ? Number(m[3]) : null;
    if (m[1]?.startsWith("r")) {
      out.region = m[2] ?? null;
      out.regionRank = rank ?? out.regionRank;
    } else {
      out.department = m[2] ?? null;
      out.departmentRank = rank ?? out.departmentRank;
    }
  });
  return out;
}

/** Infobulle de la compétition : nom, puis « MASSY (FRA) 08/12/2026 - 12/12/2026 » */
function parseMeet(tooltip: string | undefined) {
  if (!tooltip) return { competitionName: null, city: null, date: null };
  const $ = load(tooltip);
  const paragraphs = $("p");
  const where = clean(paragraphs.eq(1).text());
  const m = where.match(/^(.*?)\s*(?:\([A-Z]{3}\))?\s*(\d{2}\/\d{2}\/\d{4})/);
  return {
    competitionName: nullable(paragraphs.eq(0).text().replace(/\\/g, "")),
    city: nullable(m?.[1]),
    date: m?.[2] ? parseSlashDate(m[2]) : null,
  };
}
