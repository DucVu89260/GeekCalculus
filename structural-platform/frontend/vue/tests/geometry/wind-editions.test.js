import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CALCULATORS, EXPOSED, MODELS, compute, defaults, fieldsOf, forEdition, hasSapLoads, sapDefaults, sapLoads, sapModels, switchEdition, toInput } from '../../../../standards/wind/index.mjs'
import { velocityQuiet } from '../../../../standards/wind/common.mjs'
import { GCp, LOW_WALL, laterRoof } from '../../../../standards/wind/cladding-data.mjs'
import { lowRoof, roofPlan } from '../../../../standards/wind/cladding.mjs'
import { translate, unplaced } from '../../../../standards/wind/editions.mjs'
import { torsionOf } from '../../../../standards/wind/low-rise.mjs'
import { buildWindReport } from '../../src/wind/report.js'
import { openProject, makeProject } from '../../src/wind/projects.js'
import { initialForm, shareEdition } from '../../src/wind/site-data.js'

const LATER = EXPOSED.slice(1); const FT = 0.3048
const near = (a, b, tolerance = 1e-9, text = '') => assert.ok(Math.abs(a - b) <= tolerance, `${text} ${a} != ${b}`)
const form = (id, edition, more = {}) => ({ ...defaults(forEdition(CALCULATORS[id], edition)), ...more })
const run = (id, edition, more) => { const r = compute(CALCULATORS[id], form(id, edition, more)); assert.equal(r.status, 'COMPUTED', `${id} ${edition} ${JSON.stringify(r.reason ?? r.missing)}`); return r }
const calc = (r, label) => r.blocks.flatMap(b => b.items).find(k => k.kind === 'calc' && (Array.isArray(k.label) ? k.label[1] : k.label) === label)
const strings = (value, out = []) => { if (typeof value === 'string') out.push(value); else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => k !== 'vars' && k !== 'template' && strings(v, out)); return out }

test('every calculator of ASCE 7-16 and 7-22 computes from every option with the numbers of its edition', () => {
  let count = 0
  for (const base of Object.values(CALCULATORS)) for (const edition of LATER.filter(e => base.editions.includes(e))) {
    const c = forEdition(base, edition); const d = defaults(c); const forms = [d]
    for (const f of fieldsOf(c)) { if (f.kind === 'select') for (const o of f.options) forms.push({ ...d, [f.key]: o[0] }); if (f.kind === 'check') forms.push({ ...d, [f.key]: !d[f.key] }) }
    if ('theta' in d) for (const theta of [3, 9, 15, 24, 27, 38, 45]) for (const roof of fieldsOf(c).find(f => f.key === 'roof')?.options.map(o => o[0]) ?? [undefined]) forms.push({ ...d, theta, ...(roof && { roof }), overhang: true, hasParapet: true })
    for (const f of forms) {
      const r = compute(base, f); if (r.status === 'OUTSIDE_SCOPE') { assert.notEqual(f, d); continue }
      assert.equal(r.status, 'COMPUTED', `${base.id} ${edition}`); count += 1
      for (const k of r.main) assert.ok(Number.isFinite(k.value))
      const input = toInput(base, f); const printed = strings([r.blocks, r.notes, r.main, r.checks, c.title, c.scope, c.basis, MODELS[base.id](input, r.geometry, true).map(m => [m.title, m.tab]), c.figure(input, r, false)])
      for (const t of printed) assert.ok(!/7-10|[\uE000-\uF8FF]|undefined|NaN/.test(t), `${base.id} ${edition}: ${t}`)
      if (hasSapLoads(base.id)) for (const more of [{}, { torsion: true, both: true, least: true }]) { const loads = sapLoads(base.id, input, r.geometry, { ...sapDefaults(base.id), on: true, ...more }); if (loads.rows) { for (const row of loads.rows) for (const v of row.values.flat()) assert.ok(v === null || Number.isFinite(v)); assert.ok(!/7-10|[\uE000-\uF8FF]/.test(JSON.stringify([loads.notes, loads.numbers, sapModels(base.id, input, r.geometry, loads, true)[0].title]))) } }
    }
  }
  assert.ok(count > 800); assert.deepEqual([...unplaced], [])
})
test('velocity pressure: K_z tables of both editions, K_e and the place of K_d', () => {
  const at = (edition, exposure, feet, more = {}) => velocityQuiet({ edition, exposure, V: 50, Kd: 0.85, ground: 0, topography: 'none', ...more }, feet * FT, more.options)
  // Table 26.10-1 of ASCE 7-22 (values printed to 0.01; B at 30 ft is printed 0.70, the formula gives 0.689; the D column is printed up to 1 % below the formula) and of ASCE 7-16.
  for (const [feet, B, C, D] of [[15, 0.57, 0.85, 1.03], [40, 0.74, 1.04, 1.22], [60, 0.83, 1.13, 1.31], [100, 0.95, 1.26, 1.43], [200, 1.14, 1.44, 1.61], [300, 1.27, 1.57, 1.73], [500, 1.46, 1.74, 1.89]]) for (const [e, K] of [['B', B], ['C', C], ['D', D]]) near(at('7-22', e, feet).K, K, e === 'D' ? 0.018 : 0.0115, `7-22 ${e} ${feet}`)
  for (const [feet, B, C, D] of [[15, 0.57, 0.85, 1.03], [30, 0.7, 0.98, 1.16], [100, 0.99, 1.26, 1.43], [500, 1.56, 1.77, 1.89]]) for (const [e, K] of [['B', B], ['C', C], ['D', D]]) near(at('7-16', e, feet).K, K, 0.0065, `7-16 ${e} ${feet}`)
  const low = { options: { floor30: true, table: '28.3-1' } }; near(at('7-22', 'B', 15, low).K, 0.7, 1e-3); near(at('7-16', 'B', 15, low).K, 0.7, 2e-3); near(at('7-22', 'B', 15, { options: { floor30: true, table: '30.3-1' } }).K, 0.573, 2e-3)
  // Table 26.9-1: K_e = 0.86 at 1219 m (4000 ft), 0.80 at 1829 m.
  for (const [metres, Ke] of [[1219, 0.86], [1829, 0.8]]) near(at('7-16', 'C', 30, { ground: metres }).q / at('7-16', 'C', 30).q, Ke, 0.006)
  const late = at('7-22', 'C', 33); near(late.q, late.pure * 0.85, 1e-12); near(at('7-10', 'C', 33).q, at('7-16', 'C', 33).q, 1e-12)
})
test('roof coefficients of ASCE 7-16 repeat the net pressure tables of its Fig. 30.4-1', () => {
  // p_net30 in psf at 100 mph, Exposure B, h = 30 ft: [set, zone, area, plus, minus].
  const q = 0.00256 * 0.7 * 0.85 * 100 ** 2
  const rows = [
    [[5], '1', 10, 7.3, -28.7], [[5], '1', 100, 5.8, -22.4], [[5], "1'", 50, 6.3, -16.5], [[5], '2', 20, 6.9, -35.4], [[5], '3', 10, 7.3, -51.5], [[5], '3', 50, 6.3, -40.2],
    [[15], '1', 20, 9.8, -33.2], [[15], '2e', 50, 8.4, -20.2], [[15], '2n', 10, 10.9, -48.5], [[15], '2r', 100, 7.3, -26.7], [[15], '3e', 50, 8.4, -33.2], [[15], '3r', 20, 9.8, -49.4],
    [[25], '3r', 10, 10.9, -52.6], [[25], '3r', 20, 9.8, -43], [[25], '3r', 50, 8.4, -30.2], [[40], '3r', 10, 16.5, -33.2], [[40], '3r', 50, 12.2, -25]]
  for (const [[theta], zone, area, plus, minus] of rows) { const z = Object.entries(laterRoof('7-16', 'gable', theta).zones).find(([k]) => k.split(', ').includes(zone))[1]; near(q * (GCp(z.plus, area) + 0.18), plus, 0.1, `${theta} ${zone} +`); near(q * (GCp(z.minus, area) - 0.18), minus, 0.1, `${theta} ${zone} −`) }
  for (const [zone, area, plus, minus] of [['4', 10, 18, -19.5], ['5', 50, 16.1, -20.3]]) { near(q * (GCp(LOW_WALL.zones[zone].plus, area) + 0.18), plus, 0.06); near(q * (GCp(LOW_WALL.zones[zone].minus, area) - 0.18), minus, 0.06) }
})
test('hip roofs: h/B between 0.5 and 0.8 in ASCE 7-16, θ between 27° and 45° in ASCE 7-22', () => {
  const one = (set, zone, area) => GCp(Object.entries(set.zones).find(([k]) => k.split(', ').includes(zone))[1].minus, area)
  near(one(laterRoof('7-16', 'hip', 15, 0.3), '3', 10), -1.8); near(one(laterRoof('7-16', 'hip', 15, 2), '3', 10), -2.6); near(one(laterRoof('7-16', 'hip', 15, 0.65), '3', 10), -2.2)
  near(one(laterRoof('7-22', 'hip', 36), '3', 10), -2.2); near(one(laterRoof('7-22', 'hip', 45), '2', 100), -0.8); near(one(laterRoof('7-16', 'hip', 45), '3', 2.925), 1.25 - 0.108 * 45)
  assert.throws(() => lowRoof('hip', 30)); assert.ok(lowRoof('hip', 30, { edition: '7-16' }).zones)
})
test('roof plans of ASCE 7-16 and 7-22', () => {
  const at = (layout, x, y, more) => roofPlan(layout, 60, 40, 2, more).filter(([, u, v, w, d]) => x > u && x < u + w && y > v && y < v + d).at(-1)[0]
  const flat = (x, y) => at('flat16', x, y, { h: 10 }) // 0.6h = 6 m, 0.2h = 2 m
  assert.deepEqual([flat(1, 1), flat(5, 1), flat(1, 5), flat(3, 3), flat(7, 1), flat(8, 8), flat(30, 20)], ['3', '3', '3', '2', '2', '1', "1'"])
  const late = laterRoof('7-22', 'gable', 15).names; const spots = [[1, 1], [30, 1], [1, 10], [30, 19], [1, 19], [30, 10]]
  assert.deepEqual(spots.map(([x, y]) => at('gable16', x, y)), ['3e', '2e', '2n', '2r', '3r', '1']); assert.deepEqual(spots.map(([x, y]) => at('gable16', x, y, { names: late })), ['2', '1', '2', '2', '3', '1'])
})
test('low-rise buildings: pressures and torsion by hand', () => {
  for (const edition of EXPOSED) {
    const r = run('low-rise-envelope', edition, { roof: 'flat', D: 20, W: 40, he: 8, h: 8, V: 50, exposure: 'C', ...(edition !== '7-10' && { ground: 0 }) })
    const K = edition === '7-22' ? 2.41 * (8 / 750) ** (2 / 9.8) : 2.01 * (8 / (900 * FT)) ** (2 / 9.5); near(r.geometry.q, 0.613e-3 * K * 0.85 * 2500, 2e-6, edition)
    const input = toInput(CALCULATORS['low-rise-envelope'], form('low-rise-envelope', edition, { roof: 'flat', D: 20, W: 40, he: 8, h: 8, V: 50, exposure: 'C' }))
    const loads = sapLoads('low-rise-envelope', input, r.geometry, { ...sapDefaults('low-rise-envelope'), on: true, torsion: true }); const value = (area, p) => loads.rows.find(k => k.area === area).values[loads.patterns.indexOf(p)]
    const full = value('L1A', 'WY1+'); near(full, r.geometry.q * (0.4 - 0.18))
    const far = ['WY1+T1', 'WY1+T2'].map(p => value('L1B', p)).find(v => Math.abs(v - full) > 1e-9); near(far, edition === '7-22' ? r.geometry.q * (0.1 - 0.18) : 0.25 * full, 1e-9, edition)
  }
  const t = torsionOf(12.5); near(t[1], 0.115); near(t[2], -0.17); near(t[3], -0.105); near(torsionOf(90)[2], 0.14); near(torsionOf(60)[1], 0.14)
})
test('ASCE 7-22 keeps K_d beside q, and the other rules that changed', () => {
  const a = run('directional-building', '7-16'); const b = run('directional-building', '7-22'); assert.ok(strings(b.blocks).some(t => t.includes('q_{h}K_{d}'))); assert.ok(!strings(a.blocks).some(t => t.includes('q_{h}K_{d}')))
  // Signs: case B only for B/s < 2. Domes and round chimneys: K_d = 1. D√q without K_d.
  const sign = (edition, B) => strings(run('solid-sign', edition, { B, s: 3 }).main).some(t => /case B/.test(t)); assert.deepEqual([sign('7-16', 9), sign('7-22', 9), sign('7-22', 4)], [true, false, true])
  for (const e of LATER) { near(calc(run('chimney-tank', e, { section: 'round' }), 'K_{d}').value, 1); near(calc(run('chimney-tank', e, { section: 'octagon' }), 'K_{d}').value, 1); near(form('domed-roof', e).Kd, 1) }
  near(calc(run('chimney-tank', '7-22', { section: 'square' }), 'K_{d}').value, 0.9)
  // Rooftop equipment above 60 ft: GC_r = 1.5 in the later editions.
  assert.ok(run('rooftop-equipment', '7-16', { h: 40 }).geometry.U > 0); assert.ok(!run('rooftop-equipment', '7-10', { h: 40 }).geometry.U)
  // Overhang of a sloped roof in 7-22: roof plus wall.
  const over = run('cladding-low-rise', '7-22', { roof: 'gable', theta: 15, overhang: true }); const table = over.blocks.find(k => k.title[1] === 'Roof overhangs').items.find(k => k.kind === 'table'); for (const row of table.rows) assert.ok(row[2] < 0 && row[3] > 0)
})
test('changing the edition keeps what was typed and renews the defaults', () => {
  const c = CALCULATORS['domed-roof']; const ten = { ...defaults(c), V: 47 }; const late = switchEdition(c, ten, '7-22'); assert.equal(late.V, 47); assert.equal(late.Kd, 1); assert.equal(late.ground, 0); assert.equal(switchEdition(c, late, '7-10').Kd, defaults(c).Kd)
  const house = CALCULATORS['low-rise-envelope']; assert.equal(switchEdition(house, { ...form('low-rise-envelope', '7-16'), enclosure: 'partly' }, '7-10').enclosure, 'enclosed'); assert.equal(switchEdition(CALCULATORS['low-rise-simplified'], ten, '7-22'), ten)
  const saved = openProject(house, makeProject({ calculator: house, name: 'x', form: { ...form('low-rise-envelope', '7-22'), ground: 900 }, savedAt: '' })); assert.equal(saved.form.edition, '7-22'); assert.equal(saved.form.ground, 900)
  const old = openProject(house, { format: 'geekcalculus-wind', version: 1, calculator: house.id, name: 'y', form: { V: 40 } }); assert.equal(old.form.edition, '7-10')
  shareEdition({ id: 'e' }, '7-16'); assert.equal(initialForm({ id: 'e' }, house).edition, '7-16'); assert.equal(initialForm({ id: 'e' }, CALCULATORS['cladding-simplified']).edition, '7-10')
})
test('reports of the later editions in both languages', () => {
  for (const edition of LATER) for (const id of ['low-rise-envelope', 'directional-building', 'cladding-low-rise', 'chimney-tank']) {
    const f = form(id, edition); const sap = { ...sapDefaults(id), on: hasSapLoads(id) }; const [vi, en] = ['vi', 'en'].map(locale => buildWindReport({ calculator: CALCULATORS[id], form: f, sap, locale }))
    assert.equal(en.method, `ASCE/SEI ${edition}`); assert.doesNotMatch(JSON.stringify([vi, en]), /7-10|[\uE000-\uF8FF]/); assert.doesNotMatch(JSON.stringify(en), /[ăđơưạảấầẩậắếềểệỉịọỏốồổộớờởợụủứừửựỳỵỷ]/i)
    const notation = en.blocks.find(b => b.heading === 'Notation').lines[0].rows.map(r => r[0]); assert.ok(notation.includes('K_{e}')); assert.ok(notation.some(s => s.startsWith('q_{')), `${id} ${edition}`)
  }
  assert.deepEqual(translate(['Hình 28.4-1', 'Fig. 28.4-1'], '7-10'), ['Hình 28.4-1', 'Fig. 28.4-1']); assert.equal(translate('Fig. 27.4-8', '7-22'), 'Fig. 27.3-8')
})
