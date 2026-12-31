/** What meets at each end of a member. Geometry only: nothing about stiffness is inferred. */
import { TOL, distance, inside } from './roles.js'

const unit = (from, to) => { const L = distance(from, to) || 1; return to.map((v, i) => (v - from[i]) / L) }
const angle = (u, v) => Math.acos(Math.min(1, Math.max(-1, u.reduce((s, x, i) => s + x * v[i], 0)))) * 180 / Math.PI

/** Every other frame that touches this end: `at` is I, J or span, `bend` is the change of direction in degrees when passing through. */
export function endNeighbours(member, end, list) {
  const p = end === 'I' ? member.a : member.b; const away = unit(p, end === 'I' ? member.b : member.a)
  return list.flatMap(o => {
    if (o.frame === member.frame) return []
    const at = distance(p, o.a) <= TOL ? 'I' : distance(p, o.b) <= TOL ? 'J' : inside(p, o.a, o.b) !== null ? 'span' : null
    if (!at) return []
    const other = at === 'J' ? unit(p, o.a) : unit(p, o.b); const bend = 180 - angle(away, other)
    return [{ frame: o.frame, role: o.role, section: o.section, at, x: at === 'span' ? inside(p, o.a, o.b) : at === 'I' ? 0 : distance(o.a, o.b), bend: at === 'span' ? Math.min(bend, 180 - bend) : bend }]
  })
}
/** Joint kinds at an end, most specific first. An end can offer several, e.g. a rafter on an interior column at the ridge. */
export function endContext(member, end, list, restraint) {
  const near = endNeighbours(member, end, list); const kinds = []; const add = (kind, other = null) => kinds.push({ kind, other })
  if (restraint?.slice(0, 3).some(Boolean)) add('base')
  const upright = role => role === 'column' || role === 'parapet'
  for (const o of near) {
    const through = o.at !== 'span' && o.bend <= 5
    if (through && (o.role === member.role || (upright(o.role) && upright(member.role)))) add('splice', o)
    else if (member.role === 'rafter' && o.role === 'rafter' && o.at !== 'span') add('ridge', o)
    else if (upright(o.role) && !upright(member.role)) add('to_column', o)
    else if (upright(member.role) && ['rafter', 'canopy', 'other'].includes(o.role) && !through) add('from_column', o)
    else add('joint', o)
  }
  const order = ['base', 'splice', 'ridge', 'to_column', 'from_column', 'joint']
  kinds.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind))
  return { kinds: kinds.length ? kinds : [{ kind: 'free', other: null }], neighbours: near, supported: restraint === null || restraint === undefined ? null : kinds[0]?.kind === 'base' }
}
/** Straight run of frames of the same type through this one: the length when no bracing is declared. */
export function runLength(member, list) {
  const seen = new Set([member.frame]); let L = distance(member.a, member.b)
  for (const start of ['I', 'J']) {
    let here = member; let end = start
    for (;;) {
      const next = endNeighbours(here, end, list).find(o => o.role === member.role && o.at !== 'span' && o.bend <= 1 && !seen.has(o.frame))
      if (!next) break
      seen.add(next.frame); here = list.find(f => f.frame === next.frame); L += distance(here.a, here.b); end = next.at === 'I' ? 'J' : 'I'
    }
  }
  return { L, frames: [...seen] }
}
export const kindText = {
  base: ['Chân cột trên móng', 'Column base'], splice: ['Nối thẳng', 'Straight splice'], ridge: ['Đỉnh kèo', 'Ridge'], to_column: ['Liên kết vào cột', 'To the column'],
  from_column: ['Cột nhận cấu kiện', 'Column receiving a member'], joint: ['Nút giao', 'Joint'], free: ['Đầu tự do', 'Free end'],
}
