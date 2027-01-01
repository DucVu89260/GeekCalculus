/** Welds and weld groups: AISC 360 J2. Units: N, mm, MPa. */
import { limit, step } from './core.mjs'
import { instantaneousCentre } from './bolts.mjs'

export const minFillet = t => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : 8) // Table J2.4, thinner part
export const minGroove = t => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : t <= 38 ? 8 : t <= 57 ? 10 : t <= 150 ? 13 : 16) // Table J2.3
const THROAT = Math.SQRT1_2
const deg = Math.PI / 180

export function filletRules(ctx, id, name, { w, thinner, edge, length }) {
  const label = (vi, en) => [`${name[0]}: ${vi}`, `${name[1]}: ${en}`]
  ctx.rule(`${id}-min`, label('chân hàn tối thiểu', 'least fillet leg'), w, minFillet(thinner), 'min', 'Table J2.4')
  if (edge) ctx.rule(`${id}-max`, label('chân hàn tối đa dọc mép', 'largest fillet leg along an edge'), w, edge < 6 ? edge : edge - 2, 'max', 'J2.2b')
  if (length) ctx.rule(`${id}-length`, label('chiều dài hàn tối thiểu 4w', 'least length 4w'), length, 4 * w, 'min', 'J2.2b')
}
/** Length factor of end-loaded fillets, Eq. J2-1. */
export const lengthFactor = (l, w) => (l / w <= 100 ? 1 : l / w > 300 ? 180 * w / l : 1.2 - 0.002 * l / w)

/** Strength of a straight fillet weld per J2.4. theta: angle between force and weld axis, degrees. `lines` = number of equal welds. */
export function fillet({ w, L, Fexx, theta = 0, lines = 1, endLoaded = false }, label = ['Đường hàn góc', 'Fillet weld']) {
  const dir = 1 + 0.5 * Math.sin(theta * deg) ** 1.5
  const beta = endLoaded ? lengthFactor(L, w) : 1
  const Rn = 0.6 * Fexx * THROAT * w * L * lines * dir * beta
  return limit(label, Rn, 0.75, 'kN', 'J2.4', [
    ...(theta ? [step('k_{θ}', '1.0 + 0.50sin^{1.5}θ', '1 + 0.5 · sin([a] · π / 180)^{1.5}', { a: theta }, dir, '', 'Eq. J2-5')] : []),
    ...(beta < 1 ? [L / w > 300 ? step('β', '180w/l', '180 · [w] / [l]', { w, l: L }, beta, '', 'J2.2b') : step('β', '1.2 − 0.002l/w', '1.2 − 0.002 · [l] / [w]', { l: L, w }, beta, '', 'Eq. J2-1')] : []),
    step('R_{n}', `0.60F_{EXX}·0.707w·ΣL${theta ? '·k_{θ}' : ''}${beta < 1 ? '·β' : ''}`, '0.6 · [Fexx] · [c] · [w] · [n] · [L] · [k] · [b]', { Fexx, c: THROAT, w, n: lines, L, k: dir, b: beta }, Rn, 'kN', 'Eq. J2-4')])
}
/** Longitudinal and transverse fillets together, J2.4(c) (360-10), J2.4(b)(2) (360-16). */
export function filletGroup({ w, Fexx, Ll, Lt }, label = ['Nhóm đường hàn góc dọc và ngang', 'Longitudinal and transverse fillets']) {
  const unit = 0.6 * Fexx * THROAT * w
  const a = unit * Ll; const b = unit * Lt
  const Rn = Math.max(a + b, 0.85 * a + 1.5 * b)
  return limit(label, Rn, 0.75, 'kN', 'J2.4', [
    step('R_{nwl}', '0.60F_{EXX}·0.707wL_{l}', '0.6 · [Fexx] · [c] · [w] · [L]', { Fexx, c: THROAT, w, L: Ll }, a, 'kN', 'Table J2.5'),
    step('R_{nwt}', '0.60F_{EXX}·0.707wL_{t}', '0.6 · [Fexx] · [c] · [w] · [L]', { Fexx, c: THROAT, w, L: Lt }, b, 'kN', 'Table J2.5'),
    step('R_{n}', 'max(R_{nwl} + R_{nwt}; 0.85R_{nwl} + 1.5R_{nwt})', 'max([a] + [b] ; 0.85 · [a] + 1.5 · [b])', { a, b }, Rn, 'kN', 'Eq. J2-10')])
}
/** Partial penetration groove weld in tension normal to the axis, or in shear. */
export function pjp({ throat, L, Fexx, shear = false, lines = 1 }, label = ['Đường hàn đối đầu ngấu một phần', 'Partial penetration groove weld']) {
  const Rn = 0.6 * Fexx * throat * L * lines
  return limit(label, Rn, shear ? 0.75 : 0.8, 'kN', 'Table J2.5', [step('R_{n}', '0.60F_{EXX}E·ΣL', '0.6 · [Fexx] · [e] · [n] · [L]', { Fexx, e: throat, n: lines, L }, Rn, 'kN', 'Eq. J2-3')])
}
/** Rupture of the base metal along a fillet weld: shear strength of the plate against the weld force per length. `sides` welds share the plate. */
export function weldBase({ t, Fu, L }, label = ['Thép cơ bản cạnh đường hàn: phá hoại do cắt', 'Base metal at the weld: shear rupture']) {
  const Rn = 0.6 * Fu * t * L
  const unit = L === 1 ? 'N/mm' : 'kN'
  return limit(label, Rn, 0.75, unit, 'J4.2', [L === 1 ? step('r_{n}', '0.60F_{u}t', '0.6 · [Fu] · [t]', { Fu, t }, Rn, unit, 'Eq. J4-4') : step('R_{n}', '0.60F_{u}tL', '0.6 · [Fu] · [t] · [L]', { Fu, t, L }, Rn, unit, 'Eq. J4-4')])
}

/** Properties of a group of lines [x1, y1, x2, y2], thickness 1. */
export function lineGroup(segments) {
  let L = 0; let Sx = 0; let Sy = 0
  for (const [a, b, c, d] of segments) { const l = Math.hypot(c - a, d - b); L += l; Sx += l * (b + d) / 2; Sy += l * (a + c) / 2 }
  const x = Sy / L; const y = Sx / L
  let Ix = 0; let Iy = 0; let Ixy = 0
  for (const [a, b, c, d] of segments) {
    const l = Math.hypot(c - a, d - b); const mx = (a + c) / 2 - x; const my = (b + d) / 2 - y
    Ix += l * ((d - b) ** 2 / 12 + my ** 2); Iy += l * ((c - a) ** 2 / 12 + mx ** 2); Ixy += l * ((c - a) * (d - b) / 12 + mx * my)
  }
  return { L, x, y, Ix, Iy, Ixy, J: Ix + Iy }
}
/**
 * Elastic method for a weld group in the x-y plane under forces at its centroid: Px, Py in plane, Pz normal,
 * T about z, Mx and My about the centroidal axes. Returns the largest force per length, N/mm.
 */
export function elasticWeld(segments, { Px = 0, Py = 0, Pz = 0, T = 0, Mx = 0, My = 0 }) {
  const g = lineGroup(segments)
  const D = g.Ix * g.Iy - g.Ixy ** 2
  let worst = { f: -1 }
  for (const [a, b, c, d] of segments) for (const [px, py] of [[a, b], [c, d]]) {
    const x = px - g.x; const y = py - g.y
    const fx = Px / g.L - (T ? T * y / g.J : 0); const fy = Py / g.L + (T ? T * x / g.J : 0)
    let bend = 0
    if (Mx || My) bend = D > 1e-9 * (g.Ix + g.Iy) ** 2 ? ((Mx * g.Iy - My * g.Ixy) * y + (My * g.Ix - Mx * g.Ixy) * x) / D : (Mx ? Mx * y / g.Ix : 0) + (My ? My * x / g.Iy : 0)
    const fz = Pz / g.L + bend
    const f = Math.hypot(fx, fy, fz)
    if (f > worst.f) worst = { f, fx, fy, fz, x: px, y: py }
  }
  return { ...worst, group: g }
}
/** Check of the elastic method, per unit length. */
export function filletUnit({ w, Fexx }, label = ['Đường hàn góc, trên đơn vị chiều dài', 'Fillet weld, per unit length']) {
  const r = 0.6 * Fexx * THROAT * w
  return limit(label, r, 0.75, 'N/mm', 'J2.4', [step('r_{n}', '0.60F_{EXX}·0.707w', '0.6 · [Fexx] · [c] · [w]', { Fexx, c: THROAT, w }, r, 'N/mm', 'Eq. J2-4')])
}
export const elasticSteps = r => [
  step('L_{w}', '', '[v]', { v: r.group.L }, r.group.L, 'mm', ''),
  step('f_{r}', '√(f_{x}^{2} + f_{y}^{2} + f_{z}^{2})', '√([x]^{2} + [y]^{2} + [z]^{2})', { x: r.fx, y: r.fy, z: r.fz }, r.f, 'N/mm', 'AISC Manual Part 8')]

/**
 * Instantaneous centre method of J2.4(b). Returns the nominal load of the group per unit of 0.60 F_EXX · throat, mm:
 * R_n = coefficient · 0.60 F_EXX · 0.707 w. Load: force (Px, Py) and moment M about the centroid.
 */
export function weldCoefficient(segments, { Px = 0, Py = 0, M = 0 }, parts = 24) {
  const g = lineGroup(segments)
  const P = Math.hypot(Px, Py)
  if (!P) return null
  if (M < 0) { const a = weldCoefficient(segments.map(([x1, y1, x2, y2]) => [-x1, y1, -x2, y2]), { Px: -Px, Py, M: -M }, parts); return a }
  const elements = segments.flatMap(([a, b, c, d]) => Array.from({ length: parts }, (_, i) => {
    const k = (i + 0.5) / parts; const l = Math.hypot(c - a, d - b)
    return { x: a + (c - a) * k - g.x, y: b + (d - b) * k - g.y, l: l / parts, ax: (c - a) / l, ay: (d - b) / l }
  }))
  const develop = (dirs, x0, y0) => {
    // dirs: motion of each element, with its distance r from the centre
    const data = dirs.map(({ e, ux, uy, r }) => {
      const cos = Math.min(1, Math.abs(ux * e.ax + uy * e.ay)); const theta = Math.acos(cos) / deg
      return { e, ux, uy, r, theta, du: Math.min(0.17, 1.087 * (theta + 6) ** -0.65), dm: 0.209 * (theta + 2) ** -0.32 }
    })
    const rate = Math.min(...data.map(q => q.du / q.r))
    let Fx = 0; let Fy = 0; let Mo = 0
    for (const q of data) {
      const p = rate * q.r / q.dm
      const v = Math.max(0, p * (1.9 - 0.9 * p)) ** 0.3
      const f = q.e.l * (1 + 0.5 * Math.sin(q.theta * deg) ** 1.5) * v
      Fx += f * q.ux; Fy += f * q.uy; Mo += f * ((q.e.x - x0) * q.uy - (q.e.y - y0) * q.ux)
    }
    return { Fx, Fy, M: Mo, scale: g.L }
  }
  const size = Math.sqrt(g.J / g.L)
  if (Math.abs(M) < 1e-6 * P * size) { const r = develop(elements.map(e => ({ e, ux: Px / P, uy: Py / P, r: 1 })), 0, 0); return { C: r.Fx * Px / P + r.Fy * Py / P, L: g.L } }
  const resist = (x, y) => develop(elements.map(e => { const dx = e.x - x; const dy = e.y - y; const r = Math.max(1e-6, Math.hypot(dx, dy)); return { e, ux: -dy / r, uy: dx / r, r } }), x, y)
  const hit = instantaneousCentre(resist, { ux: Px / P, uy: Py / P, m: M / P, size })
  return hit && { C: hit.P, centre: hit.centre, L: g.L }
}
/** Eccentrically loaded fillet group: instantaneous centre, or elastic when chosen or when no centre is found. */
export function eccentricWeld(segments, asked, { w, Fexx }, analysis = 'ICR', label = ['Nhóm đường hàn lệch tâm', 'Eccentric weld group']) {
  const load = asked.Px || asked.Py || asked.M ? asked : { Py: -1, M: 0 } // no force: the length of a concentric one
  const P = Math.hypot(load.Px ?? 0, load.Py ?? 0)
  let r = analysis === 'ICR' ? weldCoefficient(segments, load) : null
  const icr = !!r
  if (!r) { const q = elasticWeld(segments, { Px: load.Px, Py: load.Py, T: load.M }); r = { C: P / q.f, L: q.group.L } }
  const unit = 0.6 * Fexx * THROAT * w
  return { ...limit(label, r.C * unit, 0.75, 'kN', 'J2.4', [
    step('e', 'M/P', '[M] / [P]', { M: Math.abs(load.M ?? 0), P }, Math.abs(load.M ?? 0) / P, 'mm', ''),
    step('L_{e}', icr ? ['chiều dài hiệu quả, phương pháp tâm quay tức thời', 'effective length, instantaneous centre method'] : 'P/f_{r,max}', '[C]', { C: r.C }, r.C, 'mm', icr ? 'Eq. J2-6 to J2-9' : 'AISC Manual Part 8'),
    step('R_{n}', '0.60F_{EXX}·0.707w·L_{e}', '0.6 · [Fexx] · [c] · [w] · [C]', { Fexx, c: THROAT, w, C: r.C }, r.C * unit, 'kN', 'J2.4')]), C: r.C, L: r.L }
}
/**
 * Vertical fillets of length L in the plane of a face, loaded by V at an eccentricity e normal to that face, with the
 * neutral axis at L/6 from the top: AISC Manual Part 10, double angles welded to the support. `lines` = 2.
 */
export function returnedAngleWeld({ w, L, Fexx, e, lines = 2 }, label = ['Đường hàn cánh thép góc vào gối, lệch tâm', 'Outstanding leg weld at the support, eccentric']) {
  const k = 1 / Math.sqrt(1 + 12.96 * e ** 2 / L ** 2)
  const Rn = 0.6 * Fexx * THROAT * w * lines * L * k
  return limit(label, Rn, 0.75, 'kN', 'AISC Manual Part 10', [step('k_{e}', '1/√(1 + 12.96e^{2}/L^{2})', '1 / √(1 + 12.96 · [e]^{2} / [L]^{2})', { e, L }, k, '', 'AISC Manual Part 10'),
    step('R_{n}', '0.60F_{EXX}·0.707w·ΣL·k_{e}', '0.6 · [Fexx] · [c] · [w] · [n] · [L] · [k]', { Fexx, c: THROAT, w, n: lines, L, k }, Rn, 'kN', 'J2.4')])
}
