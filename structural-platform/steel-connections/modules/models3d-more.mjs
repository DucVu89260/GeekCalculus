/**
 * 3D figures of the remaining connection calculators: angles and seats, splices, bolt and weld groups, anchors,
 * HSS joints, gussets, seismic joints and industrial details. Same axes and engine as models3d.mjs.
 */
import { scene } from '../../standards/wind/scene.mjs'
import { BOLT, CONCRETE, LIGHT, PLATE, STEEL, WELD, show } from './base.mjs'
import { beam, beamDim, bolt, column, frame, hexagon, lengthOf, prism, section, support, weld } from './models3d.mjs'

const LOAD = '#1d4ed8'; const DARK = '#59626e'
const mm = v => show(v)
const rad = a => a * Math.PI / 180
const plus = (p, v, k = 1) => p.map((c, n) => c + k * v[n])
const rect = (h, b, a0 = 0, b0 = 0) => [[a0 - h / 2, b0 - b / 2], [a0 + h / 2, b0 - b / 2], [a0 + h / 2, b0 + b / 2], [a0 - h / 2, b0 + b / 2]]
const circle = (D, n = 20) => Array.from({ length: n }, (_, k) => [D / 2 * Math.cos(2 * Math.PI * k / n), D / 2 * Math.sin(2 * Math.PI * k / n)])
const title = vi => (vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm')
const one = (s, vi, view) => [{ title: title(vi), scene: s, ...(view && { view }) }]

/** Solid along the unit vector `dir` from `o` between t0 and t1; `ring` is [a, b] pairs in the frame (ea, eb). `inner` makes the ends hollow. */
function sweep(s, o, dir, ea, eb, ring, t0, t1, fill, { inner, edge = ring.length < 6 } = {}) {
  const at = ([a, b], t) => plus(plus(plus(o, ea, a), eb, b), dir, t); const n = ring.length
  ring.forEach((p, k) => { const q = ring[(k + 1) % n]; s.face([at(p, t0), at(q, t0), at(q, t1), at(p, t1)], fill, { edge }) })
  for (const t of [t0, t1]) {
    if (!inner) { s.face(ring.map(p => at(p, t)), fill); continue }
    ring.forEach((p, k) => { const m = (k + 1) % n; s.face([at(p, t), at(ring[m], t), at(inner[m], t), at(inner[k], t)], fill, { edge: false }); s.line(at(p, t), at(ring[m], t)) })
    s.face(inner.map(p => at(p, t)), DARK)
  }
}
/** Load arrow ending at `tip`, pointing along the unit vector `dir`. */
function arrow(s, tip, dir, len = 150) {
  s.line(plus(tip, dir, -len), tip, { color: LOAD, w: 2.6 }); const side = Math.abs(dir[2]) > 0.5 ? [1, 0, 0] : [0, 0, 1]
  for (const m of [-1, 1]) s.line(tip, plus(plus(tip, dir, -0.24 * len), side, m * 0.1 * len), { color: LOAD, w: 2.6 })
}
const loadNote = (vi, name = 'P') => (vi ? `Mũi tên xanh: ${name}` : `Blue arrow: ${name}`)
/** Turns a model built along x so that x points up. */
function upright(s) {
  const R = ([x, y, z]) => [-z, y, x]
  for (const item of s.items) { item.points = item.points.map(R); if (item.normal) item.normal = R(item.normal) }
  for (const d of s.dims) { d.p = R(d.p); d.q = R(d.q); d.out = R(d.out) }
}

// ---- shear: angles and unstiffened seat ----
function angles(i, vi, both) {
  const s = scene(); const { beam: b, angle: a } = i; const zTop = b.d + 150; const first = zTop - b.top; const top = first + (a.L - (i.rows - 1) * i.pitch) / 2; const lo = top - a.L
  support(s, i, zTop, vi); beam(s, b, a.gap, lengthOf(b.d), zTop, b)
  for (const m of both ? [-1, 1] : [-1]) {
    const y0 = m * b.tw / 2
    s.box(0, m > 0 ? y0 : y0 - a.t, lo, a.b1, a.t, a.L, PLATE); s.box(0, m > 0 ? y0 + a.t : y0 - a.b2, lo, a.t, a.b2 - a.t, a.L, PLATE)
    if (i.atSupport === 'BOLT') for (let q = 0; q < i.rows; q++) bolt(s, 'x', m * (b.tw / 2 + a.g2), first - q * i.pitch, -i.support.t, a.t, i.bolt.d)
    else { weld(s, [0, y0 + m * a.b2, lo], [0, y0 + m * a.b2, top]); weld(s, [0, y0 + m * a.b2, top], [0, y0 + m * (a.b2 - 2 * i.weld.w), top]) }
    if (i.atBeam === 'WELD') { const y = y0 + m * a.t; weld(s, [a.b1, y, lo], [a.b1, y, top]); for (const z of [lo, top]) weld(s, [a.gap, y, z], [a.b1, y, z]) }
  }
  if (i.atBeam === 'BOLT') for (let q = 0; q < i.rows; q++) bolt(s, 'y', first - q * i.pitch, a.g1, -b.tw / 2 - a.t, b.tw / 2 + (both ? a.t : 0), i.bolt.d, true)
  s.dim([0, -b.tw / 2 - a.b2, lo], [0, -b.tw / 2 - a.b2, top], [0, -70, 0], `L = ${mm(a.L)}`)
  s.dim([0, -b.tw / 2 - a.t, lo], [a.b1, -b.tw / 2 - a.t, lo], [0, 0, zTop - b.d - lo - 70], `${mm(a.b1)}`)
  beamDim(s, b, a.gap, zTop)
  const how = k => (k === 'BOLT' ? `${i.rows} M${i.bolt.d}` : `${vi ? 'hàn' : 'weld'} ${mm(i.weld.w)}`)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${both ? 2 : 1} L ${mm(a.b1)} × ${mm(a.b2)} × ${mm(a.t)}, L = ${mm(a.L)}`, `${vi ? 'Vào bụng dầm' : 'To the beam web'}: ${how(i.atBeam)}`, `${vi ? 'Vào cấu kiện đỡ' : 'To the support'}: ${how(i.atSupport)}${both && i.atSupport === 'BOLT' ? ' × 2' : ''}`)
  return one(s, vi)
}
function unstiffenedSeat(i, vi) {
  const s = scene(); const { beam: b, angle: a } = i; const zb = a.v + 60; const zTop = zb + b.d; const t = i.support.t; const w = Math.max(b.bf, a.L) + 160
  s.box(-t, -w / 2, 0, t, w, zTop + 120, LIGHT); beam(s, b, i.gap, lengthOf(b.d), zTop)
  s.box(0, -a.L / 2, zb - a.v, a.t, a.L, a.v, PLATE); s.box(a.t, -a.L / 2, zb - a.t, a.h - a.t, a.L, a.t, PLATE)
  if (i.atSupport === 'BOLT') { for (let q = 0; q < i.rows; q++) for (const m of [-1, 1]) bolt(s, 'x', m * i.gauge / 2, zb - a.v + i.edge + q * i.pitch, -t, a.t, i.bolt.d) } else for (const m of [-1, 1]) weld(s, [0, m * a.L / 2, zb - a.v], [0, m * a.L / 2, zb])
  s.dim([0, -a.L / 2, zb - a.v], [0, -a.L / 2, zb], [0, -70, 0], `${mm(a.v)}`)
  s.dim([0, -a.L / 2, zb - a.v], [a.h, -a.L / 2, zb - a.v], [0, 0, -45], `${mm(a.h)}`)
  s.dim([a.h, -a.L / 2, zb - a.t], [a.h, a.L / 2, zb - a.t], [70, 0, 0], `L = ${mm(a.L)}`)
  beamDim(s, b, i.gap, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Thép góc gối' : 'Seat angle'} L ${mm(a.v)} × ${mm(a.h)} × ${mm(a.t)}`, i.atSupport === 'BOLT' ? `${2 * i.rows} M${i.bolt.d} ${i.bolt.grade}` : `${vi ? 'Hàn góc hai đầu' : 'Fillets at both ends'} ${mm(i.weld.w)}`, `${vi ? 'Cấu kiện đỡ dày' : 'Support thickness'} ${mm(t)}`)
  return one(s, vi)
}
function directWelded(i, vi) {
  const s = scene(); const { beam: b } = i; const { zTop } = frame(s, i, vi)
  for (const z of [zTop - b.tf, zTop - b.d]) s.box(0, -b.bf / 2, z, 10, b.bf, b.tf, STEEL) // the flanges reach the column
  for (const z of [zTop, zTop - b.tf, zTop - b.d + b.tf, zTop - b.d]) weld(s, [0, -b.bf / 2, z], [0, b.bf / 2, z])
  s.legend.push(`${vi ? 'Cánh dầm hàn vào cánh cột' : 'Beam flanges welded to the column flange'}: ${i.flange.weld === 'CJP' ? (vi ? 'hàn thấu hoàn toàn' : 'CJP groove') : `${vi ? 'hàn góc' : 'fillets'} ${mm(i.flange.w)}`}`, `${vi ? 'Bản bụng' : 'Web plate'} ${mm(i.web.L)} × ${mm(i.web.t)}, ${i.web.rows} M${i.bolt.d}`)
  return one(s, vi)
}

// ---- splices: built along x, a column splice is then turned upright ----
function splice(i, vi, bolted, vertical) {
  const s = scene(); const b = i.beam; const L = Math.max(1.2 * b.d, 480); const g = bolted ? i.gap : 0; const zTop = b.d
  beam(s, b, g / 2, L, zTop); beam(s, b, -g / 2 - L, L, zTop)
  const member = vertical ? (vi ? 'Cột' : 'Column') : (vi ? 'Dầm' : 'Beam'); s.legend.push(`${member} ${section(b)}`)
  if (bolted) {
    const p = i.plate; const w = i.web; const half = g / 2 + p.flangeEnd + (p.rows - 1) * p.pitch + p.end; const ti = i.inner.on ? i.inner.t : 0
    for (const up of [1, -1]) {
      s.box(-half, -p.b / 2, up > 0 ? zTop : -p.t, 2 * half, p.b, p.t, PLATE)
      if (ti) for (const m of [-1, 1]) s.box(-half, m * p.gauge / 2 - i.inner.b / 2, up > 0 ? zTop - b.tf - ti : b.tf, 2 * half, i.inner.b, ti, PLATE)
      for (const side of [-1, 1]) for (let q = 0; q < p.rows; q++) for (const m of [-1, 1]) bolt(s, 'z', side * (g / 2 + p.flangeEnd + q * p.pitch), m * p.gauge / 2, up > 0 ? zTop - b.tf - ti : -p.t, up > 0 ? zTop + p.t : b.tf + ti, i.bolt.d, up < 0)
    }
    const halfW = g / 2 + w.beamEnd + (w.columns - 1) * w.gauge + w.end
    for (const m of [-1, 1]) s.box(-halfW, m > 0 ? b.tw / 2 : -b.tw / 2 - w.t, b.d / 2 - w.L / 2, 2 * halfW, w.t, w.L, PLATE)
    for (const side of [-1, 1]) for (let n = 0; n < w.columns; n++) for (let q = 0; q < w.rows; q++) bolt(s, 'y', b.d / 2 + ((w.rows - 1) / 2 - q) * w.pitch, side * (g / 2 + w.beamEnd + n * w.gauge), -b.tw / 2 - w.t, b.tw / 2 + w.t, i.bolt.d, true)
    s.dim([-half, -p.b / 2, zTop + p.t], [half, -p.b / 2, zTop + p.t], vertical ? [0, -90, 0] : [0, 0, 110], `${mm(2 * half)}`)
    s.dim([-halfW, -b.tw / 2 - w.t, b.d / 2 - w.L / 2], [-halfW, -b.tw / 2 - w.t, b.d / 2 + w.L / 2], [-L + halfW - 60, 0, 0], `${mm(w.L)}`)
    s.legend.push(`${vi ? 'Bản nối cánh' : 'Flange plates'} ${mm(2 * half)} × ${mm(p.b)} × ${mm(p.t)}, ${4 * p.rows} M${i.bolt.d} ${vi ? 'mỗi cánh' : 'per flange'}`, `${vi ? 'Bản nối bụng' : 'Web plates'} 2 × ${mm(2 * halfW)} × ${mm(w.L)} × ${mm(w.t)}, ${2 * w.rows * w.columns} M${i.bolt.d}`)
    if (ti) s.legend.push(`${vi ? 'Bản trong' : 'Inner plates'} ${mm(i.inner.b)} × ${mm(ti)}`)
    if (g) s.legend.push(`${vi ? 'Khe hở' : 'Gap'} ${mm(g)}`)
  } else {
    for (const z of [zTop, zTop - b.tf, b.tf, 0]) weld(s, [0, -b.bf / 2, z], [0, b.bf / 2, z])
    for (const m of [-1, 1]) { weld(s, [0, m * b.tw / 2, b.tf], [0, m * b.tw / 2, zTop - b.tf]); for (const z of [0, zTop - b.tf]) weld(s, [0, m * b.bf / 2, z], [0, m * b.bf / 2, z + b.tf]) }
    const kind = w => (w.type === 'CJP' ? (vi ? 'thấu hoàn toàn' : 'CJP') : `${w.type}, E = ${mm(w.e)}`)
    s.dim([L, -b.bf / 2, 0], [L, -b.bf / 2, zTop], vertical ? [60, -90, 0] : [70, 0, 0], `d = ${mm(b.d)}`)
    s.legend.push(`${vi ? 'Hàn cánh' : 'Flange weld'}: ${kind(i.flangeW)}`, `${vi ? 'Hàn bụng' : 'Web weld'}: ${kind(i.webW)}`, vi ? 'Đường đỏ: hàn' : 'Red lines: welds')
  }
  if (vertical) upright(s)
  return one(s, vi, vertical ? { az: -50, el: 16 } : undefined)
}

// ---- bolt group, weld group ----
function boltGroup(i, vi) {
  const s = scene(); const p = i.plate; const w = 2 * p.leh + (i.columns - 1) * i.gauge; const h = 2 * p.lev + (i.rows - 1) * i.pitch; const e = Number(i.e) || 0
  const x0 = Math.min(-w / 2, e - 50); const x1 = Math.max(w / 2, e + 50); const back = 14
  s.box(-w / 2 - 70, 0, -h / 2 - 70, w + 140, back, h + 140, LIGHT); s.box(x0, -p.t, -h / 2, x1 - x0, p.t, h, PLATE)
  for (let n = 0; n < i.columns; n++) for (let q = 0; q < i.rows; q++) bolt(s, 'y', ((i.rows - 1) / 2 - q) * i.pitch, (n - (i.columns - 1) / 2) * i.gauge, -p.t, back, i.bolt.d, true)
  arrow(s, [e, -p.t - 2, h / 2 - 10], [0, 0, -1], Math.max(120, 0.45 * h))
  if (e) s.dim([0, -p.t, -h / 2], [e, -p.t, -h / 2], [0, 0, -60], `e = ${mm(e)}`)
  s.dim([x0, -p.t, -h / 2], [x0, -p.t, h / 2], [-60, 0, 0], `${mm(h)}`)
  s.legend.push(`${i.rows * i.columns} M${i.bolt.d} ${i.bolt.grade}: ${i.rows} × ${i.columns}, s = ${mm(i.pitch)}${i.columns > 1 ? `, g = ${mm(i.gauge)}` : ''}`, `${vi ? 'Bản dày' : 'Plate thickness'} ${mm(p.t)}`, loadNote(vi, 'V'))
  return one(s, vi, { az: -70, el: 14 })
}
const SEGMENTS = ({ shape, L, b }) => ({ LINES: [[0, 0, 0, L], [b, 0, b, L]], C: [[0, 0, 0, L], [0, 0, b, 0], [0, L, b, L]], L: [[0, 0, 0, L], [0, 0, b, 0]], BOX: [[0, 0, 0, L], [b, 0, b, L], [0, 0, b, 0], [0, L, b, L]], HORIZ: [[0, 0, b, 0], [0, L, b, L]], LINE: [[0, 0, 0, L]] })[shape]
function weldGroup(i, vi) {
  const s = scene(); const seg = SEGMENTS(i) ?? SEGMENTS({ ...i, shape: 'LINE' }); const b = i.shape === 'LINE' ? 0 : i.b; const t = i.plate.t; const e = Number(i.e) || 0
  const len = seg.map(([a, c, d, f]) => Math.hypot(d - a, f - c)); const xc = seg.reduce((sum, [a, , d], k) => sum + (a + d) / 2 * len[k], 0) / len.reduce((p, q) => p + q, 0)
  const closed = i.shape === 'BOX' || i.shape === 'LINES'; const x1 = closed ? b : Math.max(b, xc + e + 50, 120); const x0 = closed ? 0 : Math.min(0, xc + e - 50)
  s.box(Math.min(x0, 0) - (closed ? 80 : 0), 0, -80, (closed ? b + 160 : Math.max(b, 60) - Math.min(x0, 0) + 80), 14, i.L + 160, LIGHT); s.box(x0, -t, 0, x1 - x0, t, i.L, PLATE)
  for (const [a, c, d, f] of seg) weld(s, [a, -t, c], [d, -t, f])
  arrow(s, [xc + e, -t - 2, i.L - 10], [0, 0, -1], Math.max(110, 0.45 * i.L))
  s.dim([x0, -t, 0], [x0, -t, i.L], [-60, 0, 0], `L = ${mm(i.L)}`)
  if (b) s.dim([0, -t, 0], [b, -t, 0], [0, 0, -100], `b = ${mm(b)}`)
  if (e) s.dim([xc, -t, 0], [xc + e, -t, 0], [0, 0, -50], `e = ${mm(e)}`)
  s.legend.push(`${vi ? 'Đường đỏ: hàn góc' : 'Red lines: fillet'} w = ${mm(i.weld.w)}`, `${vi ? 'Bản dày' : 'Plate thickness'} ${mm(t)}`, loadNote(vi, 'V'))
  return one(s, vi, { az: -70, el: 14 })
}

// ---- anchors in concrete ----
/** wedge: expansion, undercut or screw anchor (false for a cast-in anchor). */
export function anchors(i, vi, hooked, wedge = false) {
  const s = scene(); const { rod, conc } = i; const nx = Number(i.nx); const ny = Number(i.ny); const hx = (nx - 1) * i.sx / 2; const hy = (ny - 1) * i.sy / 2
  const depth = Math.min(conc.h, Math.max(rod.hef + 120, 300)); const X = [-hx - i.cx2, hx + i.cx1]; const Y = [-hy - i.cy2, hy + i.cy1]; const up = conc.grout + 2.2 * rod.d
  for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) {
    const x = -hx + a * i.sx; const y = -hy + c * i.sy; const z = -Math.min(rod.hef, depth - 20)
    s.line([x, y, z], [x, y, up], { color: BOLT, w: 3 })
    if (hooked) s.line([x, y, z], [x - rod.eh, y, z], { color: BOLT, w: 3 })
    else if (wedge === 'screw') for (let q = 0; q < 5; q++) prism(s, 'z', hexagon(x, y, 1.25 * rod.d), z + q * (Math.min(rod.hef, depth - 20) / 6), z + q * (Math.min(rod.hef, depth - 20) / 6) + 0.15 * rod.d, BOLT) // threads cut into the hole
    else if (wedge === 'undercut') { prism(s, 'z', hexagon(x, y, 2.1 * rod.d), z, z + 0.8 * rod.d, BOLT); prism(s, 'z', hexagon(x, y, 1.5 * rod.d), z + 0.8 * rod.d, z + 2 * rod.d, BOLT) } // expansion elements locked in the undercut
    else if (wedge) prism(s, 'z', hexagon(x, y, 1.5 * rod.d), z, z + 1.6 * rod.d, BOLT) // expansion sleeve at the end of the anchor
    else if (rod.plate > 0) s.box(x - rod.plate / 2, y - rod.plate / 2, z - 0.5 * rod.d, rod.plate, rod.plate, 0.5 * rod.d, BOLT)
    else prism(s, 'z', hexagon(x, y, 1.6 * rod.d), z - 0.8 * rod.d, z, BOLT)
    prism(s, 'z', hexagon(x, y, 1.6 * rod.d), conc.grout, conc.grout + 0.9 * rod.d, BOLT)
  }
  s.box(X[0], Y[0], -depth, X[1] - X[0], Y[1] - Y[0], depth, CONCRETE, { opacity: 0.55 })
  for (const x of X) for (const y of Y) s.line([x, y, -depth], [x, y, 0])
  for (const z of [0, -depth]) { for (const x of X) s.line([x, Y[0], z], [x, Y[1], z]); for (const y of Y) s.line([X[0], y, z], [X[1], y, z]) }
  arrow(s, [hx + 0.6 * i.cx1, 0, up], [1, 0, 0], Math.max(120, 0.5 * i.cx1))
  if (nx > 1) s.dim([hx - i.sx, Y[0], 0], [hx, Y[0], 0], [0, -60, 0], `s_{x} = ${mm(i.sx)}`)
  s.dim([hx, Y[0], 0], [X[1], Y[0], 0], [0, -140, 0], `c_{x1} = ${mm(i.cx1)}`)
  if (ny > 1) s.dim([X[1], -hy, 0], [X[1], -hy + i.sy, 0], [60, 0, 0], `s_{y} = ${mm(i.sy)}`)
  s.dim([X[1], Y[0], -Math.min(rod.hef, depth - 20)], [X[1], Y[0], 0], [50, -50, 0], `h_{ef} = ${mm(rod.hef)}`)
  s.legend.push(`${nx * ny} ${vi ? 'neo' : 'anchors'} ${wedge ? `d_{a} = ${mm(rod.d)}` : `M${rod.d}`}${hooked ? `, e_{h} = ${mm(rod.eh)}` : wedge ? { screw: vi ? ', vít neo' : ', screw', undercut: vi ? ', khóa dưới đáy' : ', undercut' }[wedge] ?? (vi ? ', nở cơ học' : ', expansion') : rod.plate > 0 ? `, ${vi ? 'bản neo' : 'anchor plate'} ${mm(rod.plate)}` : ''}`, `${vi ? 'Mép' : 'Edges'}: c_{x2} = ${mm(i.cx2)}, c_{y1} = ${mm(i.cy1)}, c_{y2} = ${mm(i.cy2)}`, `${vi ? 'Bê tông dày' : 'Concrete depth'} h_{a} = ${mm(conc.h)}${depth < conc.h ? (vi ? ' (hình cắt bớt)' : ' (cut in the figure)') : ''}`, loadNote(vi, 'V'))
  return one(s, vi, { az: -55, el: 22 })
}

// ---- HSS joints: the chord runs along x through the origin ----
const isRound = i => i.shape === 'ROUND'
/** Inner outline of a hollow section; a wall thicker than half the size leaves no hole. */
const hollow = (round, m) => (round ? circle(Math.max(m.D - 2 * m.t, 0)) : rect(Math.max(m.H - 2 * m.t, 0), Math.max(m.B - 2 * m.t, 0)))
const sizeOf = (i, m) => (isRound(i) ? `D${mm(m.D)} × ${mm(m.t)}` : `${mm(m.H)} × ${mm(m.B)} × ${mm(m.t)}`)
function chord(s, i, L) {
  const c = i.chord; const round = isRound(i)
  sweep(s, [-L / 2, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0], round ? circle(c.D) : rect(c.H, c.B), 0, L, STEEL, { inner: hollow(round, c) })
  return round ? c.D / 2 : c.H / 2
}
/** Height of the chord surface above its axis at the distance y from the centre plane. */
const surface = (i, y) => (isRound(i) ? Math.sqrt(Math.max((i.chord.D / 2) ** 2 - y * y, 0)) : i.chord.H / 2)
function branch(s, i, br, xc, lean, up, len) {
  const round = isRound(i); const th = rad(br.theta); const dir = [lean * Math.cos(th), 0, up * Math.sin(th)]; const ea = [Math.sin(th), 0, -lean * up * Math.cos(th)]; const top = surface(i, 0); const o = [xc, 0, up * top]
  const ring = round ? circle(br.D) : rect(br.H, br.B); const inner = hollow(round, br)
  sweep(s, o, dir, ea, [0, 1, 0], ring, -0.55 * top / Math.sin(th), len, LIGHT, { inner })
  const toe = ring.map(([a, c]) => { const base = plus(plus(o, ea, a), [0, 1, 0], c); return plus(base, dir, (up * surface(i, c) - base[2]) / dir[2]) })
  toe.forEach((p, k) => weld(s, p, toe[(k + 1) % toe.length]))
}
const reach = (i, br) => Math.max(2.4 * (isRound(i) ? br.D : br.H), 320)
function hssBranches(i, vi, cross) {
  const s = scene(); const br = i.branch; const len = reach(i, br); const th = rad(br.theta); const L = Math.max(4 * surface(i, 0) * 2, 2 * len * Math.abs(Math.cos(th)) + 700, 900)
  const top = chord(s, i, L); branch(s, i, br, 0, 1, 1, len); if (cross) branch(s, i, br, 0, -1, -1, len)
  s.dim([-L / 2, -(isRound(i) ? i.chord.D : i.chord.B) / 2, -top], [-L / 2, -(isRound(i) ? i.chord.D : i.chord.B) / 2, top], [-70, 0, 0], `${mm(2 * top)}`)
  s.legend.push(`${vi ? 'Thanh cánh' : 'Chord'} HSS ${sizeOf(i, i.chord)}`, `${cross ? 2 : 1} ${vi ? 'nhánh' : cross ? 'branches' : 'branch'} HSS ${sizeOf(i, br)}, θ = ${mm(br.theta)}°`, `${vi ? 'Đường đỏ: hàn góc' : 'Red line: fillet'} ${mm(br.w)}`)
  return one(s, vi, { az: -62, el: 18 })
}
function hssK(i, vi) {
  const s = scene(); const depth = b => (isRound(i) ? b.D : b.H) / Math.sin(rad(b.theta)); const lap = i.layout === 'OVERLAP'; const over = String(i.over) === '1' ? i.comp : i.tens
  const g = lap ? -i.Ov / 100 * depth(over) : i.gap; const a = depth(i.comp); const b = depth(i.tens); const start = -(a + b + g) / 2; const l1 = reach(i, i.comp); const l2 = reach(i, i.tens)
  const L = a + b + Math.abs(g) + 2 * Math.max(l1 * Math.cos(rad(i.comp.theta)), l2 * Math.cos(rad(i.tens.theta))) + 500; const top = chord(s, i, L)
  branch(s, i, i.comp, start + a / 2, -1, 1, l1); branch(s, i, i.tens, start + a + g + b / 2, 1, 1, l2)
  const y = -(isRound(i) ? Math.min(i.comp.D, i.tens.D) : Math.min(i.comp.B, i.tens.B)) / 2
  if (!lap && g > 0) s.dim([start + a, y, surface(i, y)], [start + a + g, y, surface(i, y)], [0, -(isRound(i) ? i.chord.D : i.chord.B) / 2 - y - 60, 0], `g = ${mm(g)}`)
  s.legend.push(`${vi ? 'Thanh cánh' : 'Chord'} HSS ${sizeOf(i, i.chord)}`, `${vi ? 'Nhánh nén (trái)' : 'Compression branch (left)'} ${sizeOf(i, i.comp)}, θ = ${mm(i.comp.theta)}°`, `${vi ? 'Nhánh kéo (phải)' : 'Tension branch (right)'} ${sizeOf(i, i.tens)}, θ = ${mm(i.tens.theta)}°`, lap ? `O_{v} = ${mm(i.Ov)}%` : `g = ${mm(g)}`, vi ? 'Đường đỏ: hàn' : 'Red lines: welds')
  return one(s, vi, { az: -68, el: 16 })
}
function hssPlate(i, vi, along) {
  const s = scene(); const p = i.plate; const round = isRound(i); const through = i.through && !round; const top = surface(i, 0); const h = Math.max(150, 0.6 * p.l); const L = Math.max(p.l + 600, 900); chord(s, i, L)
  const wide = round ? i.chord.D : i.chord.B
  if (along) {
    const z0 = surface(i, p.t / 2) - (round ? 2 : 0); const low = through ? -top - 0.5 * h : z0
    s.box(-p.l / 2, -p.t / 2, low, p.l, p.t, top + h - low, PLATE)
    for (const m of [-1, 1]) { weld(s, [-p.l / 2, m * p.t / 2, z0], [p.l / 2, m * p.t / 2, z0]); if (through) weld(s, [-p.l / 2, m * p.t / 2, -z0], [p.l / 2, m * p.t / 2, -z0]) }
    s.dim([-p.l / 2, -p.t / 2, top + h], [p.l / 2, -p.t / 2, top + h], [0, 0, 60], `l_{b} = ${mm(p.l)}`)
  } else {
    const half = Math.min(p.l, wide) / 2; const z0 = surface(i, half) - (round ? 2 : 0)
    for (const up of String(i.kind) === 'X' ? [1, -1] : [1]) {
      s.box(-p.t / 2, -p.l / 2, up > 0 ? z0 : -top - h, p.t, p.l, top + h - z0, PLATE)
      for (const m of [-1, 1]) for (let k = 0; k < 10; k++) { const y = q => -half + 2 * half * q / 10; weld(s, [m * p.t / 2, y(k), up * surface(i, y(k))], [m * p.t / 2, y(k + 1), up * surface(i, y(k + 1))]) }
    }
    s.dim([-p.t / 2, -p.l / 2, top + h], [-p.t / 2, p.l / 2, top + h], [0, 0, 60], `B_{p} = ${mm(p.l)}`)
  }
  s.legend.push(`HSS ${sizeOf(i, i.chord)}`, `${vi ? 'Bản' : 'Plate'} ${mm(p.l)} × ${mm(p.t)}${along && through ? (vi ? ', xuyên qua hai thành' : ', through both walls') : ''}`, `${vi ? 'Đường đỏ: hàn góc' : 'Red lines: fillet'} ${mm(i.w)}`, vi ? 'Chiều cao bản trong hình chỉ để minh hoạ' : 'Plate height in the figure is illustrative')
  return one(s, vi, { az: -62, el: 20 })
}

// ---- gussets at a beam and column corner ----
function gusset(i, vi, slotted) {
  const s = scene(); const { beam: b, column: c } = i; const g = i.gusset; const th = rad(i.theta); const web = i.side === 'WEB'; const span = Math.max(i.Lb, i.Lc) + 420
  const zTop = b.d + 160; const H = zTop + span; const x1 = i.clip + i.Lb; const z1 = i.clip + i.Lc
  if (web) { s.box(-c.tw, -c.d / 2, 0, c.tw, c.d, H, LIGHT); for (const m of [-1, 1]) s.box(-c.tw / 2 - c.bf / 2, m > 0 ? c.d / 2 - c.tf : -c.d / 2, 0, c.bf, c.tf, H, LIGHT) } else column(s, c, 0, H)
  beam(s, b, web && b.bf > c.d - 2 * c.tf ? (c.bf - c.tw) / 2 + 10 : 10, span * 1.25, zTop)
  prism(s, 'y', [[i.clip, 0], [0, i.clip], [0, x1], [0.62 * z1, x1 + 40], [z1 + 40, 0.62 * x1], [z1, 0]].map(([z, x]) => [zTop + z, x]), -g.t / 2, g.t / 2, PLATE, { edge: true })
  for (const y of [-g.t / 2, g.t / 2]) { weld(s, [i.clip, y, zTop], [x1, y, zTop]); weld(s, [0, y, zTop + i.clip], [0, y, zTop + z1]) }
  const ec = web ? 0 : c.d / 2; const eb = b.d / 2; const u = [Math.sin(th), 0, Math.cos(th)]; const ea = [Math.cos(th), 0, -Math.sin(th)]; const wp = [-ec, 0, zTop - eb]
  const near = Math.max(i.clip + 60, 0) + Math.hypot(ec, eb) + 60; const far = Math.min((span * 1.2 + ec) / Math.max(u[0], 0.05), (span * 0.95 + eb) / Math.max(u[2], 0.05)); const o = plus(wp, u, near); const round = slotted && isRound(i)
  s.line(wp, plus(wp, u, far), { dash: '6 4' })
  if (slotted) {
    const m = i.brace; const hw = round ? m.D : m.H
    sweep(s, o, u, ea, [0, 1, 0], round ? circle(m.D) : rect(m.H, m.B), 0, far - near, LIGHT, { inner: hollow(round, m) })
    for (const a of [-1, 1]) for (const y of [-1, 1]) { const p = plus(plus(o, ea, a * hw / 2), [0, 1, 0], y * g.t / 2); weld(s, p, plus(p, u, i.l)) }
    s.legend.push(`${vi ? 'Thanh giằng' : 'Brace'} HSS ${round ? `D${mm(m.D)}` : `${mm(m.H)} × ${mm(m.B)}`} × ${mm(m.t)}, ${vi ? 'xẻ rãnh, 4 đường hàn' : 'slotted, 4 fillets'} ${mm(i.w)} × ${mm(i.l)}`)
  } else {
    const m = i.brace; const two = Number(i.attach === 'WELD' ? i.faces : i.planes) === 2; const t = two ? m.t / 2 : m.t; const bars = two ? [[-g.t / 2 - t, -g.t / 2], [g.t / 2, g.t / 2 + t]] : [[-g.t / 2 - t, -g.t / 2]]
    for (const [y0, y1] of bars) sweep(s, o, u, ea, [0, 1, 0], [[-m.width / 2, y0], [m.width / 2, y0], [m.width / 2, y1], [-m.width / 2, y1]], 0, far - near, LIGHT)
    if (i.attach === 'BOLT') {
      for (let a = 0; a < i.rows; a++) for (let n = 0; n < i.columns; n++) { const p = plus(plus(o, u, i.edge + a * i.pitch), ea, (n - (i.columns - 1) / 2) * i.gauge); bolt(s, 'y', p[2], p[0], bars[0][0], two ? bars[1][1] : g.t / 2, i.bolt.d, true) }
      s.legend.push(`${vi ? 'Thanh giằng' : 'Brace'}: ${i.rows * i.columns} M${i.bolt.d} ${i.bolt.grade}, s = ${mm(i.pitch)}`)
    } else {
      for (const [y0, y1] of bars) for (const a of [-1, 1]) { const p = plus(plus(o, ea, a * m.width / 2), [0, 1, 0], Math.abs(y0) < Math.abs(y1) ? y0 : y1); weld(s, p, plus(p, u, i.l)) }
      s.legend.push(`${vi ? 'Thanh giằng: hàn góc' : 'Brace: fillets'} ${mm(i.w)} × ${mm(i.l)}`)
    }
  }
  s.dim([i.clip, -g.t / 2, zTop], [x1, -g.t / 2, zTop], [0, -b.bf / 2 - 60, 0], `L_{b} = ${mm(i.Lb)}`)
  s.dim([0, -g.t / 2, zTop + i.clip], [0, -g.t / 2, zTop + z1], [0, -(web ? c.d : c.bf) / 2 - 60, 0], `L_{c} = ${mm(i.Lc)}`)
  s.legend.push(`${vi ? 'Bản mã' : 'Gusset'} t_{g} = ${mm(g.t)}, θ = ${mm(i.theta)}°`, `${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Cột' : 'Column'} ${section(c)}${web ? (vi ? ' (vào bụng cột)' : ' (to the web)') : ''}`, vi ? 'Đường đỏ: hàn' : 'Red lines: welds')
  return one(s, vi, { az: -68, el: 14 })
}
function clevis(i, vi) {
  const s = scene(); const { pin, mid, outer } = i; const lm = 1.5 * mid.w; const lo = 1.5 * outer.w; const y1 = mid.t / 2 + pin.gap; const y2 = y1 + outer.t
  s.box(-lm, -mid.t / 2, -mid.w / 2, lm + pin.dh / 2 + mid.a, mid.t, mid.w, PLATE)
  for (const m of [-1, 1]) s.box(-pin.dh / 2 - outer.a, m > 0 ? y1 : -y2, -outer.w / 2, lo + pin.dh / 2 + outer.a, outer.t, outer.w, LIGHT)
  sweep(s, [0, -y2 - 0.45 * pin.d, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1], circle(pin.d, 24), 0, 2 * y2 + 0.9 * pin.d, BOLT)
  arrow(s, [lo + 150, 0, 0], [1, 0, 0]); arrow(s, [-lm - 150, 0, 0], [-1, 0, 0])
  s.dim([-lm, -mid.t / 2, -mid.w / 2], [-lm, -mid.t / 2, mid.w / 2], [-50, 0, 0], `${mm(mid.w)}`)
  s.dim([lo, -y2, -outer.w / 2], [lo, -y2, outer.w / 2], [50, 0, 0], `${mm(outer.w)}`)
  s.dim([0, -y2, -outer.w / 2], [-pin.dh / 2 - outer.a, -y2, -outer.w / 2], [0, 0, -50], `${mm(pin.dh / 2 + outer.a)}`)
  s.legend.push(`${vi ? 'Chốt' : 'Pin'} d = ${mm(pin.d)}, ${vi ? 'lỗ' : 'hole'} ${mm(pin.dh)}`, `${vi ? 'Bản giữa' : 'Middle plate'} ${mm(mid.w)} × ${mm(mid.t)}, a = ${mm(mid.a)}`, `${vi ? 'Hai bản ngoài' : 'Two outer plates'} ${mm(outer.w)} × ${mm(outer.t)}, a = ${mm(outer.a)}`, loadNote(vi, vi ? 'lực kéo' : 'tension'))
  return one(s, vi, { az: -60, el: 20 })
}

// ---- seismic moment joints (AISC 358) ----
function seismic(i, vi, rbs) {
  const s = scene(); const { beam: b, column: c } = i; const margin = Math.max(260, 0.5 * b.d); const zTop = b.d + margin; const top = String(i.top) === 'TOP'; const r = i.rbs
  const L = rbs ? r.a + r.b + Math.max(380, 0.6 * b.d) : lengthOf(b.d)
  column(s, c, 0, top ? zTop : b.d + 2 * margin)
  if (i.cp.t > 0) for (const z of [zTop - b.tf / 2, zTop - b.d + b.tf / 2]) for (const m of [-1, 1]) { const w = Math.min(i.cp.b, (c.bf - c.tw) / 2); s.box(-c.d + c.tf, m > 0 ? c.tw / 2 : -c.tw / 2 - w, Math.min(z - i.cp.t / 2, zTop - i.cp.t), c.d - 2 * c.tf, w, i.cp.t, PLATE) }
  if (i.dp.t > 0) for (const m of i.dp.n === '2' ? [-1, 1] : [1]) s.box(-c.d + c.tf, m > 0 ? c.tw / 2 : -c.tw / 2 - i.dp.t / 2, zTop - b.d + b.tf, c.d - 2 * c.tf, i.dp.t / Number(i.dp.n), b.d - 2 * b.tf, PLATE)
  const R = rbs ? (4 * r.c ** 2 + r.b ** 2) / (8 * r.c) : 0; const half = x => b.bf / 2 - (rbs && x > r.a && x < r.a + r.b ? Math.max(r.c - (R - Math.sqrt(Math.max(R * R - (x - r.a - r.b / 2) ** 2, 0))), 0) : 0)
  const xs = rbs ? [0, ...Array.from({ length: 15 }, (_, k) => r.a + r.b * k / 14), L] : [0, L]
  for (const side of Number(i.sides) === 2 ? [1, -1] : [1]) {
    const X = x => (side > 0 ? x : -c.d - x)
    for (const z of [zTop - b.tf, zTop - b.d]) {
      xs.slice(1).forEach((x, k) => { const p = xs[k]; prism(s, 'z', [[X(p), -half(p)], [X(x), -half(x)], [X(x), half(x)], [X(p), half(p)]], z, z + b.tf, STEEL, { edge: false }); for (const m of [-1, 1]) for (const dz of [0, b.tf]) s.line([X(p), m * half(p), z + dz], [X(x), m * half(x), z + dz]) })
      for (const dz of [0, b.tf]) s.line([X(L), -b.bf / 2, z + dz], [X(L), b.bf / 2, z + dz]); for (const m of [-1, 1]) s.line([X(L), m * b.bf / 2, z], [X(L), m * b.bf / 2, z + b.tf])
      for (const dz of [0, b.tf]) weld(s, [X(0), -b.bf / 2, z + dz], [X(0), b.bf / 2, z + dz])
    }
    s.box(Math.min(X(0), X(L)), -b.tw / 2, zTop - b.d + b.tf, L, b.tw, b.d - 2 * b.tf, STEEL)
    if (!rbs) { const t = i.tab; const w = 150; const z = zTop - b.d / 2 - t.h / 2; s.box(side > 0 ? 0 : -c.d - w, -b.tw / 2 - t.t, z, w, t.t, t.h, PLATE); weld(s, [X(0), -b.tw / 2 - t.t, z], [X(0), -b.tw / 2 - t.t, z + t.h]); weld(s, [X(w), -b.tw / 2 - t.t, z], [X(w), -b.tw / 2 - t.t, z + t.h]) }
  }
  if (rbs) {
    s.dim([0, -b.bf / 2, zTop], [r.a, -b.bf / 2, zTop], [0, -70, 0], `a = ${mm(r.a)}`); s.dim([r.a, -b.bf / 2, zTop], [r.a + r.b, -b.bf / 2, zTop], [0, -70, 0], `b = ${mm(r.b)}`)
    s.legend.push(`RBS: a = ${mm(r.a)}, b = ${mm(r.b)}, c = ${mm(r.c)}, R = ${mm(R)}`)
  } else s.legend.push(`${vi ? 'Bản bụng' : 'Web plate'} h_{p} = ${mm(i.tab.h)}, t_{p} = ${mm(i.tab.t)} (${vi ? 'bề rộng minh hoạ' : 'width illustrative'})`)
  s.dim([L, -b.bf / 2, zTop - b.d], [L, -b.bf / 2, zTop], [70, 0, 0], `d = ${mm(b.d)}`)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Cột' : 'Column'} ${section(c)}`, i.cp.t > 0 ? `${vi ? 'Sườn ngang' : 'Continuity plates'} ${mm(i.cp.t)}` : (vi ? 'Không sườn ngang' : 'No continuity plates'), ...(i.dp.t > 0 ? [`${vi ? 'Bản ốp bụng' : 'Doubler plates'} ${mm(i.dp.t)}`] : []), vi ? 'Đường đỏ: hàn' : 'Red lines: welds')
  return one(s, vi)
}

// ---- industrial details ----
function bracket(i, vi) {
  const s = scene(); const c = i.column; const bolted = i.attach === 'BOLT'; const ep = bolted ? i.end.t : 0; const zt = 1.35 * i.a; const wide = bolted ? i.end.b : Math.min(c.bf, 180)
  column(s, c, 0, 1.75 * i.a)
  if (bolted) { const H = 2 * i.end.e + (i.rows - 1) * i.pitch; const z0 = zt - i.a / 2 - H / 2; s.box(0, -i.end.b / 2, z0, ep, i.end.b, H, PLATE); for (let q = 0; q < i.rows; q++) for (const m of [-1, 1]) bolt(s, 'x', m * i.gauge / 2, z0 + i.end.e + q * i.pitch, -c.tf, ep, i.bolt.d) }
  prism(s, 'y', [[zt, ep], [zt, ep + i.b], [zt - i.a, ep]], -i.t / 2, i.t / 2, PLATE); s.box(ep, -wide / 2, zt, i.b, wide, 12, PLATE)
  for (const y of [-i.t / 2, i.t / 2]) weld(s, [ep, y, zt - i.a], [ep, y, zt])
  arrow(s, [ep + i.e, 0, zt + 14], [0, 0, -1], Math.max(130, 0.4 * i.a))
  s.dim([ep, -i.t / 2, zt - i.a], [ep, -i.t / 2, zt], [0, -c.bf / 2 - 60, 0], `a = ${mm(i.a)}`)
  s.dim([ep, -wide / 2, zt + 12], [ep + i.b, -wide / 2, zt + 12], [0, -50, 0], `b = ${mm(i.b)}`)
  s.dim([ep, wide / 2, zt + 12], [ep + i.e, wide / 2, zt + 12], [0, 50, 0], `e = ${mm(i.e)}`)
  s.legend.push(`${vi ? 'Bản đứng' : 'Vertical plate'} t = ${mm(i.t)}`, bolted ? `${vi ? 'Bản đầu' : 'End plate'} ${mm(i.end.b)} × ${mm(i.end.t)}, ${2 * i.rows} M${i.bolt.d}` : `${vi ? 'Hàn góc hai phía vào cột' : 'Fillets both sides to the column'} ${mm(i.w)}`, `${vi ? 'Cột' : 'Column'} ${section(c)}`, loadNote(vi))
  return one(s, vi)
}
function hanger(i, vi) {
  const s = scene(); const { tee, beam: b } = i; const n = Number(i.n); const L = Math.max(tee.L + 500, 900); const hs = Math.max(180, 0.8 * tee.bf); const zb = hs + tee.tf + 80; const zTop = zb + b.d
  beam(s, b, -L / 2, L, zTop); s.box(-tee.L / 2, -tee.bf / 2, zb - tee.tf, tee.L, tee.bf, tee.tf, PLATE); s.box(-tee.L / 2, -tee.tw / 2, zb - tee.tf - hs, tee.L, tee.tw, hs, PLATE)
  for (let q = 0; q < n; q++) for (const m of [-1, 1]) bolt(s, 'z', (q - (n - 1) / 2) * i.pitch, m * i.gauge / 2, zb - tee.tf, zb + b.tf, i.bolt.d)
  if (tee.kind === 'WELDED') for (const m of [-1, 1]) weld(s, [-tee.L / 2, m * tee.tw / 2, zb - tee.tf], [tee.L / 2, m * tee.tw / 2, zb - tee.tf])
  arrow(s, [0, -tee.tw / 2 - 2, zb - tee.tf - hs - 150], [0, 0, -1], 150 + 0.5 * hs)
  s.dim([-tee.L / 2, -tee.bf / 2, zb - tee.tf], [tee.L / 2, -tee.bf / 2, zb - tee.tf], [0, -60, 0], `L = ${mm(tee.L)}`)
  s.dim([tee.L / 2, -i.gauge / 2, zb - tee.tf], [tee.L / 2, i.gauge / 2, zb - tee.tf], [70, 0, -40], `g = ${mm(i.gauge)}`)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Thép T' : 'Tee'}: ${vi ? 'cánh' : 'flange'} ${mm(tee.bf)} × ${mm(tee.tf)}, ${vi ? 'bụng' : 'stem'} ${mm(tee.tw)}`, `${2 * n} M${i.bolt.d} ${i.bolt.grade}`, loadNote(vi, 'T'), vi ? 'Chiều cao bụng T chỉ để minh hoạ' : 'Stem height is illustrative')
  return one(s, vi, { az: -50, el: -12 })
}
function cleat(i, vi) {
  const s = scene(); const c = i.cleat; const H = c.h + (i.rows - 1) * i.pitch + c.e; const plies = Number(i.plies); const tw = Math.max(i.web.t * plies, 2); const fl = 65; const z0 = Math.max(c.h - i.web.e, 10); const z1 = c.h + (i.rows - 1) * i.pitch + i.web.e; const half = 1.3 * c.b
  s.box(-half, -110, -14, 2 * half, 220, 14, LIGHT); s.box(-c.b / 2, -c.t / 2, 0, c.b, c.t, H, PLATE)
  s.box(-half, c.t / 2, z0, 2 * half, tw, z1 - z0, STEEL); s.box(-half, c.t / 2 + tw, z1 - tw, 2 * half, fl, tw, STEEL); s.box(-half, c.t / 2 + tw, z0, 2 * half, fl, tw, STEEL)
  for (let a = 0; a < i.rows; a++) for (let n = 0; n < i.columns; n++) bolt(s, 'y', c.h + a * i.pitch, (n - (i.columns - 1) / 2) * i.gauge, -c.t / 2, c.t / 2 + tw, i.bolt.d, true)
  weld(s, [-c.b / 2, -c.t / 2, 0], [c.b / 2, -c.t / 2, 0]); weld(s, [-c.b / 2, c.t / 2, 0], [c.b / 2, c.t / 2, 0])
  s.dim([-c.b / 2, -c.t / 2, 0], [c.b / 2, -c.t / 2, 0], [0, -130, 0], `${mm(c.b)}`)
  s.dim([-c.b / 2, -c.t / 2, 0], [-c.b / 2, -c.t / 2, c.h], [-half + c.b / 2 - 50, 0, 0], `h = ${mm(c.h)}`)
  s.legend.push(`${vi ? 'Bản đỡ' : 'Cleat'} ${mm(c.b)} × ${mm(H)} × ${mm(c.t)}`, `${i.rows * i.columns} M${i.bolt.d}, ${vi ? 'bụng xà gồ' : 'purlin web'} t = ${mm(i.web.t)}${plies > 1 ? ` × ${plies}` : ''}`, `${vi ? 'Hàn góc vào cánh kèo' : 'Fillets to the rafter flange'} ${mm(i.w)}`, vi ? 'Tiết diện xà gồ chỉ để minh hoạ' : 'Purlin shape is illustrative')
  return one(s, vi, { az: -125, el: 20 })
}

export const MORE = {
  double_angle_shear: (i, vi) => angles(i, vi, true), single_angle_shear: (i, vi) => angles(i, vi, false), unstiffened_seat: unstiffenedSeat, direct_welded_moment: directWelded,
  bolted_beam_splice: (i, vi) => splice(i, vi, true, false), bolted_column_splice: (i, vi) => splice(i, vi, true, true), welded_beam_splice: (i, vi) => splice(i, vi, false, false), welded_column_splice: (i, vi) => splice(i, vi, false, true),
  bolt_group: boltGroup, weld_group: weldGroup, headed_anchor: (i, vi) => anchors(i, vi, false), hooked_anchor: (i, vi) => anchors(i, vi, true), expansion_anchor: (i, vi) => anchors({ ...i, conc: { ...i.conc, grout: 0 } }, vi, false, true),
  undercut_anchor: (i, vi) => anchors({ ...i, conc: { ...i.conc, grout: 0 } }, vi, false, 'undercut'), screw_anchor: (i, vi) => anchors({ ...i, conc: { ...i.conc, grout: 0 } }, vi, false, 'screw'),
  hss_t_y: (i, vi) => hssBranches(i, vi, false), hss_x: (i, vi) => hssBranches(i, vi, true), hss_k_n: hssK, hss_longitudinal_plate: (i, vi) => hssPlate(i, vi, true), hss_transverse_plate: (i, vi) => hssPlate(i, vi, false),
  brace_gusset: (i, vi) => gusset(i, vi, false), hss_slotted_gusset: (i, vi) => gusset(i, vi, true), clevis_pin: clevis,
  rbs: (i, vi) => seismic(i, vi, true), wuf_w: (i, vi) => seismic(i, vi, false), support_bracket: bracket, hanger_connection: hanger, purlin_girt_cleat: cleat,
}
