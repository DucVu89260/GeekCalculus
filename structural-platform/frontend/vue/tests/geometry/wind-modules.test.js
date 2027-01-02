import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CALCULATORS, GROUPS, SAP_NONE, compute, defaults, fieldsOf, sapDefaults, sapForm, hasSapLoads, sapLoads, sapModels, sapRows, sapText, sapTotals, sapZones, toInput } from '../../../../standards/wind/index.mjs'
import { gust, velocityQuiet } from '../../../../standards/wind/common.mjs'
import { evaluate } from '../../../../standards/wind/expression.mjs'
import { GCp, HIGH, LOW_ROOFS, LOW_WALL } from '../../../../standards/wind/cladding-data.mjs'
import { claddingLow, hipStrips, openCN, reductionFor, roofPlan } from '../../../../standards/wind/cladding.mjs'
import { caseA } from '../../../../standards/wind/low-rise.mjs'
import { bandTops, patterns, zoneOn } from '../../../../standards/wind/sap-loads.mjs'
import { MODELS } from '../../../../standards/wind/models.mjs'
import { render, scene } from '../../../../standards/wind/scene.mjs'
import { leewardRoof, windwardRoof } from '../../../../standards/wind/directional.mjs'
import { wallTable } from '../../../../standards/wind/directional-simplified.mjs'
import { obliqueRegions, openCf, signCf, slender, towerCf } from '../../../../standards/wind/other-structures.mjs'
import { CLADDING_200, PNET30_200, PS30_200, ROOFS_200, ROOF_SLOPES } from '../../../../standards/wind/tables.mjs'

const reference = JSON.parse(readFileSync(new URL('./wind-reference.json', import.meta.url)))
const surfaces = JSON.parse(readFileSync(new URL('./wind-surfaces.json', import.meta.url)))
const near = (a, b, relative = 1e-6, name = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * relative + 1e-12, `${name} ${a} != ${b}`)
const run = (id, form = {}) => compute(CALCULATORS[id], { ...defaults(CALCULATORS[id]), ...form })
const value = (r, label) => { const m = r.main.find(k => (Array.isArray(k.label) ? k.label[1] : k.label) === label); assert.ok(m, `${label} in ${r.main.map(k => k.label).join('; ')}`); return m.value }
const tables = r => r.blocks.flatMap(b => b.items).filter(k => k.type === 'table' || k.rows)
const q200 = (hft, exposure, floor30) => velocityQuiet({ V: 200 * 0.44704, exposure, Kd: 0.85, topography: 'none' }, hft * 0.3048, { floor30 }).q / 0.04788026

test('independent reference program: directional and envelope procedures', () => {
  let r = run('directional-building'); const g = reference.gable
  near(value(r, 'Wind normal to the ridge: F'), g.F); near(value(r, 'Wind normal to the ridge: uplift'), g.uplift); near(value(r, 'Wind parallel to the ridge: F'), g.along, 1e-5)
  // Moments integrated over the gable height by a separate program: the load above the eave acts at the centroid of the triangle.
  near(value(r, 'Wind parallel to the ridge: M'), 1303.7449, 2e-4); near(value(run('directional-building', { D: 24, W: 36, he: 12, theta: 30, V: 54.5, exposure: 'B', enclosure: 'partial' }), 'Wind parallel to the ridge: M'), 3541.1959, 2e-4)
  r = run('low-rise-envelope'); const e = reference.envelope
  near(value(r, 'Normal to the ridge: horizontal force F'), e.normal); near(value(r, 'Parallel to the ridge: horizontal force F'), e.parallel); near(value(r, 'Largest pressure, zone 1E'), e.maxPressure); near(value(r, 'Largest suction, zone 2E'), e.maxSuction)
})
test('independent surface program: hip, monoslope, mansard, flat and gable roofs, parapets, every SAP2000 pattern', () => {
  let n = 0
  for (const [id, cases] of Object.entries(surfaces)) for (const { form, report, patterns } of cases) {
    const k = sapOf(id, { ...form, V: 45, hasParapet: Boolean(form.hp) }, { bands: 1 }); const g = k.r.geometry; const all = g.totals; const sums = sapTotals(id, k.input, g, k.loads)
    for (const [name, F] of Object.entries(patterns)) { n += 1; const size = Math.hypot(...F); sums.find(t => t.name === name).F.forEach((v, c) => assert.ok(Math.abs(v - F[c]) < 1e-3 * size, `${id} ${form.roof} ${name}: ${v} / ${F[c]}`)) }
    for (const [wind, e] of Object.entries(report)) {
      if (!all) { near(g.F[wind[0]], e.F); continue }
      const t = wind[0] === 'X' ? all.y ?? all.parallel : all.x ?? all.normal ?? all[wind === 'Y+' ? 'low' : 'high']; near(t.F, e.F); near(t.U, e.U)
    }
  }
  assert.equal(n, 96)
})
test('independent reference program: components and cladding', () => {
  let r = run('cladding-low-rise', { h: 7, V: 50, exposure: 'B', theta: 20, enclosure: 'partial', roofArea: 5, wallArea: 3 }); const c = reference.cladding
  near(value(r, 'Roof, largest suction (zone 3)'), c.roof3); near(value(r, 'Roof, largest pressure (zone 1)'), c.roofPlus); near(value(r, 'Walls, largest suction (zone 5)'), c.wall5); near(value(r, 'Walls, largest pressure (zone 4)'), c.wallPlus)
  r = run('cladding-high-rise', { h: 75, V: 48, exposure: 'B', roofArea: 4, wallArea: 4 }); const h = reference.high
  near(value(r, 'Walls, largest suction (zone 5)'), h.wall5); near(value(r, 'Roof, largest suction (zone 3)'), h.roof3); near(value(r, 'Walls, largest pressure (zone 4, 5)'), h.plusTop)
})
test('independent reference program: other structures and special roofs', () => {
  let r = run('solid-sign', { B: 24, s: 3, h: 10 }); let e = reference.sign
  near(value(r, 'F, cases A and B'), e.F); near(value(r, 'M at the base'), e.M); near(value(r, 'T, case B'), e.T); near(value(r, 'ΣF, case C'), e.C)
  r = run('solid-sign', { B: 15, s: 3, h: 3, eps: 0.8, corner: true, Lr: 3 }); e = reference.wall
  near(value(r, 'F, cases A and B'), e.F); near(value(r, 'M at the base'), e.M); near(value(r, 'ΣF, case C'), e.C)
  r = run('chimney-tank', { D: 3, top: 2, h: 30, surface: 'rough', exposure: 'D' }); near(value(r, 'Total horizontal force F'), reference.chimney.F); near(value(r, 'M at ground level'), reference.chimney.M)
  r = run('trussed-tower', { section: 'triangle', h: 45, w: 5, top: 1, eps: 0.2, epsTop: 0.2, round: true }); near(value(r, 'F, wind normal to a face'), reference.tower.F); near(value(r, 'M at the base, wind normal to a face'), reference.tower.M)
  r = run('rooftop-equipment', { h: 6, B: 12, L: 15, b: 5, l: 6, t: 3 }); near(value(r, 'Lateral force F_{h}'), reference.rooftop.Fh); near(value(r, 'Uplift F_{v}'), reference.rooftop.Fv)
  r = run('free-roof', { theta: 15 }); near(value(r, 'Wind toward the low edge, γ = 180°: largest downward force'), reference.freeRoof.down)
  r = run('domed-roof'); near(value(r, 'Case A: uplift'), reference.dome.upliftA, 1e-3)
})
test('topographic factor, flexible gust effect and the commentary example (Tables C26.9-1 and C26.9-2)', () => {
  const quiet = { calc: (l, f, t, v) => evaluate(t, v), note() {}, text() {}, given: (l, v) => v }
  const s = reference.site
  const v = velocityQuiet({ V: 40, exposure: 'C', Kd: 0.85, topography: 'hill', hillH: 40, hillL: 160, hillX: 30, hillSide: 'up' }, 20); near(v.Kzt, s.Kzt); near(v.q, s.q)
  const G = (o, i) => gust(quiet, { gust: 'flexible', frequency: 'known', ...i }, o).G
  near(G({ h: 120, B: 40, L: 25 }, { V: 40, exposure: 'B', n1: 0.3, beta: 0.015 }), s.Gf, 2e-3)
  near(G({ h: 182.88, B: 30.48, L: 30.48 }, { V: 40.23, exposure: 'B', n1: 0.2, beta: 0.01 }), 1.062, 2e-3)
})
test('Table 27.3-1 exposure coefficients', () => {
  for (const [z, ...k] of [[15, 0.57, 0.85, 1.03], [30, 0.7, 0.98, 1.16], [60, 0.85, 1.13, 1.31], [100, 0.99, 1.26, 1.43], [200, 1.2, 1.46, 1.61], [500, 1.56, 1.77, 1.89]]) 'BCD'.split('').forEach((exposure, n) => assert.ok(Math.abs(velocityQuiet({ V: 40, exposure, Kd: 0.85, topography: 'none' }, z * 0.3048).K - k[n]) < 0.0085))
})
// Zone 1 takes the suction for h/L ≥ 1 and the pressure for h/L ≤ 0.25, the worst rows of Fig. 27.4-1.
test('Table 27.6-2 roof pressures reproduce Part 1 with G = 0.85 and GCpi = ±0.18', () => {
  for (const h of [15, 60, 100, 160]) {
    const q = q200(h, 'C'); const t = ROOFS_200[h]; [0.85 * -1.3 * 0.8 - 0.18, 0.85 * -0.9 - 0.18, 0.85 * -0.7 - 0.18].forEach((c, k) => near(t.edge[k] / q, c, 4e-3))
    ROOF_SLOPES.slice(2).forEach((theta, n) => { const minus = Math.min(windwardRoof(theta, 1)[0], 0); const plus = windwardRoof(theta, 0.25).at(-1); const [z1, z2] = t.case1[n + 2]; near(z1 / q, 0.85 * minus - 0.18, 0.01, `${h} ${theta}`); near(z2 / q, 0.85 * leewardRoof(theta, 1) - 0.18, 2e-3); near(t.case2[n + 2][0] / q, 0.85 * plus + 0.18, 0.01, `${h} ${theta} +`) })
  }
})
test('Table 27.6-1 net wall pressure at the top equals 1.3 G_f q_h within 3.5% for a 24 m wide building', () => {
  const quiet = { calc: (l, f, t, v) => evaluate(t, v), note() {}, text() {}, given: (l, v) => v }
  for (const exposure of ['B', 'C', 'D']) for (const h of [80, 100, 120, 160]) for (const V of [110, 200]) { const i = { V: V * 0.44704, exposure, Kd: 0.85, topography: 'none', gust: 'flexible', frequency: 'known', n1: 75 / h, beta: 0.015 }; const G = gust(quiet, i, { h: h * 0.3048, B: 24.384, L: 24.384 }).G; near(1.3 * G * velocityQuiet(i, h * 0.3048).q / 0.04788026, wallTable(exposure, h, V, 1)[0], 0.035, `${exposure} ${h} ${V}`) }
})
test('Fig. 28.6-1 pressures equal differences of the Part 1 coefficients', () => {
  const q = q200(30, 'B', true); const flat = PS30_200[0][1]; const c = caseA(0)
  const expected = [c['1E'] - c['4E'], c['2E'] - c['3E'], c[1] - c[4], c[2] - c[3], -1.07 - 0.18, c['3E'] - 0.18, c[2] - 0.18, c[3] - 0.18]
  expected.forEach((v, k) => near(flat[k] / q, v, 5e-3, `zone ${'ABCDEFGH'[k]}`))
})
test('Fig. 30.5-1 net pressures equal GCp ± 0.18 of Figs. 30.4-1 and 30.4-2 for every zone and area', () => {
  const q = q200(30, 'B', true)
  for (const [key, zones] of [...['a', 'b', 'c'].map(k => [k, LOW_ROOFS[k].zones]), ['wall', LOW_WALL.zones]]) for (const [zone, rows] of Object.entries(PNET30_200[key])) for (const [area, plus, minus] of rows) { near(plus / q, GCp(zones[zone].plus, area) + 0.18, 4e-3, `${key}${zone} ${area}`); near(minus / q, GCp(zones[zone].minus, area) - 0.18, 4e-3, `${key}${zone} ${area}`) }
})
test('Table 30.7-2 equals GCp ± 0.18 at 10 ft² for every height', () => {
  for (const [h, t] of Object.entries(CLADDING_200)) { const q = q200(+h, 'C'); [1, 2, 3].forEach((z, k) => near(t.flat[0][k] / q, GCp(HIGH.roof.zones[z].minus, 10) - 0.18, 3e-3)); [4, 5].forEach(z => near(t.flat[0][z - 1] / q, GCp(HIGH.wall.zones[z].minus, 10) - 0.18, 3e-3)); [1, 2, 3].forEach((z, k) => near(t.hip[0][k] / q, GCp(LOW_ROOFS.b.zones[z].minus, 10) - 0.18, 3e-3)) }
})
test('Fig. 29.4-1, 29.5-1, 29.5-2 and 29.5-3 printed values and interpolation', () => {
  for (const [s, b, c] of [[1, 0.05, 1.8], [1, 45, 1.3], [0.9, 2, 1.5], [0.5, 45, 1.75], [0.1, 0.01, 1.95], [0.7, 5, 1.55], [0.8, 5, 1.5]]) near(signCf(s, b), c)
  assert.deepEqual(obliqueRegions(2).map(r => +r.Cf.toFixed(3)), [2.25, 1.5]); assert.deepEqual(obliqueRegions(45).map(r => +r.Cf.toFixed(3)), [4.3, 2.55, 1.95, 1.85, 1.85, 1.1, 0.55]); near(obliqueRegions(8.5)[0].Cf, 3.6)
  near(slender([1.3, 1.4, 2], 16), 1.7); assert.equal(openCf(0.09, 'flat'), 2); assert.equal(openCf(0.1, 'fast'), 0.9); assert.equal(openCf(0.3, 'slow'), 1.5)
  near(towerCf('square', 0.2, false, false), 2.98); near(towerCf('square', 0.5, false, true), 2.05 * 1.2); near(towerCf('triangle', 0.2, true, true), 2.596 * 0.5904)
})
test('Chapter 30 figure notes and area steps', () => {
  assert.deepEqual(openCN('mono', 'clear', 7.5, 3, 1, 1), [3.2, -4.2]); assert.deepEqual(openCN('mono', 'clear', 7.5, 3, 3, 1), [2.4, -2.1]); assert.deepEqual(openCN('mono', 'clear', 7.5, 3, 5, 1), [1.6, -1.4])
  near(reductionFor('flat', 5, '−', 500), 0.6); near(reductionFor('flat', 1, '−', 10), 1); near(reductionFor('gable', 1, '−', 70.71), 0.95, 1e-4)
  const zone = (form, z) => tables(run('cladding-low-rise', form)).find(t => /design pressures/.test(t.title?.[1] ?? '') && t.title[1].startsWith('Roof')).rows.find(r => r[1] === z)[5]
  assert.equal(zone({ theta: 5, hasParapet: true, hp: 9 }, '3'), zone({ theta: 5, hasParapet: true, hp: 9 }, '2')); assert.notEqual(zone({ theta: 5, hasParapet: true, hp: 8.5 }, '3'), zone({ theta: 5 }, '2'))
  assert.equal(zone({ roof: 'hip', theta: 20 }, '3'), zone({ roof: 'hip', theta: 20 }, '2')); assert.ok(claddingLow.editions.includes('7-10'))
})
test('published worked example: SkyCiv, plant building in open terrain, V = 120 mph, partially enclosed', () => {
  // 64 ft × 104 ft, eave 30 ft, 3:16 slope, h = 33 ft. Published values in psf, read on 2026-12-30.
  const form = { D: 64 * 0.3048, W: 104 * 0.3048, he: 30 * 0.3048, theta: 10.62, V: 120 * 0.44704, enclosure: 'partial' }; const t = tables(run('directional-building', form)).filter(k => k.title[1] === 'Design pressures (kPa)'); const psf = v => v / 0.04788026
  const row = (n, name) => t[n].rows.find(r => r[0][1] === name)
  near(psf(row(0, 'Leeward wall')[5]), -30.55, 5e-3); near(psf(row(0, 'Side walls')[5]), -35.88, 5e-3); near(psf(row(0, 'Windward wall')[6]), 35.35, 5e-3); near(psf(row(0, 'Windward roof')[5]), -40.87, 0.02)
  const c = tables(run('cladding-low-rise', { D: form.D, W: form.W, h: 33 * 0.3048, theta: 10.62, V: form.V, enclosure: 'partial', wallArea: 33.3 * 0.092903, roofArea: 225.33 * 0.092903 })); const roof = c.find(k => k.title[1].startsWith('Roof')); const wall = c.find(k => k.title[1].startsWith('Walls'))
  const p = (table, zone, sign) => psf(table.rows.find(r => r[1] === zone && Math.sign(r[4]) === sign)[4]); near(p(roof, '1', 1), 26.63, 5e-3); near(p(roof, '1', -1), -42.3, 5e-3); near(p(roof, '2', -1), -54.83, 5e-3); near(p(roof, '3', -1), -79.89, 5e-3); near(p(wall, '4', -1), -48.56, 0.01); near(p(wall, '5', -1), -54.83, 0.012)
})
test('every calculator computes from its defaults and from every option, draws its figure and has both languages', () => {
  const groups = GROUPS.map(g => g[0]); let count = 0
  for (const c of Object.values(CALCULATORS)) {
    assert.ok(groups.includes(c.group)); const base = defaults(c); const forms = [base]
    for (const f of fieldsOf(c)) { if (f.kind === 'select') for (const o of f.options) forms.push({ ...base, [f.key]: o[0] }); if (f.kind === 'check') forms.push({ ...base, [f.key]: !base[f.key] }) }
    for (const form of forms) { const r = compute(c, form); count += 1; if (r.status === 'OUTSIDE_SCOPE') { assert.ok(r.reason[0] && r.reason[1]); assert.notEqual(form, base, c.id); continue }
      assert.equal(r.status, 'COMPUTED', `${c.id} ${JSON.stringify(r)}`); for (const m of r.main) assert.ok(Number.isFinite(m.value), `${c.id} ${m.label}`); for (const vi of [true, false]) { const f = c.figure(form2(c, form), r, vi); assert.ok(f.title && !/NaN|undefined/.test(JSON.stringify(f)), `${c.id} figure`) }
      assert.ok(!/NaN|undefined/.test(JSON.stringify(r.blocks)), `${c.id} blocks`) }
  }
  assert.ok(count > 100)
})
const form2 = (c, form) => Object.fromEntries(fieldsOf(c).map(f => [f.key, f.kind === 'num' ? Number(form[f.key]) : form[f.key]]))
test('missing input and cases outside the figures are reported, not computed', () => {
  assert.equal(run('directional-building', { V: '' }).status, 'INPUT_REQUIRED'); assert.equal(compute(CALCULATORS['low-rise-simplified'], { ...defaults(CALCULATORS['low-rise-simplified']), edition: '7-16' }).status, 'OUTSIDE_SCOPE')
  for (const [id, form] of [['cladding-low-rise', { h: 19 }], ['cladding-high-rise', { h: 18 }], ['directional-simplified', { roof: 'gable', theta: 12 }], ['directional-simplified', { h: 49 }], ['directional-simplified', { n1: 0.5 }], ['solid-sign', { eps: 0.6 }], ['open-sign', { eps: 0.8 }], ['free-roof', { h: 20 }], ['domed-roof', { f: 1 }], ['low-rise-envelope', { D: 6 }], ['cladding-low-rise', { roof: 'hip', theta: 35 }], ['trussed-tower', { frequency: 'known', n1: 0.5 }], ['directional-simplified', { Kd: 0.9 }]]) assert.equal(run(id, form).status, 'OUTSIDE_SCOPE', `${id} ${JSON.stringify(form)}`)
})
test('roof plans place the zones of the figures', () => {
  const at = (layout, x, y) => roofPlan(layout, 40, 20, 2).filter(([, u, v, w, d]) => x > u && x < u + w && y > v && y < v + d).at(-1)[0]
  assert.deepEqual([at('edge', 1, 1), at('edge', 3, 1), at('edge', 20, 10)], ['3', '2', '1']) // Fig. 30.4-2A
  assert.deepEqual([at('gable', 1, 9), at('gable', 20, 9), at('gable', 1, 5), at('gable', 20, 5)], ['3', '2', '2', '1']) // Fig. 30.4-2B
  assert.deepEqual([at('high', 3, 1), at('high', 1, 3), at('high', 3, 3), at('high', 5, 1)], ['3', '3', '1', '2']) // Fig. 30.6-1
  assert.deepEqual([at('mono10', 7, 3), at('mono10', 9, 3), at('mono10', 3, 10), at('mono10', 3, 17), at('mono10', 20, 19), at('mono10', 20, 10)], ["3'", "2'", "2'", '3', '2', '1']) // Fig. 30.4-5A
  assert.deepEqual([at('mono30', 7, 3), at('mono30', 20, 3), at('mono30', 1, 19), at('mono30', 3, 10)], ['3', '2', '2', '1']) // Fig. 30.4-5B
  assert.deepEqual([at('rings', 20, 1), at('rings', 20, 3), at('rings', 20, 5)], ['3', '2', '1']) // Fig. 30.8-1
})
test('roof slope by ridge height or percent gives the same result as the angle', () => {
  for (const id of ['low-rise-envelope', 'low-rise-simplified', 'directional-building', 'cladding-low-rise', 'cladding-low-rise-simplified']) {
    const c = CALCULATORS[id]; const base = { ...defaults(c), roof: 'gable', D: 20, W: 40, he: 6 }
    for (const rise of [1, 3]) {
      const theta = Math.atan(rise / 10) * 180 / Math.PI; const h = theta <= 10 ? 6 : 6 + rise / 2
      const byAngle = compute(c, { ...base, theta, h }); const byRidge = compute(c, { ...base, slopeBy: 'ridge', hr: 6 + rise }); const byPercent = compute(c, { ...base, h, slopeBy: 'percent', percent: rise * 10 })
      assert.equal(byAngle.status, 'COMPUTED', id)
      for (const other of [byRidge, byPercent]) byAngle.main.forEach((k, n) => assert.ok(Math.abs(k.value - other.main[n].value) < 1e-9, `${id} ${k.label}`))
    }
    assert.equal(compute(c, { ...base, slopeBy: 'ridge', hr: 5 }).status, 'OUTSIDE_SCOPE', id)
  }
})
test('members by span and spacing: area l·max(s; l/3) and line load p·s', () => {
  const c = CALCULATORS['cladding-low-rise']; const base = defaults(c)
  const member = compute(c, { ...base, roofBy: 'member', roofSpan: 6, roofSpacing: 1.5 }); const area = compute(c, { ...base, roofArea: 12 })
  const suction = area.main.find(k => k.label[1].startsWith('Roof, largest suction')).value
  assert.ok(Math.abs(member.main.find(k => k.label[1].startsWith('Roof member')).value - suction * 1.5) < 1e-9)
  assert.equal(compute(c, { ...base, roofBy: 'member', roofSpan: null }).status, 'INPUT_REQUIRED')
})
test('SAP2000 areas: zones by wind direction and corner', () => {
  const at = name => p => zoneOn(...name, p); const both = Object.fromEntries(patterns().map(p => [p.name, p])); assert.deepEqual(Object.keys(both), ['WX1+', 'WX1-', 'WY1+', 'WY1-', 'WX2+', 'WX2-', 'WY2+', 'WY2-'])
  const zones = (p, list) => list.map(([face, strip]) => at([face, strip])(p))
  assert.deepEqual(zones(both['WY1+'], [[1], [2], [3], [4], [5], [1, 1], [1, 2], [4, 2], [5, 1]]), ['1', '2', '3', '4', null, '1E', '1E', '4E', null]); assert.deepEqual(zones(both['WY1-'], [[1], [2], [3], [4]]), ['4', '3', '2', '1'])
  assert.deepEqual(zones(both['WX1+'], [[5], [6], [5, 1], [5, 2], [6, 1], [1, 1], [1, 2], [4, 1]]), ['5', '6', '5E', '5E', '6E', '1E', '1', '4E'])
  const one = Object.fromEntries(patterns({ corners: true }).map(p => [p.name, p])); assert.deepEqual(zones(one['WY1-C2'], [[4], [4, 2], [4, 1], [1, 2]]), ['1', '1E', '1', '4E']); assert.equal(zoneOn(5, 2, one['WX1+C1']), '5'); assert.equal(zoneOn(5, 1, one['WX1+C1']), '5E')
})
const sapOf = (id, more = {}, form = {}) => { const c = CALCULATORS[id]; const f = { ...defaults(c), ...more }; const r = compute(c, f); assert.equal(r.status, 'COMPUTED'); const loads = sapLoads(id, toInput(c, f), r.geometry, { ...sapDefaults(id), on: true, ...form }); return { r, loads, input: toInput(c, f), at: (area, pattern) => loads.rows.find(k => k.area === area).values[loads.patterns.indexOf(pattern)] } }
test('SAP2000 loads: values against hand calculation', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`)
  const low = sapOf('low-rise-envelope', { hasParapet: true, hp: 10, overhang: true }); const { q, GCpi, A } = low.r.geometry
  assert.deepEqual(low.loads.rows.filter(r => r.part === 'main').map(r => r.area), ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L1E1', 'L2E1', 'L3E1', 'L4E1', 'L5E1', 'L6E1', 'L1E2', 'L2E2', 'L3E2', 'L4E2', 'L5E2', 'L6E2'])
  near(low.at('L1', 'WY1+'), q * (A[1] - GCpi)); near(low.at('L1', 'WY2-'), q * (A[4] + GCpi)); near(low.at('L2E1', 'WX1+'), q * (-1.07 - GCpi)); near(low.at('L6', 'WX2+'), q * (-0.29 + GCpi)); near(low.at('OH2', 'WY1+'), q * (A[2] - 0.7)); near(low.at('OH3', 'WY1+'), q * A[3])
  near(low.at('PA1', 'WY1+') / low.at('PA4', 'WY1+'), -1.5); near(low.at('PA1', 'WY1+'), low.at('PA1', 'WY2+')); assert.equal(low.at('PA1', 'WX1+'), null); assert.ok(low.at('PA5', 'WX1+') > 0 && low.at('PA6', 'WX1+') < 0)
  assert.equal(sapOf('low-rise-envelope', {}, { edges: 'none' }).loads.rows.length, 6); assert.equal(sapOf('low-rise-envelope', {}, { edges: 'each' }).loads.patterns.length, 16)
  // D = 24, W = 48, he = 9 m, θ = 15°: h = 10.608 m. Wind Y: L/B 0.5, h/L 0.442. Wind X: L/B 2, h/L 0.221, first strip −0.9.
  const high = sapOf('directional-building', { hasParapet: true, hp: 13 }, { tops: [2.5] }); const { qh, qi } = high.r.geometry; const G = 0.85
  near(high.at('H4-1', 'WY1+'), -0.5 * qh * G - qi); near(high.at('H6-2', 'WX2+'), -0.3 * qh * G + qi); near(high.at('H1-1', 'WX1+'), -0.7 * qh * G - qi); near(high.at('H2', 'WX1-'), -0.9 * qh * G - qi); near(high.at('H3', 'WX4+'), -0.18 * qh * G + qi); near(high.at('H3', 'WY1+'), -0.5 * qh * G - qi); near(high.at('H2', 'WX3-'), -0.18 * qh * G - qi); near(high.at('H1-2', 'WY3+'), high.at('H1-2', 'WY1+')); assert.ok(high.at('H2', 'WY3+') > high.at('H2', 'WY1+')); assert.deepEqual(high.loads.patterns, [1, 2, 3, 4].flatMap(k => [`WX${k}+`, `WX${k}-`, `WY${k}+`, `WY${k}-`]))
  assert.ok(high.at('H1-1', 'WY1+') < high.at('H1-2', 'WY1+') && high.at('H1-2', 'WY1+') < high.at('H1-3', 'WY1+') && high.at('H5-4', 'WX1+') > high.at('H5-3', 'WX1+')); near(high.at('H1-3', 'WY1+'), high.at('H4-3', 'WY1-'))
  // θ < 10°, L = 63 m, h = 6 m: the leeward half starts beyond 2h, so it takes −0.3.
  const flat = sapOf('directional-building', { D: 63, W: 174, he: 6, theta: 5.71 }); near(flat.at('H2', 'WY1+'), -0.9 * flat.r.geometry.qh * G - flat.r.geometry.qi); near(flat.at('H3', 'WY1+'), -0.3 * flat.r.geometry.qh * G - flat.r.geometry.qi)
  const mono = sapOf('directional-building', { roof: 'mono' }, { bands: 1 }); assert.deepEqual(mono.loads.rows.map(r => r.area), ['H1', 'H4-1', 'H4-2', 'H5-1', 'H5-2', 'H6-1', 'H6-2', 'H2'])
  assert.deepEqual(bandTops({ bands: 3, tops: [] }, 9), [3, 6, 9]); assert.equal(bandTops({ bands: 3, tops: [5, 4] }, 9), null); assert.ok(sapOf('directional-building', {}, { tops: [20] }).loads.error)
  const free = sapOf('free-roof'); const p = free.r.geometry.drawn; near(free.at('CN1', 'WY1+'), p.mono0A[0]); near(free.at('CN2', 'WY1-'), p.mono180A[0]); near(free.at('CN1', 'WY2-'), p.mono180B[1]); near(free.at('CN2', 'WX1+'), -0.8 * free.r.geometry.q * G); near(free.at('CN2', 'WX2-'), 0.8 * free.r.geometry.q * G)
  const shared = sapOf('free-roof', {}, { cases: 'both' }); assert.equal(shared.loads.patterns.length, 16); near(shared.at('CN1', 'WY3+'), shared.at('CN1', 'WY1+')); near(shared.at('CN1', 'WY4-'), shared.at('CN1', 'WY2-'))
})
test('SAP2000 loads: the sums over the areas equal the forces of the report', () => {
  const totals = (id, more, form) => { const k = sapOf(id, more, form); const list = sapTotals(id, k.input, k.r.geometry, k.loads); return { ...k, g: k.r.geometry, F: name => list.find(t => t.name === name).F, report: name => list.find(t => t.name === name).report } }; const close = (a, b) => near(a, b, 1e-9)
  // One wall band up to 15 ft, where qz is constant: the sums have no rounding up. 3: second roof Cp, the larger push; 1: first Cp, the larger uplift.
  for (const [roof, theta] of [['gable', 20], ['hip', 20], ['mansard', 30]]) { const k = totals('directional-building', { roof, theta, he: 4.57 }, { bands: 1 }); const t = k.g.totals.normal ?? k.g.totals.x; close(k.F('WY3+')[1], t.F); close(k.F('WY1+')[2], t.U); close(k.F('WY3-')[1], -t.F); assert.equal(k.report('WY3+'), t.F) }
  const mansard = totals('directional-building', { roof: 'mansard', theta: 30, he: 4.57 }, { bands: 1 }); close(mansard.F('WX3+')[0], mansard.g.totals.y.F); close(mansard.F('WX1+')[2], mansard.g.totals.y.U)
  const mono = totals('directional-building', { roof: 'mono', theta: 12, he: 4.57 }, { bands: 1 }); close(mono.F('WY1+')[2], mono.g.totals.low.U); close(mono.F('WY1-')[2], mono.g.totals.high.U)
  const parapet = totals('directional-building', { roof: 'hip', theta: 20, he: 4.57, hasParapet: true, hp: 6 }, { bands: 1 }); close(parapet.F('WY3+')[1], parapet.g.totals.normal.F)
  // Hip ends of the low-rise method: pressures of both halves by hand, and no force left along the ridge without edge strips.
  const low = totals('low-rise-envelope', { roof: 'hip' }, { edges: 'none' }); const { q, A, GCpi } = low.g; const { D, W, he } = low.input; close(low.F('WY1+')[1], q * (W * he * (A[1] - A[4]) + (2 * W - D) / 2 * low.g.rise * (A[2] - A[3]))); close(low.F('WY1+')[2], -q * W * D * ((A[2] + A[3]) / 2 - GCpi)); near(low.F('WY1+')[0] + 1, 1)
  const edged = totals('low-rise-envelope', { roof: 'hip' }, { edges: 'each' }); close(edged.at('L7-1', 'WY1+C1'), q * (A['2E'] - GCpi)); close(edged.at('L8-1', 'WY1+C1'), q * (A[2] - GCpi)); close(edged.at('L8-2', 'WY1+C2'), q * (A['3E'] - GCpi)); assert.ok(edged.report('WY1+C1') > 0)
  for (const roof of ['mono', 'pitched', 'trough']) { const free = totals('free-roof', { roof, theta: 15 }); const p = free.g.drawn[`${roof === 'mono' ? 'mono0' : roof}A`]; const A2 = free.input.D * free.input.W / 2; close(free.F('WY1+')[2], -(p[0] + p[1]) * A2); close(free.F('WY1+')[1], (roof === 'pitched' ? p[0] - p[1] : roof === 'trough' ? p[1] - p[0] : -p[0] - p[1]) * A2 * Math.tan(Math.PI / 12)) }
})
test('SAP2000 loads of arches, signs, towers, tanks and equipment equal the report', () => {
  const close = (a, b) => near(a, b, 1e-9); const all = (id, more, form) => { const k = sapOf(id, more, form); const list = sapTotals(id, k.input, k.r.geometry, k.loads); const main = k.r.main.map(m => [m.label[1] ?? m.label, m.value]); return { ...k, list, F: name => list.find(t => t.name === name).F, main: text => main.find(m => m[0].startsWith(text))[1] } }
  // Arch: uplift of the three parts; the horizontal force of a uniform pressure on both sides is zero.
  const arch = all('arched-roof', { S: 40, f: 10, he: 4.57 }, { bands: 1, panels: 12 }); close(Math.max(arch.F('WY1+')[2], arch.F('WY3+')[2]), arch.main('Roof uplift, wind normal')); const { q, G, c, pi } = arch.r.geometry
  close(arch.at('AR2-1', 'WY1+'), q * G * c.windward[0] - pi); close(arch.at('AR3-1', 'WY1-'), q * G * c.windward[0] - pi); close(arch.at('AR2-3', 'WY3+'), q * G * c.windward[1] - pi); close(arch.at('AR9-6', 'WY4+'), q * G * c.centre + pi); near(arch.F('WX3+')[1] + 1, 1)
  const ground = all('arched-roof', { he: 0 }); assert.deepEqual(ground.loads.rows.filter(r => !r.roof).map(r => r.area), ['AR5', 'AR6'])
  // Solid sign: F and torsion of cases A, B and C about the centre.
  for (const more of [{}, { B: 30, s: 4, h: 4 }, { B: 30, s: 4, h: 8, corner: true }, { B: 3, s: 4 }]) { const sign = all('solid-sign', more); const torsion = name => { const k = sign.loads.patterns.indexOf(name); return sign.loads.rows.reduce((t, r) => t + r.values[k] * (r.x[1] - r.x[0]) * sign.input.s * (sign.input.B / 2 - (r.x[0] + r.x[1]) / 2), 0) }
    for (const t of sign.list) near(Math.abs(t.F[1]), t.report, 1e-9); close(sign.F('WY1+')[1], sign.main('F, cases A')); near(torsion('WY1+') + 1, 1); close(torsion('WY2+'), sign.main('T, case B')); close(torsion('WY3+'), -sign.main('T, case B'))
    if (more.B !== 3) { close(sign.F('WY5-')[1], -sign.main('ΣF, case C')); assert.equal(sign.loads.patterns.length, 10) } else assert.equal(sign.loads.patterns.length, 6) }
  const open = all('open-sign', {}, { axis: 'X' }); close(open.F('WX1-')[0], -open.main('Horizontal force'))
  // Tank and tower: force and base moment for any division.
  for (const bands of [1, 3, 7]) { const tank = all('chimney-tank', { z0: 5, top: 4 }, { bands }); const k = tank.loads.patterns.indexOf('WX1+'); close(tank.F('WX1+')[0], tank.main('Total')); close(tank.loads.rows.reduce((s, r) => { const [a, b] = r.values[k]; const l = r.span[1] - r.span[0]; return s + (a + b) * l / 2 * r.span[0] + l * l * (a + 2 * b) / 6 }, 0), tank.main('M at ground'))
    for (const section of ['square', 'triangle']) { const mast = all('trussed-tower', { section }, { bands }); const moment = (name, n) => { const p = mast.loads.patterns.indexOf(name); return mast.loads.rows.reduce((s, r) => s + r.values[p][n] * mast.loads.levels[r.level], 0) }; close(mast.F('WY1+')[1], mast.main('F, wind normal')); close(moment('WY1-', 1), -mast.main('M at the base, wind normal')); if (section === 'square') { close(Math.hypot(...mast.F('WY2+')), mast.main('F, wind along')); close(moment('WX2+', 0) * Math.SQRT2, mast.main('M at the base, wind along')) } } }
  const unit = all('rooftop-equipment', { b: 3, l: 2, B: 30, L: 20 }, { cases: 'both' }); const turned = all('rooftop-equipment', { b: 2, l: 3, B: 20, L: 30 }); close(unit.F('WY4-')[1], -unit.main('Lateral')); close(unit.F('WY1+')[2], unit.main('Uplift')); close(unit.F('WX1+')[0], turned.main('Lateral')); assert.equal(unit.loads.patterns.length, 16)
})
test('SAP2000 loads: every calculator has a table or a reason', () => {
  for (const id of Object.keys(CALCULATORS)) { assert.equal(hasSapLoads(id) || id in SAP_NONE || id === 'site-parameters', true, id); if (!hasSapLoads(id)) continue
    const k = sapOf(id); const names = k.loads.rows.map(r => r.area); assert.equal(new Set(names).size, names.length); assert.ok(sapRows(k.loads).every(r => r.every(v => typeof v === 'string' || Number.isFinite(v)))); const all = JSON.stringify(sapModels(id, k.input, k.r.geometry, k.loads, false)[0].scene.items.filter(t => t.label).map(t => t.label)); if (id !== 'free-roof') for (const n of names) assert.ok(all.includes(`"${n}"`), `${id} ${n}`)
    for (const [en, drawn] of [[false, sapModels(id, k.input, k.r.geometry, k.loads, false)], [true, sapModels(id, k.input, k.r.geometry, k.loads, true)]]) for (const d of drawn) assert.doesNotMatch(JSON.stringify(render(d.scene, { az: -55, el: 24, ...d.view }, d.size).shapes), /NaN|undefined|Infinity/, `${id} ${en}`) }
  assert.deepEqual(sapForm('solid-sign', { axis: 'X', panels: 7, bands: 2 }), { ...sapDefaults('solid-sign'), axis: 'X', bands: 2 })
})
test('SAP2000 loads: Cases 3 and 4', () => {
  for (const roof of ['flat', 'gable', 'hip', 'mono', 'mansard']) {
    const k = sapOf('directional-building', { roof }, { bands: 2, torsion: true, both: true }); const g = k.r.geometry; const list = sapTotals('directional-building', k.input, g, k.loads); const F = name => list.find(t => t.name === name).F; const p = (area, name) => k.at(area, name)
    assert.equal(k.loads.patterns.length, 96); assert.equal(new Set(k.loads.patterns).size, 96); assert.equal(sapOf('directional-building', { roof }, { both: true }).loads.patterns.length, 32)
    for (const [d, x, y] of [['WD1++', 'WX1+', 'WY1+'], ['WD4-+', 'WX4-', 'WY4+'], ['WD2+-', 'WX2+', 'WY2-']]) {
      near(p('H1-1A', d), 0.75 * p('H1-1A', y)); near(p('H6-2B', d), 0.75 * p('H6-2B', x)); near(p('H2A', d), 0.75 * Math[d[2] < '3' ? 'min' : 'max'](p('H2A', x), p('H2A', y)))
      if (roof !== 'flat') continue
      near(F(d)[0], 0.75 * F(x)[0]); near(F(d)[1], 0.75 * F(y)[1]); near(F(`${d}T1`)[0], 0.563 * F(x)[0]); near(F(`${d}T2`)[1], 0.563 * F(y)[1])
      // Torsion about the centre, counterclockwise from above: x Fy − y Fx of the halves.
      const turn = name => k.loads.rows.filter(r => r.part === 'main' && r.face !== 2 && r.face !== 3).reduce((s, r) => { const B = r.face > 4 ? k.input.D : k.input.W; const force = ([1, 5].includes(r.face) ? 1 : -1) * p(r.area, name) * (r.band[1] - r.band[0]) * B / 2; return s + (r.face > 4 ? -1 : 1) * force * (r.side === 1 ? -B / 4 : B / 4) }, 0)
      const M = 0.563 * 0.15 * (Math.abs(F(x)[0]) * k.input.D + Math.abs(F(y)[1]) * k.input.W); near(turn(`${d}T1`), M); near(turn(`${d}T2`), -M)
    }
  }
  assert.equal(sapForm('low-rise-envelope', { both: true }).both, false)
})
test('SAP2000 loads: domes keep the uplift of the report', () => {
  for (const f of [3, 7.5, 15]) for (const interpolation of ['angle', 'arc']) for (const panels of [8, 16]) {
    const k = sapOf('domed-roof', { f, interpolation }, { panels }); const main = name => k.r.main.find(m => m.label[1].startsWith(name)).value; const sums = sapTotals('domed-roof', k.input, k.r.geometry, k.loads); const at = n => sums.find(t => t.name === n).F
    assert.equal(k.loads.rows.length, 3 * panels); assert.equal(k.loads.patterns.length, 16)
    near(at('WX1+')[2], main('Case A: uplift'), 1e-3); near(at('WY3-')[2], main('Case B: uplift'), 1e-3)
    const H = main('Case B: horizontal'); assert.ok(Math.abs(at('WX3+')[0] - H) < 0.06 * Math.abs(H) + 0.1, `${at('WX3+')[0]} ${H}`)
    near(at('WY3-')[1], -at('WX3+')[0], 1e-6); assert.ok(Math.abs(at('WX3+')[1]) < 1e-6)
  }
})
test('SAP2000 loads: torsion, Case 2 and minimum loads', () => {
  const close = (a, b) => near(a, b, 1e-9); const all = (id, more, form) => { const k = sapOf(id, more, { torsion: true, least: true, ...form }); const list = sapTotals(id, k.input, k.r.geometry, k.loads); return { ...k, g: k.r.geometry, list, F: name => list.find(t => t.name === name).F, report: name => list.find(t => t.name === name).report } }
  /** Torsion of the walls about the centre of the building, from the side of each half. */
  const wallTorsion = (k, name, strips) => { const n = k.loads.patterns.indexOf(name); const X = name[1] === 'X'; const B = X ? k.input.D : k.input.W; return k.loads.rows.filter(r => r.part === 'main' && (X ? [5, 6] : [1, 4]).includes(r.face)).reduce((s, r) => { const h = r.band ? r.band[1] - r.band[0] : k.input.he; const [w, x] = r.strip ? [strips, (r.strip === 1 ? -1 : 1) * (B - strips) / 2] : [B / 2 - strips, (r.side === 1 ? -1 : 1) * (B / 2 - strips) / 2]; return s + ([1, 5].includes(r.face) ? 1 : -1) * r.values[n] * w * h * x }, 0) }
  for (const roof of ['flat', 'gable', 'hip', 'mono', 'mansard']) {
    const k = all('directional-building', { roof, theta: 20, he: 4.57 }, { bands: 1 }); assert.equal(k.loads.patterns.length, 52); const plain = sapOf('directional-building', { roof, theta: 20, he: 4.57 }, { bands: 1 }); const base = sapTotals('directional-building', plain.input, plain.r.geometry, plain.loads)
    for (const t of base) for (const c of [0, 1, 2]) { near(k.F(t.name)[c] + 1e3, t.F[c] + 1e3, 1e-9); for (const e of ['T1', 'T2']) near(k.F(`${t.name}${e}`)[c] + 1e3, 0.75 * t.F[c] + 1e3, 1e-9) }
    for (const n of ['WXM+', 'WXM-', 'WYM+', 'WYM-']) { close(Math.abs(k.F(n)[n[1] === 'X' ? 0 : 1]), k.report(n)); assert.equal(k.F(n)[2], 0) }
    if (roof !== 'mono') for (const [n, B] of [['WY1+', k.input.W], ['WY3-', k.input.W], ['WX4+', k.input.D]]) for (const [e, sign] of [['T1', -1], ['T2', 1]]) close(wallTorsion(k, n + e, 0), sign * 0.75 * k.F(n)[n[1] === 'X' ? 0 : 1] * 0.15 * B) // M_T = 0.75 F e; the gables are symmetric
  }
  assert.deepEqual(sapRows(all('directional-building', {}).loads).filter(r => r[1] === 'WXM-').map(r => r.slice(2)), Array(8).fill(['GLOBAL', 'X', -0.77, 'One way']))
  for (const roof of ['flat', 'gable', 'hip']) for (const edges of ['both', 'each', 'none']) { const k = all('low-rise-envelope', { roof, hasParapet: true, hp: 10.5 }, { edges }); const { q, A, GCpi, a } = k.g
    for (const n of ['WXM+', 'WXM-', 'WYM+', 'WYM-']) close(Math.abs(k.F(n)[n[1] === 'X' ? 0 : 1]), k.report(n))
    close(k.at('L1A', 'WY1+T1'), q * (A[1] - GCpi)); close(k.at('L1B', 'WY1+T1'), 0.25 * q * (A[1] - GCpi)); close(k.at('L4A', 'WY2+T2'), 0.25 * q * (A[4] + GCpi)); close(k.at('L6B', 'WX1+T1'), 0.25 * q * (-0.29 - GCpi)); assert.equal(k.at('L5A', 'WY1+T1'), null); close(k.at('L2A', 'WX1+T2'), k.at('L2B', 'WX1+T2')) // side walls and roof stay whole for wind along the ridge
    if (edges !== 'none') { close(k.at('L1E1', 'WY1+T1'), q * (A['1E'] - GCpi)); close(k.at('L1E2', 'WY1+T1'), 0.25 * q * (A[1] - GCpi)); const half = k.input.W / 2; const he = k.input.he; const hand = (c, e) => q * he * (((c * (half - 2 * a) * (half - 2 * a) / 2) + e * 2 * a * (half - a)) - 0.25 * c * half * half / 2); close(-wallTorsion(k, 'WY1+T1', 2 * a), hand(A[1] - A[4], A['1E'] - A['4E'])) }
    if (roof === 'hip') { close(k.at('L7-1', 'WY1+T2'), 0.25 * q * (A[2] - GCpi)); close(k.at('L7-1', 'WY1+T1'), q * (A[edges === 'none' ? 2 : '2E'] - GCpi)) }
    const text = JSON.stringify(sapModels('low-rise-envelope', k.input, k.g, k.loads, true)[0].scene.items.filter(t => t.label).map(t => t.label)); for (const r of k.loads.rows) assert.ok(text.includes(`"${r.area}"`), r.area) }
  assert.deepEqual(sapForm('solid-sign', { torsion: true, least: true }), sapDefaults('solid-sign')); assert.equal(sapForm('low-rise-envelope', { torsion: true }).torsion, true); assert.equal(sapDefaults('low-rise-envelope').torsion, false)
})
test('SAP2000 loads: rows, prefixes, saved form and figures', () => {
  const { loads } = sapOf('low-rise-envelope'); const rows = sapRows(loads); assert.equal(rows.length, 120); assert.ok(rows.every(r => /^W[XY]/.test(r[1]))); assert.match(sapText(loads).split('\n')[2], /^L1\tWX1\+\tLocal\t3\t-?\d+\.\d{4}\tOne way$/)
  assert.ok(sapOf('low-rise-envelope', {}, { main: '1' }).loads.error); assert.ok(sapOf('low-rise-envelope', { hasParapet: true, hp: 10 }, { parapet: 'l' }).loads.error)
  assert.deepEqual(sapForm('free-roof', { on: 1, main: '<b>', edges: 'x', bands: 99, tops: 'a' }), sapDefaults('free-roof')); const kept = { ...sapDefaults('free-roof'), on: true, main: 'CN2_', tops: [2, null], cases: 'both' }; assert.deepEqual(sapForm('free-roof', JSON.parse(JSON.stringify(kept))), kept)
  for (const [id, more] of [['low-rise-envelope', { overhang: true }], ['low-rise-envelope', { roof: 'flat', hasParapet: true, hp: 10 }], ['directional-building', { roof: 'mono', overhang: true }], ['directional-building', { roof: 'flat', hasParapet: true }], ['directional-building', { roof: 'hip', overhang: true, hasParapet: true }], ['directional-building', { roof: 'mansard', theta: 30, overhang: true }], ['low-rise-envelope', { roof: 'hip', overhang: true }], ['free-roof', { roof: 'trough' }]]) { const k = sapOf(id, more); const drawn = sapModels(id, k.input, k.r.geometry, k.loads, true); assert.equal(drawn.length, id === 'free-roof' ? 2 : 3); const all = JSON.stringify(drawn[0].scene.items.filter(t => t.label).map(t => t.label)); for (const r of k.loads.rows) assert.ok(all.includes(`"${r.area}"`), `${id} ${r.area} in the diagram`); const text = JSON.stringify(drawn.map(d => d.scene.items.filter(t => t.label).map(t => t.label))); for (const r of k.loads.rows) assert.ok(text.includes(`"${r.area}"`), `${id} ${r.area}`) }
})
test('3D figures: every shape option in both languages gives finite drawings to scale from any side', () => {
  for (const c of Object.values(CALCULATORS)) {
    const roof = fieldsOf(c).find(f => ['roof', 'section'].includes(f.key))
    for (const option of roof ? roof.options.map(o => o[0]) : [null]) for (const parapet of [false, true]) {
      const form = { ...defaults(c), ...(option && { [roof.key]: option }), hasParapet: parapet, ...(option === 'stepped' && { theta: 0, h: 10, h1: 4 }), ...(option === 'mansard' && { theta: 30 }) }; const r = compute(c, form); if (r.status !== 'COMPUTED') continue
      for (const vi of [true, false]) for (const k of MODELS[c.id](toInput(c, form), r.geometry, vi)) for (const [az, el] of [[-55, 24], [0, 6], [130, 50], [-90, 89]]) {
        const f = render(k.scene, { az, el }); const text = JSON.stringify(f.shapes) + k.title
        assert.ok(f.shapes.length > 12 && !/NaN|null|undefined|Infinity/.test(text), `${c.id} ${option} ${az}`); if (!vi) assert.doesNotMatch(text, /[ăđơưạảấầẩậắềểệỉịọỏốồổộớờởợụủứừửựỳ]/i, c.id)
      }
    }
  }
})
test('3D engine: hidden surfaces are painted from back to front on both sides', () => {
  for (const az of [-60, 30, 120, -150]) for (const first of [true, false]) {
    const eye = [Math.cos(az * Math.PI / 180), Math.sin(az * Math.PI / 180)]; const s = scene(); const near = () => s.box(4 * eye[0], 4 * eye[1], 0, 1, 1, 3, '#ff0000'); if (first) near(); s.box(0, 0, 0, 1, 1, 3, '#00ff00'); if (!first) near()
    const fills = render(s, { az, el: 10 }).shapes.filter(k => k[0] === 'path' && /^#/.test(k[1].fill)).map(k => k[1].fill); const at = (name, pick) => fills[pick](f => (name === 'red' ? /^#[c-f].0000$/ : /^#00[c-f].00$/).test(f))
    assert.ok(at('red', 'findLastIndex') > at('green', 'findLastIndex'), `${az} ${first}`)
  }
})
test('envelope figure: 2a strips on the long sides, a on the end walls, areas used in the base force', () => {
  const c = CALCULATORS['low-rise-envelope']; const form = { ...defaults(c), roof: 'flat' }; const r = compute(c, form); const a = r.geometry.a; const find = l => r.blocks.flatMap(b => b.items).find(k => k.kind === 'calc' && k.label[1] === l)
  assert.ok(Math.abs(find('Parallel to the ridge: walls').vars.E - a * form.he) < 1e-9); assert.ok(Math.abs(find('Normal to the ridge: walls').vars.E - 2 * a * form.he) < 1e-9)
  const [, B] = MODELS['low-rise-envelope'](toInput(c, form), r.geometry, false); const width = (color, k) => { const p = B.scene.items.filter(i => i.fill === color).map(i => i.points.map(q => q[k])); return p.map(q => Math.max(...q) - Math.min(...q)) }
  assert.ok(width('#e09a84', 1).some(w => Math.abs(w - a) < 1e-9)); assert.ok(width('#e09a84', 0).some(w => Math.abs(w - 2 * a) < 1e-9))
})
test('hip roof strips: a wide in plan for either orientation', () => {
  for (const [L, B] of [[40, 20], [20, 40]]) { const h = hipStrips(L, B, 2); assert.equal(h.strips.length, 4); assert.ok(h.strips.concat(h.corners).flat().every(([u, v]) => u > -1e-9 && u < L + 1e-9 && v > -1e-9 && v < B + 1e-9)) }
})

test('dome: Cp interpolated by angle or by arc length', () => {
  // 568.7386 and 526.3380 kN come from a separate integration over the sphere with Cp linear along the arc (case B constant up to θ = 25°).
  const angle = run('domed-roof'); const arc = run('domed-roof', { interpolation: 'arc' }); const notes = r => r.notes.map(n => n[1]).join(' ')
  near(value(arc, 'Case A: uplift'), 568.7386, 1e-3); near(value(arc, 'Case B: uplift'), 526.338, 1e-3); assert.match(notes(arc), /\(conservative\)/); assert.doesNotMatch(notes(arc), /WARNING/); assert.match(notes(angle), /larger uplift/)
  const half = { D: 30, f: 15 }; near(value(run('domed-roof', { ...half, interpolation: 'arc' }), 'Case A: uplift'), value(run('domed-roof', half), 'Case A: uplift'), 1e-9)
  const flat = { D: 40, f: 3, hD: 12 }; assert.ok(value(run('domed-roof', { ...flat, interpolation: 'arc' }), 'Case A: uplift') < value(run('domed-roof', flat), 'Case A: uplift')); assert.match(notes(run('domed-roof', { ...flat, interpolation: 'arc' })), /WARNING/)
  for (let f = 0.2; f < 0.501; f += 0.05) for (const h of [0.02, 0.1, 0.25, 0.5, 0.8, 1.2]) for (const load of ['A', 'B']) { const form = { D: 30, f: Math.min(30 * f, 15), hD: 30 * h }; assert.ok(value(run('domed-roof', { ...form, interpolation: 'arc' }), `Case ${load}: uplift`) >= value(run('domed-roof', form), `Case ${load}: uplift`) * (1 - 1e-4), JSON.stringify(form)) }
})
test('SAP2000 loads: one name per area for every wind direction, and the letter names', () => {
  const low = sapOf('low-rise-envelope', {}, { scheme: 'sample', main: '' }); assert.deepEqual(low.loads.rows.slice(0, 8).map(r => r.area), ['B', 'M2', 'M1', 'D', 'A', 'C', '1E1', '2E1'])
  const plain = sapOf('low-rise-envelope'); assert.deepEqual(low.loads.rows.map(r => r.values), plain.loads.rows.map(r => r.values))
  const z = sapZones(low.loads); assert.deepEqual(z.heads, ['WX+', 'WX-', 'WY+', 'WY-']); const of = a => z.rows.find(r => r.area === a).zones.map(k => k[0]); assert.deepEqual(of('B'), ['1', '4', '1', '4']); assert.deepEqual(of('M2'), ['2', '3', '2', '3']); assert.deepEqual(of('D'), ['4', '1', '4', '1']); assert.deepEqual(of('A'), ['5', '6', '', '']); assert.deepEqual(of('1E1'), ['1E', '4', '1E', '4E'])
  assert.deepEqual(sapZones(sapOf('low-rise-envelope', {}, { edges: 'each' }).loads).heads.length, 8)
  const high = sapOf('directional-building', {}, { scheme: 'sample', main: '' }); assert.deepEqual(high.loads.rows.map(r => r.area), ['B1', 'B2', 'B3', 'D1', 'D2', 'D3', 'A1', 'A2', 'A3', 'A4', 'C1', 'C2', 'C3', 'C4', 'M2', 'M1']); assert.deepEqual(sapZones(high.loads).rows[0].zones.map(k => k[1]), ['side', 'side', 'windward', 'leeward'])
  assert.deepEqual(sapForm('low-rise-envelope', { scheme: 'sample', main: '' }), { ...sapDefaults('low-rise-envelope'), scheme: 'sample', main: '' }); assert.equal(sapForm('low-rise-envelope', { main: '' }).main, 'L'); assert.ok(sapOf('low-rise-envelope', {}, { main: '' }).loads.error)
})
