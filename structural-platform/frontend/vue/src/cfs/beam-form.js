/** Form model of the CFS beam page: converts user units (mm, kN, kN/m, MPa) to the cold-formed core. */
import { buildSection, grossProperties } from '../../../../cold-formed/geometry.mjs'
import { MATERIAL_PRESETS, designMaterial } from '../../../../cold-formed/strength.mjs'
import { checkBeam, selectLightest } from '../../../../cold-formed/beam-check.mjs'

export const UNIT_WEIGHT = 7.7e-5 // N/mm3, 7850 kg/m3
export const CASES = ['D', 'L', 'Lr', 'S', 'W', 'E']

export const defaultSection = type => type === 'BOX'
  ? { type, depth: 150, width: 75, thickness: 2, insideRadius: 3 }
  : { type, depth: 200, flangeTop: 65, flangeBottom: 65, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 3, lipAngleDeg: 90 }

export const defaultForm = () => ({
  section: defaultSection('Z'),
  material: { grade: 'G350', ...pick(MATERIAL_PRESETS.G350), ductilityTests: false },
  scheme: 'CONTINUOUS_LAPPED',
  spans: [6000, 6000, 6000],
  laps: [{ left: 600, right: 600 }, { left: 600, right: 600 }],
  // Library section name per span; '' is the section being edited.
  spanSections: ['', '', ''],
  // Out-of-plane brace points per span: a count spaced evenly, or positions in mm from the left support of the span.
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
  loads: { D: 0.3, L: 0.6, W: -1 },
  // Loads across the web, {case, w} in kN/m over the full length, or with x1 and x2 in mm. Positive to the right in the
  // section sketch. They bend the beam about its weak axis between the lateral supports.
  weakAxisLoads: [],
  weakSupports: 'BRACES',
  // Added to the full-length loads; x1 and x2 in mm from the left end of the beam.
  segmentLoads: [],
  // Starting set only; the project's loading code decides. W is strength-level wind.
  combinations: [
    { method: 'LRFD', D: 1.4, L: 0, W: 0 }, { method: 'LRFD', D: 1.2, L: 1.6, W: 0 }, { method: 'LRFD', D: 1.2, L: 0.5, W: 1 }, { method: 'LRFD', D: 0.9, L: 0, W: 1 },
    { method: 'ASD', D: 1, L: 1, W: 0 }, { method: 'ASD', D: 1, L: 0.75, W: 0.45 }, { method: 'ASD', D: 0.6, L: 0, W: 0.6 },
    { method: 'deflection', D: 1, L: 1, W: 0 }, { method: 'deflection', D: 1, L: 0, W: 0.42 },
  ],
  deflectionLimit: 150,
})

function pick({ Fy, Fu }) { return { Fy, Fu } }
export const gradeValues = grade => pick(MATERIAL_PRESETS[grade])
export const combinationName = c => CASES.filter(k => Number(c[k])).map(k => `${c[k]}${k}`).join(' + ').replaceAll('+ -', '− ') || '0'

/** The ductility route for the entered Fy and Fu; full strength below Fu/Fy = 1.08 needs declared tests. */
export function resolveMaterial({ Fy, Fu, ductilityTests }) {
  const short = Fu / Fy < 1.08 - 1e-9
  return designMaterial({ Fy, Fu, ductilityPath: short ? (ductilityTests ? 'A3.2.1' : 'A3.1.2') : 'A3.1.1' })
}

/** What a "pass" does not cover, shown with the result and in the report: ids for the page and report texts. */
export const uncheckedItems = result => ['torsion', ...(result?.weakAnalysis ? ['lateralDeflection'] : []), 'connections']
export const uncheckedText = (id, vi) => ({
  torsion: vi ? 'Xoắn do tải không đi qua tâm cắt.' : 'Torsion from loads away from the shear centre.',
  lateralDeflection: vi ? 'Độ võng theo phương ngang bản bụng.' : 'Deflection across the web.',
  connections: vi ? 'Lực dọc, lỗ khoét, bu lông đoạn nối, liên kết tại gối và hệ giằng.' : 'Axial force, holes, lap bolts, support connections and the bracing itself.',
})[id]
export const MAX_BRACES = 12
/** "2000, 4000; 5000" to numbers; an unreadable entry becomes NaN. */
export const parsePositions = text => String(text ?? '').split(/[\s,;]+/).filter(Boolean).map(Number)
export const evenPositions = (count, span) => Array.from({ length: Math.max(0, Math.min(MAX_BRACES, Math.floor(count) || 0)) }, (_, i) => Math.round((i + 1) * span / (count + 1) * 100) / 100)
export const spanBraces = (row, span) => { const own = parsePositions(row.positions); return own.length ? own : evenPositions(row.count, span) }
/** Brace points of the whole beam in mm from its left end. */
export const bracePositions = form => { let x = 0; return form.spans.flatMap((span, i) => { const at = spanBraces(form.braces[i], span).map(v => x + v); x += Number(span); return at }) }
/** First input problem that the core cannot describe in the user's terms: {code, span or row}, or null. */
export function formProblem(form, library = []) {
  // An emptied field is not a zero load: it would drop the load without a trace.
  const empty = form.cases.find(k => !Number.isFinite(form.loads[k]))
  if (empty) return { code: 'load', row: form.cases.indexOf(empty), case: empty }
  const factors = form.combinations.findIndex(c => form.cases.some(k => !Number.isFinite(c[k])))
  if (factors >= 0) return { code: 'factor', row: factors }
  const total = form.spans.reduce((a, b) => a + Number(b), 0)
  if ([form.topBrace, form.bottomBrace].includes('POINTS')) {
    const bad = form.spans.findIndex((span, i) => { const n = form.braces[i].count; const own = parsePositions(form.braces[i].positions); return own.length ? !own.every(v => v > 0 && v < span) : !(Number.isInteger(n) && n >= 0 && n <= MAX_BRACES) })
    if (bad >= 0) return { code: 'braces', span: bad }
  }
  const sections = spanSectionInputs(form, library)
  const missing = sections.findIndex(s => !s)
  if (missing >= 0) return { code: 'section', span: missing }
  if (form.scheme === 'CONTINUOUS_LAPPED') { const i = sections.findIndex((s, k) => k && (s.type !== sections[k - 1].type || s.depth !== sections[k - 1].depth)); if (i > 0) return { code: 'lapSections', span: i } }
  const row = form.segmentLoads.findIndex(l => !(Number.isFinite(l.w) && l.x1 >= 0 && l.x2 > l.x1 && l.x2 <= total))
  if (row >= 0) return { code: 'segment', row }
  const weak = form.weakAxisLoads.findIndex(l => !(Number.isFinite(l.w) && (l.x1 === undefined || (l.x1 >= 0 && l.x2 > l.x1 && l.x2 <= total))))
  return weak >= 0 ? { code: 'weakLoad', row: weak } : null
}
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
      ...(lapped && { laps: form.laps.map((l, i) => ({ support: i + 1, left: l.left, right: l.right })) }),
      ...(form.selfWeight && area && { selfWeight: { area, unitWeight: UNIT_WEIGHT } }),
      // kN/m equals N/mm.
      loadCases: Object.fromEntries(form.cases.map(k => [k, { selfWeight: k === 'D' && form.selfWeight && !form.selfWeightAcross, loads: [...(Number(form.loads[k]) ? [{ type: 'uniform', w: Number(form.loads[k]) }] : []), ...form.segmentLoads.filter(l => l.case === k).map(({ w, x1, x2 }) => ({ type: 'uniform', w, x1, x2 }))] }])),
      combinations: { LRFD: group('LRFD'), ASD: group('ASD'), deflection: group('deflection') },
    },
    members: sections.map(section => ({ section })),
    material: resolveMaterial(form.material),
    ...((form.weakAxisLoads.some(l => l.w) || (form.selfWeight && form.selfWeightAcross)) && { weakAxis: { supports: form.weakSupports, loadCases: Object.fromEntries(form.cases.map(k => [k, { selfWeight: k === 'D' && form.selfWeight && form.selfWeightAcross, loads: form.weakAxisLoads.filter(l => l.case === k && l.w).map(({ w, x1, x2 }) => ({ type: 'uniform', w, ...(x1 !== undefined && { x1, x2 }) })) }])) } }),
    bracing: { top: brace(form.topBrace, form), bottom: brace(form.bottomBrace, form), lapsBraced: form.lapsBraced, inflectionPointAsBrace: form.inflectionPointAsBrace, Cb: form.cbAuto ? 'AUTO' : 1 },
    supports: form.support.webBolted ? { webBolted: true } : { bearingLength: form.support.bearingLength, fastened: form.support.fastened },
    nestedZConfirmed: form.nestedZConfirmed,
    boxAsSingleWebs: form.boxAsSingleWebs,
    deflection: { limitRatio: form.deflectionLimit },
  }
}

export const calculate = (form, library) => checkBeam(toCheckInput(form, library))
/** One library section for the whole beam. */
export const findLightest = (form, library, method, lapRatios = [0.05, 0.075, 0.1, 0.125, 0.15, 0.2]) =>
  selectLightest(toCheckInput(form), { candidates: library.map(r => ({ id: r.name, section: buildSection(r.section) })), lapRatios, method, unitWeight: UNIT_WEIGHT })

/** Switches a load case on or off; switching off also clears its loads and factors. */
export function toggleCase(form, id) {
  if (form.cases.includes(id)) {
    form.cases = form.cases.filter(k => k !== id)
    delete form.loads[id]
    form.segmentLoads = form.segmentLoads.filter(l => l.case !== id)
    form.weakAxisLoads = form.weakAxisLoads.filter(l => l.case !== id)
    for (const c of form.combinations) delete c[id]
  } else {
    form.cases = CASES.filter(k => k === id || form.cases.includes(k))
    form.loads[id] = 0
    for (const c of form.combinations) c[id] = 0
  }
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
export const suggestedName = s => s.type === 'BOX' ? `BOX${s.depth}x${s.width}x${s.thickness}` : `${s.type}${s.depth}x${s.flangeTop}x${s.lipTop}x${s.thickness}`
/** Adds or replaces by name. Returns the new list, or null when the section is not valid. */
export function saveSection(rows, name, section) {
  const label = String(name ?? '').trim()
  if (!label || buildSection(section).status !== 'COMPUTED') return null
  return [...rows.filter(r => r.name !== label), { name: label, section: { ...section } }].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}
export { buildSection, grossProperties }
