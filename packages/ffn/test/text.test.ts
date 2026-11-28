import { describe, expect, it } from "vitest";
import {
  parseClock,
  parseFrenchDate,
  parseRaceLabel,
  parseSlashDate,
  parseTimeCs,
  queryParam,
  splitDisplayName,
} from "../src/liveffn/text";

describe("parseTimeCs", () => {
  it.each([
    ["29.04", 2904],
    ["(29.04)", 2904],
    ["1:00.77", 6077],
    ["[1:04.54]", 6454],
    ["02:05.31", 12531],
    ["00:25.36", 2536],
    ["16:02.11", 96211],
    ["1:02:03.45", 372345],
  ])("%s → %i", (input, expected) => {
    expect(parseTimeCs(input)).toBe(expected);
  });

  it.each(["", "DNS dec", "---", "NT", "2:5"])("%j → null", (input) => {
    expect(parseTimeCs(input)).toBeNull();
  });
});

describe("dates et heures", () => {
  it("lit une heure LiveFFN", () => {
    expect(parseClock("10h44")).toBe("10:44");
    expect(parseClock(" 8h05 ")).toBe("08:05");
    expect(parseClock("")).toBeNull();
  });

  it("lit une date française avec ou sans année", () => {
    expect(parseFrenchDate("Vendredi 27 Novembre 2026")).toEqual({
      day: 27,
      month: 11,
      year: 2026,
    });
    expect(parseFrenchDate("Samedi 1 Février")).toEqual({ day: 1, month: 2, year: null });
    expect(parseFrenchDate("Dimanche 15 Août 2027")).toEqual({ day: 15, month: 8, year: 2027 });
    expect(parseFrenchDate("n'importe quoi")).toBeNull();
  });

  it("lit une date jj/mm/aaaa", () => {
    expect(parseSlashDate("Du Vendredi 27/11/2026")).toBe("2026-11-27");
  });
});

describe("parseRaceLabel", () => {
  it("course individuelle, séries", () => {
    expect(parseRaceLabel("200 Nage Libre Dames Séries")).toEqual({
      race: {
        label: "200 Nage Libre Dames",
        distance: 200,
        stroke: "NL",
        gender: "F",
        relayLegs: null,
      },
      round: "Séries",
      category: null,
      roundInfo: { kind: "heats", letter: null, stage: 1, label: "Séries" },
      categoryInfo: null,
    });
  });

  it("finale par catégorie d'âge", () => {
    const parsed = parseRaceLabel("100 Brasse Messieurs Finale B U16 et +");
    expect(parsed.race?.stroke).toBe("BRASSE");
    expect(parsed.round).toBe("Finale B");
    expect(parsed.category).toBe("U16 et +");
  });

  it("libellé de résultats avec description de catégorie", () => {
    const parsed = parseRaceLabel("200 Nage Libre Dames - Finale A U16 et + : 16 ans et plus");
    expect(parsed.round).toBe("Finale A");
    expect(parsed.category).toBe("U16 et +");
  });

  it("relais et épreuves mixtes", () => {
    expect(parseRaceLabel("4x100 4 Nages Dames Séries").race).toMatchObject({
      distance: 100,
      stroke: "4N",
      relayLegs: 4,
    });
    expect(parseRaceLabel("6x50 Nage Libre Mixtes").race).toMatchObject({
      gender: "X",
      relayLegs: 6,
    });
    expect(parseRaceLabel("10x50 Nage Libre Messieurs").race?.relayLegs).toBe(10);
  });

  it("tours particuliers", () => {
    expect(parseRaceLabel("1500 Nage Libre Messieurs Premières séries").round).toBe(
      "Premières séries",
    );
    expect(parseRaceLabel("800 Nage Libre Dames Série finale").round).toBe("Série finale");
    expect(parseRaceLabel("50 Nage Libre Dames - Hors-Concours").round).toBe("Hors-Concours");
  });

  it("catégorie avant le tour : « U13 et moins (Finale A) »", () => {
    const parsed = parseRaceLabel("50 Nage Libre Dames U13 et moins (Finale A)");
    expect(parsed.round).toBe("Finale A");
    expect(parsed.category).toBe("U13 et moins");
    expect(parsed.roundInfo).toMatchObject({ kind: "final", letter: "A", stage: 4 });
    expect(parsed.categoryInfo).toMatchObject({ minAge: null, maxAge: 13 });
  });

  it("la précision « : 6-15 ans » des résultats donne les bornes exactes", () => {
    const parsed = parseRaceLabel("200 Nage Libre Dames - Finale A U15 : 6-15 ans");
    expect(parsed.categoryInfo).toEqual({ label: "U15", minAge: 6, maxAge: 15 });
  });

  it("demi-finales et quarts de finale", () => {
    expect(parseRaceLabel("100 Nage Libre Messieurs Demi-finales").roundInfo).toMatchObject({
      kind: "semi_final",
      stage: 3,
    });
    expect(parseRaceLabel("50 Dos Dames Demi-finale 2").roundInfo).toMatchObject({
      kind: "semi_final",
      letter: "2",
    });
    expect(parseRaceLabel("50 Dos Dames Quarts de finale").roundInfo).toMatchObject({
      kind: "quarter_final",
      stage: 2,
    });
  });

  it("relais en finale", () => {
    const parsed = parseRaceLabel("4x100 Nage Libre Messieurs Finale A");
    expect(parsed.race?.relayLegs).toBe(4);
    expect(parsed.roundInfo).toMatchObject({ kind: "final", letter: "A" });
  });

  it("libellé inconnu", () => {
    expect(parseRaceLabel("Cérémonie protocolaire").race).toBeNull();
  });
});

describe("queryParam", () => {
  it("ignore un paramètre répété vide", () => {
    expect(queryParam("resultats.php?go=detail&structure&structure=3402", "structure")).toBe(
      "3402",
    );
    expect(queryParam("x.php?structure&ban_id=14253", "structure")).toBeNull();
  });
});

describe("splitDisplayName", () => {
  it.each([
    ["NAGEUR Alix", "NAGEUR", "Alix"],
    ["ADAINE JEAN PIERRE Noha", "ADAINE JEAN PIERRE", "Noha"],
    ["LE GALL Marie-Anne", "LE GALL", "Marie-Anne"],
    ["D'ALMEIDA Zoé Lou", "D'ALMEIDA", "Zoé Lou"],
    ["MOREL É.L.Z.", "MOREL É.L.Z.", ""],
  ])("%s", (input, lastName, firstName) => {
    expect(splitDisplayName(input)).toEqual({ lastName, firstName });
  });
});
