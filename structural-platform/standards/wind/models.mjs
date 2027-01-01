/** 3D figures of the wind calculators, drawn to scale from the entered dimensions. MODELS[id](input, geometry, vi) lists { title, scene }. */
import { add, centroid, clip, normalOf, scene } from './scene.mjs'
import { MUTED, ROOF, WALL, local } from './figure.mjs'
import { hipStrips, layoutOf, roofPlan } from './cladding.mjs'
import { HIGH, LOW_ROOFS, slopeFigure } from './cladding-data.mjs'
import { flatRoof, leewardWall } from './directional.mjs'
import { CASE_B, caseA } from './low-rise.mjs'
import { velocityQuiet } from './common.mjs'
import { roofFace } from './sap-loads.mjs'

const RAD = Math.PI / 180; const OFF = '#e8edf2'
const m = (v, vi) => `${local(v, vi)} m`; const kPa = (v, vi) => local(v, vi)

// ---- buildings ----
/** Walls and roof faces of a building D × W with its eaves at `he`. Mono slopes fall from y = 0 when `highFirst`, else rise from it. Several modules repeat along y. */
export function building({ W, D, roof, he, theta = 0, run = 0, highFirst = false, modules = 1 }) {
  const tan = Math.tan(theta * RAD); const least = Math.min(W, D); const mono = ['mono', 'sawtooth'].includes(roof)
  const top = he + tan * (mono ? D : roof === 'mansard' ? run : roof === 'hip' ? least / 2 : roof === 'gable' ? D / 2 : 0); const walls = []; const roofs = []; const all = D * modules
  const side = (name, y, z, out) => walls.push({ name, ring: [[0, 0], [W, 0], [W, z], [0, z]], at: (u, v) => [u, y, v], normal: [0, out, 0] })
  side('front', 0, mono && highFirst ? top : he, -1); side('back', all, mono && !highFirst ? top : he, 1)
  for (let n = 0; n < modules; n += 1) {
    const y = n * D; const profile = mono ? [[0, highFirst ? top : he], [D, highFirst ? he : top]] : roof === 'gable' && top > he ? [[0, he], [D / 2, top], [D, he]] : [[0, he], [D, he]]
    for (const [name, x, out] of [['end0', 0, -1], ['end1', W, 1]]) walls.push({ name, module: n, ring: [[y, 0], [y + D, 0], ...profile.map(([u, z]) => [y + u, z]).reverse()], at: (u, v) => [x, u, v], normal: [out, 0, 0] })
    const add3 = (name, points) => roofs.push({ name, module: n, points: points.map(([a, b, c]) => [a, y + b, c]) })
    if (roof === 'hip' && top > he) {
      const r = least / 2; const [P, Q] = W >= D ? [[r, D / 2, top], [W - r, D / 2, top]] : [[W / 2, r, top], [W / 2, D - r, top]]; const c = [[0, 0, he], [W, 0, he], [W, D, he], [0, D, he]]
      if (W >= D) { add3('front', W > D ? [c[0], c[1], Q, P] : [c[0], c[1], P]); add3('back', W > D ? [c[2], c[3], P, Q] : [c[2], c[3], P]); add3('end0', [c[3], c[0], P]); add3('end1', [c[1], c[2], Q]) } else { add3('front', [c[0], c[1], P]); add3('back', [c[2], c[3], Q]); add3('end0', [c[3], c[0], P, Q]); add3('end1', [c[1], c[2], Q, P]) }
    } else if (roof === 'mansard' && top > he) {
      const o = [[0, 0, he], [W, 0, he], [W, D, he], [0, D, he]]; const i = [[run, run, top], [W - run, run, top], [W - run, D - run, top], [run, D - run, top]]
      ;['front', 'end1', 'back', 'end0'].forEach((name, k) => add3(name, [o[k], o[(k + 1) % 4], i[(k + 1) % 4], i[k]])); add3('top', i)
    } else profile.slice(1).forEach(([v, z], k) => add3(profile.length > 2 && k ? 'back' : 'front', [[0, profile[k][0], profile[k][1]], [W, profile[k][0], profile[k][1]], [W, v, z], [0, v, z]]))
    if (n && mono) walls.push({ name: 'step', ring: [[0, he], [W, he], [W, top], [0, top]], at: (u, v) => [u, y, v], normal: [0, highFirst ? -1 : 1, 0] })
  }
  return { W, D: all, he, high: mono && highFirst, top, theta, walls, roofs, roof: top > he ? roof : 'flat', profileMid: D / 2 }
}
/** Lifts plan or wall pieces onto a surface; returns the 3D pieces. */
const onWall = (wall, piece) => clip(piece, wall.ring).map(([u, v]) => wall.at(u, v))
function onRoof(face, piece) {
  const n = normalOf(face.points); const o = face.points[0]
  return clip(piece, face.points.map(p => [p[0], p[1]])).map(([x, y]) => [x, y, o[2] - (n[0] * (x - o[0]) + n[1] * (y - o[1])) / n[2]])
}
const rect = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]]
const outward = (normal, points) => { const n = normalOf(points); return normal ?? (n[2] < 0 ? n.map(v => -v) : n) }
/** Draws the building, then the zone pieces [{ on, name, piece }] in order; a zone is named once per surface, on its largest piece. */
function drawBuilding(s, b, pieces, colors, names = {}, all = false) {
  for (const w of b.walls) s.face(w.ring.map(([u, v]) => w.at(u, v)), WALL)
  for (const r of b.roofs) s.face(r.points, ROOF)
  const labels = new Map()
  for (const { on, name, piece } of pieces) {
    const roof = Boolean(on.points); const p = roof ? onRoof(on, piece) : onWall(on, piece); if (p.length < 3) continue
    s.face(p, colors[name], { edge: false }); p.forEach((q, k) => s.line(q, p[(k + 1) % p.length], { color: MUTED, w: 0.6 }))
    const box = [0, 1, 2].map(k => Math.max(...p.map(q => q[k])) - Math.min(...p.map(q => q[k]))).sort((x, y) => y - x); const weight = box[1]
    const key = `${b.walls.indexOf(on)}/${b.roofs.indexOf(on)}/${name}`; if (!(labels.get(key)?.weight >= weight)) labels.set(key, { weight, at: centroid(p), normal: outward(on.normal, p), name })
  }
  const span = Math.hypot(b.W, b.D, b.top)
  for (const l of labels.values()) if (all || l.weight > (0.016 + 0.009 * (names[l.name] ?? l.name).length) * span) s.label(l.at, l.normal, names[l.name] ?? l.name)
}
/** Main dimensions of a building: plan, heights, slope. `h` is the mean roof height used in the calculation. */
function dimension(s, b, { h, hp, D = b.D, W = b.W, names = ['D', 'W'] }, vi) {
  const { top, he } = b; const pitched = top > he; const gable = b.roof === 'gable'; const t = b.theta
  s.legend.push(`${names[0]} = ${m(D, vi)}`, `${names[1]} = ${m(W, vi)}`, ...(pitched ? [`h_{e} = ${m(he, vi)}`, `h_{r} = ${m(top, vi)}`] : []), `h = ${m(h, vi)}`, ...(pitched ? [`θ = ${local(t, vi, 1)}°`] : []), ...(hp ? [`h_{p} = ${m(hp, vi)}`] : []))
  s.dimsBy(({ sx, sy, off, near }) => {
    const far = sy > 0 ? 0 : b.D; const other = sx > 0 ? 0 : b.W; const x = near.x; const y = near.y; const lowSide = z => b.walls.some(w => w.name === (z === 0 ? 'front' : 'back') && w.ring[2][1] > he + 1e-6)
    const rows = [{ p: [x, 0, 0], q: [x, b.D, 0], out: [sx * 1.3 * off, 0, 0], text: `${names[0]} = ${m(b.D, vi)}` }, { p: [0, y, 0], q: [b.W, y, 0], out: [0, sy * 1.3 * off, 0], text: `${names[1]} = ${m(b.W, vi)}` }]
    const up = (px, py, z, out, text) => rows.push({ p: [px, py, 0], q: [px, py, z], out, text })
    const left = k => [-sx * k * off, 0, 0]; const lowNear = pitched && lowSide(far) // the eave of a monoslope is on one side only
    if (pitched) up(...(lowNear ? [other, y, he, left(1)] : [x, far, he, [0, -sy * off, 0]]), 'h_{e}')
    if (pitched) { const ridge = b.roof === 'gable' || b.roof === 'hip' || b.roof === 'mansard' ? b.profileMid : far; const end = far ? b.D + 2.1 * off : -2.1 * off; rows.push({ p: [x, end, 0], q: [x, end, top], out: [0, 0, 0], text: 'h_{r}', lead: [x, b.roof === 'gable' ? ridge : far, top] }) }
    rows.push({ p: [other, y, 0], q: [other, y, h], out: left(lowNear ? 2.1 : 1), text: 'h' })
    if (hp) rows.push({ p: [other, y, 0], q: [other, y, hp], out: left(lowNear ? 3.2 : 2.1), text: 'h_{p}' })
    return rows
  })
  if (gable && 0.3 * 2 * b.profileMid * Math.tan(t * RAD) > 0.035 * Math.hypot(b.W, b.D)) for (const [x, out] of [[0, -1], [b.W, 1]]) for (const w of b.walls.filter(k => k.name === (x ? 'end1' : 'end0'))) {
    const y0 = w.ring[0][0]; const D1 = 2 * b.profileMid; const r = 0.3 * D1
    for (const [y, d] of [[y0, 1], [y0 + D1, -1]]) { s.line([x, y, he], [x, y + d * r * 1.25, he], { color: MUTED, w: 0.8 }); let last = [x, y + d * r, he]; for (let k = 1; k <= 6; k += 1) { const a = t * RAD * k / 6; const p = [x, y + d * r * Math.cos(a), he + r * Math.sin(a)]; s.line(last, p, { color: MUTED, w: 0.8 }); last = p } s.label([x, y + d * r * 0.78, he + r * 0.78 * Math.tan(t * RAD / 2)], [out, 0, 0], 'θ', { 'font-weight': 400 }) }
  }
}
/** Dimension of an edge strip along the long side, at the end x = W or from the corner of the end wall. */
const stripAlong = (s, b, width, text) => s.dimsBy(({ sy, off, near }) => [{ p: [b.W - width, near.y, 0], q: [b.W, near.y, 0], out: [0, sy * 0.42 * off, 0], text }])
function parapet(s, b, hp) {
  const color = '#93a5bb'; const o = { opacity: 0.45 }
  for (const w of b.walls.filter(k => k.name !== 'step')) {
    const edge = w.ring.slice(2); const flat = Math.max(...edge.map(p => p[1]))
    if (hp <= Math.min(...edge.map(p => p[1])) + 1e-6) continue
    if (hp >= flat) { s.face([...edge, [edge.at(-1)[0], hp], [edge[0][0], hp]].map(([u, v]) => w.at(u, v)), color, o); continue }
    edge.slice(1).forEach((q, k) => { const p = edge[k]; const [low, high] = p[1] < q[1] ? [p, q] : [q, p]; if (low[1] >= hp) return; const t = (hp - low[1]) / (high[1] - low[1]); s.face([low, [low[0] + t * (high[0] - low[0]), hp], [low[0], hp]].map(([u, v]) => w.at(u, v)), color, o) })
  }
}
const wall = (b, name) => b.walls.filter(w => w.name === name); const faces = (b, ...names) => b.roofs.filter(r => names.includes(r.name))
const WIND_TEXT = vi => (vi ? 'Gió' : 'Wind')

// ---- Chapter 28 ----
const PAIR = { 1: '#f3d3c8', 2: '#cfe0f0', 3: '#b3cce3', 4: '#dfe5d8', 5: '#f3d3c8', 6: '#dfe5d8', 7: '#bfe0dc', 8: '#a3cfca', 9: '#e9e3cf', '1E': '#e09a84', '2E': '#7fabd3', '3E': '#5f90bd', '4E': '#a9b896', '5E': '#e09a84', '6E': '#a9b896' }
/** Zones of Fig. 28.4-1 for the windward corner x = W, y = 0. */
function envelopeModels(i, g, vi) {
  const flat = i.roof === 'flat'; const b = building({ ...i, theta: flat ? 0 : g.theta }); const far = 2 * Math.hypot(b.W, b.D) + b.top
  return ['A', 'B'].map(load => {
    const s = scene(); const C = load === 'A' ? caseA(g.theta) : CASE_B; const pieces = []
    const strip = (on, name) => pieces.push({ on, name, piece: rect(0, -far, b.W, 3 * far) }, { on, name: `${name}E`, piece: rect(b.W - 2 * g.a, -far, 2 * g.a, 3 * far) })
    strip(wall(b, 'front')[0], '1'); strip(wall(b, 'back')[0], '4')
    for (const r of b.roofs) if (b.roof === 'flat') pieces.push({ on: r, name: '2', piece: rect(0, 0, b.W, b.D / 2) }, { on: r, name: '3', piece: rect(0, b.D / 2, b.W, b.D / 2) }, { on: r, name: '2E', piece: rect(b.W - 2 * g.a, 0, 2 * g.a, b.D / 2) }, { on: r, name: '3E', piece: rect(b.W - 2 * g.a, b.D / 2, 2 * g.a, b.D / 2) })
      else if (r.name === 'front') strip(r, '2'); else if (r.name === 'back') strip(r, '3')
      else { pieces.push({ on: r, name: r.name === 'end1' ? '2E' : '2', piece: rect(-far, -far, 3 * far, far + b.D / 2) }, { on: r, name: r.name === 'end1' ? '3E' : '3', piece: rect(-far, b.D / 2, 3 * far, far) }) }
    if (load === 'B') for (const [end, name] of [['end1', '5'], ['end0', '6']]) pieces.push({ on: wall(b, end)[0], name, piece: rect(0, 0, b.D, far) }, { on: wall(b, end)[0], name: `${name}E`, piece: rect(0, 0, g.a, far) })
    drawBuilding(s, b, pieces, PAIR); if (i.hasParapet) parapet(s, b, i.hp)
    dimension(s, b, { h: g.h, hp: i.hasParapet && i.hp }, vi); s.legend.push(`a = ${m(g.a, vi)}`); stripAlong(s, b, 2 * g.a, '2a')
    if (load === 'B') s.dimsBy(({ sx, off, near }) => [{ p: [near.x, 0, 0], q: [near.x, g.a, 0], out: [sx * 0.42 * off, 0, 0], text: 'a' }])
    s.wind(load === 'A' ? [0, 1] : [-1, 0], WIND_TEXT(vi))
    for (const z of load === 'A' ? ['1', '2', '3', '4'] : ['1', '2', '3', '4', '5', '6']) for (const n of [z, `${z}E`]) s.zone(`${vi ? 'Vùng' : 'Zone'} ${n}`, PAIR[n], kPa(g.q * C[n], vi))
    return { title: vi ? `${load === 'A' ? 'Trường hợp A, gió vuông góc đỉnh mái' : 'Trường hợp B, gió song song đỉnh mái'}: vùng áp lực theo Hình 28.4-1 tại một góc đón gió; số bên phải là q_{h}GC_{pf} (kPa)` : `${load === 'A' ? 'Load case A, wind normal to the ridge' : 'Load case B, wind parallel to the ridge'}: zones of Fig. 28.4-1 for one windward corner; the numbers are q_{h}GC_{pf} (kPa)`, tab: vi ? `Trường hợp ${load}` : `Case ${load}`, scene: s }
  })
}
const PROJECTED = { A: '#e09a84', C: '#f3d3c8', E: '#7fabd3', F: '#5f90bd', G: '#cfe0f0', H: '#b3cce3', 'B, E': '#7fabd3', 'D, G': '#cfe0f0' }
function projectedModels(i, g, vi) {
  const b = building({ ...i, theta: i.roof === 'flat' ? 0 : g.theta }); const far = 2 * Math.hypot(b.W, b.D) + b.top; const flat = b.roof === 'flat'
  return ['A', 'B'].map(load => {
    const s = scene(); const pieces = []; const across = load === 'A'; const [e, n] = across && !flat ? ['B, E', 'D, G'] : ['E', 'G']
    const w = wall(b, across ? 'front' : 'end1')[0]; pieces.push({ on: w, name: 'C', piece: rect(-far, 0, 3 * far, far) }, { on: w, name: 'A', piece: across ? rect(b.W - 2 * g.a, 0, 2 * g.a, far) : rect(0, 0, g.a, far) })
    for (const r of b.roofs) pieces.push({ on: r, name: n, piece: rect(0, 0, b.W, b.D / 2) }, { on: r, name: 'H', piece: rect(0, b.D / 2, b.W, b.D / 2) }, { on: r, name: e, piece: rect(b.W - 2 * g.a, 0, 2 * g.a, b.D / 2) }, { on: r, name: 'F', piece: rect(b.W - 2 * g.a, b.D / 2, 2 * g.a, b.D / 2) })
    drawBuilding(s, b, pieces, PROJECTED); dimension(s, b, { h: g.h }, vi); s.legend.push(`a = ${m(g.a, vi)}`); stripAlong(s, b, 2 * g.a, '2a'); if (!across) s.dimsBy(({ sx, off, near }) => [{ p: [near.x, 0, 0], q: [near.x, g.a, 0], out: [sx * 0.42 * off, 0, 0], text: 'a' }]); s.wind(across ? [0, 1] : [-1, 0], WIND_TEXT(vi))
    for (const z of ['A', 'C', e, n, 'F', 'H']) s.zone(`${vi ? 'Vùng' : 'Zone'} ${z}`, PROJECTED[z])
    return { title: vi ? `Trường hợp ${load}: vùng áp lực theo Hình 28.6-1 tại một góc đón gió. A đến D tác dụng lên hình chiếu đứng, E đến H lên hình chiếu bằng` : `Case ${load}: zones of Fig. 28.6-1 for one windward corner. A to D act on the vertical projection, E to H on the plan`, tab: vi ? `Trường hợp ${load}` : `Case ${load}`, scene: s }
  })
}

// ---- Chapter 27 ----
const SURFACE = { ww: '#eda893', lw: '#a9b896', side: '#dfe5d8', rw: '#7fabd3', rl: '#b3cce3', top: '#cfe0f0', s0: '#5f90bd', s1: '#8fb4d8', s2: '#b9d2e8', s3: '#dbe8f4' }
/** Surfaces named by the wind. `along` is 'y' or '-x'; the roof is split in strips from the windward edge unless `sloped`. */
function windModel({ b, along, strips, sloped, h, hp, title, tab, names, values, extra = [] }, vi) {
  const s = scene(); const pieces = []; const far = 2 * Math.hypot(b.W, b.D) + b.top; const all = rect(-far, -far, 4 * far, 4 * far); const [ww, lw, sides] = { y: ['front', 'back', ['end0', 'end1']], '-y': ['back', 'front', ['end0', 'end1']], '-x': ['end1', 'end0', ['front', 'back']] }[along]
  const put = (list, name) => list.forEach(on => pieces.push({ on, name, piece: all })); put(wall(b, ww), 'ww'); put(wall(b, lw), 'lw'); sides.forEach(n => put(wall(b, n), 'side'))
  if (sloped) { const mono = b.roof === 'mono'; put(faces(b, mono ? 'front' : ww), sloped === 'lee' ? 'rl' : 'rw'); if (!mono) put(faces(b, lw), 'rl'); put(faces(b, 'top'), 'rl') }
  const banded = sloped ? b.roofs.filter(r => sides.includes(r.name)) : b.roofs; const L = along === '-x' ? b.W : b.D
  strips.forEach(({ from, to }, k) => banded.forEach(on => pieces.push({ on, name: `s${k}`, piece: along === '-x' ? rect(b.W - to, -far, to - from, 3 * far) : rect(-far, along === 'y' ? from : b.D - to, 3 * far, to - from) })))
  drawBuilding(s, b, pieces, SURFACE, names); if (hp) parapet(s, b, hp)
  dimension(s, b, { h, hp }, vi); s.legend.push(...extra)
  const shown = new Set(pieces.filter(p => (p.on.points ? onRoof(p.on, p.piece) : onWall(p.on, p.piece)).length > 2).map(p => p.name))
  if (banded.length) s.dimsBy(({ sx, sy, off, near }) => strips.slice(0, 2).filter(t => t.to < L - 1e-6 || t.from === 0).map(({ from, to }, k) => (along === '-x' ? { p: [b.W - to, near.y, 0], q: [b.W - from, near.y, 0], out: [0, sy * 0.42 * off, 0], text: names[`d${k}`] ?? '' } : { p: [near.x, along === 'y' ? from : b.D - to, 0], q: [near.x, along === 'y' ? to : b.D - from, 0], out: [sx * 0.42 * off, 0, 0], text: names[`d${k}`] ?? '' })))
  s.wind({ y: [0, 1], '-y': [0, -1], '-x': [-1, 0] }[along], WIND_TEXT(vi))
  for (const k of Object.keys(SURFACE)) if (shown.has(k)) s.zone(names[`${k}Long`] ?? names[k], SURFACE[k], values[k] === undefined ? '' : kPa(values[k], vi))
  return { title, tab, scene: s, ...(along === '-y' && { view: { az: 125 } }) }
}
const directionalNames = vi => ({ ww: vi ? 'Đón gió' : 'Windward', lw: vi ? 'Khuất gió' : 'Leeward', side: vi ? 'Bên' : 'Side', rw: vi ? 'Mái đón' : 'Windward', rl: vi ? 'Mái khuất' : 'Leeward', wwLong: vi ? 'Tường đón gió' : 'Windward wall', lwLong: vi ? 'Tường khuất gió' : 'Leeward wall', sideLong: vi ? 'Tường bên' : 'Side wall', rwLong: vi ? 'Mái đón gió' : 'Windward roof', rlLong: vi ? 'Mái khuất gió' : 'Leeward roof', s0: '0–h/2', s1: 'h/2–h', s2: 'h–2h', s3: '> 2h', d0: 'h/2', d1: 'h/2' })
function directionalModels(i, g, vi) {
  const { s, qh } = g; const b = building({ ...i, theta: s.theta, run: i.run }); const flat = i.roof === 'flat' || s.theta < 10
  const text = { normal: ['Gió vuông góc đỉnh mái', 'Wind normal to the ridge'], parallel: ['Gió song song đỉnh mái', 'Wind parallel to the ridge'], low: ['Gió vào phía mái thấp', 'Wind toward the low eave'], high: ['Gió vào phía mái cao', 'Wind toward the high eave'], x: ['Gió theo phương D', 'Wind along D'], y: ['Gió theo phương W', 'Wind along W'] }
  return Object.entries(g.totals).map(([d, t]) => {
    const along = d === 'high' ? '-y' : ['parallel', 'y'].includes(d) ? '-x' : 'y'; const sloped = !flat && d !== 'parallel' && (i.roof === 'mono' ? (d === 'high' ? 'lee' : true) : true); const strips = flatRoof(s.h, t.L); const G = t.g.G; const p = g.drawn[d] ?? {}
    const top = d === 'high' ? s.top : i.he; const values = { ww: 0.8 * G * velocityQuiet(i, Math.max(top, 1)).q, lw: qh * G * leewardWall(t.L / t.B), side: -0.7 * qh * G, rw: p.ww, rl: p.lw || undefined }
    strips.forEach((k, n) => { values[`s${n}`] = qh * G * k.Cp })
    return windModel({ b, along, strips, sloped, h: s.h, hp: i.hasParapet && ['flat', 'gable', 'hip'].includes(i.roof) && i.hp, names: directionalNames(vi), values, tab: text[d][vi ? 0 : 1], title: vi ? `${text[d][0]}: bề mặt và dải mái theo Hình 27.4-1; số bên phải là áp lực ngoài qGC_{p} (kPa), tường đón gió tại mép mái` : `${text[d][1]}: surfaces and roof strips of Fig. 27.4-1; the numbers are the external pressure qGC_{p} (kPa), windward wall at the eave`, extra: [`L = ${m(t.L, vi)}`, `B = ${m(t.B, vi)}`] }, vi)
  })
}
/** The simplified tables take the mean height, so the eave is set back from it. The mansard strips have no entered width and are drawn at a sixth of the plan. */
const eaveOf = (h, rise, theta) => (theta <= 10 ? h : Math.max(h - rise / 2, 0.15 * h))
function directionalTableModels(i, g, vi) {
  const theta = i.roof === 'flat' ? 0 : i.theta; const run = Math.min(i.D, i.W) / 6; const rise = Math.tan(theta * RAD) * ({ mono: i.D, mansard: run, flat: 0 }[i.roof] ?? Math.min(i.D, i.W) / 2); const b = building({ ...i, he: eaveOf(i.h, rise, theta), theta, run }); const zone = vi ? 'Vùng' : 'Zone'
  const names = { ww: vi ? 'Tường' : 'Wall', lw: '', side: '', rw: '1', rl: '2', s0: '3', s1: '4', s2: '5', wwLong: vi ? 'Tường, p thực' : 'Walls, net p', lwLong: vi ? 'Tường khuất gió' : 'Leeward wall', sideLong: vi ? 'Tường bên' : 'Side wall', rwLong: `${zone} 1`, rlLong: `${zone} 2`, s0Long: `${zone} 3`, s1Long: `${zone} 4`, s2Long: `${zone} 5`, d0: 'h/2', d1: 'h/2' }
  const note = i.roof === 'mansard' ? (vi ? ' Bề rộng phần mái dốc chỉ minh họa.' : ' The width of the sloped strips is indicative.') : ''
  return [['y', ['Gió theo phương D', 'Wind along D']], ['-x', ['Gió theo phương W', 'Wind along W']]].map(([along, text]) => {
    const L = along === 'y' ? i.D : i.W; const strips = [[0, 0.5], [0.5, 1], [1, Infinity]].map(([a, c]) => ({ from: a * i.h, to: Math.min(c * i.h, L) })).filter(k => k.from < L - 1e-9)
    return windModel({ b, along, strips, sloped: theta >= 10 && (along === 'y' || i.roof === 'mansard' || i.roof === 'hip') && i.roof !== 'flat', h: i.h, hp: i.hasParapet && i.hp, names, values: {}, tab: text[vi ? 0 : 1], title: vi ? `${text[0]}: vùng mái theo Bảng 27.6-2.${note}` : `${text[1]}: roof zones of Table 27.6-2.${note}` }, vi)
  })
}

// ---- Chapter 30 ----
const CLAD = { 1: '#e4edf5', 2: '#a9c6e0', "2'": '#7fa8cf', 3: '#dba878', "3'": '#c98a52', 4: '#e6ebdf', 5: '#b5c29f' }
function claddingModel({ b, a, plan, h, hp, title, single, names, extra = [] }, vi) {
  const s = scene(); const pieces = []; const far = b.top + 1
  for (const r of b.roofs) for (const [name, piece] of plan(r)) pieces.push({ on: r, name, piece })
  for (const w of b.walls.filter(k => k.name !== 'step')) {
    const end = w.name.startsWith('end'); const L = end ? b.D : b.W; pieces.push({ on: w, name: '4', piece: rect(0, 0, L, far) }); pieces.push({ on: w, name: '5', piece: rect(0, 0, a, far) }, { on: w, name: '5', piece: rect(L - a, 0, a, far) })
  }
  drawBuilding(s, b, pieces, CLAD); if (hp) parapet(s, b, hp)
  dimension(s, b, { h, hp, names }, vi); if (single) s.legend[0] = `D = ${m(single, vi)}`; s.legend.push(`a = ${m(a, vi)}`, ...extra); stripAlong(s, b, a, 'a')
  for (const z of [...new Set(pieces.map(p => p.name))].sort()) s.zone(`${vi ? 'Vùng' : 'Zone'} ${z}`, CLAD[z])
  return [{ title, scene: s, view: { el: 34, ...(b.high && { az: 125 }) } }]
}
/** Plan pieces of a roof layout, moved to its module. */
function planPieces(layout, W, D, a, y = 0) {
  const list = roofPlan(layout, W, D, a).map(([name, u, v, w, d]) => [name, rect(u, v, w, d)])
  if (layout === 'rings') { const ring = (name, k) => [[name, rect(k, k, W - 2 * k, a)], [name, rect(k, D - k - a, W - 2 * k, a)], [name, rect(k, k + a, a, D - 2 * k - 2 * a)], [name, rect(W - k - a, k + a, a, D - 2 * k - 2 * a)]]; list.splice(0, 2, ...ring('3', 0), ...ring('2', a)) }
  if (layout === 'hip') { const { strips, corners } = hipStrips(W, D, a); list.push(...strips.map(p => ['2', p]), ...corners.map(p => ['3', p])) }
  return list.filter(([, p]) => p[1][0] - p[0][0] > 1e-9 || p.length > 4).map(([name, p]) => [name, p.map(([u, v]) => [u, v + y])])
}
function claddingLowModels(i, g, vi) {
  const ref = vi ? g.set.ref.replace('Fig.', 'Hình') : g.set.ref
  if (i.roof === 'stepped') {
    // Fig. 30.4-3 with the upper part over half of the width; the lower roof has no edge zone at the upper wall.
    const low = i.h - i.h1; const half = i.D / 2; const a = g.a; const lower = building({ W: i.W, D: half, roof: 'flat', he: low }); const upper = building({ W: i.W, D: half, roof: 'flat', he: i.h }); const move = w => ({ ...w, at: (u, v) => add(w.at(u, v), [0, half, 0]) })
    const walls = [...lower.walls.filter(w => w.name !== 'back'), ...upper.walls.map(move)]; const roofs = [...lower.roofs, ...upper.roofs.map(r => ({ ...r, points: r.points.map(p => add(p, [0, half, 0])), up: true }))]
    const b = { ...upper, D: i.D, walls: walls.map(w => (w.name.startsWith('end') ? { ...w, ends: true } : w)), roofs }
    const s = scene(); const pieces = []; const W = i.W
    for (const r of roofs) pieces.push(...(r.up ? planPieces('edge', W, half, a, half) : [['1', rect(0, 0, W, half)], ['2', rect(0, 0, W, a)], ['2', rect(0, 0, a, half)], ['2', rect(W - a, 0, a, half)], ['3', rect(0, 0, a, a)], ['3', rect(W - a, 0, a, a)]]).map(([name, piece]) => ({ on: r, name, piece })))
    for (const w of b.walls) { const L = w.ends ? half : W; pieces.push({ on: w, name: '4', piece: rect(0, 0, L, 2 * i.h) }); if (!w.ends) pieces.push({ on: w, name: '5', piece: rect(0, 0, a, 2 * i.h) }, { on: w, name: '5', piece: rect(W - a, 0, a, 2 * i.h) }) }
    for (const w of b.walls.filter(k => k.ends)) { const upperPart = w.ring[2][1] > low + 1e-6; pieces.push({ on: w, name: '5', piece: upperPart ? rect(half - a, 0, a, 2 * i.h) : rect(0, 0, a, 2 * i.h) }) }
    drawBuilding(s, b, pieces, CLAD); dimension(s, b, { h: i.h }, vi); s.legend.push(`h_{1} = ${m(i.h1, vi)}`, `a = ${m(a, vi)}`); stripAlong(s, b, a, 'a')
    s.dimsBy(({ sx, off }) => [{ p: [sx > 0 ? 0 : W, half, low], q: [sx > 0 ? 0 : W, half, i.h], out: [-sx * 0.7 * off, 0, 0], text: 'h1' }]); for (const z of ['1', '2', '3', '4', '5']) s.zone(`${vi ? 'Vùng' : 'Zone'} ${z}`, CLAD[z])
    return [{ title: vi ? `Vùng bao che theo Hình 30.4-1, ${ref} và Hình 30.4-3; bề rộng phần mái cao chỉ minh họa` : `Cladding zones of Fig. 30.4-1, ${ref} and Fig. 30.4-3; the width of the upper part is indicative`, scene: s, view: { el: 34 } }]
  }
  const modules = ['multispan', 'sawtooth'].includes(i.roof) ? 3 : 1; const roof = i.roof === 'multispan' ? 'gable' : i.roof; const layout = layoutOf(i.roof, g.set)
  const rise = Math.tan(i.theta * RAD) * (['mono', 'sawtooth'].includes(roof) ? i.D : Math.min(i.D, roof === 'hip' ? i.W : i.D) / 2)
  const b = building({ W: i.W, D: i.D, roof, he: i.slopeBy === 'ridge' ? i.he : eaveOf(i.h, rise, i.theta), theta: i.theta, highFirst: true, modules })
  return claddingModel({ b, a: g.a, plan: r => planPieces(layout, i.W, i.D, g.a, r.module * i.D), h: i.h, hp: i.hasParapet && i.hp, single: modules > 1 && i.D, title: vi ? `Vùng bao che trên tường (Hình 30.4-1) và mái (${ref})${modules > 1 ? '; vẽ ba nhịp để minh họa' : ''}` : `Cladding zones of the walls (Fig. 30.4-1) and the roof (${ref})${modules > 1 ? '; three spans are drawn' : ''}` }, vi)
}
const simpleCladding = (roof, layout, ref) => (i, g, vi) => {
  const type = roof(i); const theta = type === 'flat' ? 0 : i.theta ?? 14; const rise = Math.tan(theta * RAD) * (type === 'mono' ? i.D : Math.min(i.D, i.W) / 2); const b = building({ W: i.W, D: i.D, roof: type, he: i.slopeBy === 'ridge' ? i.he : eaveOf(i.h, rise, theta), theta, highFirst: true }); const name = ref(i, g)
  const drawn = i.theta === undefined && type !== 'flat'
  const [out] = claddingModel({ b, a: g.a, plan: () => planPieces(layout(i, g), i.W, i.D, g.a), h: i.h, hp: i.hasParapet && i.hp, title: vi ? `Vùng bao che trên tường và mái theo ${name.replace('Fig.', 'Hình').replace('Table', 'Bảng')}${drawn ? '; góc dốc mái vẽ minh họa' : ''}` : `Cladding zones of the walls and the roof, ${name}${drawn ? '; the roof slope is indicative' : ''}` }, vi)
  if (drawn) out.scene.legend = out.scene.legend.filter(t => !/^(θ|h_\{[er]\}) /.test(t))
  return [out]
}

// ---- free roofs ----
/** Roof plates on columns: y = 0 is the high edge of a monoslope roof. */
function plates(i) {
  const t = Math.tan(i.theta * RAD); const D = i.D; const profile = i.roof === 'mono' ? [[0, i.h + D * t / 2], [D / 2, i.h], [D, i.h - D * t / 2]] : [[0, 1], [D / 2, -1], [D, 1]].map(([y, k]) => [y, i.h + (i.roof === 'trough' ? k : -k) * D * t / 4])
  return { W: i.W, D, profile, roofs: profile.slice(1).map(([y, z], k) => ({ name: k ? 'back' : 'front', points: [[0, ...profile[k]], [i.W, ...profile[k]], [i.W, y, z], [0, y, z]] })) }
}
function openRoof(i, vi, pieces, colors, { wind, title, tab, zones, a }) {
  const s = scene(); const r = plates(i); const z = y => { const [p, q] = y <= i.D / 2 ? r.profile : r.profile.slice(1); return p[1] + (q[1] - p[1]) * (y - p[0]) / (q[0] - p[0]) }
  const n = Math.max(2, Math.round(i.W / Math.max(6, i.D / 2)) + 1); for (let k = 0; k < n; k += 1) for (const y of [0.2 * i.D, 0.8 * i.D]) { const x = i.W * (0.04 + 0.92 * k / (n - 1)); s.line([x, y, 0], [x, y, z(y) - 0.006 * Math.hypot(i.W, i.D)], { color: '#50627a', w: 2.4 }) }
  drawBuilding(s, { walls: [], roofs: r.roofs, W: i.W, D: i.D, top: i.h }, pieces(r.roofs), colors)
  s.legend.push(`D = ${m(i.D, vi)}`, `W = ${m(i.W, vi)}`, `h = ${m(i.h, vi)}`, `θ = ${local(i.theta, vi, 1)}°`, ...(a ? [`a = ${m(a, vi)}`] : []))
  const low = Math.min(...r.profile.map(p => p[1]))
  s.dimsBy(({ sx, sy, off, near }) => [{ p: [near.x, 0, 0], q: [near.x, i.D, 0], out: [sx * off, 0, 0], text: `D = ${m(i.D, vi)}` }, { p: [0, near.y, 0], q: [i.W, near.y, 0], out: [0, sy * off, 0], text: `W = ${m(i.W, vi)}` }, { p: [sx > 0 ? 0 : i.W, near.y, 0], q: [sx > 0 ? 0 : i.W, near.y, i.h], out: [-sx * off, 0, 0], text: 'h' }, ...(a ? [{ p: [i.W - a, near.y, z(near.y)], q: [i.W, near.y, z(near.y)], out: [0, sy * 0.4 * off, 0], text: 'a' }] : [])])
  if (low < 0) s.legend.push(vi ? 'mép mái thấp hơn mặt đất' : 'the low edge is below the ground')
  if (wind) s.wind(wind, WIND_TEXT(vi)); for (const [name, fill, value] of zones) s.zone(name, fill, value)
  return { title, tab, scene: s, ...(wind?.[1] < 0 && { view: { az: 125 } }) }
}
function freeRoofModels(i, g, vi) {
  const list = []; const whole = rect(0, 0, i.W, i.D); const C = { NW: '#7fabd3', NL: '#cfe0f0' }
  if (g.key) for (const [key, wind, text] of i.roof === 'mono' ? [['mono0', [0, 1], ['Gió vào mép cao, γ = 0°', 'Wind toward the high edge, γ = 0°']], ['mono180', [0, -1], ['Gió vào mép thấp, γ = 180°', 'Wind toward the low edge, γ = 180°']]] : [[g.key, [0, 1], ['Gió vuông góc đỉnh mái', 'Wind normal to the ridge']]]) {
    const first = wind[1] > 0; const p = ['A', 'B'].map(k => g.drawn[`${key}${k}`]); const value = n => p.map(v => kPa(v[n], vi)).join(' / ')
    list.push(openRoof(i, vi, r => r.map((on, k) => ({ on, name: (k === 0) === first ? 'NW' : 'NL', piece: whole })), C, { wind, tab: text[vi ? 0 : 1], title: vi ? `${text[0]}: nửa mái đón gió và khuất gió; số bên phải là áp lực thực trường hợp A / B (kPa)` : `${text[1]}: windward and leeward halves; the numbers are the net pressure, cases A / B (kPa)`, zones: [['C_{NW}', C.NW, value(0)], ['C_{NL}', C.NL, value(1)]] }))
  }
  const S = { '≤ h': '#5f90bd', 'h–2h': '#9fc0de', '> 2h': '#dbe8f4' }; const cuts = [[0, i.h, '≤ h'], [i.h, 2 * i.h, 'h–2h'], [2 * i.h, Infinity, '> 2h']].filter(c => c[0] < i.W)
  list.push(openRoof(i, vi, r => r.flatMap(on => cuts.map(([a, b, name]) => ({ on, name, piece: rect(i.W - Math.min(b, i.W), 0, Math.min(b, i.W) - a, i.D) }))), S, { wind: [-1, 0], tab: vi ? 'Gió dọc đỉnh mái' : 'Wind along the ridge', title: vi ? 'Gió dọc đỉnh mái, γ = 90°: dải mái theo khoảng cách từ mép đón gió, Hình 27.4-7' : 'Wind along the ridge, γ = 90°: strips by distance from the windward edge, Fig. 27.4-7', zones: cuts.map(c => [c[2], S[c[2]]]) }))
  return list
}
const openCladdingModels = (i, g, vi) => [openRoof(i, vi, r => r.flatMap(on => planPieces('rings', i.W, i.D, g.a).map(([name, piece]) => ({ on, name, piece }))), CLAD, { a: g.a, title: vi ? `Vùng bao che của mái theo ${g.ref.replace('Fig.', 'Hình')}` : `Cladding zones of the roof, ${g.ref}`, zones: ['1', '2', '3'].map(z => [`${vi ? 'Vùng' : 'Zone'} ${z}`, CLAD[z]]) })]

// ---- curved roofs ----
const plainWall = (s, points) => s.face(points, WALL)
function domeModel(i, { q, G, A, B, C }, vi) {
  const s = scene(); const R = i.D / 2; const r = (R * R + i.f * i.f) / (2 * i.f); const centre = i.hD + i.f - r; const top = i.f > R ? Math.PI - Math.asin(R / r) : Math.asin(R / r); const n = 36; const k = 9
  const at = (u, v) => { const a = top * v / k; const b = 2 * Math.PI * u / n; return [R + r * Math.sin(a) * Math.cos(b), R + r * Math.sin(a) * Math.sin(b), centre + r * Math.cos(a)] }; const base = (u, z) => [R + R * Math.cos(2 * Math.PI * u / n), R + R * Math.sin(2 * Math.PI * u / n), z]
  for (let u = 0; u < n; u += 1) { if (i.hD) s.face([base(u, 0), base(u + 1, 0), base(u + 1, i.hD), base(u, i.hD)], WALL, { edge: false }); if (i.hD) { s.line(base(u, 0), base(u + 1, 0)); s.line(base(u, i.hD), base(u + 1, i.hD)) } for (let v = 0; v < k; v += 1) { s.face(v ? [at(u, v), at(u, v + 1), at(u + 1, v + 1), at(u + 1, v)] : [at(u, 0), at(u, 1), at(u + 1, 1)], ROOF, { edge: false }); if (v === k - 1) s.line(at(u, k), at(u + 1, k)) } }
  for (const u of [n / 4, 3 * n / 4]) for (let v = 0; v < k; v += 1) s.line(at(u, v), at(u, v + 1), { color: '#c0392b', w: 2 })
  const show = (p, normal, name) => s.label(p, normal, name, { fill: '#c0392b', 'font-size': 14 }); show([R, 0, i.hD], [0, -1, 0.3], 'A'); show([R, R, i.hD + i.f], [0, 0, 1], 'B'); show([R, i.D, i.hD], [0, 1, 0.3], 'C')
  s.legend.push(`D = ${m(i.D, vi)}`, `h_{D} = ${m(i.hD, vi)}`, `f = ${m(i.f, vi)}`); s.dimsBy(({ sx, off, near, right }) => { const side = [R + R * right[0], R + R * right[1]]; const out = right.map(v => v * off); return [{ p: [near.x, 0, 0], q: [near.x, i.D, 0], out: [sx * off, 0, 0], text: `D = ${m(i.D, vi)}` }, ...(i.hD ? [{ p: [...side, 0], q: [...side, i.hD], out, text: 'hD' }] : []), { p: [...side, i.hD], q: [...side, i.hD + i.f], out, text: 'f' }] })
  s.wind([0, 1], WIND_TEXT(vi)); for (const [name, c] of [['A', A], ['B', B], ['C', C]]) s.zone(`${vi ? 'Điểm' : 'Point'} ${name}`, '#ffffff', kPa(q * G * c, vi))
  return [{ title: vi ? 'Mái vòm: các điểm A, B, C của Hình 27.4-2 dọc hướng gió; số bên phải là áp lực ngoài qGC_{p} (kPa)' : 'Dome: points A, B and C of Fig. 27.4-2 along the wind; the numbers are the external pressure qGC_{p} (kPa)', scene: s }]
}
function archModel(i, { q, G, c, h }, vi) {
  const s = scene(); const S = i.S; const r = (S * S / 4 + i.f * i.f) / (2 * i.f); const centre = i.he + i.f - r; const half = i.f > S / 2 ? Math.PI - Math.asin(S / 2 / r) : Math.asin(S / 2 / r); const colors = ['#7fabd3', '#cfe0f0', '#b3cce3']
  // The quarters are quarters of the span; for an arch bulging past its feet the part outside stays with the outer quarters.
  const quarter = Math.asin(Math.min(1, S / 4 / r)); const cuts = [[-half, -quarter, 0, 6], [-quarter, quarter, 1, 12], [quarter, half, 2, 6]]; const P = a => [S / 2 + r * Math.sin(a), centre + r * Math.cos(a)]; const ring = []
  for (const [a, b, zone, n] of cuts) for (let k = 0; k < n; k += 1) { const [p, q2] = [a + (b - a) * k / n, a + (b - a) * (k + 1) / n].map(P); ring.push(p); s.face([[0, ...p], [i.W, ...p], [i.W, ...q2], [0, ...q2]], colors[zone], { edge: false }); if (k === 0) s.line([0, ...p], [i.W, ...p], { color: zone ? MUTED : '#1f2f45' }) }
  ring.push(P(half)); s.line([0, ...P(half)], [i.W, ...P(half)])
  for (const x of [0, i.W]) { s.face(ring.map(p => [x, ...p]), WALL, { edge: false }); ring.slice(1).forEach((p, k) => s.line([x, ...ring[k]], [x, ...p])); if (i.he) plainWall(s, [[x, 0, 0], [x, S, 0], [x, S, i.he], [x, 0, i.he]]) }
  if (i.he) for (const y of [0, S]) plainWall(s, [[0, y, 0], [i.W, y, 0], [i.W, y, i.he], [0, y, i.he]])
  s.legend.push(`S = ${m(S, vi)}`, `W = ${m(i.W, vi)}`, `f = ${m(i.f, vi)}`, ...(i.he ? [`h_{e} = ${m(i.he, vi)}`] : []), `h = ${m(h, vi)}`)
  s.dimsBy(({ sx, sy, off, near }) => { const far = sy > 0 ? 0 : S; return [{ p: [near.x, 0, 0], q: [near.x, S, 0], out: [sx * off, 0, 0], text: `S = ${m(S, vi)}` }, { p: [0, near.y, 0], q: [i.W, near.y, 0], out: [0, sy * off, 0], text: `W = ${m(i.W, vi)}` }, ...(i.he ? [{ p: [near.x, far, 0], q: [near.x, far, i.he], out: [0, -sy * off, 0], text: 'h_{e}' }] : []), { p: [near.x, far, i.he], q: [near.x, far, i.he + i.f], out: [0, -sy * off, 0], text: 'f' }] })
  s.wind([0, 1], WIND_TEXT(vi)); const names = vi ? ['Phần tư đón gió', 'Nửa giữa', 'Phần tư khuất'] : ['Windward quarter', 'Centre half', 'Leeward quarter']; [c.windward[0], c.centre, c.leeward].forEach((v, k) => s.zone(names[k], colors[k], kPa(q * G * v, vi)))
  return [{ title: vi ? 'Mái vòm trụ, gió vuông góc trục: áp lực ngoài qGC_{p} (kPa) theo Hình 27.4-3' : 'Arched roof, wind normal to the axis: external pressure qGC_{p} (kPa), Fig. 27.4-3', scene: s }]
}

// ---- Chapter 29 ----
const steel = { color: '#50627a', w: 3 }
function signModel(i, g, vi) {
  const s = scene(); const t = Math.max(0.12, 0.02 * i.B); const z = i.h - i.s; const colors = ['#e09a84', '#eebbaa', '#f6d8cd', '#fae9e3']; const list = g.regions.length ? g.regions : [{ start: 0, end: i.B / i.s, p: g.p }]
  s.box(0, 0, z, i.B, t, i.s, WALL); if (i.corner) s.box(0, t, z, t, i.Lr, i.s, WALL)
  list.forEach((r, k) => { const a = r.start * i.s; const b = Math.min(r.end * i.s, i.B); const p = [[a, 0, z], [b, 0, z], [b, 0, i.h], [a, 0, i.h]]; s.face(p, colors[Math.min(k, 3)], { edge: false }); if (k) s.line([a, 0, z], [a, 0, i.h], { color: MUTED }); s.zone(g.regions.length ? `${local(a, vi, 1)}–${local(b, vi, 1)} m` : (vi ? 'Trường hợp A' : 'Case A'), colors[Math.min(k, 3)], kPa(r.p, vi)); if (b - a > 0.06 * i.B && k < 4) s.label(centroid(p), [0, -1, 0], kPa(r.p, vi)) })
  if (z > 1e-6) for (const c of [0.2, 0.8]) s.box(i.B * c - t / 2, 0, 0, t, t, z, '#93a5bb')
  s.legend.push(`B = ${m(i.B, vi)}`, `s = ${m(i.s, vi)}`, `h = ${m(i.h, vi)}`, ...(i.corner ? [`L_{r} = ${m(i.Lr, vi)}`] : [])); s.dimsBy(({ sx, off, near }) => [{ p: [0, 0, 0], q: [i.B, 0, 0], out: [0, -off, 0], text: `B = ${m(i.B, vi)}` }, { p: [sx > 0 ? 0 : i.B, 0, 0], q: [sx > 0 ? 0 : i.B, 0, i.h], out: [-sx * off, 0, 0], text: 'h' }, { p: [near.x, 0, z], q: [near.x, 0, i.h], out: [sx * off, 0, 0], text: 's' }, ...(i.corner ? [{ p: [0, t, i.h], q: [0, t + i.Lr, i.h], out: [-0.4 * off, 0, 0], text: 'Lr' }] : [])]); s.wind([0, 1], WIND_TEXT(vi))
  return [{ title: vi ? `Biển và áp lực thực ${g.regions.length ? 'trường hợp C, theo khoảng cách từ mép đón gió' : 'trường hợp A'} (kPa)` : `Sign and net pressure, ${g.regions.length ? 'case C by distance from the windward edge' : 'case A'} (kPa)`, scene: s }]
}
function attachedModel(i, g, vi) {
  const rise = Math.tan(i.theta * RAD) * i.D / 2; const W = Math.max(1.5 * i.D, 1.2 * i.b); const b = building({ W, D: i.D, roof: 'gable', he: eaveOf(i.h, rise, i.theta), theta: i.theta }); const s = scene(); const pieces = b.walls.filter(w => w.name === 'front').flatMap(on => [{ on, name: '4', piece: rect(0, 0, W, i.h * 2) }, { on, name: '5', piece: rect(0, 0, g.a, i.h * 2) }, { on, name: '5', piece: rect(W - g.a, 0, g.a, i.h * 2) }])
  drawBuilding(s, b, pieces, CLAD); const x = (W - i.b) / 2; const t = 0.012 * W; s.box(x, -t, i.z - i.s, i.b, t, i.s, '#dba878'); dimension(s, b, { h: i.h }, vi); s.legend.splice(1, 1); s.legend.push(`b = ${m(i.b, vi)}`, `s = ${m(i.s, vi)}`, `z = ${m(i.z, vi)}`, `a = ${m(g.a, vi)}`)
  s.dims = s.dims.map(rule => view => rule(view).filter(r => !r.text.startsWith('W'))); s.dims.push(({ off }) => [{ p: [x, -t, i.z], q: [x + i.b, -t, i.z], out: [0, 0, 0.35 * off], text: 'b' }, { p: [x + i.b, -t, i.z - i.s], q: [x + i.b, -t, i.z], out: [0.35 * off, 0, 0], text: 's' }]); stripAlong(s, b, g.a, 'a'); s.wind([0, 1], WIND_TEXT(vi)); for (const z of ['4', '5']) s.zone(`${vi ? 'Vùng' : 'Zone'} ${z}`, CLAD[z]); s.zone(vi ? 'Biển' : 'Sign', '#dba878')
  return [{ title: vi ? 'Biển gắn trên tường; chiều dài nhà và vị trí ngang của biển chỉ minh họa' : 'Sign on the wall; the building length and the sideways position of the sign are indicative', scene: s }]
}
/** Tapered prism with n sides standing on z0. */
function prism(s, n, d0, d1, z0, z1, turn = 0, fill = WALL) {
  const c = Math.max(d0, d1) / 2; const k = n < 12 ? 1 / Math.cos(Math.PI / n) : 1; const at = (u, d, z) => [c + k * d / 2 * Math.cos(2 * Math.PI * (u + turn) / n), c + k * d / 2 * Math.sin(2 * Math.PI * (u + turn) / n), z]; const smooth = n >= 12
  for (let u = 0; u < n; u += 1) { s.face([at(u, d0, z0), at(u + 1, d0, z0), at(u + 1, d1, z1), at(u, d1, z1)], fill, { edge: !smooth }); if (smooth) { s.line(at(u, d0, z0), at(u + 1, d0, z0)); s.line(at(u, d1, z1), at(u + 1, d1, z1)) } }
  s.face(Array.from({ length: n }, (_, u) => at(u, d1, z1)), ROOF, { edge: false }); return { c, at }
}
function tankModel(i, g, vi) {
  const s = scene(); const n = { round: 40, square: 4, polygon: 8 }[i.section]; const { c } = prism(s, n, i.D, i.top, i.z0, i.h, 0.5); const w = Math.max(i.D, i.top)
  if (i.z0) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.line([c + a * 0.32 * i.D, c + b * 0.32 * i.D, 0], [c + a * 0.32 * i.D, c + b * 0.32 * i.D, i.z0], { ...steel, w: 3.5 })
  s.legend.push(`D = ${m(i.D, vi)}`, ...(i.top !== i.D ? [vi ? `D đỉnh = ${m(i.top, vi)}` : `D, top = ${m(i.top, vi)}`] : []), `h = ${m(i.h, vi)}`, ...(i.z0 ? [`z_{0} = ${m(i.z0, vi)}`] : []), `F = ${local(g.F, vi, 1)} kN`)
  s.dimsBy(({ sx, sy, off, near }) => [{ p: [near.x - (sx > 0 ? w - i.D : i.D - w) / 2, c - i.D / 2, 0], q: [near.x - (sx > 0 ? w - i.D : i.D - w) / 2, c + i.D / 2, 0], out: [sx * off, 0, 0], text: `D = ${m(i.D, vi)}` }, { p: [sx > 0 ? 0 : w, c, 0], q: [sx > 0 ? 0 : w, c, i.h], out: [-sx * off, 0, 0], text: 'h' }, ...(i.z0 ? [{ p: [near.x, sy > 0 ? 0 : w, 0], q: [near.x, sy > 0 ? 0 : w, i.z0], out: [0, -sy * off, 0], text: 'z0' }] : [])]); s.wind([0, 1], WIND_TEXT(vi))
  return [{ title: vi ? 'Ống khói, bồn chứa theo kích thước nhập' : 'Chimney or tank to the entered dimensions', scene: s }]
}
function openSignModel(i, g, vi) {
  const s = scene(); const z = i.h - i.s; const n = Math.max(3, Math.round(i.B / i.s * 1.5)); const at = (x, k) => [x, 0, z + k * i.s]; const thin = { color: '#50627a', w: 1.8 }
  for (const k of [0, 1]) s.line(at(0, k), at(i.B, k), steel); for (let k = 0; k <= n; k += 1) { s.line(at(i.B * k / n, 0), at(i.B * k / n, 1), k % n ? thin : steel); if (k < n) s.line(at(i.B * k / n, k % 2), at(i.B * (k + 1) / n, 1 - k % 2), thin) }
  for (const c of [0.1, 0.9]) { s.line([i.B * c, 0, 0], [i.B * c, 0, i.h], steel); s.line([i.B * c, 0.35 * i.h, 0], [i.B * c, 0, i.h - i.s / 2], thin) }
  s.legend.push(`B = ${m(i.B, vi)}`, `s = ${m(i.s, vi)}`, `h = ${m(i.h, vi)}`, `ε = ${local(i.eps, vi)}`, `F = ${local(g.F, vi, 1)} kN`); s.dimsBy(({ sx, off, near }) => [{ p: [0, 0, 0], q: [i.B, 0, 0], out: [0, -off, 0], text: `B = ${m(i.B, vi)}` }, { p: [sx > 0 ? 0 : i.B, 0, 0], q: [sx > 0 ? 0 : i.B, 0, i.h], out: [-sx * off, 0, 0], text: 'h' }, { p: [near.x, 0, z], q: [near.x, 0, i.h], out: [sx * off, 0, 0], text: 's' }]); s.wind([0, 1], WIND_TEXT(vi))
  return [{ title: vi ? 'Khung hở theo kích thước nhập; bố trí thanh chỉ minh họa' : 'Open frame to the entered dimensions; the members are indicative', scene: s }]
}
function towerModel(i, g, vi) {
  const s = scene(); const n = i.section === 'triangle' ? 3 : 4; const w = Math.max(i.w, i.top); const c = w / 2; const half = z => (i.w + (i.top - i.w) * z / i.h) / (2 * Math.sin(Math.PI / n)); const turn = n === 4 ? 0.5 : 0.25 * 3; const at = (u, z) => [c + half(z) * Math.cos(2 * Math.PI * (u + turn) / n), c + half(z) * Math.sin(2 * Math.PI * (u + turn) / n), z]
  const levels = [0]; while (levels.at(-1) < i.h - 1e-6 && levels.length < 40) { const z = levels.at(-1); const face = i.w + (i.top - i.w) * z / i.h; const next = z + Math.max(1.1 * face, i.h / 30); levels.push(i.h - next < 0.6 * face ? i.h : Math.min(next, i.h)) }
  for (let u = 0; u < n; u += 1) { s.line(at(u, 0), at(u, i.h), { color: '#243b53', w: 2.6 }); levels.slice(1).forEach((z, k) => { const a = levels[k]; s.line(at(u, a), at(u + 1, z), { color: '#6a7d93', w: 1 }); s.line(at(u + 1, a), at(u, z), { color: '#6a7d93', w: 1 }); s.line(at(u, z), at(u + 1, z), { color: '#50627a', w: 1.2 }) }) }
  s.legend.push(`h = ${m(i.h, vi)}`, vi ? `bề rộng chân ${m(i.w, vi)}` : `base width ${m(i.w, vi)}`, vi ? `bề rộng đỉnh ${m(i.top, vi)}` : `top width ${m(i.top, vi)}`, `ε = ${local(i.eps, vi)}–${local(i.epsTop, vi)}`)
  s.dimsBy(({ sx, off }) => { const [p, q] = n === 4 ? [[c - i.w / 2, c - i.w / 2, 0], [c + i.w / 2, c - i.w / 2, 0]] : [at(0, 0), at(1, 0)].map(v => [v[0], Math.min(at(0, 0)[1], at(1, 0)[1], at(2, 0)[1]), 0]).sort((x, y) => x[0] - y[0]); return [{ p, q, out: [0, -off * 0.5, 0], text: m(i.w, vi) }, { p: [sx > 0 ? c - i.w / 2 : c + i.w / 2, c, 0], q: [sx > 0 ? c - i.w / 2 : c + i.w / 2, c, i.h], out: [-sx * off, 0, 0], text: 'h' }] }); s.wind([0, 1], WIND_TEXT(vi))
  return [{ title: vi ? 'Tháp giàn theo kích thước nhập; bố trí thanh chỉ minh họa' : 'Trussed tower to the entered dimensions; the members are indicative', scene: s }]
}
function rooftopModel(i, g, vi) {
  const s = scene(); const b = building({ W: i.B, D: i.L, roof: 'flat', he: i.h }); drawBuilding(s, b, [], {}); const x = (i.B - i.b) / 2; const y = (i.L - i.l) / 2; const z = i.h + i.gap
  s.box(x, y, z, i.b, i.l, i.t, '#dba878'); if (i.gap > 0) for (const [u, v] of [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]) s.line([x + u * i.b, y + v * i.l, i.h], [x + u * i.b, y + v * i.l, z], { ...steel, w: 2 })
  dimension(s, b, { h: i.h, names: ['L', 'B'] }, vi); s.legend.push(`b × l × t = ${local(i.b, vi, 1)} × ${local(i.l, vi, 1)} × ${local(i.t, vi, 1)} m`, ...(i.gap > 0 ? [vi ? `khe hở ${m(i.gap, vi)}` : `clearance ${m(i.gap, vi)}`] : [])); s.wind([0, 1], WIND_TEXT(vi)); s.zone(vi ? 'Lực ngang' : 'Lateral force', '#dba878', `${local(g.F, vi, 1)} kN`); if (g.U) s.zone(vi ? 'Lực nhổ' : 'Uplift', '#dba878', `${local(g.U, vi, 1)} kN`)
  return [{ title: vi ? 'Thiết bị trên mái; vị trí trên mặt bằng chỉ minh họa' : 'Rooftop equipment; its position on the plan is indicative', scene: s }]
}
function siteModel(i, g, vi) {
  const s = scene(); const b = building({ W: i.B, D: i.L, roof: 'flat', he: i.h }); const w = wall(b, 'front')[0]; const top = Math.max(...g.rows.map(r => r.q)); let last = 0; const pieces = []; const colors = {}
  g.rows.forEach((r, k) => { const t = (r.q - g.rows[0].q) / Math.max(1e-9, top - g.rows[0].q); const mix = [[250, 233, 227], [224, 154, 132]].reduce((a, c) => a.map((v, n) => Math.round(v + t * (c[n] - v)))); colors[k] = `#${mix.map(v => v.toString(16).padStart(2, '0')).join('')}`; pieces.push({ on: w, name: String(k), piece: rect(0, last, i.B, r.z - last) }); last = r.z })
  drawBuilding({ ...s, label: () => {} }, b, pieces, colors); dimension(s, b, { h: i.h, names: ['L', 'B'] }, vi); s.wind([0, 1], WIND_TEXT(vi))
  const step = Math.ceil(g.rows.length / 14); g.rows.map((r, k) => [r, k]).filter(([, k]) => (g.rows.length - 1 - k) % step === 0).reverse().forEach(([r, k]) => s.zone(`z ≤ ${local(r.z, vi, 1)} m`, colors[k], kPa(r.q, vi)))
  return [{ title: vi ? 'Áp lực vận tốc q_{z} (kPa) theo chiều cao trên mặt đón gió' : 'Velocity pressure q_{z} (kPa) over the height of the windward face', scene: s }]
}

export const MODELS = {
  'low-rise-envelope': envelopeModels, 'low-rise-simplified': projectedModels, 'directional-building': directionalModels, 'directional-simplified': directionalTableModels,
  'domed-roof': domeModel, 'arched-roof': archModel, 'free-roof': freeRoofModels, 'solid-sign': signModel, 'attached-sign': attachedModel, 'chimney-tank': tankModel, 'open-sign': openSignModel, 'trussed-tower': towerModel, 'rooftop-equipment': rooftopModel, 'site-parameters': siteModel,
  'cladding-low-rise': claddingLowModels, 'cladding-open': openCladdingModels,
  'cladding-low-rise-simplified': simpleCladding(i => i.roof, i => layoutOf(i.roof, LOW_ROOFS[slopeFigure(i.theta)]), () => 'Fig. 30.5-1'),
  'cladding-high-rise': simpleCladding(() => 'gable', (i, g) => (g.set === HIGH.roof ? 'high' : layoutOf('gable', g.set)), (i, g) => g.set.ref),
  'cladding-simplified': simpleCladding(i => i.roof, i => (i.roof === 'flat' ? 'high' : i.roof), () => 'Table 30.7-2'),
}

// ---- SAP2000 area names ----
/** Main areas on the building, as pieces of its walls and roof faces. Edge strips come last and cover the face below them. */
function sapPieces(i, { theta, a }, loads) {
  const main = loads.rows.filter(r => r.part === 'main'); const b = building({ ...i, theta }); const far = 2 * Math.hypot(b.W, b.D) + b.top; const isRoof = roofFace; const SLOPE = { 3: 'back', 7: 'end0', 8: 'end1', 9: 'top' }
  const on = face => (face === 1 ? wall(b, 'front')[0] : face === 4 ? wall(b, 'back')[0] : face === 5 ? wall(b, 'end0')[0] : face === 6 ? wall(b, 'end1')[0] : b.roofs.find(r => r.name === (SLOPE[face] ?? 'front')) ?? b.roofs[0])
  const piece = ({ face, strip, band, half }) => {
    if (face > 6) return half ? rect(0, half === 1 ? 0 : b.D / 2, b.W, b.D / 2) : rect(0, 0, b.W, b.D)
    const long = face < 5; const size = long ? b.W : b.D; const edge = long ? 2 * a : a; const [u0, u1] = !strip ? [0, size] : strip === 1 ? [0, edge] : [size - edge, size]
    const split = !['mono', 'mansard'].includes(i.roof) ? (face === 2 ? [0, b.D / 2] : [b.D / 2, b.D]) : [0, far]
    return isRoof(face) ? rect(u0, split[0], u1 - u0, split[1] - split[0]) : rect(u0, band?.[0] ?? 0, u1 - u0, (band ? (band[1] > b.top - 1e-6 ? far : band[1]) : far) - (band?.[0] ?? 0))
  }
  const pieces = [...main].sort((p, q) => (p.strip ?? 0) - (q.strip ?? 0)).map(r => ({ on: on(r.face), name: r.area, face: r.face, strip: r.strip, piece: piece(r) })); return { b, pieces }
}
/** Resultant of the areas for each pattern in the global axes, kN, Z up, with the design force of the report in that direction where it has one. Overhangs are left out, as in the report. */
export function sapTotals(id, i, g, loads) {
  const force = name => { const axis = name[1]; if (g.F?.[axis]) return g.F[axis]; const t = g.totals; if (!t) return null; return (axis === 'X' ? t.parallel ?? t.y : t.normal ?? t.x ?? (name.includes('-') ? t.high : t.low)).F }
  const sum = vector => loads.patterns.map((name, k) => { const F = [0, 0, 0]; for (const r of loads.rows) { const v = vector(r); if (v && r.values[k] !== null) v.forEach((c, n) => { F[n] += c * r.values[k] }) } return { name, F: F.map(v => (Math.abs(v) < 1e-9 ? 0 : v)), report: force(name) } })
  if (loads.rows[0].v) return sum(r => r.v)
  const { b, pieces } = sapPieces(i, { theta: i.roof === 'flat' ? 0 : g.theta ?? g.s.theta, a: g.a }, loads)
  const into = p => { // area vector, pointing into the building
    const q = p.on.points ? onRoof(p.on, p.piece) : onWall(p.on, p.piece); const v = [0, 0, 0]
    for (let k = 2; k < q.length; k += 1) { const [x, y] = [q[k - 1], q[k]].map(t => t.map((c, n) => c - q[0][n])); for (const n of [0, 1, 2]) v[n] += (x[(n + 1) % 3] * y[(n + 2) % 3] - x[(n + 2) % 3] * y[(n + 1) % 3]) / 2 }
    const out = p.on.points ? [0, 0, 1] : p.on.normal; return v.reduce((t, c, n) => t + c * out[n], 0) > 0 ? v.map(c => -c) : v
  }
  const areas = new Map(pieces.map(p => [p.name, { ...p, v: into(p) }])); for (const e of areas.values()) if (e.strip) for (const f of areas.values()) if (f.face === e.face && !f.strip) f.v = f.v.map((c, n) => c - e.v[n])
  for (const r of loads.rows) if (r.part === 'parapet') { const A = (i.hp - i.he) * (r.face < 5 ? b.W : b.D); areas.set(r.area, { v: { 1: [0, A, 0], 4: [0, -A, 0], 5: [A, 0, 0], 6: [-A, 0, 0] }[r.face] }) }
  return sum(r => areas.get(r.area)?.v)
}
/** Draws the walls and the roof of the areas in their own scenes, so that the roof can be lifted. Overhangs have an indicative width. */
function sapParts(i, { theta, a }, loads) {
  const colors = Object.fromEntries(loads.rows.map(r => [r.area, PAIR[`${r.face}${r.strip ? 'E' : ''}`]])); const isRoof = roofFace
  const walls = scene(); const roof = scene(); const { b, pieces } = sapPieces(i, { theta, a }, loads)
  drawBuilding(walls, { ...b, roofs: [] }, pieces.filter(p => !isRoof(p.face)), colors, {}, true); drawBuilding(roof, { ...b, walls: [] }, pieces.filter(p => isRoof(p.face)), colors, {}, true)
  if (i.hasParapet && loads.rows.some(r => r.part === 'parapet')) {
    parapet(walls, b, i.hp)
    for (const r of loads.rows.filter(k => k.part === 'parapet')) { const w = wall(b, { 1: 'front', 4: 'back', 5: 'end0', 6: 'end1' }[r.face])[0]; const u = r.face < 5 ? b.W / 2 : b.D * 0.12; const base = r.face < 5 ? i.he : i.he + Math.min(u, b.D - u) * (b.roof === 'gable' ? Math.tan(theta * RAD) : 0); if (i.hp > base) walls.label(w.at(u, (base + i.hp) / 2), w.normal, r.area) }
  }
  const out = 0.07 * b.D; const drop = out * Math.tan(theta * RAD)
  for (const r of loads.rows.filter(k => k.part === 'overhang')) {
    if (r.face > 6) {
      const [x, x1] = r.face === 7 ? [0, -out] : [b.W, b.W + out]; const [y0, y1] = r.half ? [(r.half - 1) * b.D / 2, r.half * b.D / 2] : [0, b.D]; const ring = [[x1, y0, i.he - drop], [x, y0, i.he], [x, y1, i.he], [x1, y1, i.he - drop]]
      roof.face(ring, colors[r.area]); roof.label(centroid(ring), outward(null, ring), r.area); continue
    }
    const first = r.face === 2; const mono = i.roof === 'mono'; const y = first ? 0 : b.D; const z = mono && !first ? b.top : i.he; const y1 = first ? -out : b.D + out; const z1 = mono && !first ? z + drop : z - drop
    const [x0, x1] = !r.strip ? (loads.rows.some(k => k.part === 'overhang' && k.strip) ? [2 * a, b.W - 2 * a] : [0, b.W]) : r.strip === 1 ? [0, 2 * a] : [b.W - 2 * a, b.W]
    const ring = first ? [[x0, y1, z1], [x1, y1, z1], [x1, y, z], [x0, y, z]] : [[x0, y, z], [x1, y, z], [x1, y1, z1], [x0, y1, z1]]; roof.face(ring, colors[r.area]); roof.label(centroid(ring), outward(null, ring), r.area)
  }
  return { walls, roof, b }
}
const both = (s, p, normal, text, more) => { s.label(p, normal, text, more); s.label(p, normal.map(v => -v), text, more) }
/** Every area in one view, like an exploded model: see-through walls, the roof lifted clear of them. Fixed proportions, so the names stay readable. */
function sapDiagram(i, loads, vi) {
  const bands = loads.rows.filter(r => r.face === 1 && r.band).map(r => r.band[1]); const D = 24; const W = 38; const he = bands.length ? Math.max(9, 4.5 * bands.length) : 9; const view = { az: -125, el: 30 }; const theta = { flat: 0, hip: 20, mansard: 32 }[i.roof] ?? 14
  const even = r => { const k = bands.findIndex(z => Math.abs(z - r.band[1]) < 1e-6); return k < 0 ? [he, 1e6] : [he * k / bands.length, he * (k + 1) / bands.length] }
  const shown = { ...loads, rows: loads.rows.map(r => (r.band ? { ...r, band: even(r) } : r)) }; const { walls, roof, b } = sapParts({ ...i, W, D, he, run: 6, hp: he + 4.2 }, { theta, a: 3.6 }, shown)
  const A = view.az * RAD; const E = view.el * RAD; const lift = 0.9 * Math.tan(E) * (W * Math.abs(Math.cos(A)) + D * Math.abs(Math.sin(A))) + (i.hasParapet ? 4.2 : 0) + b.top - he
  const s = scene(); const up = p => [p[0], p[1], p[2] + lift]
  for (const t of walls.items) { s.items.push(t.fill ? { ...t, opacity: Math.min(t.opacity, 0.5) } : t); if (t.label) s.items.push({ ...t, normal: t.normal.map(v => -v) }) }
  s.items.push(...roof.items.map(t => ({ ...t, points: t.points.map(up) })))
  for (const [name, end] of [['X', [9, 0, 0]], ['Y', [0, 9, 0]], ['Z', [0, 0, 3.4]]]) { const o = [-2.2, -2.2, 0]; const tip = add(o, end); s.line(o, tip, { color: AXIS, w: 2 }); both(s, add(tip, end, 0.16), [-0.5, -0.6, 0.6], name, { fill: AXIS }) }
  return { key: 'all', tab: vi ? 'Sơ đồ đủ các tấm' : 'All areas', title: vi ? 'Sơ đồ tên tấm trong SAP2000, mái nâng lên để thấy đủ các mặt, không theo tỉ lệ' : 'Area names in SAP2000, roof lifted to show every face, not to scale', scene: s, view, size: { width: 760, height: 620 }, free: true }
}
const AXIS = '#0b7d8c'
/** Areas of sap-loads.mjs with their names: all in one diagram, then to scale from both sides. */
export function sapModels(id, i, g, loads, vi) {
  const arrows = s => { s.wind([1, 0], 'X+'); s.wind([0, 1], 'Y+') }
  const views = scene => [['front', -125, ['Nhìn từ góc X = 0, Y = 0', 'From the corner X = 0, Y = 0']], ['back', 55, ['Nhìn từ góc X = W, Y = D', 'From the corner X = W, Y = D']]].map(([key, az, text]) => ({ key, tab: text[vi ? 0 : 1], title: `${vi ? 'Tên tấm trong SAP2000' : 'Area names in SAP2000'}. ${text[vi ? 0 : 1]}`, scene, view: { az } }))
  if (id === 'free-roof') { const main = loads.rows; const k = openRoof(i, vi, r => r.map((on, n) => ({ on, name: main[n].area, piece: rect(0, 0, i.W, i.D) })), { [main[0].area]: PAIR[2], [main[1].area]: PAIR[3] }, { title: '', zones: [] }); arrows(k.scene); return views(k.scene) }
  const { walls: s, roof, b } = sapParts(i, { theta: i.roof === 'flat' ? 0 : g.theta ?? g.s.theta, a: g.a }, loads); s.items.push(...roof.items)
  s.legend.push(`D = ${m(b.D, vi)}`, `W = ${m(b.W, vi)}`, `h_{e} = ${m(i.he, vi)}`); arrows(s); return [sapDiagram(i, loads, vi), ...views(s)]
}
