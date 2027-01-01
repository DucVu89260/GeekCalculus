/** Rules of ACI 318-19 Chapter 17 found in the comparison with the original document. Hand values in N and mm. */
import test from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../engine/anchors.mjs'
import { compute, defaults, write } from '../modules/base.mjs'
import { expansionAnchor, headedAnchor, hookedAnchor, momentBase, shearLug, simpleBase } from '../modules/bases.mjs'
import { adhesiveAnchor } from '../modules/adhesive.mjs'
import { embeddedPlate } from '../modules/embedded-plate.mjs'

const near = (a, b, tol = 2e-3) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${a} against ${b}`)
const run = (c, change = {}, load = null, method = 'LRFD') => { const f = defaults(c); f.method = method; for (const [k, v] of Object.entries(change)) write(f, k, v); if (load) f.cases = [{ name: '1', N: 0, V: 0, M: 0, ...load }]; return compute(c, f) }
const at = (r, id) => { const k = r.checks.find(q => q.id === id); assert.ok(k, `no ${id}`); return k }
const phi = k => k.steps.find(s => s.label === 'φR_{n}').vars.f
const wide = { cx1: 3000, cx2: 3000, cy1: 3000, cy2: 3000, 'conc.h': 2000 }

test('17.7.2.1.2: the reduced c_a1 is a cap and never above the real edge distance', () => {
  // c_a1 200, c_a2 250, h_a 250, s 900 ≥ 3 · 200: each anchor is single (Table 17.5.1.3.1), c'_a1 = min(200; max(167; 167)) = 166.7 once cut.
  // As a group at s = 590 < 600: max(166.7; 196.7) = 196.7 stays below 200; at s = 590 and c_a1 = 180 the cap acts: 196.7 → 180.
  const r = A.rod({ d: 24, grade: 'F1554_36', threads: 'N' })
  const q = A.breakoutShear({ ca1: 180, y: { a: 250, n: 2, s: 590, b: 250 }, ha: 250, r, hef: 300, fc: 25 })
  assert.equal(q.steps.find(s => s.label === "c'_{a1}").value, 180)
})

test('17.6.2.2.3 is for headed anchors: a hooked bolt keeps 10√f\'c·h^1.5', () => {
  // h_ef 450, edges 3000, 2 × 2 at 200: A_Nc = (1350 + 200)², A_Nco = 9 · 450²; N_b = 10 · 5 · 450^1.5 = 477 297 N; φ 0.70.
  const hooked = run(hookedAnchor, { ...wide, 'rod.hef': 450 }); near(at(hooked, 'breakout').capacity, 0.7 * 1550 ** 2 / 1350 ** 2 * 50 * 450 ** 1.5)
  const headed = run(headedAnchor, { ...wide, 'rod.hef': 450 }); near(at(headed, 'breakout').capacity, 0.7 * 1550 ** 2 / 1350 ** 2 * 3.9 * 5 * 450 ** (5 / 3))
  // Pryout uses the same N_b.
  near(at(hooked, 'pryout').capacity, 2 * at(hooked, 'breakout').capacity)
})

test('17.3.1: f\'c of cast-in anchors is limited to 10 000 psi', () => {
  for (const [c, id] of [[headedAnchor, 'pullout'], [momentBase, 'pullout'], [embeddedPlate, 'pullout'], [shearLug, 'lugBreakout']]) {
    near(at(run(c, { 'conc.fc': 90 }), id).capacity, at(run(c, { 'conc.fc': 68.9 }), id).capacity, 1e-9)
    assert.ok(run(c, { 'conc.fc': 90 }).notes.some(n => /68\.9 MPa/.test(n[1])))
  }
})

test('17.6.4.1.1: blowout of anchors at s ≥ 6c_a1 is that of the corner anchor', () => {
  const r = { Abrg: 520 }; const single = 13 * 60 * Math.sqrt(520) * Math.sqrt(30)
  const far = A.blowout({ r, fc: 30, hef: 200, ca1: 60, ca2: 60, n: 2, s: 400 }); assert.ok(far.one); near(far.Rn, single / 2)
  const group = A.blowout({ r, fc: 30, hef: 200, ca1: 60, ca2: 60, n: 2, s: 300 }); assert.ok(!group.one); near(group.Rn, single * (1 + 300 / 360))
  near(A.blowout({ r, fc: 30, hef: 400, ca1: 150, ca2: 100 }).Rn, 13 * 150 * Math.sqrt(520 * 30) / 2) // c_a2/c_a1 not below 1
})

test('Table 17.5.1.3.1: anchors at or beyond 3h_ef are checked one by one', () => {
  // Two anchors, s 700 > 3 · 200, edge 100 ahead, 400 elsewhere, N 100 kN. The anchor at the edge alone:
  // A = (100 + 300) · 600, A_o = 360 000, ψ_ed = 0.7 + 0.3 · 100/300 = 0.8, N_b = 50 · 200^1.5 = 141 421: φN_cb = 52 797 N against 50 kN.
  const r = run(headedAnchor, { nx: 2, ny: 1, sx: 700, cx1: 100, 'rod.hef': 200 }, { N: 100 }); const b = at(r, 'breakout')
  near(b.demand, 50000); near(b.capacity, 52797); assert.ok(b.steps.some(s => s.label === 'N_{cb}' && s.clause === 'ACI 318-19 Eq. 17.6.2.1a'))
  // Just below the critical spacing they are one group again.
  near(at(run(headedAnchor, { nx: 2, ny: 1, sx: 599, cx1: 100, 'rod.hef': 200 }, { N: 100 }), 'breakout').demand, 100000)
})

test('Fig. R17.7.2.1b: shear of the near and far rows, and of anchors welded to the plate', () => {
  // Case 3 (s 200 < 400): the near row takes V. Case 1 (s 450 ≥ 400): V/2. Far row always V.
  const close = run(headedAnchor); near(at(close, 'shearBreakout').demand, 30000); near(at(close, 'shearBreakoutBack').demand, 30000); near(at(close, 'aciShear').demand, 15000)
  const apart = run(headedAnchor, { sx: 450 }); near(at(apart, 'shearBreakout').demand, 15000); near(at(apart, 'shearBreakoutBack').demand, 30000)
  // Welded: only the far row; the steel of all anchors shares V for s < 0.6c_a1,1 = 240, one row beyond.
  const welded = run(headedAnchor, { 'rod.welded': true }); assert.ok(!welded.checks.some(k => k.id === 'shearBreakout')); near(at(welded, 'aciShear').demand, 7500)
  near(at(run(headedAnchor, { 'rod.welded': true, sx: 300 }), 'aciShear').demand, 15000)
  for (const c of [expansionAnchor, adhesiveAnchor]) near(at(run(c), 'shearBreakout').demand, at(run(c), 'shearBreakoutBack').demand)
})

test('Table 17.5.3(a): brittle anchor steel, grade 8.8 always', () => {
  const r = run(headedAnchor, { 'rod.grade': '8.8' }); const s = run(headedAnchor, { 'rod.ductile': false })
  near(phi(at(r, 'aciSteel')), 0.65); near(phi(at(r, 'aciShear')), 0.6); near(phi(at(s, 'aciSteel')), 0.65); near(phi(at(run(headedAnchor), 'aciSteel')), 0.75); near(phi(at(run(headedAnchor), 'aciShear')), 0.65)
  near(phi(at(run(momentBase, { 'rod.grade': '8.8' }), 'aciSteel')), 0.65)
})

test('Table 17.9.2(a): torqued cast-in anchors need 6d_a', () => {
  const r = run(simpleBase, { 'rod.torqued': true }); assert.equal(r.detail.find(d => d.id === 'rodSpacing').status, 'FAIL'); assert.equal(r.detail.find(d => d.id === 'rodSpacing').limit, 144); assert.equal(r.detail.find(d => d.id === 'anchorEdge').limit, 144)
  assert.equal(run(simpleBase).detail.find(d => d.id === 'rodSpacing').limit, 96)
})

test('17.11.2.2.1(a): only rods in tension count for the shear lug under uplift', () => {
  // N 150 kN, V 60 kN, M 60 kN·m: one row of two rods in tension. ψ = 1 − 150 000/(2 · A_se · f_uta).
  const b = at(run(shearLug, {}, { N: 150, V: 60, M: 60 }), 'lugBearing'); const r = A.rod({ d: 24, grade: 'F1554_36', threads: 'N' })
  near(b.capacity, 0.65 * 1.7 * 25 * 250 * 80 * (1 - 150000 / (2 * r.Ase * r.futa)))
})

test('post-installed: k_c, k_cp, grout pad, strong concrete and hole diameter', () => {
  for (const c of [expansionAnchor, adhesiveAnchor]) {
    const r = run(c, { 'rod.kc': 17 }); assert.equal(r.verdict, 'FAIL'); assert.equal(r.detail.find(d => d.id === 'kcMax').status, 'FAIL')
    assert.equal(run(c, { 'conc.fc': 80 }).verdict, 'REVIEW')
    near(at(run(c, { 'rod.grout': true }), 'aciShear').capacity, 0.8 * at(run(c), 'aciShear').capacity)
  }
  assert.equal(A.kcpOf(63), 1); assert.equal(A.kcpOf(64), 2)
  assert.equal(run(adhesiveAnchor, { 'rod.d0': 40 }).detail.find(d => d.id === 'holeMax').status, 'FAIL')
})

test('Table 20.2.2.4(a): anchor reinforcement above 550 MPa does not count', () => {
  near(at(run(headedAnchor, { 'conc.As': 1000, 'conc.fy': 800 }), 'rebar').capacity, 0.75 * 1000 * 550)
})

test('17.7.2.1(d): both side edges are checked and the worse one is kept', () => {
  // One row of 5 at s 160, edge ahead 200. At the 150 mm side edge V/5, at the 200 mm one (s < 200) the whole V: 48 kN on 36.63 kN.
  const base = { nx: 1, ny: 5, sy: 160, cx1: 200, cx2: 100, 'conc.h': 2000, 'rod.hef': 200 }
  for (const [cy1, cy2] of [[150, 200], [200, 150], [200, 200], [5000, 200]]) { const s = at(run(headedAnchor, { ...base, cy1, cy2 }, { V: 48 }), 'shearBreakoutSide'); near(s.demand, 48000); near(s.capacity, 36630) }
})

test('Table 17.5.2: a separate row is checked with its own tension', () => {
  // Rows at 700 ≥ 3 · 200, N 60 kN and M 20 kN·m: 58.57 kN on the row 900 from its edge, 1.43 kN on the row 60 from the other edge.
  const r = run(headedAnchor, { nx: 2, ny: 1, sx: 700, cx1: 900, cx2: 60, cy1: 900, cy2: 900, 'rod.hef': 200 }, { N: 60, M: 20 }); const b = at(r, 'breakout')
  near(b.demand, 30000 + 20e6 / 700); near(b.capacity, 0.7 * 50 * 200 ** 1.5)
  // Three rows of two: 120/6 + 10e6 · 700/(2 · 2 · 700²) per anchor on the outer row.
  const t = at(run(headedAnchor, { nx: 3, ny: 2, sx: 700, cx1: 900, cx2: 900, cy1: 900, cy2: 900, 'rod.hef': 200 }, { N: 120, M: 10 }), 'breakout'); near(t.demand, 2 * (20000 + 10e6 / 2800))
})

test('Table 17.6.5.2.5: each c_Na goes with its own critical spacing', () => {
  // d 20, h_ef 300, outdoor table, cracked, sustained: c_Na = 200 · √(4.5/7.6) = 153.9 or 97.3. At s = 200 the first makes one group:
  // N_ag = (307.8 + 200)/307.8 · 0.4 · 1.4 · π · 20 · 300 = 17 414 N, φ 0.65, against 20 kN.
  const r = run(adhesiveAnchor, { 'rod.product': '', 'rod.env': 'OUT', 'rod.d': 20, 'rod.hef': 300, 'rod.d0': 24, 'rod.kc': 7, nx: 2, ny: 1, sx: 200, cx1: 800, cx2: 800, cy1: 800, cy2: 800, 'conc.h': 600, sustained: 0.3 }, { N: 20, V: 5 })
  near(at(r, 'bond').ratio, 1.767); near(at(r, 'pryout').capacity, 24380)
})
