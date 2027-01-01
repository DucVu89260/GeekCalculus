import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { applyTemplate, basisKey, fromPayload, itemPatterns, makeTemplate, newCombo, newModel, regenerate, renamePattern, replacePatterns, setFactor, toPayload } from '../src/s2k/model.js'
import { checkModel } from '../../../s2k/writer.mjs'
import { loadPatterns } from '../../../standards/project/loads.mjs'

const unique = m => assert.equal(new Set(m.combos.map(c => c.name)).size, m.combos.length)
test('a file opens as it was saved', () => { const m = newModel(); m.sections = [{ name: 'I', auto: false, shape: 'I', material: '', dims: { h: 400, b: 200, tw: 8, tf: 12 } }]; assert.deepEqual(fromPayload(JSON.parse(JSON.stringify(toPayload(m)))), m); assert.equal(m.made, basisKey(m)); assert.deepEqual(checkModel({ ...m, sections: [] }), []) })
test('a file of the Combo generator opens with its 1646 combinations and its seismic factors', () => {
  const html = fs.readFileSync(new URL('../public/combo-generator-v5.html', import.meta.url), 'utf8'); const line = html.split('\n').find(l => l.startsWith('const INITIAL')); const old = JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1))
  const m = fromPayload({ ...old, seismicParameters: [{ id: 'sds', value: 1.5267 }, { id: 'omega0', value: 3 }] }); assert.equal(m.combos.length, 1646); assert.equal(m.settings.SDS, 1.5267); assert.equal(m.settings.omega0, 3); assert.equal(m.patterns[0].selfWtMult, 1); assert.equal(m.patterns.find(p => p.name === 'CRH-E-R').symbol, 'C')
  assert.deepEqual(checkModel(m), []); const r = regenerate(m).model; assert.equal(r.combos.filter(c => !c.auto).length, 1646); unique(r)
})
test('broken files are refused', () => { for (const [p, code] of [[{}, 'PATTERNS'], [{ loadCases: [{ name: 'D' }] }, 'COMBOS'], [{ loadCases: [{ name: 'D' }, { name: 'D' }], combinations: [] }, 'NAMES'], [{ loadCases: [{ name: 'D' }], combinations: [{ terms: [{ loadCaseName: 'X', factor: 1 }] }] }, 'TERMS']]) assert.throws(() => fromPayload(p), { message: code }) })
test('an edited combination becomes manual and survives a new generation', () => {
  let m = newModel(); const c = m.combos.find(x => x.name === '1.4D+1.4RDL+1.4COL'); m = setFactor(m, c.id, 'LR', 0.3); const e = m.combos.find(x => x.id === c.id); assert.equal(e.name, '1.4D+1.4RDL+1.4COL+0.3LR'); assert.equal(e.auto, false)
  m = regenerate(m).model; assert.ok(m.combos.some(x => x.name === e.name)); assert.ok(m.combos.some(x => x.name === c.name)); unique(m)
  m.combos.push(newCombo([{ loadCaseName: 'D', factor: 1 }], { name: '1.2D+1.2RDL+1.2COL+0.5LR' })); m = regenerate(m).model; unique(m)
})
test('renaming and removing patterns follow into the combinations', () => {
  let m = renamePattern(newModel(), 'COL', 'COL-1'); assert.ok(m.combos.some(c => c.name === '1.4D+1.4RDL+1.4COL-1')); assert.deepEqual(checkModel(m), [])
  m = replacePatterns(m, m.patterns.filter(p => p.name !== 'WX1+' && p.name !== 'COL-1')); assert.deepEqual(checkModel(m), []); unique(m); assert.ok(!m.combos.some(c => c.name.includes('COL-1') || c.name.includes('WX1+')))
})
test('templates', () => { const m = newModel(); const t = makeTemplate(m, 'a', m.combos.slice(0, 3)); const r = applyTemplate({ ...m, combos: m.combos.slice(1) }, t); assert.equal(r.added, 1); assert.equal(r.skipped, 2); unique(r.model) })
test('patterns of a project item', () => {
  const m = itemPatterns(newModel(), loadPatterns({ COL_lines: [{ by: 'q', q: 0.1, zone: 'A' }, { by: 'q', q: 0.2, zone: 'B' }], LR_by: 'value', LR_q: 0.3 })); assert.deepEqual(m.patterns.slice(0, 5).map(p => p.name), ['D', 'COL-1', 'COL-2', 'LR', 'WX1+']); assert.equal(m.patterns[0].selfWtMult, 1); assert.deepEqual(checkModel(regenerate(m).model), [])
})
