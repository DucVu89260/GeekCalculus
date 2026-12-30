import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/cfs/beam-form.js'

test('the starting form is computed for all three schemes in LRFD and ASD', () => {
  for (const scheme of ['SIMPLE', 'CONTINUOUS', 'CONTINUOUS_LAPPED']) {
    const form = F.defaultForm(); form.scheme = scheme; F.resizeSpans(form, 3)
    const r = F.calculate(form)
    assert.equal(r.status, 'COMPUTED', r.reason)
    for (const g of [r.LRFD, r.ASD, r.deflection]) assert.ok(g.maxRatio > 0)
    assert.deepEqual(Object.keys(r.ASD.governing).sort(), ['bendingCrippling', 'bendingShear', 'flexure', 'shear', 'webCrippling'])
  }
})
test('G450 takes 90 % unless ductility tests are declared', () => {
  const g = F.gradeValues('G450')
  assert.equal(F.resolveMaterial({ ...g, ductilityTests: false }).Fy, 405)
  assert.equal(F.resolveMaterial({ ...g, ductilityTests: true }).Fy, 450)
  assert.equal(F.resolveMaterial({ ...F.gradeValues('G350'), ductilityTests: false }).Fy, 350)
})
test('library: saved per account, replaced by name, bad data ignored', () => {
  const box = new Map(); const storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }
  let rows = F.saveSection([], ' Z200 ', F.defaultSection('Z')); rows = F.saveSection(rows, 'Z200', { ...F.defaultSection('Z'), thickness: 2.5 })
  assert.equal(rows.length, 1); assert.equal(rows[0].section.thickness, 2.5)
  assert.equal(F.saveSection(rows, 'x', { type: 'C' }), null); assert.equal(F.saveSection(rows, '', F.defaultSection('C')), null)
  F.writeLibrary(storage, { id: 1 }, rows)
  assert.deepEqual(F.readLibrary(storage, { id: 1 }), rows); assert.deepEqual(F.readLibrary(storage, { id: 2 }), [])
  box.set(F.libraryKey({ id: 3 }), '{broken'); assert.deepEqual(F.readLibrary(storage, { id: 3 }), [])
})
test('lightest search works on library rows', () => {
  const form = F.defaultForm(); form.support.webBolted = true
  const rows = [1.2, 1.5, 2, 2.5, 3].map(t => { const section = { ...F.defaultSection('Z'), thickness: t }; return { name: F.suggestedName(section), section } })
  const search = F.searchLightest(structuredClone(F.searchArguments(form, rows, 'ASD', { ...F.defaultSearch(), type: 'Z' })))
  let step = search.next(); while (!step.done) step = search.next()
  const r = step.value; assert.equal(r.status, 'COMPUTED', r.reason); assert.equal(r.selected.sections.length, 3)
  F.applyArrangement(form, r.selected, rows); const own = F.calculate(form, rows)
  assert.equal(own.ASD.verdict, 'PASS'); assert.ok(Math.abs(Math.max(own.ASD.maxRatio, own.deflection.maxRatio) - r.selected.maxRatio) < 1e-9)
})
test('brace points: even spacing per span, own positions, and the lengths that follow', () => {
  assert.deepEqual(F.parsePositions(' 2000, 4000;8000 10000 '), [2000, 4000, 8000, 10000])
  const form = F.defaultForm(); form.lapsBraced = false
  assert.deepEqual(F.bracePositions(form), [2000, 4000, 8000, 10000, 14000, 16000])
  F.setBraceMode(form, 'MANUAL'); assert.equal(form.braces[1].positions, '2000, 4000')
  form.braces[0] = { count: 5, positions: '1500, 4500' }; form.braces[2].positions = ''
  assert.deepEqual(F.bracePositions(form), [1500, 4500, 8000, 10000])
  const lengths = [...new Set(F.calculate(form).ASD.checks.filter(c => c.check === 'flexure' && c.demand < 0).map(c => Math.round(c.Lb)))]
  assert.ok(lengths.includes(6000) && lengths.every(L => [1500, 3000, 2000, 6000].includes(L)), lengths.join())
  form.braces[1].positions = '7000'; assert.deepEqual(F.formProblem(form), { code: 'braces', span: 1 })
  form.braces[1].positions = 'abc'; assert.deepEqual(F.formProblem(form), { code: 'braces', span: 1 })
  form.braces[1].positions = '3000'; F.setBraceMode(form, 'EVEN'); assert.deepEqual(form.braces.map(b => b.count), [2, 1, 0])
  form.braces[1] = { count: 13, positions: '' }; assert.deepEqual(F.formProblem(form), { code: 'braces', span: 1 })
})
test('a library section per span reaches its member; missing or unlike lapped sections are refused', () => {
  const form = F.defaultForm(); const heavy = { ...F.defaultSection('Z'), thickness: 3 }
  const library = [{ name: 'heavy', section: heavy }, { name: 'C', section: F.defaultSection('C') }]
  form.spanSections = ['heavy', '', 'heavy']
  const input = F.toCheckInput(form, library)
  assert.deepEqual(input.members.map(x => x.section.input.thickness), [3, 2, 3]); assert.ok(input.beam.selfWeight.area[0] > input.beam.selfWeight.area[1])
  assert.equal(F.formProblem(form, library), null); assert.equal(F.calculate(form, library).status, 'COMPUTED')
  assert.deepEqual(F.formProblem(form, []), { code: 'section', span: 0 })
  form.spanSections = ['', 'C', '']; assert.deepEqual(F.formProblem(form, library), { code: 'lapSections', span: 1 })
})
test('loads over part of the beam, linear, inclined and point loads reach both analyses in balance', () => {
  const form = F.defaultForm(); form.scheme = 'SIMPLE'; F.resizeSpans(form, 1); form.selfWeight = false
  form.combinations = [{ method: 'ASD', D: 1, L: 0, W: 0 }]
  form.loadItems = [F.newLoad('D', 1), F.newLoad('D', 0.5, { x1: 0, x2: 3000 })]
  const reactions = key => F.calculate(form)[key].ASD.combinations[0].reactions.map(r => r.R)
  const near = (list, wanted) => list.forEach((v, i) => assert.ok(Math.abs(v - wanted[i]) < 1e-6, `${v} != ${wanted[i]}`))
  near(reactions('analysis'), [4125, 3375])
  form.loadItems = [F.newLoad('D', 0, { type: 'LINEAR', w2: 3 }), F.newLoad('D', 2, { type: 'POINT', x1: 1500 })]
  near(reactions('analysis'), [3000 + 1500, 6000 + 500])
  form.loadItems = [F.newLoad('D', 1, { angle: 30 }), F.newLoad('D', -2, { type: 'POINT', angle: 90, x1: 3000 })]; form.weakSupports = 'SUPPORTS'
  near(reactions('analysis'), [3000 * Math.cos(Math.PI / 6), 3000 * Math.cos(Math.PI / 6)]); near(reactions('weakAnalysis'), [500, 500])
  form.loadItems[1].x1 = 7000; assert.deepEqual(F.formProblem(form), { code: 'load', row: 1, case: 'D' })
})
test('changing the number of spans keeps every per-span list in step', () => {
  const form = F.defaultForm(); F.resizeSpans(form, 5)
  assert.deepEqual([form.spans, form.laps, form.spanSections, form.braces].map(x => x.length), [5, 4, 5, 5])
  form.braces[4].count = 7; assert.equal(form.braces[3].count, 2)
})
test('an emptied load or factor stops the calculation instead of counting as zero', () => {
  const form = F.defaultForm(); assert.equal(F.formProblem(form), null)
  form.loadItems[2].w = ''; assert.deepEqual(F.formProblem(form), { code: 'load', row: 2, case: 'W' })
  form.loadItems[2].w = -1; form.combinations[1].D = ''; assert.deepEqual(F.formProblem(form), { code: 'factor', row: 1 })
})
test('the result names what it does not check', () => {
  assert.deepEqual(F.uncheckedItems({}), ['torsion', 'connections']); assert.deepEqual(F.uncheckedItems({}, F.defaultForm()), ['torsion', 'partialLoading', 'connections']); assert.ok(F.uncheckedItems({ weakAnalysis: {} }).includes('lateralDeflection'))
  for (const id of F.uncheckedItems({ weakAnalysis: {} })) for (const vi of [true, false]) assert.ok(F.uncheckedText(id, vi))
})
test('point loads carry their bearing length to web crippling, or enter through the web', () => {
  const form = F.defaultForm(); const load = F.newLoad('D', 5, { type: 'POINT', x1: 3000 }); form.loadItems.push(load)
  const under = r => r.LRFD.checks.filter(c => c.load && c.check === 'webCrippling')
  const r = F.calculate(form); assert.ok(under(r).every(c => c.status === 'COMPUTED' && c.bearing.N === 50)); assert.ok(!F.uncheckedItems(r, form).includes('pointBearing'))
  load.bearing = null; const web = F.calculate(form); assert.ok(under(web).every(c => c.status === 'NOT_REQUIRED')); assert.ok(F.uncheckedItems(web, form).includes('pointBearing'))
  load.bearing = 0; assert.equal(F.formProblem(form).code, 'load')
})
