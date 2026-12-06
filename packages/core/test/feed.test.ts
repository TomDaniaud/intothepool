import { describe, expect, it } from "vitest";
import { buildFeed, recentHighlights, shiftDay } from "../src/analysis/feed";
import type { Moment, RaceRecord } from "../src/analysis/moments";

let n = 0;
const race = (date: string, timeCs: number, extra: Partial<RaceRecord> = {}): RaceRecord => ({
  resultId: `r${++n}`,
  competitionId: "c1",
  competitionName: "Meeting",
  location: "Rennes",
  level: "REGIONAL",
  poolSize: "25",
  startsAt: new Date(`${date}T09:00:00Z`),
  date,
  distance: 100,
  stroke: "NL",
  gender: "F",
  round: "Séries",
  category: null,
  rank: 5,
  timeCs,
  points: null,
  hasLaterRound: false,
  provisional: false,
  ...extra,
});
const swimmer = (iuf: string) => ({ iuf, firstName: "Nora", lastName: "X", gender: "F" });
const moment = (date: string, kinds: Moment["kinds"], rank: number | null = null): Moment => ({
  race: race(date, 6000, { rank }),
  kinds,
  previousBestCs: null,
});

describe("shiftDay", () => {
  it("recule de n jours, à travers les mois", () => {
    expect(shiftDay("2026-12-06", -30)).toBe("2026-11-06");
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("recentHighlights", () => {
  it("ajoute les records battus aux moments, dans la fenêtre seulement", () => {
    const old = race("2026-10-01", 6500);
    const pbOut = race("2026-10-20", 6450);
    const pb = race("2026-11-20", 6400);
    const slower = race("2026-11-25", 6600);
    const out = recentHighlights([old, pbOut, pb, slower], [], "2026-11-06");
    expect(out.map((m) => m.race.resultId)).toEqual([pb.resultId]);
    expect(out[0]?.kinds).toEqual(["record"]);
    expect(out[0]?.previousBestCs).toBe(6450);
  });

  it("garde un seul record par épreuve : le dernier, face au record d'avant la période", () => {
    const old = race("2026-10-01", 14000);
    const heat = race("2026-11-28", 13831);
    const final = race("2026-11-28", 13821, {
      startsAt: new Date("2026-11-28T16:00:00Z"),
      round: "Finale A",
    });
    const out = recentHighlights([old, heat, final], [], "2026-11-06");
    expect(out.map((m) => m.race.resultId)).toEqual([final.resultId]);
    expect(out[0]?.previousBestCs).toBe(14000);
  });

  it("ne double pas un podium qui est aussi un record", () => {
    const old = race("2026-10-01", 6500);
    const gold = race("2026-11-20", 6400, { rank: 1 });
    const out = recentHighlights([old, gold], [], "2026-11-06");
    expect(out).toHaveLength(1);
    expect(out[0]?.kinds).toEqual(["record", "podium"]);
  });
});

describe("buildFeed", () => {
  const today = "2026-12-06";

  it("met en tête la compétition la plus proche avec ses nageurs suivis", () => {
    const comp = {
      id: "c9",
      name: "Interclubs",
      location: "Brest",
      startDate: "2026-12-09",
      endDate: null,
    };
    const later = { ...comp, id: "c10", startDate: "2026-12-30" };
    const feed = buildFeed(
      [
        { swimmer: swimmer("1"), nextCompetition: comp, highlights: [] },
        { swimmer: swimmer("2"), nextCompetition: later, highlights: [] },
        { swimmer: swimmer("3"), nextCompetition: comp, highlights: [] },
      ],
      today,
    );
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({ kind: "upcoming", days: 3 });
    if (feed[0]?.kind === "upcoming") {
      expect(feed[0].swimmers.map((s) => s.iuf)).toEqual(["1", "3"]);
    }
  });

  it("compte une compétition en cours comme aujourd'hui", () => {
    const live = {
      id: "c1",
      name: "M",
      location: null,
      startDate: "2026-12-05",
      endDate: "2026-12-07",
    };
    const feed = buildFeed(
      [{ swimmer: swimmer("1"), nextCompetition: live, highlights: [] }],
      today,
    );
    expect(feed[0]).toMatchObject({ kind: "upcoming", days: 0 });
  });

  it("classe les faits du plus récent au plus ancien, médaille d'abord le même jour", () => {
    const feed = buildFeed(
      [
        {
          swimmer: swimmer("1"),
          nextCompetition: null,
          highlights: [moment("2026-11-20", ["record"]), moment("2026-11-30", ["record"])],
        },
        {
          swimmer: swimmer("2"),
          nextCompetition: null,
          highlights: [moment("2026-11-30", ["podium"], 2)],
        },
      ],
      today,
    );
    expect(
      feed.map((i) => (i.kind === "moment" ? `${i.swimmer.iuf}-${i.moment.race.date}` : "")),
    ).toEqual(["2-2026-11-30", "1-2026-11-30", "1-2026-11-20"]);
  });

  it("garde au plus 3 cartes par nageur et respecte la limite", () => {
    const many = ["01", "02", "03", "04", "05"].map((d) => moment(`2026-11-${d}`, ["record"]));
    const feed = buildFeed(
      [
        { swimmer: swimmer("1"), nextCompetition: null, highlights: many },
        { swimmer: swimmer("2"), nextCompetition: null, highlights: many },
      ],
      today,
      5,
    );
    expect(feed).toHaveLength(5);
    expect(feed.filter((i) => i.kind === "moment" && i.swimmer.iuf === "1")).toHaveLength(3);
  });
});
