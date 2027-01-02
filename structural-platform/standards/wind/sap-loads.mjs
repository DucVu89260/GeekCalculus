/**
 * Wind loads for the SAP2000 table "Area Loads - Uniform To Frame": one value per area object and load pattern.
 * Areas are named prefix + zone number, or by the letters of SAMPLE. Every area has one name for all wind directions; `zones` tells which zone it takes for each. Faces: 1 long wall at Y = 0, 2 roof next to it, 3 roof next to wall 4, 4 long wall at Y = D, 5 end wall at X = 0, 6 end wall at X = W;
 * these are the zones of Fig. 28.4-1 for wind toward +Y (1 to 4) and +X (5, 6). Further roof faces: 7 end slope at X = 0, 8 end slope at X = W, 9 flat top; the end slopes of a hip roof are halved at Y = D/2 (-1, -2). Edge strips add E and the corner (1 at X = 0 or Y = 0), wall bands add their number from the bottom.
 * X runs along the ridge, Y across it. kPa, plus toward the surface, so local axis 3 points into the building (down for a free roof).
 */
import { bandPressure, gustQuiet, velocityQuiet } from './common.mjs'
import { areaReduction, flatRoof, leewardRoof, leewardWall, windwardRoof } from './directional.mjs'
import { translate } from './editions.mjs'
import { caseA, caseB } from './low-rise.mjs'
import { ALONG } from './roofs.mjs'
import { hasSapOptions, withOptions } from './sap-options.mjs'
import { arched, domed, equipment, lattice, mast, solid, stack } from './sap-structures.mjs'

/** Prefix of the main areas by calculator. Parapets and overhangs have their own, so one model can hold every part. */
export const SAP_PREFIX = Object.freeze({ 'low-rise-envelope': 'L', 'directional-building': 'H', 'free-roof': 'CN', 'arched-roof': 'AR', 'domed-roof': 'DM', 'solid-sign': 'SN', 'open-sign': 'OS', 'chimney-tank': 'TK', 'trussed-tower': 'TW', 'rooftop-equipment': 'RE' })
export const MAX_BANDS = 12
export const sapDefaults = id => ({ on: false, scheme: 'zone', main: SAP_PREFIX[id] ?? 'W', parapet: 'PA', overhang: 'OH', edges: 'both', cases: 'first', bands: ['chimney-tank', 'trussed-tower'].includes(id) ? 5 : 3, tops: [], axis: 'Y', panels: id === 'domed-roof' ? 16 : 8, torsion: false, both: false, least: false })
/** Number of flat areas over an arch, equal in plan. */
export const PANELS = [4, 8, 12, 16, 20, 24]
/** Flat areas over an arch, or sectors of a dome. */
export const sapPanels = id => (id === 'domed-roof' ? PANELS.slice(1, 4) : PANELS)
/** Calculators whose pattern numbers can follow a low-rise building or one of Chapter 27. */
export const sharesCases = id => id === 'free-roof' || id === 'rooftop-equipment'
/** Heights between which the form divides the walls or the structure, or null where it does not. */
export const bandRange = (id, i) => (id === 'directional-building' ? [0, i.he] : id === 'arched-roof' ? (i.he > 0 ? [0, i.he] : null) : id === 'chimney-tank' ? [i.z0, i.h] : id === 'trussed-tower' ? [0, i.h] : null)
const PREFIX = /^[A-Za-z][A-Za-z0-9_-]{0,7}$/
/** Second way to name the main areas: end walls A and C, long walls B and D, roof M2 and M1, edge strips 1E1 to 6E2. Its prefix may be empty. */
const SAMPLE = { 1: 'B', 2: 'M2', 3: 'M1', 4: 'D', 5: 'A', 6: 'C', 7: 'M3', 8: 'M4', 9: 'M5' }
export const hasSampleNames = id => id === 'low-rise-envelope' || id === 'directional-building'
const sampled = form => form.scheme === 'sample'
/** Keeps only valid values, for projects read from a file. */
export function sapForm(id, value) {
  const d = sapDefaults(id); if (!value || typeof value !== 'object') return d
  const size = v => (Number.isFinite(v) && v > 0 ? v : null); const one = (key, list) => (list.includes(value[key]) ? value[key] : d[key]); const prefix = key => (typeof value[key] === 'string' && PREFIX.test(value[key]) ? value[key] : d[key])
  const scheme = hasSampleNames(id) ? one('scheme', ['zone', 'sample']) : d.scheme
  return { on: value.on === true, scheme, main: scheme === 'sample' && value.main === '' ? '' : prefix('main'), parapet: prefix('parapet'), overhang: prefix('overhang'), edges: one('edges', ['both', 'each', 'none']), cases: sharesCases(id) ? one('cases', ['first', 'both']) : d.cases, axis: one('axis', ['Y', 'X']), panels: one('panels', sapPanels(id)), torsion: hasSapOptions(id) && value.torsion === true, both: id === 'directional-building' && value.both === true, least: hasSapOptions(id) && value.least === true, bands: Number.isInteger(value.bands) && value.bands >= 1 && value.bands <= MAX_BANDS ? value.bands : d.bands, tops: Array.isArray(value.tops) ? value.tops.slice(0, MAX_BANDS).map(size) : [] }
}

export const PLACE = { 1: ['Tường dọc, Y = 0', 'Long wall, Y = 0'], 2: ['Mái phía Y = 0', 'Roof next to Y = 0'], 3: ['Mái phía Y = D', 'Roof next to Y = D'], 4: ['Tường dọc, Y = D', 'Long wall, Y = D'], 5: ['Tường hồi, X = 0', 'End wall, X = 0'], 6: ['Tường hồi, X = W', 'End wall, X = W'], 7: ['Mái dốc đầu hồi, X = 0', 'End slope, X = 0'], 8: ['Mái dốc đầu hồi, X = W', 'End slope, X = W'], 9: ['Mái phẳng phía trên', 'Flat top'] }
export const more = (name, vi, en) => [`${name[0]}, ${vi}`, `${name[1]}, ${en}`]
export const roofFace = face => face === 2 || face === 3 || face > 6
/** The face looks along X: end walls and end slopes. */
export const endFace = face => face > 4 && face < 9
/** Side of a face: 1 at Y = 0 (or X = 0 for the ends), 2 at the other one. */
export const sideOf = face => (face > 4 ? 2 - face % 2 : face < 3 ? 1 : 2)
/** The halves of the two end slopes of a hip roof, next to Y = 0 and Y = D. */
const hipEnds = () => [7, 8].flatMap(face => [1, 2].map(half => ({ face, half })))
const halfName = ({ face, half }) => (half ? more(PLACE[face], `nửa phía Y = ${half === 1 ? '0' : 'D'}`, `half next to Y = ${half === 1 ? '0' : 'D'}`) : PLACE[face])

/** Numbers 1 and 2: first condition with plus and minus internal pressure (case A and B of a free roof). 3 and 4: the same with the second condition, the second roof C_{p} of Fig. 27.4-1. The sign is the direction of the wind. */
export function patterns({ corners = false, second = false } = {}) {
  const list = []
  for (const suffix of corners ? ['C1', 'C2'] : ['']) for (const k of second ? [1, 2, 3, 4] : [1, 2]) for (const axis of ['X', 'Y']) for (const sign of [1, -1]) {
    const from = sign > 0 ? 1 : 2; const other = corners ? Number(suffix[1]) : axis === 'X' ? from : 1
    list.push({ name: `W${axis}${k}${sign > 0 ? '+' : '-'}${suffix}`, k: k > 2 ? k - 2 : k, axis, sign, cx: axis === 'X' ? from : other, cy: axis === 'Y' ? from : other, one: corners, second: k > 2 })
  }
  return list
}
/** Zone of Fig. 28.4-1 on a face, or on its edge strip at corner `strip`, for a pattern. Null: the figure gives no coefficient. */
export function zoneOn(face, strip, { axis, cx, cy, one }) {
  if (face > 4) return axis === 'Y' ? null : `${sideOf(face) === cx ? 5 : 6}${strip && (!one || strip === cy) ? 'E' : ''}`
  const windward = sideOf(face) === cy
  return `${roofFace(face) ? (windward ? 2 : 3) : windward ? 1 : 4}${strip && (strip === cx || (!one && axis === 'Y')) ? 'E' : ''}`
}
/** The wind meets this face: front face of a parapet or eave. */
const faces = (face, p) => face !== 9 && (p.axis === 'X') === endFace(face) && sideOf(face) === (p.axis === 'X' ? p.cx : p.cy)
const LEE = ['khuất gió', 'leeward']; const MEET = ['đón gió', 'windward']; const BESIDE = ['mặt bên', 'side']; const NONE = ['', '']
const parapets = (form, list, qp) => [1, 4, 5, 6].map(face => ({ area: `${form.parapet}${face}`, part: 'parapet', face, name: more(PLACE[face], 'parapet', 'parapet'), zones: list.map(p => ((p.axis === 'X') !== (face > 4) ? NONE : faces(face, p) ? MEET : LEE)), values: list.map(p => ((p.axis === 'X') !== (face > 4) ? null : qp * (faces(face, p) ? 1.5 : -1))) }))

function lowRise(i, { q, GCpi, theta, a }, form, corners = form.edges === 'each') {
  const list = patterns({ corners }); const A = caseA(theta); const B = caseB(i.roof, A); const edged = form.edges !== 'none'; const hip = i.roof === 'hip'
  // Half of an end slope: zone 2 or 3 like the long slope on its side, all of it in the edge strip (Fig. C28.4-2).
  const on = (k, p) => (k.half ? zoneOn(k.half + 1, edged ? sideOf(k.face) : undefined, p) : zoneOn(k.face, k.strip, p)); const C = (k, p) => { const z = on(k, p); return z === null ? null : (p.axis === 'Y' ? A : B)[z] }
  const areas = [...[1, 2, 3, 4, 5, 6].map(face => ({ face })), ...(edged ? [1, 2].flatMap(strip => [1, 2, 3, 4, 5, 6].map(face => ({ face, strip }))) : []), ...(hip ? hipEnds() : [])]
  const named = ({ face, strip, half }) => (half ? halfName({ face, half }) : strip ? more(PLACE[face], `dải mép tại ${face > 4 ? 'Y' : 'X'} = ${strip === 1 ? '0' : face > 4 ? 'D' : 'W'}`, `edge strip at ${face > 4 ? 'Y' : 'X'} = ${strip === 1 ? '0' : face > 4 ? 'D' : 'W'}`) : PLACE[face]); const tail = ({ face, strip, half }) => `${face}${strip ? `E${strip}` : half ? `-${half}` : ''}`; const label = k => (sampled(form) && !k.strip ? `${SAMPLE[k.face]}${k.half ? `-${k.half}` : ''}` : tail(k))
  const zone = (k, p) => { const z = on(k, p) ?? ''; return [z, z] }
  const rows = areas.map(k => ({ ...k, area: form.main + label(k), zones: list.map(p => zone(k, p)), part: 'main', roof: roofFace(k.face), name: named(k), values: list.map(p => { const c = C(k, p); return c === null ? null : q * (c + (p.k === 1 ? -GCpi : GCpi)) }) }))
  if (i.hasParapet) rows.push(...parapets(form, list, velocityQuiet(i, i.hp, { floor30: true, table: '28.3-1' }).q))
  if (i.overhang) for (const k of areas.filter(r => roofFace(r.face))) rows.push({ ...k, area: form.overhang + tail(k), part: 'overhang', roof: true, name: more(named(k), 'mái đua', 'overhang'), zones: list.map(p => zone(k, p)), values: list.map(p => q * (C(k, p) - (faces(k.face, p) ? 0.7 : 0))) })
  const notes = [edged ? [`Dải mép rộng 2a = ${(2 * a).toFixed(2).replace('.', ',')} m trên tường dọc và mái, a = ${a.toFixed(2).replace('.', ',')} m trên tường hồi.`, `Edge strips are 2a = ${(2 * a).toFixed(2)} m wide on the long walls and the roof, a = ${a.toFixed(2)} m on the end walls.`] : ['Mô hình không có dải mép: các vùng E bị bỏ qua nên tải gần đầu hồi và góc nhà thấp hơn tiêu chuẩn. Khung biên phải kiểm tra riêng.', 'Model without edge strips: the E zones are left out, so loads near the ends and corners are below the standard. Check the end frames separately.']]
  if (form.edges === 'both') notes.push(['Dải mép đặt đồng thời ở hai góc của mặt đón gió: tổng lực lớn hơn tiêu chuẩn, nhưng không thể hiện độ lệch tâm của từng góc.', 'The edge strips act at both corners of the windward face at once: the total is above the standard, but the eccentricity of a single corner is not represented.'])
  if (form.edges === 'each') notes.push(['C1, C2 ở cuối tên tải là góc đón gió đang xét: với gió X là Y = 0 hoặc Y = D, với gió Y là X = 0 hoặc X = W.', 'C1, C2 at the end of a pattern name is the windward corner considered: Y = 0 or Y = D for wind X, X = 0 or X = W for wind Y.'])
  if (hip) notes.push(['Mái dốc đầu hồi chia đôi tại Y = D/2, nửa phía tường nào lấy vùng mái 2 hoặc 3 của phía đó (Hình C28.4-2).' + (edged ? ' Cả mặt lấy hệ số dải mép 2E, 3E, thiên về an toàn.' : ''), 'The end slopes are halved at Y = D/2; each half takes roof zone 2 or 3 of its side (Fig. C28.4-2).' + (edged ? ' The whole face takes the edge coefficients 2E and 3E, which is conservative.' : '')])
  const reach = Math.min(0.5 * i.D, 2.5 * i.he)
  if (theta > 0 && i.D / 2 > reach) notes.push([`Hệ số vùng 2 chỉ áp dụng trong ${reach.toFixed(2).replace('.', ',')} m từ mép mái, phần còn lại lấy vùng 3. Gán vùng 2 cho cả mặt dốc là thiên về an toàn với lực nhổ (Hình 28.4-1, chú thích 8).`, `Zone 2 applies within ${reach.toFixed(2)} m of the eave; the rest takes zone 3. Zone 2 on the whole slope is conservative for uplift (Fig. 28.4-1, note 8).`])
  if (!form.torsion) notes.push(['Trường hợp xoắn (Hình 28.4-1, chú thích 5) không nằm trong bảng; bật tùy chọn ở trên khi cần.', 'Torsional cases (Fig. 28.4-1, note 5) are not in the table; turn on the option above when needed.'])
  if (!form.least) notes.push(['Tải tối thiểu 28.4.4 không nằm trong bảng; bật tùy chọn ở trên khi cần.', 'The minimum load of 28.4.4 is not in the table; turn on the option above when needed.'])
  return { patterns: list.map(p => p.name), rows, notes, numbers: ['Số 1: áp lực trong dương (+GC_{pi}); số 2: áp lực trong âm (−GC_{pi}).', 'Number 1: positive internal pressure (+GC_{pi}); 2: negative (−GC_{pi}).'] }
}

/** Tops of the wall bands up to the eave: entered heights, or equal bands where none is given. Null when they do not rise. */
export function bandTops({ bands, tops }, he, base = 0) {
  const list = Array.from({ length: bands }, (_, k) => (k === bands - 1 ? he : tops[k] ?? base + (he - base) * (k + 1) / bands))
  return list.every((z, k) => z > (k ? list[k - 1] : base) + 1e-6) ? list : null
}
function allHeights(i, { s, qh, qi, totals }, form) {
  const tops = bandTops(form, i.he); if (!tops) return { error: ['Cao độ đỉnh các dải tường phải tăng dần và thấp hơn mép mái.', 'The tops of the wall bands must rise and stay below the eave.'] }
  const mono = i.roof === 'mono'; const hip = i.roof === 'hip'; const mansard = i.roof === 'mansard'; const list = patterns({ second: true }); const rows = []
  const wind = { X: [totals.y ? 'y' : 'parallel'], Y: mono ? ['low', 'high'] : [totals.x ? 'x' : 'normal'] }; const caseOf = p => { const d = wind[p.axis].at(p.axis === 'Y' && p.sign < 0 ? -1 : 0); const t = totals[d]; return { d, L: t.L, B: t.B, G: t.g.G } }
  const inside = p => (p.k === 1 ? -qi : qi)
  const wall = (face, a, b) => list.map(p => { const { L, B, G } = caseOf(p); const along = (p.axis === 'X') === (face > 4); return (!along ? -0.7 * qh : faces(face, p) ? 0.8 * bandPressure(i, a, b).q : leewardWall(L / B) * qh) * G })
  for (const face of [1, 4, 5, 6]) {
    const list2 = s.rise > 0 && !hip && !mansard && (face > 4 || (mono && face === 4)) ? [...tops, s.top] : tops
    list2.forEach((z, k) => { const from = k ? list2[k - 1] : 0; rows.push({ face, band: [from, z], area: sampled(form) ? `${form.main}${SAMPLE[face]}${k + 1}` : `${form.main}${face}${list2.length > 1 ? `-${k + 1}` : ''}`, part: 'main', zones: list.map(p => ((p.axis === 'X') !== (face > 4) ? BESIDE : faces(face, p) ? MEET : LEE)), name: more(PLACE[face], `z = ${from.toFixed(2)} đến ${z.toFixed(2)} m`.replaceAll('.', ','), `z = ${from.toFixed(2)} to ${z.toFixed(2)} m`), values: wall(face, from, z).map((v, n) => v + inside(list[n])) }) })
  }
  /** Part of the depth L that a roof face covers, from the windward edge. */
  const reach = ({ face, half }, p) => {
    const { L } = caseOf(p); const width = mansard ? i.run : hip ? i.D / 2 : 0
    if (width && p.axis === 'X' && endFace(face)) return faces(face, p) ? [0, width] : [L - width, L]
    if (p.axis === 'X' || mono || face === 9) return [0, L]
    if (mansard) return endFace(face) ? [0, L] : faces(face, p) ? [0, width] : [L - width, L]
    return faces(half ? half + 1 : face, p) ? [0, L / 2] : [L / 2, L]
  }
  const slopes = p => s.theta >= 10 && (mansard || p.axis === 'Y')
  const windward = ({ face, half }, p) => (mono ? p.axis === 'Y' && p.sign > 0 : faces(half ? half + 1 : face, p))
  /** External pressure of a roof face. Strips by distance from the windward edge: the largest suction of the strips that touch the face. */
  const roof = (k, p) => {
    const { L, B, G } = caseOf(p); const hL = s.h / L
    if (slopes(p)) {
      if (!windward(k, p)) return leewardRoof(s.theta, hL) * qh * G
      const Cp = windwardRoof(s.theta, hL); return (p.second ? Cp[1] ?? Cp[0] : Cp[0]) * qh * G
    }
    if (p.second) return -0.18 * qh * G
    const strips = flatRoof(s.h, L, i.reduce ? areaReduction(Math.min(0.5 * s.h, L) * B) : 1); const [from, to] = reach(k, p)
    return Math.min(...strips.filter(t => t.to > from + 1e-9 && t.from < to - 1e-9).map(t => t.Cp)) * qh * G
  }
  const roofZone = (k, p) => (p.axis === 'X' && !mansard ? ['song song gió', 'parallel to the wind'] : mono ? (p.sign > 0 ? ['gió vào mép thấp', 'wind on the low eave'] : ['gió vào mép cao', 'wind on the high eave']) : windward(k, p) ? MEET : LEE)
  const planes = [...(mono ? [2] : [2, 3]).map(face => ({ face })), ...(hip ? hipEnds() : mansard ? [7, 8, 9].map(face => ({ face })) : [])]; const roofName = k => (mono ? ['Mái', 'Roof'] : halfName(k)); const suffix = k => (k.half ? `-${k.half}` : '')
  for (const k of planes) rows.push({ ...k, area: `${form.main}${sampled(form) ? (mono ? 'M' : SAMPLE[k.face]) : k.face}${suffix(k)}`, part: 'main', roof: true, name: roofName(k), zones: list.map(p => roofZone(k, p)), values: list.map(p => roof(k, p) + inside(p)) })
  if (i.hasParapet && ['flat', 'gable', 'hip'].includes(i.roof)) rows.push(...parapets(form, list, velocityQuiet(i, i.hp).q))
  // Both eaves of a monoslope roof belong to its single face.
  if (i.overhang) for (const k of mono ? [{ face: 2 }, { face: 3 }] : planes.filter(t => t.face < 9)) rows.push({ ...k, area: `${form.overhang}${k.face}${suffix(k)}`, part: 'overhang', roof: true, name: more(halfName(k), 'mái đua', 'overhang'), zones: list.map(p => roofZone(k, p)), values: list.map(p => roof(k, p) - (faces(k.face, p) ? 0.8 * qh * caseOf(p).G : 0)) })
  const notes = [['Mỗi dải tường đón gió lấy q_{z} tại đỉnh dải. Mỗi mặt mái nhận một giá trị: hút lớn nhất của các dải mái nằm trên mặt đó, thiên về an toàn.', 'Each band of the windward wall takes q_{z} at its top. Each roof face takes one value: the largest suction of the strips on it, which is conservative.']]
  if (hip) notes.push(['Mái dốc đầu hồi chia đôi tại Y = D/2. Gió vuông góc đỉnh mái: nửa phía đón gió lấy như mái đón gió, nửa kia như mái khuất gió, đúng cách tính lực nâng trong thuyết minh. Gió dọc đỉnh mái: lấy theo khoảng cách từ mép đón gió.', 'The end slopes are halved at Y = D/2. Wind normal to the ridge: the windward half follows the windward slope and the other half the leeward slope, as in the uplift of the report. Wind along the ridge: by distance from the windward edge.'])
  if (mansard) notes.push(['Mansard: mặt dốc đón gió lấy hệ số mái đón gió; mặt phẳng trên và các mặt dốc còn lại lấy hệ số khuất gió (Hình 27.4-1, chú thích 8).', 'Mansard: the windward slope takes the windward roof coefficient; the flat top and the other slopes take the leeward one (Fig. 27.4-1, note 8).'])
  const missing = [...(form.torsion ? [] : ['2']), ...(form.both ? [] : ['3']), ...(form.both && form.torsion ? [] : ['4'])]
  if (missing.length) notes.push([`Trường hợp ${missing.join(', ')} của Hình 27.4-8 không nằm trong bảng; có ở tùy chọn phía trên.`, `Case${missing.length > 1 ? 's' : ''} ${missing.join(', ')} of Fig. 27.4-8 ${missing.length > 1 ? 'are' : 'is'} not in the table; see the options above.`])
  if (!form.least) notes.push(['Tải tối thiểu 27.4.7 không nằm trong bảng; bật tùy chọn ở trên khi cần.', 'The minimum load of 27.4.7 is not in the table; turn on the option above when needed.'])
  return { patterns: list.map(p => p.name), rows, notes, numbers: ['Số 1: C_{p} mái thứ nhất (hút lớn nhất), +GC_{pi}; số 2: C_{p} thứ nhất, −GC_{pi}; số 3: C_{p} mái thứ hai, +GC_{pi}; số 4: C_{p} thứ hai, −GC_{pi} (Hình 27.4-1).', 'Number 1: first roof C_{p} (largest suction), +GC_{pi}; 2: first C_{p}, −GC_{pi}; 3: second roof C_{p}, +GC_{pi}; 4: second C_{p}, −GC_{pi} (Fig. 27.4-1).'] }
}

function openRoof(i, { q, drawn, key }, form) {
  const list = patterns({ second: form.cases === 'both' }); const L = { X: i.W, Y: i.D }; const G = { X: gustQuiet(i, { h: i.h, B: i.D, L: i.W }).G, Y: gustQuiet(i, { h: i.h, B: i.W, L: i.D }).G }
  const strip = (half, p) => { const from = p.axis === 'Y' && half === 1 ? L.Y / 2 : 0; const C = ALONG[i.flow].filter(s => s[0] * i.h < L[p.axis] - 1e-9 && Math.min(s[1] * i.h, L[p.axis]) > from + 1e-9).map(s => s[p.k + 1]); return q * G[p.axis] * (p.k === 1 ? Math.min(...C) : Math.max(...C)) }
  const value = (face, p) => { const half = face === (p.sign > 0 ? 1 : 2) ? 0 : 1; if (p.axis === 'X' || !key) return strip(half, p); return drawn[`${i.roof === 'mono' ? (p.sign > 0 ? 'mono0' : 'mono180') : key}${p.k === 1 ? 'A' : 'B'}`][half] }
  const edge = i.roof === 'mono' ? [[' (mép cao)', ' (high edge)'], [' (mép thấp)', ' (low edge)']] : [['', ''], ['', '']]
  // Inward vector of a half: a monoslope roof falls toward +Y, so pressure from above pushes it toward -Y.
  const lean = face => Math.tan(i.theta * Math.PI / 180) * (i.roof === 'mono' ? -1 : (i.roof === 'pitched') === (face === 1) ? 1 : -1)
  const rows = [1, 2].map(face => ({ face, area: `${form.main}${face}`, part: 'main', roof: true, v: [0, i.W * i.D / 2 * lean(face), -i.W * i.D / 2], name: [`Nửa mái phía Y = ${face === 1 ? '0' : 'D'}${edge[face - 1][0]}`, `Half of the roof next to Y = ${face === 1 ? '0' : 'D'}${edge[face - 1][1]}`], zones: list.map(p => (p.axis === 'X' ? ['song song gió', 'parallel to the wind'] : (face === 1) === (p.sign > 0) ? MEET : LEE)), values: list.map(p => value(face, p)) }))
  return { patterns: list.map(p => p.name), rows, numbers: form.cases === 'both' ? ['Số 1 và 3: trường hợp A; số 2 và 4: trường hợp B của Hình 27.4-4 đến 27.4-7.', 'Numbers 1 and 3: load case A; 2 and 4: load case B of Figs. 27.4-4 to 27.4-7.'] : ['Số 1: trường hợp A; số 2: trường hợp B của Hình 27.4-4 đến 27.4-7.', 'Number 1: load case A; 2: load case B of Figs. 27.4-4 to 27.4-7.'], notes: [
    ['Khi dùng chung tên tải với khung chính, số còn là trường hợp C_{p} và áp lực trong của nhà; nếu canopy chi phối khung thì xét thêm cặp chéo.', 'Where the main frame shares the patterns, the number is also its C_{p} condition and internal pressure; where the canopy governs the frame, consider the crossed pairs too.'],
    ['Gió dọc đỉnh mái: cả mái lấy giá trị của dải bất lợi nhất, thiên về an toàn.', 'Wind along the ridge: the whole roof takes the most unfavourable strip, which is conservative.'],
    ...(i.theta <= 5 && i.fascia > 0 ? [['Tải lên diềm mái không nằm trong bảng.', 'The load on the fascia is not in the table.']] : []), ['Tải tối thiểu 27.4.7 phải xét riêng.', 'Consider the minimum load of 27.4.7 separately.']] }
}

const BUILD = { 'low-rise-envelope': lowRise, 'directional-building': allHeights, 'free-roof': openRoof, 'arched-roof': arched, 'domed-roof': domed, 'solid-sign': solid, 'open-sign': lattice, 'chimney-tank': stack, 'trussed-tower': mast, 'rooftop-equipment': equipment }
export const hasSapLoads = id => Object.hasOwn(BUILD, id)
/** { patterns, rows: [{ area, part, face, strip?, band?, roof?, name, values }], notes } or { error }. Input and geometry are those of a computed result. Notes carry the clause numbers of the edition of the input. */
export function sapLoads(id, input, geometry, form) { const loads = tableOf(id, input, geometry, form); return { ...loads, ...Object.fromEntries(['error', 'notes', 'numbers'].filter(k => loads[k]).map(k => [k, translate(loads[k], input.edition)])) } }
function tableOf(id, input, geometry, form) {
  const used = [form.main, ...(input.hasParapet ? [form.parapet] : []), ...(input.overhang ? [form.overhang] : [])]
  if (!used.every((p, k) => PREFIX.test(p ?? '') || (k === 0 && p === '' && sampled(form) && hasSampleNames(id)))) return { error: ['Tiền tố bắt đầu bằng chữ cái, tối đa 8 ký tự, chỉ gồm chữ không dấu, số, - hoặc _.', 'A prefix starts with a letter and has at most 8 letters, digits, - or _.'] }
  if (new Set(used.map(p => p.toUpperCase())).size < used.length) return { error: ['Các tiền tố phải khác nhau.', 'The prefixes must differ.'] }
  let loads = BUILD[id](input, geometry, form); if (loads.error) return loads
  if (hasSapOptions(id) && (form.torsion || form.both || form.least)) loads = withOptions(id, input, geometry, form, loads, form.torsion && id === 'low-rise-envelope' ? BUILD[id](input, geometry, { ...form, edges: form.edges === 'none' ? 'none' : 'each' }, true) : null)
  if (new Set(loads.rows.map(r => r.area.toUpperCase())).size < loads.rows.length) return { error: ['Có tên tấm bị trùng. Hãy đổi tiền tố.', 'Some area names are the same. Change the prefixes.'] }
  const open = id === 'free-roof'
  return { ...loads, notes: [
    loads.axes ?? ['Trục X dọc đỉnh mái, trục Y ngang nhà, gốc tại góc tường 1 và 5. Dấu + và − của tên tải là chiều gió.', 'X runs along the ridge, Y across it, from the corner of walls 1 and 5. + and − in a pattern name give the direction of the wind.'],
    loads.numbers,
    loads.sense ?? (open ? ['Giá trị dương ép xuống: trục địa phương 3 của tấm phải hướng xuống, nếu hướng lên thì đổi dấu.', 'Plus presses down: local axis 3 of the areas must point down; reverse the signs when it points up.'] : ['Giá trị dương ép vào mặt tấm: trục địa phương 3 của tấm phải hướng vào trong nhà, nếu hướng ra ngoài thì đổi dấu. Parapet lấy như tường bên dưới.', 'Plus presses on the surface: local axis 3 of the areas must point into the building; reverse the signs when it points outward. Parapets follow the wall below.']),
    ...loads.notes].map(n => (open ? n.map(t => t.replace(', gốc tại góc tường 1 và 5', '').replace(', from the corner of walls 1 and 5', '')) : n)) }
}

/** Zone taken by each area for each wind direction: { heads: ['WX+', …], rows: [{ area, zones }] }. Signs list every case; joints and frames have no zones. */
export function sapZones(loads) {
  const own = loads.patterns.some(p => p[2] === '3') && !loads.patterns.some(p => p[1] !== loads.patterns[0][1]); const at = loads.table ? [] : loads.patterns.flatMap((p, k) => ((own ? p.endsWith('+') : p[2] === '1') ? [k] : []))
  return { heads: at.map(k => (own ? loads.patterns[k] : loads.patterns[k].replace('1', '').replace(/([CT])(?=\d)/, ' $1'))), rows: at.length ? loads.rows.map(r => ({ area: r.area, name: r.name, zones: at.map(k => r.zones[k]) })) : [] }
}
/** Shared note of the table that compares the sums with the report. */
export const TOTALS_NOTE = ['Hợp lực của các tấm theo trục tổng thể, Z hướng lên, để so với Base Reactions của SAP2000. Dấu < : nhỏ hơn F thiết kế của thuyết minh vì áp lực mái ngược chiều gió hoặc vì tải tối thiểu khống chế; khi đó hệ chịu lực ngang phải kiểm tra với F của thuyết minh.', 'Resultants of the areas in the global axes, Z up, to compare with the SAP2000 base reactions. The sign < marks a sum below the design F of the report, because the roof pressure acts against the wind or the minimum load governs; check the lateral system for the F of the report then.']
/** The sum along the wind is below the design force of the report. */
export const sapShort = ({ name, F, report }) => report !== null && report !== undefined && Math.abs(F[name[1] === 'X' ? 0 : 1]) < report * (1 - 1e-3)
/** SAP2000 tables by kind of load. `value` is the meaning of the numbers on the page. */
export const SAP_TABLES = {
  area: { name: 'Area Loads - Uniform To Frame', columns: ['Area', 'LoadPat', 'CoordSys', 'Dir', 'UnifLoad', 'DistType'], units: ['', '', '', '', 'KN/m2', ''], object: ['Tấm', 'Area'], unit: 'kN/m²', value: 'p' },
  joint: { name: 'Joint Loads - Force', columns: ['Joint', 'LoadPat', 'CoordSys', 'F1', 'F2', 'F3', 'M1', 'M2', 'M3'], units: ['', '', '', 'KN', 'KN', 'KN', 'KN-m', 'KN-m', 'KN-m'], object: ['Nút', 'Joint'], unit: 'kN', value: 'F1 / F2 / F3' },
  frame: { name: 'Frame Loads - Distributed', columns: ['Frame', 'LoadPat', 'CoordSys', 'Type', 'Dir', 'DistType', 'RelDistA', 'RelDistB', 'AbsDistA', 'AbsDistB', 'FOverLA', 'FOverLB'], units: ['', '', '', '', '', '', 'Unitless', 'Unitless', 'm', 'm', 'KN/m', 'KN/m'], object: ['Thanh', 'Frame'], unit: 'kN/m', value: 'w_{A} / w_{B}' },
}
export const sapTable = loads => SAP_TABLES[loads.table ?? 'area']
export const SAP_TABLE = SAP_TABLES.area.name
const four = v => Number(v.toFixed(4))
/** Rows of the table, wind only. Values keep 4 decimals. */
export function sapRows(loads) {
  const row = { area: (r, v, p, k) => [r.area, p, ...(loads.global?.[k] ? ['GLOBAL', loads.global[k]] : ['Local', 3]), four(v), 'One way'], joint: (r, v, p) => [r.area, p, 'GLOBAL', ...v.map(four), 0, 0, 0], frame: (r, v, p, k) => [r.area, p, 'GLOBAL', 'Force', r.axis[k], 'RelDist', 0, 1, 0, four(r.span[1] - r.span[0]), ...v.map(four)] }[loads.table ?? 'area']
  return loads.rows.flatMap(r => r.values.flatMap((v, k) => (v === null ? [] : [row(r, v, loads.patterns[k], k)])))
}
/** Columns that hold loads, written with 4 decimals. */
export const sapDecimals = loads => sapTable(loads).units.map(u => /^KN/.test(u))
/** The same table as tab separated text with a decimal point. */
export function sapText(loads) { const t = sapTable(loads); const d = sapDecimals(loads); return [t.columns, t.units, ...sapRows(loads).map(r => r.map((v, k) => (d[k] ? v.toFixed(4) : v)))].map(r => r.join('\t')).join('\n') }

/** Why a calculator has no SAP2000 table. */
const NET = ['Phương pháp đơn giản chỉ cho áp lực thực lên hình chiếu đứng và hình chiếu bằng của nhà, không cho áp lực của từng mặt tường, mặt mái, nên không gán được theo tấm.', 'The simplified method gives net pressures on the vertical and horizontal projections of the building, not the pressure of each wall and roof face, so there is nothing to assign by area.']
const MEMBER = ['Áp lực của Chương 30 dùng để kiểm tra từng cấu kiện bao che (xà gồ, dầm tường, tấm lợp) theo diện tích gió hữu hiệu của nó; các vùng không tác dụng đồng thời nên không gán cho mô hình khung chính. Tải kN/m của xà gồ có trong kết quả.', 'Chapter 30 pressures check single cladding members (purlins, girts, panels) by their effective wind area; the zones do not act together, so they are not assigned to the main frame model.']
export const SAP_NONE = Object.freeze({
  'low-rise-simplified': more2(NET, ' Hãy dùng module Nhà thấp tầng (Hình 28.4-1) với cùng số liệu.', ' Use the low-rise building module (Fig. 28.4-1) with the same data.'), 'directional-simplified': more2(NET, ' Hãy dùng module Nhà mọi chiều cao (Hình 27.4-1) với cùng số liệu.', ' Use the module for buildings of all heights (Fig. 27.4-1) with the same data.'),
  'cladding-low-rise': more2(MEMBER, ' Mái răng cưa và mái nhiều nhịp: ASCE 7-10 chỉ có hệ số bao che (Hình 30.4-4, 30.4-6), không có hệ số cho hệ chịu lực chính, nên không lập bảng cho khung chính.', ' Sawtooth and multispan roofs: ASCE 7-10 has cladding coefficients only (Figs. 30.4-4, 30.4-6), none for the main wind force resisting system, so there is no table for the main frame.'), 'cladding-low-rise-simplified': MEMBER, 'cladding-high-rise': MEMBER, 'cladding-simplified': MEMBER, 'cladding-open': MEMBER,
  'attached-sign': ['Biển gắn tường dùng áp lực bao che của Chương 30 cho cấu kiện và liên kết của biển. Tải lên khung chính đã nằm trong áp lực tường của nhà, không cộng thêm.', 'A sign on a wall uses the cladding pressures of Chapter 30 for its members and connections. The main frame already carries the wall pressure of the building; do not add to it.'],
})
function more2(pair, vi, en) { return [pair[0] + vi, pair[1] + en] }
