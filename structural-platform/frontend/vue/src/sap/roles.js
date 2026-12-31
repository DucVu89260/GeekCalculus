/** Member types from the user's name prefixes, and the drawing direction expected for each. */
export const ROLES = ['column', 'rafter', 'parapet', 'canopy', 'other']
export const DEFAULT_PREFIXES = Object.freeze({ column: 'SC, C', rafter: 'R, RF', parapet: 'PA', canopy: 'CN, CAN' })
export const roleText = {
  column: ['Cột thép', 'Column'], rafter: ['Kèo thép', 'Rafter'], parapet: ['Tường chắn mái', 'Parapet'], canopy: ['Canopy', 'Canopy'], other: ['Khác', 'Other'],
}
export const directionText = {
  column: ['từ dưới lên trên', 'from bottom to top'], rafter: ['từ đỉnh mái xuống mép mái', 'from ridge to eave'],
  parapet: ['từ dưới lên trên', 'from bottom to top'], canopy: ['từ cột ra ngoài', 'from the column outward'],
}
const letters = name => /^[A-Z]+/.exec(String(name ?? '').trim().toUpperCase())?.[0] ?? ''
export const parsePrefixes = text => String(text ?? '').toUpperCase().split(/[^A-Z]+/).filter(Boolean)
/** The leading letters must equal a prefix (C1, SC-2). Longer words match prefixes of two letters or more (CANOPY1); a lone C or R never claims CHS or RHS. */
export function roleOfName(name, prefixes = DEFAULT_PREFIXES) {
  const word = letters(name); if (!word) return null
  let best = null
  for (const role of ROLES.slice(0, 4)) for (const p of parsePrefixes(prefixes[role])) {
    const fits = word === p || (p.length > 1 && word.startsWith(p))
    if (fits && (!best || p.length > best.length)) best = { role, length: p.length }
  }
  return best?.role ?? null
}
const slope = (a, b) => { const v = b.map((x, i) => x - a[i]); const L = Math.hypot(...v); return { rise: L ? v[2] / L : 0, L } }
/** Direction against the convention: OK, REVERSED (I and J swapped), LEVEL (cannot be told) or SHAPE (does not look like this member type). */
export function directionOf(role, a, b, hostAt = () => false, frame = null) {
  const { rise, L } = slope(a, b); const steep = Math.abs(rise) > 0.7
  if (!L || role === 'other') return 'OK'
  if (role === 'column' || role === 'parapet') return !steep ? 'SHAPE' : rise > 0 ? 'OK' : 'REVERSED'
  if (role === 'rafter') return steep ? 'SHAPE' : Math.abs(rise) < 1e-4 ? 'LEVEL' : rise < 0 ? 'OK' : 'REVERSED'
  if (steep) return 'SHAPE'
  return hostAt(a, frame) ? 'OK' : hostAt(b, frame) ? 'REVERSED' : 'LEVEL'
}
export const TOL = 1e-3 // m
export const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
/** Position of p along a–b when it lies on that line strictly between the ends, otherwise null. */
export function inside(p, a, b) {
  const v = b.map((x, i) => x - a[i]); const L2 = v.reduce((s, x) => s + x * x, 0); if (!L2) return null
  const t = p.reduce((s, x, i) => s + (x - a[i]) * v[i], 0) / L2; const L = Math.sqrt(L2)
  return t * L > TOL && (1 - t) * L > TOL && distance(p, a.map((x, i) => x + t * v[i])) <= TOL ? t * L : null
}
/** Classified frames of a SAP2000 frame list. The section name is read first, then the frame name; `manual` overrides both. */
export function classifyFrames(inventory, prefixes = DEFAULT_PREFIXES, manual = {}) {
  const at = p => inventory.points[p]?.xyz ?? [0, 0, 0]
  const list = inventory.frames.map(f => {
    const bySection = roleOfName(f.section, prefixes); const byFrame = roleOfName(f.frame, prefixes); const given = manual[f.frame]
    return { ...f, a: at(f.point_i), b: at(f.point_j), role: given ?? bySection ?? byFrame ?? 'other', basis: given ? 'manual' : bySection ? 'section' : byFrame ? 'frame' : 'none' }
  })
  const columns = list.filter(f => f.role === 'column' || f.role === 'rafter')
  const host = (p, frame) => columns.some(c => c.frame !== frame && (distance(p, c.a) <= TOL || distance(p, c.b) <= TOL || inside(p, c.a, c.b) !== null))
  for (const f of list) f.direction = directionOf(f.role, f.a, f.b, host, f.frame)
  return list
}
