/** Simple base with 4, 6 or 8 bolts between the flanges, and the bars and ties of its pedestal (ACI 318-19, DG1 Example 4.7-15). */
import assert from 'node:assert/strict'
import test from 'node:test'
import * as A from '../engine/anchors.mjs'
import { evaluate } from '../engine/core.mjs'
import { compute, defaults, toInput, write } from '../modules/base.mjs'
import { momentBase, rodGrid, simpleBase } from '../modules/bases.mjs'
import { anchorBars, besideLeast, cageLayout, crackAnalysis, development, legLayout, legLengths, sectionMoment, tieAnchors } from '../modules/pedestal.mjs'
import { MODELS } from '../modules/models3d.mjs'

const IN = 25.4; const KSI = 6.894757; const KIP = 4448.2216
const near = (value, expected, tolerance = 0.005) => assert.ok(Math.abs(value / expected - 1) <= tolerance, `${value} against ${expected}`)
const form = (changes = {}, load = null) => { const f = defaults(simpleBase); for (const [k, v] of Object.entries({ 'conc.N': 600, 'conc.B': 600, ...changes })) write(f, k, v); if (load) f.cases = [{ name: '1', ...load }]; return f }
const run = (changes, load) => { const r = compute(simpleBase, form(changes, load)); assert.equal(r.status, 'COMPUTED', JSON.stringify(r.missing)); return r }
const at = (r, id) => { const c = r.checks.find(k => k.id === id); assert.ok(c, id); return c }
const has = (r, id) => r.checks.some(k => k.id === id)
const rule = (r, id) => r.detail.find(d => d.id === id)
const line = (c, label) => c.steps.find(s => s.label === label).value
const up = { N: 120, V: 20 }

test('DG1 Example 4.7-15: breakout, steel and development of the anchor reinforcement', () => {
  const d = development({ db: 0.75 * IN, fy: 60 * KSI, fc: 4 * KSI, cb: 4 * IN, spacing: 8 * IN, cover: 5 * IN })
  near(d.ldh / IN, 9.71); near(d.ld / IN, 17.1, 0.01)
  const q = { a: 8 * IN, n: 2, s: 4 * IN, b: 8 * IN }; const c = A.breakoutTension({ x: q, y: q, hef: 14 * IN, fc: 4 * KSI })
  near(0.7 * c.Rn / KIP, 20.4, 0.01)
  // Bars 2 in beyond the rods both ways: g = 2.83 in; h_ef = l_dh + g/1.5 + c = 13.6 in with a cover of 2 in.
  const i = toInput(simpleBase, form({ 'conc.N': 20 * IN, 'conc.B': 20 * IN, 'conc.fc': 4 * KSI, 'rod.hef': 14 * IN, 'cage.n': 4, 'cage.fy': 60 * KSI })); i.cage.db = 0.75 * IN; i.cage.dt = 10; i.cage.cover = 5.625 * IN - 10
  const b = anchorBars(i, [[-2, -2], [2, -2], [-2, 2], [2, 2]].map(r => r.map(v => v * IN)))
  near(b.rows[0].r / IN, 2.83); near(b.rows[0].depth / IN, 14 - 2.83 / 1.5); near((d.ldh + b.rows[0].r / 1.5) / IN + 2, 13.6, 0.01)
  near(70 / (0.75 * 60), 1.56)
})

test('4, 6 and 8 bolts: two lines about the web, equal tension', () => {
  for (const n of [4, 6, 8]) {
    const change = { 'plate.bolts': n, 'column.d': 500, 'plate.N': 620, 'conc.N': 800 }; const g = rodGrid(toInput(simpleBase, form(change)))
    assert.equal(g.rods.length, n); assert.deepEqual([...new Set(g.rods.map(r => r[1]))], [-60, 60]); near(g.xs.at(-1) - g.xs[0], (n / 2 - 1) * 100)
    assert.ok(Math.abs(g.rods.reduce((a, r) => a + r[0], 0)) < 1e-9)
    const r = run(change, up); near(at(r, 'rodTension').demand, 120000 / n); near(at(r, 'rodShear').demand, 20000 / n); near(at(r, 'pullout').demand, 120000 / n); assert.equal(rule(r, 'insideFlange').status, 'PASS')
    // Strip of one bolt: a = 55; min(a, p/2) = 50 beside another bolt, min(a, d/2 − t_f − f) beside the flange. An inner row has a bolt on both sides.
    near(line(at(r, 'plateTension'), 'b_{eff}'), 50 + (n > 4 ? 50 : 55)); near(at(r, 'plateTension').demand, 120000 / n * 55)
  }
})

test('bolts that do not fit between the flanges fail the detailing rule', () => {
  const r = run({ 'plate.bolts': 8 }, up); assert.equal(rule(r, 'insideFlange').status, 'FAIL'); assert.equal(r.verdict, 'FAIL')
  assert.equal(rule(run({ 'plate.g': 60 }, up), 'insideWeb').status, 'FAIL'); assert.equal(rule(run({ 'plate.g': 270 }, up), 'insideWidth').status, 'FAIL')
  assert.deepEqual(compute(simpleBase, form({ 'plate.bolts': 8, 'plate.p': 150 })).missing, ['plate.p'])
})

test('17.5.2.1: developed bars replace breakout, otherwise breakout is checked', () => {
  const r = run({}, up); const c = at(r, 'rebar'); assert.ok(!has(r, 'breakout')); near(c.capacity, 0.75 * 8 * Math.PI * 100 * 420) // without the corner bars, whose hooks lack the ties of 25.4.3.4
  // Too short above the breakout surface: no bar counts. Straight bars need more than hooked ones.
  for (const change of [{ 'rod.hef': 350 }, { 'cage.end': 'STRAIGHT' }]) { const s = run(change, up); assert.ok(has(s, 'breakout')); assert.ok(!has(s, 'rebar')) }
  // Bars far from the anchors.
  assert.ok(has(run({ 'conc.N': 1400, 'conc.B': 1400 }, up), 'breakout'))
  // f_y above 550 MPa is not used.
  const far = anchorBars(toInput(simpleBase, form({ 'cage.fy': 600, 'rod.hef': 800, 'conc.h': 1400 })), [[0, 0]]); assert.equal(far.fy, 550)
})

test('every part of the anchor group needs bars within its own reach', () => {
  // 6 of the 10 bars are developed near a bolt, but the worst pair of bolts reaches one only, so the group gets 8 · 1/2 = 4 bars, not 6.
  const change = { 'column.d': 800, 'plate.N': 900, 'plate.B': 420, 'plate.bolts': 8, 'rod.d': 30, 'plate.p': 200, 'rod.hef': 550, 'conc.N': 1100, 'conc.B': 700, 'conc.h': 1000, 'cage.n': 10, 'cage.down': 600, 'cage.top': 10, 'cage.st0': 60, 'cage.nt': 2, 'cage.end': 'HOOK' }
  const i = toInput(simpleBase, form(change)); near(anchorBars(i, rodGrid(i).rods).n, 4); const r = run(change, { N: 700, V: 20 }); near(at(r, 'rebar').ratio, 700e3 / (0.75 * 4 * Math.PI * 100 * 420))
})

test('corner hooks count once ties at 3d_b enclose them, 25.4.3.4', () => {
  const r = run({ 'cage.top': 8, 'cage.st0': 50, 'cage.nt': 3, 'cage.st': 150 }, up); near(at(r, 'rebar').capacity, 0.75 * 12 * Math.PI * 100 * 420)
})

test('cage off: the entered area of anchor reinforcement is used as before', () => {
  const r = run({ 'cage.on': false, 'conc.As': 1000 }, up); near(at(r, 'rebar').capacity, 0.75 * 1000 * 420); assert.ok(!rule(r, 'tieSpacing')); assert.ok(!has(r, 'cageTension'))
  assert.ok(has(run({ 'cage.on': false }, up), 'breakout'))
})

test('cracking: by stress, not by the presence of bars', () => {
  const i = toInput(simpleBase, form()); const a = crackAnalysis(i, 120e3, 20e3); assert.equal(a.cracked, false); near(a.fr, 0.62 * 5)
  const g = cageLayout(i); const n = 200000 / (4700 * 5); const At = 360000 + (n - 1) * g.As; near(a.ft, 120e3 / At + 6 * 20e3 * 640 / 600 ** 3 + 300e-6 * 200000 * g.As / At)
  assert.equal(crackAnalysis(i, 1200e3, 20e3).cracked, true)
  const psi = (r, id, k) => line(at(r, id), k); const pull = r => at(r, 'pullout').capacity
  const un = run({}, up); const cr = run({ 'conc.state': 'CRACKED' }, up); near(pull(un) / pull(cr), 1.4); near(psi(un, 'shearBreakout', 'ψ_{c,V}'), 1.4); near(psi(cr, 'shearBreakout', 'ψ_{c,V}'), 1)
  near(psi(run({ 'conc.state': 'CRACKED', 'cage.dt': 13 }, up), 'shearBreakout', 'ψ_{c,V}'), 1.2)
  // More bars raise the shrinkage stress; enough strain cracks the section.
  near(pull(run({ 'cage.esh': 1500 }, up)) / pull(cr), 1)
})

test('one cracked combination makes all of them cracked; compression gives no relief', () => {
  const f = form({ 'cage.esh': 1400 }); f.cases = [{ name: '1', N: -1500, V: 45 }, { name: '2', N: 120, V: 5 }]; const r = compute(simpleBase, f); near(line(at(r, 'shearBreakout'), 'ψ_{c,V}'), 1)
  const i = toInput(simpleBase, form()); near(crackAnalysis(i, -1500e3, 20e3).ft, crackAnalysis(i, 0, 20e3).ft)
})

test('Table 17.5.3(b): φ = 0.75 with bars and ties, 0.70 without', () => {
  const phi = (r, id) => at(r, id).capacity / at(r, id).steps.at(-2).value
  near(phi(run({}, up), 'shearBreakout'), 0.75); near(phi(run({ 'cage.on': false }, up), 'shearBreakout'), 0.7); near(phi(run({ 'cage.top': 1 }, up), 'shearBreakout'), 0.7); near(phi(run({}, up), 'pryout'), 0.7); near(phi(run({}, up), 'pullout'), 0.7)
  near(phi(run({ 'cage.end': 'STRAIGHT' }, up), 'breakout'), 0.75); near(phi(run({ 'cage.on': false }, up), 'breakout'), 0.7)
})

test('pedestal bars and ties: strength and detailing', () => {
  const r = run({}, up); const As = 12 * Math.PI * 100
  near(at(r, 'cageTension').ratio, 120e3 / (0.9 * As * 420)); near(at(r, 'cageShear').capacity, 0.75 * 4 * Math.PI * 25 * 420 * 540 / 150)
  const fails = (change, id) => assert.equal(rule(run(change, up), id).status, 'FAIL', id)
  fails({ 'cage.db': 12 }, 'cageArea'); fails({ 'cage.top': 1 }, 'topTies'); fails({ 'cage.dt': 8 }, 'tieSize'); fails({ 'cage.st': 350 }, 'tieSpacing'); fails({ 'cage.nt': 3 }, 'tieDepth'); fails({ 'cage.nt': 7 }, 'tieFit'); fails({ 'conc.h': 1700 }, 'tieFoot'); fails({ 'cage.cross': false }, 'tieCorner'); fails({ 'cage.cover': 25 }, 'cageCover'); fails({ 'cage.n': 40 }, 'cageClear'); fails({ 'cage.down': 200 }, 'cageFoot')
  // Bending from V without uplift, ties without a lower group, high shear: d/4.
  const tall = { 'conc.h': 5000, 'cage.nt': 32 }; const bent = at(run(tall, { N: 0, V: 50 }), 'cageFlexure'); near(bent.demand, 50e3 * 5040); assert.ok(at(run(tall, { N: -500, V: 50 }), 'cageFlexure').ratio < bent.ratio && at(run(tall, { N: 300, V: 50 }), 'cageFlexure').ratio > bent.ratio); assert.equal(rule(run(tall, { N: -500, V: 50 }), 'cageSlender').status, 'FAIL')
  const top = run({ 'cage.nt': 0, 'cage.top': 10, 'cage.st0': 80 }, up); assert.ok(has(top, 'cageShear')); assert.equal(rule(top, 'tieSpacing').value, 80)
  near(rule(run({ shear: 'FRICTION', 'cage.dt': 16 }, { N: -2600, V: 600 }), 'tieShear').limit, (300 + 300 - 40 - 16 - 10) / 4, 0.01)
  // Ties that do not cross the breakout body give no 0.75.
  const wide = run({ 'conc.B': 1800, 'cage.cross': false, 'cage.n': 20 }, { N: 0, V: 30 }); near(at(wide, 'shearBreakout').capacity / at(wide, 'shearBreakout').steps.at(-2).value, 0.7)
  assert.ok(Object.values(r.detail).every(d => d.status === 'PASS'))
  assert.deepEqual(compute(simpleBase, form({ 'cage.cover': 400 })).missing, ['cage.cover'])
})

test('every printed line evaluates to its value, LRFD and ASD', () => {
  for (const method of ['LRFD', 'ASD']) for (const change of [{}, { 'plate.bolts': 6 }, { 'plate.bolts': 8 }, { 'conc.N': 700, 'conc.B': 700 }, { 'conc.N': 900, 'conc.B': 700, 'cage.n': 20, 'cage.dt': 13, 'plate.bolts': 6 }, { 'cage.end': 'STRAIGHT', 'rod.hef': 700 }, { 'cage.on': false }, { 'conc.state': 'UNCRACKED', 'rod.hef': 350 }, { 'column.shape': 'HSS', 'plate.edge': 60, 'plate.N': 520, 'conc.N': 800 }]) {
    const r = compute(simpleBase, { ...form(change), method }); assert.equal(r.status, 'COMPUTED')
    for (const c of r.checks) for (const s of c.steps) if (s.template) assert.ok(Math.abs(evaluate(s) - s.value) <= 1e-6 * Math.max(1, Math.abs(s.value)), `${c.id} ${s.label}`)
  }
})

test('2D figure and 3D model show the bolts, bars and ties', () => {
  for (const n of [4, 6, 8]) {
    const f = form({ 'plate.bolts': n }); const i = toInput(simpleBase, f); const fig = simpleBase.figure(i, compute(simpleBase, f), true)
    assert.equal(fig.shapes.filter(s => s[0] === 'circle').length, n + 12 + 2 /* top legs along B, seen end on */); assert.ok(fig.shapes.every(s => s[0] !== 'path' || !/NaN/.test(s[1].d)))
    const [m] = MODELS.simple_base(i, false); const text = m.scene.legend.join(' | '); assert.match(text, new RegExp(`${n} rods M24`)); assert.match(text, /12 D20 longitudinal/); assert.match(text, /ties D10: 3 @ 40 \+ 5 @ 150/)
  }
})

test('older files: spacing and edge become gauge and pitch, the tick becomes a state, no bars are assumed', () => {
  const old = { plate: { N: 420, edge: 150, s: 130, rods: 2 }, conc: { cracked: false } }; const up = simpleBase.upgrade(old)
  assert.deepEqual([up.plate.bolts, up.plate.g, up.plate.p, up.conc.state], [4, 130, 120, 'UNCRACKED']); assert.equal(simpleBase.upgrade({ conc: { cracked: true } }).conc.state, 'CRACKED')
  assert.equal(simpleBase.upgrade({ plate: { ...old.plate, rods: 1 } }).plate.bolts, null); assert.equal(momentBase.upgrade, undefined)
})

test('faults of the second review', () => {
  // Development is judged for every pair of bar and anchor: the middle bolts reach no developed bar.
  const change = { 'plate.bolts': 6, 'plate.p': 190, 'plate.g': 200, 'rod.d': 30, 'rod.hef': 615, 'column.d': 550, 'plate.N': 600, 'plate.t': 60, 'conc.N': 1445, 'conc.B': 450, 'conc.h': 847, 'conc.fc': 55, 'cage.db': 25, 'cage.n': 14, 'cage.end': 'STRAIGHT', 'cage.down': 900, 'cage.top': 8, 'cage.st0': 35, 'cage.nt': 2, 'cage.st': 230, 'cage.cover': 45 }
  near(at(run(change, { N: 345, V: 45 }), 'breakout').ratio, 1.618, 0.01)
  // An area entered while the cage was off does not act once it is on.
  near(at(run({ 'conc.As': 20000 }, up), 'rebar').capacity, at(run({}, up), 'rebar').capacity)
  // A leg that meets the breakout surface only in the cover gives no 0.75.
  const c = at(run({ 'conc.B': 900, 'conc.h': 975, 'rod.d': 30, 'plate.p': 120, 'cage.cross': false, 'cage.db': 25, 'cage.down': 700, 'cage.nt': 7, 'cage.st': 120, 'conc.state': 'CRACKED' }, { N: 0, V: 58 }), 'shearBreakout'); near(c.ratio, 1.03, 0.01)
  assert.equal(rule(run({ 'cage.st0': 25 }, up), 'tieClear').status, 'FAIL'); assert.equal(rule(run({ 'cage.fy': 550, 'cage.db': 28, 'cage.st': 260, 'cage.nt': 3 }, up), 'tieKtr').status, 'FAIL')
})

test('bars are spread evenly around the perimeter from their number alone', () => {
  const split = (n, N, B) => { const g = cageLayout(toInput(simpleBase, form({ 'cage.n': n, 'conc.N': N, 'conc.B': B, 'cage.beside': 0 }))); assert.equal(g.bars.length, n); assert.equal(new Set(g.bars.map(b => b.map(v => v.toFixed(3)).join())).size, n); return [g.nx, g.ny] }
  assert.deepEqual(split(4, 400, 400), [2, 2]); assert.deepEqual(split(8, 600, 600), [3, 3]); assert.deepEqual(split(12, 600, 600), [4, 4]); assert.deepEqual(split(14, 600, 600), [5, 4]); assert.deepEqual(split(12, 1200, 700), [5, 3]); assert.deepEqual(split(12, 700, 1200), [3, 5])
  // Three bars on a side over 500 mm come first, also where two would give a smaller largest spacing; too few bars fail the rule.
  assert.deepEqual(split(8, 1200, 510), [3, 3]); assert.equal(rule(run({ 'cage.n': 6 }, up), 'barsB').status, 'FAIL'); assert.equal(rule(run({ 'cage.n': 8 }, up), 'barsB').status, 'PASS'); assert.ok(!rule(run({ 'conc.B': 500, 'cage.n': 8 }, up), 'barsB'))
  assert.deepEqual(compute(simpleBase, form({ 'cage.n': 60, 'cage.db': 32, 'conc.N': 450, 'conc.B': 450 })).missing, ['cage.n'])
  const old = simpleBase.upgrade({ cage: { on: true, nx: 5, ny: 3, db: 20 } }).cage; assert.deepEqual(old, { on: true, db: 20, n: 12 })
})

test('17.5.2.1(b): ties near the top as anchor reinforcement in shear', () => {
  const change = { 'conc.N': 700, 'conc.B': 700 }; const r = run(change, { N: 0, V: 30 }); const c = at(r, 'shearTies'); assert.ok(!has(r, 'shearBreakout'))
  // By hand: rods at ±50, ±60; c_a1 = 300; crossties at ±96.67; 36.67 from a rod, limit min(150, 0.3 · 290); ties at 45, 85 and 125.
  const psi = 25 / 103.4 + 0.6; const ldh = z => Math.max(420 * 1.6 * (z - 5 >= 60 ? 1 : 1.25) * psi / (23 * 5) * 10 ** 1.5, 150); for (const z of [45, 85, 125]) assert.ok(300 - Math.hypot(290 / 3 - 60, z) / 1.5 - 40 >= ldh(z))
  near(c.capacity, 0.75 * 2 * 3 * Math.PI * 25 * 420); const es = 85 + 40; near(c.demand, 30e3 * (1 + es / (0.85 * 600))) // s = 100 < c_a1: the near row takes the whole V
  // Not developed in 600 mm, without crossties, or with long hooks: the concrete is checked.
  for (const k of [{}, { ...change, 'cage.cross': false }, { ...change, 'tie.fy': 600 }]) assert.ok(has(run(k, { N: 0, V: 30 }), 'shearBreakout'))
})

test('pedestal section: strain compatibility against a fine fibre model', () => {
  const i = toInput(simpleBase, form({ 'cage.n': 14, 'conc.N': 700, 'conc.B': 500, 'conc.fc': 35 })); const g = cageLayout(i); const Ab = Math.PI * 100
  for (const Pu of [-900e3, -100e3, 0, 800e3, 2500e3, 5000e3]) {
    const q = sectionMoment(i, Pu); const a = q.a; let P = 0; let M = 0; const n = 20000
    for (let k = 0; k < n; k++) { const y = (k + 0.5) * 700 / n; if (y < a) { const f = 0.85 * 35 * 500 * 700 / n; P += f; M += f * (350 - y) } }
    for (const [x] of g.bars) { const d = 350 + x; const e = 0.003 * (q.z - d) / q.z; const f = Math.max(-420, Math.min(420, 200000 * e)) - (d < a ? 0.85 * 35 : 0); P += f * Ab; M += f * Ab * (350 - d) }
    assert.ok(Math.abs(q.phi * P - Pu) < 2e3, `${Pu}`); near(M, q.Mn, 0.002); near(a / q.z, 0.85 - 0.05 * 7.4 / 6.9)
  }
  assert.equal(sectionMoment(i, 2e7), null); assert.equal(sectionMoment(i, -3e6), null)
  const r = run({}, { N: -1500, V: 30 }); near(at(r, 'cageCompression').capacity, 0.65 * 0.8 * (0.85 * 25 * (360000 - 1200 * Math.PI) + 420 * 1200 * Math.PI)); near(at(r, 'cageFriction').capacity, 0.75 * 0.6 * 1200 * Math.PI * 420)
  const b = at(run({}, up), 'rebarBend'); const m = sectionMoment(toInput(simpleBase, form()), 0); near(b.ratio, 120e3 / (0.75 * 800 * Math.PI * 420) + 20e3 * 640 / (m.phi * m.Mn))
  assert.ok(!has(run({ 'rod.hef': 350 }, up), 'rebarBend')) // breakout is checked, the bars have one use
  assert.ok(at(run({}, { N: 2000, V: 10 }), 'cageFlexure').ratio > 1)
})

test('faults of the third review', () => {
  // Only the row ahead carries V: legs beside the other row do not count at a side edge.
  const hss = { 'column.shape': 'HSS', 'column.d': 250, 'column.bf': 250, 'plate.N': 450, 'plate.B': 420, 'plate.rods': 3, 'plate.s': 150, 'plate.edge': 80, 'rod.d': 30, 'rod.hef': 500, shearRows: '1', 'conc.N': 900, 'conc.B': 900, 'conc.h': 930, 'conc.fc': 20, 'conc.state': 'CRACKED', 'cage.n': 20, 'cage.fy': 300, 'tie.fy': 300 }
  const one = run(hss, { N: 0, V: 120 }); near(at(one, 'shearBreakoutSide').ratio, 1.109); assert.ok(!has(one, 'shearTiesSide'))
  // Crossties 75.6 mm apart, below 6d of D13: ψ_r = 1.6, and no leg is developed on the near row.
  const close = run({ 'plate.bolts': 6, 'rod.hef': 500, 'conc.N': 800, 'conc.B': 500, 'conc.h': 1010, 'conc.fc': 30, 'conc.state': 'CRACKED', 'cage.n': 28, 'cage.db': 16, 'cage.dt': 13, 'cage.st0': 80 }, { N: 0, V: 80 }); near(at(close, 'shearBreakout').ratio, 1.84, 0.01)
  // Development above the base; ε_ty of the grade itself; a moment beside a tension close to the limit; uplift that uses all bars.
  assert.equal(rule(run({ 'conc.h': 700, 'cage.db': 32, 'cage.end': 'STRAIGHT' }, up), 'cageAbove').status, 'FAIL'); assert.equal(rule(run({}, up), 'cageAbove').status, 'PASS')
  const q = sectionMoment(toInput(simpleBase, form({ 'conc.N': 950, 'conc.B': 678, 'cage.fy': 690 })), 3092.7e3); assert.ok(q.phi < 0.7 && q.phi * q.Mn < 1407e6) // was 0.83 and 1616
  assert.ok(at(run({}, { N: 1422.2, V: 60 }), 'cageFlexure').ratio > 1); const all = at(run({}, { N: 1500, V: 30 }), 'cageFriction').ratio; assert.ok(all > 1 && all < 2)
  // Ties of a lower grade; older files keep one grade for both; 76 bars.
  near(at(run({ 'conc.N': 700, 'conc.B': 700, 'tie.fy': 300 }, { N: 0, V: 30 }), 'shearTies').capacity, 0.75 * 6 * Math.PI * 25 * 300)
  const old = simpleBase.upgrade({ cage: { on: true, nx: 20, ny: 20, fy: 500 }, library: { 'cage.rebar': 'x' } }); assert.deepEqual([old.cage.n, old.tie.fy, old.library['tie.rebar']], [76, 500, 'x'])
})

test('faults of the fourth review', () => {
  // Least ties, 10.6.2.2: four D10 legs against 420 mm².
  const wide = rule(run({ shear: 'FRICTION', 'conc.N': 800, 'conc.B': 1200, 'conc.h': 1100, 'cage.n': 10, 'cage.db': 25, 'tie.fy': 300, 'cage.nt': 3, 'cage.st': 300, 'cage.down': 700 }, { N: -700, V: 172.9 }), 'tieLeast'); near(wide.value, 100 * Math.PI); near(wide.limit, 420); assert.equal(wide.status, 'FAIL'); assert.ok(!rule(run({}, up), 'tieLeast'))
  // HSS: rods on the wall or with nuts over its weld.
  const tube = edge => run({ 'column.shape': 'HSS', 'column.d': 300, 'column.bf': 300, 'plate.s': 200, 'plate.edge': edge, 'plate.N': 420 }, { N: 50, V: 10 }); for (const edge of [50, 60]) { const t = tube(edge); assert.equal(rule(t, 'outsideTube').status, 'FAIL'); assert.ok(t.checks.every(c => c.ratio === null || Number.isFinite(c.ratio) && Number.isFinite(c.capacity))) }
  // Corner hooks without their ties need the straight length; anchors outside the ties; a blank count stays blank.
  near(rule(run({ 'conc.h': 600, 'rod.hef': 450 }, up), 'cageAbove').limit, 611, 0.01); assert.equal(rule(run({ 'conc.B': 1060, 'conc.N': 600, 'column.shape': 'HSS', 'plate.N': 580, 'plate.edge': 50 }, up), 'rodsInside').status, 'FAIL')
  assert.equal(simpleBase.upgrade({ cage: { on: true, nx: null, ny: 3 } }).cage.n, null)
})

// Two facing L bars. 800 x 500, 6 bolts, 14 D14: four bars on each short side, two of them beside the bolt lines.
const U = { 'column.d': 350, 'column.bf': 250, 'plate.N': 400, 'plate.B': 250, 'plate.bolts': 6, 'plate.g': 120, 'plate.p': 105, 'rod.hef': 450, 'rod.welded': true, 'conc.N': 800, 'conc.B': 500, 'conc.h': 1000, 'conc.fc': 20, 'conc.grout': 50, 'cage.db': 14, 'cage.fy': 300, 'tie.fy': 300, 'cage.dt': 8, 'cage.n': 14, 'cage.beside': 0 }
const both = (i, join = {}) => { const k = { ...i, cage: { ...i.cage, ...join } }; const grid = rodGrid(k); return tieAnchors(k, grid, k.conc.N / 2 - grid.xs[0], false, undefined, true) }
test('top legs of facing L bars run beside the bolts, at no more than 1 in 6', () => {
  const i = toInput(simpleBase, form(U)); const d = legLayout(i, rodGrid(i).rods); const beside = (i.rod.d + 14) / 2
  near(d.N.W, 800 - 2 * 48); assert.equal(d.N.z, 50); assert.equal(d.B.z, 64); assert.deepEqual(d.N.legs.map(l => l.v), [-195, -60 - beside, 60 + beside, 195]); assert.deepEqual(d.N.legs.map(l => l.beside), [false, true, true, false])
  for (const l of [...d.N.legs, ...d.B.legs]) assert.ok(Math.abs(l.v - l.from) <= d.N.most + 1e-9)
  // One bar between the two bolt lines stays in the middle; a gap moves the legs away; one direction only.
  assert.equal(legLayout(toInput(simpleBase, form({ ...U, 'cage.n': 8 })), rodGrid(i).rods).N.legs[1].v, 0)
  near(legLayout(toInput(simpleBase, form({ ...U, 'cage.legGap': 5 })), rodGrid(i).rods).N.legs[2].v, 65 + beside)
  const along = legLayout(toInput(simpleBase, form({ ...U, 'cage.legs': 'B' })), rodGrid(i).rods); assert.equal(along.N, null); assert.equal(along.B.z, 50); assert.equal(along.B.legs.length, 5)
  assert.equal(legLayout(toInput(simpleBase, form({ ...U, 'cage.end': 'HOOK' })), rodGrid(i).rods), null)
})
test('17.5.2.1(b): a continuous U counts with the ties, each bar with its own strength', () => {
  const i = toInput(simpleBase, form(U)); const t = both(i); const front = 400 + 105; const l1 = front - Math.hypot(19, 50) / 1.5 - 48
  near(t.far.front, l1); near(t.far.back, 704 - l1); assert.equal(t.topLegs, 2)
  // Each bolt line has one leg of 153.9 mm2 and three tie legs of 50.3 mm2 within 57 mm.
  const F = 2 * 300 * (Math.PI * 49 + 3 * Math.PI * 16); near(t.Rn, F); const zs = (Math.PI * 49 * 50 + Math.PI * 16 * (44 + 84 + 124)) / (Math.PI * (49 + 48)); near(t.raise, 1 + (zs + 50) / (0.85 * 900))
  const r = run(U, { N: 205.51, V: 179.76 }); const c = at(r, 'shearTiesBack'); near(c.ratio, 179760 * t.raise / (0.75 * F)); assert.match(c.label[1], /^Ties and top legs/)
  // The same bars are in tension, shear and bending: the ratios are added.
  const b = at(r, 'rebarBend'); near(b.ratio, line(b, 'T_{u}') / line(b, 'φN_{n}') + c.ratio + line(b, 'M_{u}') / line(b, 'φM_{n}')); near(line(b, 'η_{V}'), c.ratio)
})
test('without a continuous joint each L stands for itself', () => {
  const i = toInput(simpleBase, form(U)); const d = legLayout(i, rodGrid(i).rods).N; const L = legLengths(i, d)
  // 25.4.2.4 with ψ_t = 1.3, and 1.3 l_d for a Class B lap.
  near(L.middle.raw, 300 * 1.3 * 0.8 / (1.1 * Math.sqrt(20) * 2.5) * 14); near(L.lst, 1.3 * L.middle.raw); assert.equal(L.joined, true)
  const tack = both(i, { join: 'TACK', lap: 280 }); assert.ok(!tack.topLegs); const lap = both(i, { join: 'LAP', lap: Math.ceil(L.lst) }); assert.equal(lap.topLegs, 2); near(lap.Rn, both(i).Rn); assert.ok(!both(i, { join: 'LAP', lap: 300 }).topLegs)
  const parts = tack.pairs.filter(p => p[0].leg && p[0].part === 'FRONT')[1][0]; near(parts.front + parts.back, (704 + 280) / 2)
})
test('top legs are called on only where the concrete and the ties alone are not enough', () => {
  const small = run(U, { N: 120, V: 20 }); assert.ok(!small.checks.some(k => /top legs/.test(k.label[1] + '')) ); assert.ok(!has(small, 'rebarBend') || !/top legs/.test(at(small, 'rebarBend').label[1]))
})
test('the joint of the legs is a stated condition, and files from before it open with its inputs', () => {
  const notes = set => run({ ...U, ...set }, up).notes.map(k => k[1]).join(' '); assert.match(notes({}), /1\.25f_\{y\}.*57\.7 kN per bar/); assert.match(notes({ 'cage.join': 'TACK', 'cage.lap': 250 }), /26\.6\.4\.2\(b\)/); assert.match(notes({ 'cage.join': 'LAP', 'cage.lap': 250 }), /shorter than a Class B/)
  const old = simpleBase.upgrade({ cage: { on: true, n: 8, end: 'HOOK' } }).cage; assert.deepEqual([old.end, old.join, old.legs, old.legz], ['HOOK', 'WELD', 'BOTH', 50]); assert.equal(rule(run({ ...U, 'cage.legz': 40 }, up), 'legCover').status, 'FAIL')
})
test('faults found in the review of the top legs', () => {
  // Deeper legs give a corner bar no cover beside it, and a tie above the bend does not enclose it (25.4.3.4).
  const corner = z => { const i = toInput(simpleBase, form({ 'conc.N': 500, 'conc.B': 500, 'cage.n': 4, 'cage.fy': 300, 'rod.hef': 500, 'cage.legz': z })); return anchorBars(i, rodGrid(i).rods).tied }; assert.deepEqual([50, 73, 74, 90].map(corner), [false, false, false, false])
  // Ties above the tops of the bars hold nothing.
  const count = z => { const i = toInput(simpleBase, form({ ...U, 'cage.legz': z })); const grid = rodGrid(i); return tieAnchors(i, grid, i.conc.N / 2 - grid.xs[0], false) }; assert.equal(count(50).legs, 6); assert.equal(count(100).legs, 2); assert.equal(count(100).high, 2)
  assert.equal(rule(run({ ...U, 'cage.legz': 100 }, up), 'topTies').status, 'FAIL')
  // A leg that cannot be led past an anchor does not count.
  const i = toInput(simpleBase, form({ ...U, 'plate.B': 320, 'column.bf': 300, 'plate.g': 200, 'plate.p': 100, 'rod.hef': 300, 'cage.db': 16, 'cage.n': 12 })); const d = legLayout(i, rodGrid(i).rods).B; assert.ok(d.hit && d.legs.some(l => l.clash)); const grid = rodGrid(i)
  const side = tieAnchors(i, grid, i.conc.B / 2 + grid.ys.at(-1), true, undefined, true); assert.ok(side.pairs.filter(p => p[0].clash).flat().every(q => !q.ok))
  // Legs never share a place: the spacing of parallel bars holds, or the one the bars had.
  for (const set of [{ 'conc.N': 700, 'conc.B': 700, 'plate.bolts': 6, 'cage.n': 40, 'cage.db': 16 }, { 'conc.N': 1200, 'conc.B': 900, 'cage.n': 58, 'cage.db': 25, 'cage.legGap': 20 }]) { const k = toInput(simpleBase, form(set)); const g = cageLayout(k); const L = legLayout(k, rodGrid(k).rods); for (const [q, s0] of [[L.N, g.sy], [L.B, g.sx]]) for (const [n, l] of q.legs.entries()) if (n) assert.ok(l.v - q.legs[n - 1].v >= Math.min(q.room, s0) - 1e-6) }
  // Uplift counts in the sum even where the concrete carries breakout.
  const r = run({ 'rod.hef': 300, 'cage.db': 16, 'cage.fy': 300, 'cage.n': 12, 'plate.g': 100, 'plate.p': 100 }, { N: 40, V: 90 }); if (has(r, 'rebarBend') && !has(r, 'rebar')) near(line(at(r, 'rebarBend'), 'φN_{n}'), 0.9 * 12 * Math.PI * 64 * 300)
})

test('bars in line with the legs beside the bolts', () => {
  const at = (set = {}) => { const i = toInput(simpleBase, form({ ...U, 'cage.beside': 1, ...set })); const g = cageLayout(i); return { i, g, U: legLayout(i, rodGrid(i).rods) } }; const r5 = list => list.map(v => Math.round(v * 1e5) / 1e5)
  // 8 bars: two inner bars on the short sides, 19 mm = (24 + 14)/2 from the bolt lines at 60 mm; nothing is left for the long sides.
  const few = at({ 'cage.n': 8 }); assert.deepEqual([few.g.nx, few.g.ny, few.g.beside.N], [2, 4, true]); assert.deepEqual(r5(few.g.ys), [-195, -41, 41, 195]); assert.deepEqual(few.U.N.legs.map(l => [l.v === l.from, l.beside, l.clash]), [[true, false, false], [true, true, false], [true, true, false], [true, false, false]])
  const ten = at({ 'cage.n': 10 }); assert.deepEqual([ten.g.nx, ten.g.ny], [3, 4]); assert.equal(both(ten.i).topLegs, 2)
  // Two legs per line stand 52 mm = 14 + 38 apart (25.2.3), one on each side of the bolts; each new bar also has its crosstie in three layers.
  const two = at({ 'cage.beside': 2 }); assert.deepEqual(r5(two.g.ys), [-195, -86, -34, 34, 86, 195]); assert.equal(both(two.i).topLegs, 4); near(both(two.i).Rn - both(ten.i).Rn, 300 * Math.PI * (2 * 49 + 6 * 16))
  // The gap moves the bars as well; other bars fill the widest gaps and the layout stays symmetric.
  assert.deepEqual(r5(at({ 'cage.legGap': 10 }).g.ys), [-195, -89, 89, 195].map(v => (Math.abs(v) < 190 ? Math.sign(v) * 31 : v)))
  for (const n of [14, 18, 22, 30]) for (const beside of [1, 2]) for (const bolts of [4, 6, 8]) { const { g, i } = at({ 'cage.n': n, 'cage.beside': beside, 'plate.bolts': bolts, 'plate.p': 80, 'cage.nt': 5 }); assert.equal(g.bars.length, n); assert.equal(i.cage.n, 2 * (g.nx + g.ny) - 4); for (const list of [g.xs, g.ys]) { assert.ok(list.every((v, k) => Math.abs(v + list.at(-1 - k)) < 1e-4)); assert.ok(list.every((v, k) => k === 0 || v > list[k - 1])) } }
  // Too few bars: spread evenly, and the rule says so.
  const short = { ...U, 'cage.beside': 2, 'cage.n': 8 }; assert.equal(cageLayout(toInput(simpleBase, form(short))).beside.N, false); const fail = rule(run(short, up), 'legBeside'); assert.deepEqual([fail.status, fail.value, fail.limit], ['FAIL', 0, 2]); assert.equal(rule(run({ ...U, 'cage.beside': 1 }, up), 'legBeside').status, 'PASS'); assert.ok(!rule(run(U, up), 'legBeside'))
  // Hooks keep the even layout whatever the input says; files without it keep theirs.
  const hook = { ...U, 'cage.end': 'HOOK' }; assert.deepEqual(cageLayout(toInput(simpleBase, form({ ...hook, 'cage.beside': 1 }))).ys, cageLayout(toInput(simpleBase, form(hook))).ys)
})
test('a layout beside the bolts keeps the spacing and never runs a leg through a bolt', () => {
  const look = set => { const i = toInput(simpleBase, form({ 'plate.N': 420, 'plate.B': 420, 'column.d': 350, 'column.bf': 250, ...set })); const g = cageLayout(i); return { i, g, L: legLayout(i, rodGrid(i).rods) } }; const least = list => Math.min(...list.slice(1).map((v, k) => v - list[k]))
  // The split with room for all bars is taken, not the one with the smallest largest gap.
  const many = look({ 'conc.N': 600, 'conc.B': 600, 'plate.bolts': 6, 'plate.g': 120, 'plate.p': 80, 'cage.n': 30, 'cage.db': 20, 'cage.legs': 'N' }); assert.ok(many.g.beside.N && least(many.g.ys) >= 58 - 1e-4 && least(many.g.xs) >= 58 - 1e-4)
  // Three rows of bolts: the leg of a bar on the middle line cannot be led aside, so a bar stands on each side of it.
  const three = look({ 'column.shape': 'HSS', 'column.d': 200, 'column.bf': 200, 'plate.rods': 3, 'plate.s': 150, 'rod.d': 24, 'cage.db': 20, 'cage.n': 20, 'conc.N': 650, 'conc.B': 650 }); assert.ok(three.g.beside.N && !three.L.N.hit && besideLeast(three.i, three.L.N) >= 1)
  for (const n of [8, 12, 16, 24]) for (const g of [90, 120, 200]) for (const B of [400, 500, 900]) for (const beside of [1, 2]) for (const gap of [0, 40]) { const q = look({ 'conc.N': 800, 'conc.B': B, 'plate.bolts': 6, 'plate.g': g, 'cage.n': n, 'cage.db': 14, 'cage.beside': beside, 'cage.legGap': gap }); for (const [d, list] of [['N', q.g.ys], ['B', q.g.xs]]) if (q.g.beside[d]) { assert.ok(!q.L[d].hit); assert.ok(besideLeast(q.i, q.L[d]) >= beside); assert.ok(least(list) >= 52 - 1e-4) } }
})
