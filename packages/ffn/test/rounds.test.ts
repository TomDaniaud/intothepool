import { describe, expect, it } from "vitest";
import { matchLaneToResult, type ResultIdentity } from "../src/liveffn/reconcile";
import {
  categoryIncludesAge,
  parseCategory,
  parseQualification,
  parseRound,
  potentialRounds,
} from "../src/liveffn/rounds";

describe("parseRound", () => {
  it.each([
    ["Séries", "heats", null, 1],
    ["Premières séries", "slow_heats", null, 1],
    ["Série finale", "timed_final", null, 1],
    ["Hors-Concours", "exhibition", null, 1],
    ["Barrage", "swim_off", null, 3],
    ["Quarts de finale", "quarter_final", null, 2],
    ["1/4 de finale 3", "quarter_final", "3", 2],
    ["Demi-finales", "semi_final", null, 3],
    ["Demi-finale 1", "semi_final", "1", 3],
    ["Finale", "final", null, 4],
    ["Finale A", "final", "A", 4],
    ["Finale B", "final", "B", 4],
    ["Finale C", "final", "C", 4],
  ] as const)("%s → %s %s (étape %i)", (label, kind, letter, stage) => {
    expect(parseRound(label)).toEqual({ kind, letter, stage, label });
  });

  it("série finale des 800/1500 m n'est pas une finale à qualification", () => {
    expect(parseRound("Série finale")?.kind).not.toBe("final");
  });
});

describe("parseQualification", () => {
  it.each([
    ["QFA", { kind: "final", letter: "A" }],
    ["QFB", { kind: "final", letter: "B" }],
    ["QF", { kind: "final", letter: null }],
    ["QDF", { kind: "semi_final", letter: null }],
    ["Q1/2", { kind: "semi_final", letter: null }],
    ["Q1/4", { kind: "quarter_final", letter: null }],
    ["Q", { kind: "next", letter: null }],
  ] as const)("%s", (code, expected) => {
    expect(parseQualification(code)).toEqual(expected);
  });

  it("pas de qualification", () => {
    expect(parseQualification("")).toBeNull();
    expect(parseQualification(null)).toBeNull();
    expect(parseQualification("LYON")).toBeNull();
  });
});

describe("parseCategory", () => {
  it.each([
    ["U13 et moins", null, null, 13],
    ["U14 et plus", null, 14, null],
    ["U16 et +", null, 16, null],
    ["U12 - U13", null, 12, 13],
    ["U14-U15", null, 14, 15],
    ["Filles 13 ans", null, 13, 13],
    ["Benjamins U13", null, null, 13],
    ["U15", null, null, 15],
    ["U15", "6-15 ans", 6, 15],
    ["U16 et +", "16 ans et plus", 16, null],
    ["Juniors", null, null, null],
    ["C7", null, null, null],
    ["U17 ANS/+", null, 17, null],
    ["U16 ANS/-", null, null, 16],
    ["U16/-", null, null, 16],
    ["6-15 ans", null, 6, 15],
    ["13 ans et moins", null, null, 13],
  ] as const)("%s (%s) → %s-%s", (label, detail, min, max) => {
    expect(parseCategory(label, detail)).toEqual({ label, minAge: min, maxAge: max });
  });

  it("appartenance d'un âge", () => {
    expect(categoryIncludesAge(parseCategory("U13 et moins"), 13)).toBe(true);
    expect(categoryIncludesAge(parseCategory("U13 et moins"), 14)).toBe(false);
    expect(categoryIncludesAge(parseCategory("U14 et plus"), 14)).toBe(true);
    expect(categoryIncludesAge(parseCategory("Juniors"), 15)).toBeNull();
  });
});

describe("matchLaneToResult", () => {
  type R = ResultIdentity & { timeCs: number };
  const id = (r: R) => r;
  const results: R[] = [
    {
      lastName: "MOREL À L'HUISSIER",
      firstName: "Zoé",
      birthYear: 2012,
      structureName: "DAUPHINS ROMANAIS PÉAGEOIS",
      timeCs: 14798,
    },
    {
      lastName: "NAGEUR",
      firstName: "Alix",
      birthYear: 2011,
      structureName: "CN ANNECY",
      timeCs: 14000,
    },
    {
      lastName: "MOREL",
      firstName: "Lou",
      birthYear: 2012,
      structureName: "AUTRE CLUB",
      timeCs: 15000,
    },
  ];

  it("nom abrégé par LiveFFN, nom de famille composé et caractère tronqué", () => {
    const lane = {
      name: "MOREL �.L.Z.",
      birthYear: 2012,
      structureName: "DAUPHINS ROMANAIS PÉAGEOIS",
      isRelay: false,
    };
    expect(matchLaneToResult(lane, results, id, new Set())?.timeCs).toBe(14798);
  });

  it("homonyme de nom de famille : le club départage", () => {
    const lane = { name: "MOREL L.", birthYear: 2012, structureName: "AUTRE CLUB", isRelay: false };
    expect(matchLaneToResult(lane, results, id, new Set())?.timeCs).toBe(15000);
  });

  it("nom complet identique", () => {
    const lane = { name: "NAGEUR Alix", birthYear: 2011, structureName: null, isRelay: false };
    expect(matchLaneToResult(lane, results, id, new Set())?.timeCs).toBe(14000);
  });

  it("relais : par club, une équipe une seule fois", () => {
    const used = new Set<R>();
    const lane = { name: "X", birthYear: null, structureName: "CN Annecy", isRelay: true };
    expect(matchLaneToResult(lane, results, id, used)?.timeCs).toBe(14000);
    expect(matchLaneToResult(lane, results, id, used)).toBeNull();
  });
});

describe("potentialRounds", () => {
  const day = (h: number) => new Date(Date.UTC(2026, 10, 28, h, 0));
  const ev = (id: string, round: string, h: number, category: string | null = null) => ({
    id,
    distance: 200,
    stroke: "DOS",
    gender: "F",
    isRelay: false,
    roundInfo: parseRound(round),
    categoryInfo: parseCategory(category),
    startsAt: day(h),
  });
  const heats = ev("s", "Séries", 9);

  it("finales A et B par catégorie : un seul squelette, la finale A de la bonne catégorie", () => {
    const events = [
      heats,
      ev("a15", "Finale A", 16, "U15"),
      ev("b15", "Finale B", 15, "U15"),
      ev("a16", "Finale A", 17, "U16 et +"),
    ];
    const [final] = potentialRounds(heats, events, 15);
    expect(final?.skeleton.id).toBe("a15");
    expect(final?.candidates.map((e) => e.id)).toEqual(["a15", "b15"]);
    expect(potentialRounds(heats, events, 15)).toHaveLength(1);
  });

  it("demi-finale puis finale : deux étapes", () => {
    const events = [heats, ev("d", "Demi-finales", 14), ev("f", "Finale", 18)];
    expect(potentialRounds(heats, events, null).map((p) => p.skeleton.id)).toEqual(["d", "f"]);
  });

  it("depuis une demi-finale, seule la finale reste", () => {
    const semi = ev("d", "Demi-finales", 14);
    const events = [heats, semi, ev("f", "Finale", 18)];
    expect(potentialRounds(semi, events, null).map((p) => p.skeleton.id)).toEqual(["f"]);
  });

  it("aucun tour suivant : rien", () => {
    expect(potentialRounds(heats, [heats], 15)).toEqual([]);
  });
});
