import assert from 'node:assert/strict'
import test from 'node:test'
import registry from '../../../connection-catalog/connection-registry.json' with { type: 'json' }
import { CALCULATORS } from '../../../steel-connections/modules/index.mjs'
import { compute, defaults } from '../../../steel-connections/modules/base.mjs'
import { GROUP_TEXT, buildModuleReport, groupsOf } from '../src/connections/module-report.js'
import { choose, pickersOf } from '../../../steel-connections/modules/library.mjs'
import { makeProject, openProject, parseProject } from '../src/connections/module-projects.js'

test('the catalogue and the calculators agree', () => {
  const listed = registry.connections.filter(c => c.status === 'calculation_available' && c.id !== 'extended_end_plate').map(c => c.id)
  assert.deepEqual(listed.sort(), Object.keys(CALCULATORS).sort())
  for (const c of Object.values(CALCULATORS)) assert.ok(groupsOf(compute(c, defaults(c))).every(g => GROUP_TEXT[g.split('.').at(-1)]), c.id)
})
test('reports are complete in both languages', () => {
  for (const calculator of Object.values(CALCULATORS)) for (const locale of ['vi', 'en']) {
    const text = JSON.stringify(buildModuleReport({ calculator, form: defaults(calculator), locale }))
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${calculator.id} ${locale}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined, calculator.id)
  }
})
test('reports cite only the documents they use and explain their symbols', () => {
  const report = (id, method) => { const form = defaults(CALCULATORS[id]); form.method = method; const { blocks } = buildModuleReport({ calculator: CALCULATORS[id], form, locale: 'en' }); return h => JSON.stringify(blocks.find(b => b.heading === h)) }
  const tab = report('shear_tab', 'LRFD'); assert.match(tab('References'), /360-10.*Steel Construction Manual/); assert.doesNotMatch(tab('References'), /341|318|358/); assert.match(tab('Notation'), /φ/); assert.doesNotMatch(tab('Notation'), /Ω|h_\{ef\}/)
  assert.match(report('rbs', 'LRFD')('References'), /341-16.*358-16/); const anchor = report('headed_anchor', 'ASD'); assert.match(anchor('References'), /318-19/); assert.match(anchor('Notation'), /h_\{ef\}/); assert.match(report('purlin_girt_cleat', 'ASD')('References'), /S100-16/)
})
test('projects: round trip, foreign and edited files', () => {
  const calculator = CALCULATORS.shear_tab; const form = defaults(calculator); form.method = 'ASD'; form.cases.push({ name: 'x', ...Object.fromEntries(calculator.loads.map(([k]) => [k, 7])) })
  const file = JSON.stringify(makeProject({ calculator, name: ' A ', form, savedAt: '' }))
  assert.deepEqual(parseProject(calculator, file), { name: 'A', form: { ...form, library: {} } }); assert.equal(parseProject(CALCULATORS.double_angle_shear, file), null); assert.equal(parseProject(calculator, '{'), null)
  const p = JSON.parse(file); p.form.bolt.grade = 7; p.form.edition = '360-22'; p.form.cases[0].V = 'x'
  const q = openProject(calculator, p); assert.equal(q.form.bolt.grade, form.bolt.grade); assert.equal(q.form.edition, '360-10'); assert.equal(q.form.cases[0].V, 0)
})

test('a chosen grade is saved, opened and named in the report until one of its values is edited', () => {
  const calculator = CALCULATORS.bolt_group; const form = defaults(calculator); form.library = {}; const p = pickersOf(calculator).find(k => k.id === 'plate.steel'); choose(calculator, form, p, 'vn_s275_t16')
  const back = parseProject(calculator, JSON.stringify(makeProject({ calculator, name: 'A', form, savedAt: '' }))).form
  assert.deepEqual(back.library, { 'plate.steel': 'vn_s275_t16' }); assert.deepEqual([back.plate.Fy, back.plate.Fu], [275, 410])
  const named = (f, locale) => JSON.stringify(buildModuleReport({ calculator, form: f, locale })).includes(p.groups.flatMap(g => g.items).find(i => i.code === 'vn_s275_t16')[locale === 'vi' ? 'name' : 'en'])
  for (const locale of ['vi', 'en']) assert.ok(named(back, locale), locale)
  back.plate.Fy = 270; assert.ok(!named(back, 'vi'))
  const bad = makeProject({ calculator, name: 'A', form, savedAt: '' }); bad.form = { ...bad.form, library: { 'plate.steel': 7, other: 'x' } }; assert.deepEqual(openProject(calculator, bad).form.library, {})
})

test('a converted concrete class is explained in the report', () => {
  const calculator = CALCULATORS.simple_base; const report = code => { const form = defaults(calculator); form.library = {}; choose(calculator, form, pickersOf(calculator).find(p => p.id === 'conc.concrete'), code); return ['vi', 'en'].map(locale => JSON.stringify(buildModuleReport({ calculator, form, locale }))) }
  const [vi, en] = report('class:B25'); assert.match(vi, /quy đổi gần đúng từ cấp B25/); assert.match(en, /approximate conversion from class B25/); assert.doesNotMatch(report('en_c25_30')[1], /approximate conversion/)
})

test('the report shows the 3D model in the view chosen on the page, for every type', () => {
  const figures = (id, view) => buildModuleReport({ calculator: CALCULATORS[id], form: defaults(CALCULATORS[id]), view, locale: 'en' }).blocks.flatMap(b => b.lines).filter(l => l.kind === 'figure')
  const [flat, model] = figures('shear_tab', {})
  assert.equal(figures('shear_tab', {}).length, 2); assert.equal(model.title, '3D model of the connection, mm'); assert.ok(flat.shapes.length > 0 && model.shapes.length > 50)
  assert.notDeepEqual(figures('shear_tab', { az: 20, el: 40 })[1].shapes, model.shapes)
  for (const id of Object.keys(CALCULATORS)) assert.equal(figures(id, {}).length, id === 'simple_base' ? 5 : 2, id) // and the 3D view of the top legs, two sketches of the bars around the anchors
})

test('a saved expansion anchor project without the library fields opens as manual input', () => {
  const calculator = CALCULATORS.expansion_anchor
  const old = { format: makeProject({ calculator, name: 'x', form: defaults(calculator) }).format, version: 1, connection: 'expansion_anchor', name: 'old', form: { method: 'LRFD', rod: { type: 'TORQUE', d: 12, hef: 70, category: '2', kc: 7 }, conc: { fc: 25 }, cases: [{ name: '1', N: 5, V: 1, M: 0 }] } }
  const opened = openProject(calculator, old).form; assert.equal(opened.rod.product, ''); assert.equal(opened.rod.Nsa, 0); assert.equal(opened.rod.noPullout, false); assert.equal(opened.rod.sleeve, false); assert.equal(opened.rod.d, 12)
  assert.equal(openProject(calculator, { ...old, form: { ...old.form, rod: { ...old.form.rod, product: 'UNKNOWN' } } }).form.rod.product, '')
  const kept = openProject(calculator, makeProject({ calculator, name: 'new', form: defaults(calculator) })).form; assert.equal(kept.rod.product, 'HSL3-M16'); assert.equal(kept.rod.Nsa, 125.4)
})

test('a file saved before the number of doubler plates was an input opens with two plates', () => {
  const calculator = CALCULATORS.rbs; const project = makeProject({ calculator, name: 'old', form: defaults(calculator), savedAt: '' })
  assert.equal(openProject(calculator, project).form.dp.n, '1')
  delete project.form.dp.n; assert.equal(openProject(calculator, project).form.dp.n, '2')
})

test('simple base: older files open with gauge and pitch, or ask for the number of bolts', () => {
  const c = CALCULATORS.simple_base; const open = rods => openProject(c, { format: 'geekcalculus-connection', version: 1, connection: 'simple_base', name: 'old', form: { plate: { N: 420, edge: 150, s: 130, rods }, conc: { cracked: true }, cases: [{ name: '1', N: 50, V: 5 }] } }).form
  const f = open(2); assert.deepEqual([f.plate.bolts, f.plate.g, f.plate.p, f.conc.state, f.cage.on], [4, 130, 120, 'CRACKED', false]); assert.equal(compute(c, f).status, 'COMPUTED')
  assert.deepEqual(compute(c, open(1)).missing, ['plate.bolts'])
})

test('simple base: the report explains the bars around the anchors, other calculators do not', () => {
  const title = /Reinforcement around the anchors/; const blocks = (id, change = () => {}) => { const form = defaults(CALCULATORS[id]); change(form); return buildModuleReport({ calculator: CALCULATORS[id], form, locale: 'en' }).blocks }
  const lines = blocks('simple_base').find(b => title.test(b.heading)).lines; assert.deepEqual([...new Set(lines.map(l => l.kind))].sort(), ['calc', 'figure', 'heading', 'table', 'text'])
  assert.match(JSON.stringify(lines.at(-1)), /Commentary, not mandatory.*Assumption of this software/); assert.match(JSON.stringify(blocks('simple_base').find(b => b.heading === 'Notation')), /ψ_\{r\}/)
  assert.ok(!blocks('simple_base', f => { f.cage.on = false }).some(b => title.test(b.heading))); assert.ok(!blocks('moment_base').some(b => title.test(b.heading)))
})
