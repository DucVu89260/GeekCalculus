/** Every connection calculator: each option of each selection, both methods, all editions. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { CALCULATORS } from '../modules/index.mjs'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
function inspect(calculator, form, name) {
  const r = compute(calculator, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english)
  const f = calculator.figure(toInput(calculator, form), r, false)
  assert.ok(f.shapes.length > 3 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); f.shapes.forEach(s => english(s[2]))
  return r
}
for (const calculator of Object.values(CALCULATORS)) test(calculator.id, () => {
  english(calculator.title); english(calculator.scope); english(calculator.basis)
  for (const method of ['LRFD', 'ASD']) {
    const base = defaults(calculator); base.method = method
    const r = inspect(calculator, base, method)
    if (method === 'LRFD') assert.equal(r.verdict, 'PASS', `defaults: ${[...r.checks, ...r.detail].filter(k => k.status !== 'PASS').map(k => `${k.id} ${k.ratio}`)}`)
    for (const edition of EDITIONS) inspect(calculator, { ...base, edition }, edition)
    for (const f of fieldsOf(calculator)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(calculator, form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const form = structuredClone(base); write(form, f.key, !f.value); inspect(calculator, form, `${method} ${f.key}=${!f.value}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`) }
    }
    for (const [k, , unit] of calculator.loads) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; if (form.cases.some(c => calculator.loads.some(([q]) => c[q] !== 0))) inspect(calculator, form, `${method} ${k}=${v} ${unit}`) }
  }
  // Twice the load never lowers a utilisation. Exception: the seismic panel zone, where the gravity shear raises the column shear that relieves it.
  const one = compute(calculator, defaults(calculator)); const form = defaults(calculator); for (const c of form.cases) for (const [k] of calculator.loads) c[k] *= 2
  const two = compute(calculator, form)
  for (const k of one.checks) { const q = two.checks.find(x => x.id === k.id); if (q && k.ratio !== null && q.ratio !== null && !(calculator.id === 'wuf_w' && k.id === 'panel')) assert.ok(q.ratio >= k.ratio - 1e-9, `${k.id}: ${k.ratio} then ${q.ratio}`) }
  assert.ok(fieldsOf(calculator).every(f => read(form, f.key) !== undefined))
})
