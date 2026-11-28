import { describe, expect, it } from "vitest";
import { parsePerformances, parseSwimmerSearch } from "../src/extranat/parsers";
import { extranatFixture } from "./helpers";

describe("parseSwimmerSearch", () => {
  it("lit les nageurs avec IUF, année, genre, nationalité et club", () => {
    const hits = parseSwimmerSearch(extranatFixture("search.json"));
    expect(hits.length).toBeGreaterThan(1);
    expect(hits[0]).toEqual({
      iuf: expect.stringMatching(/^\d+$/),
      lastName: "BOUEE",
      firstName: "Camille",
      birthYear: 1990,
      gender: "M",
      nationality: "FRA",
      clubName: "CN MARSEILLE",
    });
    expect(hits.some((h) => h.gender === "F")).toBe(true);
  });

  it("aucun résultat", () => {
    expect(parseSwimmerSearch(extranatFixture("search-empty.json"))).toEqual([]);
    expect(parseSwimmerSearch("")).toEqual([]);
  });

  it("réponse non JSON : changement de la source", () => {
    expect(() => parseSwimmerSearch("<html>erreur</html>")).toThrow(
      expect.objectContaining({ code: "SOURCE_CHANGED" }),
    );
  });
});

describe("parsePerformances", () => {
  const male = parsePerformances(extranatFixture("performances-50.html"));
  const female = parsePerformances(extranatFixture("performances-25-female.html"));

  it("lit l'identité du nageur", () => {
    expect(male.swimmer).toMatchObject({ birthYear: 1990, gender: "M", nationality: "FRA" });
    expect(male.swimmer.iuf).toMatch(/^\d+$/);
    expect(female.swimmer).toMatchObject({ birthYear: 1986, gender: "F" });
    expect(female.totalPerformances).toBe(799);
  });

  it("lit l'historique complet d'un bassin", () => {
    expect(male.poolSize).toBe(50);
    expect(male.performances).toHaveLength(639);
    expect(female.poolSize).toBe(25);
    expect(female.performances).toHaveLength(238);
    expect(new Set(female.performances.map((p) => p.poolSize))).toEqual(new Set([25]));
  });

  it("lit une performance complète", () => {
    expect(female.performances[0]).toEqual({
      race: {
        label: "50 Nage Libre Dames",
        distance: 50,
        stroke: "NL",
        gender: "F",
        relayLegs: null,
      },
      poolSize: 25,
      timeCs: 2591,
      age: 23,
      points: 1319,
      city: "ANGERS",
      country: "FRA",
      date: "2008-12-05",
      level: "NAT",
      competitionId: "4707",
      eventId: "1",
      clubName: "CN MARSEILLE",
    });
  });

  it("couvre toutes les épreuves individuelles et les niveaux de compétition", () => {
    const strokes = new Set(male.performances.map((p) => p.race.stroke));
    expect(strokes).toEqual(new Set(["NL", "DOS", "BRASSE", "PAP", "4N"]));
    expect(new Set(male.performances.map((p) => p.level))).toEqual(
      new Set(["INT", "NAT", "ZON", "REG", "DEP"]),
    );
    expect(male.performances.every((p) => p.race.relayLegs === null)).toBe(true);
  });

  it("nageur introuvable", () => {
    expect(() => parsePerformances("<html><body>Aucun individu</body></html>")).toThrow(
      expect.objectContaining({ code: "NOT_FOUND" }),
    );
  });
});
