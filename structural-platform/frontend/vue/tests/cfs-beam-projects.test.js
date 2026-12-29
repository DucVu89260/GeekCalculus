import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from '../src/cfs/beam-form.js'
import { makeProject, openProject, parseProject, readProjects, saveProject, writeProjects } from '../src/cfs/beam-projects.js'

const setup = () => {
  const form = F.defaultForm()
  const library = [{ name: 'Z thin', section: { ...form.section, thickness: 1.5 } }, { name: 'unused', section: form.section }]
  form.spanSections = ['Z thin', '', '']; form.braces[1].positions = '1000, 2000'; form.selfWeightAcross = true
  form.segmentLoads = [{ case: 'W', w: -0.2, x1: 0, x2: 2000 }]; form.weakAxisLoads = [{ case: 'D', w: 0.1 }, { case: 'W', w: 0.1, x1: 100, x2: 900 }]
  return { form, library }
}
test('a saved project opens with the same input and the same result', () => {
  const { form, library } = setup()
  const project = makeProject({ name: ' Girt A ', form, library, method: 'LRFD', savedAt: '2026-01-01T00:00:00Z' })
  assert.deepEqual(project.sections.map(s => s.name), ['Z thin'])
  const out = parseProject(JSON.stringify(project), [])
  assert.deepEqual([out.name, out.method], ['Girt A', 'LRFD']); assert.deepEqual(out.form, form)
  assert.equal(F.calculate(out.form, out.library).LRFD.maxRatio, F.calculate(form, library).LRFD.maxRatio)
})
test('a different section of the same name is not overwritten', () => {
  const { form, library } = setup()
  const other = [{ name: 'Z thin', section: { ...form.section, thickness: 3 } }]
  const out = openProject(makeProject({ name: 'A', form, library, method: 'ASD' }), other)
  assert.equal(out.library.find(r => r.name === 'Z thin').section.thickness, 3); assert.equal(out.form.spanSections[0], 'Z thin (2)')
})
test('damaged or foreign files are refused, odd values never reach the form', () => {
  for (const text of ['', '{}', '[]', '{"format":"geekcalculus-cfs-beam","version":1}', '{"format":"other","version":1,"form":{"spans":[1]}}']) assert.equal(parseProject(text, []), null)
  const { form, library } = setup()
  const project = makeProject({ name: 'A', form, library, method: 'x' })
  Object.assign(project.form, { spans: ['a', 5000], scheme: 'bad', cases: ['W', 'Q'], loads: { D: '1' }, combinations: [{ method: 'eval' }, null], topBrace: 5, support: null, weakAxisLoads: 'x' })
  project.sections.push({ name: 'broken', section: { type: 'C', thickness: -1 } }, null)
  const out = openProject(project, [])
  assert.equal(out.form.spans[0], null); assert.deepEqual(out.form.cases, ['D', 'W']); assert.equal(out.form.combinations.length, 0); assert.equal(out.method, 'ASD')
  assert.notEqual(F.calculate(out.form, out.library).LRFD?.verdict, 'PASS')
})
test('projects are stored per account, newest first, replaced by name', () => {
  const data = new Map(); const storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
  const { form, library } = setup(); const make = name => makeProject({ name, form, library, method: 'ASD' })
  writeProjects(storage, { id: 1 }, saveProject(saveProject(saveProject([], make('A')), make('B')), make('A')))
  assert.deepEqual(readProjects(storage, { id: 1 }).map(p => p.name), ['A', 'B']); assert.deepEqual(readProjects(storage, { id: 2 }), [])
})
