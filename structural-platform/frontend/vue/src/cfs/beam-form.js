/** Form model of the CFS beam page: converts user units (mm, kN, kN/m, MPa) to the cold-formed core. */
import { buildSection, grossProperties } from '../../../../cold-formed/geometry.mjs'
import { MATERIAL_PRESETS, designMaterial } from '../../../../cold-formed/strength.mjs'
import { checkBeam, selectLightest } from '../../../../cold-formed/beam-check.mjs'

export const UNIT_WEIGHT = 7.7e-5 // N/mm3, 7850 kg/m3
export const CASES = ['D', 'L', 'W']

export const defaultSection = type => type === 'BOX'
  ? { type, depth: 150, width: 75, thickness: 2, insideRadius: 3 }
  : { type, depth: 200, flangeTop: 65, flangeBottom: 65, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 3, lipAngleDeg: 90 }

export const defaultForm = () => ({
  section: defaultSection('Z'),
  material: { grade: 'G350', ...pick(MATERIAL_PRESETS.G350), ductilityTests: false },
  scheme: 'CONTINUOUS_LAPPED',
  spans: [6000, 6000, 6000],
  laps: [{ left: 600, right: 600 }, { left: 600, right: 600 }],
  topBrace: { mode: 'CONTINUOUS', spacing: 1500, positions: '' },
  bottomBrace: { mode: 'SPACING', spacing: 2000, positions: '' },
  lapsBraced: true,
  inflectionPointAsBrace: false,
  cbAuto: false,
  support: { webBolted: false, bearingLength: 100, fastened: true },
  nestedZConfirmed: false,
  boxAsSingleWebs: false,
  selfWeight: true,
  loads: { D: 0.3, L: 0.6, W: -1 },
  // Starting set only; the project's loading code decides. L is roof live load, W is strength-level wind.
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

/** "2230, 4460; 6690" to numbers in mm from the left end; an unreadable entry becomes NaN, which the check rejects. */
export const parsePositions = text => String(text ?? '').split(/[\s,;]+/).filter(Boolean).map(Number)
export const positionsValid = (b, length) => b.mode !== 'POSITIONS' || parsePositions(b.positions).every(x => x >= 0 && x <= length)
const brace = b => b.mode === 'SPACING' ? b.spacing : b.mode === 'POSITIONS' ? { positions: parsePositions(b.positions) } : b.mode

export function toCheckInput(form) {
  const section = buildSection(form.section)
  const area = section.status === 'COMPUTED' ? grossProperties(section).A : undefined
  const group = method => form.combinations.filter(c => c.method === method).map((c, i) => ({ id: `${i + 1}: ${combinationName(c)}`, factors: Object.fromEntries(CASES.map(k => [k, Number(c[k]) || 0])) }))
  const lapped = form.scheme === 'CONTINUOUS_LAPPED'
  return {
    beam: {
      scheme: form.scheme,
      spans: form.spans.map(Number),
      ...(lapped && { laps: form.laps.map((l, i) => ({ support: i + 1, left: l.left, right: l.right })) }),
      ...(form.selfWeight && area && { selfWeight: { area, unitWeight: UNIT_WEIGHT } }),
      // kN/m equals N/mm.
      loadCases: Object.fromEntries(CASES.map(k => [k, { selfWeight: k === 'D' && form.selfWeight, loads: Number(form.loads[k]) ? [{ type: 'uniform', w: Number(form.loads[k]) }] : [] }])),
      combinations: { LRFD: group('LRFD'), ASD: group('ASD'), deflection: group('deflection') },
    },
    members: { section },
    material: resolveMaterial(form.material),
    bracing: { top: brace(form.topBrace), bottom: brace(form.bottomBrace), lapsBraced: form.lapsBraced, inflectionPointAsBrace: form.inflectionPointAsBrace, Cb: form.cbAuto ? 'AUTO' : 1 },
    supports: form.support.webBolted ? { webBolted: true } : { bearingLength: form.support.bearingLength, fastened: form.support.fastened },
    nestedZConfirmed: form.nestedZConfirmed,
    boxAsSingleWebs: form.boxAsSingleWebs,
    deflection: { limitRatio: form.deflectionLimit },
  }
}

export const calculate = form => checkBeam(toCheckInput(form))
export const findLightest = (form, library, method, lapRatios = [0.05, 0.075, 0.1, 0.125, 0.15, 0.2]) =>
  selectLightest(toCheckInput(form), { candidates: library.map(r => ({ id: r.name, section: buildSection(r.section) })), lapRatios, method, unitWeight: UNIT_WEIGHT })

/** Keep spans and laps consistent when the scheme or span count changes. */
export function resizeSpans(form, count) {
  const n = form.scheme === 'SIMPLE' ? 1 : Math.max(2, Math.min(10, Math.round(count) || 2))
  form.spans = Array.from({ length: n }, (_, i) => form.spans[i] ?? form.spans.at(-1))
  form.laps = Array.from({ length: n - 1 }, (_, i) => form.laps[i] ?? { left: 600, right: 600 })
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
