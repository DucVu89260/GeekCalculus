/**
 * Automatic sizing: changes the connection parts (never the members, grades or forces) until every
 * check and every detailing rule passes, then takes back what is not needed.
 */
import { compute, fieldsOf, read, write } from './base.mjs'
import { DIAMETERS } from '../engine/bolts.mjs'

const MEMBERS = new Set(['beam', 'column', 'support', 'brace', 'chord', 'branch', 'conc', 'purlin'])
const THICKNESS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 32, 36, 40, 45, 50, 60, 70, 80]
const WELD = [5, 6, 8, 10, 12, 14, 16]
const ROWS = Array.from({ length: 30 }, (_, i) => i + 1)
const number = v => typeof v === 'number' && Number.isFinite(v)

/** Fields that may change, with the values allowed for each. */
export function sizable(calculator) {
  return fieldsOf(calculator).flatMap(f => {
    const parts = f.key.split('.'); const last = parts.at(-1); const member = parts.length > 1 && MEMBERS.has(parts[0])
    if (member || f.kind === 'check') return []
    if (last === 'rows') return [{ ...f, steps: ROWS.filter(v => v >= (f.min ?? 1) && v <= (f.max ?? 12)) }]
    if (last === 'd' && parts.at(-2) === 'bolt') return [{ ...f, steps: DIAMETERS }]
    if (last === 't' && f.kind === 'num' && f.rule === 'pos') return [{ ...f, steps: THICKNESS }]
    if (last === 'w' && f.kind === 'num') return [{ ...f, steps: WELD }]
    return []
  })
}
/** Sum of the overstress of all checks and detailing rules; 0 when everything passes, null when the input is invalid. */
function shortfall(calculator, form) {
  const r = compute(calculator, form)
  if (r.status !== 'COMPUTED') return null
  let sum = 0
  for (const k of r.checks) if (k.ratio !== null && k.status === 'FAIL') sum += Math.min(k.ratio - 1, 1e3) + 1e-6
  for (const d of r.detail) if (d.status === 'FAIL') sum += Math.min(Math.abs(d.value - d.limit) / Math.max(Math.abs(d.limit), 1e-9), 10) + 1e-6
  return sum
}
/** Changes one field by one step; a new number of rows also changes the length of the plate or angle that holds them. */
function moved(calculator, form, field, direction) {
  const now = read(form, field.key); const next = direction > 0 ? field.steps.find(v => v > now) : field.steps.findLast(v => v < now)
  if (!number(now) || next === undefined) return null
  const out = structuredClone(form); write(out, field.key, next)
  if (field.key.endsWith('rows')) {
    const prefix = field.key.slice(0, -4); const pitch = read(form, `${prefix}pitch`)
    for (const key of ['L', 'plate.L', 'angle.L', 'tee.L'].map(k => prefix + k)) { const L = read(form, key); if (number(L) && number(pitch)) write(out, key, L + (next - now) * pitch) }
  }
  return out
}
export function autosize(calculator, form, { limit = 80 } = {}) {
  const usable = () => sizable(calculator).filter(f => !f.show || f.show(best))
  let best = structuredClone(form); let score = shortfall(calculator, best)
  if (score === null) return { status: 'INPUT_REQUIRED' }
  for (let n = 0; score > 0 && n < limit; n++) {
    let found = null
    for (const field of usable()) for (const direction of [1, -1]) {
      const trial = moved(calculator, best, field, direction); const s = trial && shortfall(calculator, trial)
      if (s !== null && s < (found?.score ?? score) - 1e-9) found = { score: s, form: trial }
    }
    if (!found) break
    best = found.form; score = found.score
  }
  if (score === 0) for (let changed = true; changed;) {
    changed = false
    for (const field of usable()) { const trial = moved(calculator, best, field, -1); if (trial && shortfall(calculator, trial) === 0) { best = trial; changed = true } }
  }
  const changes = fieldsOf(calculator).filter(f => read(form, f.key) !== read(best, f.key)).map(f => ({ key: f.key, label: f.label, from: read(form, f.key), to: read(best, f.key) }))
  return { status: score === 0 ? 'FOUND' : 'NOT_FOUND', form: best, changes }
}
