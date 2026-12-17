import { describe, expect, it, vi } from "vitest";
import { FfnError } from "../src/errors";
import { createHttpClient } from "../src/http/client";

const ok = (body: string) => new Response(body, { status: 200 });
const status = (code: number) => new Response("", { status: code });

function client(fetchImpl: typeof fetch, overrides = {}) {
  return createHttpClient({
    fetch: fetchImpl,
    minIntervalMs: 0,
    retryBaseDelayMs: 1,
    ...overrides,
  });
}

describe("createHttpClient", () => {
  it("renvoie le corps texte et envoie le User-Agent", async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => ok("<html>"));
    const http = client(fetchImpl as unknown as typeof fetch, { userAgent: "test-agent" });

    await expect(http.getText("https://x/a")).resolves.toBe("<html>");
    const headers = fetchImpl.mock.calls[0]?.[1]?.headers as Record<string, string> | undefined;
    expect(headers?.["User-Agent"]).toBe("test-agent");
  });

  it("fusionne les requêtes simultanées vers la même URL", async () => {
    const fetchImpl = vi.fn(async () => ok("x"));
    const http = client(fetchImpl as unknown as typeof fetch);
    await Promise.all(Array.from({ length: 20 }, () => http.getText("https://x/a")));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("réessaie sur 503 puis réussit", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(status(503)).mockResolvedValueOnce(ok("enfin"));
    const http = client(fetchImpl);
    await expect(http.getText("https://x/a")).resolves.toBe("enfin");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("abandonne après le nombre de retries", async () => {
    const fetchImpl = vi.fn(async () => status(500));
    const http = client(fetchImpl as unknown as typeof fetch, { retries: 2 });
    await expect(http.getText("https://x/a")).rejects.toMatchObject({ code: "HTTP", status: 500 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it.each([
    [404, "NOT_FOUND"],
    [403, "BLOCKED"],
  ])("ne réessaie pas sur %i (%s)", async (code, expected) => {
    const fetchImpl = vi.fn(async () => status(code));
    const http = client(fetchImpl as unknown as typeof fetch);
    await expect(http.getText("https://x/a")).rejects.toMatchObject({ code: expected });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("transforme un timeout en FfnError TIMEOUT", async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const http = client(fetchImpl as unknown as typeof fetch, { timeoutMs: 20, retries: 0 });
    const error = await http.getText("https://x/a").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FfnError);
    expect((error as FfnError).code).toBe("TIMEOUT");
  });

  it("transforme une erreur réseau en FfnError NETWORK", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const http = client(fetchImpl as unknown as typeof fetch, { retries: 0 });
    await expect(http.getText("https://x/a")).rejects.toMatchObject({ code: "NETWORK" });
  });
});

describe("disjoncteur après un refus d'accès", () => {
  it("ne retente pas un 429", async () => {
    const fetchImpl = vi.fn(async () => status(429));
    const http = client(fetchImpl as unknown as typeof fetch);
    await expect(http.getText("https://x/a")).rejects.toMatchObject({ code: "BLOCKED" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("après un 403, n'envoie plus aucune requête pendant la pause", async () => {
    const fetchImpl = vi.fn(async () => status(403));
    const http = client(fetchImpl as unknown as typeof fetch, { blockedCooldownMs: 60_000 });
    await expect(http.getText("https://x/a")).rejects.toMatchObject({ code: "BLOCKED" });
    await expect(http.getText("https://x/b")).rejects.toMatchObject({ code: "BLOCKED" });
    await expect(http.getText("https://x/c")).rejects.toMatchObject({ code: "BLOCKED" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reprend une fois la pause écoulée", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(status(403))
      .mockResolvedValueOnce(ok("de retour"));
    const http = client(fetchImpl, { blockedCooldownMs: 20 });
    await expect(http.getText("https://x/a")).rejects.toMatchObject({ code: "BLOCKED" });
    await new Promise((r) => setTimeout(r, 30));
    await expect(http.getText("https://x/b")).resolves.toBe("de retour");
  });
});

describe("décodage selon le charset", () => {
  it("signale chaque requête envoyée, retries compris, mais pas les refus du disjoncteur", async () => {
    const events: Array<{ url: string; status: number | null }> = [];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(status(503))
      .mockResolvedValueOnce(ok("x"))
      .mockResolvedValueOnce(status(403));
    const http = client(fetchImpl, {
      onRequest: ({ url, status: code }: { url: string; status: number | null }) =>
        events.push({ url, status: code }),
    });
    await http.getText("https://x/a");
    await expect(http.getText("https://x/b")).rejects.toMatchObject({ code: "BLOCKED" });
    await expect(http.getText("https://x/c")).rejects.toMatchObject({ code: "BLOCKED" });
    expect(events).toEqual([
      { url: "https://x/a", status: 503 },
      { url: "https://x/a", status: 200 },
      { url: "https://x/b", status: 403 },
    ]);
  });

  it("décode une réponse ISO-8859-1 sans corrompre les accents", async () => {
    const latin1 = Uint8Array.from([0x47, 0xc9, 0x4e, 0x45, 0x53]); // "GÉNES" en ISO-8859-1
    const fetchImpl = vi.fn(
      async () =>
        new Response(latin1, { headers: { "content-type": "text/html; charset=iso-8859-1" } }),
    );
    const http = client(fetchImpl as unknown as typeof fetch);
    await expect(http.getText("https://x/a")).resolves.toBe("GÉNES");
  });

  it("UTF-8 par défaut, octets invalides remplacés", async () => {
    const bytes = Uint8Array.from([0x4d, 0x4f, 0x52, 0x45, 0x4c, 0x20, 0xc3, 0x2e]); // "MOREL " + octet tronqué
    const fetchImpl = vi.fn(
      async () => new Response(bytes, { headers: { "content-type": "text/html" } }),
    );
    const http = client(fetchImpl as unknown as typeof fetch);
    await expect(http.getText("https://x/a")).resolves.toBe("MOREL �.");
  });

  it("charset inconnu : repli en UTF-8", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response("été", { headers: { "content-type": "text/html; charset=x-inconnu" } }),
    );
    const http = client(fetchImpl as unknown as typeof fetch);
    await expect(http.getText("https://x/a")).resolves.toBe("été");
  });

  it("n'envoie pas la requête quand le plafond la refuse", async () => {
    const fetchImpl = vi.fn(async () => ok("x"));
    const acquire = vi.fn(async () => false);
    const http = client(fetchImpl as unknown as typeof fetch, { acquire });
    const error = await http.getText("https://x/a").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FfnError);
    expect((error as FfnError).code).toBe("BLOCKED");
    expect(acquire).toHaveBeenCalledWith("https://x/a");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("envoie la requête quand le plafond l'autorise", async () => {
    const fetchImpl = vi.fn(async () => ok("x"));
    const http = client(fetchImpl as unknown as typeof fetch, { acquire: () => true });
    await expect(http.getText("https://x/a")).resolves.toBe("x");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
