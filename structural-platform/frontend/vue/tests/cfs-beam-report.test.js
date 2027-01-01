import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/cfs/beam-form.js'
import { buildReport, markup } from '../src/cfs/beam-report.js'

const close = (a, b) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} != ${b}`)
const variants = {
  lapped: () => {},
  'nested Z': f => { f.nestedZConfirmed = true },
  'long unbraced, unequal flanges, Cb': f => { f.section.flangeTop = 60; f.topBrace = 'SUPPORTS'; f.bottomBrace = 'SUPPORTS'; f.cbAuto = true; f.lapsBraced = false },
  'simple C': f => { f.section = F.defaultSection('C'); f.scheme = 'SIMPLE'; F.resizeSpans(f, 1); f.topBrace = 'POINTS' },
  'continuous box': f => { f.section = F.defaultSection('BOX'); f.scheme = 'CONTINUOUS'; f.boxAsSingleWebs = true; f.topBrace = 'SUPPORTS' },
  'biaxial C': f => { f.section = F.defaultSection('C'); f.topBrace = 'POINTS'; f.bottomBrace = 'POINTS'; f.loadItems.push(F.newLoad('D', 0.1, { angle: 90 }), F.newLoad('L', 1, { type: 'POINT', x1: 2500 }), F.newLoad('W', 0.2, { type: 'LINEAR', w2: -0.4, x1: 1000, x2: 9000, angle: 20 })) },
  'biaxial Z girt': f => { f.section.flangeTop = 60; f.bottomBrace = 'SUPPORTS'; f.selfWeightAcross = true; f.loadItems.push(F.newLoad('W', -0.05, { angle: 90, x1: 500, x2: 4000 })) },
  overhangs: f => { f.spans = [4000, 4000, 4000]; f.overhangs = { left: { length: 2400, braces: '' }, right: { length: 900, braces: '900' } }; f.cbAuto = true; f.loadItems.push(F.newLoad('L', 1, { x1: -2400, x2: 0 })) },
  'G450, web bolted': f => { f.material = { grade: 'G450', ...F.gradeValues('G450'), ductilityTests: false }; f.support.webBolted = true },
}
for (const [name, change] of Object.entries(variants)) for (const method of ['LRFD', 'ASD']) test(`report repeats the checked values: ${name}, ${method}`, () => {
  const form = F.defaultForm(); change(form)
  const result = F.calculate(form); assert.equal(result.status, 'COMPUTED', result.reason)
  const g = result[method].governing
  const [vi, en] = ['vi', 'en'].map(locale => buildReport({ form, result, method, locale }))
  for (const [check, value] of Object.entries(vi.recomputed)) close(value, { bendingShear: g.bendingShear?.ratio, bendingCrippling: g.bendingCrippling?.value, bendingShearY: g.bendingShearY?.ratio, biaxial: g.biaxial?.ratio }[check] ?? g[check].nominal)
  assert.deepEqual(Object.keys(vi.recomputed).sort(), Object.keys(g).sort())
  assert.equal(vi.blocks.length, en.blocks.length)
  const all = JSON.stringify([vi, en])
  assert.ok(!/undefined|NaN|\[object|Infinity/.test(all), all.match(/.{60}(undefined|NaN|\[object|Infinity).{40}/)?.[0])
  const calcs = vi.blocks.flatMap(b => b.lines).filter(l => l.kind === 'calc'); assert.ok(calcs.length > 15); assert.ok(calcs.every(l => l.value !== '—'))
})
test('no report without a computed result; markup splits sub- and superscripts', () => {
  assert.equal(buildReport({ form: F.defaultForm(), result: { status: 'INPUT_REQUIRED' }, method: 'ASD' }), null)
  assert.deepEqual(markup('M_{ne} x^{2}'), [{ text: 'M', style: '' }, { text: 'ne', style: 'sub' }, { text: ' x', style: '' }, { text: '2', style: 'sup' }])
})
test('hand check of the elastic buckling lines: Mcr = sqrt(T Pe) when beta = 0', () => {
  const form = F.defaultForm(); form.topBrace = 'SUPPORTS'; form.cbAuto = true
  const lines = buildReport({ form, result: F.calculate(form), method: 'LRFD', locale: 'en' }).blocks.flatMap(b => b.lines)
  const value = label => parseFloat(lines.find(l => l.label === label).value.replaceAll(',', ''))
  assert.match(lines.find(l => l.label === 'T').value, / N·m²$/); assert.equal(value('β'), 0)
  assert.ok(Math.abs(Math.sqrt(value('T') * 1e6 * value('P_{e}') * 1e3) / 1e6 / value('M_{cr}') - 1) < 1e-3)
})
test('web crippling at a short lap shows the end case and the overhang factor', () => {
  const form = F.defaultForm()
  form.laps = form.laps.map(() => ({ left: 300, right: 300 }))
  const result = F.calculate(form, [])
  const c = result.LRFD.governing.webCrippling
  assert.equal(c.loadCase, 'EOF'); assert.match(c.clause, /G5-2/)
  const report = buildReport({ form, library: [], result, method: 'LRFD', locale: 'vi' })
  assert.ok(Math.abs(report.recomputed.webCrippling / c.nominal - 1) < 1e-9)
  assert.match(JSON.stringify(report.blocks), /G5-3/); assert.match(JSON.stringify(report.blocks), /không quá 1,5h/)
})
test('report of a beam with overhangs: places from support 1, doubled length, limit 2L', () => {
  const form = F.defaultForm(); variants.overhangs(form); const result = F.calculate(form)
  const report = buildReport({ form, result, method: 'ASD', locale: 'en' }); const lines = report.blocks.flatMap(b => b.lines); const all = JSON.stringify(report)
  assert.equal(result.deflection.worst.zone, 'overhangLeft'); assert.ok(lines.some(l => l.formula === '2L/150')); assert.ok(all.includes('left overhang'))
  assert.ok(lines.some(l => l.kind === 'table' && l.rows.some(r => r[0] === 'right overhang' && r[3] === '900')))
  const c = result.ASD.governing.flexure; if (c.K) assert.ok(lines.some(l => l.kind === 'calc' && l.value.startsWith('2 × 2,400 = 4,800 mm')))
  assert.ok(all.includes('-2,400 – 0')); assert.equal(c.K, 2)
})
test('every governing check carries its ratio for the ring, in the summary and in its own part', () => {
  for (const [name, edit] of Object.entries({ start: () => {}, ...variants })) for (const method of ['LRFD', 'ASD']) {
    const form = F.defaultForm(); edit(form); const result = F.calculate(form)
    const governing = [...Object.values(result[method].governing), ...(result.deflection.worst ? [result.deflection.worst] : [])].map(c => c.ratio).sort()
    const lines = buildReport({ form, result, method, locale: 'vi' }).blocks.flatMap(b => b.lines)
    assert.deepEqual(lines.filter(l => l.kind === 'table').flatMap(l => l.rows.flat()).filter(c => c?.ratio != null).map(c => c.ratio).sort(), governing, name)
    const own = lines.filter(l => l.kind === 'calc' && l.ratio != null).map(l => l.ratio).sort()
    assert.equal(own.length, governing.length, name); own.forEach((r, i) => assert.ok(Math.abs(r - governing[i]) < 1e-9 * Math.max(1, r), `${name} ${r} ${governing[i]}`))
  }
})
