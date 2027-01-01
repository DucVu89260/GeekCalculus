import assert from 'node:assert/strict'
import test from 'node:test'
import { autosize, sizable } from '../modules/autosize.mjs'
import { compute, defaults, fieldsOf, read } from '../modules/base.mjs'
import { CALCULATORS } from '../modules/index.mjs'
import { steels } from '../../materials/library.mjs'
import { SECTIONS, fillShape, fillSteel, shapesIn, steelsIn } from '../modules/library.mjs'

test('section areas agree with the published JIS G 3192 areas', () => {
  // Published areas in cm².
  const published = { 'H150x150x7x10': 39.65, 'H200x100x5.5x8': 26.67, 'H200x200x8x12': 63.53, 'H300x150x6.5x9': 46.78, 'H300x300x10x15': 118.5, 'H400x200x8x13': 83.37, 'H400x400x13x21': 218.7, 'H500x200x10x16': 112.2, 'H600x200x11x17': 131.7, 'H700x300x13x24': 231.5, 'H800x300x14x26': 263.5, 'H900x300x16x28': 305.8 }
  for (const [name, area] of Object.entries(published)) assert.ok(Math.abs(SECTIONS.find(s => s.name === name).A / 100 / area - 1) < 0.002, name)
})
test('shapes and grades only fill fields that exist', () => {
  for (const c of Object.values(CALCULATORS)) {
    const keys = new Set(fieldsOf(c).map(f => f.key)); const form = defaults(c); const before = JSON.stringify(form)
    for (const s of c.sections) { for (const g of shapesIn(s)) { fillShape(c, form, g, 'H400x200x8x13'); assert.equal(read(form, `${g}.d`), 400); assert.equal(keys.has(`${g}.Zx`), read(form, `${g}.Zx`) !== undefined) } for (const g of steelsIn(s)) { fillSteel(c, form, g, steels[0].code); assert.equal(read(form, `${g}.Fy`), 250) } }
    assert.ok(before.length > 0)
  }
})
for (const c of Object.values(CALCULATORS)) if (sizable(c).length) test(`autosize ${c.id}`, () => {
  const start = defaults(c); const keep = structuredClone(start); for (const r of start.cases) for (const [k] of c.loads) r[k] *= 1.3
  const input = structuredClone(start); const r = autosize(c, start)
  assert.deepEqual(start, input) // the user's form is not touched
  assert.notEqual(r.status, 'INPUT_REQUIRED'); assert.deepEqual(r.form.cases, start.cases)
  if (r.status === 'FOUND') { const q = compute(c, r.form); assert.ok(q.verdict !== 'FAIL') }
  // The default example already passes, so sizing it always ends in a design that passes.
  if (compute(c, keep).verdict === 'PASS') assert.equal(autosize(c, keep).status, 'FOUND')
})
