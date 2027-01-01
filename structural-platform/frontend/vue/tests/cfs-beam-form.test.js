import test from 'node:test'
import assert from 'node:assert/strict'
import { envelopeTraces } from '../src/cfs/beam-figures.js'
import { designAt, worstByCombination } from '../src/cfs/design-at.js'
import * as F from '../src/cfs/beam-form.js'
import { asceCombinations, isPreset, unusedLoads } from '../src/cfs/load-combinations.js'
import { allSections, standardSections } from '../src/cfs/standard-sections.js'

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
  form.spanSections = ['', 'C', '']; assert.deepEqual(F.formProblem(form, library), { code: 'lapType', span: 1 })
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

test('the lapped scheme takes Z sections only', () => {
  const rows = allSections([{ name: 'mine C', section: F.defaultSection('C') }, { name: 'mine Z', section: F.defaultSection('Z') }])
  assert.deepEqual(F.sectionTypes('CONTINUOUS_LAPPED'), ['Z']); assert.deepEqual(F.sectionTypes('CONTINUOUS'), ['C', 'Z', 'BOX'])
  const form = F.defaultForm(); F.setScheme(form, 'CONTINUOUS', rows)
  form.section = { ...F.defaultSection('C'), depth: 250, thickness: 2.4 }; form.spanSections = ['mine C', 'mine Z', '']
  assert.equal(F.formProblem(form, rows), null)
  assert.equal(F.setScheme(form, 'CONTINUOUS_LAPPED', rows), true)
  assert.equal(form.section.type, 'Z'); assert.equal(form.section.depth, 250); assert.deepEqual(form.spanSections, ['', 'mine Z', ''])
  // Z sections stay as they are, also when the library is empty.
  const z = F.defaultForm(); const before = structuredClone(z.section)
  assert.equal(F.setScheme(z, 'CONTINUOUS_LAPPED'), false); assert.deepEqual(z.section, before)
  // An older project keeps its C section and is asked to change it.
  z.section = F.defaultSection('C'); assert.deepEqual(F.formProblem(z, rows), { code: 'lapType', span: 0 })
  z.section = F.defaultSection('Z'); z.spanSections = ['', 'Z250', '']
  assert.deepEqual(F.formProblem(z, [{ name: 'Z250', section: { ...F.defaultSection('Z'), depth: 250 } }]), { code: 'lapSections', span: 1 })
})
test('combinations follow ASCE 7-16 for the load cases in use', () => {
  const rows = (cases, method) => asceCombinations(cases).filter(c => c.method === method).map(F.combinationName)
  assert.deepEqual(rows(['D', 'L', 'W'], 'LRFD'), ['1.4D', '1.2D + 1.6L', '1.2D + 1L + 1W', '0.9D + 1W'])
  assert.deepEqual(rows(['D', 'L', 'W'], 'ASD'), ['1D', '1D + 1L', '1D + 0.6W', '1D + 0.75L + 0.45W', '0.6D + 0.6W'])
  assert.deepEqual(rows(['D', 'L', 'Lr', 'W'], 'LRFD'), ['1.4D', '1.2D + 1.6L + 0.5Lr', '1.2D + 1L + 1.6Lr', '1.2D + 1.6Lr + 0.5W', '1.2D + 1L + 0.5Lr + 1W', '0.9D + 1W'])
  assert.deepEqual(rows(['D', 'L', 'S', 'E'], 'LRFD').slice(-4), ['1.2D + 1L + 0.2S + 1E', '0.9D + 1E', '1.2D + 1L + 0.2S − 1E', '0.9D − 1E'])
  assert.deepEqual(rows(['D', 'L', 'S', 'E'], 'ASD').slice(-3), ['1D − 0.7E', '1D + 0.75L + 0.75S − 0.525E', '0.6D − 0.7E'])
  assert.deepEqual(rows(['D'], 'LRFD'), ['1.4D']); assert.deepEqual(rows(['D'], 'deflection'), ['1D'])
  // Every case in use reaches both methods, and every load case can be computed.
  const all = asceCombinations(F.CASES)
  for (const k of F.CASES) for (const g of ['LRFD', 'ASD']) assert.ok(all.some(c => c.method === g && c[k]), `${g} ${k}`)
  const form = F.defaultForm(); for (const k of F.CASES) if (!form.cases.includes(k)) { F.toggleCase(form, k); form.loadItems.push(F.newLoad(k, 0.2)) }
  assert.deepEqual(form.combinations, all); assert.deepEqual(unusedLoads(form), []); assert.equal(F.calculate(form).status, 'COMPUTED')
})
test('edited combinations are kept, and a load they never use is pointed out', () => {
  const form = F.defaultForm(); form.combinations[1].L = 1.7
  F.toggleCase(form, 'S'); form.loadItems.push(F.newLoad('S', 0.5))
  assert.equal(form.combinations[1].L, 1.7); assert.ok(form.combinations.every(c => c.S === 0))
  assert.deepEqual(unusedLoads(form), [{ case: 'S', methods: ['LRFD', 'ASD'] }])
  form.combinations.push({ method: 'ASD', D: 1, L: 0, S: 1, W: 0 }); assert.deepEqual(unusedLoads(form), [{ case: 'S', methods: ['LRFD'] }])
})
test('the search can keep laps set by hand and then picks sections only', () => {
  const form = F.defaultForm(); form.support.webBolted = true; form.laps = [{ left: 450, right: 730 }, { left: 500, right: 900 }]
  const rows = [1.5, 2, 2.5, 3].map(t => { const section = { ...F.defaultSection('Z'), thickness: t }; return { name: F.suggestedName(section), section } })
  const find = more => { const s = F.searchLightest(structuredClone(F.searchArguments(form, rows, 'ASD', { ...F.defaultSearch(), ...more }))); let step = s.next(); while (!step.done) step = s.next(); return step.value }
  const kept = find({ keepLaps: true, grouping: 'ALL' }); assert.equal(kept.status, 'COMPUTED', kept.reason)
  assert.deepEqual(kept.selected.laps.map(({ left, right }) => ({ left, right })), form.laps)
  // One section for the whole beam: the lightest that passes, found by trying each.
  const passing = rows.filter(r => { const f = { ...structuredClone(form), section: r.section }; const c = F.calculate(f, rows); return c.ASD.verdict === 'PASS' && c.deflection.verdict === 'PASS' })
  assert.equal(kept.selected.sections[0], passing[0].name)
  const auto = find({ grouping: 'ALL' }); assert.ok(auto.selected.laps.every(l => l.left === l.right && l.left % 50 === 0))
})
test('ASCE 7 editions differ in snow and in roof live load with earthquake only', () => {
  const rows = (cases, edition, method) => asceCombinations(cases, edition).filter(c => c.method === method).map(F.combinationName)
  for (const e of ['7-10', '7-22']) assert.deepEqual(asceCombinations(['D', 'L', 'P', 'Lr', 'W'], e), asceCombinations(['D', 'L', 'P', 'Lr', 'W'], '7-16'))
  assert.deepEqual(asceCombinations(['D', 'L', 'S', 'W', 'E'], '7-10'), asceCombinations(['D', 'L', 'S', 'W', 'E'], '7-16'))
  assert.deepEqual(rows(['D', 'L', 'S', 'W'], '7-22', 'LRFD'), ['1.4D', '1.2D + 1.6L + 0.3S', '1.2D + 1L + 1S', '1.2D + 1S + 0.5W', '1.2D + 1L + 0.3S + 1W', '0.9D + 1W'])
  assert.deepEqual(rows(['D', 'L', 'S', 'W'], '7-22', 'ASD'), ['1D', '1D + 1L', '1D + 0.7S', '1D + 0.75L + 0.525S', '1D + 0.6W', '1D + 0.75L + 0.525S + 0.45W', '0.6D + 0.6W'])
  assert.deepEqual(rows(['D', 'S', 'W'], '7-16', 'ASD'), ['1D', '1D + 1S', '1D + 0.6W', '1D + 0.75S + 0.45W', '0.6D + 0.6W'])
  assert.ok(rows(['D', 'L', 'S', 'E'], '7-22', 'LRFD').includes('1.2D + 1L + 0.15S + 1E')); assert.ok(rows(['D', 'L', 'S', 'E'], '7-22', 'ASD').includes('1D + 0.75L + 0.1S + 0.525E'))
  assert.deepEqual(rows(['D', 'S'], '7-22', 'deflection'), ['1D + 0.7S'])
  const only = asceCombinations(['D', 'L', 'Lr', 'E'], '7-10').map(F.combinationName).filter(n => !asceCombinations(['D', 'L', 'Lr', 'E'], '7-16').map(F.combinationName).includes(n))
  assert.deepEqual(only, ['1D + 0.75L + 0.75Lr + 0.525E', '1D + 0.75L + 0.75Lr − 0.525E'])
  const form = F.defaultForm(); form.combinationCode = '7-22'; assert.ok(isPreset(form))
  F.toggleCase(form, 'S'); assert.deepEqual(form.combinations, asceCombinations(['D', 'L', 'S', 'W'], '7-22'))
})
test('product load takes the factor of dead load and is left out once where dead load resists uplift', () => {
  const rows = method => asceCombinations(['D', 'L', 'P', 'W']).filter(c => c.method === method).map(F.combinationName)
  assert.deepEqual(rows('LRFD'), ['1.4D + 1.4P', '1.2D + 1.6L + 1.2P', '1.2D + 1L + 1.2P + 1W', '0.9D + 0.9P + 1W', '0.9D + 1W'])
  assert.deepEqual(rows('ASD'), ['1D + 1P', '1D + 1L + 1P', '1D + 1P + 0.6W', '1D + 0.75L + 1P + 0.45W', '0.6D + 0.6P + 0.6W', '0.6D + 0.6W'])
  assert.deepEqual(rows('deflection'), ['1D + 1L + 1P', '1D + 1P + 0.42W'])
  for (const e of ['7-10', '7-16', '7-22']) for (const c of asceCombinations(F.CASES, e)) assert.ok(c.P === c.D || (c.P === 0 && c.D < 1 && (c.W || c.E)), JSON.stringify(c))
})
const overhung = () => { const form = F.defaultForm(); form.overhangs = { left: { length: 1200, braces: '' }, right: { length: 900, braces: '900' } }; return form }
test('overhangs: length, braces, loads and self weight reach the analysis in balance', () => {
  const form = overhung(); assert.equal(F.formProblem(form), null)
  form.loadItems.push(F.newLoad('L', 2, { type: 'POINT', x1: -1000 }), F.newLoad('L', 1, { x1: -500, x2: 500 }))
  assert.deepEqual(F.beamRange(form), { start: -1200, end: 18900 })
  assert.deepEqual(F.bracePositions(form), [3200, 5200, 9200, 11200, 15200, 17200, 20100])
  assert.deepEqual(F.loadComponents(form, 'L', 'WEB'), { lines: [{ x1: 0, x2: 20100, w1: 0.6, w2: 0.6 }, { x1: 700, x2: 1700, w1: 1, w2: 1 }], points: [{ x: 200, P: 2, N: 50 }] })
  const r = F.calculate(form); const c = r.analysis.ASD.combinations[1] // D + L
  const area = F.grossProperties(F.buildSection(form.section)).A
  const total = 0.9 * 20100 + 1000 + 2000 + area * F.UNIT_WEIGHT * (20100 + 4 * 600)
  assert.ok(Math.abs(c.reactions.reduce((a, q) => a + q.R, 0) - total) < 1e-3 * total)
  form.overhangs.left.length = null; assert.deepEqual(F.formProblem(form), { code: 'overhang', side: 'left' })
  form.overhangs.left.length = 800; assert.equal(F.formProblem(form).code, 'load')
  form.loadItems.splice(-2); form.overhangs.left.braces = '900'; assert.deepEqual(F.formProblem(form), { code: 'overhangBraces', side: 'left' })
})
test('an overhang lowers the span moment under full load', () => {
  const peak = left => { const form = F.defaultForm(); F.setScheme(form, 'SIMPLE'); form.overhangs.left.length = left; return F.calculate(form).analysis.ASD.combinations[1].extrema.M.max.value }
  assert.ok(peak(1500) < 0.9 * peak(0))
})
test('design at a chosen place repeats the checks of the calculation', () => {
  const form = overhung(); const r = F.calculate(form)
  for (const method of ['LRFD', 'ASD']) {
    const worst = worstByCombination(r[method]); assert.equal(Math.max(...Object.values(worst).map(c => c.ratio)), r[method].maxRatio)
    r.analysis[method].combinations.forEach(({ id }, index) => {
      const c = worst[id]; const d = designAt({ form, method, index, x: c.x + 0.4 })
      assert.equal(d.combination, id)
      const same = d.checks.find(q => q.check === c.check); assert.ok(Math.abs(same.ratio - c.ratio) < 1e-3 * c.ratio, `${id} ${same.ratio} ${c.ratio}`)
    })
  }
  const support = designAt({ form, method: 'ASD', index: 1, x: 7200.3 })
  assert.equal(support.support, 1); assert.equal(support.forces.length, 2); assert.ok(support.checks.some(c => c.check === 'webCrippling'))
  const between = designAt({ form, method: 'ASD', index: 1, x: 4321 })
  assert.equal(between.x, 4321); assert.equal(between.support, null); assert.equal(between.forces.length, 1); assert.deepEqual(between.checks.map(c => c.check), ['flexure', 'shear', 'bendingShear'])
  const tip = designAt({ form, method: 'ASD', index: 1, x: 0 }); assert.equal(tip.x, 0); assert.ok(Math.abs(tip.forces[0].M) < 1e-3)
})
test('the envelope of M and V holds every combination, with both sides of a jump', () => {
  const form = overhung(); form.loadItems.push(F.newLoad('L', 5, { type: 'POINT', x1: 3000 })); const r = F.calculate(form)
  for (const method of ['LRFD', 'ASD']) {
    const runs = r.analysis[method].combinations; const [max, min] = envelopeTraces(runs)
    for (const key of ['M', 'V']) {
      const [high, low] = [Math.max(...runs.map(c => c.extrema[key].max.value)), Math.min(...runs.map(c => c.extrema[key].min.value))]
      assert.ok(Math.abs(Math.max(...max.map(p => p[key])) - high) < 1e-6 * high); assert.ok(Math.abs(Math.min(...min.map(p => p[key])) - low) < 1e-6 * -low)
      for (const c of runs) for (const s of c.stations) {
        const at = t => t.filter(p => Math.abs(p.x - s.x) < 1e-2); const [a, b] = [at(max), at(min)]
        for (const [side, i] of [['left', 0], ['right', -1]]) { assert.ok(a.at(i)[key] >= s[side][key] - 1e-3); assert.ok(b.at(i)[key] <= s[side][key] + 1e-3) }
      }
    }
    assert.equal(max.filter(p => Math.abs(p.x - 4200) < 1e-2).length, 2) // shear jump under the point load
    // All combinations at one place: the worst of the single ones, and the extremes of their forces.
    const every = designAt({ form, method, index: -1, x: 7200 }); const single = runs.map((_, index) => designAt({ form, method, index, x: 7200 }))
    assert.equal(every.combination, null)
    for (const c of every.checks) assert.ok(Math.abs(c.ratio - Math.max(...single.flatMap(d => d.checks.filter(q => q.check === c.check).map(q => q.ratio)))) < 1e-9)
    assert.ok(Math.abs(every.envelope.V.max.value - Math.max(...single.flatMap(d => d.forces.map(q => q.V)))) < 1e-3)
  }
})

test('optimiser: beams whose entered section passes always get an answer', () => {
  const rows = standardSections()
  const run = (edit, name, method = 'ASD') => {
    const form = F.defaultForm(); edit(form)
    form.spanSections = form.spans.map(() => ''); form.section = { ...rows.find(r => r.name === name).section }
    const own = F.calculate(form, rows); assert.equal(own[method].verdict, 'PASS'); assert.equal(own.deflection.verdict, 'PASS')
    const family = F.sectionFamilies(rows, form.section.type).find(f => f.sections.some(s => s.id === name))
    const s = F.searchLightest(structuredClone(F.searchArguments(form, rows, method, { ...F.defaultSearch(), type: form.section.type, families: [family.id] })))
    let step = s.next(); while (!step.done) step = s.next()
    return step.value
  }
  const beam = (spans, laps, L, W, braces) => f => { f.spans = spans; f.laps = laps.map(v => ({ left: v, right: v })); f.braces = braces.map(count => ({ count, positions: '' })); f.loadItems[1].w = L; f.loadItems[2].w = W }
  // No laps: the long span fails at the thickest section beside thin neighbours and passes once they grow too.
  assert.equal(run(f => { F.setScheme(f, 'CONTINUOUS', rows); beam([6000, 6000, 9000], [600, 600], 0.6, -1.6, [1, 3, 2])(f); f.overhangs.left.length = f.overhangs.right.length = 1000 }, 'C200x75x3', 'LRFD').status, 'COMPUTED')
  // Laps longer than the largest share of the span.
  assert.equal(run(beam([5000, 5000, 9500, 6000], [800, 800, 1500], 0.3, -0.5, [1, 2, 0, 2]), 'Z200x72x78x2.4').status, 'COMPUTED')
  assert.equal(run(beam([8500, 8500, 7500, 6000], [1500, 500, 800], 0.6, -1.5, [0, 1, 3, 0]), 'Z300x72x78x3').status, 'COMPUTED')
})

test('optimiser: the entered arrangement is checked when its section is unsaved or outside the chosen shapes', () => {
  const rows = standardSections()
  const find = (form, more) => { const s = F.searchLightest(structuredClone(F.searchArguments(form, rows, 'ASD', { ...F.defaultSearch(), ...more }))); let step = s.next(); while (!step.done) step = s.next(); return step.value }
  const beam = (section, load) => { const f = F.defaultForm(); f.section = section; f.spans = [8000, 8000, 8000]; f.laps = [1000, 1000].map(v => ({ left: v, right: v })); f.loadItems[1].w = load; return f }
  const thick = { ...F.defaultSection('Z'), depth: 300, flangeTop: 72, flangeBottom: 78, lipTop: 25, lipBottom: 25, thickness: 3.5 }
  const shapes = [F.sectionFamilies(rows, 'Z')[0].id]
  const unsaved = beam(thick, 5); assert.equal(F.calculate(unsaved, rows).ASD.verdict, 'PASS')
  const own = find(unsaved, { families: shapes }); assert.equal(own.status, 'COMPUTED', own.reason)
  assert.equal(own.selected.source, 'ENTERED'); assert.deepEqual(own.selected.sections, Array(3).fill(F.suggestedName(thick)))
  // Another option can be used first; the entered one then comes back with its own dimensions and laps.
  const before = F.enteredState(unsaved); const page = structuredClone(unsaved)
  F.applyArrangement(page, { sections: Array(3).fill('Z200x62x68x3'), laps: [300, 300].map(v => ({ left: v, right: v })) }, rows)
  F.applyArrangement(page, own.selected, rows, before); assert.deepEqual(page, unsaved)
  const ready = find(beam({ ...rows.find(r => r.name === 'Z300x72x78x3').section }, 3), { families: shapes })
  assert.deepEqual([ready.selected.source, ready.selected.sections[0]], ['ENTERED', 'Z300x72x78x3'])
  const over = find(beam(thick, 6), { families: shapes }); assert.equal(over.status, 'NO_SOLUTION')
  assert.equal(over.closest.source, 'ENTERED'); assert.ok(over.closest.maxRatio > 1 && over.closest.maxRatio < 1.2)
})
