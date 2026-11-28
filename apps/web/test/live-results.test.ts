import { describe, expect, it } from "vitest";
import { categoryMatchesAge, findLaneResult, type LiveResult } from "../src/lib/live-results";

const result = (
  lastName: string,
  firstName: string,
  birthYear: number,
  club: string,
  timeCs: number,
): LiveResult => ({
  rank: null,
  status: "OK",
  statusDetail: null,
  timeCs,
  points: null,
  qualification: null,
  horsConcours: false,
  structureName: club,
  swimmer: { iuf: null, lastName, firstName, birthYear },
  splits: [],
  relayLegs: [],
});

describe("findLaneResult", () => {
  const results = [
    result("NAGEUR", "Alix", 2012, "CN ANNECY", 14000),
    result("BASSIN", "Élodie", 2012, "DAUPHINS ROMANAIS PÉAGEOIS", 14100),
    result("BASSIN", "Léa", 2011, "CN ANNECY", 14200),
  ];

  it("associe par nom complet et année", () => {
    const lane = {
      name: "NAGEUR Alix",
      birthYear: 2012,
      structureName: "CN ANNECY",
      isRelay: false,
    };
    expect(findLaneResult(lane, results, new Set())?.timeCs).toBe(14000);
  });

  it("nom abrégé dans la série : nom de famille + année + club", () => {
    const lane = {
      name: "BASSIN �.L.Z.",
      birthYear: 2012,
      structureName: "DAUPHINS ROMANAIS PÉAGEOIS",
      isRelay: false,
    };
    expect(findLaneResult(lane, results, new Set())?.timeCs).toBe(14100);
  });

  it("un résultat n'est attribué qu'une fois", () => {
    const used = new Set<LiveResult>();
    const lane = {
      name: "NAGEUR Alix",
      birthYear: 2012,
      structureName: "CN ANNECY",
      isRelay: false,
    };
    expect(findLaneResult(lane, results, used)).not.toBeNull();
    expect(findLaneResult(lane, results, used)).toBeNull();
  });

  it("relais : par club", () => {
    const lane = {
      name: "PREMIER Relayeur",
      birthYear: 2010,
      structureName: "CN Annecy",
      isRelay: true,
    };
    expect(findLaneResult(lane, results, new Set())?.structureName).toBe("CN ANNECY");
  });

  it("aucun résultat correspondant", () => {
    const lane = { name: "INCONNU Paul", birthYear: 2000, structureName: null, isRelay: false };
    expect(findLaneResult(lane, results, new Set())).toBeNull();
  });
});

describe("categoryMatchesAge", () => {
  it.each([
    ["U15", 15, true],
    ["U15", 16, false],
    ["U16 et +", 16, true],
    ["U16 et +", 15, false],
    ["C13", 87, null],
    [null, 15, null],
    ["U15", null, null],
  ] as const)("%s, %s ans → %s", (category, age, expected) => {
    expect(categoryMatchesAge(category, age)).toBe(expected);
  });
});
