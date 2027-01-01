/**
 * Rods of a base. A simple base of an I or H column has two lines, one on each side of the web, with 2, 3 or 4 rows along N at pitch p,
 * all between the flanges; the other bases have two rows of `nb` rods at ±f. m: rows along N, nb: rods per row, s: spacing across.
 */
export function rodGrid({ column: c, plate: p }) {
  const between = Boolean(p.bolts) && c.shape !== 'HSS'; const m = between ? p.bolts / 2 : 2; const nb = between ? 2 : p.rods; const s = between ? p.g : p.s; const f = between ? (m - 1) * p.p / 2 : p.N / 2 - p.edge; const pitch = between ? p.p : 2 * f
  const ys = Array.from({ length: nb }, (_, k) => (k - (nb - 1) / 2) * s); const xs = Array.from({ length: m }, (_, k) => -f + k * pitch)
  return { between, m, nb, s, f, pitch, n: m * nb, xs, ys, rods: xs.flatMap(x => ys.map(y => [x, y])) }
}
