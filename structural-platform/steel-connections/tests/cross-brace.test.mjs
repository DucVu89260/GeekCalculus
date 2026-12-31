/**
 * X-bracing intersection (cross_brace): hand calculations. Units N, mm, MPa.
 *
 * DEFAULT CASE. Bay W = 5000, H = 3500: L = √(5000² + 3500²) = 6103.278, θ = atan(0.7) = 34.992°, 2θ = 69.984°,
 * sin 2θ = 2·0.7/1.49 = 0.939597, cos 2θ = (1 − 0.49)/1.49 = 0.342282.
 * Braces 2L 100 × 100 × 10 on both faces of a 12 mm plate, F_y = 345, F_u = 450, gage g_1 = 55, connectors at a = 600 (welded).
 * Brace 1 runs through; brace 2 is cut at c = 110 from the crossing and spliced with 3 M20 8.8-N per half at s = 70
 * (double shear, d_h = 22, deducted 24), end distances 40 on the brace and on the plate. Plate 12 × 240, K = 0.65.
 * Plate to brace 1: 2 M20 at 80 along brace 1.
 * Loads: case 1 N_1 = +200 kN, N_2 = −250 kN; case 2 N_1 = −250 kN, N_2 = +200 kN.
 * LRFD: φR_n. ASD: R_n/Ω with Ω = 1.67 (φ 0.90) and 2.00 (φ 0.75).
 *
 * A. SECTION (sharp corners). One angle: A_1 = 10·(100 + 100 − 10) = 1900.
 *    x̄ = ȳ = (100·10²/2 + 90·10·55)/1900 = (5000 + 49 500)/1900 = 28.6842.
 *    I_op,1 = I_ip,1 = 100·10³/12 + 1000·(28.6842 − 5)² + 10·90³/12 + 900·(55 − 28.6842)² = 8333 + 560 942 + 607 500 + 623 269 = 1 800 044.
 *    I_xy,1 = 1000·(5 − 28.6842)·(50 − 28.6842) + 900·(55 − 28.6842)·(5 − 28.6842) = −504 848 − 560 942 = −1 065 789.
 *    I_z = 1 800 044 − 1 065 789 = 734 254; r_z = √(734 254/1900) = 19.6583.
 *    Pair: A_g = 3800; r_ip = √(1 800 044/1900) = 30.7797; I_op = 2·[1 800 044 + 1900·(28.6842 + 6)²] = 8 171 467; r_op = 46.3723.
 *    Shear centre on the axis of symmetry at the middle of the connected legs: y_o = 28.6842 − 5 = 23.6842;
 *    r̄_o² = 23.6842² + (8 171 467 + 3 600 088)/3800 = 560.94 + 3097.78 = 3658.72 (E4-11); H = 1 − 560.94/3658.72 = 0.846684 (E4-10);
 *    J = 2·190·10³/3 = 126 667; F_crz = 77 200·126 667/(3800·3658.72) = 703.343 (E4-3).
 *
 * B. EFFECTIVE LENGTH OUT OF THE PLANE (elastic buckling of the pair, the other brace as a spring at mid-length).
 *    With v = (L/2)√(C/EI), K = π/(2v) on the full length L; ρ = N/C (+ when the other brace is in tension).
 *    Continuous strut held by a spring k at mid-length: antisymmetric mode v = π (K = 0.5); symmetric mode tan v = v − 16v³EI/(kL³),
 *    which is tan v = v − v·4C/(kL). With the spring that the restraint forms:
 *    a) restraint hinged at its splice, a taut string k = 4N/L:              tan v = v(1 − 1/ρ)
 *    b) restraint continuous, tension N, k = (4N/L)/[1 − tanh(u)/u], u = v√ρ: tan v − v + (v/ρ)[1 − tanh(u)/u] = 0
 *    c) strut hinged at its splice (it leans on the spring, C = kL/4):       1 − tanh(u)/u = ρ, K = π√ρ/(2u)
 *    Closed values: b) with ρ = 0 (k = 48EI/L³): tan v = v − v³/3, v = 2.20364, K = 0.71282; b) K = 0.5 as soon as
 *    1 − tanh(π√ρ)/(π√ρ) ≤ ρ, that is ρ ≥ 0.5932; c) with ρ = 0: C = 12EI/L², K = π/√12 = 0.90690; a) with ρ = 0: K = 1.
 *    Published for identical continuous diagonals (secondary sources): K = 0.5 for about equal forces (AISC 360-16 Commentary 7.2);
 *    Picard and Beaulieu (1987): K = √(0.523 − 0.428T/C) ≥ 0.50, which is 0.723 at T = 0 and 0.50 from T = 0.64C.
 *    Case 1, brace 2 in compression (hinged strut, continuous restraint), ρ = 200/250 = 0.8 ≥ 0.5932: K = 0.5.
 *    Case 2, brace 1 in compression (continuous strut, hinged restraint), ρ = 0.8: tan v = −0.25v: v = 2.570432
 *    (tan 2.570432 = −0.642608), K = π/5.140863 = 0.611102.
 *
 * C. COMPRESSION, C = 250 000.
 *  1 In the plane (c1In, c2In), K = 0.5: KL/r = 3051.64/30.7797 = 99.144; F_e = π²·200 000/99.144² = 200.814;
 *    F_cr = 0.658^(345/200.814)·345 = 168.085 (E3-2); P_n = 168.085·3800 = 638 723; φ: 574 851; Ω: 382 469.
 *  2 Brace 2 out of the plane (c2Out), K = 0.5: (KL/r)_o = 3051.64/46.3723 = 65.807; a/r_i = 600/19.6583 = 30.52 ≤ 40: (KL/r)_m = 65.807 (E6-2a);
 *    F_ey = 455.806; F_cry = 0.658^(345/455.806)·345 = 251.324; F_cr = (251.324 + 703.343)/(2·0.846684)·[1 − √(1 − 4·251.324·703.343·0.846684/954.667²)]
 *    = 563.770·0.414225 = 233.527 (E4-2); P_n = 887 404; φ: 798 664; Ω: 531 380.
 *  3 Brace 1 out of the plane (c1Out), K = 0.611102: (KL/r)_o = 3729.73/46.3723 = 80.430; F_ey = 305.135; F_cry = 214.930;
 *    F_cr = 202.393; P_n = 769 094; φ: 692 184; Ω: 460 535.
 *
 * D. TENSION, T = 200 000.
 *  4 Yield (c1Yield, c2Yield), D2-1: 345·3800 = 1 311 000; φ = 0.9: 1 179 900; Ω: 785 030.
 *  5 Brace 1 at the holes of the crossing (c1Net): A_n = 3800 − 2·24·10 = 3320, U = 1 (no force leaves the brace there):
 *    450·3320 = 1 494 000; φ = 0.75: 1 120 500; Ω: 747 000.
 *  6 Brace 2 at the splice (c2Net): U = 1 − x̄/l = 1 − 28.6842/140 = 0.795113 (Case 2; Case 8 with 3 bolts gives 0.60):
 *    450·3320·0.795113 = 1 187 898; φ: 890 924; Ω: 593 949.
 *  7 Block shear of brace 2 (c2Block), both angles t = 20: l_v = 2·70 + 40 = 180; A_gv = 3600; A_nv = (180 − 2.5·24)·20 = 2400;
 *    b_nt = 100 − 55 − 12 = 33, A_nt = 33·20 = 660: min(0.6·450·2400 = 648 000; 0.6·345·3600 = 745 200) + 450·660 = 945 000; φ: 708 750; Ω: 472 500.
 *  8 Block shear of the plate (plateBlock): bolt line in the middle of 240: A_gv = 180·12 = 2160; A_nv = 120·12 = 1440; A_nt = (120 − 12)·12 = 1296:
 *    min(388 800; 447 120) + 583 200 = 972 000; φ: 729 000; Ω: 486 000.
 *  9 Whitmore: l_w = 2·140·tan 30° = 161.658 ≤ 240. Net (plateNet): A_n = (161.658 − 24)·12 = 1651.90; 0.85A_g = 0.85·1939.90 = 1648.91 governs (J4.1):
 *    450·1648.91 = 742 011; φ: 556 508; Ω: 371 005. Yield (whitmore, demand |N_2|): 345·1939.90 = 669 264; φ = 0.9: 602 338; Ω: 400 757.
 * 10 Plate through the crossing (plateCentre): the two holes of the plate to brace 1 lie on brace 1: across brace 2 they are
 *    g = 80·0.939597 = 75.168 apart and along it s = 80·0.342282 = 27.383: s²/4g = 2.494; b_n = 240 − 2·24 + 2.494 = 194.494 (B4.3b);
 *    A_n = 2333.93 ≤ 0.85·2880 = 2448: 450·2333.93 = 1 050 266; φ: 787 700; Ω: 525 133.
 *
 * E. SPLICE AND CROSSING.
 * 11 Bolts (bolts), demand |N_2|: shear 2·0.45·800·314.159 = 226 195 per bolt. Plate: end bolt l_c = 40 − 11 = 29: 1.2·29·12·450 = 187 920;
 *    inner l_c = 48: min(311 040; 2.4·20·12·450 = 259 200) = 259 200. Angles (t = 20): 313 200 and 432 000.
 *    Tension (case 2): the bolt nearest to the crossing pulls on the cut end of the angles, min(226 195; 313 200; 259 200) = 226 195; the outermost
 *    bolt pulls on the plate end, min(226 195; 187 920; 432 000) = 187 920; R_n = 2·226 195 + 187 920 = 640 309; φ: 480 232; Ω: 320 155.
 *    Compression (case 1): no free edge ahead of a bolt: R_n = 3·226 195 = 678 584; φ: 508 938; Ω: 339 292.
 *    Ratio 250/508.938 = 0.4912 (LRFD), 250/339.292 = 0.7368 (ASD): governs.
 * 12 Plate in compression between the first bolt and the crossing (plateBuckling): L = 110 + 40 = 150; KL/r = 0.65·150·√12/12 = 28.146 > 25;
 *    F_e = 2491.73; F_cr = 0.658^(345/2491.73)·345 = 325.575; P_n = 325.575·161.658·12 = 631 582; φ = 0.9: 568 424; Ω: 378 193.
 * 13 Bracing force at the crossing (node), Eq. A-6-3: P_rb = 0.01·250 000 = 2500 against two bolts in tension,
 *    2·0.75·800·314.159 = 376 991; φ: 282 743; Ω: 188 496.
 * 14 Least c: the corner of the cut end must clear brace 1. With offsets −55..45 about the gage line:
 *    c ≥ max(45·0.342282 + 55; 45 + 55·0.342282)/0.939597 = 70.403/0.939597 = 74.93.
 *
 * F. BRANCHES.
 * 15 Welded splice, 4 fillets 6 × 160 per half: 0.6·482·0.70711·6·640 = 785 262; φ: 588 946. Shear lag U = 1 − 28.6842/160 = 0.820724:
 *    450·3800·0.820724 = 1 403 438. Base metal: angles 0.6·450·(4·160·10) = 1 728 000; plate 0.6·450·(2·160·12) = 1 036 800.
 *    Plate block: 0.6·345·3840 + 450·100·12 = 794 880 + 540 000 = 1 334 880. Whitmore 100 + 2·160·tan 30° = 284.8, limited to 240: 345·2880 = 993 600.
 *    Plate in compression: L = c = 110: KL/r = 20.64 ≤ 25: P_n = F_yA_g = 993 600 (J4-6).
 * 16 Plate welded to brace 1, 2 fillets 6 × 120: 0.6·482·0.70711·6·240 = 294 473; no holes in brace 1, no net section check.
 * 17 Two bolt lines (2L 150 × 100 × 10, connected leg 150, lines at 55 and 115 from the heel, g = 60, c = 130):
 *    A_1 = 2400; x̄ = (150·50 + 900·55)/2400 = 23.75; A_n = 4800 − 4·24·10 = 3840; U = 1 − 23.75/140 = 0.830357: 450·3840·0.830357 = 1 434 857.
 *    Block of the brace (t = 20): between the lines, two planes: 0.6·450·2·120·20 + 450·(60 − 24)·20 = 1 296 000 + 324 000 = 1 620 000;
 *    from the first line to the toe, one plane: 648 000 + 450·(150 − 55 − 36)·20 = 1 179 000 governs.
 *    Block of the plate: two planes 777 600 + 450·36·12 = 972 000 governs (one plane to an edge: 388 800 + 450·114·12 = 1 004 400).
 *    Whitmore 60 + 161.658 = 221.658: net A_n = (221.658 − 48)·12 = 2083.90 ≤ 0.85·2659.90: 937 754. Bolts 2·640 309 = 1 280 619.
 *    Least c = (95 + 55·0.342282)/0.939597 = 121.14.
 * 18 Single angles L 100 × 100 × 10, both continuous, one bolt (type PIN), N_1 = +60, N_2 = −60 kN: ρ = 1, K = 0.5;
 *    KL/r_z = 3051.64/19.6583 = 155.234; F_e = 81.914; F_y/F_e = 4.21 > 2.25: F_cr = 0.877·81.914 = 71.838 (E3-3);
 *    P_n = 71.838·1900 = 136 493; φ: 122 843; Ω: 81 732. Yield 345·1900 = 655 500; net (1900 − 240)·450 = 747 000; one bolt 188 496.
 * 19 Slender single angle L 100 × 100 × 8 (bay 2000 × 1500, L = 2500): b/t = 12.5 > 0.45√(E/F_y) = 10.835:
 *    Q_s = 1.34 − 0.76·12.5·√(345/200 000) = 0.945435 (E7-11). A = 8·192 = 1536; r_z = 19.7652; KL/r = 1250/19.7652 = 63.242; F_e = 493.528;
 *    F_cr = Q·0.658^(Q·F_y/F_e)·F_y = 0.945435·0.658^0.660905·345 = 247.352 (E7-2); P_n = 379 933. b/t > 20: outside the scope (E4), REVIEW.
 * 20 Flat bars 100 × 10 in tension: yield 345 000; net (1000 − 240)·450 = 342 000 (U = 1); 3 bolts in single shear 3·113 097 = 339 292
 *    (bearing on the 10 mm bar: 156 600 and 216 000 do not govern); block 0.6·450·1200 + 450·380 = 495 000.
 * 21 Entered K = 0.7: (KL/r)_o = 92.130; P_n = 670 200. Snug-tight connectors: (KL/r)_m = √(65.807² + 30.521²) = 72.541 (E6-1): P_n = 834 102.
 *    Welded connectors at a = 1000: a/r_i = 50.87 > 40: (KL/r)_m = √(65.807² + (0.5·50.869)²) = 70.552 (E6-2b).
 * 22 Both braces in compression, 100 kN each (ρ = −1), brace 2 spliced: the string pushes instead of holding: tan v = 2v, v = 1.165561, K = 1.34767
 *    for both braces (the pair has one buckling load). Both continuous: K = 1.
 * 23 Slip-critical, Class A: one bolt 0.30·1.13·T_b·2 planes; three bolts, φ = 1.00 (standard holes).
 * 24 Both tearout values below the bolt shear, tension 150 kN, edge distances 30 (l_c = 19), 2 bolts:
 *    2L with t = 6 (12 for two) on a 10 mm plate: brace 1.2·19·12·450 = 123 120, plate 1.2·19·10·450 = 102 600: R_n = 225 720; φ: 169 290; Ω: 112 860.
 *    L with t = 8 on an 8 mm plate: 2·1.2·19·8·450 = 164 160. Flat bar 120 × 8, 8 mm plate, 3 bolts: 2·82 080 + 113 097 = 277 257.
 * 25 Lap on one face in compression: L 100 × 100 × 10, plate 12 × 240, 4 bolts, C = 300 kN. l_w = min(2·210·tan 30° = 242.5; 240) = 240, L = 150, K = 1.2:
 *    KL/r = 180·√12/12 = 51.962; F_e = π²·200 000/2700 = 731.082; F_cr = 0.658^(345/731.082)·345 = 283.165; P_n = 815 515; φ: 733 963; Ω: 488 332.
 *    e = (10 + 12)/2 = 11; M = 3.3 kN·m; I = 240·12³/12 = 34 560; P_e1 = π²·200 000·34 560/180² = 2 105 515; M_n = 345·240·144/4 = 2 980 800.
 *    LRFD: B_1 = 1/(1 − 300 000/2 105 515) = 1.16616; ratio 0.40873 + 8/9·3.84833/2.68272 = 1.6838.
 *    ASD: B_1 = 1/(1 − 480 000/2 105 515) = 1.29530; ratio 0.61432 + 8/9·4.27449/1.78491 = 2.7430. The 12 mm plate is not enough.
 * 26 Node bolts on the plate, p_c = 230: 120 − 115·0.939597 = 11.95 < 26 (Table J3.4M). Plate welded to brace 1, l_c = 250: the ends of the weld at the
 *    heel side lie 125·0.939597 + 55·0.342282 = 136.28 from the axis of the plate, outside b_p/2 = 120.
 * 27 Bay 400 × 300, L = 500: half the plate 110 + 40 + 140 + 40 = 330 > L/2 = 250. In general half of the brace holds the splice and an end connection
 *    as long as half the splice: 330 + 220 = 550 ≤ L/2.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { context, evaluate } from '../engine/core.mjs'
import { bolt as boltOf, boltSlip } from '../engine/bolts.mjs'
import { compute, defaults, fieldsOf, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { crossBrace as calculator, effectiveK, layout, model3d, section } from '../modules/cross-brace.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const near = (a, b, name, tol = 5e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${name}: ${a} against ${b}`)
const CASE1 = { N1: 200, N2: -250 }; const CASE2 = { N1: -250, N2: 200 }
/** Form with one load case, so that a test sees one set of forces. */
const formOf = (change = {}, method = 'LRFD', load = CASE1) => { const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(change)) write(form, k, v); form.cases = [{ name: '1', ...load }]; return form }
const run = (change, method, load) => compute(calculator, formOf(change, method, load))
const by = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `check ${id} missing`); return k }
const stepOf = (k, label) => { const s = k.steps.find(x => x.label === label); assert.ok(s, `${k.id}: step ${label} missing`); return s.value }
const OMEGA = { 0.9: 1.67, 0.75: 2, 1: 1.5 }
/** Checks `expected` = { id: [demand, R_n, φ] } in both methods. */
function compare(change, load, expected, tol = 5e-6) {
  for (const method of ['LRFD', 'ASD']) {
    const r = run(change, method, load); assert.equal(r.status, 'COMPUTED', `${JSON.stringify(change)}: ${r.missing}`)
    for (const [id, [demand, Rn, phi]] of Object.entries(expected)) {
      const k = by(r, id); const capacity = method === 'LRFD' ? phi * Rn : Rn / OMEGA[phi]
      near(k.demand, demand, `${method} ${id} demand`, tol); near(k.capacity, capacity, `${method} ${id} capacity`, tol); near(k.ratio, demand / capacity, `${method} ${id} ratio`, tol)
    }
  }
  return run(change, 'LRFD', load)
}
/** Every printed line evaluates to the value used, and no English text holds Vietnamese letters. */
function inspect(form, name) {
  const r = compute(calculator, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  assert.equal(new Set(r.checks.map(k => k.id)).size, r.checks.length, `${name}: check ids are unique`)
  assert.equal(new Set(r.detail.map(k => k.id)).size, r.detail.length, `${name}: rule ids are unique`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason); assert.ok(['brace', 'bolts', 'plate', 'welds'].includes(k.group), `${k.id} ${k.group}`)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && Number.isFinite(k.ratio) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); assert.ok(!/—/.test(JSON.stringify([s.label, s.formula]))); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); r.notes.forEach(n => assert.ok(!/—|NaN|undefined/.test(n.join(' '))))
  const input = toInput(calculator, form)
  for (const vi of [true, false]) {
    const f = calculator.figure(input, r, vi)
    assert.ok(f.shapes.length > 15 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); if (!vi) f.shapes.forEach(s => english(s[2]))
    const [m] = model3d(input, vi); const d = draw(m.scene, m.view)
    assert.ok(d.shapes.length > 20 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(d.shapes)) && !/NaN|undefined/.test(m.scene.legend.join()), `${name}: model`); if (!vi) m.scene.legend.forEach(english)
  }
  return r
}

// A. and B.
const L = Math.hypot(5000, 3500); const A1 = 1900; const X = 54500 / 1900; const I1 = 100 * 1000 / 12 + 1000 * (X - 5) ** 2 + 10 * 90 ** 3 / 12 + 900 * (55 - X) ** 2
const IXY = 1000 * (5 - X) * (50 - X) + 900 * (55 - X) * (5 - X); const RZ = Math.sqrt((I1 - Math.abs(IXY)) / A1); const RIP = Math.sqrt(I1 / A1); const ROP = Math.sqrt((I1 + A1 * (X + 6) ** 2) / A1)
const R02 = (X - 5) ** 2 + (2 * (I1 + A1 * (X + 6) ** 2) + 2 * I1) / 3800; const HH = 1 - (X - 5) ** 2 / R02; const FZ = 77200 * (2 * 190 * 1000 / 3) / (3800 * R02)
const column = (Fe, Fy = 345, Q = 1) => (Q * Fy / Fe <= 2.25 ? Q * 0.658 ** (Q * Fy / Fe) * Fy : 0.877 * Fe)
const flexural = (KL, r, A, Q = 1) => column(Math.PI ** 2 * 200000 / (KL / r) ** 2, 345, Q) * A
/** Double angles about the axis of symmetry, E4-2 with the slenderness (KL/r)_m. */
const torsional = sm => { const y = column(Math.PI ** 2 * 200000 / sm ** 2); return (y + FZ) / (2 * HH) * (1 - Math.sqrt(1 - 4 * y * FZ * HH / (y + FZ) ** 2)) * 3800 }
const K1 = Math.PI / (2 * 2.5704315603) // tan v = −0.25v

test('section properties from the leg sizes', () => {
  near(X, 28.68421, 'x̄'); near(I1, 1800043.86, 'I1'); near(IXY, -1065789.47, 'Ixy'); near(RZ, 19.65832, 'rz'); near(RIP, 30.77973, 'rip'); near(ROP, 46.37225, 'rop'); near(R02, 3658.7193, 'r02'); near(HH, 0.8466836, 'H'); near(FZ, 703.34265, 'Fz')
  const s = section('2L', { b: 100, d: 100, t: 10, Fy: 345 }, 12)
  near(s.A, 3800, 'A'); near(s.xbar, X, 'x̄'); near(s.ybar, X, 'ȳ'); near(s.rz, RZ, 'rz'); near(s.rip, RIP, 'rip'); near(s.rop, ROP, 'rop'); near(s.r02, R02, 'r02'); near(s.H, HH, 'H'); near(s.J, 126666.667, 'J'); assert.equal(s.Q, 1)
  // an equal angle: the principal axes are at 45°, I_z = I − |I_xy| and I_w = I + |I_xy|
  const one = section('L', { b: 100, d: 100, t: 10, Fy: 345 }); near(one.A, 1900, 'A'); near(one.rz, RZ, 'rz'); near(one.Iop, I1 - Math.abs(IXY), 'Iz')
  // unequal angle 150 × 100 × 10, connected leg 150: centroid by hand, and the principal moments keep the trace and the determinant
  const u = section('L', { b: 150, d: 100, t: 10, Fy: 345 }); near(u.A, 2400, 'A'); near(u.xbar, 23.75, 'x̄'); near(u.ybar, (10 * 150 ** 2 / 2 + 90 * 100 / 2) / 2400, 'ȳ')
  const Iw = u.Iop1 + u.Iip1 - u.Iop; near(u.Iop * Iw, u.Iop1 * u.Iip1 - u.Ixy ** 2, 'determinant', 1e-9); assert.ok(u.Iop < Math.min(u.Iop1, u.Iip1))
  // slender legs
  near(section('L', { b: 100, d: 100, t: 8, Fy: 345 }).Q, 1.34 - 0.76 * 12.5 * Math.sqrt(345 / 200000), 'Qs E7-11'); near(section('L', { b: 125, d: 125, t: 5, Fy: 345 }).Q, 0.53 * 200000 / (345 * 25 ** 2), 'Qs E7-12')
  const flat = section('FLAT', { b: 100, t: 10 }); near(flat.A, 1000, 'A'); near(flat.rop, 10 / Math.sqrt(12), 'rop'); near(flat.rip, 100 / Math.sqrt(12), 'rip')
})

/**
 * Independent check of the effective length factor: finite differences of the two bars that share the deflection at mid-length.
 * Energy: bending Σ(y[k−1] − 2y[k] + y[k+1])²·EI/h³, axial load −P/h·Σ(y[k+1] − y[k])². A hinge removes the bending term at the middle node.
 * The least load factor at which K_b − λK_g stops being positive definite gives K = π/(n√λ).
 */
function finiteDifferenceK({ rho, strut, restraint, n = 48 }) {
  const m = n - 1; const mid = n / 2 - 1; const second = k => (k === mid ? mid : m + (k < mid ? k : k - 1)); const N = 2 * m - 1
  const Kb = Array.from({ length: N }, () => new Float64Array(N)); const Kg = Array.from({ length: N }, () => new Float64Array(N))
  const add = (M, ids, coef, s) => { for (let a = 0; a < ids.length; a++) for (let b = 0; b < ids.length; b++) if (ids[a] >= 0 && ids[b] >= 0) M[ids[a]][ids[b]] += s * coef[a] * coef[b] }
  for (const [map, hinged, axial] of [[k => k, strut === 'HINGED', 1], [second, restraint === 'HINGED', -rho]]) {
    const id = k => (k < 0 || k >= m ? -1 : map(k))
    for (let k = 0; k < m; k++) if (!(hinged && k === mid)) add(Kb, [id(k - 1), id(k), id(k + 1)], [1, -2, 1], 1)
    for (let k = -1; k < m; k++) add(Kg, [id(k), id(k + 1)], [-1, 1], axial)
  }
  const definite = lam => { const A = Kb.map((r, a) => Array.from(r, (v, b) => v - lam * Kg[a][b])); for (let p = 0; p < N; p++) { const d = A[p][p]; if (!(d > 0)) return false; for (let r = p + 1; r < N; r++) { const f = A[r][p] / d; if (f) for (let q = p; q < N; q++) A[r][q] -= f * A[p][q] } } return true }
  let lo = 0; let hi = 1e-6; while (definite(hi)) hi *= 2
  for (let k = 0; k < 50; k++) { const c = (lo + hi) / 2; if (definite(c)) lo = c; else hi = c }
  return Math.PI / (n * Math.sqrt(lo))
}

test('effective length factor of the compression brace: closed values, published values and an independent buckling analysis', () => {
  const K = (rho, strut = 'CONT', restraint = 'CONT') => effectiveK({ C: 100000, N: 100000 * rho, strut, restraint }).K
  // both continuous
  near(K(0), 0.7128177, 'spring 48EI/L³', 1e-6); near(K(1), 0.5, 'equal forces'); near(K(2), 0.5, 'more tension'); near(K(0.6), 0.5, 'above the threshold'); assert.ok(K(0.59) > 0.5 && K(0.59) < 0.502); near(K(-1), 1, 'equal compressions')
  // the other brace hinged at its splice: a taut string
  near(K(0, 'CONT', 'HINGED'), 1, 'no restraint'); near(K(1, 'CONT', 'HINGED'), 0.5, 'string holds'); near(K(0.8, 'CONT', 'HINGED'), K1, 'case 2'); near(K1, 0.6111022, 'K by hand', 1e-6); near(Math.tan(2.5704315603), -0.25 * 2.5704315603, 'root', 1e-8)
  near(K(-1, 'CONT', 'HINGED'), Math.PI / (2 * 1.1655611852), 'tan v = 2v'); near(Math.tan(1.1655611852), 2 * 1.1655611852, 'root', 1e-8)
  // the strut hinged at its splice
  near(K(0, 'HINGED'), Math.PI / Math.sqrt(12), 'C = 12EI/L²'); near(K(0.8, 'HINGED'), 0.5, 'case 1'); near(K(1, 'HINGED'), 0.5, 'held'); near(K(-1, 'HINGED'), 1.3476738, 'pushed', 1e-6)
  // never below the half length, and less restraint never helps
  for (const [s, r] of [['CONT', 'CONT'], ['CONT', 'HINGED'], ['HINGED', 'CONT']]) { let last = 0.5; for (const rho of [3, 1, 0.8, 0.6, 0.5, 0.3, 0.1, 0, -0.3, -0.7, -1, -1.5, -3]) { const k = K(rho, s, r); assert.ok(k >= last - 1e-9 && k >= 0.5, `${s} ${r} ${rho}: ${k}`); last = k } }
  for (const rho of [0.9, 0.5, 0.2, 0, -0.5]) { assert.ok(K(rho, 'CONT', 'HINGED') >= K(rho) - 1e-9, `string ${rho}`); assert.ok(K(rho, 'HINGED') >= K(rho) - 1e-9, `hinged strut ${rho}`) }
  // both in compression: the pair has one load factor, so K_1²C_1 = K_2²C_2
  for (const q of [0.3, 0.7, 1, 1.6]) { near(K(-q, 'CONT', 'HINGED') ** 2, effectiveK({ C: 100000 * q, N: -100000, strut: 'HINGED', restraint: 'CONT' }).K ** 2 * q, `pair ${q}`, 1e-7); near(K(-q) ** 2, effectiveK({ C: 100000 * q, N: -100000, strut: 'CONT', restraint: 'CONT' }).K ** 2 * q, `continuous pair ${q}`, 1e-7) }
  // secondary source, Picard and Beaulieu (1987): K = √(0.523 − 0.428T/C) ≥ 0.5. The analysis lies within 4.5 % of it and never above.
  for (const rho of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1]) { const pb = Math.sqrt(Math.max(0.25, 0.523 - 0.428 * rho)); const k = K(rho); assert.ok(k <= pb + 1e-9 && k >= 0.955 * pb, `${rho}: ${k} against ${pb}`) }
  // independent finite difference analysis
  for (const [s, r] of [['CONT', 'CONT'], ['CONT', 'HINGED'], ['HINGED', 'CONT']]) for (const rho of [1.5, 0.8, 0.55, 0.3, 0, -0.5, -1, -2]) near(K(rho, s, r), finiteDifferenceK({ rho, strut: s, restraint: r }), `${s} ${r} ${rho}`, 2e-3)
  // the printed lines evaluate
  for (const [s, r] of [['CONT', 'CONT'], ['CONT', 'HINGED'], ['HINGED', 'CONT']]) for (const rho of [1.5, 0.8, 0.55, 0.3, 0, -0.5, -1, -2]) for (const line of effectiveK({ C: 100000, N: 100000 * rho, strut: s, restraint: r }).steps) near(evaluate(line), line.value, `${s} ${r} ${rho} ${line.label}`, 1e-9)
})

test('the defaults pass in LRFD and ASD with a realistic utilisation', () => {
  for (const [method, ratio] of [['LRFD', 250000 / 508938.01], ['ASD', 250000 / 339292.007]]) {
    const form = defaults(calculator); form.method = method; const r = inspect(form, method)
    assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'bolts'); near(r.governing.ratio, ratio, method, 1e-6)
    assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95, `${method} ${r.governing.ratio}`)
    assert.ok(r.checks.every(k => k.status === 'PASS') && r.detail.every(d => d.status === 'PASS'))
    assert.deepEqual(r.checks.map(k => k.id).sort(), ['bolts', 'c1In', 'c1Net', 'c1Out', 'c1Yield', 'c2Block', 'c2In', 'c2Net', 'c2Out', 'c2Yield', 'node', 'plateBlock', 'plateBuckling', 'plateCentre', 'plateNet', 'whitmore'])
    near(r.geometry.L, L, 'L'); near(r.geometry.theta, 34.99202, 'θ')
  }
})

test('case 1, brace 2 in compression: every limit state against the hand calculation', () => {
  const r = compare({}, CASE1, {
    c1Yield: [200000, 1311000, 0.9], c1Net: [200000, 1494000, 0.75], c2In: [250000, 638723.10, 0.9], c2Out: [250000, 887404.24, 0.9], bolts: [250000, 678584.013, 0.75],
    whitmore: [250000, 669264.43, 0.9], plateBuckling: [250000, 631581.95, 0.9], node: [2500, 376991.118, 0.75],
    c2Yield: [0, 1311000, 0.9], c2Net: [0, 1187898.50, 0.75], c2Block: [0, 945000, 0.75], plateBlock: [0, 972000, 0.75], plateNet: [0, 742010.57, 0.75], plateCentre: [0, 1050266.35, 0.75],
  })
  assert.ok(!r.checks.some(k => ['c1In', 'c1Out'].includes(k.id)), 'brace 1 is in tension')
  near(by(r, 'c2In').capacity, 0.9 * flexural(0.5 * L, RIP, 3800), 'in-plane formula', 1e-9); near(by(r, 'c2Out').capacity, 0.9 * torsional(0.5 * L / ROP), 'out-of-plane formula', 1e-9)
  const o = by(r, 'c2Out'); near(stepOf(o, 'ρ'), 0.8, 'ρ'); near(stepOf(o, 'K_{op}'), 0.5, 'K'); near(stepOf(o, '(KL/r)_{o}'), 65.80743, 'KL/r'); near(stepOf(o, 'a/r_{i}'), 30.52142, 'a/ri'); near(stepOf(o, '(KL/r)_{m}'), 65.80743, 'modified')
  near(stepOf(o, 'F_{cry}'), 251.32405, 'Fcry'); near(stepOf(o, 'F_{crz}'), 703.34265, 'Fcrz'); near(stepOf(o, 'F_{cr}'), 233.52743, 'Fcr'); assert.equal(o.clause, 'E4, E6')
  const n = by(r, 'c2In'); near(stepOf(n, 'K_{ip}'), 0.5, 'K in plane'); near(stepOf(n, 'KL/r'), 99.14445, 'KL/r'); near(stepOf(n, 'F_{e}'), 200.81352, 'Fe'); near(stepOf(n, 'F_{cr}'), 168.08503, 'Fcr'); assert.equal(n.clause, 'E3')
  const b = by(r, 'bolts'); near(stepOf(b, 'r_{nv}'), 226194.671, 'bolt shear'); near(stepOf(b, 'r_{ni1}'), 259200, 'plate inner'); near(stepOf(b, 'r_{ni2}'), 432000, 'angles inner')
  assert.ok(!b.steps.some(s => /r_\{ne/.test(s.label)), 'no free edge ahead of a bolt in compression')
  near(b.ratio, 0.491219, 'governing ratio', 1e-5); near(by(run({}, 'ASD', CASE1), 'bolts').ratio, 0.736828, 'governing ratio ASD', 1e-5)
  const p = by(r, 'plateBuckling'); near(stepOf(p, 'L'), 150, 'free length'); near(stepOf(p, 'KL/r'), 28.14583, 'plate KL/r'); near(stepOf(p, 'l_{w}'), 161.65808, 'Whitmore'); near(stepOf(p, 'F_{cr}'), 325.575, 'plate Fcr')
  near(stepOf(by(r, 'node'), 'P_{rb}'), 2500, 'bracing force'); assert.equal(by(r, 'node').clause, 'J3.6, Appendix 6.2')
  near(stepOf(by(r, 'c1Net'), 'A_{n}'), 3320, 'An'); near(stepOf(by(r, 'c1Net'), 'U'), 1, 'U')
  assert.equal(r.detail.find(d => d.id === 'stitch').status, 'PASS'); near(r.detail.find(d => d.id === 'stitch').limit, 0.75 * 99.14445, 'three quarters of the governing slenderness')
})

test('case 2, brace 1 in compression and brace 2 in tension', () => {
  const r = compare({}, CASE2, {
    c1In: [250000, 638723.10, 0.9], c1Out: [250000, 769093.81, 0.9], c2Yield: [200000, 1311000, 0.9], c2Net: [200000, 1187898.50, 0.75], c2Block: [200000, 945000, 0.75], plateBlock: [200000, 972000, 0.75],
    plateNet: [200000, 742010.57, 0.75], plateCentre: [200000, 1050266.35, 0.75], whitmore: [200000, 669264.43, 0.9], bolts: [200000, 640309.342, 0.75], node: [2500, 376991.118, 0.75], c1Yield: [0, 1311000, 0.9], c1Net: [0, 1494000, 0.75], plateBuckling: [0, 631581.95, 0.9],
  })
  assert.ok(!r.checks.some(k => ['c2In', 'c2Out'].includes(k.id)), 'brace 2 is in tension')
  const o = by(r, 'c1Out'); near(stepOf(o, 'ρ'), 0.8, 'ρ'); near(stepOf(o, 'v'), 2.5704315603, 'v', 1e-9); near(stepOf(o, 'K_{op}'), K1, 'K', 1e-9); near(stepOf(o, '(KL/r)_{o}'), 80.43013, 'KL/r'); near(stepOf(o, 'F_{cr}'), 202.39311, 'Fcr')
  near(o.capacity, 0.9 * torsional(K1 * L / ROP), 'formula', 1e-8)
  near(stepOf(by(r, 'c2Net'), 'U'), 1 - X / 140, 'U'); near(stepOf(by(r, 'c2Net'), 'A_{n}'), 3320, 'An')
  const bt = by(r, 'bolts'); near(stepOf(bt, 'r_{ne1}'), 187920, 'plate end'); near(stepOf(bt, 'r_{ne2}'), 313200, 'angles end'); near(stepOf(bt, 'r_{a}'), 226194.671, 'bolt nearest to the crossing'); near(stepOf(bt, 'r_{o}'), 187920, 'outermost bolt')
  const blk = by(r, 'c2Block'); near(stepOf(blk, 'A_{nt}'), 660, 'Ant'); near(stepOf(by(r, 'plateBlock'), 'A_{nt}'), 1296, 'Ant of the plate'); near(stepOf(blk, 'l_{v}'), 180, 'lv'); near(stepOf(blk, 'A_{gv}'), 3600, 'Agv'); near(stepOf(blk, 'A_{nv}'), 2400, 'Anv'); near(stepOf(blk, 'b_{nt}'), 33, 'net tension width')
  const pb = by(r, 'plateBlock'); near(stepOf(pb, 'A_{gv}'), 2160, 'Agv'); near(stepOf(pb, 'b_{nt}'), 108, 'net tension width')
  const net = by(r, 'plateNet'); near(stepOf(net, 'A_{n}'), 1651.89690, 'An'); near(stepOf(net, 'A_{e}'), 0.85 * 161.6580754 * 12, 'Ae')
  const c = by(r, 'plateCentre'); near(stepOf(c, 's'), 80 * 0.51 / 1.49, 's'); near(stepOf(c, 'g'), 80 * 1.4 / 1.49, 'g'); near(stepOf(c, 'b_{n}'), 194.493768, 'bn')
  // the envelope of the two default cases keeps the worse of each
  const both = compute(calculator, defaults(calculator)); for (const k of both.checks) near(k.ratio, Math.max(run({}, 'LRFD', CASE1).checks.find(q => q.id === k.id)?.ratio ?? 0, r.checks.find(q => q.id === k.id)?.ratio ?? 0), k.id, 1e-12)
})

test('welded splice and welded plate', () => {
  for (const load of [CASE1, CASE2]) {
    const T = Math.max(0, load.N2) * 1000; const C = Math.max(0, -load.N2) * 1000; const N = Math.abs(load.N2) * 1000
    const r = compare({ attach: 'WELD' }, load, { weld: [N, 785261.879, 0.75], c2Net: [T, 1403437.5, 0.75], c2Base: [N, 1728000, 0.75], plateBase: [N, 1036800, 0.75], plateBlock: [T, 1334880, 0.75], whitmore: [N, 993600, 0.9], plateBuckling: [C, 993600, 0.9], plateCentre: [T, 1050266.35, 0.75] })
    assert.ok(!r.checks.some(k => ['bolts', 'c2Block', 'plateNet', 'slip'].includes(k.id))); near(stepOf(by(r, 'c2Net'), 'U'), 0.8207237, 'U'); near(stepOf(by(r, 'plateBuckling'), 'L'), 110, 'free length'); near(stepOf(by(r, 'plateBuckling'), 'KL/r'), 20.64027, 'KL/r')
    assert.ok(r.detail.some(d => d.id === 'weld-min') && r.detail.every(d => d.status === 'PASS'))
  }
  // plate welded to brace 1: no holes in brace 1 and none in the plate at the crossing
  const r = compare({ cattach: 'WELD' }, CASE2, { nodeWeld: [2500, 294473.205, 0.75], c1In: [250000, 638723.10, 0.9], c1Out: [250000, 769093.81, 0.9] })
  assert.ok(!r.checks.some(k => ['c1Net', 'plateCentre', 'node'].includes(k.id)))
  // welded everywhere: the gage line is not asked, the reference line is the middle of the leg
  const all = run({ attach: 'WELD', cattach: 'WELD', 'brace.g1': null, rows: null, pitch: null, edge: null, edgeP: null, nc: null, pc: null }); assert.equal(all.status, 'COMPUTED'); assert.ok(!all.checks.some(k => /bolts|node$|slip/.test(k.id)))
  const g = layout(toInput(calculator, formOf({ attach: 'WELD', cattach: 'WELD', 'brace.g1': null }))); near(g.g1, 50, 'reference line'); near(g.cmin, 50 * (1 + 0.51 / 1.49) / (1.4 / 1.49), 'least c')
  // flat bars: the fillets must be as long as the bar is wide, and Case 4 of Table D3.1 gives U
  const flat = run({ shape: 'FLAT', attach: 'WELD', l: 160, 'brace.b': 100 }, 'LRFD', { N1: 0, N2: 150 }); near(stepOf(by(flat, 'c2Net'), 'U'), 0.87, 'U Case 4'); assert.equal(flat.detail.find(d => d.id === 'weldLength').status, 'PASS')
  near(stepOf(by(run({ shape: 'FLAT', attach: 'WELD', l: 200 }, 'LRFD', { N1: 0, N2: 150 }), 'c2Net'), 'U'), 1, 'U'); near(stepOf(by(run({ shape: 'FLAT', attach: 'WELD', l: 120 }, 'LRFD', { N1: 0, N2: 150 }), 'c2Net'), 'U'), 0.75, 'U')
  assert.equal(run({ shape: 'FLAT', attach: 'WELD', l: 90 }, 'LRFD', { N1: 0, N2: 150 }).detail.find(d => d.id === 'weldLength').status, 'FAIL')
})

test('two bolt lines in an unequal angle', () => {
  const change = { columns: 2, gauge: 60, 'brace.b': 150, 'plate.c': 130 }
  const r = compare(change, CASE2, { c2Net: [200000, 1434857.14, 0.75], c2Block: [200000, 1179000, 0.75], plateBlock: [200000, 972000, 0.75], plateNet: [200000, 937753.61, 0.75], bolts: [200000, 1280618.684, 0.75], whitmore: [200000, 345 * 221.6580754 * 12, 0.9] })
  near(stepOf(by(r, 'c2Block'), 'n_{v}'), 1, 'planes'); near(stepOf(by(r, 'c2Block'), 'b_{nt}'), 59, 'width'); near(stepOf(by(r, 'plateBlock'), 'n_{v}'), 2, 'planes'); near(stepOf(by(r, 'plateBlock'), 'b_{nt}'), 36, 'width')
  near(layout(toInput(calculator, formOf(change))).cmin, 121.142857, 'least c'); assert.deepEqual(run({ ...change, 'plate.c': 120 }).missing, ['plate.c'])
  assert.equal(r.detail.find(d => d.id === 'gauge').status, 'PASS'); near(r.detail.find(d => d.id === 'edge-toe').value, 35, 'toe')
  // four bolts in a line: Case 8 of Table D3.1 gives 0.80 when it is larger than 1 − x̄/l
  near(stepOf(by(run({ rows: 4, pitch: 55 }, 'LRFD', CASE2), 'c2Net'), 'U'), Math.max(0.8, 1 - X / 165), 'U'); near(stepOf(by(run({ rows: 2, pitch: 60 }, 'LRFD', CASE2), 'c2Net'), 'U'), 1 - X / 60, 'U of two bolts')
})

test('single angles and flat bars', () => {
  // both continuous, one bolt
  const pin = compare({ type: 'PIN' }, { N1: 60, N2: -60 }, { c2Out: [60000, 136492.754, 0.9], c1Yield: [60000, 655500, 0.9], c1Net: [60000, 747000, 0.75], node: [600, 188495.559, 0.75], c2Yield: [0, 655500, 0.9], c2Net: [0, 747000, 0.75] })
  assert.deepEqual(pin.checks.map(k => k.id).sort(), ['c1Net', 'c1Yield', 'c2Net', 'c2Out', 'c2Yield', 'node']); near(stepOf(by(pin, 'c2Out'), 'K_{op}'), 0.5, 'K'); near(stepOf(by(pin, 'c2Out'), 'KL/r'), 155.233936, 'KL/r'); assert.equal(by(pin, 'c2Out').clause, 'E3')
  near(by(pin, 'c2Out').capacity, 0.9 * flexural(0.5 * L, RZ, 1900), 'formula', 1e-9); assert.ok(pin.notes.some(n => /Commentary E5/.test(n[1])) && pin.notes.some(n => /back to back/.test(n[1])))
  // unbalanced forces, both continuous: K follows the analysis, here ρ = 0.3
  near(stepOf(by(run({ type: 'PIN' }, 'LRFD', { N1: 18, N2: -60 }), 'c2Out'), 'K_{op}'), effectiveK({ C: 60000, N: 18000, strut: 'CONT', restraint: 'CONT' }).K, 'K'); assert.ok(effectiveK({ C: 60000, N: 18000, strut: 'CONT', restraint: 'CONT' }).K > 0.6)
  // slender legs, spliced: E7 with Q_s
  const Q = 1.34 - 0.76 * 12.5 * Math.sqrt(345 / 200000); const s8 = section('L', { b: 100, d: 100, t: 8, Fy: 345 }); near(s8.rz, 19.765202, 'rz')
  const slender = compare({ shape: 'L', 'brace.t': 8, W: 2000, H: 1500 }, { N1: 150, N2: -150 }, { c2Out: [150000, 379932.83, 0.9] })
  near(stepOf(by(slender, 'c2Out'), 'Q_{s}'), Q, 'Qs'); near(Q, 0.9454354, 'Qs by hand', 1e-6); near(stepOf(by(slender, 'c2Out'), 'F_{cr}'), 247.352104, 'Fcr'); assert.equal(by(slender, 'c2Out').clause, 'E7'); near(by(slender, 'c2Out').capacity, 0.9 * flexural(1250, s8.rz, 1536, Q), 'formula', 1e-9)
  // b/t > 20: E4 would be needed
  const thin = run({ shape: 'L', 'brace.b': 125, 'brace.d': 125, 'brace.t': 6, 'brace.g1': 70 }, 'LRFD', { N1: 20, N2: -20 }); assert.equal(by(thin, 'c2Out').status, 'REVIEW'); assert.equal(thin.verdict, 'REVIEW'); assert.match(by(thin, 'c2Out').reason[1], /b\/t > 20/)
  // flat bars in tension, bolted
  for (const load of [{ N1: 150, N2: 0 }, { N1: 0, N2: 150 }]) {
    const flat = compare({ shape: 'FLAT' }, load, { c1Yield: [load.N1 * 1000, 345000, 0.9], c1Net: [load.N1 * 1000, 342000, 0.75], c2Yield: [load.N2 * 1000, 345000, 0.9], c2Net: [load.N2 * 1000, 342000, 0.75], bolts: [load.N2 * 1000, 339292.007, 0.75], c2Block: [load.N2 * 1000, 495000, 0.75] })
    assert.equal(flat.verdict, 'PASS'); assert.ok(flat.notes.some(n => /tension-only/.test(n[1])))
  }
  const pinFlat = run({ type: 'PIN', shape1: 'FLAT' }, 'LRFD', { N1: 150, N2: 0 }); assert.equal(pinFlat.verdict, 'PASS'); near(by(pinFlat, 'c1Net').capacity, 256500, 'net')
  // a flat bar in compression is hopeless out of the plane, and the report says that E2 advises against it
  const strut = run({ shape: 'FLAT' }, 'LRFD', { N1: 100, N2: -5 }); assert.equal(by(strut, 'c2Out').status, 'FAIL'); assert.ok(strut.notes.some(n => /exceeds 200/.test(n[1])))
})

test('entered K, connectors of the double angles, both braces in compression, slip', () => {
  const user = compare({ kmode: 'USER', Kuser: 0.7 }, CASE1, { c2Out: [250000, 670199.84, 0.9], c2In: [250000, 638723.10, 0.9] }); near(stepOf(by(user, 'c2Out'), '(KL/r)_{o}'), 92.130403, 'KL/r'); assert.ok(user.notes.some(n => /entered by the user/.test(n[1])))
  assert.deepEqual(run({ kmode: 'USER', Kuser: 0.4 }).missing, ['Kuser']); assert.equal(run({ Kuser: null }).status, 'COMPUTED')
  const snug = compare({ 'brace.conn': 'SNUG' }, CASE1, { c2Out: [250000, 834102.01, 0.9] }); near(stepOf(by(snug, 'c2Out'), '(KL/r)_{m}'), Math.hypot(0.5 * L / ROP, 600 / RZ), 'E6-1'); near(by(snug, 'c2Out').capacity, 0.9 * torsional(Math.hypot(0.5 * L / ROP, 600 / RZ)), 'formula', 1e-9)
  const far = run({ 'brace.a': 1000 }); near(stepOf(by(far, 'c2Out'), '(KL/r)_{m}'), Math.hypot(0.5 * L / ROP, 0.5 * 1000 / RZ), 'E6-2b'); near(stepOf(by(far, 'c2Out'), '(KL/r)_{m}'), 70.5516, 'by hand', 1e-5); near(by(far, 'c2Out').capacity, 0.9 * torsional(Math.hypot(0.5 * L / ROP, 500 / RZ)), 'formula', 1e-9)
  assert.equal(run({ 'brace.a': 1600 }).detail.find(d => d.id === 'stitch').status, 'FAIL') // 81.4 > 0.75·99.14
  // both in compression
  const both = run({}, 'LRFD', { N1: -100, N2: -100 }); near(stepOf(by(both, 'c1Out'), 'K_{op}'), 1.3476738, 'K1', 1e-6); near(stepOf(by(both, 'c2Out'), 'K_{op}'), 1.3476738, 'K2', 1e-6); near(by(both, 'c1Out').capacity, by(both, 'c2Out').capacity, 'one buckling load', 1e-9)
  near(by(both, 'c1Out').capacity, 0.9 * torsional(1.3476738474 * L / ROP), 'formula', 1e-8); near(stepOf(by(both, 'node'), 'P_{rb}'), 1000, 'bracing force')
  near(stepOf(by(run({ type: 'PIN' }, 'LRFD', { N1: -20, N2: -20 }), 'c1Out'), 'K_{op}'), 1, 'both continuous')
  // slip-critical
  const b = boltOf({ d: 20, grade: '8.8', threads: 'N', hole: 'STD', type: 'SLIP', surface: 'A' }); const one = boltSlip(context({ method: 'LRFD' }), b, 2); near(one.Rn, 0.3 * 1.13 * b.Tb * 2, 'one bolt, two slip planes', 1e-9)
  for (const method of ['LRFD', 'ASD']) { const slip = by(run({ 'bolt.type': 'SLIP' }, method), 'slip'); near(slip.demand, 250000, 'demand'); near(slip.capacity, 3 * one.Rn * (method === 'LRFD' ? 1 : 1 / 1.5), `${method} slip`, 1e-9) }
  assert.ok(!run().checks.some(k => k.id === 'slip'))
})

test('geometry that cannot be built, missing input', () => {
  const missing = change => run(change).missing
  near(layout(toInput(calculator, formOf())).cmin, 74.928571, 'least c of the defaults')
  assert.deepEqual(missing({ 'plate.c': 74 }), ['plate.c']); assert.equal(run({ 'plate.c': 76 }).status, 'COMPUTED')
  assert.deepEqual(missing({ 'brace.g1': 95 }), ['brace.g1']); assert.deepEqual(missing({ 'brace.g1': 18 }), ['brace.g1']) // hole outside the leg, hole in the root
  assert.ok(missing({ 'brace.t': 100 }).includes('brace.t'))
  assert.ok(missing({ columns: 2, gauge: 60 }).includes('gauge')) // second line at 115 in a leg of 100
  assert.deepEqual(missing({ 'plate.b': 20 }).sort(), ['pc', 'plate.b']); assert.deepEqual(missing({ attach: 'WELD', 'plate.b': 90, nc: 1 }), ['plate.b'])
  assert.deepEqual(missing({ pc: 300 }).sort(), ['pc', 'plate.b']); assert.deepEqual(missing({ cattach: 'WELD', lc: 300 }).sort(), ['lc', 'plate.b'])
  // the plate is too narrow for bolts that are at a normal pitch: both fields are named
  assert.deepEqual(missing({ 'plate.b': 60 }).sort(), ['pc', 'plate.b']); assert.equal(run({ 'plate.b': 60, nc: 1 }).status, 'COMPUTED')
  // the ends of the welds on brace 1 at its own two edges: 125·sin 2θ + 55·cos 2θ = 136.3 > 120
  assert.deepEqual(missing({ cattach: 'WELD', lc: 250 }).sort(), ['lc', 'plate.b']); assert.equal(run({ cattach: 'WELD', lc: 210 }).status, 'COMPUTED') // 105·0.939597 + 55·0.342282 = 117.5 ≤ 120
  // a splice longer than the brace, and one that leaves no room for the end connections (550 against L/2)
  assert.deepEqual(missing({ W: 400, H: 300, 'brace.a': 50 }).sort(), ['H', 'W']); assert.deepEqual(missing({ W: 800, H: 700, 'brace.a': 50 }).sort(), ['H', 'W']); assert.equal(run({ W: 900, H: 700, 'brace.a': 50 }).status, 'COMPUTED') // L/2 = 531.5 and 570.1
  assert.deepEqual(missing({ type: 'PIN', W: 100, H: 70 }).sort(), ['H', 'W'])
  assert.deepEqual(missing({ shape: 'FLAT', 'brace.b': 20 }).filter(k => k === 'brace.b'), ['brace.b'])
  assert.deepEqual(missing({ type: 'PIN', 'brace.g1': 95 }), ['brace.g1']); assert.equal(run({ type: 'PIN', 'plate.c': 1, 'plate.b': 1, pc: 900 }, 'LRFD', { N1: 20, N2: -20 }).status, 'COMPUTED')
  // steep and flat bays: the braces meet at a sharper angle and the cut has to move away
  assert.ok(layout(toInput(calculator, formOf({ W: 6000, H: 2000 }))).cmin > 110); assert.deepEqual(missing({ W: 6000, H: 2000 }), ['plate.c']); assert.equal(run({ W: 4000, H: 4000 }).status, 'COMPUTED')
  near(layout(toInput(calculator, formOf({ W: 4000, H: 4000 }))).cmin, 55, 'square bay: the braces are at right angles')
  near(layout(toInput(calculator, formOf({ W: 3500, H: 5000 }))).cmin, 55 * (1 + 0.51 / 1.49) / (1.4 / 1.49), 'obtuse angle between the braces') // cos 2θ = −0.342: the corner on the gage side governs, c ≥ g_1(1 + |cos 2θ|)/sin 2θ = 78.57
  // input
  for (const [change, key] of [[{ W: 0 }, 'W'], [{ 'brace.t': null }, 'brace.t'], [{ rows: 1 }, 'rows'], [{ rows: 2.5 }, 'rows'], [{ columns: 3 }, 'columns'], [{ nc: 5 }, 'nc'], [{ 'plate.t': -1 }, 'plate.t'], [{ attach: 'WELD', w: null }, 'w'], [{ cattach: 'WELD', lc: null }, 'lc']]) assert.deepEqual(missing(change), [key])
  assert.equal(run({ gauge: null, l: null, w: null, lc: null, wc: null, Kuser: null, 'bolt.surface': null, shape1: 'L' }).status, 'COMPUTED') // hidden fields may stay empty
  assert.deepEqual(run({}, 'LRFD', { N1: 0, N2: 0 }).missing, ['cases'])
})

test('bolts of the splice: the two end bolts tear out of different plies', () => {
  const pull = { N1: 0, N2: 150 }
  const r = compare({ 'brace.t': 6, 'plate.t': 10, edge: 30, edgeP: 30, rows: 2 }, pull, { bolts: [150000, 225720, 0.75] }); near(stepOf(by(r, 'bolts'), 'r_{a}'), 123120, 'cut end of the brace'); near(stepOf(by(r, 'bolts'), 'r_{o}'), 102600, 'plate end'); near(by(r, 'bolts').ratio, 0.886053, 'ratio', 1e-5)
  compare({ shape: 'L', 'brace.t': 8, 'plate.t': 8, edge: 30, edgeP: 30, rows: 2 }, pull, { bolts: [150000, 164160, 0.75] })
  compare({ shape: 'FLAT', 'brace.b': 120, 'brace.t': 8, 'plate.t': 8, edge: 30, edgeP: 30, rows: 3 }, pull, { bolts: [150000, 277257.336, 0.75] })
  // in compression the end distances do not matter
  const push = change => by(run({ 'brace.t': 6, 'plate.t': 10, rows: 2, ...change }, 'LRFD', { N1: 0, N2: -50 }), 'bolts').capacity; near(push({ edge: 30, edgeP: 30 }), push({}), 'no edge'); near(push({}), 0.75 * 2 * 216000, 'bearing on the plate')
})

test('lap on one face in compression: the plate carries the eccentricity', () => {
  const change = { shape: 'L', W: 2500, H: 1750, rows: 4 }; const load = { N1: 300, N2: -300 }
  const r = compare(change, load, { plateBuckling: [300000, 815515, 0.9] }, 1e-5); const k = by(r, 'plateLap')
  near(stepOf(k, 'e'), 11, 'e'); near(stepOf(k, 'M'), 3.3e6, 'M'); near(stepOf(k, 'P_{e1}'), 2105515, 'Pe1', 1e-5); near(stepOf(k, 'B_{1}'), 1.16616, 'B1', 1e-5); near(k.ratio, 1.6838, 'ratio', 1e-4); assert.equal(k.status, 'FAIL'); assert.equal(r.verdict, 'FAIL')
  near(by(run(change, 'ASD', load), 'plateLap').ratio, 2.7430, 'ratio ASD', 1e-4)
  // a thicker plate works; K = 1.2 is the default and not the 0.65 of the concentric splice
  const thick = run({ ...change, 'plate.t': 20 }, 'LRFD', load); assert.ok(by(thick, 'plateLap').ratio < 1); assert.equal(thick.verdict, 'PASS'); near(stepOf(by(r, 'plateBuckling'), 'KL/r'), 51.9615, 'KL/r', 1e-5)
  // beyond the elastic load of a thin plate the check still fails with a finite number; Eq. H1-1b for a small force
  const thin = by(run({ ...change, 'plate.t': 5 }, 'LRFD', load), 'plateLap'); assert.ok(Number.isFinite(thin.ratio) && thin.ratio > 1); assert.equal(thin.status, 'FAIL')
  assert.equal(by(run(change, 'LRFD', { N1: 50, N2: -50 }), 'plateLap').steps.at(-1).clause, 'Eq. H1-1b')
  // welded lap and flat bar as well; not for double angles, for tension or for the single bolt
  assert.ok(by(run({ shape: 'FLAT', attach: 'WELD' }, 'LRFD', { N1: 20, N2: -20 }), 'plateLap')); for (const [c, l] of [[{}, load], [change, { N1: -300, N2: 300 }], [{ type: 'PIN' }, load]]) assert.ok(!run(c, 'LRFD', l).checks.some(q => q.id === 'plateLap'))
  assert.ok(r.notes.some(n => /Design Guide 24/.test(n[1]))); assert.ok(!run().notes.some(n => /Design Guide 24/.test(n[1])))
  for (const method of ['LRFD', 'ASD']) for (const tp of [5, 12, 30]) for (const N2 of [-20, -300]) inspect(formOf({ ...change, 'plate.t': tp }, method, { N1: 0, N2 }), `lap ${tp} ${N2}`)
})

test('bolts on brace 1 keep the edge distance in the plate; the stiff restraint shows its root', () => {
  const rule = change => run(change).detail.find(d => d.id === 'edge-node-plate')
  near(rule({ pc: 230 }).value, 120 - 115 * 1.4 / 1.49, 'edge'); assert.equal(rule({ pc: 230 }).status, 'FAIL'); assert.equal(run({ pc: 230 }).verdict, 'FAIL'); near(rule({ pc: 230 }).limit, 26, 'Table J3.4M'); near(rule({}).value, 120 - 40 * 1.4 / 1.49, 'defaults'); assert.equal(rule({}).status, 'PASS')
  assert.equal(rule({ type: 'PIN' }), undefined)
  // hinged strut, ρ = 0.8: 1 − tanh(u)/u = 0.8 gives u = 4.99955, K = π√0.8/(2u) = 0.28102
  const o = by(run(), 'c2Out'); near(stepOf(o, 'u'), 4.99955, 'u', 1e-5); near(stepOf(o, 'K_{op,s}'), 0.28102, 'K of the sway mode', 1e-5); near(stepOf(o, 'K_{op}'), 0.5, 'K')
  // both continuous, ρ = 1: tan v = tanh v, v = 3.926602, K = 0.400039
  const c = by(run({ type: 'PIN' }, 'LRFD', { N1: 60, N2: -60 }), 'c2Out'); near(stepOf(c, 'v'), 3.926602, 'v', 1e-6); near(stepOf(c, 'K_{op,s}'), 0.4000390, 'K', 1e-6); near(stepOf(c, 'K_{op}'), 0.5, 'K')
  for (const rho of [0.5933, 0.7, 0.99999, 1, 3, 50]) for (const strut of ['CONT', 'HINGED']) { const e = effectiveK({ C: 1e5, N: 1e5 * rho, strut, restraint: 'CONT' }); assert.equal(e.K, 0.5); for (const line of e.steps) near(evaluate(line), line.value, line.label, 1e-9); if (e.u) near(1 - Math.tanh(e.u) / e.u, rho, 'root', 1e-9) }
})

test('every option computes, prints what it uses and draws', () => {
  for (const method of ['LRFD', 'ASD']) {
    const base = formOf({}, method, CASE2)
    for (const f of fieldsOf(calculator)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`) }
    }
    for (const load of [CASE1, CASE2, { N1: 120, N2: 0 }, { N1: 0, N2: -90 }, { N1: -80, N2: -80 }, { N1: -30, N2: -120 }, { N1: 300, N2: 300 }, { N1: 20, N2: -200 }])
      for (const change of [{}, { shape: 'L' }, { shape: 'FLAT' }, { attach: 'WELD' }, { cattach: 'WELD' }, { attach: 'WELD', cattach: 'WELD', shape: 'L' }, { attach: 'WELD', shape: 'FLAT' }, { type: 'PIN' }, { type: 'PIN', shape1: 'FLAT' }, { kmode: 'USER', Kuser: 0.85 },
        { columns: 2, gauge: 60, 'brace.b': 150, 'plate.c': 130 }, { shape: 'FLAT', columns: 2, gauge: 70, 'brace.b': 160, 'plate.c': 150 }, { nc: 1 }, { nc: 3, pc: 60 }, { W: 3000, H: 6000 }, { W: 4000, H: 4000 }, { 'bolt.type': 'SLIP', 'bolt.surface': 'B' }, { 'bolt.grade': 'A307', 'bolt.type': 'SLIP' }, { 'brace.conn': 'SNUG', 'brace.a': 1500 }, { rows: 10, pitch: 110 }])
        inspect(formOf(change, method, load), `${method} ${JSON.stringify(change)} ${JSON.stringify(load)}`)
  }
  // a long bolt line reduces the bolt shear (Table J3.2, footnote): 9·110 = 990 > 965
  near(stepOf(by(run({ rows: 10, pitch: 110 }), 'bolts'), 'r_{nv}'), 0.833 * 226194.671, 'long joint')
  // what is outside the scope is said
  const notes = run().notes.map(n => n[1]).join(' ')
  for (const text of [/Picard and Beaulieu/, /secondary source/, /hinged at the splice/, /Eq\. A-6-3/, /Not checked: the end connections/, /slotted HSS/, /0\.01P_\{r\}/, /E6\.1/, /Commentary 7\.2/]) assert.match(notes, text)
  for (const key of ['basis', 'scope', 'title']) { english(calculator[key]); assert.ok(!/—/.test(calculator[key].join(' '))) }
  for (const s of calculator.sections) { english(s.title); for (const f of s.fields) { english(f.label); assert.ok(!/—/.test(f.label.join(' '))); for (const o of f.options ?? []) english(o[2]) } }
  for (const l of calculator.loads) english(l[1])
})

test('the 3D model follows the input and draws in every view', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(calculator, formOf(change)), vi)[0]
  const solids = change => modelOf(change).scene.items.filter(i => i.fill)
  const extent = (change, axis) => { const v = solids(change).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  for (const vi of [true, false]) for (const change of [{}, { shape: 'L' }, { shape: 'FLAT' }, { attach: 'WELD', cattach: 'WELD' }, { type: 'PIN' }, { type: 'PIN', shape1: 'FLAT' }, { columns: 2, gauge: 60, 'brace.b': 150, 'plate.c': 130 }]) {
    const model = modelOf(change, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length >= 1 && model.scene.legend.length >= 4, JSON.stringify(change))
    if (!vi) { english(model.title); model.scene.legend.forEach(english) }
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(f.shapes.length > 30 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), `${JSON.stringify(change)} ${JSON.stringify(view)}`)
    }
  }
  // out of the plane: plate and the outstanding legs on both faces; a thicker plate moves the angles apart
  near(extent({}, 1), 12 + 2 * 100, 'depth of the double angles'); near(extent({ 'plate.t': 20 }, 1) - extent({}, 1), 8, 'plate thickness'); near(extent({ 'brace.d': 75 }, 1), 12 + 150, 'outstanding legs')
  near(extent({ shape: 'FLAT' }, 1), 12 + 10 + 2 * (extent({ shape: 'FLAT' }, 1) - 22) / 2, 'flat bar on one face'); assert.ok(extent({ shape: 'FLAT' }, 1) < 80)
  // one more bolt in each half of the splice, one more at the crossing: prisms are added, nothing else changes
  const count = change => solids(change).length; const perBolt = count({ nc: 3, pc: 60 }) - count({})
  assert.ok(perBolt > 0); assert.equal(count({ rows: 4 }) - count({}), 2 * perBolt); assert.equal(count({ nc: 1 }) - count({}), -perBolt); assert.equal(count({ columns: 2, gauge: 60, 'brace.b': 150, 'plate.c': 130 }) - count({ 'brace.b': 150, 'plate.c': 130 }), 6 * perBolt)
  // welds are lines: four on each face of each half, two on each face along brace 1
  const lines = change => modelOf(change).scene.items.filter(i => i.line && i.color === '#c0392b').length
  assert.equal(lines({}), 0); assert.equal(lines({ attach: 'WELD' }), 2 * 4); assert.equal(lines({ attach: 'WELD', cattach: 'WELD' }) - lines({ attach: 'WELD' }), 2 * 2)
  // the legend and the dimensions carry the entered sizes
  const m = modelOf({ 'plate.b': 260, 'plate.c': 125, edgeP: 50 }); const half = 125 + 40 + 2 * 70 + 50
  assert.ok(m.scene.legend.some(t => t.includes(`${2 * half} × 260 × 12`)), m.scene.legend.join(' | ')); assert.ok(m.scene.dims.some(d => /260/.test(JSON.stringify(d))) && m.scene.dims.some(d => /125/.test(JSON.stringify(d))))
  assert.match(modelOf({}, true).scene.legend.join(' '), /Thanh 1, liên tục.*Bản nối/); assert.match(modelOf().scene.legend.join(' '), /Brace 2, interrupted.*Centre plate 660 × 240 × 12.*2 × 3 M20 8\.8.*70°/)
  // hidden fields left empty, and no input at all
  for (const change of [{ gauge: null, l: null, w: null, lc: null, wc: null, Kuser: null }, { attach: 'WELD', cattach: 'WELD', 'brace.g1': null, rows: null, columns: null, pitch: null, gauge: null, edge: null, edgeP: null, nc: null, pc: null, 'bolt.d': null }, { type: 'PIN', 'plate.t': null, 'plate.b': null, 'plate.c': null, rows: null, pitch: null, nc: null, pc: null, l: null, w: null },
    { shape: 'FLAT', 'brace.d': null, 'brace.g1': null, 'brace.a': null }]) {
    const input = toInput(calculator, formOf(change))
    for (const vi of [true, false]) { const [model] = model3d(input, vi); const f = draw(model.scene, model.view); assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)) && !/NaN|undefined|null/.test(model.scene.legend.join()), JSON.stringify(change)); assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(calculator.figure(input, null, vi).shapes))) }
  }
  const empty = model3d({}, false)[0]; assert.ok(!/NaN|undefined|null/.test(JSON.stringify(empty.scene.legend)) && !/NaN|Infinity|null|undefined/.test(JSON.stringify(draw(empty.scene, empty.view).shapes)))
  assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(calculator.figure({}, null, false).shapes)))
})

test('the 2D figure shows the bay and the crossing to scale', () => {
  const figure = (change, vi = false) => { const form = formOf(change); return calculator.figure(toInput(calculator, form), compute(calculator, form), vi) }
  const f = figure(); const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2])
  for (const t of ['W = 5000', 'H = 3500', 'c = 110', 's = 70', 'bp = 240', 'b = 100', '660']) assert.ok(texts.includes(t), `${t} in ${texts.join(' | ')}`)
  assert.ok(texts.some(t => /L = 6103\.3 mm, θ = 35°/.test(t)) && texts.some(t => /2L 100 × 100 × 10; 2 × 3 M20, tp = 12/.test(t)))
  assert.equal(f.shapes.filter(s => s[0] === 'circle').length, 1 + 6 + 2) // crossing mark of the bay, splice bolts, bolts on brace 1
  assert.equal(figure({ rows: 4, nc: 1 }).shapes.filter(s => s[0] === 'circle').length, 1 + 8 + 1); assert.equal(figure({ type: 'PIN' }).shapes.filter(s => s[0] === 'circle').length, 1 + 1)
  const red = g => g.shapes.filter(s => s[0] === 'path' && s[1].stroke === '#c0392b').length; assert.equal(red(f), 0); assert.equal(red(figure({ attach: 'WELD' })), 4); assert.equal(red(figure({ attach: 'WELD', cattach: 'WELD' })), 6)
  assert.ok(figure({}, true).shapes.some(s => /Thanh giằng 2L/.test(s[2] ?? '')))
  // same scale in both directions: the plate outline is a rectangle of 660 by 240 mm at the scale of the view
  const plate = f.shapes.find(s => s[0] === 'path' && s[1].fill === '#8fb0cf'); const pts = plate[1].d.slice(1, -1).split('L').map(p => p.split(' ').map(Number)); const side = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1])
  near(side(0, 1) / side(1, 2), 660 / 240, 'proportions of the plate', 5e-3); near(side(0, 1), side(2, 3), 'parallel sides', 5e-3)
})

test('the report is complete in both languages', () => {
  for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) for (const change of [{}, { attach: 'WELD', cattach: 'WELD' }, { type: 'PIN', shape1: 'L' }, { shape: 'L' }, { shape: 'FLAT' }, { kmode: 'USER' }]) {
    const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(change)) write(form, k, v)
    const report = buildModuleReport({ calculator, form, locale }); assert.ok(report, 'report built')
    const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${locale} ${method} ${JSON.stringify(change)}`)
    if (locale === 'en') {
      assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
      const block = h => JSON.stringify(report.blocks.find(b => b.heading === h))
      assert.match(block('References'), /360-10/); assert.doesNotMatch(block('References'), /341-16|318-19|358-16/); assert.equal(/Design Guide/.test(block('References')), ['L', 'FLAT'].includes(change.shape))
      assert.match(block('Basis'), /Appendix 6/); assert.match(block('Notation'), method === 'LRFD' ? /φ/ : /Ω/); assert.ok(report.blocks.some(b => b.heading === 'Brace'))
    } else assert.ok(report.blocks.some(b => b.heading === 'Thanh giằng'))
  }
})
