import { beamRange } from '../src/cfs/beam-form.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/cfs/beam-form.js'
import { COLUMNS, actsTowards, blankLoad, cellValue, formAngle, gridAngle, plainLoad, readCells, setCell, writeRows } from '../src/cfs/load-grid.js'

const form = () => ({ ...F.defaultForm(), spans: [6000, 6000, 6000], cases: ['D'], loadItems: [] })
const shown = (l, f) => COLUMNS.map(c => cellValue(l, c, beamRange(f)))

test('angles follow CFS: 0 right, 90 up, 180 left, 270 down', () => {
  assert.deepEqual([0, 90, 180, 270].map(gridAngle), [270, 0, 90, 180])
  for (const a of [0, 30, 90, 180, 270, 359]) assert.equal(gridAngle(formAngle(a)), a)
  assert.equal(formAngle(-90), 0); assert.equal(formAngle(null), null)
})

test('a row typed as in CFS gives the loads of the form', () => {
  const f = form()
  // 180 degrees and a negative value: to the right, as the import reads it.
  writeRows(f, 'D', 0, readCells('1\tDistributed\t180\t0\t18\t-0.072\t-0.072\tkN/m\t', 'type').rows)
  assert.deepEqual(shown(f.loadItems[0], f), ['LINE', 180, 0, 18, -0.072, -0.072, 'kN/m', null])
  assert.deepEqual([f.loadItems[0].x1, f.loadItems[0].x2, f.loadItems[0].type], [null, null, 'UNIFORM'])
  assert.deepEqual(F.loadComponents(f, 'D', 'ACROSS').lines, [{ x1: 0, x2: 18000, w1: 0.072, w2: 0.072 }])
  assert.deepEqual(F.loadComponents(f, 'D', 'WEB').lines, [])
  assert.equal(actsTowards(f.loadItems[0]), 'RIGHT')
  assert.deepEqual([plainLoad(f.loadItems[0]).angle, plainLoad(f.loadItems[0]).w], [90, 0.072])
  // Gravity in both ways of writing it.
  for (const [angle, w] of [[90, -0.3], [270, 0.3]]) {
    const g = form(); g.loadItems = [F.newLoad('D', w, { angle: formAngle(angle) })]
    assert.deepEqual(F.loadComponents(g, 'D', 'WEB').lines, [{ x1: 0, x2: 18000, w1: 0.3, w2: 0.3 }]); assert.equal(actsTowards(g.loadItems[0]), 'DOWN')
  }
})

test('cells: the end value follows an even load, positions follow the beam, points close the end cells', () => {
  const f = form(); const l = blankLoad('D')
  setCell(l, 'w1', 0.5, f); assert.deepEqual([l.type, l.w, l.w2], ['UNIFORM', 0.5, 0.5])
  setCell(l, 'w2', 1, f); setCell(l, 'w1', 0, f); assert.deepEqual([l.type, l.w, l.w2], ['LINEAR', 0, 1])
  setCell(l, 'w1', 1, f); assert.equal(l.type, 'UNIFORM')
  setCell(l, 'x1', 1.2, f); setCell(l, 'x2', 5.85, f); assert.deepEqual([l.x1, l.x2], [1200, 5850])
  setCell(l, 'x2', 18, f); assert.equal(l.x2, null); f.spans[2] = 7000; assert.equal(cellValue(l, 'x2', beamRange(f)), 19)
  setCell(l, 'type', 'POINT', f); setCell(l, 'x2', 3, f); setCell(l, 'width', 60, f)
  assert.deepEqual(shown(l, f), ['POINT', 270, 1.2, null, 1, null, 'kN', 60])
  setCell(l, 'type', 'LINE', f); assert.deepEqual([l.type, l.x2, l.w], ['UNIFORM', null, 1])
  const p = blankLoad('D'); setCell(p, 'type', 'POINT', f); assert.equal(p.x1, 3000)
  // A row without a value is reported, not dropped.
  f.loadItems = [blankLoad('D')]; assert.deepEqual(F.formProblem(f), { code: 'load', row: 0, case: 'D' })
})

test('pasted cells: part of a row, several rows, decimal commas, headings; unreadable text changes nothing', () => {
  const f = form()
  writeRows(f, 'D', 0, readCells('Type\tAngle\tStart\nDistributed\t270\t0\t6\t0,3\t0,3\tkN/m\nConcentrated\t270\t7,5\t\t1,5\t\tkN\t50\r\n', 'type').rows)
  assert.deepEqual(f.loadItems.map(l => shown(l, f)), [['LINE', 270, 0, 6, 0.3, 0.3, 'kN/m', null], ['POINT', 270, 7.5, null, 1.5, null, 'kN', 50]])
  writeRows(f, 'D', 0, readCells('0.4\t0.6\n2', 'w1').rows)
  assert.deepEqual(f.loadItems.map(l => [l.type, l.w, l.w2]), [['LINEAR', 0.4, 0.6], ['POINT', 2, 2]])
  assert.deepEqual(readCells('Distributed\t270\t0\t6\t30\t30\tkg/m', 'type'), { error: 'units', row: 1, text: 'kg/m' })
  assert.deepEqual(readCells('Concentrated\t270\t2\t\t3\t\tkN/m', 'type').error, 'units')
  assert.deepEqual(readCells('0.4\nabc', 'w1'), { error: 'value', row: 2, text: 'abc' })
})
