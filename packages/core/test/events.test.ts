import { parseCategory, parseRound } from "@intothepool/ffn";
import { describe, expect, it } from "vitest";
import {
  type EventSummary,
  eventRace,
  laterRounds,
  matchEntryToEvent,
  medalRounds,
  roundResultGroups,
  roundsForQualification,
  sameRoundEvents,
} from "../src/events";

const ev = (
  id: string,
  label: string,
  startsAt: string,
  extra: Partial<EventSummary> = {},
): EventSummary => ({
  id,
  competitionId: "1",
  label,
  distance: 100,
  stroke: "BRASSE",
  gender: "M",
  isRelay: false,
  round: "Séries",
  category: null,
  roundInfo: parseRound(extra.round ?? "Séries"),
  categoryInfo: parseCategory(extra.category ?? null),
  startsAt: new Date(startsAt),
  heatsPublished: true,
  ...extra,
});

const race = { distance: 100, stroke: "BRASSE", gender: "M", relayLegs: null };

describe("matchEntryToEvent", () => {
  const list = [
    ev("series", "100 Brasse Messieurs Séries", "2026-11-27T09:40:00Z"),
    ev("finaleU15", "100 Brasse Messieurs Finale A U15", "2026-11-27T15:50:00Z", {
      round: "Finale A",
    }),
    ev("finaleU16", "100 Brasse Messieurs Finale A U16 et +", "2026-11-27T15:58:00Z", {
      round: "Finale A",
    }),
    ev("lendemain", "100 Brasse Messieurs Séries", "2026-11-28T09:40:00Z"),
    ev("dames", "100 Brasse Dames Séries", "2026-11-27T09:30:00Z", { gender: "F" }),
  ];

  it("retrouve les séries quand la série du nageur commence après le début de l'épreuve", () => {
    expect(matchEntryToEvent({ race, at: new Date("2026-11-27T09:44:00Z") }, list)?.id).toBe(
      "series",
    );
  });

  it("choisit le dernier tour commencé avant l'heure du nageur", () => {
    expect(matchEntryToEvent({ race, at: new Date("2026-11-27T15:58:00Z") }, list)?.id).toBe(
      "finaleU16",
    );
  });

  it("ne déborde pas sur un autre jour, ni sur une autre épreuve", () => {
    expect(matchEntryToEvent({ race, at: new Date("2026-11-28T09:41:00Z") }, list)?.id).toBe(
      "lendemain",
    );
    expect(
      matchEntryToEvent(
        { race: { ...race, gender: "F" }, at: new Date("2026-11-27T09:35:00Z") },
        list,
      )?.id,
    ).toBe("dames");
  });

  it("aucun tour avant l'heure : null", () => {
    expect(matchEntryToEvent({ race, at: new Date("2026-11-27T08:00:00Z") }, list)).toBeNull();
  });

  it("épreuve ou heure inconnue : null", () => {
    expect(matchEntryToEvent({ race: null, at: new Date() }, list)).toBeNull();
    expect(matchEntryToEvent({ race, at: null }, list)).toBeNull();
  });

  describe("catégories d'âge au même départ (Maîtres)", () => {
    const at = "2026-12-05T14:39:00Z";
    // L'ordre en base met les catégories créées depuis les résultats avant la ligne du programme
    const masters = [
      ev("c5", "100 Brasse Messieurs Séries C5", at, { category: "C5" }),
      ev("u15", "100 Brasse Messieurs Séries U15", at, { category: "U15" }),
      ev("programme", "100 Brasse Messieurs Séries", at),
    ];
    const swimmerAt = new Date("2026-12-05T15:10:00Z");

    it("préfère le tour sans catégorie à une catégorie prise au hasard", () => {
      expect(matchEntryToEvent({ race, at: swimmerAt }, masters)?.id).toBe("programme");
    });

    it("choisit la catégorie qui contient l'âge du nageur quand elle est connue", () => {
      expect(matchEntryToEvent({ race, at: swimmerAt, age: 14 }, masters)?.id).toBe("u15");
      expect(matchEntryToEvent({ race, at: swimmerAt, age: 25 }, masters)?.id).toBe("programme");
    });

    it("relais : l'âge du nageur ne dit rien de la catégorie de l'équipe", () => {
      const relay = { ...race, relayLegs: 4 };
      const relays = masters.map((e) => ({ ...e, isRelay: true }));
      expect(matchEntryToEvent({ race: relay, at: swimmerAt, age: 14 }, relays)?.id).toBe(
        "programme",
      );
    });
  });
});

describe("enchaînement des tours", () => {
  const day = "2026-11-27";
  const mk = (id: string, round: string, time: string, extra: Partial<EventSummary> = {}) =>
    ev(id, `100 Brasse Dames ${round}`, `${day}T${time}:00Z`, {
      gender: "F",
      round,
      roundInfo: parseRound(round),
      ...extra,
      categoryInfo: parseCategory(extra.category ?? null),
    });
  const series = mk("series", "Séries", "09:00");
  const list = [
    series,
    mk("faU15", "Finale A", "15:00", { category: "U15" }),
    mk("fbU16", "Finale B", "15:10", { category: "U16 et +" }),
    mk("faU16", "Finale A", "15:20", { category: "U16 et +" }),
    mk("hommes", "Finale A", "15:30", { gender: "M" }),
    mk("lendemain", "Finale A", "15:00", { startsAt: new Date("2026-11-28T15:00:00Z") }),
  ];

  it("tours suivants : même épreuve, même genre, même jour", () => {
    expect(laterRounds(series, list).map((e) => e.id)).toEqual(["faU15", "fbU16", "faU16"]);
  });

  it("QFA : finales A, la catégorie d'âge départage", () => {
    expect(roundsForQualification(series, list, "QFA", 15).map((e) => [e.id, e.ageMatch])).toEqual([
      ["faU15", true],
    ]);
    expect(roundsForQualification(series, list, "QFA", 17).map((e) => e.id)).toEqual(["faU16"]);
  });

  it("QFB : finale B", () => {
    expect(roundsForQualification(series, list, "QFB", 17).map((e) => e.id)).toEqual(["fbU16"]);
  });

  it("âge inconnu : tous les candidats, sans conclusion", () => {
    expect(
      roundsForQualification(series, list, "QFA", null).map((e) => [e.id, e.ageMatch]),
    ).toEqual([
      ["faU15", null],
      ["faU16", null],
    ]);
  });

  it("pas de qualification", () => {
    expect(roundsForQualification(series, list, null, 15)).toEqual([]);
  });
});

describe("medalRounds", () => {
  const ids = (list: EventSummary[]) => medalRounds(list).map((e) => e.id);

  it("garde les finales A et écarte les séries qualificatives, finales B et hors-concours", () => {
    const list = [
      ev("series", "100 Brasse Messieurs Séries", "2026-11-27T09:40:00Z"),
      ev("fa", "100 Brasse Messieurs Finale A", "2026-11-27T16:00:00Z", { round: "Finale A" }),
      ev("fb", "100 Brasse Messieurs Finale B Juniors", "2026-11-27T15:50:00Z", {
        round: "Finale B",
        category: "Juniors",
      }),
      ev("hc", "100 Brasse Messieurs - Hors-Concours", "2026-11-27T09:40:00Z", {
        round: "Hors-Concours",
      }),
    ];
    expect(ids(list)).toEqual(["fa"]);
  });

  it("compte une finale directe et chaque catégorie d'interclubs", () => {
    const list = [
      ev("direct", "100 Brasse Messieurs Séries", "2026-11-27T09:40:00Z"),
      ev("c1", "100 Brasse Dames Séries C1", "2026-11-27T10:00:00Z", {
        gender: "F",
        category: "C1",
      }),
      ev("c2", "100 Brasse Dames Séries C2", "2026-11-27T10:10:00Z", {
        gender: "F",
        category: "C2",
      }),
    ];
    expect(ids(list)).toEqual(["direct", "c1", "c2"]);
  });

  it("préfère la série finale aux premières séries d'un 800 m", () => {
    const base = { distance: 800, stroke: "NL" };
    const slow = ev("slow", "800 NL Premières séries", "2026-11-27T09:00:00Z", {
      ...base,
      round: "Premières séries",
    });
    const fast = ev("fast", "800 NL Série finale", "2026-11-27T17:00:00Z", {
      ...base,
      round: "Série finale",
    });
    expect(ids([slow, fast])).toEqual(["fast"]);
    expect(ids([slow])).toEqual(["slow"]);
  });
});

describe("même tour, toutes catégories (Maîtres)", () => {
  const at = "2026-12-05T14:39:00Z";
  const programme = ev("programme", "100 Brasse Messieurs Séries", at);
  const c1 = ev("c1", "100 Brasse Messieurs Séries C1", at, { category: "C1" });
  const c3 = ev("c3", "100 Brasse Messieurs Séries C3", at, { category: "C3" });
  const finale = ev("finale", "100 Brasse Messieurs Finale A", at, { round: "Finale A" });
  const nl = ev("nl", "100 Nage Libre Messieurs Séries", at, { stroke: "NL" });

  it("retrouve les tours du même départ dans les autres catégories", () => {
    const ids = sameRoundEvents(programme, [programme, c1, c3, finale, nl]).map((e) => e.id);
    expect(ids).toEqual(["programme", "c1", "c3"]);
  });

  const group = (category: string | null, iufs: string[]) => ({
    race: eventRace(programme),
    round: "Séries",
    category,
    label: `100 Brasse Messieurs Séries${category ? ` ${category}` : ""}`,
    results: iufs.map((iuf) => ({ swimmer: { iuf } })),
  });

  it("le tour du programme n'a pas de classement : le nageur est dans sa catégorie", () => {
    const groups = [
      group("C1", ["1"]),
      group("C3", ["3"]),
      { ...group(null, []), round: "Finale A" },
    ];
    const { group: exact, categories } = roundResultGroups(groups, {
      race: eventRace(programme),
      round: "Séries",
      category: null,
      label: programme.label,
    });
    expect(exact).toBeUndefined();
    expect(categories.map((g) => g.category)).toEqual(["C1", "C3"]);
  });

  it("le tour exact est trouvé quand il existe", () => {
    const groups = [group("C1", ["1"]), group("C3", ["3"])];
    const { group: exact } = roundResultGroups(groups, {
      race: eventRace(c3),
      round: "Séries",
      category: "C3",
      label: c3.label,
    });
    expect(exact?.category).toBe("C3");
  });

  it("relais : le nombre de relayeurs vient du libellé", () => {
    const relay = ev("r", "4x50 Nage Libre Mixte Séries", at, { isRelay: true, distance: 50 });
    expect(eventRace(relay).relayLegs).toBe(4);
    expect(eventRace(programme).relayLegs).toBeNull();
  });
});
