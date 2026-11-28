import { describe, expect, it } from "vitest";
import { buildSwimmerSearchName, normalizeSearchText } from "../src/search";

describe("normalizeSearchText", () => {
  it.each([
    ["LEFÈVRE", "lefevre"],
    ["  Marie-Anne ", "marie anne"],
    ["D'ALMEIDA", "d almeida"],
    ["Zoé  Ç", "zoe c"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });

  it("construit la clé de recherche nom + prénom", () => {
    expect(buildSwimmerSearchName("DE LA FONTAINE", "Jérôme")).toBe("de la fontaine jerome");
  });
});
