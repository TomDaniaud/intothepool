import { z } from "zod";
import { FfnError } from "../errors";
import type { Participant, Structure, StructureRef } from "../models";
import { ParticipantSchema, StructureSchema } from "../models";
import { assertCompetitionOpen, load, type Selection } from "./dom";
import { clean, nullable, queryParam, splitDisplayName, toInt, validate } from "./text";

/** Lit une référence de structure depuis un lien (club FFN ou équipe étrangère) */
export function readStructureLink(link: Selection): StructureRef | null {
  if (link.length === 0) return null;
  const href = link.attr("href");
  const name = clean(link.text());
  const clubId = queryParam(href, "structure");
  if (clubId) return { id: clubId, name, foreign: false };
  const foreignId = queryParam(href, "ban_id");
  if (foreignId) return { id: `ban:${foreignId}`, name, foreign: true };
  return null;
}

/** Liste des participants d'une compétition (une ligne par nageur) */
export function parseParticipants(html: string, url?: string): Participant[] {
  const $ = load(html);
  assertCompetitionOpen($, url);
  const participants: Participant[] = [];
  const rows = $("#myList li.survol");

  rows.each((_, element) => {
    const row = $(element);
    const link = row.find(".nageur a").first();
    const iuf = queryParam(link.attr("href"), "iuf");
    // LiveFFN publie parfois une ligne vide (ni IUF ni nom) : on l'ignore
    if (!iuf && clean(link.text()) === "") return;
    const { lastName, firstName } = splitDisplayName(link.text());
    participants.push({
      iuf: iuf ?? "",
      lastName,
      firstName,
      birthYear: toInt(row.find(".naissance").text()),
      nationality: nullable(row.find(".nationalite").text()),
      structure: readStructureLink(row.find(".structure a").first()),
    });
  });

  if (rows.length > 0 && participants.length === 0) {
    throw new FfnError("SOURCE_CHANGED", "Liste des participants : aucune ligne lisible", {
      ...(url ? { url } : {}),
    });
  }
  return validate(z.array(ParticipantSchema), participants, "Liste des participants", url);
}

/** Liste des structures (clubs) d'une compétition, avec région et numéro FFN */
export function parseStructures(html: string, url?: string): Structure[] {
  const $ = load(html);
  assertCompetitionOpen($, url);
  const structures: Structure[] = [];
  let region: string | null = null;

  $("tr").each((_, element) => {
    const row = $(element);
    const title = row.find(".resTitreRegion");
    if (title.length > 0) {
      region = nullable(title.text());
      return;
    }
    const cell = row.find("td.resStructure");
    if (cell.length === 0) return;
    const ref = readStructureLink(cell.find("a").first());
    if (!ref) return;
    const code = clean(cell.find(".resNumStructure").text()).replace(/\s*-\s*$/, "");
    structures.push({ ...ref, ffnCode: code === "" ? null : code, region });
  });

  return validate(z.array(StructureSchema), structures, "Liste des structures", url);
}
