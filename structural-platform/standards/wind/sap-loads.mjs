/**
 * Wind loads for the SAP2000 table "Area Loads - Uniform To Frame": one value per area object and load pattern.
 * Areas are named prefix + zone number, or by the letters of SAMPLE. Every area has one name for all wind directions; `zones` tells which zone it takes for each. Faces: 1 long wall at Y = 0, 2 roof next to it, 3 roof next to wall 4, 4 long wall at Y = D, 5 end wall at X = 0, 6 end wall at X = W;
 * these are the zones of Fig. 28.4-1 for wind toward +Y (1 to 4) and +X (5, 6). Edge strips add E and the corner (1 at X = 0 or Y = 0), wall bands add their number from the bottom.
 * X runs along the ridge, Y across it. kPa, plus toward the surface, so local axis 3 points into the building (down for a free roof).
 */
import { bandPressure, gustQuiet, velocityQuiet } from './common.mjs'
import { areaReduction, flatRoof, leewardRoof, leewardWall, windwardRoof } from './directional.mjs'
import { CASE_B, caseA } from './low-rise.mjs'
import { ALONG } from './roofs.mjs'

/** Prefix of the main areas by calculator. Parapets and overhangs have their own, so one model can hold every part. */
export const SAP_PREFIX = Object.freeze({ 'low-rise-envelope': 'L', 'directional-building': 'H', 'free-roof': 'CN' })
export const MAX_BANDS = 12
export const sapDefaults = id => ({ on: false, scheme: 'zone', main: SAP_PREFIX[id] ?? 'W', parapet: 'PA', overhang: 'OH', edges: 'both', cases: 'first', bands: 3, tops: [], D: null, Lr: null })
const PREFIX = /^[A-Za-z][A-Za-z0-9_-]{0,7}$/
/** Second way to name the main areas: end walls A and C, long walls B and D, roof M2 and M1, edge strips 1E1 to 6E2. Its prefix may be empty. */
const SAMPLE = { 1: 'B', 2: 'M2', 3: 'M1', 4: 'D', 5: 'A', 6: 'C' }
export const hasSampleNames = id => id === 'low-rise-envelope' || id === 'directional-building'
const sampled = form => form.scheme === 'sample'
/** Keeps only valid values, for projects read from a file. */
export function sapForm(id, value) {
  const d = sapDefaults(id); if (!value || typeof value !== 'object') return d
  const size = v => (Number.isFinite(v) && v > 0 ? v : null); const one = (key, list) => (list.includes(value[key]) ? value[key] : d[key]); const prefix = key => (typeof value[key] === 'string' && PREFIX.test(value[key]) ? value[key] : d[key])
  const scheme = hasSampleNames(id) ? one('scheme', ['zone', 'sample']) : d.scheme
  return { on: value.on === true, scheme, main: scheme === 'sample' && value.main === '' ? '' : prefix('main'), parapet: prefix('parapet'), overhang: prefix('overhang'), edges: one('edges', ['both', 'each', 'none']), cases: one('cases', ['first', 'both']), bands: Number.isInteger(value.bands) && value.bands >= 1 && value.bands <= MAX_BANDS ? value.bands : d.bands, tops: Array.isArray(value.tops) ? value.tops.slice(0, MAX_BANDS).map(size) : [], D: size(value.D), Lr: size(value.Lr) }
}

const PLACE = { 1: ['Tường dọc, Y = 0', 'Long wall, Y = 0'], 2: ['Mái phía Y = 0', 'Roof next to Y = 0'], 3: ['Mái phía Y = D', 'Roof next to Y = D'], 4: ['Tường dọc, Y = D', 'Long wall, Y = D'], 5: ['Tường hồi, X = 0', 'End wall, X = 0'], 6: ['Tường hồi, X = W', 'End wall, X = W'] }
const more = (name, vi, en) => [`${name[0]}, ${vi}`, `${name[1]}, ${en}`]
const roofFace = face => face === 2 || face === 3
/** Side of a face: 1 at Y = 0 (or X = 0 for the end walls), 2 at the other one. */
const sideOf = face => (face > 4 ? face - 4 : face < 3 ? 1 : 2)

/** Number 1 or 2 is the internal pressure, plus or minus (case A or B of a free roof); the sign is the direction of the wind. */
export function patterns({ corners = false, second = false } = {}) {
  const list = []
  for (const suffix of corners ? ['C1', 'C2'] : second ? ['', 'R2'] : ['']) for (const k of [1, 2]) for (const axis of ['X', 'Y']) for (const sign of [1, -1]) {
    const from = sign > 0 ? 1 : 2; const other = corners ? Number(suffix[1]) : axis === 'X' ? from : 1
    list.push({ name: `W${axis}${k}${sign > 0 ? '+' : '-'}${suffix}`, k, axis, sign, cx: axis === 'X' ? from : other, cy: axis === 'Y' ? from : other, one: corners, second: suffix === 'R2' })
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
const faces = (face, p) => (p.axis === 'X') === (face > 4) && sideOf(face) === (p.axis === 'X' ? p.cx : p.cy)
const LEE = ['khuất gió', 'leeward']; const MEET = ['đón gió', 'windward']; const BESIDE = ['mặt bên', 'side']; const NONE = ['', '']
const parapets = (form, list, qp) => [1, 4, 5, 6].map(face => ({ area: `${form.parapet}${face}`, part: 'parapet', face, name: more(PLACE[face], 'parapet', 'parapet'), zones: list.map(p => ((p.axis === 'X') !== (face > 4) ? NONE : faces(face, p) ? MEET : LEE)), values: list.map(p => ((p.axis === 'X') !== (face > 4) ? null : qp * (faces(face, p) ? 1.5 : -1))) }))

function lowRise(i, { q, GCpi, theta, a }, form) {
  if (i.roof === 'hip') return { error: ['Chưa lập bảng cho mái bốn dốc.', 'The table does not cover hip roofs.'] }
  const list = patterns({ corners: form.edges === 'each' }); const A = caseA(theta); const edged = form.edges !== 'none'; const C = (face, strip, p) => { const z = zoneOn(face, strip, p); return z === null ? null : (p.axis === 'Y' ? A : CASE_B)[z] }
  const areas = [...[1, 2, 3, 4, 5, 6].map(face => ({ face })), ...(edged ? [1, 2].flatMap(strip => [1, 2, 3, 4, 5, 6].map(face => ({ face, strip }))) : [])]
  const named = ({ face, strip }) => (strip ? more(PLACE[face], `dải mép tại ${face > 4 ? 'Y' : 'X'} = ${strip === 1 ? '0' : face > 4 ? 'D' : 'W'}`, `edge strip at ${face > 4 ? 'Y' : 'X'} = ${strip === 1 ? '0' : face > 4 ? 'D' : 'W'}`) : PLACE[face]); const tail = ({ face, strip }) => `${face}${strip ? `E${strip}` : ''}`
  const zone = (k, p) => { const z = zoneOn(k.face, k.strip, p) ?? ''; return [z, z] }
  const rows = areas.map(k => ({ ...k, area: form.main + (sampled(form) && !k.strip ? SAMPLE[k.face] : tail(k)), zones: list.map(p => zone(k, p)), part: 'main', roof: roofFace(k.face), name: named(k), values: list.map(p => { const c = C(k.face, k.strip, p); return c === null ? null : q * (c + (p.k === 1 ? -GCpi : GCpi)) }) }))
  if (i.hasParapet) rows.push(...parapets(form, list, velocityQuiet(i, i.hp, { floor30: true }).q))
  if (i.overhang) for (const k of areas.filter(r => roofFace(r.face))) rows.push({ ...k, area: form.overhang + tail(k), part: 'overhang', roof: true, name: more(named(k), 'mái đua', 'overhang'), zones: list.map(p => zone(k, p)), values: list.map(p => q * (C(k.face, k.strip, p) - (p.axis === 'Y' && faces(k.face, p) ? 0.7 : 0))) })
  const notes = [edged ? [`Dải mép rộng 2a = ${(2 * a).toFixed(2).replace('.', ',')} m trên tường dọc và mái, a = ${a.toFixed(2).replace('.', ',')} m trên tường hồi.`, `Edge strips are 2a = ${(2 * a).toFixed(2)} m wide on the long walls and the roof, a = ${a.toFixed(2)} m on the end walls.`] : ['Mô hình không có dải mép: các vùng E bị bỏ qua nên tải gần đầu hồi và góc nhà thấp hơn tiêu chuẩn. Khung biên phải kiểm tra riêng.', 'Model without edge strips: the E zones are left out, so loads near the ends and corners are below the standard. Check the end frames separately.']]
  if (form.edges === 'both') notes.push(['Dải mép đặt đồng thời ở hai góc của mặt đón gió: tổng lực lớn hơn tiêu chuẩn, nhưng không thể hiện độ lệch tâm của từng góc.', 'The edge strips act at both corners of the windward face at once: the total is above the standard, but the eccentricity of a single corner is not represented.'])
  if (form.edges === 'each') notes.push(['C1, C2 ở cuối tên tải là góc đón gió đang xét: với gió X là Y = 0 hoặc Y = D, với gió Y là X = 0 hoặc X = W.', 'C1, C2 at the end of a pattern name is the windward corner considered: Y = 0 or Y = D for wind X, X = 0 or X = W for wind Y.'])
  const reach = Math.min(0.5 * i.D, 2.5 * i.he)
  if (theta > 0 && i.D / 2 > reach) notes.push([`Hệ số vùng 2 chỉ áp dụng trong ${reach.toFixed(2).replace('.', ',')} m từ mép mái, phần còn lại lấy vùng 3. Gán vùng 2 cho cả mặt dốc là thiên về an toàn với lực nhổ (Hình 28.4-1, chú thích 8).`, `Zone 2 applies within ${reach.toFixed(2)} m of the eave; the rest takes zone 3. Zone 2 on the whole slope is conservative for uplift (Fig. 28.4-1, note 8).`])
  notes.push(['Trường hợp xoắn và tải tối thiểu 28.4.4 không nằm trong bảng, phải xét riêng.', 'Torsional cases and the minimum load of 28.4.4 are not in the table; consider them separately.'])
  return { patterns: list.map(p => p.name), rows, notes }
}

/** Tops of the wall bands up to the eave: entered heights, or equal bands where none is given. Null when they do not rise. */
export function bandTops({ bands, tops }, he) {
  const list = Array.from({ length: bands }, (_, k) => (k === bands - 1 ? he : tops[k] ?? he * (k + 1) / bands))
  return list.every((z, k) => z > (k ? list[k - 1] : 0) + 1e-6) ? list : null
}
function allHeights(i, { s, qh, qi, totals }, form) {
  if (i.roof === 'hip' || i.roof === 'mansard') return { error: ['Chưa lập bảng cho mái bốn dốc và mansard.', 'The table does not cover hip and mansard roofs.'] }
  const tops = bandTops(form, i.he); if (!tops) return { error: ['Cao độ đỉnh các dải tường phải tăng dần và thấp hơn mép mái.', 'The tops of the wall bands must rise and stay below the eave.'] }
  const mono = i.roof === 'mono'; const list = patterns({ second: form.cases === 'both' }); const rows = []
  const wind = { X: [i.roof === 'flat' ? 'y' : 'parallel'], Y: mono ? ['low', 'high'] : [i.roof === 'flat' ? 'x' : 'normal'] }; const caseOf = p => { const d = wind[p.axis].at(p.axis === 'Y' && p.sign < 0 ? -1 : 0); const t = totals[d]; return { d, L: t.L, B: t.B, G: t.g.G } }
  const inside = p => (p.k === 1 ? -qi : qi)
  const wall = (face, a, b) => list.map(p => { const { L, B, G } = caseOf(p); const along = (p.axis === 'X') === (face > 4); return (!along ? -0.7 * qh : faces(face, p) ? 0.8 * bandPressure(i, a, b).q : leewardWall(L / B) * qh) * G })
  for (const face of [1, 4, 5, 6]) {
    const list2 = s.rise > 0 && (face > 4 || (mono && face === 4)) ? [...tops, s.top] : tops
    list2.forEach((z, k) => { const from = k ? list2[k - 1] : 0; rows.push({ face, band: [from, z], area: sampled(form) ? `${form.main}${SAMPLE[face]}${k + 1}` : `${form.main}${face}${list2.length > 1 ? `-${k + 1}` : ''}`, part: 'main', zones: list.map(p => ((p.axis === 'X') !== (face > 4) ? BESIDE : faces(face, p) ? MEET : LEE)), name: more(PLACE[face], `z = ${from.toFixed(2)} đến ${z.toFixed(2)} m`.replaceAll('.', ','), `z = ${from.toFixed(2)} to ${z.toFixed(2)} m`), values: wall(face, from, z).map((v, n) => v + inside(list[n])) }) })
  }
  /** External pressure of a roof face. Strips by distance from the windward edge: the largest suction of the strips that touch the face. */
  const roof = (face, p) => {
    const { d, L, B, G } = caseOf(p); const hL = s.h / L
    if (s.theta >= 10 && p.axis === 'Y') {
      if (mono ? p.sign < 0 : !faces(face, p)) return leewardRoof(s.theta, hL) * qh * G
      const Cp = windwardRoof(s.theta, hL); return (p.second ? Cp[1] ?? Cp[0] : Cp[0]) * qh * G
    }
    if (p.second) return -0.18 * qh * G
    const strips = flatRoof(s.h, L, i.reduce ? areaReduction(Math.min(0.5 * s.h, L) * B) : 1); const from = p.axis === 'Y' && !mono && !faces(face, p) ? L / 2 : 0
    return Math.min(...strips.filter(k => k.to > from + 1e-9).map(k => k.Cp)) * qh * G
  }
  const roofZone = (face, p) => (p.axis === 'X' ? ['song song gió', 'parallel to the wind'] : mono ? (p.sign > 0 ? ['gió vào mép thấp', 'wind on the low eave'] : ['gió vào mép cao', 'wind on the high eave']) : faces(face, p) ? MEET : LEE)
  const planes = mono ? [2] : [2, 3]; const roofName = face => (mono ? ['Mái', 'Roof'] : PLACE[face])
  for (const face of planes) rows.push({ face, area: `${form.main}${sampled(form) ? (mono ? 'M' : SAMPLE[face]) : face}`, part: 'main', roof: true, name: roofName(face), zones: list.map(p => roofZone(face, p)), values: list.map(p => roof(face, p) + inside(p)) })
  if (i.hasParapet && ['flat', 'gable'].includes(i.roof)) rows.push(...parapets(form, list, velocityQuiet(i, i.hp).q))
  if (i.overhang) for (const face of [2, 3]) rows.push({ face, area: `${form.overhang}${face}`, part: 'overhang', roof: true, name: more(PLACE[face], 'mái đua', 'overhang'), zones: list.map(p => roofZone(face, p)), values: list.map(p => roof(mono ? 2 : face, p) - (p.axis === 'Y' && faces(face, p) ? 0.8 * qh * caseOf(p).G : 0)) })
  const notes = [['Mỗi dải tường đón gió lấy q_{z} tại đỉnh dải. Mỗi mặt mái nhận một giá trị: hút lớn nhất của các dải mái nằm trên mặt đó, thiên về an toàn.', 'Each band of the windward wall takes q_{z} at its top. Each roof face takes one value: the largest suction of the strips on it, which is conservative.']]
  notes.push(form.cases === 'both' ? ['R2 ở cuối tên tải: mái lấy C_{p} thứ hai của Hình 27.4-1 (ép xuống hoặc hút nhỏ); tường giữ nguyên.', 'R2 at the end of a pattern name: the roof takes the second C_{p} of Fig. 27.4-1 (downward or small suction); the walls are unchanged.'] : ['Mái lấy C_{p} hút lớn nhất. Giá trị C_{p} thứ hai của Hình 27.4-1 cũng phải xét khi nó chi phối; chọn 16 trường hợp để có cả hai.', 'The roof takes the largest suction C_{p}. The second C_{p} of Fig. 27.4-1 must also be considered where it governs; choose 16 patterns for both.'])
  notes.push(['Trường hợp 2, 3, 4 của Hình 27.4-8 và tải tối thiểu 27.4.7 không nằm trong bảng, phải xét riêng.', 'Cases 2, 3 and 4 of Fig. 27.4-8 and the minimum load of 27.4.7 are not in the table; consider them separately.'])
  return { patterns: list.map(p => p.name), rows, notes }
}

function openRoof(i, { q, drawn, key }, form) {
  const list = patterns(); const L = { X: i.W, Y: i.D }; const G = { X: gustQuiet(i, { h: i.h, B: i.D, L: i.W }).G, Y: gustQuiet(i, { h: i.h, B: i.W, L: i.D }).G }
  const strip = (half, p) => { const from = p.axis === 'Y' && half === 1 ? L.Y / 2 : 0; const C = ALONG[i.flow].filter(s => s[0] * i.h < L[p.axis] - 1e-9 && Math.min(s[1] * i.h, L[p.axis]) > from + 1e-9).map(s => s[p.k + 1]); return q * G[p.axis] * (p.k === 1 ? Math.min(...C) : Math.max(...C)) }
  const value = (face, p) => { const half = face === (p.sign > 0 ? 1 : 2) ? 0 : 1; if (p.axis === 'X' || !key) return strip(half, p); return drawn[`${i.roof === 'mono' ? (p.sign > 0 ? 'mono0' : 'mono180') : key}${p.k === 1 ? 'A' : 'B'}`][half] }
  const edge = i.roof === 'mono' ? [[' (mép cao)', ' (high edge)'], [' (mép thấp)', ' (low edge)']] : [['', ''], ['', '']]
  const rows = [1, 2].map(face => ({ face, area: `${form.main}${face}`, part: 'main', roof: true, name: [`Nửa mái phía Y = ${face === 1 ? '0' : 'D'}${edge[face - 1][0]}`, `Half of the roof next to Y = ${face === 1 ? '0' : 'D'}${edge[face - 1][1]}`], zones: list.map(p => (p.axis === 'X' ? ['song song gió', 'parallel to the wind'] : (face === 1) === (p.sign > 0) ? MEET : LEE)), values: list.map(p => value(face, p)) }))
  return { patterns: list.map(p => p.name), rows, notes: [
    ['Số 1 là trường hợp A, số 2 là trường hợp B của Hình 27.4-4 đến 27.4-7. Khi tổ hợp cùng khung chính, số 1 và 2 còn là áp lực trong của nhà; nếu canopy chi phối khung thì xét thêm cặp chéo.', 'Number 1 is load case A and 2 is load case B of Figs. 27.4-4 to 27.4-7. Combined with the main frame, 1 and 2 are also its internal pressure; where the canopy governs the frame, consider the crossed pairs too.'],
    ['Gió dọc đỉnh mái: cả mái lấy giá trị của dải bất lợi nhất, thiên về an toàn.', 'Wind along the ridge: the whole roof takes the most unfavourable strip, which is conservative.'],
    ...(i.theta <= 5 && i.fascia > 0 ? [['Tải lên diềm mái không nằm trong bảng.', 'The load on the fascia is not in the table.']] : []), ['Tải tối thiểu 27.4.7 phải xét riêng.', 'Consider the minimum load of 27.4.7 separately.']] }
}

const BUILD = { 'low-rise-envelope': lowRise, 'directional-building': allHeights, 'free-roof': openRoof }
export const hasSapLoads = id => Object.hasOwn(BUILD, id)
/** { patterns, rows: [{ area, part, face, strip?, band?, roof?, name, values }], notes } or { error }. Input and geometry are those of a computed result. */
export function sapLoads(id, input, geometry, form) {
  const used = [form.main, ...(input.hasParapet ? [form.parapet] : []), ...(input.overhang ? [form.overhang] : [])]
  if (!used.every((p, k) => PREFIX.test(p ?? '') || (k === 0 && p === '' && sampled(form) && hasSampleNames(id)))) return { error: ['Tiền tố bắt đầu bằng chữ cái, tối đa 8 ký tự, chỉ gồm chữ không dấu, số, - hoặc _.', 'A prefix starts with a letter and has at most 8 letters, digits, - or _.'] }
  if (new Set(used.map(p => p.toUpperCase())).size < used.length) return { error: ['Các tiền tố phải khác nhau.', 'The prefixes must differ.'] }
  const loads = BUILD[id](input, geometry, form); if (loads.error) return loads
  if (new Set(loads.rows.map(r => r.area.toUpperCase())).size < loads.rows.length) return { error: ['Có tên tấm bị trùng. Hãy đổi tiền tố.', 'Some area names are the same. Change the prefixes.'] }
  const open = id === 'free-roof'
  return { ...loads, notes: [
    ['Trục X dọc đỉnh mái, trục Y ngang nhà, gốc tại góc tường 1 và 5. Dấu + và − của tên tải là chiều gió.', 'X runs along the ridge, Y across it, from the corner of walls 1 and 5. + and − in a pattern name give the direction of the wind.'],
    ...(open ? [] : [['Số 1: áp lực trong dương (+GC_{pi}), số 2: áp lực trong âm (−GC_{pi}).', 'Number 1: positive internal pressure (+GC_{pi}), 2: negative (−GC_{pi}).']]),
    open ? ['Giá trị dương ép xuống: trục địa phương 3 của tấm phải hướng xuống, nếu hướng lên thì đổi dấu.', 'Plus presses down: local axis 3 of the areas must point down; reverse the signs when it points up.'] : ['Giá trị dương ép vào mặt tấm: trục địa phương 3 của tấm phải hướng vào trong nhà, nếu hướng ra ngoài thì đổi dấu. Parapet lấy như tường bên dưới.', 'Plus presses on the surface: local axis 3 of the areas must point into the building; reverse the signs when it points outward. Parapets follow the wall below.'],
    ...loads.notes].map(n => (open ? n.map(t => t.replace(', gốc tại góc tường 1 và 5', '').replace(', from the corner of walls 1 and 5', '')) : n)) }
}

/** Zone taken by each area for each wind direction: { heads: ['WX+', …], rows: [{ area, zones }] }. */
export function sapZones(loads) {
  const at = loads.patterns.flatMap((p, k) => (p[2] === '1' && !p.endsWith('R2') ? [k] : []))
  return { heads: at.map(k => loads.patterns[k].replace('1', '').replace('C', ' C')), rows: loads.rows.map(r => ({ area: r.area, name: r.name, zones: at.map(k => r.zones[k]) })) }
}
export const SAP_TABLE = 'Area Loads - Uniform To Frame'
export const SAP_COLUMNS = ['Area', 'LoadPat', 'CoordSys', 'Dir', 'UnifLoad', 'DistType']
/** Rows of the table: dead and roof live load first on each roof area, then the wind patterns. Values keep 4 decimals. */
export function sapRows(loads, { D, Lr } = {}) {
  return loads.rows.flatMap(r => [...(r.roof ? [['D', D], ['Lr', Lr]].filter(k => k[1] > 0).map(([name, v]) => [r.area, name, 'GLOBAL', 'Gravity', v, 'One way']) : []), ...r.values.flatMap((v, k) => (v === null ? [] : [[r.area, loads.patterns[k], 'Local', 3, Number(v.toFixed(4)), 'One way']]))])
}
/** The same table as tab separated text with a decimal point. */
export const sapText = rows => [SAP_COLUMNS, ['', '', '', '', 'KN/m2', ''], ...rows.map(r => r.map((v, k) => (k === 4 ? v.toFixed(4) : v)))].map(r => r.join('\t')).join('\n')
