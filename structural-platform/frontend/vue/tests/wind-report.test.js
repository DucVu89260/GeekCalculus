import assert from 'node:assert/strict'
import test from 'node:test'
import { WIND_BUILDINGS, WIND_GROUPS } from '../../../standards/asce7-10-wind-catalog.mjs'
import { CALCULATORS, defaults } from '../../../standards/wind/index.mjs'
import { buildWindReport, formats } from '../src/wind/report.js'
import { makeProject, openProject, parseProject } from '../src/wind/projects.js'
import { initialForm, keepForm, shareSpeed } from '../src/wind/site-data.js'
import { resolveModuleRoute } from '../src/modules.js'

import { sapDefaults, sapLoads, sapRows, toInput } from '../../../standards/wind/index.mjs'
import { compute } from '../../../standards/wind/core.mjs'
import { sapWorkbook } from '../src/wind/sap-excel.js'
import { unzip } from '../../../standards/asce7-10-seismic-import.mjs'
test('every calculator has a card, a route and a complete report in both languages', () => {
  for (const calculator of Object.values(CALCULATORS)) {
    assert.ok(WIND_BUILDINGS.some(b => b.id === calculator.id && WIND_GROUPS.some(g => g.id === b.group))); assert.equal(resolveModuleRoute(`loads/wind/${calculator.id}`).tool.code, 'wind')
    for (const locale of ['vi', 'en']) {
      const text = JSON.stringify(buildWindReport({ calculator, form: defaults(calculator), locale }))
      assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${calculator.id} ${locale}`)
      if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined, calculator.id)
      else assert.doesNotMatch(text, /"(Table|Fig\.|Eq\.) /, calculator.id)
    }
  }
})
test('numbers: decimal comma in Vietnamese, brackets round negatives, clause numbers unchanged', () => {
  const step = { label: 'p', formula: '0.5q(GC_{p} − GC_{pi})', template: '0.5 · [q] · ([g] − 0.18)', vars: { q: 1.25, g: -0.9 }, value: -0.675, unit: 'kPa', clause: 'Eq. 27.4-1' }
  const vi = formats('vi').line(step); assert.equal(vi.numbers, '= 0,5 · 1,25 · ((−0,9) − 0,18)'); assert.equal(vi.value, '−0,675 kPa'); assert.equal(vi.clause, 'Công thức 27.4-1'); assert.equal(vi.formula, '0,5q(GC_{p} − GC_{pi})')
  const en = formats('en').line(step); assert.equal(en.numbers, '= 0.5 · 1.25 · ((−0.9) − 0.18)'); assert.equal(en.clause, 'Eq. 27.4-1')
  assert.equal(formats('vi').words(['Hệ số 1.8 theo 27.4-1 và 27.4.7', '']), 'Hệ số 1,8 theo 27.4-1 và 27.4.7')
})
import { EXPOSURE_OF, RETURN_YEARS, vietnamBasis, vietnamDefaults, vietnamForm } from '../../../standards/wind/vietnam-basis.mjs'
import { placeOf, placesOf, provinces } from '../src/wind/vietnam-places.js'
test('projects: round trip, foreign and edited files', () => {
  const calculator = CALCULATORS['solid-sign']; const form = { ...defaults(calculator), B: 20, corner: true, exposure: 'D' }
  const file = JSON.stringify(makeProject({ calculator, name: ' A ', form, savedAt: '' }))
  assert.deepEqual(parseProject(calculator, file), { name: 'A', form, vietnam: vietnamDefaults(), sap: sapDefaults(calculator.id) }); assert.equal(parseProject(CALCULATORS['open-sign'], file), null); assert.equal(parseProject(calculator, '{'), null)
  const p = JSON.parse(file); Object.assign(p.form, { edition: '7-05', exposure: '<b>', B: 'x' }); const q = openProject(calculator, p).form; assert.equal(q.edition, '7-10'); assert.equal(q.exposure, 'C'); assert.equal(q.B, defaults(calculator).B)
})
test('derived parameters, conditions of use and SAP2000 loads are in the report', () => {
  const calculator = CALCULATORS['low-rise-envelope']; const form = { ...defaults(calculator), roof: 'gable', slopeBy: 'ridge', hr: 9 }; const sap = { ...sapDefaults(calculator.id), on: true, edges: 'each' }
  const vi = buildWindReport({ calculator, form, sap, locale: 'vi' }); const en = buildWindReport({ calculator, form, sap, locale: 'en' })
  const block = (r, heading) => r.blocks.find(b => b.heading === heading)
  assert.ok(block(vi, 'Thông số tính được').lines[0].rows.some(r => r[0] === 'q_{h}' && /kPa$/.test(r[2]))); assert.ok(block(en, 'Derived parameters').lines[0].rows.some(r => r[0] === 'GC_{pi}' && r[2] === '±0.180'))
  assert.ok(block(vi, 'Kiểm tra điều kiện áp dụng').lines[0].rows.every(r => r[4] === 'Đạt')); assert.equal(block(en, 'SAP2000 loads').lines.filter(k => k.kind === 'table').length, 4)
  assert.doesNotMatch(JSON.stringify(en), /[ăđơưạảấầẩậắếềểệỉịọỏốồổộớờởợụủứừửựỳỵỷ]/i)
})
test('input is kept per user while the page is open, and a converted speed reaches the calculators', () => {
  const user = { id: 'a' }; const x = CALCULATORS['low-rise-envelope']; const y = CALCULATORS['solid-sign']
  keepForm(user, x, { ...defaults(x), V: 50, D: 12 }); assert.deepEqual(initialForm(user, x), { ...defaults(x), V: 50, D: 12 }); assert.deepEqual(initialForm({ id: 'b' }, x), defaults(x))
  shareSpeed(user, 54.12345); assert.deepEqual(initialForm(user, x), { ...defaults(x), V: 54.123, D: 12 }); assert.equal(initialForm(user, y).V, 54.123); shareSpeed(user, 60, '7-22'); assert.equal(initialForm(user, y).edition, '7-22')
})

test('QCVN 02:2022 step: speed, exposure, report and saved projects', () => {
  const hd = placesOf(provinces.find(p => p.name === 'Hải Dương').id).find(p => p.w0_daN_m2 === 125); const form = { ...vietnamDefaults(), on: true, place: hd.id }; const v = (more, p = hd) => vietnamBasis({ ...form, ...more }, p)
  const close = (a, b, e = 0.006) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`)
  // Values by hand: V20 = sqrt(125 / 0.0613) = 45.157 m/s = 162.57 km/h; R(20) = 0.90806, R(700) = 1.26360, R(1700) = 1.35233, R(3000) = 1.40912, R(300) = 1.17887, R(50) = 0.99969.
  close(v({}).V20 * 3.6, 162.57); close(v({}).V, 62.84); close(v({ method: 'factor' }).V, 62.54); close(v({ method: 'factor' }).kmh, 225.15); close(v({ method: 'v50' }).V, 63.20)
  close(v({ risk: 'I' }).V, 58.62); close(v({ risk: 'IV' }).V, 67.25); close(v({ risk: 'IV', edition: '7-16' }).V, 70.07); close(v({ risk: 'IV', edition: '7-22' }).V, 70.07); close(v({ life: 20 }).V, 62.84 * Math.sqrt(0.83), 0.01); close(v({ life: 20, method: 'v50' }).V, 63.2 * Math.sqrt(0.83), 0.01)
  assert.deepEqual(['A', 'B', 'C'].map(terrain => v({ terrain }).exposure), ['D', 'C', 'B']); assert.equal(v({}).exposure, EXPOSURE_OF.B); assert.equal(RETURN_YEARS['7-10'].IV, 1700)
  assert.equal(vietnamBasis(vietnamDefaults(), hd).status, 'OFF'); assert.deepEqual(v({}, null).missing, ['place']); assert.deepEqual(v({ method: 'factor', factor: null }).missing, ['factor'])
  assert.equal(v({}).notes.length, 2); assert.equal(v({ life: 20, edition: '7-22' }).notes.length, 3); assert.equal(vietnamBasis({ ...form, edition: '7-16' }, hd, '7-10').notes.length, 3); assert.equal(vietnamBasis({ ...form, edition: '7-16' }, hd, '7-16').notes.length, 2)
  const calculator = CALCULATORS['solid-sign']; const r = v({}); const input = { ...defaults(calculator), V: r.V, exposure: r.exposure }
  for (const locale of ['vi', 'en']) { const report = buildWindReport({ calculator, form: input, vietnam: form, place: placeOf(form.place), locale }); const b = report.blocks.find(k => /QCVN 02:2022/.test(k.heading)); assert.ok(b.lines.filter(k => k.kind === 'calc').length >= 6); assert.doesNotMatch(JSON.stringify(b), /undefined|NaN/); assert.match(JSON.stringify(report.blocks.at(-1)), /TCVN 2737:2023/) }
  assert.doesNotMatch(JSON.stringify(buildWindReport({ calculator, form: input, vietnam: vietnamDefaults(), locale: 'vi' })), /QCVN/)
  const file = JSON.stringify(makeProject({ calculator, name: 'A', form: input, vietnam: form, savedAt: '' })); assert.deepEqual(parseProject(calculator, file).vietnam, form)
  assert.deepEqual(vietnamForm({ on: 'yes', place: '<b>', life: 7, edition: '7-05', risk: 'V', method: 'x', factor: 'a', terrain: 'D' }), vietnamDefaults())
})

test('the SAP2000 workbook opens as a zip and holds the table from line 6', async () => {
  const calculator = CALCULATORS['low-rise-envelope']; const form = defaults(calculator); const sap = { ...sapDefaults(calculator.id), on: true }; const loads = sapLoads(calculator.id, toInput(calculator, form), compute(calculator, form).geometry, sap)
  const zip = await unzip(sapWorkbook(loads, { title: 'A & B', vi: true }))
  const sheet = await zip.text('xl/worksheets/sheet1.xml'); assert.match(sheet, /r="A6" s="1" t="inlineStr"><is><t xml:space="preserve">TABLE:  Area Loads - Uniform To Frame</); assert.match(sheet, /r="A9" t="inlineStr"><is><t xml:space="preserve">L1</); assert.doesNotMatch(sheet, /Gravity/); assert.match(sheet, /A &amp; B/); assert.equal(sheet.match(/<row /g).length, 5 + sapRows(loads).length)
  const tower = CALCULATORS['trussed-tower']; const joints = sapLoads(tower.id, toInput(tower, defaults(tower)), compute(tower, defaults(tower)).geometry, sapDefaults(tower.id)); const book = await unzip(sapWorkbook(joints, { title: 'T', vi: false })); const first = await book.text('xl/worksheets/sheet1.xml'); assert.match(first, /TABLE:  Joint Loads - Force</); assert.match(first, /r="A9" t="inlineStr"><is><t xml:space="preserve">TW0-1</); assert.match(first, /r="D9" s="2"><v>\d/); assert.match(await book.text('xl/worksheets/sheet2.xml'), />Joint</)
  const project = JSON.stringify(makeProject({ calculator, name: 'A', form, vietnam: vietnamDefaults(), sap, savedAt: '' })); assert.deepEqual(parseProject(calculator, project).sap, sap)
})
