/**
 * Haunched portal-frame knee joint: hand calculations of every limit state of the default case and of the main
 * branches, LRFD and ASD, geometry errors, drawings and report. Forces in kN, lengths in mm, stresses in MPa.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { boltForces, haunchedKnee, layout, model3d, reach } from '../modules/haunch-knee.mjs'
import { GROUP_TEXT, buildModuleReport, groupsOf } from '../../frontend/vue/src/connections/module-report.js'

const C = haunchedKnee
const form = (change = {}, method = 'LRFD', load = null) => { const f = defaults(C); f.method = method; for (const [k, v] of Object.entries(change)) write(f, k, v); if (load) Object.assign(f.cases[0], load); return f }
const run = (change, method, load) => compute(C, form(change, method, load))
const of = (r, id) => r.checks.find(k => k.id === id)
const rule = (r, id) => r.detail.find(k => k.id === id)
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`)
/** Demand and capacity of a check in kN, and the ratio they give. */
const is = (r, id, demand, capacity) => { const k = of(r, id); assert.ok(k, `${id} missing`); near(k.demand / 1e3, demand); near(k.capacity / 1e3, capacity); near(k.ratio, demand / capacity); assert.equal(k.status, demand <= capacity ? 'PASS' : 'FAIL') }

// ---- Default case ----
// Rafter 500 × 220 × 14 × 9, k = 22, slope θ = 6°; haunch d_h = 400 at the end plate, L_h = 1500 along the soffit, flange
// 220 × 14, web 9; rafter bottom flange continuous to the end plate. Column 500 × 250 × 20 × 12, k = 30, A_g = 15500,
// top 120 above the rafter flange. End plate 250 × 25, g = 120, 90 above the rafter and 20 below the haunch flange.
// One row outside the top flange (p_fo = 45), three inside (p_fi = 45, p = 90), two at the haunch flange (p_fc = 50,
// p_l = 90): 12 M24 grade 10.9. Flange fillets 10, web fillets 6, F_EXX = 482. F_y = 345, F_u = 450 throughout.
// M = 350 kN·m (top flange in tension), V = 90 kN, N = −30 kN (compression), column P = 100 kN.
//
// Geometry along the vertical end plate, z down from the outside of the top flange:
//   cos 6° = 0.994522: rafter depth d_r = 500/0.994522 = 502.754; top flange t = 14/0.994522 = 14.077
//   D = 502.754 + 400 = 902.754
//   tan β = (1500·sin 6° + 400)/(1500·cos 6°) = 556.793/1491.783 = 0.373240, β = 20.4676°; α = β − θ = 14.4676°
//   haunch flange along the plate: 14/cos β = 14/0.936872 = 14.943
//   centre of the compression flange z_c = 902.754 − 14.943/2 = 895.282; of the tension flange z_t = 7.039
//   h_0 = 895.282 − 7.039 = 888.244
//   rows z = −45; 14.077 + 45 = 59.077; 149.077; 239.077; 902.754 − 14.943 − 50 − 90 = 747.811; 837.811
//   lever arms h = z_c − z = 940.282; 836.205; 746.205; 656.205; 147.472; 57.472
//   Σh = 3383.842; Σh² = 884131 + 699239 + 556823 + 430605 + 21748 + 3303 = 2595849 mm²
const RAD = Math.PI / 180
const dr = 500 / Math.cos(6 * RAD); const tft = 14 / Math.cos(6 * RAD); const D = dr + 400
const beta = Math.atan((1500 * Math.sin(6 * RAD) + 400) / (1500 * Math.cos(6 * RAD))); const alpha = beta - 6 * RAD
const thv = 14 / Math.cos(beta); const zc = D - thv / 2; const h0 = zc - tft / 2
const Z = [-45, tft + 45, tft + 135, tft + 225, D - thv - 140, D - thv - 50]
const H = Z.map(z => zc - z); const S1 = H.reduce((a, b) => a + b, 0); const S2 = H.reduce((a, b) => a + b * b, 0)
// Bolt M24 10.9, threads in the shear plane: A_b = π·24²/4 = 452.389; F_nt = 750, F_nv = 450; hole 27.
const Ab = Math.PI * 144; const rnt = 750 * Ab / 1e3 // 339.292 kN
// Elastic distribution about the centreline of the compression flange (N is compression: not used to relieve the bolts).
//   T_i = M·h_i/(2Σh²): T_1 = 350e6·940.282/(2·2595849) = 63.389 kN; T_2 = 56.373 kN
//   ΣT = M·Σh/Σh² = 350e6·3383.842/2595849 = 456.246 kN; C = ΣT + 30 = 486.246 kN; P_f = M/h_0 = 350e6/888.244 = 394.036 kN
const M = 350e3; const T1 = M * H[0] / (2 * S2); const T2 = M * H[1] / (2 * S2); const sumT = M * S1 / S2; const Cc = sumT + 30; const Pf = M / h0
/** Transverse force at the haunch end from the rafter flange force there: [M/(500 − 14) + N/2]·tan α. */
const Rend = (m, n) => (m / 486 + n / 2) * Math.tan(alpha)
const weld = (w, L, k = 1) => 0.6 * 482 * Math.SQRT1_2 * w * L * k / 1e3
/** Tee stub with prying, AISC Manual Part 9: available tension of one bolt. c = 4/φ = 4/0.9 (LRFD) or 4Ω = 4·1.67 (ASD). */
const tee = ({ B, b, a, p, t, c }) => { const b1 = b - 12; const a1 = Math.min(a, 1.25 * b) + 12; const rho = b1 / a1; const delta = 1 - 27 / p; const tc = Math.sqrt(c * B * 1e3 * b1 / (p * 450)); const al = ((tc / t) ** 2 - 1) / (delta * (1 + rho)); return al < 0 ? B : B * Math.min(1, (t / tc) ** 2 * (1 + delta * Math.min(1, al))) }

test('defaults: computed and passing in LRFD and ASD with a realistic utilisation', () => {
  for (const method of ['LRFD', 'ASD']) {
    const r = run({}, method)
    assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS', JSON.stringify([...r.checks, ...r.detail].filter(k => k.status !== 'PASS').map(k => k.id)))
    assert.ok(r.governing.ratio >= 0.4 && r.governing.ratio <= 0.95, `${method} ${r.governing.ratio}`)
    assert.ok(groupsOf(r).every(g => GROUP_TEXT[g]))
  }
  // LRFD: web welds at the second row, 167.67/248.46 = 0.675. ASD: column web yielding at the tension flange, 394.04/439.05 = 0.897.
  assert.equal(run({}, 'LRFD').governing.id, 'webWeldTension'); near(run({}, 'LRFD').governing.ratio, 0.6748)
  assert.equal(run({}, 'ASD').governing.id, 'colYieldT'); near(run({}, 'ASD').governing.ratio, 0.8975)
})

test('geometry along the end plate and bolt forces of the default case', () => {
  const i = toInput(C, form()); const L = layout(i)
  near(L.dr, 502.754); near(L.tft, 14.077); near(L.D, 902.754); near(L.beta / RAD, 20.4676); near(L.alpha / RAD, 14.4676); near(L.thv, 14.943); near(L.h0, 888.244); near(L.dp, 90 + 902.754 + 20)
  assert.deepEqual(L.rows.map(r => r.kind), ['out', 'up', 'up', 'up', 'low', 'low'])
  L.rows.forEach((r, k) => near(r.z, Z[k])); near(Z[1], 59.077); near(Z[4], 747.811); near(Z[5], 837.811)
  near(S1, 3383.842); near(S2, 2595849, 1e-5)
  const f = boltForces(i, L, i.cases[0])
  assert.equal(f.up, true); near(f.Mc, 350e6); near(f.Tmax / 1e3, 63.389); near(f.sumT / 1e3, 456.246); near(f.C / 1e3, 486.246); near(f.Pf / 1e3, 394.036)
  f.rows.forEach((r, k) => { near(r.h, H[k]); near(r.T, M * 1e3 * H[k] / (2 * S2)) })
  // Statics: the row forces give back the moment about the centreline of the compression flange.
  near(f.rows.reduce((s, r) => s + 2 * r.T * r.h, 0), 350e6, 1e-9)
  // Tributary lengths: the first inside row reaches 45 up to the flange and 45 down to half the pitch; the outside row has the plate edge above.
  assert.deepEqual(reach(L.rows, 1, L.bounds).map(v => Math.round(v * 1e3) / 1e3), [45, 45]); assert.deepEqual(reach(L.rows, 0, L.bounds), [45, 45])
  // On the column flange only the column top ends a length: 120 − 45 = 75 above, half of 104.077 below.
  const col = reach(L.rows, 0, [-120]); near(col[0], 75); near(col[1], 52.039)
})

test('default case: every limit state by hand, LRFD', () => {
  const r = run({}, 'LRFD')
  assert.deepEqual(r.checks.map(k => k.id), ['boltTension', 'boltShear', 'pryPlate', 'pryColumn', 'plateShear', 'plateRupture', 'flangeYield', 'flangeCompression', 'flangeWeld', 'flangeWeldC', 'webYield', 'webWeldTension', 'webWeldShear', 'webShearYield', 'webShearRupture', 'turnYield', 'turnCripple', 'colYieldT', 'colYieldC', 'colCripple', 'panelZone'])
  // Bolt tension with shear, J3.7: V_b = 90/12 = 7.5 kN, f_rv = 7500/452.389 = 16.58 MPa
  //   F'_nt = 1.3·750 − 750/(0.75·450)·16.58 = 938.2 > 750, so F'_nt = 750; φr_n = 0.75·339.292 = 254.469 kN
  //   T_1 = 63.389 kN; ratio = 0.249
  const B = 0.75 * rnt; near(B, 254.469); is(r, 'boltTension', T1, B); near(T1, 63.389)
  // All bolts in shear, J3.6 and J3.10: r_nv = 450·452.389 = 203.575 kN. Bearing never governs:
  //   plate, end bolt l_c = 45 − 13.5 = 31.5: 1.2·31.5·25·450 = 425.25 kN; inner l_c = 90 − 27 = 63: 2.4·24·25·450 = 648 kN
  //   column flange, end bolt l_c = 75 − 13.5 = 61.5 and inner: 2.4·24·20·450 = 518.4 kN
  //   φR_n = 0.75·12·203.575 = 1832.18 kN; ratio = 90/1832.18 = 0.049
  is(r, 'boltShear', 90, 0.75 * 12 * 450 * Ab / 1e3); near(of(r, 'boltShear').capacity / 1e3, 1832.18)
  // End plate as a tee stub with prying (Manual Part 9), outside row: b = p_fo = 45, a = 90 − 45 = 45
  //   p = min(60; 45) + min(65; 45) = 90; b' = 45 − 12 = 33; a' = min(45; 56.25) + 12 = 57; ρ = 0.5789; δ = 1 − 27/90 = 0.70
  //   t_c = √((4/0.9)·254469·33/(90·450)) = 30.357; α' = [(30.357/25)² − 1]/(0.70·1.5789) = 0.4293
  //   T_avail = 254.469·(25/30.357)²·(1 + 0.70·0.4293) = 224.445 kN; ratio = 63.389/224.445 = 0.282
  //   (second row: b = (120 − 9)/2 = 55.5, p = 90, T_avail = 209.87 kN, 56.373/209.87 = 0.269: does not govern)
  const tp = tee({ B, b: 45, a: 45, p: 90, t: 25, c: 4 / 0.9 }); near(tp, 224.445); is(r, 'pryPlate', T1, tp)
  near(tee({ B, b: 55.5, a: 65, p: 90, t: 25, c: 4 / 0.9 }), 209.871); assert.ok(T2 / 209.871 < T1 / tp)
  // Column flange as a tee stub: b = (120 − 12)/2 = 54, a = min(65; 65) = 65, p = min(75; 54) + min(52.04; 54) = 106.04
  //   b' = 42; a' = min(65; 67.5) + 12 = 77; ρ = 0.5455; δ = 1 − 27/106.04 = 0.7454
  //   t_c = √((4/0.9)·254469·42/(106.04·450)) = 31.551; α' = [(31.551/20)² − 1]/(0.7454·1.5455) = 1.292 > 1
  //   T_avail = 254.469·(20/31.551)²·(1 + 0.7454) = 178.467 kN; ratio = 0.355
  const tcol = tee({ B, b: 54, a: 65, p: 54 + (Z[1] + 45) / 2, t: 20, c: 4 / 0.9 }); near(tcol, 178.467); is(r, 'pryColumn', T1, tcol)
  // Plate projection under the outside row, 2T_1 = 126.779 kN, on the effective width of DG39 3.7.2(5): b_e = min(250; 220 + 25) = 245
  //   yielding 0.6·345·245·25 = 1267.875 kN (φ = 1.00); rupture A_nv = (245 − 2·29)·25 = 4675: 0.75·0.6·450·4675 = 946.688 kN
  is(r, 'plateShear', 2 * T1, 1267.875); is(r, 'plateRupture', 2 * T1, 946.688)
  // Tension flange (rafter): F = P_f/cos θ = 394.036/0.994522 = 396.206 kN; φR_n = 0.9·345·220·14 = 956.34 kN; ratio = 0.414
  const Ft = Pf / Math.cos(6 * RAD); near(Ft, 396.206); is(r, 'flangeYield', Ft, 956.34)
  // Compression flange (haunch): F = C/cos β = 486.246/0.936872 = 519.011 kN; φP_n = 956.34 kN (J4.4); ratio = 0.543
  const Fc = Cc / Math.cos(beta); near(Fc, 519.011); is(r, 'flangeCompression', Fc, 956.34)
  // Flange fillets, DG39 Eq. 3-38a: R_u = max(396.206; 0.60·345·220·14 = 637.56) = 637.56 kN
  //   l_w = 2·220 − 9 − 2·6 = 419; φR_n = 0.75·0.6·482·0.7071·10·419·1.5 = 963.94 kN; ratio = 0.661
  //   compression flange weld for its force without bearing: 519.011/963.94 = 0.538
  const fw = 0.75 * weld(10, 419, 1.5); near(fw, 963.94); is(r, 'flangeWeld', 637.56, fw); is(r, 'flangeWeldC', Fc, fw)
  // Web at a tension row. Second row governs (same 90 mm length as the others, largest T): T_w = 2·56.373 = 112.746 kN
  //   l_wt = min(45; 150) + min(45; 150) = 90; φR_n = 0.9·345·9·90 = 251.505 kN; ratio = 0.448
  //   welds, DG39 Eq. 3-41a: max(112.746; 0.60·345·9·90 = 167.67) = 167.67 kN
  //   φR_n = 0.75·0.6·482·0.7071·6·(2·90)·1.5 = 248.462 kN; ratio = 0.675
  is(r, 'webYield', 2 * T2, 251.505); is(r, 'webWeldTension', 167.67, 0.75 * weld(6, 180, 1.5)); near(0.75 * weld(6, 180, 1.5), 248.462)
  // Web welds in shear, DG39 3.7.2(10): from mid-depth 451.377 (the last tension row + 150 = 389.08 is above it) to the
  //   inside of the haunch flange 887.811, less the rafter bottom flange 14.077: l_wv = 436.434 − 14.077 = 422.357
  //   welds 0.75·0.6·482·0.7071·6·2·422.357 = 777.33 kN; web yielding 0.6·345·9·422.357 = 786.85 kN; rupture 0.75·0.6·450·9·422.357 = 769.74 kN
  const lwv = D - thv - D / 2 - tft; near(lwv, 422.357)
  is(r, 'webWeldShear', 90, 0.75 * weld(6, 2 * lwv)); is(r, 'webShearYield', 90, 0.6 * 345 * 9 * lwv / 1e3); is(r, 'webShearRupture', 90, 0.75 * 0.6 * 450 * 9 * lwv / 1e3)
  near(of(r, 'webWeldShear').capacity / 1e3, 777.33)
  // Haunch end: the haunch flange turns through α. Its force is the larger of
  //   the column-face value 519.011 kN and that from the rafter alone, depth 500 − 14 = 486: F_r = 350e3/486 + 30/2 = 735.165 kN,
  //   F_r/cos α = 735.165/0.968288 = 759.242 kN, which governs: R = 759.242·sin 14.4676° = 189.683 kN on l_b = 14/sin α = 56.038
  //   web local yielding, Eq. J10-2: 345·9·(5·22 + 56.038) = 515.547 kN (φ = 1.00); ratio = 0.368
  //   web crippling, Eq. J10-4: 0.80·9²·[1 + 3·(56.038/500)·(9/14)^1.5]·√(200000·345·14/9) = 787.68 kN; φR_n = 590.76 kN
  const Rt = Rend(M, 30); const lbh = 14 / Math.sin(alpha); near(Rt, 189.683); assert.ok(Rt > Fc * Math.sin(alpha)); near(lbh, 56.038)
  is(r, 'turnYield', Rt, 345 * 9 * (110 + lbh) / 1e3)
  is(r, 'turnCripple', Rt, 0.75 * 0.8 * 81 * (1 + 3 * lbh / 500 * (9 / 14) ** 1.5) * Math.sqrt(2e5 * 345 * 14 / 9) / 1e3); near(of(r, 'turnCripple').capacity / 1e3, 590.76)
  // Column web at the tension flange: l_b = 14.077 + 2·10 + 25 + min(25; 90 − 10) = 84.077; the force is 120 + 7.04 = 127 mm
  //   from the column top, less than d_c = 500, so Eq. J10-3: 345·12·(2.5·30 + 84.077) = 658.579 kN; ratio = 394.036/658.579 = 0.598
  is(r, 'colYieldT', Pf, 345 * 12 * (75 + tft + 70) / 1e3); near(of(r, 'colYieldT').capacity / 1e3, 658.579)
  // At the compression flange: l_b = 14.943 + 20 + 25 + min(25; 20 − 10) = 69.943, 1015 mm from the top: Eq. J10-2
  //   345·12·(5·30 + 69.943) = 910.566 kN; ratio = 486.246/910.566 = 0.534
  //   crippling, Eq. J10-4: 0.80·12²·[1 + 3·(69.943/500)·(12/20)^1.5]·√(200000·345·20/12) = 1476.33 kN; φR_n = 1107.25 kN
  const lbc = thv + 55; is(r, 'colYieldC', Cc, 345 * 12 * (150 + lbc) / 1e3); near(of(r, 'colYieldC').capacity / 1e3, 910.566)
  is(r, 'colCripple', Cc, 0.75 * 0.8 * 144 * (1 + 3 * lbc / 500 * 0.6 ** 1.5) * Math.sqrt(2e5 * 345 * 20 / 12) / 1e3); near(of(r, 'colCripple').capacity / 1e3, 1107.25)
  // Panel zone, J10.6(a): R_u = max(ΣT; C) = 486.246 kN; P_r/P_c = 100/(345·15.5) = 0.019 ≤ 0.4
  //   φR_n = 0.9·0.60·345·500·12 = 1117.8 kN; ratio = 0.435. h/t_w = 440/12 = 36.7 < 1.10√(5E/F_y) = 59.2: no buckling check.
  is(r, 'panelZone', Cc, 1117.8); assert.equal(of(r, 'panelBuckling'), undefined)
  // Compression flange slenderness, Table B4.1a: b/(2t) = 220/28 = 7.857; h = 902.754 − 14.077 − 14.943 = 873.73
  //   k_c = 4/√(873.73/9) = 0.406; limit 0.64·√(0.406·200000/345) = 9.818
  near(rule(r, 'flangeSlender').value, 7.857); near(rule(r, 'flangeSlender').limit, 0.64 * Math.sqrt(4 / Math.sqrt((D - tft - thv) / 9) * 2e5 / 345)); near(rule(r, 'flangeSlender').limit, 9.818)
  // Detailing: least fillets 6 (thinner part 14) and 5 (web 9), Table J2.4; pitch and gage ≥ 2⅔·24 = 64; edges ≥ 30 (Table J3.4M).
  assert.deepEqual(['flangeWeld-min', 'webWeld-min', 'pitch', 'gauge', 'edge-ps', 'edge-pe', 'edge-cs'].map(id => rule(r, id).limit), [6, 5, 64, 64, 30, 30, 30])
  assert.equal(rule(r, 'edge-pe').value, 45); assert.equal(rule(r, 'gaugeFlange').limit, 220); assert.equal(rule(r, 'plateWidth').limit, 220); assert.equal(rule(r, 'axial').value, 0)
  assert.ok(r.detail.every(d => d.status === 'PASS'))
})

test('default case: every limit state by hand, ASD', () => {
  const r = run({}, 'ASD')
  // The same forces are now allowable-level. Bolt: F'_nt = 1.3·750 − 2·750/450·16.58 = 919.7 > 750; r_n/Ω = 339.292/2 = 169.646 kN
  const B = rnt / 2; is(r, 'boltTension', T1, 169.646); is(r, 'boltShear', 90, 12 * 450 * Ab / 2e3)
  // Prying with 4Ω = 4·1.67: plate t_c = √(6.68·169646·33/(90·450)) = 30.387, α' = 0.4319
  //   T_avail = 169.646·(25/30.387)²·(1 + 0.70·0.4319) = 149.546 kN; ratio = 0.424
  //   column t_c = √(6.68·169646·42/(106.04·450)) = 31.583, α' = 1.297 > 1: T_avail = 169.646·(20/31.583)²·1.7454 = 118.741 kN; ratio = 0.534
  const tp = tee({ B, b: 45, a: 45, p: 90, t: 25, c: 4 * 1.67 }); near(tp, 149.546); is(r, 'pryPlate', T1, tp)
  const tcol = tee({ B, b: 54, a: 65, p: 54 + (Z[1] + 45) / 2, t: 20, c: 4 * 1.67 }); near(tcol, 118.741); is(r, 'pryColumn', T1, tcol)
  // Projection, b_e = 245: 1267.875/1.50 = 845.25 kN; 0.6·450·4675/2.00 = 631.125 kN
  is(r, 'plateShear', 2 * T1, 845.25); is(r, 'plateRupture', 2 * T1, 631.125)
  // Flanges: 1062.6/1.67 = 636.287 kN: tension 396.206/636.287 = 0.623, compression 519.011/636.287 = 0.816
  const Ft = Pf / Math.cos(6 * RAD); const Fc = Cc / Math.cos(beta)
  is(r, 'flangeYield', Ft, 1062.6 / 1.67); is(r, 'flangeCompression', Fc, 1062.6 / 1.67); near(of(r, 'flangeCompression').ratio, 0.8157)
  // Flange welds, DG39 Eq. 3-38b: max(396.206; 0.40·345·3080 = 425.04) = 425.04 kN; R_n/Ω = 1285.253/2 = 642.626 kN; ratio = 0.661
  is(r, 'flangeWeld', 425.04, weld(10, 419, 1.5) / 2); is(r, 'flangeWeldC', Fc, weld(10, 419, 1.5) / 2); near(weld(10, 419, 1.5) / 2, 642.626)
  // Web: 279.45/1.67 = 167.335 kN; welds max(112.746; 0.40·345·810 = 111.78) = 112.746 kN against 331.282/2 = 165.641 kN
  is(r, 'webYield', 2 * T2, 279.45 / 1.67); is(r, 'webWeldTension', 2 * T2, weld(6, 180, 1.5) / 2)
  const lwv = D - thv - D / 2 - tft
  is(r, 'webWeldShear', 90, weld(6, 2 * lwv) / 2); is(r, 'webShearYield', 90, 0.6 * 345 * 9 * lwv / 1.5e3); is(r, 'webShearRupture', 90, 0.6 * 450 * 9 * lwv / 2e3)
  // Haunch end, R = 189.683 kN: 515.547/1.50 = 343.698 kN (0.552); 787.684/2.00 = 393.842 kN (0.482)
  const Rt = Rend(M, 30); is(r, 'turnYield', Rt, 343.698); is(r, 'turnCripple', Rt, 393.842)
  // Column: 658.579/1.50 = 439.053 kN (ratio 0.897, governs); 910.566/1.50 = 607.044 kN; 1476.33/2.00 = 738.166 kN
  is(r, 'colYieldT', Pf, 439.053); is(r, 'colYieldC', Cc, 607.044); is(r, 'colCripple', Cc, 738.166)
  // Panel zone: P_r/P_c = 100/(0.60·345·15.5) = 0.031; R_n/Ω = 1242/1.67 = 743.713 kN; ratio = 0.654
  is(r, 'panelZone', Cc, 1242 / 1.67)
  assert.equal(r.checks.length, 21)
})

test('plastic distribution: only the rows next to the tension flange, equal forces (DG39 Eq. 3-20)', () => {
  // One outside and one inside row: Σh = 940.282 + 836.205 = 1776.488; T = 350e6/(2·1776.488) = 98.509 kN per bolt
  //   ΣT = 4·98.509 = 394.036 kN; C = 424.036 kN. The other rows carry shear only.
  const i = toInput(C, form({ 'model.dist': 'PLASTIC' })); const f = boltForces(i, layout(i), i.cases[0])
  const T = M / (2 * (H[0] + H[1])); near(T, 98.509); near(f.Tmax / 1e3, T); assert.deepEqual(f.rows.map(r => Math.round(r.T / 1e3)), [99, 99, 0, 0, 0, 0]); near(f.C / 1e3, 4 * T + 30)
  const r = run({ 'model.dist': 'PLASTIC' }); const B = 0.75 * rnt
  is(r, 'boltTension', T, B)
  // Plate: outside row 98.509/224.445 = 0.439; first inside row 98.509/209.871 = 0.469 governs. Column: 98.509/161.1.
  is(r, 'pryPlate', T, tee({ B, b: 55.5, a: 65, p: 90, t: 25, c: 4 / 0.9 })); near(of(r, 'pryPlate').ratio, 0.4694)
  // Column flange, first inside row: p = min(52.04; 54) + min(45; 54) = 97.04 (half the distances to the rows above and below)
  is(r, 'pryColumn', T, tee({ B, b: 54, a: 65, p: (Z[1] + 45) / 2 + 45, t: 20, c: 4 / 0.9 }))
  is(r, 'webYield', 2 * T, 251.505); is(r, 'webWeldTension', 2 * T, 0.75 * weld(6, 180, 1.5)); is(r, 'plateShear', 2 * T, 1267.875)
  is(r, 'flangeCompression', (4 * T + 30) / Math.cos(beta), 956.34); is(r, 'panelZone', 4 * T + 30, 1117.8)
  assert.match(r.notes.map(n => n[1]).join(' '), /only the rows next to the tension flange carry tension/); assert.match(run({}).notes.map(n => n[1]).join(' '), /elastic distribution/)
  // Without the outside row the two upper inside rows work: Σh = 836.205 + 746.205 = 1582.411; T = 110.591 kN; V_b = 90/10 = 9 kN.
  const q = run({ 'plate.out': '0', 'model.dist': 'PLASTIC' }); const Tq = M / (2 * (H[1] + H[2])); near(Tq, 110.591)
  is(q, 'boltTension', Tq, B); is(q, 'pryPlate', Tq, 209.871); is(q, 'webYield', 2 * Tq, 251.505); assert.equal(of(q, 'plateShear'), undefined); assert.equal(of(q, 'plateRupture'), undefined)
  // A single upper row and no outside row: one row only, since the next is at the haunch flange.
  const one = toInput(C, form({ 'plate.out': '0', 'plate.n': 1, 'model.dist': 'PLASTIC' })); assert.equal(boltForces(one, layout(one), one.cases[0]).used.length, 1)
})

test('reversed moment: the haunch flange in tension, rotation about the top flange', () => {
  // M = −200 kN·m: lever arms from z_t = 7.039: 837.811 − 7.039 = 830.772; 740.772; 232.039; 142.039; 52.039 (the outside row is beyond the centre)
  //   Σh = 1997.660; Σh² = 1315651; T_max = 200e6·830.772/(2·1315651) = 63.145 kN; ΣT = 303.676 kN; C = 333.676 kN; P_f = 200e6/888.244 = 225.163 kN
  const Hn = Z.slice(1).map(z => z - tft / 2); const s1 = Hn.reduce((a, b) => a + b, 0); const s2 = Hn.reduce((a, b) => a + b * b, 0)
  near(s2, 1315651, 1e-5); const T = 200e3 * Hn[4] / (2 * s2); const Cn = 200e3 * s1 / s2 + 30; const P = 200e3 / h0; near(T, 63.145); near(Cn, 333.676); near(P, 225.163)
  const r = run({}, 'LRFD', { M: -200 }); const B = 0.75 * rnt
  is(r, 'boltTension', T, B)
  // Plate at the lowest row: b = 55.5, p = min(45; 55.5) + min(50; 55.5) = 95 (half pitch above, haunch flange below): T_avail = 212.497 kN
  is(r, 'pryPlate', T, tee({ B, b: 55.5, a: 65, p: 95, t: 25, c: 4 / 0.9 })); near(of(r, 'pryPlate').capacity / 1e3, 212.497)
  assert.equal(of(r, 'plateShear'), undefined)
  assert.match(of(r, 'flangeYield').label[1], /^Haunch/); assert.match(of(r, 'flangeCompression').label[1], /^Rafter/)
  is(r, 'flangeYield', P / Math.cos(beta), 956.34); is(r, 'flangeCompression', Cn / Math.cos(6 * RAD), 956.34)
  // Web at the lowest row: l_wt = 45 + 50 = 95; φR_n = 0.9·345·9·95 = 265.478 kN
  is(r, 'webYield', 2 * T, 265.478)
  // Haunch end: the tension flange pulls on the rafter flange. Column face: 225.163/cos β = 240.335 kN; rafter: 200e3/486 = 411.523 kN,
  //   /cos α = 425.0 kN governs (axial compression is not deducted): R = 411.523·tan α = 106.179 kN
  //   flange local bending, Eq. J10-1: 0.9·6.25·345·14² = 380.363 kN; web crippling does not apply in tension.
  const Rt = Rend(200e3, 0); near(Rt, 106.179); is(r, 'turnFlange', Rt, 380.363); is(r, 'turnYield', Rt, 345 * 9 * (110 + 14 / Math.sin(alpha)) / 1e3); assert.equal(of(r, 'turnCripple'), undefined)
  // Column: tension now at the haunch flange (Eq. J10-2, 910.566 kN) and compression 127 mm from the column top:
  //   yielding Eq. J10-3 658.579 kN; crippling within d_c/2 of the end with l_b/d = 0.168 ≤ 0.2, Eq. J10-5a:
  //   0.40·12²·[1 + 3·(84.077/500)·0.6^1.5]·√(200000·345·20/12) = 762.51 kN; φR_n = 571.88 kN; ratio = 0.583
  is(r, 'colYieldT', P, 910.566); is(r, 'colYieldC', Cn, 658.579)
  is(r, 'colCripple', Cn, 0.75 * 0.4 * 144 * (1 + 3 * (tft + 70) / 500 * 0.6 ** 1.5) * Math.sqrt(2e5 * 345 * 20 / 12) / 1e3); near(of(r, 'colCripple').capacity / 1e3, 571.88)
  is(r, 'panelZone', Cn, 1117.8)
  // Shear welds on the upper half: from mid-depth 451.377 up to the inside of the top flange 14.077: 437.3 mm, no middle flange crossed.
  is(r, 'webWeldShear', 90, 0.75 * weld(6, 2 * (D / 2 - tft)))
})

test('axial force: tension adds T·a to the moment, compression adds to the flange force only', () => {
  // N = +100 kN on the rafter axis, a = z_c − d_r/2 = 895.282 − 251.377 = 643.905: M_c = 350 + 100·0.643905 = 414.39 kN·m
  //   T_1 = 414.39e6·940.282/(2·2595849) = 75.051 kN; C = ΣT − 100 = 540.182 − 100 = 440.182 kN; P_f = 414.39e3/888.244 = 466.528 kN
  const a = zc - dr / 2; near(a, 643.905); const Mc = M + 100 * a; const r = run({}, 'LRFD', { N: 100 })
  is(r, 'boltTension', Mc * H[0] / (2 * S2), 0.75 * rnt); near(of(r, 'boltTension').demand / 1e3, 75.051)
  is(r, 'panelZone', Mc * S1 / S2, 1117.8); is(r, 'colYieldC', Mc * S1 / S2 - 100, 910.566); is(r, 'colYieldT', Mc / h0, 658.579)
  near(rule(r, 'axial').value, 100 * a / M); assert.equal(rule(r, 'axial').status, 'PASS')
  // Axis at mid-depth of the haunched section: a = 895.282 − 451.377 = 443.905
  const m = run({ 'model.axis': 'MID' }, 'LRFD', { N: 100 }); near(of(m, 'boltTension').demand / 1e3, (M + 100 * (zc - D / 2)) * H[0] / (2 * S2))
  // A tension whose moment exceeds half of M is outside the method (DG39 3.7.2(11)): 300·0.6439/350 = 0.552 > 0.5.
  const big = run({}, 'LRFD', { N: 300 }); assert.equal(rule(big, 'axial').status, 'FAIL'); assert.equal(big.verdict, 'FAIL')
  // Compression is not used to relieve the bolts: the same bolt force for N = −30 and N = −300, a larger flange force.
  const c = run({}, 'LRFD', { N: -300 }); near(of(c, 'boltTension').demand / 1e3, T1); near(of(c, 'colYieldC').demand / 1e3, sumT + 300)
  // Shear only: no tension rows are loaded; shear checks remain.
  const v = run({}, 'LRFD', { M: 0, N: 0 }); assert.equal(v.status, 'COMPUTED'); assert.equal(of(v, 'boltTension').ratio, 0); near(of(v, 'boltShear').ratio, 90 / 1832.18)
})

test('column: stiffeners, doubler, axial force and slender web', () => {
  // M = 600 kN·m: P_f = 600e6/888.244 = 675.490 kN > 658.579 kN: the column web yields at the tension flange without stiffeners.
  const P = 600e3 / h0; const Cs = 600e3 * S1 / S2 + 30; near(P, 675.490); near(Cs, 812.135)
  const u = run({}, 'LRFD', { M: 600 }); assert.equal(of(u, 'colYieldT').status, 'FAIL')
  // With stiffeners 2 × 110 × 14, clip 25, J10.8: they take P − R_c = 675.490 − 658.579 = 16.911 kN in tension
  //   A_s = 2·(110 − 25)·14 = 2380; φR_n = 0.9·345·2380 = 738.99 kN
  const r = run({ 'column.stiff': true }, 'LRFD', { M: 600 })
  for (const id of ['colYieldT', 'colYieldC', 'colCripple']) assert.equal(of(r, id), undefined)
  is(r, 'stiffTension', P - 658.579, 738.99)
  // Compression flange: the least unstiffened strength is yielding, 910.566 kN > 812.135 kN: the stiffeners carry nothing
  is(r, 'stiffCompression', 0, 738.99)
  //   as a column (J10.8, J4.4): A = 2·110·14 + 25·12² = 6680; I = 14·(220 + 12)³/12 = 14568363; r = √(I/A) = 46.700
  //   KL/r = 0.75·(500 − 60)/46.700 = 7.07 ≤ 25: φP_n = 0.9·345·6680 = 2074.14 kN; ratio = 812.135/2074.14 = 0.392
  is(r, 'stiffCompressionBuckling', Cs, 2074.14)
  // J10.8: b_s + t_w/2 = 116 ≥ 220/3 = 73.3; t_s = 14 ≥ max(14/2; 110/16) = 7
  near(rule(r, 'stiffTensionWidth').value, 116); near(rule(r, 'stiffTensionWidth').limit, 220 / 3); near(rule(r, 'stiffCompressionThick').limit, 7)
  assert.equal(rule(run({ 'column.stiff': true, 'column.bs': 60, 'column.ts': 6, 'column.clip': 0 }), 'stiffTensionWidth').status, 'FAIL')
  assert.equal(rule(run({ 'column.stiff': true, 'column.ts': 6 }), 'stiffTensionThick').status, 'FAIL')
  // Slender stiffeners on a deep column, ASD: 2 × 40 × 6 on d_c = 900: A = 480 + 3600 = 4080; I = 6·92³/12 = 389344; r = 9.769
  //   KL/r = 0.75·840/9.769 = 64.49 > 25: F_e = π²·200000/64.49² = 474.59; F_cr = 0.658^(345/474.59)·345 = 254.50 MPa
  //   P_n/Ω = 254.50·4080/1.67 = 621.76 kN
  const s = run({ 'column.stiff': true, 'column.bs': 40, 'column.ts': 6, 'column.clip': 0, 'column.d': 900 }, 'ASD')
  is(s, 'stiffCompressionBuckling', Cc, 0.658 ** (345 / (Math.PI ** 2 * 2e5 / (0.75 * 840 / Math.sqrt(389344 / 4080)) ** 2)) * 345 * 4080 / 1.67e3); near(of(s, 'stiffCompressionBuckling').capacity / 1e3, 621.76)
  assert.match(of(s, 'stiffCompressionBuckling').clause, /E3/)
  // Panel zone with a 6 mm doubler and a large column force, ASD: P_r/P_c = 2200/(0.60·345·15.5) = 0.6857 > 0.4
  //   R_n = 0.60·345·500·(12 + 6)·(1.4 − 0.6857) = 1330.78 kN (Eq. J10-10); R_n/Ω = 796.87 kN
  const z = run({ 'column.td': 6 }, 'ASD', { Pc: 2200 }); is(z, 'panelZone', Cc, 0.6 * 345 * 500 * 18 * (1.4 - 2200 / (0.6 * 345 * 15.5)) / 1.67e3); near(of(z, 'panelZone').capacity / 1e3, 796.87)
  // Slender column web 700 × 6, M = 150: h/t_w = 640/6 = 106.7 > 1.37·√(5·200000/345) = 73.8: C_v = 1.51·5·200000/(106.7²·345) = 0.3847
  //   φV_n = 0.9·0.6·345·700·6·0.3847 = 301.0 kN (G2.1, no tension field); demand 150e6·Σh/Σh² + 30 = 225.534 kN; ratio = 0.749
  const b = run({ 'column.tw': 6, 'column.d': 700 }, 'LRFD', { M: 150 }); is(b, 'panelBuckling', 150e3 * S1 / S2 + 30, 0.9 * 0.6 * 345 * 700 * 6 * 1.51 * 5 * 2e5 / ((640 / 6) ** 2 * 345) / 1e3); near(of(b, 'panelBuckling').capacity / 1e3, 301.0)
  // Without the column area the panel zone cannot be rated: review, never silently skipped.
  const n = run({ 'column.A': 0 }); assert.equal(of(n, 'panelZone').status, 'REVIEW'); assert.equal(n.verdict, 'REVIEW'); assert.match(of(n, 'panelZone').reason[1], /column area/)
  assert.match(run({}).notes.map(k => k[1]).join(' '), /doubler plate .* or a diagonal stiffener/)
})

test('haunch end: stiffeners of the rafter web, and the unstiffened failure that asks for them', () => {
  // A short, deep haunch turns the flange sharply: L_h = 600, d_h = 600: tan β = (62.72 + 600)/596.71, β = 48.0°, α = 42.0°
  const steep = { 'haunch.L': 600, 'haunch.dh': 600 }
  const u = run(steep, 'LRFD', { M: 600 }); assert.equal(of(u, 'turnYield').status, 'FAIL'); assert.match(u.notes.map(k => k[1]).join(' '), /stiffeners of the rafter web are needed at the haunch end/)
  const r = run({ ...steep, 'haunch.stiff': true, 'haunch.ts': 12 }, 'LRFD', { M: 600 }); assert.equal(of(r, 'turnYield'), undefined); assert.equal(of(r, 'turnCripple'), undefined)
  const k = of(r, 'turnStiff'); const R = k.steps.find(s => s.label === 'R_{u}').value; const Rc = k.steps.find(s => s.label === 'R_{c}').value
  // F_r = 600e3/486 + 15 = 1249.57 kN; tan β = 662.717/596.713, β = 48.000°, α = 42.000°: R = 1249.57·tan α = 1125.1 kN
  const al = Math.atan((600 * Math.sin(6 * RAD) + 600) / (600 * Math.cos(6 * RAD))) - 6 * RAD; near(R / 1e3, (600e3 / 486 + 15) * Math.tan(al)); near(R / 1e3, 1125.116)
  // The stiffeners 2 × 100 × 12 take the excess over the least unstiffened strength, web yielding 345·9·(110 + 14/sin α = 20.92) = 406.5 kN: 718.6 kN
  //   φR_n = 0.9·345·2400 = 745.2 kN; ratio = 0.964 (with 10 mm plates 621 kN: fails)
  near(k.demand, R - Rc); near(k.demand / 1e3, 718.6); near(k.capacity / 1e3, 745.2); assert.equal(of(run({ ...steep, 'haunch.stiff': true }, 'LRFD', { M: 600 }), 'turnStiff').status, 'FAIL'); assert.equal(k.status, 'PASS')
  // As a column: A = 2·100·12 + 25·9² = 4425; r = √(12·209³/12/4425) = 45.42; KL/r = 0.75·456/45.42 = 7.53: φP_n = 0.9·345·4425 = 1373.96 kN
  near(of(r, 'turnStiffBuckling').capacity / 1e3, 1373.96); near(of(r, 'turnStiffBuckling').demand, R)
  near(rule(r, 'turnStiffWidth').value, 104.5); near(rule(r, 'turnStiffThick').limit, 7)
  // Default case with stiffeners: nothing to carry.
  is(run({ 'haunch.stiff': true }), 'turnStiff', 0, 621)
})

test('welds and web: complete penetration flange welds, one tapered web, shear length', () => {
  const g = run({ 'flangeW.type': 'CJP', 'flangeW.w': null }); assert.equal(g.status, 'COMPUTED'); assert.equal(of(g, 'flangeWeld'), undefined); assert.equal(of(g, 'flangeWeldC'), undefined); assert.equal(rule(g, 'flangeWeld-min'), undefined)
  assert.match(g.notes.map(k => k[1]).join(' '), /Complete penetration welds .*Table J2\.5/)
  // Without fillets the bearing length loses 2w and the plate projection is not reduced by w: l_b = 14.077 + 25 + 25 = 64.077: 345·12·(75 + 64.077) = 575.78 kN
  is(g, 'colYieldT', Pf, 345 * 12 * (75 + tft + 50) / 1e3); near(of(g, 'colYieldT').capacity / 1e3, 575.78)
  // One tapered web (no rafter bottom flange inside the haunch): the shear length keeps the 14.077 mm: 436.434 mm.
  const t = run({ 'haunch.mid': 'NO' }); is(t, 'webWeldShear', 90, 0.75 * weld(6, 2 * (D - thv - D / 2)))
  // Tension rows near mid-depth leave less. Rows in the half depth on the tension side count as tension rows: of 8 upper rows at 60
  //   the seventh, at 14.077 + 45 + 360 = 419.08, is the last above mid-depth 451.38: 419.08 + 150 = 569.08; to 887.811: 318.73 mm.
  const many = run({ 'haunch.mid': 'NO', 'plate.n': 8, 'plate.p': 60, 'plate.nl': 1, 'plate.pl': null }, 'LRFD', { M: 200 }); near(D - thv - (tft + 45 + 6 * 60 + 150), 318.73); is(many, 'webWeldShear', 90, 0.75 * weld(6, 2 * (D - thv - (tft + 45 + 6 * 60 + 150))))
  // A shallow section leaves no web weld for shear: rafter 250, haunch 60: D = 311.4; the second row at 149.1 + 150 = 299.1 is
  //   beyond the inside of the haunch flange at 311.4 − 14.4 = 297.0: review.
  const none = run({ 'rafter.d': 250, 'haunch.dh': 60, 'haunch.L': 800, 'plate.n': 2, 'plate.p': 90, 'plate.nl': 0 }, 'LRFD', { M: 60 })
  assert.equal(none.status, 'COMPUTED'); assert.equal(of(none, 'webWeldShear').status, 'REVIEW'); assert.equal(of(none, 'webWeldShear').ratio, null)
  // A thin web weld fails the 60% rule first: 4 mm: 0.75·0.6·482·0.7071·4·180·1.5 = 165.64 kN < 167.67 kN
  assert.equal(of(run({ 'webW.w': 4 }), 'webWeldTension').status, 'FAIL'); assert.equal(rule(run({ 'webW.w': 4 }), 'webWeld-min').status, 'FAIL')
})

test('flush edges: the outer flange fillet counts only where the plate projects by its leg', () => {
  // No outside row, plate flush with the top flange (ext = 0), fillet 10: only the inner fillet exists.
  //   l_w = 220 − 9 − 2·6 = 199; φR_n = 0.75·0.6·482·0.7071·10·199·1.5 = 457.81 kN < 637.56 kN: ratio 1.39
  const t = run({ 'plate.out': '0', 'plate.ext': 0 }); is(t, 'flangeWeld', 637.56, 457.81); assert.equal(t.verdict, 'FAIL'); near(0.75 * weld(10, 199, 1.5), 457.81)
  is(run({ 'plate.out': '0', 'plate.ext': 0 }, 'ASD'), 'flangeWeld', 425.04, weld(10, 199, 1.5) / 2)
  assert.match(t.notes.map(n => n[1]).join(' '), /single fillet on its inner face/); assert.doesNotMatch(run({}).notes.map(n => n[1]).join(' '), /single fillet/)
  //   Column web: no outer fillet and no spread above the plate: l_b = 14.077 + 10 + 25 = 49.077; 345·12·(75 + 49.077) = 513.68 kN
  is(t, 'colYieldT', Pf, 513.68)
  // Haunch flange flush with the plate: 519.011 kN against 457.81 kN; l_b = 14.943 + 10 + 25 = 49.943: 345·12·(150 + 49.943) = 827.77 kN
  const b = run({ 'plate.extb': 0 }); is(b, 'flangeWeldC', Cc / Math.cos(beta), 457.81); is(b, 'flangeWeld', 637.56, 963.94); is(b, 'colYieldC', Cc, 827.766)
  // One millimetre short of the leg is still one fillet; at the leg there are two. Complete penetration needs no projection.
  near(of(run({ 'plate.extb': 9 }), 'flangeWeldC').capacity / 1e3, 457.81); near(of(run({ 'plate.extb': 10 }), 'flangeWeldC').capacity / 1e3, 963.94)
  assert.equal(run({ 'plate.out': '0', 'plate.ext': 0, 'flangeW.type': 'CJP' }).verdict, 'PASS')
})

test('haunch end: the force follows the rafter depth, or the column face where that is larger', () => {
  // The demand does not fall below M/(d − t_f)·tan α (+ N/2 per flange), whichever way the rafter bottom flange is detailed.
  for (const mid of ['YES', 'NO']) near(of(run({ 'haunch.mid': mid }, 'LRFD', { N: 0 }), 'turnYield').demand / 1e3, 350e3 / 486 * Math.tan(alpha))
  // Large compression with a small moment, M = 50, N = −600: column face C = 50e3·Σh/Σh² + 600 = 665.178 kN, /cos β = 710.0 kN;
  //   rafter (50e3/486 + 300)/cos α = 416.1 kN: the column face governs, R = 710.0·sin α = 177.38 kN
  near(of(run({}, 'LRFD', { M: 50, N: -600 }), 'turnYield').demand / 1e3, (50e3 * S1 / S2 + 600) / Math.cos(beta) * Math.sin(alpha))
  const notes = run({}).notes.map(n => n[1]).join(' '); assert.match(notes, /upper bound where the moment falls/); assert.match(notes, /J10\.4\) is not checked/); assert.doesNotMatch(notes, /column face \(conservative\)/)
})

test('plastic distribution only with rows at the tension flange; no row there asks for a review', () => {
  // Reversed moment without rows at the haunch flange: lever arms from z_t to the inside rows: 232.039, 142.039, 52.039.
  //   Elastic: T = 100e6·232.039/[2·(53842 + 20175 + 2708)] = 151.215 kN, not the equal split 100e6/(2·374.077) = 133.66 kN
  const h = [2, 1, 0].map(k => 45 + tft / 2 + 90 * k); const T = 100e3 * h[0] / (2 * h.reduce((a, b) => a + b * b, 0)); near(T, 151.215)
  const r = run({ 'model.dist': 'PLASTIC', 'plate.nl': 0 }, 'LRFD', { M: -100 }); near(of(r, 'boltTension').demand / 1e3, T)
  const e = run({ 'plate.nl': 0 }, 'LRFD', { M: -100 }); near(of(e, 'boltTension').demand, of(r, 'boltTension').demand)
  for (const q of [r, e]) assert.equal(of(q, 'tensionFlangeRow').status, 'REVIEW')
  assert.match(r.notes.map(n => n[1]).join(' '), /that case uses the elastic distribution/); assert.doesNotMatch(r.notes.map(n => n[1]).join(' '), /only the rows next to the tension flange carry tension/)
  assert.ok(!r.checks.some(k => k.steps.some(s => /3-20/.test(s.clause))))
  // Rows at the haunch flange: T = 100e6/[2·(830.772 + 740.772)] = 31.816 kN, no review.
  const low = run({ 'model.dist': 'PLASTIC' }, 'LRFD', { M: -100 }); near(of(low, 'boltTension').demand / 1e3, 31.816); assert.equal(of(low, 'tensionFlangeRow'), undefined); assert.equal(of(run({ 'plate.nl': 0 }), 'tensionFlangeRow'), undefined)
  // Yield-line reach s = ½√(245·120) = 85.7: first inside row at 85 is plastic, at 87 elastic; beyond 150 mm without an outside row: review.
  const used = pfi => { const i = toInput(C, form({ 'model.dist': 'PLASTIC', 'plate.pfi': pfi })); return boltForces(i, layout(i), i.cases[0]).plastic }; assert.equal(used(85), true); assert.equal(used(87), false)
  assert.equal(of(run({ 'plate.out': '0', 'plate.pfi': 160 }), 'tensionFlangeRow').status, 'REVIEW'); assert.equal(of(run({ 'plate.out': '0', 'plate.pfi': 140 }), 'tensionFlangeRow'), undefined)
})

test('spacing, clearance and column end distance of the bolt rows', () => {
  // Column top 58 above the rafter: the outside row is 58 − 45 = 13 mm from the end, Table J3.4M asks 30 for M24.
  const c = run({ 'column.top': 58 }); near(rule(c, 'edge-ce').value, 13); assert.equal(rule(c, 'edge-ce').status, 'FAIL'); assert.equal(c.verdict, 'FAIL'); near(rule(run({}), 'edge-ce').value, 75)
  near(rule(run({ 'plate.out': '0', 'plate.pfo': null }), 'edge-ce').value, 120 + 59.077)
  // Rows 20 mm on both sides of the flange: spacing 20 + 14.077 + 20 = 54.077 < 64 and clearance 20 < 10 + 24 = 34.
  const s = run({ 'plate.pfo': 20, 'plate.pfi': 20, 'plate.ext': 60 }); near(rule(s, 'pitch').value, 54.077); assert.equal(rule(s, 'pitch').status, 'FAIL'); near(rule(s, 'clearFlange').value, 20); assert.equal(rule(s, 'clearFlange').limit, 34); assert.equal(rule(s, 'clearFlange').status, 'FAIL')
  assert.equal(rule(run({ 'flangeW.type': 'CJP' }), 'clearFlange').limit, 24); assert.equal(rule(run({ 'plate.pfc': 30 }), 'clearFlange').status, 'FAIL')
  // The largest pitch is that of the wider group, on the thinner part: min(24·20; 305) = 305; the side edge 65 is nearest on the column.
  const w = run({ 'plate.p': 100 }); near(rule(w, 'pitchMax').value, 100); near(rule(w, 'pitch').value, 90); assert.equal(rule(w, 'pitchMax').limit, 305); near(rule(w, 'edgeMaxC').value, 65)
})

test('effective width of the plate projection, DG39 3.7.2(5)', () => {
  // Plate and column flange 400 wide, p_fo = 80, projection 130: b_e = 220 + 25 = 245.
  //   Shear yielding 1267.875 kN, rupture 946.688 kN (not 2070 and 1731 kN); per bolt p = min(60; 80) + min(62.5; 80) = 122.5, b = 80, a = 50
  const r = run({ 'plate.b': 400, 'column.bf': 400, 'plate.pfo': 80, 'plate.ext': 130, 'column.top': 140 })
  near(of(r, 'plateShear').capacity / 1e3, 1267.875); near(of(r, 'plateRupture').capacity / 1e3, 946.688)
  near(of(r, 'pryPlate').capacity / 1e3, tee({ B: 0.75 * rnt, b: 80, a: 50, p: 122.5, t: 25, c: 4 / 0.9 })); assert.equal(of(r, 'pryPlate').steps.find(s => s.label === 'p').value, 122.5)
  // A plate thicker than 25 mm widens it: 220 + 30 = 250.
  near(of(run({ 'plate.b': 400, 'column.bf': 400, 'plate.t': 30 }), 'plateShear').capacity / 1e3, 0.6 * 345 * 250 * 30 / 1e3)
})

test('citations follow the text of DG39', () => {
  const clause = (r, id, label) => of(r, id).steps.find(s => s.label === label)?.clause
  const r = run({}, 'LRFD', { N: 100 }); assert.equal(clause(r, 'boltTension', 'M_{uc}'), 'AISC Design Guide 39 3.5'); assert.equal(clause(run({}), 'boltTension', 'M_{uc}'), '')
  assert.equal(clause(r, 'boltTension', 'h_{1}'), ''); assert.equal(clause(run({ 'model.dist': 'PLASTIC' }), 'boltTension', 'h_{1}'), 'AISC Design Guide 39 Eq. 3-20')
  assert.equal(clause(r, 'flangeYield', 'F_{ut}'), ''); assert.equal(clause(r, 'flangeCompression', 'C_{u}'), '')
  assert.match(r.notes.map(n => n[1]).join(' '), /DG39 3\.5 puts T\/2 on each flange, Eq\. 3-30/)
})

test('geometry that cannot be built is refused', () => {
  const bad = change => run(change).missing
  assert.deepEqual(bad({ 'column.k': 15 }), ['column.k']); assert.deepEqual(bad({ 'rafter.k': 10 }), ['rafter.k'])
  assert.deepEqual(bad({ 'haunch.L': 200 }), ['haunch.L']) // deeper than 1.5 times its length
  assert.deepEqual(bad({ 'haunch.dh': 25 }), ['haunch.dh']) // no web left between the flanges
  assert.deepEqual(bad({ 'plate.g': 260 }), ['plate.g']); assert.deepEqual(bad({ 'plate.g': 30 }), ['plate.g'])
  assert.deepEqual(bad({ 'plate.pfi': 10 }), ['plate.pfi']); assert.deepEqual(bad({ 'plate.pfo': 10 }), ['plate.pfo']); assert.deepEqual(bad({ 'plate.pfc': 10 }), ['plate.pfc'])
  assert.deepEqual(bad({ 'plate.ext': 40 }), ['plate.ext']) // the outside row is off the plate
  assert.deepEqual(bad({ 'column.top': 30 }), ['column.top']) // the outside row is above the column
  assert.deepEqual(bad({ 'haunch.mid': 'NO', 'plate.n': 8, 'plate.p': 110 }), ['plate.n']) // upper rows run into the rows at the haunch flange
  assert.deepEqual(bad({ 'plate.n': 6 }), ['plate.pfi']) // a row lands on the rafter bottom flange: 14.08 + 45 + 5·90 = 509 is within 488.7 to 514.8
  assert.equal(run({ 'plate.n': 6, 'haunch.mid': 'NO' }).status, 'COMPUTED')
  assert.deepEqual(bad({ 'column.stiff': true, 'column.bs': 130 }), ['column.bs']); assert.deepEqual(bad({ 'column.stiff': true, 'column.clip': 110 }), ['column.clip']); assert.deepEqual(bad({ 'haunch.stiff': true, 'haunch.bs': 120 }), ['haunch.bs'])
  // Required fields; hidden ones may stay empty.
  assert.deepEqual(bad({ 'plate.t': null }), ['plate.t']); assert.deepEqual(bad({ 'plate.n': 2.5 }), ['plate.n']); assert.deepEqual(bad({ 'rafter.slope': 40 }), ['rafter.slope'])
  assert.equal(run({ 'plate.out': '0', 'plate.pfo': null }).status, 'COMPUTED'); assert.equal(run({ 'plate.n': 1, 'plate.p': null, 'plate.nl': 0, 'plate.pfc': null, 'plate.pl': null }).status, 'COMPUTED')
  assert.equal(run({ 'column.bs': null, 'column.ts': null, 'column.clip': null, 'column.Fys': null, 'haunch.bs': null, 'haunch.ts': null }).status, 'COMPUTED')
  assert.equal(run({}, 'LRFD', { M: 0, V: 0, N: 0, Pc: 0 }).status, 'INPUT_REQUIRED')
})

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
function inspect(f, name) {
  const r = compute(C, f); assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason); assert.ok(GROUP_TEXT[k.group], k.group); assert.ok(k.label[0] && k.label[1])
    if (k.ratio === null) { assert.ok(k.reason[0] && k.reason[1]); continue }
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); for (const n of r.notes) assert.ok(!/—/.test(n.join(' ')) && n[0] && n[1])
  const fig = C.figure(toInput(C, f), r, false); assert.ok(fig.shapes.length > 3 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(fig.shapes)), `${name}: figure`); fig.shapes.forEach(s => english(s[2]))
  return r
}
const SHAPES = [{}, { 'model.dist': 'PLASTIC' }, { 'plate.out': '0' }, { 'column.stiff': true, 'haunch.stiff': true }, { 'haunch.mid': 'NO', 'plate.nl': 0, 'rafter.slope': 0 }]
test('every option, both methods, all editions: printed lines equal the values, texts are bilingual', () => {
  english(C.title); english(C.scope); english(C.basis); for (const t of [C.title, C.scope, C.basis]) assert.ok(!/—/.test(t.join(' ')))
  for (const s of C.sections) { english(s.title); for (const f of s.fields) { english(f.label); assert.ok(f.label[0] && f.label[1]); for (const o of f.options ?? []) english(o[2]) } }
  for (const l of C.loads) english(l[1])
  for (const method of ['LRFD', 'ASD']) {
    for (const edition of EDITIONS) inspect({ ...form({}, method), edition }, edition)
    for (const shape of SHAPES) {
      for (const f of fieldsOf(C)) {
        const start = form(shape, method)
        if (f.kind === 'select') for (const [v] of f.options) { const x = structuredClone(start); write(x, f.key, v); if (compute(C, x).status === 'COMPUTED') inspect(x, `${method} ${f.key}=${v}`) }
        if (f.kind === 'check') { const x = structuredClone(start); write(x, f.key, !read(start, f.key)); inspect(x, `${method} ${f.key}`) }
        if (f.kind === 'num') { const x = structuredClone(start); write(x, f.key, null); if (!f.show || f.show(toInput(C, x))) assert.equal(compute(C, x).status, 'INPUT_REQUIRED', `${f.key} empty`); else inspect(x, `${method} ${f.key} hidden and empty`) }
      }
      for (const [k] of C.loads) for (const v of [-250, 0, 120]) { const x = form(shape, method); x.cases[0][k] = v; inspect(x, `${method} ${JSON.stringify(shape)} ${k}=${v}`) }
    }
  }
  // Twice the load never lowers a utilisation.
  for (const shape of SHAPES) for (const load of [{}, { M: -150 }]) {
    const one = compute(C, form(shape, 'LRFD', load)); const f = form(shape, 'LRFD', load); for (const [k] of C.loads) f.cases[0][k] *= 2
    const two = compute(C, f); for (const k of one.checks) { const q = two.checks.find(x => x.id === k.id); assert.ok(q && (q.ratio === null || q.ratio >= k.ratio - 1e-9), k.id) }
  }
  // The envelope keeps the worse of two cases for each check.
  const f = form(); f.cases.push({ name: '2', M: -200, V: 40, N: 0, Pc: 0 }); const r = compute(C, f)
  assert.equal(of(r, 'turnFlange').case, '2'); assert.equal(of(r, 'turnCripple').case, '1'); assert.equal(of(r, 'colCripple').case, '2'); assert.equal(of(r, 'colYieldT').case, '1')
  assert.ok(fieldsOf(C).every(k => read(defaults(C), k.key) !== undefined))
  // What is outside the scope is said.
  const notes = run({}).notes.map(n => n[1]).join(' ')
  for (const p of [/yield-line tables of DG39 hold for its own configurations only/, /Not covered: lateral stability/, /J10\.5/, /AISC 341\/358/, /reversed combinations/, /8\.8 and 10\.9 bolts/]) assert.match(notes, p)
})

test('the 2D figure follows the dimensions', () => {
  const texts = (change, vi = false) => C.figure(toInput(C, form(change)), null, vi).shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | ')
  assert.match(texts({}), /D = 902\.8/); assert.match(texts({}), /d_\{h\} = 400/); assert.match(texts({}), /g = 120/); assert.match(texts({}), /b_\{p\} = 250/); assert.match(texts({}), /p_\{fi\} = 45/); assert.match(texts({}), /p = 90/); assert.match(texts({}), /p_\{fo\} = 45/); assert.match(texts({}), /p_\{fc\} = 50/)
  // The d_h dimension is as long as its label says, on the scale of the drawing (D = 902.754 is the first vertical dimension).
  const all = C.figure(toInput(C, form()), null, false).shapes; const span = re => { const q = all.findIndex(x => x[0] === 'text' && re.test(x[2])); const y = [...all[q - 1][1].d.matchAll(/[ML][\d.-]+ ([\d.-]+)/g)].map(x => Number(x[1])); return Math.max(...y) - Math.min(...y) }
  near(span(/^d_\{h\}/) / span(/^D =/), 400 / 902.754, 0.01)
  assert.match(texts({}), /Plate 250 × 1012\.8 × 25; 12 M24 10\.9; θ = 6°, β = 20\.5°/); assert.match(texts({}), /L_\{h\}cosθ = 1491\.8/)
  assert.match(texts({ 'rafter.slope': 0, 'haunch.dh': 300 }), /D = 800/); assert.match(texts({}, true), /Mặt bản đầu xà/); assert.match(texts({}, true), /Nách/)
  const bolts = change => C.figure(toInput(C, form(change)), null, true).shapes.filter(s => s[0] === 'circle' && s[1].fill === '#b0673a').length
  assert.equal(bolts({}), 12); assert.equal(bolts({ 'plate.out': '0' }), 10); assert.equal(bolts({ 'plate.nl': 0 }), 8)
  // Real proportions: the end plate is drawn 1012.8/250 times as high as wide.
  const plate = C.figure(toInput(C, form()), null, false).shapes.filter(s => s[0] === 'rect' && s[1].fill === '#8fb0cf').at(-1)[1]; near(plate.height / plate.width, 1012.754 / 250, 0.01)
  for (const change of [{ 'plate.out': '0', 'plate.pfo': null, 'plate.ext': 0 }, { 'plate.n': 1, 'plate.p': null, 'plate.nl': 0, 'plate.pfc': null, 'plate.pl': null }, { 'column.bs': null, 'column.ts': null, 'haunch.bs': null, 'haunch.ts': null }, { 'column.stiff': true, 'haunch.stiff': true }, { 'haunch.mid': 'NO' }, { 'rafter.slope': 0 }, { 'flangeW.type': 'CJP', 'flangeW.w': null }])
    assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(C.figure(toInput(C, form(change)), null, false).shapes)), JSON.stringify(change))
})

test('the 3D model draws finite shapes in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change, vi = false) => model3d(toInput(C, form(change)), vi)[0]
  const options = [{}, { 'plate.out': '0', 'plate.pfo': null }, { 'plate.n': 1, 'plate.p': null, 'plate.nl': 0, 'plate.pfc': null, 'plate.pl': null }, { 'column.stiff': true, 'haunch.stiff': true }, { 'column.stiff': true, 'column.bs': null, 'column.ts': null, 'column.clip': null }, { 'haunch.stiff': true, 'haunch.bs': null, 'haunch.ts': null },
    { 'haunch.mid': 'NO' }, { 'rafter.slope': 0 }, { 'rafter.slope': null, 'column.top': null, 'plate.ext': null, 'plate.extb': null, 'column.td': null, 'column.A': null }, { 'flangeW.type': 'CJP', 'flangeW.w': null }, { 'haunch.dh': 900, 'haunch.L': 3000 }, { 'haunch.tf': null, 'haunch.tw': null }]
  for (const change of options) for (const vi of [true, false]) {
    const model = modelOf(change, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length > 0 && model.scene.legend.length > 0, JSON.stringify(change))
    assert.ok(!/NaN|undefined|null|Infinity/.test(model.scene.legend.join()), model.scene.legend.join()); if (!vi) model.scene.legend.forEach(english)
    assert.ok(!/NaN|null|Infinity/.test(JSON.stringify(model.scene.items.map(i => i.points))), JSON.stringify(change))
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), `${JSON.stringify(change)} ${JSON.stringify(view)}`)
      assert.ok(f.shapes.filter(s => s[0] === 'text').length > 0)
    }
  }
  const faces = change => modelOf(change).scene.items.filter(i => i.fill).length
  // Each bolt is three hexagonal prisms of eight faces: two bolts per row.
  assert.equal(faces({}) - faces({ 'plate.out': '0' }), 2 * 24); assert.equal(faces({ 'plate.n': 4, 'plate.p': 80 }) - faces({}), 2 * 24); assert.equal(faces({}) - faces({ 'plate.nl': 0 }), 4 * 24)
  // Stiffeners are plates: four boxes in the column, two prisms on the rafter web.
  assert.equal(faces({ 'column.stiff': true }) - faces({}), 4 * 6); assert.equal(faces({ 'haunch.stiff': true }) - faces({}), 2 * 6)
  // The end plate spans its width across (y) and the model grows with the haunch.
  const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  assert.equal(Math.round(extent(modelOf({}).scene, 1)), 250); assert.equal(Math.round(extent(modelOf({ 'plate.b': 300, 'column.bf': 300 }).scene, 1)), 300)
  assert.ok(extent(modelOf({ 'haunch.L': 2500 }).scene, 0) > extent(modelOf({}).scene, 0) + 900); assert.ok(extent(modelOf({ 'haunch.dh': 700 }).scene, 2) > extent(modelOf({}).scene, 2) + 250)
  // Welds are red lines: two at each flange and two along the web.
  const red = change => modelOf(change).scene.items.filter(i => i.line && i.color === '#c0392b').length; assert.equal(red({}), 6)
  const legend = modelOf({}).scene.legend
  assert.match(legend[0], /^Rafter/); assert.match(legend[1], /^Column/); assert.match(legend.join(' | '), /Haunch d_\{h\} = 400, L_\{h\} = 1500/); assert.match(legend.join(' | '), /End plate 250 × 1012\.8 × 25/); assert.match(legend.join(' | '), /12 M24 10\.9, 6 rows/)
  assert.match(modelOf({}, true).scene.legend.join(' '), /Bản đầu xà/); assert.match(modelOf({ 'column.stiff': true }).scene.legend.join(' '), /Column stiffeners 2 × 2 × 110 × 14/)
  assert.match(modelOf({}).scene.dims.map(d => d.text).join(' | '), /D = 902\.8/)
})

test('the report is complete in Vietnamese and English', () => {
  for (const change of SHAPES) for (const method of ['LRFD', 'ASD']) for (const locale of ['vi', 'en']) {
    const report = buildModuleReport({ calculator: C, form: form(change, method), locale }); const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${JSON.stringify(change)} ${method} ${locale}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
  }
  for (const locale of ['vi', 'en']) { const text = JSON.stringify(buildModuleReport({ calculator: C, form: defaults(C), locale })); assert.ok(!/undefined|NaN/.test(text)) }
  const en = buildModuleReport({ calculator: C, form: defaults(C), locale: 'en' })
  const refs = JSON.stringify(en.blocks.find(b => b.heading === 'References')); assert.match(refs, /360-10/); assert.match(refs, /Design Guide 39/); assert.match(refs, /Manual/); assert.doesNotMatch(refs, /Design Guide 1,|318|Design Guide 4/)
  assert.equal(en.title, 'Calculation report: Haunched portal-frame knee joint (rafter to column, end plate)')
  assert.match(buildModuleReport({ calculator: C, form: defaults(C), locale: 'vi' }).title, /^Thuyết minh: Nút khung có nách xà/)
})
