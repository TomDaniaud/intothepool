import { describe, expect, it } from "vitest";
import { normalizeSiteUrl } from "../src/lib/site-url";

describe("normalizeSiteUrl", () => {
  it("garde une adresse correcte", () => {
    expect(normalizeSiteUrl("https://intothepool.fr")).toBe("https://intothepool.fr");
  });

  it("ajoute https:// quand il manque", () => {
    expect(normalizeSiteUrl("intothepool.fr")).toBe("https://intothepool.fr");
  });

  it("retire la barre finale, les espaces et le chemin", () => {
    expect(normalizeSiteUrl("  https://intothepool.fr/  ")).toBe("https://intothepool.fr");
  });

  it("retombe sur le domaine Vercel si la valeur est vide", () => {
    expect(normalizeSiteUrl("", "intothepool.vercel.app")).toBe("https://intothepool.vercel.app");
  });

  it("retombe sur le local sans rien", () => {
    expect(normalizeSiteUrl(undefined, undefined)).toBe("http://localhost:3000");
  });

  it("ignore une valeur inutilisable", () => {
    expect(normalizeSiteUrl("http://", "intothepool.fr")).toBe("https://intothepool.fr");
  });
});
