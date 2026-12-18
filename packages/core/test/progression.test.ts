import { describe, expect, it } from "vitest";
import {
  computeProgression,
  type PerformanceInput,
  seasonSummary,
} from "../src/analysis/progression";

const perf = (
  date: string,
  timeCs: number,
  extra: Partial<PerformanceInput> = {},
): PerformanceInput => ({
  distance: 100,
  stroke: "NL",
  poolSize: "25",
  timeCs,
  performedOn: date,
  level: "REG",
  points: null,
  ...extra,
});

describe("computeProgression", () => {
  const today = "2026-11-28";
  const list = [
    perf("2025-01-10", 6500),
    perf("2025-03-02", 6420),
    perf("2025-06-15", 6450), // pas un record
    perf("2026-02-01", 6380),
    perf("2026-10-05", 6395),
    perf("2026-05-01", 3000, { distance: 50 }),
    perf("2026-05-01", 6900, { poolSize: "50" }),
  ];
  const result = computeProgression(list, today);
  const nl100 = result.find((r) => r.distance === 100 && r.poolSize === "25");

  it("sépare épreuves et bassins, triés (25 m d'abord, puis nage, puis distance)", () => {
    expect(result.map((r) => `${r.poolSize}-${r.stroke}-${r.distance}`)).toEqual([
      "25-NL-50",
      "25-NL-100",
      "50-NL-100",
    ]);
  });

  it("retrace les records personnels successifs", () => {
    expect(nl100?.bestHistory).toEqual([
      { timeCs: 6500, date: "2025-01-10" },
      { timeCs: 6420, date: "2025-03-02" },
      { timeCs: 6380, date: "2026-02-01" },
    ]);
    expect(nl100?.personalBest).toEqual({ timeCs: 6380, date: "2026-02-01" });
    expect(nl100?.points.map((p) => p.personalBest)).toEqual([true, true, false, true, false]);
  });

  it("mesure le progrès sur 12 mois et l'écart au record", () => {
    // Meilleur des 12 derniers mois : 63.80 ; meilleur d'avant : 64.20 → +0.40 de progrès
    expect(nl100?.yearImprovementCs).toBe(40);
    expect(nl100?.lastYear).toEqual({ bestCs: 6380, gapToPbCs: 0 });
    expect(nl100?.count).toBe(5);
    expect(nl100?.lastDate).toBe("2026-10-05");
  });

  it("sans performance récente ou ancienne, pas de comparaison", () => {
    const only = computeProgression([perf("2026-06-01", 6000)], today)[0];
    expect(only?.yearImprovementCs).toBeNull();
    expect(only?.lastYear).toEqual({ bestCs: 6000, gapToPbCs: 0 });
    const old = computeProgression([perf("2020-06-01", 6000)], today)[0];
    expect(old?.lastYear).toBeNull();
  });

  it("aucune performance", () => {
    expect(computeProgression([], today)).toEqual([]);
  });
});

describe("seasonSummary", () => {
  const today = "2026-11-28";
  const events = computeProgression(
    [
      perf("2025-03-02", 6420, { points: 700 }),
      perf("2025-10-05", 6390, { points: 710 }), // record, saison passée
      perf("2026-10-05", 6400, { points: 705 }), // pas un record
      perf("2026-11-02", 6350, { points: 725, city: "RENNES" }), // record de la saison
      perf("2026-11-02", 3000, { distance: 50, points: 740 }), // première course : pas un record battu
    ],
    today,
  );

  it("compte les records battus depuis le début de saison, hors premières courses", () => {
    expect(seasonSummary(events, "2026-09-01", today).recordsBeaten).toBe(1);
  });

  it("compte les épreuves nagées et celles en record cette saison", () => {
    const s = seasonSummary(events, "2026-09-01", today);
    expect(s.eventsSwum).toBe(2);
    expect(s.eventsWithRecord).toBe(1);
  });

  it("compare la meilleure cote des 12 derniers mois à celle des 12 mois d'avant", () => {
    // Depuis le 28/11/2025 : 740 au 50 NL ; du 28/11/2024 au 28/11/2025 : 710 au 100 NL
    expect(seasonSummary(events, "2026-09-01", today).pointsTrend).toEqual({
      distance: 50,
      stroke: "NL",
      poolSize: "25",
      points: 740,
      previous: 710,
    });
    expect(seasonSummary([], "2026-09-01", today).pointsTrend).toBeNull();
  });

  it("retient le dernier record battu, hors premières courses", () => {
    expect(seasonSummary(events, "2026-09-01", today).lastRecord).toEqual({
      distance: 100,
      stroke: "NL",
      poolSize: "25",
      timeCs: 6350,
      date: "2026-11-02",
    });
  });

  it("retient la course la mieux cotée de la saison", () => {
    expect(seasonSummary(events, "2026-09-01", today).bestPerformance).toEqual({
      distance: 50,
      stroke: "NL",
      poolSize: "25",
      timeCs: 3000,
      date: "2026-11-02",
      points: 740,
    });
  });

  it("garde la ville de chaque course, en casse normale", () => {
    const nl100 = events.find((e) => e.distance === 100);
    expect(nl100?.points.at(-1)?.city).toBe("Rennes");
    expect(nl100?.points[0]?.city).toBeNull();
  });

  it("sans course cette saison : rien", () => {
    // La forme se mesure sur 12 mois, pas sur la saison : elle reste
    expect(seasonSummary(events, "2027-09-01", today)).toMatchObject({
      recordsBeaten: 0,
      eventsSwum: 0,
      eventsWithRecord: 0,
      bestPerformance: null,
    });
  });
});
