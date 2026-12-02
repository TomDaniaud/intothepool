import { describe, expect, it } from "vitest";
import { isAudienceOff, setAudienceOff } from "../src/lib/audience-off";

function fakeStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("audience-off", () => {
  it("compte un navigateur qui n'est pas marqué", () => {
    expect(isAudienceOff(fakeStore())).toBe(false);
  });

  it("ignore un navigateur marqué, puis le compte de nouveau une fois démarqué", () => {
    const store = fakeStore();
    setAudienceOff(true, store);
    expect(isAudienceOff(store)).toBe(true);
    setAudienceOff(false, store);
    expect(isAudienceOff(store)).toBe(false);
  });

  it("ne plante pas quand le stockage est indisponible ou refuse l'écriture", () => {
    expect(isAudienceOff(null)).toBe(false);
    expect(() => setAudienceOff(true, null)).not.toThrow();
    const broken = {
      getItem: () => {
        throw new Error("refusé");
      },
      setItem: () => {
        throw new Error("refusé");
      },
      removeItem: () => {
        throw new Error("refusé");
      },
    };
    expect(isAudienceOff(broken)).toBe(false);
    expect(() => setAudienceOff(true, broken)).not.toThrow();
  });
});
