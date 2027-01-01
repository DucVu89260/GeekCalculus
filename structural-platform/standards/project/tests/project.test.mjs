import test from 'node:test'
import assert from 'node:assert/strict'
import { changesOf, checkData, coordinatesOf, fieldsOf, itemSections, projectSections, slopeOf } from '../fields.mjs'
import { loadCases, loadPatterns, roofLive } from '../loads.mjs'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
const caseOf = (data, code) => loadCases(data).find(c => c.code === code)

test('field keys are unique and every condition names a field of the same form', () => {
  for (const sections of [projectSections, itemSections('steel'), itemSections('rc')]) {
    const keys = fieldsOf(sections).map(f => f.key); assert.equal(new Set(keys).size, keys.length)
    for (const f of fieldsOf(sections)) for (const key of Object.keys(f.show ?? {})) assert.ok(keys.includes(key), key)
  }
})
test('data is checked field by field and blanks are dropped', () => {
  const good = checkData(projectSections, { code: 'P1', lat: 10.5, client: '', lng: null, ec3: false })
  assert.deepEqual(good, { data: { code: 'P1', lat: 10.5, ec3: false }, errors: {} })
  const bad = checkData(projectSections, { lat: 91, lng: '106', method: 'X', nope: 1, map_url: 'javascript:alert(1)', code: 'a'.repeat(41), mat_bolt: 'a b' })
  assert.deepEqual(bad.errors, { lat: 'range', lng: 'type', method: 'option', nope: 'unknown', map_url: 'map', code: 'length', mat_bolt: 'type' })
  assert.equal(checkData(itemSections('steel'), { spans: 1.5 }).errors.spans, 'range')
  assert.equal(checkData(itemSections('steel'), { D_lines: [{ by: 'q', q: -1 }] }).errors.D_lines, 'lines')
  assert.equal(checkData(projectSections, { map_url: 'https://www.google.com.evil.example/maps' }).errors.map_url, 'map')
})
test('coordinates are read from links, the pin before the screen centre', () => {
  assert.deepEqual(coordinatesOf('https://www.google.com/maps/place/X/@10.1,106.1,17z/data=!3d10.2!4d106.2'), { lat: 10.2, lng: 106.2 })
  assert.deepEqual(coordinatesOf('https://www.google.com/maps/@10.1,106.1,17z'), { lat: 10.1, lng: 106.1 })
  assert.deepEqual(coordinatesOf('https://www.google.com/maps?q=10.3,106.3'), { lat: 10.3, lng: 106.3 })
  assert.deepEqual(coordinatesOf(' 10.776, 106.701 '), { lat: 10.776, lng: 106.701 })
  for (const text of ['https://maps.app.goo.gl/abc', '95, 10', '%E0%A4%A']) assert.equal(coordinatesOf(text), null)
})
test('slope is the same from angle, percent or ridge height', () => {
  const base = { roof: 'gable', W: 30, he: 8 }
  near(slopeOf({ ...base, slopeBy: 'percent', percent: 10 }).ridge, 9.5)
  near(slopeOf({ ...base, slopeBy: 'ridge', hr: 9.5 }).percent, 10)
  near(slopeOf({ ...base, slopeBy: 'angle', theta: 45 }).percent, 100)
  assert.equal(slopeOf({ ...base, slopeBy: 'ridge', hr: 9.5, spans: 2 }), null)
  assert.equal(slopeOf({ roof: 'gable' }), null)
})
test('each load case adds its own lines by zone', () => {
  const data = { D_self: true, D_lines: [{ by: 'q', q: 0.05, name: 'tôn' }, { by: 'q', q: 0.07 }], D_b: 8,
    MEDL_lines: [{ by: 't', t: 120, gamma: 25, zone: 'A' }, { by: 'q', q: 0.1, zone: 'A' }, { by: 'q', q: 1, zone: 'B' }], COL_lines: [{ by: 'q', q: null }] }
  near(caseOf(data, 'RDL').zones[0].q, 0.12); near(caseOf(data, 'RDL').zones[0].w, 0.96)
  const floor = caseOf(data, 'MEDL'); near(floor.zones[0].q, 3.1); assert.equal(floor.zones[1].q, 1); assert.equal(floor.zones[0].w, null)
  assert.equal(caseOf(data, 'COL').status, 'INPUT_REQUIRED'); assert.equal(caseOf(data, 'COL-S').status, 'EMPTY')
  assert.equal(caseOf({ D_self: true }, 'D').status, 'COMPUTED'); assert.deepEqual(caseOf(data, 'D').zones, [])
})
test('the load patterns carry the SAP2000 names; fields stored under the older names still count', () => {
  const data = { D_self: true, D_lines: [{ by: 'q', q: 0.1 }], COL1_lines: [{ by: 'q', q: 0.15 }], COL_lines: [{ by: 'q', q: 0.1, zone: 'A' }, { by: 'q', q: 0.3, zone: 'B' }] }
  const list = loadPatterns(data); assert.deepEqual(list.map(p => [p.code, p.sap, p.selfWeight, p.zones[0]?.q ?? null]), [['D', 'DEAD', 1, null], ['RDL', 'SUPER DEAD', 0, 0.1], ['COL-1', 'SUPER DEAD', 0, 0.1], ['COL-2', 'SUPER DEAD', 0, 0.3], ['COL-S', 'SUPER DEAD', 0, 0.15]])
  assert.deepEqual(loadPatterns({ COL_lines: [{ by: 'q', q: 0.1 }] }).map(p => p.code), ['COL']); assert.deepEqual(loadPatterns({}), [])
})
test('roof live load to ASCE 7-10 Eq. 4.8-1', () => {
  near(roofLive(10, 10).q, 0.96)
  near(roofLive(40, 10).q, 0.96 * 0.76)
  near(roofLive(60, 10).q, 0.58) // 0.96 · 0.6 = 0.576, raised to the lower limit
  near(roofLive(10, 50).q, 0.96 * 0.9)
  assert.equal(caseOf({ LR_by: 'asce', LR_At: 40 }, 'LR').status, 'INPUT_REQUIRED')
  near(caseOf({ LR_by: 'asce', LR_At: 40, roof: 'flat' }, 'LR').zones[0].q, 0.7296)
})
test('the change log names only the values that changed', () => {
  assert.deepEqual(changesOf({ a: 1, b: { x: 1, y: 2 } }, { b: { y: 2, x: 1 }, c: 3 }), { a: [1, null], c: [null, 3] })
})
