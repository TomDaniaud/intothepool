/**
 * Tracé SVG lissé passant par chaque point, dans l'ordre des x : courbe cubique monotone
 * (Fritsch-Carlson). Entre deux courses, la courbe ne dépasse jamais les deux temps : le
 * lissage n'invente ni record ni contre-performance. Deux points au même x (deux courses le
 * même jour) sont reliés par un segment droit.
 */
export function smoothPath(points: Array<[number, number]>): string {
  const n = points.length;
  if (n === 0) return "";
  const f = (v: number) => v.toFixed(1);
  const [x0, y0] = points[0] as [number, number];
  if (n === 1) return `M${f(x0)},${f(y0)}`;

  // Pentes des segments, puis tangente à chaque point
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [xa, ya] = points[i] as [number, number];
    const [xb, yb] = points[i + 1] as [number, number];
    dx.push(xb - xa);
    slope.push(xb === xa ? 0 : (yb - ya) / (xb - xa));
  }
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0] ?? 0;
    if (i === n - 1) return slope[n - 2] ?? 0;
    const a = slope[i - 1] ?? 0;
    const b = slope[i] ?? 0;
    // Sommet ou creux : tangente plate, pour ne pas dépasser le point
    if (a * b <= 0) return 0;
    // Moyenne harmonique pondérée par la longueur des segments (Fritsch-Butland)
    const ha = dx[i - 1] ?? 0;
    const hb = dx[i] ?? 0;
    return (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
  });

  let d = `M${f(x0)},${f(y0)}`;
  for (let i = 0; i < n - 1; i++) {
    const [xa, ya] = points[i] as [number, number];
    const [xb, yb] = points[i + 1] as [number, number];
    const h = dx[i] ?? 0;
    if (h === 0) {
      d += `L${f(xb)},${f(yb)}`;
      continue;
    }
    const ta = tangent[i] ?? 0;
    const tb = tangent[i + 1] ?? 0;
    d += `C${f(xa + h / 3)},${f(ya + (ta * h) / 3)} ${f(xb - h / 3)},${f(yb - (tb * h) / 3)} ${f(xb)},${f(yb)}`;
  }
  return d;
}
