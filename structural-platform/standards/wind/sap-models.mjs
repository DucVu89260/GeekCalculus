/** Figures of the SAP2000 names of sap-loads.mjs and sap-structures.mjs, and the sums of their loads. */
import { add, centroid, scene } from './scene.mjs'
import { PAIR, RAD, building, drawBuilding, m, onRoof, onWall, openRoof, outward, parapet, rect, steel, wall } from './models.mjs'
import { MUTED, WALL, local } from './figure.mjs'
import { roofFace } from './sap-loads.mjs'
import { archShape, domeShape } from './sap-structures.mjs'

/** Main areas on the building, as pieces of its walls and roof faces. Edge strips come last and cover the face below them. */
function sapPieces(i, { theta, a }, loads) {
  const main = loads.rows.filter(r => r.part === 'main'); const b = building({ ...i, theta }); const far = 2 * Math.hypot(b.W, b.D) + b.top; const isRoof = roofFace; const SLOPE = { 3: 'back', 7: 'end0', 8: 'end1', 9: 'top' }
  const on = face => (face === 1 ? wall(b, 'front')[0] : face === 4 ? wall(b, 'back')[0] : face === 5 ? wall(b, 'end0')[0] : face === 6 ? wall(b, 'end1')[0] : b.roofs.find(r => r.name === (SLOPE[face] ?? 'front')) ?? b.roofs[0])
  const piece = ({ face, strip, band, half, side }) => {
    const mid = face < 5 ? b.W / 2 : b.D / 2
    if (face > 6) return side ? rect(0, side === 1 ? 0 : mid, b.W, mid) : half ? rect(0, half === 1 ? 0 : b.D / 2, b.W, b.D / 2) : rect(0, 0, b.W, b.D)
    const long = face < 5; const size = long ? b.W : b.D; const edge = long ? 2 * a : a; const [u0, u1] = side ? [(side - 1) * mid, side * mid] : !strip ? [0, size] : strip === 1 ? [0, edge] : [size - edge, size]
    const split = !['mono', 'mansard'].includes(i.roof) ? (face === 2 ? [0, b.D / 2] : [b.D / 2, b.D]) : [0, far]
    return isRoof(face) ? rect(u0, split[0], u1 - u0, split[1] - split[0]) : rect(u0, band?.[0] ?? 0, u1 - u0, (band ? (band[1] > b.top - 1e-6 ? far : band[1]) : far) - (band?.[0] ?? 0))
  }
  const pieces = [...main].sort((p, q) => (p.strip ?? 0) - (q.strip ?? 0)).map(r => ({ on: on(r.face), name: r.area, face: r.face, strip: r.strip, side: r.side, piece: piece(r) })); return { b, pieces }
}
/** Resultant of the areas for each pattern in the global axes, kN, Z up, with the design force of the report in that direction where it has one. Overhangs are left out, as in the report. */
export function sapTotals(id, i, g, loads) {
  const force = (name, k) => { if (loads.report) return loads.report[k]; const axis = name[1]; if (g.F?.[axis]) return g.F[axis]; const t = g.totals; if (!t) return null; return (axis === 'X' ? t.parallel ?? t.y : t.normal ?? t.x ?? (name.includes('-') ? t.high : t.low)).F }
  const done = (name, F, k) => ({ name, F: F.map(v => (Math.abs(v) < 1e-9 ? 0 : v)), report: force(name, k) })
  if (loads.table) return loads.patterns.map((name, k) => done(name, loads.rows.reduce((F, r) => F.map((v, n) => v + (loads.table === 'joint' ? r.values[k][n] : n === 'XY'.indexOf(r.axis[k]) ? (r.values[k][0] + r.values[k][1]) / 2 * (r.span[1] - r.span[0]) : 0)), [0, 0, 0]), k))
  const sum = vector => loads.patterns.map((name, k) => { const F = [0, 0, 0]; for (const r of loads.rows) { const v = vector(r); if (v && r.values[k] !== null) { const along = loads.global?.[k]; if (along) F['XY'.indexOf(along)] += Math.hypot(...v) * r.values[k]; else v.forEach((c, n) => { F[n] += c * r.values[k] }) } } return done(name, F, k) })
  if (loads.rows[0].v) return sum(r => r.v)
  const { b, pieces } = sapPieces(i, { theta: i.roof === 'flat' ? 0 : g.theta ?? g.s.theta, a: g.a }, loads)
  const into = p => { // area vector, pointing into the building
    const q = p.on.points ? onRoof(p.on, p.piece) : onWall(p.on, p.piece); const v = [0, 0, 0]
    for (let k = 2; k < q.length; k += 1) { const [x, y] = [q[k - 1], q[k]].map(t => t.map((c, n) => c - q[0][n])); for (const n of [0, 1, 2]) v[n] += (x[(n + 1) % 3] * y[(n + 2) % 3] - x[(n + 2) % 3] * y[(n + 1) % 3]) / 2 }
    const out = p.on.points ? [0, 0, 1] : p.on.normal; return v.reduce((t, c, n) => t + c * out[n], 0) > 0 ? v.map(c => -c) : v
  }
  const areas = new Map(pieces.map(p => [p.name, { ...p, v: into(p) }])); for (const e of areas.values()) if (e.strip) for (const f of areas.values()) if (f.face === e.face && !f.strip && (!f.side || f.side === e.strip)) f.v = f.v.map((c, n) => c - e.v[n])
  for (const r of loads.rows) if (r.part === 'parapet') { const A = (i.hp - i.he) * (r.face < 5 ? b.W : b.D) / (r.side ? 2 : 1); areas.set(r.area, { v: { 1: [0, A, 0], 4: [0, -A, 0], 5: [A, 0, 0], 6: [-A, 0, 0] }[r.face] }) }
  return sum(r => areas.get(r.area)?.v)
}
/** Draws the walls and the roof of the areas in their own scenes, so that the roof can be lifted. Overhangs have an indicative width. */
function sapParts(i, { theta, a }, loads) {
  const colors = Object.fromEntries(loads.rows.map(r => [r.area, PAIR[`${r.face}${r.strip ? 'E' : ''}`]])); const isRoof = roofFace
  const walls = scene(); const roof = scene(); const { b, pieces } = sapPieces(i, { theta, a }, loads)
  drawBuilding(walls, { ...b, roofs: [] }, pieces.filter(p => !isRoof(p.face)), colors, {}, true); drawBuilding(roof, { ...b, walls: [] }, pieces.filter(p => isRoof(p.face)), colors, {}, true)
  if (i.hasParapet && loads.rows.some(r => r.part === 'parapet')) {
    parapet(walls, b, i.hp)
    for (const r of loads.rows.filter(k => k.part === 'parapet')) { const w = wall(b, { 1: 'front', 4: 'back', 5: 'end0', 6: 'end1' }[r.face])[0]; const size = r.face < 5 ? b.W : b.D; const u = r.side ? size * (r.side === 1 ? 0.25 : 0.75) : r.face < 5 ? b.W / 2 : b.D * 0.12; const base = r.face < 5 ? i.he : i.he + Math.min(u, b.D - u) * (b.roof === 'gable' ? Math.tan(theta * RAD) : 0); if (i.hp > base) walls.label(w.at(u, (base + i.hp) / 2), w.normal, r.area) }
  }
  const out = 0.07 * b.D; const drop = out * Math.tan(theta * RAD)
  for (const r of loads.rows.filter(k => k.part === 'overhang')) {
    if (r.face > 6) {
      const [x, x1] = r.face === 7 ? [0, -out] : [b.W, b.W + out]; const cut = r.half ?? r.side; const [y0, y1] = cut ? [(cut - 1) * b.D / 2, cut * b.D / 2] : [0, b.D]; const ring = [[x1, y0, i.he - drop], [x, y0, i.he], [x, y1, i.he], [x1, y1, i.he - drop]]
      roof.face(ring, colors[r.area]); roof.label(centroid(ring), outward(null, ring), r.area); continue
    }
    const first = r.face === 2; const mono = i.roof === 'mono'; const y = first ? 0 : b.D; const z = mono && !first ? b.top : i.he; const y1 = first ? -out : b.D + out; const z1 = mono && !first ? z + drop : z - drop
    const [x0, x1] = !r.strip ? (loads.rows.some(k => k.part === 'overhang' && k.strip) ? [2 * a, b.W - 2 * a] : [0, b.W]).map((x, n) => (r.side && n === 2 - r.side ? b.W / 2 : x)) : r.strip === 1 ? [0, 2 * a] : [b.W - 2 * a, b.W]
    const ring = first ? [[x0, y1, z1], [x1, y1, z1], [x1, y, z], [x0, y, z]] : [[x0, y, z], [x1, y, z], [x1, y1, z1], [x0, y1, z1]]; roof.face(ring, colors[r.area]); roof.label(centroid(ring), outward(null, ring), r.area)
  }
  return { walls, roof, b }
}
const both = (s, p, normal, text, more) => { s.label(p, normal, text, more); s.label(p, normal.map(v => -v), text, more) }
/** Every area in one view, like an exploded model: see-through walls, the roof lifted clear of them. Fixed proportions, so the names stay readable. */
function sapDiagram(i, loads, vi) {
  const bands = loads.rows.filter(r => r.face === 1 && r.band && r.side !== 2).map(r => r.band[1]); const D = 24; const W = 38; const he = bands.length ? Math.max(9, 4.5 * bands.length) : 9; const view = { az: -125, el: 30 }; const theta = { flat: 0, hip: 20, mansard: 32 }[i.roof] ?? 14
  const even = r => { const k = bands.findIndex(z => Math.abs(z - r.band[1]) < 1e-6); return k < 0 ? [he, 1e6] : [he * k / bands.length, he * (k + 1) / bands.length] }
  const shown = { ...loads, rows: loads.rows.map(r => (r.band ? { ...r, band: even(r) } : r)) }; const { walls, roof, b } = sapParts({ ...i, W, D, he, run: 6, hp: he + 4.2 }, { theta, a: 3.6 }, shown)
  const A = view.az * RAD; const E = view.el * RAD; const lift = 0.9 * Math.tan(E) * (W * Math.abs(Math.cos(A)) + D * Math.abs(Math.sin(A))) + (i.hasParapet ? 4.2 : 0) + b.top - he
  return exploded(walls, roof, lift, view, vi)
}
function axes(s, height = 3.4, o = [-2.2, -2.2, 0]) { for (const [name, end] of [['X', [9, 0, 0]], ['Y', [0, 9, 0]], ['Z', [0, 0, height]]]) { const tip = add(o, end); s.line(o, tip, { color: AXIS, w: 2 }); both(s, add(tip, end, 0.16), [-0.5, -0.6, 0.6], name, { fill: AXIS }) } }
/** Walls seen through and the roof moved up by `lift`. */
function exploded(walls, roof, lift, view, vi) {
  const s = scene(); const up = p => [p[0], p[1], p[2] + lift]
  for (const t of walls.items) { s.items.push(t.fill ? { ...t, opacity: Math.min(t.opacity, 0.5) } : t); if (t.label) s.items.push({ ...t, normal: t.normal.map(v => -v) }) }
  s.items.push(...roof.items.map(t => ({ ...t, points: t.points.map(up) })))
  axes(s)
  return { key: 'all', tab: vi ? 'Sơ đồ đủ các tấm' : 'All areas', title: vi ? 'Sơ đồ tên tấm trong SAP2000, mái nâng lên để thấy đủ các mặt, không theo tỉ lệ' : 'Area names in SAP2000, roof lifted to show every face, not to scale', scene: s, view, size: { width: 760, height: 620 }, free: true }
}
const AXIS = '#0b7d8c'
/** Areas of sap-loads.mjs with their names: all in one diagram, then to scale from both sides. */
export function sapModels(id, i, g, loads, vi) {
  const arrows = s => { s.wind([1, 0], 'X+'); s.wind([0, 1], 'Y+') }
  const views = scene => [['front', -125, ['Nhìn từ góc X = 0, Y = 0', 'From the corner X = 0, Y = 0']], ['back', 55, ['Nhìn từ góc X = W, Y = D', 'From the corner X = W, Y = D']]].map(([key, az, text]) => ({ key, tab: text[vi ? 0 : 1], title: `${vi ? 'Tên tấm trong SAP2000' : 'Area names in SAP2000'}. ${text[vi ? 0 : 1]}`, scene, view: { az } }))
  if (OWN[id]) return OWN[id](i, loads, vi, { arrows, views })
  if (id === 'free-roof') { const main = loads.rows; const k = openRoof(i, vi, r => r.map((on, n) => ({ on, name: main[n].area, piece: rect(0, 0, i.W, i.D) })), { [main[0].area]: PAIR[2], [main[1].area]: PAIR[3] }, { title: '', zones: [] }); arrows(k.scene); return views(k.scene) }
  const { walls: s, roof, b } = sapParts(i, { theta: i.roof === 'flat' ? 0 : g.theta ?? g.s.theta, a: g.a }, loads); s.items.push(...roof.items)
  s.legend.push(`D = ${m(b.D, vi)}`, `W = ${m(b.W, vi)}`, `h_{e} = ${m(i.he, vi)}`); arrows(s); return [sapDiagram(i, loads, vi), ...views(s)]
}

const title = (vi, more) => `${vi ? 'Tên trong SAP2000' : 'Names in SAP2000'}${more ? `, ${more[vi ? 0 : 1]}` : ''}`; const NOT_TO_SCALE = ['không theo tỉ lệ', 'not to scale']
/** Walls and roof of an arched building with its area names, in separate scenes. */
function archParts(i, loads) {
  const walls = scene(); const roof = scene(); const shape = archShape(i); const z = y => i.he + shape.height(y); const top = i.he + i.f; const colors = { 1: PAIR[1], 4: PAIR[4], 5: PAIR[5], 6: PAIR[6], 2: PAIR[2], 3: PAIR[3], 9: PAIR[9] }; const n = 24
  const name = (s, p, normal, r) => s.label(p, normal, r.area)
  for (const r of loads.rows) {
    if (r.roof) { const [a, b] = r.y; const p = [[0, a, z(a)], [i.W, a, z(a)], [i.W, b, z(b)], [0, b, z(b)]]; roof.face(p, colors[r.face]); const c = centroid(p); name(roof, [i.W * (loads.rows.indexOf(r) % 2 ? 0.38 : 0.62), c[1], c[2]], outward(null, p), r); continue }
    const [a, b] = r.band; const long = r.face < 5; let p
    if (long) { const y = r.face === 1 ? 0 : i.S; p = [[0, y, a], [i.W, y, a], [i.W, y, b], [0, y, b]] } else { const x = r.face === 5 ? 0 : i.W; p = b > i.he + 1e-9 ? [[x, 0, Math.min(a, i.he)], [x, i.S, Math.min(a, i.he)], ...Array.from({ length: n + 1 }, (_, k) => i.S * (1 - k / n)).map(y => [x, y, z(y)])] : [[x, 0, a], [x, i.S, a], [x, i.S, b], [x, 0, b]] }
    const normal = { 1: [0, -1, 0], 4: [0, 1, 0], 5: [-1, 0, 0], 6: [1, 0, 0] }[r.face]; walls.face(p, colors[r.face]); name(walls, [p[0][0] === p[1][0] ? p[0][0] : i.W / 2, long ? p[0][1] : i.S / 2, b > i.he + 1e-9 ? i.he + 0.35 * i.f : (a + b) / 2], normal, r)
  }
  return { walls, roof, top }
}
function archSap(i, loads, vi, { arrows, views }) {
  const bands = loads.rows.filter(r => r.face === 1).map(r => r.band[1]); const S = 26; const he = bands.length ? Math.max(8, 4 * bands.length) : 0; const f = 0.1 * S; const at = v => (v > i.he + 1e-9 ? he + f : v === 0 ? 0 : he * (bands.findIndex(z => Math.abs(z - v) < 1e-6) + 1) / bands.length)
  const shown = { ...loads, rows: loads.rows.map(r => (r.band ? { ...r, band: r.band.map(at) } : { ...r, y: r.y.map(y => y * S / i.S) })) }; const k = archParts({ S, W: 38, he, f }, shown); const diagram = exploded(k.walls, k.roof, f + 17, { az: -125, el: 30 }, vi)
  const t = archParts(i, loads); const s = t.walls; s.items.push(...t.roof.items); s.legend.push(`S = ${m(i.S, vi)}`, `W = ${m(i.W, vi)}`, `f = ${m(i.f, vi)}`); arrows(s); return [diagram, ...views(s)]
}
/** Plan of the dome, where every area is seen, then the dome to scale. */
function domeSap(i, loads, vi, { arrows, views }) {
  const sectors = loads.rows.filter(r => r.ring === 0).length; const shade = r => [PAIR[2], PAIR[3], PAIR[9]][r.ring]
  const draw = (s, shape, lift, flat) => { for (const r of loads.rows) { const [j, k] = [r.ring, r.sector]; const P = (a, b) => { const p = shape.joint(a, b); return [p[0], p[1], flat ? 0 : p[2] + lift] }; const p = [P(j, k), P(j, k + 1), ...(j < 2 ? [P(j + 1, k + 1)] : []), P(j + 1, k)]; s.face(p, shade(r)); const t = 2 * Math.PI * (k + 0.5) / sectors; const at = flat ? [0.5, 0.5, 0.84][j] * shape.radius(j) + [0.5, 0.5, 0][j] * shape.radius(j + 1) : 0; if (flat || j < 2) s.label(flat ? [at * Math.cos(t), at * Math.sin(t), 0.01] : centroid(p), flat ? [0, 0, 1] : outward(null, p), r.area) } }
  const plan = scene(); const round = { radius: j => [15, 12.4, 9.6, 0][j], joint: (j, k) => { const r = [15, 12.4, 9.6, 0][j]; const t = 2 * Math.PI * k / sectors; return [r * Math.cos(t), r * Math.sin(t), 0] } }; draw(plan, round, 0, true)
  for (const [name, d] of [['X', [1, 0, 0]], ['Y', [0, 1, 0]]]) { const from = d.map(v => v * 15.4); const to = d.map(v => v * 18.5); plan.line(from, to, { color: AXIS, w: 2 }); plan.label(d.map(v => v * 19.6), [0, 0, 1], name, { fill: AXIS }) }
  const s = scene(); draw(s, domeShape(i, sectors), i.hD); s.legend.push(`D = ${m(i.D, vi)}`, `h_{D} = ${m(i.hD, vi)}`, `f = ${m(i.f, vi)}`); arrows(s)
  return [{ key: 'all', tab: vi ? 'Sơ đồ đủ các tấm' : 'All areas', title: vi ? 'Sơ đồ tên tấm trong SAP2000, nhìn từ trên xuống, bề rộng các vành không theo tỉ lệ' : 'Area names in SAP2000, seen from above, widths of the rings not to scale', scene: plan, view: { az: -90, el: 89 }, size: { width: 760, height: 700 }, free: true }, ...views(s).map((t, k) => { const from = [vi ? 'Nhìn từ phía −X, −Y' : 'From −X, −Y', vi ? 'Nhìn từ phía +X, +Y' : 'From +X, +Y'][k]; return { ...t, tab: from, title: `${vi ? 'Tên tấm trong SAP2000' : 'Area names in SAP2000'}. ${from}` } })]
}
/** A panel in equal strips, so the names stay readable. */
function signSap(i, loads, vi) {
  const s = scene(); const n = loads.rows.length; const w = Math.max(4, 24 / n); const h = 9; const base = i.s < i.h - 1e-6 ? 5 : 0; const turned = loads.patterns[0][1] === 'X'; const P = (x, z) => (turned ? [0, x, z] : [x, 0, z]); const normal = turned ? [-1, 0, 0] : [0, -1, 0]
  loads.rows.forEach((r, k) => { const p = [P(k * w, base), P((k + 1) * w, base), P((k + 1) * w, base + h), P(k * w, base + h)]; s.face(p, k % 2 ? PAIR[3] : PAIR[2]); both(s, centroid(p), normal, r.area); both(s, P((k + 0.5) * w, base + h + 1), normal, local(r.x[1] - r.x[0], vi), { 'font-weight': 400, fill: MUTED }) })
  if (base) for (const c of [0.15, 0.85]) s.line(P(n * w * c, 0), P(n * w * c, base), steel)
  const o = P(-4, 0); for (const [name, end] of [['X', [7, 0, 0]], ['Y', [0, 7, 0]], ['Z', [0, 0, 5]]]) { const tip = add(o, end); s.line(o, tip, { color: AXIS, w: 2 }); both(s, add(tip, end, 0.16), [-0.5, -0.6, 0.6], name, { fill: AXIS }) }
  return [{ key: 'all', title: `${title(vi, NOT_TO_SCALE)}. ${vi ? 'Số phía trên: bề ngang mỗi tấm (m)' : 'Numbers above: width of each area (m)'}`, scene: s, view: { az: turned ? 205 : -65, el: 18 }, size: { width: 760, height: 380 }, free: true }]
}
function stackSap(i, loads, vi) {
  const s = scene(); const n = loads.rows.length; const h = 4.2; const z0 = i.z0 > 0 ? 5 : 0; const c = 3.5;
  loads.rows.forEach((r, k) => { const a = z0 + k * h; s.line([c, c, a], [c, c, a + h], { color: '#1f2f45', w: 3.5 }); for (const x of [[-0.3, 0], [0.3, 0]]) s.line([c + x[0], c, a + h], [c - x[0], c, a + h], { color: '#1f2f45', w: 3 }); both(s, [c + 2.2, c, a + h / 2], [0, -1, 0.3], r.area); both(s, [c - 3.4, c, a + h], [0, -1, 0.3], `z = ${local(r.span[1], vi)}`, { 'font-weight': 400, fill: MUTED }) })
  if (z0) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.line([c + 2 * a, c + 2 * b, 0], [c, c, z0], steel)
  axes(s, 5, [-5, -5, 0]); return [{ key: 'all', title: `${title(vi, NOT_TO_SCALE)}. ${vi ? 'Mỗi đoạn là một thanh' : 'One frame for each segment'}`, scene: s, view: { az: -60, el: 14 }, size: { width: 760, height: 560 }, free: true }]
}
function mastSap(i, loads, vi) {
  const s = scene(); const n = loads.legs; const k = loads.levels.length - 1; const h = Math.max(4.6, 22 / k); const H = k * h; const half = z => (9 + (9 * Math.max(0.45, Math.min(1, i.top / i.w)) - 9) * z / H) / (2 * Math.sin(Math.PI / n)); const turn = n === 4 ? 0.5 : 0.75; const at = (u, z) => [half(z) * Math.cos(2 * Math.PI * (u + turn + (n === 4 ? 2 : 0)) / n), half(z) * Math.sin(2 * Math.PI * (u + turn + (n === 4 ? 2 : 0)) / n), z]
  for (let u = 0; u < n; u += 1) { s.line(at(u, 0), at(u, H), { color: '#243b53', w: 2.6 }); for (let j = 1; j <= k; j += 1) { s.line(at(u, j * h), at(u + 1, j * h), { color: '#50627a', w: 1.4 }); s.line(at(u, (j - 1) * h), at(u + 1, j * h), { color: '#b6c2d0', w: 1 }) } }
  for (const r of loads.rows) { const p = at(r.leg, r.level * h); const out = [p[0], p[1], 0].map(v => v / Math.hypot(p[0], p[1])); both(s, add(p, out, 1.5), out, r.area) }
  axes(s, 6, [-10, -10, 0]); return [{ key: 'all', title: `${title(vi, NOT_TO_SCALE)}. ${vi ? 'Nút: cao độ - chân tháp' : 'Joints: level - leg'}`, scene: s, view: { az: -72, el: 16 }, size: { width: 760, height: 640 }, free: true }]
}
function equipmentSap(i, loads, vi) {
  const s = scene(); const big = Math.max(i.b, i.l, i.t); const k = 8 / big; const [b, l, t, g] = [i.b * k, i.l * k, i.t * k, Math.max(i.gap * k, 0)]; s.face([[-5, -5, 0], [b + 5, -5, 0], [b + 5, l + 5, 0], [-5, l + 5, 0]], WALL)
  const edge = (p, q) => s.line(p, q, { color: '#9a6a35', w: 1.6 }); const P = (x, y, z) => [x * b, y * l, g + z * t]; for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { edge(P(x, y, 0), P(x, y, 1)); s.line([x * b, y * l, 0], P(0.5, 0.5, 0.5), { color: MUTED, dash: '5 4' }) } for (const z of [0, 1]) for (const [p, q] of [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]]) edge(P(...p, z), P(...q, z))
  const c = P(0.5, 0.5, 0.5); for (const d of [[0.35, 0, 0], [0, 0.35, 0], [0, 0, 0.35]]) s.line(add(c, d, -1), add(c, d), { color: '#c0392b', w: 4 }); both(s, add(c, [0, 0, 1.3]), [0, -1, 0.3], loads.rows[0].area); axes(s, 4, [-4.5, -4.5, 0])
  return [{ key: 'all', title: `${title(vi, NOT_TO_SCALE)}. ${vi ? 'Nét đứt: liên kết cứng tới điểm đỡ' : 'Dashed: rigid links to the supports'}`, scene: s, view: { az: -60, el: 26 }, size: { width: 760, height: 420 }, free: true }]
}
const OWN = { 'arched-roof': archSap, 'domed-roof': domeSap, 'solid-sign': signSap, 'open-sign': signSap, 'chimney-tank': stackSap, 'trussed-tower': mastSap, 'rooftop-equipment': equipmentSap }
