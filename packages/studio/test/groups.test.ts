import { describe, expect, it } from "vitest";
import { bestRelay, FREE_LEGS, followCohort, MEDLEY_LEGS, type RelaySwimmer } from "../src";

describe("trajectoires", () => {
  const start = {
    iufs: ["a", "b", "c", "moi", "d", "e", "f", "loin"],
    times: [5950, 5960, 5990, 6000, 6000, 6020, 6040, 7000],
  };
  it("retrouve plus tard les nageurs du même niveau", () => {
    const end = { iufs: ["a", "c", "d", "e", "f"], times: [5700, 5800, 5900, 5950, 6100] };
    const cohort = followCohort(start, end, 6000, "moi");
    expect(cohort).toMatchObject({ count: 6, fromCs: 5950, toCs: 6040, still: 5 });
    expect(cohort?.times).toEqual({ fast: 5800, middle: 5900, slow: 5950 });
    expect(cohort?.improvedPercent).toBe(80);
    expect(cohort?.gains?.fast).toBeGreaterThan(cohort?.gains?.slow as number);
  });
  it("ne tire rien d'un groupe trop petit", () => {
    expect(followCohort(start, { iufs: ["a"], times: [5700] }, 6000)).toMatchObject({
      still: 1,
      times: null,
      improvedPercent: null,
    });
    expect(followCohort(start, start, 9000)).toBeNull();
  });
});

describe("relais", () => {
  const swimmer = (
    id: string,
    gender: "F" | "M",
    times: Record<string, number>,
  ): RelaySwimmer<null> => ({
    id,
    gender,
    swims: Object.fromEntries(
      Object.entries(times).map(([k, timeCs]) => [k, { timeCs, source: null }]),
    ),
  });
  it("place chacun où il est le plus utile, pas où il est le meilleur", () => {
    // A est le plus rapide partout, mais B ne sait nager que le crawl
    const relay = bestRelay(
      [
        swimmer("A", "F", { NL: 2500, PAP: 2700, DOS: 2900 }),
        swimmer("B", "F", { NL: 2600 }),
        swimmer("C", "F", { DOS: 3000, NL: 2700 }),
        swimmer("D", "F", { BRASSE: 3300 }),
      ],
      MEDLEY_LEGS,
    );
    expect(relay?.legs.map((l) => l.swimmer.id)).toEqual(["C", "D", "A", "B"]);
    expect(relay?.timeCs).toBe(3000 + 3300 + 2700 + 2600);
  });
  it("respecte deux femmes et deux hommes en mixte", () => {
    const men = [2300, 2310, 2320, 2330].map((t, i) => swimmer(`h${i}`, "M", { NL: t }));
    const women = [2600, 2610].map((t, i) => swimmer(`f${i}`, "F", { NL: t }));
    expect(bestRelay([...men, ...women], FREE_LEGS, true)?.timeCs).toBe(2300 + 2310 + 2600 + 2610);
    expect(bestRelay(men, FREE_LEGS, true)).toBeNull();
    expect(bestRelay(women, FREE_LEGS)).toBeNull();
  });
});
