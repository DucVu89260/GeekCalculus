/** Chapter 30: components and cladding, Parts 1 to 6. */
import { bandPressure, deriveSlope, edgeWidth, enclosureSection, gust, gustSection, internalPressure, levels, siteSection, slopeFields, slopeLines, topographic, velocityAt } from './common.mjs'
import { FT, FT2, PSF, linear, logArea, num, pick, require, tick, zero } from './core.mjs'
import { GCp, HIGH, LOW_ROOFS, LOW_WALL, groupOf, laterRoof, slopeFigure } from './cladding-data.mjs'
import { exposureFactor } from './directional-simplified.mjs'
import { isLater, own } from './editions.mjs'
import { canvas, local } from './figure.mjs'
import { SPEED_NOTE, simplifiedFactor } from './low-rise.mjs'
import { CLADDING_200, PNET30_200, PNET30_OVERHANG_200 } from './tables.mjs'

const MIN = 0.77
const H = ['Chiều cao h', 'Height h']; const THETA = ['Góc dốc mái θ', 'Roof angle θ']
export const limited = p => (p < 0 ? Math.min(p, -MIN) : Math.max(p, MIN))
export const FLOOR = { floor30: true, table: '30.3-1', equation: '30.3-1' }
export const STRENGTH = ['Mỗi bộ phận tính với cả áp lực dương và âm lớn nhất. W ở mức tới hạn: 1,0W với LRFD, 0,6W với ASD.', 'Design each component for the largest positive and negative pressures. W is strength level: 1.0W in LRFD, 0.6W in ASD.']
const AREA = [0.93, 1.86, 4.65, 9.3, 18.6, 46.5]
const member = (key, vi, en, span, spacing) => [
  pick(`${key}By`, `${vi}: nhập theo`, `${en}: given by`, 'area', [['area', 'Diện tích gió hữu hiệu A', 'Effective wind area A'], ['member', 'Nhịp và bước', 'Span and spacing']]),
  num(`${key}Area`, `${vi} A (m²)`, `${en} A (m²)`, 2, { show: i => i[`${key}By`] !== 'member' }),
  num(`${key}Span`, `${vi}: nhịp l (m)`, `${en}: span l (m)`, span, { show: i => i[`${key}By`] === 'member' }), num(`${key}Spacing`, `${vi}: bước s (m)`, `${en}: spacing s (m)`, spacing, { show: i => i[`${key}By`] === 'member' })]
const areas = more => ({ title: ['Cấu kiện và diện tích gió hữu hiệu', 'Members and effective wind area'], fields: [...member('wall', 'Cấu kiện tường', 'Wall component', 8, 1.2), ...member('roof', 'Cấu kiện mái', 'Roof component', 8, 1.4), ...more] })
/** A = l·max(s; l/3) for members entered by span and spacing (26.2). */
function deriveAreas(i) { for (const key of ['wall', 'roof']) if (i[`${key}By`] === 'member') i[`${key}Area`] = i[`${key}Span`] * Math.max(i[`${key}Spacing`], i[`${key}Span`] / 3) }
const derive = i => { deriveSlope(i, { eave: true }); deriveAreas(i) }
/** Line loads of members entered by span and spacing: design pressure × spacing. */
function lineLoads(ctx, i, wall, roof) {
  const list = [['wall', ['Dầm tường', 'Wall member'], wall], ['roof', ['Xà gồ mái', 'Roof member'], roof]].filter(([key]) => i[`${key}By`] === 'member'); if (!list.length) return
  ctx.block('Tải phân bố lên cấu kiện', 'Line loads on members'); const rows = []
  for (const [key, name, zones] of list) {
    const l = i[`${key}Span`]; const s = i[`${key}Spacing`]; ctx.calc([`A, ${name[0].toLowerCase()}`, `A, ${name[1].toLowerCase()}`], 'l·max(s; l/3)', '[l] · max([s]; [l] / 3)', { l, s }, 'm²', '26.2')
    const worst = zones.reduce((a, b) => (Math.abs(b[5]) > Math.abs(a[5]) ? b : a)); const w = ctx.calc([`w, ${name[0].toLowerCase()}, vùng ${worst[0]}`, `w, ${name[1].toLowerCase()}, zone ${worst[0]}`], 'p·s', '[p] · [s]', { p: worst[5], s }, 'kN/m'); ctx.result([`${name[0]}, tải lớn nhất (vùng ${worst[0]})`, `${name[1]}, largest load (zone ${worst[0]})`], w, 'kN/m')
    const names = [...new Set(zones.flatMap(r => String(r[0]).split(', ')))]; const of = (zone, sign) => zones.find(r => String(r[0]).split(', ').includes(zone) && r[1] === sign)?.[5] ?? null
    names.forEach((zone, k) => { const out = of(zone, '−'); const push = of(zone, '+'); rows.push([k ? '' : name, zone, out, push, out === null ? null : out * s, push === null ? null : push * s]) })
  }
  ctx.table(['Tải lên cấu kiện, w = p·s', 'Member loads, w = p·s'], [['Cấu kiện', 'Member'], ['Vùng', 'Zone'], ['p hút (kPa)', 'p, suction (kPa)'], ['p đẩy (kPa)', 'p, pressure (kPa)'], ['w hút (kN/m)', 'w, suction (kN/m)'], ['w đẩy (kN/m)', 'w, pressure (kN/m)']], rows, '30.2.2')
}
export const AREA_NOTE = ['A là nhịp × bề rộng hữu hiệu, bề rộng hữu hiệu không nhỏ hơn 1/3 nhịp; với liên kết của tấm lợp, A không lớn hơn phần diện tích truyền vào một liên kết (26.2).', 'A is the span times an effective width of at least one third of the span; for cladding fasteners A is not more than the area tributary to one fastener (26.2).']
const byArea = (ctx, title, zones, head, value, clause) => ctx.table(title, [['Vùng', 'Zone'], ['Dấu', 'Sign'], ...AREA.map(a => [String(a).replace('.', ','), String(a)].map(v => `${v} m²`))], zones.flatMap(([name, list]) => list.map(([sign, points], k) => [k ? '' : name, sign, ...AREA.map(a => value(points, a))])), clause)
const HEAD = [['Bề mặt', 'Surface'], ['Vùng', 'Zone'], 'A (m²)', 'GC_{p}', 'q(GC_{p} ∓ GC_{pi})', ['p thiết kế (kPa)', 'Design p (kPa)']]

/** Zones of a set as [zone, [[sign, points], ...]] with optional changes of a figure note. */
export const listed = (zones, scale = 1, change = z => z) => Object.entries(zones).map(([name, z]) => { const c = change(z, name); const k = p => p.map(([a, v]) => [a, v * scale]); return [name, [['−', k(c.minus)], ['+', c.plus && k(c.plus)]].filter(e => e[1])] })
function pressures(ctx, surface, zones, area, q, GCpi, clause) {
  const rows = zones.flatMap(([zone, list]) => list.map(([sign, points]) => { const g = GCp(points, area / FT2); const p = g < 0 ? q * (g - GCpi) : q * (g + GCpi); return [zone, sign, area, g, p, limited(p)] }))
  const worst = rows.reduce((a, b) => (Math.abs(b[4]) > Math.abs(a[4]) ? b : a))
  ctx.calc(['p, vùng ' + worst[0], 'p, zone ' + worst[0]], 'q_{h}(GC_{p} − GC_{pi})', worst[3] < 0 ? '[q] · ([g] − [i])' : '[q] · ([g] + [i])', { q, g: worst[3], i: GCpi }, 'kPa', 'Eq. 30.4-1')
  ctx.table([`${surface[0]}: áp lực thiết kế, tối thiểu 0,77 kPa`, `${surface[1]}: design pressures, at least 0.77 kPa`], HEAD, rows.map((r, k) => [k ? '' : surface, ...[r[0], r[2], r[3], r[4], r[5]]]), clause, { 2: 2, 3: 3 })
  return rows
}
const pressureOf = (q, GCpi) => (points, a) => { const g = GCp(points, a / FT2); return limited(g < 0 ? q * (g - GCpi) : q * (g + GCpi)) }
const worstOf = (rows, sign) => rows.filter(r => Math.sign(r[4]) === sign).reduce((a, b) => (Math.abs(b[5]) > Math.abs(a?.[5] ?? 0) ? b : a), null)
function summary(ctx, i, wall, roof) {
  for (const [name, rows, sign] of [[['Tường, áp lực đẩy lớn nhất', 'Walls, largest pressure'], wall, 1], [['Tường, hút lớn nhất', 'Walls, largest suction'], wall, -1], [['Mái, áp lực đẩy lớn nhất', 'Roof, largest pressure'], roof, 1], [['Mái, hút lớn nhất', 'Roof, largest suction'], roof, -1]]) { const r = worstOf(rows, sign); if (r) ctx.result([`${name[0]} (vùng ${r[0]})`, `${name[1]} (zone ${r[0]})`], r[5], 'kPa') }
  lineLoads(ctx, i, wall, roof)
}
/** 30.9: both faces of a parapet. `wall` and `roof` are zone lists. */
function parapets(ctx, i, area, wall, roof, options) {
  const { q } = velocityAt(ctx, i, i.hp, { ...options, name: 'p' })
  const value = (zones, zone, sign) => { const exact = zones.filter(k => k[0] === zone); return Math[sign === '−' ? 'min' : 'max'](...(exact.length ? exact : zones.filter(k => k[0].split(', ').some(n => n.startsWith(zone)))).map(k => GCp(k[1].find(l => l[0] === sign)[1], area / FT2))) }
  const rows = [['4', '2'], ['5', '3']].flatMap(([w, r], k) => { const plus = value(wall, w, '+'); const back = value(roof, r, '−'); const minus = value(wall, w, '−'); const place = k ? ['Góc', 'Corner'] : ['Mép', 'Edge']; return [[place, ['A, đón gió', 'A, windward'], plus, back, limited(q * (plus - back))], ['', ['B, khuất gió', 'B, leeward'], plus, minus, limited(q * (plus - minus))]] })
  ctx.table(['Áp lực thực trên parapet: tổng hai mặt', 'Net pressure on the parapet: both faces'], [['Vị trí', 'Position'], ['Trường hợp', 'Load case'], ['GC_{p} mặt trước', 'GC_{p}, front'], ['GC_{p} mặt sau', 'GC_{p}, back'], 'p (kPa)'], rows, 'Eq. 30.9-1; Fig. 30.9-1', { 2: 3, 3: 3 })
  ctx.note('Parapet: áp lực trong bằng nhau ở hai mặt nên triệt tiêu trong áp lực thực; khi tính riêng từng mặt của parapet rỗng phải cộng ±q_{p}GC_{pi}.', 'Parapets: the internal pressure is equal on both faces and cancels in the net pressure; add ±q_{p}GC_{pi} when one face of a hollow parapet is designed alone.')
}
/** Zone rectangles of the roof plan, [name, x, y, width, depth]; x runs along the ridge, y from the high edge or eave across it. Later rectangles cover earlier ones. */
export function roofPlan(layout, L, B, a, { h, names = {} } = {}) {
  const all = ['1', 0, 0, L, B]; const edges = (y0, y1) => [['2', 0, y0, L, a], ['2', 0, y1 - a, L, a]]; const ends = [['2', 0, 0, a, B], ['2', L - a, 0, a, B]]; const mirror = (name, y, w, d) => [[name, 0, y, w, d], [name, L - w, y, w, d]]
  const n = name => names[name] ?? name
  if (layout === 'flat16') { const s = 0.6 * h; const t = 0.2 * h; return [['2', 0, 0, L, B], ['1', s, s, L - 2 * s, B - 2 * s], ["1'", 2 * s, 2 * s, L - 4 * s, B - 4 * s], ...[0, 1].flatMap(k => [...mirror('3', k * (B - Math.min(t, B)), Math.min(s, L), Math.min(t, B)), ...mirror('3', k * (B - Math.min(s, B)), Math.min(t, L), Math.min(s, B))])] }
  if (layout === 'gable16') return [all, [n('2e'), 0, 0, L, a], [n('2e'), 0, B - a, L, a], [n('2r'), 0, B / 2 - a, L, 2 * a], ...mirror(n('2n'), 0, a, B), ...mirror(n('3r'), B / 2 - a, a, 2 * a), ...mirror(n('3e'), 0, a, a), ...mirror(n('3e'), B - a, a, a)]
  if (layout === 'hip16') return [all, [n('2e'), 0, 0, L, a], [n('2e'), 0, B - a, L, a], ...mirror(n('2e'), 0, a, B), ...[0, B - a].flatMap(y => mirror('3', y, a, a))]
  if (layout === 'rings') return [['3', 0, 0, L, B], ['2', a, a, L - 2 * a, B - 2 * a], ['1', 2 * a, 2 * a, L - 4 * a, B - 4 * a]]
  if (layout === 'high') return [all, ...edges(0, B), ...ends, ...[0, B - a].flatMap(y => mirror('3', y, 2 * a, a)), ...[0, B - 2 * a].flatMap(y => mirror('3', y, a, 2 * a))]
  if (layout === 'gable') return [all, ...edges(0, B), ['2', 0, B / 2 - a, L, 2 * a], ...ends, ...mirror('3', 0, a, a), ...mirror('3', B / 2 - a, a, 2 * a), ...mirror('3', B - a, a, a)]
  if (layout === 'mono10') return [all, ...mirror("2'", 0, 2 * a, B), ["2'", 0, 0, L, 2 * a], ['2', 2 * a, B - a, L - 4 * a, a], ...mirror("3'", 0, 4 * a, 2 * a), ...mirror('3', B - 2 * a, 2 * a, 2 * a)]
  if (layout === 'mono30') return [all, ...ends, ['2', 0, 0, L, 2 * a], ['2', 0, B - a, L, a], ...mirror('3', 0, 4 * a, 2 * a)]
  if (layout === 'mono') return [all, ...ends, ['2', 0, 0, L, 2 * a], ['2', 0, B - a, L, a], ...mirror('3', 0, 4 * a, 2 * a), ...mirror('3', B - 2 * a, a, 2 * a)]
  if (layout === 'sawtooth') return [all, ...edges(0, B), ...ends, ...[0, B - a].flatMap(y => mirror('3', y, 2 * a, a))]
  return [all, ...edges(0, B), ...ends, ...[0, B - a].flatMap(y => mirror('3', y, a, a))]
}
/** Hip roof in plan: strips a wide on both sides of the ridge and of the four hips, the corner zones, and the lines of the hips and the ridge. */
export function hipStrips(L, B, a) {
  if (L < B) { const t = hipStrips(B, L, a); const turn = list => list.map(p => p.map(([u, v]) => [v, u])); return { strips: turn(t.strips), corners: turn(t.corners), ridges: turn(t.ridges) } }
  const r = B / 2; const d = a * Math.SQRT2; const out = { strips: [], corners: [], ridges: [[[r, r], [L - r, r]]] }
  for (const mx of [0, 1]) for (const my of [0, 1]) {
    const at = ([u, v]) => [mx ? L - u : u, my ? B - v : v]
    out.strips.push([[0, 0], [d, 0], [r - a + d, r - a], [L / 2, r - a], [L / 2, r], [r - d, r], [0, d]].map(at)); out.corners.push([[0, 0], [a, 0], [a, a], [0, a]].map(at)); out.ridges.push([[0, 0], [r, r]].map(at))
  }
  return out
}
const FILL = { "1'": '#f3f7fb', '2e': '#d0dfec', '2r': '#a3bfd8', '2n': '#b9cfe2', '3e': '#e6c39e', '3r': '#c98a52', 1: '#e4edf5', 2: '#b9cfe2', "2'": '#8fb0cf', 3: '#dba878', "3'": '#c98a52' }
/** Name of the strips along the hips and the ridge. */
export const hipName = (layout, names = {}) => (layout === 'hip16' ? names['2r'] ?? '2r' : '2')
function planFigure(vi, L, B, a, layout, where, more = {}) {
  const f = canvas(760, 350); const k = Math.min(420 / L, 220 / B); const x = 330 - L * k / 2; const y = 36; const w = L * k; const h = B * k; const plan = roofPlan(layout, L, B, a, more); const hip = layout.startsWith('hip'); const ridge = hipName(layout, more.names)
  for (const [name, u, v, s, t] of plan) if (s > 0 && t > 0) f.rect(x + u * k, y + v * k, s * k, t * k, FILL[name], { 'stroke-width': 0.5 })
  if (hip) {
    const at = ([u, v]) => [x + u * k, y + v * k]; const { strips, corners, ridges } = hipStrips(L, B, a)
    for (const p of strips) f.poly(p.map(at), FILL[ridge], { 'stroke-width': 0.5 })
    for (const p of ridges) f.path(p.map(at), { stroke: '#50627a' })
    for (const p of corners) f.poly(p.map(at), FILL[3], { 'stroke-width': 0.5 })
  }
  if (layout.startsWith('gable')) f.path([[x, y + h / 2], [x + w, y + h / 2]], { stroke: '#50627a' })
  f.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 'none', { 'stroke-width': 1.4 })
  ;[...new Set([...plan.filter(z => z[3] > 0 && z[4] > 0).map(z => z[0]), ...(hip ? [ridge] : [])])].sort().forEach((name, n) => { f.rect(640, y + 4 + n * 26, 18, 14, FILL[name]); f.text(666, y + 16 + n * 26, `${vi ? 'Vùng' : 'Zone'} ${name}`, { 'text-anchor': 'start' }) })
  if (layout.startsWith('mono') || layout === 'sawtooth') { f.text(x + w / 2, y - 8, vi ? 'Mép mái cao' : 'High edge', { fill: '#50627a' }) }
  if (layout === 'flat16') f.dimH(y + h + 12, x, x + Math.min(0.6 * more.h, L) * k, `0.6h = ${local(0.6 * more.h, vi)} m`); else f.dimH(y + h + 12, x, x + a * k, `a = ${local(a, vi)} m`); f.dimH(y + h + 38, x, x + w, `${local(L, vi)} m`); f.dimV(x - 14, y, y + h, `${local(B, vi)} m`, -1)
  f.title = (vi ? 'Mặt bằng phân vùng mái' : 'Roof zones in plan') + where; return f
}
const WALLS = (vi, ref) => (vi ? ` theo ${ref}. Tường: vùng 5 rộng a tại góc nhà, còn lại vùng 4` : ` of ${ref}. Walls: zone 5 is a wide at the building corners, zone 4 elsewhere`)
/** Plan layout for a figure of 30.4. */
export const layoutOf = (type, set) => (set.layout ? set.layout : set === LOW_ROOFS.a ? 'edge' : set === LOW_ROOFS.mono10 ? 'mono10' : set === LOW_ROOFS.mono30 ? 'mono30' : set === LOW_ROOFS.sawtooth ? 'sawtooth' : type === 'hip' ? 'hip' : 'gable')

/** ASCE 7-22, 30.7: on sloped roofs the overhang takes the roof coefficient on top and that of the adjacent wall below. */
function sumOverhang(ctx, i, set, wall, q, GCpi) {
  ctx.block('Mái đua', 'Roof overhangs'); const A = i.roofArea / FT2; const push = GCp(wall.find(z => z[0] === '5')[1].find(k => k[0] === '+')[1], A)
  ctx.text(...own([`Mặt trên lấy GC_{p} của mái (${set.ref.replace('Fig.', 'Hình')}), mặt dưới lấy GC_{p} của tường kề bên (Hình 30.3-1); hai mặt cùng chiều nhấc mái nên cộng trị số (30.7).`, `The top takes GC_{p} of the roof (${set.ref}), the bottom that of the adjacent wall (Fig. 30.3-1); both lift the overhang, so their magnitudes add (30.7).`]))
  ctx.table(['Áp lực hút, gồm mặt trên và mặt dưới', 'Suction, both faces included'], [['Vùng', 'Zone'], 'A (m²)', ['GC_{p} mặt trên', 'GC_{p}, top'], ['GC_{p} mặt dưới', 'GC_{p}, bottom'], 'q_{h}(GC_{p} − GC_{pi})', ['p thiết kế (kPa)', 'Design p (kPa)']], Object.entries(set.zones).map(([zone, z]) => { const top = GCp(z.minus, A); const p = q * (top - push - GCpi); return [zone, i.roofArea, top, push, p, limited(p)] }), own(`${set.ref}; Eq. 30.7-1`), { 1: 2, 2: 3, 3: 3 })
}

// ---- Part 1 ----
const ROOF_OPTIONS = [['gable', 'Bằng, hai dốc', 'Flat or gable'], ['hip', 'Bốn dốc', 'Hip'], ['mono', 'Một dốc', 'Monoslope'], ['multispan', 'Hai dốc nhiều nhịp', 'Multispan gable'], ['sawtooth', 'Răng cưa', 'Sawtooth'], ['stepped', 'Giật cấp (bằng)', 'Stepped (flat)']]
/** Figure and zones that apply to a roof type and slope, with the rules of the figure notes. */
export function lowRoof(type, theta, { edition = '7-10', ratio = 1 } = {}) {
  const later = edition !== '7-10'; const A = later ? laterRoof(edition, 'gable', 0) : LOW_ROOFS.a
  if (type === 'mono') return theta <= 3 ? A : theta <= 10 ? LOW_ROOFS.mono10 : (require(theta <= 30, 'Mái một dốc θ > 30° nằm ngoài Hình 30.4-5B.', 'A monoslope roof with θ > 30° is outside Fig. 30.4-5B.'), LOW_ROOFS.mono30)
  if (type === 'multispan') return theta <= 10 ? A : theta <= 30 ? LOW_ROOFS.multispan30 : (require(theta <= 45, 'θ > 45° nằm ngoài Hình 30.4-4.', 'θ > 45° is outside Fig. 30.4-4.'), LOW_ROOFS.multispan45)
  if (type === 'sawtooth') return theta <= 10 ? A : LOW_ROOFS.sawtooth
  if (type === 'stepped') { require(theta <= 7, 'Hình 30.4-3 chỉ cho mái bằng (θ ≤ 7°).', 'Fig. 30.4-3 is for flat roofs only (θ ≤ 7°).'); return A }
  require(theta <= 45, 'θ > 45° nằm ngoài Hình 30.4-2.', 'θ > 45° is outside Fig. 30.4-2.')
  if (later) return laterRoof(edition, type, theta, ratio)
  if (type === 'hip') require(theta <= 27, 'Mái bốn dốc θ > 27° nằm ngoài Hình 30.4-2.', 'A hip roof with θ > 27° is outside Fig. 30.4-2.')
  return LOW_ROOFS[slopeFigure(theta)]
}
export const claddingLow = {
  id: 'cladding-low-rise', group: 'cladding', ref: 'Fig. 30.4-1…6', shape: 'gable', editions: ['7-10', '7-16', '7-22'],
  title: ['Bao che nhà h ≤ 18,3 m', 'Cladding of buildings with h ≤ 18.3 m'],
  scope: ['Xà gồ, dầm tường, tấm lợp, cửa, liên kết của nhà kín hoặc kín một phần có mái bằng, hai dốc, bốn dốc, một dốc, nhiều nhịp, răng cưa hoặc giật cấp; gồm parapet và mái đua.', 'Purlins, girts, panels, windows and fasteners of enclosed or partially enclosed buildings with flat, gable, hip, monoslope, multispan, sawtooth or stepped roofs; parapets and overhangs included.'],
  basis: ['ASCE/SEI 7-10, Chương 30 Phần 1 và Phần 6.', 'ASCE/SEI 7-10, Chapter 30 Parts 1 and 6.'],
  sections: [{ title: ['Hình dạng nhà', 'Building geometry'], fields: [
    pick('roof', 'Dạng mái', 'Roof', 'gable', ROOF_OPTIONS), num('D', 'Bề rộng D (nhiều nhịp, răng cưa: bề rộng một nhịp) (m)', 'Width D (multispan, sawtooth: one module) (m)', 24), num('W', 'Chiều dài W (m)', 'Length W (m)', 48), ...slopeFields(zero('theta', 'Góc dốc mái θ (độ)', 'Roof angle θ (deg)', 6, { max: 45 }), { eave: true }), num('h', 'Chiều cao h: mép mái nếu θ ≤ 10°, còn lại trung bình mái (m)', 'Height h: eave if θ ≤ 10°, otherwise mean roof (m)', 8, { show: i => i.slopeBy !== 'ridge' }),
    num('h1', 'Chiều cao bậc trên h_{1} (m)', 'Height of the upper step h_{1} (m)', 4, { show: i => i.roof === 'stepped' }), tick('hasParapet', 'Có parapet', 'Parapet', false), num('hp', 'Cao độ đỉnh parapet h_{p} (m)', 'Height to the top of the parapet h_{p} (m)', 9, { show: i => i.hasParapet }), tick('overhang', 'Có mái đua', 'Roof overhang', false, { show: i => ['gable', 'hip'].includes(i.roof) })] }, areas([]), siteSection(), enclosureSection()],
  derive,
  run(ctx, i) {
    ctx.limit(H, i.h, '≤', 60 * FT, 'm', '30.4', 'h > 18,3 m: dùng Phần 3.', 'h > 18.3 m: use Part 3.')
    ctx.block('Áp lực vận tốc, áp lực trong, bề rộng vùng mép', 'Velocity pressure, internal pressure, edge width'); slopeLines(ctx, i, { eave: true })
    const { q } = velocityAt(ctx, i, i.h, { ...FLOOR, name: 'h' }); const { GCpi } = internalPressure(ctx, i); const later = isLater(i); const least = Math.min(i.D, i.W); const ratio = i.h / least; const set = lowRoof(i.roof, i.theta, { edition: i.edition, ratio }); const a = edgeWidth(ctx, i, Math.min(i.D, i.W), i.h, later ? 'Fig. 30.4-1' : set.ref.split(',')[0], i.theta)
    if (set.layout === 'flat16') { ctx.calc(['Bề rộng dải vùng 2 và vùng 1', 'Width of the strips of zones 2 and 1'], '0.6h', '0.6 · [h]', { h: i.h }, 'm', set.ref); ctx.calc(['Bề rộng vùng 3 tại góc mái', 'Width of zone 3 at the roof corners'], '0.2h', '0.2 · [h]', { h: i.h }, 'm', set.ref) }
    if (set.byHeight) { ctx.calc('h/B', ['B: cạnh nhỏ của mặt bằng', 'B: least plan dimension'], '[h] / [B]', { h: i.h, B: least }, '', set.ref); ctx.note('GC_{p} nội suy theo h/B giữa 0,5 và 0,8; B lấy cạnh nhỏ của mặt bằng, thiên về an toàn.', 'GC_{p} is interpolated in h/B between 0.5 and 0.8; B is the least plan dimension, which is conservative.') }
    ctx.note(...AREA_NOTE)
    const ref = set.ref; const flat = i.theta <= 10; const wall = listed(LOW_WALL.zones, flat ? 0.9 : 1)
    if (flat) ctx.note('θ ≤ 10°: GC_{p} của tường đã giảm 10% (Hình 30.4-1, chú thích 5).', 'θ ≤ 10°: wall GC_{p} is reduced by 10% (Fig. 30.4-1, note 5).')
    const shielded = (set === LOW_ROOFS.a || set.layout === 'flat16') && i.hasParapet && i.hp - i.h >= 0.9 && i.theta <= 7
    const hip = !later && i.roof === 'hip' && i.theta > 7 && i.theta <= 25
    const roof = listed(set.zones, 1, (z, name) => (shielded && /^[23]$/.test(name) ? { minus: name === '3' ? set.zones[2].minus : z.minus, plus: LOW_WALL.zones[name === '2' ? 4 : 5].plus.map(([x, v]) => [x, v * (flat ? 0.9 : 1)]) } : hip && name === '3' ? set.zones[2] : z))
    if (set.remark) ctx.note(...set.remark)
    if (shielded) ctx.note('Parapet cao từ 0,9 m: vùng 3 lấy như vùng 2, áp lực dương vùng 2, 3 lấy như tường vùng 4, 5 (Hình 30.4-2A, chú thích 5).', 'Parapet of 0.9 m or more: zone 3 is taken as zone 2, and positive values of zones 2 and 3 equal those of wall zones 4 and 5 (Fig. 30.4-2A, note 5).'); if (hip) ctx.note('Mái bốn dốc θ ≤ 25°: vùng 3 lấy như vùng 2 (Hình 30.4-2B, chú thích 7).', 'Hip roof with θ ≤ 25°: zone 3 is taken as zone 2 (Fig. 30.4-2B, note 7).')
    ctx.block('Tường', 'Walls'); const w = pressures(ctx, ['Tường', 'Walls'], wall, i.wallArea, q, GCpi, 'Fig. 30.4-1'); byArea(ctx, ['Tra nhanh theo A (kPa)', 'By effective area (kPa)'], wall, '', pressureOf(q, GCpi), 'Eq. 30.4-1; 30.2.2')
    ctx.block('Mái', 'Roof'); const r = pressures(ctx, ['Mái', 'Roof'], roof, i.roofArea, q, GCpi, ref); byArea(ctx, ['Tra nhanh theo A (kPa)', 'By effective area (kPa)'], roof, '', pressureOf(q, GCpi), 'Eq. 30.4-1; 30.2.2')
    if (i.roof === 'stepped') {
      require(i.h1 >= 3.05 && i.h1 / i.h >= 0.3 && i.h1 / i.h <= 0.7, 'Mái giật cấp: cần h_{1} ≥ 3,05 m và h_{1}/h từ 0,3 đến 0,7.', 'Stepped roof: h_{1} ≥ 3.05 m and h_{1}/h from 0.3 to 0.7 are needed.')
      const b = ctx.calc('b', '1.5h_{1} ≤ 30.5 m', 'min(1.5 · [h]; 30.5)', { h: i.h1 }, 'm', 'Fig. 30.4-3'); const plus = wall.map(([z, l]) => [z, l.filter(k => k[0] === '+')])
      ctx.text(`Mái bậc dưới, dải rộng b sát tường trên: xét thêm áp lực dương bằng tường. Tại giao với tường trên, vùng 3 lấy như vùng 2, vùng 2 như vùng 1.`, `Lower roof, strip b next to the upper wall: also apply the positive wall pressures. At the upper wall, zone 3 is taken as zone 2 and zone 2 as zone 1.`)
      pressures(ctx, ['Dải b của mái dưới', 'Strip b of the lower roof'], plus, i.roofArea, q, GCpi, 'Fig. 30.4-3'); if (!(b > 0)) return {}
    }
    if (i.overhang && ['gable', 'hip'].includes(i.roof) && !set.overhang) sumOverhang(ctx, i, set, wall, q, GCpi)
    else if (i.overhang && ['gable', 'hip'].includes(i.roof)) { ctx.block('Mái đua', 'Roof overhangs'); ctx.table(['Áp lực hút, gồm mặt trên và mặt dưới', 'Suction, both faces included'], [['Vùng', 'Zone'], 'A (m²)', 'GC_{p}', 'q_{h}(GC_{p} − GC_{pi})', ['p thiết kế (kPa)', 'Design p (kPa)']], Object.entries(set.overhang).map(([zone, points]) => { const g = GCp(points, i.roofArea / FT2); const p = q * (g - GCpi); return [zone, i.roofArea, g, p, limited(p)] }), `${set.overhangRef ?? ref}; Eq. 30.10-1`, { 1: 2, 2: 3 }); ctx.note('Tấm che mặt dưới mái đua lấy áp lực của tường kề bên (30.10).', 'The soffit takes the pressure of the adjacent wall (30.10).') }
    if (i.hasParapet) { require(i.hp >= i.h, 'Đỉnh parapet phải cao hơn mép mái.', 'The top of the parapet must be above the eave.'); ctx.block('Parapet', 'Parapets'); const zones = later ? roof : roof.map(([z, l]) => [z.split(',')[0], l]); parapets(ctx, i, i.wallArea, wall, zones, FLOOR) }
    summary(ctx, i, w, r); ctx.note(...STRENGTH)
    return { a, set }
  },
  figure(i, { geometry: g }, vi) { return planFigure(vi, i.W, i.D, g.a, layoutOf(i.roof, g.set), WALLS(vi, g.set.ref), { h: i.h, names: g.set.names }) },
}

// ---- Part 2 ----
export const claddingLowSimplified = {
  id: 'cladding-low-rise-simplified', group: 'cladding', ref: 'Fig. 30.5-1', shape: 'gable', editions: ['7-10'],
  title: ['Bao che nhà h ≤ 18,3 m, phương pháp đơn giản', 'Cladding of buildings with h ≤ 18.3 m, simplified'],
  scope: ['Nhà kín, đều đặn, h ≤ 18,3 m, mái bằng, hai dốc θ ≤ 45° hoặc bốn dốc θ ≤ 27°: áp lực thực tra bảng.', 'Enclosed regular buildings with h ≤ 18.3 m and flat, gable (θ ≤ 45°) or hip (θ ≤ 27°) roofs: tabulated net pressures.'],
  basis: ['ASCE/SEI 7-10, Chương 30 Phần 2.', 'ASCE/SEI 7-10, Chapter 30 Part 2.'],
  sections: [{ title: ['Hình dạng nhà', 'Building geometry'], fields: [pick('roof', 'Dạng mái', 'Roof', 'gable', ROOF_OPTIONS.slice(0, 2)), num('D', 'Bề rộng D (m)', 'Width D (m)', 24), num('W', 'Chiều dài W (m)', 'Length W (m)', 48), ...slopeFields(zero('theta', 'Góc dốc mái θ (độ)', 'Roof angle θ (deg)', 6, { max: 45 }), { eave: true }), num('h', 'Chiều cao h: mép mái nếu θ ≤ 10°, còn lại trung bình mái (m)', 'Height h: eave if θ ≤ 10°, otherwise mean roof (m)', 8, { show: i => i.slopeBy !== 'ridge' }), tick('overhang', 'Có mái đua', 'Roof overhang', false)] }, areas([]), siteSection({ kdNote: ['đã gồm trong bảng', 'included in the table'] })],
  derive,
  run(ctx, i) {
    require(Math.abs(i.Kd - 0.85) < 1e-9, 'Bảng p_{net30} lập với K_{d} = 0,85.', 'Table p_{net30} is based on K_{d} = 0.85.'); ctx.limit(H, i.h, '≤', 60 * FT, 'm', '30.5.1', 'h > 18,3 m: dùng Phần 3 hoặc 4.', 'h > 18.3 m: use Part 3 or 4.'); ctx.limit(THETA, i.theta, '≤', i.roof === 'hip' ? 27 : 45, '°', '30.5.1', i.roof === 'hip' ? 'Mái bốn dốc: θ ≤ 27° (30.5.1).' : 'θ > 45° nằm ngoài 30.5.1.', i.roof === 'hip' ? 'Hip roof: θ ≤ 27° (30.5.1).' : 'θ > 45° is outside 30.5.1.')
    ctx.block('Hệ số điều chỉnh', 'Adjustment factors'); slopeLines(ctx, i, { eave: true }); const s = simplifiedFactor(ctx, i, i.h, '30.5-1'); const a = edgeWidth(ctx, i, Math.min(i.D, i.W), i.h, 'Fig. 30.5-1'); ctx.note(...AREA_NOTE); const key = slopeFigure(i.theta)
    const rowsOf = (surface, zones, area, hip) => Object.entries(zones).flatMap(([z, points]) => { const use = hip && z === '3' ? zones[2] : points; return [2, 1].map(k => { const t = linear(use.map(r => [r[0], r[k]]), area / FT2); return [z, k === 1 ? '+' : '−', area, t, t * s.k, limited(t * s.k)] }) })
    const out = {}
    for (const [name, zones, area] of [[['Tường', 'Walls'], PNET30_200.wall, i.wallArea], [['Mái', 'Roof'], PNET30_200[key], i.roofArea]]) {
      ctx.block(...name); const rows = rowsOf(name, zones, area, name[1] === 'Roof' && i.roof === 'hip' && i.theta <= 25); out[name[1]] = rows; const worst = rows.reduce((x, y) => (Math.abs(y[4]) > Math.abs(x[4]) ? y : x))
      ctx.calc([`p_{net}, vùng ${worst[0]}`, `p_{net}, zone ${worst[0]}`], 'λK_{zt}p_{net30}', '[l] · [K] · [t] · [S] · 0.04788', { l: s.l, K: s.Kzt, t: worst[3], S: s.S }, 'kPa', 'Eq. 30.5-1')
      ctx.table(['Áp lực thực, tối thiểu 0,77 kPa', 'Net pressures, at least 0.77 kPa'], [['Vùng', 'Zone'], 'A (m²)', ['p_{net30} tại 200 mph (psf)', 'p_{net30} at 200 mph (psf)'], ['p_{net} (kPa)', 'p_{net} (kPa)'], ['p thiết kế (kPa)', 'Design p (kPa)']], rows.map(r => [r[0], r[2], r[3], r[4], r[5]]), 'Fig. 30.5-1; 30.2.2', { 1: 2, 2: 1 })
    }
    if (i.overhang) { ctx.block('Mái đua', 'Roof overhangs'); ctx.table(['Áp lực hút, gồm mặt trên và mặt dưới', 'Suction, both faces included'], [['Vùng', 'Zone'], ['p_{net30} tại 200 mph (psf)', 'p_{net30} at 200 mph (psf)'], ['p thiết kế (kPa)', 'Design p (kPa)']], Object.entries(PNET30_OVERHANG_200[key]).map(([z, points]) => { const t = linear(points, i.roofArea / FT2); return [z, t, limited(t * s.k)] }), 'Fig. 30.5-1', { 1: 1 }) }
    summary(ctx, i, out.Walls, out.Roof); ctx.note(...SPEED_NOTE); ctx.note(...STRENGTH); return { a }
  },
  figure(i, { geometry: g }, vi) { return planFigure(vi, i.W, i.D, g.a, layoutOf(i.roof, LOW_ROOFS[slopeFigure(i.theta)]), WALLS(vi, 'Fig. 30.5-1')) },
}

// ---- Part 3 ----
export const claddingHigh = {
  id: 'cladding-high-rise', group: 'cladding', ref: 'Fig. 30.6-1', shape: 'gable', editions: ['7-10', '7-16', '7-22'],
  title: ['Bao che nhà h > 18,3 m', 'Cladding of buildings with h > 18.3 m'],
  scope: ['Tường, kính, tấm lợp và parapet của nhà cao hơn 18,3 m, kín hoặc kín một phần, mái bằng hoặc dốc đến 45°.', 'Walls, glazing, roofing and parapets of enclosed or partially enclosed buildings above 18.3 m with flat roofs or slopes up to 45°.'],
  basis: ['ASCE/SEI 7-10, Chương 30 Phần 3 và Phần 6.', 'ASCE/SEI 7-10, Chapter 30 Parts 3 and 6.'],
  sections: [{ title: ['Hình dạng nhà', 'Building geometry'], fields: [num('D', 'Bề rộng D (m)', 'Width D (m)', 24), num('W', 'Chiều dài W (m)', 'Length W (m)', 36), num('h', 'Chiều cao h (m)', 'Height h (m)', 60), zero('theta', 'Góc dốc mái θ (độ)', 'Roof angle θ (deg)', 0, { max: 45 }), tick('useLow', 'Dùng hệ số nhà thấp (18,3 m < h < 27,4 m và h/bề rộng ≤ 1)', 'Use low-rise coefficients (18.3 m < h < 27.4 m and h/width ≤ 1)', false), tick('hasParapet', 'Có parapet', 'Parapet', false), num('hp', 'Cao độ đỉnh parapet h_{p} (m)', 'Height to the top of the parapet h_{p} (m)', 61.2, { show: i => i.hasParapet })] }, areas([]), siteSection(), enclosureSection()],
  derive,
  run(ctx, i) {
    ctx.limit(H, i.h, '>', 60 * FT, 'm', '30.6', 'h ≤ 18,3 m: dùng Phần 1.', 'h ≤ 18.3 m: use Part 1.'); const least = Math.min(i.D, i.W)
    if (i.useLow) require(i.h < 90 * FT && i.h / least <= 1, 'Ngoại lệ của 30.6 cần h < 27,4 m và h/bề rộng ≤ 1.', 'The exception of 30.6 needs h < 27.4 m and h/width ≤ 1.')
    ctx.block('Áp lực vận tốc, áp lực trong, bề rộng vùng mép', 'Velocity pressure, internal pressure, edge width'); const { q } = velocityAt(ctx, i, i.h, { ...FLOOR, name: 'h' }); const { GCpi, kind } = internalPressure(ctx, i)
    const a = i.useLow ? edgeWidth(ctx, i, least, i.h, 'Fig. 30.4-1', i.theta) : ctx.calc('a', 'max(0.1b; 0.9 m)', 'max(0.1 · [b]; 0.9)', { b: least }, 'm', 'Fig. 30.6-1'); ctx.note(...AREA_NOTE); if (kind === 'partial') ctx.note('q_{i} lấy bằng q_{h} (30.6.2 cho phép, thiên về an toàn).', 'q_{i} is taken as q_{h} (permitted by 30.6.2, conservative).')
    const flat = i.theta <= 10; const wall = i.useLow ? listed(LOW_WALL.zones, flat ? 0.9 : 1) : listed(HIGH.wall.zones); const parapet = i.hasParapet && i.hp - i.h >= 0.9
    const later = isLater(i); const set = i.useLow || (later ? i.theta > 7 : !flat) ? lowRoof('gable', i.theta, { edition: i.edition, ratio: i.h / least }) : HIGH.roof; const second = set.zones[2] ?? set.zones[groupOf(set.zones, '2').find(k => !k.startsWith('1'))]; const roof = listed(set.zones, 1, (z, name) => (parapet && flat && name.startsWith('3') ? { ...z, minus: second.minus } : z)); if (parapet && flat) ctx.note('Parapet cao từ 0,9 m, θ ≤ 10°: vùng 3 lấy như vùng 2 (Hình 30.6-1, chú thích 7).', 'Parapet of 0.9 m or more with θ ≤ 10°: zone 3 is taken as zone 2 (Fig. 30.6-1, note 7).')
    ctx.block('Tường', 'Walls'); const area = i.wallArea / FT2; const g = Object.fromEntries(wall.map(([z, l]) => [z, Object.fromEntries(l.map(([s, p]) => [s, GCp(p, area)]))])); const wallRef = i.useLow ? 'Fig. 30.4-1' : 'Fig. 30.6-1'
    const neg = {}; for (const z of ['4', '5']) neg[z] = ctx.calc([`p, vùng ${z}, hút`, `p, zone ${z}, suction`], 'q_{h}(GC_{p} − GC_{pi})', '[q] · ([g] − [i])', { q, g: g[z]['−'], i: GCpi }, 'kPa', 'Eq. 30.6-1')
    const plus = ctx.calc(['p, vùng 4 và 5, đẩy, tại đỉnh', 'p, zones 4 and 5, pressure, at the top'], 'q_{z}GC_{p} + q_{h}GC_{pi}', '[q] · [g] + [h] · [i]', { q, g: g['4']['+'], h: q, i: GCpi }, 'kPa', 'Eq. 30.6-1')
    const zs = levels(i.h); ctx.table(['Áp lực dương theo chiều cao (vùng 4 và 5), hút không đổi', 'Positive pressure over the height (zones 4 and 5), constant suction'], ['z (m)', 'q_{z} (kPa)', 'GC_{p}', ['p đẩy (kPa)', 'p, pressure (kPa)'], ['p hút, vùng 4', 'p, suction, zone 4'], ['p hút, vùng 5', 'p, suction, zone 5']], zs.map((z, k) => { const b = bandPressure(i, k ? zs[k - 1] : 0, z, FLOOR); return [['≤ ', z, ''], b.q, g['4']['+'], limited(b.q * g['4']['+'] + q * GCpi), limited(neg['4']), limited(neg['5'])] }), `${wallRef}; 30.2.2`, { 2: 3 })
    ctx.block('Mái', 'Roof'); const r = pressures(ctx, ['Mái', 'Roof'], roof, i.roofArea, q, GCpi, set.ref); byArea(ctx, ['Tra nhanh theo A (kPa)', 'By effective area (kPa)'], roof, '', pressureOf(q, GCpi), 'Eq. 30.6-1; 30.2.2')
    if (i.hasParapet) { require(i.hp >= i.h, 'Đỉnh parapet phải cao hơn mép mái.', 'The top of the parapet must be above the eave.'); ctx.block('Parapet', 'Parapets'); parapets(ctx, i, i.wallArea, wall, roof, FLOOR) }
    summary(ctx, i, [['4, 5', '+', 0, 0, plus, limited(plus)], ['4', '−', 0, 0, neg['4'], limited(neg['4'])], ['5', '−', 0, 0, neg['5'], limited(neg['5'])]], r); ctx.note(...STRENGTH); return { a, set }
  },
  figure(i, { geometry: g }, vi) { return planFigure(vi, i.W, i.D, g.a, g.set === HIGH.roof ? 'high' : layoutOf('gable', g.set), WALLS(vi, g.set.ref), { h: i.h, names: g.set.names }) },
}

// ---- Part 4 ----
/** Reduction at 500 ft² of curves A to E, straight on the logarithmic area scale from 1.0 at 10 ft². */
const RF = { A: 1, B: 0.9, C: 0.8, D: 0.7, E: 0.6 }
const CURVES = { flat: ['DDDCE', '   DD'], gable: ['BCCCE', 'BBBDD'], hip: ['BCCCE', 'BBBDD'], mono: ['ABDCE', 'CCCDD'] }
export const reduction = (curve, areaFt2) => logArea([[10, 1], [500, RF[curve]]], areaFt2)
/** The two monoslope rows appear to be exchanged in print, so the larger factor of the two is used for both signs. */
export const reductionFor = (roof, zone, sign, areaFt2) => (roof === 'mono' ? Math.max(...[0, 1].map(s => reduction(CURVES.mono[s][zone - 1], areaFt2))) : reduction(CURVES[roof][sign === '−' ? 0 : 1][zone - 1], areaFt2))
export const claddingTable = {
  id: 'cladding-simplified', group: 'cladding', ref: 'Table 30.7-2', shape: 'gable', editions: ['7-10'],
  title: ['Bao che nhà h ≤ 48,8 m, phương pháp đơn giản', 'Cladding of buildings with h ≤ 48.8 m, simplified'],
  scope: ['Nhà kín h ≤ 48,8 m, mái bằng, hai dốc, bốn dốc, một dốc hoặc mansard: áp lực tra bảng cho tường, mái, parapet, mái đua.', 'Enclosed buildings with h ≤ 48.8 m and flat, gable, hip, monoslope or mansard roofs: tabulated pressures for walls, roofs, parapets and overhangs.'],
  basis: ['ASCE/SEI 7-10, Chương 30 Phần 4, Bảng 30.7-2.', 'ASCE/SEI 7-10, Chapter 30 Part 4, Table 30.7-2.'],
  sections: [{ title: ['Hình dạng nhà', 'Building geometry'], fields: [pick('roof', 'Dạng mái', 'Roof', 'flat', [['flat', 'Bằng (θ < 10°)', 'Flat (θ < 10°)'], ['gable', 'Hai dốc hoặc mansard', 'Gable or mansard'], ['hip', 'Bốn dốc', 'Hip'], ['mono', 'Một dốc', 'Monoslope']]), num('D', 'Bề rộng D (m)', 'Width D (m)', 24), num('W', 'Chiều dài W (m)', 'Length W (m)', 36), num('h', 'Chiều cao h (m)', 'Height h (m)', 30), tick('hasParapet', 'Có parapet', 'Parapet', false), num('hp', 'Cao độ đỉnh parapet h_{p} (m)', 'Height to the top of the parapet h_{p} (m)', 31, { show: i => i.hasParapet }), tick('overhang', 'Có mái đua', 'Roof overhang', false)] }, areas([]), siteSection({ kdNote: ['đã gồm trong bảng', 'included in the table'] })],
  derive,
  run(ctx, i) {
    require(Math.abs(i.Kd - 0.85) < 1e-9, 'Bảng 30.7-2 lập với K_{d} = 0,85.', 'Table 30.7-2 is based on K_{d} = 0.85.'); ctx.limit(H, i.h, '≤', 160 * FT + 0.05, 'm', '30.7.1', 'h > 48,8 m: dùng Phần 3.', 'h > 48.8 m: use Part 3.')
    const table = (h, zone, sign) => { const v = CLADDING_200[15][i.roof][sign === '−' ? 0 : 1][zone - 1]; return v === null ? null : linear(Object.keys(CLADDING_200).map(Number).sort((x, y) => x - y).map(z => [z, CLADDING_200[z][i.roof][sign === '−' ? 0 : 1][zone - 1]]), h / FT) }
    ctx.block('Hệ số điều chỉnh', 'Adjustment factors'); const S = ctx.calc('(V/V_{200})^{2}', ['V_{200} = 89.408 m/s = 200 mph', 'V_{200} = 89.408 m/s = 200 mph'], '([V] / 89.408)^{2}', { V: i.V }, '', ['Bảng 30.7-2, chú thích 2', 'Table 30.7-2, note 2']); const EAF = ctx.given('EAF', exposureFactor(i.exposure, i.h / FT), '', 'Table 30.7-2', ['nội suy theo h', 'interpolated in h'])
    const Kzt = i.topography === 'none' ? 1 : topographic(ctx, i, 0.33 * i.h); if (i.topography !== 'none') ctx.note('K_{zt} tính tại z = 0,33h như các phương pháp đơn giản khác.', 'K_{zt} is evaluated at z = 0.33h, as in the other simplified methods.'); const a = ctx.calc('a', 'max(0.1b; 0.9 m)', 'max(0.1 · [b]; 0.9)', { b: Math.min(i.D, i.W) }, 'm', 'Table 30.7-2'); const k = S * EAF * Kzt * PSF; ctx.note(...AREA_NOTE)
    const list = (zones, area) => zones.flatMap(z => ['−', '+'].map(sign => { const t = table(i.h, z, sign); if (t === null) return null; const f = reductionFor(i.roof, z, sign, area / FT2); return [String(z), sign, t, f, t * f * k, limited(t * f * k)] }).filter(Boolean)); const head = [['Vùng', 'Zone'], ['p_{table}, 200 mph, Exp. C (psf)', 'p_{table}, 200 mph, Exp. C (psf)'], 'RF', 'p (kPa)', ['p thiết kế (kPa)', 'Design p (kPa)']]; const out = []
    for (const [name, zones, area] of [[['Tường', 'Walls'], [4, 5], i.wallArea], [['Mái', 'Roof'], [1, 2, 3], i.roofArea]]) { ctx.block(...name); const rows = list(zones, area); out.push(rows); const w = rows.reduce((x, y) => (Math.abs(y[4]) > Math.abs(x[4]) ? y : x)); ctx.calc([`p, vùng ${w[0]}`, `p, zone ${w[0]}`], 'p_{table}·EAF·RF·K_{zt}', '[t] · [S] · [E] · [R] · [K] · 0.04788', { t: w[2], S, E: EAF, R: w[3], K: Kzt }, 'kPa', 'Eq. 30.7-1'); ctx.table([`Áp lực với A = ${area} m², tối thiểu 0,77 kPa`, `Pressures for A = ${area} m², at least 0.77 kPa`], head, rows.map(r => [r[0], r[2], r[3], r[4], r[5]]), 'Table 30.7-2; 30.2.2', { 1: 1, 2: 3 }) }
    if (i.overhang) { ctx.block('Mái đua', 'Roof overhangs'); ctx.table(['Hút, gồm mặt trên và mặt dưới', 'Suction, both faces included'], [['Vùng', 'Zone'], ['Hệ số', 'Multiplier'], 'RF', ['p thiết kế (kPa)', 'Design p (kPa)']], [1, 2, 3].map(z => { const m = z === 3 ? 1.15 : 1; const f = reduction('AAB'[z - 1], i.roofArea / FT2); return [String(z), m, f, limited(table(i.h, z, '−') * m * f * k)] }), '30.7.1.3; Table 30.7-2', { 1: 2, 2: 3 }) }
    if (i.hasParapet) { require(i.hp >= i.h && i.hp <= 160 * FT + 0.05, 'Đỉnh parapet phải từ h đến 48,8 m.', 'The top of the parapet must be between h and 48.8 m.'); ctx.block('Parapet', 'Parapets'); const kp = S * exposureFactor(i.exposure, i.hp / FT) * Kzt * PSF; const at = (z, s) => table(i.hp, z, s) * reductionFor(i.roof, z, s, i.wallArea / FT2) * kp; ctx.table(['Áp lực thực trên parapet: tổng hai mặt, tra bảng tại h_{p}', 'Net pressure on the parapet: both faces, table entered at h_{p}'], [['Vị trí', 'Position'], ['Trường hợp', 'Load case'], ['Mặt trước (kPa)', 'Front (kPa)'], ['Mặt sau (kPa)', 'Back (kPa)'], ['Tổng (kPa)', 'Net (kPa)']], [[4, 2, ['Mép', 'Edge']], [5, 3, ['Góc', 'Corner']]].flatMap(([w, r, n]) => [[n, ['A, đón gió', 'A, windward'], at(w, '+'), at(r, '−'), at(w, '+') - at(r, '−')], ['', ['B, khuất gió', 'B, leeward'], at(w, '+'), at(w, '−'), at(w, '+') - at(w, '−')]]), '30.7.1.2; Fig. 30.7-1') }
    if (i.roof === 'mono') ctx.note('Mái một dốc: hai dòng hệ số RF (dấu cộng và dấu trừ) của Bảng 30.7-2 có vẻ in đổi chỗ; module dùng hệ số lớn hơn của hai dòng, thiên về an toàn.', 'Monoslope roofs: the plus and minus rows of RF in Table 30.7-2 appear to be exchanged in print; the module uses the larger factor of the two, which is conservative.')
    summary(ctx, i, ...out); ctx.note(...STRENGTH); return { a }
  },
  figure(i, { geometry: g }, vi) { return planFigure(vi, i.W, i.D, g.a, i.roof === 'flat' ? 'high' : i.roof, WALLS(vi, 'Table 30.7-2')) },
}

// ---- Part 5 ----
/** Figs. 30.8-1 to 30.8-3: CN by θ for zones 3, 2, 1 of a component smaller than a², [plus, minus]. Larger components use the value of the next zone. */
const OPEN = {
  mono: { clear: { 0: [2.4, -3.3, 1.8, -1.7, 1.2, -1.1], 7.5: [3.2, -4.2, 2.4, -2.1, 1.6, -1.4], 15: [3.6, -3.8, 2.7, -2.9, 1.8, -1.9], 30: [5.2, -5, 3.9, -3.8, 2.6, -2.5], 45: [5.2, -4.6, 3.9, -3.5, 2.6, -2.3] }, obstructed: { 0: [1, -3.6, 0.8, -1.8, 0.5, -1.2], 7.5: [1.6, -5.1, 1.2, -2.6, 0.8, -1.7], 15: [2.4, -4.2, 1.8, -3.2, 1.2, -2.1], 30: [3.2, -4.6, 2.4, -3.5, 1.6, -2.3], 45: [4.2, -3.8, 3.2, -2.9, 2.1, -1.9] } },
  pitched: { clear: { 0: [2.4, -3.3, 1.8, -1.7, 1.2, -1.1], 7.5: [2.2, -3.6, 1.7, -1.8, 1.1, -1.2], 15: [2.2, -2.2, 1.7, -1.7, 1.1, -1.1], 30: [2.6, -1.8, 2, -1.4, 1.3, -0.9], 45: [2.2, -1.6, 1.7, -1.2, 1.1, -0.8] }, obstructed: { 0: [1, -3.6, 0.8, -1.8, 0.5, -1.2], 7.5: [1, -5.1, 0.8, -2.6, 0.5, -1.7], 15: [1, -3.2, 0.8, -2.4, 0.5, -1.6], 30: [1, -2.4, 0.8, -1.8, 0.5, -1.2], 45: [1, -2.4, 0.8, -1.8, 0.5, -1.2] } },
  trough: { clear: { 0: [2.4, -3.3, 1.8, -1.7, 1.2, -1.1], 7.5: [2.4, -3.3, 1.8, -1.7, 1.2, -1.1], 15: [2.2, -2.2, 1.7, -1.7, 1.1, -1.1], 30: [1.8, -2.6, 1.4, -2, 0.9, -1.3], 45: [1.6, -2.2, 1.2, -1.7, 0.8, -1.1] }, obstructed: { 0: [1, -3.6, 0.8, -1.8, 0.5, -1.2], 7.5: [1, -4.8, 0.8, -2.4, 0.5, -1.6], 15: [1, -2.4, 0.8, -1.8, 0.5, -1.2], 30: [1, -2.8, 0.8, -2.1, 0.5, -1.4], 45: [1, -2.4, 0.8, -1.8, 0.5, -1.2] } },
}
export function openCN(roof, flow, theta, zone, area, a) { const step = area <= a * a ? zone : area <= 4 * a * a ? Math.min(zone, 2) : 1; const k = 2 * (3 - step); const t = OPEN[roof][flow]; return [0, 1].map(s => linear(Object.keys(t).map(Number).sort((x, y) => x - y).map(x => [x, t[x][k + s]]), theta)) }
export const claddingOpen = {
  id: 'cladding-open', group: 'cladding', ref: 'Fig. 30.8-1…3', shape: 'trough', editions: ['7-10', '7-16', '7-22'],
  title: ['Bao che mái tự do, nhà hở', 'Cladding of free roofs of open buildings'],
  scope: ['Xà gồ, tấm lợp và liên kết của mái không tường bao, một dốc, hai dốc hoặc hình máng, θ ≤ 45°, 0,25 ≤ h/L ≤ 1.', 'Purlins, panels and fasteners of roofs without walls, monoslope, pitched or troughed, θ ≤ 45°, 0.25 ≤ h/L ≤ 1.'],
  basis: ['ASCE/SEI 7-10, Chương 30 Phần 5.', 'ASCE/SEI 7-10, Chapter 30 Part 5.'],
  sections: [{ title: ['Hình dạng mái', 'Roof geometry'], fields: [pick('roof', 'Dạng mái', 'Roof', 'mono', [['mono', 'Một dốc', 'Monoslope'], ['pitched', 'Hai dốc', 'Pitched'], ['trough', 'Hình máng', 'Troughed']]), num('D', 'Bề rộng bằng D theo phương dốc (m)', 'Horizontal width D along the slope (m)', 12), num('W', 'Chiều dài W (m)', 'Length W (m)', 30), num('h', 'Chiều cao trung bình của mái h (m)', 'Mean roof height h (m)', 6), zero('theta', 'Góc dốc θ (độ)', 'Roof angle θ (deg)', 10, { max: 45 }), pick('flow', 'Vật cản dưới mái', 'Blockage below the roof', 'clear', [['clear', 'Thông thoáng, cản ≤ 50%', 'Clear flow, blockage ≤ 50%'], ['obstructed', 'Bị cản > 50%', 'Obstructed flow, blockage > 50%']]), num('area', 'Diện tích gió hữu hiệu A (m²)', 'Effective wind area A (m²)', 1)] }, siteSection(), gustSection()],
  run(ctx, i) {
    require(i.h / i.D >= 0.25 && i.h / i.D <= 1, 'h/L ngoài phạm vi 0,25 đến 1,0.', 'h/L is outside the range 0.25 to 1.0.'); ctx.block('Áp lực vận tốc, hệ số giật, bề rộng vùng mép', 'Velocity pressure, gust effect, edge width'); const { q } = velocityAt(ctx, i, i.h, { ...FLOOR, name: 'h' }); const { G } = gust(ctx, i, { h: i.h, B: i.W, L: i.D }); const a = edgeWidth(ctx, i, Math.min(i.D, i.W), i.h, 'Fig. 30.8-1'); ctx.note(...AREA_NOTE)
    ctx.block('Áp lực thực', 'Net pressures'); const ref = { mono: 'Fig. 30.8-1', pitched: 'Fig. 30.8-2', trough: 'Fig. 30.8-3' }[i.roof]; const rows = [1, 2, 3].flatMap(z => openCN(i.roof, i.flow, i.theta, z, i.area, a).map((c, k) => [String(z), k ? '−' : '+', i.area, c, q * G * c, limited(q * G * c)])); const w = rows.reduce((x, y) => (Math.abs(y[4]) > Math.abs(x[4]) ? y : x))
    ctx.calc([`p, vùng ${w[0]}`, `p, zone ${w[0]}`], 'q_{h}GC_{N}', '[q] · [G] · [C]', { q, G, C: w[3] }, 'kPa', 'Eq. 30.8-1'); ctx.table([`A = ${i.area} m²; a^{2} = ${(a * a).toFixed(2)} m²; 4a^{2} = ${(4 * a * a).toFixed(2)} m²`, `A = ${i.area} m²; a^{2} = ${(a * a).toFixed(2)} m²; 4a^{2} = ${(4 * a * a).toFixed(2)} m²`], [['Vùng', 'Zone'], 'C_{N}', 'q_{h}GC_{N} (kPa)', ['p thiết kế (kPa)', 'Design p (kPa)']], rows.map((r, k) => [k % 2 ? '' : r[0], r[3], r[4], r[5]]), `${ref}; 30.2.2`, { 1: 2 })
    for (const [n, s] of [[['Ép xuống lớn nhất', 'Largest downward'], 1], [['Hút lên lớn nhất', 'Largest uplift'], -1]]) { const r = worstOf(rows, s); ctx.result([`${n[0]} (vùng ${r[0]})`, `${n[1]} (zone ${r[0]})`], r[5], 'kPa') }
    ctx.note('C_{N} đã gồm mặt trên và mặt dưới: dương ép xuống, âm hút lên.', 'C_{N} includes both faces: plus acts down, minus is uplift.'); ctx.note(...STRENGTH); return { a, ref }
  },
  figure(i, { geometry: g }, vi) { return planFigure(vi, i.W, i.D, g.a, 'rings', vi ? ` theo ${g.ref}` : ` of ${g.ref}`) },
}
