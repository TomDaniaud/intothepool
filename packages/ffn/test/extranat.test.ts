import { describe, expect, it } from "vitest";
import { findRankingArea, RANKING_AREAS } from "../src/extranat/areas";
import { extranatUrls } from "../src/extranat/client";
import { parseClubRanking } from "../src/extranat/club";
import { parsePassages, parsePerformances, parseSwimmerSearch } from "../src/extranat/parsers";
import { parseRanking, parseRankingField } from "../src/extranat/rankings";
import { extranatFixture } from "./helpers";

describe("parseSwimmerSearch", () => {
  it("lit les nageurs avec IUF, année, genre, nationalité et club", () => {
    const hits = parseSwimmerSearch(extranatFixture("search.json"));
    expect(hits.length).toBeGreaterThan(1);
    expect(hits[0]).toEqual({
      iuf: expect.stringMatching(/^\d+$/),
      lastName: "BOUEE",
      firstName: "Camille",
      birthYear: 1990,
      gender: "M",
      nationality: "FRA",
      clubName: "CN MARSEILLE",
    });
    expect(hits.some((h) => h.gender === "F")).toBe(true);
  });

  it("aucun résultat", () => {
    expect(parseSwimmerSearch(extranatFixture("search-empty.json"))).toEqual([]);
    expect(parseSwimmerSearch("")).toEqual([]);
  });

  it("réponse non JSON : changement de la source", () => {
    expect(() => parseSwimmerSearch("<html>erreur</html>")).toThrow(
      expect.objectContaining({ code: "SOURCE_CHANGED" }),
    );
  });
});

describe("parsePerformances", () => {
  const male = parsePerformances(extranatFixture("performances-50.html"));
  const female = parsePerformances(extranatFixture("performances-25-female.html"));

  it("lit l'identité du nageur", () => {
    expect(male.swimmer).toMatchObject({ birthYear: 1990, gender: "M", nationality: "FRA" });
    expect(male.swimmer.iuf).toMatch(/^\d+$/);
    expect(female.swimmer).toMatchObject({ birthYear: 1986, gender: "F" });
    expect(female.totalPerformances).toBe(799);
  });

  it("lit l'historique complet d'un bassin", () => {
    expect(male.poolSize).toBe(50);
    expect(male.performances).toHaveLength(639);
    expect(female.poolSize).toBe(25);
    expect(female.performances).toHaveLength(238);
    expect(new Set(female.performances.map((p) => p.poolSize))).toEqual(new Set([25]));
  });

  it("lit une performance complète", () => {
    expect(female.performances[0]).toEqual({
      race: {
        label: "50 Nage Libre Dames",
        distance: 50,
        stroke: "NL",
        gender: "F",
        relayLegs: null,
      },
      poolSize: 25,
      timeCs: 2591,
      age: 23,
      points: 1319,
      city: "ANGERS",
      country: "FRA",
      date: "2008-12-05",
      level: "NAT",
      competitionId: "4707",
      eventId: "1",
      clubName: "CN MARSEILLE",
      splits: [],
    });
  });

  it("couvre toutes les épreuves individuelles et les niveaux de compétition", () => {
    const strokes = new Set(male.performances.map((p) => p.race.stroke));
    expect(strokes).toEqual(new Set(["NL", "DOS", "BRASSE", "PAP", "4N"]));
    expect(new Set(male.performances.map((p) => p.level))).toEqual(
      new Set(["INT", "NAT", "ZON", "REG", "DEP"]),
    );
    expect(male.performances.every((p) => p.race.relayLegs === null)).toBe(true);
  });

  it("nageur introuvable", () => {
    expect(() => parsePerformances("<html><body><h5> [] </h5></body></html>")).toThrow(
      "Nageur introuvable",
    );
    expect(() => parsePerformances("<html><body>Aucun individu</body></html>")).toThrow(
      expect.objectContaining({ code: "NOT_FOUND" }),
    );
  });
});

describe("classements", () => {
  const query = {
    season: 2026,
    poolSize: 25,
    gender: "F",
    distance: 100,
    stroke: "NL",
    age: 16,
  } as const;

  it("lit les rangs, la compétition et les passages", () => {
    const ranking = parseRanking(extranatFixture("ranking.html"), query);
    expect(ranking.total).toBe(926);
    expect(ranking.rows).toHaveLength(3);
    expect(ranking.rows[0]).toEqual({
      rank: 1,
      iuf: "9000001",
      lastName: "NAGEUR",
      firstName: "Alix",
      birthYear: 2010,
      nationality: "FRA",
      clubName: "AS CORBEIL-ESSONNE",
      timeCs: 5604,
      points: 1251,
      region: "ILE-DE-FRANCE",
      regionRank: 1,
      department: "ESSONNE",
      departmentRank: 1,
      competitionName: "5es Championnats de France Juniors 25m",
      city: "MASSY",
      date: "2026-12-08",
      splits: [{ distance: 50, cumulativeCs: 2696 }],
    });
  });

  it("réduit le classement complet aux temps", () => {
    const field = parseRankingField(extranatFixture("ranking.html"));
    expect(field.iufs).toEqual(["9000001", "9000002", "9000003"]);
    expect(field.times[0]).toBe(5604);
    // Temps sans passages : pas de bouton autour
    const bare = extranatFixture("ranking.html").replace(
      /<button[^>]*tippy-button[\s\S]*?<\/button>/,
      "00:56.04",
    );
    expect(parseRankingField(bare).times).toEqual(field.times);
  });

  it("page sans classement : changement de la source", () => {
    expect(() => parseRanking("<html></html>", query)).toThrow(
      expect.objectContaining({ code: "SOURCE_CHANGED" }),
    );
  });

  it("construit l'adresse selon l'âge et le genre", () => {
    expect(extranatUrls.ranking(query)).toContain("idepr=2&idcat=16");
    expect(extranatUrls.ranking({ ...query, gender: "M", age: 19 })).toContain(
      "idepr=52&idcat=999&idmin=19&idmax=19",
    );
    expect(extranatUrls.ranking(query, true)).toContain("idcat=999&idmin=16&idmax=16");
    expect(() => extranatUrls.ranking({ ...query, distance: 25 })).toThrow();
    expect(extranatUrls.ranking({ ...query, area: 3004 })).toContain("idreg=3004");
    expect(extranatUrls.ranking({ ...query, area: 1678 })).toContain("iddep=1678");
    expect(() => extranatUrls.ranking({ ...query, area: 74 })).toThrow();
  });

  it("retrouve une zone par le nom écrit dans un classement", () => {
    expect(findRankingArea("region", "AUVERGNE-RHONE-ALPES")?.id).toBe(3004);
    expect(findRankingArea("department", "HAUTE-SAVOIE")?.id).toBe(1678);
    expect(findRankingArea("region", "HAUTE-SAVOIE")).toBeNull();
    expect(new Set(RANKING_AREAS.map((a) => a.id)).size).toBe(RANKING_AREAS.length);
  });
});

describe("parseClubRanking", () => {
  const ranks = (age: string) =>
    `<p class='x'>Rang national toutes catégories → <b>61e</b></p><p>Rang national par catégories → <b>${age}</b></p><p>Rang régional (OCCITANIE) toutes catégories → <b>7e</b></p><p>Rang départ. (GARD) toutes catégories → <b>2e</b></p>`;
  const line = (id: string, who: string, time: string, age: string) =>
    `<tr><td>1.</td><td><a href="nat_recherche.php?idact=nat&idrch_id=${id}&idbas=25">${who}</a></td><td>${time}</td><td>MASSY (FRA)</td><td>10/12/2026</td><td>1260 pts</td><td></td><td></td><td><p data-tippy-content="${ranks(age)}"></p></td><td></td></tr>`;
  const head = (label: string) =>
    `<tr><th colspan="10">${label} - Saison : 2026 - Bassin : 25m</th></tr>`;
  const page = (rows: string) =>
    `<html><body><input id="idclb" value="1"><table>${rows}</table></body></html>`;

  it("lit toutes les épreuves et les rangs de chaque nageur", () => {
    const club = parseClubRanking(
      page(
        head("50 Nage Libre Messieurs") +
          line("11", "DURAND Paul (2009/17 ans) FRA", "00:22.80", "4e : 17 ans") +
          head("200 4 Nages Messieurs") +
          line("12", "MARTIN Luc (2000/26 ans) FRA", "02:05.10", "--"),
      ),
    );
    expect(club.region).toBe("OCCITANIE");
    expect(club.department).toBe("GARD");
    expect(club.rows).toEqual([
      {
        iuf: "11",
        lastName: "DURAND",
        firstName: "Paul",
        birthYear: 2009,
        distance: 50,
        stroke: "NL",
        timeCs: 2280,
        points: 1260,
        city: "MASSY",
        date: "2026-12-10",
        rank: 61,
        ageRank: 4,
      },
      expect.objectContaining({ iuf: "12", distance: 200, stroke: "4N", rank: 61, ageRank: null }),
    ]);
  });

  it("distingue un club sans classé d'une page qui a changé", () => {
    expect(parseClubRanking(page("")).rows).toEqual([]);
    expect(() => parseClubRanking("<html><body>Maintenance</body></html>")).toThrow();
    expect(() => parseClubRanking(page(line("11", "X", "00:22.80", "--")))).toThrow();
  });
});

describe("parsePassages", () => {
  it("garde les passages cohérents, sans l'arrivée", () => {
    const row = (d: number, t: string) => `<tr><td>${d} m : </td><td>${t}</td></tr>`;
    const html = `<table>${row(50, "00:30.00")}${row(100, "00:29.00")}${row(150, "01:35.00")}${row(200, "02:10.00")}</table>`;
    expect(parsePassages(html, 200, 13000)).toEqual([
      { distance: 50, cumulativeCs: 3000 },
      { distance: 150, cumulativeCs: 9500 },
    ]);
    expect(parsePassages(undefined, 200, 13000)).toEqual([]);
  });
});
