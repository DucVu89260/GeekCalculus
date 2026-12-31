/**
 * Embedded plate with welded headed studs: hand calculations of the default case (LRFD and ASD) and of the branches.
 * Forces in N, lengths in mm, stresses in MPa, as inside the calculator.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { STUD_DIAMETERS, STUD_HEADS, embeddedPlate, model3d, studTension } from '../modules/embedded-plate.mjs'
import { draw } from '../modules/models3d.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const near = (a, b, tol = 2e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1e-9, Math.abs(b)), `${a} is not ${b}`)
const formOf = (change = {}, method = 'LRFD') => { const form = defaults(embeddedPlate); form.method = method; for (const [k, v] of Object.entries(change)) { if (k === 'cases') form.cases = [{ name: '1', N: 0, V: 0, M: 0, ...v }]; else write(form, k, v) } return form }
const run = (change, method) => compute(embeddedPlate, formOf(change, method))
const check = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `no check ${id}: ${r.checks.map(c => c.id)}`); return k }
const stepOf = (k, label) => { const s = k.steps.find(q => (Array.isArray(q.label) ? q.label[1] : q.label) === label); assert.ok(s, `no step ${label} in ${k.id}`); return s }
/** Every printed line evaluates to the value used, every text has an English form, the figure is clean. */
function inspect(form, name) {
  const r = compute(embeddedPlate, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0 && Number.isFinite(k.ratio), `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english)
  const f = embeddedPlate.figure(toInput(embeddedPlate, form), r, false)
  assert.ok(f.shapes.length > 10 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); f.shapes.forEach(s => english(s[2]))
  return r
}

/*
 * DEFAULT CASE. Studs 2 × 2, d_a = 19, l_s = 150, d_h = 32, t_h = 10, f_uta = 450, f_ya = 350; s_x = 200, s_y = 150.
 * Plate 300 × 250 × 20, F_y = 250. Attachment: plate 240 × 12 along x, fillets 8 on both sides, F_EXX = 482, F_u = 400, e = 75.
 * Concrete f'_c = 30, cracked, c_x1 = c_x2 = 400, c_y1 = c_y2 = 500, h_a = 500. N = 20 kN, V = 36 kN, M = 2 kN·m.
 *
 * h_ef = 150 − 10 + 20 = 160 mm
 * M_t  = M + V(e + t_p) = 2.0e6 + 36000·95 = 5.42e6 N·mm  (moment at the back of the plate)
 * Without contact the rows would carry N/n ± M_t·x/Σx² = 5000 ± 5.42e6·100/40000 = 18550 and −8550 N: the plate bears on the concrete.
 * Bearing area that the plate can deliver (F11.1 per unit width against the design bearing stress):
 *   m_p = 250·20²/4 = 25000 N·mm/mm, φm_p = 22500; f_p,max = 0.65·0.85·30 = 16.575 MPa
 *   c = √(2·22500/16.575) = 52.105 mm   (check: 16.575·52.105²/2 = 22500)
 *   L_e = 240 + 2·min(52.105; 150 − 120 = 30) = 300 mm; B_e = min(250; 12 + 2·52.105) = 116.21 mm
 * q_max = 16.575·116.21 = 1926.18 N/mm
 * Bearing length Y = 9.5848 mm (solved; verified below by substitution):
 *   g_1 = 150 − 9.5848 + 100 = 240.415, g_2 = 150 − 9.5848 − 100 = 40.415
 *   Σg·d = 2·[240.415·(240.415 + 4.7924) + 40.415·(40.415 + 4.7924)] = 2·(58951.6 + 1827.1) = 121557 mm²
 *   κ = [5.42e6 + 20000·(150 − 4.7924)]/121557 = 8324152/121557 = 68.479 N/mm
 *   r_t,max = 68.479·240.415 = 16463 N; second row 68.479·40.415 = 2768 N; T = 2·(16463 + 2768) = 38462 N
 *   C = T − N = 18462 N = q_max·Y = 1926.18·9.5848 = 18462 N  (equilibrium of forces)
 */
test('default case, LRFD: stud forces by hand', () => {
  const r = run(); assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.geometry.kind, 'HIGH')
  near(r.geometry.Y, 9.5848, 1e-4); assert.equal(r.geometry.hef, 160); near(r.geometry.c, 52.105, 1e-5); near(r.geometry.Be, 116.21, 1e-5); near(r.geometry.hc, 150, 1e-12)
  const t = check(r, 'studTension'); near(stepOf(t, 'M_{t}').value, 5.42e6, 1e-9); near(stepOf(t, 'Σg·d').value, 121557, 1e-4); near(stepOf(t, 'κ').value, 68.479, 1e-4)
  near(stepOf(t, 'm_{p}').value, 25000, 1e-12); near(stepOf(t, 'φm_{p}').value, 22500, 1e-12); near(stepOf(t, 'f_{p,max}').value, 16.575, 1e-12); near(stepOf(t, 'c').value, 52.105, 1e-5); near(stepOf(t, 'L_{e}').value, 300, 1e-12); near(stepOf(t, 'B_{e}').value, 116.21, 1e-5)
  near(stepOf(t, 'r_{t,max}').value, 16463, 1e-4); near(stepOf(t, 'T').value, 38462, 1e-4); near(stepOf(t, 'C').value, 1926.18 * 9.5848, 1e-4); near(stepOf(t, 'f_{p}').value, 0.65 * 0.85 * 30, 1e-6)
  // Moment equilibrium about the plate centre: stud tensions at ∓100 and the bearing resultant at 150 − Y/2.
  near(2 * 16463.44 * 100 - 2 * 2767.60 * 100 + 18462.07 * (150 - 9.5848 / 2), 5.42e6, 1e-4)
  // The equilibrium measure is the least of (ΣT − N)/(q_max·Y); it is small here and governs nothing. It is the condition of this
  // module (DG1 Eq. 4-59 is the same idea written for one rod row), so the check cites the DG1 section and not that equation.
  const eq = check(r, 'equilibrium'); assert.ok(eq.ratio > 0 && eq.ratio < 0.1); near(stepOf(eq, 'q_{max}').value, 1926.18, 1e-5)
  assert.equal(eq.clause, 'DG1 4.3.7'); for (const s of eq.steps) assert.ok(!/4-59/.test(String(s.clause)), 'Eq. 4-59 is not the printed expression')
  assert.match(stepOf(eq, 'Ratio').formula[1], /condition of this module/)
})

/*
 * Stud steel in tension (ACI 318-19 17.6.1): A_se = π·19²/4 = 283.53 mm², f_uta = min(450; 1.9·350 = 665; 860) = 450
 *   N_sa = 283.53·450 = 127588 N, φN_sa = 0.75·127588 = 95691 N; ratio = 16463/95691 = 0.1720
 * Concrete breakout (17.6.2): both rows are pulled. Projected lengths: x: min(400; 240) + 200 + min(400; 240) = 680; y: 240 + 150 + 240 = 630
 *   A_Nc = 680·630 = 428400 ≤ 4·9·160² = 921600; A_Nco = 9·160² = 230400; N_b = 10·√30·160^1.5 = 110851 N
 *   resultant of the tension at 2·(16463·(−100) + 2768·100)/38462 = −71.22 from the centroid: e'_N = 71.22, ψ_ec = 1/(1 + 71.22/240) = 0.7712
 *   ψ_ed = 1 (c_min = 400 ≥ 240), ψ_c = 1 (cracked). N_cbg = 428400/230400·0.7712·110851 = 158948 N, φ = 0.70: 111264 N
 *   ratio = 38462/111264 = 0.3457
 * Pullout (17.6.3): A_brg = π(32² − 19²)/4 = 520.72 mm², N_pn = 8·520.72·30 = 124973 N, φ = 0.70: 87481 N; ratio = 16463/87481 = 0.1882
 * Side-face blowout (17.6.4): h_ef = 160 ≤ 2.5·400: not applicable.
 */
test('default case, LRFD: studs in tension', () => {
  const r = run()
  const s = check(r, 'studTension'); near(s.demand, 16463, 1e-4); near(s.capacity, 95691, 1e-4); near(s.ratio, 0.1720); assert.equal(s.clause, 'ACI 318-19 17.6.1'); near(stepOf(s, 'f_{uta}').value, 450, 1e-12)
  const b = check(r, 'breakout'); near(stepOf(b, 'A_{Nc}').value, 428400, 1e-9); near(stepOf(b, 'N_{b}').value, 110851, 1e-4); near(stepOf(b, "e'_{N}").value, 71.22, 1e-3); near(stepOf(b, 'ψ_{ec,N}').value, 0.7712, 1e-3)
  near(b.demand, 38462, 1e-4); near(b.capacity, 111264, 1e-3); near(b.ratio, 0.3457)
  const p = check(r, 'pullout'); near(stepOf(p, 'A_{brg}').value, 520.72, 1e-4); near(p.capacity, 87481, 1e-4); near(p.ratio, 0.1882)
  assert.ok(!r.checks.some(k => k.id.startsWith('blowout')))
})

/*
 * Stud steel in shear (17.7.1.2a, welded headed studs): V_sa = A_se·f_uta = 127588 N, φ = 0.65: 82932 N; per stud 36000/4 = 9000; ratio 0.1085
 * Shear breakout towards +x (17.7.2), studs welded to a common plate: the far row carries all of V, c_a1 = 400 + 200 = 600.
 *   Side edges 500 and thickness 500 are both below 1.5·600: c'_a1 = max(500/1.5; 500/1.5; 150/3) = 333.33
 *   A_Vc = (500 + 150 + 500)·min(1.5·333.33; 500) = 1150·500 = 575000 ≤ 2·4.5·333.33² = 1000000; A_Vco = 500000
 *   V_b = min(0.6·(152/19)^0.2·√19; 3.7)·√30·333.33^1.5 = 3.7·5.4772·6085.8 = 123333 N   (0.6·1.5157·4.3589 = 3.964 > 3.7)
 *   ψ_ed = 1 (500 ≥ 1.5·333.33), ψ_c = 1, ψ_h = max(1; √(1.5·333.33/500)) = 1
 *   V_cbg = 575000/500000·123333 = 141833 N, φ = 0.70: 99283 N; ratio = 36000/99283 = 0.3626
 * Shear parallel to the side edge: c_a1 = 500, x edges 400 and h_a = 500 below 750: c'_a1 = max(400/1.5; 500/1.5; 200/3) = 333.33
 *   A_Vc = min(2·500000; (400 + 200 + 400)·500) = 500000; V_cbg = 2·1·123333 = 246667 N, φ: 172667 N; row share 36000/2 = 18000; ratio 0.1042
 * Pryout (17.7.3): N_cpg = 428400/230400·110851 = 206114 N (no eccentricity), k_cp = 2 (h_ef ≥ 65): 412228 N, φ: 288560 N; ratio 0.1248
 * Interaction (17.8.3): (0.3457 + 0.3626)/1.2 = 0.5902
 */
test('default case, LRFD: studs in shear and the interaction', () => {
  const r = run()
  const s = check(r, 'studShear'); near(s.demand, 9000, 1e-9); near(s.capacity, 82932, 1e-4); near(s.ratio, 0.1085); assert.equal(stepOf(s, 'V_{sa}').clause, 'ACI 318-19 Eq. 17.7.1.2a')
  const b = check(r, 'shearBreakout'); near(stepOf(b, 'c_{a1}').value, 600, 1e-9); near(stepOf(b, "c'_{a1}").value, 333.333, 1e-5); near(stepOf(b, 'A_{Vc}').value, 575000, 1e-6); near(stepOf(b, 'V_{b}').value, 123333, 1e-4)
  near(b.demand, 36000, 1e-9); near(b.capacity, 99283, 1e-4); near(b.ratio, 0.3626)
  const side = check(r, 'shearBreakoutSide'); near(side.demand, 18000, 1e-9); near(side.capacity, 172667, 1e-4); near(side.ratio, 0.1042)
  const p = check(r, 'pryout'); near(stepOf(p, 'N_{cpg}').value, 206114, 1e-4); near(p.capacity, 288560, 1e-4); near(p.ratio, 0.1248)
  const i = check(r, 'anchorInteraction'); near(i.ratio, 0.5902); assert.equal(r.governing.id, 'anchorInteraction')
  // No row next to the edge is checked on its own: the studs are welded to one plate.
  assert.ok(!r.checks.some(k => k.id === 'shearBreakoutBack')); assert.ok(r.notes.some(n => /R17\.7\.2\.1/.test(n[1])))
})

/*
 * Plate between a pulled stud and the attachment (F11.1, width after DG1 4.3.2 step 4): the worst stud is at (−100; ±75);
 *   the fin covers |y| ≤ 6 and |x| ≤ 120, so the plate bends about the side face y = ±6: m = 75 − 6 = 69 mm.
 *   45° spread along the face, from x = −100: towards −x it stops at the end of the face, a_1 = min(s_x/2 = 100; plate edge 50; face end 20) = 20;
 *   towards +x a_2 = min(100; 250; 220) = 100. b_e = min(69; 20) + min(69; 100) = 89 mm
 *   M = 16463·69 = 1135977 N·mm; M_p = 250·89·20²/4 = 2.225e6, φ = 0.9: 2.0025e6; ratio = 0.5673
 * Plate at the bearing side: satisfied by the bearing area itself (c above); there is no separate check.
 * Weld, elastic method, moment at the plate face M_w = 2.0e6 + 36000·75 = 4.7e6 N·mm; two lines of 240 at y = ±6:
 *   L_w = 480, I_y = 2·240³/12 = 2304000 mm³; f_x = 36000/480 = 75; f_z = 20000/480 + 4.7e6·120/2304000 = 41.67 + 244.79 = 286.46
 *   f_r = √(75² + 286.46²) = 296.11 N/mm; r_n = 0.60·482·0.7071·8 = 1635.96, φ = 0.75: 1226.97; ratio = 0.2413
 * Attachment at the weld (J4.2): two fillets load the 12 mm plate: 2·296.11 = 592.23 ≤ 0.75·0.6·400·12 = 2160; ratio 0.2742
 */
test('default case, LRFD: plate and weld', () => {
  const r = run()
  const t = check(r, 'plateTension'); near(stepOf(t, 'm').value, 69, 1e-9); near(stepOf(t, 'a_{1}').value, 20, 1e-9); near(stepOf(t, 'a_{2}').value, 100, 1e-9); near(stepOf(t, 'b_{e}').value, 89, 1e-9); near(t.demand, 1135977, 1e-4); near(t.capacity, 2.0025e6, 1e-9); near(t.ratio, 0.5673)
  assert.ok(!r.checks.some(k => k.id === 'plateBearing')); assert.ok(r.notes.some(n => /Effective bearing area/.test(n[1]) && /without a separate check/.test(n[1])))
  const w = check(r, 'weld'); near(stepOf(w, 'M_{w}').value, 4.7e6, 1e-9); near(stepOf(w, 'I_{y}').value, 2304000, 1e-6); near(stepOf(w, 'f_{x}').value, 75, 1e-9); near(stepOf(w, 'f_{z}').value, 286.458, 1e-5)
  near(w.demand, 296.11, 1e-4); near(w.capacity, 1226.97, 1e-4); near(w.ratio, 0.2413)
  const m = check(r, 'weldBase'); near(m.demand, 592.23, 1e-4); near(m.capacity, 2160, 1e-9); near(m.ratio, 0.2742)
  // Detailing: fillet 8 ≥ 5 (Table J2.4, thinner part 12), 240 ≥ 4·8, spacing 150 ≥ 4·19 = 76, d = 19 ≤ 2.5·20 = 50, 20 + 150 ≤ 500, f_uta 450 ≤ 860 and ≤ 1.9·350 = 665.
  assert.deepEqual(r.detail.map(d => [d.id, d.value, d.limit, d.status]), [['weld-min', 8, 5, 'PASS'], ['weld-length', 240, 32, 'PASS'], ['spacing', 150, 76, 'PASS'], ['studWeld', 19, 50, 'PASS'], ['embed', 170, 500, 'PASS'], ['futa', 450, 860, 'PASS'], ['futaFya', 450, 665, 'PASS']])
  const largest = Math.max(...r.checks.map(k => k.ratio)); assert.ok(largest > 0.4 && largest < 0.95, String(largest))
})

/*
 * DEFAULT CASE, ASD. ACI 318 has no ASD: the forces are multiplied by 1.5 for the concrete side, N_u = 30000 N, M_u = 1.5·5.42e6 = 8.13e6.
 * Bearing area at the level of the method: m_p/Ω = 25000/1.67 = 14970, f_p,max/k = 16.575/1.5 = 11.05, c = √(2·14970/11.05) = 52.053
 *   B_e = 12 + 2·52.053 = 116.106, L_e = 300; q_max = 16.575·116.106 = 1924.46 N/mm (strength level)
 * Y = 14.2080 mm: g_1 = 235.792, g_2 = 35.792; Σg·d = 2·[235.792·242.896 + 35.792·42.896] = 117617
 *   κ = [8.13e6 + 30000·(150 − 7.1040)]/117617 = 12416880/117617 = 105.571; r_u = 105.571·235.792 = 24893 N; T_u = 105.571·2·271.584 = 57343 N
 *   C = 27343 = 1924.46·14.2080
 * Steel 24893/95691 = 0.2601. Breakout: e'_N = 2·100·(24893 − 3779)/57343 = 73.64, ψ_ec = 0.7652, φN_cbg = 0.7·1.85938·0.7652·110851 = 110403; 0.5194
 * Pullout 24893/87481 = 0.2846. Shear: 54000/4 = 13500 on 82932: 0.1628; breakout 54000/99283 = 0.5439; side 27000/172667 = 0.1564; pryout 0.1871
 * Interaction (0.5194 + 0.5439)/1.2 = 0.8861.
 * Steel side with the ASD forces themselves: stud 24893/1.5 = 16595 N; plate M = 16595·69 = 1145067 on 2.225e6/1.67 = 1332335: 0.8594
 *   weld 296.11 on 1635.96/2.00 = 817.98: 0.3620; attachment 592.23 on 2880/2.00 = 1440: 0.4113
 */
test('default case, ASD', () => {
  const r = run({}, 'ASD'); assert.equal(r.verdict, 'PASS'); near(r.geometry.Y, 14.2080, 1e-4); near(r.geometry.c, 52.053, 1e-5); near(r.geometry.Be, 116.106, 1e-5)
  const s = check(r, 'studTension'); near(stepOf(s, 'N_{u}').value, 30000, 1e-9); near(stepOf(s, 'M_{u}').value, 8.13e6, 1e-9); near(stepOf(s, 'κ').value, 105.571, 1e-4); near(s.demand, 24893, 1e-4); near(s.capacity, 95691, 1e-4); near(s.ratio, 0.2601)
  near(stepOf(s, 'm_{p}/Ω').value, 14970.06, 1e-6); near(stepOf(s, 'f_{p,max}/k').value, 11.05, 1e-9); near(stepOf(s, 'c').value, 52.053, 1e-5)
  const b = check(r, 'breakout'); near(stepOf(b, "e'_{N}").value, 73.64, 1e-3); near(b.demand, 57343, 1e-4); near(b.capacity, 110403, 1e-3); near(b.ratio, 0.5194)
  near(check(r, 'pullout').ratio, 0.2846); near(check(r, 'studShear').ratio, 0.1628); near(check(r, 'shearBreakout').ratio, 0.5439); near(check(r, 'shearBreakoutSide').ratio, 0.1564); near(check(r, 'pryout').ratio, 0.1871)
  near(check(r, 'anchorInteraction').ratio, 0.8861)
  const t = check(r, 'plateTension'); near(stepOf(t, 'r_{t}').value, 16595, 1e-4); near(t.demand, 1145067, 1e-4); near(t.capacity, 2.225e6 / 1.67, 1e-9); near(t.ratio, 0.8594)
  near(check(r, 'weld').capacity, 817.98, 1e-4); near(check(r, 'weld').ratio, 0.3620); near(check(r, 'weldBase').capacity, 1440, 1e-9); near(check(r, 'weldBase').ratio, 0.4113)
  assert.ok(r.notes.some(n => /ASD forces are multiplied by 1.5/.test(n[1])))
  const largest = Math.max(...r.checks.map(k => k.ratio)); assert.ok(largest > 0.4 && largest < 0.95, String(largest))
  // Another factor for the concrete side changes the stud checks, not the weld.
  const other = run({ factor: 1.6 }, 'ASD'); assert.ok(check(other, 'shearBreakout').ratio > check(r, 'shearBreakout').ratio); near(check(other, 'shearBreakout').ratio, 1.6 * 36000 / 99283, 1e-4); near(check(other, 'weld').ratio, check(r, 'weld').ratio, 1e-12)
})

/*
 * BEARING AREA THAT THE PLATE CAN DELIVER (review finding: uniform bearing over the whole plate needs a plate that can carry it).
 * N = −300 kN alone, LRFD. Uniform bearing on the whole plate would be 300000/(250·300) = 4.0 MPa, but the 20 mm plate would have to
 *   cantilever (250 − 12)/2 = 119 mm sideways from the 12 mm fin: 4.0·119²/2 = 28322 N·mm/mm > φm_p = 22500. That area is not available.
 *   With c = 52.105: B_e = 116.21, L_e = 300: f_p = 300000/(116.21·300) = 8.605 MPa ≤ 16.575; ratio 0.5192.
 *   The plate under this block: 8.605·52.105²/2 = 11681 ≤ 22500 (0.519 of its strength, the same ratio).
 * The same with a fin as long as the plate (a = 300): l = 0, L_e = 300, B_e = 116.21: the same 0.5192 (nothing disappears).
 * t_p = 10: c = √(2·0.9·250·10²/4/16.575) = 26.053; L_e = 240 + 2·26.053 = 292.105; B_e = 12 + 52.105 = 64.105
 *   f_p = 300000/(64.105·292.105) = 16.021; ratio 0.9666.  t_p = 8: c = 20.842, L_e = 281.68, B_e = 53.68: f_p = 19.84 > 16.575: FAIL.
 * t_p = 40: c = 104.21, B_e = 220.42, L_e = 300: f_p = 4.537; ratio 0.2737.  t_p = 60: c = 156.3: B_e = B_p = 250: f_p = 4.0; ratio 0.2413.
 * Short fin a = 100: the compression edge of the bearing area is inside the plate: L_e = 100 + 2·52.105 = 204.21.
 * Box 280 × 230 × 12: outside width min(250; 230 + 104.21) = 250; inside 230 − 24 = 206 > 2c = 104.21: a strip of 101.79 does not bear
 *   B_e = 250 − 101.79 = 148.21; f_p = 300000/(148.21·300) = 6.747; ratio 0.4071.  Box 240 × 100: inside 76 < 104.21: B_e = min(250; 204.21) = 204.21.
 * ASD, N = −300: c = 52.053, B_e = 116.106; strength level 450000/(116.106·300) = 12.919 on 16.575: 0.7794.
 */
test('bearing is counted only on the area that the plate can deliver', () => {
  const r = run({ cases: { N: -300 } }); const b = check(r, 'bearing'); assert.equal(r.geometry.kind, 'LOW')
  near(stepOf(b, 'c').value, 52.105, 1e-5); near(16.575 * stepOf(b, 'c').value ** 2 / 2, 22500, 1e-9); near(stepOf(b, 'B_{e}').value, 116.21, 1e-5); near(stepOf(b, 'L_{e}').value, 300, 1e-12)
  near(b.demand, 8.605, 1e-4); near(b.capacity, 16.575, 1e-9); near(b.ratio, 0.5192); assert.ok(b.demand > 4.0 * 2)
  // The full plate is used only when the plate can cantilever to its edge: 4.0·119²/2 = 28322 > 22500 here.
  assert.ok(4.0 * 119 ** 2 / 2 > 22500); assert.ok(r.geometry.Be < 250)
  const long = run({ 'attach.a': 300, cases: { N: -300 } }); near(check(long, 'bearing').ratio, 0.5192); near(stepOf(check(long, 'bearing'), 'L_{e}').value, 300, 1e-12)
  const thin = run({ 'plate.t': 10, cases: { N: -300 } }); near(thin.geometry.c, 26.053, 1e-4); near(2 * thin.geometry.hc, 292.105, 1e-5); near(thin.geometry.Be, 64.105, 1e-5); near(check(thin, 'bearing').demand, 16.021, 1e-4); near(check(thin, 'bearing').ratio, 0.9666)
  const thinner = run({ 'plate.t': 8, cases: { N: -300 } }); assert.equal(check(thinner, 'bearing').status, 'FAIL'); near(check(thinner, 'bearing').demand, 19.84, 1e-3); assert.equal(thinner.verdict, 'FAIL')
  near(check(run({ 'plate.t': 40, cases: { N: -300 } }), 'bearing').ratio, 0.2737); const thick = run({ 'plate.t': 60, cases: { N: -300 } }); near(thick.geometry.Be, 250, 1e-12); near(check(thick, 'bearing').demand, 4.0, 1e-9); near(check(thick, 'bearing').ratio, 0.2413)
  near(2 * run({ 'attach.a': 100 }).geometry.hc, 204.21, 1e-5)
  const box = run({ 'attach.kind': 'BOX', 'attach.a': 280, 'attach.b': 230, cases: { N: -300 } }); near(box.geometry.Be, 148.21, 1e-5); near(check(box, 'bearing').demand, 6.747, 1e-4); near(check(box, 'bearing').ratio, 0.4071)
  near(run({ 'attach.kind': 'BOX', 'attach.b': 100 }).geometry.Be, 204.21, 1e-5)
  const asd = run({ cases: { N: -300 } }, 'ASD'); near(asd.geometry.Be, 116.106, 1e-5); near(check(asd, 'bearing').demand, 12.919, 1e-4); near(check(asd, 'bearing').ratio, 0.7794)
  // At the same moment M_t (V = 0, so that the arm e + t_p plays no part) a thinner plate never lowers the stud tension:
  // the bearing block is narrower and the lever arm shorter.
  let last = 0; for (const t of [60, 40, 25, 20, 16, 12]) { const now = check(run({ 'plate.t': t, cases: { N: 20, M: 5.42 } }), 'studTension').demand; assert.ok(now >= last - 1e-6, `${t}: ${now} after ${last}`); last = now }
  // With bearing, the force of the block is the pressure on B_e·Y, nothing outside it: C = f_p·B_e·Y.
  const d = run(); const s = check(d, 'studTension'); near(stepOf(s, 'C').value, stepOf(s, 'f_{p}').value * d.geometry.Be * d.geometry.Y, 1e-9)
})

test('tension model: the function keeps equilibrium in every branch', () => {
  const fc = 30; const B = 250; const q = 0.65 * 0.85 * fc * B
  // Three rows at −100, 0, +100 towards the compression edge of a 300 mm plate: the row inside reach of the block is pulled less.
  // The last pair is just past the loss of contact (N/n = 10000 < M·x/Σx² = 4.35e6·100/40000 = 10875): the block is very short.
  for (const [Nu, Mu] of [[20000, 5.42e6], [0, 2e7], [-50000, 1.5e7], [60000, 4.35e6]]) {
    const z = studTension({ Nu, Mu, us: [-100, 0, 100], ny: 2, h: 150, B, fc, model: 'BEARING' }); assert.equal(z.kind, 'HIGH', `${Nu} ${Mu}`)
    const T = 2 * z.t.reduce((a, b) => a + b, 0); const C = q * z.Y
    assert.ok(Math.abs(T - C - Nu) < 1e-3, `forces: ${T - C - Nu}`)
    // Moments about the plate centre: tension at −u, bearing at 150 − Y/2.
    near(2 * z.t.reduce((a, t, k) => a - t * [-100, 0, 100][k], 0) + C * (150 - z.Y / 2), Mu, 1e-6)
    assert.ok(z.t[0] >= z.t[1] && z.t[1] >= z.t[2] && z.t.every(t => t >= 0)); assert.ok(z.use <= 1)
    // Linear from the end of the block.
    near(z.t[0] / (250 - z.Y), z.t[1] / (150 - z.Y), 1e-9)
  }
  // All rows in tension: no contact, elastic about the centroid. N/n ± M·x/Σx² = 100000/4 ± 3e6·100/40000 = 32500 and 17500.
  const free = studTension({ Nu: 100000, Mu: 3e6, us: [-100, 100], ny: 2, h: 150, B, fc, model: 'BEARING' }); assert.equal(free.kind, 'FREE'); near(free.t[0], 32500, 1e-12); near(free.t[1], 17500, 1e-12); assert.equal(free.Y, 0)
  // Compression with a small moment: e = 5e6/200000 = 25 ≤ 150 − 200000/(2·4143.75) = 125.9: Y = 300 − 50 = 250, f_p = 200000/(250·250) = 3.2.
  const low = studTension({ Nu: -200000, Mu: 5e6, us: [-100, 100], ny: 2, h: 150, B, fc, model: 'BEARING' }); assert.equal(low.kind, 'LOW'); near(low.Y, 250, 1e-12); near(low.fp, 3.2, 1e-12); assert.deepEqual(low.t, [0, 0])
  // Compression with a larger moment: e = 2.7e7/200000 = 135 mm is inside the plate but beyond 150 − 200000/(2·4143.75) = 125.9,
  // so a block at f_p,max cannot sit there alone: studs are pulled and the block is longer than |N_u|/q_max.
  const high = studTension({ Nu: -200000, Mu: 2.7e7, us: [-100, 100], ny: 2, h: 150, B, fc, model: 'BEARING' }); assert.equal(high.kind, 'HIGH'); assert.ok(high.t[0] > 0 && high.Y > 200000 / q)
  // A plate that cannot balance the moment: one row at the centre, largest block moment about it q·150²/2 = 46.6e6 < 60e6.
  const none = studTension({ Nu: 0, Mu: 6e7, us: [0], ny: 2, h: 150, B, fc, model: 'BEARING' }); assert.equal(none.kind, 'NONE'); near(none.use, 6e7 / (q * 150 ** 2 / 2), 2e-3)
  // One row: T·(150 − Y/2) = M and T = q·Y give Y = 150 − √(150² − 2M/q).
  const one = studTension({ Nu: 0, Mu: 2e7, us: [0], ny: 2, h: 150, B, fc, model: 'BEARING' }); near(one.Y, 150 - Math.sqrt(150 ** 2 - 2 * 2e7 / q), 1e-9); near(one.use, 2e7 / (q * 150 ** 2 / 2), 2e-3)
  // Elastic model about the centroid: no bearing; the compression rows carry no tension.
  const el = studTension({ Nu: 20000, Mu: 5.42e6, us: [-100, 100], ny: 2, h: 150, B, fc, model: 'STUDS' }); near(el.t[0], 5000 + 13550, 1e-12); assert.equal(el.t[1], 0); assert.equal(el.Y, 0)
  // The row in compression is reported, not dropped: |5000 − 13550| = 8550 N.
  assert.deepEqual(el.c.map(v => Math.round(v)), [0, 8550])
})

/*
 * Branches of the calculator (bearing area of the default plate: B_e = 116.21, L_e = 300, q_max = 1926.18).
 * Bearing only: N = −200 kN, M = 5 kN·m, V = 0: e = 25 ≤ 150 − 200000/(2·1926.18) = 98.08: Y = 300 − 50 = 250
 *   f_p = 200000/(116.21·250) = 6.884 ≤ 0.65·0.85·30 = 16.575: ratio 0.4153; no stud is pulled.
 * No contact: N = 100 kN alone: 25000 N per stud; breakout 100000/(0.7·206114 = 144280) = 0.6931; plate 25000·69 = 1725000 on 2.0025e6 = 0.8614
 * Elastic model, default loads: top row 18550 N, T = 37100 N on one row: A_Nc = (240 + 240)·630 = 302400, N_cbg = 302400/230400·110851 = 145492
 *   φ: 101844; ratio 0.3643. The other row is pushed with 8550 N per stud: shank f_ya·A_se = 350·283.53 = 99235 N, φ = 0.9: 89312 N; ratio 0.0957
 *   and the concrete behind those studs is a review item: verdict REVIEW.
 */
test('branches: bearing only, no contact, elastic model, no equilibrium', () => {
  const low = run({ cases: { N: -200, M: 5 } }); assert.equal(low.geometry.kind, 'LOW'); near(low.geometry.Y, 250, 1e-12); near(check(low, 'bearing').demand, 6.884, 1e-4); near(check(low, 'bearing').capacity, 16.575, 1e-9); near(check(low, 'bearing').ratio, 0.4153)
  assert.equal(stepOf(check(low, 'bearing'), 'Y').clause, 'DG1 Eq. 4-42')
  assert.ok(!low.checks.some(k => ['studTension', 'breakout', 'pullout', 'plateTension', 'studShear'].includes(k.id))); assert.equal(low.verdict, 'PASS')
  const free = run({ cases: { N: 100 } }); assert.equal(free.geometry.kind, 'FREE'); near(check(free, 'studTension').demand, 25000, 1e-9); near(check(free, 'breakout').ratio, 0.6931); near(check(free, 'plateTension').ratio, 0.8614)
  assert.ok(!free.checks.some(k => ['equilibrium', 'bearing', 'studShear', 'anchorInteraction', 'studCompression', 'studBearing'].includes(k.id)))
  const el = run({ model: 'STUDS' }); near(check(el, 'studTension').demand, 18550, 1e-9); near(check(el, 'breakout').demand, 37100, 1e-9); near(check(el, 'breakout').capacity, 101844, 1e-3); near(check(el, 'breakout').ratio, 0.3643)
  assert.ok(el.notes.some(n => /rows at the compression side carry compression/.test(n[1]))); assert.ok(!el.checks.some(k => k.id === 'equilibrium'))
  // One row cannot take a moment about its own centroid: review, and the remaining checks leave the moment out (N/n = 10000 N).
  const one = run({ model: 'STUDS', nx: 1 }); assert.equal(one.verdict, 'REVIEW'); assert.equal(check(one, 'moment').status, 'REVIEW'); near(check(one, 'studTension').demand, 10000, 1e-9)
  // With the rigid plate one row works: it is pulled against the bearing block.
  const row = run({ nx: 1 }); assert.equal(row.geometry.kind, 'HIGH'); assert.equal(row.verdict, 'PASS'); assert.ok(check(row, 'studTension').demand > 10000)
  const none = run({ cases: { M: 300 } }); assert.equal(none.verdict, 'FAIL'); assert.equal(check(none, 'equilibrium').status, 'FAIL'); assert.ok(check(none, 'equilibrium').ratio > 1); assert.ok(!none.checks.some(k => k.id === 'studTension'))
})

/*
 * MODEL STUDS: THE ROWS IN COMPRESSION ARE NOT LEFT OUT (review finding).
 * Default loads: row at +x pushed with |5000 − 13550| = 8550 N per stud: 8550/(0.9·350·283.53 = 89312) = 0.0957 (AISC 360-10 J4.4, Eq. J4-6);
 *   ASD: 8550 on 99235/1.67 = 59422: 0.1439 (the ASD force itself, not raised).
 * N = −400 kN alone, fin 300 long: every stud pushed with 100000 N > 89312: ratio 1.1197, FAIL. With the rigid plate the same load is a
 *   bearing check: 400000/(116.21·300) = 11.473 on 16.575: 0.6922, PASS.
 * In every case with a pushed row the concrete behind the studs is a review item (ACI 318-19 Chapter 17 has no such check).
 */
test('model STUDS: studs in compression are checked and the concrete is raised for review', () => {
  const el = run({ model: 'STUDS' }); assert.equal(el.verdict, 'REVIEW')
  const c = check(el, 'studCompression'); near(c.demand, 8550, 1e-9); near(stepOf(c, 'P_{n}').value, 350 * Math.PI * 19 ** 2 / 4, 1e-12); near(c.capacity, 89312, 1e-4); near(c.ratio, 0.0957); assert.equal(c.clause, 'J4.4'); assert.equal(c.group, 'anchor')
  const b = check(el, 'studBearing'); assert.equal(b.status, 'REVIEW'); assert.equal(b.ratio, null); assert.match(b.reason[1], /punching/)
  const asd = run({ model: 'STUDS' }, 'ASD'); near(check(asd, 'studCompression').demand, 8550, 1e-9); near(check(asd, 'studCompression').capacity, 59422, 1e-4); near(check(asd, 'studCompression').ratio, 0.1439); assert.equal(asd.verdict, 'REVIEW')
  const push = run({ model: 'STUDS', 'attach.a': 300, cases: { N: -400 } }); near(check(push, 'studCompression').demand, 100000, 1e-9); near(check(push, 'studCompression').ratio, 1.1197); assert.equal(check(push, 'studCompression').status, 'FAIL'); assert.equal(push.verdict, 'FAIL'); assert.equal(check(push, 'studBearing').status, 'REVIEW')
  const plate = run({ 'attach.a': 300, cases: { N: -400 } }); near(check(plate, 'bearing').demand, 11.473, 1e-4); near(check(plate, 'bearing').ratio, 0.6922); assert.equal(plate.verdict, 'PASS')
  // The pushed studs bend the plate too (m = 69, φm_p = 22500). Fin 300: b_e = 119, M = 100000·69 = 6.9e6 on 2677500: 2.577, FAIL.
  // Default fin: b_e = 89, M = 8550·69 = 589950 on 2002500: 0.2946; ASD 589950 on 2.225e6/1.67 = 1332335: 0.4428.
  const bend = check(push, 'plateCompression'); near(bend.demand, 6.9e6, 1e-9); near(bend.capacity, 2677500, 1e-9); near(bend.ratio, 2.577, 1e-3); assert.equal(bend.status, 'FAIL')
  near(check(el, 'plateCompression').demand, 589950, 1e-9); near(check(el, 'plateCompression').ratio, 0.2946); near(check(asd, 'plateCompression').ratio, 0.4428)
  const beyond = run({ model: 'STUDS', 'attach.kind': 'BOX', 'attach.a': 100, 'attach.b': 100, sy: 200, 'plate.B': 300, cases: { N: -40 } }); assert.equal(check(beyond, 'plateReachCompression').status, 'REVIEW'); assert.match(check(beyond, 'plateReachCompression').reason[1], /pushed/)
  assert.ok(!plate.checks.some(k => k.id === 'plateCompression'))
  // A lower yield stress of the stud lowers the compression strength.
  near(check(run({ model: 'STUDS', 'stud.fya': 300 }), 'studCompression').capacity, 0.9 * 300 * Math.PI * 19 ** 2 / 4, 1e-9)
  // Tension only: no pushed row, no review.
  const pull = run({ model: 'STUDS', cases: { N: 100 } }); assert.equal(pull.verdict, 'PASS'); assert.ok(!pull.checks.some(k => ['studCompression', 'studBearing', 'plateCompression'].includes(k.id)))
})

/*
 * Signs. M_t = M + V(e + t_p): V = −36 and M = −2 mirror the default case; V = −36 with M = +2 gives M_t = 2 − 3.42 = −1.42 kN·m.
 * With c_x1 = 150 and c_x2 = 400: positive V breaks out towards c_x1, c_a1 = 150 + 200 = 350 (no reduction: side edges 500 < 525 but h_a = 500 < 525 too,
 *   so c'_a1 = max(500/1.5; 500/1.5; 50) = 333.33 as before); negative V breaks out towards c_x2, c_a1 = 600.
 * In the default case both rows are pulled (the second one a little), so the tension group always reaches c_x1 = 150 < 240:
 *   x length = 150 + 200 + 240 = 590, A_Nc = 590·630 = 371700, ψ_ed = 0.7 + 0.3·150/240 = 0.8875
 * With the elastic model one row is pulled: at −x for M_t > 0 (edges 400 and 150 + 200: length 240 + 240 = 480, ψ_ed = 1),
 *   at +x for M_t < 0 (edges 150 and 400 + 200: length 150 + 240 = 390, ψ_ed = 0.8875).
 */
test('signs of V and M choose the edges', () => {
  const a = run(); const b = run({ cases: { N: 20, V: -36, M: -2 } })
  for (const k of a.checks) near(check(b, k.id).ratio, k.ratio, 1e-9)
  assert.equal(a.geometry.side, 1); assert.equal(b.geometry.side, -1)
  near(stepOf(check(run({ cases: { N: 20, V: -36, M: 2 } }), 'studTension'), 'M_{t}').value, -1.42e6, 1e-9)
  const plus = run({ cx1: 150 }); const minus = run({ cx1: 150, cases: { N: 20, V: -36, M: -2 } })
  near(stepOf(check(plus, 'shearBreakout'), 'c_{a1}').value, 350, 1e-9); near(stepOf(check(minus, 'shearBreakout'), 'c_{a1}').value, 600, 1e-9)
  near(stepOf(check(plus, 'breakout'), 'A_{Nc}').value, 590 * 630, 1e-9); near(stepOf(check(plus, 'breakout'), 'ψ_{ed,N}').value, 0.8875, 1e-9)
  const left = run({ cx1: 150, model: 'STUDS' }); const right = run({ cx1: 150, model: 'STUDS', cases: { N: 20, V: -36, M: -2 } })
  near(stepOf(check(left, 'breakout'), 'A_{Nc}').value, 480 * 630, 1e-9); near(stepOf(check(left, 'breakout'), 'ψ_{ed,N}').value, 1, 1e-9)
  near(stepOf(check(right, 'breakout'), 'A_{Nc}').value, 390 * 630, 1e-9); near(stepOf(check(right, 'breakout'), 'ψ_{ed,N}').value, 0.8875, 1e-9); assert.ok(check(right, 'breakout').ratio > check(left, 'breakout').ratio)
  // The moment arm of V includes the plate thickness for the studs and not for the weld.
  near(stepOf(check(run({ e: 0 }), 'studTension'), 'M_{t}').value, 2e6 + 36000 * 20, 1e-9); near(stepOf(check(run({ e: 0 }), 'weld'), 'M_{w}').value, 2e6, 1e-9)
})

/*
 * Side-face blowout (17.6.4): l_s = 250 gives h_ef = 260 > 2.5·60 with c_x2 = 60 behind the pulled rows and c_y1 = 60 at the side.
 *   N_sb = 13·60·√520.72·√30 = 97489 N. Edge across x: two studs at 150 < 6·60: k = 1 + 150/360 = 1.4167, N_sbg = 138110, φ: 96677
 *     demand: the row next to that edge, 2·16463 = 32927 N; ratio 0.3406
 *   Side edge: two rows at 200 < 360: k = 1 + 200/360 = 1.5556, N_sbg = 151650, φ: 106155; demand 16463 + 2768 = 19231 N; ratio 0.1812
 */
test('side-face blowout near an edge', () => {
  const r = run({ cx2: 60, cy1: 60, 'stud.l': 250 }); assert.equal(r.geometry.hef, 260)
  const b = check(r, 'blowout'); near(stepOf(b, 'N_{sb}').value, 97489, 1e-4); near(stepOf(b, 'k').value, 1.41667, 1e-5); near(b.demand, 32927, 1e-4); near(b.capacity, 96677, 1e-4); near(b.ratio, 0.3406)
  const s = check(r, 'blowoutSide'); near(s.demand, 19231, 1e-4); near(s.capacity, 106155, 1e-4); near(s.ratio, 0.1812)
  // With c_x2 = 70 the default stud is not deep enough for blowout: h_ef = 160 ≤ 2.5·70 = 175.
  assert.ok(!run({ cx2: 70 }).checks.some(k => k.id === 'blowout')); assert.ok(run({ cx2: 60 }).checks.some(k => k.id === 'blowout'))
})

/*
 * Box attachment 240 × 150 × 12, fillet all around: L_w = 780, I_y = 2·240³/12 + 2·150·120² = 6624000
 *   f_x = 36000/780 = 46.15; f_z = 20000/780 + 4.7e6·120/6624000 = 25.64 + 85.14 = 110.79; f_r = 120.02; ratio 120.02/1226.97 = 0.0978
 *   one fillet per wall: 120.02/2160 = 0.0556. The studs at (±100; ±75) lie behind the walls y = ±75: no plate flexure at the tension side.
 * Box 280 × 230: the stud is 40 inside two walls: m = 40; along the wall y = 115: a_1 = min(100; 50; 140 − 100 = 40) = 40, a_2 = 100: b_e = 80
 *   bearing area: B_e = 148.21 (see the bearing test): r_t = 16406 N; M = 16406·40 = 656229 on 0.9·250·80·100 = 1.8e6: 0.3646
 */
test('attachment shapes: weld group and lever arm of the studs', () => {
  const box = run({ 'attach.kind': 'BOX' }); const w = check(box, 'weld'); near(stepOf(w, 'L_{w}').value, 780, 1e-9); near(stepOf(w, 'I_{y}').value, 6624000, 1e-6); near(w.demand, 120.02, 1e-4); near(w.ratio, 0.0978); near(check(box, 'weldBase').ratio, 0.0556, 3e-3)
  assert.ok(!box.checks.some(k => k.id === 'plateTension')); assert.ok(box.notes.some(n => /directly behind the attachment/.test(n[1])))
  const large = run({ 'attach.kind': 'BOX', 'attach.a': 280, 'attach.b': 230 }); const u = check(large, 'plateTension'); near(stepOf(u, 'm').value, 40, 1e-9); near(stepOf(u, 'b_{e}').value, 80, 1e-9); near(u.demand, 656229, 1e-4); near(u.capacity, 1.8e6, 1e-9); near(u.ratio, 0.3646)
  // One stud per row sits behind the plate attachment: nothing to bend at the tension side.
  const single = run({ ny: 1 }); assert.ok(!single.checks.some(k => k.id === 'plateTension')); assert.ok(single.notes.some(n => /directly behind the attachment/.test(n[1])))
})

/*
 * WIDTH OF THE PLATE AT THE TENSION SIDE: 45° FROM THE STUD TO A FACE OF THE ATTACHMENT, NOTHING BEYOND THE END OF THE FACE (review finding).
 * Stud at (−100; 75), r_t = 16463 N (default loads), m = 69 to the side face of the fin, φm_p = 22500 N·mm/mm.
 *   fin a = 200 (ends at the stud): a_1 = 0, a_2 = min(100; 250; 200) = 100: b_e = 0 + 69 = 69; M = 1135977 on 22500·69 = 1552500: 0.7317
 *     (the former 2·min(m; s/2; e_p) = 100 mm counted 50 mm beyond the fin end and gave 0.50)
 *   fin a = 240 (default): a_1 = 20: b_e = 89: 0.5673.  fin a = 300: a_1 = min(100; 50; 50) = 50 (plate edge): b_e = 119: 1135977/2677500 = 0.4243
 *   fin a = 100 (ends 50 short of the stud): bearing edge at 102.105, r_t = 18653 N (one row pulled: T = 20000 + q·Y);
 *     side face: a_1 = 50 − 100 = −50: b_e = 69 − 50 = 19; end face (12 wide): lever 50, spread 25..125 in y misses |y| ≤ 6: 0
 *     M = 18653·69 = 1287077 on 22500·19 = 427500: 3.011, FAIL.
 * Box 100 × 100: stud 50 beyond the end wall and 25 beyond the side wall. Side wall (lever 25): spread −125..−75 misses |x| ≤ 50.
 *   End wall x = −50 (lever 50): spread 25..125 in y, wall to 50: b_e = 25. r_t = 18568 N: M = 928413 on 22500·25 = 562500: 1.6505, FAIL.
 * Box 100 × 100 with s_y = 200 on a plate 300 wide: stud 50 beyond both walls: neither spread reaches a face: review, no ratio.
 * Four studs per row at y = ±40, ±120 (s_y = 80, B_p = 300): r_t = 16463/2 = 8232 N; levers 34 and 114 to the same face, widths −120..−66 and −120..0
 *   one at a time: 8232·114/120 = 7820 N; together on the union of 120 mm: 8232·(34 + 114) = 1218294 on 22500·120 = 2.7e6: 0.4512 (governs).
 */
test('plate at the tension side: the 45° width stops at the end of the attachment face', () => {
  const at200 = check(run({ 'attach.a': 200 }), 'plateTension'); near(stepOf(at200, 'a_{1}').value, 0, 1e-9); near(stepOf(at200, 'b_{e}').value, 69, 1e-9); near(at200.capacity, 1552500, 1e-9); near(at200.ratio, 0.7317)
  assert.ok(at200.ratio > 1135977 / (0.9 * 250 * 100 * 100) + 0.2) // well above the 0.50 of the unclipped width
  const at300 = check(run({ 'attach.a': 300 }), 'plateTension'); near(stepOf(at300, 'a_{1}').value, 50, 1e-9); near(stepOf(at300, 'b_{e}').value, 119, 1e-9); near(at300.ratio, 0.4243)
  const short = run({ 'attach.a': 100 }); const s = check(short, 'plateTension'); near(stepOf(s, 'r_{t}').value, 18653, 1e-4); near(stepOf(s, 'a_{1}').value, -50, 1e-9); near(stepOf(s, 'b_{e}').value, 19, 1e-9); near(s.ratio, 3.011, 1e-3); assert.equal(short.verdict, 'FAIL')
  // A longer attachment never lowers the width.
  let last = 0; for (const a of [100, 150, 200, 240, 280, 300]) { const now = stepOf(check(run({ 'attach.a': a }), 'plateTension'), 'b_{e}').value; assert.ok(now >= last, `${a}`); last = now }
  const small = run({ 'attach.kind': 'BOX', 'attach.a': 100, 'attach.b': 100 }); const t = check(small, 'plateTension'); near(stepOf(t, 'm').value, 50, 1e-9); near(stepOf(t, 'b_{e}').value, 25, 1e-9); near(t.demand, 928413, 1e-4); near(t.ratio, 1.6505)
  const lost = run({ 'attach.kind': 'BOX', 'attach.a': 100, 'attach.b': 100, sy: 200, 'plate.B': 300 }); assert.equal(check(lost, 'plateReach').status, 'REVIEW'); assert.equal(lost.verdict, 'REVIEW'); assert.ok(!lost.checks.some(k => k.id === 'plateTension')); assert.match(check(lost, 'plateReach').reason[1], /yield line/)
  const four = run({ ny: 4, sy: 80, 'plate.B': 300 }); const g = check(four, 'plateTension'); near(stepOf(g, 'r_{t}').value, 8231.7, 1e-4); near(stepOf(g, 'ΣM_{pl}').value, 1218294, 1e-4); near(stepOf(g, 'b_{e}').value, 120, 1e-9); near(g.ratio, 0.4512)
  assert.ok(run().notes.some(n => /beyond the end of the face is not counted/.test(n[1])))
})

test('detailing rules', () => {
  const fail = (change, id) => { const r = run(change); const d = r.detail.find(k => k.id === id); assert.ok(d && d.status === 'FAIL', `${id}: ${JSON.stringify(d)}`); assert.equal(r.verdict, 'FAIL') }
  fail({ 'plate.t': 6 }, 'studWeld') // 19 > 2.5·6 = 15 (AISC 360-10 I8.1)
  fail({ ny: 3, sy: 70 }, 'spacing') // 70 < 4·19 = 76
  fail({ 'conc.h': 160 }, 'embed') // 20 + 150 > 160
  fail({ 'stud.futa': 900, 'stud.fya': 500 }, 'futa') // above 860 MPa; the strength itself uses min(900; 1.9·500 = 950; 860) = 860
  near(check(run({ 'stud.futa': 900, 'stud.fya': 500 }), 'studShear').capacity, 0.65 * Math.PI * 19 ** 2 / 4 * 860, 1e-9)
  // f_uta ≤ 1.9f_ya (ACI 318-19 17.6.1.2, as rod() of the engine): f_uta = 800 with f_ya = 350 counts as 665 MPa.
  //   φN_sa = 0.75·283.53·665 = 141410 N, φV_sa = 0.65·283.53·665 = 122555 N; the rule itself fails (800 > 665) while 800 ≤ 860 passes.
  fail({ 'stud.futa': 800 }, 'futaFya'); const high = run({ 'stud.futa': 800 }); near(check(high, 'studTension').capacity, 141410, 1e-4); near(check(high, 'studShear').capacity, 122555, 1e-4)
  near(stepOf(check(high, 'studTension'), 'f_{uta}').value, 665, 1e-12); assert.equal(high.detail.find(d => d.id === 'futa').status, 'PASS'); assert.deepEqual([high.detail.find(d => d.id === 'futaFya').value, high.detail.find(d => d.id === 'futaFya').limit], [800, 665])
  // With f_ya high enough the same f_uta is used in full.
  near(check(run({ 'stud.futa': 800, 'stud.fya': 640 }), 'studTension').capacity, 0.75 * Math.PI * 19 ** 2 / 4 * 800, 1e-9)
  fail({ 'attach.w': 4 }, 'weld-min')
  assert.ok(!run({ nx: 1, ny: 1, sx: null, sy: null }).detail.some(d => d.id === 'spacing'))
})

test('geometry that cannot be built and missing input', () => {
  const errors = change => { const r = run(change); assert.equal(r.status, 'INPUT_REQUIRED'); return r.missing }
  assert.deepEqual(errors({ sx: 290 }), ['sx']) // (300 − 290)/2 = 5 < d_h/2 = 16: the studs leave the plate
  assert.deepEqual(errors({ sy: 240 }), ['sy'])
  assert.deepEqual(errors({ nx: 1, 'plate.L': 20, 'attach.a': 15 }), ['plate.L'])
  assert.deepEqual(errors({ 'stud.dh': 19 }), ['stud.dh'])
  assert.deepEqual(errors({ 'stud.l': 10 }), ['stud.l'])
  assert.deepEqual(errors({ 'attach.a': 320 }), ['attach.a'])
  assert.deepEqual(errors({ 'attach.kind': 'BOX', 'attach.b': 260 }), ['attach.b'])
  assert.deepEqual(errors({ 'attach.kind': 'BOX', 'attach.t': 80 }), ['attach.t'])
  assert.deepEqual(errors({ cx1: 40 }), ['cx1']) // the plate overhangs the outer row by 50 mm
  assert.deepEqual(errors({ cy2: 40, cx2: 10 }), ['cx2', 'cy2'])
  assert.deepEqual(errors({ 'stud.d': 20 }), ['stud.d']); assert.deepEqual(errors({ nx: 2.5 }), ['nx']); assert.deepEqual(errors({ e: -5 }), ['e']); assert.deepEqual(errors({ cases: {} }), ['cases'])
  // Hidden fields may be empty.
  assert.equal(run({ nx: 1, sx: null }).status, 'COMPUTED'); assert.equal(run({ ny: 1, sy: null }).status, 'COMPUTED'); assert.equal(run({ 'attach.b': null }).status, 'COMPUTED'); assert.equal(run({ factor: null }).status, 'COMPUTED')
  assert.deepEqual(errors({ factor: null, method: 'ASD' }), ['factor'])
  // The library of heads fills the head when a diameter is chosen.
  assert.deepEqual(STUD_DIAMETERS, [13, 16, 19, 22, 25]); const field = fieldsOf(embeddedPlate).find(f => f.key === 'stud.d'); assert.deepEqual(field.fill(22), { 'stud.dh': 35, 'stud.th': 10 }); assert.deepEqual(STUD_HEADS[19], [32, 10])
  const form = defaults(embeddedPlate); assert.equal(read(form, 'stud.dh'), 32); assert.equal(read(form, 'stud.th'), 10)
})

test('every option, both methods: printed lines evaluate, texts are bilingual, loads never lower a ratio', () => {
  const calculator = embeddedPlate; assert.equal(calculator.id, 'embedded_plate')
  english(calculator.title); english(calculator.scope); english(calculator.basis)
  for (const text of [calculator.title, calculator.scope, calculator.basis].flat()) assert.ok(!text.includes('—'))
  for (const method of ['LRFD', 'ASD']) {
    const base = defaults(calculator); base.method = method
    const r = inspect(base, method); assert.equal(r.verdict, 'PASS')
    for (const n of r.notes.flat()) assert.ok(!n.includes('—'))
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(calculator)) {
      english(f.label)
      if (f.kind === 'select') for (const [v, , en] of f.options) { english(en); const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const form = structuredClone(base); write(form, f.key, !f.value); inspect(form, `${method} ${f.key}=${!f.value}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`) }
    }
    for (const [k, , unit] of calculator.loads) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; inspect(form, `${method} ${k}=${v} ${unit}`) }
    for (const change of [{ nx: 3, sx: 100 }, { nx: 4, sx: 80, 'plate.L': 400, cases: { N: -50, V: 10, M: 40 } }, { ny: 3, sy: 90 }, { nx: 1, ny: 1 }, { 'attach.kind': 'BOX', 'attach.a': 100, 'attach.b': 100 }, { model: 'STUDS', nx: 1 }, { cases: { N: -3000 } }, { cases: { M: 300 } }, { cases: { N: -200, V: 30, M: 25 } }, { cx2: 60, cy1: 60, 'stud.l': 250 }, { 'conc.cracked': false, cx1: 60, cy1: 70, cy2: 70 }, { e: 0 }]) inspect(formOf(change, method), `${method} ${JSON.stringify(change)}`)
  }
  for (const change of [{}, { nx: 3, sx: 100 }, { model: 'STUDS' }, { cases: { N: -100, V: 20, M: 6 } }]) {
    const one = compute(calculator, formOf(change)); const form = formOf(change); for (const c of form.cases) for (const [k] of calculator.loads) c[k] *= 2
    const two = compute(calculator, form)
    for (const k of one.checks) { const q = two.checks.find(x => x.id === k.id); if (q && k.ratio !== null && q.ratio !== null) assert.ok(q.ratio >= k.ratio - 1e-9, `${k.id}: ${k.ratio} then ${q.ratio}`) }
  }
  // Uncracked concrete raises breakout by 1.25 and pullout by 1.4.
  const cracked = run(); const sound = run({ 'conc.cracked': false }); near(check(sound, 'pullout').capacity / check(cracked, 'pullout').capacity, 1.4, 1e-9); near(check(sound, 'breakout').capacity / check(cracked, 'breakout').capacity, 1.25, 1e-9)
})

test('2D figure and 3D model follow the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(embeddedPlate, formOf(change)), vi)[0]
  const faces = change => modelOf(change).scene.items.filter(i => i.fill).length
  const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  for (const vi of [true, false]) {
    const model = modelOf({}, vi); assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length > 0 && model.scene.legend.length > 0)
    if (!vi) { english(model.title); model.scene.legend.forEach(english); model.scene.dims.forEach(d => english(d.text)) }
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), JSON.stringify(view))
      const texts = f.shapes.filter(s => s[0] === 'text'); assert.ok(texts.length > 0 && texts.every(s => s[1]['font-size'] === 14))
    }
  }
  // Hidden or empty fields never give an invalid number.
  for (const change of [{ nx: 1, sx: null }, { ny: 1, sy: null }, { 'attach.kind': 'BOX' }, { 'attach.kind': 'BOX', 'attach.t': 200 }, { 'attach.b': null }, { e: null }, { e: 0 }, { nx: 6, ny: 6, sx: 50, sy: 40 }, { 'conc.h': null, 'stud.l': null }, { nx: null, ny: null, 'plate.t': null, cx1: null }]) {
    const model = modelOf(change); const f = draw(model.scene, model.view, { width: 400, height: 300 })
    assert.ok(!/NaN|Infinity|undefined/.test(JSON.stringify(f.shapes) + model.scene.legend.join() + model.scene.dims.map(d => d.text).join()), JSON.stringify(change))
    const g = embeddedPlate.figure(toInput(embeddedPlate, formOf(change)), null, true); assert.ok(g.shapes.length > 10 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(g.shapes)), JSON.stringify(change))
  }
  // The plan of the model is the concrete: c_x2 + s_x + c_x1 and c_y2 + s_y + c_y1; the height reaches the attachment.
  const scene = modelOf({ cx1: 250, cy2: 700 }).scene; assert.equal(Math.round(extent(scene, 0)), 400 + 200 + 250); assert.equal(Math.round(extent(scene, 1)), 700 + 150 + 500)
  const xs = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[0])); assert.equal(Math.round(Math.max(...xs)), 100 + 250); assert.equal(Math.round(Math.min(...xs)), -100 - 400)
  // A stud is a shank and a head of eight sides: ten faces each. A box has four walls where a plate has one.
  assert.equal(faces({ nx: 3, sx: 100 }) - faces({}), 2 * 20); assert.equal(faces({ ny: 3, sy: 90 }) - faces({}), 2 * 20); assert.equal(faces({ 'attach.kind': 'BOX' }) - faces({}), 3 * 6)
  // The stud ends at t_p + l_s below the face.
  const low = change => Math.min(...modelOf(change).scene.items.filter(i => i.fill === '#b0673a').flatMap(i => i.points.map(p => p[2]))); assert.equal(Math.round(low({})), -170); assert.equal(Math.round(low({ 'stud.l': 200, 'plate.t': 25 })), -225)
  assert.ok(modelOf({}).scene.dims.some(d => d.text === 'h_{ef} = 160') && modelOf({}).scene.dims.some(d => d.text === 's_{x} = 200') && modelOf({}).scene.dims.some(d => d.text === 'e = 75'))
  // 2D figure: key dimensions are written and the plan keeps the proportions of the plate.
  const r = run(); const f = embeddedPlate.figure(toInput(embeddedPlate, formOf()), r, false); const texts = f.shapes.filter(s => s[0] === 'text').map(s => s[2])
  for (const t of ['Lp = 300', 'Bp = 250', 'sx = 200', 'sy = 150', 'cx1 = 400', 'cx2 = 400', 'hef = 160', 'e = 75']) assert.ok(texts.includes(t), t)
  const plate = f.shapes.find(s => s[0] === 'rect' && s[1].fill === '#8fb0cf'); near(plate[1].width / plate[1].height, 300 / 250, 0.02)
  assert.equal(f.shapes.filter(s => s[0] === 'circle' && s[1].fill === '#b0673a').length, 4)
  // One stud is one stud in the legend and in the caption.
  const lone = modelOf({ nx: 1, ny: 1, sx: null, sy: null }).scene.legend[1]; assert.match(lone, /^1 welded headed stud d_/); assert.match(modelOf({}).scene.legend[1], /^4 welded headed studs d_/)
  const caption = change => embeddedPlate.figure(toInput(embeddedPlate, formOf(change)), null, false).shapes.filter(s => s[0] === 'text').map(s => s[2]).find(t => /stud/.test(t))
  assert.match(caption({ nx: 1, ny: 1 }), /^1 × 1 stud d = 19/); assert.match(caption({}), /^2 × 2 studs d = 19/)
  // Welds drawn are the welds calculated: a fin has two lines along x (plan) seen as one line in the section, no end returns;
  // a box has four lines in plan and the two end walls in the section.
  const welds = change => embeddedPlate.figure(toInput(embeddedPlate, formOf(change)), null, false).shapes.filter(s => s[0] === 'path' && s[1].stroke === '#c0392b')
  assert.equal(welds({}).length, 2 + 1); assert.equal(welds({ 'attach.kind': 'BOX' }).length, 4 + 2)
  const along = welds({}).at(-1)[1].d.match(/-?[\d.]+/g).map(Number); const fin = f.shapes.filter(s => s[0] === 'rect' && s[1].fill === '#c9d8e6').at(-1)[1]
  near(Math.abs(along[2] - along[0]), fin.width, 0.02); assert.equal(along[1], along[3])
  // The bearing block is drawn from the compression edge of the bearing area.
  const block = (change, res) => embeddedPlate.figure(toInput(embeddedPlate, formOf(change)), res, false).shapes.filter(s => s[0] === 'rect' && s[1].fill === '#d9a441')
  assert.equal(block({}, r).length, 1); assert.equal(block({}, null).length, 0); assert.ok(block({ 'attach.a': 100 }, run({ 'attach.a': 100 })).length === 1)
})

test('report in Vietnamese and in English', () => {
  for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) {
    const form = formOf({}, method); const report = buildModuleReport({ calculator: embeddedPlate, form, locale }); const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${locale} ${method}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
    assert.ok(!text.includes('—') || !report.blocks.flatMap(b => b.lines).some(l => l.kind === 'text' && l.value.includes('—')))
    assert.ok(/ACI 318-19, Building Code Requirements/.test(text) && /AISC Design Guide 1/.test(text))
    assert.equal(report.method, method)
  }
  const vi = JSON.stringify(buildModuleReport({ calculator: embeddedPlate, form: formOf(), locale: 'vi' })); assert.ok(vi.includes('Bản mã chôn sẵn') && vi.includes('đinh'))
})
