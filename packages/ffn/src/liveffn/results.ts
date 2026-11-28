import { z } from "zod";
import type {
  Result,
  ResultGroup,
  ResultStatus,
  ResultSwimmer,
  ResultsIndexEntry,
  ResultsPage,
  Split,
} from "../models";
import { ResultsIndexEntrySchema, ResultsPageSchema } from "../models";
import { assertCompetitionOpen, type Doc, load, type Selection } from "./dom";
import { readStructureLink } from "./participants";
import { parseQualification } from "./rounds";
import {
  clean,
  isoDate,
  nullable,
  parseClock,
  parseFrenchDate,
  parseRaceLabel,
  parseTimeCs,
  queryParam,
  splitDisplayName,
  toInt,
  validate,
} from "./text";

/** Liste des épreuves ayant des résultats (menu déroulant de la page résultats) */
export function parseResultsIndex(html: string, url?: string): ResultsIndexEntry[] {
  const $ = load(html);
  assertCompetitionOpen($, url);
  const entries: ResultsIndexEntry[] = [];
  $("select.epreuve option").each((_, element) => {
    const option = $(element);
    const eventId = queryParam(option.attr("value"), "epreuve");
    if (!eventId) return;
    const label = clean(option.text());
    entries.push({ eventId, label, race: parseRaceLabel(label).race });
  });
  return validate(z.array(ResultsIndexEntrySchema), entries, "Liste des épreuves", url);
}

function readStatus(cell: Selection): {
  status: ResultStatus;
  detail: string | null;
  timeCs: number | null;
} {
  const anchor = cell.find("a.tooltip").first();
  const source = anchor.length > 0 ? anchor : cell;
  // Le temps (ou le code de forfait) est le premier texte, avant l'infobulle
  const firstText = clean(
    source
      .contents()
      .filter((_, node) => node.type === "text")
      .first()
      .text(),
  );
  const timeCs = parseTimeCs(firstText);
  if (timeCs !== null) return { status: "OK", detail: null, timeCs };

  const detail = nullable(anchor.find("b").first().text());
  const code = `${firstText} ${detail ?? ""}`.toUpperCase();
  if (/DSQ|DISQ/.test(code)) return { status: "DSQ", detail, timeCs: null };
  if (/DNF|ABANDON/.test(code)) return { status: "DNF", detail, timeCs: null };
  if (/DNS|FORFAIT|ABS/.test(code)) return { status: "DNS", detail, timeCs: null };
  return { status: "OK", detail: nullable(firstText), timeCs: null };
}

function readSplits(cell: Selection, $: Doc): Split[] {
  const splits: Split[] = [];
  cell.find("table.split tr").each((_, element) => {
    const row = $(element);
    const distance = toInt(row.find("td.distance").text());
    const cumulativeCs = parseTimeCs(row.find("td.split").text());
    if (distance === null || cumulativeCs === null) return;
    splits.push({ distance, cumulativeCs, lapCs: parseTimeCs(row.find("td.lap").text()) });
  });
  return splits;
}

function readSwimmer(row: Selection): ResultSwimmer {
  const cells = row.children("td");
  const link = cells.eq(1).find("a").first();
  return {
    iuf: queryParam(link.attr("href"), "iuf"),
    ...splitDisplayName(link.text()),
    birthYear: toInt(cells.eq(2).text()),
    nationality: nullable(cells.eq(3).text()),
  };
}

/** Lit l'en-tête d'un groupe : "200 Nage Libre Dames - Séries (Vendredi 27 Novembre 2026 - 10h00)" */
function readGroupHeader(text: string): Omit<ResultGroup, "results"> {
  const when = text.match(/\(([^()]*\d{4}[^()]*)\)\s*$/);
  const label = clean(when ? text.slice(0, when.index) : text);
  const date = parseFrenchDate(when?.[1]);
  const parsed = parseRaceLabel(label);
  return {
    label,
    race: parsed.race,
    round: parsed.round,
    category: parsed.category,
    roundInfo: parsed.roundInfo,
    categoryInfo: parsed.categoryInfo,
    date: date?.year ? isoDate(date.year, date.month, date.day) : null,
    time: parseClock(when?.[1]),
  };
}

/** Résultats d'une épreuve : tous ses tours (séries, finales, hors-concours), individuels ou relais */
export function parseResults(html: string, eventId: string, url?: string): ResultsPage {
  const $ = load(html);
  assertCompetitionOpen($, url);
  const groups: ResultGroup[] = [];
  let group: ResultGroup | null = null;
  let relay: Result | null = null;

  // Uniquement les lignes du tableau principal (pas celles des tableaux de passages imbriqués)
  $("table.tableau")
    .children("tr, tbody")
    .each((_, element) => {
      const rows = element.tagName === "tbody" ? $(element).children("tr") : $(element);
      rows.each((_, tr) => {
        const row = $(tr);
        const header = row.children("td.epreuve");
        if (header.length > 0) {
          group = { ...readGroupHeader(clean(header.text())), results: [] };
          groups.push(group);
          relay = null;
          return;
        }
        if (!row.hasClass("survol") || !group) return;
        const current = group as ResultGroup;
        const isRelay = current.race?.relayLegs != null;
        const placeText = clean(row.children("td.place").text());
        const timeCell = row.children("td.temps, td.temps_sans_tps_passage").first();
        const swimmer = readSwimmer(row);

        // Relais : la ligne qui porte la place ouvre une équipe, les suivantes sont ses relayeurs
        if (isRelay && placeText === "" && relay) {
          const legs = (relay as Result).relayLegs;
          legs.push({
            order: legs.length + 1,
            swimmer,
            legTimeCs: parseTimeCs(row.children("td.tempsRelayeur").text()),
          });
          return;
        }

        const { status, detail, timeCs } = readStatus(timeCell);
        const result: Result = {
          rank: placeText === "---" ? null : toInt(placeText),
          swimmer,
          structure: readStructureLink(row.children("td").eq(4).find("a").first()),
          status,
          statusDetail: detail,
          timeCs,
          points: toInt(row.children("td.points").text()),
          qualification: nullable(row.children("td.qualification").text()),
          qualifiedTo: parseQualification(row.children("td.qualification").text()),
          remark: nullable(row.children("td.rem").text()),
          horsConcours: placeText === "---" || /hors-concours/i.test(current.round ?? ""),
          splits: readSplits(timeCell, $),
          relayLegs: [],
        };
        if (isRelay) {
          result.relayLegs.push({
            order: 1,
            swimmer,
            legTimeCs: parseTimeCs(row.children("td.tempsRelayeur").text()),
          });
          relay = result;
        }
        current.results.push(result);
      });
    });

  return validate(ResultsPageSchema, { eventId, groups }, "Résultats", url);
}
