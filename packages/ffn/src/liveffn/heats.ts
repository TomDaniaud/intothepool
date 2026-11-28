import type { Heat, HeatLane, HeatSwimmer, HeatsPage } from "../models";
import { HeatsPageSchema } from "../models";
import { load } from "./dom";
import { clean, nullable, parseClock, parseRaceLabel, parseTimeCs, toInt, validate } from "./text";

/** Composition des séries d'une épreuve (individuelle ou relais) */
export function parseHeats(html: string, url?: string): HeatsPage {
  const $ = load(html);
  const heats: Heat[] = [];
  let label = "";
  let current: Heat | null = null;
  let currentLane: HeatLane | null = null;

  $("tr").each((_, element) => {
    const row = $(element);
    const title = row.find("td.prgTitre");
    if (title.length > 0) {
      // "200 Nage Libre Dames - Séries - (1/5)" ; une épreuve à série unique n'a pas de (x/y)
      const text = clean(title.text());
      const position = text.match(/\((\d+)\s*\/\s*(\d+)\)/);
      if (!label) label = clean(text.replace(/\(.*\)/, "").replace(/-\s*$/, ""));
      current = {
        number: position ? Number(position[1]) : heats.length + 1,
        total: position ? Number(position[2]) : 1,
        time: parseClock(row.find("td.prgTime").text()),
        lanes: [],
      };
      heats.push(current);
      currentLane = null;
      return;
    }

    if (!row.hasClass("survol") || !current) return;
    const cells = row.find("td");
    if (cells.length < 6) return;
    const swimmer: HeatSwimmer = {
      name: clean(cells.eq(1).text()),
      birthYear: toInt(cells.eq(2).text()),
      nationality: nullable(cells.eq(3).text()),
    };
    // Le couloir est donné par l'icône "ico_plot_N.png" ; les relayeurs suivants n'en ont pas
    const laneNumber = toInt(
      cells
        .eq(0)
        .find("img")
        .attr("src")
        ?.match(/ico_plot_(\d+)/)?.[1],
    );
    if (laneNumber !== null) {
      currentLane = {
        lane: laneNumber,
        swimmer,
        structureName:
          nullable(cells.eq(4).find("nobr").first().text()) ?? nullable(cells.eq(4).text()),
        entryTimeCs: parseTimeCs(cells.eq(5).text()),
        relayMembers: [],
      };
      (current as Heat).lanes.push(currentLane);
    } else if (currentLane) {
      currentLane.relayMembers.push(swimmer);
    }
  });

  const parsed = parseRaceLabel(label.replace(/\s+-\s+/g, " "));
  return validate(
    HeatsPageSchema,
    { label, race: parsed.race, round: parsed.round, roundInfo: parsed.roundInfo, heats },
    "Séries",
    url,
  );
}
