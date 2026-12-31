/**
 * Through plate in an HSS column (hss_through_plate): hand calculations. Units N, mm, MPa.
 *
 * DEFAULT CASE. Column HSS 200 × 200 × 10 (B = H = 200, design t = 10), F_y = 345, F_u = 450.
 * Beam d = 400, b_f = 200, t_f = 13, t_w = 8, F_y = 345, F_u = 450, first bolt 100 below the top, web edge 40.
 * Plate t_p = 10, L = 300, a = 75, edge 40, projection 20, F_y = 345, F_u = 450. 4 rows M20 8.8-N at s = 75, standard holes
 * (d_h = 22, deducted 24). Fillets w = 8, F_EXX = 482, on both sides of the plate at each of the two walls.
 * Loads: case 1 V = 180 kN, column P = −600 kN; case 2 V = 150 kN, N = +80 kN, column P = −600 kN, M = 15 kN·m.
 * LRFD: φR_n. ASD: R_n/Ω with Ω = 1.50 (φ 1.00), 1.67 (0.90), 2.00 (0.75).
 *
 * A. SINGLE-PLATE PART (engine of shear.mjs, AISC Manual Part 10 procedure), case 1, V = 180 000.
 *  1 bolts. l_ev = (300 − 3·75)/2 = 37.5. Conventional configuration (one column, a = 75 ≤ 89, edges 40 ≥ 2d): e = a/2 = 37.5.
 *    One bolt: shear 0.45·800·π·20²/4 = 360·314.159 = 113 097; plate l_c = min(37.5 − 11; 75 − 22; 40 − 11) = 26.5:
 *    min(1.2·26.5·10·450; 2.4·20·10·450) = 143 100; web l_c = 29: min(1.2·29·8·450; 2.4·20·8·450) = 125 280. r_n = 113 097.
 *    Elastic method by hand: Σy² = 2(37.5² + 112.5²) = 28 125; r_m = V·37.5·112.5/28 125 = 0.15V; r_v = 0.25V;
 *    r = V√(0.0625 + 0.0225) = 0.29155V: C = 3.4300; R_n = 387 920; φ = 0.75: 290 940.
 *    Instantaneous centre (default): C lies between 3.43 and 4; the engine gives 3.5564: R_n = 402 217; φ: 301 663; Ω: 201 108.
 *  2 plateYield (J4-3): 0.6·345·300·10 = 621 000; φ = 1: 621 000; Ω: 414 000.
 *  3 plateRupture (J4-4): A_nv = (300 − 4·24)·10 = 2040; 0.6·450·2040 = 550 800; φ: 413 100; Ω: 275 400.
 *  4 plateBlock (J4-5): A_gv = 262.5·10 = 2625; A_nv = (262.5 − 3.5·24)·10 = 1785; A_nt = (40 − 12)·10 = 280;
 *    min(0.6·450·1785 = 481 950; 0.6·345·2625 = 543 375) + 450·280 = 607 950; φ: 455 962.5; Ω: 303 975.
 *  5 webShear (G2-1): 0.6·345·400·8 = 662 400; φ = 0.9: 596 160; Ω = 1.67: 396 647.
 *  6 webNet (J4-4): (400 − 4·24)·8 = 2432; 0.6·450·2432 = 656 640; φ: 492 480; Ω: 328 320.
 *
 * B. WELDS AND WALLS (statics of the plate on the two walls), case 1.
 *  7 e = a + t/2 = 75 + 5 = 80 (centre of the near wall to the bolt line); s = H − t = 190 (between wall centres).
 *    Far wall V_2 = 180 000·80/190 = 75 789.5; near wall V_1 = 180 000 + 75 789.5 = 255 789.5.
 *    Two fillets of L = 300 at the near wall: r = 255 789.5/600 = 426.316 N/mm.
 *    weld (J2-4): r_n = 0.6·482·0.70711·8 = 1635.94 N/mm; φ = 0.75: 1226.96; Ω: 817.97. Ratio 0.3475 / 0.5212.
 *  8 wallShearYield (J4-3) per weld line: 0.6·345·10 = 2070 N/mm; φ = 1: 2070; Ω: 1380.
 *  9 wallShear (J4-4): 0.6·450·10 = 2700 N/mm; φ: 2025; Ω: 1350.
 * 10 plateAtWeld (J4-4): both welds load the 10 mm plate: 2r = 852.63 against 0.6·450·10 = 2700; φ: 2025; Ω: 1350.
 * 11 throughFlexure (F11): M = 180 000·80 = 14.4e6. M_p = 345·10·300²/4 = 77 625 000; M_y = 51 750 000.
 *    L_b d/t² = 190·300/100 = 570, between 0.08E/F_y = 46.4 and 1.9E/F_y = 1101:
 *    M_n = (1.52 − 0.274·570·345/200 000)·M_y = (1.52 − 0.26941)·51 750 000 = 64 718 007; φ = 0.9: 58 246 206; Ω: 38 753 297.
 *
 * C. AXIAL FORCE, case 2 (V = 150 000, N = 80 000, P = −600 000, M = 15e6).
 * 12 plateTension (J4-1): 345·3000 = 1 035 000; φ = 0.9: 931 500. plateNet (J4-2): 450·2040 = 918 000; φ: 688 500.
 * 13 plateBlockN: A_gv = 2·40·10 = 800; A_nv = 2·(40 − 12)·10 = 560; A_nt = (225 − 3·24)·10 = 1530:
 *    min(151 200; 165 600) + 450·1530 = 839 700; φ: 629 775.
 *    webBlockN (edge 40 − 6 = 34): A_gv = 544; A_nv = 2·22·8 = 352; A_nt = 153·8 = 1224: min(95 040; 112 608) + 550 800 = 645 840; φ: 484 380.
 * 14 wallPlastification, Table K1.2, Eq. K1-13 (twice Eq. K1-12), φ = 1.00, Ω = 1.50.
 *    A_g = 200² − 180² = 7600; I = (200⁴ − 180⁴)/12 = 45 853 333; S = 458 533.
 *    LRFD F_c = 345: U = 600 000/(345·7600) + 15e6/(345·458 533) = 0.22883 + 0.09482 = 0.32365; Q_f = √(1 − U²) = 0.94618 (K1-17).
 *    R_n = 2·345·10²/(1 − 10/200)·(2·300/200 + 4·√0.95·0.94618) = 72 631.6·(3 + 3.68887) = 485 823. Ratio 80 000/485 823 = 0.1647.
 *    ASD F_c = 207: U = 0.38139 + 0.15803 = 0.53942; Q_f = 0.84204; R_n = 72 631.6·(3 + 3.28286) = 456 334; /1.5 = 304 223.
 *    Welds in case 2: V_2 = 63 157.9; V_1 = 213 157.9; r = √((213 157.9/600)² + (80 000/1200)²) = √(355.263² + 66.667²) = 361.46 < 426.32.
 *
 * D. BRANCHES.
 * 15 Two bolt columns, g = 75: e = 75 + 37.5 + 5 = 117.5; V_2 = 180 000·117.5/190 = 111 315.8; V_1 = 291 315.8; r = 485.526.
 * 16 Round HSS D 219 × 10: s = 209; V_2 = 180 000·80/209 = 68 899.5; r = 248 899.5/600 = 414.833.
 *    Axial, Table K1.1, Eq. K1-2 (one wall, not doubled), φ = 0.90: A_g = π/4·(219² − 199²) = 6565.93;
 *    I = π/64·(219⁴ − 199⁴) = 35 932 836; S = I/109.5 = 328 154. LRFD: U = 0.26487 + 0.13249 = 0.39737;
 *    Q_f = 1 − 0.3U(1 + U) = 0.83342 (K1-5); R_n = 5.5·345·10²·(1 + 0.25·300/219)·0.83342 = 189 750·1.342466·0.83342 = 212 300; φ: 191 070.
 *    Limits, Table K1.1A (read in the PDF, p. 16.1-143): D/t = 21.9 ≤ 50 under plate axial load (cases with N only);
 *    D/t ≤ 0.11E/F_y = 0.11·200 000/345 = 63.77 under plate shear load (cases with V).
 *    For information only (single-wall plate, not applied to the through plate): t_p = 10 ≤ F_u t/F_yp = 13.04 (K1-3).
 * 17 Rectangular limits, Table K1.2A (p. 16.1-146): B/t = 20 ≤ 40 for longitudinal and through plates, applied in cases
 *    with N only; F_y = 345 ≤ 360; F_y/F_u = 0.767 ≤ 0.8. "ASTM A500 Grade C is acceptable": shaped Grade C is
 *    50/62 ksi = 345/425 MPa, F_y/F_u = 0.8118; so 345/427 = 0.808 passes against 345/425 and 345/420 = 0.821 fails against 0.8.
 *    For information only: F_u t/F_yp = 13.04 ≥ t_p = 10 and (B − 3t)/t = 17 ≤ 1.40√(E/F_y) = 33.7.
 * 18 Column in tension and no moment: Q_f = 1; R_n = 72 631.6·(3 + 4·√0.95) = 72 631.6·6.898718 = 501 065.
 *
 * E. GEOMETRY THAT CANNOT BE BUILT (default beam d = 400, t_f = 13, first bolt 100 below the top, web edge 40).
 * 19 Plate between the flanges: top of plate y_0 = 100 − (L − 225)/2, bottom y_0 + L. Default: 62.5 to 362.5, inside 13 to 387.
 *    L = 360: 32.5 to 392.5 > 387: runs into the bottom flange. First bolt 30 below the top: y_0 = −7.5 < 13: top flange.
 *    Limit: L = 349: 38 to 387, just fits; L = 350: 387.5, does not.
 *    Coped top flange (d_ct = 40, cope 100 long): beam end at a − l_eh = 35, plate end at a + 40 = 115, so the plate needs
 *    80 of cope: with first bolt 45 below the top y_0 = 7.5 ≥ 0 fits; with a cope of 60 the flange is still there: y_0 < 13.
 * 20 Plate and fillets on the flat of the wall, B − 3t (corner radius k = 1.5t of Table K1.2): t_p + 2w = 10 + 16 = 26.
 *    B = 31: flat 1; B = 45: flat 15; B = 56: flat 26, just fits. Round HSS: the slot and its welds must leave a bore:
 *    t_p + 2w < D − 2t; D = 45: 26 ≥ 25 cannot be built. Above D/2 the fillets are skewed more than 30°: D = 50: 26 > 25, REVIEW.
 * 21 Beam end: a − l_eh must be positive (a = 30 or 40 with l_eh = 40: the beam end is inside or at the column face);
 *    rule: a − l_eh ≥ max(10; w): a = 48 gives 8 < 10, FAIL; a = 50 gives 10, PASS.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, context, evaluate } from '../engine/core.mjs'
import { boltCoefficient, pattern } from '../engine/bolts.mjs'
import { compute, defaults, fieldsOf, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { hssLongitudinal } from '../modules/hss.mjs'
import { shearTab } from '../modules/shear.mjs'
import { hssThroughPlate as calculator, model3d, wallForces } from '../modules/hss-through-plate.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const near = (a, b, name, tol = 5e-5) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${name}: ${a} against ${b}`)
/** Form with one load case, so that a test sees one set of forces. */
const formOf = (change = {}, method = 'LRFD', load = { V: 180, N: 0, P0: -600, M0: 0 }) => { const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(change)) write(form, k, v); form.cases = [{ name: '1', ...load }]; return form }
const run = (change, method, load) => compute(calculator, formOf(change, method, load))
const by = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `check ${id} missing`); return k }
const stepOf = (k, label) => { const s = k.steps.find(x => x.label === label); assert.ok(s, `${k.id}: step ${label} missing`); return s.value }
const CASE2 = { V: 150, N: 80, P0: -600, M0: 15 }
/** Every printed line evaluates to the value used, and no English text holds Vietnamese letters. */
function inspect(form, name) {
  const r = compute(calculator, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  assert.equal(new Set(r.checks.map(k => k.id)).size, r.checks.length, `${name}: check ids are unique`)
  assert.equal(new Set(r.detail.map(k => k.id)).size, r.detail.length, `${name}: rule ids are unique`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && Number.isFinite(k.ratio) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); assert.ok(!/—/.test(JSON.stringify([s.label, s.formula]))); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); r.notes.forEach(n => assert.ok(!/—|NaN|undefined/.test(n.join(' '))))
  const f = calculator.figure(toInput(calculator, form), r, false)
  assert.ok(f.shapes.length > 20 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); f.shapes.forEach(s => english(s[2]))
  return r
}

test('the defaults pass in LRFD and ASD with a realistic utilisation', () => {
  for (const [method, ratio] of [['LRFD', 180000 / 301663], ['ASD', 180000 / 201108]]) {
    const form = defaults(calculator); form.method = method; const r = inspect(form, method)
    assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'bolts'); near(r.governing.ratio, ratio, method, 1e-4)
    assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95, `${method} ${r.governing.ratio}`)
    assert.ok(r.checks.every(k => k.status === 'PASS') && r.detail.every(d => d.status === 'PASS'))
    for (const k of r.checks) assert.ok(['bolts', 'plate', 'beam', 'welds', 'column'].includes(k.group), `${k.id} ${k.group}`)
  }
})

test('case 1, shear only: every limit state against the hand calculation', () => {
  // [demand, φR_n, R_n/Ω]
  const expected = {
    bolts: [180000, 301663, 201108], plateYield: [180000, 621000, 414000], plateRupture: [180000, 413100, 275400], plateBlock: [180000, 455962.5, 303975], webShear: [180000, 596160, 662400 / 1.67], webNet: [180000, 492480, 328320],
    weld: [426.316, 1226.96, 817.97], wallShearYield: [426.316, 2070, 1380], wallShear: [426.316, 2025, 1350], plateAtWeld: [852.632, 2025, 1350], throughFlexure: [14.4e6, 58246206, 64718007 / 1.67],
  }
  for (const [n, method] of [[1, 'LRFD'], [2, 'ASD']]) {
    const r = run({}, method)
    assert.deepEqual(r.checks.map(k => k.id).sort(), Object.keys(expected).sort())
    for (const [id, v] of Object.entries(expected)) { const k = by(r, id); near(k.demand, v[0], `${method} ${id} demand`); near(k.capacity, v[n], `${method} ${id} capacity`, 2e-5); near(k.ratio, v[0] / v[n], `${method} ${id} ratio`) }
    // the single-plate engine and this module agree on the parts they share
    const tab = context({ method }); shearTab.run(tab, { ...toInput(calculator, formOf({}, method)), support: { t: 10, Fy: 345, Fu: 450 } }, { V: 180000, N: 0 })
    for (const id of ['bolts', 'plateYield', 'plateRupture', 'plateBlock', 'webShear', 'webNet']) near(by(r, id).capacity, tab.checks.find(k => k.id === id).capacity, id, 1e-12)
    // one-sided weld and support checks of the single plate are replaced, never doubled
    for (const id of ['supportBase', 'supportLocal']) assert.ok(!r.checks.some(k => k.id === id), id)
    assert.match(by(r, 'weld').label[1], /near column wall/)
  }
  const r = run()
  // bolts: one bolt in shear governs; the coefficient is that of the tested engine and lies between the elastic value and n
  const bolts = by(r, 'bolts'); near(stepOf(bolts, 'r_{nv}'), 113097.3, 'bolt shear'); near(stepOf(bolts, 'r_{n,p}'), 143100, 'plate bearing'); near(stepOf(bolts, 'r_{n,w}'), 125280, 'web bearing'); near(stepOf(bolts, 'e'), 37.5, 'e')
  const C = boltCoefficient(pattern({ rows: 4, pitch: 75 }), { Px: 0, Py: -180000, M: 180000 * 37.5 }).C
  near(stepOf(bolts, 'C'), C, 'C', 1e-9); assert.ok(C > 3.43 && C < 4); near(C, 3.5564, 'C', 1e-4)
  // elastic method, by hand
  const el = by(run({ analysis: 'ELASTIC' }), 'bolts'); near(stepOf(el, 'C'), 1 / Math.sqrt(0.0625 + 0.0225), 'elastic C'); near(stepOf(el, 'C'), 3.43, 'elastic C', 1e-4); near(el.capacity, 290940, 'elastic bolts', 1e-4)
  // welds: the printed statics
  const w = by(r, 'weld'); near(stepOf(w, 'e'), 80, 'e'); near(stepOf(w, 's'), 190, 's'); near(stepOf(w, 'V_{2}'), 75789.47, 'V2'); near(stepOf(w, 'V_{1}'), 255789.47, 'V1'); near(stepOf(w, 'r'), 426.316, 'r'); near(stepOf(w, 'r_{n}'), 1635.94, 'rn')
  assert.equal(w.clause, 'J2.4'); assert.equal(by(r, 'wallShear').clause, 'J4.2'); assert.equal(by(r, 'wallShearYield').clause, 'J4.2')
  near(by(r, 'weld').ratio, 0.3475, 'weld ratio', 2e-4); near(by(run({}, 'ASD'), 'weld').ratio, 0.5212, 'weld ratio ASD', 2e-4)
  const fl = by(r, 'throughFlexure'); near(stepOf(fl, 'M_{p}'), 77625000, 'Mp'); near(stepOf(fl, 'L_{b}d/t^{2}'), 570, 'slenderness'); near(stepOf(fl, 'M_{n}'), 64718007, 'Mn'); near(stepOf(fl, 'L_{b}'), 190, 'Lb'); assert.equal(fl.clause, 'F11.2')
  // equilibrium of the plate: forces and moments about the near wall
  const f = wallForces(toInput(calculator, formOf()), 180000, 0); near(f.V1 - f.V2, 180000, 'vertical'); near(f.V2 * f.s, 180000 * f.e, 'moment')
  near(r.geometry.V1, 255789.47, 'geometry V1'); near(r.geometry.eWall, 80, 'geometry e'); assert.equal(r.geometry.conventional, true)
})

test('case 2, shear with axial force: plate, block shear and Eq. K1-13 of the walls', () => {
  const expected = { plateTension: [80000, 931500, 1035000 / 1.67], plateNet: [80000, 688500, 459000], plateBlockN: [80000, 629775, 419850], webBlockN: [80000, 484380, 322920], wallPlastification: [80000, 485823, 304223], plateFlexure: [11.25e6, 65840923, 73156581 / 1.67] }
  for (const [n, method] of [[1, 'LRFD'], [2, 'ASD']]) {
    const r = run({}, method, CASE2); assert.equal(r.verdict, 'PASS', 'no REVIEW is left open: the walls are checked by Chapter K')
    for (const [id, v] of Object.entries(expected)) { const k = by(r, id); near(k.demand, v[0], `${method} ${id} demand`); near(k.capacity, v[n], `${method} ${id} capacity`, 2e-5) }
    const k = by(r, 'wallPlastification'); assert.equal(k.group, 'column'); assert.equal(k.clause, 'Table K1.2'); assert.equal(k.steps.find(s => s.label === 'R_{n}').clause, 'Eq. K1-13'); assert.equal(k.steps.find(s => s.label === 'Q_{f}').clause, 'Eq. K1-17')
    near(stepOf(k, 'A_{g}'), 7600, 'Ag'); near(stepOf(k, 'S'), 458533.3, 'S'); near(stepOf(k, 'U'), method === 'LRFD' ? 0.32365 : 0.53942, 'U', 2e-5); near(stepOf(k, 'Q_{f}'), method === 'LRFD' ? 0.94618 : 0.84204, 'Qf', 2e-5)
    near(stepOf(k, 'R_{n}'), method === 'LRFD' ? 485823 : 456334, 'Rn', 2e-5)
    // welds: N is shared by the two walls and the four fillets
    near(stepOf(by(r, 'weld'), 'r'), Math.hypot(213157.9 / 600, 80000 / 1200), 'r'); near(stepOf(by(r, 'weld'), 'r'), 361.46, 'r', 2e-5)
    // twice the strength of the plate welded to one wall (Eq. K1-12), from the HSS calculator itself
    const one = context({ method }); hssLongitudinal.run(one, { shape: 'RECT', chord: { B: 200, H: 200, t: 10, Fy: 345, Fu: 450 }, plate: { l: 300, t: 10, Fy: 345, Fu: 450 }, w: 8, weld: { Fexx: 482 }, through: false }, { N: 80000, V: 0, P0: -600000, M0: 15e6 })
    const single = one.checks.find(c => c.id === 'plastification'); assert.equal(single.steps.at(-2).clause, 'Eq. K1-12'); near(k.capacity, 2 * single.capacity, 'doubled', 1e-12)
  }
  // the sign of the column moment does not matter: either wall may be the compressed one
  near(by(run({}, 'LRFD', { ...CASE2, M0: -15 }), 'wallPlastification').capacity, 485823, 'M0 negative', 2e-5)
  // column in tension: Q_f = 1
  const t = by(run({}, 'LRFD', { V: 150, N: 80, P0: 400, M0: 0 }), 'wallPlastification'); near(stepOf(t, 'Q_{f}'), 1, 'Qf'); near(t.capacity, 501065, 'tension column', 2e-5)
  // beam in compression: same wall strength, plate checked in compression instead of tension
  const c = run({}, 'LRFD', { ...CASE2, N: -80 }); near(by(c, 'wallPlastification').capacity, 485823, 'compression', 2e-5); assert.ok(by(c, 'plateCompression')); assert.ok(!c.checks.some(k => k.id === 'plateTension'))
  // an overstressed column is reported
  const over = run({}, 'LRFD', { ...CASE2, P0: -2700 }); assert.equal(by(over, 'columnStress').status, 'FAIL'); assert.equal(by(over, 'columnStress').group, 'column'); english(by(over, 'columnStress').label); assert.equal(over.verdict, 'FAIL')
  // envelope of the two default cases: each check keeps its worse case
  const r = compute(calculator, defaults(calculator)); assert.equal(by(r, 'weld').case, '1'); assert.equal(by(r, 'wallPlastification').case, '2'); near(by(r, 'weld').demand, 426.316, 'envelope weld')
})

test('branches: bolt columns, round HSS, limits of applicability', () => {
  // two bolt columns: the eccentricity of the wall forces runs to the centroid of the group
  const two = run({ columns: 2, gauge: 75 }); const w = by(two, 'weld'); near(stepOf(w, 'e'), 117.5, 'e'); near(stepOf(w, 'V_{2}'), 111315.8, 'V2'); near(w.demand, 485.526, 'r'); assert.equal(two.geometry.conventional, false)
  // a deeper column shortens the couple
  near(stepOf(by(run({ 'column.H': 300 }), 'weld'), 'V_{2}'), 180000 * 80 / 290, 'V2 H = 300')
  // round HSS
  for (const [method, cap] of [['LRFD', 191070], ['ASD', null]]) {
    const r = run({ shape: 'ROUND' }, method, CASE2); assert.equal(r.verdict, 'PASS')
    const k = by(r, 'wallPlastification'); assert.equal(k.clause, 'Table K1.1'); assert.equal(k.steps.find(s => s.label === 'R_{n}').clause, 'Eq. K1-2'); assert.equal(k.steps.find(s => s.label === 'Q_{f}').clause, 'Eq. K1-5'); assert.match(k.label[1], /not doubled/)
    if (cap) { near(stepOf(k, 'A_{g}'), 6565.93, 'Ag'); near(stepOf(k, 'S'), 328154, 'S', 2e-5); near(stepOf(k, 'U'), 0.39737, 'U', 2e-5); near(stepOf(k, 'Q_{f}'), 0.83342, 'Qf', 2e-5); near(stepOf(k, 'R_{n}'), 212300, 'Rn', 5e-5); near(k.capacity, cap, 'round', 5e-5) }
    else near(k.capacity, stepOf(k, 'R_{n}') / 1.67, 'round ASD', 1e-9)
    near(stepOf(by(r, 'weld'), 's'), 209, 's'); near(stepOf(by(r, 'weld'), 'V_{2}'), 150000 * 80 / 209, 'V2')
    const rule = id => r.detail.find(d => d.id === id); near(rule('slender').value, 21.9, 'D/t'); assert.equal(rule('slender').limit, 50); assert.equal(rule('slender').clause, 'Table K1.1A'); near(rule('slenderShear').limit, 63.768, 'shear D/t'); assert.equal(rule('slenderShear').clause, 'Table K1.1A'); assert.ok(!rule('punch'), 'Eq. K1-3 is information only')
    assert.ok(r.notes.some(n => /no formula for a plate through a round HSS/.test(n[1]))); assert.match(r.notes.find(n => /For information/.test(n[1]))[1], /= 13 mm \(Eq\. K1-3\); here t_\{p\} = 10 mm: met\./)
  }
  near(by(run({ shape: 'ROUND' }), 'weld').demand, 414.833, 'round r')
  // Eq. K1-3 is a limit of the plate welded to one wall: for a through plate it is reported, not applied, in both shapes
  const thick = run({ shape: 'ROUND', 'plate.t': 16, 'weld.w': 10 }); assert.ok(!thick.detail.some(d => d.id === 'punch')); assert.match(thick.notes.find(n => /For information/.test(n[1]))[1], /here t_\{p\} = 16 mm: not met\./); assert.equal(thick.verdict, 'PASS')
  // the reviewer's cases, shear only (V = 180, no column force): the axial-load limits do not act
  const SHEAR = { V: 180, N: 0, P0: 0, M0: 0 }
  for (const method of ['LRFD', 'ASD']) {
    // round D 406 × 7.4: D/t = 54.86 > 50 but ≤ 0.11E/F_y = 63.77 (Table K1.1A, plate shear load)
    const a = run({ shape: 'ROUND', 'column.D': 406, 'column.t': 7.4 }, method, SHEAR); assert.ok(!a.detail.some(d => d.id === 'slender')); const sh = a.detail.find(d => d.id === 'slenderShear'); near(sh.value, 54.865, 'D/t'); near(sh.limit, 63.768, '0.11E/Fy'); assert.equal(sh.status, 'PASS'); assert.equal(a.verdict, 'PASS')
    // the same tube with an axial force: D/t ≤ 50 acts
    const n = run({ shape: 'ROUND', 'column.D': 406, 'column.t': 7.4 }, method, { ...SHEAR, N: 20 }); assert.equal(n.detail.find(d => d.id === 'slender').status, 'FAIL'); assert.equal(n.verdict, 'FAIL')
    // beyond 0.11E/F_y in shear: D 406 × 6, D/t = 67.7
    assert.equal(run({ shape: 'ROUND', 'column.D': 406, 'column.t': 6 }, method, SHEAR).detail.find(d => d.id === 'slenderShear').status, 'FAIL')
    // rectangular 300 × 300 × 6, B/t = 50: no limit of Table K1.2A for a through plate in shear, and the note says so
    const b = run({ 'column.B': 300, 'column.H': 300, 'column.t': 6 }, method, SHEAR); assert.ok(!b.detail.some(d => d.id === 'slender')); assert.equal(b.verdict, 'PASS'); assert.ok(b.notes.some(n => /applied in load cases with an axial force N only/.test(n[1])))
    assert.equal(run({ 'column.B': 300, 'column.H': 300, 'column.t': 6 }, method, { ...SHEAR, N: 20 }).detail.find(d => d.id === 'slender').status, 'FAIL')
    // round D 219 × 6 with a 10 mm plate: F_u t/F_yp = 7.83 < 10, information only; the walls are checked by J4.2
    const c = run({ shape: 'ROUND', 'column.t': 6 }, method, SHEAR); assert.equal(c.verdict, 'PASS'); assert.equal(by(c, 'wallShear').status, 'PASS'); assert.equal(by(c, 'wallShearYield').status, 'PASS')
    // ASTM A500 Grade C, 345/427: accepted by the note of Table K1.2A (rectangular) and K1.1A (round)
    for (const shape of ['RECT', 'ROUND']) {
      const g = run({ shape, 'column.Fu': 427 }, method); const d = g.detail.find(k => k.id === 'chordDuct'); assert.equal(d.status, 'PASS'); near(d.value, 345 / 427, 'Fy/Fu'); near(d.limit, 345 / 425, 'Grade C'); assert.equal(d.clause, shape === 'RECT' ? 'Table K1.2A' : 'Table K1.1A'); assert.equal(g.verdict, 'PASS')
      assert.ok(g.notes.some(n => /holds only if the column is ASTM A500 Grade C/.test(n[1]))); english(d.label)
    }
    assert.equal(run({ 'column.Fu': 425 }, method).verdict, 'PASS'); assert.equal(run({ 'column.Fu': 424 }, method).detail.find(k => k.id === 'chordDuct').status, 'FAIL')
    assert.ok(!run({}, method).notes.some(n => /Grade C/.test(n[1])))
  }
  // rectangular HSS: limits of Table K1.2A for a through plate
  const r = run(); const rule = id => r.detail.find(d => d.id === id)
  assert.ok(!rule('slender'), 'B/t ≤ 40 acts with an axial force only'); const ax = run({}, 'LRFD', CASE2).detail.find(d => d.id === 'slender'); assert.equal(ax.value, 20); assert.equal(ax.limit, 40); assert.equal(ax.clause, 'Table K1.2A'); assert.equal(rule('chordFy').limit, 360); assert.equal(rule('chordFy').clause, 'Table K1.2A'); assert.equal(rule('chordDuct').clause, 'Table K1.2A'); near(rule('chordDuct').value, 345 / 450, 'Fy/Fu'); assert.equal(rule('chordDuct').limit, 0.8)
  assert.ok(!rule('punch') && !rule('slenderV'), 'the branch plate limits are reported in a note, not applied')
  const info = r.notes.find(n => /For information/.test(n[1])); assert.match(info[1], /= 13 mm \(Eq\. K1-3\)/); assert.match(info[1], /= 33\.7 \(Table K1\.2A\)/); assert.match(info[1], /= 17: both are met/); assert.match(info[0], /33,7/)
  // a wall too slender for a single plate: the through plate is the answer, and the note says so
  const thin = run({ 'column.B': 300, 'column.t': 8 }, 'LRFD', CASE2); assert.match(thin.notes.find(n => /For information/.test(n[1]))[1], /not met, a through plate is needed/); assert.equal(thin.detail.find(d => d.id === 'slender').status, 'PASS')
  // beyond the limits of Table K1.2A
  assert.equal(run({ 'column.B': 330, 'column.t': 8 }, 'LRFD', CASE2).detail.find(d => d.id === 'slender').status, 'FAIL'); assert.equal(run({ 'column.B': 330, 'column.t': 8 }, 'LRFD', CASE2).verdict, 'FAIL')
  assert.equal(run({ 'column.Fy': 400, 'column.Fu': 480 }).detail.find(d => d.id === 'chordFy').status, 'FAIL'); assert.equal(run({ 'column.Fu': 420 }).detail.find(d => d.id === 'chordDuct').status, 'FAIL')
  // detailing of this module and of the single plate
  assert.equal(run({ 'plate.out': 5 }).detail.find(d => d.id === 'projection').status, 'FAIL'); assert.equal(rule('projection').status, 'PASS'); assert.equal(rule('weldDuctile').limit, 6.25); assert.equal(rule('weld-min').limit, 5)
  // a thin wall fails in shear beside the weld before the weld does
  // t = 2: e = 76, s = 198, V_1 = 180 000·(1 + 76/198) = 249 091, r = 415.15 N/mm against 0.75·0.6·450·2 = 405
  const weak = run({ 'column.t': 2, 'weld.w': 5, 'plate.t': 8 }); assert.equal(by(weak, 'wallShear').status, 'FAIL'); near(by(weak, 'wallShear').capacity, 405, 'thin wall'); near(by(weak, 'wallShear').demand, 415.15, 'thin wall r'); assert.equal(by(weak, 'weld').status, 'PASS')
  // the notes say what the model is and what is left out
  for (const p of [/Weld model \(statics, assumption of this software\)/, /no weld across the plate thickness/, /Not checked: net section and local stability of the column at the slots/, /design wall thickness/, /Eq\. K1-6/]) assert.ok(r.notes.some(n => p.test(n[1])), String(p))
})

test('geometry that cannot be built and missing input', () => {
  const missing = change => compute(calculator, formOf(change))
  assert.deepEqual(missing({ 'column.t': 70 }).missing, ['column.t']); assert.deepEqual(missing({ shape: 'ROUND', 'column.t': 110 }).missing.includes('column.t'), true)
  assert.deepEqual(missing({ 'plate.t': 180 }).missing, ['plate.t']); assert.deepEqual(missing({ shape: 'ROUND', 'plate.t': 199 }).missing, ['plate.t'])
  assert.deepEqual(missing({ rows: 6 }).missing, ['rows', 'plate.L']); assert.deepEqual(missing({ 'plate.L': 240 }).missing, ['plate.L'])
  assert.deepEqual(missing({ 'beam.dct': 40 }).missing, ['beam.c']); assert.deepEqual(missing({ 'beam.dct': 120, 'beam.c': 100 }).missing, ['beam.top'])
  for (const [change, key] of [[{ 'column.H': null }, 'column.H'], [{ 'column.B': 0 }, 'column.B'], [{ 'plate.out': -1 }, 'plate.out'], [{ 'weld.w': null }, 'weld.w'], [{ rows: 1 }, 'rows'], [{ shape: 'ROUND', 'column.D': null }, 'column.D']]) { const r = missing(change); assert.equal(r.status, 'INPUT_REQUIRED'); assert.deepEqual(r.missing, [key]) }
  // hidden fields may stay empty
  assert.equal(missing({ 'column.D': null, gauge: null, 'bolt.surface': null }).status, 'COMPUTED'); assert.equal(missing({ shape: 'ROUND', 'column.B': null, 'column.H': null }).status, 'COMPUTED')
  // the plate fits between the flanges of the beam (hand calculation 19)
  assert.deepEqual(missing({ 'plate.L': 360 }).missing, ['plate.L']); assert.deepEqual(missing({ 'beam.top': 30 }).missing, ['beam.top'])
  assert.equal(missing({ 'plate.L': 349 }).status, 'COMPUTED'); assert.deepEqual(missing({ 'plate.L': 350 }).missing, ['plate.L'])
  assert.equal(missing({ 'beam.dct': 40, 'beam.c': 100, 'beam.top': 45 }).status, 'COMPUTED'); assert.deepEqual(missing({ 'beam.dct': 40, 'beam.c': 60, 'beam.top': 45 }).missing, ['beam.top'])
  // first bolt 125 below the top: plate 87.5 to 387.5 > 387; a bottom cope 90 long (≥ 80) frees it, one 70 long does not
  assert.deepEqual(missing({ 'beam.top': 125 }).missing, ['plate.L']); assert.equal(missing({ 'beam.top': 125, 'beam.dct': 30, 'beam.dcb': 20, 'beam.c': 90 }).status, 'COMPUTED'); assert.deepEqual(missing({ 'beam.top': 125, 'beam.dct': 30, 'beam.dcb': 20, 'beam.c': 70 }).missing, ['plate.L'])
  // the plate and its two fillets fit on the flat of the wall (hand calculation 20)
  assert.deepEqual(missing({ 'column.B': 31 }).missing, ['column.B']); assert.deepEqual(missing({ 'column.B': 45 }).missing, ['column.B']); assert.equal(missing({ 'column.B': 56 }).status, 'COMPUTED'); assert.deepEqual(missing({ 'column.B': 55 }).missing, ['column.B'])
  assert.deepEqual(missing({ 'weld.w': 12, 'column.B': 60 }).missing, ['column.B'])
  assert.deepEqual(missing({ shape: 'ROUND', 'column.D': 45 }).missing, ['column.D'])
  const skew = missing({ shape: 'ROUND', 'column.D': 50, 'column.t': 5 }); assert.equal(skew.status, 'COMPUTED'); assert.equal(by(skew, 'weldSkew').status, 'REVIEW'); assert.notEqual(skew.verdict, 'PASS'); english(by(skew, 'weldSkew').label); english(by(skew, 'weldSkew').reason)
  assert.ok(!missing({ shape: 'ROUND' }).checks.some(k => k.id === 'weldSkew'))
  // the beam end stays outside the column face (hand calculation 21)
  assert.deepEqual(missing({ 'plate.a': 30 }).missing, ['plate.a']); assert.deepEqual(missing({ 'plate.a': 40 }).missing, ['plate.a'])
  const tight = missing({ 'plate.a': 48 }); assert.equal(tight.detail.find(d => d.id === 'setback').status, 'FAIL'); assert.equal(tight.verdict, 'FAIL'); const clear = missing({ 'plate.a': 50 }).detail.find(d => d.id === 'setback'); assert.equal(clear.status, 'PASS'); assert.equal(clear.value, 10); assert.equal(clear.limit, 10)
  assert.equal(missing({ 'weld.w': 12, 'plate.t': 16, 'plate.a': 51 }).detail.find(d => d.id === 'setback').limit, 12)
  // a hidden field left empty does not reach the calculation: without a top cope, bottom cope and cope length are zero
  for (const method of ['LRFD', 'ASD']) for (const change of [{ 'beam.dcb': null }, { 'beam.dcb': '' }, { 'beam.c': null }, { 'beam.dcb': 30, 'beam.c': 90 }]) {
    const r = run(change, method); const ref = run({}, method); assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'bolts')
    assert.deepEqual(r.checks.map(k => [k.id, k.capacity, k.ratio]), ref.checks.map(k => [k.id, k.capacity, k.ratio]), JSON.stringify(change))
  }
  near(by(run({ 'beam.dcb': null }), 'webShear').capacity, 596160, 'webShear'); near(by(run({ 'beam.dcb': null }), 'webNet').capacity, 492480, 'webNet'); near(by(run({ 'beam.dcb': null }), 'webShear').ratio, 0.30193, 'webShear ratio', 2e-4)
  // column forces alone load no part of the connection: such a case adds nothing, and alone it is not a load
  assert.deepEqual(run({}, 'LRFD', { V: 0, N: 0, P0: -500, M0: 10 }).missing, ['cases'])
  const mixed = formOf(); mixed.cases.push({ name: '2', V: 0, N: 0, P0: -500, M0: 10 }); assert.deepEqual(compute(calculator, mixed).checks.map(k => [k.id, k.ratio]), run().checks.map(k => [k.id, k.ratio]))
  const crushed = formOf(); crushed.cases.push({ name: '2', V: 0, N: 0, P0: -2700, M0: 0 }); assert.equal(compute(calculator, crushed).checks.find(k => k.id === 'columnStress').status, 'FAIL')
  const none = formOf(); none.cases = [{ name: '1', V: 0, N: 0, P0: 0, M0: 0 }]; assert.deepEqual(compute(calculator, none).missing, ['cases'])
})

test('every option, load and edition computes with printed lines that evaluate', () => {
  for (const method of ['LRFD', 'ASD']) {
    const base = formOf({}, method, CASE2); inspect(base, method)
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(calculator)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`) }
    }
    for (const [k, , unit] of calculator.loads) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; inspect(form, `${method} ${k}=${v} ${unit}`) }
    for (const load of [{ V: 0, N: 60, P0: 0, M0: 0 }, { V: 120, N: 0, P0: 0, M0: 0 }, { V: -120, N: -40, P0: 300, M0: -10 }]) inspect(formOf({}, method, load), `${method} ${JSON.stringify(load)}`)
    for (const change of [{ shape: 'ROUND' }, { columns: 2, gauge: 75 }, { columns: 3, gauge: 60, 'plate.a': 100 }, { 'plate.a': 120 }, { 'beam.dct': 40, 'beam.c': 100 }, { 'beam.dct': 30, 'beam.dcb': 30, 'beam.c': 90 }, { rows: 6, 'plate.L': 450, 'beam.d': 600 }, { 'bolt.type': 'SLIP', 'bolt.surface': 'B' }, { 'bolt.grade': 'A307', 'bolt.type': 'SLIP' }, { 'column.t': 4 }, { 'column.H': 400, 'column.B': 150 }, { shape: 'ROUND', 'column.D': 406, 'column.t': 6 }]) inspect(formOf(change, method, CASE2), `${method} ${JSON.stringify(change)}`)
  }
})

test('the 2D figure is drawn to scale with the key dimensions', () => {
  const draw2d = (change, vi = false) => calculator.figure(toInput(calculator, formOf(change)), null, vi)
  const f = draw2d(); const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | ')
  for (const t of ['H = 200', 'B = 200', 'a = 75', 'L = 300', 'd = 400', 'HSS 200 × 200 × 10', 'Through plate 335 × 300 × 10', '4 × M20, 8.8, s = 75', 'Fillets both sides, both walls 8', 'Elevation (column cut along the plate)', 'Plan']) assert.ok(texts.includes(t), `${t} in ${texts}`)
  const vi = draw2d({}, true).shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | '); for (const t of ['Bản xuyên 335 × 300 × 10', 'Mặt bằng']) assert.ok(vi.includes(t), t)
  // the through plate in elevation: 200 + 20 + 75 + 40 = 335 long and 300 deep, to one scale; the beam is 400 deep
  const rects = f.shapes.filter(s => s[0] === 'rect').map(s => s[1]); const plate = rects.find(a => a.fill === '#8fb0cf'); near(plate.width / plate.height, 335 / 300, 'plate proportions', 5e-3)
  const k = plate.height / 300; assert.ok(rects.some(a => Math.abs(a.height - 400 * k) < 0.2 && a.fill === '#eef3f8'), 'beam depth to the same scale')
  // the plate starts beyond the far wall and both walls carry a weld line as long as the plate
  const welds = f.shapes.filter(s => s[0] === 'path' && s[1].stroke === '#c0392b').map(s => s[1].d.match(/[\d.-]+/g).map(Number)); assert.equal(welds.length, 4)
  const [nearWall, farWall] = welds; near(nearWall[0] - farWall[0], 200 * k, 'walls 200 apart', 5e-3); near(nearWall[3] - nearWall[1], 300 * k, 'weld length', 5e-3); near(farWall[0] - plate.x, 20 * k, 'projection', 0.3)
  // bolts follow rows and columns; a round column is drawn as circles in plan
  const bolts = change => draw2d(change).shapes.filter(s => s[0] === 'circle' && s[1].fill === '#b0673a').length
  assert.equal(bolts({}), 4); assert.equal(bolts({ columns: 2 }), 8); assert.equal(bolts({ rows: 3 }), 3)
  const round = draw2d({ shape: 'ROUND' }); assert.equal(round.shapes.filter(s => s[0] === 'circle' && s[1].fill !== '#b0673a').length, 2); assert.ok(round.shapes.some(s => s[2] === 'D = 219')); assert.ok(round.shapes.some(s => s[2] === 'HSS D219 × 10'))
  for (const change of [{ 'column.D': null, gauge: null }, { shape: 'ROUND', 'column.B': null, 'column.H': null }, { 'beam.dct': 40, 'beam.c': 100, 'beam.dcb': 30 }, { 'column.t': 150 }, { 'beam.dcb': null, 'beam.c': null }]) assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(draw2d(change).shapes)), JSON.stringify(change))
  // the beam end is drawn where the input puts it: a − l_eh from the near face (35 by default, 60 with a = 100), never clamped
  const beamEnd = change => { const g = draw2d(change); const r = g.shapes.filter(s => s[0] === 'rect').map(s => s[1]); const pl = r.find(a => a.fill === '#8fb0cf'); const web = r.find(a => a.fill === '#eef3f8' && Math.abs(a.height / pl.height - 400 / 300) < 1e-3); const w = g.shapes.filter(s => s[0] === 'path' && s[1].stroke === '#c0392b').map(s => Number(s[1].d.match(/[\d.-]+/g)[0])); return (web.x - Math.max(w[0], w[1])) / (pl.height / 300) }
  near(beamEnd({}), 35, 'beam end', 0.02); near(beamEnd({ 'plate.a': 100 }), 60, 'beam end', 0.02); near(beamEnd({ 'plate.a': 45 }), 5, 'beam end', 0.1)
})

test('the 3D model draws in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(calculator, formOf(change)), vi)[0]
  for (const vi of [true, false]) for (const shape of ['RECT', 'ROUND']) {
    const model = modelOf({ shape }, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length >= 4 && model.scene.legend.length >= 5)
    if (!vi) { english(model.title); model.scene.legend.forEach(english) }
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(f.shapes.length > 50 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), JSON.stringify(view))
      const texts = f.shapes.filter(s => s[0] === 'text'); assert.ok(texts.length > 0 && texts.every(s => s[1]['font-size'] === 14))
    }
  }
  const filled = scene => scene.items.filter(i => i.fill)
  const extent = (scene, axis, fill) => { const v = filled(scene).filter(i => !fill || i.fill === fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  const faces = change => filled(modelOf(change).scene).length
  // the legend lists the larger parts first
  const legend = modelOf().scene.legend; assert.match(legend[0], /^Column HSS 200 × 200 × 10/); assert.match(legend[1], /^Beam 400 × 200 × 13 × 8/); assert.match(legend[2], /^Through plate 335 × 300 × 10/); assert.match(legend[3], /^4 M20 8\.8, s = 75/); assert.match(legend[4], /fillets.* 8$/)
  assert.match(modelOf({}, true).scene.legend[0], /^Cột HSS/); assert.match(modelOf({ shape: 'ROUND' }).scene.legend[0], /HSS D219 × 10/)
  // the plate runs through the column: 20 beyond the far wall to 75 + 40 beyond the near face, and is 300 deep
  const PLATE = '#8fb0cf'; const scene = modelOf().scene
  assert.equal(Math.round(extent(scene, 0, PLATE)), 335); assert.equal(Math.round(extent(scene, 2, PLATE)), 300); assert.equal(Math.round(extent(scene, 1, PLATE)), 10)
  assert.equal(Math.round(Math.min(...filled(scene).filter(i => i.fill === PLATE).flatMap(i => i.points.map(p => p[0])))), -220)
  assert.equal(Math.round(extent(modelOf({ 'column.H': 300, 'plate.out': 30 }).scene, 0, PLATE)), 300 + 30 + 115)
  // the column: H along the beam and B across, centred on the plate; a round column is D both ways
  const COLUMN = '#eef3f8'; assert.equal(Math.round(extent(modelOf({ 'column.B': 250 }).scene, 1, COLUMN)), 250); assert.equal(Math.round(extent(modelOf({ shape: 'ROUND' }).scene, 1, COLUMN)), Math.round(219 * Math.cos(Math.PI / 24)))
  const xs = filled(modelOf({ 'column.H': 260 }).scene).filter(i => i.fill === COLUMN).flatMap(i => i.points.map(p => p[0])); assert.equal(Math.round(Math.min(...xs)), -260); assert.equal(Math.round(Math.max(...xs)), 0)
  // a bolt is three hexagonal prisms of eight faces
  assert.equal(faces({ rows: 3 }) - faces({}), -24); assert.equal(faces({ columns: 2 }) - faces({}), 4 * 24)
  // four weld lines, two at each wall, as long as the plate
  const welds = scene.items.filter(i => i.line && i.color === '#c0392b'); assert.equal(welds.length, 4); assert.deepEqual(welds.map(i => Math.round(i.points[0][0])).sort((a, b) => a - b), [-200, -200, 0, 0]); for (const i of welds) assert.equal(Math.round(Math.abs(i.points[1][2] - i.points[0][2])), 300)
  // a deeper beam makes the model taller
  assert.ok(extent(modelOf({ 'beam.d': 600, 'plate.L': 300 }).scene, 2) > extent(modelOf().scene, 2) + 200)
  // the beam starts a − l_eh from the near face, as entered (web edge distance drawn = the one used in bearing)
  const BEAM = modelOf().scene.items.filter(i => i.fill && i.fill !== PLATE && i.points.every(p => p[0] > 0)); assert.equal(Math.round(Math.min(...BEAM.flatMap(i => i.points.map(p => p[0])))), 35)
  const BEAM5 = modelOf({ 'plate.a': 45 }).scene.items.filter(i => i.fill && i.fill !== PLATE && i.points.every(p => p[0] > 0)); assert.equal(Math.round(Math.min(...BEAM5.flatMap(i => i.points.map(p => p[0])))), 5)
  const dims = scene.dims.map(d => d.text); for (const t of ['L = 300', 'a = 75', 'H = 200', 'B = 200', 'd = 400']) assert.ok(dims.includes(t), t)
  // hidden or empty fields, and walls as thick as the section, never give NaN
  for (const change of [{ 'column.D': null, gauge: null }, { shape: 'ROUND', 'column.B': null, 'column.H': null }, { gauge: null, pitch: null, rows: null, columns: null, 'plate.out': null, 'beam.dct': null, 'beam.dcb': null, 'beam.c': null }, { 'column.t': 150 }, { shape: 'ROUND', 'column.t': 150 }, { 'bolt.surface': null, 'weld.w': null }]) for (const vi of [true, false]) {
    const model = modelOf(change, vi); const f = draw(model.scene, model.view)
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)) && !/NaN|undefined|null/.test(model.scene.legend.join()), JSON.stringify(change))
    assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(model.scene.items.map(i => i.points))), JSON.stringify(change))
  }
  assert.ok(!/NaN|undefined|null/.test(JSON.stringify(model3d({}, false)[0].scene.legend)))
})

test('the report is complete in both languages', () => {
  for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) for (const shape of ['RECT', 'ROUND']) {
    const form = defaults(calculator); form.method = method; form.shape = shape
    const report = buildModuleReport({ calculator, form, locale }); assert.ok(report, 'report built')
    const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${locale} ${method}`)
    if (locale === 'en') {
      assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
      const block = h => JSON.stringify(report.blocks.find(b => b.heading === h))
      assert.match(block('References'), /360-10.*Steel Construction Manual/); assert.doesNotMatch(block('References'), /341-16|318-19|358-16/); assert.equal(/Design Guide 24/.test(block('References')), shape === 'ROUND', 'Design Guide 24 is cited for the round HSS caution only')
      assert.match(block('Basis'), /K1\.2A; Eq\. K1-13/); assert.match(block('Notation'), method === 'LRFD' ? /φ/ : /Ω/)
      for (const h of ['Bolts', 'Plate', 'Beam', 'Welds', 'Column']) assert.ok(report.blocks.some(b => b.heading === h), h)
      assert.match(block('Column'), shape === 'RECT' ? /K1-13/ : /K1-2/)
    }
  }
  // texts of the form
  for (const f of fieldsOf(calculator)) { english(f.label); for (const o of f.options ?? []) english(o[2]) }
  for (const s of calculator.sections) english(s.title); english(calculator.title); english(calculator.scope); english(calculator.basis); for (const l of calculator.loads) english(l[1])
  assert.equal(calculator.id, 'hss_through_plate'); assert.ok(!/—/.test(JSON.stringify([calculator.title, calculator.scope, calculator.basis, calculator.sections])))
})
