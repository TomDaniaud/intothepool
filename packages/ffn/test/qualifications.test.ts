import { describe, expect, it } from "vitest";
import {
  parseQualificationColumn,
  parseQualificationGrid,
  parseQualificationGridList,
} from "../src/extranat/qualifications";
import { extranatFixture } from "./helpers";

describe("parseQualificationGridList", () => {
  it("lit les championnats de la saison", () => {
    const list = parseQualificationGridList(extranatFixture("qualification-list.html"));
    expect(list).toContainEqual({ id: "91", name: "OPEN d'été", season: 2026 });
    expect(list).toContainEqual({ id: "96", name: "Championnats de France U13", season: 2026 });
    expect(list).toHaveLength(7);
  });
});

describe("parseQualificationColumn", () => {
  it.each([
    ["14 ans(2012)", 2012, 2012],
    ["1-12 ans(2014 - 2025)", 2014, 2025],
    ["19 ans et plus(2007 et avant)", null, 2007],
    ["Toutes catégories", null, null],
  ])("%s", (label, min, max) => {
    expect(parseQualificationColumn(label)).toMatchObject({ minBirthYear: min, maxBirthYear: max });
  });
});

describe("parseQualificationGrid", () => {
  it("grille par âge : temps et places par colonne, Dames puis Messieurs", () => {
    const grid = parseQualificationGrid(extranatFixture("qualification-open-ete.html"), {
      id: "91",
      season: 2026,
    });
    expect(grid.name).toBe("OPEN d'été");
    expect(grid.poolSize).toBe(50);
    expect(grid.sections.map((s) => s.gender)).toEqual(["F", "M"]);
    const dames = grid.sections[0];
    expect(dames?.columns[0]).toMatchObject({ minBirthYear: 2012, maxBirthYear: 2012 });
    const nl50 = dames?.rows.find((r) => r.distance === 50 && r.stroke === "NL");
    expect(nl50?.cells[0]).toEqual({ timeCs: 2858, quota: 12 });
    expect(nl50?.cells[1]).toEqual({ timeCs: 2801, quota: 12 });
  });

  it("épreuve non ouverte à un âge (« --- ») et bassin de 25 m", () => {
    const grid = parseQualificationGrid(extranatFixture("qualification-u13.html"), {
      id: "96",
      season: 2026,
    });
    expect(grid.poolSize).toBe(25);
    const im400 = grid.sections[0]?.rows.find((r) => r.distance === 400 && r.stroke === "4N");
    expect(im400?.cells[0]).toBeNull();
    expect(im400?.cells[1]).toEqual({ timeCs: 34255, quota: 12 });
  });

  it("sélection au classement seulement : pas de temps, des places", () => {
    const grid = parseQualificationGrid(extranatFixture("qualification-petit-bassin.html"), {
      id: "93",
      season: 2026,
    });
    const nl50 = grid.sections[0]?.rows.find((r) => r.distance === 50 && r.stroke === "NL");
    expect(nl50?.cells[0]).toEqual({ timeCs: null, quota: 48 });
  });
});
