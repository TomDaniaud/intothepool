import { describe, expect, it } from "vitest";
import { smoothPath } from "../src/lib/smooth-path";

/** Points d'une courbe de Bézier cubique, pour vérifier qu'elle reste entre ses extrémités */
function sample(d: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const nums = (s: string) => s.split(/[ ,]+/).filter(Boolean).map(Number);
  let cur: [number, number] = [0, 0];
  for (const [, cmd, args] of d.matchAll(/([MLC])([^MLC]*)/g)) {
    const v = nums(args ?? "");
    if (cmd === "C") {
      const [x1, y1, x2, y2, x, y] = v as [number, number, number, number, number, number];
      for (let t = 0; t <= 1; t += 0.05) {
        const u = 1 - t;
        out.push([
          u ** 3 * cur[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x,
          u ** 3 * cur[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y,
        ]);
      }
      cur = [x, y];
    } else cur = [v[0] ?? 0, v[1] ?? 0];
  }
  return out;
}

describe("smoothPath", () => {
  const points: Array<[number, number]> = [
    [0, 100],
    [10, 60],
    [30, 70],
    [40, 20],
    [60, 25],
  ];

  it("part du premier point et arrive au dernier", () => {
    const d = smoothPath(points);
    expect(d.startsWith("M0.0,100.0")).toBe(true);
    expect(d.endsWith("60.0,25.0")).toBe(true);
  });

  it("ne dépasse jamais les deux points d'un segment", () => {
    const d = smoothPath(points);
    const segments = d.split("C").slice(1);
    expect(segments).toHaveLength(points.length - 1);
    let start = points[0] as [number, number];
    for (const [i, end] of points.slice(1).entries()) {
      const lo = Math.min(start[1], end[1]) - 0.1;
      const hi = Math.max(start[1], end[1]) + 0.1;
      for (const [, y] of sample(`M${start[0]},${start[1]}C${segments[i]}`)) {
        expect(y).toBeGreaterThanOrEqual(lo);
        expect(y).toBeLessThanOrEqual(hi);
      }
      start = end;
    }
  });

  it("relie par un segment droit deux courses du même jour", () => {
    expect(
      smoothPath([
        [0, 10],
        [0, 20],
        [5, 30],
      ]),
    ).toContain("L0.0,20.0");
  });

  it("un seul point, aucun point", () => {
    expect(smoothPath([[3, 4]])).toBe("M3.0,4.0");
    expect(smoothPath([])).toBe("");
  });
});
