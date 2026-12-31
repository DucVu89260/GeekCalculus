/**
 * Top-and-seat flange-angle moment connection with web angles: hand calculations of the default case, the branches,
 * the geometry errors, the figures and the report.
 *
 * DEFAULT CASE (N, mm, MPa). Beam 400 × 200 × 13 × 8, column 400 × 300 × 20 × 12, k = 30, all steel Fy = 345, Fu = 450.
 * Flange angles L 180 × 150 × 15, L = 250 across; 2 rows × 2 M24 10.9 (N) to the beam flange, s = 75, g = 110, g_b = 60,
 * setback 12; 2 M24 to the column at g_v = 65, g_c = 140. Web angles 2L 90 × 90 × 10, L = 230, 3 rows at 75, g1 = 50, g2 = 55.
 * M = 48 kN·m, V = 120 kN.
 *
 * Bolt M24 10.9: A_b = π·24²/4 = 452.389; F_nv = 0.45·1000 = 450; F_nt = 0.75·1000 = 750; hole 27; deducted 27 + 2 = 29.
 * Flange force: P_f = 48e6/400 = 120 000 (tension and compression side, N = 0).
 *
 * 1 beamFlexure (F13.1): A_fg = 200·13 = 2600; A_fn = 2600 − 2·29·13 = 1846; F_u·A_fn = 830 700 < Y_t·F_y·A_fg = 1.0·345·2600 = 897 000
 *   (F_y/F_u = 0.767 ≤ 0.8). I = 200·400³/12 − 192·374³/12 = 229 648 683; S = 2I/400 = 1 148 243;
 *   M_n = 450·1846/2600·1 148 243 = 366 863 800 ≤ F_y·Z; φM_n = 0.9·M_n = 330 177 400. LRFD ratio 48e6/330.18e6 = 0.1454.
 * 1b beam tension flange under the whole flange force (J4.1): yield 345·2600 = 897 000, φ = 0.9: 807 300, /1.67: 537 126;
 *   rupture at the two holes of a row: A_fn = (200 − 2·29)·13 = 1846; 450·1846 = 830 700, φ = 0.75: 623 025, /2: 415 350.
 * 2 flangeBolts (J3.6, J3.10): r_nv = 450·452.389 = 203 575.
 *   angle t = 15: end edge 180 − 60 − 75 = 45, l_c = 45 − 13.5 = 31.5: 1.2·31.5·15·450 = 255 150; inner l_c = 75 − 27 = 48: min(388 800; 2.4·24·15·450 = 388 800)
 *   beam flange t = 13: end edge 60 − 12 = 48, l_c = 34.5: 1.2·34.5·13·450 = 242 190; inner 336 960. Shear governs every bolt.
 *   R_n = 2·(203 575 + 203 575) = 814 301; φR_n = 610 726; R_n/Ω = 407 150.
 * 3 legYield (J4.1): 345·250·15 = 1 293 750; φ = 0.9: 1 164 375; /1.67: 774 701.
 * 4 legRupture (J4.1): A_n = (250 − 58)·15 = 2880 ≤ 0.85·3750 = 3187.5; R_n = 450·2880 = 1 296 000; φ = 0.75: 972 000.
 * 5 legBlock (J4.3): l_v = 45 + 75 = 120; A_gv = 2·120·15 = 3600; A_nv = 2·(120 − 1.5·29)·15 = 2295;
 *   A_nt between the lines = (110 − 29)·15 = 1215 (outside: 2·(70 − 14.5)·15 = 1665, larger);
 *   R_n = min(0.6·450·2295 = 619 650; 0.6·345·3600 = 745 200) + 450·1215 = 1 166 400; φ: 874 800.
 * 6 flangeBlock: l_v = 48 + 75 = 123; A_gv = 2·123·13 = 3198; A_nv = 2·(123 − 43.5)·13 = 2067; A_nt = 2·(45 − 14.5)·13 = 793;
 *   R_n = min(558 090; 661 986) + 450·793 = 914 940; φ: 686 205.
 * 7 legCompression (J4.4): KL/r = 0.65·60·√12/15 = 9.01 ≤ 25: P_n = F_y·A_g = 1 293 750; φ: 1 164 375.
 * 8 columnBolts (J3.6): T = 120 000/2 = 60 000; r_nt = 750·452.389 = 339 292; φ: 254 469; /Ω = 169 646.
 * 9 anglePrying (Manual Part 9): b = 65 − 15/2 = 57.5; b' = 57.5 − 12 = 45.5; a = 150 − 65 = 85; a' = min(85; 1.25·57.5 = 71.875) + 12 = 83.875;
 *   ρ = 45.5/83.875 = 0.54247. Tributary length of one bolt, 45 degrees to each side but not past the side edge of the angle
 *   nor past the middle between the two bolts: p = min(57.5; (250 − 140)/2 = 55) + min(57.5; 140/2 = 70) = 55 + 57.5 = 112.5;
 *   δ = 1 − 27/112.5 = 0.76;
 *   LRFD: t_c = √(4·254 469·45.5/(0.9·112.5·450)) = √1016.48 = 31.882; α' = [1016.48/225 − 1]/[0.76·1.54247] = 3.001 > 1;
 *   T_avail = B·(t/t_c)²·(1 + δ) = 254 469·(225/1016.48)·1.76 = 99 136. Ratio 60 000/99 136 = 0.6052.
 *   ASD: t_c² = 4·1.67·169 646·45.5/(112.5·450) = 1018.51; T_avail = 169 646·225/1018.51·1.76 = 65 959. Ratio 0.9097.
 * 10 upYield (J4.2): 0.6·345·250·15 = 776 250 (φ = 1). upRupture: 0.6·450·2880 = 777 600; φ: 583 200.
 * 11 columnPrying: b = (140 − 12)/2 = 64; b' = 52; a = min((300 − 140)/2; (250 − 140)/2) = 55; a' = 55 + 12 = 67; ρ = 0.77612; p = 2·64 = 128;
 *   δ = 1 − 27/128 = 0.78906; t_c = √(4·254 469·52/(0.9·128·450)) = √1021.02 = 31.953; α' = (1021.02/400 − 1)/(0.78906·1.77612) = 1.108 > 1;
 *   T_avail = 254 469·(400/1021.02)·1.78906 = 178 356. Ratio 0.3364.
 * 12 colYieldT (J10.2): 345·12·(5·30 + 0) = 621 000 (φ = 1). colYieldC: 345·12·(150 + 15) = 683 100.
 * 13 colCripple (J10.3): 0.8·12²·[1 + 3·(15/400)·(12/20)^1.5]·√(200 000·345·20/12) = 115.2·1.052285·10 723.8 = 1 299 975; φ: 974 981.
 * 14 panelZone (J10.6): V = 48e6/400 − 0 = 120 000; R_n = 0.6·345·400·12 = 993 600; φ = 0.9: 894 240.
 * 15 webBolts, double shear: 2·203 575 = 407 150; web t = 8: 1.2·48·8·450 = 2.4·24·8·450 = 207 360 governs every bolt
 *   (angles, two of 10: end l_c = 40 − 13.5 = 26.5: 143 100/0.5 = 286 200). R_n = 3·207 360 = 622 080; φ: 466 560.
 * 16 supportBolts, single shear, 2 × 3: end bolt 143 100 (angle tearout), inner 203 575 (shear): R_n = 2·(143 100 + 2·203 575) = 1 100 501; φ: 825 376.
 * 17 web angle legs, V/2 = 60 000 each: yield 0.6·345·230·10 = 476 100; rupture 0.6·450·(230 − 87)·10 = 386 100, φ: 289 575;
 *   block, beam leg: A_gv = 190·10 = 1900; A_nv = (190 − 2.5·29)·10 = 1175; A_nt = (40 − 14.5)·10 = 255: 317 250 + 114 750 = 432 000, φ: 324 000;
 *   block, column leg: A_nt = (35 − 14.5)·10 = 205: 317 250 + 92 250 = 409 500, φ: 307 125.
 * 18 webShear (G2.1): 0.6·345·400·8 = 662 400, φ = 0.9: 596 160. webNet: 0.6·450·(400 − 87)·8 = 676 080, φ: 507 060.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { flangeAngleMoment as calculator, layout, model3d } from '../modules/flange-angle.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const near = (a, b, name, tol = 5e-4) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${name}: ${a} against ${b}`)
const formOf = (change = {}, method = 'LRFD', load = {}) => { const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(change)) write(form, k, v); Object.assign(form.cases[0], load); return form }
const run = (change, method, load) => compute(calculator, formOf(change, method, load))
const by = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `check ${id} missing`); return k }
const stepOf = (k, label) => { const s = k.steps.find(x => x.label === label); assert.ok(s, `${k.id}: step ${label} missing`); return s.value }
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
  assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'anglePrying')
  const expected = {
    beamFlexure: [48e6, 330177400], flangeBolts: [120000, 610726], legYield: [120000, 1164375], legRupture: [120000, 972000], legBlock: [120000, 874800], flangeBlock: [120000, 686205], legCompression: [120000, 1164375],
    flangeYield: [120000, 807300], flangeRupture: [120000, 623025], columnBolts: [60000, 254469], anglePrying: [60000, 99136], upYield: [120000, 776250], upRupture: [120000, 583200], columnPrying: [60000, 178356],
    colYieldT: [120000, 621000], colYieldC: [120000, 683100], colCripple: [120000, 974981], panelZone: [120000, 894240],
    webBolts: [120000, 466560], supportBolts: [120000, 825376], webLegYield: [60000, 476100], webLegRupture: [60000, 289575], webLegBlock: [60000, 324000], supportLegYield: [60000, 476100], supportLegRupture: [60000, 289575], supportLegBlock: [60000, 307125],
    webShear: [120000, 596160], webNet: [120000, 507060],
  }
  assert.deepEqual(r.checks.map(k => k.id).sort(), Object.keys(expected).sort())
  for (const [id, [demand, capacity]] of Object.entries(expected)) { const k = by(r, id); near(k.demand, demand, `${id} demand`, 1e-9); near(k.capacity, capacity, `${id} capacity`, 2e-5); near(k.ratio, demand / capacity, `${id} ratio`, 2e-5); assert.equal(k.status, 'PASS') }
  near(r.governing.ratio, 0.6052, 'governing ratio', 1e-4)
  // intermediate values of the prying model
  const a = by(r, 'anglePrying'); near(stepOf(a, 'b'), 57.5, 'b'); near(stepOf(a, "b'"), 45.5, "b'"); near(stepOf(a, "a'"), 83.875, "a'"); near(stepOf(a, 'p'), 112.5, 'p', 1e-9); near(stepOf(a, 'ρ'), 0.54247, 'rho', 1e-5); near(stepOf(a, 'δ'), 0.76, 'delta', 1e-5); near(stepOf(a, 't_{c}'), 31.882, 'tc', 1e-4); near(stepOf(a, "α'"), 3.001, 'alpha', 1e-3)
  const c = by(r, 'columnPrying'); near(stepOf(c, 'b'), 64, 'b'); near(stepOf(c, 'a'), 55, 'a'); near(stepOf(c, 'p'), 128, 'p'); near(stepOf(c, 't_{c}'), 31.953, 'tc', 1e-4); near(stepOf(c, "α'"), 1.108, 'alpha', 1e-3)
  assert.match(a.clause, /Manual Part 9/); assert.equal(by(r, 'beamFlexure').clause, 'F13.1'); assert.equal(by(r, 'legBlock').clause, 'J4.3')
  // all detailing rules pass and are named once
  assert.ok(r.detail.length >= 18 && r.detail.every(d => d.status === 'PASS')); assert.equal(new Set(r.detail.map(d => d.id)).size, r.detail.length)
  // the largest ratio is a realistic utilisation
  assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
})

test('defaults, ASD: available strengths R_n/Ω', () => {
  const r = run({}, 'ASD')
  assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'anglePrying')
  // Ω = 2.00 for φ = 0.75, 1.67 for 0.90, 1.50 for 1.00
  const expected = { beamFlexure: 366863800 / 1.67, flangeBolts: 814301 / 2, legYield: 1293750 / 1.67, legRupture: 648000, legBlock: 583200, flangeBlock: 457470, legCompression: 1293750 / 1.67, flangeYield: 897000 / 1.67, flangeRupture: 415350, columnBolts: 169646, anglePrying: 65959, upYield: 517500, upRupture: 388800, columnPrying: 118669,
    colYieldT: 414000, colYieldC: 455400, colCripple: 649987, panelZone: 993600 / 1.67, webBolts: 311040, supportBolts: 550251, webLegYield: 317400, webLegRupture: 193050, webLegBlock: 216000, supportLegBlock: 204750, webShear: 662400 / 1.67, webNet: 338040 }
  for (const [id, capacity] of Object.entries(expected)) near(by(r, id).capacity, capacity, id, 3e-5)
  // prying, ASD: t_c² = 4·1.67·169 646·45.5/(112.5·450) = 1018.51; column: 4·1.67·169 646·52/(128·450) = 1023.07 and T = 169 646·400/1023.07·1.78906 = 118 669
  near(stepOf(by(r, 'anglePrying'), 't_{c}'), Math.sqrt(1018.51), 'tc ASD', 1e-4); near(stepOf(by(r, 'columnPrying'), 't_{c}'), Math.sqrt(1023.07), 'tc column ASD', 1e-4)
  near(r.governing.ratio, 0.9097, 'governing ratio', 1e-4); assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
})

test('axial force goes half to each flange, on the side it loads', () => {
  // N = +100 kN: tension side 120 + 50 = 170 kN, compression side 120 kN. N = −100 kN: the reverse.
  const t = run({}, 'LRFD', { N: 100 }); near(by(t, 'legYield').demand, 170000, 'Ft'); near(by(t, 'legCompression').demand, 120000, 'Fc'); near(by(t, 'anglePrying').demand, 85000, 'T'); near(by(t, 'flangeBolts').demand, 170000, 'bolts'); near(by(t, 'colYieldT').demand, 170000, 'column T'); near(by(t, 'colCripple').demand, 120000, 'column C')
  near(by(t, 'anglePrying').ratio, 85000 / 99136, 'prying ratio', 1e-4)
  const c = run({}, 'LRFD', { N: -100 }); near(by(c, 'legYield').demand, 120000, 'Ft'); near(by(c, 'legCompression').demand, 170000, 'Fc'); near(by(c, 'columnBolts').demand, 60000, 'T'); near(by(c, 'flangeBolts').demand, 170000, 'bolts'); near(by(c, 'colYieldC').demand, 170000, 'column C')
  // The sign of M does not matter: the two angles are alike.
  const m = run({}, 'LRFD', { M: -48 }); near(by(m, 'anglePrying').ratio, 0.6052, 'reversed moment', 1e-4)
  // Shear only: no flange force, the web angles work alone.
  const v = run({}, 'LRFD', { M: 0 }); assert.equal(by(v, 'anglePrying').ratio, 0); assert.equal(by(v, 'legYield').ratio, 0); near(by(v, 'webBolts').ratio, 120000 / 466560, 'web bolts')
})

test('prying branches: thick angles', () => {
  // t = 25: b = 65 − 12.5 = 52.5; b' = 40.5; a' = min(85; 65.625) + 12 = 77.625; ρ = 0.52174; p = min(52.5; 55) + min(52.5; 70) = 105; δ = 1 − 27/105 = 0.74286;
  // t_c² = 4·254 469·40.5/(0.9·105·450) = 969.41; α' = (969.41/625 − 1)/(0.74286·1.52174) = 0.4875, between 0 and 1:
  // T_avail = B·(t/t_c)²·(1 + δα') = 254 469·(625/969.41)·(1 + 0.74286·0.4875) = 223 475.
  const mid = by(run({ 'fa.t': 25 }), 'anglePrying'); near(stepOf(mid, "α'"), 0.4875, 'alpha', 1e-3); near(mid.capacity, 223475, 'T avail', 2e-4)
  // t = 32: b = 49, b' = 65 − 16 − 12 = 37; p = 2·49 = 98; t_c² = 4·254 469·37/(0.9·98·450) = 948.9 < 32² = 1024: α' < 0, no prying, T_avail = B = 254 469.
  const thick = by(run({ 'fa.t': 32 }), 'anglePrying'); assert.ok(stepOf(thick, "α'") < 0); near(thick.capacity, 254469, 'T avail', 2e-5)
  // A thinner angle is weaker in bending: t = 12 gives T_avail = φ·p·F_u·t²·(1 + δ)/(4b') with b = 59, b' = 47, p = 55 + 59 = 114, δ = 1 − 27/114 = 0.76316: 0.9·114·450·144·1.76316/188 = 62 353.
  near(by(run({ 'fa.t': 12 }), 'anglePrying').capacity, 62353, 't = 12', 2e-4)
  // Column flange of 30 mm: t_c = 31.953 > 30, α' = (1021.02/900 − 1)/1.40147 = 0.096: T = 254 469·(900/1021.02)·(1 + 0.78906·0.096) = about 241 290
  const col = by(run({ 'column.tf': 30, 'column.k': 40 }), 'columnPrying'); const al = (1021.02 / 900 - 1) / (0.78906 * 1.77612); near(stepOf(col, "α'"), al, 'alpha column', 1e-3); near(col.capacity, 254469 * 900 / 1021.02 * (1 + 0.78906 * al), 'column T', 2e-4)
})

test('tributary length of the angle is cut by the side edge and by half of the gage', () => {
  // g_c = 190: side edge (250 − 190)/2 = 30 (the Table J3.4M minimum of M24, every detailing rule passes), b = 57.5:
  // p = min(57.5; 30) + min(57.5; 95) = 87.5; δ = 1 − 27/87.5 = 0.69143;
  // LRFD: t_c² = 4·254 469·45.5/(0.9·87.5·450) = 1306.90; T_avail = 254 469·225/1306.90·1.69143 = 74 102; ratio 60 000/74 102 = 0.8097.
  // ASD: t_c² = 4·1.67·169 646·45.5/(87.5·450) = 1309.52; T_avail = 169 646·225/1309.52·1.69143 = 49 302; ratio 1.2170: FAIL.
  const l = run({ 'fa.gc': 190 }); const pl = by(l, 'anglePrying'); near(stepOf(pl, 'p'), 87.5, 'p', 1e-9); near(pl.capacity, 74102, 'LRFD', 3e-5); near(pl.ratio, 0.8097, 'ratio', 1e-4); assert.equal(l.verdict, 'PASS'); assert.ok(l.detail.every(d => d.status === 'PASS'))
  const a = run({ 'fa.gc': 190 }, 'ASD'); const pa = by(a, 'anglePrying'); near(pa.capacity, 49302, 'ASD', 3e-5); near(pa.ratio, 1.2170, 'ratio ASD', 1e-4); assert.equal(pa.status, 'FAIL'); assert.equal(a.verdict, 'FAIL')
  // g_c = 180: p = 35 + 57.5 = 92.5; δ = 0.70811; LRFD t_c² = 1236.26: 254 469·225/1236.26·1.70811 = 79 109; ASD 52 634.
  near(by(run({ 'fa.gc': 180 }), 'anglePrying').capacity, 79109, 'gc 180', 3e-5); near(by(run({ 'fa.gc': 180 }, 'ASD'), 'anglePrying').capacity, 52634, 'gc 180 ASD', 3e-5)
  // Bolts close together: half of the gage governs. g_c = 80, L = 250: p = min(57.5; 85) + min(57.5; 40) = 97.5.
  near(stepOf(by(run({ 'fa.gc': 80 }), 'anglePrying'), 'p'), 97.5, 'p narrow gage', 1e-9)
  // p never exceeds L/2, the share of one bolt.
  for (const gc of [80, 110, 140, 170, 190]) for (const gv of [45, 65, 90]) { const r = run({ 'fa.gc': gc, 'fa.gv': gv }); assert.ok(stepOf(by(r, 'anglePrying'), 'p') <= 125 + 1e-9, `${gc} ${gv}`) }
  assert.ok(l.notes.some(n => /min\(b; \(L − g_\{c\}\)\/2\) \+ min\(b; g_\{c\}\/2\)/.test(n[1])), 'the tributary length is explained in a note')
})

test('beam tension flange under the whole flange force, axial tension included', () => {
  // Beam flange 150 × 13 with gage 80, stocky angles and column so that nothing else governs; M = 48 kN·m, V = 120 kN.
  // LRFD N = +580 kN: P_f = 48e6/400 + 580 000/2 = 410 000. A_fn = (150 − 2·29)·13 = 1196; F_u·A_fn = 538 200; φ = 0.75: 403 650;
  //   ratio 410 000/403 650 = 1.0157: FAIL. Yield: 345·150·13 = 672 750, φ = 0.9: 605 475, ratio 0.6772.
  // ASD N = +390 kN: P_f = 120 000 + 195 000 = 315 000; 538 200/2 = 269 100; ratio 1.1706: FAIL.
  const change = { 'beam.bf': 150, 'fa.gauge': 80, 'fa.t': 32, 'fa.gv': 62, 'fa.lv': 160, 'column.tf': 36, 'column.k': 46, 'column.tw': 16 }
  const l = run(change, 'LRFD', { N: 580 }); assert.equal(l.status, 'COMPUTED'); const rl = by(l, 'flangeRupture'); near(rl.demand, 410000, 'P_f'); near(rl.capacity, 403650, 'rupture'); near(rl.ratio, 1.0157, 'ratio', 1e-4); assert.equal(rl.status, 'FAIL'); assert.equal(l.verdict, 'FAIL'); assert.equal(l.governing.id, 'flangeRupture')
  near(by(l, 'flangeYield').capacity, 605475, 'yield'); near(stepOf(rl, 'A_{fn}'), 1196, 'A_fn', 1e-9); assert.equal(rl.clause, 'J4.1')
  const a = run(change, 'ASD', { N: 390 }); const ra = by(a, 'flangeRupture'); near(ra.demand, 315000, 'P_f ASD'); near(ra.capacity, 269100, 'rupture ASD'); near(ra.ratio, 1.1706, 'ratio ASD', 1e-4); assert.equal(a.verdict, 'FAIL')
  // F13.1 alone does not see N: it stays where it was with M only.
  near(by(l, 'beamFlexure').ratio, by(run(change), 'beamFlexure').ratio, 'F13.1 unchanged by N', 1e-12); assert.ok(by(l, 'beamFlexure').ratio < 0.25)
  // Compression N does not load the tension flange beyond M/d.
  near(by(run(change, 'LRFD', { N: -580 }), 'flangeRupture').demand, 120000, 'compression N')
  // The member check under M + N is named as not done.
  assert.ok(l.notes.some(n => /H1/.test(n[1]) && /NOT checked/.test(n[1])))
})

test('column flange near the column end: the spread toward the end is cut', () => {
  // Column ends 150 above the beam flange, g_v = 118, t = 25, M = 60 kN·m: bolt row 150 − 118 = 32 from the end.
  // b = 64, p = 64 + min(64; 32) = 96; δ = 1 − 27/96 = 0.71875; b' = 52; T = 60e6/400/2 = 75 000.
  // LRFD: t_c² = 4·254 469·52/(0.9·96·450) = 1361.36 > 20² (α' > 1): T_avail = 254 469·400/1361.36·1.71875 = 128 510; ratio 0.5836.
  // ASD: t_c² = 4·1.67·169 646·52/(96·450) = 1364.09; T_avail = 169 646·400/1364.09·1.71875 = 85 502; ratio 0.8772.
  const change = { 'column.end': 150, 'fa.gv': 118, 'fa.t': 25 }
  const l = run(change, 'LRFD', { M: 60 }); const cl = by(l, 'columnPrying'); near(stepOf(cl, 'p'), 96, 'p', 1e-9); near(cl.capacity, 128510, 'LRFD', 3e-5); near(cl.ratio, 0.5836, 'ratio', 1e-4)
  const a = by(run(change, 'ASD', { M: 60 }), 'columnPrying'); near(a.capacity, 85502, 'ASD', 3e-5); near(a.ratio, 0.8772, 'ratio ASD', 1e-4)
  // 32 mm to the column end is above the 30 mm of Table J3.4M: the rule is printed and passes.
  const rule = l.detail.find(d => d.id === 'edge-ce'); assert.ok(rule); near(rule.value, 32, 'edge'); assert.equal(rule.status, 'PASS')
  // g_v = 110: p = 64 + 40 = 104: t_c² = 1256.64; T_avail = 254 469·400/1256.64·(1 + 0.74038) = 140 971.
  near(by(run({ 'column.end': 150, 'fa.gv': 110 }), 'columnPrying').capacity, 140971, 'p = 104', 3e-5)
  // Bolt row 25 mm from the column end: below Table J3.4M, the detailing rule fails and so does the verdict.
  const close = run({ 'column.end': 150, 'fa.gv': 125 }); assert.equal(close.detail.find(d => d.id === 'edge-ce').status, 'FAIL'); assert.equal(close.verdict, 'FAIL'); near(stepOf(by(close, 'columnPrying'), 'p'), 64 + 25, 'p close', 1e-9)
  // Far from the end, or a continuous column: the full 2b = 128, and no rule for a continuous column.
  near(stepOf(by(run({ 'column.end': 200 }), 'columnPrying'), 'p'), 128, 'end 200', 1e-9); near(by(run({ 'column.end': 200 }), 'columnPrying').capacity, 178356, 'end 200 capacity', 2e-5)
  assert.ok(!run().detail.some(d => d.id === 'edge-ce'))
  // A shorter column end never raises the capacity.
  let last = Infinity; for (const end of [400, 200, 150, 120, 100]) { const k = by(run({ 'column.end': end, 'fa.lv': 100, 'fa.gv': 65 }), 'columnPrying'); assert.ok(k.capacity <= last + 1e-6, `end ${end}`); last = k.capacity }
})

test('one bolt row, slip-critical joints and bolt grades', () => {
  // One row, leg 110: end edge 110 − 60 = 50; R_n = 2·203 575 = 407 150 (shear), φ: 305 363. Block: l_v = 50, A_gv = 1500, A_nv = 2·(50 − 14.5)·15 = 1065, A_nt = 1215:
  // min(0.6·450·1065 = 287 550; 0.6·345·1500 = 310 500) + 546 750 = 834 300; φ: 625 725.
  const one = run({ 'fa.rows': 1, 'fa.lh': 110, 'fa.pitch': null }); assert.equal(one.status, 'COMPUTED'); near(by(one, 'flangeBolts').capacity, 305363, 'one row', 2e-5); near(by(one, 'legBlock').capacity, 625725, 'block one row', 2e-5)
  assert.ok(!one.detail.some(d => d.id === 'pitch'))
  // Slip-critical, class A, M24 10.9: T_b = 0.7·1000·353 = 247 kN; r_n = 0.30·1.13·247 000 = 83 733 per bolt and plane (φ = 1.00).
  const slip = run({ 'bolt.type': 'SLIP' }); near(by(slip, 'flangeSlip').capacity, 4 * 83733, 'flange slip', 2e-5); near(by(slip, 'webSlip').capacity, 3 * 2 * 83733, 'web slip', 2e-5); near(by(slip, 'supportSlip').capacity, 6 * 83733, 'support slip', 2e-5)
  // A307 has no pretension: the slip checks become reviews, never a silent pass.
  const soft = run({ 'bolt.type': 'SLIP', 'bolt.grade': 'A307' }); assert.equal(by(soft, 'flangeSlip').status, 'REVIEW')
  // A325M: F_nt = 620: B = 0.75·620·452.389 = 210 361.
  near(by(run({ 'bolt.grade': 'A325M' }), 'columnBolts').capacity, 210361, 'A325M', 2e-5)
})

test('column: end, beams on both sides, missing area', () => {
  // Beams on both sides, M2 = 30 kN·m, Vc = 40 kN: V_pz = (48 + 30)e6/400 − 40 000 = 155 000.
  // Web compression buckling (J10.5): h = 400 − 60 = 340; R_n = 24·12³·√(200 000·345)/340 = 1 013 211; φ = 0.9: 911 890.
  const both = run({ 'column.both': true }, 'LRFD', { M2: 30, Vc: 40 }); near(by(both, 'panelZone').demand, 155000, 'Vpz'); near(by(both, 'colBuckle').capacity, 911890, 'buckling', 1e-4)
  // Without the tick the other beam is ignored and J10.5 is not checked.
  const single = run({}, 'LRFD', { M2: 30 }); near(by(single, 'panelZone').demand, 120000, 'Vpz one side'); assert.ok(!single.checks.some(k => k.id === 'colBuckle'))
  // Column axial force above 0.4·P_y: P = 3000 kN, P_y = 345·16 000 = 5 520 000, ratio 0.5435: R_n = 993 600·(1.4 − 0.5435) = 851 018; φ: 765 917.
  near(by(run({}, 'LRFD', { Pc: 3000 }), 'panelZone').capacity, 0.9 * 993600 * (1.4 - 3e6 / 5.52e6), 'panel zone with P', 1e-6)
  // Column ending 200 above the flange: tension bolts 200 − 65 = 135 from the end ≤ d: R_n = 345·12·(2.5·30 + 0) = 310 500; compression at 200 ≤ d: 345·12·(75 + 15) = 372 600.
  const end = run({ 'column.end': 200 }); near(by(end, 'colYieldT').capacity, 310500, 'end tension'); near(by(end, 'colYieldC').capacity, 372600, 'end compression')
  // No area: the panel zone is left for review.
  const open = run({ 'column.A': 0 }); assert.equal(by(open, 'panelZone').status, 'REVIEW'); assert.equal(open.verdict, 'REVIEW')
})

test('failures are reported', () => {
  // M = 120 kN·m: T = 150 000 against 99 136: the angle fails in bending.
  const r = run({}, 'LRFD', { M: 120 }); assert.equal(r.verdict, 'FAIL'); assert.equal(by(r, 'anglePrying').status, 'FAIL'); near(by(r, 'anglePrying').ratio, 150000 / 99136, 'ratio', 1e-4)
  // Edge distance below Table J3.4M (30 mm for M24): toe edge of the column leg 150 − 125 = 25.
  const edge = run({ 'fa.gv': 125 }); assert.equal(edge.detail.find(d => d.id === 'edge-cv').status, 'FAIL'); assert.equal(edge.verdict, 'FAIL')
  // Twice the load never lowers a utilisation.
  const one = run(); const two = run({}, 'LRFD', { M: 96, V: 240 }); for (const k of one.checks) assert.ok(by(two, k.id).ratio >= k.ratio - 1e-9, k.id)
})

test('geometry that cannot be built', () => {
  const bad = (change, key) => { const r = run(change); assert.equal(r.status, 'INPUT_REQUIRED', JSON.stringify(change)); assert.ok(r.missing.includes(key), `${JSON.stringify(change)}: ${r.missing}`) }
  bad({ 'column.k': 15 }, 'column.k'); bad({ 'column.d': 50 }, 'column.k')
  bad({ 'column.end': 100 }, 'column.end') // the column leg of the top angle is 150 long
  bad({ 'fa.L': 320 }, 'fa.L') // wider than the column flange
  bad({ 'fa.t': 150 }, 'fa.t')
  bad({ 'fa.gauge': 210 }, 'fa.gauge'); bad({ 'fa.gauge': 30 }, 'fa.gauge') // outside the flange; bolts in the web
  bad({ 'fa.gb': 20 }, 'fa.gb'); bad({ 'fa.gap': 55 }, 'fa.gb') // first row in the column leg; first row off the beam end
  bad({ 'fa.lh': 140 }, 'fa.lh'); bad({ 'fa.rows': 4 }, 'fa.lh') // last row at 135 or 285 from the heel
  bad({ 'fa.gv': 145 }, 'fa.gv'); bad({ 'fa.gv': 20 }, 'fa.gv')
  // A bolt next to the heel needs room for its nut on the face of the other leg: gage at least t + d (15 + 24 = 39 for the
  // flange angles, 10 + 24 = 34 for the web angles). Below that the joint cannot be built, however good the prying ratio.
  bad({ 'fa.gv': 30 }, 'fa.gv'); bad({ 'fa.gv': 38 }, 'fa.gv'); bad({ 'fa.gb': 38 }, 'fa.gb'); bad({ 'wa.g1': 33 }, 'wa.g1'); bad({ 'wa.g2': 33 }, 'wa.g2')
  assert.equal(run({ 'fa.gv': 28 }, 'LRFD', { M: 180 }).status, 'INPUT_REQUIRED')
  for (const ok of [{ 'fa.gv': 39 }, { 'fa.gb': 39, 'fa.gap': 5 }, { 'wa.g1': 34 }, { 'wa.g2': 34 }]) assert.equal(run(ok).status, 'COMPUTED', JSON.stringify(ok))
  bad({ 'fa.gc': 260 }, 'fa.gc'); bad({ 'fa.gc': 30 }, 'fa.gc')
  bad({ 'wa.L': 150 }, 'wa.L'); bad({ 'wa.L': 380 }, 'wa.L') // rows do not fit; longer than the web between the flanges
  bad({ 'wa.g1': 85 }, 'wa.g1'); bad({ 'wa.g2': 85 }, 'wa.g2'); bad({ 'wa.b2': 150 }, 'wa.b2')
  // Empty fields and all-zero loads ask for input; a hidden field may stay empty.
  assert.equal(run({ 'fa.t': null }).status, 'INPUT_REQUIRED'); assert.equal(run({ 'fa.rows': 2.5 }).status, 'INPUT_REQUIRED'); assert.equal(run({}, 'LRFD', { M: 0, V: 0 }).status, 'INPUT_REQUIRED')
  assert.equal(run({ 'fa.pitch': null }).status, 'INPUT_REQUIRED'); assert.equal(run({ 'bolt.surface': '' }).status, 'COMPUTED')
  assert.deepEqual(calculator.geometryErrors(toInput(calculator, defaults(calculator))), [])
  const g = layout(toInput(calculator, defaults(calculator))); assert.deepEqual([g.endA, g.endF, g.bAngle, g.aAngle, g.bColumn, g.aColumn, g.lev, g.pAngle, g.pColumn], [45, 48, 57.5, 85, 64, 55, 40, 112.5, 128])
})

test('every option, both methods, all editions: printed lines equal the values used', () => {
  english(calculator.title); english(calculator.scope); english(calculator.basis); assert.match(calculator.scope[1], /partially restrained/); assert.match(calculator.scope[1], /NOT computed/)
  for (const s of calculator.sections) { english(s.title); for (const f of s.fields) { english(f.label); for (const o of f.options ?? []) english(o[2]) } }
  for (const method of ['LRFD', 'ASD']) {
    const base = formOf({}, method); const r = inspect(base, method); assert.equal(r.verdict, 'PASS')
    assert.ok(r.notes.some(n => /B3\.6b/.test(n[1]) && /NOT computed/.test(n[1])), 'the PR note is printed')
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(calculator)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const form = structuredClone(base); write(form, f.key, !f.value); inspect(form, `${method} ${f.key}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`) }
    }
    for (const [k, , unit] of calculator.loads) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; inspect(form, `${method} ${k}=${v} ${unit}`) }
    for (const change of [{ 'fa.rows': 1, 'fa.lh': 110 }, { 'fa.t': 25 }, { 'fa.t': 32 }, { 'column.end': 200 }, { 'column.end': 150, 'fa.gv': 118, 'fa.t': 25 }, { 'fa.gc': 190 }, { 'fa.gc': 80 }, { 'column.A': 0 }, { 'column.both': true }, { 'bolt.type': 'SLIP', 'bolt.surface': 'B' }, { 'bolt.d': 20 }]) inspect(formOf(change, method), `${method} ${JSON.stringify(change)}`)
  }
})

test('the 2D figure is drawn to scale with the key dimensions', () => {
  const f = calculator.figure(toInput(calculator, defaults(calculator)), null, true); const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | ')
  for (const t of ['d = 400', 'g_{v} = 65', 'g_{b} = 60', '2L 180 × 150 × 15, L = 250', '180', '150']) assert.ok(texts.includes(t), `${t} in ${texts}`)
  // Leg on the beam: 180 mm long and 15 thick, to the same scale in both directions.
  const leg = f.shapes.filter(s => s[0] === 'rect').map(s => s[1]).filter(a => Math.abs(a.width / a.height / (180 / 15) - 1) < 0.02); assert.equal(leg.length, 2)
  const up = f.shapes.filter(s => s[0] === 'rect').map(s => s[1]).filter(a => Math.abs(a.height / a.width / (150 / 15) - 1) < 0.02); assert.equal(up.length, 2)
  near(leg[0].width / up[0].height, 180 / 150, 'proportions', 5e-3)
  // More bolt rows: more bolt lines.
  const lines = change => calculator.figure(toInput(calculator, formOf(change)), null, false).shapes.filter(s => s[0] === 'path' && s[1]['stroke-width'] === 3).length
  assert.equal(lines({ 'fa.rows': 3, 'fa.lh': 260 }) - lines({}), 2); assert.equal(lines({ 'wa.rows': 2 }) - lines({}), -1)
})

test('the 3D model draws in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(calculator, formOf(change)), vi)[0]
  for (const vi of [true, false]) {
    const model = modelOf({}, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length >= 4 && model.scene.legend.length >= 5)
    if (!vi) { english(model.title); model.scene.legend.forEach(english); assert.match(model.scene.legend.join(' ; '), /Partially restrained/) }
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(f.shapes.length > 50 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), JSON.stringify(view))
    }
  }
  const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  const faces = change => modelOf(change).scene.items.filter(i => i.fill).length
  // The legend lists the larger parts first.
  assert.match(modelOf().scene.legend[0], /^Beam 400 × 200 × 13 × 8/); assert.match(modelOf().scene.legend[2], /2L 180 × 150 × 15, L = 250/)
  // A bolt is three hexagonal prisms of eight faces: a third row in both flange angles adds 2 × 2 bolts.
  assert.equal(faces({ 'fa.rows': 3, 'fa.lh': 260 }) - faces({}), 4 * 24)
  // A web angle row adds one bolt through the web and two into the column.
  assert.equal(faces({ 'wa.rows': 2 }) - faces({}), -3 * 24)
  // Across the joint the widest part is the column flange; a deeper beam makes the model taller by as much (margin 0.5d each side).
  assert.equal(Math.round(extent(modelOf().scene, 1)), 300); assert.equal(Math.round(extent(modelOf({ 'beam.d': 600, 'wa.L': 300 }).scene, 2) - extent(modelOf({ 'beam.d': 500, 'wa.L': 300 }).scene, 2)), 200)
  // The angle legs reach the entered lengths: from the toe of the seat angle to the toe of the top angle the plates span d + 2·l_v.
  const span = change => { const z = modelOf(change).scene.items.filter(i => i.fill === '#8fb0cf').flatMap(i => i.points.map(p => p[2])); return Math.round(Math.max(...z) - Math.min(...z)) }
  assert.equal(span({}), 400 + 2 * 150); assert.equal(span({ 'fa.lv': 200, 'fa.gv': 80 }), 400 + 2 * 200)
  const reach = change => Math.round(Math.max(...modelOf(change).scene.items.filter(i => i.fill === '#8fb0cf').flatMap(i => i.points.map(p => p[0]))))
  assert.equal(reach({}), 180); assert.equal(reach({ 'fa.lh': 240 }), 240)
  // Hidden or empty fields never give NaN.
  for (const change of [{ 'fa.rows': 1, 'fa.pitch': null }, { 'bolt.surface': null }, { 'column.end': null, 'column.A': null }, { 'fa.pitch': null, 'wa.pitch': null, 'fa.gap': null, 'beam.tw': null, 'fa.rows': null, 'wa.rows': null }]) for (const vi of [true, false]) {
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
      assert.match(block('References'), /360-10.*Steel Construction Manual/); assert.doesNotMatch(block('References'), /341-16|318-19|358-16/)
      assert.match(block('Basis'), /Partially restrained/); assert.match(block('Notation'), method === 'LRFD' ? /φ/ : /Ω/)
      // every group of checks has a heading known to the report
      for (const h of ['Flange connection', 'Angles', 'Bolts', 'Column', 'Web connection', 'Beam']) assert.ok(report.blocks.some(b => b.heading === h), h)
    }
  }
})
