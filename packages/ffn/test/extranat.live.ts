/** Test de fumée contre le vrai Extranat (pnpm test:live) : un nageur adulte et public */
import { describe, expect, it } from "vitest";
import { createFfnClient } from "../src/client";

const { extranat } = createFfnClient({
  userAgent: "ffn-client/0.1.0 (smoke test)",
  concurrency: 1,
  minIntervalMs: 2000,
});

describe("Extranat en direct", () => {
  it("recherche un nageur puis lit son historique dans les deux bassins", async () => {
    const hits = await extranat.searchSwimmers("manaudou");
    expect(hits.length).toBeGreaterThan(0);
    const adult = hits.find((h) => h.birthYear !== null && h.birthYear < 1995) ?? hits[0];
    const [p50, p25] = [
      await extranat.getPerformances(adult?.iuf ?? "", 50),
      await extranat.getPerformances(adult?.iuf ?? "", 25),
    ];
    expect(p50.swimmer.iuf).toBe(adult?.iuf);
    expect(p50.performances.length + p25.performances.length).toBeGreaterThan(0);
    expect(p25.performances.every((p) => p.poolSize === 25)).toBe(true);
  });
});
