/** Bolts and bolt groups: AISC 360 J3. Units: N, mm, MPa. */
import { given, limit, step } from './core.mjs'
import { aiscBolts, isoClasses, live } from '../../materials/library.mjs'

const AREA = { 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 } // tensile stress area
const byFub = Fub => Object.fromEntries(Object.entries(AREA).map(([d, a]) => [d, Math.round(0.7 * Fub * a / 1000)]))
const T325 = { 16: 91, 20: 142, 22: 176, 24: 205, 27: 267, 30: 326, 36: 475 } // Table J3.1M, kN
const T490 = { 16: 114, 20: 179, 22: 221, 24: 257, 27: 334, 30: 408, 36: 595 }
const PRETENSION = { A325M: T325, A490M: T490 }
/**
 * Bolts of the material library. ASTM rows hold the stresses of Table J3.2M: AISC 360-10 prints 457 MPa for 68 ksi, which
 * 360-16 corrects to 469; 360-22 repeats 360-16, because its text was not available (CLAUSES-ENGINE.md).
 * ISO classes follow the general row of Table J3.2. Pretension: Table J3.1M, or its 0.70F_ub A_s from class 8.8 up.
 */
const TABLES = live(() => Object.fromEntries(['360-10', '360-16', '360-22'].map(edition => [edition, Object.fromEntries([
  ...aiscBolts(edition).map(b => [b.key, { Fnt: b.Fnt, N: b.N, X: b.X, pretension: PRETENSION[b.key] ?? (b.fu >= 800 ? byFub(b.fu) : null) }]),
  ...isoClasses.map(c => [c.key, { Fnt: 0.75 * c.fu, N: 0.45 * c.fu, X: 0.563 * c.fu, pretension: c.fu >= 800 ? byFub(c.fu) : null }]),
])])))
export const gradesOf = edition => TABLES[edition] ?? TABLES['360-16']
export const isIso = grade => /^\d+\.\d+$/.test(grade)
const FIRST = ['8.8', '10.9', 'A325M', 'A490M', 'A307']
const order = k => (FIRST.includes(k) ? FIRST.indexOf(k) : FIRST.length)
export const GRADES = live(() => Object.keys(gradesOf('360-10')).sort((a, b) => order(a) - order(b)))
/** Grades with a pretension, for joints that need one. */
export const PRETENSIONED = live(() => { const g = gradesOf('360-10'); return GRADES.filter(k => g[k]?.pretension) })
export const DIAMETERS = [16, 20, 22, 24, 27, 30, 36]
const MIN_EDGE = { 16: 22, 20: 26, 22: 28, 24: 30, 27: 34, 30: 38, 36: 46 } // Table J3.4M
export const minEdge = d => MIN_EDGE[d] ?? 1.25 * d
/** Table J3.3M. For slots: width across, length along the slot. */
export function hole(d, type = 'STD') {
  const std = d <= 22 ? d + 2 : d + 3
  const at = (small, mid, m27, m30, big) => (d <= 20 ? small : d <= 22 ? mid : d <= 24 ? m27 : d <= 30 ? m30 : big)
  if (type === 'STD') return { across: std, along: std }
  if (type === 'OVS') { const o = at(d + 4, d + 6, d + 6, d + 8, d + 8); return { across: o, along: o } }
  if (type === 'SSL') return { across: std, along: at(d + 6, d + 8, d + 8, d + 10, d + 10) }
  return { across: std, along: d >= 36 ? 2.5 * d : { 16: 40, 20: 50, 22: 55, 24: 60, 27: 67, 30: 75 }[d] ?? 2.5 * d }
}

/** Resolves the bolt of a form: { d, grade, threads, hole }. Strengths given directly win over the table (used by benchmarks). */
export function bolt(given, edition = '360-10') {
  const g = gradesOf(edition)[given.grade] ?? {}
  const d = given.d
  const holes = hole(d, given.hole)
  return { d, Ab: given.Ab ?? Math.PI * d ** 2 / 4, Fnt: given.Fnt ?? g.Fnt, Fnv: given.Fnv ?? (given.threads === 'X' ? g.X : g.N), Tb: given.Tb ?? (g.pretension?.[d] ? g.pretension[d] * 1000 : null), dh: given.dh ?? holes.across, dl: given.dl ?? given.dh ?? holes.along, hole: given.hole ?? 'STD', mu: given.surface === 'B' ? 0.5 : 0.3, type: given.type ?? 'BEARING' }
}
/** Width deducted for a hole in net areas: B4.3b, 2 mm more than the hole. */
export const deducted = b => b.dh + (b.extra ?? 2)
/** The same across the force: short slots lie across it, so their length is deducted from sections at right angles to the force. */
export const deductedAcross = b => b.dl + (b.extra ?? 2)
/** Table J3.5M: more edge distance at the ends of short slots. */
const slotEdge = b => (b.hole !== 'SSL' ? 0 : b.d >= 27 ? 5 : 3)
/** Edges the ends of short slots face: side edges of flanges and flange plates, horizontal edges of webs and web plates. */
const SIDES = ['ps', 'fs', 'wh', 'bw', 'h', 'ph', 'h1', 'h2', 'w']

export const boltShear = (b, planes = 1, clause = 'J3.6') => limit(['Bu lông chịu cắt, một bu lông', 'Bolt shear, one bolt'], planes * b.Fnv * b.Ab, 0.75, 'kN', clause,
  [step('r_{nv}', 'n_{s}F_{nv}A_{b}', '[n] · [Fnv] · [Ab]', { n: planes, Fnv: b.Fnv, Ab: b.Ab }, planes * b.Fnv * b.Ab, 'kN', 'Eq. J3-1')])
export const boltTension = b => limit(['Bu lông chịu kéo, một bu lông', 'Bolt tension, one bolt'], b.Fnt * b.Ab, 0.75, 'kN', 'J3.6',
  [step('r_{nt}', 'F_{nt}A_{b}', '[Fnt] · [Ab]', { Fnt: b.Fnt, Ab: b.Ab }, b.Fnt * b.Ab, 'kN', 'Eq. J3-1')])
/** J3.7. V is the required shear of one bolt on one shear plane. */
export function boltTensionWithShear(ctx, b, V) {
  const f = V / b.Ab
  const F = Math.max(0, Math.min(b.Fnt, ctx.lrfd ? 1.3 * b.Fnt - b.Fnt / (0.75 * b.Fnv) * f : 1.3 * b.Fnt - 2 * b.Fnt / b.Fnv * f))
  const tail = ctx.lrfd ? step("F'_{nt}", '1.3F_{nt} − F_{nt}f_{rv}/(φF_{nv}) ≤ F_{nt}', 'max(0 ; min(1.3 · [Fnt] − [Fnt] / (0.75 · [Fnv]) · [f] ; [Fnt]))', { Fnt: b.Fnt, Fnv: b.Fnv, f }, F, 'MPa', 'Eq. J3-3a')
    : step("F'_{nt}", '1.3F_{nt} − ΩF_{nt}f_{rv}/F_{nv} ≤ F_{nt}', 'max(0 ; min(1.3 · [Fnt] − 2 · [Fnt] / [Fnv] · [f] ; [Fnt]))', { Fnt: b.Fnt, Fnv: b.Fnv, f }, F, 'MPa', 'Eq. J3-3b')
  return limit(['Bu lông chịu kéo và cắt đồng thời', 'Bolt under tension and shear'], F * b.Ab, 0.75, 'kN', 'J3.7',
    [step('f_{rv}', 'V/A_{b}', '[V] / [Ab]', { V, Ab: b.Ab }, f, 'MPa', 'J3.7'), tail, step('r_{n}', "F'_{nt}A_{b}", '[F] · [Ab]', { F, Ab: b.Ab }, F * b.Ab, 'kN', 'Eq. J3-2')])
}
/** Slip resistance of one bolt, J3.8 and J3.9. T is the tension per bolt. */
export function boltSlip(ctx, b, planes = 1, T = 0, along = false) {
  if (!b.Tb) return null
  const phi = b.hole === 'LSL' ? 0.7 : b.hole === 'OVS' || (b.hole === 'SSL' && along) ? 0.85 : 1
  const k = Math.max(0, 1 - (ctx.lrfd ? 1 : 1.5) * T / (1.13 * b.Tb))
  const Rn = b.mu * 1.13 * b.Tb * planes * k
  return limit(['Trượt của bu lông, một bu lông', 'Bolt slip, one bolt'], Rn, phi, 'kN', 'J3.8', [
    ...(T > 0 ? [step('k_{sc}', ctx.lrfd ? '1 − T_{u}/(D_{u}T_{b})' : '1 − 1.5T_{a}/(D_{u}T_{b})', 'max(0 ; 1 − [c] · [T] / (1.13 · [Tb]))', { c: ctx.lrfd ? 1 : 1.5, T, Tb: b.Tb }, k, '', ctx.lrfd ? 'Eq. J3-5a' : 'Eq. J3-5b')] : []),
    step('r_{n}', 'μD_{u}h_{f}T_{b}n_{s}k_{sc}', '[mu] · 1.13 · 1 · [Tb] · [n] · [k]', { mu: b.mu, Tb: b.Tb, n: planes, k }, Rn, 'kN', 'Eq. J3-4')])
}
/** Bearing and tearout of one bolt with clear distance lc. */
export function boltBearing(ctx, b, { lc, t, Fu, perpendicularSlot = false, deformation = true }, name = 'r_{n}') {
  const [c1, c2] = perpendicularSlot && b.hole === 'LSL' ? [1, 2] : deformation ? [1.2, 2.4] : [1.5, 3]
  const Rn = Math.max(0, Math.min(c1 * lc * t * Fu, c2 * b.d * t * Fu))
  const clause = ctx.edition === '360-10' ? (c1 === 1 ? 'Eq. J3-6c' : c1 === 1.2 ? 'Eq. J3-6a' : 'Eq. J3-6b') : c1 === 1 ? 'Eq. J3-6e, J3-6f' : c1 === 1.2 ? 'Eq. J3-6a, J3-6c' : 'Eq. J3-6b, J3-6d'
  return limit(['Ép mặt và xé rách, một bu lông', 'Bearing and tearout, one bolt'], Rn, 0.75, 'kN', 'J3.10',
    [step(name, `min(${c1}l_{c}tF_{u}; ${c2}dtF_{u})`, 'max(0 ; min([c1] · [lc] · [t] · [Fu] ; [c2] · [d] · [t] · [Fu]))', { c1, c2, lc, t, Fu, d: b.d }, Rn, 'kN', clause)])
}
/**
 * Concentric bolt group: sum over the bolts of the lesser of shear and bearing (User Note of J3.6).
 * `plies` = [{ t, Fu, edge, planesShare }]; share is the part of the bolt force the ply carries. Rows run along the force.
 */
export function boltLine(ctx, b, { rows, columns = 1, pitch, planes = 1, plies, lengthFactor = 1 }) {
  const shear = planes * b.Fnv * b.Ab * lengthFactor
  const steps = [step('r_{nv}', lengthFactor < 1 ? 'n_{s}F_{nv}A_{b}·0.833' : 'n_{s}F_{nv}A_{b}', '[n] · [Fnv] · [Ab] · [k]', { n: planes, Fnv: b.Fnv, Ab: b.Ab, k: lengthFactor }, shear, 'kN', 'Eq. J3-1')]
  let edge = shear; let inner = shear
  // In a lap the free edge of the connecting plies and that of the member (the last ply) lie at opposite ends: two different end bolts tear out.
  const last = plies.length - 1; const lap = rows > 1 && last > 0 && Number.isFinite(plies[last].edge) && plies.slice(0, last).some(p => Number.isFinite(p.edge)); let near = shear; let far = shear
  plies.forEach((p, i) => {
    const tag = plies.length > 1 ? `${i + 1}` : ''
    // Without an edge ahead of the end bolt, its strength is that of an inner bolt.
    let free = Infinity
    if (Number.isFinite(p.edge) || rows < 2) { const one = boltBearing(ctx, b, { lc: Number.isFinite(p.edge) ? p.edge - b.dh / 2 : 2 * b.d, t: p.t, Fu: p.Fu }, `r_{ne${tag}}`); free = one.Rn / (p.share ?? 1); edge = Math.min(edge, free); steps.push(...one.steps) }
    if (rows > 1) { const two = boltBearing(ctx, b, { lc: pitch - b.dh, t: p.t, Fu: p.Fu }, `r_{ni${tag}}`); inner = Math.min(inner, two.Rn / (p.share ?? 1)); if (!Number.isFinite(p.edge)) edge = Math.min(edge, two.Rn / (p.share ?? 1)); steps.push(...two.steps); if (!Number.isFinite(free)) free = two.Rn / (p.share ?? 1); near = Math.min(near, i < last ? free : two.Rn / (p.share ?? 1)); far = Math.min(far, i < last ? two.Rn / (p.share ?? 1) : free) }
  })
  const Rn = lap ? columns * (near + far + (rows - 2) * inner) : columns * (edge + (rows - 1) * inner)
  if (lap) steps.push(step('R_{n}', 'n_{c}[r_{a} + r_{o} + (n_{r} − 2)r_{i}]', '[c] · ([a] + [o] + ([r] − 2) · [i])', { c: columns, a: near, o: far, r: rows, i: inner }, Rn, 'kN', 'J3.6, J3.10'))
  else steps.push(step('R_{n}', 'n_{c}[r_{e} + (n_{r} − 1)r_{i}]', '[c] · ([e] + ([r] − 1) · [i])', { c: columns, e: edge, r: rows, i: inner }, Rn, 'kN', 'J3.6, J3.10'))
  return limit(['Nhóm bu lông: cắt, ép mặt và xé rách', 'Bolt group: shear, bearing and tearout'], Rn, 0.75, 'kN', 'J3.6, J3.10', steps)
}

/** Coordinates of a rectangular pattern about its centroid. x across the columns, y along the rows. */
export function pattern({ rows, columns = 1, pitch, gauge = 0 }) {
  const out = []
  for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) out.push([(c - (columns - 1) / 2) * gauge, (r - (rows - 1) / 2) * pitch])
  return out
}
/** Elastic method. Returns the force of every bolt for the in-plane force (Px, Py) and moment M about the centroid. */
export function elasticGroup(points, { Px = 0, Py = 0, M = 0 }) {
  const n = points.length
  const cx = points.reduce((a, p) => a + p[0], 0) / n; const cy = points.reduce((a, p) => a + p[1], 0) / n
  const J = points.reduce((a, [x, y]) => a + (x - cx) ** 2 + (y - cy) ** 2, 0)
  const forces = points.map(([x, y]) => [Px / n - (J ? M * (y - cy) / J : 0), Py / n + (J ? M * (x - cx) / J : 0)])
  const size = forces.map(f => Math.hypot(...f))
  const worst = size.indexOf(Math.max(...size))
  return { J, forces, worst, max: size[worst], centroid: [cx, cy] }
}

/**
 * Instantaneous centre of rotation. `resist(x, y)` returns the forces and the moment about (x, y) that the group develops
 * when it turns about that point with the critical fastener at its limit. Finds the centre at which these balance
 * a load of direction (ux, uy) whose moment about the centroid per unit load is m, and returns that load.
 */
export function instantaneousCentre(resist, { ux, uy, m, size }) {
  if (Math.abs(m) < 1e-9 * size) return null
  // Residuals: force components, scaled by the load that balances the moment about the trial centre.
  const residual = ([x, y]) => {
    const r = resist(x, y)
    const lever = m + uy * -x - ux * -y // moment of the unit load about (x, y)
    const P = r.M / lever
    return { P, e: [(r.Fx - P * ux) / r.scale, (r.Fy - P * uy) / r.scale] }
  }
  const norm = v => Math.hypot(...v)
  let best = null
  const s = Math.sign(m)
  // The centre lies on the side of the centroid away from the load. Start points at several distances.
  for (const k of [0.3, 1, 0.1, 3, 0.03, 10, 30]) {
    let p = [-s * uy * size * k, s * ux * size * k]
    let r = residual(p)
    for (let i = 0; i < 80 && norm(r.e) > 1e-10; i++) {
      const h = Math.max(1e-5, 1e-6 * norm(p))
      const a = residual([p[0] + h, p[1]]).e; const b = residual([p[0], p[1] + h]).e
      const J = [[(a[0] - r.e[0]) / h, (b[0] - r.e[0]) / h], [(a[1] - r.e[1]) / h, (b[1] - r.e[1]) / h]]
      const D = J[0][0] * J[1][1] - J[0][1] * J[1][0]
      if (!Number.isFinite(D) || D === 0) break
      const move = [-(J[1][1] * r.e[0] - J[0][1] * r.e[1]) / D, -(J[0][0] * r.e[1] - J[1][0] * r.e[0]) / D]
      let t = Math.min(1, 2 * (norm(p) + size) / norm(move)); let next = null
      for (let q = 0; q < 30; q++, t /= 2) { const c = [p[0] + t * move[0], p[1] + t * move[1]]; const v = residual(c); if (Number.isFinite(v.e[0]) && norm(v.e) < norm(r.e)) { next = [c, v]; break } }
      if (!next) break
      ;[p, r] = next
    }
    if (r.P > 0 && (!best || norm(r.e) < norm(best.e))) best = { P: r.P, e: r.e, centre: p }
    if (best && norm(best.e) < 1e-8) break
  }
  return best && norm(best.e) < 1e-5 ? { P: best.P, centre: best.centre } : null
}
/** Coefficient C of the instantaneous centre method: load on the group divided by the strength of one bolt. */
export function boltCoefficient(points, { Px = 0, Py = 0, M = 0 }) {
  const P = Math.hypot(Px, Py)
  const n = points.length
  const law = d => (1 - Math.exp(-10 * d)) ** 0.55 // deformation in inches, 0.34 in at failure
  const resist = (x, y) => {
    const far = Math.max(...points.map(p => Math.hypot(p[0] - x, p[1] - y)))
    let Fx = 0; let Fy = 0; let Mo = 0
    for (const [px, py] of points) {
      const dx = px - x; const dy = py - y; const r = Math.hypot(dx, dy)
      if (r < 1e-9) continue
      const R = law(0.34 * r / far)
      Fx += -R * dy / r; Fy += R * dx / r; Mo += R * r
    }
    return { Fx, Fy, M: Mo, scale: n }
  }
  const size = Math.max(1, ...points.map(p => Math.hypot(...p)))
  if (P === 0) { const r = resist(0, 0); return { C: null, Cm: r.M } }
  if (Math.abs(M) < 1e-6 * P * size) return { C: n, centre: null }
  // The resisting forces turn anticlockwise for M > 0; mirror otherwise.
  if (M < 0) { const a = boltCoefficient(points.map(([x, y]) => [-x, y]), { Px: -Px, Py, M: -M }); return a && { ...a, centre: a.centre && [-a.centre[0], a.centre[1]] } }
  const hit = instantaneousCentre(resist, { ux: Px / P, uy: Py / P, m: M / P, size })
  return hit && { C: hit.P, centre: hit.centre }
}
/**
 * Strength of an eccentrically loaded group in terms of one bolt: C·r_n. With method 'ELASTIC', C is the resultant load
 * divided by the force of the most loaded bolt.
 */
export function eccentricCoefficient(points, load, analysis = 'ICR') {
  if (analysis === 'ELASTIC') { const g = elasticGroup(points, load); return { C: Math.hypot(load.Px ?? 0, load.Py ?? 0) / g.max, elastic: g } }
  return boltCoefficient(points, load) ?? { ...eccentricCoefficient(points, load, 'ELASTIC'), fallback: true }
}
export function eccentricBolts(ctx, points, load, one, analysis = 'ICR', label = ['Nhóm bu lông lệch tâm', 'Eccentric bolt group']) {
  const P = Math.hypot(load.Px ?? 0, load.Py ?? 0)
  const r = eccentricCoefficient(points, P || load.M ? load : { Py: -1 }, analysis) // no force: the coefficient of a concentric one
  const clause = analysis === 'ICR' && !r.fallback ? 'AISC Manual Part 7' : 'J3.6'
  const e = P ? Math.abs(load.M ?? 0) / P : 0
  return { ...limit(label, r.C * one.Rn, one.phi, 'kN', one.clause, [...one.steps, P > 0 ? step('e', 'M/P', '[M] / [P]', { M: Math.abs(load.M ?? 0), P }, e, 'mm', '') : given('e', 0, 'mm'), step('C', analysis === 'ICR' ? ['phương pháp tâm quay tức thời', 'instantaneous centre method'] : 'P/r_{max}', '[C]', { C: r.C }, r.C, '', clause),
    step('R_{n}', 'C·r_{n}', '[C] · [r]', { C: r.C, r: one.Rn }, r.C * one.Rn, 'kN', clause)]), C: r.C }
}
/** Spacing, edge distances of J3.3 to J3.5. */
export function boltRules(ctx, b, { pitch, gauge, edges = {}, t }) {
  if (pitch) ctx.rule('pitch', ['Bước bu lông', 'Bolt pitch'], pitch, 8 / 3 * b.d, 'min', 'J3.3')
  if (gauge) ctx.rule('gauge', ['Khoảng cách ngang giữa các cột bu lông', 'Bolt gage'], gauge, 8 / 3 * b.d, 'min', 'J3.3')
  for (const [key, [label, value]] of Object.entries(edges)) { const more = SIDES.includes(key) ? slotEdge(b) : 0; ctx.rule(`edge-${key}`, label, value, minEdge(b.d) + more, 'min', more ? 'Table J3.4M, J3.5M' : 'Table J3.4M') }
  const values = Object.values(edges).map(v => v[1])
  if (t && values.length) ctx.rule('edgeMax', ['Khoảng cách mép lớn nhất', 'Largest edge distance'], Math.max(...values), Math.min(12 * t, 150), 'max', 'J3.5')
  if (t && pitch) ctx.rule('pitchMax', ['Bước bu lông lớn nhất', 'Largest pitch'], pitch, Math.min(24 * t, 305), 'max', 'J3.5')
}
