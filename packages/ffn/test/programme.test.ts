import { describe, expect, it } from "vitest";
import { parseSwimmerEntries } from "../src/liveffn/entries";
import { parseHeats } from "../src/liveffn/heats";
import { parseHeatsRef, parseProgramme } from "../src/liveffn/programme";
import { fixture } from "./helpers";

describe("parseSwimmerEntries", () => {
  it("lit le nageur et ses engagements individuels", () => {
    const { swimmer, entries } = parseSwimmerEntries(fixture("swimmer-entries.html"), {
      year: 2026,
    });
    expect(swimmer).toMatchObject({ birthYear: 2010, nationality: "FRA", gender: "M" });
    expect(swimmer.structureName).toBe("DAUPHINS D'ANNECY");
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      label: "100 Brasse Messieurs",
      race: {
        label: "100 Brasse Messieurs",
        distance: 100,
        stroke: "BRASSE",
        gender: "M",
        relayLegs: null,
      },
      relayLeg: null,
      heat: 3,
      lane: 4,
      entryTimeCs: 7210,
      day: 27,
      month: 11,
      date: "2026-11-27",
      time: "10:44",
    });
  });

  it("sans année fournie, la date complète reste inconnue", () => {
    const { entries } = parseSwimmerEntries(fixture("swimmer-entries.html"));
    expect(entries[0]?.date).toBeNull();
    expect(entries[0]?.day).toBe(27);
  });

  it("lit la position dans les relais", () => {
    const { swimmer, entries } = parseSwimmerEntries(fixture("swimmer-entries-relay.html"), {
      year: 2026,
    });
    expect(swimmer.gender).toBe("F");
    const medley = entries.find((e) => e.label.startsWith("4x100 4 Nages"));
    expect(medley).toMatchObject({ relayLeg: 1, heat: 1, lane: 4, entryTimeCs: 33000 });
    expect(medley?.race).toMatchObject({ relayLegs: 4, distance: 100, stroke: "4N" });
    expect(entries.find((e) => e.label.startsWith("10x50"))?.relayLeg).toBe(8);
    expect(entries.find((e) => e.label === "200 Dos Dames")?.relayLeg).toBeNull();
  });

  it("un engagé pas encore placé (série 0 couloir 0) n'invalide pas la page", () => {
    // Page réelle des France Juniors 25 m 2026 : relais 4 nages mixte non placé
    const { entries } = parseSwimmerEntries(fixture("swimmer-entries-unplaced.html"), {
      year: 2026,
    });
    expect(entries).toHaveLength(6);
    const medley = entries.find((e) => e.label.startsWith("4x50 4 Nages"));
    expect(medley).toMatchObject({ relayLeg: 4, heat: null, lane: null, entryTimeCs: 10700 });
    expect(medley?.date).toBe("2026-12-11");
    const freestyle = entries.find((e) => e.label === "100 Nage Libre Dames");
    expect(freestyle).toMatchObject({ heat: 9, lane: 4, entryTimeCs: 5679 });
  });

  it("garde le couloir 0 d'un engagé placé (piscine numérotée à partir de 0)", () => {
    const html = fixture("swimmer-entries-unplaced.html").replace("couloir 5", "couloir 0");
    const { entries } = parseSwimmerEntries(html, { year: 2026 });
    expect(entries.find((e) => e.label === "4x50 Nage Libre Mixtes")).toMatchObject({
      heat: 3,
      lane: 0,
    });
  });
});

describe("parseProgramme", () => {
  const sessions = parseProgramme(fixture("programme.html"));
  const events = sessions.flatMap((s) => s.events);

  it("lit les 6 réunions avec leur date", () => {
    expect(sessions.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(sessions[0]?.date).toBe("2026-11-27");
    expect(sessions[5]?.date).toBe("2026-11-29");
  });

  it("lit une épreuve publiée avec ses paramètres de séries", () => {
    const first = events[0];
    expect(first).toMatchObject({
      eventId: "3",
      time: "10:00",
      label: "200 Nage Libre Dames Séries",
      round: "Séries",
      published: true,
      heatsRef: { catId: "0", eprId: "3", typId: "60", numEpreuve: "0" },
      heatCount: 5,
      participantCount: 39,
    });
  });

  it("distingue les finales par catégorie d'âge", () => {
    const finalU15 = events.find((e) => e.label === "200 Nage Libre Dames Finale A U15");
    expect(finalU15).toMatchObject({ round: "Finale A", category: "U15", eventId: "3" });
  });

  it("garde les épreuves dont les séries ne sont pas encore publiées", () => {
    const pending = events.filter((e) => !e.published);
    expect(pending).toHaveLength(28);
    expect(pending[0]).toMatchObject({
      label: "50 Papillon Dames Finale A U15",
      heatsRef: null,
      eventId: null,
    });
    expect(pending[0]?.time).toBe("16:38");
  });

  it("un programme détaillé pas encore publié n'est pas une compétition fermée", () => {
    // Alerte d'information de LiveFFN, suivie du programme des courses sans horaires
    expect(parseProgramme(fixture("programme-not-published.html"))).toEqual([]);
  });

  it("refuse une compétition fermée", () => {
    expect(() => parseProgramme('<div id="boxAlert">Compétition fermée</div>')).toThrow(
      expect.objectContaining({ code: "COMPETITION_CLOSED" }),
    );
  });

  it("parseHeatsRef ignore un onclick incomplet", () => {
    expect(parseHeatsRef("afficheEpreuve('x')")).toBeNull();
  });
});

describe("parseHeats", () => {
  it("lit les séries individuelles avec le vrai couloir", () => {
    const page = parseHeats(fixture("heats.html"));
    expect(page.label).toBe("200 Nage Libre Dames - Séries");
    expect(page.round).toBe("Séries");
    expect(page.heats).toHaveLength(5);
    expect(page.heats[0]).toMatchObject({ number: 1, total: 5, time: "10:00" });
    const lane = page.heats[0]?.lanes[0];
    expect(lane).toMatchObject({
      lane: 1,
      structureName: "DAUPHINS D'ANNECY",
      entryTimeCs: 14143,
      relayMembers: [],
    });
    expect(lane?.swimmer.birthYear).toBe(2012);
  });

  it("lit une série de relais avec les relayeurs", () => {
    const page = parseHeats(fixture("heats-relay.html"));
    expect(page.race).toMatchObject({ relayLegs: 4, stroke: "4N" });
    expect(page.heats).toHaveLength(1);
    const team = page.heats[0]?.lanes[0];
    expect(team).toMatchObject({ lane: 1, structureName: "BASTIA NATATION", entryTimeCs: 36000 });
    expect(team?.relayMembers).toHaveLength(3);
    expect(team?.relayMembers[1]?.nationality).toBe("CRO");
  });

  it("accepte les couloirs numérotés à partir de 0", () => {
    // Page réelle (compétition 95431) : couloirs à partir de 0, rejetée avant par le schéma
    const page = parseHeats(fixture("heats-lane-zero.html"));
    expect(page.heats).toHaveLength(4);
    expect(page.heats[0]?.lanes.map((l) => l.lane)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(page.heats[0]?.lanes[0]).toMatchObject({ lane: 0, entryTimeCs: 15972 });
  });
});
