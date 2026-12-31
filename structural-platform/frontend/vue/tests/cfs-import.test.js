import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/cfs/beam-form.js'
import { loadComponents, newLoad } from '../src/cfs/beam-form.js'
import { CfsImportError, addSection, modelToForm, neededFiles, readModel, readSection } from '../src/cfs/cfs-import.js'

// Synthetic bytes in the observed layout; no real project file is stored in this repository.
const writer = () => {
  const out = []
  const number = (size, set) => v => { const d = new DataView(new ArrayBuffer(size)); d[set](0, v, true); out.push(...new Uint8Array(d.buffer)) }
  return { out, u8: number(1, 'setUint8'), u16: number(2, 'setUint16'), f32: number(4, 'setFloat32'), f64: number(8, 'setFloat64'), text: (s, n) => out.push(...Array.from(s.padEnd(n, ' '), c => c.charCodeAt(0))), zero: n => out.push(...Array(n).fill(0)), bytes: () => new Uint8Array(out) }
}
const rad = d => d * Math.PI / 180
function sectionFile({ version = 11, t = 2, R = 3, Fy = 450, Fu = 517, closed = false, date = 45000.5, parts = 1, hole = 0, elements }) {
  const w = writer()
  w.u8(version); w.u8(2); w.f64(date); w.text('TEST', 120); w.zero(version === 8 ? 2 : 4); w.text('STEEL', 24)
  const ksi = 1 / 6.894757
  for (const v of [29500, 29500, 29500, 29500, 11300, ...Array(4).fill(Fy * ksi), 0, 0, 0, 0, 0, 0, Fu * ksi, 50, 65, 80]) w.f32(v)
  w.zero((version === 8 ? 296 : 306) - w.out.length)
  w.u8(parts); w.text('PART', 20); w.u16(0); w.u16(closed ? 0xffff : 0); w.f32(R / 25.4); w.u8(1); w.u8(1); w.f32(0); w.f32(0); w.f32(t / 25.4); w.u8(elements.length)
  for (const [length, angle] of elements) { w.f32(length / 25.4); w.f32(rad(angle)); w.f32(R / 25.4); w.u8(1); w.f32(0); w.f32(hole); w.f32(length / 50.8) }
  w.f32(0)
  return w.bytes()
}
const Z = [[20, -45], [78, 0], [200, 90], [72, 0], [20, -45]]
const C = [[20, 270], [65, 180], [200, 90], [65, 0], [20, -90]]
const DOWN = Math.PI / 2 // CFS angle 90: positive loads act upwards
const base = () => ({
  members: [['A.cfss', -0, 6500], ['B.cfss', 5400, 12000]],
  supports: [[7, 0], [5, 2000], [5, 4000], [7, 6000], [5, 9000], [7, 12000]],
  loads: { 1: [[-0.3, 0, 12000]], 6: [[3, 0, 3000], [2.5, 3000, 12000]] },
  combos: [['1.2D+1.6Lr', 0x21, [[0, 1.2], [1, 1.2], [4, 1.6]]], ['0.9D+W', 0x21, [[0, 0.9], [1, 0.9], [6, 1]]]],
})
function modelFile({ members, supports, loads, combos }, { version = 11, flange = 2, date = 45000.5 } = {}) {
  const w = writer()
  w.u8(version); w.u8(2); w.f64(1); w.text('BEAM', 120); w.zero(2); w.u8(members.length)
  for (const [file, a, b] of members) { const path = `.\\SECTIONS\\${file}`; w.u16(path.length); w.text(path, path.length); w.f64(date); w.f32(a / 25.4); w.f32(b / 25.4); w.u8(flange); w.f32(0); w.f32(0); w.f32(240); w.zero(8) }
  w.u8(supports.length)
  for (const [code, x] of supports) { w.u8(code); w.f32(x / 25.4); w.f32(2); w.f32(1); w.u16(0) }
  w.u8(7)
  for (let i = 1; i <= 7; i += 1) {
    const rows = loads[i] ?? []
    w.text(`CASE ${i}`, 20); w.u8(rows.length)
    for (const [q, a, b, angle = DOWN, end = q] of rows) { w.u8(1); w.f32(angle); w.f32(a / 25.4); w.f32(b / 25.4); w.f32(q / 175.12684); w.f32(end / 175.12684); w.f32(1) }
  }
  w.u8(combos.length)
  for (const [name, code, factors] of combos) { w.text(name, 30); w.u8(code); w.zero(3); w.u8(factors.length); for (const [k, v] of factors) { w.u8(k); w.f32(v) } }
  w.zero(8)
  return w.bytes()
}
const files = () => new Map([['a.cfss', sectionFile({ elements: Z })], ['b.cfss', sectionFile({ elements: Z, t: 1.6, Fy: 440 })]])
const open = (spec, options, list = files(), library = []) => modelToForm(readModel(modelFile(spec, options)), list, library)
const code = fn => { try { fn() } catch (error) { assert.ok(error instanceof CfsImportError, String(error.stack)); return error.code } return null }

test('sections: Z, C and box dimensions, material and both file versions', () => {
  assert.deepEqual(readSection(sectionFile({ elements: Z })).section, { type: 'Z', depth: 200, flangeTop: 72, flangeBottom: 78, lipTop: 20, lipBottom: 20, thickness: 2, insideRadius: 3, lipAngleDeg: 45 })
  const c = readSection(sectionFile({ elements: C, version: 8 }))
  assert.deepEqual([c.section.type, c.section.flangeTop, c.section.lipAngleDeg, c.Fy, c.Fu], ['C', 65, 90, 450, 517])
  assert.deepEqual(readSection(sectionFile({ elements: [[60, 0], [150, 90], [60, 180], [150, -90]], closed: true })).section, { type: 'BOX', depth: 150, width: 60, thickness: 2, insideRadius: 3 })
  // Drawn from the top down: the first flange is then the top one.
  assert.equal(readSection(sectionFile({ elements: [[20, 45], [72, 0], [200, 270], [78, 0], [20, 45]] })).section.flangeTop, 72)
})
test('sections that cannot be represented are refused', () => {
  const read = o => code(() => readSection(sectionFile({ elements: Z, ...o })))
  assert.equal(read({ parts: 2 }), 'shape'); assert.equal(read({ hole: 0.5 }), 'holes'); assert.equal(read({ version: 12 }), 'version'); assert.equal(read({ Fy: 5 }), 'damaged')
  assert.equal(read({ elements: Z.slice(1, 4) }), 'shape')
  assert.equal(read({ elements: [[20, -45], [78, 0], [200, 90], [72, 0], [20, 45]] }), 'shape', 'lip turned outwards')
  assert.equal(read({ elements: Z.map(([l, a], i) => [l, i === 2 ? 80 : a]) }), 'shape', 'sloping web')
  assert.equal(read({ elements: [[60, 0], [150, 90], [60, 180], [140, -90]], closed: true }), 'shape')
  assert.equal(code(() => readSection(sectionFile({ elements: Z }).slice(0, 400))), 'damaged')
  assert.equal(code(() => readSection(new Uint8Array(0))), 'damaged')
})
test('a lapped beam arrives with its spans, laps, braces, loads and combinations', () => {
  const { form, library, method, notes } = open(base())
  assert.equal(form.scheme, 'CONTINUOUS_LAPPED'); assert.equal(method, 'LRFD')
  assert.deepEqual(form.spans, [6000, 6000]); assert.deepEqual(form.laps, [{ left: 600, right: 500 }])
  assert.deepEqual(form.braces.map(b => b.positions), ['2000, 4000', '3000']); assert.deepEqual(form.spanSections, ['A', 'B'])
  assert.deepEqual(library.map(r => r.name), ['A', 'B']); assert.equal(library[1].section.thickness, 1.6)
  assert.deepEqual([form.topBrace, form.bottomBrace, form.lapsBraced, form.cbAuto, form.selfWeight], ['CONTINUOUS', 'POINTS', false, true, true])
  assert.deepEqual(form.cases, ['D', 'W']); assert.equal(form.braceMode, 'MANUAL')
  assert.deepEqual(form.loadItems, [newLoad('D', 0.3), newLoad('W', -3, { x1: 0, x2: 3000 }), newLoad('W', -2.5, { x1: 3000, x2: 12000 })])
  assert.deepEqual(form.combinations.filter(c => c.method === 'LRFD'), [{ method: 'LRFD', D: 1.2, W: 0 }, { method: 'LRFD', D: 0.9, W: 1 }])
  assert.deepEqual([form.material.grade, form.material.Fy, form.material.Fu], ['G450', 450, 480]); assert.ok(notes.some(n => n.code === 'material'))
  assert.equal(F.formProblem(form, library), null)
  const r = F.calculate(form, library)
  assert.equal(r.status, 'COMPUTED'); assert.equal(r.LRFD.status, 'COMPUTED')
  // Equilibrium: reactions balance the factored loads and the self weight.
  const R = r.analysis.LRFD.combinations[1].reactions.reduce((a, x) => a + x.R, 0)
  const own = library.map((x, i) => F.grossProperties(F.buildSection(x.section)).A * F.UNIT_WEIGHT * [6500, 6600][i]).reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(R - (0.9 * (0.3 * 12000 + own) - 3 * 3000 - 2.5 * 9000)) < 1, String(R))
})
test('single members: simple beam and continuous beam without laps', () => {
  const one = { ...base(), members: [['A.cfss', 0, 12000]] }
  const a = open(one); assert.equal(a.form.scheme, 'CONTINUOUS'); assert.equal(F.calculate(a.form, a.library).status, 'COMPUTED')
  const b = open({ ...one, supports: [[7, 0], [7, 12000]] }); assert.equal(b.form.scheme, 'SIMPLE'); assert.deepEqual(b.form.laps, []); assert.deepEqual(b.form.spanSections, ['A'])
  assert.equal(F.calculate(b.form, b.library).status, 'COMPUTED')
})
test('ASD combinations, product load and a combination of unknown method', () => {
  const o = open({ ...base(), loads: { 1: [[-0.3, 0, 12000]], 3: [[-0.2, 0, 12000]], 4: [[-0.5, 0, 12000]] }, combos: [['D+0.75(L+Lr)', 2, [[1, 1], [2, 0.75], [3, 0.75], [4, 0.75]]], ['X', 0x33, [[1, 1]]]] })
  assert.equal(o.method, 'ASD'); assert.deepEqual(o.form.cases, ['D', 'P', 'Lr']); assert.deepEqual(o.form.loadItems, [newLoad('D', 0.3), newLoad('P', 0.2), newLoad('Lr', 0.5)])
  assert.deepEqual(o.form.combinations[0], { method: 'ASD', D: 1, P: 0.75, Lr: 0.75 }); assert.equal(o.form.selfWeight, false)
  assert.deepEqual(o.notes.find(n => n.code === 'combinations').names, ['X'])
})
test('load across the web is computed as biaxial bending', () => {
  const { form, notes } = open({ ...base(), loads: { 1: [[-0.144, 0, 12000, Math.PI]], 6: [[0.5, 0, 12000]] } })
  assert.deepEqual(form.loadItems[0], newLoad('D', 0.144, { angle: 90 })); assert.ok(notes.some(n => n.code === 'weakAxis'))
  // It bends the beam about its weak axis and enters the biaxial check.
  const result = F.calculate(form); assert.equal(result.status, 'COMPUTED', result.reason); assert.ok(result.LRFD.governing.biaxial.ratio > result.LRFD.governing.flexureY.ratio)
  // A load over part of the beam keeps its extent.
  assert.deepEqual(open({ ...base(), loads: { 1: [[-0.144, 1000, 6000, Math.PI]] } }).form.loadItems, [newLoad('D', 0.144, { angle: 90, x1: 1000, x2: 6000 })])
  // A sloping load splits into both components.
  const slope = open({ ...base(), loads: { 1: [[-1, 0, 12000, rad(60)]] } }).form
  assert.deepEqual(loadComponents(slope, 'D', 'WEB').lines.map(l => l.w1.toFixed(3)), ['0.866']); assert.deepEqual(loadComponents(slope, 'D', 'ACROSS').lines.map(l => l.w1.toFixed(3)), ['-0.500'])
})
test('beams that cannot be represented are refused', () => {
  const b = base()
  const refuse = (change, options, list) => code(() => open({ ...b, ...change }, options, list))
  assert.equal(refuse({}, { version: 10 }), 'version')
  assert.equal(refuse({}, {}, new Map([['a.cfss', sectionFile({ elements: Z })]])), 'missing')
  assert.equal(refuse({}, {}, files().set('b.cfss', sectionFile({ elements: Z, parts: 2 }))), 'section')
  assert.equal(refuse({ members: [['A.cfss', 300, 6500], ['B.cfss', 5400, 12000]] }), 'short')
  assert.equal(refuse({ members: [['A.cfss', 0, 6000], ['B.cfss', 6000, 12000]] }), 'members')
  assert.equal(refuse({ supports: [[7, 0], [3, 6000], [7, 12000]] }), 'support')
  assert.deepEqual(open({ ...base(), loads: { 1: [[-1, 0, 12000, DOWN, -2]] } }).form.loadItems, [newLoad('D', 1, { type: 'LINEAR', w2: 2 })])
  assert.equal(code(() => readModel(modelFile(b).slice(0, 500))), 'damaged')
})
test('overhangs arrive with their lengths, brace points and loads measured from the first support', () => {
  const { form, library } = open({ ...base(), members: [['A.cfss', -1200, 6500], ['B.cfss', 5400, 12800]], supports: [[5, -1200], [5, -500], ...base().supports, [5, 12600]], loads: { 1: [[-0.3, -1200, 12800]], 6: [[3, -1200, 3000]] } })
  assert.deepEqual(form.overhangs, { left: { length: 1200, braces: '500, 1200' }, right: { length: 800, braces: '600' } })
  assert.deepEqual(form.spans, [6000, 6000]); assert.equal(form.braces[0].positions, '2000, 4000')
  assert.deepEqual(form.loadItems, [newLoad('D', 0.3), newLoad('W', -3, { x1: null, x2: 3000 })].map(l => (l.case === 'W' ? { ...l, x1: -1200 } : l)))
  assert.equal(F.formProblem(form, library), null); assert.equal(F.calculate(form, library).status, 'COMPUTED')
})
test('unrecognised flange bracing falls back to brace points, and newer section files are reported', () => {
  const { form, notes } = open(base(), { flange: 0, date: 44000 })
  assert.equal(form.topBrace, 'POINTS'); assert.ok(notes.some(n => n.code === 'flange')); assert.equal(notes.find(n => n.code === 'changed').file, 'A.cfss')
})
test('an import never overwrites a different library section', () => {
  const mine = [{ name: 'A', section: F.defaultSection('C') }]
  const { form, library } = open(base(), {}, files(), mine)
  assert.deepEqual(form.spanSections, ['A (2)', 'B']); assert.deepEqual(library.find(r => r.name === 'A'), mine[0])
  assert.equal(open(base(), {}, files(), library).library, library, 'a second import adds nothing')
  assert.equal(addSection(library, 'B', library.find(r => r.name === 'B').section).name, 'B')
  assert.deepEqual(neededFiles(readModel(modelFile(base()))), ['a.cfss', 'b.cfss'])
})
test('switching a load case off clears its loads and factors', () => {
  const form = F.defaultForm(); form.loadItems.push(F.newLoad('W', -1, { x1: 0, x2: 100 }))
  F.toggleCase(form, 'W'); assert.deepEqual(form.cases, ['D', 'L']); assert.ok(form.loadItems.every(l => l.case !== 'W')); assert.ok(form.combinations.every(c => !('W' in c)))
  F.toggleCase(form, 'Lr'); assert.deepEqual(form.cases, ['D', 'L', 'Lr']); assert.equal(F.calculate(form).status, 'COMPUTED')
})
