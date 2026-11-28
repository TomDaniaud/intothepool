import { describe, expect, it, vi } from "vitest";
import type { HttpClient } from "../src/http/client";
import { createLiveFfnClient, liveffnUrls } from "../src/liveffn/client";
import { fixture } from "./helpers";

/** Client HTTP factice : sert les fixtures selon l'URL demandée */
function fakeHttp(routes: Array<[RegExp, string]>): HttpClient & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    getText: vi.fn(async (url: string) => {
      calls.push(url);
      const route = routes.find(([re]) => re.test(url));
      if (!route) throw new Error(`URL non prévue : ${url}`);
      return fixture(route[1]);
    }),
  };
}

describe("createLiveFfnClient", () => {
  it("enchaîne URL, requête et parseur", async () => {
    const http = fakeHttp([
      [/liste_live\.php$/, "competitions-live.html"],
      [/action=participant&iuf=2898105/, "swimmer-entries.html"],
      [/go=epreuve&epreuve=3$/, "results-individual.html"],
    ]);
    const client = createLiveFfnClient({ http });

    expect(await client.listCompetitions()).toHaveLength(130);
    const entries = await client.getSwimmerEntries("95053", "2898105", { year: 2026 });
    expect(entries.entries[0]?.date).toBe("2026-11-27");
    const results = await client.getResults("95053", "3");
    expect(results.groups).toHaveLength(4);
    expect(http.calls).toHaveLength(3);
  });

  it("construit l'URL des séries depuis les paramètres du programme", () => {
    expect(
      liveffnUrls.heats("95053", { catId: "0", eprId: "3", typId: "60", numEpreuve: "0" }),
    ).toBe(
      "https://www.liveffn.com/cgi-bin/programme.php?competition=95053&langue=fra&cat_id=0&epr_id=3&typ_id=60&num_epreuve=0",
    );
  });

  it("refuse un identifiant non numérique (pas d'injection dans l'URL)", async () => {
    const client = createLiveFfnClient({ http: fakeHttp([]) });
    await expect(client.getParticipants("95053&x=1")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
