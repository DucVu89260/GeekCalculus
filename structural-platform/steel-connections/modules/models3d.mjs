/**
 * 3D figures of the connection calculators, drawn to scale from the entered dimensions (mm).
 * Axes: x along the beam away from the support (along N for a base plate), y across, z up.
 * MODELS[id](input, vi) gives { title, scene }; the scene is drawn by the shared engine of standards/wind/scene.mjs.
 */
import { rodGrid } from './bases.mjs'
import { cageDims, cageText, drawCage } from './pedestal.mjs'
import { VIEW, render, scene } from '../../standards/wind/scene.mjs'
import { BOLT, CONCRETE, LIGHT, PLATE, STEEL, WELD, show } from './base.mjs'
import { MORE } from './models3d-more.mjs'
import { model3d as adhesiveAnchor } from './adhesive.mjs'
import { model3d as stiffenedBase } from './stiffened-base.mjs'
import { model3d as embeddedPlate } from './embedded-plate.mjs'
import { model3d as flushEndPlate } from './flush-end-plate.mjs'
import { model3d as flangeAngleMoment } from './flange-angle.mjs'
import { model3d as partiallyRestrained } from './pr-moment.mjs'
import { model3d as doubleTeeMoment } from './double-tee.mjs'
import { model3d as haunchedKnee } from './haunch-knee.mjs'
import { model3d as hssSplice } from './hss-splice.mjs'
import { model3d as hssThroughPlate } from './hss-through-plate.mjs'
import { model3d as hssFaceBolted } from './hss-face-bolted.mjs'
import { model3d as trussNode } from './truss-node.mjs'
import { model3d as crossBrace } from './cross-brace.mjs'
import { model3d as craneRail } from './crane-rail.mjs'
import { model3d as facadeAttachment } from './facade.mjs'
import { SIDES, active, part } from './joint.mjs'

const GROUT = '#f3efe4'; const FONT = 14
const AXES = { x: p => p, y: ([a, b, c]) => [c, a, b], z: ([a, b, c]) => [b, c, a] }

/** Prism of the outline `ring` ([u, v] pairs) between w0 and w1 along `axis`; u, v, w follow the axis cyclically. */
function prism(s, axis, ring, w0, w1, fill, more) {
  const at = (u, v, w) => AXES[axis]([w, u, v]); const n = ring.length
  s.face(ring.map(([u, v]) => at(u, v, w0)), fill, more); s.face(ring.map(([u, v]) => at(u, v, w1)), fill, more)
  ring.forEach(([u, v], k) => { const [a, b] = ring[(k + 1) % n]; s.face([at(u, v, w0), at(a, b, w0), at(a, b, w1), at(u, v, w1)], fill, { ...more, edge: more?.edge ?? n < 6 }) })
}
const hexagon = (u, v, across) => Array.from({ length: 6 }, (_, k) => [u + across / Math.sqrt(3) * Math.cos(k * Math.PI / 3), v + across / Math.sqrt(3) * Math.sin(k * Math.PI / 3)])
/** Bolt along `axis` through the plies between w0 and w1 at (u, v): head beyond w1, nut and thread end beyond w0. */
function bolt(s, axis, u, v, w0, w1, d, flip = false) {
  const [head, nut] = flip ? [w0, w1] : [w1, w0]; const out = flip ? -1 : 1
  prism(s, axis, hexagon(u, v, 1.6 * d), head, head + out * 0.65 * d, BOLT)
  prism(s, axis, hexagon(u, v, 1.6 * d), nut, nut - out * 0.85 * d, BOLT)
  prism(s, axis, hexagon(u, v, 0.9 * d), nut - out * 0.85 * d, nut - out * 1.25 * d, BOLT)
}
/** I shape along x from x0, top of steel at zTop. A cope removes the flange over `c` and `dct` / `dcb` of the depth. */
function beam(s, { d, bf, tf, tw }, x0, L, zTop, { c = 0, dct = 0, dcb = 0 } = {}, fill = STEEL) {
  const top = dct > 0 ? c : 0; const bottom = dcb > 0 ? c : 0
  s.box(x0 + top, -bf / 2, zTop - tf, L - top, bf, tf, fill); s.box(x0 + bottom, -bf / 2, zTop - d, L - bottom, bf, tf, fill)
  const cut = Math.max(top, bottom)
  if (cut > 0) s.box(x0, -tw / 2, zTop - d + (bottom ? dcb : tf), cut, tw, d - (top ? dct : tf) - (bottom ? dcb : tf), fill)
  s.box(x0 + cut, -tw / 2, zTop - d + tf, L - cut, tw, d - 2 * tf, fill)
}
/** I shape standing on z0 with its flange face at x = 0 and its web along x. */
function column(s, { d, bf, tf, tw }, z0, H, fill = LIGHT) {
  s.box(-tf, -bf / 2, z0, tf, bf, H, fill); s.box(-d, -bf / 2, z0, tf, bf, H, fill); s.box(-d + tf, -tw / 2, z0, d - 2 * tf, tw, H, fill)
}
const weld = (s, p, q) => s.line(p, q, { color: WELD, w: 3.2 })
const lengthOf = d => Math.max(1.7 * d, 520)
const mm = v => show(v)

// ---- simple shear connections: the support is known by its thickness only ----
function support(s, i, zTop, vi) {
  s.zTop = zTop; if (i.alone) return { w: 0, lo: 0, H: 0 } // the joint draws its own column
  const { d, bf } = i.beam; const t = i.support.t; const w = Math.max(bf + 160, 300); const lo = zTop - d - 150; const H = d + 300
  s.box(-t, -w / 2, lo, t, w, H, LIGHT)
  s.legend.push(`${vi ? 'Cấu kiện đỡ dày' : 'Support thickness'} ${mm(t)}`)
  return { w, lo, H }
}
function shearTab(i, vi) {
  const s = scene(); const { beam: b, plate: p } = i; const zTop = b.d + 150; const columns = i.columns ?? 1; const g = columns > 1 ? i.gauge : 0
  const width = p.a + (columns - 1) * g + p.leh; const x0 = Math.max(10, p.a - b.leh); const first = zTop - b.top; const top = first + (p.L - (i.rows - 1) * i.pitch) / 2
  support(s, i, zTop, vi); beam(s, b, x0, lengthOf(b.d), zTop, b)
  s.box(0, -b.tw / 2 - p.t, top - p.L, width, p.t, p.L, PLATE)
  for (let n = 0; n < columns; n++) for (let q = 0; q < i.rows; q++) bolt(s, 'y', first - q * i.pitch, p.a + n * g, -b.tw / 2 - p.t, b.tw / 2, i.bolt.d, true)
  for (const y of [-b.tw / 2 - p.t, -b.tw / 2]) weld(s, [0, y, top - p.L], [0, y, top])
  s.dim([0, -b.tw / 2 - p.t, top - p.L], [0, -b.tw / 2 - p.t, top], [0, -b.bf / 2 - 90, 0], `L = ${mm(p.L)}`)
  s.dim([0, -b.tw / 2 - p.t, top - p.L], [p.a, -b.tw / 2 - p.t, top - p.L], [0, 0, zTop - b.d - (top - p.L) - 70], `a = ${mm(p.a)}`)
  beamDim(s, b, x0, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Bản' : 'Plate'} ${mm(width)} × ${mm(p.L)} × ${mm(p.t)}`, `${i.rows * columns} M${i.bolt.d} ${i.bolt.grade}, s = ${mm(i.pitch)}`, `${vi ? 'Hàn góc 2 phía' : 'Fillets both sides'} ${mm(i.weld.w)}`)
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}
function shearEndPlate(i, vi) {
  const s = scene(); const { beam: b, plate: p } = i; const zTop = b.d + 150; const first = zTop - b.top; const top = first + (p.L - (i.rows - 1) * i.pitch) / 2
  support(s, i, zTop, vi); s.box(0, -p.b / 2, top - p.L, p.t, p.b, p.L, PLATE); beam(s, b, p.t, lengthOf(b.d), zTop, b)
  for (let q = 0; q < i.rows; q++) for (const m of [-1, 1]) bolt(s, 'x', m * i.gauge / 2, first - q * i.pitch, -i.support.t, p.t, i.bolt.d)
  for (const y of [-b.tw / 2, b.tw / 2]) weld(s, [p.t, y, top - p.L], [p.t, y, top])
  s.dim([p.t, -p.b / 2, top - p.L], [p.t, -p.b / 2, top], [0, -90, 0], `L = ${mm(p.L)}`)
  s.dim([p.t, -i.gauge / 2, top], [p.t, i.gauge / 2, top], [0, 0, zTop - top + 70], `g = ${mm(i.gauge)}`)
  beamDim(s, b, p.t, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Bản đầu dầm' : 'End plate'} ${mm(p.b)} × ${mm(p.L)} × ${mm(p.t)}`, `${2 * i.rows} M${i.bolt.d} ${i.bolt.grade}, s = ${mm(i.pitch)}`, `${vi ? 'Hàn góc 2 phía bụng' : 'Fillets both sides of the web'} ${mm(i.weld.w)}`)
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}
function stiffenedSeat(i, vi) {
  const s = scene(); const { beam: b, seat: e } = i; const zTop = b.d + e.tp + e.L + 60; const zb = zTop - b.d; const lo = zb - e.tp
  const t = i.support.t; const w = Math.max(b.bf, e.b) + 160; s.box(-t, -w / 2, 0, t, w, zTop + 120, LIGHT)
  beam(s, b, i.gap, lengthOf(b.d), zTop); s.box(0, -e.b / 2, lo, e.W, e.b, e.tp, PLATE)
  prism(s, 'y', [[lo, 0], [lo, e.W], [lo - 0.25 * e.L, e.W], [lo - e.L, 0.3 * e.W], [lo - e.L, 0]], -e.t / 2, e.t / 2, PLATE)
  for (const y of [-e.t / 2, e.t / 2]) weld(s, [0, y, lo - e.L], [0, y, lo])
  for (const m of [-1, 1]) weld(s, [0, m * e.t / 2, lo], [0, m * (e.t / 2 + 0.2 * e.L), lo])
  s.dim([0, -e.t / 2, lo - e.L], [0, -e.t / 2, lo], [0, -e.b / 2 - 80, 0], `L = ${mm(e.L)}`)
  s.dim([0, -e.b / 2, lo], [e.W, -e.b / 2, lo], [0, -40, -e.L - 50], `W = ${mm(e.W)}`)
  beamDim(s, b, i.gap, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Sườn' : 'Stiffener'} ${mm(e.W)} × ${mm(e.L)} × ${mm(e.t)}`, `${vi ? 'Bản ngang' : 'Seat plate'} ${mm(e.b)} × ${mm(e.tp)}`, `${vi ? 'Hàn góc' : 'Fillet'} ${mm(i.weld.w)}`, `${vi ? 'Cấu kiện đỡ dày' : 'Support thickness'} ${mm(t)}`)
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}

// ---- moment connections to a column flange ----
const section = b => `${mm(b.d)} × ${mm(b.bf)} × ${mm(b.tf)} × ${mm(b.tw)}`
function beamDim(s, b, x0, zTop) { const x = x0 + lengthOf(b.d); s.dim([x, -b.bf / 2, zTop - b.d], [x, -b.bf / 2, zTop], [70, 0, 0], `d = ${mm(b.d)}`) }
function frame(s, i, vi) {
  const { beam: b, column: c } = i; const margin = Math.max(220, 0.5 * b.d); const zTop = b.d + margin; const x0 = 10; s.zTop = zTop
  if (!i.alone) column(s, c, 0, b.d + 2 * margin)
  if (c.stiff && !i.alone) for (const z of [zTop - b.tf / 2, zTop - b.d + b.tf / 2]) for (const m of [-1, 1]) { const w = Math.min(c.bs, (c.bf - c.tw) / 2); s.box(-c.d + c.tf, m > 0 ? c.tw / 2 : -c.tw / 2 - w, z - c.ts / 2, c.d - 2 * c.tf, w, c.ts, PLATE) }
  beam(s, b, x0, lengthOf(b.d), zTop)
  if (i.web) {
    const w = i.web; const top = zTop - (b.d - w.L) / 2; const first = top - (w.L - (w.rows - 1) * w.pitch) / 2
    s.box(0, -b.tw / 2 - w.t, top - w.L, w.a + w.leh, w.t, w.L, PLATE)
    for (let q = 0; q < w.rows; q++) bolt(s, 'y', first - q * w.pitch, w.a, -b.tw / 2 - w.t, b.tw / 2, i.bolt.d, true)
    for (const y of [-b.tw / 2 - w.t, -b.tw / 2]) weld(s, [0, y, top - w.L], [0, y, top])
  }
  beamDim(s, b, x0, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Cột' : 'Column'} ${section(c)}`)
  return { zTop, x0 }
}
function boltedFlangePlate(i, vi) {
  const s = scene(); const { beam: b, plate: p } = i; const { zTop } = frame(s, i, vi); const len = p.first + (p.rows - 1) * p.pitch + p.end
  for (const [z, up] of [[zTop, 1], [zTop - b.d - p.t, -1]]) {
    s.box(0, -p.b / 2, z, len, p.b, p.t, PLATE)
    for (let q = 0; q < p.rows; q++) for (const m of [-1, 1]) bolt(s, 'z', p.first + q * p.pitch, m * p.gauge / 2, up > 0 ? zTop - b.tf : zTop - b.d - p.t, up > 0 ? zTop + p.t : zTop - b.d + b.tf, i.bolt.d, up < 0)
    for (const dz of [0, p.t]) weld(s, [0, -p.b / 2, z + dz], [0, p.b / 2, z + dz])
  }
  s.dim([0, -p.b / 2, zTop + p.t], [len, -p.b / 2, zTop + p.t], [0, 0, 120], `${mm(len)}`)
  s.dim([len, -p.gauge / 2, zTop + p.t], [len, p.gauge / 2, zTop + p.t], [60, 0, 0], `g = ${mm(p.gauge)}`)
  s.legend.push(`${vi ? 'Bản nối cánh' : 'Flange plates'} ${mm(len)} × ${mm(p.b)} × ${mm(p.t)}`, `${vi ? 'Mỗi cánh' : 'Each flange'}: ${2 * p.rows} M${i.bolt.d} ${i.bolt.grade}, s = ${mm(p.pitch)}`, `${vi ? 'Bản bụng' : 'Web plate'} ${mm(i.web.L)} × ${mm(i.web.t)}, ${i.web.rows} M${i.bolt.d}`)
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}
function weldedFlangePlate(i, vi) {
  const s = scene(); const { beam: b, plate: p } = i; const { zTop } = frame(s, i, vi); const len = p.free + p.Lw
  for (const [z, face] of [[zTop, zTop], [zTop - b.d - p.t, zTop - b.d]]) {
    s.box(0, -p.b / 2, z, len, p.b, p.t, PLATE)
    const y = Math.min(p.b, b.bf) / 2
    for (const m of [-1, 1]) weld(s, [p.free, m * y, face], [len, m * y, face])
    if (p.across && p.b <= b.bf) weld(s, [len, -y, face], [len, y, face])
    for (const dz of [0, p.t]) weld(s, [0, -p.b / 2, z + dz], [0, p.b / 2, z + dz])
  }
  s.dim([p.free, -p.b / 2, zTop + p.t], [len, -p.b / 2, zTop + p.t], [0, 0, 80], `L_{w} = ${mm(p.Lw)}`)
  s.dim([len, -p.b / 2, zTop + p.t], [len, p.b / 2, zTop + p.t], [60, 0, 0], `b = ${mm(p.b)}`)
  s.legend.push(`${vi ? 'Bản nối cánh' : 'Flange plates'} ${mm(len)} × ${mm(p.b)} × ${mm(p.t)}`, `${vi ? 'Hàn góc vào cánh dầm' : 'Fillets to the beam flange'} ${mm(p.w)}`, `${vi ? 'Bản bụng' : 'Web plate'} ${mm(i.web.L)} × ${mm(i.web.t)}, ${i.web.rows} M${i.bolt.d}`)
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}

// ---- column bases ----
/** Upper part of the pedestal without the column and the plate: the top legs beside the anchors. */
function pedestalTop(i, vi) {
  const s = scene(); const { conc, rod, cage } = i; const { rods } = rodGrid(i); const X = conc.N / 2; const Y = conc.B / 2; const depth = Math.min(conc.h, Math.max(0.4 * Math.min(conc.N, conc.B), cage.legz + 5 * cage.db, 150)); const low = -depth
  drawCage(s, i, depth, rods); const up = conc.grout + i.plate.t
  const tip = Math.max(low, -rod.hef); for (const [x, y] of rods) { prism(s, 'z', hexagon(x, y, rod.d), tip, up, BOLT); if (tip > low) prism(s, 'z', hexagon(x, y, 1.6 * rod.d), tip, tip + 0.65 * rod.d, BOLT) }
  s.box(-X, -Y, low, conc.N, conc.B, depth, CONCRETE, { opacity: 0.18 })
  s.dim([-X, -Y, low], [X, -Y, low], [0, -0.14 * conc.B, 0], mm(conc.N)); s.dim([X, -Y, low], [X, Y, low], [0.14 * conc.N, 0, 0], mm(conc.B))
  s.legend.push(...cageText(i, vi), ...(cage.join === 'LAP' ? [] : [vi ? 'Đoạn màu hồng: mối hàn hai chân L' : 'Pink: weld of the two top legs']), `${vi ? 'Ẩn cột và bản đế' : 'Column and plate hidden'}${depth < conc.h ? (vi ? ', cắt bớt chiều sâu bệ' : ', pedestal cut short') : ''}`)
  return { title: vi ? 'Chân L ở đỉnh bệ và bu lông neo, mm' : 'Top legs of the pedestal bars and the anchors, mm', scene: s, view: { az: -60, el: 42 } }
}
function columnBase(i, vi) {
  const s = scene(); const { column: c, plate: p, conc, rod } = i; const hss = c.shape === 'HSS'; const cage = i.cage?.on ? i.cage : null; const grid = rodGrid(i); const depth = cage ? conc.h : Math.min(conc.h, Math.max(rod.hef + 120, 300))
  const z1 = conc.grout; const z2 = z1 + p.t; const H = cage ? Math.max(0.7 * c.d, 200) : Math.max(1.4 * c.d, 380)
  const legs = cage?.end === 'PAIR'; const glass = legs ? { opacity: 0.35 } : {} // the top legs lie right below the plate
  // Rods first: the concrete is drawn translucent so the embedded length stays visible.
  if (cage) drawCage(s, i, depth, grid.rods)
  for (const [x, y] of grid.rods) {
    s.line([x, y, -Math.min(rod.hef, depth - 20)], [x, y, z2], { color: BOLT, w: 3 })
    s.line([x - rod.d, y, -Math.min(rod.hef, depth - 20)], [x + rod.d, y, -Math.min(rod.hef, depth - 20)], { color: BOLT, w: 4 })
    prism(s, 'z', hexagon(x, y, 1.6 * rod.d), z2, z2 + 0.9 * rod.d, BOLT); prism(s, 'z', hexagon(x, y, 0.9 * rod.d), z2 + 0.9 * rod.d, z2 + 1.6 * rod.d, BOLT)
  }
  s.box(-conc.N / 2, -conc.B / 2, -depth, conc.N, conc.B, depth, CONCRETE, { opacity: cage ? 0.28 : 0.55 })
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.line([a * conc.N / 2, b * conc.B / 2, -depth], [a * conc.N / 2, b * conc.B / 2, 0])
  ;[[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k, ring) => { const [u, v] = ring[(k + 1) % 4]; for (const z of [0, -depth]) s.line([a * conc.N / 2, b * conc.B / 2, z], [u * conc.N / 2, v * conc.B / 2, z]) })
  if (conc.grout > 0) s.box(-p.N / 2, -p.B / 2, 0, p.N, p.B, conc.grout, GROUT, glass)
  s.box(-p.N / 2, -p.B / 2, z1, p.N, p.B, p.t, PLATE, glass)
  if (hss) { for (const m of [-1, 1]) { s.box(m > 0 ? c.d / 2 - c.tw : -c.d / 2, -c.bf / 2, z2, c.tw, c.bf, H, STEEL); s.box(-c.d / 2 + c.tw, m > 0 ? c.bf / 2 - c.tw : -c.bf / 2, z2, c.d - 2 * c.tw, c.tw, H, STEEL) } } else { for (const m of [-1, 1]) s.box(m > 0 ? c.d / 2 - c.tf : -c.d / 2, -c.bf / 2, z2, c.tf, c.bf, H, STEEL); s.box(-c.d / 2 + c.tf, -c.tw / 2, z2, c.d - 2 * c.tf, c.tw, H, STEEL) }
  if (i.lug) s.line([-i.lug.t / 2, -i.lug.b / 2, -i.lug.h], [-i.lug.t / 2, i.lug.b / 2, -i.lug.h], { color: BOLT, w: 3 })
  if (cage) { s.dim([-conc.N / 2, -conc.B / 2, -depth], [conc.N / 2, -conc.B / 2, -depth], [0, -0.14 * conc.B, 0], mm(conc.N)); s.dim([conc.N / 2, -conc.B / 2, -depth], [conc.N / 2, conc.B / 2, -depth], [0.14 * conc.N, 0, 0], mm(conc.B)) } else {
    s.dim([-p.N / 2, -p.B / 2, z1], [p.N / 2, -p.B / 2, z1], [0, -(conc.B - p.B) / 2 - 0.07 * conc.B, -z1], `N = ${mm(p.N)}`)
    s.dim([p.N / 2, -p.B / 2, z1], [p.N / 2, p.B / 2, z1], [(conc.N - p.N) / 2 + 0.07 * conc.N, 0, -z1], `B = ${mm(p.B)}`)
  }
  s.legend.push(`${vi ? 'Cột' : 'Column'} ${hss ? `HSS ${mm(c.d)} × ${mm(c.bf)} × ${mm(c.tw)}` : section(c)}`, `${vi ? 'Bản đế' : 'Base plate'} ${mm(p.N)} × ${mm(p.B)} × ${mm(p.t)}`, `${grid.n} ${vi ? 'neo' : 'rods'} M${rod.d}, h_{ef} = ${mm(rod.hef)}, ${grid.between ? `g = ${mm(p.g)}, p = ${mm(p.p)}` : `${vi ? 'hai hàng cách' : 'rows'} ${mm(2 * grid.f)}${vi ? '' : ' apart'}`}`, `${vi ? 'Bê tông' : 'Concrete'} ${mm(conc.N)} × ${mm(conc.B)}${depth < conc.h ? (vi ? ' (cắt bớt chiều sâu)' : ' (depth cut short)') : ''}`, ...(cage ? cageText(i, vi) : []))
  if (cage) cageDims(s, i)
  const whole = { title: vi ? 'Mô hình 3D của chân cột, mm' : '3D model of the column base, mm', scene: s, view: { az: -55, el: legs ? 32 : 22 } }
  return legs ? [{ ...whole, tab: vi ? 'Chân cột' : 'Column base' }, { ...pedestalTop(i, vi), tab: vi ? 'Chân L ở đỉnh bệ' : 'Top legs' }] : [whole]
}

// ---- joint of several beams on one column: each connection is drawn by its own model and turned into place ----
function beamColumnJoint(i, vi) {
  const s = scene(); const c = i.column; const on = SIDES.filter(k => active(i, k)); const moment = k => i[k.id].type.includes('moment') || i[k.id].type.endsWith('flange_plate')
  const high = Math.max(0, ...on.map(k => -i[k.id].drop)) + 200; const low = Math.max(...on.map(k => i[k.id].drop + i[k.id].beam.d)) + 200
  const own = scene(); column(own, c, -low, high + low); const shift = ([x, y, z]) => [x + c.d / 2, y, z]
  const put = (from, at, turn) => { for (const k of from.items) { if (k.label) continue; s.items.push({ ...k, points: k.points.map(at), ...(k.normal && { normal: turn(k.normal) }) }) } }
  put(own, shift, v => v)
  const levels = new Set(c.stiff ? on.filter(k => k.flange && moment(k)).flatMap(k => [i[k.id].drop + i[k.id].beam.tf / 2, i[k.id].drop + i[k.id].beam.d - i[k.id].beam.tf / 2]) : []); const drawn = []
  for (const y of [...levels].sort((a, b) => a - b)) { if (drawn.some(q => Math.abs(q - y) <= 50)) continue; drawn.push(y); const w = Math.min(c.bs, (c.bf - c.tw) / 2); for (const m of [-1, 1]) s.box(-c.d / 2 + c.tf, m > 0 ? c.tw / 2 : -c.tw / 2 - w, -y - c.ts / 2, c.d - 2 * c.tf, w, c.ts, PLATE) }
  const turns = { right: ([x, y, z]) => [x, y, z], left: ([x, y, z]) => [-x, -y, z], front: ([x, y, z]) => [y, -x, z], back: ([x, y, z]) => [-y, x, z] }
  for (const k of on) {
    const t = k.flange ? c.tf : c.tw; const face = (k.flange ? c.d : c.tw) / 2; const sub = MODELS[i[k.id].type]({ ...part(i, k), support: { t, Fy: c.Fy, Fu: c.Fu }, alone: true }, vi)[0].scene; const turn = turns[k.id]
    put(sub, ([x, y, z]) => turn([x + face, y, z - sub.zTop - i[k.id].drop]), turn)
    s.legend.push(`${vi ? k.name[0] : k.name[1]} ${section(i[k.id].beam)}`)
  }
  s.legend.unshift(`${vi ? 'Cột' : 'Column'} ${section(c)}`); if (c.td > 0) s.legend.push(`${vi ? 'Bản ốp bụng cột (không vẽ)' : 'Web doubler (not drawn)'} ${mm(c.td)}`)
  const r = on.find(k => k.flange); if (r) { const b = i[r.id].beam; const x = (r.id === 'right' ? 1 : -1) * (c.d / 2 + lengthOf(b.d)); const z = -i[r.id].drop; s.dim([x, -b.bf / 2, z - b.d], [x, -b.bf / 2, z], [x > 0 ? 70 : -70, 0, 0], `d = ${mm(b.d)}`) }
  return [{ title: vi ? 'Mô hình 3D của nút, mm' : '3D model of the joint, mm', scene: s, view: { az: -50, el: 24 } }]
}

const ALL = { beam_column_joint: beamColumnJoint, shear_tab: shearTab, shear_end_plate: shearEndPlate, stiffened_seat: stiffenedSeat, bolted_flange_plate: boltedFlangePlate, welded_flange_plate: weldedFlangePlate, simple_base: columnBase, moment_base: columnBase, shear_lug: columnBase, ...MORE,
  adhesive_anchor: adhesiveAnchor, stiffened_base: stiffenedBase, embedded_plate: embeddedPlate, flush_end_plate: flushEndPlate, flange_angle_moment: flangeAngleMoment, partially_restrained: partiallyRestrained, double_tee_moment: doubleTeeMoment, haunched_frame_joint: haunchedKnee, hss_splice: hssSplice, hss_through_plate: hssThroughPlate, hss_face_bolted: hssFaceBolted, truss_node: trussNode, cross_brace: crossBrace, crane_rail_attachment: craneRail, facade_attachment: facadeAttachment }
/** A field hidden by another choice can be empty: it counts as 0 so the figure never holds an invalid number. */
const clean = v => (v === null || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)
export const MODELS = Object.fromEntries(Object.entries(ALL).map(([id, model]) => [id, (input, vi) => model(clean(input), vi)]))
export const hasModel = id => Boolean(MODELS[id])
export { VIEW, beam, beamDim, bolt, column, frame, hexagon, lengthOf, prism, section, support, weld }
/** Draws a model in the given view. Text is larger than in the wind figures and there is no ground under a joint. */
export function draw(model, view = {}, size = {}) {
  const f = render(model, { ...VIEW, ...view }, { ...size, ground: false, font: FONT })
  for (const shape of f.shapes) if (shape[0] === 'text') shape[1]['font-size'] = FONT
  return f
}
