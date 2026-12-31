/**
 * Stiffened column base: hand calculations of every limit state of the default case (LRFD and ASD), the main branches,
 * the plate coefficients against their series solution, geometry errors, figures and the report.
 *
 * Default case: column I 300 × 300 × 15 × 10; plate N × B × t_p = 600 × 400 × 30, F_y = 345; two rows of 2 M30 at s = 130,
 * 60 from the plate edge (f = 240); three stiffeners per flange at y = −130, 0, +130 (g_s = 260), l_s = (600 − 300)/2 = 150,
 * h_s = 300, t_s = 20, clip c = 20, F_y = 345, F_u = 450; fillets 12 to the column and 14 to the plate, F_EXX = 482;
 * f'_c = 25 on a 1300 × 1300 pedestal, so √(A_2/A_1) = min(2; 1300/600; 1300/400) = 2.
 * Combinations: 1: N = −600 kN, M = 180 kN·m, V = 40 kN; 2: N = −100 kN, M = 80 kN·m, V = 40 kN.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { momentBase } from '../modules/bases.mjs'
import { MODELS, draw } from '../modules/models3d.mjs'
import { ALPHA, alphaOf, model3d, ribsOf, stiffenedBase, stripsOf } from '../modules/stiffened-base.mjs'
import { GROUP_TEXT, buildModuleReport, groupsOf } from '../../frontend/vue/src/connections/module-report.js'

const near = (value, expected, what, tolerance = 1e-3) => assert.ok(Math.abs(value - expected) <= tolerance * Math.max(Math.abs(expected), 1e-9), `${what}: ${value} against ${expected}`)
function solve(change = {}, method = 'LRFD') {
  const form = defaults(stiffenedBase); form.method = method
  for (const [k, v] of Object.entries(change)) { if (k === 'cases') form.cases = v.map((c, n) => ({ name: String(n + 1), V: 0, M: 0, N: 0, ...c })); else write(form, k, v) }
  const r = compute(stiffenedBase, form)
  return { r, form, at: id => { const c = r.checks?.find(k => k.id === id); assert.ok(c, `${id} missing: ${r.status} ${r.missing ?? ''}`); return c }, has: id => r.checks.some(k => k.id === id), value: (id, label) => { const s = r.checks.find(k => k.id === id).steps.find(q => q.label === label); assert.ok(s, `${id} ${label}`); return s.value } }
}
const WELD = (w, Fexx = 482) => 0.6 * Fexx * Math.SQRT1_2 * w // nominal strength of a fillet per unit length, Eq. J2-4

test('defaults pass in LRFD and ASD with a realistic utilisation', () => {
  for (const method of ['LRFD', 'ASD']) {
    const { r } = solve({}, method)
    assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS', `${method}: ${[...r.checks, ...r.detail].filter(k => k.status !== 'PASS').map(k => k.id)}`)
    assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95, `${method} ${r.governing.id} ${r.governing.ratio}`)
    // The plate bending checks of the unstiffened base are replaced, everything else of the moment base stays.
    const ids = r.checks.map(k => k.id); assert.ok(!ids.includes('plateBearing'))
    for (const id of ['equilibrium', 'rodTension', 'flangeWeld', 'webWeld', 'breakout', 'pullout', 'aciShear', 'plateInner', 'plateOuter', 'plateTension', 'ribShear', 'ribRupture', 'ribFlexure', 'ribInteraction', 'ribStrut', 'ribYield', 'ribWeldColumn', 'ribWeldPlate', 'ribBase']) assert.ok(ids.includes(id), id)
  }
})

test('default case, LRFD: every limit state by hand', () => {
  const { at, value } = solve()
  // Bearing and rod tension (DG1 4.3.7, large moment). f_p,max = 0.65·min(0.85·25·2; 1.7·25) = 0.65·42.5 = 27.625 MPa,
  // q_max = 27.625·400 = 11050 N/mm, f + N/2 = 540 mm.
  // Combination 1: M + P·f = 180e6 + 600e3·240 = 324e6; Y = 540 − √(540² − 2·324e6/11050) = 540 − 482.657 = 57.343 mm;
  // T = 11050·57.343 − 600e3 = 33.64 kN.
  const fp = 27.625; const q = 11050; const Y1 = 540 - Math.sqrt(540 ** 2 - 2 * 324e6 / q); const T1 = q * Y1 - 600e3
  near(Y1, 57.343, 'Y by hand'); near(T1, 33644, 'T by hand'); near(value('plateInner', 'Y'), Y1, 'Y'); near(value('plateInner', 'T'), T1, 'T')
  // Combination 2: M + P·f = 80e6 + 100e3·240 = 104e6; Y = 540 − √(291600 − 18823.5) = 17.720 mm; T = 11050·17.720 − 100e3 = 95.81 kN.
  const Y2 = 540 - Math.sqrt(540 ** 2 - 2 * 104e6 / q); const T2 = q * Y2 - 100e3; near(T2, 95805, 'T of combination 2')
  // Plate strength per unit width: φm_n = 0.9·345·30²/4 = 69 862.5 N·mm/mm (F11.1).
  const mn = 345 * 30 ** 2 / 4; near(at('plateInner').capacity, 69862.5, 'φm_n')
  // Panel between two stiffeners: a = 260/2 − 20 = 110, b = l_s = 150, b/a = 1.3636;
  // α = 0.1206 + (0.1258 − 0.1206)·(1.3636 − 1.2)/0.2 = 0.12485; M_1 = 0.12485·27.625·110² = 41 734 N·mm/mm.
  // DG1 cantilever: m = (600 − 0.95·300)/2 = 157.5 > Y, M_2 = 27.625·57.343·(157.5 − 57.343/2) = 204 078. Smaller: 41 734; ratio 0.597.
  near(value('plateInner', 'α'), 0.12485, 'α', 2e-4); near(value('plateInner', 'M_{2}'), fp * Y1 * (157.5 - Y1 / 2), 'DG1 cantilever')
  near(at('plateInner').demand, 0.1248545 * fp * 110 ** 2, 'panel moment'); near(at('plateInner').ratio, 41734 / 69862.5, 'inner panel')
  // Outside the outer stiffener: c_1 = 400/2 − 130 − 20/2 = 60; M_1 = 27.625·60²/2 = 49 725; ratio 0.712.
  near(at('plateOuter').demand, 49725, 'outer strip'); near(at('plateOuter').ratio, 49725 / 69862.5, 'outer strip ratio')
  // Y = 57 mm does not reach beyond the flange (l_s + t_f = 165 mm): no panel between the flanges.
  assert.ok(!solve().has('plateSide'))
  // Tension rods (combination 2): r_t = 95.81/2 = 47.90 kN. Rod at y = 65: x = 240 − 150 + 15/2 = 97.5 (DG1 Eq. 4-61);
  // flange strip: 45° reach towards the other rod r_1 = min(97.5; 130/2) = 65, away from it r_2 = 97.5, cut at the flange tips ±150:
  // b_0 = min(65 + 97.5; 150) − max(65 − 65; −150) = 150 − 0 = 150;
  // stiffeners at y = 0 and y = 130: e = 65 − 10 = 55, b = min(55; 60) + min(55; 90) = 110 each (model of this calculator).
  // The rod force is shared by the stiffness b/e³ and the stiffest strip (e_min = 55) yields first:
  // R_n = m_n·Σ(b/e)(e_min/e)² = 77 625·(150/97.5·(55/97.5)² + 2 + 2) = 77 625·(0.48956 + 4) = 348.50 kN; φR_n = 313.65 kN; ratio 47.90/313.65 = 0.153.
  // (The plastic sum 77 625·(150/97.5 + 4) = 429.9 kN is not used: it does not satisfy elastic compatibility, DG1 4.3.2.)
  near(value('plateTension', 'b_{0}'), 150, 'b_0'); near(value('plateTension', 'r_{1}'), 65, 'r_1'); near(value('plateTension', 'r_{2}'), 97.5, 'r_2'); near(value('plateTension', 'e_{min}'), 55, 'e_min')
  near(at('plateTension').demand, T2 / 2, 'rod force'); near(at('plateTension').capacity, 0.9 * mn * (150 / 97.5 * (55 / 97.5) ** 2 + 4), 'plate at the rod'); near(at('plateTension').capacity, 313652, 'plate at the rod, value'); near(at('plateTension').ratio, 0.1527, 'tension side', 2e-3); assert.equal(at('plateTension').case, '2')
  // Only the flange strip is DG1 4.3.2; the strips to the stiffeners and the sharing are marked as this calculator's model.
  const strip = label => at('plateTension').steps.find(q => q.label === label); assert.equal(strip('b_{0}').clause, 'DG1 4.3.2'); for (const l of ['e_{1}', 'b_{1}', 'b_{2}', 'e_{min}', 'R_{n}']) assert.deepEqual(strip(l).clause[1], 'model of this calculator', l)
  // Stiffener (combination 1). Outer stiffener: b_s = 110/2 + min(60; 150) + 20 = 135 (the middle one has 110 + 20 = 130).
  // l_b = min(57.343; 150); R_s = 27.625·135·57.343 = 213.85 kN; M_c = 213.85·(150 − 57.343/2) = 25.947 kN·m.
  // Rods: the middle stiffener has a rod on each side, V_t = 2·33.64/2 = 33.64 kN, M_t = 33.64·90 = 3.03 kN·m: bearing governs.
  const Rs = fp * 135 * Y1; const Mc = Rs * (150 - Y1 / 2); near(Rs, 213855, 'R_s by hand'); near(Mc, 25.9466e6, 'M_c by hand')
  near(value('ribShear', 'b_{s}'), 135, 'b_s'); near(at('ribShear').demand, Rs, 'R_s'); near(value('ribShear', 'V_{t}'), T1, 'V_t'); near(value('ribFlexure', 'M_{t}'), T1 * 90, 'M_t')
  // Shear at the column face, h_e = 300 − 20 = 280: yielding 0.6·345·20·280 = 1159.2 kN (φ = 1.00), rupture 0.75·0.6·450·5600 = 1134 kN.
  near(at('ribShear').capacity, 1159200, 'shear yielding'); near(at('ribShear').ratio, 0.1845, 'shear yielding ratio'); near(at('ribRupture').capacity, 1134000, 'shear rupture'); near(at('ribRupture').ratio, 0.1886, 'shear rupture ratio')
  // Flexure (F11): M_p = 345·20·280²/4 = 135.24 kN·m, M_y = 90.16 kN·m, L_b·d/t² = 150·280/20² = 105, between 0.08E/F_y = 46.4
  // and 1.9E/F_y = 1101: M_n = (1.52 − 0.274·105·345/200000)·90.16 = 1.47037·90.16 = 132.57 kN·m; φM_n = 119.31 kN·m; ratio 0.217.
  near(at('ribFlexure').demand, Mc, 'M_c'); near(at('ribFlexure').capacity, 0.9 * (1.52 - 0.274 * 105 * 345 / 200000) * 345 * 20 * 280 ** 2 / 6, 'φM_n'); near(at('ribFlexure').capacity, 119.31e6, 'φM_n value'); near(at('ribFlexure').ratio, 0.2175, 'flexure ratio')
  // Interaction: 0.1845² + 0.2175² = 0.0813.
  near(at('ribInteraction').ratio, 0.1845 ** 2 + 0.2175 ** 2, 'interaction', 2e-3)
  // The reaction enters the stiffener over l_e = min(l_b + 2.5t_p; l_s − c) = min(57.343 + 75; 130) = 130 mm (2.5:1 through the plate, as J10.2 with k = t_p).
  // Strut (J4.4): L_d = √(150² + 300²) = 335.41; C_s = 213.85·335.41/300 = 239.10 kN; w_s = 130·300/335.41 = 116.28 mm;
  // KL/r = 0.65·335.41·√12/20 = 37.76 > 25: F_e = π²·200000/37.76² = 1384.3 MPa, F_cr = 0.658^(345/1384.3)·345 = 310.8 MPa,
  // φP_n = 0.9·310.8·116.28·20 = 650.55 kN; ratio 0.368.
  const Ld = Math.hypot(150, 300); const slender = 0.65 * Ld * Math.sqrt(12) / 20; const Fe = Math.PI ** 2 * 200000 / slender ** 2; const Fcr = 0.658 ** (345 / Fe) * 345
  near(value('ribStrut', 'l_{e}'), 130, 'l_e'); near(slender, 37.76, 'KL/r'); near(Fcr, 310.83, 'F_cr'); near(at('ribStrut').demand, Rs * Ld / 300, 'C_s'); near(at('ribStrut').capacity, 0.9 * Fcr * (130 * 300 / Ld) * 20, 'strut'); near(at('ribStrut').capacity, 650550, 'strut value'); near(at('ribStrut').ratio, 0.3675, 'strut ratio')
  // Local yielding of the stiffener at the plate (Eq. J10-3 with k = t_p): R_n = 345·20·130 = 897 kN, φ = 1.00; ratio 213.85/897 = 0.238.
  near(at('ribYield').capacity, 897000, 'local yielding'); near(at('ribYield').demand, Rs, 'R_s'); near(at('ribYield').ratio, 0.2384, 'local yielding ratio')
  // Fillets to the column, two lines of 280: f_v = 213 855/(2·280) = 381.9, f_m = 3·25.947e6/280² = 992.9, f_r = 1063.8 N/mm;
  // φr_n = 0.75·0.6·482·0.7071·12 = 1840.5 N/mm; ratio 0.578.
  near(at('ribWeldColumn').demand, Math.hypot(Rs / 560, 3 * Mc / 280 ** 2), 'weld at the column'); near(at('ribWeldColumn').demand, 1063.8, 'weld at the column, value'); near(at('ribWeldColumn').capacity, 0.75 * WELD(12), 'fillet 12'); near(at('ribWeldColumn').ratio, 0.578, 'ratio', 2e-3)
  // Fillets to the plate: f_z = R_s/(2l_e) = 213 855/(2·130) = 822.5; H = 213.85·150/300 = 106.93 kN, f_x = 106 927/(2·130) = 411.3; f_c = 919.6 N/mm;
  // rods: f_t = 33 644/(2·110) = 152.9, H_t = 33.644·90/300 = 10.09 kN, f_xt = 10 093/(2·130) = 38.8, f_tr = 157.8 N/mm.
  // φr_n = 0.75·0.6·482·0.7071·14 = 2147.2 N/mm; ratio 919.6/2147.2 = 0.428.
  near(value('ribWeldPlate', 'f_{z}'), 822.52, 'f_z'); near(at('ribWeldPlate').demand, Math.hypot(Rs / 260, Rs / 2 / 260), 'weld at the plate'); near(at('ribWeldPlate').demand, 919.6, 'weld at the plate, value'); near(value('ribWeldPlate', 'f_{t}'), T1 / 220, 'rod force on the weld'); near(value('ribWeldPlate', 'f_{xt}'), T1 * 90 / 300 / 260, 'horizontal force of the rods'); near(value('ribWeldPlate', 'f_{tr}'), 157.8, 'rod side resultant', 2e-3); near(at('ribWeldPlate').ratio, 0.4283, 'ratio')
  // Base metal of the stiffener: 2·max(381.9; 411.3; 38.8) = 822.5 against 0.75·0.6·450·20 = 4050 N/mm; ratio 0.203.
  near(at('ribBase').demand, 2 * Rs / 2 / 260, 'base metal'); near(at('ribBase').capacity, 4050, 'base metal strength'); near(at('ribBase').ratio, 0.2031, 'ratio', 2e-3)
  // The weld moment line cites no document that was not read: the section modulus of two lines is stated in words.
  assert.ok(at('ribWeldColumn').steps.every(q => !/Manual/.test(JSON.stringify(q.clause)))); assert.match(at('ribWeldColumn').steps.find(q => q.label === 'f_{m}').clause[1], /S = h_\{e\}\^\{2\}\/3/)
  // The governing check of the whole base: the plate outside the outer stiffener, 0.712.
  assert.equal(solve().r.governing.id, 'plateOuter'); near(solve().r.governing.ratio, 0.7118, 'governing')
})

test('default case, ASD: the same limit states with Ω', () => {
  const { at, r } = solve({}, 'ASD')
  // f_p,max = 42.5/2.31 = 18.398 MPa, q_max = 7359.3 N/mm.
  // Combination 1: Y = 540 − √(540² − 2·324e6/7359.3) = 540 − 451.16 = 88.84 mm; T = 7359.3·88.84 − 600e3 = 53.78 kN.
  // Combination 2: Y = 540 − √(540² − 2·104e6/7359.3) = 26.84 mm; T = 7359.3·26.84 − 100e3 = 97.50 kN.
  const fp = 42.5 / 2.31; const q = fp * 400; const Y1 = 540 - Math.sqrt(540 ** 2 - 2 * 324e6 / q); const Y2 = 540 - Math.sqrt(540 ** 2 - 2 * 104e6 / q); const T2 = q * Y2 - 100e3
  near(fp, 18.398, 'f_p'); near(Y1, 88.84, 'Y1'); near(Y2, 26.84, 'Y2'); near(T2, 97500, 'T2')
  // m_n/Ω = 77 625/1.67 = 46 482 N·mm/mm. Inner panel 0.12485·18.398·110² = 27 795: ratio 0.598. Outer 18.398·60²/2 = 33 117: ratio 0.712.
  near(at('plateInner').capacity, 77625 / 1.67, 'm_n/Ω'); near(at('plateInner').demand, 0.1248545 * fp * 110 ** 2, 'inner'); near(at('plateInner').ratio, 0.598, 'inner ratio', 2e-3); near(at('plateOuter').ratio, 0.7125, 'outer ratio')
  // Tension side, combination 2: 48.75 kN against 348.50/1.67 = 208.68 kN: 0.234.
  near(at('plateTension').demand, T2 / 2, 'r_t'); near(at('plateTension').capacity, 348502 / 1.67, 'R_n/Ω'); near(at('plateTension').ratio, 0.2336, 'ratio', 2e-3)
  // Stiffener, combination 1: R_s = 18.398·135·88.84 = 220.65 kN, M_c = 220.65·(150 − 44.42) = 23.30 kN·m; shear yielding 1159.2/1.50 = 772.8 kN.
  const Rs = fp * 135 * Y1; const Mc = Rs * (150 - Y1 / 2); near(Rs, 220650, 'R_s by hand'); near(Mc, 23.2966e6, 'M_c by hand')
  near(at('ribShear').demand, Rs, 'R_s'); near(at('ribShear').capacity, 1159200 / 1.5, 'R_n/Ω'); near(at('ribRupture').capacity, 1512000 / 2, 'rupture'); near(at('ribFlexure').demand, Mc, 'M_c'); near(at('ribFlexure').capacity, 132.5687e6 / 1.67, 'M_n/Ω')
  // Strut: l_e = min(88.84 + 75; 130) = 130, w_s = 116.28; C_s = 220.65·1.11803 = 246.69 kN against 310.83·116.28·20/1.67 = 432.83 kN: 0.570.
  near(at('ribStrut').demand, Rs * Math.hypot(150, 300) / 300, 'C_s'); near(at('ribStrut').capacity, 310.8255 * (130 * 300 / Math.hypot(150, 300)) * 20 / 1.67, 'strut'); near(at('ribStrut').ratio, 0.570, 'strut value', 2e-3)
  // Local yielding: 897/1.50 = 598 kN; ratio 220.65/598 = 0.369.
  near(at('ribYield').capacity, 897000 / 1.5, 'local yielding'); near(at('ribYield').ratio, 0.369, 'local yielding ratio', 2e-3)
  // Welds: 0.6·482·0.7071·w/2.00: 1227.0 N/mm for 12 and 1431.5 N/mm for 14. Plate weld: f_z = 220 650/260 = 848.7, f_x = 424.3, f_c = 948.8 N/mm: 0.663.
  near(at('ribWeldColumn').capacity, WELD(12) / 2, 'fillet 12'); near(at('ribWeldColumn').demand, Math.hypot(Rs / 560, 3 * Mc / 280 ** 2), 'column weld'); near(at('ribWeldPlate').capacity, WELD(14) / 2, 'fillet 14'); near(at('ribWeldPlate').demand, Math.hypot(Rs / 260, Rs / 2 / 260), 'plate weld')
  near(at('ribWeldPlate').ratio, 0.6628, 'plate weld ratio'); near(at('ribBase').capacity, 5400 / 2, 'base metal')
  // Of the checks of this calculator the column weld of the stiffener is the largest, 974.7/1227.0 = 0.794, then the plate outside the outer
  // stiffener, 0.7125. The base as a whole is governed by the tension and shear interaction of the anchors in concrete (moment base, 0.905).
  near(at('ribWeldColumn').ratio, 0.7944, 'column weld ratio'); const own = r.checks.filter(k => /^(rib|plate)/.test(k.id)).reduce((a, b) => (b.ratio > a.ratio ? b : a)); assert.equal(own.id, 'ribWeldColumn')
  assert.equal(r.governing.id, 'anchorInteraction'); near(r.governing.ratio, 0.905, 'governing', 2e-3)
  // Concrete checks stay at strength level: the forces are raised by 1.5 and compared with φN_n of ACI 318.
  assert.ok(r.notes.some(n => /ACI 318 has no ASD method/.test(n[1]))); near(at('breakout').demand, 1.5 * T2, 'breakout demand')
})

test('small eccentricity: full bearing, panel between the flanges, I shape and HSS', () => {
  // N = −2000 kN, M = 20 kN·m: e = 10 mm < N/2 − P/(2q_max) = 300 − 90.5: Y = 600 − 2·10 = 580 mm, f_p = 2e6/(400·580) = 8.621 MPa (DG1 Eq. 4-44).
  const cases = [{ N: -2000, M: 20 }]; const fp = 2e6 / (400 * 580); const { at, value } = solve({ cases })
  near(value('plateInner', 'Y'), 580, 'Y'); near(at('bearing').demand, fp, 'f_p')
  // Inner panel: 0.12485·8.621·110² = 13 024. The DG1 cantilever is now fully loaded: 8.621·157.5²/2 = 106 923 (Eq. 4-47).
  near(at('plateInner').demand, 0.1248545 * fp * 110 ** 2, 'inner'); near(value('plateInner', 'M_{2}'), fp * 157.5 ** 2 / 2, 'full cantilever')
  // Beside the column there is no stiffener: the overhang of DG1 is always checked, n = (400 − 0.8·300)/2 = 80, M_2 = 8.621·80²/2 = 27 586.
  // Between the flanges the panel ends at the flange tips: a = 300 − 2·15 = 270, b = (300 − 10)/2 = 145, b/a = 0.5370,
  // α = 0.0602 + (0.0748 − 0.0602)·0.370 = 0.06561, M_1 = 0.06561·8.621·270² = 41 232; DG1 with a moment, λ = 1: λn' = √(300·300)/4 = 75,
  // M_3 = 8.621·75²/2 = 24 246. M_pl = max(M_2; min(M_1; M_3)) = max(27 586; 24 246) = 27 586; ratio 0.395.
  near(value('plateSide', 'b'), 145, 'panel depth'); near(value('plateSide', 'α'), 0.06561, 'α', 5e-4); near(value('plateSide', 'M_{1}'), 0.0656074 * fp * 270 ** 2, 'three-edge panel'); near(value('plateSide', "λn'"), 75, "λn' with a moment"); near(value('plateSide', 'M_{3}'), fp * 75 ** 2 / 2, 'M_3')
  near(at('plateSide').demand, fp * 80 ** 2 / 2, 'side'); near(at('plateSide').ratio, 0.3949, 'side ratio')
  // Stiffener loaded over its whole length: R_s = 8.621·135·150 = 174.57 kN, M_c = 174.57·75 = 13.09 kN·m.
  near(at('ribShear').demand, fp * 135 * 150, 'R_s'); near(at('ribFlexure').demand, fp * 135 * 150 * 75, 'M_c'); assert.ok(!solve({ cases }).has('plateTension'))
  // Strut over the welded length: l_e = min(150 + 75; 130) = 130, w_s = 116.28; φP_n = 650.55 kN; C_s = 174.57·1.118 = 195.2 kN; ratio 0.300.
  near(at('ribStrut').capacity, 650550, 'strut'); near(at('ribStrut').ratio, 0.300, 'strut ratio', 2e-3)
  // Concentric compression: λn' of DG1 Eq. 4-12 joins n. P = 2000 kN: f_p = 2e6/(400·600) = 8.333; X = 4·300·300/600²·8.333/27.625 = 0.3017;
  // λ = 2√0.3017/(1 + √0.6983) = 0.5985; λn' = 0.5985·√(300·300)/4 = 44.9 < n = 80: M_2 = 8.333·80²/2 = 26 667.
  // M_3 = 8.333·44.9²/2 = 8400 < M_1 = 0.06561·8.333·270² = 39 856: between the flanges 8400; the overhang governs with 26 667.
  const axial = solve({ cases: [{ N: -2000 }] }); near(axial.value('plateSide', "λn'"), 44.9, "λn'", 3e-3); near(axial.value('plateSide', 'M_{3}'), 8400, 'M_3', 6e-3); near(axial.at('plateSide').demand, 26666.7, 'concentric')
  // A plate as wide as the flange (B = 300): n = (300 − 240)/2 = 30, f_p = 2e6/(300·600) = 11.111, M_2 = 5000. Between the flanges:
  // X = 1·11.111/27.625 = 0.4022, λ = 2√0.4022/(1 + √0.5978) = 0.7153, λn' = 53.65, M_3 = 11.111·53.65²/2 = 15 990 < M_1 = 0.06561·11.111·270² = 53 142.
  // M_pl = max(5000; 15 990) = 15 990: the part between the flanges governs.
  const narrow = solve({ cases: [{ N: -2000 }], 'plate.B': 300 }); near(narrow.value('plateSide', 'M_{2}'), 5000, 'overhang'); near(narrow.value('plateSide', "λn'"), 53.65, "λn'", 2e-3); near(narrow.at('plateSide').demand, 15990, 'between the flanges', 3e-3)
  // HSS 300 × 300 × 10: beside the column the plate is a cantilever n = (400 − 0.95·300)/2 = 57.5: M = 8.621·57.5²/2 = 14 251.
  const hss = solve({ cases, 'column.shape': 'HSS' }); near(hss.at('plateSide').demand, fp * 57.5 ** 2 / 2, 'HSS side'); assert.match(hss.at('plateSide').label[1], /beside the column/)
  // HSS at the tension rods: the lever is to the wall face, x = 240 − 150 = 90; b_0 = min(65 + 90; 150) − max(65 − 65; −150) = 150:
  // R_n = 77 625·(150/90·(55/90)² + 4) = 77 625·4.6224 = 358.8 kN.
  near(solve({ 'column.shape': 'HSS' }).at('plateTension').capacity, 0.9 * 77625 * (150 / 90 * (55 / 90) ** 2 + 4), 'HSS strips')
})

test('plate wider than the flange: the DG1 overhang beside the column is always checked', () => {
  // Column 200 × 150 × 15 × 10 on a plate 500 × 400, a pair of stiffeners at ±60, rods M24 at s = 240; N = −1600 kN, concentric.
  // f_p = 1.6e6/(500·400) = 8.0 MPa, Y = 500 > l_s + t_f = 165. Overhang: n = (400 − 0.8·150)/2 = 140, M_2 = 8.0·140²/2 = 78 400 N·mm/mm.
  // Between the flanges: a = 200 − 30 = 170, b = (150 − 10)/2 = 70, b/a = 0.412 < 0.5: α = 0.0602, M_1 = 0.0602·8.0·170² = 13 918;
  // X = 4·200·150/350²·8.0/27.625 = 0.2837, λ = 2√0.2837/(1 + √0.7163) = 0.5769, λn' = 0.5769·√(200·150)/4 = 24.98, M_3 = 8.0·24.98²/2 = 2496.
  // M_pl = max(78 400; min(13 918; 2496)) = 78 400 against φm_n = 69 862.5: ratio 1.122, FAIL. No stiffener and no flange holds the 125 mm beyond the flange tips.
  const wide = { 'column.d': 200, 'column.bf': 150, 'plate.N': 500, 'plate.B': 400, 'stiff.layout': 'PAIR', 'stiff.g': 120, 'plate.s': 240, 'rod.d': 24, cases: [{ N: -1600 }] }
  for (const method of ['LRFD', 'ASD']) { const { at, r } = solve(wide, method); assert.equal(r.status, 'COMPUTED'); assert.equal(at('plateSide').status, 'FAIL'); assert.equal(r.verdict, 'FAIL') }
  const { at, value } = solve(wide); near(value('plateSide', 'n'), 140, 'n'); near(value('plateSide', 'M_{2}'), 78400, 'overhang'); near(value('plateSide', 'b'), 70, 'panel depth to the flange tip'); near(value('plateSide', 'M_{1}'), 0.0602 * 8 * 170 ** 2, 'panel'); near(value('plateSide', "λn'"), 24.98, "λn'", 2e-3)
  near(at('plateSide').demand, 78400, 'demand'); near(at('plateSide').ratio, 78400 / 69862.5, 'ratio'); near(at('plateSide').ratio, 1.1222, 'ratio value')
  // The unstiffened base fails beside the column as well (its m = 155 governs there: 8.0·155²/2 = 96 100, ratio 1.376): stiffeners along N do not help the overhang along B.
  const form = solve(wide).form; const plain = compute(momentBase, form).checks.find(k => k.id === 'plateBearing'); near(plain.ratio, 1.3756, 'moment base'); assert.ok(at('plateSide').ratio > 1 && plain.ratio > 1)
  assert.match(solve(wide).r.notes.map(n => n[1]).join(' '), /always checked as the cantilever n of DG1/)
})

test('a small load gives a small utilisation of the stiffener: the reaction spreads over l_e', () => {
  // M = 1 kN·m alone: Y = 540 − √(540² − 2·1e6/11050) = 0.1676 mm, R_s = 27.625·135·0.1676 = 625 N. With l_e = l_b alone the strut and
  // the weld would see f_p·b_s whatever the load. l_e = min(0.1676 + 2.5·30; 130) = 75.17 mm:
  // strut w_s = 75.17·300/335.41 = 67.23, φP_n = 0.9·310.83·67.23·20 = 376.2 kN, C_s = 0.625·1.118 = 0.699 kN: 0.0019;
  // plate weld f_z = 625/(2·75.17) = 4.16, f_x = 312.5/260 = 1.20, f_c = 4.33 N/mm: 0.0020 (the rod side governs the check with T = 1.85 kN).
  const Y = 540 - Math.sqrt(540 ** 2 - 2e6 / 11050); const Rs = 27.625 * 135 * Y; near(Y, 0.16759, 'Y'); near(Rs, 625.0, 'R_s', 2e-3)
  const one = solve({ cases: [{ M: 1 }] }); near(one.value('ribStrut', 'l_{e}'), Y + 75, 'l_e'); near(one.at('ribStrut').capacity, 0.9 * 310.8255 * ((Y + 75) * 300 / Math.hypot(150, 300)) * 20, 'strut'); near(one.at('ribStrut').ratio, 0.00186, 'strut ratio', 1e-2)
  near(one.value('ribWeldPlate', 'f_{z}'), Rs / (2 * (Y + 75)), 'f_z'); near(one.value('ribWeldPlate', 'f_{c}'), Math.hypot(Rs / (2 * (Y + 75)), Rs / 2 / 260), 'f_c'); assert.ok(one.at('ribWeldPlate').ratio < 0.01 && one.at('ribYield').ratio < 0.01)
  // Twice the load gives about twice the utilisation: 2·(75.17/75.34) = 1.996.
  const two = solve({ cases: [{ M: 2 }] }); near(two.at('ribStrut').ratio / one.at('ribStrut').ratio, 1.996, 'load dependence', 2e-3)
  // A thinner stiffener with a smaller weld no longer fails under this negligible moment.
  for (const method of ['LRFD', 'ASD']) { const thin = solve({ 'stiff.t': 16, 'stiff.wp': 10, cases: [{ M: 1 }] }, method); assert.equal(thin.at('ribStrut').status, 'PASS'); assert.equal(thin.at('ribWeldPlate').status, 'PASS'); assert.ok(thin.at('ribStrut').ratio < 0.01); assert.ok(![...thin.r.checks].some(k => /^rib/.test(k.id) && k.status === 'FAIL')) }
  assert.match(one.r.notes.map(n => n[1]).join(' '), /l_\{e\} = l_\{b\} \+ 2\.5t_\{p\}/)
})

test('uplift: only the tension side, the stiffener carries the rods next to it', () => {
  // N = +200 kN: T = 100 kN in each row (DG1 Eq. 4-67 with M = 0), r_t = 50 kN.
  const { at, has, r } = solve({ cases: [{ N: 200 }] })
  assert.ok(!has('plateInner') && !has('plateOuter') && !has('ribStrut') && !has('bearing')); assert.equal(r.verdict, 'PASS')
  near(at('plateTension').demand, 50000, 'r_t'); near(at('plateTension').ratio, 50000 / 313652, 'plate')
  // Middle stiffener: V_t = 2·50 = 100 kN, M_t = 100·90 = 9.0 kN·m. Column weld: f_v = 100e3/560 = 178.6, f_m = 3·9e6/280² = 344.4, f_r = 387.9 N/mm.
  near(at('ribShear').demand, 100000, 'V_t'); near(at('ribFlexure').demand, 9e6, 'M_t'); near(at('ribWeldColumn').demand, Math.hypot(178.571, 344.388), 'column weld')
  // Plate weld: normal force over the 45° strip of 110 mm, f_t = 100e3/(2·110) = 454.5 N/mm, with the horizontal force that balances
  // the moment of the rods, H_t = 100·90/300 = 30 kN, f_xt = 30e3/(2·130) = 115.4 N/mm: f_tr = 469.0 N/mm. Base metal: 2·max(178.6; 115.4) = 357.1 N/mm.
  const { value } = solve({ cases: [{ N: 200 }] }); near(value('ribWeldPlate', 'H_{t}'), 30000, 'H_t'); near(value('ribWeldPlate', 'f_{xt}'), 115.385, 'f_xt')
  near(at('ribWeldPlate').demand, Math.hypot(454.545, 115.385), 'plate weld'); near(at('ribWeldPlate').demand, 468.96, 'plate weld value'); near(at('ribBase').demand, 357.14, 'base metal')
  // A lower stiffener (h_s = 200) needs a larger horizontal force: H_t = 100·90/200 = 45 kN, f_xt = 173.1, f_tr = √(454.5² + 173.1²) = 486.4 N/mm (+7 %).
  // Base metal: h_e = 180, f_v = 100e3/360 = 277.8 > f_xt: 2·277.8 = 555.6 N/mm; the line of the check prints f_xt as well.
  const low = solve({ 'stiff.h': 200, cases: [{ N: 200 }] }); near(low.value('ribWeldPlate', 'f_{xt}'), 173.08, 'f_xt of the low stiffener'); near(low.at('ribWeldPlate').demand, 486.4, 'low stiffener', 2e-4); near(low.at('ribBase').demand, 555.56, 'base metal of the low stiffener')
  assert.match(low.at('ribBase').steps.find(q => q.label === '2f').formula, /f_\{xt\}/)
})

test('layouts: one stiffener on the web axis, a pair, and the rods they carry', () => {
  const input = change => { const form = defaults(stiffenedBase); for (const [k, v] of Object.entries(change)) write(form, k, v); return toInput(stiffenedBase, form) }
  assert.deepEqual(ribsOf(input({})), [-130, 0, 130]); assert.deepEqual(ribsOf(input({ 'stiff.layout': 'PAIR' })), [-130, 130]); assert.deepEqual(ribsOf(input({ 'stiff.layout': 'WEB', 'stiff.g': null })), [0])
  // One stiffener at y = 0: the rod at 65 has the flange strip (150/97.5) and one stiffener strip (110/55):
  // R_n = 77 625·(1.5385·(55/97.5)² + 2) = 77 625·2.4896 = 193.25 kN.
  const web = solve({ 'stiff.layout': 'WEB' }); near(web.at('plateTension').capacity, 0.9 * 77625 * (150 / 97.5 * (55 / 97.5) ** 2 + 2), 'one stiffener'); near(web.at('plateTension').capacity, 173927, 'one stiffener, value'); assert.ok(!web.has('plateInner'))
  // Outside it the strip from the stiffener would span c_1 = 200 − 10 = 190: M_1 = 27.625·190²/2 = 498 631 > DG1 cantilever 204 078, which governs and fails.
  near(web.value('plateOuter', 'M_{1}'), 27.625 * 190 ** 2 / 2, 'strip from the stiffener'); near(web.at('plateOuter').demand, 204078, 'DG1 governs'); assert.equal(web.at('plateOuter').status, 'FAIL'); assert.equal(web.r.verdict, 'FAIL')
  // Its bearing share: 2·min(190; 150) + 20 = 320 mm.
  near(web.value('ribShear', 'b_{s}'), 320, 'b_s of a single stiffener')
  // Pair at ±130: panel a = 260 − 20 = 240, b/a = 0.625, α = 0.0748 + (0.0872 − 0.0748)·0.25 = 0.0779, M_1 = 0.0779·27.625·240² = 123 954.
  const pair = solve({ 'stiff.layout': 'PAIR' }); near(pair.value('plateInner', 'α'), 0.0779, 'α of the pair'); near(pair.at('plateInner').demand, 0.0779 * 27.625 * 240 ** 2, 'pair panel'); near(pair.value('ribShear', 'b_{s}'), 120 + 60 + 20, 'b_s of the pair')
  // Strips of a rod: four rods at s = 80 (y = ±40, ±120) with a pair at ±80 between them.
  const i = input({ 'stiff.layout': 'PAIR', 'stiff.g': 160, 'stiff.t': 10, 'plate.rods': 4, 'plate.s': 80, 'rod.d': 20 })
  // Rod at 120: reach 40 towards the rod at 40 and 97.5 outwards; flange strip min(120 + 97.5; 150) − max(120 − 40; −150) = 150 − 80 = 70;
  // stiffener at 80: e = 40 − 5 = 35, b = min(35; 60) + min(35; 90) = 70.
  assert.deepEqual(stripsOf(i, 120), [{ e: 97.5, b: 70, rib: null, reach: [40, 97.5] }, { e: 35, b: 70, rib: 80 }])
  // Rod at 40: flange strip 40 + 40; the stiffener at 80 on its right; on its left the next stiffener is beyond the rod at −40.
  assert.deepEqual(stripsOf(i, 40), [{ e: 97.5, b: 80, rib: null, reach: [40, 40] }, { e: 35, b: 70, rib: 80 }])
  // The strips are symmetric about the web axis.
  assert.equal(stripsOf(i, -120)[0].b, 70); assert.equal(stripsOf(i, -40)[0].b, 80)
})

test('rods beyond the flange tips: the flange strip counts only the width that faces the flange', () => {
  const input = change => { const form = defaults(stiffenedBase); for (const [k, v] of Object.entries(change)) write(form, k, v); return toInput(stiffenedBase, form) }
  // Rods at ±180 on a 300 mm flange (tips at ±150), x = 97.5: the 45° strip runs from 82.5 to 277.5, of which 82.5 to 150 faces the flange: b_0 = 67.5.
  const wide = input({ 'stiff.layout': 'PAIR', 'stiff.g': 200, 'plate.B': 500, 'plate.s': 360 }); assert.equal(stripsOf(wide, 180)[0].b, 67.5); assert.equal(stripsOf(wide, -180)[0].b, 67.5)
  // Milder: b_f = 200 (tips at ±100), one stiffener on the web axis, rods at ±140: strip from 42.5 to 237.5, 57.5 mm faces the flange.
  assert.equal(stripsOf(input({ 'column.bf': 200, 'stiff.layout': 'WEB', 'plate.s': 280 }), 140)[0].b, 57.5)
  // Rods at ±300, 150 mm beyond the flange tips (B = 700, pair at ±100, N = +320 kN, r_t = 320/4 = 80 kN): the 45° strip 202.5 to 397.5 meets no flange, b_0 = 0.
  // Only the strip to the stiffener at 100 is left: e = 200 − 10 = 190, b = min(190; 60) + min(190; 90) = 150:
  // R_n = 77 625·150/190 = 61.28 kN, φR_n = 55.15 kN; ratio 80/55.15 = 1.45, FAIL.
  const far = { 'plate.B': 700, 'stiff.layout': 'PAIR', 'stiff.g': 200, 'plate.s': 600, cases: [{ N: 320 }] }; assert.equal(stripsOf(input(far), 300)[0].b, 0)
  const { at, value, r } = solve(far); near(value('plateTension', 'b_{0}'), 0, 'b_0'); near(at('plateTension').capacity, 0.9 * 77625 * 150 / 190, 'only the stiffener strip'); near(at('plateTension').ratio, 1.4505, 'ratio'); assert.equal(at('plateTension').status, 'FAIL'); assert.equal(r.verdict, 'FAIL')
  // Four rods at s = 220 with one stiffener on the web axis: the outer rods at ±330 have no flange in reach (232.5 > 150) and the inner rods lie
  // between them and the stiffener: no load path, the check asks for a review instead of a number.
  const none = solve({ 'plate.B': 800, 'stiff.layout': 'WEB', 'plate.rods': 4, 'plate.s': 220, cases: [{ N: 320 }] }); assert.equal(none.r.status, 'COMPUTED'); assert.equal(none.at('plateTension').status, 'REVIEW'); assert.match(none.at('plateTension').reason[1], /beyond the flange tip/)
})

test('stiffener finished to bear: contact bearing replaces the weld force', () => {
  const { at, value } = solve({ 'stiff.fit': true }); const Rs = 27.625 * 135 * 57.34332
  // J7 over the contact length l_e = 130 mm: R_n = 1.8·345·20·130 = 1614.6 kN, φ = 0.75: 1210.95 kN; ratio 213.85/1210.95 = 0.177.
  near(at('ribBearing').capacity, 0.75 * 1.8 * 345 * 20 * 130, 'contact bearing'); near(at('ribBearing').ratio, Rs / 1210950, 'ratio'); near(at('ribBearing').ratio, 0.1766, 'value')
  // The welds keep the horizontal force of the strut, f_x = 411.3 N/mm (combination 1); combination 2 governs with its rods:
  // V_t = 95.81 kN on the middle stiffener, f_t = 95 805/(2·110) = 435.5, H_t = 95.81·90/300 = 28.74 kN, f_xt = 110.5, f_tr = 449.3 N/mm.
  assert.equal(value('ribWeldPlate', 'f_{z}'), 0); near(at('ribWeldPlate').demand, Math.hypot(95805.2 / 220, 95805.2 * 90 / 300 / 260), 'weld'); near(at('ribWeldPlate').demand, 449.3, 'weld value', 2e-4); assert.ok(!solve().has('ribBearing'))
})

test('plate coefficients: the table follows the Lévy series of a plate on three simple supports with one free edge', () => {
  // w = Σ sin(αx)·[w_p + (A + B·αy)·e^(−αy) + (C + D·α(y − b))·e^(α(y − b))], α = mπ/a, w_p = 4q/(mπ·α⁴·D) for odd m.
  // y = 0 simply supported: w = 0, w'' = 0. y = b free: w'' − ν·α²·w = 0, w''' − (2 − ν)·α²·w' = 0. M_x at (a/2, b) = Σ (α²·w − ν·w'')·sin(mπ/2).
  const nu = 0.3
  const solve4 = (A, r) => { const n = 4; const M = A.map((row, k) => [...row, r[k]]); for (let c = 0; c < n; c++) { let p = c; for (let k = c + 1; k < n; k++) if (Math.abs(M[k][c]) > Math.abs(M[p][c])) p = k; [M[c], M[p]] = [M[p], M[c]]; for (let k = c + 1; k < n; k++) { const f = M[k][c] / M[c][c]; for (let j = c; j <= n; j++) M[k][j] -= f * M[c][j] } } const x = Array(n).fill(0); for (let c = n - 1; c >= 0; c--) x[c] = (M[c][n] - M[c].slice(c + 1, n).reduce((s, v, j) => s + v * x[c + 1 + j], 0)) / M[c][c]; return x }
  // Each basis function with its derivatives divided by α^k.
  const basis = (al, b, y) => { const e1 = Math.exp(-al * y); const e2 = Math.exp(al * (y - b)); const t = al * y; const s = al * (y - b); return [[e1, -e1, e1, -e1], [t * e1, e1 * (1 - t), e1 * (t - 2), e1 * (3 - t)], [e2, e2, e2, e2], [s * e2, e2 * (1 + s), e2 * (2 + s), e2 * (3 + s)]] }
  const edgeMoment = b => { let M = 0; for (let m = 1; m < 400; m += 2) { const al = m * Math.PI; const wp = 4 / (m * Math.PI) / al ** 4; const g0 = basis(al, b, 0); const gb = basis(al, b, b)
    const c = solve4([g0.map(g => g[0]), g0.map(g => g[2]), gb.map(g => g[2] - nu * g[0]), gb.map(g => g[3] - (2 - nu) * g[1])], [-wp, 0, nu * wp, 0])
    const Y = c.reduce((s, v, k) => s + v * gb[k][0], 0); const Y2 = c.reduce((s, v, k) => s + v * gb[k][2], 0); M += al ** 2 * (wp + Y - nu * Y2) * Math.sin(m * Math.PI / 2) } return M }
  // Known values of the textbooks: 0.060 at b/a = 0.5, 0.112 at 1 and 0.133 for a long plate.
  near(edgeMoment(0.5), 0.060, 'b/a = 0.5', 5e-3); near(edgeMoment(1), 0.112, 'b/a = 1', 5e-3); near(edgeMoment(8), 0.133, 'long plate', 5e-3)
  for (const [ratio, alpha] of ALPHA) { const exact = edgeMoment(ratio); assert.ok(alpha >= exact * 0.9995 && alpha <= exact * 1.002, `table at ${ratio}: ${alpha} against ${exact}`); assert.equal(alphaOf(ratio), alpha) }
  // Between the rows the straight line stays within 0.5 % below the curve; outside the table the value is on the safe side.
  for (const ratio of [0.55, 0.65, 0.75, 0.95, 1.1, 1.3, 1.5, 1.7, 2.5]) { const exact = edgeMoment(ratio); assert.ok(alphaOf(ratio) >= exact * 0.995 && alphaOf(ratio) <= exact * 1.005, `interpolation at ${ratio}`) }
  assert.equal(alphaOf(0.2), 0.0602); assert.ok(edgeMoment(0.2) < 0.0602 && edgeMoment(0.4) < 0.0602); assert.equal(alphaOf(6), 0.133); assert.ok(edgeMoment(6) <= 0.133)
})

test('geometry that cannot be built is reported by field', () => {
  const errors = change => { const { r } = solve(change); assert.equal(r.status, 'INPUT_REQUIRED', JSON.stringify(change)); return r.missing }
  assert.deepEqual(errors({ 'plate.edge': 200 }), ['plate.edge']) // rods inside the column depth
  assert.deepEqual(errors({ 'plate.edge': 140 }), ['plate.edge']) // rod axis 10 mm from the flange face: the shank cuts the flange
  assert.deepEqual(errors({ 'stiff.g': 300 }), ['stiff.g']) // stiffeners beyond the flange tips
  assert.deepEqual(errors({ 'plate.s': 260 }), ['stiff.g']) // rods on the outer stiffeners
  assert.deepEqual(errors({ 'plate.rods': 3 }), ['stiff.g', 'stiff.layout']) // rods on all three stiffeners
  assert.deepEqual(errors({ 'plate.rods': 3, 'plate.s': 60, 'rod.d': 16 }), ['stiff.layout']) // a rod on the web axis
  assert.deepEqual(errors({ 'stiff.h': 20 }), ['stiff.h', 'stiff.ht']); assert.deepEqual(errors({ 'stiff.ht': 320 }), ['stiff.ht'])
  assert.deepEqual(errors({ 'plate.B': 280 }), ['plate.B']); assert.deepEqual(errors({ 'conc.N': 500, 'conc.B': 300 }), ['conc.N', 'conc.B'])
  assert.deepEqual(errors({ 'plate.N': 330, 'plate.edge': 5 }), ['plate.edge', 'plate.N']) // l_s = 15 mm, shorter than the clip
  assert.deepEqual(errors({ 'stiff.layout': 'PAIR', 'stiff.g': 20, 'plate.s': 200 }), ['stiff.g']) // the two stiffeners overlap
  assert.deepEqual(errors({ 'stiff.t': null }), ['stiff.t']); assert.deepEqual(errors({ 'stiff.g': null }), ['stiff.g'])
  // A hidden spacing may be empty.
  assert.equal(solve({ 'stiff.layout': 'WEB', 'stiff.g': null }).r.status, 'COMPUTED')
})

test('detailing: stiffener slenderness, weld sizes, and the notes say what the model is', () => {
  const { r } = solve(); const rule = (res, id) => res.detail.find(d => d.id === id)
  // l_s/t_s = 150/20 = 7.5 ≤ 0.45√(200000/345) = 10.83 (Table B4.1a, other unstiffened elements).
  near(rule(r, 'ribSlender').value, 7.5, 'slenderness'); near(rule(r, 'ribSlender').limit, 10.835, 'limit'); assert.equal(rule(r, 'ribSlender').status, 'PASS')
  // Room for the nut: rod centre to the nearest face, min(90; 65 − 10) = 55 ≥ d_a = 30; an M56 rod does not fit.
  near(rule(r, 'rodClear').value, 55, 'clearance'); assert.equal(rule(r, 'rodClear').limit, 30); assert.equal(rule(solve({ 'rod.d': 56 }).r, 'rodClear').status, 'FAIL')
  const thin = solve({ 'stiff.t': 12 }).r; assert.equal(rule(thin, 'ribSlender').status, 'FAIL'); assert.equal(thin.verdict, 'FAIL')
  // Table J2.4: 6 mm at least for a 15 mm flange and 8 mm for 20 mm on 30 mm; a 5 mm fillet fails.
  assert.equal(rule(r, 'ribWeldColumn-min').limit, 6); assert.equal(rule(r, 'ribWeldPlate-min').limit, 8); assert.equal(rule(solve({ 'stiff.wc': 5 }).r, 'ribWeldColumn-min').status, 'FAIL')
  const notes = r.notes.map(n => n[1]).join(' ')
  assert.match(notes, /Design Guide 1 gives no formula for stiffened base plates/); assert.match(notes, /Lévy series/); assert.match(notes, /Not checked: the column flange and web/); assert.match(notes, /45° cantilever strips/); assert.match(notes, /stiffest strip yields/); assert.match(notes, /model of this calculator, not in DG1/); assert.match(notes, /secondary source/)
  assert.match(solve({ 'column.shape': 'HSS' }).r.notes.map(n => n[1]).join(' '), /HSS wall/)
  // A moment too large for the plate is reported as in the moment base.
  const big = solve({ cases: [{ N: -100, M: 2000 }] }); assert.equal(big.at('equilibrium').status, 'FAIL'); assert.ok(!big.has('ribShear'))
  // The other checks are those of the moment base with the same input.
  const same = compute(momentBase, { ...solve().form }); for (const id of ['equilibrium', 'rodTension', 'breakout', 'pullout', 'flangeWeld', 'rodCombined', 'anchorInteraction']) near(solve().at(id).ratio, same.checks.find(k => k.id === id).ratio, id, 1e-9)
})

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
function inspect(form, name) {
  const r = compute(stiffenedBase, form); assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason); assert.ok(Array.isArray(k.label) && k.label[0] && k.label[1], `${name} ${k.id}: label`)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`); for (const t of [s.label, s.formula, s.clause].flat()) assert.ok(!/—/.test(t ?? ''), 'no em-dash') }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(n => { english(n); assert.ok(!/—/.test(n.join(''))) })
  for (const vi of [true, false]) { const f = stiffenedBase.figure(toInput(stiffenedBase, form), r, vi); assert.ok(f.shapes.length > 20 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); if (!vi) f.shapes.forEach(s => english(s[2])) }
  return r
}
test('every option, both methods, all editions: printed lines equal the values used, English has no Vietnamese', () => {
  const c = stiffenedBase; english(c.title); english(c.scope); english(c.basis); assert.equal(c.id, 'stiffened_base')
  for (const f of fieldsOf(c)) { english(f.label); for (const o of f.options ?? []) english(o[2]) }
  for (const method of ['LRFD', 'ASD']) {
    const base = defaults(c); base.method = method; assert.equal(inspect(base, method).verdict, 'PASS')
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(c)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const form = structuredClone(base); write(form, f.key, !f.value); inspect(form, `${method} ${f.key}=${!f.value}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(c, form).status, 'INPUT_REQUIRED', `${f.key} empty`) }
    }
    for (const [k, , unit] of c.loads) for (const v of [-50, 0, 80, -3000, 400]) { const form = structuredClone(base); form.cases[0][k] = v; inspect(form, `${method} ${k}=${v} ${unit}`) }
    for (const change of [{ 'column.shape': 'HSS', 'stiff.layout': 'PAIR' }, { 'column.shape': 'HSS', 'stiff.fit': true }, { 'stiff.layout': 'WEB', 'plate.rods': 4, 'plate.s': 70, 'rod.d': 16 }, { 'stiff.c': 0, 'stiff.ht': 300 }, { 'plate.B': 600, 'conc.grout': 0 }, { 'column.shape': 'HSS', 'column.tf': null, 'stiff.layout': 'WEB', 'stiff.g': null }]) { const form = structuredClone(base); for (const [k, v] of Object.entries(change)) write(form, k, v); inspect(form, `${method} ${JSON.stringify(change)}`) }
  }
  assert.ok(fieldsOf(c).every(f => read(defaults(c), f.key) !== undefined))
})
test('a larger load never lowers a utilisation', () => {
  for (const [change, factor] of [[{}, 2], [{}, 1.3], [{ 'stiff.fit': true }, 2], [{ 'column.shape': 'HSS' }, 1.5], [{ cases: [{ N: -900, M: 40, V: 20 }] }, 2], [{ cases: [{ N: -900, M: 40, V: 20 }] }, 1.2], [{ cases: [{ N: 150, M: 30, V: 20 }] }, 2], [{ cases: [{ N: -300, M: 60 }] }, 3]]) for (const method of ['LRFD', 'ASD']) {
    const one = solve(change, method); const form = structuredClone(one.form); for (const c of form.cases) for (const [k] of stiffenedBase.loads) c[k] *= factor
    const two = compute(stiffenedBase, form)
    for (const k of one.r.checks) { const q = two.checks.find(x => x.id === k.id); if (q && k.ratio !== null && q.ratio !== null) assert.ok(q.ratio >= k.ratio - 1e-9, `${JSON.stringify(change)} ×${factor} ${method} ${k.id}: ${k.ratio} then ${q.ratio}`) }
  }
})

test('2D figure: elevation and plan with the key dimensions', () => {
  const { r, form } = solve(); const f = stiffenedBase.figure(toInput(stiffenedBase, form), r, false); const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2])
  for (const t of ['h_{s} = 300', 'l_{s} = 150', 'N = 600', 'B = 400', 'g_{s} = 260', 'h_{ef} = 450', 'c = 20', 'a_{e} = 60', 's = 130', 'Elevation', 'Plan (shaded: bearing area)']) assert.ok(texts.includes(t), t)
  // The embedment is drawn to scale: the rod below the plate is as long as h_ef at the scale of the stiffener, up to 500 mm; a longer rod
  // is cut short with a break mark (two short lines on each rod) and keeps its true h_ef in the label.
  const drawn = hef => { const form2 = defaults(stiffenedBase); write(form2, 'rod.hef', hef); write(form2, 'conc.h', 1000); const g = stiffenedBase.figure(toInput(stiffenedBase, form2), null, false); const span = s => { const ys = [...s[1].d.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map(m => Number(m[2])); return Math.max(...ys) - Math.min(...ys) }
    const rod = g.shapes.find(s => s[0] === 'path' && s[1].stroke === '#b0673a' && s[1]['stroke-width'] === 3); const rib = g.shapes.find(s => s[0] === 'path' && s[1].fill === '#8fb0cf')
    return { ratio: span(rod) / span(rib), marks: g.shapes.filter(s => s[0] === 'path' && s[1]['stroke-width'] === 1.2).length, label: g.shapes.some(s => s[2] === `h_{ef} = ${hef}`) } }
  // Rod from 1.5d_a = 45 above the plate to h_ef below plate and grout (30 + 40): (45 + 70 + h_ef)/h_s.
  near(drawn(300).ratio, (115 + 300) / 300, 'h_ef = 300 to scale', 0.02); near(drawn(450).ratio, (115 + 450) / 300, 'h_ef = 450 to scale', 0.02); assert.equal(drawn(450).marks, 0); assert.ok(drawn(450).label)
  near(drawn(700).ratio, (115 + 500) / 300, 'h_ef = 700 cut at 500', 0.02); assert.equal(drawn(700).marks, 4); assert.ok(drawn(700).label)
  // No clip, one rod per row: neither a clip label nor a spacing dimension.
  const bare = (() => { const form2 = defaults(stiffenedBase); write(form2, 'stiff.c', 0); return stiffenedBase.figure(toInput(stiffenedBase, form2), null, false).shapes.map(s => s[2]) })(); assert.ok(!bare.some(t => /^c = /.test(t ?? '')))
  assert.ok(texts.some(t => /600 × 400 × 30, 4 M30, 6 stiffeners, thickness 20/.test(t)))
  // Six stiffeners in plan, two in elevation; each pair of rods is drawn; the proportions follow the input.
  const count = g => { const form2 = defaults(stiffenedBase); write(form2, 'stiff.layout', g); return stiffenedBase.figure(toInput(stiffenedBase, form2), null, true).shapes.length }
  assert.equal(count('THREE') - count('PAIR'), 2); assert.equal(count('PAIR') - count('WEB'), 2 + 2) // two stiffeners and the g_s dimension (a line and its text)
  // The stiffener keeps its proportions h_s/l_s: 300/150 = 2 and 200/150 = 1.33.
  const shape = h => { const form2 = defaults(stiffenedBase); write(form2, 'stiff.h', h); const g = stiffenedBase.figure(toInput(stiffenedBase, form2), null, false); const rib = g.shapes.find(s => s[0] === 'path' && s[1].fill === '#8fb0cf'); const pts = [...rib[1].d.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)]; const span = n => { const v = pts.map(m => Number(m[n])); return Math.max(...v) - Math.min(...v) }; return span(2) / span(1) }
  near(shape(300), 2, 'h_s/l_s = 2', 0.02); near(shape(200), 200 / 150, 'h_s/l_s = 1.33', 0.02)
  assert.ok(stiffenedBase.figure(toInput(stiffenedBase, form), r, true).shapes.some(s => s[2] === 'Mặt đứng'))
})

test('3D model: stiffeners, welds and dimensions follow the input and draw in every view', () => {
  const input = (change = {}) => { const form = defaults(stiffenedBase); for (const [k, v] of Object.entries(change)) write(form, k, v); return toInput(stiffenedBase, form) }
  const faces = scene => scene.items.filter(i => i.fill).length; const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  for (const vi of [true, false]) for (const change of [{}, { 'column.shape': 'HSS' }, { 'stiff.layout': 'WEB', 'stiff.g': null }, { 'stiff.layout': 'PAIR' }, { 'stiff.c': 0 }, { 'column.tf': null, 'column.shape': 'HSS' }, { 'conc.grout': 0 }]) {
    const [model] = model3d(input(change), vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length >= 4 && model.scene.legend.length >= 5, JSON.stringify(change))
    for (const view of [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]) { const f = draw(model.scene, { ...model.view, ...view }); assert.ok(f.shapes.length > 50 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), `${JSON.stringify(change)} ${JSON.stringify(view)}`) }
    assert.ok(!/NaN|undefined/.test(model.scene.legend.join())); if (!vi) model.scene.legend.forEach(english)
  }
  // Each stiffener is a prism of five corners (seven faces); without a clip it has four corners (six faces).
  const base = faces(MODELS.moment_base(input(), false)[0].scene); const three = faces(model3d(input(), false)[0].scene)
  assert.equal(three - base, 6 * 7); assert.equal(three - faces(model3d(input({ 'stiff.layout': 'PAIR' }), false)[0].scene), 2 * 7); assert.equal(faces(model3d(input({ 'stiff.layout': 'WEB' }), false)[0].scene) - base, 2 * 7); assert.equal(faces(model3d(input({ 'stiff.c': 0 }), false)[0].scene) - base, 6 * 6)
  // The stiffeners end at the plate edge and the model keeps the concrete block as its plan.
  const scene = model3d(input({ 'stiff.h': 700 }), false)[0].scene; const top = Math.max(...scene.items.filter(i => i.fill === '#8fb0cf').flatMap(i => i.points.map(p => p[2]))); assert.equal(top, 40 + 30 + 700); assert.equal(Math.round(extent(scene, 0)), 1300)
  const [model] = model3d(input(), false); assert.match(model.title, /stiffened column base/); assert.match(model.scene.legend.join(' | '), /6 stiffeners 150 × 300 × 20/); assert.ok(model.scene.dims.some(d => d.text === 'h_{s} = 300') && model.scene.dims.some(d => d.text === 'l_{s} = 150') && model.scene.dims.some(d => d.text === 'g_{s} = 260'))
  assert.match(model3d(input(), true)[0].scene.legend.join(' | '), /6 sườn 150 × 300 × 20/); assert.ok(model.scene.items.filter(i => i.line && i.color === '#c0392b').length >= 24)
  // Hidden or empty fields never give an invalid number.
  const empty = input({ 'stiff.layout': 'WEB', 'stiff.g': null, 'stiff.h': null, 'stiff.t': null }); assert.ok(!/NaN/.test(JSON.stringify(draw(model3d(empty, false)[0].scene, {}).shapes)))
})

test('the report is complete in both languages', () => {
  for (const method of ['LRFD', 'ASD']) for (const locale of ['vi', 'en']) {
    const form = defaults(stiffenedBase); form.method = method; const report = buildModuleReport({ calculator: stiffenedBase, form, locale }); const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${method} ${locale}`); assert.ok(!/—/.test(JSON.stringify(report.blocks.filter(b => !/Kết luận|Summary/.test(b.heading)).map(b => b.lines.filter(l => l.kind !== 'table')))), 'no em-dash in the text')
    if (locale === 'en') { assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined); assert.match(report.title, /Stiffened column base/); assert.match(text, /Design Guide 1, Base Plate and Anchor Rod Design/); assert.match(text, /ACI 318-19/) }
    else assert.match(report.title, /Chân cột có sườn/)
    assert.ok(report.blocks.flatMap(b => b.lines).filter(l => l.kind === 'figure').length >= 1)
    // Every group of checks has a heading in the report.
    assert.ok(groupsOf(compute(stiffenedBase, form)).every(g => GROUP_TEXT[g]))
  }
})
