/** Choices of shapes and grades: every one fills the fields it governs, stays shown while they hold, and never fills others. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { CALCULATORS } from '../modules/index.mjs'
import { compute, defaults, fieldsOf, read, write } from '../modules/base.mjs'
import { SECTIONS, bandProblem, choose, chosenItem, pickersOf, shapeGroups, steels, usualChoices } from '../modules/library.mjs'
import { setMaterials, setSections } from '../../materials/library.mjs'
import seed from '../../database/seeds/materials.json' with { type: 'json' }

const all = Object.values(CALCULATORS); const picker = (c, id) => pickersOf(c).find(p => p.id === id)

test('every item of every choice in every calculator is shown and fills its fields', () => {
  let count = 0
  for (const c of all) {
    const form = defaults(c); const keys = fieldsOf(c).map(f => f.key)
    for (const p of pickersOf(c)) for (const item of p.groups.flatMap(g => g.items)) {
      choose(c, form, p, item.code); count++
      assert.equal(chosenItem(form, p)?.code, item.code, `${c.id} ${p.id} ${item.code}`)
      for (const [k, field] of Object.entries(p.targets)) assert.equal(read(form, field), item[k])
      const first = Object.values(p.targets)[0]; const v = read(form, first); write(form, first, v + 1); assert.equal(chosenItem(form, p), null); write(form, first, v)
    }
    const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${at}${k}.`) : [`${at}${k}`]))
    const { cases, library, method, edition, ...rest } = form; assert.deepEqual(flat(rest).sort(), [...keys].sort(), `${c.id}: no new fields`)
  }
  assert.ok(count > 5000)
})
test('every field of steel strength belongs to a choice', () => {
  for (const c of all) { const held = new Set(pickersOf(c).flatMap(p => Object.values(p.targets))); for (const f of fieldsOf(c)) if (/\.(Fy|Fu|Fys|Fexx)$|^conc\.fc$/.test(f.key)) assert.ok(held.has(f.key) || (f.key === 'conc.fc' && fieldsOf(c).some(k => k.key === 'conc.class')), `${c.id} ${f.key}`) }
})
test('the default input names its materials and the result does not depend on the names', () => {
  for (const c of all) {
    const form = defaults(c); const before = compute(c, form); const library = usualChoices(c, form)
    for (const p of pickersOf(c)) if (p.kind !== 'shape') assert.ok(library[p.id], `${c.id} ${p.id}`)
    assert.deepEqual(JSON.stringify(compute(c, { ...form, library })), JSON.stringify(before))
  }
})
test('a thickness outside the band of the grade is reported with the right band', () => {
  const c = CALCULATORS.bolt_group; const p = picker(c, 'plate.steel'); const form = defaults(c) // t = 12
  choose(c, form, p, 'vn_s275_t80'); assert.deepEqual([form.plate.Fy, form.plate.Fu], [245, 410])
  const q = bandProblem(form, p); assert.equal(q.t, 12); assert.equal(q.better.code, 'vn_s275_t16'); choose(c, form, p, q.better.code); assert.equal(form.plate.Fy, 275); assert.equal(bandProblem(form, p), null)
  form.plate.t = 16; assert.equal(bandProblem(form, p), null); form.plate.t = 20; assert.equal(bandProblem(form, p).better.code, 'vn_s275_t40'); form.plate.t = 150; assert.equal(bandProblem(form, p).better, null)
  // EN S235 has its bands under two kinds of code; grades without a band and edited values report nothing.
  form.plate.t = 30; choose(c, form, p, 'steel_s235'); assert.equal(bandProblem(form, p).better.code, 'en_s235_t40'); choose(c, form, p, 'astm_a36'); assert.equal(bandProblem(form, p), null)
})
test('a concrete class fills the cylinder strength, converted for classes B and grades M', () => {
  for (const id of ['simple_base', 'moment_base', 'stiffened_base', 'shear_lug', 'headed_anchor', 'hooked_anchor', 'embedded_plate']) {
    const c = CALCULATORS[id]; const form = defaults(c); const p = picker(c, 'conc.concrete'); choose(c, form, p, 'B30'); assert.equal(form.conc.fc, 24); assert.ok(chosenItem(form, p).converted); choose(c, form, p, 'aci_fc28'); assert.equal(form.conc.fc, 28); assert.ok(!chosenItem(form, p).converted)
  }
  assert.equal(picker(CALCULATORS.adhesive_anchor, 'conc.concrete'), undefined) // it has its own class field
})
test('a shape also sets I_x, Z_x, A and k, and a seismic grade sets R_y', () => {
  const c = CALCULATORS.partially_restrained; const form = defaults(c); choose(c, form, picker(c, 'beam.shape'), 'H400x200x8x13')
  assert.ok(Math.abs(form.beam.Ix / 23500e4 - 1) < 0.005, String(form.beam.Ix)) // published I_x = 23 500 cm⁴ (JIS G 3192)
  assert.ok(Math.abs(SECTIONS.find(s => s.name === 'H600x200x11x17').Ix / 75600e4 - 1) < 0.01)
  const r = CALCULATORS.rbs; const g = defaults(r); choose(r, g, picker(r, 'beam.steel'), 'astm_a36'); assert.equal(g.beam.Ry, 1.5)
})
test('sections of the database join the list after the materials are loaded', () => {
  const row = (code, p, type = 1) => ({ code, name_vi: `Dầm ${code}`, name_en: `Beam ${code}`, section_type_id: type, properties: { depth: 600, width: 250, web_thickness: 8, flange_thickness: 14, ...p } })
  try {
    setSections([row('I600', {}), row('I-uneven', { top_flange_width: 200 }), row('box', {}, 2), row('bad', { depth: 0 })], [{ id: 1, shape: 'i' }, { id: 2, shape: 'rectangular_hollow' }]); setMaterials(seed.materials)
    assert.deepEqual(shapeGroups[1].items.map(s => s.code), ['db:I600'])
    const c = CALCULATORS.rbs; const form = defaults(c); const p = picker(c, 'beam.shape'); choose(c, form, p, 'db:I600'); assert.equal(chosenItem(form, p).name, 'Dầm I600'); assert.deepEqual([form.beam.d, form.beam.k, form.beam.A], [600, 14, 2 * 250 * 14 + 572 * 8])
  } finally { setSections([], []); setMaterials(seed.materials) }
  assert.equal(shapeGroups.length, 1); assert.ok(steels.length > 100)
})
