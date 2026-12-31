/** Results at one place of the beam and the most critical places, for the internal force diagram. */
import { checkBeam } from '../../../../cold-formed/beam-check.mjs'
import { toCheckInput } from './beam-form.js'

/** Check with the largest ratio of every combination: {combination id: check}. */
export function worstByCombination(group) {
  const out = {}
  for (const c of group?.checks ?? []) if (c.status === 'COMPUTED' && !(out[c.combination]?.ratio >= c.ratio)) out[c.combination] = c
  return out
}

const ORDER = ['flexure', 'shear', 'bendingShear', 'webCrippling', 'bendingCrippling', 'flexureY', 'shearY', 'bendingShearY', 'biaxial']
/**
 * Design at x mm from the left end of the beam for combination `index` of a method, or for all of them when index is -1: {x, support, lapped, forces: [{side, M, V}]
 * in N·mm and N, checks: worst of each kind at x}. The place is made an output station of
 * the same calculation, so nothing is interpolated. With all combinations, envelope holds the extremes of M and V. x moves to a support that is less than 1 mm away.
 */
export function designAt({ form, library = [], method, index, x }) {
  const input = toCheckInput(form, library)
  const all = index === -1
  const wanted = all ? input.beam.combinations[method] : input.beam.combinations[method].slice(index, index + 1)
  if (!wanted.length) return null
  const supports = [input.beam.overhangLeft]
  for (const L of input.beam.spans) supports.push(supports.at(-1) + L)
  const end = supports.at(-1) + input.beam.overhangRight
  const near = [...supports, end].find(s => Math.abs(s - x) < 1)
  const at = near ?? Math.min(end, Math.max(0, Math.round(x)))
  const beam = { ...input.beam, combinations: { LRFD: [], ASD: [], deflection: [], [method]: wanted }, extraStations: [at] }
  const result = checkBeam({ ...input, beam })
  if (result.status !== 'COMPUTED' || result[method].status !== 'COMPUTED') return null
  const here = result[method].checks.filter(c => Math.abs(c.x - at) < 0.01)
  const kinds = {}
  for (const c of here) if (c.status === 'COMPUTED' && !(kinds[c.check]?.ratio >= c.ratio)) kinds[c.check] = c
  const open = here.filter(c => !['COMPUTED', 'NOT_REQUIRED', 'NOTE'].includes(c.status))
  const stations = result.analysis[method].combinations.map(c => ({ id: c.id, ...c.stations.find(s => Math.abs(s.x - at) < 0.01) }))
  const station = stations[0]
  const sides = ['left', 'right'].filter(k => station[k].members.length)
  const forces = sides.map(side => ({ side, M: station[side].M, V: station[side].V }))
  const jump = forces.length > 1 && (Math.abs(forces[0].M - forces[1].M) > 1 || Math.abs(forces[0].V - forces[1].V) > 1e-3)
  // Largest and smallest value over the combinations and both sides, with the combination that gives it.
  const range = key => {
    const values = stations.flatMap(s => sides.map(side => ({ value: s[side][key], combination: s.id })))
    return { max: values.reduce((a, v) => (v.value > a.value ? v : a)), min: values.reduce((a, v) => (v.value < a.value ? v : a)) }
  }
  const support = supports.findIndex(s => Math.abs(s - at) < 0.01)
  return {
    x: at, combination: all ? null : wanted[0].id, support: support < 0 ? null : support, lapped: sides.some(k => station[k].members.length > 1), forces: jump ? forces : forces.slice(0, 1), envelope: all ? { M: range('M'), V: range('V') } : null,
    checks: ORDER.filter(k => kinds[k]).map(k => kinds[k]), notComputed: [...new Map(open.map(c => [`${c.check}|${c.reason}`, c])).values()],
  }
}
