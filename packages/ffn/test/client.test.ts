import { describe, expect, it, vi } from "vitest";
import { createFfnClient } from "../src/client";
import { FfnError } from "../src/errors";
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

describe("onError", () => {
  it("signale l'échec d'une requête puis lève l'erreur d'origine", async () => {
    const onError = vi.fn();
    const http: HttpClient = {
      getText: async (url) => {
        throw new FfnError("HTTP", "Réponse HTTP 500", { url, status: 500 });
      },
    };
    const client = createLiveFfnClient({ http, onError });
    await expect(client.getResults("95411", "12")).rejects.toMatchObject({ code: "HTTP" });
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0]?.[0]).toMatchObject({
      source: "liveffn",
      operation: "getResults",
      url: liveffnUrls.results("95411", "12"),
      error: { code: "HTTP", status: 500 },
    });
  });

  it("signale une page que le parseur ne reconnaît plus", async () => {
    const onError = vi.fn();
    const client = createLiveFfnClient({
      http: {
        getText: async () =>
          '<ul id="myList"><li class="survol"><span class="nageur"><a href="#"></a></span></li></ul>',
      },
      onError,
    });
    await expect(client.getParticipants("95411")).rejects.toMatchObject({
      code: "SOURCE_CHANGED",
    });
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0]?.[0]).toMatchObject({
      operation: "getParticipants",
      error: { code: "SOURCE_CHANGED" },
    });
  });

  it("signale un identifiant invalide sans URL", async () => {
    const onError = vi.fn();
    const client = createLiveFfnClient({ http: fakeHttp([]), onError });
    await expect(client.getParticipants("x")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(onError.mock.calls[0]?.[0]).toMatchObject({
      url: undefined,
      operation: "getParticipants",
    });
  });

  it("n'est pas appelé en cas de succès, et un crochet qui lève ne change rien", async () => {
    const onError = vi.fn(() => {
      throw new Error("crochet cassé");
    });
    const ok = createLiveFfnClient({
      http: fakeHttp([[/liste_live\.php$/, "competitions-live.html"]]),
      onError,
    });
    expect(await ok.listCompetitions()).toHaveLength(130);
    expect(onError).not.toHaveBeenCalled();
    const ko = createLiveFfnClient({ http: fakeHttp([]), onError });
    await expect(ko.listCompetitions()).rejects.toThrow("URL non prévue");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("est relayé à Extranat par createFfnClient", async () => {
    const onError = vi.fn();
    const ffn = createFfnClient({
      fetch: async () => new Response("", { status: 404 }),
      minIntervalMs: 0,
      retries: 0,
      onError,
    });
    await expect(ffn.extranat.getPerformances("1285053", 50)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(onError.mock.calls[0]?.[0]).toMatchObject({
      source: "extranat",
      operation: "getPerformances",
    });
  });
});
