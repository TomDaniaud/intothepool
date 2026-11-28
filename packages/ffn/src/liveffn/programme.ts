import { z } from "zod";
import type { HeatsRef, ProgrammeEvent, ProgrammeSession } from "../models";
import { ProgrammeSessionSchema } from "../models";
import { assertCompetitionOpen, load } from "./dom";
import {
  clean,
  isoDate,
  parseClock,
  parseFrenchDate,
  parseRaceLabel,
  toInt,
  validate,
} from "./text";

/**
 * Extrait les paramètres de la page des séries depuis l'attribut onclick :
 * afficheEpreuve('…','/programme.php?'+'competition=…','&cat_id='+0+'&epr_id='+'3'+'&typ_id='+60+'&num_epreuve='+0,…)
 */
export function parseHeatsRef(onclick: string | undefined): HeatsRef | null {
  if (!onclick) return null;
  const flat = onclick.replace(/['+\s]/g, "");
  const get = (key: string) => flat.match(new RegExp(`&${key}=(-?\\d+)`))?.[1];
  const catId = get("cat_id");
  const eprId = get("epr_id");
  const typId = get("typ_id");
  const numEpreuve = get("num_epreuve");
  if (!catId || !eprId || !typId || !numEpreuve) return null;
  return { catId, eprId, typId, numEpreuve };
}

/** Programme d'une compétition : réunions et épreuves, publiées ou non */
export function parseProgramme(html: string, url?: string): ProgrammeSession[] {
  const $ = load(html);
  assertCompetitionOpen($, url);
  const sessions: ProgrammeSession[] = [];

  $("h6").each((_, element) => {
    const heading = clean($(element).text());
    const match = heading.match(/R[ée]union\s*N\D*(\d+)\s*:\s*(.+)$/i);
    if (!match) return;
    const date = parseFrenchDate(match[2]);

    const events: ProgrammeEvent[] = [];
    $(element)
      .next("div")
      .find("ul.reunion > li.survol")
      .each((_, li) => {
        const item = $(li);
        const tooltip = item.find("span.tooltip");
        const details = clean(tooltip.find("b").text());
        // Libellé : texte de l'élément sans l'heure ni l'infobulle
        const labelSource =
          tooltip.length > 0 ? tooltip.clone().children("b").remove().end().text() : item.text();
        const label = clean(labelSource.replace(clean(item.find(".time").text()), "")).replace(
          /^[^\p{L}\p{N}]+/u,
          "",
        );
        const heatsRef = parseHeatsRef(tooltip.attr("onclick"));
        const parsed = parseRaceLabel(label);
        const counts = details.match(/(\d+)\s*s[ée]ries?\s*\/\s*(\d+)/i);
        events.push({
          eventId: heatsRef?.eprId ?? null,
          time: parseClock(item.find(".time").text()),
          label,
          race: parsed.race,
          round: parsed.round,
          category: parsed.category,
          roundInfo: parsed.roundInfo,
          categoryInfo: parsed.categoryInfo,
          published: heatsRef !== null,
          heatsRef,
          heatCount: counts ? Number(counts[1]) : null,
          participantCount: counts ? Number(counts[2]) : null,
        });
      });

    sessions.push({
      number: toInt(match[1]) ?? sessions.length + 1,
      date: date?.year ? isoDate(date.year, date.month, date.day) : "",
      events,
    });
  });

  return validate(z.array(ProgrammeSessionSchema), sessions, "Programme", url);
}
