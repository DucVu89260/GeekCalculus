import assert from 'node:assert/strict'
import test from 'node:test'
import { WIND_BUILDINGS, WIND_GROUPS } from '../../../standards/asce7-10-wind-catalog.mjs'
import { CALCULATORS, defaults } from '../../../standards/wind/index.mjs'
import { buildWindReport, formats } from '../src/wind/report.js'
import { makeProject, openProject, parseProject } from '../src/wind/projects.js'
import { initialForm, keepForm, shareSpeed } from '../src/wind/site-data.js'
import { resolveModuleRoute } from '../src/modules.js'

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
test('projects: round trip, foreign and edited files', () => {
  const calculator = CALCULATORS['solid-sign']; const form = { ...defaults(calculator), B: 20, corner: true, exposure: 'D' }
  const file = JSON.stringify(makeProject({ calculator, name: ' A ', form, savedAt: '' }))
  assert.deepEqual(parseProject(calculator, file), { name: 'A', form }); assert.equal(parseProject(CALCULATORS['open-sign'], file), null); assert.equal(parseProject(calculator, '{'), null)
  const p = JSON.parse(file); Object.assign(p.form, { edition: '7-22', exposure: '<b>', B: 'x' }); const q = openProject(calculator, p).form; assert.equal(q.edition, '7-10'); assert.equal(q.exposure, 'C'); assert.equal(q.B, defaults(calculator).B)
})
test('derived parameters, conditions of use and SAP2000 loads are in the report', () => {
  const calculator = CALCULATORS['low-rise-envelope']; const form = { ...defaults(calculator), roof: 'gable', slopeBy: 'ridge', hr: 9, sap: true, sapCorners: 'each' }
  const vi = buildWindReport({ calculator, form, locale: 'vi' }); const en = buildWindReport({ calculator, form, locale: 'en' })
  const block = (r, heading) => r.blocks.find(b => b.heading === heading)
  assert.ok(block(vi, 'Thông số tính được').lines[0].rows.some(r => r[0] === 'q_{h}' && /kPa$/.test(r[2]))); assert.ok(block(en, 'Derived parameters').lines[0].rows.some(r => r[0] === 'GC_{pi}' && r[2] === '±0.180'))
  assert.ok(block(vi, 'Kiểm tra điều kiện áp dụng').lines[0].rows.every(r => r[4] === 'Đạt')); assert.equal(block(en, 'SAP2000 area loads').lines.filter(k => k.kind === 'table').length, 2)
  assert.doesNotMatch(JSON.stringify(en), /[ăđơưạảấầẩậắếềểệỉịọỏốồổộớờởợụủứừửựỳỵỷ]/i)
})
test('input is kept per user while the page is open, and a converted speed reaches the calculators', () => {
  const user = { id: 'a' }; keepForm(user, 'x', { V: 50, D: 12 }); assert.deepEqual(initialForm(user, 'x', { V: 1, D: 2 }), { V: 50, D: 12 }); assert.deepEqual(initialForm({ id: 'b' }, 'x', { V: 1, D: 2 }), { V: 1, D: 2 })
  shareSpeed(user, 54.12345); assert.deepEqual(initialForm(user, 'x', { V: 1, D: 2 }), { V: 54.123, D: 12 }); assert.deepEqual(initialForm(user, 'y', { D: 2 }), { D: 2 })
})
