import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = new URL('../../', import.meta.url)
const read = file => JSON.parse(fs.readFileSync(new URL(`database/seeds/${file}`, root), 'utf8'))
const { materials } = read('materials.json')
const schema = read('engineering-schema.json')
const byCode = new Map(materials.map(row => [row.code, row]))

test('the committed material seed is what the generator writes', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('scripts/build-materials-seed.mjs', root)), '--check'])
})

// The list the connection modules had before they read the library.
const FORMER_STEELS = [
  ['ASTM A36', 250, 400], ['ASTM A572 Gr.50', 345, 450], ['ASTM A992', 345, 450], ['JIS SS400 (t ≤ 16)', 245, 400], ['JIS SM490A (t ≤ 16)', 325, 490],
  ['GB Q235B (t ≤ 16)', 235, 370], ['GB Q345B (t ≤ 16)', 345, 470], ['GB Q355B (t ≤ 16)', 355, 470], ['EN S275 (t ≤ 16)', 275, 410], ['EN S355 (t ≤ 16)', 355, 470],
]
test('steel grades and the E70 electrode keep the values the connection modules had', () => {
  for (const [name, Fy, Fu] of FORMER_STEELS) {
    const row = materials.find(item => item.category === 'steel' && item.name_en === name)
    assert.ok(row, name)
    assert.deepEqual([row.properties.yield_strength, row.properties.ultimate_strength], [Fy, Fu], name)
  }
  assert.equal(byCode.get('aws_e70xx').properties.weld_strength, 482)
})

test('the requested grades are present', () => {
  const grades = (category, code) => new Set(materials.filter(row => row.category === category && row.design_code === code).map(row => row.grade))
  for (const grade of ['4.6', '5.6', '5.8', '6.6', '6.8', '8.8', '10.9', '12.9']) assert.ok(grades('bolt', 'EN').has(grade), grade)
  for (const grade of ['CB240-T', 'CB300-V', 'CB400-V', 'CB500-V']) assert.ok(grades('rebar', 'VN').has(grade), grade)
  for (const category of ['concrete', 'rebar']) for (const code of ['VN', 'EN', 'AISC/ACI']) assert.ok(grades(category, code).size, `${category} ${code}`)
  for (const grade of ['E60XX', 'E70XX', 'E80XX']) assert.ok(grades('weld', 'AISC/ACI').has(grade), grade)
})

test('design equivalents are Vietnamese, of the same kind and not stronger than the source', () => {
  const strength = { steel: 'yield_strength', rebar: 'yield_strength', concrete: 'cube_strength', bolt: 'ultimate_strength', anchor_rod: 'yield_strength', weld: 'weld_strength' }
  for (const row of materials) for (const item of row.equivalents) {
    const target = byCode.get(item.code)
    assert.ok(target, `${row.code}: ${item.code}`)
    assert.equal(target.design_code, 'VN')
    // TCVN 5575:2024 has no rod grades: bolt classes, or steel S235 for anchor bolts (Table C.3).
    assert.ok(target.category === row.category || (row.category === 'anchor_rod' && ['bolt', 'steel'].includes(target.category)), row.code)
    if (target.category === 'bolt' && row.grade.endsWith(target.grade)) continue // the same class: TCVN 1916 prints higher minimum values
    const key = strength[row.category], own = row.properties[key], other = target.properties[key]
    if (key && own !== undefined) assert.ok(item.purpose === 'design' ? other <= own : other >= own, `${row.code} ${item.purpose} ${item.code}: ${other} / ${own}`)
  }
  for (const row of materials) if (['concrete', 'rebar'].includes(row.category) && row.design_code !== 'VN') assert.ok(row.equivalents.length || row.note_vi, row.code)
})

test('Vietnamese steel, bolts and electrodes follow TCVN 5575:2024', () => {
  const p = code => byCode.get(code).properties
  assert.deepEqual([16, 40, 63, 80, 100].map(t => p(`vn_s355_t${t}`).yield_strength), [355, 345, 335, 325, 315]) // Table B.2
  assert.equal(p('vn_s275_t16').design_yield_strength, 261.9); assert.equal(p('vn_s355j0h_t16').design_yield_strength, 322.7) // γ_M 1.05 and 1.10, Table 3
  const factors = { 5.6: [0.42, 0.45], 5.8: [0.41, 0.41], 8.8: [0.4, 0.54], '10.9': [0.4, 0.7], 12.9: [0.35, 0.7] } // Table 5
  for (const [grade, [shear, tension]] of Object.entries(factors)) {
    const row = materials.find(item => item.category === 'bolt' && item.design_code === 'VN' && item.grade === grade).properties
    assert.ok(Math.abs(row.design_shear_strength - shear * row.ultimate_strength) < 5.1, grade); assert.ok(Math.abs(row.design_bolt_tension - tension * row.ultimate_strength) < (grade === '5.8' ? 5.1 : 1), grade) // Table C.4 prints 210 MPa for 0.41·500 = 205 MPa
  }
  for (const grade of ['e43', 'e51']) assert.ok(Math.abs(p(`vn_weld_${grade}`).design_weld_strength - 0.55 * p(`vn_weld_${grade}`).weld_strength / 1.25) < 10, grade) // Table 4, rounded in Table C.1
  assert.ok(!materials.some(row => JSON.stringify(row).includes('5575:2012')))
})

test('rows use only fields and lists of the library schema', () => {
  const codes = list => new Set(list.map(item => item.code))
  for (const row of materials) {
    assert.ok(codes(schema.categories.materials).has(row.category)); assert.ok(codes(schema.design_codes).has(row.design_code)); assert.ok(codes(schema.material_statuses).has(row.status))
    const fields = schema.fields.materials.filter(field => !field.categories || field.categories.includes(row.category))
    assert.equal(new Set(fields.map(field => field.key)).size, fields.length, `${row.category} has a field twice`)
    for (const key of Object.keys(row.properties)) assert.ok(fields.some(field => field.key === key), `${row.code}: ${key}`)
    for (const field of fields) if (field.required) assert.notEqual(row.properties[field.key], undefined, `${row.code}: ${field.key}`)
  }
})

test('B22.5 lies halfway between B20 and B25 and is marked for review', () => {
  const [low, mid, high] = ['concrete_b20', 'concrete_b22_5', 'concrete_b25'].map(code => byCode.get(code))
  assert.equal(mid.status, 'review'); assert.equal(mid.properties.cube_strength, 22.5)
  for (const key of ['elastic_modulus', 'compressive_strength', 'tensile_strength', 'design_compressive_strength', 'design_tensile_strength']) assert.ok(Math.abs(mid.properties[key] - (low.properties[key] + high.properties[key]) / 2) < 1e-9, key)
  assert.deepEqual(byCode.get('aci_fc17').equivalents.map(e => e.code), ['concrete_b20', 'concrete_b22_5'])
})
