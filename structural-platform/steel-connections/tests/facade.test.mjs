/**
 * Facade attachment bracket (facade_attachment): hand calculations. Units N, mm, MPa.
 *
 * Axes in the support face: u along the root line of the bracket (its length L), v across it from the heel of the angle
 * to the toe of the attached leg. Horizontal outstanding leg: P_t = W, P_l = E. Vertical leg: P_l = W, P_t = E.
 * LRFD: φR_n. ASD: R_n/Ω with Ω = 1.50 (φ 1.00), 1.67 (0.90), 2.00 (0.75), 1.76 (0.85).
 *
 * DEFAULT CASE. Angle L125 × 100 × 16, L = 150, F_y = 245, F_u = 400, horizontal outstanding leg with the attached leg
 * below it, e_out = 75, loaded length c = 50. Two M16 8.8-N bolts at s = 90 on a line g = 50 from the heel, short slots
 * along the bolt line in the attached leg (18 × 22), bearing-type. Support: flange of a column 250 × 250 × 14 × 9,
 * k = 28, F_y = 345, F_u = 450, bracket 1000 from the column end. Case 1: W = 6 kN, H = +12 kN (suction);
 * case 2: W = 6 kN, H = −15 kN (pressure). Service dead load W_s = 4.5 kN, deflection limit 1.5.
 *  armWeak: a = 59, b_eff = min(150; 50 + 118) = 150, M = 354 000; M_p = 245·150·16²/4 = 2 352 000; φ: 2 116 800; Ω: 1 408 383.
 *  armAxial, case 2: KL/r = 2.1·59·√12/16 = 26.825 > 25; F_e = 2743.1; F_cr = 0.658^0.089315·245 = 236.01; P_n = 566 425.
 *    φ: 509 782. Ratio 15 000/509 782 = 0.02942. arm: 0.02942 + 354/2116.8 = 0.19666.
 *  armShear: 0.6·245·2400 = 352 800; Ω: 235 200; against 6000. boltGroup: shear governs, 2·72 382.3 = 144 764.6 against 6000.
 *  Attached leg: e_v = 50 − 8 = 42, b = 34, toe 75: z = min(2·75/3 = 50; 1.25·34 + 8 = 50.5) = 50. N_b = 12 000/2 = 6000;
 *    M_1 = 6000·42 + 6000·75/2 = 252 000 + 225 000 = 477 000; T_b = 6000 + 477 000/50 = 15 540 against φ·120 637 = 90 478.
 *    p = min(75; 45 + 30; 90; 2·34 = 68) = 68. legBend (F11.1): 245·68·16²/4 = 1 066 240; φ: 959 616; Ω: 638 467: 0.49707 / 0.74710.
 *    legNet (J4.5): p_n = 68 − 22 − 2 = 44: 400·44·64 = 1 126 400; φ: 844 800; Ω: 563 200: 0.56463 / 0.84695, the governing check.
 *  pryingSupport: capacity as in 8 below (71 568.9) against 15 540. Bracket across the flange: M_b = 954 000, P_M = 954 000/50 = 19 080.
 *    supportWeb, case 1: 19 080 + 12 000 = 31 080 against 345·9·(140 + 16) = 484 380. supportCrippling, case 2:
 *    450 000/50 + 15 000 = 24 000 against 64.8·(1 + 3·(16/250)·0.515433)·10 360.18 = 737 777; φ: 553 333.
 *  deflection: δ_1 = 4500·59³/(3·200 000·51 200) = 0.030085; rotation of the attached leg (Design Guide 22, Example 7.5):
 *    I_a = 2·68·16³/12 = 46 421.3; θ = 337 500·(42 + 50/3)/(200 000·46 421.3) = 0.00213270; δ_2 = 0.159953; δ = 0.190037; /1.5 = 0.126692.
 *
 * WORKED CASE (the set `THIN`, used by the other tests): the same with t = 12, g = 65, W = 9, H = +18 or −22, W_s = 6.5. Its attached
 * leg is too weak: M at the bolt line 1.737 kN·m against 1.191 kN·m, so its verdict is FAIL.
 *
 *  1 armWeak (F11.1). a = e_out − t = 75 − 12 = 63. b_eff = min(150; 50 + 2·63 = 176) = 150. M = 9000·63 = 567 000.
 *    M_p = 245·150·12²/4 = 1 323 000 (≤ 1.6M_y, a rectangle has Z/S = 1.5). φ = 0.9: 1 190 700; Ω: 792 215.6.
 *    Ratio 0.47619 / 0.71571.
 *  2 armAxial. Case 1 (J4-1): 245·150·12 = 441 000; φ = 0.9: 396 900; Ω: 264 071.9. Ratio 18 000/396 900 = 0.04535.
 *    Case 2 (J4.4, E3) with K = 2.1: KL/r = 2.1·63·√12/12 = 38.1917 > 25. F_e = π²·200 000/38.1917² = 1353.29.
 *    F_cr = 0.658^(245/1353.29)·245 = 227.121. P_n = 227.121·1800 = 408 818; φ: 367 936; Ω: 244 801.
 *    Ratio 22 000/367 936 = 0.05979: case 2 governs (ASD 0.08987).
 *  3 armShear (J4-3): V = 9000; A_gv = b_eff·t = 1800; 0.6·245·1800 = 264 600; φ = 1; Ω: 176 400. Ratio 0.03401 / 0.05102.
 *  4 arm (H1, linear sum), case 2: 22 000/367 936 + 567 000/1 190 700 = 0.05979 + 0.47619 = 0.53598.
 *    ASD: 0.08987 + 0.71571 = 0.80558. This is the governing check.
 *  5 boltGroup. One bolt: shear 0.45·800·π·16²/4 = 360·201.062 = 72 382.3. Attached leg: end distance
 *    (150 − 90)/2 = 30, slot 22 along u: l_c = min(30 − 11; 90 − 22; 60 − 9) = 19: min(1.2·19·12·400; 2.4·16·12·400)
 *    = 109 440. Flange (standard holes): l_c = 90 − 18 = 72: min(1.2·72·14·450; 2.4·16·14·450) = 241 920. r_n = 72 382.3.
 *    P_l = 0: W passes through the centroid of the line, C = 2. R_n = 144 764.6; φ: 108 573.4; Ω: 72 382.3.
 *    W acts across the slots: no force along them, no slip-critical joint needed.
 *  6 boltTension (J3.7), case 1. e_v = 65 − 6 = 59; toe 60: z = min(40; 1.25·53 + 8 = 74.25) = 40. N_b = 9000;
 *    M_1 = 9000·59 + 9000·75/2 = 868 500; T_b = 9000 + 868 500/40 = 30 712.5. V_b = 4500: f_rv = 22.381;
 *    F'_nt = 1.3·600 − 600/(0.75·360)·22.381 = 730.3 > 600: 600 (ASD: 780 − 2·600/360·22.381 = 705.4: 600).
 *    r_n = 600·201.062 = 120 637.2; φ: 90 477.9; Ω: 60 318.6. Ratio 0.33945 / 0.50917.
 *  7 Attached leg: p = min(75; 75; 90; 106) = 75. legBend: 245·75·36 = 661 500; φ: 595 350: ratio 1.45881; Ω: 396 108: 2.19259.
 *    legNet: p_n = 75 − 24 = 51: 400·51·36 = 734 400; φ: 550 800; Ω: 367 200.
 *  8 pryingSupport, column flange: bolts at ±45 across the flange, b = 45 − 9/2 = 40.5, a = min(125 − 45; 30) = 30,
 *    p = min(b_a = 125; 2b = 81) = 81, b' = 32.5, a' = 38, ρ = 0.85526, δ = 1 − 18/81 = 0.77778.
 *    t_c = √(4·90 477.9·32.5/(0.9·81·450)) = 18.9353; α' = ((18.9353/14)² − 1)/(0.77778·1.85526) = 0.57473;
 *    T = 90 477.9·(14/18.9353)²·(1 + 0.77778·0.57473) = 71 568.9. Ratio 30 712.5/71 568.9 = 0.42913.
 *  9 supportWeb (J10-2), case 1: bracket across the flange. P_M = M_b/z = 1 737 000/40 = 43 425; l_b = t = 12.
 *    P_f = 43 425 + 18 000 = 61 425 (case 2: 675 000/40 + 22 000 = 38 875). R_n = 345·9·(5·28 + 12) = 471 960; φ = 1; Ω: 314 640. Ratio 0.13015 / 0.19522.
 * 10 supportCrippling (J10-4), case 1: P_c = 43 425 (case 2: 38 875). (9/14)^1.5 = 0.515433.
 *    R_n = 0.8·81·(1 + 3·(12/250)·0.515433)·√(200 000·345·14/9) = 64.8·1.074222·10 360.18 = 721 168; φ: 540 876.
 * 11 deflection (L3): I = 150·12³/12 = 21 600; δ_1 = 6500·63³/(3·200 000·21 600) = 0.125409;
 *    I_a = 2·75·144 = 21 600; θ = 487 500·(59 + 40/3)/(200 000·21 600) = 0.00816262; δ_2 = 75θ = 0.612196; δ = 0.737605; /1.5 = 0.491737.
 *    Torque note: column, x_0 = d/2 = 125: M_r = 9·(0.075 + 0.125) = 1.80 kN·m.
 *    Rules: pitch 90 ≥ 42.67; edges 30 and 60 ≥ 22; slot edge 30 ≥ 22 + C_2 = 25 (Table J3.5M, short slot, d ≤ 22).
 *
 * BRANCHES
 *  A leg above the outstanding leg: W turns against H. M_b = 18 000·59 − 675 000 = 387 000 > 0: the toe bears, T_b = 9000 + 193 500/40
 *    = 13 837.5; the root still carries P_t·e/n = 337 500. W alone: the heel bears, z = min(2·65/3; 59) = 43.333, T_b = 7788.46.
 *  B long slots along the line (W across them, Eq. J3-6c): l_c = 30 − 40/2 = 10: min(1.0·10·12·400; 2.0·16·12·400)
 *    = 48 000 < 72 382: R_n = 96 000; φ: 72 000. Edge rule 30 ≥ 22 + 0.75·16 = 34 fails. p_n = 75 − 42 = 33.
 *  C slots across the line: W acts along the slots: review 'slot' in a bearing-type joint.
 *  D slip-critical with E = 4 kN (W = 9, H = 18): P_l = 4000 at e_v = 65 − 6 = 59: M = 236 000. Elastic: Σu² = 4050,
 *    moment force 236 000·45/4050 = 2622.2 across the line; worst bolt √((4500 + 2622.2)² + 2000²) = 7397.7:
 *    C_el = 9848.86/7397.7 = 1.3313; the instantaneous centre gives 1.3512. A force acts along the slots: φ = 0.85.
 *    Mean tension T = (18 000 + 1 737 000/40)/2 = 30 712.5; T_b = 0.7·800·157 = 88 kN.
 *    LRFD: k_sc = 1 − 30 712.5/(1.13·88 000) = 0.691145; r_n = 0.3·99 440·0.691145 = 20 618.2;
 *    R_n = 1.35119·20 618.2 = 27 859; φ = 0.85: 23 680. ASD: k_sc = 1 − 1.5·0.308855 = 0.536718; r_n = 16 011.4;
 *    R_n = 21 634; Ω = 1.76: 12 292. Bolt tension: N_b = 9000 + 4000·75·45/4050 = 12 333.3; M_1 = 12 333.3·59 + 337 500 = 1 065 167;
 *    T_b = 12 333.3 + 26 629.2 = 38 962.5. legShear: 0.6·400·(150 − 2·24)·12 = 293 760.
 *    armStrong (F11.2): L_b d/t² = 63·150/144 = 65.625 > 0.08E/F_y = 65.31:
 *    M_n = (1.52 − 0.274·65.625·245/200 000)·11 025 000 = 16 515 152 ≤ M_p = 16 537 500.
 *  E vertical leg on the column (bracket along the column), standard holes, W = 9, H = 18: P_l = 9000, e_v = 59.
 *    Elastic: √(4500² + (531 000·45/4050 = 5900)²) = 7420.24: C = 1.2129. Instantaneous centre by hand: both bolts are
 *    equally far from the centre at x_0 = 45²/59 = 34.322, r = 56.594; P = 2R·x_0/r with R = (1 − e^(−3.4))^0.55 = 0.98159:
 *    C = 2·0.98159·34.322/56.594 = 1.19059. R_n = 1.19047·72 382.3 = 86 169; φ: 64 626.
 *    N_b = 9000 + 9000·75·45/4050 = 16 500; M_1 = 16 500·59 = 973 500; T_b = 16 500 + 973 500/40 = 40 837.5.
 *    legBend 595 350 as in 7; legNet: 400·(75 − 20)·36 = 792 000; φ: 594 000. The flange works against the same M_1 over p = 90:
 *    flangeBend 345·90·49 = 1 521 450; φ: 1 369 305; flangeNet 450·(90 − 20)·49 = 1 543 500; φ: 1 157 625.
 *    legShear (J4-4): 0.6·400·(150 − 2·20)·12 = 316 800; φ: 237 600. legBlock (J4-5): along the line to the end and out to the toe:
 *    A_gv = 120·12 = 1440, A_nv = (120 − 1.5·20)·12 = 1080, A_nt = (60 − 10)·12 = 600:
 *    min(0.6·400·1080 = 259 200; 0.6·245·1440 = 211 680) + 400·600 = 451 680; φ: 338 760.
 *    Column flange: b = 65 − 6 − 4.5 = 54.5, a = min(125 − 59; 60) = 60, p = min(90; 109) = 90, b' = 46.5, a' = 68,
 *    δ = 0.8, t_c = √(4·90 477.9·46.5/(0.9·90·450)) = 21.4872, α' = 1.0063 > 1: T = 90 477.9·(14/21.4872)²·1.8 = 69 137.
 *    J10: P_M = 9000·75/(2·150/3) = 6750, l_b = L/3 = 50: web yielding 345·9·(140 + 50) = 589 950 against 6750 + 18 000;
 *    crippling 0.8·81·(1 + 3·0.2·0.515433)·10 360.18 = 878 958; φ: 659 218 against 6750.
 *    With the default slots along the line W acts along them: review 'slot'.
 *  F welded angle (toe and both ends), w = 6, F_EXX = 482, case 1. Lines: toe 150 at x = 125, ends 125 each.
 *    L_w = 400; x_c = (150·125 + 2·125·62.5)/400 = 85.9375; x_H = 85.9375 − 6 = 79.9375.
 *    I_y = 150·39.0625² + 2·(125³/12 + 125·23.4375²) = 228 882 + 462 850 = 691 732.
 *    M_u = 9000·75 + 18 000·79.9375 = 2 113 875 (tension at the heel). f_x = 9000/400 = 22.5;
 *    f_z = 18 000/400 + 2 113 875·85.9375/691 732 = 45 + 262.618 = 307.618; f_r = 308.440.
 *    r_n = 0.6·482·0.70711·6 = 1226.97; φ: 920.23; Ω: 613.49. Ratio 0.33518.
 *    weldBase 0.6·400·12 = 2880; φ: 2160. weldSupport 0.6·450·14 = 3780; φ: 2835.
 *    J10: z = 2b_a/3 = 83.333, P_M = 8100. supportFlange (J10-1): 6.25·345·14² = 422 625; φ = 0.9: 380 362.5 against
 *    8100 + 18 000 = 26 100 (the weld runs 150 across the flange, more than 0.15b_f = 37.5).
 *  G plate welded on edge, vertical, on the column, case 2 (H = −22): a = 75. Two fillets 12 apart, L = 150:
 *    L_w = 300, I_x = 2·150³/12 = 562 500. f_y = 9000/300 = 30; f_z = −22 000/300 − 675 000·75/562 500 = −73.333 − 90
 *    = −163.333; f_r = 166.066. The plate takes both welds: 332.13 against φ·2880 = 2160.
 *    armStrong (F11.2): L_b d/t² = 75·150/144 = 78.125: M_n = (1.52 − 0.274·78.125·245/200 000)·11 025 000 = 16 468 891;
 *    φ: 14 822 002. Flange bending exempt: t = 12 < 0.15·250. Deflection: 6500·75³/(3·200 000·12·150³/12) = 0.001354.
 *  H plate welded across the flange, horizontal: review 'supportMoment'; web or plate support: review 'supportLocal',
 *    torque T_r = 9·(0.075 + 0.004) = 0.71 kN·m.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { K_CANTILEVER, facadeAttachment as calculator, layout, model3d, slotIncrement, weldLines } from '../modules/facade.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const near = (a, b, name, tol = 5e-5) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${name}: ${a} against ${b}`)
/** Form with one load case, so that a test sees one set of forces. */
const THIN = { 'bracket.t': 12, g: 65, 'serv.W': 6.5 }
/** The leg of the default case. */
const STRONG = { 'bracket.t': 16, g: 50, 'serv.W': 4.5 }
const thin = method => { const form = { ...defaults(calculator), method }; for (const [k, v] of Object.entries(THIN)) write(form, k, v); form.cases = [{ name: '1', W: 9, H: 18, E: 0 }, { name: '2', W: 9, H: -22, E: 0 }]; return form }
const formOf = (change = {}, method = 'LRFD', load = { W: 9, H: 18, E: 0 }) => { const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries({ ...THIN, ...change })) write(form, k, v); form.cases = [{ name: '1', E: 0, ...load }]; return form }
const run = (change, method, load) => compute(calculator, formOf(change, method, load))
const by = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `check ${id} missing in ${r.checks?.map(c => c.id)}`); return k }
const has = (r, id) => r.checks.some(c => c.id === id)
const stepOf = (k, label) => { const s = k.steps.find(x => x.label === label); assert.ok(s, `${k.id}: step ${label} missing`); return s.value }
const PRESSURE = { W: 9, H: -22 }
/** Every printed line evaluates to the value used, and no English text holds Vietnamese letters. */
function inspect(form, name) {
  const r = compute(calculator, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  assert.equal(new Set(r.checks.map(k => k.id)).size, r.checks.length, `${name}: check ids are unique`)
  assert.equal(new Set(r.detail.map(k => k.id)).size, r.detail.length, `${name}: rule ids are unique`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); assert.ok(!/—/.test(JSON.stringify([s.label, s.formula, s.clause]))); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); r.notes.forEach(n => assert.ok(!/—|NaN|undefined/.test(n.join(' '))))
  const f = calculator.figure(toInput(calculator, form), r, false)
  assert.ok(f.shapes.length > 15 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); f.shapes.forEach(s => english(s[2]))
  return r
}

test('the defaults pass in LRFD and ASD with a realistic utilisation', () => {
  for (const [method, ratio] of [['LRFD', 0.564631], ['ASD', 0.846946]]) {
    const form = defaults(calculator); form.method = method
    const r = inspect(form, method)
    assert.equal(r.verdict, 'PASS', `${method}: ${[...r.checks, ...r.detail].filter(k => k.status !== 'PASS').map(k => k.id)}`)
    assert.equal(r.governing.id, 'legNet'); near(r.governing.ratio, ratio, `${method} governing`)
    assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
    assert.deepEqual(r.checks.map(k => k.id).sort(), ['arm', 'armAxial', 'armShear', 'armWeak', 'boltGroup', 'boltTension', 'deflection', 'legBend', 'legNet', 'pryingSupport', 'supportCrippling', 'supportWeb'])
    assert.ok(r.detail.every(d => d.status === 'PASS'))
  }
  english(calculator.title); english(calculator.scope); english(calculator.basis)
  assert.equal(calculator.id, 'facade_attachment')
})

test('default case: hand calculation of every limit state', () => {
  for (const [method, f75, f9, f10] of [['LRFD', 0.75, 0.9, 1], ['ASD', 0.5, 1 / 1.67, 1 / 1.5]]) {
    const r = compute(calculator, { ...defaults(calculator), method })
    const all = { armWeak: [354000, 2352000 * f9], armAxial: [15000, 566425 * f9], armShear: [6000, 352800 * f10], boltGroup: [6000, 144764.6 * f75], boltTension: [15540, 120637.2 * f75], legBend: [477000, 1066240 * f9], legNet: [477000, 1126400 * f75], supportWeb: [31080, 484380 * f10], supportCrippling: [24000, 737777 * f75] }
    for (const [id, [demand, capacity]] of Object.entries(all)) { near(by(r, id).demand, demand, `${id} demand`); near(by(r, id).capacity, capacity, `${id} capacity`) }
    near(by(r, 'pryingSupport').demand, 15540, 'T_b'); near(by(r, 'arm').ratio, 15000 / (566425 * f9) + 354000 / (2352000 * f9), 'arm')
    const d = by(r, 'deflection'); near(stepOf(d, 'δ_{1}'), 0.030085, 'δ_1'); near(stepOf(d, 'I_{a}'), 46421.33, 'I_a'); near(stepOf(d, 'δ_{2}'), 0.159953, 'δ_2'); near(d.ratio, 0.126692, 'δ/limit')
  }
})

test('outstanding leg of the worked case: hand calculation', () => {
  for (const [method, f9, f10] of [['LRFD', 0.9, 1], ['ASD', 1 / 1.67, 1 / 1.5]]) {
    const r = compute(calculator, thin(method))
    const weak = by(r, 'armWeak'); near(weak.demand, 567000, 'M'); near(weak.capacity, 1323000 * f9, 'M_p'); assert.equal(stepOf(weak, 'a'), 63); assert.equal(stepOf(weak, 'b_{eff}'), 150); assert.equal(weak.clause, 'F11.1')
    const axial = by(r, 'armAxial'); assert.equal(axial.case, '2'); near(axial.demand, 22000, 'H'); near(stepOf(axial, 'KL/r'), 38.1917, 'KL/r'); near(stepOf(axial, 'F_{e}'), 1353.29, 'F_e'); near(stepOf(axial, 'F_{cr}'), 227.121, 'F_cr'); near(axial.capacity, 408818 * f9, 'P_n')
    assert.equal(stepOf(axial, 'K'), 2.1); assert.equal(K_CANTILEVER, 2.1)
    const shear = by(r, 'armShear'); near(shear.demand, 9000, 'V'); near(shear.capacity, 264600 * f10, 'V_n'); assert.equal(stepOf(shear, 'A_{gv}'), 1800)
    const arm = by(r, 'arm'); assert.equal(arm.case, '2'); near(arm.ratio, 22000 / (408818.17 * f9) + 567000 / (1323000 * f9), 'interaction'); assert.equal(arm.clause, 'H1')
    const d = by(r, 'deflection'); near(stepOf(d, 'I'), 21600, 'I'); near(stepOf(d, 'δ_{1}'), 0.125409, 'δ_1'); near(stepOf(d, 'θ'), 8.16262, 'θ in mrad'); near(stepOf(d, 'δ'), 0.737605, 'δ'); near(d.ratio, 0.491737, 'δ/limit'); assert.equal(d.clause, 'L3')
  }
  // suction alone: tension yielding of the leg
  const t = by(run({}, 'LRFD'), 'armAxial'); near(t.capacity, 396900, 'φF_yA_g'); assert.equal(t.clause, 'J4.1')
  near(by(run({}, 'ASD'), 'armAxial').capacity, 441000 / 1.67, 'F_yA_g/Ω')
  // a long angle with a short loaded length: the root works over c + 2a only
  const long = by(run({ 'bracket.L': 240, pitch: 180, c: 20 }), 'armWeak'); assert.equal(stepOf(long, 'b_{eff}'), 146); near(long.capacity, 0.9 * 245 * 146 * 144 / 4, 'M_p over b_eff')
  near(stepOf(by(run({ 'bracket.L': 240, pitch: 180, c: 20 }), 'deflection'), 'I'), 146 * 144, 'I over b_eff')
  // the deflection follows the service load and the limit, not the load case
  near(by(run({ 'serv.W': 13 }), 'deflection').ratio, 2 * 0.491737, 'twice W_s'); near(by(run({ 'serv.limit': 0.1 }), 'deflection').ratio, 7.37605, 'limit 0.1')
  // a limit that the outstanding leg alone (0.125 mm) would meet
  assert.equal(by(run({ 'serv.limit': 0.5 }), 'deflection').status, 'FAIL'); assert.equal(by(run({ 'serv.W': 0 }), 'deflection').ratio, 0)
  near(by(run({}, 'LRFD', { W: 18, H: 18 }), 'deflection').ratio, 0.491737, 'load case has no effect')
})

test('bolts, attached leg and column flange of the worked case: hand calculation', () => {
  for (const [method, f75, f10] of [['LRFD', 0.75, 1], ['ASD', 0.5, 1 / 1.5]]) {
    const r = compute(calculator, thin(method))
    const group = by(r, 'boltGroup'); near(group.demand, 9000, 'R'); near(stepOf(group, 'r_{nv}'), 72382.3, 'r_nv'); near(stepOf(group, 'r_{n,a}'), 109440, 'r_n,a'); near(stepOf(group, 'r_{n,s}'), 241920, 'r_n,s'); assert.equal(stepOf(group, 'C'), 2); near(group.capacity, 144764.6 * f75, 'R_n')
    assert.ok(!has(r, 'slot') && !has(r, 'slip'))
    const tension = by(r, 'boltTension'); assert.equal(tension.case, '1'); assert.equal(stepOf(tension, 'z'), 40); near(stepOf(tension, 'M_{1}'), 868500, 'M_1'); near(tension.demand, 30712.5, 'T_b'); near(stepOf(tension, 'f_{rv}'), 22.3812, 'f_rv'); assert.equal(stepOf(tension, "F'_{nt}"), 600); near(tension.capacity, 120637.2 * f75, 'r_nt')
    const bend = by(r, 'legBend'); near(bend.demand, 868500, 'M at the bolt line'); assert.equal(stepOf(bend, 'p'), 75); near(bend.capacity, method === 'LRFD' ? 595350 : 396108, 'F11'); assert.equal(bend.status, 'FAIL'); assert.equal(bend.group, 'plate'); assert.equal(bend.clause, 'F11.1')
    const net = by(r, 'legNet'); assert.equal(stepOf(net, 'p_{n}'), 51); near(net.capacity, 734400 * f75, 'net section'); assert.equal(net.clause, 'J4.5'); assert.equal(r.verdict, 'FAIL')
    const flange = by(r, 'pryingSupport'); assert.equal(stepOf(flange, 'b'), 40.5); assert.equal(stepOf(flange, 'p'), 81); near(stepOf(flange, 'δ'), 0.777778, 'δ'); assert.equal(flange.group, 'support')
    if (method === 'LRFD') { near(stepOf(flange, 't_{c}'), 18.9353, 't_c'); near(stepOf(flange, "α'"), 0.574726, "α'"); near(flange.capacity, 71568.9, 'T_avail') }
    const web = by(r, 'supportWeb'); assert.equal(web.case, '1'); near(stepOf(web, 'P_{M}'), 43425, 'P_M'); assert.equal(stepOf(web, 'l_{b}'), 12); near(web.demand, 61425, 'P_f'); near(web.capacity, 471960 * f10, 'J10-2'); assert.equal(web.clause, 'J10.2')
    const crippling = by(r, 'supportCrippling'); near(crippling.demand, 43425, 'P_c'); near(crippling.capacity, 721168 * f75, 'J10-4'); assert.equal(crippling.clause, 'J10.3')
    const rules = Object.fromEntries(r.detail.map(d => [d.id, d])); near(rules.pitch.limit, 42.6667, 'pitch'); assert.equal(rules['edge-u'].value, 30); assert.equal(rules['edge-v'].value, 60); assert.equal(rules.slotEdge.limit, 25); assert.equal(rules.slotEdge.clause, 'Table J3.4M, J3.5M')
  }
  // suction only loads the tension side of the web; pressure alone gives no bolt tension from H
  const p = run({}, 'LRFD', PRESSURE); near(by(p, 'boltTension').demand, 8437.5, 'T_b under pressure'); near(by(p, 'supportCrippling').demand, 38875, 'P_c'); near(by(p, 'legBend').demand, 337500, 'M under pressure')
  const s = run({}, 'LRFD'); near(by(s, 'supportCrippling').demand, 43425, 'compression side of the couple alone'); near(by(s, 'supportWeb').demand, 61425, 'P_M + H')
  // H alone: no couple, the bearing length is the leg thickness; pressure alone needs no bolt in tension
  const h = run({}, 'LRFD', { W: 0, H: -22 }); assert.ok(!has(h, 'boltTension') && !has(h, 'legBend') && !has(h, 'boltGroup') && !has(h, 'armWeak')); near(by(h, 'supportWeb').demand, 22000, 'H'); assert.equal(by(h, 'supportWeb').steps.some(k => k.label === 'P_{M}'), false)
  assert.equal(slotIncrement(16, 'SSL'), 3); assert.equal(slotIncrement(27, 'SSL'), 5); assert.equal(slotIncrement(20, 'LSL'), 15); assert.equal(slotIncrement(16, 'STD'), 0)
})

test('the position of the attached leg and the sense of W set the lever of the bolts', () => {
  for (const r of [run({ leg: 'UP' }), run({}, 'LRFD', { W: -9, H: 18 })]) { near(stepOf(by(r, 'boltTension'), 'M_{1}'), 193500, 'M_1'); near(by(r, 'boltTension').demand, 13837.5, 'T_b'); near(by(r, 'legBend').demand, 337500, 'P_t·e at the root') }
  const heel = run({ leg: 'UP' }, 'LRFD', { W: 9, H: 0 }); near(stepOf(by(heel, 'boltTension'), 'z'), 130 / 3, 'z = 2g/3'); near(by(heel, 'boltTension').demand, 7788.46, 'T_b by hand'); near(by(run({}, 'LRFD', { W: -9, H: 0 }), 'boltTension').demand, 7788.46, 'uplift')
  near(by(run({ leg: 'UP' }, 'LRFD', { W: -9, H: 18 }), 'boltTension').demand, 30712.5, 'uplift on a leg above presses the toe')
  near(by(run({}, 'LRFD', { W: -9, H: 18 }), 'armWeak').demand, 567000, 'the leg bends the same either way')
})

test('slotted holes: bearing across the slot only, review or slip-critical along it', () => {
  // long slots along the line, W across them: Eq. J3-6c, and the end distance needs C_2 = 0.75d
  const long = run({ 'bolt.hole': 'LSL' }); const g = by(long, 'boltGroup'); near(stepOf(g, 'r_{n,a}'), 48000, 'r_n,a'); near(g.capacity, 72000, 'φR_n'); assert.match(g.steps.find(s => s.label === 'r_{n,a}').clause, /J3-6c/)
  near(stepOf(g, 'r_{n,s}'), 241920, 'r_n,s'); assert.ok(!has(long, 'slot'))
  const edge = long.detail.find(d => d.id === 'slotEdge'); assert.equal(edge.limit, 34); assert.equal(edge.status, 'FAIL'); assert.equal(long.verdict, 'FAIL')
  assert.equal(stepOf(by(long, 'legNet'), 'p_{n}'), 33)
  assert.ok(long.notes.some(n => /plate washers at least 8 mm/.test(n[1])))
  // slots across the line: W acts along the slots
  const across = run({ slot: 'V' }); assert.equal(by(across, 'slot').status, 'REVIEW'); assert.equal(run({ slot: 'V', ...STRONG }, 'LRFD', { W: 6, H: 12 }).verdict, 'REVIEW'); assert.match(by(across, 'slot').reason[1], /slip-critical joint, tested serrated plate washers, or a field weld/)
  assert.equal(across.detail.find(d => d.id === 'slotEdge').value, 60); near(stepOf(by(across, 'boltGroup'), 'r_{n,a}'), Math.min(1.2 * 21 * 12 * 400, 2.4 * 16 * 12 * 400), 'r_n,a') // l_c = 30 − 18/2
  // standard holes: neither the review nor the slot rule
  const std = run({ 'bolt.hole': 'STD' }); assert.ok(!has(std, 'slot') && !std.detail.some(d => d.id === 'slotEdge') && !std.notes.some(n => /Slots are in the attached leg/.test(n[1])))
  // an in-plane seismic force acts along slots that run along the line
  const quake = run({}, 'LRFD', { W: 9, H: 18, E: 4 }); assert.equal(by(quake, 'slot').status, 'REVIEW'); assert.ok(!has(run({ 'bolt.hole': 'STD' }, 'LRFD', { W: 9, H: 18, E: 4 }), 'slot'))
  // slip-critical: no review, slip checked with the tension reduction and φ = 0.85 for short slots along the force
  for (const [method, ksc, capacity] of [['LRFD', 0.691145, 23680], ['ASD', 0.536718, 12292]]) {
    const r = run({ 'bolt.type': 'SLIP' }, method, { W: 9, H: 18, E: 4 }); assert.ok(!has(r, 'slot')); near(by(r, 'legShear').capacity, 293760 * (method === 'LRFD' ? 0.75 : 0.5), 'legShear with slots')
    const slip = by(r, 'slip'); near(slip.demand, Math.hypot(9000, 4000), 'R'); near(stepOf(slip, 'T'), 30712.5, 'T'); near(stepOf(slip, 'k_{sc}'), ksc, 'k_sc'); near(slip.capacity, capacity, 'slip', 2e-4)
    const group = by(r, 'boltGroup'); near(stepOf(group, 'e_{v}'), 59, 'e_v'); const C = stepOf(group, 'C'); assert.ok(C > 1.3313 * 0.98 && C < 1.3313 * 1.05, `C = ${C}`); near(C, 1.35119, 'C', 1e-4)
    near(by(r, 'boltTension').demand, 38962.5, 'T_b with E')
    const strong = by(r, 'armStrong'); near(strong.demand, 252000, 'M_l'); near(stepOf(strong, 'M_{n}'), 16515152, 'F11-2'); assert.equal(strong.clause, 'F11.2')
    near(by(r, 'armShear').demand, Math.hypot(9000, 4000), 'V')
  }
  // W across the slots with slip-critical bolts: φ = 1.00, C = 2
  const sc = by(run({ 'bolt.type': 'SLIP' }), 'slip'); near(sc.capacity, 2 * 0.3 * 1.13 * 88000 * (1 - 30712.5 / (1.13 * 88000)), 'slip across the slots')
  near(by(run({ 'bolt.type': 'SLIP', 'bolt.hole': 'LSL' }), 'slip').capacity, 0.7 * 2 * 20618.25, 'long slots: φ = 0.70', 1e-4)
  near(by(run({ 'bolt.type': 'SLIP', 'bolt.surface': 'B' }), 'slip').capacity, 2 * 0.5 * 1.13 * 88000 * 0.691145, 'class B', 1e-4)
  // a grade without pretension cannot be slip-critical
  assert.equal(by(run({ 'bolt.type': 'SLIP', 'bolt.grade': 'A307' }), 'slip').status, 'REVIEW')
  // the elastic method by hand
  near(stepOf(by(run({ analysis: 'ELASTIC' }, 'LRFD', { W: 9, H: 18, E: 4 }), 'boltGroup'), 'C'), Math.hypot(9000, 4000) / Math.hypot(4500 + 236000 * 45 / 4050, 2000), 'elastic C')
})

test('vertical leg along the column: eccentric bolt line, moment on the line, column flange', () => {
  const change = { orient: 'VERT', 'bolt.hole': 'STD' }
  for (const [method, f75, f10] of [['LRFD', 0.75, 1], ['ASD', 0.5, 1 / 1.5]]) {
    const r = run(change, method)
    const group = by(r, 'boltGroup'); near(stepOf(group, 'r_{n,a}'), 120960, 'r_n,a'); near(stepOf(group, 'e'), 59, 'e'); near(stepOf(group, 'C'), 2 * (1 - Math.exp(-3.4)) ** 0.55 * (45 ** 2 / 59) / Math.hypot(45, 45 ** 2 / 59), 'C by hand', 2e-4); near(group.capacity, 86169 * f75, 'R_n', 2e-4)
    const tension = by(r, 'boltTension'); near(stepOf(tension, 'N_{b}'), 16500, 'N_b'); near(tension.demand, 40837.5, 'T_b'); near(stepOf(tension, 'V_{b}'), 7420.24, 'V_b'); assert.equal(stepOf(tension, 'z'), 40)
    const strong = by(r, 'armStrong'); near(strong.demand, 567000, 'M_l'); assert.ok(!has(r, 'armWeak'))
    const web = by(r, 'supportWeb'); near(stepOf(web, 'P_{M}'), 6750, 'P_M'); assert.equal(stepOf(web, 'l_{b}'), 50); near(web.demand, 24750, 'P_f'); near(web.capacity, 589950 * f10, 'J10-2')
    const crippling = by(r, 'supportCrippling'); near(crippling.demand, 6750, 'P_c'); near(crippling.capacity, 878958 * f75, 'J10-4')
    if (method === 'LRFD') {
      near(by(r, 'legNet').capacity, 594000, 'leg net section'); near(by(r, 'flangeBend').capacity, 1369305, 'flange'); near(by(r, 'flangeNet').capacity, 1157625, 'flange net section'); const flange = by(r, 'pryingSupport'); assert.equal(stepOf(flange, 'b'), 54.5); assert.equal(stepOf(flange, 'p'), 90); near(stepOf(flange, 't_{c}'), 21.4872, 't_c'); near(flange.capacity, 69137.4, 'flange prying')
    }
    for (const id of ['legBend', 'flangeBend', 'flangeNet']) near(by(r, id).demand, 973500, id)
    near(by(r, 'legShear').capacity, 316800 * f75, 'J4-4'); near(by(r, 'legBlock').capacity, 451680 * f75, 'J4-5'); assert.equal(by(r, 'legBlock').clause, 'J4.3')
    // in the plane of the leg the deflection comes from the attached leg: N_b = 6500·75·45/4050 = 5416.67, I_a = 75·12³/12 = 10 800,
    // y = 5416.67·59²·(59 + 40)/(3·200 000·10 800) = 0.288066, θ = y/45, δ_2 = 75θ = 0.480110
    const d = by(r, 'deflection'); near(stepOf(d, 'I'), 12 * 150 ** 3 / 12, 'I'); near(stepOf(d, 'y'), 0.288066, 'y'); near(stepOf(d, 'δ_{2}'), 0.480110, 'δ_2')
  }
  near(stepOf(by(run({ ...change, analysis: 'ELASTIC' }), 'boltGroup'), 'C'), 9000 / Math.hypot(4500, 5900), 'elastic C')
  assert.equal(compute(calculator, { ...defaults(calculator), orient: 'VERT', bolt: { ...defaults(calculator).bolt, hole: 'STD' } }).verdict, 'PASS')
  // slots in either direction carry a component of W or of its twisting moment
  assert.equal(by(run({ orient: 'VERT' }), 'slot').status, 'REVIEW'); assert.equal(by(run({ orient: 'VERT', slot: 'V' }), 'slot').status, 'REVIEW')
  // E acts across the line either way: the lesser edge distance gives the lever, and both senses of the group are tried
  const quake = run(change, 'LRFD', { W: 9, H: 0, E: 5 }); near(stepOf(by(quake, 'boltTension'), 'z'), 40, 'z'); near(by(quake, 'armWeak').demand, 5000 * 63, 'M_t = E·a')
  near(by(quake, 'boltTension').demand, 7500 + (7500 * 59 + 187500) / 40, 'T_b'); near(by(quake, 'legTension').capacity, 0.75 * 400 * 110 * 12, 'E pulls the leg off the bolts')
  const C = stepOf(by(run({ ...change, analysis: 'ELASTIC' }, 'LRFD', { W: 9, H: 0, E: 5 }), 'boltGroup'), 'C'); near(C, Math.hypot(9000, 5000) / Math.hypot(4500, 2500 + 5900), 'worse sense of E')
  // a horizontal leg on a horizontal member lies along it too
  const beam = run({ 'support.axis': 'H' }); near(stepOf(by(beam, 'pryingSupport'), 'b'), 54.5, 'b'); assert.equal(stepOf(by(beam, 'supportWeb'), 'l_{b}'), 150); near(by(beam, 'supportWeb').demand, 18000, 'H only: W twists the flange'); assert.equal(by(beam, 'supportTwist').status, 'REVIEW'); assert.equal(beam.checks.find(k => k.id === 'supportTwist').reason[1].match(/= (.*) kN·m about/)[1], '0.68')
  assert.ok(beam.notes.some(n => /Required torque on the supporting beam.*9\.00 kN × 0\.200 m = 1\.80 kN·m.*Section 6\.3/.test(n[1])))
})

test('welded angle: elastic weld group in the support face', () => {
  for (const [method, f75, f9] of [['LRFD', 0.75, 0.9], ['ASD', 0.5, 1 / 1.67]]) {
    const r = run({ attach: 'WELD' }, method); assert.equal(r.verdict, 'PASS'); assert.ok(!has(r, 'boltGroup') && !has(r, 'prying') && !has(r, 'pryingSupport'))
    const weld = by(r, 'weld'); near(stepOf(weld, 'x_{H}'), 79.9375, 'x_H'); near(stepOf(weld, 'M_{u}'), 2113875, 'M_u'); assert.equal(stepOf(weld, 'L_{w}'), 400); near(weld.demand, 308.440, 'f_r'); near(weld.capacity, 1226.97 * f75, 'r_n'); assert.equal(weld.unit, 'N/mm')
    near(by(r, 'weldBase').demand, 308.440, 'one weld on the leg'); near(by(r, 'weldBase').capacity, 2880 * f75, 'leg'); near(by(r, 'weldSupport').capacity, 3780 * f75, 'flange')
    const flange = by(r, 'supportFlange'); near(stepOf(flange, 'P_{M}'), 8100, 'P_M'); near(flange.demand, 26100, 'P_t'); near(flange.capacity, 422625 * f9, 'J10-1'); assert.equal(flange.clause, 'J10.1')
    const rules = Object.fromEntries(r.detail.map(d => [d.id, d])); assert.equal(rules['weld-min'].limit, 5); assert.equal(rules['weld-max'].limit, 10); assert.equal(rules['weld-length'].value, 125)
  }
  const lines = weldLines(layout(toInput(calculator, formOf({ attach: 'WELD' })))); assert.deepEqual(lines, [[125, 0, 125, 150], [0, 0, 125, 0], [0, 150, 125, 150]])
  // pressure relieves the heel: the same group by hand, f_z = −55 − 1 083 625·85.9375/691 732 at the heel
  near(by(run({ attach: 'WELD' }, 'LRFD', PRESSURE), 'weld').demand, Math.hypot(22.5, 55 + 1083625 * 85.9375 / 691732), 'f_r under pressure', 2e-4)
  // the leg above the outstanding leg turns the moment of W against that of the suction
  near(stepOf(by(run({ attach: 'WELD', leg: 'UP' }), 'weld'), 'M_{u}'), -675000 + 18000 * 79.9375, 'M_u, leg above')
  // E along the root line: moment about the axis across it and a twist in the support face
  const quake = by(run({ attach: 'WELD' }, 'LRFD', { W: 9, H: 18, E: 4 }), 'weld'); near(stepOf(quake, 'M_{v}'), 300000, 'M_v'); near(stepOf(quake, 'T'), 4000 * 79.9375, 'T'); assert.ok(quake.demand > 308.44)
  // an undersized fillet fails the rule of Table J2.4
  assert.equal(run({ attach: 'WELD', 'weld.w': 4 }).detail.find(d => d.id === 'weld-min').status, 'FAIL')
})

test('plate welded on edge: both fillets, the couple, the exemption of J10.1 and the review across a flange', () => {
  const change = { kind: 'PLATE', orient: 'VERT' }
  for (const [method, f75, f9] of [['LRFD', 0.75, 0.9], ['ASD', 0.5, 1 / 1.67]]) {
    const r = run(change, method, PRESSURE); assert.equal(r.verdict, 'PASS')
    const weld = by(r, 'weld'); assert.equal(stepOf(weld, 'L_{w}'), 300); near(stepOf(weld, 'M_{v}'), 675000, 'M_v'); near(weld.demand, Math.hypot(30, 22000 / 300 + 90), 'f_r'); near(weld.demand, 166.066, 'f_r by hand')
    near(by(r, 'weldBase').demand, 332.132, 'two welds on the plate'); near(by(r, 'weldBase').capacity, 2880 * f75, 'plate')
    const strong = by(r, 'armStrong'); assert.equal(stepOf(strong, 'a'), 75); near(strong.demand, 675000, 'M'); near(strong.capacity, 16468891 * f9, 'F11-2')
    assert.ok(!has(r, 'supportFlange')); near(stepOf(by(r, 'supportWeb'), 'P_{M}'), 6750, 'P_M'); near(by(r, 'supportWeb').demand, 28750, 'P_f')
    near(stepOf(by(r, 'deflection'), 'δ'), 0.001354, 'δ', 1e-3)
  }
  const suction = run(change); assert.ok(!has(suction, 'supportFlange')); assert.ok(suction.notes.some(n => /less than 0\.15b_\{f\}.*J10\.1/.test(n[1]))); assert.ok(suction.notes.some(n => /two fillets of the plate are taken t apart/.test(n[1])))
  assert.deepEqual(weldLines(layout(toInput(calculator, formOf(change)))), [[-6, 0, -6, 150], [6, 0, 6, 150]])
  // a horizontal plate across the column flange: weak-axis moment on the couple of the two welds, flange moment for review
  const flat = run({ kind: 'PLATE' }); assert.equal(flat.verdict, 'REVIEW'); assert.equal(by(flat, 'supportMoment').status, 'REVIEW'); near(by(flat, 'armWeak').demand, 675000, 'M at the support face')
  near(by(flat, 'weld').demand, Math.hypot(9000 / 300, 18000 / 300 + 675000 * 6 / (300 * 36)), 'couple of the welds'); near(by(flat, 'supportFlange').demand, 18000, 'H_t across the flange'); near(stepOf(by(flat, 'supportWeb'), 'l_{b}'), 12, 'l_b = t')
  // on a horizontal member the horizontal plate lies along it: W twists the flange about the web, left for review
  const lies = run({ kind: 'PLATE', 'support.axis': 'H' }); assert.equal(lies.verdict, 'REVIEW'); assert.equal(by(lies, 'supportTwist').status, 'REVIEW'); assert.ok(!has(lies, 'supportMoment'))
})

test('a web or plate support is left for review and the torque is reported', () => {
  const r = run({ 'support.kind': 'OTHER' }); assert.equal(run({ 'support.kind': 'OTHER', ...STRONG }, 'LRFD', { W: 6, H: 12 }).verdict, 'REVIEW'); assert.equal(by(r, 'supportLocal').status, 'REVIEW'); assert.match(by(r, 'supportLocal').reason[1], /J10 does not apply/)
  assert.ok(!has(r, 'pryingSupport') && !has(r, 'supportWeb') && !has(r, 'supportCrippling'))
  near(stepOf(by(r, 'boltGroup'), 'r_{n,s}'), Math.min(1.2 * 72 * 10 * 450, 2.4 * 16 * 10 * 450), 'r_n,s')
  assert.ok(r.notes.some(n => /T_\{r\} = W\(e_\{out\} \+ x_\{0\}\) = 9\.00 kN × 0\.079 m = 0\.71 kN·m/.test(n[1])), r.notes.map(n => n[1]).join('\n'))
  assert.ok(r.notes.some(n => /9,00 kN × 0,079 m = 0,71 kN·m/.test(n[0])))
  near(r.geometry.torque, 9000 * 79, 'torque')
  const w = run({ 'support.kind': 'OTHER', attach: 'WELD' }); near(by(w, 'weldSupport').capacity, 0.75 * 0.6 * 450 * 10, 'support thickness')
  // on the column the dead load gives a bending moment
  const col = run({}); assert.ok(col.notes.some(n => /Required bending moment on the supporting column.*9\.00 kN × 0\.200 m = 1\.80 kN·m/.test(n[1]))); near(col.geometry.torque, 1.8e6, 'M_r')
  // what is outside the scope is said in every report
  for (const text of [/thermal movement and story drift/, /fatigue under repeated wind \(AISC 360 Appendix 3\)/, /fire/, /Design Guide 22, Sections 9\.3\.2 and 9\.5/, /rotation of the supporting member \(twist of the spandrel\)/]) assert.ok(col.notes.some(n => text.test(n[1])), String(text))
  assert.ok(!w.notes.some(n => /Bolts and attached leg/.test(n[1])) && col.notes.some(n => /nothing holds the heel of the angle against rotation/.test(n[1])))
})

test('cases of the independent review', () => {
  // wind alone bends the attached leg: M_b = 70 000·59 = 4.13 kN·m over two bolts, against φF_uZ_net = 0.5508 kN·m each
  const wind = run({}, 'LRFD', { W: 0, H: 70 }); near(by(wind, 'legNet').ratio, 4130 / 2 / 550.8, 'wind alone'); assert.equal(wind.verdict, 'FAIL')
  // a slot as long as the working width leaves no net section: it fails, and the standard hole is never worse
  for (const [change, load] of [[{ g: 31, 'bracket.L': 180, pitch: 100 }, { W: 9, H: 100 }], [{ 'bracket.t': 6, g: 24, 'bracket.L': 200, pitch: 100 }, { W: 2, H: 100 }]]) {
    const slot = run({ ...change, 'bolt.hole': 'LSL' }, 'LRFD', load); const std = run({ ...change, 'bolt.hole': 'STD' }, 'LRFD', load)
    assert.equal(by(slot, 'legNet').capacity, 0); assert.equal(by(slot, 'legNet').status, 'FAIL'); assert.equal(slot.verdict, 'FAIL'); assert.ok(by(slot, 'legNet').ratio > by(std, 'legNet').ratio)
  }
  // a short lever b: contact cannot be counted far beyond the Manual limit, z = 1.25·19 + 8 = 31.75 instead of 2·94/3
  near(stepOf(by(run({ g: 31, 'bracket.L': 180, pitch: 100 }), 'boltTension'), 'z'), 31.75, 'z')
  // bracket along a beam with a 5 mm web: 3.75 kN·m bends the web out of its plane, never a PASS
  const beam = run({ 'support.axis': 'H', attach: 'WELD', 'bracket.t': 20, 'support.tw': 5 }, 'LRFD', { W: 50, H: 0 }); assert.equal(beam.verdict, 'REVIEW'); assert.match(by(beam, 'supportTwist').reason[1], /3\.75 kN·m.*Section 9\.5/)
  assert.equal(by(run({}, 'LRFD', { W: 9, H: 18, E: 4 }), 'supportTwist').status, 'REVIEW')
  // eight close bolts in a thin leg: 0.6·400·(369 − 8·20)·6 = 300 960; φ: 225 720 against 270 000
  const close = run({ orient: 'VERT', 'bolt.hole': 'STD', 'bracket.t': 6, n: 8, pitch: 43, 'bracket.L': 369, 'bracket.ba': 60, g: 24, e: 20 }, 'LRFD', { W: 270, H: 0 }); near(by(close, 'legShear').capacity, 225720, 'J4-4'); near(by(close, 'legShear').ratio, 1.19617, 'J4-4 ratio')
  // slots across the line that run into the outstanding leg
  for (const g of [22, 30]) assert.deepEqual(run({ 'bolt.hole': 'LSL', slot: 'V', 'bolt.type': 'SLIP', g }).missing, ['g'])
  assert.equal(run({ 'bolt.hole': 'LSL', slot: 'V', 'bolt.type': 'SLIP', g: 33 }).status, 'COMPUTED')
  assert.deepEqual(run({ pitch: 40, 'bolt.hole': 'LSL', 'support.kind': 'OTHER' }).missing, ['pitch']) // slots run together
  // rotation of welded legs by hand: l = 119, I_a = 21 600; toe bearing Ml/(EI), heel bearing Ml/(3EI)
  near(stepOf(by(run({ attach: 'WELD' }), 'deflection'), 'θ'), 487.5e6 * 119 / (2e5 * 21600), 'θ, weld'); near(stepOf(by(run({ attach: 'WELD', leg: 'UP' }), 'deflection'), 'θ'), 487.5e6 * 119 / (3 * 2e5 * 21600), 'θ, weld, leg above')
  near(stepOf(by(run({ leg: 'UP' }), 'deflection'), 'θ'), 487.5e6 * 59 / (3 * 2e5 * 21600), 'θ, leg above')
})

test('block shear toward the toe when the load pulls the leg off the bolts', () => {
  // leg above, slots 18 × 22 along the line: L_n = 150 − 2·24 = 102: 400·102·12 = 489 600; two sides: 2·60 gross, 2·(60 − 10) net, 90 − 24 = 66:
  // min(240·1200; 147·1440) + 400·792 = 211 680 + 316 800 = 528 480; one side: 147·720 = 105 840 (< 240·600) + 400·(120 − 36)·12 = 509 040, governs
  const r = run({ leg: 'UP' }); near(by(r, 'legTension').capacity, 0.75 * 489600, 'J4-2'); near(by(r, 'legBlock').capacity, 0.75 * 509040, 'J4-5'); near(by(r, 'legBlock').demand, 9000, 'R')
  assert.ok(!has(run({}), 'legBlock')) // the leg below is pushed against its root: no free edge
})

test('geometry that cannot be built is refused', () => {
  const errors = change => { const r = run(change); assert.equal(r.status, 'INPUT_REQUIRED', JSON.stringify(change)); return r.missing }
  assert.deepEqual(errors({ e: 120 }), ['e']) // load beyond the tip of the leg
  assert.deepEqual(errors({ e: 12 }), ['e']) // load inside the attached leg
  assert.deepEqual(errors({ 'bracket.t': 100 }), ['e', 'bracket.t', 'g'])
  assert.deepEqual(errors({ pitch: 130 }), ['pitch']) // end distance 10 leaves no steel beside the slot
  assert.deepEqual(errors({ g: 20 }), ['g']) // bolt in the root of the angle
  assert.deepEqual(errors({ g: 118 }), ['g']) // hole breaks out of the toe
  assert.deepEqual(errors({ 'bracket.L': 300, pitch: 200 }), ['bracket.L']) // longer than the flange is wide
  assert.deepEqual(errors({ n: 3, pitch: 45 }), ['n']) // a bolt on the web
  assert.deepEqual(errors({ pitch: 40 }), ['pitch']) // bolts 15.5 from the web face
  assert.deepEqual(errors({ orient: 'VERT', 'support.bf': 200 }), ['bracket.ba']) // the leg overhangs the flange
  assert.deepEqual(errors({ orient: 'VERT', g: 24, 'bracket.t': 10 }), ['g']) // bolt 14.5 from the web face
  assert.deepEqual(errors({ 'support.tf': 130 }), ['support.tf', 'support.k']); assert.deepEqual(errors({ 'support.k': 10 }), ['support.k'])
  // empty fields
  assert.deepEqual(run({ 'bracket.L': null }).missing, ['bracket.L']); assert.deepEqual(run({ 'serv.limit': 0 }).missing, ['serv.limit']); assert.deepEqual(run({ n: 2.5 }).missing, ['n']); assert.deepEqual(run({ n: 1 }).missing, ['n'])
  assert.equal(run({}, 'LRFD', { W: 0, H: 0, E: 0 }).status, 'INPUT_REQUIRED')
  // fields hidden by another choice are not required
  assert.equal(run({ kind: 'PLATE', 'bracket.ba': null, n: null, pitch: null, g: null, 'support.t': null, 'support.x0': null, 'weld.w': 6 }).status, 'COMPUTED')
  assert.equal(run({ 'support.kind': 'OTHER', 'support.d': null, 'support.bf': null, 'support.tf': null, 'support.tw': null, 'support.k': null, 'support.end': null }).status, 'COMPUTED')
})

test('every option, both methods and all editions compute; a larger load never lowers a ratio', () => {
  const settings = [{}, { orient: 'VERT' }, { attach: 'WELD' }, { kind: 'PLATE' }, { kind: 'PLATE', orient: 'VERT' }, { 'support.kind': 'OTHER' }, { 'support.axis': 'H' }, { orient: 'VERT', attach: 'WELD', 'support.axis': 'H' }, { leg: 'UP', 'bolt.type': 'SLIP' }]
  for (const setting of settings) for (const method of ['LRFD', 'ASD']) {
    const base = defaults(calculator); base.method = method; for (const [k, v] of Object.entries(setting)) write(base, k, v)
    inspect(base, `${JSON.stringify(setting)} ${method}`)
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(calculator)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); if (!calculator.geometryErrors(toInput(calculator, form)).length) inspect(form, `${JSON.stringify(setting)} ${method} ${f.key}=${v}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`); else assert.equal(compute(calculator, form).status, 'COMPUTED', `${f.key} hidden and empty`) }
    }
    for (const [k, , unit] of calculator.loads) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; if (form.cases.some(c => calculator.loads.some(([q]) => c[q] !== 0))) inspect(form, `${method} ${k}=${v} ${unit}`) }
    const one = compute(calculator, base); const form = structuredClone(base); for (const c of form.cases) for (const [k] of calculator.loads) c[k] *= 2
    const two = compute(calculator, form)
    for (const k of one.checks) { const q = two.checks.find(x => x.id === k.id); if (q && k.ratio !== null && q.ratio !== null) assert.ok(q.ratio >= k.ratio - 1e-9, `${JSON.stringify(setting)} ${k.id}: ${k.ratio} then ${q.ratio}`) }
    assert.ok(fieldsOf(calculator).every(f => read(base, f.key) !== undefined))
  }
  // from the defaults alone every single option computes, as the shared test of all calculators requires
  for (const f of fieldsOf(calculator)) if (f.kind === 'select') for (const [v] of f.options) { const form = defaults(calculator); write(form, f.key, v); assert.equal(compute(calculator, form).status, 'COMPUTED', `${f.key}=${v}`) }
  // all three loads together, both senses of W and H
  for (const load of [{ W: 9, H: 18, E: 6 }, { W: -9, H: -18, E: -6 }, { W: 0, H: 0, E: 6 }]) for (const setting of settings) inspect(formOf(setting, 'ASD', load), JSON.stringify([setting, load]))
})

test('the 2D figure shows the real proportions', () => {
  const draw2d = (change = {}, vi = false) => { const form = formOf(change); return calculator.figure(toInput(calculator, form), compute(calculator, form), vi) }
  const f = draw2d(); const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2])
  for (const t of ['e_{out} = 75', 'b_{o} = 100', 'b_{a} = 125', 'g = 65', 'L = 150', '1 × s 90', 'Angle L125 × 100 × 12, L = 150', '2 × M16, 8.8', 'W', 'H']) assert.ok(texts.includes(t), `${t} in ${texts}`)
  // section: attached leg 12 × 125 and outstanding leg 100 × 12 at one scale; face view: leg 150 × 125
  const plates = f.shapes.filter(s => s[0] === 'rect' && s[1].fill === '#8fb0cf').map(s => s[1]); assert.equal(plates.length, 4)
  near(plates[0].height / plates[0].width, 125 / 12, 'attached leg', 0.02); near(plates[1].width / plates[1].height, 100 / 12, 'outstanding leg', 0.02); near(plates[1].width / plates[0].height, 100 / 125, 'one scale', 0.01); near(plates[2].width / plates[2].height, 150 / 125, 'face view', 0.01)
  // bolts and slots follow the input
  const bolts = change => draw2d(change).shapes.filter(s => s[0] === 'circle' && s[1].fill === '#b0673a')
  assert.equal(bolts().length, 2); assert.equal(bolts({ n: 4, pitch: 30, 'bolt.d': 16, 'support.kind': 'OTHER' }).length, 4); const [b1, b2] = bolts().map(s => s[1]); near((b2.cx - b1.cx) / plates[2].width, 90 / 150, 'pitch to scale', 0.01); assert.equal(b1.cy, b2.cy)
  const slots = change => draw2d(change).shapes.filter(s => s[0] === 'path' && s[1]['stroke-linecap'] === 'round').length
  assert.equal(slots(), 2); assert.equal(slots({ 'bolt.hole': 'STD' }), 0)
  // welds are red lines: three for an angle, two for a plate, in both views
  const red = change => draw2d(change).shapes.filter(s => s[0] === 'path' && s[1].stroke === '#c0392b' && s[1]['stroke-width'] === 4).length
  assert.equal(red(), 0); assert.equal(red({ attach: 'WELD' }), 1 + 3); assert.equal(red({ kind: 'PLATE' }), 2 + 2)
  assert.ok(draw2d({}, true).shapes.some(s => /Thép góc L125/.test(s[2] ?? ''))); 
  // a vertical leg shows W normal to the section as a crossed circle, and E only when a case has it
  const marks = (change, load) => { const form = formOf(change, 'LRFD', load); return calculator.figure(toInput(calculator, form), null, false).shapes.map(s => s[2]) }
  const vert = marks({ orient: 'VERT' }); assert.ok(vert.includes('W') && !vert.includes('E')); const both = marks({ orient: 'VERT' }, { W: 9, H: 18, E: 3 }); assert.ok(both.includes('W') && both.includes('E')); assert.ok(!marks({}).includes('E') && marks({}, { W: 9, H: 18, E: 3 }).includes('E'))
  assert.equal(draw2d({ orient: 'VERT' }).shapes.filter(s => s[0] === 'circle' && s[1].fill === '#ffffff').length, 1)
  assert.ok(draw2d({ 'support.kind': 'OTHER' }).shapes.some(s => s[2] === 'Support thickness 10'))
  for (const change of [{ leg: 'UP' }, { kind: 'PLATE', 'bracket.ba': null, n: null, pitch: null, g: null }, { orient: 'VERT', slot: 'V', 'bolt.hole': 'LSL' }, { 'support.kind': 'OTHER', 'support.tf': null, 'support.d': null }, { 'bracket.t': null, 'bracket.L': null, 'bracket.bo': null, e: null, c: null }]) {
    const form = formOf(change); const g = calculator.figure(toInput(calculator, form), null, false)
    assert.ok(g.shapes.length > 15 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(g.shapes)), JSON.stringify(change))
  }
})

test('the 3D model draws in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(calculator, formOf(change)), vi)[0]
  const settings = [{}, { orient: 'VERT' }, { attach: 'WELD' }, { kind: 'PLATE' }, { kind: 'PLATE', orient: 'VERT', 'support.kind': 'OTHER' }, { leg: 'UP', 'support.axis': 'H' }]
  for (const vi of [true, false]) for (const setting of settings) {
    const model = modelOf(setting, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length >= 2 && model.scene.legend.length === 4, JSON.stringify(setting))
    if (!vi) { english(model.title); model.scene.legend.forEach(english) }
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(f.shapes.length > 30 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), JSON.stringify([setting, view]))
      const texts = f.shapes.filter(s => s[0] === 'text'); assert.ok(texts.length > 0 && texts.every(s => s[1]['font-size'] === 14))
    }
  }
  const filled = scene => scene.items.filter(i => i.fill)
  const extent = (scene, axis, fill) => { const v = filled(scene).filter(i => !fill || i.fill === fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  const least = (scene, axis, fill) => Math.min(...filled(scene).filter(i => i.fill === fill).flatMap(i => i.points.map(p => p[axis])))
  const faces = change => filled(modelOf(change).scene).length
  const PLATE = '#8fb0cf'; const STEEL = '#eef3f8'; const scene = modelOf().scene
  // the legend lists the larger parts first
  const legend = scene.legend; assert.match(legend[0], /^Supporting column 250 × 250 × 14 × 9/); assert.match(legend[1], /^Angle L125 × 100 × 12, L = 150/); assert.match(legend[2], /^2 M16 8\.8, s = 90, slotted holes/); assert.match(legend[3], /W at e_\{out\} = 75 and H/)
  assert.match(modelOf({}, true).scene.legend[0], /^Cột đỡ/); assert.match(modelOf({ 'support.axis': 'H' }).scene.legend[0], /^Supporting beam/); assert.match(modelOf({ 'support.kind': 'OTHER' }).scene.legend[0], /^Support thickness 10/); assert.match(modelOf({ attach: 'WELD' }).scene.legend[2], /fillet welds 6$/); assert.match(modelOf({ kind: 'PLATE' }).scene.legend[1], /^Bracket plate 100 × 150 × 12/)
  // horizontal leg: the angle is 100 out, 150 along y, 125 down from the top of the outstanding leg
  assert.equal(Math.round(extent(scene, 0, PLATE)), 100); assert.equal(Math.round(extent(scene, 1, PLATE)), 150); assert.equal(Math.round(extent(scene, 2, PLATE)), 125); assert.equal(Math.round(least(scene, 2, PLATE)), -125); assert.equal(Math.round(least(scene, 0, PLATE)), 0)
  assert.equal(Math.round(least(modelOf({ leg: 'UP' }).scene, 2, PLATE)), 0)
  // vertical leg: the root line stands up, the attached leg runs along y
  const vert = modelOf({ orient: 'VERT' }).scene; assert.equal(Math.round(extent(vert, 2, PLATE)), 150); assert.equal(Math.round(extent(vert, 1, PLATE)), 125); assert.equal(Math.round(extent(vert, 0, PLATE)), 100)
  const plate = modelOf({ kind: 'PLATE' }).scene; assert.equal(Math.round(extent(plate, 2, PLATE)), 12); assert.equal(Math.round(extent(plate, 0, PLATE)), 100)
  assert.equal(Math.round(extent(modelOf({ 'bracket.bo': 140, e: 120 }).scene, 0, PLATE)), 140)
  // the column stands behind the face x = 0: depth 250 along x, flange 250 across; a beam lies along y
  assert.equal(Math.round(extent(scene, 0, STEEL)), 250); assert.equal(Math.round(extent(scene, 1, STEEL)), 250); assert.ok(extent(scene, 2, STEEL) > 300); assert.equal(Math.round(Math.max(...filled(scene).filter(i => i.fill === STEEL).flatMap(i => i.points.map(p => p[0])))), 0)
  const beam = modelOf({ 'support.axis': 'H' }).scene; assert.equal(Math.round(extent(beam, 2, STEEL)), 250); assert.ok(extent(beam, 1, STEEL) > 300)
  assert.equal(Math.round(extent(modelOf({ 'support.kind': 'OTHER' }).scene, 0, STEEL)), 10)
  // a bolt is three hexagonal prisms of eight faces; welds are red lines
  assert.equal(faces({ n: 4, pitch: 30, 'support.kind': 'OTHER' }) - faces({ 'support.kind': 'OTHER' }), 2 * 24)
  const red = change => modelOf(change).scene.items.filter(i => i.line && i.color === '#c0392b' && i.w > 3)
  assert.equal(red({}).length, 0); assert.equal(red({ attach: 'WELD' }).length, 3); assert.equal(red({ kind: 'PLATE' }).length, 2)
  for (const i of red({ kind: 'PLATE' })) assert.equal(Math.round(Math.abs(i.points[1][1] - i.points[0][1])), 150)
  // the load arrow stands over e_out
  const arrow = scene.items.find(i => i.line && i.color === '#c0392b' && i.w === 2); assert.equal(arrow.points[1][0], 75)
  const dims = scene.dims.map(d => d.text); for (const t of ['e_{out} = 75', 'L = 150', 'b_{a} = 125']) assert.ok(dims.includes(t), t)
  assert.ok(modelOf({ e: 90 }).scene.dims.some(d => d.text === 'e_{out} = 90'))
  // hidden or empty fields never give NaN
  for (const change of [{ kind: 'PLATE', 'bracket.ba': null, n: null, pitch: null, g: null, leg: null }, { 'support.kind': 'OTHER', 'support.d': null, 'support.bf': null, 'support.tf': null, 'support.tw': null, 'support.k': null }, { attach: 'WELD', n: null, pitch: null, g: null, 'bolt.d': null }, { 'bracket.t': null, 'bracket.L': null, 'bracket.bo': null, 'bracket.ba': null, e: null, c: null, 'weld.w': null, 'support.t': null, 'support.x0': null }]) for (const vi of [true, false]) {
    const model = modelOf(change, vi); const f = draw(model.scene, model.view)
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)) && !/NaN|undefined|null/.test(model.scene.legend.join()), JSON.stringify(change))
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(model.scene.items.map(i => i.points))), JSON.stringify(change))
  }
  assert.ok(!/NaN|undefined|null/.test(JSON.stringify(model3d({}, false)[0].scene.legend))); assert.ok(!/NaN|undefined|null/.test(JSON.stringify(model3d(undefined, true)[0].scene.items.map(i => i.points))))
})

test('the report is complete in both languages', () => {
  for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) for (const setting of [{}, { attach: 'WELD' }, { kind: 'PLATE', orient: 'VERT' }]) {
    const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(setting)) write(form, k, v)
    const report = buildModuleReport({ calculator, form, locale }); assert.ok(report, 'report built')
    const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${locale} ${method}`)
    if (locale === 'en') {
      assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
      const block = h => JSON.stringify(report.blocks.find(b => b.heading === h))
      assert.match(block('References'), /360-10.*Steel Construction Manual/); assert.doesNotMatch(block('References'), /341-16|318-19|358-16|Design Guide 1,|Design Guide 4,/)
      assert.match(block('Basis'), /Design Guide 22, Sections 9\.3 and 9\.5/); assert.match(block('Notation'), method === 'LRFD' ? /φ/ : /Ω/)
      for (const h of ['Plate', 'Supporting member', ...(setting.attach || setting.kind ? ['Welds'] : ['Bolts'])]) assert.ok(report.blocks.some(b => b.heading === h), h)
      assert.match(block('Supporting member'), /J10-2/); assert.match(block('Plate'), /δ_\{lim\}|δ/)
      assert.match(block('Input'), /Facade|Service dead load of the facade/); assert.match(block('Required strengths'), /Facade dead load W/)
    } else assert.match(report.title, /Console liên kết mặt dựng/)
  }
})
