// Calculations kept with a project item and the one report made of them.
import assert from 'node:assert/strict'
import test from 'node:test'
import { CALCULATORS as WIND, defaults as windDefaults } from '../../../standards/wind/index.mjs'
import { CALCULATORS } from '../../../steel-connections/modules/index.mjs'
import { compute, defaults } from '../../../steel-connections/modules/base.mjs'
import { buildWindReport } from '../src/wind/report.js'
import { buildModuleReport } from '../src/connections/module-report.js'
import { nameOf } from '../src/connections/catalog.js'
import { calculate, defaultForm } from '../src/connections/end-plate-form.js'
import { buildReport as endPlateReport } from '../src/connections/end-plate-report.js'
import { calcRecord, slotOf } from '../src/projects/calc-record.js'
import { documentsOf, safeDocument } from '../src/projects/documents.js'
import { buildItemReport, fieldText, joinParts } from '../src/projects/item-report.js'
import { packPayload, unpackPayload } from '../src/projects/payload.js'
import { itemSections, projectSections } from '../../../standards/project/fields.mjs'

const project = { name: 'Nhà máy A', data: { name_en: 'Plant A', wind_place: 'wind-p01-43-5-0', wind_terrain: 'B', wind_risk: 'II', topography: 'none', method: 'LRFD', mat_section: 'astm_a36' } }
const item = { kind: 'steel', name: 'Nhà xưởng', data: { D: 60, W: 30, he: 8, roof: 'gable', slopeBy: 'percent', percent: 10, LR_by: 'value', LR_q: 0.3, LR_source: 'TCVN 2737' } }
const wind = documentsOf(buildWindReport, { calculator: WIND['cladding-low-rise'], form: windDefaults(WIND['cladding-low-rise']), view: {} })
const base = CALCULATORS.moment_base; const form = defaults(base)
const calc = calcRecord({ name: 'Chân cột trục A', titles: nameOf('moment_base'), ratio: compute(base, form).governing.ratio, verdict: compute(base, form).verdict, basis: { sap: 2 }, project: { form }, build: buildModuleReport, source: { calculator: base, form, view: {} } })
const parts = [{ key: 'loads/wind/cladding-low-rise', titles: ['Gió lên bao che mái', 'Roof cladding'], revision: 1, changed: [], document: wind }, { key: 'loads/wind/cladding-low-rise', titles: ['Gió lên bao che tường', 'Wall cladding'], revision: 2, changed: [], document: structuredClone(wind) },
  { key: 'steel/connection/moment-base', titles: calc.meta.titles, revision: 3, ratio: calc.meta.ratio, verdict: calc.meta.verdict, changed: [['nội lực', 'forces']], document: calc.payload.report }]

test('the place of a calculation follows its module and name, and the server accepts it', () => {
  const shape = /^[a-z0-9][a-z0-9_-]{0,79}$/; const a = slotOf('steel/connection/moment-base', 'Chân cột trục A')
  assert.match(a, /^moment-base-chan-cot-truc-a-/); assert.equal(slotOf('steel/connection/moment-base', ' chân cột trục a '), a); assert.notEqual(slotOf('steel/connection/moment-base', 'Chăn cột trục A'), a); assert.notEqual(slotOf('steel/connection/simple-base', 'Chân cột trục A'), a)
  for (const name of ['柱脚', 'x'.repeat(200), '--', 'Đầu kèo / cột (1)']) assert.match(slotOf('steel/connection/beam-column-joint', name), shape)
  assert.equal(calc.meta.titles[1].includes(nameOf('moment_base')[1]), true); assert.ok(JSON.stringify(calc.meta).length < 32768)
})
test('the report holds every stored line unchanged, numbered by chapter, in the language asked for', () => {
  const d = documentsOf(buildItemReport, { project, item, parts })
  for (const locale of ['vi', 'en']) {
    const safe = safeDocument(d[locale]); const blocks = safe.blocks; assert.deepEqual(blocks.filter(b => b.chapter).map(b => b.number), ['1', '2', '3', '4']); assert.equal(blocks[0].number, '')
    const own = safeDocument(calc.payload.report[locale]).blocks; assert.deepEqual(blocks.filter(b => b.number.startsWith('4.')).map(b => [b.heading, b.lines]), own.map(b => [b.heading, b.lines])); assert.equal(blocks.at(-1).number, `4.${own.length}`)
    assert.equal(blocks.filter(b => b.number.startsWith('3.')).length, wind[locale].blocks.length, 'one cladding calculation for roof and wall is one chapter')
    const list = blocks[0].lines[0].rows; assert.equal(list.length, 4); assert.equal(list[2][2], '1, 2'); assert.equal(list[3][3].ratio, calc.meta.ratio); assert.match(list[3][4], locale === 'vi' ? /cần tính lại/ : /calculate again/)
    assert.ok(!/undefined|NaN|\[object/.test(JSON.stringify(safe)))
  }
  const text = JSON.stringify(d.vi.blocks); for (const k of ['ASTM A36', 'Tất cả các quận', '60 m', '0,3']) assert.ok(text.includes(k), k); assert.match(d.en.title, /Plant A/); assert.equal(joinParts(parts).length, 2)
  assert.equal(buildItemReport({ project: { name: 'B', data: {} }, item: { kind: 'rc', name: 'C', data: {} }, parts: [] }).blocks.length, 2)
})
test('every kind of field has a readable value', () => {
  const all = [...projectSections, ...itemSections('steel')].flatMap(s => s.fields); const by = key => all.find(f => f.key === key)
  assert.equal(fieldText(by('roof'), 'gable', 'en').length > 3, true); assert.equal(fieldText(by('hasWalls'), true, 'vi'), 'Có'); assert.equal(fieldText(by('he'), 8.5, 'vi'), '8,5 m'); assert.equal(fieldText(by('he'), undefined, 'vi'), '')
})
test('an end-plate report can be kept too', () => {
  const f = defaultForm(); const r = calculate(f); const k = calcRecord({ name: 'Kèo', titles: nameOf('extended_end_plate'), ratio: r.governing?.ratio, verdict: r.verdict, project: {}, build: endPlateReport, source: { form: f } }); assert.ok(safeDocument(k.payload.report.en).blocks.length > 3)
})
test('a large payload is packed and comes back the same; an oversized one is refused', async () => {
  const report = documentsOf(buildItemReport, { project, item, parts }); const packed = await packPayload({ report }); assert.equal(typeof packed.gzip, 'string'); assert.ok(packed.gzip.length < JSON.stringify({ report }).length / 4); assert.deepEqual(await unpackPayload(packed), JSON.parse(JSON.stringify({ report })))
  const small = { a: 1 }; assert.equal(await packPayload(small), small); assert.equal(await unpackPayload(small), small); await assert.rejects(unpackPayload(await packPayload({ a: 'x'.repeat(90 * 1024 * 1024) })))
})
