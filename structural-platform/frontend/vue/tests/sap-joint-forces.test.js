// Several members of one joint joined by combination. The force rows are plain data here: no workbook is needed to make a book.
import test from 'node:test'
import assert from 'node:assert/strict'
import { CALCULATORS } from '../../../steel-connections/modules/index.mjs'
import { compute, defaults, write } from '../../../steel-connections/modules/base.mjs'
import { buildBook } from '../src/sap/force-book.js'
import { buildJointCases, endAtColumn, jointMembers, keepJointCases, stationOf } from '../src/sap/joint-forces.js'
import { envelopeCases } from '../src/connections/module-report.js'

const joint = CALCULATORS.beam_column_joint
const form = (change = {}) => { const f = defaults(joint); for (const [k, v] of Object.entries({ 'front.type': 'NONE', ...change })) write(f, k, v); return f }
const row = (frame, station, name, P, V2, M3, step = '', more = {}) => ({ frame, case: name, type: 'Combination', step, num: '', element: `${frame}-1`, station, elem: station, forces: { P, V2, V3: 0, T: 0, M2: 0, M3, ...more } })
const bookOf = forces => buildBook('model', { forces, sections: new Map([['C', 'C1'], ['R', 'RF1'], ['L', 'RF1'], ['N', 'CN1']]), connectivity: new Map([['C', { i: '1', j: '2', L: 5 }], ['R', { i: '9', j: '2', L: 6 }], ['L', { i: '2', j: '8', L: 6 }], ['N', { i: '7', j: '6', L: 2 }]]), joints: new Map() })
const ROWS = [
  row('C', 0, 'U1', -300, 40, 0), row('C', 4.6, 'U1', -290, 40, -180), row('R', 0, 'U1', -38, 2, 90), row('R', 5.8, 'U1', -40, 95, -200), row('L', 0.2, 'U1', -35, -80, -150), row('L', 6, 'U1', -35, 1, 60),
  row('C', 4.6, 'U2', -100, -15, 60), row('R', 5.8, 'U2', 12, -20, 80),
  row('C', 4.6, 'ENV', -290, -15, -180, 'Min'), row('C', 4.6, 'ENV', -100, 40, 60, 'Max'), row('R', 5.8, 'ENV', -40, -20, -200, 'Min'), row('R', 5.8, 'ENV', 12, 95, 80, 'Max'), row('L', 0.2, 'ENV', -35, -80, -150, 'Min'), row('L', 0.2, 'ENV', -35, -70, 30, 'Max'),
]
const book = bookOf(ROWS); const picks = { right: { frame: 'R', at: 'end' }, left: { frame: 'L', at: 'start' }, column: { frame: 'C', at: 'end' } }
const build = (names, f = form(), p = picks, b = book) => buildJointCases(joint, f, p, b.frames, names)

test('one combination gives simultaneous forces, with tension at the top flange positive', () => {
  const r = build(['U1']); const { combo, tail, envelope, ...loads } = r.rows[0]
  assert.deepEqual(loads, { MR: 200, VR: 95, NR: -40, ML: 150, VL: -80, NL: -35, VF: 0, VB: 0, Pc: -290, Vc: 40 }); assert.deepEqual([combo, tail, envelope], ['U1', '', false])
  // The same row without the relief of the column shear.
  assert.equal(r.rows.length, 2); assert.deepEqual([r.rows[1].Vc, r.rows[1].MR, r.rows[1].tail], [0, 200, ' [Vc=0]'])
})
test('the sign of M: a hogging moment puts the top flange of the joint in tension', () => {
  const f = form({ 'left.type': 'NONE', 'right.type': 'direct_welded_moment' }); const p = { right: picks.right, column: picks.column }
  const { cases } = keepJointCases(joint, f, build(['U1'], f, p).rows); const r = compute(joint, { ...f, cases }); const k = r.checks.find(c => c.id === 'right.colFlange')
  assert.match(k.label[1], /top flange/)
})
test('a combination that one member lacks is named and left out', () => {
  const r = build(['U1', 'U2']); assert.deepEqual(r.missing, [{ combo: 'U2', members: ['left'] }]); assert.ok(r.rows.every(k => k.combo === 'U1'))
})
test('an envelope pairs the limits of both beams in every sense and says so', () => {
  const r = build(['ENV']); assert.equal(r.envelope, true); const has = want => assert.ok(r.rows.some(k => Object.entries(want).every(([a, b]) => k[a] === b)), JSON.stringify(want))
  for (const MR of [200, -80]) for (const ML of [150, -30]) for (const NR of [-40, 12]) for (const Vc of [0, 40]) has({ MR, ML, NR, Vc, VR: 95, VL: -80, Pc: -290 })
  const { cases } = keepJointCases(joint, form(), r.rows); assert.ok(cases.every(c => /\[Env .*\]$/.test(c.name))); assert.equal(envelopeCases(cases), true); assert.equal(envelopeCases(keepJointCases(joint, form(), build(['U1']).rows).cases), false)
})
test('positions: joints of the tables, the faces of the offsets, one custom station', () => {
  const f = Object.fromEntries(book.frames.map(k => [k.frame, k]))
  assert.deepEqual([endAtColumn(f.R, f.C, 'end'), endAtColumn(f.L, f.C, 'end'), endAtColumn(f.N, f.C, 'end'), endAtColumn(f.R, f.C, 'start')], ['end', 'start', null, null])
  assert.deepEqual([stationOf(f.C, { at: 'end' }), stationOf(f.C, { at: 'custom', custom: '0.5L' }), stationOf(f.C, { at: 'custom', custom: '1; 2' }), stationOf(f.C, { at: 'custom', custom: '9' })], [4.6, 2.5, null, null])
})
test('every beam of the joint needs a frame, the column does not; a shear connection keeps its moment visible', () => {
  assert.deepEqual(build(['U1'], form(), { right: picks.right }).wanting, ['left']); assert.deepEqual(jointMembers(form()).map(k => k.id), ['right', 'left', 'column'])
  const r = build(['U1'], form({ 'left.type': 'NONE', 'right.type': 'shear_tab' }), { right: picks.right }); assert.deepEqual([r.rows.length, r.rows[0].MR, r.rows[0].Pc], [1, 200, 0])
  const web = build(['U1'], form({ 'left.type': 'NONE', 'front.type': 'shear_tab' }), { right: picks.right, front: picks.left }); assert.equal(web.rows[0].VF, -80); assert.ok(web.left.some(k => k.member === 'front' && k.key === 'M3' && k.value === 150))
})
test('two analysis elements that meet at a station count once', () => {
  const b = bookOf([...ROWS, { ...row('R', 5.8, 'U1', -40, 95.00001, -200), element: 'R-2', elem: 0 }]); assert.equal(build(['U1'], form(), picks, b).rows.length, 2)
})
test('with more than 200 rows the cases that govern stay, also after the sizes change', () => {
  let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647) }
  const rows = []; const names = Array.from({ length: 60 }, (_, i) => `E${i}`)
  for (const n of names) for (const [frame, x] of [['C', 4.6], ['R', 5.8], ['L', 0.2]]) { const a = [rnd(-400, 100), rnd(-150, 150), rnd(-300, 300)]; rows.push(row(frame, x, n, ...a, 'Min'), row(frame, x, n, ...a.map(v => v + rnd(0, 200)), 'Max')) }
  const b = bookOf(rows)
  for (const type of ['bolted_flange_plate', 'direct_welded_moment', 'shear_tab']) {
    const f = form({ 'left.type': type }); const all = build(names, f, picks, b).rows; assert.ok(all.length > 400); const kept = keepJointCases(joint, f, all); assert.equal(kept.cases.length, 200); assert.equal(kept.all, false)
    for (const change of [{}, { 'left.beam.d': 440, 'column.tw': 9 }, { 'right.beam.d': 780, 'left.drop': 160 }, { 'column.stiff': true, 'left.beam.d': 460, 'column.d': 600 }]) {
      const g = structuredClone(f); for (const [k, v] of Object.entries(change)) write(g, k, v)
      const full = compute(joint, { ...g, cases: all.map((r, i) => ({ ...r, name: String(i) })) }); const part = compute(joint, { ...g, cases: kept.cases }); assert.equal(full.status, 'COMPUTED')
      const own = Object.keys(change).length === 0
      for (const k of full.checks) if (k.ratio > 0.05) { const other = part.checks.find(c => c.id === k.id); assert.ok(other.ratio >= k.ratio * (own ? 1 - 1e-9 : 0.99), `${type} ${JSON.stringify(change)} ${k.id}: ${other.ratio} against ${k.ratio}`) }
    }
  }
})
