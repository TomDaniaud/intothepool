import { describe, expect, it } from "vitest";
import { addDays, parisDateTime, todayInParis } from "../src/sync/dates";
import { createSwimmerMatcher } from "../src/sync/match";
import { roundKey } from "../src/sync/rounds";
import { pauseUntil } from "../src/sync/runs";
import { indexPlan } from "../src/sync/sync";

describe("createSwimmerMatcher", () => {
  const match = createSwimmerMatcher([
    { iuf: "1", lastName: "NAGEUR", firstName: "Alix", birthYear: 2010, structureId: "10" },
    { iuf: "2", lastName: "BASSIN", firstName: "Léo", birthYear: 1950, structureId: "20" },
    { iuf: "3", lastName: "BASSIN", firstName: "Léo", birthYear: 1950, structureId: "30" },
    { iuf: "4", lastName: "COULOIR", firstName: "Zoé", birthYear: 1960, structureId: "40" },
    { iuf: "5", lastName: "COULOIR", firstName: "Zoé", birthYear: 1960, structureId: "40" },
  ]);

  it("retrouve un nageur par nom et année, sans tenir compte des accents ni de la casse", () => {
    expect(
      match({ lastName: "Nageur", firstName: "ALIX", birthYear: 2010, structureId: null }),
    ).toBe("1");
  });

  it("refuse une année différente", () => {
    expect(
      match({ lastName: "NAGEUR", firstName: "Alix", birthYear: 2011, structureId: null }),
    ).toBeNull();
  });

  it("départage des homonymes par le club", () => {
    expect(
      match({ lastName: "BASSIN", firstName: "Leo", birthYear: 1950, structureId: "30" }),
    ).toBe("3");
  });

  it("ne devine pas quand l'ambiguïté persiste", () => {
    expect(
      match({ lastName: "BASSIN", firstName: "Léo", birthYear: 1950, structureId: null }),
    ).toBeNull();
    expect(
      match({ lastName: "COULOIR", firstName: "Zoé", birthYear: 1960, structureId: "40" }),
    ).toBeNull();
  });

  it("nageur inconnu", () => {
    expect(
      match({ lastName: "INCONNU", firstName: "X", birthYear: 2000, structureId: null }),
    ).toBeNull();
  });
});

describe("roundKey", () => {
  const race = {
    label: "200 Nage Libre Dames",
    distance: 200,
    stroke: "NL" as const,
    gender: "F" as const,
    relayLegs: null,
  };

  it("même clé pour le programme et les résultats", () => {
    expect(roundKey(race, "Finale A", "U15", "a")).toBe(roundKey(race, "finale a", "u15", "b"));
  });

  it("séries et finale diffèrent", () => {
    expect(roundKey(race, "Séries", null, "")).not.toBe(roundKey(race, "Finale A", null, ""));
  });
});

describe("dates", () => {
  it("date du jour à Paris", () => {
    // 23h30 UTC le 31 décembre = 0h30 le 1er janvier à Paris
    expect(todayInParis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });

  it("convertit une heure de Paris en UTC (hiver et été)", () => {
    expect(parisDateTime("2026-11-27", "10:44")?.toISOString()).toBe("2026-11-27T09:44:00.000Z");
    expect(parisDateTime("2026-07-14", "10:00")?.toISOString()).toBe("2026-07-14T08:00:00.000Z");
    expect(parisDateTime(null, "10:00")).toBeNull();
  });
});

describe("addDays", () => {
  it("avance d'un nombre de jours, en changeant de mois et d'année", () => {
    expect(addDays("2026-11-28", 7)).toBe("2026-12-05");
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29");
  });
});

describe("pauseUntil", () => {
  const at = (iso: string) => new Date(iso);
  const run = (iso: string, blocked: boolean) => ({ finishedAt: at(iso), blocked });

  it("pas de pause sans blocage récent", () => {
    expect(pauseUntil([], at("2026-11-29T02:00:00Z"))).toBeNull();
    expect(pauseUntil([run("2026-11-29T01:00:00Z", false)], at("2026-11-29T01:10:00Z"))).toBeNull();
  });

  it("2 h après un premier blocage", () => {
    const runs = [run("2026-11-29T00:22:00Z", true), run("2026-11-28T23:22:00Z", false)];
    expect(pauseUntil(runs, at("2026-11-29T01:41:00Z"))).toEqual(at("2026-11-29T02:22:00Z"));
    expect(pauseUntil(runs, at("2026-11-29T02:30:00Z"))).toBeNull();
  });

  it("doublée à chaque blocage consécutif, 12 h au plus", () => {
    const now = at("2026-11-29T05:00:00Z");
    const blocked = (n: number) =>
      Array.from({ length: n }, () => run("2026-11-29T04:00:00Z", true));
    expect(pauseUntil(blocked(2), now)).toEqual(at("2026-11-29T08:00:00Z"));
    expect(pauseUntil(blocked(3), now)).toEqual(at("2026-11-29T12:00:00Z"));
    expect(pauseUntil(blocked(5), now)).toEqual(at("2026-11-29T16:00:00Z"));
  });

  it("un passage réussi remet le compteur à zéro", () => {
    const runs = [
      run("2026-11-29T04:00:00Z", true),
      run("2026-11-29T01:00:00Z", false),
      run("2026-11-29T00:00:00Z", true),
    ];
    expect(pauseUntil(runs, at("2026-11-29T05:00:00Z"))).toEqual(at("2026-11-29T06:00:00Z"));
  });
});

describe("indexPlan", () => {
  it("premier passage : participants, clubs et programme", () => {
    expect(indexPlan({ id: "1", urgency: 2, neverIndexed: true, hasProgramme: false })).toEqual({
      withClubs: true,
      withProgramme: true,
      cost: 3,
    });
  });

  it("compétition proche déjà indexée : participants et programme", () => {
    expect(indexPlan({ id: "1", urgency: 0, neverIndexed: false, hasProgramme: true })).toEqual({
      withClubs: false,
      withProgramme: true,
      cost: 2,
    });
  });

  it("compétition lointaine avec programme : participants seulement", () => {
    expect(indexPlan({ id: "1", urgency: 2, neverIndexed: false, hasProgramme: true })).toEqual({
      withClubs: false,
      withProgramme: false,
      cost: 1,
    });
  });

  it("programme absent : relu même pour une compétition lointaine", () => {
    expect(
      indexPlan({ id: "1", urgency: 2, neverIndexed: false, hasProgramme: false }).withProgramme,
    ).toBe(true);
  });
});
