/** Form model of the CFS beam page: converts user units (mm, kN, kN/m, MPa) to the cold-formed core. */
import { buildSection, grossProperties } from '../../../../cold-formed/geometry.mjs'
import { MATERIAL_PRESETS, designMaterial } from '../../../../cold-formed/strength.mjs'
import { checkBeam } from '../../../../cold-formed/beam-check.mjs'
import { searchBeam } from '../../../../cold-formed/optimise.mjs'
import { DEFAULT_EDITION, asceCombinations, isPreset } from './load-combinations.js'
import { familyName } from './standard-sections.js'

export const UNIT_WEIGHT = 7.7e-5 // N/mm3, 7850 kg/m3
/** Load cases: dead, live, product (collateral), roof live, snow, wind, earthquake. */
export const CASES = ['D', 'L', 'P', 'Lr', 'S', 'W', 'E']
export const caseName = (id, vi) => ({ D: vi ? 'Tĩnh tải D' : 'Dead load D', L: vi ? 'Hoạt tải L' : 'Live load L', P: vi ? 'Tải hàng hóa, treo P' : 'Product (collateral) load P', Lr: vi ? 'Hoạt tải mái Lr' : 'Roof live load Lr', S: vi ? 'Tuyết S' : 'Snow S', W: vi ? 'Gió W' : 'Wind W', E: vi ? 'Động đất E' : 'Earthquake E' })[id]
export const LOAD_TYPES = ['UNIFORM', 'LINEAR', 'POINT']
/**
 * One load of a case. UNIFORM w and LINEAR w to w2 in kN/m between x1 and x2 mm from the first support, negative in
 * the left overhang, where null is the end of the beam; POINT w in kN at x1, bearing on the flange over `bearing` mm (null: connected to the web). angle in degrees from the downward direction of the web: 0 acts down along
 * the web, 90 across it to the right in the section sketch, anything else is split into both.
 */
export const newLoad = (id, w, more = {}) => ({ case: id, type: 'UNIFORM', angle: 0, w, w2: w, x1: null, x2: null, bearing: 50, ...more })

export const defaultSection = type => type === 'BOX'
  ? { type, depth: 150, width: 75, thickness: 2, insideRadius: 2 }
  : { type, depth: 200, flangeTop: 65, flangeBottom: 65, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 2, lipAngleDeg: 90 }

export const defaultForm = () => ({
  section: defaultSection('Z'),
  material: { grade: 'G350', ...pick(MATERIAL_PRESETS.G350), ductilityTests: false },
  scheme: 'CONTINUOUS_LAPPED',
  spans: [6000, 6000, 6000],
  // Parts of the beam past the end supports in mm; brace points are read in mm from the support, up to the free end.
  overhangs: { left: { length: 0, braces: '' }, right: { length: 0, braces: '' } },
  laps: [{ left: 600, right: 600 }, { left: 600, right: 600 }],
  // Library section name per span; '' is the section being edited.
  spanSections: ['', '', ''],
  // Out-of-plane brace points per span: EVEN spaces a count evenly, MANUAL reads positions in mm from the left support.
  braceMode: 'EVEN',
  braces: [{ count: 2, positions: '' }, { count: 2, positions: '' }, { count: 2, positions: '' }],
  topBrace: 'CONTINUOUS',
  bottomBrace: 'POINTS',
  lapsBraced: true,
  inflectionPointAsBrace: false,
  cbAuto: false,
  support: { webBolted: false, bearingLength: 100, fastened: true },
  nestedZConfirmed: false,
  boxAsSingleWebs: false,
  selfWeight: true,
  // Wall girts: gravity acts across the web.
  selfWeightAcross: false,
  // Load cases in use, from CASES.
  cases: ['D', 'L', 'W'],
  loadItems: [newLoad('D', 0.3), newLoad('L', 0.6), newLoad('W', -1)],
  // What holds the beam sideways when some load acts across the web.
  weakSupports: 'BRACES',
  // Starting set only; the project's loading code decides. W is strength-level wind.
  combinationCode: DEFAULT_EDITION,
  combinations: asceCombinations(['D', 'L', 'W']),
  deflectionLimit: 150,
})

export const SECTION_TYPES = ['C', 'Z', 'BOX']
/** Only Z sections nest over a support, so the lapped scheme offers no other type. */
export const sectionTypes = scheme => (scheme === 'CONTINUOUS_LAPPED' ? ['Z'] : SECTION_TYPES)
/**
 * Changes the scheme. Sections the new scheme does not offer are replaced: the edited one by the ready-made section
 * nearest in depth, then thickness; a span's own one by the edited one. Returns true when something was replaced.
 */
export function setScheme(form, scheme, library = []) {
  form.scheme = scheme
  const offered = sectionTypes(scheme)
  const refused = s => s && !offered.includes(s.type)
  let replaced = false
  if (refused(form.section)) {
    const { depth, thickness } = form.section
    const off = s => Math.abs(s.depth - depth) * 1000 + Math.abs(s.thickness - thickness)
    const near = library.filter(r => r.builtIn && r.section.type === offered[0]).sort((a, b) => off(a.section) - off(b.section))[0]
    form.section = near ? { ...near.section } : defaultSection(offered[0])
    replaced = true
  }
  form.spanSections = form.spanSections.map(name => { if (!refused(library.find(r => r.name === name)?.section)) return name; replaced = true; return '' })
  resizeSpans(form, form.spans.length)
  return replaced
}

// A grade that was removed from the library leaves the strengths empty.
function pick({ Fy = null, Fu = null } = {}) { return { Fy, Fu } }
export const gradeNames = () => Object.keys(MATERIAL_PRESETS)
export const gradeValues = grade => pick(MATERIAL_PRESETS[grade])
export const combinationName = c => CASES.filter(k => Number(c[k])).map(k => `${c[k]}${k}`).join(' + ').replaceAll('+ -', '− ') || '0'

/** The ductility route for the entered Fy and Fu; full strength below Fu/Fy = 1.08 needs declared tests. */
export function resolveMaterial({ Fy, Fu, ductilityTests }) {
  const short = Fu / Fy < 1.08 - 1e-9
  return designMaterial({ Fy, Fu, ductilityPath: short ? (ductilityTests ? 'A3.2.1' : 'A3.1.2') : 'A3.1.1' })
}

/** What a "pass" does not cover, shown with the result and in the report: ids for the page and report texts. */
const flagged = (result, check) => ['LRFD', 'ASD'].some(g => result?.[g]?.checks?.some(c => c.check === check))
export const uncheckedItems = (result, form) => [...(flagged(result, 'lapLength') ? ['shortLap'] : []), 'torsion', ...(result?.weakAnalysis ? ['lateralDeflection'] : []), ...(form?.loadItems.some(l => l.type === 'POINT' && blank(l.bearing)) ? ['pointBearing'] : []), ...(flagged(result, 'shearLag') ? ['shearLag'] : []), ...(form && (form.spans.length > 1 || hasOverhang(form)) && form.cases.some(k => ['L', 'Lr', 'S'].includes(k)) ? ['partialLoading'] : []), 'connections']
export const uncheckedText = (id, vi) => ({
  torsion: vi ? 'Xoắn do tải không đi qua tâm cắt.' : 'Torsion from loads away from the shear centre.',
  lateralDeflection: vi ? 'Độ võng theo phương ngang bản bụng.' : 'Deflection across the web.',
  pointBearing: vi ? 'Liên kết của tải tập trung truyền vào bản bụng.' : 'Connections of concentrated loads that enter through the web.',
  shortLap: vi ? 'Đoạn nối ngắn hơn 1,5 lần chiều cao tiết diện về mỗi phía gối: kết quả vẫn giả thiết dầm liên tục hoàn toàn, liên kết đoạn nối phải được chứng minh riêng.' : 'Laps shorter than 1.5 times the section depth each side of the support: the result still assumes full continuity, which the lap connection must be shown to provide.',
  shearLag: vi ? 'Cánh rộng trên đoạn ngắn (B4.3): có vị trí mà tỉ số uốn vượt hệ số giảm bề rộng, cần kiểm tra riêng.' : 'Wide flange over a short length (B4.3): at some place the flexure ratio is above the width reduction factor, which needs its own check.',
  partialLoading: vi ? 'Hoạt tải chỉ đặt trên một số nhịp hoặc đoạn công xôn, trừ khi đã nhập thành tải theo đoạn.' : 'Live load on some spans or overhangs only, unless entered as loads over part of the beam.',
  connections: vi ? 'Lực dọc, lỗ khoét, bu lông đoạn nối, liên kết tại gối và hệ giằng.' : 'Axial force, holes, lap bolts, support connections and the bracing itself.',
})[id]
export const MAX_BRACES = 12
/** "2000, 4000; 5000" to numbers; an unreadable entry becomes NaN. */
export const parsePositions = text => String(text ?? '').split(/[\s,;]+/).filter(Boolean).map(Number)
export const evenPositions = (count, span) => Array.from({ length: Math.max(0, Math.min(MAX_BRACES, Math.floor(count) || 0)) }, (_, i) => Math.round((i + 1) * span / (count + 1) * 100) / 100)
export const spanBraces = (row, span, mode) => (mode === 'MANUAL' ? parsePositions(row.positions) : evenPositions(row.count, span))
/** Switching to manual entry starts from the even positions. */
export function setBraceMode(form, mode) {
  if (mode === form.braceMode) return
  form.braces.forEach((row, i) => { if (mode === 'MANUAL') row.positions = evenPositions(row.count, form.spans[i]).join(', '); else { row.count = Math.min(MAX_BRACES, parsePositions(row.positions).length); row.positions = '' } })
  form.braceMode = mode
}
/** Brace points of the whole beam in mm from its left end. */
export const bracePositions = form => {
  const { left } = overhangLengths(form)
  let x = left
  const spans = form.spans.flatMap((span, i) => { const at = spanBraces(form.braces[i], span, form.braceMode).map(v => x + v); x += Number(span); return at })
  return [...(left ? parsePositions(form.overhangs.left.braces).map(v => left - v).reverse() : []), ...spans, ...(overhangLengths(form).right ? parsePositions(form.overhangs.right.braces).map(v => x + v) : [])]
}
/** Overhang lengths in mm; an empty field counts as none here and is refused by formProblem. */
export const overhangLengths = form => ({ left: Number(form.overhangs.left.length) || 0, right: Number(form.overhangs.right.length) || 0 })
export const hasOverhang = form => { const { left, right } = overhangLengths(form); return left > 0 || right > 0 }
/** Ends of the beam in mm from the first support. */
export const beamRange = form => { const { left, right } = overhangLengths(form); return { start: 0 - left, end: form.spans.reduce((a, b) => a + (Number(b) || 0), 0) + right } }
/** Name of a deflection zone: a span or an overhang. */
export const zoneName = (zone, vi) => ({ overhangLeft: vi ? 'công xôn trái' : 'left overhang', overhangRight: vi ? 'công xôn phải' : 'right overhang' })[zone] ?? `${vi ? 'nhịp' : 'span'} ${zone + 1}`
/** First input problem that the core cannot describe in the user's terms: {code, span or row}, or null. */
export function formProblem(form, library = []) {
  // An emptied field is not a zero load: it would drop the load without a trace.
  const side = ['left', 'right'].find(k => !(Number.isFinite(form.overhangs[k].length) && form.overhangs[k].length >= 0))
  if (side) return { code: 'overhang', side }
  const range = beamRange(form)
  const bad = form.loadItems.findIndex(l => !validLoad(l, range) || !form.cases.includes(l.case))
  if (bad >= 0) return { code: 'load', row: bad, case: form.loadItems[bad].case }
  const factors = form.combinations.findIndex(c => form.cases.some(k => !Number.isFinite(c[k])))
  if (factors >= 0) return { code: 'factor', row: factors }
  if ([form.topBrace, form.bottomBrace].includes('POINTS')) {
    const bad = form.spans.findIndex((span, i) => { const n = form.braces[i].count; const own = parsePositions(form.braces[i].positions); return form.braceMode === 'MANUAL' ? own.length > MAX_BRACES || !own.every(v => v > 0 && v < span) : !(Number.isInteger(n) && n >= 0 && n <= MAX_BRACES) })
    if (bad >= 0) return { code: 'braces', span: bad }
    const over = ['left', 'right'].find(k => { const { length, braces } = form.overhangs[k]; const own = parsePositions(braces); return length > 0 && (own.length > MAX_BRACES || !own.every(v => v > 0 && v <= length)) })
    if (over) return { code: 'overhangBraces', side: over }
  }
  const sections = spanSectionInputs(form, library)
  const missing = sections.findIndex(s => !s)
  if (missing >= 0) return { code: 'section', span: missing }
  // Older projects and CFS files can hold other types.
  const refused = sections.findIndex(s => !sectionTypes(form.scheme).includes(s.type))
  if (refused >= 0) return { code: 'lapType', span: refused }
  if (form.scheme === 'CONTINUOUS_LAPPED') { const i = sections.findIndex((s, k) => k && s.depth !== sections[k - 1].depth); if (i > 0) return { code: 'lapSections', span: i } }
  return null
}
function validLoad(l, range) {
  const inside = x => x >= range.start - 1e-6 && x <= range.end + 1e-6
  if (!LOAD_TYPES.includes(l.type) || !Number.isFinite(l.w) || !Number.isFinite(l.angle)) return false
  if (l.type === 'POINT') return Number.isFinite(l.x1) && inside(l.x1) && (blank(l.bearing) || l.bearing > 0)
  if (l.type === 'LINEAR' && !Number.isFinite(l.w2)) return false
  const [x1, x2] = extentOf(l, range)
  return Number.isFinite(x1) && Number.isFinite(x2) && inside(x1) && inside(x2) && x2 > x1
}
const blank = x => x === null || x === undefined || x === ''
export const extentOf = (l, range) => [blank(l.x1) ? range.start : l.x1, blank(l.x2) ? range.end : l.x2]
/**
 * Loads of a case in one direction: 'WEB' (positive down) or 'ACROSS' (positive to the right), as
 * {lines: [{x1, x2, w1, w2}] in kN/m, points: [{x, P, N}] in kN and mm}, with positions from the left end of the beam. Inclined loads give their component.
 */
export function loadComponents(form, id, direction) {
  const range = beamRange(form)
  const from = x => x - range.start
  const out = { lines: [], points: [] }
  for (const l of form.loadItems) {
    if (l.case !== id || !validLoad(l, range)) continue
    const turn = l.angle * Math.PI / 180
    const part = direction === 'WEB' ? Math.cos(turn) : Math.sin(turn)
    if (Math.abs(part) < 1e-9) continue
    const value = v => (Math.abs(part - 1) < 1e-12 ? v : v * part)
    if (l.type === 'POINT') { if (l.w) out.points.push({ x: from(l.x1), P: value(l.w), N: blank(l.bearing) ? null : l.bearing }); continue }
    const [x1, x2] = extentOf(l, range).map(from)
    const w2 = l.type === 'LINEAR' ? l.w2 : l.w
    if (l.w || w2) out.lines.push({ x1, x2, w1: value(l.w), w2: value(w2) })
  }
  return out
}
export const hasLoadAcross = form => (form.selfWeight && form.selfWeightAcross) || form.cases.some(k => { const c = loadComponents(form, k, 'ACROSS'); return c.lines.length + c.points.length > 0 })
// kN/m equals N/mm; point loads go from kN to N.
const coreLoads = (form, id, direction) => { const c = loadComponents(form, id, direction); return [...c.lines.map(l => (l.w1 === l.w2 ? { type: 'uniform', w: l.w1, x1: l.x1, x2: l.x2 } : { type: 'trapezoidal', ...l })), ...c.points.map(p => ({ type: 'point', x: p.x, P: p.P * 1000, ...(p.N && { bearingLength: p.N, fastened: false }) }))] }
const spanSectionInputs = (form, library) => form.spans.map((_, i) => form.spanSections[i] ? library.find(r => r.name === form.spanSections[i])?.section : form.section)
const brace = (mode, form) => mode === 'POINTS' ? { positions: bracePositions(form) } : mode

export function toCheckInput(form, library = []) {
  const sections = spanSectionInputs(form, library).map(input => buildSection(input ?? form.section))
  const area = sections.every(s => s.status === 'COMPUTED') ? sections.map(s => grossProperties(s).A) : undefined
  const group = method => form.combinations.filter(c => c.method === method).map((c, i) => ({ id: `${i + 1}: ${combinationName(c)}`, factors: Object.fromEntries(form.cases.map(k => [k, Number(c[k]) || 0])) }))
  const lapped = form.scheme === 'CONTINUOUS_LAPPED'
  return {
    beam: {
      scheme: form.scheme,
      spans: form.spans.map(Number),
      overhangLeft: overhangLengths(form).left,
      overhangRight: overhangLengths(form).right,
      ...(lapped && { laps: form.laps.map((l, i) => ({ support: i + 1, left: l.left, right: l.right })) }),
      ...(form.selfWeight && area && { selfWeight: { area, unitWeight: UNIT_WEIGHT } }),
      loadCases: Object.fromEntries(form.cases.map(k => [k, { selfWeight: k === 'D' && form.selfWeight && !form.selfWeightAcross, loads: coreLoads(form, k, 'WEB') }])),
      combinations: { LRFD: group('LRFD'), ASD: group('ASD'), deflection: group('deflection') },
    },
    members: sections.map(section => ({ section })),
    material: resolveMaterial(form.material),
    ...(hasLoadAcross(form) && { weakAxis: { supports: form.weakSupports, loadCases: Object.fromEntries(form.cases.map(k => [k, { selfWeight: k === 'D' && form.selfWeight && form.selfWeightAcross, loads: coreLoads(form, k, 'ACROSS') }])) } }),
    bracing: { top: brace(form.topBrace, form), bottom: brace(form.bottomBrace, form), lapsBraced: form.lapsBraced, inflectionPointAsBrace: form.inflectionPointAsBrace, Cb: form.cbAuto ? 'AUTO' : 1 },
    supports: form.support.webBolted ? { webBolted: true } : { bearingLength: form.support.bearingLength, fastened: form.support.fastened },
    nestedZConfirmed: form.nestedZConfirmed,
    boxAsSingleWebs: form.boxAsSingleWebs,
    deflection: { limitRatio: form.deflectionLimit },
  }
}

export const calculate = (form, library) => checkBeam(toCheckInput(form, library))

// ---- lightest arrangement ----
export const OPTIMISE_STEP = 50
export const defaultSearch = () => ({ type: 'Z', families: [], grouping: 'ENDS', keepLaps: false, minLap: null, maxLapPercent: 15, sameSides: true })
/** Families of one type in the library: sections that differ in thickness only, so any two can be lapped. */
export function sectionFamilies(library, type) {
  const map = new Map()
  for (const r of library) {
    if (r.section.type !== type || buildSection(r.section).status !== 'COMPUTED') continue
    const { thickness, insideRadius, ...shape } = r.section
    const key = JSON.stringify([Object.entries(shape).sort(), insideRadius])
    if (!map.has(key)) map.set(key, { id: `${familyName(shape)}${type === 'BOX' ? `, R${insideRadius}` : `, ${shape.lipTop === shape.lipBottom ? shape.lipTop : `${shape.lipTop}/${shape.lipBottom}`} mm / ${shape.lipAngleDeg}°, R${insideRadius}`}`, sections: [] })
    map.get(key).sections.push({ id: r.name, section: r.section })
  }
  return [...map.values()]
}
const endsAndMiddle = n => (n < 3 ? [Array.from({ length: n }, (_, i) => i)] : [[0, n - 1], Array.from({ length: n - 2 }, (_, i) => i + 1)])
/** Plain-data arguments of the search, so they can be sent to a worker. */
export function searchArguments(form, library, method, options) {
  const n = form.spans.length
  const all = k => [Array.from({ length: k }, (_, i) => i)]
  const wanted = new Set(options.families)
  const pick = { ALL: all, ENDS: endsAndMiddle, EACH: undefined }[options.grouping]
  const plain = JSON.stringify(Object.entries(form.section).sort())
  const label = library.find(r => JSON.stringify(Object.entries(r.section).sort()) === plain)?.name ?? suggestedName(form.section)
  return {
    form: JSON.parse(JSON.stringify(form)),
    // The arrangement of the page goes along with its dimensions: its sections may be unsaved or outside the chosen shapes.
    entered: JSON.parse(JSON.stringify(spanSectionInputs(form, library).map((section, i) => ({ id: form.spanSections[i] || label, section: section ?? null })))),
    families: JSON.parse(JSON.stringify(sectionFamilies(library, options.type).filter(f => !wanted.size || wanted.has(f.id)))),
    method, sameSides: options.sameSides, minLap: options.minLap, maxLapPercent: options.maxLapPercent, keepLaps: options.keepLaps,
    ...(pick && { groups: pick(n), ...(n > 1 && { lapGroups: pick(n - 1) }) }),
  }
}
const up = v => Math.ceil(v / OPTIMISE_STEP - 1e-9) * OPTIMISE_STEP
/** The search itself, a generator; see cold-formed/optimise.mjs. */
export function searchLightest({ form, entered, families, method, groups, lapGroups, sameSides, minLap, maxLapPercent, keepLaps }) {
  // Each span takes its section from the search, so the entered one only has to be valid.
  const own = { ...form, section: families[0]?.sections[0]?.section ?? form.section, spanSections: form.spans.map(() => '') }
  return searchBeam(toCheckInput(own), {
    entered: { sections: entered.map(({ id, section }) => section && { id, section: buildSection(section) }), laps: form.laps },
    families: families.map(f => ({ ...f, sections: f.sections.map(s => ({ id: s.id, section: buildSection(s.section) })) })),
    method, groups, lapGroups, sameSides, unitWeight: UNIT_WEIGHT,
    ...(keepLaps && form.scheme === 'CONTINUOUS_LAPPED' && { fixedLaps: form.laps }),
    laps: { step: OPTIMISE_STEP, min: (span, depth) => (minLap > 0 ? minLap : up(1.5 * depth)), max: span => Math.floor(maxLapPercent / 100 * span / OPTIMISE_STEP + 1e-9) * OPTIMISE_STEP },
  })
}
/** What applyArrangement needs to bring back the arrangement the search started from. */
export const enteredState = form => JSON.parse(JSON.stringify({ section: form.section, spanSections: form.spanSections, laps: form.laps }))
/** Puts an arrangement found by the search into the form; the entered one comes back from `before`, as it may be in no library. */
export function applyArrangement(form, option, library, before = null) {
  if (option.source === 'ENTERED' && before) { Object.assign(form, enteredState(before)); return }
  form.spanSections = [...option.sections]
  const first = library.find(r => r.name === option.sections[0])
  if (first) form.section = { ...first.section }
  if (option.laps.length) form.laps = option.laps.map(({ left, right }) => ({ left, right }))
}

/**
 * Switches a load case on or off; switching off also clears its loads and factors. Combinations that nobody edited
 * follow the cases; edited ones only gain a zero factor, which the page points out.
 */
export function toggleCase(form, id) {
  const preset = isPreset(form)
  if (form.cases.includes(id)) {
    form.cases = form.cases.filter(k => k !== id)
    form.loadItems = form.loadItems.filter(l => l.case !== id)
    for (const c of form.combinations) delete c[id]
  } else {
    form.cases = CASES.filter(k => k === id || form.cases.includes(k))
    for (const c of form.combinations) c[id] = 0
  }
  if (preset) form.combinations = asceCombinations(form.cases, form.combinationCode)
}

/** Keep spans and laps consistent when the scheme or span count changes. */
export function resizeSpans(form, count) {
  const n = form.scheme === 'SIMPLE' ? 1 : Math.max(2, Math.min(15, Math.round(count) || 2))
  form.spans = Array.from({ length: n }, (_, i) => form.spans[i] ?? form.spans.at(-1))
  form.laps = Array.from({ length: n - 1 }, (_, i) => form.laps[i] ?? { left: 600, right: 600 })
  form.spanSections = form.spans.map((_, i) => form.spanSections[i] ?? '')
  form.braces = form.spans.map((_, i) => form.braces[i] ?? { ...form.braces.at(-1) })
}

// ---- section library, kept per account in this browser ----
export const libraryKey = user => `geekcalculus-cfs-sections:${user?.id ?? 'local'}`
export function readLibrary(storage, user) {
  try {
    const rows = JSON.parse(storage.getItem(libraryKey(user)) ?? '[]')
    return Array.isArray(rows) ? rows.filter(r => typeof r?.name === 'string' && r.section) : []
  } catch { return [] }
}
export function writeLibrary(storage, user, rows) { storage.setItem(libraryKey(user), JSON.stringify(rows)) }
/** The radius is part of the name when it is not the usual 2 mm, so variants do not overwrite each other. */
export const suggestedName = s => (s.type === 'BOX' ? `BOX${s.depth}x${s.width}x${s.thickness}` : `${familyName(s)}x${s.lipTop}x${s.thickness}`) + (s.insideRadius === 2 ? '' : `-R${s.insideRadius}`)
/** Adds or replaces by name. Returns the new list, or null when the section is not valid. */
export function saveSection(rows, name, section) {
  const label = String(name ?? '').trim()
  if (!label || buildSection(section).status !== 'COMPUTED') return null
  return [...rows.filter(r => r.name !== label), { name: label, section: { ...section } }].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}
export { buildSection, grossProperties }
