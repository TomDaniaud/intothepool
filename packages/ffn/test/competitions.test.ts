import { describe, expect, it } from "vitest";
import { FfnError } from "../src/errors";
import { parseCompetitions } from "../src/liveffn/competitions";
import { parseParticipants, parseStructures } from "../src/liveffn/participants";
import { fixture } from "./helpers";

describe("parseCompetitions", () => {
  const live = parseCompetitions(fixture("competitions-live.html"));

  it("lit toutes les compétitions, tous niveaux confondus", () => {
    expect(live).toHaveLength(130);
    expect(new Set(live.map((c) => c.level))).toEqual(
      new Set(["NATIONAL", "REGIONAL", "DEPARTEMENTAL"]),
    );
  });

  it("lit une compétition sur plusieurs jours", () => {
    const aura = live.find((c) => c.id === "95053");
    expect(aura).toMatchObject({
      name: "Championnats Hiver Ligue AuRA",
      level: "REGIONAL",
      poolSize: 25,
      startDate: "2026-11-27",
      endDate: "2026-11-29",
      entryCount: 1199,
      swimmerCount: 341,
    });
    expect(aura?.imageUrl).toMatch(/^https:\/\/www\.liveffn\.com\//);
  });

  it("une compétition d'un jour a la même date de début et de fin", () => {
    const oneDay = live.find((c) => c.id === "94161");
    expect(oneDay?.startDate).toBe(oneDay?.endDate);
  });

  it("lit la page des compétitions terminées", () => {
    const finished = parseCompetitions(fixture("competitions-finished.html"));
    expect(finished.length).toBeGreaterThan(100);
    expect(finished.find((c) => c.id === "95039")?.startDate).toBe("2026-11-15");
  });

  it("signale une page méconnaissable", () => {
    const broken = '<div class="containeur_niveauN"><div class="dateN">pas de date</div></div>';
    expect(() => parseCompetitions(broken)).toThrow(FfnError);
  });
});

describe("parseParticipants", () => {
  const participants = parseParticipants(fixture("participants.html"));

  it("lit les 340 participants avec leur IUF", () => {
    expect(participants).toHaveLength(340);
    expect(new Set(participants.map((p) => p.iuf)).size).toBe(340);
  });

  it("sépare nom et prénom, et lit année, nationalité et club", () => {
    const p = participants[0];
    expect(p?.lastName).toMatch(/^[A-Z0-9-]+$/);
    expect(p?.firstName).not.toBe("");
    expect(p?.birthYear).toBeGreaterThan(1900);
    expect(p?.nationality).toBe("FRA");
    expect(p?.structure).toMatchObject({ foreign: false });
    expect(p?.structure?.id).toMatch(/^\d+$/);
  });

  it("refuse une compétition fermée", () => {
    expect(() => parseParticipants('<div id="boxAlert">Compétition fermée</div>')).toThrow(
      expect.objectContaining({ code: "COMPETITION_CLOSED" }),
    );
  });
});

describe("parseStructures", () => {
  it("lit les clubs avec leur région et leur numéro FFN", () => {
    const structures = parseStructures(fixture("structures.html"));
    expect(structures).toHaveLength(53);
    const annemasse = structures.find((s) => s.id === "628");
    expect(annemasse).toEqual({
      id: "628",
      name: "ANNEMASSE NATATION",
      foreign: false,
      ffnCode: "33507400628",
      region: "AUVERGNE-RHONE-ALPES",
    });
  });
});

describe("parseParticipants — anomalies de la source", () => {
  const row = (iuf: string, name: string) =>
    `<li class="survol"><div class="nageur"><a href="startlist.php?competition=1&iuf=${iuf}">${name}</a></div>` +
    `<div class="naissance"></div><div class="nationalite"></div><div class="structure"></div></li>`;

  it("ignore une ligne vide publiée par LiveFFN (ni IUF ni nom)", () => {
    const html = `<ul id="myList">${row("123", "NAGEUR Alix")}${row("", "")}</ul>`;
    expect(parseParticipants(html)).toHaveLength(1);
  });

  it("signale une page où aucune ligne n'est lisible", () => {
    const html = `<ul id="myList">${row("", "")}${row("", "")}</ul>`;
    expect(() => parseParticipants(html)).toThrow(
      expect.objectContaining({ code: "SOURCE_CHANGED" }),
    );
  });

  it("reste strict sur un nom sans IUF", () => {
    const html = `<ul id="myList">${row("", "NAGEUR Alix")}</ul>`;
    expect(() => parseParticipants(html)).toThrow(
      expect.objectContaining({ code: "SOURCE_CHANGED" }),
    );
  });
});
