import type { QualificationGrid } from "@intothepool/ffn";
import { describe, expect, it } from "vitest";
import { computeMoments } from "../src/analysis/moments";
import {
  columnIndex,
  qualificationStatus,
  qualificationWindowStart,
  qualifyingSwims,
  referenceGap,
  targetQualification,
} from "../src/analysis/qualifications";

const grid: QualificationGrid = {
  id: "91",
  name: "OPEN d'été",
  season: 2026,
  poolSize: 50,
  sections: [
    {
      gender: "M",
      columns: [
        { label: "14 ans(2012)", minBirthYear: 2012, maxBirthYear: 2012 },
        { label: "15 ans(2011)", minBirthYear: 2011, maxBirthYear: 2011 },
        { label: "19 ans et plus(2007 et avant)", minBirthYear: null, maxBirthYear: 2007 },
      ],
      rows: [
        {
          distance: 100,
          stroke: "DOS",
          cells: [{ timeCs: 7000, quota: 12 }, { timeCs: 6800, quota: 12 }, null],
        },
        {
          distance: 50,
          stroke: "NL",
          cells: [{ timeCs: 2900, quota: 12 }, { timeCs: 2800, quota: 12 }, null],
        },
      ],
    },
  ],
};

describe("columnIndex", () => {
  it("colonne d'âge selon l'année de naissance, toutes catégories si une seule", () => {
    const cols = grid.sections[0]?.columns ?? [];
    expect(columnIndex(cols, 2011)).toBe(1);
    expect(columnIndex(cols, 1990)).toBe(2);
    expect(columnIndex(cols, 2015)).toBe(-1);
    expect(
      columnIndex([{ label: "Toutes catégories", minBirthYear: null, maxBirthYear: null }], null),
    ).toBe(0);
  });
});

describe("qualificationStatus", () => {
  const times = [
    { distance: 100, stroke: "DOS", poolSize: "50" as const, timeCs: 6900, date: "2025-10-01" },
    {
      distance: 100,
      stroke: "DOS",
      poolSize: "50" as const,
      timeCs: 6790,
      date: "2026-11-10",
      resultId: "r1",
    },
    { distance: 100, stroke: "DOS", poolSize: "25" as const, timeCs: 6500, date: "2025-11-12" },
    { distance: 50, stroke: "NL", poolSize: "50" as const, timeCs: 2750, date: "2025-06-01" },
  ];

  it("qualifié dans le bon bassin, première course sous le temps ; hors saison ignoré", () => {
    const status2 = qualificationStatus(
      [grid],
      { gender: "M", birthYear: 2011 },
      times,
      "2025-09-01",
    );
    const dos = status2.find((s) => s.stroke === "DOS");
    expect(dos).toMatchObject({ qualified: true, bestCs: 6790, gapCs: -10, targetCs: 6800 });
    expect(dos?.qualifyingSwim?.resultId).toBe("r1");
    const nl = status2.find((s) => s.stroke === "NL");
    expect(nl).toMatchObject({ qualified: false, bestCs: null });
  });

  it("période FFN : un temps depuis le 1er janvier de l'année de début de saison compte", () => {
    expect(qualificationWindowStart("2025-09-01")).toBe("2025-01-01");
    const status = qualificationStatus(
      [grid],
      { gender: "M", birthYear: 2011 },
      times,
      "2025-09-01",
      qualificationWindowStart("2025-09-01"),
    );
    // 50 NL du 1er juin 2025 : saison passée, mais dans la période de qualification
    expect(status.find((s) => s.stroke === "NL")).toMatchObject({
      qualified: true,
      bestCs: 2750,
      gapCs: -50,
    });
  });

  it("devient un moment « qualification » avec le nom du championnat", () => {
    const status2 = qualificationStatus(
      [grid],
      { gender: "M", birthYear: 2011 },
      times,
      "2025-09-01",
    );
    const moments = computeMoments([], [], "2025-09-01", qualifyingSwims(status2));
    expect(moments).toHaveLength(1);
    expect(moments[0]).toMatchObject({ kinds: ["qualification"], championships: ["OPEN d'été"] });
  });
});

describe("grille d'une saison précédente", () => {
  it("s'applique à âge égal : né en 2011, 15 ans en 2025-2026, colonne 2010 en 2026-2027", () => {
    const status = qualificationStatus(
      [grid],
      { gender: "M", birthYear: 2012 },
      [{ distance: 100, stroke: "DOS", poolSize: "50", timeCs: 6790, date: "2026-11-10" }],
      "2026-09-01",
    );
    // En 2026-2027, un nageur né en 2012 a l'âge de la colonne 2011 de la grille 2025-2026
    expect(status.find((s) => s.stroke === "DOS")).toMatchObject({
      targetCs: 6800,
      qualified: true,
    });
  });
});

describe("épreuve cible", () => {
  const swimmer = { gender: "M", birthYear: 2011 };

  it("la plus proche des épreuves pas encore validées, au record faute de temps cette saison", () => {
    const status = qualificationStatus(
      [grid],
      swimmer,
      [
        // Saison passée seulement : le record sert de référence
        { distance: 100, stroke: "DOS", poolSize: "50", timeCs: 6850, date: "2025-06-01" },
        { distance: 50, stroke: "NL", poolSize: "50", timeCs: 2900, date: "2025-10-01" },
        // Un 25 m ne compte pas pour une grille en 50 m
        { distance: 50, stroke: "NL", poolSize: "25", timeCs: 2700, date: "2025-10-02" },
      ],
      "2025-09-01",
    );
    const dos = status.find((s) => s.stroke === "DOS");
    expect(dos).toMatchObject({ bestCs: null, recordCs: 6850, recordDate: "2025-06-01" });
    expect(dos && referenceGap(dos)).toEqual({ gapCs: 50, fromRecord: true });
    expect(targetQualification(status)).toMatchObject({ stroke: "DOS", distance: 100 });
  });

  it("préfère un temps à gagner à un record déjà sous la grille (à refaire cette saison)", () => {
    const status = qualificationStatus(
      [grid],
      swimmer,
      [
        { distance: 100, stroke: "DOS", poolSize: "50", timeCs: 6600, date: "2025-06-01" },
        { distance: 50, stroke: "NL", poolSize: "50", timeCs: 2850, date: "2025-06-01" },
      ],
      "2025-09-01",
    );
    expect(targetQualification(status)).toMatchObject({ stroke: "NL" });
    const onlyRedo = status.filter((s) => s.stroke === "DOS");
    expect(targetQualification(onlyRedo)).toMatchObject({ stroke: "DOS" });
  });

  it("favorise la spécialité : écart relatif, plus le retard de points FFN sur la meilleure épreuve", () => {
    const status = qualificationStatus(
      [grid],
      swimmer,
      [
        // 100 dos : 0.7 % de retard, mais épreuve peu cotée (600 points)
        {
          distance: 100,
          stroke: "DOS",
          poolSize: "50",
          timeCs: 6850,
          date: "2025-10-01",
          points: 600,
        },
        // 50 NL : 1.8 % de retard, sa spécialité (900 points, ici en 25 m)
        {
          distance: 50,
          stroke: "NL",
          poolSize: "50",
          timeCs: 2850,
          date: "2025-10-01",
          points: 850,
        },
        {
          distance: 50,
          stroke: "NL",
          poolSize: "25",
          timeCs: 2700,
          date: "2025-10-02",
          points: 900,
        },
      ],
      "2025-09-01",
    );
    expect(status.find((s) => s.stroke === "NL")?.points).toBe(900);
    expect(targetQualification(status)).toMatchObject({ stroke: "NL", distance: 50 });
    // Sans points, l'écart relatif seul : le 100 dos
    const noPoints = status.map((s) => ({ ...s, points: null }));
    expect(targetQualification(noPoints)).toMatchObject({ stroke: "DOS" });
  });

  it("la dernière qualification quand tout est validé ; null sans aucun temps", () => {
    const status = qualificationStatus(
      [grid],
      swimmer,
      [
        { distance: 100, stroke: "DOS", poolSize: "50", timeCs: 6700, date: "2025-11-01" },
        { distance: 50, stroke: "NL", poolSize: "50", timeCs: 2700, date: "2025-12-01" },
      ],
      "2025-09-01",
    );
    expect(targetQualification(status)).toMatchObject({ stroke: "NL", qualified: true });
    expect(targetQualification(qualificationStatus([grid], swimmer, [], "2025-09-01"))).toBeNull();
  });
});
