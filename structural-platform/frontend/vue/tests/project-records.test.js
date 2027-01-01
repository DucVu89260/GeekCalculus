import test from 'node:test'
import assert from 'node:assert/strict'
import { CALCULATORS, compute, defaults } from '../../../standards/wind/index.mjs'
import { buildWindReport } from '../src/wind/report.js'
import { documentsOf, safeDocument } from '../src/projects/documents.js'
import { projectRequest } from '../src/projects/local-store.js'
import { shared } from '../src/projects/summary.js'
import { basisOf, calculatorsFor, differences, meanHeight, slotsOf, windInput } from '../src/projects/wind-input.js'

const project = { wind_place: 'wind-p01-43-5-0', wind_terrain: 'B', wind_risk: 'II', topography: 'none' }
const item = { D: 60, W: 30, he: 8, roof: 'gable', slopeBy: 'percent', percent: 10, overhang: 0, enclosure: 'enclosed', hasWalls: true }

test('the item fills a calculator: width and length, slope, V and exposure', () => {
  const c = CALCULATORS['low-rise-envelope']; const { form, vietnam, missing } = windInput(c, project, item)
  assert.deepEqual([form.D, form.W, form.he, form.slopeBy, form.percent, form.overhang], [30, 60, 8, 'percent', 10, false]); assert.equal(form.V, shared(project).V); assert.equal(form.exposure, 'C'); assert.deepEqual(missing, [])
  const result = compute(c, { ...defaults(c), ...form }); assert.equal(result.status, 'COMPUTED')
  // The same building typed by hand.
  assert.deepEqual(result.main, compute(c, { ...defaults(c), D: 30, W: 60, he: 8, slopeBy: 'angle', theta: Math.atan(0.1) * 180 / Math.PI, V: form.V, exposure: 'C' }).main)
  const own = windInput(c, project, { ...item, risk: 'III', exposure: 'D' }); assert.equal(vietnam.terrain, 'B'); assert.equal(own.vietnam.terrain, 'A'); assert.equal(own.vietnam.risk, 'III'); assert.equal(own.form.exposure, 'D')
  assert.deepEqual(windInput(c, {}, {}).missing, ['V', 'exposure', 'topography', 'roof', 'W', 'D', 'slope', 'he', 'enclosure'])
})
test('every value given to a calculator is one of its own, for every roof', () => {
  for (const roof of ['gable', 'mono', 'hip', 'flat', 'mansard', 'multispan', 'sawtooth', 'stepped', 'dome', 'arched', 'free-mono', 'free-pitched', 'free-trough']) for (const he of [8, 30]) {
    const data = { ...item, roof, he, spans: 2 }
    for (const slot of slotsOf(data)) for (const id of calculatorsFor(data, slot)) { const c = CALCULATORS[id]; assert.ok(c, id); assert.equal((c.group === 'cladding'), slot !== 'mwfrs'); const { form } = windInput(c, project, data); for (const [k, v] of Object.entries(form)) assert.ok(k in defaults(c) && v !== undefined && !Number.isNaN(v), `${id} ${k}`) }
  }
  assert.equal(windInput(CALCULATORS['cladding-low-rise'], project, { ...item, roof: 'multispan', spans: 3 }).form.D, 10)
})
test('the mean roof height is the eave height up to 10 degrees', () => {
  assert.equal(meanHeight(item), 8); assert.equal(meanHeight({ ...item, percent: 20 }), 9.5); assert.equal(meanHeight({ ...item, roof: 'mono', percent: 20 }), 11); assert.equal(meanHeight({ ...item, roof: 'free-mono', percent: 20 }), 11); assert.equal(meanHeight({}), null)
})
test('a stored result is out of date when the item changes or when it was typed differently', () => {
  const c = CALCULATORS['low-rise-envelope']; const { form } = windInput(c, project, item); const basis = basisOf(form, { ...defaults(c), ...form })
  assert.deepEqual(differences(basis, form), []); assert.deepEqual(differences(basis, windInput(c, project, { ...item, he: 9 }).form), [{ key: 'he', saved: 8, now: 9 }])
  assert.deepEqual(differences(basisOf(form, { ...form, V: 45 }), form).map(d => d.key), ['V'])
})
test('a stored report prints the same and lets nothing else through', () => {
  const c = CALCULATORS['cladding-low-rise']; const d = documentsOf(buildWindReport, { calculator: c, form: defaults(c), view: {} }).en; const safe = safeDocument(d)
  const shown = b => b.lines.map(l => (l.kind === 'table' ? [l.head, l.rows] : l.kind === 'figure' ? [l.width, l.height, l.shapes, l.title] : [l.label, l.formula, l.numbers, l.value, l.clause].map(k => k ?? '')))
  assert.deepEqual(safe.blocks.map(shown), d.blocks.map(shown))
  const bad = safeDocument({ title: 'x', blocks: [{ heading: 1, lines: [{ kind: 'figure', width: 1, height: 1, title: '', shapes: [['script', {}, 'alert(1)'], ['rect', { onclick: 'x', href: 'javascript:1', x: 1, innerHTML: '<b>' }], ['foreignObject', {}]] }, { kind: 'html', value: '<b>' }, null, { kind: 'text', value: { a: 1 } }] }, null] })
  assert.deepEqual(bad.blocks[0].lines, [{ kind: 'figure', title: '', width: 1, height: 1, shapes: [['rect', { x: 1 }]] }, { kind: 'text', value: '' }]); assert.equal(safeDocument('x'), null)
})
test('the browser store keeps revisions like the server', () => {
  const map = new Map(); const storage = { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }
  const call = (method, path, body = {}) => projectRequest({ storage, key: 'p', user: { id: 'u', role: 'user', name: 'U' }, method, path, body, page: 1, fail: status => { throw Object.assign(new Error(), { status }) } }).data
  const { id } = call('POST', '', { name: 'P' }); const itemId = call('POST', `/${id}/items`, { name: 'A', kind: 'steel' }).items[0].id; const url = `/${id}/items/${itemId}/records`
  const record = { kind: 'wind', slot: 'mwfrs', module: 'loads/wind/low-rise-envelope', title: 'T', meta: {}, payload: { a: 1 } }
  call('POST', url, record); const rows = call('POST', url, record); assert.deepEqual(rows.map(r => r.revision), [2, 1]); assert.equal(rows[0].payload, undefined); assert.deepEqual(call('GET', `${url}/${rows[1].id}`).payload, { a: 1 })
  assert.equal(call('DELETE', `${url}/${rows[0].id}`).length, 1); assert.equal(call('POST', url, record)[0].revision, 3)
  const copy = call('POST', '/import', call('GET', `/${id}/export`)); assert.deepEqual(call('GET', `/${copy.id}/items/${copy.items[0].id}/records`).map(r => r.revision), [1])
  for (const bad of [{ kind: 'x' }, { slot: '../a' }, { payload: [] }, { title: '' }]) assert.throws(() => call('POST', url, { ...record, ...bad }), e => e.status === 422)
  const report = call('POST', url, { ...record, kind: 'report', slot: 'item' }).find(r => r.kind === 'report'); assert.throws(() => call('DELETE', `${url}/${report.id}`), e => e.status === 422)
})
