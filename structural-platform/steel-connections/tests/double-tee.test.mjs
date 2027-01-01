/**
 * Double-tee (T-stub) bolted moment connection: hand calculations of the default case, the branches, the geometry errors,
 * the figures and the report.
 *
 * DEFAULT CASE (N, mm, MPa). Beam 450 × 200 × 14 × 9, column 400 × 300 × 20 × 12, k = 30, A_g = 16 000, all steel F_y = 345, F_u = 450.
 * Tees: depth 410, T-flange b_ft = 220 × t_ft = 28, stem t_st = 16, width W_T = 280. Tension bolts 2 rows × 2 M24 10.9 (N),
 * g_tb = 120 across the stem, g_ic = 140 across the column web. Shear bolts 4 rows × 2 M24 at s_vb = 75, g_vb = 110,
 * S_1 = 85 from the column face, beam setback 40. Shear plate 10 × 230, 3 M24 at 75, 85 from the column face, edge 40, fillets 6, F_EXX = 482.
 * M = 180 kN·m, V = 150 kN.
 *
 * Bolt M24 10.9: A_b = π·24²/4 = 452.389; F_nv = 0.45·1000 = 450; F_nt = 0.75·1000 = 750; hole 27; deducted 27 + 2 = 29.
 * Force of one tee: F = 180e6/(450 + 16) = 386 266 (tension and compression side, N = 0). L_vb = 3·75 = 225.
 * Layout: stem end distance 410 − 85 − 225 = 100; beam flange end distance 85 − 40 = 45; free stem length 85 − 28 = 57.
 *
 * 1 beamFlexure (F13.1): A_fg = 200·14 = 2800; A_fn = 2800 − 2·29·14 = 1988; F_u·A_fn = 894 600 < Y_t·F_y·A_fg = 1.0·345·2800 = 966 000
 *   (F_y/F_u = 0.767 ≤ 0.8). I = 200·450³/12 − 191·422³/12 = 322 589 453; S = 2I/450 = 1 433 731;
 *   M_n = 450·1988/2800·1 433 731 = 458 077 023 ≤ F_y·Z; φM_n = 412 269 321. LRFD ratio 180e6/412.27e6 = 0.4366.
 * 2 flangeBolts (J3.6, J3.10): r_nv = 450·452.389 = 203 575.
 *   stem t = 16: end l_c = 100 − 13.5 = 86.5: min(1.2·86.5·16·450; 2.4·24·16·450 = 414 720) = 414 720; inner l_c = 48: 414 720.
 *   beam flange t = 14: end l_c = 45 − 13.5 = 31.5: 1.2·31.5·14·450 = 238 140; inner 1.2·48·14·450 = 362 880. Shear governs every bolt.
 *   R_n = 2·4·203 575 = 1 628 602; φR_n = 1 221 451; R_n/Ω = 814 301.
 * 3 Whitmore width (Manual Part 9; AISC 358-16 Eq. 13.6-12): min(280; 110 + 2·225·tan30° = 369.8) = 280. A_g = 280·16 = 4480.
 *   stemYield (J4.1): 345·4480 = 1 545 600; φ = 0.9: 1 391 040; /1.67: 925 509.
 * 4 stemRupture (J4.1): A_n = (280 − 58)·16 = 3552 ≤ 0.85·4480 = 3808; R_n = 450·3552 = 1 598 400; φ = 0.75: 1 198 800.
 * 5 stemBlock (J4.3): l_v = 100 + 225 = 325; A_gv = 2·325·16 = 10 400; A_nv = 2·(325 − 3.5·29)·16 = 7152;
 *   A_nt between the lines = (110 − 29)·16 = 1296 (outside: 2·(85 − 14.5)·16 = 2256, larger);
 *   R_n = min(0.6·450·7152 = 1 931 040; 0.6·345·10 400 = 2 152 800) + 450·1296 = 2 514 240; φ: 1 885 680.
 * 6 flangeBlock: l_v = 45 + 225 = 270; A_gv = 2·270·14 = 7560; A_nv = 2·(270 − 101.5)·14 = 4718; A_nt = 2·(45 − 14.5)·14 = 854;
 *   R_n = min(1 273 860; 1 564 920) + 450·854 = 1 658 160; φ: 1 243 620.
 * 7 stemCompression (J4.4; K = 0.75 and L = S_1 − t_ft of AISC 358-16 Eq. 13.6-44): KL/r = 0.75·57·√12/16 = 9.26 ≤ 25:
 *   P_n = F_y·A_g = 1 545 600; φ: 1 391 040.
 * 8 tensionBolts (J3.6): T = 386 266/4 = 96 566; r_nt = 750·452.389 = 339 292; φ: 254 469; /Ω = 169 646.
 * 9 teePrying (Manual Part 9): b = (120 − 16)/2 = 52; b' = 52 − 12 = 40; a = (220 − 120)/2 = 50; a' = min(50; 1.25·52 = 65) + 12 = 62;
 *   ρ = 40/62 = 0.64516; p = min(140/2; 52) + min((280 − 140)/2; 52) = 104; δ = 1 − 27/104 = 0.74038;
 *   LRFD: t_c² = 4·254 469·40/(0.9·104·450) = 966.64, t_c = 31.091; α' = (966.64/784 − 1)/(0.74038·1.64516) = 0.1913, between 0 and 1;
 *   T_avail = B·(t/t_c)²·(1 + δα') = 254 469·(784/966.64)·(1 + 0.74038·0.1913) = 235 614. Ratio 96 566/235 614 = 0.4099.
 *   ASD: t_c² = 4·1.67·169 646·40/(104·450) = 968.58; α' = 0.1933; T_avail = 169 646·(784/968.58)·1.14311 = 156 968.
 * 10 T-flange in shear beside the stem, F/2 = 193 133 each side: yield (J4.2) 0.6·345·280·28 = 1 622 880 (φ = 1);
 *   rupture 0.6·450·(280 − 58)·28 = 1 678 320, φ: 1 258 740.
 * 11 columnPrying: b = (140 − 12)/2 = 64; b' = 52; a = min((300 − 140)/2 = 80; (280 − 140)/2 = 70) = 70; a' = min(70; 80) + 12 = 82;
 *   ρ = 52/82 = 0.63415; p = min(120; 2·64) = 120; δ = 1 − 27/120 = 0.775; t_c² = 4·254 469·52/(0.9·120·450) = 1089.09, t_c = 33.001;
 *   α' = (1089.09/400 − 1)/(0.775·1.63415) = 1.360 > 1; T_avail = 254 469·(400/1089.09)·1.775 = 165 894. Ratio 0.5821, governs.
 *   ASD: t_c² = 4·1.67·169 646·52/(120·450) = 1091.26; T_avail = 169 646·(400/1091.26)·1.775 = 110 375. Ratio 0.8749.
 * 12 colFlange (J10.1): 6.25·345·20² = 862 500; φ = 0.9: 776 250.
 * 13 colYieldC (J10.2), l_b = t_st = 16: 345·12·(5·30 + 16) = 687 240 (φ = 1). With N = 0 the tension side has the same value and is not repeated.
 * 14 colCripple (J10.3): 0.8·12²·[1 + 3·(16/400)·(12/20)^1.5]·√(200 000·345·20/12) = 115.2·1.055771·10 723.8 = 1 304 281; φ: 978 211.
 * 15 panelZone (J10.6): V = 180e6/(450 + 16) − 0 = 386 266; R_n = 0.6·345·400·12 = 993 600; φ = 0.9: 894 240.
 * 16 webBolts, single shear: plate t = 10, end l_c = 40 − 13.5 = 26.5: 1.2·26.5·10·450 = 143 100; inner bolts: shear 203 575
 *   (bearing 1.2·48·10·450 = 259 200, web 1.2·48·9·450 = 233 280). R_n = 143 100 + 2·203 575 = 550 250; φ: 412 688.
 * 17 shear plate: yield 0.6·345·230·10 = 476 100; rupture 0.6·450·(230 − 87)·10 = 386 100, φ: 289 575;
 *   block: A_gv = 190·10 = 1900; A_nv = (190 − 2.5·29)·10 = 1175; A_nt = (40 − 14.5)·10 = 255: 317 250 + 114 750 = 432 000, φ: 324 000;
 *   weld (J2.4): 0.6·482·0.70711·6·2·230 = 564 407, φ: 423 305.
 * 18 beamShear (G2.1): 0.6·345·450·9 = 838 350, φ = 0.9: 754 515. beamNet: 0.6·450·(450 − 87)·9 = 882 090, φ: 661 568.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { context, EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import * as P from '../engine/plates.mjs'
import { doubleTeeMoment as calculator, layout, model3d } from '../modules/double-tee.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const near = (a, b, name, tol = 5e-4) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${name}: ${a} against ${b}`)
const formOf = (change = {}, method = 'LRFD', load = {}) => { const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(change)) write(form, k, v); Object.assign(form.cases[0], load); return form }
const run = (change, method, load) => compute(calculator, formOf(change, method, load))
const by = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `check ${id} missing`); return k }
const stepOf = (k, label) => { const s = k.steps.find(x => x.label === label); assert.ok(s, `${k.id}: step ${label} missing`); return s.value }
const F0 = 180e6 / 466
/** Every printed line evaluates to the value used, and no English text holds Vietnamese letters. */
function inspect(form, name) {
  const r = compute(calculator, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && Number.isFinite(k.ratio) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); assert.ok(!/—/.test(JSON.stringify([s.label, s.formula]))); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); r.notes.forEach(n => assert.ok(!/—/.test(n.join(' '))))
  const f = calculator.figure(toInput(calculator, form), r, false)
  assert.ok(f.shapes.length > 20 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); f.shapes.forEach(s => english(s[2]))
  return r
}

test('defaults, LRFD: every limit state against the hand calculation', () => {
  const r = run()
  assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'columnPrying')
  const expected = {
    beamFlexure: [180e6, 412269321], flangeBolts: [F0, 1221451], stemYield: [F0, 1391040], stemRupture: [F0, 1198800], stemBlock: [F0, 1885680], flangeBlock: [F0, 1243620], stemCompression: [F0, 1391040],
    tensionBolts: [F0 / 4, 254469], teePrying: [F0 / 4, 235614], teeShearYield: [F0 / 2, 1622880], teeShearRupture: [F0 / 2, 1258740],
    columnPrying: [F0 / 4, 165894], colFlange: [F0, 776250], colYieldC: [F0, 687240], colCripple: [F0, 978211], panelZone: [F0, 894240],
    webBolts: [150000, 412688], webYield: [150000, 476100], webRupture: [150000, 289575], webBlock: [150000, 324000], webWeld: [150000, 423305], beamShear: [150000, 754515], beamNet: [150000, 661568],
  }
  assert.deepEqual(r.checks.map(k => k.id).sort(), Object.keys(expected).sort())
  for (const [id, [demand, capacity]] of Object.entries(expected)) { const k = by(r, id); near(k.demand, demand, `${id} demand`, 1e-9); near(k.capacity, capacity, `${id} capacity`, 2e-5); near(k.ratio, demand / capacity, `${id} ratio`, 2e-5); assert.equal(k.status, 'PASS') }
  near(F0, 386266, 'tee force', 1e-5); near(r.governing.ratio, 0.5821, 'governing ratio', 1e-4)
  // the force of the tee is printed with the lever arm d + t_st
  near(stepOf(by(r, 'stemYield'), 'F_{u,t}'), F0, 'F'); near(stepOf(by(r, 'stemYield'), 'l_{w}'), 280, 'Whitmore'); near(stepOf(by(r, 'stemYield'), 'A_{g}'), 4480, 'Ag'); near(stepOf(by(r, 'stemRupture'), 'A_{n}'), 3552, 'An')
  near(stepOf(by(r, 'stemCompression'), 'L'), 57, 'L'); near(stepOf(by(r, 'stemCompression'), 'KL/r'), 9.256, 'KL/r', 1e-4)
  // intermediate values of the prying model
  const a = by(r, 'teePrying'); near(stepOf(a, 'b'), 52, 'b'); near(stepOf(a, "b'"), 40, "b'"); near(stepOf(a, "a'"), 62, "a'"); near(stepOf(a, 'p'), 104, 'p'); near(stepOf(a, 'ρ'), 0.64516, 'rho', 1e-5); near(stepOf(a, 'δ'), 0.74038, 'delta', 1e-5); near(stepOf(a, 't_{c}'), 31.091, 'tc', 1e-4); near(stepOf(a, "α'"), 0.1913, 'alpha', 1e-3)
  const c = by(r, 'columnPrying'); near(stepOf(c, 'b'), 64, 'b'); near(stepOf(c, 'a'), 70, 'a'); near(stepOf(c, "a'"), 82, "a'"); near(stepOf(c, 'p'), 120, 'p'); near(stepOf(c, 't_{c}'), 33.001, 'tc', 1e-4); near(stepOf(c, "α'"), 1.360, 'alpha', 1e-3)
  assert.match(a.clause, /Manual Part 9/); assert.equal(by(r, 'beamFlexure').clause, 'F13.1'); assert.equal(by(r, 'stemBlock').clause, 'J4.3'); assert.equal(by(r, 'colFlange').clause, 'J10.1'); assert.equal(by(r, 'panelZone').clause, 'J10.6')
  // all detailing rules pass and are named once
  assert.ok(r.detail.length >= 16 && r.detail.every(d => d.status === 'PASS')); assert.equal(new Set(r.detail.map(d => d.id)).size, r.detail.length)
  // the largest ratio is a realistic utilisation
  assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
})

test('defaults, ASD: available strengths R_n/Ω', () => {
  const r = run({}, 'ASD')
  assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'columnPrying')
  // Ω = 2.00 for φ = 0.75, 1.67 for 0.90, 1.50 for 1.00
  const expected = { beamFlexure: 458077023 / 1.67, flangeBolts: 814301, stemYield: 1545600 / 1.67, stemRupture: 799200, stemBlock: 1257120, flangeBlock: 829080, stemCompression: 1545600 / 1.67, tensionBolts: 169646, teePrying: 156968, teeShearYield: 1081920, teeShearRupture: 839160,
    columnPrying: 110375, colFlange: 862500 / 1.67, colYieldC: 458160, colCripple: 652140, panelZone: 993600 / 1.67, webBolts: 275125, webYield: 317400, webRupture: 193050, webBlock: 216000, webWeld: 282203, beamShear: 838350 / 1.67, beamNet: 441045 }
  for (const [id, capacity] of Object.entries(expected)) near(by(r, id).capacity, capacity, id, 3e-5)
  near(stepOf(by(r, 'teePrying'), 't_{c}'), Math.sqrt(968.58), 'tc ASD', 1e-4); near(stepOf(by(r, 'columnPrying'), 't_{c}'), Math.sqrt(1091.26), 'tc column ASD', 1e-4)
  near(stepOf(by(r, 'stemYield'), 'F_{a,t}'), F0, 'F ASD')
  near(r.governing.ratio, 0.8749, 'governing ratio', 1e-4); assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
})

test('axial force goes half to each tee, on the side it loads', () => {
  // N = +100 kN: tension side 386 266 + 50 000, compression side 386 266. N = −100 kN: the reverse.
  const t = run({}, 'LRFD', { N: 100 }); near(by(t, 'stemYield').demand, F0 + 50000, 'Ft'); near(by(t, 'stemCompression').demand, F0, 'Fc'); near(by(t, 'teePrying').demand, (F0 + 50000) / 4, 'T'); near(by(t, 'flangeBolts').demand, F0 + 50000, 'bolts'); near(by(t, 'colFlange').demand, F0 + 50000, 'column T'); near(by(t, 'colCripple').demand, F0, 'column C')
  // With the tension side larger, web yielding of the column is checked on that side too: same strength 687 240.
  near(by(t, 'colYieldT').demand, F0 + 50000, 'yield T'); near(by(t, 'colYieldT').capacity, 687240, 'yield T strength')
  const c = run({}, 'LRFD', { N: -100 }); near(by(c, 'stemYield').demand, F0, 'Ft'); near(by(c, 'stemCompression').demand, F0 + 50000, 'Fc'); near(by(c, 'tensionBolts').demand, F0 / 4, 'T'); near(by(c, 'flangeBolts').demand, F0 + 50000, 'bolts'); near(by(c, 'colYieldC').demand, F0 + 50000, 'column C')
  assert.ok(!c.checks.some(k => k.id === 'colYieldT'))
  // The sign of M does not matter: the two tees are alike.
  const m = run({}, 'LRFD', { M: -180 }); near(by(m, 'columnPrying').ratio, 0.5821, 'reversed moment', 1e-4)
  // Shear only: no flange force, the shear plate works alone.
  const v = run({}, 'LRFD', { M: 0 }); assert.equal(by(v, 'teePrying').ratio, 0); assert.equal(by(v, 'stemYield').ratio, 0); near(by(v, 'webBolts').ratio, 150000 / 412688, 'web bolts', 1e-4)
})

test('T-stem: Whitmore width and buckling', () => {
  // Two rows, tee 260 deep: L_vb = 75; l_w = 110 + 2·75·tan30° = 196.60 < 280; A_g = 3145.64: yield 345·3145.64 = 1 085 246, φ: 976 721.
  // Rupture: A_n = (196.60 − 58)·16 = 2217.64 ≤ 0.85·A_g = 2673.8: 450·2217.64 = 997 938, φ: 748 454. Bolts: 2·2·203 575 = 814 301, φ: 610 726.
  const two = run({ 'tee.rows': 2, 'tee.d': 260 }); near(stepOf(by(two, 'stemYield'), 'l_{w}'), 196.6025, 'Whitmore', 1e-6); near(by(two, 'stemYield').capacity, 976721, 'yield', 2e-5); near(by(two, 'stemRupture').capacity, 748454, 'rupture', 2e-5); near(by(two, 'flangeBolts').capacity, 610726, 'bolts', 2e-5)
  near(by(two, 'stemCompression').capacity, 976721, 'compression on the Whitmore width', 2e-5); assert.equal(two.governing.id, 'flangeBolts')
  // First bolt row 200 from the column face: L = 200 − 28 = 172; KL/r = 0.75·172·√12/16 = 27.93 > 25: Chapter E.
  // F_e = π²·200 000/27.93² = 2530.5; F_cr = 0.658^(345/2530.5)·345 = 325.86; P_n = 325.86·280·16 = 1 459 872; φ: 1 313 885.
  const slender = by(run({ 'tee.S1': 200, 'tee.d': 525 }), 'stemCompression'); near(stepOf(slender, 'KL/r'), 27.929, 'KL/r', 1e-4); near(stepOf(slender, 'F_{cr}'), 325.864, 'Fcr', 1e-5); near(slender.capacity, 1313885, 'buckling', 2e-5); assert.match(slender.clause, /E3/)
  // Bolt lines more than 965 mm long: shear strength times 0.833 (Table J3.2 footnote). 12 rows at 90: L_vb = 990.
  const long = by(run({ 'tee.rows': 12, 'tee.pitch': 90, 'tee.d': 1175 }), 'flangeBolts'); near(long.capacity, 0.75 * 24 * 203575.2 * 0.833, 'long joint', 2e-5)
})

test('prying branches: thick and thin T-flange, thin column flange', () => {
  // t_ft = 40: t_c² = 966.64 < 40² = 1600: α' < 0, no prying, T_avail = B = 254 469.
  const thick = by(run({ 'tee.tf': 40 }), 'teePrying'); assert.ok(stepOf(thick, "α'") < 0); near(thick.capacity, 254469, 'T avail', 2e-5)
  // t_ft = 20: α' = (966.64/400 − 1)/(0.74038·1.64516) = 1.163 > 1: T_avail = B·(t/t_c)²·(1 + δ) = 254 469·(400/966.64)·1.74038 = 183 262.
  const thin = by(run({ 'tee.tf': 20 }), 'teePrying'); near(stepOf(thin, "α'"), 1.1633, 'alpha', 1e-3); near(thin.capacity, 183262, 'T avail thin', 2e-5)
  // A wider gage across the stem bends the flange more: g_tb = 150: b = 67, b' = 55, p = min(70; 67) + min(70; 67) = 134.
  const wide = by(run({ 'tee.gt': 150, 'tee.bf': 260, 'web.L': 200, 'web.pitch': 60 }), 'teePrying'); near(stepOf(wide, 'b'), 67, 'b'); near(stepOf(wide, 'p'), 134, 'p'); assert.ok(wide.capacity < 235614)
  // Column flange of 14 mm (k = 24): T_avail = 254 469·(196/1089.09)·1.775 = 81 288 < 96 566: fails, and J10.1 gives 0.9·6.25·345·196 = 380 363 < F.
  const col = run({ 'column.tf': 14, 'column.k': 24 }); near(by(col, 'columnPrying').capacity, 81288, 'column T', 2e-5); assert.equal(by(col, 'columnPrying').status, 'FAIL'); near(by(col, 'colFlange').capacity, 380363, 'J10.1', 2e-5); assert.equal(col.verdict, 'FAIL')
  // The stiffener advice is printed with the failure, not otherwise.
  assert.ok(col.notes.some(n => /continuity plates at the level of the T-stems to AISC 360-10 J10\.8/.test(n[1]))); assert.ok(!run().notes.some(n => /The column fails/.test(n[1])))
})

test('prying: the tributary length stops at the edge of the tee and at the column end', () => {
  // W_T = 240, g_ic = 180, t_ft = 22, b = 52: p = min(90; 52) + min(30; 52) = 82 (not 2b = 104). δ = 1 − 27/82 = 0.67073;
  // t_c² = 4·254 469·40/(0.9·82·450) = 1225.98; α' = (1225.98/484 − 1)/(0.67073·1.64516) = 1.389 > 1;
  // T_avail = 254 469·(484/1225.98)·1.67073 = 167 844. T = 330e6/466/4 = 177 039: fails (it passed with p = 104).
  const thick = { 'column.tf': 36, 'column.k': 46 }
  const wide = run({ 'tee.W': 240, 'tee.gc': 180, 'tee.tf': 22, ...thick }, 'LRFD', { M: 330 }); const k = by(wide, 'teePrying')
  near(stepOf(k, 'p'), 82, 'p'); near(stepOf(k, "α'"), 1.389, 'alpha', 1e-3); near(k.capacity, 167844, 'T avail', 2e-5); assert.equal(k.status, 'FAIL'); assert.ok(wide.detail.every(d => d.status === 'PASS'))
  // ASD: B = 169 646; T_avail = p·t²·F_u·(1 + δ)/(4·1.67·b') = 82·484·450·1.67073/267.2 = 111 671.
  near(by(run({ 'tee.W': 240, 'tee.gc': 180, 'tee.tf': 22 }, 'ASD'), 'teePrying').capacity, 111671, 'T avail ASD', 2e-5)
  // Column end 118 above the flange face: x_e = 118 − 8 = 110; beyond the outer row 110 − 60 = 50: p = min(60; 64) + min(60; 64; 50) = 110 (120 in a continuous column).
  // t_cf = 28: δ = 1 − 27/110 = 0.75455; t_c² = 4·254 469·52/(0.9·110·450) = 1188.09; α' = (1188.09/784 − 1)/(0.75455·1.63415) = 0.41801;
  // T_avail = 254 469·(784/1188.09)·(1 + 0.75455·0.41801) = 220 884.
  const col = { 'column.tf': 28, 'column.k': 38 }; const end = by(run({ ...col, 'column.end': 118 }), 'columnPrying')
  near(stepOf(end, 'x_{e}'), 110, 'xe'); near(stepOf(end, 'p'), 110, 'p end'); near(end.capacity, 220884, 'T avail end', 3e-5)
  near(stepOf(by(run({ ...col, 'column.end': 300 }), 'columnPrying'), 'p'), 120, 'p far from the end'); near(stepOf(by(run(col), 'columnPrying'), 'p'), 120, 'p continuous')
  assert.ok(run({ 'column.end': 118 }).notes.some(n => /free edge at the column end is not modelled/.test(n[1])) && !run().notes.some(n => /free edge/.test(n[1])))
  // Column web: the force acts t_st/2 = 8 nearer the end. End at 405: x_e = 397 ≤ d_c = 400: 2.5k: 376 740. End at 409: x_e = 401: 5k: 687 240.
  near(by(run({ 'column.end': 405 }), 'colYieldC').capacity, 376740, '2.5k'); near(by(run({ 'column.end': 409 }), 'colYieldC').capacity, 687240, '5k')
})

test('the prying model gives the three modes of AISC 358-16 Eq. 13.6-47 to 13.6-49', () => {
  // φT_1 = (1 + δ)pφF·t²/(4b'); φT_2 = φr_nt·a'/(a' + b') + pφF·t²/[4(a' + b')]; φT_3 = φr_nt, with φF = 0.9F_u here and φ_dF_yt there.
  const ctx = context({ method: 'LRFD' }); const B = 254469; const a1 = 62; const b1 = 40; const p = 104; const delta = 1 - 27 / 104; const s = 0.9 * 450
  for (const t of [16, 20, 24, 28, 31, 32, 40]) {
    const modes = [(1 + delta) * p * s * t ** 2 / (4 * b1), B * a1 / (a1 + b1) + p * s * t ** 2 / (4 * (a1 + b1)), B]
    near(P.prying(ctx, { T: 1, B, b: 52, a: 50, p, t, Fu: 450, d: 24, dh: 27 }).Ta, Math.min(...modes), `t = ${t}`, 1e-9)
  }
})

test('beam flange with holes under M and a tensile N, H4', () => {
  // A = 2·2800 + 422·9 = 9398; A_n = 9398 − 4·29·14 − 3·29·9 (web holes in the same section) = 6991. Half section: x̄ = (2800·7 + 1899·119.5)/4699 = 52.464.
  // U = max(1 − 52.464/225 = 0.7668; 5600/9398 = 0.5959; Case 7, b_f = 200 < 2/3·450: 0.85) = 0.85. P_n = 450·0.85·6991 = 2 674 058; φ = 0.75: 2 005 543; /2: 1 337 029.
  // M = 250, N = 500: 250/412.269 + 500/2005.543 = 0.6064 + 0.2493 = 0.8557.
  const r = run({}, 'LRFD', { M: 250, N: 500 }); const k = by(r, 'beamFlangeNet'); near(stepOf(k, 'A_{n}'), 6991, 'An'); near(stepOf(k, 'x̄'), 52.464, 'x', 1e-5); near(stepOf(k, 'U'), 0.85, 'U'); near(stepOf(k, 'P_{c}'), 2005543, 'Pc', 1e-6); near(k.ratio, 0.8557, 'H4', 1e-4); assert.equal(k.clause, 'H4')
  const asd = by(run({}, 'ASD', { M: 150, N: 200 }), 'beamFlangeNet'); near(stepOf(asd, 'P_{c}'), 1337029, 'Pc ASD', 1e-6); near(asd.ratio, 150 / (458.077 / 1.67) + 200 / 1337.029, 'H4 ASD', 1e-5)
  // Two rows: Case 7 does not apply; 1 − 52.464/75 = 0.3005 < 0.5959 = 2A_f/A_g (D3).
  near(stepOf(by(run({ 'tee.rows': 2, 'tee.d': 260 }, 'LRFD', { N: 100 }), 'beamFlangeNet'), 'U'), 5600 / 9398, 'U two rows', 1e-6)
  // N alone is no longer unchecked on the beam; M = 330 with N = 500 fails (1.0498) although F13.1 alone gives 0.80.
  near(by(run({}, 'LRFD', { M: 0, N: 600 }), 'beamFlangeNet').ratio, 600000 / 2005543, 'N alone', 1e-5)
  const both = run({}, 'LRFD', { M: 330, N: 500 }); assert.equal(by(both, 'beamFlexure').status, 'PASS'); near(by(both, 'beamFlangeNet').ratio, 1.0498, 'M and N', 1e-4); assert.equal(by(both, 'beamFlangeNet').status, 'FAIL')
  // Compression does not open the holes: no such check.
  for (const N of [0, -300]) assert.ok(!run({}, 'LRFD', { N }).checks.some(c => c.id === 'beamFlangeNet'))
  for (const method of ['LRFD', 'ASD']) for (const change of [{}, { 'tee.rows': 2, 'tee.d': 260 }]) inspect(formOf(change, method, { N: 200 }), `${method} N`)
  for (const locale of ['vi', 'en']) assert.doesNotMatch(JSON.stringify(buildModuleReport({ calculator, form: formOf({ 'column.end': 118 }, 'LRFD', { N: 200 }), locale })), /undefined|NaN|\[object/)
})

test('advice for a failing column flange cures the failure it is printed for', () => {
  const advice = r => [r.notes.some(n => /does not count continuity plates/.test(n[1])), r.notes.some(n => /The column fails under the concentrated forces/.test(n[1]))]
  // Thin column flange: columnPrying and J10.1 fail; with continuity plates only columnPrying is left, and its advice stays.
  const thin = { 'column.tf': 12, 'column.k': 22 }; assert.deepEqual(advice(run(thin)), [true, true])
  const st = run({ ...thin, 'column.stiff': true }); assert.equal(by(st, 'columnPrying').status, 'FAIL'); near(by(st, 'columnPrying').ratio, by(run(thin), 'columnPrying').ratio, 'plates not counted'); assert.deepEqual(advice(st), [true, false])
  // Only the prying check fails (g_ic = 180: J10.1 is unchanged): J10.8 plates are not advised. No failure: no advice.
  const wide = run({ 'tee.gc': 180 }, 'LRFD', { M: 230 }); assert.deepEqual(wide.checks.filter(k => k.status === 'FAIL').map(k => k.id), ['columnPrying']); assert.deepEqual(advice(wide), [true, false]); assert.deepEqual(advice(run()), [false, false])
})

test('bolt spacing rules of the web plate and of the flanges are both reported', () => {
  const r = run({ 'web.pitch': 70, 'web.L': 220 }); const of = id => r.detail.find(d => d.id === id)
  near(of('web-pitch').value, 70, 'web pitch'); near(of('pitch').value, 75, 'flange pitch'); near(of('web-pitchMax').value, 70, 'web max pitch'); near(of('web-edgeMax').value, 40, 'web edge'); near(of('edgeMax').value, 100, 'flange edge')
  assert.equal(of('web-pitch').label[1], 'Web plate: bolt pitch'); assert.equal(of('pitch').label[1], 'T-stem and beam flange: bolt pitch'); assert.equal(new Set(r.detail.map(d => d.label[1])).size, r.detail.length)
  const text = JSON.stringify(buildModuleReport({ calculator, form: formOf({ 'web.pitch': 70, 'web.L': 220 }), locale: 'en' })); assert.match(text, /Web plate: bolt pitch/); assert.match(text, /T-stem and beam flange: bolt pitch/)
})

test('column: continuity plates, beams on both sides, panel zone, column end', () => {
  // Continuity plates 2 × 120 × 14, clip 25, F_y = 345: A_s = 2·(120 − 25)·14 = 2660; 345·2660 = 917 700, φ = 0.9: 825 930.
  // The least unstiffened strength (687 240, web yielding) exceeds F = 386 266: the plates are asked for no force.
  const st = run({ 'column.stiff': true }); near(by(st, 'stiffTension').capacity, 825930, 'stiffeners', 2e-5); assert.equal(by(st, 'stiffTension').demand, 0); assert.ok(by(st, 'stiffColumn').capacity > 0); assert.ok(!st.checks.some(k => k.id === 'colFlange'))
  assert.equal(st.verdict, 'PASS'); assert.ok(st.detail.some(d => d.id === 'stiffWidth'))
  // M = 330 kN·m: F = 330e6/466 = 708 155 > 687 240: unstiffened web yielding fails; with plates they carry 708 155 − 687 240 = 20 915.
  const heavy = run({}, 'LRFD', { M: 330 }); assert.equal(by(heavy, 'colYieldC').status, 'FAIL'); assert.equal(by(heavy, 'columnPrying').status, 'FAIL'); near(by(heavy, 'columnPrying').ratio, 330e6 / 466 / 4 / 165894, 'prying ratio', 1e-4)
  near(by(run({ 'column.stiff': true }, 'LRFD', { M: 330 }), 'stiffCompression').demand, 330e6 / 466 - 687240, 'stiffener force', 1e-6)
  // Beams on both sides, M2 = 180 kN·m: V_pz = (180 + 180)e6/466 = 772 532. Web compression buckling (J10.5): h = 340; 24·12³·√(200 000·345)/340 = 1 013 212; φ: 911 891.
  const both = run({ 'column.both': true }, 'LRFD', { M2: 180 }); near(by(both, 'panelZone').demand, 360e6 / 466, 'Vpz'); near(by(both, 'colBuckle').capacity, 911891, 'buckling', 1e-5)
  const single = run({}, 'LRFD', { M2: 180 }); near(by(single, 'panelZone').demand, F0, 'Vpz one side'); assert.ok(!single.checks.some(k => k.id === 'colBuckle'))
  // Column axial force above 0.4·P_y: P = 3000 kN, P_y = 5 520 000: R_n = 993 600·(1.4 − 0.5435); φ: 765 936.
  near(by(run({}, 'LRFD', { Pc: 3000 }), 'panelZone').capacity, 0.9 * 993600 * (1.4 - 3e6 / 5.52e6), 'panel zone with P', 1e-6)
  // A failing panel zone brings the doubler advice.
  const pz = run({ 'column.both': true }, 'LRFD', { M2: 300 }); assert.equal(by(pz, 'panelZone').status, 'FAIL'); assert.ok(pz.notes.some(n => /doubler plate to AISC 360-10 J10\.9/.test(n[1])))
  // Column ending 150 above the beam flange, 150 − 16/2 = 142 above mid-thickness of the stem (≤ d_c): web yielding with 2.5k: 345·12·(75 + 16) = 376 740; flange bending halved within 10·t_cf = 200 of the end: 431 250, φ: 388 125.
  const end = run({ 'column.end': 150 }); near(by(end, 'colYieldC').capacity, 376740, 'end yielding'); near(by(end, 'colFlange').capacity, 388125, 'end flange')
  // No area: the panel zone is left for review.
  const open = run({ 'column.A': 0 }); assert.equal(by(open, 'panelZone').status, 'REVIEW'); assert.equal(open.verdict, 'REVIEW')
})

test('seismic use is never a silent pass', () => {
  const s = run({ seismic: true }); const k = by(s, 'seismic')
  assert.equal(k.status, 'REVIEW'); assert.equal(s.verdict, 'REVIEW'); assert.match(k.reason[1], /AISC 358-16 Chapter 13/); assert.match(k.reason[1], /M_\{pr\}/)
  // The two limits of AISC 358-16 that are plain numbers: beam flange 14 ≤ 15 mm (13.3.1(4)); g_tb/t_ft = 120/28 = 4.29 ≤ 7.0 (13.5.4(5)).
  const rule = (r, id) => r.detail.find(d => d.id === id); assert.equal(rule(s, 'seismicFlange').status, 'PASS'); near(rule(s, 'seismicGage').value, 120 / 28, 'gage ratio'); assert.equal(rule(s, 'seismicGage').limit, 7)
  const thick = run({ seismic: true, 'beam.tf': 16 }); assert.equal(rule(thick, 'seismicFlange').status, 'FAIL'); assert.equal(thick.verdict, 'FAIL')
  // 120/16 = 7.5 > 7.0
  assert.equal(rule(run({ seismic: true, 'tee.tf': 16 }), 'seismicGage').status, 'FAIL')
  // Without the tick the limits are not applied, and the notes say what is not covered.
  const r = run(); assert.ok(!r.checks.some(c => c.id === 'seismic') && !rule(r, 'seismicFlange'))
  assert.ok(r.notes.some(n => /NON-SEISMIC/.test(n[1]) && /AISC 358-16 Chapter 13/.test(n[1]) && /NOT checked/.test(n[1])))
  assert.ok(r.notes.some(n => /fully restrained/.test(n[1]) && /Eq\. 13\.6-28/.test(n[1]) && /NOT computed/.test(n[1])))
})

test('slip-critical joints and bolt grades', () => {
  // Slip-critical, class A, M24 10.9: T_b = 0.7·1000·353 = 247 kN; r_n = 0.30·1.13·247 000 = 83 733 per bolt (φ = 1.00): 8 bolts in the flange, 3 in the web.
  const slip = run({ 'bolt.type': 'SLIP' }); near(by(slip, 'flangeSlip').capacity, 8 * 83733, 'flange slip', 2e-5); near(by(slip, 'webSlip').capacity, 3 * 83733, 'web slip', 2e-5)
  // A307 has no pretension: the slip checks become reviews, never a silent pass.
  assert.equal(by(run({ 'bolt.type': 'SLIP', 'bolt.grade': 'A307' }), 'flangeSlip').status, 'REVIEW')
  // A325M: F_nt = 620: B = 0.75·620·452.389 = 210 361.
  near(by(run({ 'bolt.grade': 'A325M' }), 'tensionBolts').capacity, 210361, 'A325M', 2e-5)
})

test('failures are reported', () => {
  // Edge distance below Table J3.4M (30 mm for M24): T-flange edge (220 − 170)/2 = 25.
  const edge = run({ 'tee.gt': 170, 'web.L': 220, 'web.pitch': 70 }); assert.equal(edge.detail.find(d => d.id === 'edge-tv').status, 'FAIL'); assert.equal(edge.verdict, 'FAIL')
  // Beam web edge to the beam end: 85 − 60 = 25 < 30.
  assert.equal(run({ 'tee.gap': 60, 'tee.S1': 100, 'tee.d': 425 }).detail.find(d => d.id === 'edge-ww').status, 'FAIL')
  // Twice the load never lowers a utilisation.
  const one = run(); const two = run({}, 'LRFD', { M: 360, V: 300 }); for (const k of one.checks) assert.ok(by(two, k.id).ratio >= k.ratio - 1e-9, k.id)
  assert.equal(two.verdict, 'FAIL')
})

test('geometry that cannot be built', () => {
  const bad = (change, key) => { const r = run(change); assert.equal(r.status, 'INPUT_REQUIRED', JSON.stringify(change)); assert.ok(r.missing.includes(key), `${JSON.stringify(change)}: ${r.missing}`) }
  bad({ 'column.k': 15 }, 'column.k'); bad({ 'column.d': 50 }, 'column.k')
  bad({ 'column.end': 100 }, 'column.end') // the T-flange reaches (220 + 16)/2 = 118 above the beam flange
  bad({ 'tee.W': 320 }, 'tee.W') // wider than the column flange
  bad({ 'tee.tf': 450 }, 'tee.tf'); bad({ 'tee.ts': 230 }, 'tee.ts')
  bad({ 'tee.gap': 20 }, 'tee.gap') // the beam end would run into the T-flange
  bad({ 'tee.S1': 45 }, 'tee.S1'); bad({ 'tee.gap': 80 }, 'tee.S1') // first row in the T-flange fillet zone; first row off the beam end
  bad({ 'tee.d': 300 }, 'tee.d'); bad({ 'tee.rows': 6 }, 'tee.d') // last row at 310 or 460 from the column face
  bad({ 'tee.gauge': 210 }, 'tee.gauge'); bad({ 'tee.gauge': 30 }, 'tee.gauge') // outside the flange; bolts in the web
  bad({ 'tee.gt': 200 }, 'tee.gt'); bad({ 'tee.gt': 36 }, 'tee.gt') // off the T-flange; in the stem
  bad({ 'tee.gc': 290 }, 'tee.gc'); bad({ 'tee.gc': 30 }, 'tee.gc'); bad({ 'tee.gc': 270 }, 'tee.gc') // off the T-flange; in the column web; hole cut by the edge
  // Heads (half width 0.9·24 = 21.6) on the stem, the column web and the beam web: 16 + 43.2 = 59.2, 12 + 43.2 = 55.2, 9 + 43.2 = 52.2.
  bad({ 'tee.gt': 59 }, 'tee.gt'); bad({ 'tee.gc': 55 }, 'tee.gc'); bad({ 'tee.gauge': 52 }, 'tee.gauge')
  // Inner tension bolts (80 − 16)/2 = 32 from the face of the beam flange: the head starts 32 − 21.6 = 10.4 below it, inside the 20 mm flange,
  // and between T-flange and beam end there is 28 − 28 = 0 (24 needed).
  const clash = { 'tee.gt': 80, 'beam.tf': 20 }; bad({ ...clash, 'tee.gap': 28 }, 'tee.gap'); bad({ ...clash, 'tee.gap': 51, 'tee.S1': 95, 'tee.d': 420 }, 'tee.gap')
  assert.equal(run({ ...clash, 'tee.gap': 52, 'tee.S1': 95, 'tee.d': 420 }).status, 'COMPUTED') // one bolt diameter of room
  assert.equal(run({ 'tee.gap': 28 }).status, 'COMPUTED') // default gage: the head starts 52 − 21.6 = 30.4 below the face, clear of the 14 mm flange
  bad({ 'web.L': 150 }, 'web.L'); bad({ 'web.L': 430 }, 'web.L'); bad({ 'web.L': 260 }, 'web.L') // rows do not fit; longer than the web; clashes with the T-flanges (clear 450 − 2·102 = 246)
  bad({ 'web.a': 50 }, 'web.a') // bolts off the beam end
  // Empty fields and all-zero loads ask for input; a hidden field may stay empty.
  assert.equal(run({ 'tee.tf': null }).status, 'INPUT_REQUIRED'); assert.equal(run({ 'tee.rows': 2.5 }).status, 'INPUT_REQUIRED'); assert.equal(run({ 'tee.rows': 1 }).status, 'INPUT_REQUIRED'); assert.equal(run({}, 'LRFD', { M: 0, V: 0 }).status, 'INPUT_REQUIRED')
  assert.equal(run({ 'bolt.surface': '' }).status, 'COMPUTED'); assert.equal(run({ 'column.bs': null, 'column.ts': null }).status, 'COMPUTED'); assert.equal(run({ 'column.stiff': true, 'column.ts': null }).status, 'INPUT_REQUIRED')
  assert.deepEqual(calculator.geometryErrors(toInput(calculator, defaults(calculator))), [])
  const g = layout(toInput(calculator, defaults(calculator))); assert.deepEqual([g.Lvb, g.endS, g.endF, g.free, g.whitmore, g.bTee, g.aTee, g.pTee, g.bColumn, g.aColumn, g.pColumn, g.lev, g.top], [225, 100, 45, 57, 280, 52, 50, 104, 64, 70, 120, 40, 110])
})

test('every option, both methods, all editions: printed lines equal the values used', () => {
  english(calculator.title); english(calculator.scope); english(calculator.basis); assert.match(calculator.scope[1], /NON-SEISMIC/); assert.match(calculator.scope[1], /Not covered: prequalification limits/)
  assert.equal(calculator.id, 'double_tee_moment')
  for (const s of calculator.sections) { english(s.title); for (const f of s.fields) { english(f.label); for (const o of f.options ?? []) english(o[2]) } }
  for (const method of ['LRFD', 'ASD']) {
    const base = formOf({}, method); const r = inspect(base, method); assert.equal(r.verdict, 'PASS')
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(calculator)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const form = structuredClone(base); write(form, f.key, !f.value); inspect(form, `${method} ${f.key}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`) }
    }
    for (const [k, , unit] of calculator.loads) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; inspect(form, `${method} ${k}=${v} ${unit}`) }
    for (const change of [{ 'tee.rows': 2, 'tee.d': 260 }, { 'tee.S1': 200, 'tee.d': 525 }, { 'tee.tf': 40 }, { 'tee.tf': 20 }, { 'column.end': 200 }, { 'column.end': 118 }, { 'tee.W': 240, 'tee.gc': 180 }, { 'column.A': 0 }, { 'column.both': true, 'column.stiff': true }, { 'bolt.type': 'SLIP', 'bolt.surface': 'B' }, { 'bolt.d': 20 }, { seismic: true, 'column.stiff': true }, { 'column.tf': 14, 'column.k': 24 }]) inspect(formOf(change, method), `${method} ${JSON.stringify(change)}`)
  }
})

test('the 2D figure is drawn to scale with the key dimensions', () => {
  const f = calculator.figure(toInput(calculator, defaults(calculator)), null, true); const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | ')
  for (const t of ['d = 450', 'g_{tb} = 120', 'S_{1} = 85', 'b_{ft} = 220', '410', '2 T: 410 × 220 × 28 × 16, W_{T} = 280']) assert.ok(texts.includes(t), `${t} in ${texts}`)
  // Stems 382 × 16 and T-flanges 28 × 220, to the same scale in both directions.
  const rects = f.shapes.filter(s => s[0] === 'rect').map(s => s[1])
  const stem = rects.filter(a => Math.abs(a.width / a.height / (382 / 16) - 1) < 0.03); assert.equal(stem.length, 2)
  const flange = rects.filter(a => Math.abs(a.height / a.width / (220 / 28) - 1) < 0.03); assert.equal(flange.length, 2)
  near(stem[0].width / flange[0].height, 382 / 220, 'proportions', 1e-2)
  // More bolt rows: more bolt lines (two tees); the shear plate shows its bolts.
  const shapes = change => calculator.figure(toInput(calculator, formOf(change)), null, false).shapes
  const lines = change => shapes(change).filter(s => s[0] === 'path' && s[1]['stroke-width'] === 3).length
  assert.equal(lines({}), 2 * (4 + 2)); assert.equal(lines({ 'tee.rows': 5, 'tee.d': 485 }) - lines({}), 2)
  assert.equal(shapes({}).filter(s => s[0] === 'circle').length, 3); assert.equal(shapes({ 'web.rows': 2 }).filter(s => s[0] === 'circle').length, 2)
  // Continuity plates are drawn when chosen.
  assert.equal(shapes({ 'column.stiff': true }).filter(s => s[0] === 'rect').length - shapes({}).filter(s => s[0] === 'rect').length, 2)
})

test('the 3D model draws in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(calculator, formOf(change)), vi)[0]
  for (const vi of [true, false]) {
    const model = modelOf({}, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length >= 5 && model.scene.legend.length >= 6)
    if (!vi) { english(model.title); model.scene.legend.forEach(english); assert.match(model.scene.legend.join(' ; '), /non-seismic/) }
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(f.shapes.length > 50 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), JSON.stringify(view))
    }
  }
  const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  const faces = change => modelOf(change).scene.items.filter(i => i.fill).length
  // The legend lists the larger parts first.
  assert.match(modelOf().scene.legend[0], /^Beam 450 × 200 × 14 × 9/); assert.match(modelOf().scene.legend[1], /^Column 400 × 300 × 20 × 12/); assert.match(modelOf().scene.legend[2], /Two tees 410 × 220 × 28 × 16, W_\{T\} = 280/); assert.match(modelOf().scene.legend[3], /8 \+ 4 M24 10\.9/)
  // A bolt is three hexagonal prisms of eight faces: a fifth shear row in both tees adds 2 × 2 bolts.
  assert.equal(faces({ 'tee.rows': 5, 'tee.d': 485 }) - faces({}), 4 * 24)
  // A row less in the shear plate removes one bolt; continuity plates add four boxes.
  assert.equal(faces({ 'web.rows': 2 }) - faces({}), -24); assert.equal(faces({ 'column.stiff': true }) - faces({}), 4 * 6)
  // Across the joint the widest part is the column flange; a deeper beam makes the model taller by as much (margin 0.5d each side).
  assert.equal(Math.round(extent(modelOf().scene, 1)), 300); assert.equal(Math.round(extent(modelOf({ 'beam.d': 600 }).scene, 2) - extent(modelOf({ 'beam.d': 500 }).scene, 2)), 200)
  // The tees reach the entered sizes: from the lower edge of the bottom T-flange to the upper edge of the top one d + t_st + b_ft, and the stem ends at the tee depth.
  const plate = (change, axis) => modelOf(change).scene.items.filter(i => i.fill === '#8fb0cf').flatMap(i => i.points.map(p => p[axis]))
  const span = change => { const z = plate(change, 2); return Math.round(Math.max(...z) - Math.min(...z)) }
  assert.equal(span({}), 450 + 16 + 220); assert.equal(span({ 'tee.ts': 20 }), 450 + 20 + 220)
  assert.equal(Math.round(Math.max(...plate({}, 0))), 410); assert.equal(Math.round(Math.max(...plate({ 'tee.d': 450 }, 0))), 450)
  const wide = change => { const y = plate(change, 1); return Math.round(Math.max(...y) - Math.min(...y)) }
  assert.equal(wide({}), 280); assert.equal(wide({ 'tee.W': 240 }), 240)
  // Hidden or empty fields never give NaN.
  for (const change of [{ 'bolt.surface': null }, { 'column.end': null, 'column.A': null, 'column.bs': null, 'column.ts': null, 'column.clip': null, 'column.Fys': null }, { 'column.stiff': true, 'column.bs': null, 'column.ts': null }, { 'tee.pitch': null, 'web.pitch': null, 'tee.gap': null, 'beam.tw': null, 'tee.rows': null, 'web.rows': null, 'tee.d': null, 'tee.tf': null }, { seismic: null, 'column.stiff': null, 'bolt.d': null, 'bolt.grade': null }]) for (const vi of [true, false]) {
    const model = modelOf(change, vi); const f = draw(model.scene, model.view)
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)) && !/NaN|undefined|null/.test(model.scene.legend.join()), JSON.stringify(change))
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(model.scene.items.map(i => i.points))), JSON.stringify(change))
  }
})

test('the report is complete in both languages', () => {
  for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) {
    const report = buildModuleReport({ calculator, form: formOf({}, method), locale }); assert.ok(report, 'report built')
    const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${locale} ${method}`)
    if (locale === 'en') {
      assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
      const block = h => JSON.stringify(report.blocks.find(b => b.heading === h))
      // AISC 358-16 Chapter 13 was read and is cited for the lever arm, the Whitmore width and the stem length; AISC 341 and ACI 318 are not used.
      assert.match(block('References'), /360-10.*358-16.*Steel Construction Manual/); assert.doesNotMatch(block('References'), /341-16|318-19/)
      assert.match(text, /NON-SEISMIC/); assert.match(block('Notation'), method === 'LRFD' ? /φ/ : /Ω/)
      // every group of checks has a heading known to the report
      for (const h of ['Flange connection', 'Bolts', 'Column', 'Web connection', 'Beam']) assert.ok(report.blocks.some(b => b.heading === h), h)
    }
  }
  // The seismic option prints its review in the report.
  const report = buildModuleReport({ calculator, form: formOf({ seismic: true }), locale: 'en' }); assert.match(JSON.stringify(report), /Outside the scope of this module/); assert.doesNotMatch(JSON.stringify(report), /undefined|NaN/)
})
