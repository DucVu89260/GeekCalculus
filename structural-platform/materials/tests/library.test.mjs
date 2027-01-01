import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as library from '../library.mjs'
import { CALCULATORS } from '../../steel-connections/modules/index.mjs'
import { compute, defaults, fieldsOf } from '../../steel-connections/modules/base.mjs'
import { MATERIAL_PRESETS } from '../../cold-formed/strength.mjs'
import { gradeValues } from '../../frontend/vue/src/cfs/beam-form.js'
import { CONCRETE_TCVN_OPTIONS, concreteFromTcvn, rebarFromTcvn, studFromMaterialCode } from '../../frontend/vue/src/deckslab/serviceMaterialPresets.js'
import { makeProject, openProject } from '../../frontend/vue/src/connections/module-projects.js'
import { CONCRETE, concreteOf } from '../../steel-connections/modules/anchor-products.mjs'
import * as endPlate from '../../frontend/vue/src/connections/end-plate-form.js'

const seed = JSON.parse(readFileSync(new URL('../../database/seeds/materials.json', import.meta.url), 'utf8')).materials
/** Runs with some rows changed (null deletes a row, a new code adds one), then puts the seed back. */
function withRows(changes, run) {
  const rows = seed.filter(r => changes[r.code] !== null).map(r => (changes[r.code] ? { ...r, ...changes[r.code], properties: { ...r.properties, ...changes[r.code].properties } } : r))
  for (const [code, row] of Object.entries(changes)) if (row && !seed.some(r => r.code === code)) rows.push({ code, ...row })
  library.setMaterials(rows)
  try { run() } finally { library.setMaterials(seed) }
}
const tab = CALCULATORS.shear_tab
const gradeOptions = () => fieldsOf(tab).find(f => f.key === 'bolt.grade').options.map(o => o[0])
const isoBolt = grade => seed.find(r => r.category === 'bolt' && r.design_code === 'EN' && r.grade === grade)

test('values that were written in the modules are the seed values', () => {
  assert.deepEqual(gradeValues('G350'), { Fy: 350, Fu: 420 }); assert.deepEqual(gradeValues('G450'), { Fy: 450, Fu: 480 })
  assert.equal(studFromMaterialCode('AWS_TYPE_B').fuMPa, 450)
  assert.ok(Object.hasOwn(endPlate.BOLT_GRADES, 'A325M') && Object.hasOwn(endPlate.BOLT_GRADES, '10.9'))
})
test('an edited bolt strength reaches the result of a connection', () => {
  const form = defaults(tab); form.bolt.grade = '8.8'; const before = compute(tab, form); assert.equal(before.status, 'COMPUTED')
  withRows({ [isoBolt('8.8').code]: { properties: { ultimate_strength: 400 } } }, () => assert.notDeepEqual(compute(tab, form).checks, before.checks))
  assert.deepEqual(compute(tab, form), before)
})
test('grades under review are offered only after they are confirmed', () => {
  assert.equal(isoBolt('12.9').status, 'review'); assert.ok(!gradeOptions().includes('12.9'))
  withRows({ [isoBolt('12.9').code]: { status: 'active' } }, () => assert.ok(gradeOptions().includes('12.9')))
  assert.ok(!gradeOptions().includes('12.9'))
})
test('a grade added by an administrator is offered', () => {
  const steel = { category: 'steel', design_code: 'EN', grade: 'S500', name_vi: 'Thép S500', name_en: 'S500', status: 'active', properties: { yield_strength: 500, ultimate_strength: 590, elastic_modulus: 210000 } }
  withRows({ my_s500: steel }, () => assert.ok(library.steelGroups.some(g => g.items.some(i => i.code === 'my_s500' && i.Fy === 500))))
})
test('a project with a grade that was deleted is reported, never computed with another grade', () => {
  const form = defaults(tab); form.bolt.grade = '8.8'; const project = makeProject({ calculator: tab, name: 'x', form, savedAt: '' })
  const end = endPlate.defaultForm(); end.bolt.grade = '8.8'; const endProject = endPlate.makeProject({ name: 'x', form: end, savedAt: '' })
  withRows({ [isoBolt('8.8').code]: null }, () => {
    const opened = openProject(tab, project).form; assert.equal(opened.bolt.grade, '8.8')
    const result = compute(tab, opened); assert.equal(result.status, 'INPUT_REQUIRED'); assert.ok(result.missing.includes('bolt.grade'))
    const plate = endPlate.openProject(endProject).form; assert.equal(plate.bolt.grade, '8.8'); assert.equal(endPlate.calculate(plate).status, 'INPUT_REQUIRED')
  })
  assert.equal(compute(tab, openProject(tab, project).form).status, 'COMPUTED')
  for (const grade of ['constructor', '<b>']) { form.bolt.grade = end.bolt.grade = grade; assert.equal(compute(tab, form).status, 'INPUT_REQUIRED'); assert.equal(endPlate.calculate(end).status, 'INPUT_REQUIRED') }
})
test('cold-formed and deck grades follow the library', () => {
  withRows({ as_g350: { properties: { yield_strength: 340 } }, as_g450: null }, () => {
    assert.equal(MATERIAL_PRESETS.G350.Fy, 340); assert.deepEqual(gradeValues('G450'), { Fy: null, Fu: null })
  })
  const bar = seed.find(r => r.category === 'rebar' && r.grade === 'CB400-V').code
  withRows({ [bar]: { properties: { yield_strength: 390 } } }, () => assert.equal(rebarFromTcvn('CB400').fyMPa, 390))
  assert.equal(rebarFromTcvn('CB400').fyMPa, 400)
})
test('concrete classes and the former grades M come from the library only', () => {
  const former = { B15: 12, B20: 16, 'B22.5': 18, B25: 20, 'B27.5': 22, B30: 24, B45: 35, M200: 12, M250: 15.3, M300: 18, M350: 20, M400: 24, M450: 27.5, M500: 30.5, M600: 35 }
  for (const [key, fc] of Object.entries(former)) assert.equal(concreteOf(key)?.fc, fc, key)
  assert.ok(CONCRETE_TCVN_OPTIONS.some(o => o.code === 'B22.5')); assert.ok(!CONCRETE_TCVN_OPTIONS.some(o => o.code.startsWith('M')))
  withRows({ concrete_b22_5: null, concrete_b27_5: null, concrete_m300: null }, () => {
    for (const key of ['B22.5', 'B27.5', 'M300']) { assert.equal(concreteOf(key), null); assert.equal(concreteFromTcvn(key).status, 'INVALID_CLASS') }
  })
  // An edited class keeps its name, so projects that use it still open.
  withRows({ concrete_b30: { properties: { cube_strength: 28 } } }, () => { assert.equal(concreteOf('B30').fc, 22.4); assert.equal(concreteFromTcvn('B30').fcMPa, 22.4) })
  withRows(Object.fromEntries(seed.filter(r => r.category === 'concrete').map(r => [r.code, null])), () => { assert.equal(CONCRETE.length, 0); assert.equal(CONCRETE_TCVN_OPTIONS.length, 0) })
})
