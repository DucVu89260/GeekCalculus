import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/cfs/beam-form.js'
import * as S from '../src/cfs/standard-sections.js'
import { loadRows, netLoad } from '../src/cfs/beam-figures.js'
import { makeProject, openProject } from '../src/cfs/beam-projects.js'

test('the ready-made library holds every listed size, all of them valid', () => {
  const rows = S.standardSections()
  assert.deepEqual(['C', 'Z', 'BOX'].map(t => rows.filter(r => r.section.type === t).length), [70, 56, 56])
  assert.equal(new Set(rows.map(r => r.name)).size, 182)
  const get = name => rows.find(r => r.name === name).section
  assert.deepEqual([get('Z250x72x78x1.8').flangeTop, get('Z250x72x78x1.8').flangeBottom], [72, 78]); assert.deepEqual([get('B60x120x2.5').width, get('B60x120x2.5').depth], [60, 120])
  assert.deepEqual(['C', 'Z', 'BOX'].map(t => F.sectionFamilies(rows, t).length), [10, 8, 8])
  const names = new Set(rows.map(r => r.name))
  for (const t of [1.5, 1.8, 2, 2.2, 2.4, 2.8, 3]) {
    for (const h of [150, 200, 250, 300]) for (const b of [65, 75]) assert.ok(names.has(`C${h}x${b}x${t}`))
    for (const h of [200, 220, 250, 300]) for (const b of ['62x68', '72x78']) assert.ok(names.has(`Z${h}x${b}x${t}`))
  }
})
test('ready-made Z flanges are 62/68 and 72/78 only, and a project saved with another pair still opens', () => {
  assert.deepEqual([...new Set(S.standardSections().filter(r => r.section.type === 'Z').map(r => `${r.section.flangeTop}/${r.section.flangeBottom}`))], ['62/68', '72/78'])
  const all = S.allSections([]); const old = { name: 'Z200x72x68x2', section: { ...all.find(r => r.name === 'Z200x72x78x2').section, flangeBottom: 68 } }
  const form = F.defaultForm(); form.spanSections = [old.name, '', old.name]
  const opened = openProject(makeProject({ name: 'A', form, library: [...all, old], method: 'ASD' }), all)
  assert.deepEqual(opened.form.spanSections, form.spanSections); assert.equal(S.ownSections(opened.library)[0].section.flangeBottom, 68)
})
test('assumed dimensions apply to the whole library and are stored per account', () => {
  const box = new Map(); const storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }
  S.writeAssumptions(storage, { id: 1 }, { ...S.assumedDimensions(), lipZ: 25 })
  assert.equal(S.readAssumptions(storage, { id: 1 }).lipZ, 25); assert.equal(S.readAssumptions(storage, { id: 2 }).lipZ, 20)
  assert.ok(S.standardSections(S.readAssumptions(storage, { id: 1 })).filter(r => r.section.type === 'Z').every(r => r.section.lipTop === 25))
  S.writeAssumptions(storage, { id: 1 }, { lipZ: 'x' }); assert.deepEqual(S.readAssumptions(storage, { id: 1 }), S.assumedDimensions())
})
test('the inside radius is 2 mm for every ready-made section and can be changed', () => {
  assert.ok(S.standardSections().every(r => r.section.insideRadius === 2)); assert.ok(S.standardSections({ ...S.assumedDimensions(), insideRadius: 3 }).every(r => r.section.insideRadius === 3))
  const stored = value => S.readAssumptions({ getItem: () => JSON.stringify(value) }, null)
  assert.deepEqual(stored({ lipC: 25, insideRadius: 4, boxRadiusRatio: 1 }), { ...S.assumedDimensions(), lipC: 25 }); assert.equal(stored({ insideRadius: 4 }).insideRadius, 4)
  assert.equal(F.suggestedName({ ...F.defaultSection('C'), insideRadius: 3 }), 'C200x65x20x2-R3')
})
test('own sections win over a ready-made one of the same name', () => {
  const own = [{ name: 'C200x65x2', section: F.defaultSection('C') }]
  const all = S.allSections(own); assert.equal(all.filter(r => r.name === 'C200x65x2').length, 1); assert.equal(all.length, 182); assert.deepEqual(S.ownSections(all), own)
})
test('a project keeps its sections when the assumptions change later', () => {
  const form = F.defaultForm(); form.spanSections = ['Z200x62x68x2', '', 'Z200x62x68x2']; const all = S.allSections([])
  const project = makeProject({ name: 'A', form, library: all, method: 'ASD' })
  const same = openProject(project, all); assert.equal(same.library, all); assert.deepEqual(same.form.spanSections, form.spanSections)
  const later = openProject(project, S.allSections([], { ...S.assumedDimensions(), lipZ: 25 }))
  assert.equal(later.form.spanSections[0], 'Z200x62x68x2 (2)'); assert.equal(S.ownSections(later.library)[0].section.lipTop, 20)
})
test('net loads for the diagram: sums, joined pieces, factors and self weight', () => {
  assert.deepEqual(netLoad([{ x1: 0, x2: 10, w1: 1, w2: 1 }, { x1: 0, x2: 5, w1: 1, w2: 1 }, { x1: 5, x2: 10, w1: 1, w2: 1 }]), [{ a: 0, b: 10, w1: 2, w2: 2 }])
  assert.deepEqual(netLoad([{ x1: 0, x2: 10, w1: 0, w2: 10 }, { x1: 4, x2: 6, w1: 1, w2: 1 }]).map(p => [p.w1, p.w2]), [[0, 4], [5, 7], [6, 10]])
  const form = F.defaultForm(); form.loadItems.push(F.newLoad('D', 2, { type: 'POINT', x1: 900 }), F.newLoad('W', 1, { type: 'POINT', x1: 900 }))
  const row = loadRows({ form, factors: { D: 1.2, W: 0.5 }, direction: 'WEB', own: [0.05, 0.05, 0.05] })
  assert.equal(row.parts.length, 1); assert.ok(Math.abs(row.parts[0].w1 - (1.2 * 0.35 - 0.5)) < 1e-12); assert.deepEqual(row.points, [{ x: 900, P: 2.9 }])
})
