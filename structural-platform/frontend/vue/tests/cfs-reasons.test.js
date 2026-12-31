import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, defaultForm, uncheckedItems } from '../src/cfs/beam-form.js'
import { reasonText } from '../src/cfs/reasons.js'

const reasonsOf = change => {
  const form = defaultForm()
  change(form)
  const r = calculate(form, [])
  if (r.status !== 'COMPUTED') return [r.reason]
  return [r.LRFD, r.ASD, r.deflection].flatMap(g => (g.status === 'COMPUTED' ? [...g.notComputed.map(c => c.reason), ...g.notes] : [g.reason]))
}
test('reasons that a user can cause have a Vietnamese wording', () => {
  const cases = [f => { f.laps = [{ left: 100, right: 100 }, { left: 100, right: 100 }] }, f => { f.laps = [{ left: 600, right: 3500 }, { left: 3500, right: 600 }] }, f => { f.laps[0].left = null }, f => { f.spans[0] = 0 },
    f => { f.support.bearingLength = null }, f => { f.support.bearingLength = 10 }, f => { f.deflectionLimit = null }, f => { f.combinations = f.combinations.filter(c => c.method === 'LRFD') }, f => { f.material.Fu = 300 },
    f => { f.section.lipAngleDeg = 30 }, f => { f.section.thickness = 0.8 }, f => { f.section = { type: 'BOX', depth: 150, width: 75, thickness: 2, insideRadius: 2 } }, f => { Object.assign(f.section, { lipTop: 0, lipBottom: 0 }) },
    f => { Object.assign(f.section, { flangeTop: 130, flangeBottom: 130, lipTop: 15, lipBottom: 15 }) }]
  for (const change of cases) {
    const reasons = reasonsOf(change)
    assert.ok(reasons.length)
    // Limits written in symbols only read the same in both languages.
    for (const r of reasons) { if (r !== 'h/t > 200') assert.notEqual(reasonText(r, true), r, r); assert.equal(reasonText(r, false), r) }
  }
})
test('short laps are listed with what the result does not cover', () => {
  const form = defaultForm()
  assert.ok(!uncheckedItems(calculate(form, []), form).includes('lapLength') && !uncheckedItems(calculate(form, []), form).includes('shortLap'))
  form.laps[0].left = 250
  assert.ok(uncheckedItems(calculate(form, []), form).includes('shortLap'))
})
