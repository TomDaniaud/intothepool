import { FfnError } from "@intothepool/ffn";
import { describe, expect, it } from "vitest";
import { addDays, parisDateTime, todayInParis } from "../src/sync/dates";
import { createSwimmerMatcher } from "../src/sync/match";
import { roundKey } from "../src/sync/rounds";
import { pauseUntil } from "../src/sync/runs";
import {
  indexPlan,
  MAX_REMOVALS_PER_PASS,
  removalAllowed,
  skippablePageError,
} from "../src/sync/sync";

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
  const blocked = (n: number) => Array.from({ length: n }, () => run("2026-11-29T04:00:00Z", true));
  const now = at("2026-11-29T04:10:00Z");

  it("pas de pause sans blocage, ni après un blocage isolé", () => {
    expect(pauseUntil([], now)).toBeNull();
    expect(pauseUntil([run("2026-11-29T04:00:00Z", false)], now)).toBeNull();
    expect(pauseUntil(blocked(1), now)).toBeNull();
  });

  it("1 h après deux blocages consécutifs, doublée ensuite, 4 h au plus", () => {
    expect(pauseUntil(blocked(2), now)).toEqual(at("2026-11-29T05:00:00Z"));
    expect(pauseUntil(blocked(3), now)).toEqual(at("2026-11-29T06:00:00Z"));
    expect(pauseUntil(blocked(6), now)).toEqual(at("2026-11-29T08:00:00Z"));
    expect(pauseUntil(blocked(2), at("2026-11-29T05:30:00Z"))).toBeNull();
  });

  it("un passage réussi remet le compteur à zéro", () => {
    const runs = [
      run("2026-11-29T04:00:00Z", true),
      run("2026-11-29T03:00:00Z", false),
      run("2026-11-29T02:00:00Z", true),
    ];
    expect(pauseUntil(runs, now)).toBeNull();
  });
});

describe("indexPlan", () => {
  const base = {
    id: "1",
    neverIndexed: false,
    hasProgramme: true,
    participantsChanged: false,
    programmeDue: false,
  };

  it("premier passage : participants, clubs et programme", () => {
    expect(indexPlan({ ...base, urgency: 2, neverIndexed: true, hasProgramme: false })).toEqual({
      withParticipants: true,
      withClubs: true,
      withProgramme: true,
      cost: 3,
    });
  });

  it("compétition en cours sans changement : aucune requête", () => {
    expect(indexPlan({ ...base, urgency: 0 })).toEqual({
      withParticipants: false,
      withClubs: false,
      withProgramme: false,
      cost: 0,
    });
  });

  it("nombre de nageurs changé : participants seulement", () => {
    expect(indexPlan({ ...base, urgency: 0, participantsChanged: true })).toEqual({
      withParticipants: true,
      withClubs: false,
      withProgramme: false,
      cost: 1,
    });
  });

  it("séries attendues sur une compétition proche : programme seulement", () => {
    expect(indexPlan({ ...base, urgency: 1, programmeDue: true })).toEqual({
      withParticipants: false,
      withClubs: false,
      withProgramme: true,
      cost: 1,
    });
  });

  it("compétition lointaine : le programme dû n'est pas relu s'il existe", () => {
    expect(indexPlan({ ...base, urgency: 2, programmeDue: true }).withProgramme).toBe(false);
  });

  it("programme absent : relu même pour une compétition lointaine", () => {
    expect(indexPlan({ ...base, urgency: 2, hasProgramme: false }).withProgramme).toBe(true);
  });
});

describe("removalAllowed", () => {
  it("applique les retraits ordinaires", () => {
    expect(removalAllowed(120, 178, 3)).toBe(true);
  });

  it("refuse tout retrait si une liste est vide (page mal lue ou en maintenance)", () => {
    expect(removalAllowed(0, 178, 1)).toBe(false);
    expect(removalAllowed(120, 0, 1)).toBe(false);
  });

  it("refuse une vague de retraits", () => {
    expect(removalAllowed(120, 178, MAX_REMOVALS_PER_PASS)).toBe(true);
    expect(removalAllowed(120, 178, MAX_REMOVALS_PER_PASS + 1)).toBe(false);
  });
});

describe("skippablePageError", () => {
  it("note vide une page introuvable", () => {
    expect(skippablePageError(new FfnError("NOT_FOUND", "x"))).toBe("empty");
  });

  it("saute une page illisible pour la retenter", () => {
    expect(skippablePageError(new FfnError("SOURCE_CHANGED", "x"))).toBe("retry");
  });

  it("laisse remonter les blocages et les erreurs réseau", () => {
    expect(skippablePageError(new FfnError("BLOCKED", "x"))).toBeNull();
    expect(skippablePageError(new FfnError("TIMEOUT", "x"))).toBeNull();
    expect(skippablePageError(new Error("x"))).toBeNull();
  });
});
