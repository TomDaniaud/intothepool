import { describe, expect, it } from "vitest";
import { parseTimeInput } from "../src/lib/studio/parse-time";

describe("parseTimeInput", () => {
  it("lit les écritures courantes d'un temps", () => {
    expect(parseTimeInput("58.42")).toBe(5842);
    expect(parseTimeInput("58,4")).toBe(5840);
    expect(parseTimeInput("2:05.31")).toBe(12531);
    expect(parseTimeInput("2'05\"31")).toBe(12531);
    expect(parseTimeInput("59")).toBe(5900);
  });
  it("refuse le reste", () => {
    for (const text of ["", "abc", "1:75.00", "0", "-12", "1:2:3"])
      expect(parseTimeInput(text)).toBeNull();
  });
});
