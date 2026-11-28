import { describe, expect, it } from "vitest";
import { AccessDeniedError, ANONYMOUS, assertAccess, canAccess } from "../src/access";

describe("règles d'accès", () => {
  it("le public est ouvert à tous", () => {
    expect(canAccess("public", ANONYMOUS)).toBe(true);
  });

  it("le premium exige un compte premium", () => {
    expect(canAccess("premium", ANONYMOUS)).toBe(false);
    expect(canAccess("premium", { userId: "u1", isPremium: false })).toBe(false);
    expect(canAccess("premium", { userId: "u1", isPremium: true })).toBe(true);
  });

  it("assertAccess jette AccessDeniedError", () => {
    expect(() => assertAccess("premium", ANONYMOUS)).toThrow(AccessDeniedError);
  });
});
