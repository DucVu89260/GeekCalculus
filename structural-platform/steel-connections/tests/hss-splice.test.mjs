/**
 * HSS splice with bolted end plates: hand calculations of every limit state of the default case and of the
 * main branches, LRFD and ASD, geometry errors, drawings and report. The end plate models are compared with the
 * equations of AISC Design Guide 24 Sections 5.4 to 5.6 as printed in the guide.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, context, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { flangePrying, hssSplice, layoutOf, model3d, roundFlange, sideFillet, tributary } from '../modules/hss-splice.mjs'
import { GROUP_TEXT, buildModuleReport, groupsOf } from '../../frontend/vue/src/connections/module-report.js'

const C = hssSplice
const form = (change = {}, method = 'LRFD', cases = null) => { const f = defaults(C); f.method = method; for (const [k, v] of Object.entries(change)) write(f, k, v); if (cases) f.cases = cases.map((c, i) => ({ name: String(i + 1), N: 0, V: 0, ...c })); return f }
const run = (change, method, cases) => compute(C, form(change, method, cases))
const of = (r, id) => r.checks.find(k => k.id === id)
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`)
const kN = v => v / 1000

// Common numbers of the default case: M20 grade 8.8, threads in the shear plane, standard holes 22 mm.
//   A_b = π·20²/4 = 314.16 mm²; F_nt = 0.75·800 = 600 MPa; F_nv = 0.450·800 = 360 MPa
//   r_nt = 600·314.16 = 188.50 kN: φr_nt = 0.75·188.50 = 141.37 kN, r_nt/Ω = 188.50/2.00 = 94.25 kN
//   r_nv = 360·314.16 = 113.10 kN: φr_nv = 84.82 kN, r_nv/Ω = 56.55 kN
const Ab = Math.PI * 100; const rnt = 600 * Ab; const rnv = 360 * Ab

test('defaults: computed and passing in LRFD and ASD with a realistic utilisation', () => {
  for (const [method, low, high] of [['LRFD', 0.4, 0.95], ['ASD', 0.4, 0.95]]) {
    const r = run({}, method)
    assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS', JSON.stringify([...r.checks, ...r.detail].filter(k => k.status !== 'PASS').map(k => k.id)))
    assert.ok(r.governing.ratio >= low && r.governing.ratio <= high, `${method} ${r.governing.ratio}`)
    assert.ok(groupsOf(r).every(g => GROUP_TEXT[g]))
  }
})

test('default case, HSS 200 × 200 × 8 bolted on two sides, 6 M20, plate 240 wide: every limit state by hand, LRFD', () => {
  const r = run({}, 'LRFD')
  // Case 1: T = 280 kN, V = 60 kN. Case 2: P_c = 300 kN, V = 60 kN, so T_j = 0.5·300 = 150 kN (J1.4(2)(i)).
  // Bolt tension, J3.7 with r_v = 60/6 = 10 kN: f_rv = 10000/314.16 = 31.83 MPa
  //   F'_nt = 1.3·600 − 600/(0.75·360)·31.83 = 709.3 > 600, so F'_nt = 600 MPa; φr_n = 141.37 kN
  //   T_b = 280/6 = 46.67 kN; ratio = 46.67/141.37 = 0.330
  near(kN(of(r, 'bolt').demand), 280 / 6); near(kN(of(r, 'bolt').capacity), 141.372); near(of(r, 'bolt').ratio, 0.3301); assert.equal(of(r, 'bolt').case, '1'); assert.equal(of(r, 'bolt').clause, 'J3.7')
  // Prying, two sides, Design Guide 24 Section 5.5: b_e = 40 + 8 = 48; a_e = min(40; 1.25·40) = 40 (Eq. 5-19)
  //   b' = 48 − 10 = 38 (Eq. 5-20); a' = 40 + 10 = 50 (Eq. 5-18); ρ = 0.76
  //   p = min(W_p/n_1 = 240/3 = 80; s_1 = 70) = 70; δ = 1 − 22/70 = 0.6857 (Eq. 5-22)
  //   t_c = √(4/0.9 · 141372 · 38/(70·345)) = √988.7 = 31.44 mm
  //   α' = ((31.44/20)² − 1)/(0.6857·1.76) = 1.4716/1.2069 = 1.219 > 1
  //   T_avail = 141.37·(400/988.7)·(1 + 0.6857) = 141.37·0.4046·1.6857 = 96.42 kN; ratio = 46.67/96.42 = 0.484
  const p = of(r, 'prying'); near(kN(p.capacity), 96.42); near(p.ratio, 0.4840); assert.equal(p.clause, 'DG24 Sec. 5.5')
  const line = label => p.steps.find(s => s.label === label); const value = label => line(label).value
  near(value('b_{e}'), 48); near(value("b'"), 38); near(value("a'"), 50); near(value('p'), 70); near(value('δ'), 0.6857); near(value('t_{c}'), 31.443); near(value("α'"), 1.2193)
  // Every line of the model names its equation in the guide.
  assert.equal(line("b'").clause, 'DG24 Eq. 5-20'); assert.equal(line("a'").clause, 'DG24 Eq. 5-18'); assert.equal(line('a_{e}').clause, 'DG24 Eq. 5-19'); assert.equal(line('δ').clause, 'DG24 Eq. 5-22'); assert.equal(line('p').clause, 'DG24 Fig. 5-7'); assert.match(line('T_{avail}').clause, /DG24 Eq\. 5-14/)
  // Bolt shear: r_v = 10 kN; φr_nv = 84.82 kN; ratio = 0.118
  near(kN(of(r, 'boltShear').capacity), 84.823); near(of(r, 'boltShear').ratio, 0.1179)
  // Bearing on the end plate, t_p = 20, F_u = 450: e_min = min(a = 40; side (240 − 2·70)/2 = 50) = 40
  //   l_c = min(40 − 22/2; 70 − 22) = 29 mm; r_n = min(1.2·29·20·450; 2.4·20·20·450) = min(313.2; 432.0) = 313.2 kN
  //   φr_n = 234.9 kN; ratio = 10/234.9 = 0.043
  near(kN(of(r, 'bearing').capacity), 234.9); near(of(r, 'bearing').ratio, 0.0426)
  // Weld, case 2 governs: N_w = 300 kN (ends not finished to bear), R_w = √(300² + 60²) = 305.94 kN
  //   L_e = 2·(200 − 4·8) = 336 mm (flats of the two walls next to the bolt lines)
  //   R_n = 0.60·482·0.7071·10·336 = 687.1 kN; φR_n = 515.3 kN; ratio = 305.94/515.3 = 0.594
  const w = of(r, 'weld'); assert.equal(w.case, '2'); near(kN(w.demand), 305.941); near(kN(w.capacity), 515.33); near(w.ratio, 0.5937)
  // HSS wall at the weld: A_t = 336·8 = 2688 mm²
  //   tensile yielding (case 1, J4.1): 345·2688 = 927.4 kN; φ = 0.90: 834.6 kN; ratio = 280/834.6 = 0.336
  //   tensile rupture (case 1, J4.1): 450·2688 = 1209.6 kN; φ = 0.75: 907.2 kN; ratio = 280/907.2 = 0.309
  //   compressive yielding (case 2, J4.4): φ·345·2688 = 834.6 kN; ratio = 300/834.6 = 0.359
  near(kN(of(r, 'wall').capacity), 834.62); near(of(r, 'wall').ratio, 0.3355); assert.equal(of(r, 'wall').clause, 'J4.1'); assert.equal(of(r, 'wall').case, '1'); near(kN(of(r, 'wallRupture').capacity), 907.2); near(of(r, 'wallRupture').ratio, 0.3086)
  near(kN(of(r, 'wallCompression').capacity), 834.62); near(of(r, 'wallCompression').ratio, 0.3594); assert.equal(of(r, 'wallCompression').clause, 'J4.4'); assert.equal(of(r, 'wallCompression').case, '2')
  // End plate in shear round the wall: A_gv = 336·20 = 6720 mm²
  //   yielding: 0.60·345·6720 = 1391.0 kN, φ = 1.00; ratio = 280/1391.0 = 0.201
  //   rupture: 0.60·450·6720 = 1814.4 kN, φ = 0.75: 1360.8 kN; ratio = 280/1360.8 = 0.206
  near(kN(of(r, 'plateShear').capacity), 1391.04); near(of(r, 'plateShear').ratio, 0.2013); near(kN(of(r, 'plateShearRupture').capacity), 1360.8); near(of(r, 'plateShearRupture').ratio, 0.2058)
  assert.equal(r.governing.id, 'weld'); assert.equal(r.checks.length, 10)
  // Detailing: pitch 70 ≥ 8/3·20 = 53.3; edges 40 and 50 ≥ 26 (Table J3.4M); nut room b − w = 30 ≥ 20; fillet 10 ≥ 5 (Table J2.4, 8 mm wall).
  const rule = id => r.detail.find(d => d.id === id)
  near(rule('pitch').limit, 53.333); assert.equal(rule('edge-side').value, 50); assert.equal(rule('edge-a').limit, 26); assert.equal(rule('clearance').value, 30); assert.equal(rule('weld-min').limit, 5); assert.ok(r.detail.every(d => d.status === 'PASS'))
})

test('default case by hand, ASD', () => {
  const r = run({}, 'ASD')
  // Bolt: r_nt/Ω = 94.25 kN (J3.7 ASD: F'_nt = 1.3·600 − 2·600/360·31.83 = 673.9 > 600); ratio = 46.67/94.25 = 0.495
  near(kN(of(r, 'bolt').capacity), 94.248); near(of(r, 'bolt').ratio, 0.4951)
  // Prying: t_c = √(4·1.67·94248·38/(70·345)) = √990.6 = 31.47 mm; α' > 1
  //   T_avail = 94.25·(400/990.6)·1.6857 = 64.15 kN; ratio = 46.67/64.15 = 0.727
  near(kN(of(r, 'prying').capacity), 64.15); near(of(r, 'prying').ratio, 0.7275)
  // Shear 10/56.55 = 0.177; bearing 313.2/2 = 156.6 kN, 0.064
  near(of(r, 'boltShear').ratio, 0.1768); near(kN(of(r, 'bearing').capacity), 156.6)
  // Weld 687.1/2.00 = 343.6 kN; ratio = 305.94/343.6 = 0.891 (governs)
  near(kN(of(r, 'weld').capacity), 343.55); near(of(r, 'weld').ratio, 0.8905); assert.equal(r.governing.id, 'weld')
  // Wall: 927.4/1.67 = 555.3 kN (tension 280: 0.504; compression 300: 0.540); 1209.6/2.00 = 604.8 kN (0.463). Plate shear: 1391.0/1.50 = 927.4 kN (0.302); 1814.4/2.00 = 907.2 kN (0.309)
  near(kN(of(r, 'wall').capacity), 555.31); near(of(r, 'wall').ratio, 0.5042); near(of(r, 'wallCompression').ratio, 0.5402); near(kN(of(r, 'wallRupture').capacity), 604.8); near(kN(of(r, 'plateShear').capacity), 927.36); near(kN(of(r, 'plateShearRupture').capacity), 907.2)
})

test('tributary length p: plate side / bolts, not more than the pitch, 2b for a single bolt', () => {
  // The unit rule: 240/3 = 80 against a pitch of 70; 200/3 = 66.7 against 70; one bolt on 300 mm with b = 40: 2b = 80.
  near(tributary(240, 3, 70, 40).p, 70); near(tributary(200, 3, 70, 40).p, 66.667); near(tributary(300, 1, 0, 40).p, 80); near(tributary(60, 1, 0, 40).p, 60)
  for (const q of [tributary(240, 3, 70, 40), tributary(300, 1, 0, 40)]) near(evaluate(q.line), q.p, 1e-12)
  // Two bolts 54 mm apart on a plate of 300: the plate between and beside them is 54 mm per bolt, not 300/2 = 150.
  //   T_b = 280/4 = 70 kN; δ = 1 − 22/54 = 0.5926; t_c = √(4/0.9·141372·38/(54·345)) = √1281.6 = 35.80 mm
  //   α' = (1281.6/400 − 1)/(0.5926·1.76) = 2.11 > 1; T_avail = 141.37·(400/1281.6)·1.5926 = 70.27 kN; ratio = 0.996
  const a = run({ n1: 2, s1: 54, 'plate.w': 300 }, 'LRFD', [{ N: 280 }]); const pa = of(a, 'prying')
  near(pa.steps.find(s => s.label === 'p').value, 54); near(pa.steps.find(s => s.label === 't_{c}').value, 35.80); near(kN(pa.capacity), 70.27); near(pa.ratio, 0.9961)
  // ASD: t_c² = 4·1.67·94248·38/(54·345) = 1284.1; T_avail = 94.25·(400/1284.1)·1.5926 = 46.75 kN; 70/46.75 = 1.497, FAIL
  const aa = run({ n1: 2, s1: 54, 'plate.w': 300 }, 'ASD', [{ N: 280 }]); near(of(aa, 'prying').ratio, 1.497); assert.equal(aa.verdict, 'FAIL')
  // One bolt per line on a plate of 300: p = min(300; 2·40) = 80. T_b = 270/2 = 135 kN
  //   δ = 1 − 22/80 = 0.725; t_c = √(4/0.9·141372·38/(80·345)) = √865.1 = 29.41 mm; α' = (865.1/400 − 1)/(0.725·1.76) = 0.912
  //   T_avail = 141.37·(400/865.1)·(1 + 0.725·0.912) = 141.37·0.4624·1.6610 = 108.6 kN; ratio = 135/108.6 = 1.24, FAIL
  const b = run({ n1: 1, 'plate.w': 300 }, 'LRFD', [{ N: 270 }]); const pb = of(b, 'prying')
  near(pb.steps.find(s => s.label === 'p').value, 80); near(kN(pb.capacity), 108.55); near(pb.ratio, 1.2436); assert.equal(pb.status, 'FAIL'); assert.equal(b.verdict, 'FAIL')
  // A plate flush with the HSS (W_p = B = 200): p = 200/3 = 66.67 governs over the pitch.
  //   δ = 0.670; t_c = √(4/0.9·141372·38/(66.67·345)) = 32.22 mm; T_avail = 141.37·(20/32.22)²·1.670 = 90.97 kN
  const f = run({ 'plate.w': 200 }); near(of(f, 'prying').steps.find(s => s.label === 'p').value, 66.667); near(kN(of(f, 'prying').capacity), 90.97)
})

test('bolts beyond the HSS corners are outside Design Guide 24 Sections 5.5 and 5.6: review, both layouts', () => {
  // Two sides: (n_1 − 1)s_1 = 2·150 = 300 > B = 200.
  const two = run({ n1: 3, s1: 150, 'plate.w': 400 }); assert.equal(two.verdict, 'REVIEW'); const k = of(two, 'boltsOutside'); assert.equal(k.status, 'REVIEW'); assert.match(k.reason[1], /Sections 5\.5 and 5\.6/); assert.match(k.reason[1], /beyond the corners/)
  // Four sides: 3·80 = 240 > 200 on the sides B; 2·110 = 220 > 200 on the sides H.
  assert.equal(run({ layout: 'FOUR', n1: 4, s1: 80 }).verdict, 'REVIEW'); assert.equal(run({ layout: 'FOUR', n2: 3, s2: 110 }).verdict, 'REVIEW')
  // At the corner itself (2·100 = 200 = B) and inside it there is nothing to review.
  assert.equal(of(run({ s1: 100, 'plate.w': 300 }), 'boltsOutside'), undefined); assert.equal(of(run({}), 'boltsOutside'), undefined); assert.equal(of(run({ layout: 'FOUR' }), 'boltsOutside'), undefined)
})

test('bolts on four sides: b\' without the wall, p from the smaller side and the pitch, 0 < α\' < 1', () => {
  // 2·3 + 2·2 = 10 bolts; plate 360 × 360 (200 + 2·(40 + 40)); T_b = 280/10 = 28 kN
  //   b' = 40 − 10 = 30; a' = 50; ρ = 0.60
  //   p_1 = min(360/3; 70) = 70; p_2 = min(360/2; 70) = 70; p = 70; δ = 1 − 22/70 = 0.6857
  //   LRFD: t_c = √(4/0.9·141372·30/(70·345)) = √780.5 = 27.94 mm (Eq. 5-23a); α' = (780.5/400 − 1)/(0.6857·1.60) = 0.867
  //   T_avail = 141.37·(400/780.5)·(1 + 0.6857·0.867) = 141.37·0.5125·1.5946 = 115.53 kN; ratio = 28/115.53 = 0.2424
  const r = run({ layout: 'FOUR' }, 'LRFD'); const p = of(r, 'prying'); const line = label => p.steps.find(s => s.label === label)
  near(kN(p.demand), 28); near(kN(p.capacity), 115.53); near(p.ratio, 0.2424); near(line('p_{1}').value, 70); near(line('p_{2}').value, 70); near(line('p').value, 70); near(line("b'").value, 30); near(line("α'").value, 0.867, 2e-3)
  assert.equal(p.clause, 'DG24 Sec. 5.6'); assert.equal(line('t_{c}').clause, 'DG24 Eq. 5-23a'); assert.equal(line('T_{avail}').clause, 'DG24 Eq. 5-26a')
  // Whole perimeter: L_e = 2·(200 + 200) − (16 − 4π)·8 = 800 − 27.47 = 772.53 mm
  //   weld φR_n = 0.75·0.60·482·0.7071·10·772.53 = 1184.8 kN
  //   wall A_t = (772.53 − π·8)·8 = 5979 mm²; φ·345·5979 = 1856.5 kN
  near(kN(of(r, 'weld').capacity), 1184.84); near(kN(of(r, 'wall').capacity), 1856.5)
  // ASD: t_c² = 4·1.67·94248·30/(70·345) = 782.1; α' = (782.1/400 − 1)/1.0971 = 0.8707; T_avail = 94.25·0.5115·1.5970 = 76.98 kN
  const a = of(run({ layout: 'FOUR' }, 'ASD'), 'prying'); near(kN(a.capacity), 76.98); assert.equal(a.steps.find(s => s.label === 't_{c}').clause, 'DG24 Eq. 5-23b')
  // Bolts spread to the corners: the plate side / bolts of the guide governs. n_1 = n_2 = 2 at 190 mm: p = min(360/2; 190) = 180.
  near(of(run({ layout: 'FOUR', n1: 2, s1: 190, n2: 2, s2: 190 }), 'prying').steps.find(s => s.label === 'p').value, 180)
  // One bolt on each side: p = min(360; 2·40) = 80 on both sides.
  near(of(run({ layout: 'FOUR', n1: 1, n2: 1 }), 'prying').steps.find(s => s.label === 'p').value, 80)
  // The corner bolts and the layout: nearest bolts of two lines are √((140 − 70)² + (140 − 35)²) = 126.2 mm apart.
  const g = layoutOf(toInput(C, form({ layout: 'FOUR' }))); assert.equal(g.n, 10); near(g.corner, 126.194); assert.equal(g.points.length, 10)
})

test('the available tension form equals the printed equations of Design Guide 24', () => {
  const ctx = context({ method: 'LRFD' }); const Bc = 0.75 * rnt; const base = { T: 50e3, Bc, b: 40, a: 40, t: 8, p: 70, tp: 20, Fy: 345, d: 20, dh: 22 }
  // Section 5.6 (four sides), at the load T = T_avail of the module:
  //   Eq. 5-23a: t_min = √(4.44·T·b'/(pF_yp)); with T = φr_n it is t_c
  //   β = (φr_n/T − 1)/ρ; α' = 1 if β ≥ 1, else min(1; β/(δ(1 − β))); Eq. 5-26a: t_req = √(4.44·T·b'/(pF_yp(1 + δα'))) = t_p
  const t56 = (r, T, tp) => { const beta = (Bc / T - 1) / r.rho; const al = beta >= 1 ? 1 : Math.min(1, beta / (r.delta * (1 - beta))); return Math.sqrt(4.44 * T * r.b1 / (base.p * 345 * (1 + r.delta * al))) }
  for (const tp of [16, 20, 24, 27]) { const r = flangePrying(ctx, { ...base, tp, two: false }); assert.ok(r.alpha > 0); near(t56(r, r.Ta, tp), tp, 1e-3); assert.ok(t56(r, 1.05 * r.Ta, tp) > tp) }
  near(Math.sqrt(4.44 * Bc * 30 / (70 * 345)), flangePrying(ctx, { ...base, two: false }).tc, 1e-3)
  // Section 5.5 (two sides): K = 4b'/(F_yp·p) (Eq. 5-17), c = 0.9.
  //   Plate, Eq. 5-14 with α = 1: P/n = c·t_p²(1 + δ)/K. Thin plate (α' > 1): this is T_avail.
  const thin = flangePrying(ctx, { ...base, two: true }); const K = 4 * thin.b1 / (345 * 70); assert.ok(thin.alpha > 1); near(0.9 * 20 ** 2 * (1 + thin.delta) / K, thin.Ta, 1e-9)
  //   Bolt, Eq. 5-15 with Eq. 5-21 (the α printed there is δα; c added): δα = K·T/(c·t_p²) − 1; T_r = T(1 + (b'/a')·δα/(1 + δα)) = φr_n
  //   t_p = 26: α' = ((31.44/26)² − 1)/1.2069 = 0.383, the bolt governs and T_r at T_avail is exactly φr_n.
  for (const tp of [24, 26, 30]) { const r = flangePrying(ctx, { ...base, tp, two: true }); assert.ok(r.alpha > 0 && r.alpha < 1); const da = K * r.Ta / (0.9 * tp ** 2) - 1; near(r.Ta * (1 + r.rho * da / (1 + da)), Bc, 1e-9); near(da, r.delta * r.alpha, 1e-9) }
  // ASD, c = 1/1.67.
  const asd = context({ method: 'ASD' }); const Ba = rnt / 2; const r = flangePrying(asd, { ...base, Bc: Ba, tp: 26, two: true }); const da = K * r.Ta * 1.67 / 26 ** 2 - 1; near(r.Ta * (1 + r.rho * da / (1 + da)), Ba, 1e-9)
  // Section 5.4 (round), HSS 219.1 × 8, b = a = 40, with the printed equations and r_1 = D/2 + 2b (Eq. 5-11):
  //   Eq. 5-5: t_p = √(2P/(c·F_yp·π·f_3)) so P = c·F_yp·π·f_3·t_p²/2; Eq. 5-6: n = P/R_c·[1 − 1/f_3 + 1/(f_3·ln(r_1/r_2))]
  const m = roundFlange({ D: 219.1, t: 8, b: 40, a: 40 }); near(m.r1, 219.1 / 2 + 2 * 40, 1e-12)
  const round = run({ shape: 'ROUND' }, 'LRFD', [{ N: 280 }]); near(of(round, 'plate').capacity, 0.9 * 345 * Math.PI * m.f3 * 20 ** 2 / 2, 1e-9); near(of(round, 'bolt').demand, 280e3 / 8 * (1 - 1 / m.f3 + 1 / (m.f3 * Math.log(189.55 / 149.55))), 1e-9)
  //   Eq. 5-7: w = P√2/(φ·0.60·F_EXX·π·D) = 280000·1.4142/(0.75·0.6·482·π·219.1) = 2.65 mm, the J2.4 check of the module.
  near(of(round, 'weld').ratio * 10, 280e3 * Math.SQRT2 / (0.75 * 0.6 * 482 * Math.PI * 219.1), 1e-3); near(of(round, 'weld').ratio * 10, 2.652)
})

test('prying model: thick plate has no prying, the wall term belongs to two-sided plates only, a is capped at 1.25b', () => {
  const ctx = context({ method: 'LRFD' }); const base = { T: 50e3, Bc: 0.75 * rnt, b: 40, a: 40, t: 8, p: 66.667, tp: 20, Fy: 345, d: 20, dh: 22 }
  // p = 66.667 mm here (a plate of 200 with 3 bolts). t_p = 40 > t_c = 32.22: α' < 0 and the bolt strength is available in full.
  const thick = flangePrying(ctx, { ...base, tp: 40, two: true }); assert.ok(thick.alpha < 0); near(thick.Ta, 0.75 * rnt)
  // Four sides: b' = 30, t_c = √(4/0.9·141372·30/(66.667·345)) = 28.63 mm, α' = ((28.63/20)² − 1)/(0.67·1.6) = 0.979
  //   T_avail = 141.37·(20/28.63)²·(1 + 0.67·0.979) = 141.37·0.4880·1.6557 = 114.2 kN, more than the 90.97 kN of the two-sided plate.
  const four = flangePrying(ctx, { ...base, two: false }); near(four.b1, 30); near(four.tc, 28.63); near(four.alpha, 0.9786, 2e-3); near(kN(four.Ta), 114.2, 2e-3)
  const two = flangePrying(ctx, { ...base, two: true }); near(two.b1, 38); near(kN(two.Ta), 90.97); assert.ok(two.alpha > 1)
  // a = 80 counts as 1.25·40 = 50 only: a' = 60.
  const long = flangePrying(ctx, { ...base, a: 80, two: true }); near(long.ae, 50); near(long.a1, 60)
  for (const r of [thick, four, two, long]) for (const s of r.steps) near(evaluate(s), s.value, 1e-9)
  // In the calculator a thick plate makes the prying check equal to the plain bolt check.
  const r = run({ 'plate.t': 40 }); near(of(r, 'prying').ratio, of(r, 'bolt').ratio)
})

test('round HSS 219.1 × 8 with 8 M20 on a circle: Design Guide 24 Section 5.4 by hand', () => {
  // r_3 = (219.1 − 8)/2 = 105.55; r_2 = 109.55 + 40 = 149.55; r_1 = 149.55 + min(40; 40) = 189.55
  // k_1 = ln(149.55/105.55) = 0.3485; k_3 = 2.3485; f_3 = (2.3485 + √(2.3485² − 4·0.3485))/(2·0.3485) = (2.3485 + 2.0301)/0.6969 = 6.283
  // k_2 = ln(189.55/149.55) = 0.2370; K_p = 1 − 1/6.283 + 1/(6.283·0.2370) = 1 − 0.1592 + 0.6715 = 1.5124
  const m = roundFlange({ D: 219.1, t: 8, b: 40, a: 40 })
  near(m.r3, 105.55); near(m.r2, 149.55); near(m.r1, 189.55); near(m.k1, 0.34845); near(m.k1, Math.log(149.55 / 105.55), 1e-12); near(m.f3, 6.283); near(m.k2, 0.23703); near(m.K, 1.5124)
  // A larger edge distance than b is not counted; a smaller one raises the prying.
  near(roundFlange({ D: 219.1, t: 8, b: 40, a: 70 }).K, m.K, 1e-12); assert.ok(roundFlange({ D: 219.1, t: 8, b: 40, a: 30 }).K > m.K)
  const r = run({ shape: 'ROUND' }, 'LRFD')
  // Bolt: T_b = 280·1.5124/8 = 52.93 kN; φr_n = 141.37 kN; ratio = 0.374
  near(kN(of(r, 'bolt').demand), 52.93); near(of(r, 'bolt').ratio, 0.3744); assert.equal(of(r, 'prying'), undefined)
  // Plate: R_n = 345·π·6.283·20²/2 = 1362.0 kN; φ = 0.90: 1225.8 kN; ratio = 280/1225.8 = 0.228
  near(kN(of(r, 'plate').capacity), 1225.77); near(of(r, 'plate').ratio, 0.2284)
  // Weld L_e = π·219.1 = 688.3 mm: φR_n = 0.75·204.49·10·688.3 = 1055.7 kN. Wall A_e = π·(219.1 − 8)·8 = 5305.5 mm²: 0.9·345·5305.5 = 1647.4 kN
  near(kN(of(r, 'weld').capacity), 1055.69); near(kN(of(r, 'wall').capacity), 1647.36)
  // Bearing: l_c = min(40 − 11; chord 2·149.55·sin(22.5°) − 22 = 92.46) = 29: r_n = min(1.2·29·20·450; 432) = 313.2 kN; φ: 234.9 kN
  near(kN(of(r, 'bearing').capacity), 234.9)
  // The guide sizes the weld for the load only (Eq. 5-7): no rule asks for a weld that develops the wall, and a lightly
  // loaded splice with a 10 mm fillet passes. LRFD ratios are at most 0.374; ASD: plate 1362.0/1.67 = 815.6 kN; bolt 52.93/94.25 = 0.562.
  assert.equal(r.detail.find(k => k.id === 'develop'), undefined); assert.ok(r.detail.every(k => k.status === 'PASS')); assert.equal(r.verdict, 'PASS'); near(r.governing.ratio, 0.3744)
  const a = run({ shape: 'ROUND' }, 'ASD'); assert.equal(a.verdict, 'PASS'); near(kN(of(a, 'plate').capacity), 815.55); near(of(a, 'bolt').ratio, 0.5616)
  // The directional increase changes the weld check only when V = 0, and nothing else depends on it.
  const dir = run({ shape: 'ROUND', 'weld.dir': 'YES' }); assert.equal(dir.verdict, 'PASS'); near(kN(of(dir, 'weld').capacity), 1055.69); assert.deepEqual(dir.detail.map(k => [k.id, k.limit]), r.detail.map(k => [k.id, k.limit]))
  assert.ok(r.notes.some(n => /Section 5\.4/.test(n[1]) && /Eq\. 5-7/.test(n[1]) && /not verified against an original/.test(n[1])))
  assert.ok(r.notes.some(n => /Igarashi/.test(n[1])))
})

test('bolt tension is reduced by shear, J3.7', () => {
  // V = 600 kN on 6 bolts: r_v = 100 kN, above φr_nv = 84.82 kN. f_rv = 100000/314.16 = 318.3 MPa
  //   LRFD: F'_nt = 1.3·600 − 600/(0.75·360)·318.3 = 780 − 707.4 = 72.6 MPa; φr_n = 0.75·72.6·314.16 = 17.11 kN
  const r = run({}, 'LRFD', [{ N: 60, V: 600 }])
  near(kN(of(r, 'bolt').capacity), 17.11, 2e-3); assert.equal(of(r, 'boltShear').status, 'FAIL'); near(of(r, 'boltShear').ratio, 100 / 84.823)
  // The prying check starts from the reduced B: t_c = √(4/0.9·17110·38/(70·345)) = 10.94 mm < 20, no prying, T_avail = B.
  near(kN(of(r, 'prying').capacity), 17.11, 2e-3); near(of(r, 'prying').ratio, 10 / 17.11, 2e-3)
  // ASD: V = 300: f_rv = 159.15; F'_nt = 780 − 2·600/360·159.15 = 249.5 MPa; r_n/Ω = 249.5·314.16/2 = 39.19 kN
  near(kN(of(run({}, 'ASD', [{ N: 60, V: 300 }]), 'bolt').capacity), 39.19, 2e-3)
})

test('compression: half of the force as joint tension, weld for all of it unless the ends bear', () => {
  // P_c = 300 kN, no shear. T_j = 150 kN: T_b = 25 kN; ratio prying = 25/96.42 = 0.259
  const r = run({}, 'LRFD', [{ N: -300 }])
  near(kN(of(r, 'bolt').demand), 25); near(of(r, 'prying').ratio, 25 / 96.42); assert.equal(of(r, 'bolt').steps[0].clause, 'J1.4(2)(i)'); assert.equal(of(r, 'bolt').clause, 'J3.6')
  // Ends not finished to bear: the weld and the wall carry all of P_c in compression (J4.4: 300/834.6 = 0.359); no tension in the wall.
  near(kN(of(r, 'weld').demand), 300); assert.equal(of(r, 'wall'), undefined); assert.equal(of(r, 'wallRupture'), undefined); assert.equal(of(r, 'contact'), undefined); near(kN(of(r, 'plateShear').demand), 150)
  near(kN(of(r, 'wallCompression').demand), 300); near(of(r, 'wallCompression').ratio, 0.3594)
  // Finished to bear, P_c = 300 kN with V = 60 kN: weld for √(150² + 60²) = 161.55 kN.
  //   wall in tension for the notional 0.5P_c = 150 kN (J1.4(2)(i), J4.1): yielding 150/834.6 = 0.180; rupture 150/907.2 = 0.165
  //   wall in compression for all of P_c (J4.4): 300/834.6 = 0.359
  //   bearing J7: R_n = 1.8·345·2688 = 1669.2 kN; φ = 0.75: 1251.9 kN; ratio = 300/1251.9 = 0.240
  const b = run({ bear: true }, 'LRFD', [{ N: -300, V: 60 }])
  near(kN(of(b, 'weld').demand), 161.555); near(kN(of(b, 'wall').demand), 150); near(of(b, 'wall').ratio, 0.1797); assert.equal(of(b, 'wall').clause, 'J4.1'); assert.match(of(b, 'wall').label[1], /: tensile yielding of the wall/); assert.equal(of(b, 'wall').steps[0].clause, 'J1.4(2)(i)')
  near(kN(of(b, 'wallRupture').demand), 150); near(of(b, 'wallRupture').ratio, 0.1653); near(kN(of(b, 'wallCompression').demand), 300); near(of(b, 'wallCompression').ratio, 0.3594); assert.equal(of(b, 'wallCompression').clause, 'J4.4'); assert.match(of(b, 'wallCompression').label[1], /: compressive yielding of the wall/)
  near(kN(of(b, 'contact').capacity), 1251.94); near(of(b, 'contact').ratio, 0.2396); assert.equal(of(b, 'contact').clause, 'J7')
  // ASD bearing: 1669.2/2.00 = 834.6 kN
  near(kN(of(run({ bear: true }, 'ASD', [{ N: -300 }]), 'contact').capacity), 834.62)
  assert.ok(r.notes.some(n => /J1\.4\(2\)\(i\)/.test(n[1])) && b.notes.some(n => /finished to bear/.test(n[1])))
})

test('weld options: directional increase only without shear, whole perimeter, groove weld', () => {
  // T = 280 kN alone, increase chosen: k = 1 + 0.5·sin^1.5(90°) = 1.5; φR_n = 1.5·515.33 = 773.0 kN
  const up = run({ 'weld.dir': 'YES' }, 'LRFD', [{ N: 280 }]); near(kN(of(up, 'weld').capacity), 772.995)
  // With shear the increase is dropped and a note says so.
  const no = run({ 'weld.dir': 'YES' }, 'LRFD', [{ N: 280, V: 60 }]); near(kN(of(no, 'weld').capacity), 515.33); assert.ok(no.notes.some(n => /directional increase is not applied/.test(n[1])))
  // Whole perimeter for a two-sided plate that projects 20 mm beyond the walls H (240 ≥ 200 + 2·10): L_e = 772.53 mm as for four sides.
  near(kN(of(run({ 'weld.eff': 'ALL' }), 'weld').capacity), 1184.84)
  // A plate flush with the walls H (W_p = B = 200) leaves no shelf: no fillet there, the whole perimeter cannot be chosen,
  // and with the two walls B the length is 2·(200 − 32) = 336 mm (φR_n = 515.3 kN); a note says where the weld is.
  assert.deepEqual(run({ 'plate.w': 200, 'weld.eff': 'ALL' }).missing, ['plate.w']); assert.deepEqual(run({ 'plate.w': 219, 'weld.eff': 'ALL' }).missing, ['plate.w']); assert.equal(run({ 'plate.w': 220, 'weld.eff': 'ALL' }).status, 'COMPUTED')
  const flush = run({ 'plate.w': 200 }); assert.equal(flush.verdict, 'PASS'); near(kN(of(flush, 'weld').capacity), 515.33); assert.ok(flush.notes.some(n => /two walls B only/.test(n[1]))); assert.ok(!run({}).notes.some(n => /two walls B only/.test(n[1])))
  assert.equal(sideFillet(toInput(C, form({ 'plate.w': 200 }))), false); assert.equal(sideFillet(toInput(C, form({}))), true); assert.equal(sideFillet(toInput(C, form({ layout: 'FOUR' }))), true)
  // A groove weld needs no shelf: the whole perimeter stays available on a flush plate.
  assert.equal(run({ 'plate.w': 200, 'weld.eff': 'ALL', 'weld.kind': 'CJP' }).status, 'COMPUTED')
  // Groove weld: no weld check and no weld rules, the wall check stays; the nut room is b itself.
  const g = run({ 'weld.kind': 'CJP' }); assert.equal(of(g, 'weld'), undefined); assert.ok(of(g, 'wall')); assert.ok(!g.detail.some(d => d.id.startsWith('weld'))); assert.equal(g.detail.find(d => d.id === 'clearance').value, 40); assert.ok(g.notes.some(n => /Table J2\.5/.test(n[1])))
  // Shear alone: the weld carries V, no tension checks.
  const v = run({}, 'LRFD', [{ V: 80 }]); near(kN(of(v, 'weld').demand), 80); assert.equal(of(v, 'bolt'), undefined); assert.equal(of(v, 'prying'), undefined); assert.ok(of(v, 'boltShear') && of(v, 'bearing'))
})

test('geometry that cannot be built is reported by field', () => {
  const errors = change => { const r = run(change); assert.equal(r.status, 'INPUT_REQUIRED', JSON.stringify(change)); return r.missing }
  assert.deepEqual(errors({ b: 15 }), ['b']) // hole edge 15 − 11 = 4 mm inside a 10 mm fillet
  assert.deepEqual(errors({ a: 10 }), ['a']) // the hole breaks the plate edge
  assert.deepEqual(errors({ s1: 110 }), ['s1']) // 2·110 + 22 > 240: bolts off the plate
  assert.deepEqual(errors({ s1: 15 }), ['s1']) // holes overlap
  assert.deepEqual(errors({ 'plate.w': 150 }), ['plate.w', 's1']) // plate narrower than the HSS
  assert.deepEqual(errors({ 'chord.t': 60 }), ['chord.t'])
  assert.deepEqual(errors({ layout: 'FOUR', n1: 4, s1: 90, n2: 4, s2: 90 }), ['s1', 's2']) // corner bolts 7 mm apart
  assert.deepEqual(errors({ layout: 'FOUR', n2: 5, s2: 90 }), ['s2']) // 4·90 + 22 > 360
  assert.deepEqual(errors({ shape: 'ROUND', 'chord.D': 100, n: 36 }), ['n']) // chord 2·90·sin(5°) = 15.7 mm < 22
  assert.deepEqual(errors({ shape: 'ROUND', 'chord.t': 120 }), ['chord.t'])
  // The groove weld needs no room for a fillet: b = 15 still clears the hole (15 − 11 > 0), but the nut rule fails.
  const g = run({ b: 15, 'weld.kind': 'CJP' }); assert.equal(g.status, 'COMPUTED'); assert.equal(g.detail.find(d => d.id === 'clearance').status, 'FAIL')
  // Empty fields that are shown are asked for; hidden ones are not.
  assert.deepEqual(run({ 'plate.t': null }).missing, ['plate.t']); assert.equal(run({ 'chord.D': null, n: null, n2: null, s2: null }).status, 'COMPUTED'); assert.equal(run({ shape: 'ROUND', 'chord.H': null, 'chord.B': null, 'plate.w': null, n1: null, s1: null }).status, 'COMPUTED')
  assert.equal(run({ n1: 1, s1: null, 'plate.w': 200 }).status, 'COMPUTED'); assert.equal(run({ 'weld.kind': 'CJP', 'weld.w': null, 'weld.Fexx': null }).status, 'COMPUTED')
})

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
function inspect(f, name) {
  const r = compute(C, f); assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason); assert.ok(GROUP_TEXT[k.group], k.group)
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); for (const n of r.notes) assert.ok(!/—/.test(n.join(' ')))
  const fig = C.figure(toInput(C, f), r, false); assert.ok(fig.shapes.length > 3 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(fig.shapes)), `${name}: figure`); fig.shapes.forEach(s => english(s[2]))
  return r
}
test('every option, both methods, all editions: printed lines equal the values, texts are bilingual', () => {
  english(C.title); english(C.scope); english(C.basis); for (const s of C.sections) { english(s.title); for (const f of s.fields) { english(f.label); assert.ok(f.label[0] && f.label[1]); for (const o of f.options ?? []) english(o[2]) } }
  for (const method of ['LRFD', 'ASD']) {
    const base = form({}, method)
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const shape of [{}, { layout: 'FOUR' }, { shape: 'ROUND' }]) for (const f of fieldsOf(C)) {
      const start = form(shape, method)
      if (f.kind === 'select') for (const [v] of f.options) { const x = structuredClone(start); write(x, f.key, v); inspect(x, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const x = structuredClone(start); write(x, f.key, !f.value); inspect(x, `${method} ${f.key}`) }
      if (f.kind === 'num') { const x = structuredClone(start); write(x, f.key, null); if (!f.show || f.show(x)) assert.equal(compute(C, x).status, 'INPUT_REQUIRED', `${f.key} empty`) }
      for (const [k] of C.loads) for (const v of [-50, 0, 80]) { const x = structuredClone(start); x.cases[0][k] = v; inspect(x, `${method} ${k}=${v}`) }
    }
  }
  // Twice the load never lowers a utilisation.
  for (const shape of [{}, { layout: 'FOUR' }, { shape: 'ROUND' }, { bear: true }]) {
    const one = compute(C, form(shape)); const f = form(shape); for (const c of f.cases) for (const [k] of C.loads) c[k] *= 2
    const two = compute(C, f); for (const k of one.checks) { const q = two.checks.find(x => x.id === k.id); assert.ok(q && q.ratio >= k.ratio - 1e-9, k.id) }
  }
  assert.ok(fieldsOf(C).every(f => read(defaults(C), f.key) !== undefined))
})

test('the 2D figure follows the dimensions', () => {
  const texts = change => C.figure(toInput(C, form(change)), null, false).shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | ')
  assert.match(texts({}), /H = 200/); assert.match(texts({}), /b = 40/); assert.match(texts({}), /W_\{p\} = 240/); assert.match(texts({ 'plate.w': 200 }), /w = 10 \(two walls B\)/); assert.doesNotMatch(texts({}), /two walls/); assert.match(texts({}), /6 M20/); assert.match(texts({ shape: 'ROUND' }), /D = 219\.1/); assert.match(texts({ shape: 'ROUND' }), /D_\{p\} = 379\.1/); assert.match(texts({ layout: 'FOUR' }), /10 M20/)
  const bolts = change => C.figure(toInput(C, form(change)), null, true).shapes.filter(s => s[0] === 'circle' && s[1].fill === '#b0673a').length
  assert.equal(bolts({}), 6); assert.equal(bolts({ layout: 'FOUR' }), 10); assert.equal(bolts({ shape: 'ROUND', n: 12 }), 12)
  // Empty hidden fields leave no invalid number.
  for (const change of [{ shape: 'ROUND', 'chord.H': null, 'chord.B': null, 'plate.w': null, n1: null, s1: null, n2: null, s2: null }, { 'chord.D': null, n: null, n2: null, s2: null }, { n1: 1, s1: null }, { 'weld.kind': 'CJP', 'weld.w': null }]) assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(C.figure(toInput(C, form(change)), null, false).shapes)), JSON.stringify(change))
})

test('the 3D model draws finite shapes in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change, vi = false) => model3d(toInput(C, form(change)), vi)[0]
  const options = [{}, { layout: 'FOUR' }, { shape: 'ROUND' }, { 'weld.kind': 'CJP' }, { shape: 'ROUND', n: 12, 'chord.D': 323.9 }, { n1: 1, s1: null }, { shape: 'ROUND', 'chord.H': null, 'chord.B': null, 'plate.w': null, n1: null, s1: null, n2: null, s2: null }, { 'chord.D': null, n: null, n2: null, s2: null }, { 'chord.t': 100 }, { 'weld.kind': 'CJP', 'weld.w': null }]
  for (const change of options) for (const vi of [true, false]) {
    const model = modelOf(change, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length > 0 && model.scene.legend.length > 0, JSON.stringify(change))
    assert.ok(!/NaN|undefined|null|Infinity/.test(model.scene.legend.join()), model.scene.legend.join()); if (!vi) model.scene.legend.forEach(english)
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), `${JSON.stringify(change)} ${JSON.stringify(view)}`)
      const texts = f.shapes.filter(s => s[0] === 'text'); assert.ok(texts.length > 0 && texts.every(s => s[1]['font-size'] === 14))
    }
  }
  const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  const faces = change => modelOf(change).scene.items.filter(i => i.fill).length
  // The plates span H + 2(b + a) vertically and W_p across; the member runs along x.
  assert.equal(Math.round(extent(modelOf({}).scene, 2)), 360); assert.equal(Math.round(extent(modelOf({}).scene, 1)), 240); assert.equal(Math.round(extent(modelOf({ b: 60 }).scene, 2)), 400); assert.equal(Math.round(extent(modelOf({ shape: 'ROUND' }).scene, 2)), 379)
  assert.ok(extent(modelOf({}).scene, 0) > 2 * 240)
  // Each bolt is three hexagonal prisms of eight faces.
  assert.equal(faces({ n1: 4, s1: 50 }) - faces({}), 2 * 24); assert.equal(faces({ layout: 'FOUR' }) - faces({}), 4 * 24); assert.equal(faces({ shape: 'ROUND', n: 10 }) - faces({ shape: 'ROUND' }), 2 * 24)
  // Fillets are red lines; a groove weld draws none.
  const red = change => modelOf(change).scene.items.filter(i => i.line && i.color === '#c0392b').length
  assert.equal(red({}), 8); assert.equal(red({ 'weld.kind': 'CJP' }), 0); assert.equal(red({ shape: 'ROUND' }), 48); assert.equal(red({ layout: 'FOUR' }), 8)
  // A plate flush with the walls H has welds on the two walls B only: two lines on each plate, and the legend says so.
  assert.equal(red({ 'plate.w': 200 }), 4); assert.match(modelOf({ 'plate.w': 200 }).scene.legend.join(' '), /fillet on the two walls B 10/); assert.match(modelOf({}).scene.legend.join(' '), /fillet all round 10/)
  assert.match(modelOf({}, true).scene.legend.join(' '), /bản bích/); assert.match(modelOf({}).scene.legend.join(' '), /2 end plates 240 × 360 × 20/)
})

test('the report is complete in Vietnamese and English', () => {
  for (const change of [{}, { layout: 'FOUR' }, { shape: 'ROUND' }, { bear: true }]) for (const method of ['LRFD', 'ASD']) for (const locale of ['vi', 'en']) {
    const report = buildModuleReport({ calculator: C, form: form(change, method), locale }); const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${JSON.stringify(change)} ${method} ${locale}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
  }
  const en = buildModuleReport({ calculator: C, form: defaults(C), locale: 'en' })
  const refs = JSON.stringify(en.blocks.find(b => b.heading === 'References')); assert.match(refs, /360-10/); assert.match(refs, /Design Guide 24/); assert.doesNotMatch(refs, /Manual|Design Guide 1,|318|341|358/)
  // The guide was read: no text calls it unavailable or taken from secondary sources, and the notes name its sections.
  for (const change of [{}, { layout: 'FOUR' }, { shape: 'ROUND' }]) { const text = JSON.stringify(buildModuleReport({ calculator: C, form: form(change), locale: 'en' })); assert.doesNotMatch(text, /taken from (public )?secondary sources|not available/); assert.match(text, /checked against the guide/); assert.match(text, /DG24 Eq\. 5-/) }
  assert.match(JSON.stringify(en), /Sections 5\.4 to 5\.6/)
  assert.equal(buildModuleReport({ calculator: C, form: defaults(C), locale: 'vi' }).title, 'Thuyết minh: Nối thanh HSS bằng bản bích bu lông')
})
