/**
 * Gravity loads of a steel item, each case worked out on its own: D, RDL, MEDL, COL, COL-S, MELL, LR (names given by the user).
 * Lines of one zone add up; zones are separate. kN/m², thickness in mm, unit weight in kN/m³.
 */
import { slopeOf } from './fields.mjs'

/**
 * `type`: ASCE 7 load symbol; `sap`: SAP2000 load pattern type; `key`: prefix of the fields. RDL and COL-S were called
 * D and COL-1 before, so their fields keep the prefixes D and COL1 and stored items need no conversion. D is the self-weight.
 */
export const LOAD_CASES = Object.freeze([
  { code: 'D', key: null, type: 'D', sap: 'DEAD' }, { code: 'RDL', key: 'D', type: 'D', sap: 'SUPER DEAD' }, { code: 'MEDL', key: 'MEDL', type: 'D', sap: 'SUPER DEAD' }, { code: 'COL', key: 'COL', type: 'D', sap: 'SUPER DEAD' },
  { code: 'COL-S', key: 'COL1', type: 'D', sap: 'SUPER DEAD' }, { code: 'MELL', key: 'MELL', type: 'L', sap: 'LIVE' }, { code: 'LR', key: 'LR', type: 'Lr', sap: 'ROOF LIVE' },
])
const positive = v => Number.isFinite(v) && v > 0
const line = l => (l.by === 't' ? (Number.isFinite(l.t) && Number.isFinite(l.gamma) ? l.t / 1000 * l.gamma : null) : Number.isFinite(l.q) ? l.q : null)

/** ASCE 7-10 Eq. 4.8-1, SI: ordinary flat, pitched and curved roofs. At in m², slope in percent. */
export function roofLive(At, percent) {
  const Lo = 0.96; const R1 = At <= 18.58 ? 1 : At < 55.74 ? 1.2 - 0.011 * At : 0.6
  const F = 0.12 * percent; const R2 = F <= 4 ? 1 : F < 12 ? 1.2 - 0.05 * F : 0.6; const raw = Lo * R1 * R2
  return { Lo, At, percent, F, R1, R2, raw, q: Math.min(0.96, Math.max(0.58, raw)) }
}

/** One case: { code, type, sap, status: 'EMPTY' | 'INPUT_REQUIRED' | 'COMPUTED', lines, zones: [{ name, q, w }], width, asce }. */
export function loadCase(definition, data) {
  const { code, key, type, sap } = definition; const width = positive(data[`${key}_b`]) ? data[`${key}_b`] : null
  const base = { code, type, sap, width, selfWeight: code === 'D' && data.D_self === true, lines: [], zones: [], asce: null }
  if (code === 'D') return { ...base, status: base.selfWeight ? 'COMPUTED' : 'EMPTY' }
  const zone = (name, q) => ({ name, q, w: width ? q * width : null })
  if (code === 'LR') {
    if (!data.LR_by) return { ...base, status: 'EMPTY' }
    if (data.LR_by === 'value') return Number.isFinite(data.LR_q) ? { ...base, status: 'COMPUTED', zones: [zone('', data.LR_q)] } : { ...base, status: 'INPUT_REQUIRED', missing: ['LR_q'] }
    // F of a dome or an arch comes from its rise, not from a slope; the value is then entered.
    if (['dome', 'arched'].includes(data.roof)) return { ...base, status: 'INPUT_REQUIRED', missing: ['roof'] }
    const slope = slopeOf(data); const missing = [...(positive(data.LR_At) ? [] : ['LR_At']), ...(slope ? [] : ['slope'])]
    if (missing.length) return { ...base, status: 'INPUT_REQUIRED', missing }
    const asce = roofLive(data.LR_At, slope.percent); return { ...base, status: 'COMPUTED', asce, zones: [zone('', asce.q)] }
  }
  const lines = (data[`${key}_lines`] ?? []).map(l => ({ ...l, value: line(l) }))
  if (!lines.length) return { ...base, status: 'EMPTY' }
  if (lines.some(l => l.value === null)) return { ...base, lines, status: 'INPUT_REQUIRED', missing: ['lines'] }
  const totals = new Map(); for (const l of lines) { const name = (l.zone ?? '').trim(); totals.set(name, (totals.get(name) ?? 0) + l.value) }
  return { ...base, lines, status: 'COMPUTED', zones: [...totals].map(([name, q]) => zone(name, q)) }
}
export const loadCases = data => LOAD_CASES.map(c => loadCase(c, data))
/** SAP2000 name of a zone: hanging loads of several zones are patterns of their own, COL-1, COL-2 and so on. */
export const patternCode = (result, i) => (result.code === 'COL' && result.zones.length > 1 ? `COL-${i + 1}` : result.code)
/** Load patterns an item asks for: [{ code, type, sap, selfWeight, status, zones: [{ name, q, w }] }]. Empty cases are left out. */
export const loadPatterns = data => loadCases(data).filter(r => r.status !== 'EMPTY').flatMap(r => {
  const one = (code, zones) => ({ code, type: r.type, sap: r.sap, selfWeight: r.selfWeight ? 1 : 0, status: r.status, zones })
  return r.code === 'COL' && r.zones.length > 1 ? r.zones.map((z, i) => one(patternCode(r, i), [z])) : [one(r.code, r.zones)]
})
