import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { memberLengths, sapDesign, segmentLayout } from '../src/sap/design.js'
import { assumptions, cbAt, stationBlock } from '../src/sap/ih-design.js'
import * as report from '../public/sap-steel-report.mjs'
import { cbF11 } from '../public/aisc360-10-verified-hi.mjs'

vm.runInThisContext(fs.readFileSync(new URL('../public/ih-sap-station.js', import.meta.url), 'utf8')); const block = stationBlock(globalThis.IhSapStation); const layout = job => segmentLayout(job, block)
test('both pages use one block for the SAP2000 station', () => {
  const page = fs.readFileSync(new URL('../public/hi-doubly-symmetric-aisc360-10.html', import.meta.url), 'utf8')
  assert.match(page, /<script src="\.\/ih-sap-station\.js"><\/script>/); for (const name of Object.keys(block)) assert.ok(!page.includes(`function ${name}(`), `${name} must not be copied into the page`)
})
const ratios = (value, program) => [18, 19, 20].map((item, i) => ({ item, status: 'ok', data: { Value: value[i], ProgDet: program } }))
const frame = { frame: '1', role: 'column', a: [0, 0, 0], b: [0, 0, 8], length_m: 8, point_i: 'a', point_j: 'b' }
test('lengths: SAP2000 ratios first, Lz = Ly, a missing ratio is an assumption', () => {
  const of = (o, more) => Object.values(memberLengths(frame, [frame], o, {}, {}, more)).map(k => [k.value, k.source])
  assert.deepEqual(of(ratios([1, 0.25, 0.5], false)), [[8, 'sap'], [2, 'sap'], [4, 'sap'], [2, 'minor']])
  assert.deepEqual(of(ratios([1, 0.25, 0.5], true))[1], [8, 'run'], 'not designed in SAP2000 yet'); assert.deepEqual(of(ratios([1, 0.25, 0.5], true), { designed: true })[1], [2, 'sap_auto'])
  assert.deepEqual(of(ratios([0, 0, 0], false))[2], [8, 'run'])
})
test('result of the SAP2000 steel design', () => {
  const summary = { status: 'ok', data: { NumberItems: 1, Ratio: [0.87], RatioType: [1], Location: [2.5], ComboName: ['ULS'], ErrorSummary: [''], WarningSummary: [''] } }
  assert.deepEqual(sapDesign({ status: 'ok', summary }, 'AISC 360-10'), { ratio: 0.87, combo: 'ULS', station: 2.5, type: 1, message: '', code: 'AISC 360-10' }); assert.equal(sapDesign({ status: 'not_designed', summary: {} }), null)
})
// M3 of a simply supported 8 m member under uniform load, stations every 0.5 m on one element.
const rows = Array.from({ length: 17 }, (_, i) => ({ record_id: String(i), frame: '1', case_kind: 'combination', output_case: 'U', step_type: '', step_num: 0, station: i / 2, station_m: i / 2, element: '1-1', element_station: i / 2, concurrency: 'concurrent', M3: 10 * (i / 2) * (8 - i / 2) }))
const review = { ...report, cbF11, dataset: { rows } }
const member = (faces = null) => ({ length: { value: 8, unit: 'm' }, unbraced_lengths: { ltb: { value: 8 } }, ends: { faces } })
test('Cb by F1-1 over the brace interval of the station', () => {
  assert.ok(Math.abs(cbAt(block, review, rows[8], member(), 8, 'F11').value - 1.136) < 1e-3); assert.equal(cbAt(block, review, rows[8], member(), 8, 'CONSERVATIVE').value, 1)
  // Lb = 4: moment triples from the end; quarter points 70, 120, 150 of 160.
  const half = 12.5 * 160 / (2.5 * 160 + 3 * 70 + 4 * 120 + 3 * 150); const at = cbAt(block, review, rows[4], member(), 4, 'F11'); assert.ok(Math.abs(at.value - half) < 1e-9); assert.equal(at.start, 0)
  assert.equal(cbAt(block, review, rows[12], member(), 4, 'F11').start, 4)
  for (const [lb, faces] of [[9, null], [8, { i: 0.3, j: 0.4, end: 7.6, clear: 7.3 }]]) { const cb = cbAt(block, review, rows[8], member(faces), lb, 'F11'); assert.equal(cb.value, 1); assert.ok(cb.reason[0]) }
})
test('nonprismatic segments cover the clear length', () => {
  const seg = (length, length_type) => ({ start_section: 'A', end_section: 'A', length, length_type }); const faces = { i: 0.5, j: 0.5, end: 7.5, clear: 7 }
  const job = (segments, total = 0) => ({ section_type: { key: 'nonprismatic' }, length: { value: 8 }, ends: { faces }, nonprismatic_segments: segments, nonprismatic_assignment: { status: 'ok', data: { sVarTotalLength: total, sVarRelStartLoc: 0 } } })
  assert.deepEqual(layout(job([seg(2, 2), seg(1, 1)])).map(s => [s.start_m, s.end_m]), [[0.5, 2.5], [2.5, 8]]); assert.deepEqual(layout(job([seg(3, 2), seg(4, 2)])).map(s => s.start_m), [0.5, 3.5])
  assert.throws(() => layout(job([seg(3, 2), seg(2, 2)])), /do not cover/); assert.deepEqual(layout(job([seg(3, 2), seg(4, 2)], 8)).map(s => s.start_m), [0.5, 3.5]); assert.equal(assumptions({ section_type: { key: 'i_wide_flange' } }, block).notes.length, 0)
})
