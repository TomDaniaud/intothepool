import { describe, expect, it } from "vitest";
import { parseResults, parseResultsIndex } from "../src/liveffn/results";
import { fixture } from "./helpers";

describe("parseResults — individuel", () => {
  const page = parseResults(fixture("results-individual.html"), "3");

  it("sépare les tours : finales par catégorie et séries", () => {
    expect(page.eventId).toBe("3");
    expect(page.groups.map((g) => [g.round, g.category, g.results.length])).toEqual([
      ["Finale A", "U16 et +", 8],
      ["Finale A", "U15", 8],
      ["Finale B", "U16 et +", 5],
      ["Séries", null, 39],
    ]);
    expect(page.groups[0]).toMatchObject({ date: "2026-11-27", time: "16:37" });
  });

  it("lit temps, points, club et passages cumulés / au 50", () => {
    const winner = page.groups[0]?.results[0];
    expect(winner).toMatchObject({
      rank: 1,
      status: "OK",
      timeCs: 12531,
      points: 1203,
      structure: { id: "3402", name: "SAINT-ETIENNE AQUATIC METROPOLE", foreign: false },
      horsConcours: false,
      relayLegs: [],
    });
    expect(winner?.splits).toEqual([
      { distance: 50, cumulativeCs: 2904, lapCs: 2904 },
      { distance: 100, cumulativeCs: 6077, lapCs: 3173 },
      { distance: 150, cumulativeCs: 9297, lapCs: 3220 },
      { distance: 200, cumulativeCs: 12531, lapCs: 3234 },
    ]);
  });

  it("le dernier passage est égal au temps final", () => {
    for (const result of page.groups.flatMap((g) => g.results)) {
      if (result.splits.length > 0) expect(result.splits.at(-1)?.cumulativeCs).toBe(result.timeCs);
    }
  });

  it("lit les qualifications en finale", () => {
    const series = page.groups.find((g) => g.round === "Séries");
    expect(series?.results.filter((r) => r.qualification === "QFA")).toHaveLength(16);
  });
});

describe("parseResults — relais", () => {
  const team = parseResults(fixture("results-relay.html"), "46").groups[0]?.results[0];

  it("regroupe les 4 relayeuses sous l'équipe", () => {
    expect(team).toMatchObject({ rank: 1, timeCs: 30615, points: 908 });
    expect(team?.structure?.name).toBe("G.F.C AJACCIO");
    expect(team?.relayLegs.map((l) => [l.order, l.legTimeCs])).toEqual([
      [1, 7766],
      [2, 8557],
      [3, 7621],
      [4, 6671],
    ]);
  });

  it("la somme des relayeurs fait le temps de l'équipe", () => {
    const sum = team?.relayLegs.reduce((acc, leg) => acc + (leg.legTimeCs ?? 0), 0);
    expect(sum).toBe(team?.timeCs);
  });

  it("chaque équipe a exactement 4 relayeuses", () => {
    const teams = parseResults(fixture("results-relay.html"), "46").groups[0]?.results ?? [];
    expect(teams).toHaveLength(5);
    for (const t of teams) expect(t.relayLegs).toHaveLength(4);
  });
});

describe("parseResults — cas limites", () => {
  it("hors-concours : pas de place, IUF négatif, équipe étrangère", () => {
    const groups = parseResults(fixture("results-hors-concours.html"), "1").groups;
    const hc = groups.find((g) => g.round === "Hors-Concours");
    const swimmer = hc?.results[0];
    expect(swimmer).toMatchObject({
      rank: null,
      horsConcours: true,
      status: "DNS",
      statusDetail: "Forfait déclaré",
      timeCs: null,
      structure: { id: "ban:14253", name: "TEAM DIMENSIONE NUOTO", foreign: true },
    });
    expect(swimmer?.swimmer.iuf).toMatch(/^-\d+$/);
  });

  it("temps sans passages (colonne temps_sans_tps_passage)", () => {
    const series = parseResults(fixture("results-hors-concours.html"), "1").groups.find(
      (g) => g.round === "Séries",
    );
    expect(series?.results).toHaveLength(76);
    expect(series?.results[0]?.timeCs).toBeGreaterThan(2000);
    expect(series?.results[0]?.splits).toEqual([]);
  });

  it("forfaits déclarés : statut DNS, sans temps ni points", () => {
    const results = parseResults(fixture("results-forfeits.html"), "83").groups[0]?.results ?? [];
    const forfeits = results.filter((r) => r.status === "DNS");
    expect(forfeits).toHaveLength(2);
    for (const f of forfeits)
      expect(f).toMatchObject({ timeCs: null, points: null, statusDetail: "Forfait déclaré" });
  });
});

describe("parseResultsIndex", () => {
  it("liste les épreuves ayant des résultats", () => {
    const index = parseResultsIndex(fixture("results-index.html"));
    expect(index).toHaveLength(22);
    expect(index.find((e) => e.eventId === "3")).toMatchObject({
      label: "200 Nage Libre Dames",
      race: { distance: 200, stroke: "NL", gender: "F" },
    });
  });
});

describe("parseResults — résultats sans IUF (compétitions Maîtres)", () => {
  it("garde le résultat avec un IUF null plutôt que d'échouer", () => {
    const html = `<table class="tableau">
      <tr><td colspan="11" class="epreuve">50 Nage Libre Dames - Séries &nbsp; C13 : 85 - 89 ans (Samedi 21 Novembre 2026 - 09h00)</td></tr>
      <tr class="survol"><td class="place">1.</td>
        <td><a href="resultats.php?go=detail&action=participant&iuf=" class="underline">NAGEUR Alix</a></td>
        <td>1941</td><td>FRA</td><td><a href="resultats.php?structure&structure=773">CN COUTANCES</a></td>
        <td class="temps_sans_tps_passage">01:06.07</td><td class="reaction"></td><td class="tempsRelayeur"></td>
        <td class="points">302 pts</td><td class="qualification"></td><td class="rem"></td></tr>
    </table>`;
    const group = parseResults(html, "1").groups[0];
    expect(group).toMatchObject({ round: "Séries", category: "C13", date: "2026-11-21" });
    expect(group?.results[0]).toMatchObject({
      rank: 1,
      timeCs: 6607,
      swimmer: { iuf: null, lastName: "NAGEUR", firstName: "Alix", birthYear: 1941 },
    });
  });
});
