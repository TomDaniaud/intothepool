import { describe, expect, it } from "vitest";
import {
  ageInSeason,
  compareLaps,
  compareSwimmers,
  type EventSummary,
  formatPercent,
  formBy,
  halfGapCs,
  idealSwim,
  laps,
  level,
  markRecords,
  nextRace,
  pace,
  parseEventKey,
  poolGaps,
  projectTime,
  type Race,
  rankClubs,
  rankingSeasonBounds,
  rankingSeasonOf,
  reach,
  referenceSwim,
  scaleSwim,
  seasonGains,
  standing,
  summarizeEvents,
  summarizeSeasons,
  summarizeSwimmer,
  summarizeYears,
  tally,
  toCsv,
} from "../src";

const race = (date: string, timeCs: number, over: Partial<Race> = {}): Race => ({
  distance: 100,
  stroke: "NL",
  pool: 25,
  timeCs,
  date,
  points: null,
  level: "REG",
  city: null,
  club: null,
  splits: [],
  ...over,
});

describe("saisons des classements", () => {
  it("suit les trois calendriers successifs d'Extranat", () => {
    expect(rankingSeasonOf("2016-07-02")).toBe(2016);
    expect(rankingSeasonOf("2019-10-01")).toBe(2020);
    expect(rankingSeasonOf("2020-08-31")).toBe(2020);
    expect(rankingSeasonOf("2020-09-01")).toBe(2021);
    expect(rankingSeasonOf("2021-12-31")).toBe(2021);
    expect(rankingSeasonOf("2022-01-01")).toBe(2022);
    expect(rankingSeasonOf("2026-12-12")).toBe(2026);
  });
  it("borne chaque saison sans trou ni recouvrement", () => {
    for (let s = 2005; s < 2030; s++) {
      const { start, end } = rankingSeasonBounds(s);
      expect(rankingSeasonOf(start)).toBe(s);
      expect(rankingSeasonOf(end)).toBe(s);
      const next = new Date(`${end}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      expect(rankingSeasonBounds(s + 1).start).toBe(next.toISOString().slice(0, 10));
    }
    expect(ageInSeason(2026, 2010)).toBe(16);
  });
});

describe("classements", () => {
  const top = { total: 400, times: Array.from({ length: 100 }, (_, i) => 5000 + i * 10) };
  it("donne le rang exact parmi les temps connus, ex æquo compris", () => {
    expect(standing(top, 4900)).toMatchObject({ rank: 1, topPercent: 0.25 });
    expect(standing(top, 5100)).toMatchObject({ rank: 11 });
    expect(standing(top, 5990)).toMatchObject({ rank: 100, topPercent: 25 });
  });
  it("au-delà, dit seulement de quel top le nageur est exclu", () => {
    expect(standing(top, 6100)).toEqual({ total: 400, rank: null, topPercent: 25 });
    expect(standing({ total: 2, times: [1, 2] }, 3)).toMatchObject({ rank: 2 });
    expect(standing({ total: 0, times: [] }, 3)).toBeNull();
  });
  it("calcule les repères du top n %", () => {
    expect(level(top, 5)).toEqual({
      percent: 5,
      count: 20,
      firstCs: 5000,
      medianCs: 5095,
      entryCs: 5190,
    });
    expect(level(top, 30)).toBeNull();
  });
  it("n'arrondit jamais en faveur du nageur", () => {
    expect(formatPercent(4.91)).toBe("5");
    expect(formatPercent(4.81)).toBe("4,9");
    expect(formatPercent(10.2)).toBe("11");
    expect(formatPercent(25)).toBe("25");
  });
});

describe("épreuves", () => {
  const today = "2026-12-18";
  const one = (races: Race[]) => summarizeEvents(races, today)[0] as EventSummary;
  it("classe l'état d'une épreuve", () => {
    expect(one([race("2025-01-10", 6000), race("2026-05-01", 5900)])).toMatchObject({
      state: "progress",
      gainCs: 100,
    });
    expect(one([race("2025-06-10", 6000), race("2026-05-01", 6010)]).state).toBe("plateau");
    expect(one([race("2025-06-10", 6000), race("2026-05-01", 6200)]).state).toBe("behind");
    expect(one([race("2026-05-01", 6200)]).state).toBe("new");
    expect(one([race("2024-05-01", 6200)]).state).toBe("inactive");
    // Aucune course l'année d'avant : comparaison au record
    expect(one([race("2022-05-01", 6000), race("2026-05-01", 6300)]).state).toBe("behind");
  });
  it("résume les saisons et repère les records", () => {
    const rows = summarizeSeasons(
      [
        race("2024-02-01", 6200),
        race("2025-02-01", 6000),
        race("2025-03-01", 6100),
        race("2026-02-01", 6050),
      ],
      2010,
    );
    expect(rows.map((r) => [r.season, r.age, r.gainCs, r.record])).toEqual([
      [2024, 14, null, true],
      [2025, 15, 200, true],
      [2026, 16, -50, false],
    ]);
    expect(rows[1]?.medianCs).toBe(6050);
  });
  it("marque les records à leur date", () => {
    const marked = markRecords([
      race("2025-02-01", 6000),
      race("2024-02-01", 6200),
      race("2026-02-01", 6050),
    ]);
    expect(marked.map((r) => r.record)).toEqual([true, true, false]);
    expect(marked[1]?.previousCs).toBe(6200);
  });
  it("compare les bassins et la forme", () => {
    const events = summarizeEvents(
      [race("2026-02-01", 6000), race("2026-03-01", 6180, { pool: 50 })],
      today,
    );
    expect(poolGaps(events)[0]).toMatchObject({ gapCs: 180, gapPercent: 3 });
    const form = formBy(
      [race("2026-02-01", 6060), race("2026-07-01", 6000), race("2026-11-01", 6120)],
      (r) => r.date.slice(5, 7),
    );
    expect(form.find((f) => f.key === "07")?.gapPercent).toBe(0);
    expect(form.find((f) => f.key === "11")?.gapPercent).toBe(2);
  });
  it("relit les clés d'épreuve", () => {
    expect(parseEventKey("50-4N-200")).toEqual({ pool: 50, stroke: "4N", distance: 200 });
    expect(parseEventKey("30-NL-100")).toBeNull();
  });
});

describe("passages", () => {
  const swim = (splits: number[], timeCs: number) => ({
    distance: 200,
    timeCs,
    splits: splits.map((cumulativeCs, i) => ({ distance: (i + 1) * 50, cumulativeCs })),
  });
  it("découpe et compare deux courses", () => {
    const mine = swim([2800, 5900, 9100], 12200);
    expect(laps(mine).map((l) => l.lapCs)).toEqual([2800, 3100, 3200, 3100]);
    const cmp = compareLaps(mine, swim([2850, 5850, 8900], 11900));
    expect(cmp.map((c) => c.deltaCs)).toEqual([-50, 100, 150, 100]);
    expect(cmp.at(-1)?.totalDeltaCs).toBe(300);
    expect(halfGapCs(mine)).toBe(400);
  });
  it("ne compare que les distances communes", () => {
    const partial = { ...swim([], 12000), splits: [{ distance: 100, cumulativeCs: 5900 }] };
    expect(
      compareLaps(partial, swim([2850, 5850, 8900], 11900)).map((c) => [c.from, c.to]),
    ).toEqual([
      [0, 100],
      [100, 200],
    ]);
    expect(compareLaps(swim([], 12000), partial)).toEqual([]);
  });
  it("calcule une course de référence médiane", () => {
    const list = [
      swim([2800, 5800, 8800], 11800),
      swim([2900, 6000, 9100], 12200),
      swim([3000, 6200, 9400], 12600),
    ];
    expect(referenceSwim(list)).toMatchObject({ timeCs: 12200, count: 3 });
    expect(referenceSwim(list.slice(0, 2))).toBeNull();
  });
  it("assemble la course idéale avec les meilleures portions", () => {
    const list = [swim([2900, 6000, 9100], 12200), swim([3000, 6050, 9100], 12100)];
    const ideal = idealSwim(list);
    // 29.00 + 30.50 + 30.50 + 30.00
    expect(ideal?.timeCs).toBe(12000);
    expect(ideal?.from.map((s) => list.indexOf(s))).toEqual([0, 1, 1, 1]);
    expect(idealSwim(list.slice(0, 1))).toBeNull();
  });
  it("ramène une course à un autre temps sans changer sa répartition", () => {
    expect(scaleSwim(swim([3000, 6000, 9000], 12000), 6000)).toMatchObject({
      timeCs: 6000,
      splits: [{ cumulativeCs: 1500 }, { cumulativeCs: 3000 }, { cumulativeCs: 4500 }],
    });
  });
});

describe("bilan d'un nageur", () => {
  it("résume l'année et la compare à la précédente", () => {
    const list = [
      race("2025-03-01", 6000, { points: 900 }),
      race("2026-03-01", 5940, { points: 930 }),
      race("2026-04-01", 5990, { points: 905 }),
      race("2026-04-02", 13000, { distance: 200, points: 800 }),
    ];
    const s = summarizeSwimmer(list, "2026-06-01");
    expect(s).toMatchObject({ count: 3, records: 1, topGain: 30, lastDate: "2026-04-02" });
    expect(s.gainPercent).toBeCloseTo(1, 5);
    expect(summarizeSwimmer([], "2026-06-01")).toMatchObject({
      count: 0,
      top: null,
      lastDate: null,
    });
  });
});

describe("projection", () => {
  const seasons = summarizeSeasons(
    [
      race("2023-02-01", 6400),
      race("2024-02-01", 6200),
      race("2025-02-01", 6076),
      race("2026-02-01", 6015),
    ],
    2010,
  );
  it("tire une fourchette des dernières saisons", () => {
    const p = pace(seasons);
    expect(p?.slowPercent).toBeCloseTo(1, 1);
    expect(p?.fastPercent).toBeCloseTo(3.1, 1);
    const [fast, slow] = projectTime(6015, p as NonNullable<typeof p>, 1);
    expect(fast).toBeLessThan(slow);
    expect(reach(6015, 5900, p)).toMatchObject({ missingCs: 115, fastYears: 1, slowYears: 2 });
    expect(reach(6015, 6100, p)).toMatchObject({ missingCs: 0, fastYears: 0 });
    expect(reach(6015, 4000, p).fastYears).toBeNull();
  });
  it("s'abstient sous trois saisons", () => {
    expect(pace(seasons.slice(0, 2))).toBeNull();
  });
});

describe("comparaison", () => {
  it("désigne le plus rapide, à tout âge ou au même âge", () => {
    const a = {
      iuf: "1",
      birthYear: 2010,
      races: [race("2026-02-01", 5900), race("2024-02-01", 6300)],
    };
    const b = {
      iuf: "2",
      birthYear: 2008,
      races: [race("2026-02-01", 5800), race("2022-02-01", 6400)],
    };
    const career = compareSwimmers([a, b], { kind: "career" }, "2026-12-18");
    expect(career[0]).toMatchObject({ leader: 1, gaps: [100, 0] });
    const at14 = compareSwimmers([a, b], { kind: "age", age: 14 }, "2026-12-18");
    expect(at14[0]).toMatchObject({ leader: 0, gaps: [0, 100] });
    expect(tally(career, 2)).toEqual([0, 1]);
  });
});

describe("export CSV", () => {
  it("protège les séparateurs et les formules", () => {
    expect(
      toCsv(
        ["a", "b"],
        [
          ["x;y", 1.5],
          ["=SUM(A1)", null],
          ["+0.35", "-"],
        ],
      ),
    ).toBe("\uFEFFa;b\r\n\"x;y\";1,5\r\n'=SUM(A1);\r\n+0.35;'-\r\n");
  });
});

describe("bilan des saisons", () => {
  it("résume chaque saison et la compare à celle d'avant", () => {
    const [last, middle, first] = summarizeYears(
      [
        race("2023-03-01", 6500, { points: 700 }),
        race("2024-03-01", 6200, { points: 800 }),
        race("2024-03-01", 7000, { stroke: "DOS" }),
        race("2024-06-01", 6175, { points: 810 }),
        // 2025 manquée : 2026 n'a pas de saison d'avant à laquelle se comparer
        race("2026-03-01", 6300, { points: 790 }),
      ],
      2010,
    );
    expect(first).toMatchObject({ season: 2023, age: 13, records: 0, gainPercent: null });
    expect(middle).toMatchObject({ season: 2024, count: 3, days: 2, records: 2, gainPercent: 5 });
    expect(middle?.top?.points).toBe(810);
    expect(middle?.events.map((e) => [e.best.stroke, e.gainCs, e.record])).toEqual([
      ["NL", 325, true],
      ["DOS", null, false],
    ]);
    expect(last).toMatchObject({ season: 2026, records: 0, gainPercent: null });
  });
});

describe("clubs", () => {
  it("additionne les places de chaque club parmi les 100 premiers", () => {
    const place = (iuf: string, rank: number, clubName: string | null) => ({ iuf, rank, clubName });
    expect(
      rankClubs([
        place("1", 1, "A"),
        place("1", 100, "A"),
        place("2", 2, "B"),
        place("3", 50, "B"),
        place("4", 3, null),
      ]),
    ).toMatchObject([
      { name: "B", points: 150, swimmers: 2, bestRank: 2 },
      { name: "A", points: 101, swimmers: 1, bestRank: 1 },
    ]);
  });
});

describe("prochaine course", () => {
  const list = [6000, 6060, 5980, 6040, 6100, 5990, 6020].map((t, i) =>
    race(`2026-0${i + 1}-10`, t),
  );
  it("donne la fourchette habituelle autour du meilleur de l'année", () => {
    const next = nextRace(list, "25-NL-100", "2026-08-01");
    expect(next).toMatchObject({ referenceCs: 5980, races: 6, allEvents: false });
    expect(next?.fastCs).toBeLessThan(next?.slowCs as number);
    expect(next?.beatPercent).toBeCloseTo(100 / 6);
  });
  it("s'appuie sur les autres épreuves quand celle-ci est peu nagée", () => {
    const races = [...list, race("2026-07-20", 7000, { stroke: "DOS" })];
    expect(nextRace(races, "25-DOS-100", "2026-08-01")).toMatchObject({
      referenceCs: 7000,
      allEvents: true,
    });
  });
  it("se tait sans course dans l'année, ou sans recul", () => {
    expect(nextRace(list, "25-NL-100", "2028-08-01")).toBeNull();
    expect(nextRace(list.slice(0, 3), "25-NL-100", "2026-08-01")).toBeNull();
  });
});

describe("seasonGains", () => {
  const swim = (iuf: string, distance: number, timeCs: number) => ({
    iuf,
    distance,
    stroke: "NL",
    timeCs,
  });
  it("prend le gain médian sur les épreuves communes, et ignore les nouveaux venus", () => {
    const gains = seasonGains(
      [swim("1", 50, 2970), swim("1", 100, 6300), swim("1", 200, 13000), swim("2", 50, 3000)],
      [swim("1", 50, 3000), swim("1", 100, 6000), swim("3", 50, 3000)],
    );
    expect([...gains.keys()]).toEqual(["1"]);
    expect(gains.get("1")).toBeCloseTo(-2);
  });
});
