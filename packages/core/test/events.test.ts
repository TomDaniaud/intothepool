import { describe, expect, it } from "vitest";
import { type EventSummary, matchEntryToEvent } from "../src/events";

const ev = (
  id: string,
  label: string,
  startsAt: string,
  extra: Partial<EventSummary> = {},
): EventSummary => ({
  id,
  label,
  distance: 100,
  stroke: "BRASSE",
  gender: "M",
  isRelay: false,
  round: "Séries",
  category: null,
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
});
