/**
 * Small 3D engine for the wind figures: polygons, lines and labels in metres (x along the ridge, y across it, z up)
 * seen in parallel projection and written as the SVG shapes of figure.mjs, so the page and the printed report share one drawing.
 * Hidden surfaces are solved with a BSP tree, which stays exact for any building shape and view angle.
 */
import { INK, MUTED, WIND, canvas } from './figure.mjs'

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mix = (a, b, t) => add(a, sub(b, a), t)
/** Unit normal of a polygon (Newell), zero for a degenerate one. */
export function normalOf(points) {
  let n = [0, 0, 0]
  points.forEach((p, k) => { n = add(n, cross(p, points[(k + 1) % points.length])) })
  const size = Math.hypot(...n); return size > 1e-12 ? n.map(v => v / size) : [0, 0, 0]
}
export const centroid = points => points.reduce((s, p) => add(s, p, 1 / points.length), [0, 0, 0])
/** Part of polygon `points` inside the convex polygon `window`; both are plan or wall coordinates [u, v]. */
export function clip(points, window) {
  const area = window.reduce((s, p, k) => { const q = window[(k + 1) % window.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)
  const ring = area < 0 ? [...window].reverse() : window; let out = points
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length]; const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); const next = []
    out.forEach((p, n) => { const q = out[(n + 1) % out.length]; const u = side(p); const v = side(q); if (u >= -1e-9) next.push(p); if ((u > 1e-9 && v < -1e-9) || (u < -1e-9 && v > 1e-9)) { const t = u / (u - v); next.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]) } })
    out = next
  })
  return out.length > 2 && Math.abs(out.reduce((s, p, k) => { const q = out[(k + 1) % out.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)) > 1e-6 ? out : []
}

/** Collects the drawing. `legend` holds the dimensions written above it, `zones` the colour key beside it. */
export function scene() {
  const s = {
    items: [], dims: [], legend: [], zones: [], arrows: [],
    face: (points, fill, { opacity = 1, edge = true } = {}) => {
      const normal = normalOf(points); if (!normal.some(Boolean)) return
      s.items.push({ points, fill, opacity, normal }); if (edge) points.forEach((p, k) => s.items.push({ line: true, points: [p, points[(k + 1) % points.length]], color: INK, w: 1 }))
    },
    line: (p, q, { color = INK, w = 1, dash } = {}) => s.items.push({ line: true, points: [p, q], color, w, dash }),
    /** Text on a surface, shown when the surface faces the viewer and nothing covers it. */
    label: (p, normal, text, more = {}) => s.items.push({ label: text, points: [p], normal, more }),
    /** Dimension from p to q moved by `out`; `out` is a vector or a function of the view. */
    dim: (p, q, out, text) => s.dims.push({ p, q, out, text }),
    /** Dimensions whose side depends on the view: a function of { sx, sy, off, near } giving { p, q, out, text } rows. */
    dimsBy: rule => s.dims.push(rule),
    /** Wind blowing in plan direction [dx, dy]. */
    wind: (direction, text) => s.arrows.push({ direction, text }),
    zone: (name, fill, value = '') => { if (!s.zones.some(z => z.name === name)) s.zones.push({ name, fill, value }) },
    box: (x, y, z, w, d, h, fill, more) => { const P = (a, b, c) => [x + a * w, y + b * d, z + c * h]; for (const q of [[[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]]) s.face(q.map(a => P(...a)), fill, more) },
  }
  return s
}

const cut = (item, points) => ({ ...item, points })
function split(item, side, eps) {
  const front = []; const back = []; const { points } = item
  points.forEach((p, k) => {
    const u = side(p); if (u >= -eps) front.push(p); if (u <= eps) back.push(p)
    if (item.line && k) return
    const q = points[(k + 1) % points.length]; const v = side(q)
    if ((u > eps && v < -eps) || (u < -eps && v > eps)) { const m = mix(p, q, u / (u - v)); front.push(m); back.push(m) }
  })
  return [cut(item, front), cut(item, back)]
}
function build(items, eps) {
  const root = items.findIndex(i => i.fill); if (root < 0) return { same: items }
  const { normal, points: [o] } = items[root]; const side = p => dot(normal, sub(p, o)); const node = { normal, same: [], front: [], back: [] }
  for (const item of items) {
    const d = item.points.map(side); const up = d.some(v => v > eps); const down = d.some(v => v < -eps)
    if (!up && !down) node.same.push(item); else if (!down) node.front.push(item); else if (!up) node.back.push(item)
    else { const [f, b] = split(item, side, eps); node.front.push(f); node.back.push(b) }
  }
  node.same.sort((a, b) => Number(!a.fill) - Number(!b.fill))
  node.front = node.front.length ? build(node.front, eps) : null; node.back = node.back.length ? build(node.back, eps) : null
  return node
}
function walk(node, eye, out) {
  if (!node) return
  const ahead = node.normal && dot(node.normal, eye) >= 0
  if (node.normal) walk(ahead ? node.back : node.front, eye, out)
  out.push(...node.same)
  if (node.normal) walk(ahead ? node.front : node.back, eye, out)
}
const inside = (x, y, ring) => ring.reduce((hit, [a, b], k) => { const [c, d] = ring[(k + 1) % ring.length]; return (b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a ? !hit : hit }, false)
const LIGHT = [0.3, -0.45, 0.84]
const shade = (hex, normal, eye) => { const n = dot(normal, eye) < 0 ? normal.map(v => -v) : normal; const k = 0.88 + 0.12 * Math.max(0, dot(n, LIGHT)); return `#${[1, 3, 5].map(p => Math.round(parseInt(hex.slice(p, p + 2), 16) * k).toString(16).padStart(2, '0')).join('')}` }

export const VIEW = { az: -55, el: 24 }
/** Subscripts have their own characters, so figure text can stay plain. */
const plain = text => String(text).replace(/_\{e\}/g, 'ₑ').replace(/_\{r\}/g, 'ᵣ').replace(/_\{p\}/g, 'ₚ').replace(/[_^]\{([^}]*)\}/g, '$1')
export function render(s, { az, el } = VIEW, { width = 760, height = 360, ground = true, font = 13 } = {}) {
  // The legend is laid out first: with more than two lines the drawing starts below it.
  const lines = ['']; for (const t of s.legend.map(plain)) { const n = lines.length - 1; if (!lines[n]) lines[n] = t; else if (lines[n].length + t.length < width / (6.8 * font / 13)) lines[n] += ` · ${t}`; else lines.push(t) }
  const head = Math.max(46, 14 + 16 * lines.length)
  // A narrow figure has its colour key below the drawing instead of beside it.
  const below = width < 560 && s.zones.length > 0; const rows = Math.ceil(s.zones.length / 2); const total = height + (below ? 20 * rows + 6 : 0); const f = canvas(width, total); const A = az * Math.PI / 180; const E = el * Math.PI / 180
  const eye = [Math.cos(E) * Math.cos(A), Math.cos(E) * Math.sin(A), Math.sin(E)]; const right = [-Math.sin(A), Math.cos(A), 0]; const up = [-Math.sin(E) * Math.cos(A), -Math.sin(E) * Math.sin(A), Math.cos(E)]
  const solid = s.items.flatMap(i => i.points); const low = [0, 1, 2].map(k => Math.min(...solid.map(p => p[k]))); const high = [0, 1, 2].map(k => Math.max(...solid.map(p => p[k])))
  const size = Math.hypot(...sub(high, low)); const off = 0.075 * size; const mid = mix(low, high, 0.5); const sx = eye[0] >= 0 ? 1 : -1; const sy = eye[1] >= 0 ? 1 : -1
  const view = { sx, sy, off, right, near: { x: sx > 0 ? high[0] : low[0], y: sy > 0 ? high[1] : low[1] } }
  const dims = s.dims.flatMap(d => { const v = typeof d === 'function' ? d(view) : [d]; return v.map(k => ({ ...k, out: typeof k.out === 'function' ? k.out(view) : k.out })) })
  const arrows = s.arrows.map(({ direction: [dx, dy], text }) => {
    const reach = Math.abs(dx) * (high[0] - low[0]) / 2 + Math.abs(dy) * (high[1] - low[1]) / 2; const aside = dx ? -sy * dx * 0.26 * (high[1] - low[1]) : sx * dy * 0.26 * (high[0] - low[0]) // clear of the dimension text at mid-length
    const at = (along, across) => [mid[0] - dx * (reach + along) - dy * (across + aside), mid[1] - dy * (reach + along) + dx * (across + aside), 0]; const n = off
    return { text, tail: at(5.1 * n, 0), points: [at(5 * n, -0.28 * n), at(3.4 * n, -0.28 * n), at(3.4 * n, -0.7 * n), at(2.4 * n, 0), at(3.4 * n, 0.7 * n), at(3.4 * n, 0.28 * n), at(5 * n, 0.28 * n)] }
  })
  const flat = p => [dot(p, right), -dot(p, up)]
  const all = [...solid, ...dims.flatMap(d => [add(d.p, d.out), add(d.q, d.out)]), ...arrows.flatMap(a => a.points)].map(flat)
  const box = [0, 1].map(k => [Math.min(...all.map(p => p[k])), Math.max(...all.map(p => p[k]))]); const area = { x: 44, y: head, w: width - 44 - (s.zones.length && !below ? 190 : 44), h: height - head - 24 }
  const k = Math.min(area.w / (box[0][1] - box[0][0]), area.h / (box[1][1] - box[1][0])); const shift = [area.x + (area.w - k * (box[0][0] + box[0][1])) / 2, area.y + (area.h - k * (box[1][0] + box[1][1])) / 2]
  const at = p => { const [x, y] = flat(p); return [shift[0] + k * x, shift[1] + k * y] }
  const g = 0.9 * off; if (ground) f.poly([[low[0] - g, low[1] - g], [high[0] + g, low[1] - g], [high[0] + g, high[1] + g], [low[0] - g, high[1] + g]].map(([x, y]) => at([x, y, 0])), '#eef3f7', { stroke: 'none' })
  for (const a of arrows) { f.poly(a.points.map(at), WIND, { stroke: 'none' }); const [x, y] = at(a.tail); f.text(x, y + (dot(sub(a.tail, a.points[3]), up) > 0 ? -6 : 14), a.text, { fill: WIND, 'font-weight': 600 }) }
  const order = []; const eps = 1e-6 * size
  // Lines move a little toward the viewer, which does not change their projection, so the faces they bound cannot cover them.
  walk(build(s.items.map(i => (i.label ? { ...i, points: [add(i.points[0], i.normal, 1e-3 * size)] } : i.line ? { ...i, points: i.points.map(p => add(p, eye, 2e-3 * size)) } : i)), eps), eye, order)
  const drawn = []; const texts = []
  order.forEach((item, n) => {
    const p = item.points.map(at)
    if (item.label) { if (dot(item.normal, eye) > 0.08) texts.push({ item, at: p[0], n }); return }
    if (item.line) { if (p.length > 1) f.path(p, { stroke: item.color, 'stroke-width': item.w, 'stroke-linecap': 'round', ...(item.dash && { 'stroke-dasharray': item.dash }) }); return }
    if (p.length < 3) return
    const fill = shade(item.fill, item.normal, eye); f.poly(p, fill, item.opacity < 1 ? { 'fill-opacity': item.opacity, stroke: 'none' } : { stroke: fill, 'stroke-width': 0.6 }); if (item.opacity === 1) drawn.push({ p, n })
  })
  for (const { item, at: [x, y], n } of texts) if (!drawn.some(d => d.n > n && inside(x, y, d.p))) f.text(x, y + 4, plain(item.label), { 'font-weight': 600, ...item.more, 'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 2.4, 'stroke-linejoin': 'round' })
  for (const d of dims) {
    const a = at(add(d.p, d.out)); const b = at(add(d.q, d.out)); const o = flat(d.out); const m = Math.hypot(...o); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 6) continue
    for (const [p, end] of [[d.p, a], [d.q, b]]) f.path([at(p), [end[0] + (m ? 4 * o[0] / m : 0), end[1] + (m ? 4 * o[1] / m : 0)]], { stroke: MUTED, 'stroke-width': 0.5 })
    if (d.lead) f.path([at(d.lead), b], { stroke: MUTED, 'stroke-width': 0.5 })
    f.path([a, b], { stroke: MUTED }); for (const [x, y] of [a, b]) f.path([[x - 3, y + 3], [x + 3, y - 3]], { stroke: MUTED, 'stroke-width': 1.4 })
    // The text sits beside the line, on the side away from the building.
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let u = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; if (u[0] * o[0] + u[1] * o[1] < 0) u = u.map(v => -v)
    f.text((a[0] + b[0]) / 2 + 9 * u[0], (a[1] + b[1]) / 2 + 12 * u[1] + 4, plain(d.text), { 'font-weight': 600, fill: '#36506b', 'text-anchor': u[0] > 0.35 ? 'start' : u[0] < -0.35 ? 'end' : 'middle' })
  }
  lines.forEach((t, n) => f.text(14, 18 + 16 * n, t, { 'text-anchor': 'start' }))
  s.zones.forEach((z, n) => { const y = below ? height + 20 * (n % rows) : 44 + n * 21; const x = below ? 14 + (n >= rows ? width / 2 : 0) : width - 168; const end = below ? x + width / 2 - 32 : width - 14; f.rect(x, y, 16, 13, z.fill, { 'stroke-width': 0.6 }); f.text(x + 23, y + 11, plain(z.name), { 'text-anchor': 'start' }); if (z.value) f.text(end, y + 11, plain(z.value), { 'text-anchor': 'end', 'font-weight': 600 }) })
  return f
}
