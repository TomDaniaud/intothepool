import { describe, expect, it, vi } from "vitest";
import { isFresh, readThrough } from "../src/live-store";

describe("isFresh", () => {
  const now = Date.parse("2026-12-16T10:00:00Z");
  it("jamais lu : à lire", () => {
    expect(isFresh(null, 60_000, true, now)).toBe(false);
  });
  it("lecture récente : reprise", () => {
    expect(isFresh(new Date(now - 30_000), 60_000, false, now)).toBe(true);
  });
  it("lecture ancienne : relue", () => {
    expect(isFresh(new Date(now - 90_000), 60_000, false, now)).toBe(false);
  });
  it("compétition figée : la base suffit pour toujours", () => {
    expect(isFresh(new Date(now - 365 * 86_400_000), 60_000, true, now)).toBe(true);
  });
});

describe("readThrough", () => {
  it("reprend la base sans lire LiveFFN quand elle est récente", async () => {
    const fetch = vi.fn(async () => "neuf");
    expect(await readThrough("gardé", true, fetch, async () => {})).toBe("gardé");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("lit LiveFFN et enregistre quand la base est périmée", async () => {
    const save = vi.fn(async () => {});
    expect(await readThrough("gardé", false, async () => "neuf", save)).toBe("neuf");
    expect(save).toHaveBeenCalledWith("neuf");
  });
  it("sert la dernière lecture si LiveFFN échoue", async () => {
    const fail = async (): Promise<string> => {
      throw new Error("bloqué");
    };
    expect(await readThrough("gardé", false, fail, async () => {})).toBe("gardé");
  });
  it("lève l'erreur LiveFFN s'il n'y a rien en base", async () => {
    const fail = async (): Promise<string> => {
      throw new Error("bloqué");
    };
    await expect(readThrough(null, false, fail, async () => {})).rejects.toThrow("bloqué");
  });
  it("un échec d'enregistrement n'empêche pas de servir la lecture", async () => {
    const save = async () => {
      throw new Error("base");
    };
    expect(await readThrough(null, false, async () => "neuf", save)).toBe("neuf");
  });
});
