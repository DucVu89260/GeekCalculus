/**
 * Drawings of the calculation report as plain data: {kind: 'figure', title, width, height, shapes}, where a shape is
 * [tag, attributes, text]. The page renders them as SVG elements, so nothing here builds HTML.
 */
import { loadComponents, overhangLengths } from './beam-form.js'

const WIDTH = 760
const LEFT = 34
const RIGHT = 726
const INK = '#1f2f45'
const MUTED = '#50627a'
const BLUE = '#355e86'
const GREEN = '#14816f'
const ORANGE = '#b0673a'
const GOLD = '#dea23b'

const scale = length => x => LEFT + ((RIGHT - LEFT) * x) / length
const px = v => Number(v.toFixed(1))
const line = (x1, y1, x2, y2, stroke = INK, width = 1, dash) => ['path', { d: `M${px(x1)} ${px(y1)}L${px(x2)} ${px(y2)}`, stroke, 'stroke-width': width, fill: 'none', ...(dash && { 'stroke-dasharray': dash }) }]
const label = (x, y, text, { size = 11, fill = INK, anchor = 'middle', weight } = {}) => ['text', { x: px(x), y: px(y), 'font-size': size, fill, 'text-anchor': anchor, ...(weight && { 'font-weight': weight }) }, String(text)]
const support = (x, y) => ['path', { d: `M${px(x)} ${y}l-6 11h12z`, fill: INK }]
const beamLine = (x1, x2, y) => line(x1, y, x2, y, BLUE, 3)
const figure = (title, height, shapes) => ({ kind: 'figure', title, width: WIDTH, height, shapes: shapes.filter(Boolean) })

/** Overhangs as [start, end], for their dimensions. */
const overhangsOf = ({ supports, length }) => [[0, supports[0]], [supports.at(-1), length]].filter(([a, b]) => b - a > 1)

/** Beam with supports, laps, brace points and dimensions. */
export function schemeFigure({ geometry, braces, title, names, n }) {
  const { supports, spans, laps, length } = geometry
  const x = scale(length)
  const small = spans.length > 9 ? 9 : 11
  const base = 62
  const shapes = [beamLine(x(0), x(length), base)]
  laps.forEach(l => {
    const [a, b] = [x(supports[l.support] - l.left), x(supports[l.support] + l.right)]
    shapes.push(['rect', { x: px(a), y: base - 6, width: px(Math.max(2, b - a)), height: 12, fill: GOLD, 'fill-opacity': 0.7 }], label((a + b) / 2, base - 18, `${n(l.left, 0)} + ${n(l.right, 0)}`, { size: small - 1, fill: ORANGE }))
  })
  braces.forEach(p => shapes.push(line(x(p), base - 11, x(p), base + 11, GREEN, 1.4), ['circle', { cx: px(x(p)), cy: base - 11, r: 2.6, fill: GREEN }]))
  const dimension = base + 48
  shapes.push(line(x(0), dimension, x(length), dimension, MUTED, 0.8))
  supports.forEach((s, i) => shapes.push(support(x(s), base + 3), label(x(s), base + 29, i + 1, { size: 11, weight: 700 }), line(x(s), dimension - 5, x(s), dimension + 5, MUTED, 0.8)))
  spans.forEach((L, i) => {
    const middle = x(supports[i] + L / 2)
    shapes.push(label(middle, dimension - 5, n(L, 0), { size: small, fill: MUTED }), names[i] && label(middle, 20 + (names.length > 3 && i % 2 ? 13 : 0), names[i], { size: small }))
  })
  overhangsOf(geometry).forEach(([a, b]) => shapes.push(label(x((a + b) / 2), dimension - 5, n(b - a, 0), { size: small, fill: MUTED }), ...[a, b].map(v => line(x(v), dimension - 5, x(v), dimension + 5, MUTED, 0.8))))
  return figure(title, dimension + 12, shapes)
}

/** Net load from distributed loads {x1, x2, w1, w2}: [{a, b, w1, w2}], pieces of one straight line joined. */
export function netLoad(lines) {
  const cuts = [...new Set(lines.flatMap(l => [l.x1, l.x2]))].sort((a, b) => a - b)
  const out = []
  for (let i = 1; i < cuts.length; i += 1) {
    const [a, b] = [cuts[i - 1], cuts[i]]
    const at = x => lines.reduce((sum, l) => sum + (l.x1 <= a && l.x2 >= b ? l.w1 + ((l.w2 - l.w1) * (x - l.x1)) / (l.x2 - l.x1) : 0), 0)
    const [w1, w2] = [at(a), at(b)]
    const p = out.at(-1)
    const slope = q => (q.w2 - q.w1) / (q.b - q.a)
    if (p && p.b === a && Math.abs(p.w2 - w1) < 1e-9 && Math.abs(slope(p) - (w2 - w1) / (b - a)) < 1e-12) { p.b = b; p.w2 = w2 } else out.push({ a, b, w1, w2 })
  }
  return out.filter(p => Math.abs(p.w1) > 1e-9 || Math.abs(p.w2) > 1e-9)
}

/**
 * Beam schemes with their loads, one row per load case or combination: {name, parts from netLoad, points: [{x, P}],
 * empty?: text for a row without loads}. Arrows point towards the beam for
 * positive loads and away from it for negative ones. The last row carries the dimensions when `dimensions` is set.
 */
export function loadFigure({ geometry, rows, title, n, braces = [], dimensions = false }) {
  const { supports, spans, laps, length } = geometry
  const x = scale(length)
  const step = 92
  const shapes = []
  rows.forEach((r, i) => {
    const y = i * step + 74
    const peak = Math.max(...r.parts.flatMap(p => [Math.abs(p.w1), Math.abs(p.w2)]), 1e-9)
    const rise = w => (Math.abs(w) < 1e-9 ? 0 : 8 + (17 * Math.abs(w)) / peak)
    shapes.push(label(LEFT, y - 58, r.name, { anchor: 'start', weight: 700 }), beamLine(x(0), x(length), y))
    laps.forEach(l => shapes.push(['rect', { x: px(x(supports[l.support] - l.left)), y: y - 5, width: px(Math.max(2, x(l.left + l.right) - x(0))), height: 10, fill: GOLD, 'fill-opacity': 0.7 }]))
    braces.forEach(p => shapes.push(line(x(p), y - 5, x(p), y + 9, GREEN, 1.4)))
    shapes.push(...supports.map(s => support(x(s), y + 3)))
    const taken = []
    const write = (at, height, value) => { const w = 7 * value.length; const left = Math.min(RIGHT - w / 2, Math.max(LEFT + w / 2, at)); if (taken.every(t => Math.abs(t.at - left) > (t.w + w) / 2)) { shapes.push(label(left, height, value, { size: 10 })); taken.push({ at: left, w }) } }
    const arrow = (at, from, down, color, wide) => shapes.push(line(at, from, at, y - 4, color, wide), ['path', { d: down ? `M${px(at)} ${px(y - 4)}l-2.6 -5.5h5.2z` : `M${px(at)} ${px(from)}l-2.6 5.5h5.2z`, fill: color }])
    for (const p of r.points ?? []) { arrow(x(p.x), y - 40, p.P > 0, '#8a2f1c', 1.8); write(x(p.x), y - 44, `${n(p.P, 2)} kN`) }
    for (const p of r.parts) {
      const [a, b] = [x(p.a), x(p.b)]
      const top = t => y - 4 - rise(p.w1 + (p.w2 - p.w1) * t)
      shapes.push(['path', { d: `M${px(a)} ${px(y - 4)}V${px(top(0))}L${px(b)} ${px(top(1))}V${px(y - 4)}Z`, fill: ORANGE, 'fill-opacity': 0.1, stroke: ORANGE, 'stroke-width': 1.1 }])
      const arrows = Math.max(1, Math.round((b - a) / 26))
      for (let k = 0; k <= arrows; k += 1) { const w = p.w1 + ((p.w2 - p.w1) * k) / arrows; if (rise(w) > 9) arrow(a + ((b - a) * k) / arrows, y - 4 - rise(w), w > 0, ORANGE, 0.9) }
      // Values that would run into each other are left to the table.
      if (Math.abs(p.w1 - p.w2) < 1e-9) write((a + b) / 2, top(0.5) - 4, n(p.w1, 3))
      else { write(a + 6, top(0) - 4, n(p.w1, 3)); write(b - 6, top(1) - 4, n(p.w2, 3)) }
    }
    if (!r.parts.length && !r.points?.length) shapes.push(label((LEFT + RIGHT) / 2, y - 16, r.empty ?? '0', { fill: MUTED }))
  })
  const base = rows.length * step
  if (dimensions) {
    supports.forEach((s, i) => shapes.push(line(x(s), base + 5, x(s), base + 15, MUTED, 0.8), label(x(s), base + 28, i + 1, { weight: 700 })))
    shapes.push(line(x(0), base + 10, x(length), base + 10, MUTED, 0.8))
    spans.forEach((L, i) => shapes.push(label(x(supports[i] + L / 2), base + 6, n(L, 0), { size: spans.length > 9 ? 9 : 10, fill: MUTED })))
    overhangsOf(geometry).forEach(([a, b]) => shapes.push(label(x((a + b) / 2), base + 6, n(b - a, 0), { size: 10, fill: MUTED }), ...[a, b].map(v => line(x(v), base + 5, x(v), base + 15, MUTED, 0.8))))
  }
  return figure(title, base + (dimensions ? 34 : 6), shapes)
}

/**
 * Curves of values over the beam, positive drawn below the line (the tension side for moments).
 * curves: [{points: [[x, v]], color}]; marks: peaks to label; at: x of a dashed line.
 */
export function diagramFigure({ geometry, curves, title, unit, n, divisor, digits = 2, at = null, flip = 1, peaksAtSupports = false }) {
  const { supports, laps, length } = geometry
  const x = scale(length)
  const all = curves.flatMap(c => c.points.map(p => p[1]))
  const [high, low] = [Math.max(0, ...all), Math.min(0, ...all)]
  const range = Math.max(high - low, 1e-9)
  const tall = 130
  const above = flip > 0 ? -low : high
  const zero = 26 + (tall * above) / range
  const y = v => zero + (flip * v * tall) / range
  const shapes = laps.map(l => ['rect', { x: px(x(supports[l.support] - l.left)), y: 14, width: px(x(l.left + l.right) - x(0)), height: tall + 24, fill: '#80a4bd', 'fill-opacity': 0.2 }])
  for (const c of curves) shapes.push(['path', { d: `M${x(0)} ${px(zero)}${c.points.map(([a, v]) => `L${px(x(a))} ${px(y(v))}`).join('')}L${x(length)} ${px(zero)}Z`, fill: c.color ?? BLUE, 'fill-opacity': 0.16, stroke: c.color ?? BLUE, 'stroke-width': 1.3 }])
  shapes.push(line(x(0), zero, x(length), zero, INK, 1.2), ...supports.map(s => support(x(s), px(zero))))
  // The largest value of each sign in every span and at supports (shear: at supports only), without labels on top of each other.
  const peaks = []
  const edges = [...new Set([0, ...supports, length])]
  for (const sign of [1, -1]) {
    const found = []
    const zones = sign === 1 && !peaksAtSupports ? edges.slice(1).map((b, i) => [edges[i], b]) : edges.map((s, i) => [i ? (edges[i - 1] + s) / 2 : 0, i < edges.length - 1 ? (s + edges[i + 1]) / 2 : length])
    for (const [a, b] of zones) {
      const best = curves.flatMap(c => c.points).filter(p => p[0] >= a && p[0] <= b && p[1] * sign > 0).reduce((p, q) => (!p || q[1] * sign > p[1] * sign ? q : p), null)
      if (best && Math.abs(best[1]) > 0.02 * range && (!peaksAtSupports || edges.some(e => Math.abs(e - best[0]) < 0.01 * length))) found.push(best)
    }
    found.sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]))
    const kept = []
    for (const p of found) if (kept.every(q => Math.abs(x(q[0]) - x(p[0])) > 32)) kept.push(p)
    peaks.push(...kept)
  }
  for (const [a, v] of peaks) shapes.push(label(Math.min(RIGHT - 8, Math.max(LEFT + 8, x(a))), y(v) + (v * flip > 0 ? 12 : -4), n(v / divisor, digits), { size: 10 }))
  if (at !== null) shapes.push(line(x(at), 12, x(at), tall + 40, '#b3261e', 1, '4 3'))
  shapes.push(label(RIGHT, 9, unit, { anchor: 'end', size: 10, fill: MUTED }))
  return figure(title, tall + 46, shapes)
}

/** Both sides of every station of a combination as [x, value]. */
export const stationPoints = (combination, key) => combination.stations.flatMap(s => [[s.x, s.left[key]], [s.x, s.right[key]]])

/**
 * Highest and lowest value over the combinations at every place any of them reports, linear in between: {max, min} as
 * [x, value], two points per place, left and right of it. `clamp` keeps max from going below zero and min above it.
 */
export function envelopePoints(combinations, key, { clamp = true } = {}) {
  const zero = clamp ? [0] : []
  const lists = combinations.map(c => c.stations)
  const places = [...new Set(lists.flatMap(l => l.map(s => Number(s.x.toFixed(3)))))].sort((a, b) => a - b)
  const cursor = lists.map(() => 0)
  const max = []
  const min = []
  for (const x of places) {
    const values = lists.map((l, i) => {
      while (cursor[i] < l.length - 2 && l[cursor[i] + 1].x < x - 1e-3) cursor[i] += 1
      const near = [l[cursor[i]], l[cursor[i] + 1]].find(s => s && Math.abs(s.x - x) <= 1e-3)
      if (near) return [near.left[key], near.right[key]]
      const [a, b] = [l[cursor[i]], l[cursor[i] + 1]]
      const v = a.right[key] + ((b.left[key] - a.right[key]) * (x - a.x)) / (b.x - a.x)
      return [v, v]
    })
    for (const side of [0, 1]) {
      const own = values.map(v => v[side])
      max.push([x, Math.max(...zero, ...own)])
      min.push([x, Math.min(...zero, ...own)])
    }
  }
  return { max, min }
}

/** The envelope of M and V as two traces of {x, M, V}, Max then Min, in N·mm and N. */
export function envelopeTraces(combinations) {
  const [M, V] = ['M', 'V'].map(key => envelopePoints(combinations, key, { clamp: false }))
  return ['max', 'min'].map(k => M[k].map(([x, m], i) => ({ x, M: m, V: V[k][i][1] })).filter((p, i, all) => i % 2 === 0 || p.M !== all[i - 1].M || p.V !== all[i - 1].V))
}

/** Outlines of the sections side by side with their main dimensions; items: [{name, section}], section from buildSection. */
export function sectionFigure({ items, title, n }) {
  const cell = (RIGHT - LEFT) / items.length
  const shapes = []
  const tall = Math.max(...items.map(i => i.section.bounds.height))
  const wide = Math.max(...items.map(i => i.section.bounds.width))
  const k = Math.min(130 / tall, (cell - 86) / wide)
  items.forEach(({ name, section }, i) => {
    const { bounds, elements, input } = section
    const [x0, y0] = [LEFT + cell * i + (cell - bounds.width * k) / 2, 34 + (130 + bounds.height * k) / 2]
    const [X, Y] = [x => px(x0 + x * k), y => px(y0 - y * k)]
    const d = elements.map((e, j) => `${j ? '' : `M${X(e.x1)} ${Y(e.y1)}`}${e.kind === 'arc' ? `A${px(e.radius * k)} ${px(e.radius * k)} 0 0 ${e.sweepDeg > 0 ? 0 : 1} ${X(e.x2)} ${Y(e.y2)}` : `L${X(e.x2)} ${Y(e.y2)}`}`).join('')
    shapes.push(['path', { d, fill: 'none', stroke: BLUE, 'stroke-width': Math.max(1.6, px(input.thickness * k)) }], label(LEFT + cell * (i + 0.5), 12, name, { weight: 700, size: 11 }))
    const side = x0 - 14
    shapes.push(line(side, Y(0), side, Y(bounds.height), MUTED, 0.8), line(side - 4, Y(0), side + 4, Y(0), MUTED, 0.8), line(side - 4, Y(bounds.height), side + 4, Y(bounds.height), MUTED, 0.8), label(side - 6, (Y(0) + Y(bounds.height)) / 2 + 4, n(input.depth, 0), { size: 10, anchor: 'end' }))
    const flanges = input.type === 'BOX' ? [input.width, input.width] : [input.flangeTop, input.flangeBottom]
    const middle = id => { const e = elements.find(q => q.id === id); return e ? X((e.x1 + e.x2) / 2) : X(bounds.width / 2) }
    shapes.push(label(middle('flange-top'), Y(bounds.height) - 6, n(flanges[0], 0), { size: 10 }), label(middle('flange-bottom'), Y(0) + 13, n(flanges[1], 0), { size: 10 }), label(LEFT + cell * (i + 0.5), 196, `t = ${n(input.thickness, 2)}`, { size: 10, fill: MUTED }))
  })
  return figure(title, 204, shapes)
}

/** Supports, spans and laps of the entered beam, for drawings before anything is calculated; null while a length is missing. */
export function formGeometry(form) {
  const spans = form.spans.map(Number)
  if (!spans.every(L => L > 0)) return null
  const { left, right } = overhangLengths(form)
  const supports = spans.reduce((list, L) => [...list, list.at(-1) + L], [left])
  const laps = form.scheme === 'CONTINUOUS_LAPPED' ? form.laps.map((l, i) => ({ support: i + 1, left: Number(l.left) || 0, right: Number(l.right) || 0 })) : []
  return { spans, supports, laps, length: supports.at(-1) + right }
}

/**
 * Loads as figure rows. factors: {case: factor}, one entry for a single case, more for a combination. own is the self weight
 * per span in kN/m, added to D in the direction it acts.
 */
export function loadRows({ form, factors, name, direction, own = null }) {
  const lines = []
  const points = []
  for (const [id, factor] of Object.entries(factors)) {
    if (!factor || !form.cases.includes(id)) continue
    const c = loadComponents(form, id, direction)
    lines.push(...c.lines.map(l => ({ ...l, w1: l.w1 * factor, w2: l.w2 * factor })))
    points.push(...c.points.map(p => ({ x: p.x, P: p.P * factor })))
    if (own && id === 'D' && form.selfWeight && (form.selfWeightAcross ? 'ACROSS' : 'WEB') === direction) {
      const { left, right } = overhangLengths(form)
      let x = 0
      form.spans.map((L, i) => Number(L) + (i === 0 ? left : 0) + (i === form.spans.length - 1 ? right : 0)).forEach((L, i) => { lines.push({ x1: x, x2: x + L, w1: own[i] * factor, w2: own[i] * factor }); x += L })
    }
  }
  const joined = [...new Set(points.map(p => p.x))].map(x => ({ x, P: points.filter(p => p.x === x).reduce((a, p) => a + p.P, 0) })).filter(p => Math.abs(p.P) > 1e-9)
  return { name, parts: netLoad(lines), points: joined }
}
