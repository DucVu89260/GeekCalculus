/** Simple base with 4, 6 or 8 bolts between the flanges, and the bars and ties of its pedestal (ACI 318-19, DG1 Example 4.7-15). */
import assert from 'node:assert/strict'
import test from 'node:test'
import * as A from '../engine/anchors.mjs'
import { evaluate } from '../engine/core.mjs'
import { compute, defaults, toInput, write } from '../modules/base.mjs'
import { momentBase, rodGrid, simpleBase } from '../modules/bases.mjs'
import { anchorBars, cageLayout, crackAnalysis, development } from '../modules/pedestal.mjs'
import { MODELS } from '../modules/models3d.mjs'

const IN = 25.4; const KSI = 6.894757; const KIP = 4448.2216
const near = (value, expected, tolerance = 0.005) => assert.ok(Math.abs(value / expected - 1) <= tolerance, `${value} against ${expected}`)
const form = (changes = {}, load = null) => { const f = defaults(simpleBase); for (const [k, v] of Object.entries(changes)) write(f, k, v); if (load) f.cases = [{ name: '1', ...load }]; return f }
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
  const i = toInput(simpleBase, form({ 'conc.N': 20 * IN, 'conc.B': 20 * IN, 'conc.fc': 4 * KSI, 'rod.hef': 14 * IN, 'cage.nx': 2, 'cage.ny': 2, 'cage.fy': 60 * KSI })); i.cage.db = 0.75 * IN; i.cage.dt = 10; i.cage.cover = 5.625 * IN - 10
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
  // The four middle bolts carry half of N and reach two bars only, so the group gets 2 · 2 bars, not 12.
  const change = { 'column.d': 800, 'plate.N': 900, 'plate.B': 420, 'plate.bolts': 8, 'rod.d': 30, 'plate.p': 200, 'rod.hef': 800, 'conc.N': 1200, 'conc.B': 700, 'conc.h': 1000, 'cage.db': 22, 'cage.nx': 3, 'cage.ny': 5, 'cage.down': 600, 'cage.nt': 6, 'cage.st': 130 }
  const i = toInput(simpleBase, form(change)); near(anchorBars(i, rodGrid(i).rods).n, 4); const r = run(change, { N: 900, V: 20 }); assert.equal(r.verdict, 'FAIL'); assert.ok(Math.max(...['rebar', 'breakout'].filter(k => has(r, k)).map(k => at(r, k).ratio)) > 1.8)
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
  const r = run({}, up); const As = 12 * Math.PI * 100; const Mn = 0.9 * 4 * Math.PI * 100 * 420 * 480
  near(at(r, 'cageTension').ratio, 120e3 / (0.9 * As * 420) + 20e3 * 940 / Mn); near(at(r, 'cageShear').capacity, 0.75 * 4 * Math.PI * 25 * 420 * 540 / 150)
  const fails = (change, id) => assert.equal(rule(run(change, up), id).status, 'FAIL', id)
  fails({ 'cage.db': 12 }, 'cageArea'); fails({ 'cage.top': 1 }, 'topTies'); fails({ 'cage.dt': 8 }, 'tieSize'); fails({ 'cage.st': 350 }, 'tieSpacing'); fails({ 'cage.nt': 3 }, 'tieDepth'); fails({ 'cage.nt': 7 }, 'tieFit'); fails({ 'conc.h': 1700 }, 'tieFoot'); fails({ 'cage.cross': false }, 'tieCorner'); fails({ 'cage.cover': 25 }, 'cageCover'); fails({ 'cage.nx': 12 }, 'cageClear'); fails({ 'cage.down': 200 }, 'cageFoot')
  // Bending from V without uplift, ties without a lower group, high shear: d/4.
  const tall = { 'conc.h': 5000, 'cage.nt': 32 }; near(at(run(tall, { N: 0, V: 50 }), 'cageTension').ratio, 50e3 * 5040 / Mn); near(at(run(tall, { N: -500, V: 50 }), 'cageTension').ratio, 50e3 * 5040 / Mn)
  const top = run({ 'cage.nt': 0, 'cage.top': 10, 'cage.st0': 80 }, up); assert.ok(has(top, 'cageShear')); assert.equal(rule(top, 'tieSpacing').value, 80)
  near(rule(run({ shear: 'FRICTION', 'cage.dt': 16 }, { N: -2600, V: 600 }), 'tieShear').limit, (300 + 300 - 40 - 16 - 10) / 4, 0.01)
  // Ties that do not cross the breakout body give no 0.75.
  const wide = run({ 'conc.B': 1800, 'cage.ny': 2, 'cage.nx': 8 }, { N: 0, V: 30 }); near(at(wide, 'shearBreakout').capacity / at(wide, 'shearBreakout').steps.at(-2).value, 0.7)
  assert.ok(Object.values(r.detail).every(d => d.status === 'PASS'))
  assert.deepEqual(compute(simpleBase, form({ 'cage.cover': 400 })).missing, ['cage.cover'])
})

test('every printed line evaluates to its value, LRFD and ASD', () => {
  for (const method of ['LRFD', 'ASD']) for (const change of [{}, { 'plate.bolts': 6 }, { 'plate.bolts': 8 }, { 'cage.end': 'STRAIGHT', 'rod.hef': 700 }, { 'cage.on': false }, { 'conc.state': 'UNCRACKED', 'rod.hef': 350 }, { 'column.shape': 'HSS', 'plate.edge': 60, 'plate.N': 520, 'conc.N': 800 }]) {
    const r = compute(simpleBase, { ...form(change), method }); assert.equal(r.status, 'COMPUTED')
    for (const c of r.checks) for (const s of c.steps) if (s.template) assert.ok(Math.abs(evaluate(s) - s.value) <= 1e-6 * Math.max(1, Math.abs(s.value)), `${c.id} ${s.label}`)
  }
})

test('2D figure and 3D model show the bolts, bars and ties', () => {
  for (const n of [4, 6, 8]) {
    const f = form({ 'plate.bolts': n }); const i = toInput(simpleBase, f); const fig = simpleBase.figure(i, compute(simpleBase, f), true)
    assert.equal(fig.shapes.filter(s => s[0] === 'circle').length, n + 12); assert.ok(fig.shapes.every(s => s[0] !== 'path' || !/NaN/.test(s[1].d)))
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
  const change = { 'plate.bolts': 6, 'plate.p': 190, 'plate.g': 200, 'rod.d': 30, 'rod.hef': 615, 'column.d': 550, 'plate.N': 600, 'plate.t': 60, 'conc.N': 1445, 'conc.B': 450, 'conc.h': 847, 'conc.fc': 55, 'cage.db': 25, 'cage.nx': 6, 'cage.ny': 3, 'cage.end': 'STRAIGHT', 'cage.down': 900, 'cage.top': 8, 'cage.st0': 35, 'cage.nt': 2, 'cage.st': 230, 'cage.cover': 45 }
  near(at(run(change, { N: 345, V: 45 }), 'breakout').ratio, 1.618, 0.01)
  // An area entered while the cage was off does not act once it is on.
  near(at(run({ 'conc.As': 20000 }, up), 'rebar').capacity, at(run({}, up), 'rebar').capacity)
  // A leg that meets the breakout surface only in the cover gives no 0.75.
  const c = at(run({ 'conc.B': 900, 'conc.h': 975, 'rod.d': 30, 'plate.p': 120, 'cage.ny': 2, 'cage.db': 25, 'cage.down': 700, 'cage.nt': 7, 'cage.st': 120, 'conc.state': 'CRACKED' }, { N: 0, V: 58 }), 'shearBreakout'); near(c.ratio, 1.03, 0.01)
  assert.equal(rule(run({ 'cage.st0': 25 }, up), 'tieClear').status, 'FAIL'); assert.equal(rule(run({ 'cage.fy': 550, 'cage.db': 28, 'cage.st': 260, 'cage.nt': 3 }, up), 'tieKtr').status, 'FAIL')
})
