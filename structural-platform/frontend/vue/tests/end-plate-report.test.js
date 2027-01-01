import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, defaultForm, makeProject, openProject, parseProject, propose, usualLibrary } from '../src/connections/end-plate-form.js'
import { steels } from '../../../materials/library.mjs'
import { CHECK_TEXT, DETAIL_TEXT, NOTE_TEXT, REASON_TEXT, buildReport } from '../src/connections/end-plate-report.js'

const forms = []
for (const type of ['4E', '4ES', '8ES']) for (const method of ['LRFD', 'ASD']) for (const plateModel of ['THICK', 'PRYING']) for (const continuity of [false, true]) for (const top of [null, 20, 400]) {
  const f = defaultForm(); Object.assign(f, { type, method, plateModel }); Object.assign(f.column, { continuity, top, bothSides: continuity, Mother: 50 }); if (plateModel === 'PRYING') f.plate.tp = 14
  f.cases.push({ name: 'W2', M: -300, V: 210, N: 60, Vc: 0 }); forms.push(f)
}
const strings = report => report.blocks.flatMap(b => [b.heading, ...b.lines.flatMap(l => [l.value, l.label, l.formula, l.numbers, l.clause, ...(l.head ?? []), ...(l.rows ?? []).flat().map(c => c?.value ?? c)])]).filter(v => v !== undefined)

test('the default form passes and every form gives a complete report in both languages', () => {
  assert.equal(calculate(defaultForm()).verdict, 'PASS')
  for (const form of forms) for (const locale of ['vi', 'en']) {
    const result = calculate(form)
    const report = buildReport({ form, locale })
    for (const k of result.checks) { assert.ok(CHECK_TEXT[k.id], k.id); if (k.reason) assert.ok(REASON_TEXT[k.reason], k.reason) }
    for (const d of result.detail) assert.ok(DETAIL_TEXT[d.id], d.id)
    for (const k of result.notes) assert.ok(NOTE_TEXT[k], k)
    for (const s of strings(report)) { assert.equal(typeof s, 'string'); assert.doesNotMatch(s, /undefined|NaN|\[\w+\]|Infinity/) }
    if (locale === 'en') for (const s of strings(report)) assert.doesNotMatch(s, /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i, s)
  }
})

test('the report states the governing ratio of the calculation', () => {
  const form = defaultForm(); const r = calculate(form)
  assert.ok(buildReport({ form, locale: 'en' }).blocks[0].lines[0].value.includes(r.governing.ratio.toFixed(3)))
})

test('missing input gives no report', () => { const f = defaultForm(); f.plate.tp = ''; assert.equal(calculate(f).status, 'INPUT_REQUIRED'); assert.equal(buildReport({ form: f }), null) })

test('projects survive a round trip and damaged files do not bring unknown values in', () => {
  const form = forms.at(-1)
  assert.deepEqual(parseProject(JSON.stringify(makeProject({ name: 'A', form, savedAt: '' }))).form, { ...JSON.parse(JSON.stringify(form)), library: { beam: '', column: '', plate: '', weld: '' } })
  const p = makeProject({ name: 'A', form, savedAt: '' }); p.form.type = 'X'; p.form.beam.d = '<b>'; p.form.bolt.d = 25; p.form.extra = 1; delete p.form.weld
  const o = openProject(p).form
  assert.equal(o.type, '4E'); assert.equal(o.beam.d, 600); assert.equal(o.bolt.d, 24); assert.equal(o.extra, undefined); assert.equal(o.weld.Fexx, 482)
  assert.equal(parseProject('{'), null); assert.equal(openProject({ ...p, format: 'other' }), null)
})

test('the chosen grades are saved and named in the report until a value is edited', () => {
  const form = { ...defaultForm(), library: usualLibrary() }; const name = steels.find(s => s.code === form.library.beam).en; const count = f => strings(buildReport({ form: f, locale: 'en' })).filter(s => s.startsWith(`${name}; F_{y`)).length
  const back = parseProject(JSON.stringify(makeProject({ name: 'A', form, savedAt: '' }))).form
  assert.deepEqual(back.library, form.library); assert.equal(count(back), 3); back.plate.Fy = 300; assert.equal(count(back), 2)
})

test('the proposal keeps the units of the form', () => { const f = defaultForm(); f.cases[0].M = 450; const n = propose(f); assert.equal(n.beam.d, 600); assert.ok(n.plate.tp >= 12); assert.ok(calculate(n).checks.filter(k => ['bolts', 'plate'].includes(k.group)).every(k => k.ratio <= 1)) })
