/**
 * Plate bolted to the face of a rectangular HSS column (through bolts or one-sided bolts): hand calculations of the
 * default case and of the branches, the geometry errors, the figures and the report.
 *
 * DEFAULT CASE (N, mm, MPa). Column HSS B = 250 (connected face), H = 250 (along the bolts), t = 12, Fy = 345, Fu = 450.
 * Plate b_p = 200, h_p = 260, t_p = 16, Fy = 345, Fu = 450; stem (beam web) t_s = 10. Through bolts without sleeves:
 * 3 rows × 2 M20 8.8 (N), s = 80, g = 120, washers d_w = 37 on the far wall.
 * Case 1: V = 150 kN, N = +200 kN (tension), column P = −600 kN. Case 2: V = 120 kN, N = −250 kN, column P = −600 kN.
 *
 * Bolt M20 8.8: A_b = π·20²/4 = 314.159; F_nv = 0.45·800 = 360; F_nt = 0.75·800 = 600; hole 22; deducted 22 + 2 = 24.
 * n = 6; l_ev = (260 − 2·80)/2 = 50; l_eh = (200 − 120)/2 = 40. Case 1: r_v = 150 000/6 = 25 000; T = 200 000/6 = 33 333.3.
 *
 * 1 bolts (J3.6, J3.10(a), plate ply only): r_nv = 360·314.159 = 113 097.
 *   plate t = 16: end l_c = 50 − 11 = 39: min(1.2·39·16·450 = 336 960; 2.4·20·16·450 = 345 600) = 336 960; inner l_c = 80 − 22 = 58: 345 600.
 *   Shear governs every bolt: R_n = 2·(113 097 + 2·113 097) = 678 584; φ = 0.75: 508 938; Ω = 2.00: 339 292. LRFD ratio 0.2947.
 * 2 wallPin (J3.10(c), Eq. J7-1): pin on two supports, e = (16 + 12)/2 = 14, s = 250 − 12 = 238; r_w = 25 000·(1 + 14/238) = 26 470.6;
 *   A_pb = 20·12 = 240; R_n = 1.8·345·240 = 149 040; φ: 111 780; /2: 74 520. Ratio 0.2368.
 * 3 platePin (Eq. J7-1): A_pb = 20·16 = 320; R_n = 1.8·345·320 = 198 720; φ: 149 040. Ratio 25 000/149 040 = 0.1677.
 * 4 plateShear (J4.2), V/2 = 75 000 on each half: A_gv = 260·16 = 4160; R_n = 0.6·345·4160 = 861 120 (φ = 1.00); /1.5: 574 080.
 * 5 plateRupture: A_nv = (260 − 3·24)·16 = 3008; R_n = 0.6·450·3008 = 812 160; φ: 609 120; /2: 406 080.
 * 6 plateBlock (J4.3): l_v = 260 − 50 = 210; A_gv = 210·16 = 3360; A_nv = (210 − 2.5·24)·16 = 2400; A_nt = (40 − 12)·16 = 448;
 *   R_n = min(0.6·450·2400 = 648 000; 0.6·345·3360 = 695 520) + 450·448 = 849 600; φ: 637 200; /2: 424 800.
 * 7 boltTension (J3.7): f_rv = 25 000/314.159 = 79.577;
 *   LRFD: F'_nt = 1.3·600 − 600/(0.75·360)·79.577 = 603.2 → 600; R_n = 600·314.159 = 188 496; φ: 141 372. Ratio 0.2358.
 *   ASD: F'_nt = 780 − 2·600/360·79.577 = 514.74; R_n = 161 711; /2: 80 855. Ratio 0.4123.
 * 8 prying (Manual Part 9): b = (120 − 10)/2 = 55; b' = 55 − 10 = 45; a = 40; a' = min(40; 68.75) + 10 = 50; ρ = 0.9;
 *   p = min(80; 50 + 40; 2·55) = 80; δ = 1 − 22/80 = 0.725.
 *   LRFD: t_c² = 4·141 372·45/(0.9·80·450) = 785.40, t_c = 28.025; α' = (785.40/256 − 1)/(0.725·1.9) = 1.501 > 1;
 *     T_avail = 141 372·(256/785.40)·1.725 = 79 488. Ratio 0.4194. Prying force that goes with T:
 *     α = [(33 333/141 372)·(785.40/256) − 1]/0.725 < 0 → 0, q = 0, T_q = 33 333.
 *   ASD: t_c² = 4·1.67·80 855·45/(80·450) = 675.14; T_avail = 80 855·(256/675.14)·1.725 = 52 886. Ratio 0.6303.
 *     α = [(33 333.3/80 855)·(675.14/256) − 1]/0.725 = 0.12033; q = 80 855·0.725·0.12033·0.9·(256/675.14) = 2407; T_q = 35 740.
 * 9 faceFlexure (J3.12; yield line pattern of Eq. K2-7 on the far wall): β = 120/250 = 0.48; l_n = (3 − 1)·(80 − 22) = 116; η = 0.464;
 *   A_g = 250² − 226² = 11 424; U = 600 000/(345·11 424) = 0.15224 (ASD: F_c = 207, U = 0.25373);
 *   Q_f = min(1; 1.3 − 0.4·0.15224/0.48 = 1.173) = 1 (ASD 1.089 → 1);
 *   R_n = 345·12²·[2·0.464/0.52 + 4/√0.52] = 49 680·(1.78462 + 5.54700) = 364 235; φ = 1.00; /1.5: 242 823.
 *   LRFD: 200 000/364 235 = 0.5491 (governs). ASD: 6·35 740.4 = 214 443; 214 443/242 823 = 0.8831 (governs).
 * 10 punching around the washer (Design Guide 24, Section 3.2): R_n = 0.6·450·12·π·37 = 376 614; φ = 0.67: 252 331; /2.25: 167 384.
 * 11 washer (Eq. J7-1): A_pb = π·(37² − 22²)/4 = 695.08; R_n = 1.8·345·695.08 = 431 643; φ: 323 732; /2: 215 822.
 * 12 faceComp, case 2 (Eq. K2-7 with the footprint the plate can load): b_e = min(200; 10 + 5·16) = 90; β = 0.36; η = 260/250 = 1.04;
 *   Q_f = min(1; 1.3 − 0.4·0.15224/0.36 = 1.131) = 1 (ASD: U = 0.25373, 1.018 → 1);
 *   R_n = 49 680·(2·1.04/0.64 + 4/√0.64) = 49 680·(3.25 + 5) = 409 860; ratio 250 000/409 860 = 0.6100 (governs LRFD); /1.5: 273 240, ratio 0.9149 (governs ASD).
 *   Stem alone (Eq. K1-12): 49 680/0.96·(2.08 + 4√0.96)·√(1 − 0.15224²) = 310 456·0.98834 = 306 839 > 250 000: LRFD needs no spreading by the plate.
 * 13 plateSpread, ASD: 310 456·√(1 − 0.25373²)/1.5 = 200 198 < 250 000, so the plate has to spread the force: l = (90 − 10)/2 = 40;
 *   M_r = 250 000/90·40²/2 = 2 222 222 N·mm; M_n = 345·260·16²/4 = 5 740 800; /1.67: 3 437 605. Ratio 0.6464.
 *
 * BRANCHES
 * One-sided bolts (φr_t = 90 kN, φr_v = 120 kN, hole 33, d_w = 42): R_n = φR_n/0.75, so LRFD gives the value and ASD the value/1.5.
 *   bolts: equivalent r_nv = 120 000/0.75 = 160 000; plate end l_c = 50 − 16.5 = 33.5: 289 440; wall t = 12, l_c = 47: 2.4·20·12·450 = 259 200;
 *     shear governs: R_n = 6·160 000 = 960 000; φ: 720 000; ASD 480 000.
 *   plateRupture: A_nv = (260 − 3·35)·16 = 2480: 0.6·450·2480·0.75 = 502 200. plateBlock: A_nv = (210 − 2.5·35)·16 = 1960; A_nt = (40 − 17.5)·16 = 360;
 *     R_n = min(529 200; 695 520) + 162 000 = 691 200; φ: 518 400.
 *   boltTension: 33 333/90 000 = 0.3704. boltCombined: 33 333/90 000 + 25 000/120 000 = 0.5787 (ASD: /60 000 and /80 000: 0.8681).
 *   prying: B = 90 000·(1 − 25/120) = 71 250; δ = 1 − 33/80 = 0.5875; t_c² = 4·71 250·45/(0.9·80·450) = 395.83;
 *     α' = (395.83/256 − 1)/(0.5875·1.9) = 0.4893; T_avail = 71 250·(256/395.83)·(1 + 0.5875·0.4893) = 59 327.
 *   faceFlexure (near wall): l_n = 2·(80 − 33) = 94; η = 0.376: R_n = 49 680·(0.752/0.52 + 5.54700) = 347 420.
 *   punching: 0.6·450·12·π·42 = 427 508; φ = 0.67: 286 430.
 * Column stress: P = −3000 kN, M = 50 kN·m: I = (250⁴ − 226⁴)/12 = 108 124 352; S = I/125 = 864 995;
 *   U = 3e6/(345·11 424) + 50e6/(345·864 995) = 0.76119 + 0.16755 = 0.92874; Q_f = 1.3 − 0.4·0.92874/0.48 = 0.52605; R_n = 364 235·0.52605 = 191 606.
 * One row (rows = 1, h_p = 120): l_n = 0, η = 0: R_n = 49 680·4/√0.52 = 275 575; prying p = min(120; 110) = 110.
 * No shear: boltTension by Eq. J3-1 alone, 188 496, φ: 141 372.
 * Compression branches (case N = −250 kN), with a plate thick enough to load its whole width (10 + 5·42 = 220; 10 + 5·44 = 230):
 *   b_p = 220 (0.85B = 212.5 < 220 ≤ B − 2t = 226), punching (Eq. K2-8): β = 0.88; γ = 250/24 = 10.4167; β_eop = min(0.88; 5·0.88/10.4167) = 0.4224;
 *     R_n = 0.6·345·12·250·(2·1.04 + 2·0.4224) = 621 000·2.9248 = 1 816 301; φ = 0.95: 1 725 486.
 *   b_p = 230 > 226, sidewalls: yielding (Eq. K2-9) k = 18: R_n = 2·345·12·(5·18 + 260) = 2 898 000 (φ = 1.00);
 *     crippling (Eq. K2-10): R_n = 1.6·12²·[1 + 3·260/(250 − 36)]·√(200 000·345)·1 = 230.4·4.64486·8306.62 = 8 889 547; φ = 0.75: 6 667 160.
 * Compression −600 kN with the default plate: faceComp 600 000/409 860 = 1.464; plateSpread M_r = 600 000/90·800 = 5 333 333 > 0.9·5 740 800 = 5 166 720.
 *   t_p = 8: b_e = 50, β = 0.2: 49 680·(2.08/0.8 + 4/√0.8)·Q_f, Q_f = 1.3 − 0.4·0.15224/0.2 = 0.99553: 351 344·0.99553 = 349 773.
 *   t_p = 3: b_e = 25, β = 0.1: Q_f = 1.3 − 0.60894 = 0.69106: 49 680·(2.31111 + 4.21637)·0.69106 = 224 099 < 306 839, so Eq. K1-12 is used.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { hssFaceBolted as calculator, layoutOf, model3d } from '../modules/hss-face-bolted.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯàáâãèéêìíòóôõùúý]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const near = (a, b, name, tol = 5e-5) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${name}: ${a} against ${b}`)
const formOf = (change = {}, method = 'LRFD', load = null) => { const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(change)) write(form, k, v); if (load) form.cases = [{ name: '1', V: 0, N: 0, P0: 0, M0: 0, ...load }]; return form }
const run = (change, method, load) => compute(calculator, formOf(change, method, load))
const by = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `check ${id} missing`); return k }
const stepOf = (k, label) => { const s = k.steps.find(x => x.label === label); assert.ok(s, `${k.id}: step ${label} missing`); return s.value }
const BLIND = { kind: 'BLIND' }
/** Every printed line evaluates to the value used, and no English text holds Vietnamese letters. */
function inspect(form, name) {
  const r = compute(calculator, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && Number.isFinite(k.ratio) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); assert.ok(!/—/.test(JSON.stringify([s.label, s.formula, s.clause]))); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); r.notes.forEach(n => assert.ok(!/—/.test(n.join(' ')) && n[0] && n[1]))
  for (const vi of [true, false]) {
    const f = calculator.figure(toInput(calculator, form), r, vi)
    assert.ok(f.shapes.length > 20 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); if (!vi) f.shapes.forEach(s => english(s[2]))
  }
  return r
}

test('the calculator is described in both languages', () => {
  assert.equal(calculator.id, 'hss_face_bolted')
  for (const t of [calculator.title, calculator.scope, calculator.basis, ...calculator.sections.map(s => s.title), ...fieldsOf(calculator).map(f => f.label), ...calculator.loads.map(l => l[1]), ...fieldsOf(calculator).flatMap(f => (f.options ?? []).map(o => [o[1], o[2]]))]) {
    assert.ok(Array.isArray(t) && t[0] && t[1], JSON.stringify(t)); english(t); assert.ok(!/—/.test(t.join(' ')))
  }
  assert.equal(new Set(fieldsOf(calculator).map(f => f.key)).size, fieldsOf(calculator).length)
})

test('defaults, LRFD: every limit state against the hand calculation', () => {
  const r = inspect(formOf(), 'defaults')
  assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'faceComp')
  const expected = {
    bolts: [150000, 508938], wallPin: [26470.6, 111780], platePin: [25000, 149040], plateShear: [75000, 861120], plateRupture: [75000, 609120], plateBlock: [75000, 637200],
    boltTension: [33333.3, 141372], prying: [33333.3, 79488], faceFlexure: [200000, 364235], punching: [33333.3, 252331], washer: [33333.3, 323732], faceComp: [250000, 409860],
  }
  assert.deepEqual(r.checks.map(k => k.id).sort(), Object.keys(expected).sort())
  for (const [id, [demand, capacity]] of Object.entries(expected)) { const k = by(r, id); near(k.demand, demand, `${id} demand`, 1e-5); near(k.capacity, capacity, `${id} capacity`); near(k.ratio, demand / capacity, `${id} ratio`, 1e-4); assert.equal(k.status, 'PASS') }
  near(r.governing.ratio, 0.61, 'governing ratio', 1e-4); near(by(r, 'faceFlexure').ratio, 0.5491, 'face flexure', 1e-4)
  assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
  // the compression case is the second load case, everything else comes from the first
  assert.equal(by(r, 'faceComp').case, '2'); assert.equal(by(r, 'faceFlexure').case, '1')
  // intermediate values
  const f = by(r, 'faceFlexure'); near(stepOf(f, 'β'), 0.48, 'beta'); near(stepOf(f, 'l_{n}'), 116, 'ln'); near(stepOf(f, 'η'), 0.464, 'eta'); near(stepOf(f, 'A_{g}'), 11424, 'Ag'); near(stepOf(f, 'U'), 0.15224, 'U', 1e-4); near(stepOf(f, 'Q_{f}'), 1, 'Qf'); near(stepOf(f, 'q'), 0, 'q')
  const w = by(r, 'wallPin'); near(stepOf(w, 'e'), 14, 'e'); near(stepOf(w, 's'), 238, 's'); near(stepOf(w, 'A_{pb}'), 240, 'Apb')
  const p = by(r, 'prying'); near(stepOf(p, 'b'), 55, 'b'); near(stepOf(p, "b'"), 45, "b'"); near(stepOf(p, "a'"), 50, "a'"); near(stepOf(p, 'p'), 80, 'p'); near(stepOf(p, 'δ'), 0.725, 'delta'); near(stepOf(p, 't_{c}'), 28.025, 'tc', 1e-4); near(stepOf(p, "α'"), 1.501, 'alpha', 1e-3)
  near(stepOf(by(r, 'washer'), 'A_{pb}'), 695.08, 'washer area', 1e-4); near(stepOf(by(r, 'faceComp'), 'η'), 1.04, 'eta of the plate'); near(stepOf(by(r, 'faceComp'), 'b_{e}'), 90, 'bearing width')
  // clauses read in AISC 360-10
  assert.equal(by(r, 'wallPin').clause, 'J7'); assert.match(JSON.stringify(by(r, 'wallPin').steps), /J3\.10\(c\)/); assert.match(JSON.stringify(by(r, 'wallPin').steps), /Eq\. J7-1/)
  assert.equal(f.clause, 'J3.12, AISC Design Guide 24, Table K2.2'); assert.match(JSON.stringify(by(r, 'punching').steps), /Design Guide 24, Section 3\.2/); assert.match(JSON.stringify(f.steps), /Eq\. K2-7/); assert.match(JSON.stringify(f.steps), /Eq\. K1-16|Table K2\.2/)
  assert.equal(by(r, 'boltTension').clause, 'J3.7'); assert.equal(by(r, 'plateBlock').clause, 'J4.3'); assert.equal(by(r, 'prying').clause, 'AISC Manual Part 9'); assert.equal(by(r, 'faceComp').clause, 'Table K2.2')
  // all detailing rules pass and are named once
  assert.ok(r.detail.length >= 11 && r.detail.every(d => d.status === 'PASS')); assert.equal(new Set(r.detail.map(d => d.id)).size, r.detail.length)
  // what is not checked is said
  const notes = r.notes.map(n => n[1]).join(' | ')
  assert.match(notes, /snug-tight only and must not be pretensioned/); assert.match(notes, /secondary source/); assert.match(notes, /rational analysis as AISC 360-10 J3\.12 requires, with the model of AISC Design Guide 24, Section 3\.2/); assert.doesNotMatch(notes, /not AISC 360 equations/); assert.match(notes, /Not checked: moment at the joint/); assert.match(notes, /Bending of the bolt shank is not checked/)
  assert.deepEqual([r.geometry.n, r.geometry.lev, r.geometry.leh], [6, 50, 40])
})

test('defaults, ASD: available strengths R_n/Ω and the prying force on the wall', () => {
  const r = inspect(formOf({}, 'ASD'), 'ASD')
  assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'faceComp')
  // Ω = 2.00 for φ = 0.75, 2.25 for 0.67, 1.67 for 0.90, 1.50 for 1.00
  const expected = { bolts: 339292, wallPin: 74520, platePin: 99360, plateShear: 574080, plateRupture: 406080, plateBlock: 424800, boltTension: 80855, prying: 52886, faceFlexure: 242823, punching: 167384, washer: 215822, faceComp: 273240, plateSpread: 3437605 }
  assert.deepEqual(r.checks.map(k => k.id).sort(), Object.keys(expected).sort()); near(by(r, 'plateSpread').demand, 2222222, 'plate moment')
  for (const [id, capacity] of Object.entries(expected)) near(by(r, id).capacity, capacity, id)
  const f = by(r, 'faceFlexure'); near(stepOf(f, 'α'), 0.12033, 'alpha', 2e-4); near(stepOf(f, 'q'), 2407, 'q', 1e-3); near(stepOf(f, 'T_{q}'), 35740, 'Tq', 1e-4); near(f.demand, 214443, 'demand with prying', 1e-4)
  near(stepOf(f, 'U'), 0.25373, 'U with 0.6Fy', 1e-4); near(stepOf(f, 'F_{c}'), 207, 'Fc')
  near(by(r, 'punching').demand, 35740, 'punching demand', 1e-4); near(by(r, 'washer').demand, 35740, 'washer demand', 1e-4)
  near(r.governing.ratio, 0.9149, 'governing ratio', 1e-4); near(f.ratio, 0.8831, 'face flexure', 1e-4); assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
})

test('one-sided bolts: product resistances, linear interaction and the near wall', () => {
  const r = inspect(formOf(BLIND), 'blind')
  assert.equal(r.verdict, 'PASS')
  assert.deepEqual(r.checks.map(k => k.id).sort(), ['boltCombined', 'boltTension', 'bolts', 'faceComp', 'faceFlexure', 'plateBlock', 'plateRupture', 'plateShear', 'prying', 'punching'])
  const expected = { bolts: 720000, plateRupture: 502200, plateBlock: 518400, boltTension: 90000, prying: 59327, faceFlexure: 347420, punching: 286430 }
  for (const [id, capacity] of Object.entries(expected)) near(by(r, id).capacity, capacity, id)
  near(by(r, 'boltCombined').ratio, 0.5787, 'interaction', 1e-4); near(stepOf(by(r, 'prying'), 'B'), 71250, 'B'); near(stepOf(by(r, 'prying'), "α'"), 0.4893, 'alpha', 1e-3); near(stepOf(by(r, 'faceFlexure'), 'l_{n}'), 94, 'ln')
  assert.equal(by(r, 'boltTension').clause, 'J3.11'); assert.match(by(r, 'faceFlexure').label[1], /near wall/); assert.match(by(r, 'punching').label[1], /expanded end/)
  const notes = r.notes.map(n => n[1]).join(' | '); assert.match(notes, /special fasteners under J3\.11/); assert.match(notes, /needs a qualification/); assert.doesNotMatch(notes, /snug-tight/)
  // ASD: the design values over 1.5
  const a = inspect(formOf(BLIND, 'ASD'), 'blind ASD')
  near(by(a, 'bolts').capacity, 480000, 'bolts'); near(by(a, 'boltTension').capacity, 60000, 'tension'); near(by(a, 'boltCombined').ratio, 0.8681, 'interaction', 1e-4)
  assert.match(a.notes.map(n => n[1]).join(' | '), /design value divided by 1\.5/)
  // The resistances govern in proportion: a weaker product fails.
  const weak = run({ ...BLIND, 'blind.Rt': 30 }); assert.equal(weak.verdict, 'FAIL'); assert.equal(by(weak, 'boltTension').status, 'FAIL'); near(by(weak, 'boltTension').capacity, 30000, 'weak product')
  // No shear: no interaction check.
  assert.ok(!run(BLIND, 'LRFD', { N: 200 }).checks.some(k => k.id === 'boltCombined'))
})

test('column stress, one row, no shear, sleeves', () => {
  // Q_f of Eq. K1-16 with axial compression and moment in the column
  const s = inspect(formOf({}, 'LRFD', { V: 150, N: 100, P0: -3000, M0: 50 }), 'stress'); const f = by(s, 'faceFlexure')
  near(stepOf(f, 'S'), 864995, 'S', 1e-5); near(stepOf(f, 'U'), 0.92874, 'U', 1e-4); near(stepOf(f, 'Q_{f}'), 0.52605, 'Qf', 1e-4); near(f.capacity, 191606, 'capacity', 1e-4)
  // a moment of either sign compresses the face considered
  near(stepOf(by(run({}, 'LRFD', { V: 150, N: 100, P0: -3000, M0: -50 }), 'faceFlexure'), 'U'), 0.92874, 'U', 1e-4)
  // column in tension: Q_f = 1
  near(by(run({}, 'LRFD', { V: 150, N: 200, P0: 800 }), 'faceFlexure').capacity, 364235, 'tension column')
  // one row of bolts
  const one = inspect(formOf({ rows: 1, 'plate.h': 120 }, 'LRFD', { V: 50, N: 60, P0: -600 }), 'one row'); near(by(one, 'faceFlexure').capacity, 275575, 'one row'); near(stepOf(by(one, 'prying'), 'p'), 110, 'p'); near(stepOf(by(one, 'faceFlexure'), 'η'), 0, 'eta')
  near(by(one, 'bolts').capacity, 0.75 * 2 * 113097.3, 'two bolts'); assert.ok(!one.detail.some(d => d.id === 'pitch'))
  // tension alone: Eq. J3-1; shear alone: no wall flexure
  const t = inspect(formOf({}, 'LRFD', { N: 200 }), 'tension only'); near(by(t, 'boltTension').capacity, 141372, 'J3-1'); assert.equal(by(t, 'boltTension').clause, 'J3.6'); assert.ok(!t.checks.some(k => ['bolts', 'wallPin', 'plateShear'].includes(k.id)))
  const v = inspect(formOf({}, 'LRFD', { V: 150 }), 'shear only'); assert.deepEqual(v.checks.map(k => k.id), ['bolts', 'wallPin', 'platePin', 'plateShear', 'plateRupture', 'plateBlock'])
  // sleeves change the statement on pretension, not the strengths
  const sl = run({ sleeve: true }); assert.match(sl.notes.map(n => n[1]).join(' | '), /Sleeves between the walls: the bolts may be pretensioned/); assert.doesNotMatch(sl.notes.map(n => n[1]).join(' | '), /snug-tight only/)
  for (const k of run().checks) near(by(sl, k.id).capacity, k.capacity, k.id)
  // a thinner wall loses strength with t² in flexure and with t in pull-out
  const thin = run({ 'col.t': 8 }); near(by(thin, 'faceFlexure').capacity, 364235 * (8 / 12) ** 2, 'flexure with t²', 1e-4); near(by(thin, 'punching').capacity, 252331 * 8 / 12, 'pull-out with t', 1e-4)
  // g/B > 0.85: outside the yield line model, to be checked separately
  const wide = run({ 'col.t': 6, gauge: 214, 'plate.b': 250 }); assert.equal(wide.status, 'COMPUTED'); assert.equal(by(wide, 'faceFlexure').status, 'REVIEW'); english(by(wide, 'faceFlexure').reason); assert.equal(wide.detail.find(d => d.id === 'flat').status, 'FAIL')
})

test('compression: face flexure, punching or sidewalls by the plate width', () => {
  const load = { V: 120, N: -250, P0: -600 }
  const narrow = inspect(formOf({}, 'LRFD', load), 'narrow'); assert.ok(narrow.checks.some(k => k.id === 'faceComp') && !narrow.checks.some(k => ['facePunch', 'sidewall', 'crippling', 'boltTension', 'prying', 'faceFlexure', 'punching', 'washer'].includes(k.id)))
  const mid = inspect(formOf({ 'plate.b': 220, 'plate.t': 42 }, 'LRFD', load), 'punching'); near(by(mid, 'facePunch').capacity, 1725486, 'punching'); near(stepOf(by(mid, 'facePunch'), 'β_{eop}'), 0.4224, 'beta eop', 1e-4); assert.ok(!mid.checks.some(k => ['faceComp', 'sidewall'].includes(k.id)))
  const wide = inspect(formOf({ 'plate.b': 230, gauge: 130, 'plate.t': 44 }, 'LRFD', load), 'sidewalls'); near(by(wide, 'sidewall').capacity, 2898000, 'yielding'); near(by(wide, 'crippling').capacity, 6667160, 'crippling'); assert.ok(!wide.checks.some(k => ['faceComp', 'facePunch'].includes(k.id)))
  assert.match(wide.notes.map(n => n[1]).join(' | '), /checked as for β = 1\.0/)
  const asd = inspect(formOf({ 'plate.b': 230, gauge: 130, 'plate.t': 44 }, 'ASD', load), 'sidewalls ASD'); near(by(asd, 'sidewall').capacity, 2898000 / 1.5, 'yielding'); near(by(asd, 'crippling').capacity, 8889547 / 2, 'crippling', 1e-4)
  // column compression lowers the crippling strength through Q_f with β = 1: U = 0.76119, Q_f = 1.3 − 0.4·0.76119 = 0.99552
  near(by(run({ 'plate.b': 230, gauge: 130, 'plate.t': 44 }, 'LRFD', { ...load, P0: -3000 }), 'crippling').capacity, 6667160 * 0.99552, 'crippling with Qf', 1e-4)
  assert.match(narrow.notes.map(n => n[1]).join(' | '), /spreads 2\.5:1 through the plate .* is used as the branch footprint/)
})

test('compression: the footprint depends on the plate and the stem, with Eq. K1-12 as the lower bound', () => {
  const load = { N: -600, P0: -600 }
  const base = inspect(formOf({}, 'LRFD', load), '600 kN'); assert.equal(base.verdict, 'FAIL'); near(by(base, 'faceComp').ratio, 1.4639, 'ratio', 1e-4)
  near(by(base, 'plateSpread').demand, 5333333, 'plate moment'); near(by(base, 'plateSpread').capacity, 5166720, 'plate strength'); assert.equal(by(base, 'plateSpread').status, 'FAIL')
  // a thinner plate loads less of the face; a very thin one leaves the stem alone
  near(by(inspect(formOf({ 'plate.t': 8 }, 'LRFD', load), '8 mm'), 'faceComp').capacity, 349773, 't = 8')
  const thin = by(inspect(formOf({ 'plate.t': 3 }, 'LRFD', load), '3 mm'), 'faceComp'); near(thin.capacity, 306839, 't = 3'); assert.equal(thin.clause, 'Table K1.2'); near(thin.steps.find(s => s.label[1] === 'R_{n} with b_{e}').value, 224099, 'K2-7', 1e-4)
  // never below the stem alone, never above the full plate outline, and growing with the plate and the stem
  let last = 0; for (const t of [3, 6, 10, 16, 24, 38, 50]) { const v = by(run({ 'plate.t': t }, 'LRFD', load), 'faceComp').capacity; assert.ok(v >= last && v >= 306839 && v <= 961024, `t = ${t}: ${v}`); last = v }
  near(last, 961023, 'full outline of a thick plate'); assert.ok(by(run({ 'stem.t': 20 }, 'LRFD', load), 'faceComp').capacity > by(base, 'faceComp').capacity)
})

test('pull-out through the wall against AISC Design Guide 24, Example 3.3', () => {
  // t = 0.625 in, F_u = 65 ksi, d_w = 1 1/16 in: r_n = 65·0.6·π·1.0625·0.625 = 81.4 kips; four bolts: 0.67·4·81.4 = 218 kips, 4·81.4/2.25 = 145 kips
  const change = { ...BLIND, 'col.B': 457.2, 'col.H': 457.2, 'col.t': 15.875, 'col.Fy': 344.738, 'col.Fu': 448.159, rows: 2, pitch: 152.4, gauge: 139.7, 'plate.h': 250, 'bolt.d': 16, 'blind.dh': 17.5, 'blind.dw': 26.9875 }
  const kip = 4448.222; const of = m => by(run(change, m, { N: 100 }), 'punching').capacity
  near(4 * of('LRFD') / kip, 218, 'LRFD', 3e-3); near(4 * of('ASD') / kip, 145, 'ASD', 3e-3)
})

test('prying never lowers the force on the wall', () => {
  for (const method of ['LRFD', 'ASD']) for (const kind of ['THROUGH', 'BLIND']) for (const stem of [1, 10, 40, 60, 80, 86, 87, 90, 97, 99]) for (const t of [8, 16, 30]) {
    const r = run({ kind, 'stem.t': stem, 'plate.t': t }, method, { V: 60, N: 200 })
    if (r.status === 'INPUT_REQUIRED') { assert.deepEqual(r.missing, ['stem.t']); assert.ok(120 - stem <= (kind === 'BLIND' ? 33 : 22)); continue }
    assert.ok(by(r, 'faceFlexure').demand >= 200000 - 1e-6 && by(r, 'punching').demand >= 200000 / 6 - 1e-6, `${kind} ${stem} ${t}`)
    for (const k of r.checks) for (const s of k.steps) assert.ok(Number.isFinite(s.value), `${kind} ${stem} ${k.id} ${JSON.stringify(s.label)}`)
  }
})

test('detailing rules and failures', () => {
  const fail = (change, id) => { const r = run(change); assert.equal(r.status, 'COMPUTED', JSON.stringify(change)); assert.equal(r.detail.find(d => d.id === id)?.status, 'FAIL', `${id} ${JSON.stringify(change)}`); assert.equal(r.verdict, 'FAIL') }
  fail({ pitch: 50 }, 'pitch'); fail({ 'plate.h': 200 }, 'edge-v'); fail({ gauge: 160 }, 'edge-h'); fail({ gauge: 170, 'plate.b': 230 }, 'flat'); fail({ 'stem.t': 70 }, 'room')
  fail({ 'col.t': 7 }, 'slender'); fail({ 'col.Fy': 400, 'col.Fu': 520 }, 'colFy'); fail({ 'col.Fu': 400 }, 'colDuct'); fail({ 'bolt.dw': 90 }, 'flat')
  // limits of Table K2.2A that go with Eq. K2-7: width ratio of the bolt group and aspect ratio of the column
  const small = { 'bolt.d': 16, 'bolt.dw': 30, gauge: 60, 'plate.b': 140 }
  fail({ ...small, 'col.t': 18 }, 'widthRatio'); fail({ 'col.H': 510, 'col.t': 18 }, 'aspect'); fail({ 'col.H': 120 }, 'aspect')
  assert.ok(!run({ ...small, 'col.H': 600, 'col.t': 18 }, 'LRFD', { V: 50 }).detail.some(d => ['widthRatio', 'aspect'].includes(d.id)))
  // strength failures
  const weak = run({ 'col.t': 8 }, 'ASD'); assert.equal(weak.verdict, 'FAIL'); assert.equal(by(weak, 'faceFlexure').status, 'FAIL')
  assert.equal(run({}, 'LRFD', { V: 600, N: 0, P0: 0 }).verdict, 'FAIL')
})

test('geometry that cannot be built is reported by field', () => {
  const errors = (change, method = 'LRFD') => { const r = run(change, method); assert.equal(r.status, 'INPUT_REQUIRED', JSON.stringify(change)); return r.missing }
  assert.deepEqual(errors({ 'col.t': 90 }), ['col.t', 'gauge']); assert.deepEqual(errors({ 'plate.b': 260 }), ['plate.b']); assert.deepEqual(errors({ 'bolt.dw': 22 }), ['bolt.dw'])
  assert.deepEqual(errors({ gauge: 210 }), ['gauge']); assert.deepEqual(errors({ gauge: 180 }), ['gauge']); assert.deepEqual(errors({ 'stem.t': 100 }), ['stem.t'])
  assert.deepEqual(errors({ pitch: 20 }), ['pitch']); assert.deepEqual(errors({ 'plate.h': 180 }), ['plate.h']); assert.deepEqual(errors({ ...BLIND, 'blind.dw': 30 }), ['blind.dw'])
  // a product hole smaller than the bolt; a hole as long as the plate strip between the stem and the bolt line
  assert.deepEqual(errors({ ...BLIND, 'blind.dh': 10, 'blind.dw': 12 }), ['blind.dh']); assert.deepEqual(errors({ ...BLIND, 'blind.dh': 20 }), ['blind.dh'])
  assert.deepEqual(errors({ ...BLIND, 'stem.t': 87 }), ['stem.t']); assert.deepEqual(errors({ ...BLIND, 'stem.t': 90 }), ['stem.t']); assert.deepEqual(errors({ 'stem.t': 98 }), ['stem.t'])
  // missing or wrong input comes before geometry; hidden fields are not asked for
  assert.deepEqual(errors({ rows: 2.5 }), ['rows']); assert.deepEqual(errors({ 'col.B': '' }), ['col.B']); assert.deepEqual(errors({ ...BLIND, 'blind.Rt': '' }), ['blind.Rt'])
  assert.equal(run({ 'blind.Rt': '', 'blind.Rv': '', 'blind.dh': '', 'blind.dw': '' }).status, 'COMPUTED'); assert.equal(run({ ...BLIND, 'bolt.dw': '', rows: 1, pitch: '', 'plate.h': 120 }).status, 'COMPUTED')
  assert.deepEqual(layoutOf(toInput(calculator, formOf())).points.length, 6)
})

test('the 2D figure follows the input', () => {
  const shapes = (change, vi = false) => calculator.figure(toInput(calculator, formOf(change)), null, vi).shapes
  const circles = change => shapes(change).filter(s => s[0] === 'circle').length
  assert.equal(circles({}), 6); assert.equal(circles({ rows: 2 }), 4); assert.equal(circles({ rows: 1, 'plate.h': 120 }), 2)
  const text = change => shapes(change).filter(s => s[0] === 'text').map(s => s[2]).join(' | ')
  assert.match(text({}), /B = 250.*H = 250.*g = 120.*t_\{p\} = 16.*b_\{p\} = 200.*h_\{p\} = 260.*s = 80/); assert.match(text({}), /6 M20 through/); assert.match(text(BLIND), /6 M20 one-sided/)
  assert.match(shapes({}, true).filter(s => s[0] === 'text').map(s => s[2]).join(' | '), /Mặt cắt ngang cột/)
  // sleeves are drawn inside the column
  assert.equal(shapes({ sleeve: true }).length - shapes({}).length, 2)
  // empty hidden fields never give an invalid number
  for (const change of [{ 'blind.Rt': null, 'blind.dh': null, 'blind.dw': null }, { ...BLIND, 'bolt.dw': null }, { rows: 1, pitch: null }, { rows: null, pitch: null, gauge: null, 'stem.t': null, 'col.t': null }]) assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(shapes(change))), JSON.stringify(change))
})

test('the 3D model draws in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(calculator, formOf(change)), vi)[0]
  for (const vi of [true, false]) for (const change of [{}, BLIND, { sleeve: true }]) {
    const model = modelOf(change, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length >= 5 && model.scene.legend.length >= 5)
    if (!vi) { english(model.title); model.scene.legend.forEach(english) }
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(f.shapes.length > 50 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), JSON.stringify(view))
    }
  }
  const faces = change => modelOf(change).scene.items.filter(i => i.fill).length
  const extent = (scene, axis, fill) => { const v = scene.items.filter(i => i.fill && (!fill || i.fill === fill)).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  // The legend lists the larger parts first.
  const legend = modelOf().scene.legend; assert.match(legend[0], /^Column HSS 250 × 250 × 12/); assert.match(legend[1], /^Plate 200 × 260 × 16/); assert.match(legend[2], /^6 M20 8\.8, bolts through both walls, s = 80, g = 120/); assert.match(legend[3], /d_\{w\} = 37, no sleeves/)
  assert.match(modelOf(BLIND).scene.legend[2], /^6 M20, one-sided bolts/); assert.match(modelOf({}, true).scene.legend[0], /^Cột HSS/)
  // A bolt is three hexagonal prisms of eight faces: one more row adds two bolts.
  assert.equal(faces({ rows: 4, 'plate.h': 340 }) - faces({}), 2 * 24); assert.equal(faces({ rows: 1, 'plate.h': 120 }) - faces({}), -4 * 24)
  // A sleeve is a prism of 12 sides and two ends on every bolt.
  assert.equal(faces({ sleeve: true }) - faces({}), 6 * 14)
  // The plate has the entered size and the column the entered section.
  const plate = modelOf({ 'plate.b': 180, 'plate.h': 300 }).scene; assert.equal(Math.round(extent(plate, 1, '#8fb0cf')), 180); assert.equal(Math.round(extent(plate, 2, '#8fb0cf')), 300); assert.equal(Math.round(extent(plate, 0, '#8fb0cf')), 16)
  assert.equal(Math.round(extent(modelOf({ 'col.B': 300 }).scene, 1, '#c9d8e6')), 300); assert.equal(Math.round(extent(modelOf({ 'col.H': 350 }).scene, 0, '#c9d8e6')), 350)
  // Through bolts reach beyond the far wall, one-sided bolts stay at the near wall.
  const reach = change => Math.min(...modelOf(change).scene.items.filter(i => i.fill === '#b0673a').flatMap(i => i.points.map(p => p[0])))
  assert.ok(reach({}) < -250); assert.ok(reach(BLIND) > -60 && reach(BLIND) < -12)
  // Hidden or empty fields never give NaN.
  for (const change of [{ 'blind.Rt': null, 'blind.Rv': null, 'blind.dh': null, 'blind.dw': null }, { ...BLIND, 'bolt.dw': null }, { rows: 1, pitch: null }, { rows: null, pitch: null, gauge: null, 'stem.t': null, 'col.t': null, 'plate.t': null }]) for (const vi of [true, false]) {
    const model = modelOf(change, vi); const f = draw(model.scene, model.view)
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)) && !/NaN|undefined|null/.test(model.scene.legend.join()), JSON.stringify(change))
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(model.scene.items.map(i => i.points))), JSON.stringify(change))
  }
})

test('the report is complete in both languages', () => {
  for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) for (const change of [{}, BLIND]) {
    const report = buildModuleReport({ calculator, form: formOf(change, method), locale }); assert.ok(report, 'report built')
    const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${locale} ${method}`)
    if (locale === 'en') {
      assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
      const block = h => JSON.stringify(report.blocks.find(b => b.heading === h))
      assert.match(block('References'), /360-10.*Steel Construction Manual/); assert.match(block('References'), /Design Guide 24/); assert.doesNotMatch(block('References'), /341-16|318-19|358-16/)
      assert.match(block('Basis'), /J3\.12/); assert.match(block('Notation'), method === 'LRFD' ? /φ/ : /Ω/)
      for (const h of ['Bolts', 'Plate', 'Column', 'Detailing', 'Input', 'Required strengths']) assert.ok(report.blocks.some(b => b.heading === h), h)
    }
  }
})
