import test from 'node:test'
import assert from 'node:assert/strict'
import { projectRequest } from '../src/projects/local-store.js'
import { buildLoadReport, shared, windForm, windValues } from '../src/projects/summary.js'

const KEY = 'projects'
function client(user = { id: 'u', role: 'user', name: 'U' }, storage = memory()) {
  const fail = (status, message, errors = {}) => { throw Object.assign(new Error(message), { status, errors }) }
  return { storage, as: other => client(other, storage), call: (method, path = '', body = {}) => projectRequest({ storage, key: KEY, user, method, path, body: JSON.parse(JSON.stringify(body)), page: 1, fail }) }
}
function memory() { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) } }
const status = code => error => error.status === code

test('the browser store saves, checks, logs and refuses stale saves like the server', () => {
  const c = client(); const { id } = c.call('POST', '', { name: ' Nhà xưởng ' }).data
  assert.deepEqual(c.call('PATCH', `/${id}`, { version: 1, data: { lat: 10.5, client: '' } }).data.data, { lat: 10.5 })
  assert.throws(() => c.call('PATCH', `/${id}`, { version: 1, data: {} }), status(409))
  assert.throws(() => c.call('PATCH', `/${id}`, { version: 2, data: { lat: 91 } }), error => error.status === 422 && error.errors['data.lat'][0] === 'range')
  const item = c.call('POST', `/${id}/items`, { name: 'Nhà chính', kind: 'steel' }).data.items[0]
  const saved = c.call('PATCH', `/${id}/items/${item.id}`, { version: 1, data: { roof: 'gable' } }).data
  assert.equal(saved.items[0].version, 2); assert.deepEqual(c.call('GET', `/${id}/changes`).data.map(r => r.action), ['updated', 'created', 'updated', 'created'])
  assert.equal(c.call('GET').data[0].item_count, 1)
  assert.throws(() => c.as({ id: 'x', role: 'user' }).call('GET', `/${id}`), status(404)); assert.equal(c.as({ id: 'a', role: 'admin' }).call('GET').meta.total, 1)
  const file = c.call('GET', `/${id}/export`).data; const copy = c.call('POST', '/import', file).data
  assert.notEqual(copy.id, id); assert.deepEqual(c.call('GET', `/${copy.id}/export`).data, file)
  assert.equal(c.call('DELETE', `/${id}/items/${item.id}`).data.items.length, 0); c.call('DELETE', `/${id}`)
  assert.throws(() => c.call('GET', `/${id}`), status(404)); assert.equal(JSON.parse(c.storage.getItem(KEY)).length, 2)
})
test('a project stored by an earlier version opens', () => {
  const c = client(); c.storage.setItem(KEY, JSON.stringify([{ id: 'old', user_id: 'u', name: 'Cũ', status: 'draft', module: 'rc_beam', created_at: '2026-01-01', updated_at: '2026-01-01' }]))
  assert.deepEqual(c.call('GET', '/old').data.items, []); c.call('PATCH', '/old', { version: 1, name: 'Mới' })
  assert.equal(JSON.parse(c.storage.getItem(KEY))[0].module, 'rc_beam')
})
test('an item follows the project until it has its own value', () => {
  const form = { ...windForm({}), on: true, place: 'wind-p01-43-5-0', terrain: 'C', risk: 'II' }; const project = { ...windValues(form), method: 'LRFD' }
  assert.deepEqual(windForm(project), form); assert.equal(Object.values(windValues({ ...form, on: false })).filter(v => v !== undefined).length, 0)
  const base = shared(project); assert.equal(base.exposure, 'B'); assert.equal(base.years, 700); assert.ok(base.V > 40); assert.deepEqual(base.own, [])
  const own = shared(project, { risk: 'III', exposure: 'C', method: 'LRFD' }); assert.deepEqual(own.own, ['risk', 'exposure']); assert.equal(own.years, 1700); assert.ok(own.V > base.V)
})
test('the load report holds every case in both languages', () => {
  const item = { name: 'A', data: { D_self: true, MEDL_lines: [{ by: 't', t: 120, gamma: 25, name: 'BT', zone: 'Sàn' }], COL_lines: [{ by: 'q', q: null }], LR_by: 'asce', LR_At: 48, roof: 'flat' } }
  for (const locale of ['vi', 'en']) {
    const report = buildLoadReport({ project: { name: 'P', data: {} }, item, locale }); const text = JSON.stringify(report)
    assert.deepEqual(report.blocks[1].lines[0].rows.map(r => r[0]), ['D', 'RDL', 'MEDL', 'COL', 'COL-S', 'MELL', 'LR'])
    assert.ok(text.includes('4.8-1') && !text.includes('undefined') && !text.includes('NaN'))
  }
})
test('edits made one after the other are one log entry, and none when they cancel out', () => {
  const c = client(); const { id } = c.call('POST', '', { name: 'P' }).data; const actions = () => c.call('GET', `/${id}/changes`).data
  ;['A', 'AB', 'ABC'].forEach((code, i) => c.call('PATCH', `/${id}`, { version: i + 1, data: { code } })); assert.deepEqual(actions().map(r => r.action), ['updated', 'created']); assert.deepEqual(actions()[0].changes, { code: [null, 'ABC'] })
  c.call('PATCH', `/${id}`, { version: 4, data: {} }); assert.deepEqual(actions().map(r => r.action), ['created'])
})
