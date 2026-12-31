/**
 * Truss or chevron bracing node: one gusset plate joins two diagonals to a continuous I-shaped chord or beam.
 * AISC 360-10 D, E, J with the chevron gusset method of AISC Design Guide 29 (Section 4.1.2, Fig. 4-5 to 4-7, Example 5.9, Appendix B and C).
 *
 * Axes of the node: x along the chord, y from the welded chord face into the gusset. The gusset is a rectangle L by h, its weld
 * to the chord runs from x = -L/2 to L/2 (Section a-a). Brace 1 leaves towards -x, brace 2 towards +x; both centrelines pass
 * through the work point (e_x, -a), a = d/2 - e_v above the weld. Brace forces are positive in tension.
 *
 * Whitmore section of a brace (DG29 Appendix C.1, Fig. C-1): at the fasteners nearest the chord, 30 degrees from the far end of the joint.
 * Each half is limited to the plate that belongs to the brace: free edges of the gusset and the bisector of the two brace axes through the
 * work point; the section is kept symmetric about the brace axis as in DG29 Example 5.10. The part beyond the chord face is not counted.
 */
import { given, limit, step } from '../engine/core.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { pretensionNote, slipCheck } from './shear.mjs'
import { beam as beam3d, bolt as bolt3d, section, weld as weld3d } from './models3d.mjs'
const { num, any, pick, show, read } = F

const DG = 'AISC Design Guide 29'
const WH = `${DG}, Appendix C.1, Fig. C-1`
const ANG = '[t] · π / 180'
const rad = a => a * Math.PI / 180
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d)
const named = (n, s) => ({ ...s, label: [`${n[0]}: ${s.label[0][0].toLowerCase()}${s.label[0].slice(1)}`, `${n[1]}: ${s.label[1][0].toLowerCase()}${s.label[1].slice(1)}`] })
const GU = ['Bản mã', 'Gusset']; const CH = ['Thanh cánh', 'Chord']

/** Force and moment of the two braces on Section a-a, about the middle of the weld. Va along the chord (+x), Na normal (+ pulls the gusset off the chord). */
export function interfaceForces({ P1, P2, theta1, theta2, a, ex }) {
  const [c1, s1, c2, s2] = [Math.cos(rad(theta1)), Math.sin(rad(theta1)), Math.cos(rad(theta2)), Math.sin(rad(theta2))]
  const Va = P2 * c2 - P1 * c1; const Na = P1 * s1 + P2 * s2
  return { Va, Na, Ma: Na * ex + Va * a }
}
/**
 * Forces on the vertical Section b-b through the middle of the gusset, from the equilibrium of the part that holds brace 1.
 * The chord reaction on that half is half of Va and Na and the plastic block 2Ma/L of the moment (DG29 Fig. 4-5 and 4-7).
 * Nb is positive in tension, Mb is taken about mid-height of the section.
 */
export function sectionForces({ P1, theta1, a, ex, L, h, Va, Na, Ma }) {
  const c = Math.cos(rad(theta1)); const s = Math.sin(rad(theta1))
  return { Nb: P1 * c + Va / 2, Vb: -P1 * s + Na / 2 - 2 * Ma / L, Mb: P1 * ((a + h / 2) * c - ex * s) - Na * L / 8 + Ma / 2 + Va * h / 4 }
}
/** Weld demand of DG29 Example 5.9 and Appendix B: the larger of the peak resultant and 1.25 times the average resultant. */
export function weldDemand({ V, N, M, L }) {
  const Nmax = Math.abs(N) + 4 * Math.abs(M) / L; const Nmin = Math.abs(Math.abs(N) - 4 * Math.abs(M) / L)
  const peak = Math.hypot(V, Nmax); const avg = (peak + Math.hypot(V, Nmin)) / 2
  return { Nmax, Nmin, peak, avg, R: Math.max(peak, 1.25 * avg), theta: Math.atan2(Nmax, Math.abs(V)) * 180 / Math.PI }
}
/** Free edge buckling of a gusset, DG29 Appendix C.4 (Eq. C-6, C-7; F_y in ksi there, hence F_y/6.895). a = free edge length, b = depth of the section. */
export function freeEdge({ a, b, t, Fy }, label = ['Mất ổn định mép tự do', 'Free edge buckling']) {
  const lam = b / t * Math.sqrt(Fy / 6.895) / (5 * Math.sqrt(475 + 1120 / (a / b) ** 2))
  const Q = lam <= 0.7 ? 1 : lam <= 1.41 ? 1.34 - 0.486 * lam : 1.3 / lam ** 2
  return limit(label, Q * Fy * b * t, 0.9, 'kN', `${DG}, Eq. C-6`, [
    step('λ', '(b/t)√(F_{y}/6.895) / [5√(475 + 1120/(a/b)^{2})]', '[b] / [t] · √([Fy] / 6.895) / (5 · √(475 + 1120 / ([a] / [b])^{2}))', { a, b, t, Fy }, lam, '', `${DG}, Eq. C-7`),
    lam <= 0.7 ? given('Q', 1, '', `${DG}, Eq. C-6`, 'λ ≤ 0.7') : lam <= 1.41 ? step('Q', '1.34 − 0.486λ', '1.34 − 0.486 · [l]', { l: lam }, Q, '', `${DG}, Eq. C-6`) : step('Q', '1.30/λ^{2}', '1.3 / [l]^{2}', { l: lam }, Q, '', `${DG}, Eq. C-6`),
    step('R_{n}', 'QF_{y}bt', '[Q] · [Fy] · [b] · [t]', { Q, Fy, b, t }, Q * Fy * b * t, 'kN', `${DG}, Eq. C-6`)])
}

/** Positions on the gusset. Every length that the checks and the figures need comes from here. */
export function layout(i) {
  const L = fin(i.gusset?.L); const h = fin(i.gusset?.h); const a = fin(i.chord?.d) / 2 - fin(i.ev); const ex = fin(i.ex)
  /** Distance from a point inside the plate to its boundary along a direction. */
  const exit = ([x, y], [dx, dy]) => Math.max(0, Math.min(dx > 1e-12 ? (L / 2 - x) / dx : dx < -1e-12 ? (-L / 2 - x) / dx : Infinity, dy > 1e-12 ? (h - y) / dy : dy < -1e-12 ? -y / dy : Infinity))
  const angle = n => fin(i[`b${n}`]?.theta, 45); const gamma = (180 - angle(1) - angle(2)) / 2 // half the angle between the brace axes
  const braces = [1, 2].map(n => {
    const m = i[`b${n}`] ?? {}; const theta = angle(n); const th = rad(theta); const side = n === 1 ? -1 : 1
    const u = [side * Math.cos(th), Math.sin(th)]; const v = [-u[1], u[0]]; const x0 = ex + side * a * Math.cos(th) / Math.max(Math.sin(th), 1e-9)
    const at = (s, o = 0) => [x0 + u[0] * s + v[0] * o, u[1] * s + v[1] * o]
    const c = fin(m.c); const width = fin(m.width); const bolted = m.attach !== 'WELD'
    const rows = Math.max(1, Math.round(fin(m.rows, 1))); const columns = Math.max(1, Math.round(fin(m.columns, 1))); const pitch = fin(m.pitch); const gauge = fin(m.gauge); const edge = fin(m.edge); const l = fin(m.l)
    const length = bolted ? (rows - 1) * pitch : l; const near = bolted ? c + edge : c; const far = near + length
    const offsets = bolted ? Array.from({ length: columns }, (_, k) => (k - (columns - 1) / 2) * gauge) : [-width / 2, width / 2]
    const bolts = bolted ? offsets.flatMap(o => Array.from({ length: rows }, (_, r) => at(near + r * pitch, o))) : []
    const welds = bolted ? [] : offsets.map(o => [at(near, o), at(far, o)])
    const points = bolted ? bolts : welds.flat()
    // Gusset beyond the last fastener, along the force: the line of fasteners with the least distance governs.
    const last = offsets.map(o => { const [x, y] = at(far, o); return { o, x, y, leg: exit([x, y], u) } }).reduce((p, k) => (k.leg < p.leg - 1e-9 ? k : p)); const leg = last.leg
    const centre = at(near); const start = bolted ? (columns - 1) * gauge : width
    // Whitmore section through `centre`, across the axis. Outwards it runs to the chord face (ac) or the gusset end, inwards to the top edge,
    // the far gusset end or the bisector between the braces. `free` = least distance to an edge that ends the plate of this brace.
    const [xw, yw] = centre; const sin = Math.sin(th); const cos = Math.cos(th); const flat = cos < 1e-9
    const ac = flat ? Infinity : yw / cos; const bis = Math.max(0, (a / sin + near) * Math.tan(rad(gamma)))
    const free = Math.min((L / 2 - side * xw) / sin, flat ? Infinity : (h - yw) / cos, (L / 2 + side * xw) / sin, bis)
    const w = start + 2 * length * Math.tan(Math.PI / 6); const half = Math.max(0, Math.min(w / 2, free)); const outer = Math.max(0, Math.min(half, ac)); const lw = outer + half
    const dOut = [side * sin, -cos]; const whitmore = [[xw + dOut[0] * outer, yw + dOut[1] * outer], [xw - dOut[0] * half, yw - dOut[1] * half]]
    return { n, key: `b${n}`, m, theta, th, side, u, v, x0, at, c, width, bolted, rows, columns, pitch, gauge, edge, l, length, near, far, offsets, bolts, welds, points, leg, last, centre, start, xw, yw, flat, ac, bis, free, w, half, outer, lw, whitmore, out: far + exit(at(far), u), corners: [at(c, -width / 2), at(c, width / 2)] }
  })
  return { L, h, a, ex, gamma, braces, split: braces[0].points.every(p => p[0] < -1e-6) && braces[1].points.every(p => p[0] > 1e-6) }
}
/** True when two convex outlines overlap (separating axis test). */
function overlap(A, C) {
  for (const ring of [A, C]) for (let k = 0; k < ring.length; k++) {
    const [x1, y1] = ring[k]; const [x2, y2] = ring[(k + 1) % ring.length]; const n = [y2 - y1, x1 - x2]
    const span = r => { const d = r.map(p => p[0] * n[0] + p[1] * n[1]); return [Math.min(...d), Math.max(...d)] }
    const [a0, a1] = span(A); const [c0, c1] = span(C); if (a1 <= c0 + 1e-6 || c1 <= a0 + 1e-6) return false
  }
  return true
}
const body = q => [q.at(q.c, -q.width / 2), q.at(q.c, q.width / 2), q.at(q.out, q.width / 2), q.at(q.out, -q.width / 2)]
function geometryErrors(i) {
  const g = layout(i); const out = new Set(); const anyBolt = g.braces.some(q => q.bolted); const dMin = anyBolt ? B.minEdge(i.bolt.d) : 0
  for (const q of g.braces) {
    if (Math.abs(q.x0) >= g.L / 2) out.add('gusset.L')
    if (q.corners.some(p => p[1] < -1e-6)) out.add(`${q.key}.c`)
    const margin = q.bolted ? dMin : 0
    for (const [x, y] of q.points) { if (Math.abs(x) > g.L / 2 - margin + 1e-6) out.add('gusset.L'); if (y > g.h - margin + 1e-6) out.add('gusset.h'); if (y < margin - 1e-6) out.add(`${q.key}.c`) }
    if (q.bolted && q.m.Ag <= q.columns * (B.bolt({ ...i.bolt, hole: 'STD' }).dh + 2) * q.m.t) out.add(`${q.key}.Ag`)
    if (q.bolted && q.columns > 1 && (q.columns - 1) * q.gauge >= q.width) out.add(`${q.key}.gauge`)
  }
  if (fin(i.chord?.end) < g.L / 2 - 1e-6) out.add('chord.end') // the gusset would project beyond the end of the chord
  if (!out.size && overlap(body(g.braces[0]), body(g.braces[1]))) { out.add('b1.c'); out.add('b2.c') }
  return [...out]
}

const braceFields = (n, v = {}) => {
  const g = `b${n}`; const bolted = f => read(f, `${g}.attach`) === 'BOLT'; const welded = f => read(f, `${g}.attach`) === 'WELD'
  return { title: [`Thanh giằng ${n}`, `Brace ${n}`], fields: [
    num(`${g}.theta`, `Góc giữa giằng ${n} và thanh cánh θ_{${n}} (độ)`, `Angle between brace ${n} and the chord θ_{${n}} (degrees)`, v.theta ?? 45, { min: 20, max: 90 }),
    num(`${g}.Ag`, 'Diện tích giằng A_{g} (mm²)', 'Brace area A_{g} (mm²)', v.Ag ?? 3100), num(`${g}.t`, 'Tổng chiều dày phần được liên kết', 'Total thickness of the connected parts', v.t ?? 16),
    num(`${g}.x`, 'Khoảng cách x̄ từ mặt liên kết đến trọng tâm', 'Distance x̄ from the connection plane to the centroid', v.x ?? 27.5), num(`${g}.width`, 'Bề rộng giằng tại liên kết', 'Brace width at the connection', v.width ?? 100), ...F.steelFields(g),
    num(`${g}.c`, 'Từ mặt thanh cánh đến đầu giằng, đo dọc trục giằng', 'Chord face to the brace end, along the brace axis', v.c ?? 90),
    pick(`${g}.attach`, 'Kiểu liên kết vào bản mã', 'Connection to the gusset', v.attach ?? 'BOLT', [['BOLT', 'Bu lông', 'Bolted'], ['WELD', 'Hàn góc dọc hai mép', 'Longitudinal fillets on both edges']]),
    num(`${g}.rows`, 'Số bu lông dọc lực mỗi hàng', 'Bolts along the force per line', v.rows ?? 4, { integer: true, min: 2, max: 12, show: bolted }), num(`${g}.columns`, 'Số hàng song song lực', 'Bolt lines along the force', 1, { integer: true, min: 1, max: 4, show: bolted }),
    num(`${g}.pitch`, 'Bước s', 'Pitch s', 70, { show: bolted }), num(`${g}.gauge`, 'Khoảng cách giữa các hàng g', 'Gage between lines g', 60, { show: f => bolted(f) && read(f, `${g}.columns`) > 1 }), num(`${g}.edge`, 'Khoảng cách từ bu lông đến đầu giằng', 'Bolt to the brace end', 40, { show: bolted }),
    num(`${g}.planes`, 'Số mặt cắt', 'Shear planes', 2, { integer: true, min: 1, max: 2, show: bolted }),
    num(`${g}.l`, 'Chiều dài mỗi đường hàn', 'Length of each fillet', 200, { show: welded }), num(`${g}.faces`, 'Số mặt bản mã được hàn', 'Gusset faces welded', 2, { integer: true, min: 1, max: 2, show: welded }), F.weldField(`${g}.w`, 'Chân hàn', 'Fillet leg', 6, { show: welded })] }
}
const anyBolted = f => read(f, 'b1.attach') === 'BOLT' || read(f, 'b2.attach') === 'BOLT'

/** Limit states of one brace and of the gusset behind it. `force` is positive in tension. */
function brace(ctx, i, q, force) {
  const { m, key: k, n } = q; const g = i.gusset; const N = Math.abs(force); const T = Math.max(0, force)
  const BR = [`Thanh giằng ${n}`, `Brace ${n}`]; const GB = [`Bản mã tại giằng ${n}`, `Gusset at brace ${n}`]
  const sub = { ...ctx, rule: (id, label, ...rest) => ctx.rule(`${k}-${id}`, [`${BR[0]}: ${label[0][0].toLowerCase()}${label[0].slice(1)}`, `${BR[1]}: ${label[1][0].toLowerCase()}${label[1].slice(1)}`], ...rest) }
  ctx.check(`${k}Yield`, 'brace', named(BR, P.tensionYield({ Ag: m.Ag, Fy: m.Fy }, ['Chảy dẻo tiết diện nguyên', 'Yielding of the gross section'])), T)
  const lag = L => { const U = Math.max(0, 1 - m.x / L); return [U, step('U', '1 − x̄/l', 'max(0 ; 1 − [x] / [l])', { x: m.x, l: L }, U, '', 'Table D3.1')] }
  const lay = { L: fin(g.L), h: fin(g.h), a: fin(i.chord.d) / 2 - fin(i.ev), ex: fin(i.ex) }; const t = q.theta; const pm = q.side < 0 ? '−' : '+'; const mp = q.side < 0 ? '+' : '−'
  const l1 = q.bolted ? step('l_{1}', ['c + e, từ mặt thanh cánh đến tiết diện Whitmore, dọc trục giằng', 'c + e, chord face to the Whitmore section, along the brace axis'], '[c] + [e]', { c: q.c, e: q.edge }, q.near, 'mm', WH)
    : given('l_{1}', q.near, 'mm', WH, ['c, từ mặt thanh cánh đến đầu giằng (tiết diện Whitmore), dọc trục giằng', 'c, chord face to the brace end (Whitmore section), along the brace axis'])
  const free = P.whitmore({ start: q.start, length: q.length }); const lw = q.lw
  // Where the Whitmore section ends: every distance is printed from the coordinates of its middle (x_w, y_w).
  const ends = [[`(L/2 ${mp} x_{w})/sinθ`, `([L] / 2 ${mp} [x]) / sin(${ANG})`], ...(q.flat ? [] : [['(h − y_{w})/cosθ', `([h] − [y]) / cos(${ANG})`]]), [`(L/2 ${pm} x_{w})/sinθ`, `([L] / 2 ${pm} [x]) / sin(${ANG})`], ['(a/sinθ + l_{1})tan[(180° − θ_{1} − θ_{2})/2]', `max(0 ; ([a] / sin(${ANG}) + [l]) · tan((180 − [p] − [q]) / 2 · π / 180))`]]
  const wide = [l1, { ...free.step, clause: WH },
    step('x_{w}', `e_{x} ${pm} (a/tanθ + l_{1}cosθ)`, `[x] ${pm} ([a] / tan(${ANG}) + [l] · cos(${ANG}))`, { x: lay.ex, a: lay.a, l: q.near, t }, q.xw, 'mm', ''),
    step('y_{w}', 'l_{1}sinθ', `[l] · sin(${ANG})`, { l: q.near, t }, q.yw, 'mm', ''),
    ...(q.flat ? [] : [step('a_{c}', ['y_{w}/cosθ, từ trục giằng đến mặt thanh cánh, dọc tiết diện', 'y_{w}/cosθ, brace axis to the chord face, along the section'], `[y] / cos(${ANG})`, { y: q.yw, t }, q.ac, 'mm', '')]),
    step('a_{f}', [`min(${ends.map(e => e[0]).join('; ')}), đến mép tự do của bản mã và đến đường phân giác giữa hai giằng`, `min(${ends.map(e => e[0]).join('; ')}), to the free edges of the gusset and to the bisector between the braces`], `min(${ends.map(e => e[1]).join(' ; ')})`, { L: lay.L, h: lay.h, x: q.xw, y: q.yw, a: lay.a, l: q.near, t, p: i.b1.theta, q: i.b2.theta }, q.free, 'mm', `${DG}, Example 5.10`),
    q.flat ? step('l_{w,eff}', '2min(l_{w}/2; a_{f})', '2 · max(0 ; min([w] / 2 ; [f]))', { w: free.w, f: q.free }, lw, 'mm', `${DG}, Example 5.10`)
      : step('l_{w,eff}', 'min(l_{w}/2; a_{f}; a_{c}) + min(l_{w}/2; a_{f})', 'max(0 ; min([w] / 2 ; [f] ; [c])) + max(0 ; min([w] / 2 ; [f]))', { w: free.w, f: q.free, c: q.ac }, lw, 'mm', `${DG}, Example 5.10`)]
  if (q.bolted) {
    const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); pretensionNote(ctx, i.bolt); const L = q.length; const dn = B.deducted(b); const long = L > 965 ? 0.833 : 1
    // Gusset beyond the last bolt of the governing line, from the coordinates of that bolt.
    const off = q.columns > 1; const o = Math.abs(q.last.o); const po = q.last.o < 0 ? '+' : '−'; const qo = q.side * q.last.o < 0 ? '−' : '+'
    const leg = [
      step('s_{n}', ['c + e + (n − 1)s, từ mặt thanh cánh đến bu lông cuối, dọc trục giằng', 'c + e + (n − 1)s, chord face to the last bolt, along the brace axis'], '[c] + [e] + ([n] − 1) · [s]', { c: q.c, e: q.edge, n: q.rows, s: q.pitch }, q.far, 'mm', ''),
      ...(off ? [step('g_{o}', ['(n_{c} − 1)g/2, từ trục giằng đến hàng bu lông ngoài cùng', '(n_{c} − 1)g/2, brace axis to the outer bolt line'], '([n] − 1) · [g] / 2', { n: q.columns, g: q.gauge }, o, 'mm', '')] : []),
      step('x_{b}', `e_{x} ${pm} (a/tanθ + s_{n}cosθ)${off ? ` ${po} g_{o}sinθ` : ''}`, `[x] ${pm} ([a] / tan(${ANG}) + [s] · cos(${ANG}))${off ? ` ${po} [o] · sin(${ANG})` : ''}`, { x: lay.ex, a: lay.a, s: q.far, t, ...(off ? { o } : {}) }, q.last.x, 'mm', ''),
      step('y_{b}', `s_{n}sinθ${off ? ` ${qo} g_{o}cosθ` : ''}`, `[s] · sin(${ANG})${off ? ` ${qo} [o] · cos(${ANG})` : ''}`, { s: q.far, t, ...(off ? { o } : {}) }, q.last.y, 'mm', ''),
      q.flat ? step('l_{e,g}', ['(h − y_{b})/sinθ, từ bu lông cuối đến mép bản mã, dọc lực', '(h − y_{b})/sinθ, last bolt to the gusset edge, along the force'], `max(0 ; ([h] − [y]) / sin(${ANG}))`, { h: lay.h, y: q.last.y, t }, q.leg, 'mm', '')
        : step('l_{e,g}', [`min((L/2 ${mp} x_{b})/cosθ; (h − y_{b})/sinθ), từ bu lông cuối đến mép bản mã, dọc lực`, `min((L/2 ${mp} x_{b})/cosθ; (h − y_{b})/sinθ), last bolt to the gusset edge, along the force`], `max(0 ; min(([L] / 2 ${mp} [x]) / cos(${ANG}) ; ([h] − [y]) / sin(${ANG})))`, { L: lay.L, h: lay.h, x: q.last.x, y: q.last.y, t }, q.leg, 'mm', '')]
    ctx.check(`${k}Bolts`, 'bolts', named(BR, B.boltLine(ctx, b, { rows: q.rows, columns: q.columns, pitch: q.pitch, planes: m.planes, lengthFactor: long, plies: [{ t: g.t, Fu: g.Fu, edge: q.leg }, { t: m.t, Fu: m.Fu, edge: q.edge }] })), N, leg)
    if (b.type === 'SLIP') { const before = ctx.checks.length; slipCheck(ctx, b, `${k}Slip`, 'bolts', N, q.rows * q.columns, m.planes); for (const c of ctx.checks.slice(before)) c.label = [`${BR[0]}: ${c.label[0][0].toLowerCase()}${c.label[0].slice(1)}`, `${BR[1]}: ${c.label[1][0].toLowerCase()}${c.label[1].slice(1)}`] }
    const [U, s] = lag(L); const An = m.Ag - q.columns * dn * m.t
    ctx.check(`${k}Net`, 'brace', named(BR, P.tensionRupture({ An, U, Fu: m.Fu }, ['Phá hoại tiết diện thực', 'Net section rupture'])), T, [step('A_{n}', 'A_{g} − n(d_{h} + 2)t', '[A] − [n] · [d] · [t]', { A: m.Ag, n: q.columns, d: dn, t: m.t }, An, 'mm²', 'B4.3b'), s])
    const block = (t, Fy, Fu, lv, extra) => { const lines = q.columns > 1 ? 2 : 1; return P.blockShear({ Agv: lines * lv * t, Anv: lines * (lv - (q.rows - 0.5) * dn) * t, Ant: q.columns > 1 ? (q.columns - 1) * (q.gauge - dn) * t : extra * t, Fy, Fu }) }
    ctx.check(`${k}Block`, 'brace', named(BR, block(m.t, m.Fy, m.Fu, L + q.edge, q.width / 2 - dn / 2)), T)
    if (q.columns > 1) ctx.check(`${k}GussetBlock`, 'gusset', named(GB, block(g.t, g.Fy, g.Fu, L + q.leg, 0)), T, leg)
    else ctx.note('Bản mã với một hàng bu lông: phá hoại khối được thay bằng kiểm tra xé rách từng bu lông và tiết diện Whitmore.', 'Gusset with one bolt line: block shear is represented by tearout of each bolt and the Whitmore section.')
    const Agn = (lw - q.columns * dn) * g.t
    ctx.check(`${k}GussetNet`, 'gusset', named(GB, P.tensionRupture({ An: Agn, Fu: g.Fu }, ['Phá hoại tiết diện thực Whitmore', 'Rupture of the net Whitmore section'])), T, [...wide, step('A_{n}', '(l_{w,eff} − n(d_{h} + 2))t_{g}', '([w] − [n] · [d]) · [t]', { w: lw, n: q.columns, d: dn, t: g.t }, Agn, 'mm²', 'B4.3b')])
    // m.t is the total thickness of the connected parts: with two shear planes each ply of the brace is t/2 (J3.5 refers to the thinner part).
    const ply = m.t / (m.planes === 2 ? 2 : 1); const side = (q.width - (q.columns - 1) * q.gauge) / 2
    B.boltRules(sub, b, { pitch: q.pitch, gauge: q.columns > 1 ? q.gauge : null, t: Math.min(g.t, ply), edges: { v: [['Khoảng cách từ bu lông đến đầu giằng', 'Bolt to the brace end'], q.edge], h: [['Khoảng cách từ hàng bu lông đến mép bên của giằng, (b − (n_{c} − 1)g)/2', 'Bolt line to the side edge of the brace, (b − (n_{c} − 1)g)/2'], side] } })
    if (m.planes === 2) ctx.note('Thanh giằng có hai mặt cắt được xem là hai nhánh bằng nhau, mỗi nhánh dày t/2: bước và khoảng cách mép lớn nhất (J3.5) lấy theo phần mỏng hơn giữa bản mã và một nhánh. Hàng bu lông được xem là đặt đối xứng trên bề rộng giằng.', 'A brace with two shear planes is taken as two equal plies of thickness t/2: the largest pitch and edge distance (J3.5) follow the thinner of the gusset and one ply. The bolt lines are taken as centred on the brace width.')
  } else {
    ctx.check(`${k}Weld`, 'welds', named(BR, W.fillet({ w: m.w, L: m.l, Fexx: i.weld.Fexx, lines: 2 * m.faces, endLoaded: true }, ['Hàn vào bản mã', 'Fillets to the gusset'])), N)
    const [U, s] = lag(m.l); ctx.check(`${k}Net`, 'brace', named(BR, P.tensionRupture({ An: m.Ag, U, Fu: m.Fu }, ['Phá hoại do trễ cắt', 'Shear lag rupture'])), T, [s])
    ctx.check(`${k}GussetBlock`, 'gusset', named(GB, P.blockShear({ Agv: 2 * m.l * g.t, Anv: 2 * m.l * g.t, Ant: m.width * g.t, Fy: g.Fy, Fu: g.Fu })), T)
    ctx.check(`${k}Base`, 'brace', named(BR, P.shearRupture({ Anv: 2 * m.l * m.t, Fu: m.Fu }, ['Phá hoại do cắt cạnh đường hàn', 'Shear rupture at the welds'])), N)
    ctx.check(`${k}GussetBase`, 'gusset', named(GB, P.shearRupture({ Anv: 2 * m.l * g.t, Fu: g.Fu }, ['Phá hoại do cắt cạnh đường hàn', 'Shear rupture at the welds'])), N)
    W.filletRules(ctx, `${k}Weld`, [`Hàn giằng ${n}`, `Brace ${n} weld`], { w: m.w, thinner: Math.min(g.t, m.t / (m.faces === 2 ? 2 : 1)), length: m.l })
    sub.rule('weldLength', ['Chiều dài hàn ≥ bề rộng giằng', 'Weld length ≥ brace width'], m.l, m.width, 'min', 'J2.2b')
  }
  ctx.check(`${k}Whitmore`, 'gusset', named(GB, P.tensionYield({ Ag: lw * g.t, Fy: g.Fy }, ['Chảy dẻo trên tiết diện Whitmore', 'Yielding on the Whitmore section'])), N, wide)
  if (force < 0) ctx.check(`${k}Buckling`, 'gusset', named(GB, P.compression({ t: g.t, width: lw, L: q.near, K: g.K, Fy: g.Fy }, ['Mất ổn định trên tiết diện Whitmore', 'Buckling on the Whitmore section'])), N,
    [...wide, given('K', g.K, '', `${DG}, Table C-1`)])
}

/** Section a-a (gusset to chord), Section b-b (between the braces) and the chord web. */
function node(ctx, i, lay, load) {
  const { L, h, a, ex } = lay; const g = i.gusset; const [q1, q2] = lay.braces; const t1 = q1.m.theta; const t2 = q2.m.theta; const { P1, P2 } = load
  const { Va, Na, Ma } = interfaceForces({ P1, P2, theta1: t1, theta2: t2, a, ex }); const V = Math.abs(Va)
  const forces = [
    step('a', 'd/2 − e_{v}', '[d] / 2 − [e]', { d: i.chord.d, e: i.ev }, a, 'mm', `${DG}, Fig. 4-5`),
    step('V_{a}', 'P_{2}cosθ_{2} − P_{1}cosθ_{1}', '[q] · cos([s] · π / 180) − [p] · cos([t] · π / 180)', { p: P1, q: P2, t: t1, s: t2 }, Va, 'kN', `${DG}, Fig. 4-6`),
    step('N_{a}', 'P_{1}sinθ_{1} + P_{2}sinθ_{2}', '[p] · sin([t] · π / 180) + [q] · sin([s] · π / 180)', { p: P1, q: P2, t: t1, s: t2 }, Na, 'kN', `${DG}, Fig. 4-6`),
    step('M_{a}', 'N_{a}e_{x} + V_{a}a', '[N] · [x] + [V] · [a]', { N: Na, x: ex, V: Va, a }, Ma, 'kN·m', `${DG}, Fig. 4-6`)]
  const Q = P.equivalentNormal({ N: Na, M: Ma, L }); const Ne = Q.value; const lead = [...forces, Q]
  ctx.check('aShear', 'gusset', { ...P.shearYield({ Agv: L * g.t, Fy: g.Fy }), label: ['Bản mã tại thanh cánh: chảy dẻo do cắt', 'Gusset at the chord: shear yielding'] }, V, forces)
  ctx.check('aNormal', 'gusset', { ...P.tensionYield({ Ag: L * g.t, Fy: g.Fy }), label: ['Bản mã tại thanh cánh: chảy dẻo do lực pháp tuyến và mô men', 'Gusset at the chord: yielding from normal force and moment'] }, Ne, lead)
  // Plastic interaction of Neal as printed in DG29 Example 5.1, on the rectangular section L by t.
  const Mn = g.Fy * g.t * L ** 2 / 4; const Nn = g.Fy * g.t * L; const Vn = 0.6 * g.Fy * g.t * L; const Mc = ctx.available(Mn, 0.9); const Nc = ctx.available(Nn, 0.9); const Vc = ctx.available(Vn, 1)
  const u = Math.abs(Ma) / Mc + (Math.abs(Na) / Nc) ** 2 + (V / Vc) ** 4; const ex51 = `${DG}, Example 5.1`
  ctx.interaction('aCombined', 'gusset', ['Bản mã tại thanh cánh: tương tác M, N, V', 'Gusset at the chord: interaction of M, N and V'], u, [...forces,
    step('M_{n}', 'F_{y}t_{g}L^{2}/4', '[Fy] · [t] · [L]^{2} / 4', { Fy: g.Fy, t: g.t, L }, Mn, 'kN·m', ex51), ctx.design(Mn, 0.9, 'kN·m', ex51, 'M_{n}'),
    step('N_{n}', 'F_{y}t_{g}L', '[Fy] · [t] · [L]', { Fy: g.Fy, t: g.t, L }, Nn, 'kN', 'Eq. J4-1'), ctx.design(Nn, 0.9, 'kN', 'J4.1', 'N_{n}'),
    step('V_{n}', '0.60F_{y}t_{g}L', '0.6 · [Fy] · [t] · [L]', { Fy: g.Fy, t: g.t, L }, Vn, 'kN', 'Eq. J4-3'), ctx.design(Vn, 1, 'kN', 'J4.2', 'V_{n}'),
    step(['Tỉ số', 'Ratio'], '|M_{a}|/M_{c} + (N_{a}/N_{c})^{2} + (V_{a}/V_{c})^{4}', '√([M]^{2}) / [a] + ([N] / [b])^{2} + ([V] / [c])^{4}', { M: Ma, a: Mc, N: Na, b: Nc, V: Va, c: Vc }, u, '', ex51)], ex51)
  // Weld: larger of the peak resultant and 1.25 times the average resultant.
  const d = weldDemand({ V, N: Na, M: Ma, L }); const ex59 = `${DG}, Example 5.9`
  const weld = W.fillet({ w: i.weld.w, L, Fexx: i.weld.Fexx, theta: d.theta, lines: 2 }, ['Hàn bản mã vào thanh cánh, hai phía', 'Gusset to chord fillets, both sides'])
  const resultants = [
    step('N_{max}', '|N_{a}| + 4|M_{a}|/L', '√([N]^{2}) + 4 · √([M]^{2}) / [L]', { N: Na, M: Ma, L }, d.Nmax, 'kN', `${DG}, Eq. B-1`), step('N_{min}', '||N_{a}| − 4|M_{a}|/L|', '√((√([N]^{2}) − 4 · √([M]^{2}) / [L])^{2})', { N: Na, M: Ma, L }, d.Nmin, 'kN', ex59),
    step('R_{peak}', '√(V_{a}^{2} + N_{max}^{2})', '√([V]^{2} + [N]^{2})', { V, N: d.Nmax }, d.peak, 'kN', `${DG}, Eq. B-2`)]
  ctx.check('aWeld', 'welds', weld, d.R, [...forces, ...resultants,
    step('R_{avg}', '[√(V_{a}^{2} + N_{max}^{2}) + √(V_{a}^{2} + N_{min}^{2})]/2', '(√([V]^{2} + [a]^{2}) + √([V]^{2} + [b]^{2})) / 2', { V, a: d.Nmax, b: d.Nmin }, d.avg, 'kN', ex59),
    step('R', 'max(R_{peak}; 1.25R_{avg})', 'max([p] ; 1.25 · [a])', { p: d.peak, a: d.avg }, d.R, 'kN', ex59), ...(d.peak > 0 ? [step('sin θ', 'N_{max}/R_{peak}', '[N] / [R]', { N: d.Nmax, R: d.peak }, d.Nmax / d.peak, '', ex59)] : []), given('θ', d.theta, '°', ex59, 'asin(N_{max}/R_{peak})·180/π')])
  ctx.check('aBase', 'gusset', W.weldBase({ t: g.t, Fu: g.Fu, L }, ['Bản mã cạnh đường hàn vào thanh cánh: phá hoại', 'Gusset at the chord weld: rupture']), d.peak, [...forces, ...resultants])
  W.filletRules(ctx, 'aWeld', ['Hàn vào thanh cánh', 'Weld at the chord'], { w: i.weld.w, thinner: Math.min(g.t, i.chord.tf) })
  // Chord web under the normal force of the interface, bearing length L.
  // The distance of J10.2 and J10.3 from the member end is taken to the nearest edge of the bearing length, not to its middle.
  const end = i.chord.end - L / 2; const Cmp = Math.max(0, 4 * Math.abs(Ma) / L - Na)
  const xe = step('x_{e}', ['l_{end} − L/2, từ đầu thanh cánh đến mép gần nhất của bản mã', 'l_{end} − L/2, chord end to the nearest edge of the gusset'], '[e] − [L] / 2', { e: i.chord.end, L }, end, 'mm', 'J10.2, J10.3')
  ctx.check('chordYielding', 'support', named(CH, P.webYielding(i.chord, { lb: L, end })), Ne, [...lead, xe])
  if (end <= i.chord.d) ctx.note('Mép bản mã cách đầu thanh cánh không quá d: bụng chảy dẻo cục bộ dùng công thức đầu cấu kiện (Eq. J10-3) và, khi khoảng cách nhỏ hơn d/2, bụng bẹp cục bộ dùng Eq. J10-5a hoặc J10-5b; khoảng cách được đo đến mép gần nhất của bản mã (thiên về an toàn).', 'The gusset edge is within d of the chord end: web local yielding uses the member end equation (Eq. J10-3) and, when the distance is less than d/2, web local crippling uses Eq. J10-5a or J10-5b; the distance is measured to the nearest edge of the gusset (conservative).')
  ctx.check('chordCrippling', 'support', named(CH, P.webCrippling(i.chord, { lb: L, end })), Cmp, [...forces, xe, step('N_{c}', 'max(0; 4|M_{a}|/L − N_{a})', 'max(0 ; 4 · √([M]^{2}) / [L] − [N])', { M: Ma, L, N: Na }, Cmp, 'kN', `${DG}, Eq. B-1`)])
  // Section b-b.
  const BB = ['Bản mã giữa hai giằng (mặt cắt b-b)', 'Gusset between the braces (Section b-b)']
  if (!lay.split) ctx.review('bShear', 'gusset', BB, ['Liên kết của một thanh giằng vượt qua giữa bản mã nên mặt cắt b-b ở giữa không tách được hai giằng. Kiểm tra riêng mặt cắt đứng giữa hai giằng theo AISC Design Guide 29, Fig. 4-7.', 'The connection of a brace crosses the middle of the gusset, so Section b-b at the middle does not separate the braces. Check the vertical section between the braces separately by AISC Design Guide 29, Fig. 4-7.'])
  else {
    const s = sectionForces({ P1, theta1: t1, a, ex, L, h, Va, Na, Ma }); const f47 = `${DG}, Fig. 4-7`
    const cut = [...forces,
      step("N'", 'P_{1}cosθ_{1} + V_{a}/2', '[p] · cos([t] · π / 180) + [V] / 2', { p: P1, t: t1, V: Va }, s.Nb, 'kN', f47),
      step("V'", '−P_{1}sinθ_{1} + N_{a}/2 − 2M_{a}/L', '−[p] · sin([t] · π / 180) + [N] / 2 − 2 · [M] / [L]', { p: P1, t: t1, N: Na, M: Ma, L }, s.Vb, 'kN', f47),
      step("M'", 'P_{1}[(a + h/2)cosθ_{1} − e_{x}sinθ_{1}] − N_{a}L/8 + M_{a}/2 + V_{a}h/4', '[p] · (([a] + [h] / 2) · cos([t] · π / 180) − [x] · sin([t] · π / 180)) − [N] · [L] / 8 + [M] / 2 + [V] · [h] / 4', { p: P1, a, h, t: t1, x: ex, N: Na, L, M: Ma, V: Va }, s.Mb, 'kN·m', f47)]
    const eq = P.equivalentNormal({ N: s.Nb, M: s.Mb, L: h }); const Cb = Math.max(0, 4 * Math.abs(s.Mb) / h - s.Nb)
    ctx.check('bShear', 'gusset', named(BB, P.shearYield({ Agv: h * g.t, Fy: g.Fy })), Math.abs(s.Vb), cut)
    ctx.check('bNormal', 'gusset', named(BB, P.tensionYield({ Ag: h * g.t, Fy: g.Fy }, ['Chảy dẻo do lực pháp tuyến và mô men', 'Yielding from normal force and moment'])), eq.value, [...cut, eq])
    ctx.check('bBuckling', 'gusset', named(BB, freeEdge({ a: L, b: h, t: g.t, Fy: g.Fy }, ['Mất ổn định mép tự do dài', 'Buckling of the long free edge'])), Cb, [...cut, step("N'_{c}", "max(0; 4|M'|/h − N')", 'max(0 ; 4 · √([M]^{2}) / [h] − [N])', { M: s.Mb, h, N: s.Nb }, Cb, 'kN', `${DG}, Eq. B-1`)])
  }
  if (i.ev !== 0) ctx.note('Điểm giao trục lệch e_{v} so với trục thanh cánh: thanh cánh phải chịu thêm mô men V_{a}e_{v}; mô men này không được kiểm tra ở đây.', 'The work point is e_{v} off the chord axis: the chord has to resist the additional moment V_{a}e_{v}, which is not checked here.')
  return { Va, Na, Ma }
}

export const trussNode = {
  id: 'truss_node', title: ['Nút giàn, giằng chữ K hoặc chữ V với bản mã', 'Truss or chevron node with gusset plate'],
  basis: ['AISC 360-10 D, E, J; bản mã nút giữa theo AISC Design Guide 29 (mục 4.1.2, Example 5.9, 5.10, Appendix B, C).', 'AISC 360-10 D, E and J; central gusset by AISC Design Guide 29 (Section 4.1.2, Examples 5.9 and 5.10, Appendix B and C).'],
  scope: ['Một bản mã chữ nhật hàn hai phía vào cánh của thanh cánh hoặc dầm chữ I liên tục, nằm trong mặt phẳng bụng; hai thanh xiên (thép góc, chữ T, I) liên kết bản mã bằng bu lông hoặc hàn góc, mỗi thanh có lực riêng.', 'One rectangular gusset fillet welded on both sides to the flange of a continuous I-shaped chord or beam, in the plane of its web; two diagonals (angles, tee, I shape) bolted or fillet welded to the gusset, each with its own force.'],
  sections: [
    { title: ['Hình học nút', 'Node geometry'], fields: [any('ev', 'Độ lệch e_{v} của điểm giao trục so với trục thanh cánh (+ về phía bản mã)', 'Offset e_{v} of the work point from the chord axis (+ towards the gusset)', 0), any('ex', 'Độ lệch e_{x} của điểm giao trục so với giữa bản mã, dọc thanh cánh (+ về phía giằng 2)', 'Offset e_{x} of the work point from the middle of the gusset, along the chord (+ towards brace 2)', 0),
      F.weldField('weld.w', 'Chân hàn bản mã vào thanh cánh, hai phía', 'Fillet leg of the gusset on the chord, both sides', 6), F.fexx()] },
    { title: ['Bản mã', 'Gusset plate'], fields: [num('gusset.L', 'Chiều dài dọc thanh cánh L', 'Length along the chord L', 900), num('gusset.h', 'Chiều cao h', 'Height h', 320), num('gusset.t', 'Dày t_{g}', 'Thickness t_{g}', 10), ...F.steelFields('gusset'), num('gusset.K', 'Hệ số K (DG29 Table C-1: 0,65 cho nút chữ V)', 'Factor K (DG29 Table C-1: 0.65 for a chevron gusset)', 0.65)] },
    { title: ['Thanh cánh', 'Chord'], fields: [...F.beamFields({ d: 300, bf: 250, tf: 14, tw: 9 }, false, 'chord'), num('chord.k', 'k = t_{f} + góc bo hoặc hàn', 'k = t_{f} + fillet or weld', 28), num('chord.end', 'Từ giữa bản mã đến đầu thanh cánh', 'Middle of the gusset to the chord end', 3000)] },
    braceFields(1), braceFields(2),
    { title: ['Bu lông', 'Bolts'], fields: F.boltFields({ d: 20 }, { slots: false }).map(q => ({ ...q, show: f => anyBolted(f) && (!q.show || q.show(f)) })) }],
  loads: [['P1', ['Lực giằng 1 P_{1} (+ kéo)', 'Brace 1 force P_{1} (+ tension)'], 'kN'], ['P2', ['Lực giằng 2 P_{2} (+ kéo)', 'Brace 2 force P_{2} (+ tension)'], 'kN']],
  cases: [{ P1: 400, P2: -350 }, { P1: -350, P2: 400 }, { P1: 240, P2: 240 }],
  geometryErrors,
  run(ctx, i, load) {
    const lay = layout(i)
    lay.braces.forEach((q, k) => brace(ctx, i, q, k ? load.P2 : load.P1))
    const out = node(ctx, i, lay, load)
    ctx.note('Lực tại mặt tiếp giáp bản mã và thanh cánh (mặt cắt a-a) lấy theo cân bằng tĩnh học của hai lực giằng đặt tại điểm giao trục; mô men được phân bố dẻo thành lực pháp tuyến tương đương 4M/L (AISC Design Guide 29, Fig. 4-5 đến 4-7, Appendix B). Đường hàn được tính với giá trị lớn hơn của hợp lực đỉnh và 1,25 lần hợp lực trung bình.', 'Forces on the gusset to chord interface (Section a-a) follow from statics of the two brace forces at the work point; the moment is spread plastically as the equivalent normal force 4M/L (AISC Design Guide 29, Fig. 4-5 to 4-7, Appendix B). The weld is designed for the larger of the peak resultant and 1.25 times the average resultant.')
    ctx.note('Tương tác trên mặt cắt a-a dùng công thức dẻo M/M_{c} + (N/N_{c})^{2} + (V/V_{c})^{4} ≤ 1 mà AISC Design Guide 29 (Example 5.1) khuyến nghị thay cho tiêu chuẩn von Mises.', 'The interaction on Section a-a uses the plastic equation M/M_{c} + (N/N_{c})^{2} + (V/V_{c})^{4} ≤ 1 that AISC Design Guide 29 (Example 5.1) recommends in place of the von Mises criterion.')
    ctx.note('Tiết diện Whitmore (AISC Design Guide 29, Appendix C.1, Fig. C-1) đặt tại hàng bu lông hoặc đầu đường hàn gần thanh cánh nhất, mở 30° từ đầu kia của liên kết. Mỗi nửa bề rộng bị giới hạn bởi mép tự do của bản mã và bởi đường phân giác của hai trục giằng qua điểm giao trục, để không phần bản mã nào được tính cho cả hai giằng; khi bị cắt, tiết diện được giữ đối xứng qua trục giằng như AISC Design Guide 29, Example 5.10. Đường phân giác là quy ước của chương trình này, không phải quy định của tài liệu. Phần tiết diện vượt qua mặt thanh cánh không được tính (thiên về an toàn). Nếu vát góc bản mã, người thiết kế phải bảo đảm phần vát nằm ngoài tiết diện Whitmore và khoảng cách mép.', 'The Whitmore section (AISC Design Guide 29, Appendix C.1, Fig. C-1) lies at the bolt row or weld end nearest the chord and spreads at 30° from the other end of the joint. Each half width is limited by the free edges of the gusset and by the bisector of the two brace axes through the work point, so that no part of the gusset is counted for both braces; when cut, the section is kept symmetric about the brace axis as in AISC Design Guide 29, Example 5.10. The bisector is a convention of this program, not a rule of the document. The part of the section beyond the chord face is not counted (conservative). If the gusset corners are clipped, the designer has to keep the clips outside the Whitmore sections and the edge distances.')
    ctx.note('Chưa kiểm tra: khả năng chịu nén và ổn định của bản thân thanh giằng; thanh cánh chịu lực dọc, cắt và uốn tổng thể; mất ổn định ngang của bụng (J10.4) và giằng ngoài mặt phẳng cho cánh thanh cánh tại nút; thanh cánh HSS; yêu cầu kháng chấn của AISC Seismic Provisions (lực mất cân bằng của giằng chữ V, cường độ kỳ vọng của giằng).', 'Not checked: compression strength and stability of the braces themselves; the chord under its axial force, shear and bending; web sidesway buckling (J10.4) and out-of-plane bracing of the chord flange at the node; HSS chords; seismic requirements of the AISC Seismic Provisions (unbalanced force of chevron braces, expected brace strength).')
    ctx.note('Uốn cục bộ của cánh (J10.1) không áp dụng: bản mã nằm trong mặt phẳng bụng nên lực pháp tuyến truyền thẳng vào bụng.', 'Flange local bending (J10.1) does not apply: the gusset lies in the plane of the web, so the normal force goes straight into the web.')
    return { a: lay.a, ...out }
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 420); const lay = layout(i); const { L, h, a, ex } = lay; const d = fin(i.chord.d); const tf = fin(i.chord.tf); const ext = Math.max(0.5 * h, 160)
    const ends = lay.braces.map(q => ({ q, s: q.out + ext })); const pts = [[-0.72 * L, -d], [0.72 * L, h], [ex, -a], ...ends.flatMap(({ q, s }) => [q.at(s, -q.width / 2), q.at(s, q.width / 2)])]
    const xs = pts.map(p => p[0]); const ys = pts.map(p => p[1]); const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const k = F.fit(Math.max(x1 - x0, 1), Math.max(y1 - y0, 1), 640, 300); const v = f.view(380 - (x0 + x1) / 2 * k, 70 - y0 * k, k)
    v.rect(-0.72 * L, -d, 1.44 * L, d); v.line(-0.72 * L, -d + tf, 0.72 * L, -d + tf); v.line(-0.72 * L, -tf, 0.72 * L, -tf); v.line(-0.72 * L, -d / 2, 0.72 * L, -d / 2, F.MUTED, 0.8, { 'stroke-dasharray': '10 4 2 4' })
    v.rect(-L / 2, 0, L, h, F.PLATE); v.line(-L / 2, 0, L / 2, 0, F.WELD, 3)
    for (const { q, s } of ends) {
      v.poly([q.at(q.c, -q.width / 2), q.at(q.c, q.width / 2), q.at(s, q.width / 2), q.at(s, -q.width / 2)], F.LIGHT, { 'fill-opacity': 0.75 }); const [ax, ay] = q.at(s)
      v.line(ex, -a, ax, ay, F.MUTED, 0.8, { 'stroke-dasharray': '6 3' })
      if (q.bolted) for (const [x, y] of q.bolts) v.bolt(x, y, fin(i.bolt?.d, 20)); else for (const [[p0, p1], [p2, p3]] of q.welds) v.line(p0, p1, p2, p3, F.WELD, 3)
      if (q.lw > 0) v.line(...q.whitmore[0], ...q.whitmore[1], F.MUTED, 1.2, { 'stroke-dasharray': '8 3 2 3' })
      const [tx, ty] = q.at(s + 30 / k); v.text(tx, ty + 4 / k, `${q.n}: θ = ${show(fin(q.m.theta))}°`)
    }
    v.circle(ex, -a, 4 / k, F.BOLT); v.dimH(-d - 12 / k, -L / 2, L / 2, `L = ${show(L)}`, -1); v.dimV(L / 2 + 14 / k, 0, h, `h = ${show(h)}`)
    f.text(380, 20, `${vi ? 'Bản mã' : 'Gusset'} ${show(L)} × ${show(h)} × ${show(fin(i.gusset.t))} mm, a = ${show(a)} mm, e_x = ${show(ex)} mm`)
    f.text(380, 410, vi ? 'Đường đỏ: hàn. Chấm tròn: điểm giao trục. Nét đứt: trục thanh. Nét chấm gạch trên bản mã: tiết diện Whitmore hữu hiệu.' : 'Red lines: welds. Dot: work point. Dashed lines: member axes. Dash-dot lines on the gusset: effective Whitmore sections.'); return f
  },
}

/** A field hidden by another choice can be empty: it counts as 0 so the figure never holds an invalid number. */
const clean = v => (v === null || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)
/** 3D model: x along the chord, y across, z up; the gusset hangs under the chord as in a chevron node. */
export function model3d(input, vi) {
  const i = clean(input); const s = scene(); const lay = layout(i); const { L, h } = lay; const c = i.chord; const g = i.gusset; const ext = Math.max(0.5 * h, 160)
  const far = Math.max(...lay.braces.map(q => (q.out + ext) * Math.abs(q.u[1]))) + 80; const zTop = far + c.d; const z0 = zTop - c.d; const len = 1.44 * L
  const P3 = ([x, y], w) => [x, w, z0 - y]
  beam3d(s, c, -len / 2, len, zTop); s.box(-L / 2, -g.t / 2, z0 - h, L, g.t, h, F.PLATE)
  for (const q of lay.braces) {
    const m = q.m; const two = Number(q.bolted ? m.planes : m.faces) === 2; const t = two ? m.t / 2 : m.t; const bars = two ? [[-g.t / 2 - t, -g.t / 2], [g.t / 2, g.t / 2 + t]] : [[-g.t / 2 - t, -g.t / 2]]; const end = q.out + ext
    for (const [w0, w1] of bars) {
      const ring = [q.at(q.c, -q.width / 2), q.at(q.c, q.width / 2), q.at(end, q.width / 2), q.at(end, -q.width / 2)]
      s.face(ring.map(p => P3(p, w0)), F.LIGHT); s.face(ring.map(p => P3(p, w1)), F.LIGHT)
      ring.forEach((p, k) => { const r = ring[(k + 1) % 4]; s.face([P3(p, w0), P3(r, w0), P3(r, w1), P3(p, w1)], F.LIGHT) })
    }
    if (q.bolted) for (const [x, y] of q.bolts) bolt3d(s, 'y', z0 - y, x, bars[0][0], two ? bars[1][1] : g.t / 2, i.bolt.d, true)
    else for (const [w0, w1] of bars) for (const [p, r] of q.welds) { const w = Math.abs(w0) < Math.abs(w1) ? w0 : w1; weld3d(s, P3(p, w), P3(r, w)) }
    s.line(P3([lay.ex, -lay.a], 0), P3(q.at(end), 0), { dash: '6 4' })
  }
  for (const y of [-g.t / 2, g.t / 2]) weld3d(s, [-L / 2, y, z0], [L / 2, y, z0])
  s.dim([-L / 2, -g.t / 2, z0], [L / 2, -g.t / 2, z0], [0, -c.bf / 2 - 60, 0], `L = ${show(L)}`)
  s.dim([L / 2, -g.t / 2, z0 - h], [L / 2, -g.t / 2, z0], [70, 0, 0], `h = ${show(h)}`)
  s.dim([-len / 2, -c.bf / 2, z0], [-len / 2, -c.bf / 2, zTop], [-70, 0, 0], `d = ${show(c.d)}`)
  const how = q => (q.bolted ? `${q.rows * q.columns} M${i.bolt.d} ${i.bolt.grade}, s = ${show(q.pitch)}` : `${vi ? 'hàn góc' : 'fillets'} ${show(q.m.w)} × ${show(q.m.l)}`)
  s.legend.push(`${vi ? 'Thanh cánh' : 'Chord'} ${section(c)}`, `${vi ? 'Bản mã' : 'Gusset'} ${show(L)} × ${show(h)} × ${show(g.t)}`, ...lay.braces.map(q => `${vi ? 'Thanh giằng' : 'Brace'} ${q.n}: θ = ${show(q.m.theta)}°, ${how(q)}`), `${vi ? 'Hàn vào thanh cánh, hai phía' : 'Fillets to the chord, both sides'} ${show(i.weld.w)}`, vi ? 'Đường đỏ: hàn' : 'Red lines: welds')
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s, view: { az: -68, el: 14 } }]
}
