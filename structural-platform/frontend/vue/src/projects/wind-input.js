/** Wind input that an item gives to a calculator of standards/wind, and the calculators that fit its building. */
import { slopeOf } from '../../../../standards/project/fields.mjs'
import { fieldsOf, visible } from '../../../../standards/wind/core.mjs'
import { EXPOSURE_OF } from '../../../../standards/wind/vietnam-basis.mjs'
import { shared, windForm } from './summary.js'

export const SLOTS = { mwfrs: ['Gió lên khung chính (MWFRS)', 'Main frame (MWFRS)'], 'cladding-roof': ['Gió lên bao che mái', 'Roof cladding'], 'cladding-wall': ['Gió lên bao che tường', 'Wall cladding'] }
/** Slots of an item: the wall only when it has one. */
export const slotsOf = data => Object.keys(SLOTS).filter(k => k !== 'cladding-wall' || data.hasWalls)

const FREE = { 'free-mono': 'mono', 'free-pitched': 'pitched', 'free-trough': 'trough' }
const LOW = 18.3
const round = v => Number(v.toFixed(4))

/** Mean roof height of ASCE 7-10 26.2: the eave height for θ ≤ 10°, else the middle of eave and ridge. Null where the roof has no single ridge. */
export function meanHeight(data) {
  const slope = slopeOf(data); if (!Number.isFinite(data.he) || !slope) return null
  if (slope.theta <= 10) return data.he
  if (slope.ridge !== null) return round((data.he + slope.ridge) / 2)
  return data.roof in FREE && data.W > 0 ? round(data.he + slope.percent / 100 * data.W / (data.roof === 'free-mono' ? 2 : 4)) : null
}

/** Calculators for one slot, the recommended one first. */
export function calculatorsFor(data, slot) {
  const h = meanHeight(data) ?? data.he ?? 0; const roof = data.roof; const main = slot === 'mwfrs'
  if (roof in FREE) return main ? ['free-roof'] : ['cladding-open']
  if (main) {
    if (roof === 'dome') return ['domed-roof']
    if (roof === 'arched') return ['arched-roof']
    const low = ['gable', 'hip', 'flat'].includes(roof) && h <= LOW ? ['low-rise-envelope'] : []
    return [...low, 'directional-building', ...(low.length ? ['low-rise-simplified'] : []), 'directional-simplified']
  }
  return h > LOW ? ['cladding-high-rise', 'cladding-simplified'] : ['cladding-low-rise', 'cladding-low-rise-simplified', 'cladding-simplified']
}

/**
 * { form, vietnam, missing }: the values of the calculator's own fields that the item settles, the QCVN 02:2022 step, and the
 * names of the values the calculator needs but the item does not have. Width and length change names: D of the wind
 * calculators is normal to the ridge, which is the width W of the item.
 */
export function windInput(calculator, project, item) {
  const s = shared(project, item); const form = {}; const missing = []
  const fields = fieldsOf(calculator); const field = key => fields.find(f => f.key === key)
  const give = (key, value, name = key) => {
    const f = field(key); if (!f) return
    const ok = f.kind === 'num' ? Number.isFinite(value) : f.kind === 'check' ? typeof value === 'boolean' : f.options.some(o => o[0] === value)
    if (ok) form[key] = value; else if (name) missing.push(name)
  }
  give('V', s.V); give('exposure', s.exposure)
  give('topography', project.topography)
  for (const key of ['Kzt', 'hillH', 'hillL', 'hillX', 'hillSide']) if (project[key] !== undefined) give(key, project[key], null)

  const building = field('he') || field('roof') || ['cladding-high-rise', 'domed-roof'].includes(calculator.id)
  if (building) {
    const module = ['multispan', 'sawtooth'].includes(item.roof) && calculator.id === 'cladding-low-rise' ? item.spans ?? NaN : 1
    give('roof', FREE[item.roof] ?? item.roof)
    if (calculator.id === 'arched-roof') give('S', item.W, 'W')
    give('D', item.W / module, 'W'); give('W', item.D, 'D')
    const slope = slopeOf(item); const by = item.roof === 'flat' ? null : item.slopeBy
    if (field('slopeBy')) {
      if (by) { give('slopeBy', by, 'slope'); give(by === 'ridge' ? 'hr' : by === 'angle' ? 'theta' : 'percent', item[by === 'ridge' ? 'hr' : by === 'angle' ? 'theta' : 'percent'], 'slope') } else if (item.roof !== 'flat') missing.push('slope')
    } else if (field('theta')) give('theta', slope ? round(slope.theta) : NaN, 'slope')
    give('he', item.he); give('h', meanHeight(item) ?? NaN, 'he')
    if (typeof item.hasParapet === 'boolean') { give('hasParapet', item.hasParapet, null); if (item.hasParapet) give('hp', item.hp) }
    if (item.overhang !== undefined) give('overhang', item.overhang > 0, null)
  }
  if (field('enclosure')) { give('enclosure', item.enclosure); if (item.enclosure === 'partial') for (const key of ['Ao', 'Ag', 'Aoi', 'Agi']) give(key, item[key]) }

  const vietnam = { ...windForm(project), ...(s.risk ? { risk: s.risk } : {}) }
  const terrain = Object.keys(EXPOSURE_OF).find(k => EXPOSURE_OF[k] === s.exposure); if (terrain) vietnam.terrain = terrain
  const all = { ...Object.fromEntries(fields.map(f => [f.key, f.value])), ...form }
  return { form, vietnam, missing: [...new Set(missing)].filter(k => !['hr', 'hp'].includes(k) || visible(field(k), all)) }
}

/** Values of the saved form that the item also gives, and those that differ from what it gives now. */
export const basisOf = (given, form) => Object.fromEntries(Object.keys(given).map(k => [k, form[k] ?? null]))
export const differences = (basis, given) => [...new Set([...Object.keys(basis ?? {}), ...Object.keys(given)])].filter(k => (basis?.[k] ?? null) !== (given[k] ?? null)).map(key => ({ key, saved: basis?.[key] ?? null, now: given[key] ?? null }))
