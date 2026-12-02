import { describe, expect, it } from "vitest";
import {
  computeMoments,
  type HistoryTime,
  isPodium,
  personalRecords,
  previousBest,
  type RaceRecord,
  seasonStart,
} from "../src/analysis/moments";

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
const hist = (performedOn: string, timeCs: number, extra: Partial<HistoryTime> = {}) => ({
  distance: 100,
  stroke: "NL",
  poolSize: "25" as const,
  timeCs,
  performedOn,
  ...extra,
});

describe("previousBest", () => {
  it("prend le meilleur temps antérieur, même épreuve et même bassin", () => {
    const a = race("2026-10-01", 6500);
    const b = race("2026-10-20", 6400, { poolSize: "50" });
    const c = race("2026-11-10", 6450);
    expect(previousBest(c, [a, b, c])).toBe(6500);
  });

  it("ignore l'historique du jour même (il contient la course) mais garde le tour du matin", () => {
    const morning = race("2026-11-28", 6420);
    const final = race("2026-11-28", 6390, {
      startsAt: new Date("2026-11-28T16:00:00Z"),
      round: "Finale A",
    });
    const history = [hist("2026-11-28", 6390), hist("2026-11-28", 6420), hist("2026-09-01", 6450)];
    expect(previousBest(morning, [morning, final], history)).toBe(6450);
    expect(previousBest(final, [morning, final], history)).toBe(6420);
  });

  it("null sans temps antérieur ou sans bassin connu", () => {
    const a = race("2026-10-01", 6500);
    expect(previousBest(a, [a])).toBeNull();
    expect(previousBest(race("2026-10-02", 6400, { poolSize: null }), [a])).toBeNull();
  });
});

describe("isPodium", () => {
  it("finale A ou finale sans lettre, pas finale B", () => {
    expect(isPodium(race("2026-11-28", 1, { round: "Finale A", rank: 2 }))).toBe(true);
    expect(isPodium(race("2026-11-28", 1, { round: "Finale", rank: 3 }))).toBe(true);
    expect(isPodium(race("2026-11-28", 1, { round: "Finale B", rank: 1 }))).toBe(false);
  });

  it("séries : seulement sans tour qualificatif ensuite", () => {
    expect(isPodium(race("2026-11-28", 1, { rank: 1 }))).toBe(true);
    expect(isPodium(race("2026-11-28", 1, { rank: 1, hasLaterRound: true }))).toBe(false);
    expect(isPodium(race("2026-11-28", 1, { round: "Demi-finale 1", rank: 1 }))).toBe(false);
    expect(isPodium(race("2026-11-28", 1, { rank: 4 }))).toBe(false);
  });

  it("jamais sur une place provisoire (compétition pas encore archivée)", () => {
    expect(isPodium(race("2026-11-28", 1, { round: "Finale A", rank: 1, provisional: true }))).toBe(
      false,
    );
  });
});

describe("computeMoments", () => {
  it("médailles seulement : un record ou une finale sans médaille n'est pas un moment", () => {
    const races = [
      race("2026-06-01", 6500), // saison précédente : base du record
      race("2026-10-01", 6450), // record seul : pas un moment
      race("2026-10-01", 6440, {
        round: "Finale A",
        rank: 2,
        startsAt: new Date("2026-10-01T16:00:00Z"),
      }), // médaille, finale et record : étiquettes du moment
      race("2026-10-02", 6460, { round: "Finale B", rank: 1 }), // finale B : pas une médaille
      race("2026-11-10", 6460, { rank: 3 }), // médaille en série finale
    ];
    const moments = computeMoments(races, [], seasonStart("2026-11-29"));
    expect(moments.map((m) => [m.race.date, m.kinds])).toEqual([
      ["2026-11-10", ["podium"]],
      ["2026-10-01", ["record", "podium", "final"]],
    ]);
    expect(moments[1]?.previousBestCs).toBe(6450);
    expect(moments[0]?.previousBestCs).toBeNull();
  });
});

describe("seasonStart", () => {
  it("1er septembre de la saison en cours", () => {
    expect(seasonStart("2026-11-29")).toBe("2026-09-01");
    expect(seasonStart("2027-03-02")).toBe("2026-09-01");
    expect(seasonStart("2026-09-01")).toBe("2026-09-01");
  });
});

describe("personalRecords", () => {
  it("le meilleur temps par épreuve et bassin, avec le lieu", () => {
    const records = personalRecords(
      [
        race("2026-10-01", 6450, { location: "Rennes" }),
        race("2026-10-01", 3100, { distance: 50 }),
      ],
      [
        { ...hist("2025-05-01", 6400), city: "SAINT-MALO" },
        { ...hist("2026-10-01", 3100, { distance: 50 }), city: "RENNES" },
      ],
    );
    expect(records).toEqual([
      expect.objectContaining({ distance: 50, timeCs: 3100, competitionId: "c1", place: "Rennes" }),
      expect.objectContaining({
        distance: 100,
        timeCs: 6400,
        place: "Saint-Malo",
        competitionId: null,
      }),
    ]);
  });
});

describe("computeMoments, historique Extranat", () => {
  it("un record connu seulement d'Extranat n'est un moment que s'il qualifie", () => {
    const inBase = race("2026-10-11", 6000);
    const history = [
      { ...hist("2026-06-01", 6100), city: "ANNECY" },
      { ...hist("2026-10-11", 6000), city: "CLUSES" }, // déjà en base
      { ...hist("2026-11-07", 5990), city: "VILLEFRANCHE-SUR-SAÔNE" },
      { ...hist("2026-11-07", 5950), city: "VILLEFRANCHE-SUR-SAÔNE" },
      { ...hist("2026-11-08", 5970), city: "LYON" }, // pas un record
    ];
    expect(computeMoments([inBase], history, "2026-09-01")).toEqual([]);

    const moments = computeMoments([inBase], history, "2026-09-01", [
      {
        gridName: "Championnats de France",
        distance: 100,
        stroke: "NL",
        poolSize: "25",
        timeCs: 5950,
        date: "2026-11-07",
        resultId: null,
        place: "VILLEFRANCHE-SUR-SAÔNE",
      },
    ]);
    expect(
      moments.map((m) => [m.race.date, m.race.resultId, m.race.timeCs, m.kinds, m.previousBestCs]),
    ).toEqual([["2026-11-07", null, 5950, ["record", "qualification"], 6000]]);
    expect(moments[0]?.race.location).toBe("Villefranche-sur-Saône");
    expect(moments[0]?.championships).toEqual(["Championnats de France"]);
  });
});
