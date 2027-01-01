import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import { buildPatterns, describePattern, normalisePattern, symbolOf } from '../patterns.mjs'
import { DEFAULT_SETTINGS, craneStates, generate, quakeStates, roofLiveStates, signature } from '../combos.mjs'

const has = (r, name) => r.combos.some(c => c.name === name)
const names = (r, group) => r.combos.filter(c => c.group === group).map(c => c.name)
const html = fs.readFileSync(new URL('../../frontend/vue/public/combo-generator-v5.html', import.meta.url), 'utf8')
const line = html.split('\n').find(l => l.startsWith('const INITIAL')); const old = JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1))

test('the 1646 combinations of the earlier matrix all come out of the generator', () => {
  const patterns = old.loadCases.map(normalisePattern); assert.equal(old.combinations.length, 1646)
  const r = generate(patterns, { edition: '7-10', methods: ['LRFD'], hangingUplift: 'with' }); const made = new Set(r.combos.map(c => signature(c.terms)))
  const missing = old.combinations.filter(c => !made.has(signature(c.terms)))
  assert.deepEqual(missing.map(c => c.name).slice(0, 5), []); assert.ok(r.combos.length >= 1646)
  // What the generator adds: 1.2D + 1.6Lr alone (1), one crane with 1.6Lr (20), one crane with wind (8 x 20).
  assert.equal(r.combos.length - 1646, 181)
})
test('default patterns and names', () => {
  assert.deepEqual(buildPatterns({ COL: 2, COLS: true, LR: 2, wind: 1, windY: false, quake: true, cranes: 1 }).map(p => p.name), ['D', 'RDL', 'COL-1', 'COL-2', 'COL-S', 'LR-1', 'LR-2', 'WX1+', 'WX1-', 'EQX+', 'EQX-', 'EQY+', 'EQY-', 'CRV-A-L', 'CRV-A-R', 'CRH-A-L', 'CRH-A-R', 'CRLG-A-L', 'CRLG-A-R'])
  assert.equal(buildPatterns({ wind: 4 }).filter(p => p.symbol === 'W').length, 16)
  assert.deepEqual(buildPatterns().filter(p => p.selfWtMult).map(p => p.name), ['D'])
  assert.equal(symbolOf({ name: 'LR', csiPatternType: 'Live' }), 'Lr'); assert.equal(symbolOf({ name: 'CRLG-B-R', csiPatternType: 'Live' }), 'C')
  assert.match(describePattern('CRLG-B-R')[0], /hãm dọc về phía phải, cầu trục B/)
})
// Written out by hand from ASCE 7-10, 2.3.2 and 2.4.1.
test('LRFD and ASD of a plain roof, ASCE 7-10', () => {
  const patterns = buildPatterns({ RDL: false, COL: 1, MELL: true, wind: 1, windY: false }).filter(p => p.name !== 'WX1-')
  assert.deepEqual(generate(patterns, { methods: ['LRFD'] }).combos.map(c => c.name), [
    '1.4D+1.4COL', '1.2D+1.2COL+1.6MELL+0.5LR', '1.2D+1.2COL+1MELL+1.6LR', '1.2D+1.2COL+1.6LR+0.5WX1+', '1.2D+1.2COL+1MELL+0.5LR+1WX1+', '0.9D+0.9COL+1WX1+', '0.9D+1WX1+'])
  assert.deepEqual(generate(patterns, { methods: ['ASD'] }).combos.map(c => c.name), [
    '1D+1COL', '1D+1COL+1MELL', '1D+1COL+1LR', '1D+1COL+0.75MELL+0.75LR', '1D+1COL+0.6WX1+', '1D+1COL+0.75MELL+0.75LR+0.45WX1+', '0.6D+0.6COL+0.6WX1+', '0.6D+0.6WX1+'])
  assert.ok(has(generate(patterns, { methods: ['LRFD'], floorLive: 0.5 }), '1.2D+1.2COL+0.5MELL+0.5LR+1WX1+'))
  assert.ok(has(generate(patterns, { methods: ['LRFD'], absent: true }), '1.2D+1.2COL+1WX1+'))
})
test('earthquake: S_DS in the dead factor, rho, overstrength, 100 + 30', () => {
  const patterns = buildPatterns({ RDL: false, COL: 0, LR: 1, windX: false, windY: false, quake: true }); const base = { SDS: 0.5, rho: 1.3 }
  assert.deepEqual(generate(patterns, {}).problems, ['SDS'])
  const r = generate(patterns, base); assert.ok(has(r, '1.3D+1.3EQX+')); assert.ok(has(r, '0.8D+1.3EQY-')); assert.equal(names(r, 'SEISMIC').length, 8)
  const a = generate(patterns, { ...base, methods: ['ASD'] }); assert.ok(has(a, '1.07D+0.91EQX+')); assert.ok(has(a, '1.0525D+0.75LR+0.6825EQX+')); assert.ok(has(a, '0.53D+0.91EQX-'))
  assert.ok(!names(generate(patterns, { ...base, methods: ['ASD'], edition: '7-16' }), 'SEISMIC').some(n => n.includes('LR')))
  assert.ok(has(generate(patterns, { ...base, overstrength: true, omega0: 3 }), '1.3D+3EQX+')); assert.deepEqual(generate(patterns, { ...base, overstrength: true }).problems, ['OMEGA'])
  assert.equal(quakeStates(['EQX+', 'EQX-', 'EQY+', 'EQY-'], true).length, 8); assert.ok(has(generate(patterns, { SDS: 0, rho: 1, orthogonal: true }), '1.2D+1EQX++0.3EQY-'))
})
test('snow factors change in ASCE 7-22', () => {
  const patterns = [{ name: 'D', symbol: 'D' }, { name: 'S', symbol: 'S' }, { name: 'W', symbol: 'W' }, { name: 'E', symbol: 'E' }]; const all = { methods: ['LRFD', 'ASD'], SDS: 0 }
  const ten = generate(patterns, { ...all, edition: '7-10' }); const later = generate(patterns, { ...all, edition: '7-22' })
  for (const n of ['1.2D+0.5S', '1.2D+1.6S', '1.2D+0.2S+1E', '1D+1S', '1D+0.75S+0.45W', '1D+0.75S+0.525E']) assert.ok(has(ten, n), n)
  for (const n of ['1.2D+0.3S', '1.2D+1S', '1.2D+0.15S+1E', '1D+0.7S', '1D+0.525S+0.45W', '1D+0.1S+0.525E']) assert.ok(has(later, n), n)
  assert.equal(later.combos.find(c => c.name === '0.9D+1W').clause, '2.3.1-5'); assert.equal(ten.combos.find(c => c.name === '0.9D+1W').clause, '2.3.2-6')
})
test('cranes: single at full lateral force, pairs at half, longitudinal apart or together', () => {
  const list = buildPatterns({ cranes: 2 }).filter(p => p.symbol === 'C').map(p => p.name); const s = DEFAULT_SETTINGS
  assert.equal(craneStates(list, s).length, 2 * 8 + 2 * 16); assert.equal(craneStates(list, { ...s, maxCranes: 1 }).length, 16)
  assert.equal(craneStates(list, { ...s, craneForces: 'together' }).length, 2 * 8 + 64); assert.equal(craneStates(list, s, false).length, 4 + 4)
  const pair = craneStates(list, s).at(-1); assert.deepEqual(pair, { 'CRV-A-R': 1, 'CRLG-A-R': 0.5, 'CRV-B-R': 1, 'CRLG-B-R': 0.5 })
  const r = generate(buildPatterns({ RDL: false, COL: 0, wind: 1, windY: false, quake: true, cranes: 1 }), { SDS: 0 })
  assert.ok(has(r, '1.2D+0.5LR+1.6CRV-A-L+1.6CRLG-A-R')); assert.ok(has(r, '1.2D+1EQX++1CRV-A-L')); assert.ok(!names(r, 'SEISMIC').some(n => n.includes('CRH')))
  assert.ok(!r.combos.some(c => c.terms.filter(t => t.loadCaseName.startsWith('CRV')).length > 1))
})
test('roof live load in parts', () => {
  assert.deepEqual(roofLiveStates(['LR']), [{ LR: 1 }]); assert.deepEqual(roofLiveStates(['LR-1', 'LR-2']), [{ 'LR-1': 1, 'LR-2': 1 }, { 'LR-1': 1 }, { 'LR-2': 1 }]); assert.deepEqual(roofLiveStates(['LR', 'LR-1']), [{ LR: 1 }, { 'LR-1': 1 }])
})
test('names stay unique, and a set that is too large is refused whole', () => {
  const big = buildPatterns({ COL: 1, LR: 3, wind: 4, cranes: 6 }); const r = generate(big, { methods: ['LRFD', 'ASD'] }); assert.ok(r.truncated); assert.equal(r.combos.length, 0)
  const both = generate(buildPatterns({ wind: 2, quake: true, cranes: 1 }), { SDS: 0, methods: ['LRFD', 'ASD'], naming: 'code' }); assert.equal(new Set(both.combos.map(c => c.name)).size, both.combos.length); assert.equal(both.combos[0].name, 'LRFD-001')
})
