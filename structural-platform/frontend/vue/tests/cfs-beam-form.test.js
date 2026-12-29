import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/cfs/beam-form.js'

test('the starting form is computed for all three schemes in LRFD and ASD', () => {
  for (const scheme of ['SIMPLE', 'CONTINUOUS', 'CONTINUOUS_LAPPED']) {
    const form = F.defaultForm(); form.scheme = scheme; F.resizeSpans(form, 3)
    const r = F.calculate(form)
    assert.equal(r.status, 'COMPUTED', r.reason)
    for (const g of [r.LRFD, r.ASD, r.deflection]) assert.ok(g.maxRatio > 0)
    assert.deepEqual(Object.keys(r.ASD.governing).sort(), ['bendingCrippling', 'bendingShear', 'flexure', 'shear', 'webCrippling'])
  }
})
test('G450 takes 90 % unless ductility tests are declared', () => {
  const g = F.gradeValues('G450')
  assert.equal(F.resolveMaterial({ ...g, ductilityTests: false }).Fy, 405)
  assert.equal(F.resolveMaterial({ ...g, ductilityTests: true }).Fy, 450)
  assert.equal(F.resolveMaterial({ ...F.gradeValues('G350'), ductilityTests: false }).Fy, 350)
})
test('library: saved per account, replaced by name, bad data ignored', () => {
  const box = new Map(); const storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }
  let rows = F.saveSection([], ' Z200 ', F.defaultSection('Z')); rows = F.saveSection(rows, 'Z200', { ...F.defaultSection('Z'), thickness: 2.5 })
  assert.equal(rows.length, 1); assert.equal(rows[0].section.thickness, 2.5)
  assert.equal(F.saveSection(rows, 'x', { type: 'C' }), null); assert.equal(F.saveSection(rows, '', F.defaultSection('C')), null)
  F.writeLibrary(storage, { id: 1 }, rows)
  assert.deepEqual(F.readLibrary(storage, { id: 1 }), rows); assert.deepEqual(F.readLibrary(storage, { id: 2 }), [])
  box.set(F.libraryKey({ id: 3 }), '{broken'); assert.deepEqual(F.readLibrary(storage, { id: 3 }), [])
})
test('lightest search works on library rows', () => {
  const form = F.defaultForm(); form.support.webBolted = true
  const rows = [1.2, 1.5, 2, 2.5, 3].map(t => { const section = { ...F.defaultSection('Z'), thickness: t }; return { name: F.suggestedName(section), section } })
  const r = F.findLightest(form, rows, 'ASD')
  assert.equal(r.status, 'COMPUTED', JSON.stringify(r.tried)); assert.ok(r.selected.lapRatio > 0)
})
test('brace positions: text list in mm, checked against the beam length', () => {
  assert.deepEqual(F.parsePositions(' 2000, 4000;8000 10000 '), [2000, 4000, 8000, 10000])
  const form = F.defaultForm(); form.lapsBraced = false
  const lengths = positions => { form.bottomBrace = { mode: 'POSITIONS', positions }; const r = F.calculate(form); return r.status === 'COMPUTED' ? [...new Set(r.ASD.checks.filter(c => c.check === 'flexure' && c.demand < 0).map(c => Math.round(c.Lb)))] : r.status }
  assert.ok(lengths('2500, 4000, 8000, 10000, 14000').every(L => [2500, 1500, 2000, 4000].includes(L)))
  assert.equal(lengths('2500, abc'), 'INPUT_REQUIRED'); assert.equal(lengths('2500, 19000'), 'INPUT_REQUIRED')
})
