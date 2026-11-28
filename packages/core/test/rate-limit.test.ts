import { describe, expect, it } from "vitest";
import { visitorFingerprint, windowStart } from "../src/rate-limit";

describe("windowStart", () => {
  it("aligne sur le début de la fenêtre", () => {
    const now = new Date("2026-11-28T18:42:37.120Z");
    expect(windowStart(now, 60).toISOString()).toBe("2026-11-28T18:42:00.000Z");
    expect(windowStart(now, 86_400).toISOString()).toBe("2026-11-28T00:00:00.000Z");
  });
});

describe("visitorFingerprint", () => {
  const now = new Date("2026-11-28T12:00:00Z");

  it("ne contient pas l'IP et reste stable dans la journée", () => {
    const a = visitorFingerprint("203.0.113.7", "sel", now);
    expect(a).not.toContain("203");
    expect(a).toHaveLength(32);
    expect(visitorFingerprint("203.0.113.7", "sel", new Date("2026-11-28T23:00:00Z"))).toBe(a);
  });

  it("change d'un jour à l'autre, d'une IP à l'autre et selon le sel", () => {
    const a = visitorFingerprint("203.0.113.7", "sel", now);
    expect(visitorFingerprint("203.0.113.7", "sel", new Date("2026-11-29T12:00:00Z"))).not.toBe(a);
    expect(visitorFingerprint("203.0.113.8", "sel", now)).not.toBe(a);
    expect(visitorFingerprint("203.0.113.7", "autre", now)).not.toBe(a);
  });
});
