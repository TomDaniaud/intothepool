/**
 * Grilles de qualification aux championnats nationaux, publiées par Extranat
 * (`nat_perfs.php?idact=nat&go=clt_tps`) : une page par championnat et par saison, avec une
 * section Dames puis une section Messieurs ; colonnes par âge (« 14 ans(2012) ») ou
 * « Toutes catégories », chacune avec le temps à réaliser et le nombre de places.
 */
import { FfnError } from "../errors";
import { load } from "../liveffn/dom";
import { clean, parseRaceLabel, parseTimeCs, queryParam, toInt, validate } from "../liveffn/text";
import {
  type QualificationColumn,
  type QualificationGrid,
  type QualificationGridRef,
  QualificationGridRefSchema,
  QualificationGridSchema,
} from "../models";

/** Liste des grilles proposées pour la saison affichée (sélecteur « idclt ») */
export function parseQualificationGridList(html: string, url?: string): QualificationGridRef[] {
  const $ = load(html);
  const refs: QualificationGridRef[] = [];
  $("option").each((_, el) => {
    const value = $(el).attr("value") ?? "";
    const id = queryParam(value, "idclt");
    const season = toInt(queryParam(value, "idsai"));
    const name = clean($(el).text());
    if (id && season && name && name !== "---") refs.push({ id, name, season });
  });
  return validate(QualificationGridRefSchema.array(), refs, "Grilles de qualification", url);
}

/** « 14 ans(2012) », « 1-12 ans(2014 - 2025) », « 19 ans et plus(2007 et avant) », « Toutes catégories » */
export function parseQualificationColumn(label: string): QualificationColumn {
  const text = clean(label);
  const range = text.match(/\((\d{4})\s*-\s*(\d{4})\)/);
  if (range) return { label: text, minBirthYear: Number(range[1]), maxBirthYear: Number(range[2]) };
  const before = text.match(/\((\d{4})\s*et\s*avant\)/i);
  if (before) return { label: text, minBirthYear: null, maxBirthYear: Number(before[1]) };
  const after = text.match(/\((\d{4})\s*et\s*apr[eè]s\)/i);
  if (after) return { label: text, minBirthYear: Number(after[1]), maxBirthYear: null };
  const year = text.match(/\((\d{4})\)/);
  if (year) return { label: text, minBirthYear: Number(year[1]), maxBirthYear: Number(year[1]) };
  return { label: text, minBirthYear: null, maxBirthYear: null };
}

const cellsOf = ($: ReturnType<typeof load>, row: Parameters<ReturnType<typeof load>>[0]) =>
  $(row)
    .children("th, td")
    .toArray()
    .map((c) => clean($(c).text()));

export function parseQualificationGrid(
  html: string,
  ref: { id: string; season: number },
  url?: string,
): QualificationGrid {
  const $ = load(html);
  const table = $("table")
    .toArray()
    .find((t) => /preuves/.test($(t).text()) && /DAMES|MESSIEURS/.test($(t).text()));
  if (!table)
    throw new FfnError("NOT_FOUND", "Grille de qualification introuvable", url ? { url } : {});

  let name = "";
  let poolSize: 25 | 50 | null = null;
  const sections: QualificationGrid["sections"] = [];
  let section: QualificationGrid["sections"][number] | null = null;
  // Disposition des cellules : pour chaque colonne, temps et/ou effectif
  let layout: Array<{ time: boolean; quota: boolean }> = [];

  for (const row of $(table).find("tr").toArray()) {
    const cells = cellsOf($, row);
    const first = cells[0] ?? "";
    const title = first.match(/^(.*?)\s*-\s*(DAMES|MESSIEURS)\b/);
    if (title && cells.length === 1) {
      name ||= clean(title[1]);
      const pool = first.match(/bassin de (25|50)/i);
      if (pool) poolSize = Number(pool[1]) as 25 | 50;
      section = { gender: title[2] === "DAMES" ? "F" : "M", columns: [], rows: [] };
      sections.push(section);
      layout = [];
      continue;
    }
    if (!section) continue;
    if (/^[ÉE]preuves$/i.test(first)) {
      section.columns = cells.slice(1).map(parseQualificationColumn);
      continue;
    }
    if (cells.every((c) => /^(Temps|Effectif)$/i.test(c))) {
      layout = [];
      let current: { time: boolean; quota: boolean } | null = null;
      for (const c of cells) {
        const key = /^Temps$/i.test(c) ? "time" : "quota";
        if (!current || current[key]) {
          current = { time: false, quota: false };
          layout.push(current);
        }
        current[key] = true;
      }
      continue;
    }
    const race = parseRaceLabel(`${first} ${section.gender === "F" ? "Dames" : "Messieurs"}`).race;
    if (!race || race.relayLegs !== null) continue;
    const values = cells.slice(1);
    let i = 0;
    const rowCells = section.columns.map((_, col) => {
      const shape = layout[col] ?? { time: true, quota: true };
      const time = shape.time ? values[i++] : undefined;
      const quota = shape.quota ? values[i++] : undefined;
      const timeCs = time === undefined ? null : parseTimeCs(time);
      const places = quota === undefined ? null : toInt(quota);
      return timeCs === null && places === null ? null : { timeCs, quota: places };
    });
    section.rows.push({ distance: race.distance, stroke: race.stroke, cells: rowCells });
  }

  return validate(
    QualificationGridSchema,
    { id: ref.id, name, season: ref.season, poolSize, sections },
    "Grille de qualification",
    url,
  );
}
