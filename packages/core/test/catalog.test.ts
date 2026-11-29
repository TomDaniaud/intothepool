import { describe, expect, it } from "vitest";
import { tallyMedals } from "../src/catalog";

describe("tallyMedals", () => {
  it("compte or, argent et bronze par club et classe à l'olympique", () => {
    const table = tallyMedals([
      { rank: 1, clubId: "1", clubName: "CN Marseille" },
      { rank: 3, clubId: "1", clubName: "CN Marseille" },
      { rank: 2, clubId: "2", clubName: "Olympic Nice" },
      { rank: 2, clubId: "2", clubName: "Olympic Nice" },
      { rank: 1, clubId: "3", clubName: "Dauphins d'Annecy" },
      { rank: 1, clubId: null, clubName: "Équipe sans club" },
      { rank: 4, clubId: "2", clubName: "Olympic Nice" },
      { rank: null, clubId: "2", clubName: "Olympic Nice" },
      { rank: 1, clubId: null, clubName: null },
    ]);
    expect(table).toEqual([
      { id: "1", name: "CN Marseille", gold: 1, silver: 0, bronze: 1 },
      { id: "3", name: "Dauphins d'Annecy", gold: 1, silver: 0, bronze: 0 },
      { id: null, name: "Équipe sans club", gold: 1, silver: 0, bronze: 0 },
      { id: "2", name: "Olympic Nice", gold: 0, silver: 2, bronze: 0 },
    ]);
  });
});
