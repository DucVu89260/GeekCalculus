/**
 * Partially restrained connection, beam-line assessment: hand calculations of the default case and of the branches.
 *
 * DEFAULT CASE (entered K_s and M_n), N and mm:
 *   Beam: L = 8000, I_x = 333e6, Z_x = 1650e3, F_y = 345. E = 200000.
 *   EI = 200000 · 333e6 = 6.66e13 N·mm²; 2EI/L = 1.665e10 N·mm/rad.
 *   Connection: K_s = 60000 kN·m/rad = 6e10 N·mm/rad, M_n = 300 kN·m, φ = 0.75 (Ω = 2.00), θ_u = 0.03 rad.
 *   Loads: w = 30 kN/m = 30 N/mm, M_a = 15 kN·m. Service: w_s = 20 N/mm, limit L/360.
 *
 *   Fixed-end moment      M_F = 30 · 8000² / 12 = 160e6 N·mm
 *   Beam line + K_sθ      M_w = 160e6 / (1 + 1.665e10 / 6e10) = 160e6 / 1.2775 = 125.2446e6 N·mm
 *   Connection moment     M_r = 125.2446e6 + 15e6 = 140.2446e6 N·mm
 *   Strength              LRFD 0.75 · 300e6 = 225e6      → 140.2446 / 225 = 0.6233
 *                         ASD  300e6 / 2.00 = 150e6      → 140.2446 / 150 = 0.9350
 *   Rotation              LRFD θ_r = 140.2446e6 / 6e10 = 2.33741e-3 rad → / 0.03 = 0.07791
 *                         ASD  at 1.6 times the loads (Commentary B3.6): 1.6 · 2.33741e-3 = 3.73986e-3 → 0.12466
 *   Beam                  M_p = 345 · 1650e3 = 569.25e6; LRFD 0.9M_p = 512.325e6; ASD M_p/1.67 = 340.868e6
 *     end                 140.2446 / 512.325 = 0.27374 (LRFD), 140.2446 / 340.868 = 0.41143 (ASD)
 *     midspan             M_mid = 30 · 8000² / 8 − 125.2446e6 = 240e6 − 125.2446e6 = 114.7554e6
 *     largest in the span M(x) = wx(L − x)/2 − M_w + M_a(1 − 2x/L), x from the far end (which carries M_w − M_a);
 *                         dM/dx = 0 at x_m = L/2 − 2M_a/(wL) = 4000 − 2 · 15e6 / (30 · 8000) = 3875 mm
 *                         M_span = M_mid + 2M_a²/(wL²) = 114.7554e6 + 2 · (15e6)² / (30 · 8000²) = 114.7554e6 + 0.2344e6
 *                                = 114.9898e6 → 114.9898 / 512.325 = 0.22445 (LRFD), 114.9898 / 340.868 = 0.33734 (ASD)
 *     far end             M_w − M_a = 110.2446e6, same sign: a note, no review
 *   Linear law in ASD: an analysis at 1.6 times the loads divided by 1.6 gives the same moments, so nothing changes.
 *   Service               M_F,s = 20 · 8000² / 12 = 106.667e6; M_s = 106.667e6 / 1.2775 = 83.4964e6
 *     classification      K_sL/EI = 6e10 · 8000 / 6.66e13 = 7.2072 → between 2 and 20: partially restrained
 *     deflection          δ = 5 · 20 · 8000⁴ / (384 · 6.66e13) − 83.4964e6 · 8000² / (8 · 6.66e13)
 *                           = 16.0160 − 10.0296 = 5.9864 mm; δ_a = 8000 / 360 = 22.222 mm → 0.26939
 *
 * POWER MODEL BRANCH (defaults R_ki = 90000 kN·m/rad, M_u = 340 kN·m, top and seat angles with double web angles):
 *   θ_0 = 340e6 / 9e10 = 3.77778e-3 rad; log10 θ_0 = −2.42276 > −2.721
 *   n = 1.398 · (−2.42276) + 4.631 = 1.24398
 *   M_n = M(0.02 rad) = 9e10 · 0.02 / (1 + (0.02 / 3.77778e-3)^1.24398)^(1/1.24398) = 309.112e6 N·mm
 *   Intersection for w = 30 (Newton iteration done separately): θ_w = 1.89618e-3 rad, M_w = 128.4286e6
 *     check: beam line 160e6 − 1.665e10 · 1.89618e-3 = 128.4286e6
 *   LRFD: M_r = 143.4286e6; φM_n = 0.75 · 309.112e6 = 231.834e6 → 0.6187
 *         θ_r = θ_0 · m / (1 − m^n)^(1/n) with m = 143.4286 / 340 → 2.23040e-3 rad → 0.07435
 *         M_span = 240e6 − 128.4286e6 + 0.2344e6 = 111.8058e6 → / 512.325e6 = 0.21823
 *   ASD:  nonlinear analysis at 1.6 times the combination (Commentary B3.6), moments divided by 1.6 (as C2.1(4)):
 *         1.6w = 48 N/mm, M_F = 256e6, 1.6M_a = 24e6: θ = 3.73890e-3, M = 193.7472e6
 *           check: connection 9e10 · 3.73890e-3 / (1 + (3.73890/3.77778)^1.24398)^(1/1.24398) = 193.747e6
 *                  beam line 256e6 − 1.665e10 · 3.73890e-3 = 193.747e6
 *         M_w = 193.7472e6 / 1.6 = 121.0920e6 (the analysis at 1.0 times the load would give 128.4286e6: 6% more)
 *         M_r = (193.7472e6 + 24e6) / 1.6 = 136.0920e6; M_n/Ω = 154.556e6 → 0.88053
 *         rotation, not divided: M = 217.7472e6 → θ_r = 4.80832e-3 rad → / 0.03 = 0.16028
 *         M_mid = 240e6 − 121.0920e6 = 118.9080e6; M_span = 118.9080e6 + 0.2344e6 = 119.1424e6 → / 340.868e6 = 0.34953
 *         beam end 136.0920 / 340.868 = 0.39925
 *   Service w_s = 20: θ_s = 1.146911e-3, M_s = 87.5706e6 → K_s = M_s/θ_s = 76353.5 kN·m/rad, K_sL/EI = 9.1716
 *         δ = 16.0160 − 87.5706e6 · 8000² / (8 · 6.66e13) = 16.0160 − 10.5190 = 5.4970 mm
 *   n = 1 (entered) has a closed form: K θ/(1 + θ/θ_0) + k_b θ = M_F
 *         → (k_b/θ_0) θ² + (K + k_b − M_F/θ_0) θ − M_F = 0 → θ = 2.166662e-3 rad, M_w = 123.9251e6 for w = 30.
 *         ASD with n = 1: M_F = 256e6 → θ = 4.394570e-3, M = 182.8304e6 → M_w = 114.2690e6, M_mid = 125.7310e6
 *         (at 1.0 times the load M_w would be 123.9251e6 and M_mid 116.0749e6: 8% too low)
 *   Large n tends to the bilinear law min(R_ki θ, M_u): n = 20, w = 30: θ = 160e6 / (9e10 + 1.665e10) = 1.50023e-3 < θ_0,
 *         M_w = 135.0211e6; M_n = M_u = 340e6.
 *
 * FRAME MOMENT BRANCHES:
 *   K_s = 5000 kN·m/rad, M_a = 150 kN·m: M_w = 160e6 / (1 + 1.665e10 / 5e9) = 36.9515e6; M_mid = 203.0485e6
 *         x_m = 4000 − 2 · 150e6 / (30 · 8000) = 2750 mm; M_span = 203.0485e6 + 2 · (150e6)² / (30 · 8000²) = 226.4860e6
 *         far end 36.9515e6 − 150e6 < 0: reversed bending → review
 *   w = 10, M_a = 200 kN·m (above wL²/4 = 160 kN·m): M_w = 53.3333e6 / 1.2775 = 41.7482e6;
 *         no maximum inside the span, largest sagging moment at the far end: 200e6 − 41.7482e6 = 158.2518e6
 *   w = 0, M_a = 80 kN·m: the far end carries 80e6 of the opposite sign → span check 80e6, review of the far end
 *
 * ROTATION CAPACITY: the check uses min(θ_u, 0.03 rad) (Commentary B3.6): θ_u = 0.08 gives 2.33741e-3 / 0.03 = 0.07791.
 *
 * SECTION PROPERTIES: S_x = 2I_x/d = 2 · 333e6 / 457 = 1.45733e6 mm³; Z_x/S_x = 1650e3 / 1.45733e6 = 1.132.
 *   Accepted Z_x: from S_x to 1.5S_x = 2.18600e6 mm³.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { N_RANGE, SHAPE, THETA_MAX, analyse, beamLine, classOf, connectionOf, model3d, partiallyRestrained as calc, shapeParameter, spanMoment, strengthLevel } from '../modules/pr-moment.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const near = (a, b, tol = 2e-4) => assert.ok(Math.abs(a - b) <= tol * Math.max(1e-12, Math.abs(b)), `${a} is not ${b}`)
const form = (change = {}, method = 'LRFD') => { const f = defaults(calc); f.method = method; for (const [k, v] of Object.entries(change)) { if (k === 'w' || k === 'M') f.cases[0][k] = v; else write(f, k, v) } return f }
const run = (change, method) => compute(calc, form(change, method))
const of = (r, id) => r.checks.find(k => k.id === id)
/** Every printed line evaluates to the value that was used. */
const printed = r => { for (const k of r.checks) for (const s of k.steps ?? []) { const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${k.id} ${JSON.stringify(s.label)}: ${v} against ${s.value}`) } }

test('default case, LRFD: every limit state as in the hand calculation', () => {
  const r = run(); assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); printed(r)
  near(of(r, 'strength').demand, 140.2446e6); near(of(r, 'strength').capacity, 225e6); near(of(r, 'strength').ratio, 0.6233)
  near(of(r, 'rotation').ratio, 0.07791)
  near(of(r, 'beamEnd').capacity, 512.325e6); near(of(r, 'beamEnd').ratio, 0.27374)
  near(r.geometry.Mmid, 114.7554e6); near(of(r, 'beamSpan').demand, 114.9898e6); near(of(r, 'beamSpan').ratio, 0.22445)
  near(of(r, 'beamSpan').steps.find(s => s.label === 'x_{m}').value, 3875, 1e-9); assert.match(of(r, 'beamSpan').label[1], /largest span moment/)
  near(of(r, 'deflection').ratio, 0.26939)
  near(r.geometry.alpha, 7.2072); assert.equal(r.geometry.classification, 'PR'); near(r.geometry.delta, 5.9864); near(r.geometry.theta, 2.33741e-3)
  assert.equal(r.governing.id, 'strength'); assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
  assert.deepEqual(r.checks.map(k => k.id), ['strength', 'rotation', 'beamEnd', 'beamSpan', 'deflection'])
  assert.equal(of(r, 'strength').clause, 'B3.6b'); assert.match(of(r, 'rotation').clause, /Comm\. B3\.6/)
})

test('default case, ASD: safety factors and the rotation at 1.6 times the loads', () => {
  const r = run({}, 'ASD'); assert.equal(r.verdict, 'PASS'); printed(r)
  near(of(r, 'strength').capacity, 150e6); near(of(r, 'strength').ratio, 0.9350)
  near(of(r, 'rotation').ratio, 0.12466); near(of(r, 'rotation').ratio, 1.6 * of(run(), 'rotation').ratio, 1e-9)
  near(of(r, 'beamEnd').capacity, 340.868e6); near(of(r, 'beamEnd').ratio, 0.41143); near(of(r, 'beamSpan').ratio, 0.33734)
  for (const id of ['strength', 'beamEnd', 'beamSpan']) near(of(r, id).demand, of(run(), id).demand, 1e-12) // linear law: the same moments in both methods
  assert.ok(!r.notes.some(n => /nonlinear law/.test(n[1])))
  near(of(r, 'deflection').ratio, 0.26939) // service check: the same in both methods
  assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
  assert.ok(r.notes.some(n => /1\.6 times the ASD combination/.test(n[1]))); assert.ok(!run().notes.some(n => /1\.6 times/.test(n[1])))
})

test('φ of the governing limit state of the connection', () => {
  near(of(run({ 'conn.phi': '0.9' }), 'strength').capacity, 270e6); near(of(run({ 'conn.phi': '0.9' }, 'ASD'), 'strength').capacity, 300e6 / 1.67)
})

test('classification by K_sL/EI: 20 and above fully restrained, 2 and below simple (Commentary B3.6)', () => {
  // EI/L = 6.66e13 / 8000 = 8.325e9 N·mm = 8325 kN·m/rad → limits at K_s = 16650 and 166500 kN·m/rad
  assert.equal(run({ 'conn.Ks': 166500 }).geometry.classification, 'FR'); assert.equal(run({ 'conn.Ks': 166000 }).geometry.classification, 'PR')
  assert.equal(run({ 'conn.Ks': 16650 }).geometry.classification, 'SIMPLE'); assert.equal(run({ 'conn.Ks': 16700 }).geometry.classification, 'PR')
  assert.equal(classOf(20), 'FR'); assert.equal(classOf(19.99), 'PR'); assert.equal(classOf(2), 'SIMPLE'); assert.equal(classOf(2.01), 'PR')
  assert.ok(run({ 'conn.Ks': 200000 }).notes.some(n => /fully restrained \(FR\)/.test(n[1]))); assert.ok(run({ 'conn.Ks': 10000 }).notes.some(n => /considered simple/.test(n[1])))
  assert.ok(run().notes.some(n => /partially restrained \(PR\), 2 < K_\{s\}L\/EI < 20/.test(n[1])))
  // Limits of the beam line: a very stiff connection gives wL²/12, a very soft one gives no end moment.
  near(of(run({ 'conn.Ks': 1e12, M: 0, 'conn.Mn': 600 }), 'strength').demand, 160e6, 1e-3); assert.ok(of(run({ 'conn.Ks': 1e-3, M: 0 }), 'strength').demand < 10)
  near(of(run({ 'conn.Ks': 1e-3, M: 0 }), 'beamSpan').demand, 240e6, 1e-6)
  // Deflection limits: 5wL⁴/384EI = 16.016 mm simple, wL⁴/384EI = 3.2032 mm fixed.
  near(run({ 'conn.Ks': 1e-3 }).geometry.delta, 16.016, 1e-4); near(run({ 'conn.Ks': 1e12 }).geometry.delta, 3.2032, 1e-3)
})

test('classification by strength against M_p of the beam', () => {
  // M_p = 569.25 kN·m; 0.2M_p = 113.85 kN·m
  assert.ok(run().notes.some(n => /M_\{n\}\/M_\{p\} = 0\.53: partial strength/.test(n[1])))
  assert.ok(run({ 'conn.Mn': 600 }).notes.some(n => /full strength/.test(n[1])))
  assert.ok(run({ 'conn.Mn': 100 }).notes.some(n => /less than 20% of M_\{p\}/.test(n[1])))
})

test('power model: shape parameter of Kishi et al. (1993) Table 1', () => {
  near(shapeParameter('TSDW', 340 / 90000), 1.24398, 1e-5)
  for (const [type, [a, b, lim, low]] of Object.entries(SHAPE)) { assert.equal(shapeParameter(type, 10 ** (lim - 0.01)), low); near(shapeParameter(type, 10 ** (lim + 0.5)), a * (lim + 0.5) + b, 1e-9) }
  assert.deepEqual(SHAPE.TSDW, [1.398, 4.631, -2.721, 0.827]); assert.deepEqual(SHAPE.TS, [2.003, 6.070, -2.880, 0.302]); assert.deepEqual(SHAPE.DWA, [1.322, 3.952, -2.582, 0.573]); assert.deepEqual(SHAPE.SWA, [0.520, 2.291, -3.073, 0.695])
})

test('power model, LRFD and ASD: intersection, strength at 0.02 rad, rotation', () => {
  const r = run({ model: 'POWER' }); assert.equal(r.verdict, 'PASS'); printed(r)
  near(r.geometry.Mn, 309.112e6); near(of(r, 'strength').demand, 143.4286e6); near(of(r, 'strength').capacity, 231.834e6); near(of(r, 'strength').ratio, 0.6187)
  near(of(r, 'rotation').ratio, 0.07435); near(r.geometry.Ks, 76353.5); near(r.geometry.alpha, 9.1716); near(r.geometry.delta, 5.4970)
  near(r.geometry.Mmid, 240e6 - 128.4286e6); near(of(r, 'beamSpan').demand, 111.8058e6); near(of(r, 'beamSpan').ratio, 0.21823)
  const a = run({ model: 'POWER' }, 'ASD'); assert.equal(a.verdict, 'PASS'); printed(a)
  near(of(a, 'strength').capacity, 154.556e6); near(of(a, 'strength').demand, 136.0920e6); near(of(a, 'strength').ratio, 0.88053); near(of(a, 'rotation').ratio, 0.16028)
  near(a.geometry.Mw, 121.0920e6); near(a.geometry.Mmid, 118.9080e6); near(of(a, 'beamSpan').demand, 119.1424e6); near(of(a, 'beamSpan').ratio, 0.34953); near(of(a, 'beamEnd').ratio, 0.39925)
  assert.ok(a.governing.ratio > 0.4 && a.governing.ratio < 0.95)
  // The moments are those of the analysis at 1.6 times the loads divided by 1.6, not those of the analysis at 1.0 times the loads.
  const j = toInput(calc, form({ model: 'POWER' }, 'ASD')); const cj = connectionOf(j); const at16 = beamLine(j, cj, 48); near(at16.M, 193.7472e6); near(a.geometry.Mw, at16.M / 1.6, 1e-12)
  assert.ok(a.geometry.Mw < beamLine(j, cj, 30).M * 0.95 && a.geometry.Mmid > (240e6 - beamLine(j, cj, 30).M) * 1.05)
  assert.ok(of(a, 'strength').steps.some(s => s.formula === 'M_{γ}/1.6') && of(a, 'strength').steps.some(s => s.formula === 'M_{r,γ}/1.6') && of(a, 'beamSpan').steps.some(s => s.formula === 'M_{γ}/1.6'))
  assert.ok(a.notes.some(n => /nonlinear law: .* divided by 1\.6, .* C2\.1\(4\)/.test(n[1])) && !r.notes.some(n => /nonlinear law/.test(n[1])))
  // LRFD and ASD are equivalent: the ASD analysis of w and M_a is the LRFD analysis of 1.6w and 1.6M_a divided by 1.6.
  const l16 = run({ model: 'POWER', w: 48, M: 24 }); for (const id of ['strength', 'beamEnd', 'beamSpan']) near(of(a, id).demand, of(l16, id).demand / 1.6, 1e-9)
  near(of(a, 'rotation').ratio, of(l16, 'rotation').ratio, 1e-9)
  const q = strengthLevel(j, cj, 30, 15e6, false); assert.equal(q.scaled, true); near(q.Mr, 136.0920e6); assert.equal(strengthLevel(j, cj, 30, 15e6, true).scaled, false)
  assert.ok(of(a, 'rotation').ratio > 1.6 * of(r, 'rotation').ratio) // the curve softens
  // Both equations hold at the printed root.
  const i = toInput(calc, form({ model: 'POWER' })); const c = connectionOf(i); const s = beamLine(i, c, 30)
  near(s.theta, 1.89618e-3, 1e-5); near(c.curve(s.theta), s.MF - s.kb * s.theta, 1e-9); near(c.rotation(c.curve(0.004)), 0.004, 1e-9)
  assert.ok(r.notes.some(n => /moment at a rotation of 0\.02 rad/.test(n[1])) && r.notes.some(n => /Kishi, Chen, Goto and Matsuoka \(1993\)/.test(n[1])))
})

test('power model with n = 1: closed form of the intersection', () => {
  const i = toInput(calc, form({ model: 'POWER', 'pm.type': 'USER', 'pm.n': 1 })); const c = connectionOf(i); assert.equal(c.n, 1)
  const kb = 2 * 200000 * 333e6 / 8000; const K = 9e10; const t0 = 340e6 / K; const MF = 160e6
  const A = kb / t0; const B = K + kb - MF / t0; const theta = (-B + Math.sqrt(B * B + 4 * A * MF)) / (2 * A)
  near(theta, 2.166662e-3, 1e-6); const s = analyse(i, c, 30, 0); near(s.theta, theta, 1e-9); near(s.Mw, 123.9251e6, 1e-6); near(s.rotation, theta, 1e-9)
  printed(run({ model: 'POWER', 'pm.type': 'USER', 'pm.n': 1 }))
  // ASD: the closed form at 1.6 times the load, divided by 1.6
  const B16 = K + kb - 256e6 / t0; const t16 = (-B16 + Math.sqrt(B16 * B16 + 4 * A * 256e6)) / (2 * A); near(t16, 4.394570e-3, 1e-6)
  const asd = run({ model: 'POWER', 'pm.type': 'USER', 'pm.n': 1, M: 0 }, 'ASD'); printed(asd)
  near(asd.geometry.Mw, (256e6 - kb * t16) / 1.6, 1e-9); near(asd.geometry.Mw, 114.2690e6, 1e-6); near(of(asd, 'beamSpan').demand, 125.7310e6, 1e-6); near(of(asd, 'strength').demand, 114.2690e6, 1e-6)
  near(of(asd, 'rotation').ratio, t16 / 0.03, 1e-9)
  for (const type of ['TS', 'DWA', 'SWA']) { const r = run({ model: 'POWER', 'pm.type': type }); assert.equal(r.status, 'COMPUTED'); printed(r) }
})

test('power model: a moment at or above M_u has no rotation and is left for review', () => {
  const r = run({ model: 'POWER', M: 400 }); assert.equal(of(r, 'rotation').status, 'REVIEW'); assert.equal(of(r, 'strength').status, 'FAIL'); assert.equal(r.verdict, 'FAIL'); printed(r)
})

test('loads: sign, zero load, frame moment only, failure', () => {
  const plus = run(); const minus = run({ w: -30, M: -15 }); for (const k of plus.checks) near(of(minus, k.id).ratio, k.ratio, 1e-12)
  const only = run({ w: 0, M: 80 }); near(of(only, 'strength').demand, 80e6, 1e-12); near(of(only, 'beamSpan').demand, 80e6, 1e-12); assert.equal(of(only, 'farEnd').status, 'REVIEW'); assert.equal(only.verdict, 'REVIEW'); near(of(only, 'rotation').ratio, 80e6 / 6e10 / 0.03, 1e-9); printed(only)
  assert.equal(run({ w: 0, M: 0 }).status, 'INPUT_REQUIRED')
  const noMa = run({ M: 0 }); near(of(noMa, 'strength').demand, 125.2446e6); assert.ok(!noMa.notes.some(n => /antisymmetric/.test(n[1]))); assert.ok(plus.notes.some(n => /antisymmetric/.test(n[1])))
  // The frame moment does not change the midspan moment, but it raises the largest span moment by 2M_a²/(wL²).
  near(noMa.geometry.Mmid, plus.geometry.Mmid, 1e-12); near(of(noMa, 'beamSpan').demand, noMa.geometry.Mmid, 1e-12); near(of(plus, 'beamSpan').demand - of(noMa, 'beamSpan').demand, 234375, 1e-6)
  assert.ok(!of(noMa, 'beamSpan').steps.some(s => s.label === 'M_{span}') && !noMa.checks.some(k => k.id === 'farEnd'))
  assert.equal(run({ w: 60 }).verdict, 'FAIL'); assert.equal(of(run({ 'conn.thetaU': 0.002 }), 'rotation').status, 'FAIL'); assert.equal(of(run({ defl: 1500 }), 'deflection').status, 'FAIL')
  for (const model of ['LINEAR', 'POWER']) for (const method of ['LRFD', 'ASD']) { const one = run({ model }, method); const two = run({ model, w: 60, M: 30 }, method); for (const k of one.checks) if (of(two, k.id).ratio !== null) assert.ok(of(two, k.id).ratio >= k.ratio - 1e-9, k.id) }
})

test('frame moment: largest span moment and the far-end connection', () => {
  // Soft connection, M_a below wL²/4: the maximum moves 1250 mm towards the far end.
  const soft = run({ 'conn.Ks': 5000, M: 150, 'conn.thetaU': 0.03 }); printed(soft)
  near(soft.geometry.Mw, 36.9515e6); near(soft.geometry.Mmid, 203.0485e6); near(of(soft, 'beamSpan').demand, 226.4860e6); near(of(soft, 'beamSpan').steps.find(s => s.label === 'x_{m}').value, 2750, 1e-9)
  // Independent scan of M(x) = wx(L − x)/2 − M_w + M_a(1 − 2x/L)
  const scan = (w, L, Mw, Ma) => { let best = -Infinity; for (let x = 0; x <= L; x += 0.5) best = Math.max(best, w * x * (L - x) / 2 - Mw + Ma * (1 - 2 * x / L)); return best }
  near(of(soft, 'beamSpan').demand, scan(30, 8000, soft.geometry.Mw, 150e6), 1e-9)
  for (const [w, Mw, Ma] of [[30, 125e6, 15e6], [30, 20e6, 400e6], [10, 41e6, 160e6], [10, 41e6, 161e6], [12, 0, 90e6], [25, 100e6, 0]]) near(spanMoment(w, 8000, Mw, Ma).M, scan(w, 8000, Mw, Ma), 1e-7) // the scan steps by 0.5 mm
  assert.equal(of(soft, 'farEnd').status, 'REVIEW'); assert.match(of(soft, 'farEnd').reason[1], /M_\{a\} − M_\{w\} = 113 kN·m of the sign opposite/); assert.match(of(soft, 'farEnd').reason[1], /reverse direction/)
  // M_a above wL²/4: the largest sagging moment is at the far end.
  const rev = run({ w: 10, M: 200, 'conn.Mn': 400 }); printed(rev); near(rev.geometry.Mw, 41.7482e6); near(of(rev, 'beamSpan').demand, 158.2518e6)
  assert.ok(of(rev, 'beamSpan').steps.some(s => s.formula === 'M_{a} − M_{w}')); assert.equal(of(rev, 'farEnd').status, 'REVIEW'); assert.equal(rev.verdict, 'REVIEW')
  assert.ok(of(rev, 'beamSpan').demand > rev.geometry.Mmid * 4)
  // Default: M_a below M_w, the far end keeps its sign: a note, no review.
  const d = run(); assert.ok(!d.checks.some(k => k.id === 'farEnd')); assert.ok(d.notes.some(n => /far-end connection carries M_\{w\} − M_\{a\} = 110\.2 kN·m, of the same sign/.test(n[1])))
  assert.ok(run({ model: 'POWER' }).notes.some(n => /superposition is approximate/.test(n[1])) && !d.notes.some(n => /superposition is approximate/.test(n[1])))
  // ASD with the power model: M_a is not scaled twice.
  const a = run({ model: 'POWER', M: 60 }, 'ASD'); printed(a); near(of(a, 'strength').demand, a.geometry.Mw + 60e6, 1e-12); near(of(a, 'beamSpan').demand, 240e6 - a.geometry.Mw + 2 * 60e6 ** 2 / (30 * 8000 ** 2), 1e-12)
})

test('rotation capacity: not more than 0.03 rad is relied on (Commentary B3.6)', () => {
  assert.equal(THETA_MAX, 0.03)
  for (const method of ['LRFD', 'ASD']) for (const thetaU of [0.08, 5]) {
    const r = run({ 'conn.thetaU': thetaU }, method); printed(r); near(of(r, 'rotation').ratio, of(run({}, method), 'rotation').ratio, 1e-12)
    assert.ok(of(r, 'rotation').steps.some(s => s.label === 'θ_{u,d} (mrad)' && s.value === 30)); assert.ok(r.notes.some(n => /above 0\.03 rad: the check uses 0\.03 rad.*not prudent/.test(n[1])))
  }
  near(of(run({ 'conn.thetaU': 0.08 }), 'rotation').ratio, 0.07791)
  const low = run({ 'conn.thetaU': 0.01 }); printed(low); near(of(low, 'rotation').ratio, 2.33741e-3 / 0.01); assert.ok(!low.notes.some(n => /not prudent/.test(n[1])) && !run().notes.some(n => /not prudent/.test(n[1])))
  for (const r of [run(), low, run({ model: 'POWER' }, 'ASD')]) assert.ok(r.notes.some(n => /dropped to 0\.8M_\{n\}, from a test or a model/.test(n[1])))
  const p = run({ model: 'POWER', 'conn.thetaU': 0.05 }, 'ASD'); printed(p); near(of(p, 'rotation').ratio, 0.16028)
})

test('power model: entered n is bounded and the curve does not overflow', () => {
  assert.deepEqual(N_RANGE, [0.2, 20])
  for (const n of [430, 20.1, 0.19, 0.0004]) assert.deepEqual(run({ model: 'POWER', 'pm.type': 'USER', 'pm.n': n }).missing, ['pm.n'])
  assert.equal(run({ 'pm.n': 430 }).status, 'COMPUTED') // hidden field
  // n = 20 is close to the bilinear law: θ = M_F/(R_ki + 2EI/L) below θ_0, M_n = M_u
  const top = run({ model: 'POWER', 'pm.type': 'USER', 'pm.n': 20 }); printed(top); assert.equal(top.verdict, 'PASS'); near(top.geometry.Mn, 340e6, 1e-6); near(top.geometry.Mw, 135.0211e6, 1e-5)
  for (const change of [{ 'pm.n': 20, 'pm.Rki': 34e6 }, { 'pm.n': 0.2 }, { 'pm.n': 20, 'pm.Rki': 100 }, { 'pm.n': 0.2, 'pm.Rki': 34e6 }]) for (const method of ['LRFD', 'ASD']) {
    const r = run({ model: 'POWER', 'pm.type': 'USER', ...change }, method); assert.equal(r.status, 'COMPUTED'); printed(r)
    for (const k of r.checks) if (k.ratio !== null) assert.ok(Number.isFinite(k.ratio), `${JSON.stringify(change)} ${k.id}`)
    assert.ok(r.geometry.Mn > 0)
  }
  // The law itself, outside the bounds of the form: the limit of a large n is min(Kθ, M_u), a tiny n gives no overflow either.
  for (const n of [93, 430, 5000]) { const c = connectionOf({ model: 'POWER', pm: { Rki: 34e6, Mu: 340, type: 'USER', n } }); near(c.Mn, 340e6, 1e-9); near(c.curve(5e-6), 34e12 * 5e-6, 1e-9); near(c.curve(1e-5), 340e6, 0.01); near(c.rotation(170e6), 5e-6, 1e-9) }
  const tiny = connectionOf({ model: 'POWER', pm: { Rki: 90000, Mu: 340, type: 'USER', n: 0.0004 } }); assert.ok(Number.isFinite(tiny.Mn) && tiny.Mn >= 0 && tiny.Mn < 1)
  // Against the direct formula where it does not overflow
  const c = connectionOf(toInput(calc, form({ model: 'POWER' }))); for (const t of [1e-4, 2e-3, c.theta0, 0.01, 0.05]) near(c.curve(t), c.K * t / (1 + (t / c.theta0) ** c.n) ** (1 / c.n), 1e-12)
  for (const M of [50e6, 200e6, 330e6]) near(c.rotation(M), c.theta0 * (M / c.Mu) / (1 - (M / c.Mu) ** c.n) ** (1 / c.n), 1e-12)
})

test('section properties of one section: S_x ≤ Z_x ≤ 1.5S_x', () => {
  // S_x = 2 · 333e6 / 457 = 1.45733e6; 1.5S_x = 2.18600e6
  for (const Zx of [5e6, 100e3, 1.45e6, 2.19e6]) assert.deepEqual(run({ 'beam.Zx': Zx }).missing, ['beam.Ix', 'beam.Zx'], String(Zx))
  for (const Zx of [1.46e6, 1650e3, 2.18e6]) assert.equal(run({ 'beam.Zx': Zx }).status, 'COMPUTED', String(Zx))
  assert.deepEqual(run({ 'beam.Ix': 100e6 }).missing, ['beam.Ix', 'beam.Zx']) // Z_x/S_x = 3.77
  assert.deepEqual(run({ 'beam.Ix': 400e6 }).missing, ['beam.Ix', 'beam.Zx']) // S_x = 1.7505e6 above Z_x
  // A solid rectangle 100 × 400 (shape factor exactly 1.5) is the upper limit and is accepted.
  assert.equal(run({ 'beam.d': 400, 'beam.bf': 100, 'beam.tw': 99, 'beam.tf': 20, 'beam.Ix': 100 * 400 ** 3 / 12, 'beam.Zx': 100 * 400 ** 2 / 4 }).status, 'COMPUTED')
})

test('input that is missing or cannot be built', () => {
  for (const f of fieldsOf(calc)) if (f.kind === 'num') { const q = form({ [f.key]: null }); const r = compute(calc, q); if (!f.show || f.show(q)) assert.deepEqual(r.missing, [f.key]); else assert.equal(r.status, 'COMPUTED') }
  assert.deepEqual(run({ 'beam.tf': 230 }).missing, ['beam.tf']) // two flanges fill the depth
  assert.deepEqual(run({ 'beam.tw': 190 }).missing, ['beam.tw'])
  assert.deepEqual(run({ L: 900 }).missing, ['L']) // span not above twice the depth
  assert.deepEqual(run({ 'beam.Ix': 1.6e9 }).missing, ['beam.Ix']) // above b_f d³/12 = 1.511e9
  assert.deepEqual(run({ 'beam.Zx': 1e7 }).missing, ['beam.Zx']) // above b_f d²/4 = 9.92e6
  assert.deepEqual(run({ model: 'POWER', 'pm.type': 'USER', 'pm.n': 0 }).missing, ['pm.n'])
  assert.equal(run({ 'conn.thetaU': 0 }).status, 'INPUT_REQUIRED'); assert.equal(run({ ws: -1 }).status, 'INPUT_REQUIRED')
})

test('texts: English without Vietnamese letters, no em-dash', () => {
  const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), t) }
  const all = [calc.title, calc.scope, calc.basis, ...calc.sections.map(s => s.title), ...fieldsOf(calc).map(f => f.label), ...fieldsOf(calc).flatMap(f => (f.options ?? []).map(o => [o[1], o[2]])), ...calc.loads.map(l => l[1])]
  for (const method of ['LRFD', 'ASD']) for (const change of [{}, { model: 'POWER' }, { model: 'POWER', 'pm.type': 'USER' }, { model: 'POWER', M: 400 }, { 'conn.Ks': 200000 }, { 'conn.Ks': 100, 'conn.Mn': 100 }, { model: 'POWER', 'pm.Mu': 20, 'pm.Rki': 90000 }, { w: 10, M: 200, 'conn.Mn': 400 }, { 'conn.Ks': 5000, M: 150 }, { 'conn.thetaU': 0.08 }, { model: 'POWER', M: 60, 'conn.thetaU': 0.05 }]) {
    const r = run(change, method); assert.equal(r.status, 'COMPUTED'); all.push(...r.notes)
    for (const k of r.checks) { all.push(k.label, k.reason, [k.clause, k.clause].flat().slice(-2)); for (const s of k.steps ?? []) { english(s.label); english(s.formula); english(s.clause); all.push(s.label, s.formula, s.clause) } }
  }
  for (const t of all) { english(t); for (const v of [t].flat()) if (typeof v === 'string') assert.ok(!v.includes('—'), v) }
  assert.match(calc.scope[1], /Analysis aid/); assert.match(calc.scope[0], /hỗ trợ phân tích/)
})

test('2D figure: finite shapes with the key dimensions', () => {
  for (const vi of [true, false]) for (const change of [{}, { model: 'POWER' }, { w: 0, M: 50 }, { L: 12000, 'beam.d': 600 }]) {
    const q = form(change); const f = calc.figure(toInput(calc, q), compute(calc, q), vi); const text = JSON.stringify(f.shapes)
    assert.ok(f.shapes.length > 20 && !/NaN|null|undefined|Infinity/.test(text), JSON.stringify(change))
    const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2]); if (!vi) for (const t of texts) assert.ok(!VIETNAMESE.test(t), t)
    assert.ok(texts.includes(`L = ${change.L ?? 8000}`) && texts.includes(`d = ${change['beam.d'] ?? 457}`))
    if (!change.w && change.w !== 0) assert.ok(texts.some(t => /^K_\{s\}L\/EI = /.test(t)) && texts.some(t => /^M_\{n\} = /.test(t)))
  }
  // ASD with the power model: the moment diagram uses the moments of the checks (analysis at 1.6 times the loads / 1.6).
  const qa = form({ model: 'POWER', M: 0 }, 'ASD'); const fa = calc.figure(toInput(calc, qa), compute(calc, qa), false).shapes.filter(s => s[0] === 'text').map(s => s[2])
  assert.ok(fa.includes('M_{w} = 121.1 kN·m') && fa.includes('M_{mid} = 118.9 kN·m'), fa.join(' | '))
  // Without a result and with empty input the figure still draws.
  const empty = calc.figure({ cases: [] }, null, false); assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(empty.shapes)))
  // True proportions: the beam is drawn L by d at one scale.
  const f = calc.figure(toInput(calc, form()), run(), false); const rects = f.shapes.filter(s => s[0] === 'rect'); const beam = rects.find(s => Math.abs(s[1].width - 330) < 0.2)
  near(beam[1].height / beam[1].width, 457 / 8000, 5e-3)
})

test('3D model: draws from the input in every view, also with empty hidden fields', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  for (const vi of [true, false]) for (const change of [{}, { model: 'POWER' }, { 'pm.Rki': null, 'pm.Mu': null, 'pm.n': null }, { model: 'POWER', 'conn.Ks': null, 'conn.Mn': null }, { 'beam.tf': null, 'beam.tw': null, L: null, 'conn.thetaU': null }]) {
    const [model] = model3d(toInput(calc, form(change)), vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length > 0 && model.scene.legend.length > 0)
    assert.ok(!/NaN|undefined|Infinity/.test(model.scene.legend.join()), model.scene.legend.join()); if (!vi) assert.ok(!VIETNAMESE.test(model.title + model.scene.legend.join()))
    for (const view of VIEWS) { const f = draw(model.scene, { ...model.view, ...view }); assert.ok(f.shapes.length > 20 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), JSON.stringify(view)) }
  }
  assert.ok(!/NaN|undefined/.test(JSON.stringify(model3d({}, false)[0].scene.legend)))
  // The model follows the span and the depth.
  const size = change => model3d(toInput(calc, form(change)), false)[0].scene
  assert.equal(Math.round(extent(size({ L: 10000 }), 0) - extent(size({}), 0)), 2000); assert.equal(Math.round(extent(size({ 'beam.bf': 250 }), 1) - extent(size({}), 1)), 60)
  assert.match(size({}).legend[0], /457 × 190 × 14\.5 × 9, L = 8000/)
})

test('report in Vietnamese and English', () => {
  for (const method of ['LRFD', 'ASD']) for (const model of ['LINEAR', 'POWER']) for (const locale of ['vi', 'en']) {
    const f = form({ model }, method); const report = buildModuleReport({ calculator: calc, form: f, locale }); const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${method} ${model} ${locale}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
    assert.ok(!text.includes('—') || !/[a-zà-ỹ] — [a-zà-ỹ]/i.test(text))
  }
  const en = JSON.stringify(buildModuleReport({ calculator: calc, form: defaults(calc), locale: 'en' }))
  assert.match(en, /Analysis aid/); assert.match(en, /K_\{s\}L\/EI/); assert.match(en, /B3\.6b/); assert.match(en, /Not checked/); assert.match(en, /largest span moment/); assert.match(en, /Design Guide 8, Table 6/)
  // Power model: the paper is named in full in the report and every power-model line cites it, so that the reference list can pick it up.
  const pow = JSON.stringify(buildModuleReport({ calculator: calc, form: form({ model: 'POWER' }, 'ASD'), locale: 'en' }))
  assert.match(pow, /Design Aid of Semi-rigid Connections for Frame Analysis, AISC Engineering Journal, 3rd quarter 1993/); assert.match(pow, /Kishi et al\. \(1993\) Eq\. 16/); assert.match(pow, /compared with the text of the article/); assert.ok(!/to be compared with the original/.test(pow))
  assert.match(pow, /C2\.1\(4\)/)
})
