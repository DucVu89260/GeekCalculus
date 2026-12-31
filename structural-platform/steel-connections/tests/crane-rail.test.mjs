/**
 * Crane rail fastening to the runway girder: hand calculations of every limit state of the default case and of the
 * main branches, LRFD and ASD, geometry errors, drawings and report.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { RAILS, clipForces, craneRail, flangeStrip, hookForces, model3d, railRing, spread, twist } from '../modules/crane-rail.mjs'
import { GROUP_TEXT, buildModuleReport, groupsOf } from '../../frontend/vue/src/connections/module-report.js'

const C = craneRail
const form = (change = {}, method = 'LRFD', cases = null) => { const f = defaults(C); f.method = method; for (const [k, v] of Object.entries(change)) write(f, k, v); if (cases) f.cases = cases.map((c, i) => ({ name: String(i + 1), P: 0, H: 0, L: 0, q: 0, ...c })); return f }
const run = (change, method, cases) => compute(C, form(change, method, cases))
const of = (r, id) => r.checks.find(k => k.id === id)
const rule = (r, id) => r.detail.find(k => k.id === id)
const stepOf = (k, label) => k.steps.find(s => s.label === label)
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`)
const kN = v => v / 1000

// Default case. Rail DIN 536 A65: h_r = 75, b_r = 175, e = 5. Clips at s = 600 with 2 M20 grade 8.8 (threads in the
// shear plane, standard holes 22 mm) at p = 70, gage g = 240; clip 150 long, 20 thick, a_n = 50, a_h = 40, h_c = 10.
// Girder 700 × 320 × 22 × 12, k = 32, F_y = 345, F_u = 450, fillets 10 mm each side, F_EXX = 482. Wheel 2000 from the end.
// Case 1: P = 380 kN, H = 20 kN, L = 20 kN, q = 300 N/mm. Case 2: P = 250 kN, H = 60 kN, L = 25 kN, q = 200 N/mm.
//   A_b = π·20²/4 = 314.16 mm²; F_nt = 0.75·800 = 600 MPa; F_nv = 0.450·800 = 360 MPa
//   r_nt = 600·314.16 = 188.50 kN: φr_nt = 141.37 kN, r_nt/Ω = 94.25 kN
//   r_nv = 360·314.16 = 113.10 kN: φr_nv = 84.82 kN, r_nv/Ω = 56.55 kN
const Ab = Math.PI * 100

test('defaults: computed and passing in LRFD and ASD with a realistic utilisation', () => {
  for (const method of ['LRFD', 'ASD']) {
    const r = run({}, method)
    assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS', JSON.stringify([...r.checks, ...r.detail].filter(k => k.status !== 'PASS').map(k => k.id)))
    assert.ok(r.governing.ratio >= 0.4 && r.governing.ratio <= 0.95, `${method} ${r.governing.ratio}`); assert.equal(r.governing.id, method === 'LRFD' ? 'flangeWheel' : 'webBending')
    assert.ok(groupsOf(r).every(g => GROUP_TEXT[g]))
    assert.deepEqual(r.checks.map(k => k.id), ['boltShear', 'boltTension', 'flangeBearing', 'clipBearing', 'flangePrying', 'webYield', 'webCrippling', 'webBending', 'flangeWheel', 'weld', 'webBase'])
  }
  assert.equal(C.id, 'crane_rail_attachment')
  // The rail chosen in the list fills height and base width.
  assert.equal(read(defaults(C), 'rail.h'), 75); assert.equal(read(defaults(C), 'rail.b'), 175)
  for (const r of RAILS) { const f = fieldsOf(C).find(k => k.key === 'rail.type').fill(r.key); assert.deepEqual(f, { 'rail.h': r.h, 'rail.b': r.b }); assert.ok(r.h >= 55 && r.h <= 152.4 && r.b >= 125 && r.b <= 220) }
  assert.equal(fieldsOf(C).find(k => k.key === 'rail.type').fill(''), null)
})

test('default case: clips and clip bolts by hand, LRFD', () => {
  const r = run({}, 'LRFD')
  // Case 2 governs the clips (H = 60 kN, L = 25 kN). One clip takes the side thrust: H_c = 60/1 = 60 kN
  //   V_t = 60/2 = 30 kN; V_l = 25/(4·2) = 3.125 kN; V_b = √(30² + 3.125²) = 30.162 kN
  // Bolt shear, J3.6: ratio = 30.162/84.82 = 0.3556
  const s = of(r, 'boltShear'); assert.equal(s.case, '2'); near(kN(s.demand), 30.162); near(kN(s.capacity), 84.823); near(s.ratio, 0.3556); assert.equal(s.clause, 'J3.6')
  near(kN(stepOf(s, 'H_{c}').value), 60); near(kN(stepOf(s, 'V_{t}').value), 30); near(kN(stepOf(s, 'V_{l}').value), 3.125)
  // Overturning of the rail: M_o = 60·75 = 4500 kN·mm < M_s = 250·175/2 = 21875 kN·mm, so U = 0
  // Clip about its heel: T_b = H_c·h_c/(n_b·a_h) = 60·10/(2·40) = 7.5 kN
  // J3.7: f_rv = 30162/314.16 = 96.01 MPa; F'_nt = 1.3·600 − 600/(0.75·360)·96.01 = 780 − 213.35 = 566.65 MPa
  //   r_n = 566.65·314.16 = 178.02 kN; φr_n = 133.51 kN; ratio = 7.5/133.51 = 0.0562
  const t = of(r, 'boltTension'); assert.equal(t.case, '2'); near(kN(t.demand), 7.5); near(kN(t.capacity), 133.51); near(t.ratio, 0.05617); assert.equal(t.clause, 'J3.7')
  near(stepOf(t, 'U').value, 0); near(stepOf(t, 'M_{o}').value, 4.5e6); near(stepOf(t, 'M_{s}').value, 21.875e6); near(stepOf(t, "F'_{nt}").value, 566.65)
  near(kN(t.capacity), kN(0.75 * (780 - 600 / (0.75 * 360) * 30162 / Ab) * Ab), 1e-4)
  // Girder flange at the bolt, J3.10: edge (320 − 240)/2 = 40; l_c = min(40 − 11; 70 − 22) = 29 mm
  //   r_n = min(1.2·29·22·450; 2.4·20·22·450) = min(344.52; 475.2) = 344.52 kN; φr_n = 258.39 kN; ratio = 30.162/258.39 = 0.1167
  const fb = of(r, 'flangeBearing'); near(stepOf(fb, 'l_{c}').value, 29); near(kN(fb.capacity), 258.39); near(fb.ratio, 0.1167); assert.equal(fb.group, 'flange')
  // Clip at the bolt: l_c = min(50 − 11; (150 − 70)/2 − 11; 70 − 22) = min(39; 29; 48) = 29 mm
  //   r_n = 1.2·29·20·450 = 313.2 kN; φr_n = 234.9 kN; ratio = 30.162/234.9 = 0.1284
  const cb = of(r, 'clipBearing'); near(stepOf(cb, 'l_{c}').value, 29); near(kN(cb.capacity), 234.9); near(cb.ratio, 0.1284)
  // Flange bending under the bolt tension, prying of AISC Manual Part 9 with the flange as a tee on the web:
  //   b = (240 − 12)/2 = 114; a = 40; p = min(70; 2·114; 600) = 70; b' = 114 − 10 = 104; a' = min(40; 142.5) + 10 = 50
  //   ρ = 2.08; δ = 1 − 22/70 = 0.6857; B = 133.51 kN (available tension with the shear)
  //   t_c = √(4/0.9 · 133514 · 104/(70·450)) = √1959.1 = 44.26 mm; α' = ((44.26/22)² − 1)/(0.6857·3.08) = 1.443 > 1
  //   T_avail = 133.51·(22/44.26)²·(1 + 0.6857) = 133.51·0.24705·1.6857 = 55.60 kN; ratio = 7.5/55.60 = 0.1349
  const p = of(r, 'flangePrying'); near(kN(p.capacity), 55.60); near(p.ratio, 0.1349); assert.equal(p.clause, 'AISC Manual Part 9'); assert.equal(p.case, '2')
  near(stepOf(p, 'b').value, 114); near(stepOf(p, 'a').value, 40); near(stepOf(p, 'p').value, 70); near(stepOf(p, "b'").value, 104); near(stepOf(p, "a'").value, 50); near(stepOf(p, 't_{c}').value, 44.26); near(stepOf(p, "α'").value, 1.443)
  // Detailing: pitch 70 ≥ 8/3·20 = 53.3; edges 40, 50, 40, 40 ≥ 26 (Table J3.4M); spacing 600 ≤ 915 (3 ft, Design Guide 7);
  //   eccentricity 5 ≤ 0.75·12 = 9 (Design Guide 7, Section 19); fillet 10 ≥ 5 (Table J2.4, thinner part 12)
  near(rule(r, 'pitch').limit, 53.333); for (const id of ['edge-flange', 'edge-front', 'edge-heel', 'edge-end']) assert.equal(rule(r, id).limit, 26)
  assert.equal(rule(r, 'edge-flange').value, 40); assert.equal(rule(r, 'edge-front').value, 50); assert.equal(rule(r, 'edge-end').value, 40)
  assert.equal(rule(r, 'spacing').limit, 915); assert.match(rule(r, 'spacing').clause, /Design Guide 7, 18\.7\.5/)
  assert.equal(rule(r, 'eccentricity').limit, 9); assert.match(rule(r, 'eccentricity').clause, /Design Guide 7, Section 19/); assert.equal(rule(r, 'weld-min').limit, 5)
  assert.ok(r.detail.every(d => d.status === 'PASS'))
})

test('default case: girder web and web to flange weld under the wheel by hand, LRFD', () => {
  const r = run({}, 'LRFD')
  // Case 1 governs (P = 380 kN). 45° spread from the rail head, both sides, wheel 2000 mm from the end:
  //   l_b = min(2·75; 75 + 2000) = 150 mm on the flange; l_k = l_w = min(2·(75 + 22); 97 + 2000) = 194 mm at the web
  // Web local yielding, J10.2 with l_k in place of 5k + l_b: R_n = 345·12·194 = 803.16 kN; φ = 1.00; ratio = 380/803.16 = 0.4731
  const y = of(r, 'webYield'); assert.equal(y.case, '1'); near(kN(y.capacity), 803.16); near(y.ratio, 0.4731); assert.equal(y.clause, 'J10.2'); near(stepOf(y, 'l_{k}').value, 194)
  // Web local crippling, Eq. J10-4 (wheel further than d/2 = 350 from the end), l_b = 150:
  //   (t_w/t_f)^1.5 = (12/22)^1.5 = 0.40285; 3·150/700 = 0.64286; √(200000·345·22/12) = 11247.2
  //   R_n = 0.80·12²·(1 + 0.64286·0.40285)·11247.2 = 115.2·1.25897·11247.2 = 1631.2 kN; φR_n = 0.75·1631.2 = 1223.4 kN; ratio = 0.3106
  const c = of(r, 'webCrippling'); near(kN(c.capacity), 1223.4); near(c.ratio, 0.3106); assert.equal(c.clause, 'J10.3'); near(stepOf(c, 'l_{b}').value, 150)
  near(c.capacity, 0.75 * 0.8 * 144 * (1 + 3 * 150 / 700 * (12 / 22) ** 1.5) * Math.sqrt(200000 * 345 * 22 / 12), 1e-6)
  // Twist of the top flange, case 1: T = P·e + H·(h_r + t_f) = 380000·5 + 20000·97 = 1.90e6 + 1.94e6 = 3.84e6 N·mm
  //   web strip clamped at the far end, 4D/h with h = 700 − 44 = 656: k_w = 200000·12³/(3·0.91·656) = 192978 N·mm/mm per rad
  //   flange J_f = 320·22³/3 = 1.13579e6 mm⁴; L_t = √(77200·1.13579e6/192978) = 674.07 mm; e^(−2·2000/674.07) = 0.00265
  //   m_w = 3.84e6/(2·674.07)·1.00265 = 2855.9 N·mm/mm
  // Web to flange fillets, two lines over l_w = 194: lever z_w = 12 + 2·10/3 = 18.667 mm, f_m = 2855.9/18.667 = 153.0 N/mm
  //   f_z = 380000/(2·194) + 153.0 = 979.4 + 153.0 = 1132.4 N/mm; f_x = 300/2 = 150 N/mm; f_r = √(1132.4² + 150²) = 1142.3 N/mm
  //   θ = atan(1132.4/150) = 82.45°; k_θ = 1 + 0.5·sin^1.5(82.45°) = 1.4935
  //   r_n = 0.60·482·0.7071·10·1.4935 = 3054.2 N/mm; φr_n = 2290.6 N/mm; ratio = 1142.3/2290.6 = 0.4987
  const w = of(r, 'weld'); assert.equal(w.case, '1'); near(w.demand, 1142.3); near(w.capacity, 2290.6); near(w.ratio, 0.4987); assert.equal(w.clause, 'J2.4'); assert.equal(w.unit, 'N/mm')
  near(stepOf(w, 'l_{w}').value, 194); near(stepOf(w, 'T').value, 3.84e6); near(stepOf(w, 'L_{t}').value, 674.07); near(stepOf(w, 'm_{w}').value, 2855.9); near(stepOf(w, 'f_{m}').value, 153.0); near(stepOf(w, 'f_{z}').value, 1132.4); near(stepOf(w, 'θ').value, 82.45); near(stepOf(w, 'k_{θ}').value, 1.4935)
  // Web beside the fillets, J4.2: r_n = 0.60·450·12 = 3240 N/mm; φr_n = 2430 N/mm; ratio = 300/2430 = 0.1235
  const b = of(r, 'webBase'); near(b.capacity, 2430); near(b.ratio, 0.1235); assert.equal(b.clause, 'J4.2')
  assert.deepEqual(r.geometry, { lb: 150, lk: 194, lw: 194 })
  assert.ok(!r.notes.some(n => /is not bent locally/.test(n[1])))
  // What the method leaves out is said.
  const notes = r.notes.map(n => n[1]).join(' | ')
  for (const text of [/Not checked: fatigue/, /J10\.4/, /rail eccentricity e and the side thrust H/, /12\.2, calls the calculation/, /not a fatigue check/, /Rail joints \(AISC Design Guide 7, 18\.8\)/, /gap of a rail joint/, /J1\.10/, /n_\{c\} = 1/, /manufacturer/, /45° from the rail head/, /Ricker/]) assert.match(notes, text)
})

test('default case by hand, ASD', () => {
  const r = run({}, 'ASD')
  // Bolt shear: 30.162/56.55 = 0.5334
  near(kN(of(r, 'boltShear').capacity), 56.549); near(of(r, 'boltShear').ratio, 0.5334)
  // J3.7, Eq. J3-3b: F'_nt = 1.3·600 − 2.00·600/360·96.01 = 780 − 320.03 = 459.97 MPa; r_n = 144.50 kN; r_n/Ω = 72.25 kN; ratio = 7.5/72.25 = 0.1038
  const t = of(r, 'boltTension'); near(stepOf(t, "F'_{nt}").value, 459.97); near(kN(t.capacity), 72.25); near(t.ratio, 0.1038)
  // Bearing: 344.52/2.00 = 172.26 kN, ratio 0.1751; 313.2/2.00 = 156.6 kN, ratio 0.1926
  near(kN(of(r, 'flangeBearing').capacity), 172.26); near(of(r, 'flangeBearing').ratio, 0.1751); near(kN(of(r, 'clipBearing').capacity), 156.6); near(of(r, 'clipBearing').ratio, 0.1926)
  // Prying: t_c = √(4·1.67 · 72252 · 104/(70·450)) = √1593.5 = 39.92 mm; (22/39.92)² = 0.3037
  //   α' = (1/0.3037 − 1)/(0.6857·3.08) = 1.086 > 1; T_avail = 72.25·0.3037·1.6857 = 36.99 kN; ratio = 7.5/36.99 = 0.2027
  const p = of(r, 'flangePrying'); near(stepOf(p, 't_{c}').value, 39.92); near(kN(p.capacity), 36.99); near(p.ratio, 0.2027)
  // Web yielding: 803.16/1.50 = 535.44 kN; ratio = 380/535.44 = 0.7097. Crippling: 1631.2/2.00 = 815.6 kN; ratio 0.4659
  near(kN(of(r, 'webYield').capacity), 535.44); near(of(r, 'webYield').ratio, 0.7097); near(kN(of(r, 'webCrippling').capacity), 815.61); near(of(r, 'webCrippling').ratio, 0.4659)
  // Fillets: 3054.2/2.00 = 1527.1 N/mm; ratio = 1142.3/1527.1 = 0.7480. Web: 3240/2.00 = 1620 N/mm; ratio 0.1852
  near(of(r, 'weld').capacity, 1527.1); near(of(r, 'weld').ratio, 0.7480); near(of(r, 'webBase').capacity, 1620); near(of(r, 'webBase').ratio, 0.1852)
})

test('clip statics: clips sharing the thrust, one bolt per clip, overturning rail', () => {
  // Two clips share the thrust: H_c = 60/2 = 30 kN; V_t = 15 kN; V_b = √(15² + 3.125²) = 15.322 kN; T_b = 30·10/(2·40) = 3.75 kN
  const two = run({ share: 2 }); near(kN(of(two, 'boltShear').demand), 15.322); near(kN(of(two, 'boltTension').demand), 3.75)
  // One bolt per clip: V_t = 60 kN; V_l = 25/4 = 6.25 kN; V_b = √(60² + 6.25²) = 60.325 kN; ratio = 60.325/84.82 = 0.7112
  //   T_b = 60·10/(1·40) = 15 kN; clip l_c = min(50 − 11; 150/2 − 11) = 39; flange l_c = 29; no pitch rule; p = min(2·114; 600) = 228
  const one = run({ 'clip.nb': 1, 'clip.p': null }); assert.equal(one.status, 'COMPUTED')
  near(kN(of(one, 'boltShear').demand), 60.325); near(of(one, 'boltShear').ratio, 0.7112); near(kN(of(one, 'boltTension').demand), 15)
  near(stepOf(of(one, 'clipBearing'), 'l_{c}').value, 39); near(stepOf(of(one, 'flangeBearing'), 'l_{c}').value, 29); near(stepOf(of(one, 'flangePrying'), 'p').value, 228)
  assert.equal(rule(one, 'pitch'), undefined); assert.ok(one.notes.some(n => /one bolt can rotate/.test(n[1]))); assert.ok(!run({}).notes.some(n => /one bolt can rotate/.test(n[1])))
  // A tall narrow rail under a light wheel overturns: h_r = 150, b_r = 120, a_n = 70, P = 20 kN, H = 40 kN
  //   M_o = 40·150 = 6000 kN·mm; M_s = 20·120/2 = 1200 kN·mm; U = (6000 − 1200)/120 = 40 kN
  //   T_b = [40·10 + 40·(70 + 40)]/(2·40) = 4800/80 = 60 kN; V_b = 40/2 = 20 kN
  const tall = run({ 'rail.type': '', 'rail.h': 150, 'rail.b': 120, 'clip.front': 70 }, 'LRFD', [{ P: 20, H: 40 }])
  near(kN(stepOf(of(tall, 'boltTension'), 'U').value), 40); near(kN(of(tall, 'boltTension').demand), 60); near(kN(of(tall, 'boltShear').demand), 20)
  assert.ok(tall.notes.some(n => /overturns the rail/.test(n[1]))); assert.ok(!run({}).notes.some(n => /overturns the rail/.test(n[1])))
  const f = clipForces(toInput(C, form({ 'rail.type': '', 'rail.h': 150, 'rail.b': 120, 'clip.front': 70 })), { P: 20e3, H: 40e3, L: 0 }); near(f.U, 40e3); near(f.T, 60e3); near(f.Vb, 20e3)
  // No side thrust: no bolt tension, so no prying check, and the bolts carry the longitudinal force only.
  const calm = run({}, 'LRFD', [{ P: 400, L: 20 }]); assert.equal(of(calm, 'flangePrying'), undefined); assert.equal(of(calm, 'boltTension').ratio, 0); near(kN(of(calm, 'boltShear').demand), 2.5)
  // Clips further apart than 3 ft fail the detailing rule.
  assert.equal(rule(run({ s: 1000 }), 'spacing').status, 'FAIL'); assert.equal(run({ s: 1000 }).verdict, 'FAIL')
})

test('clip heel past the flange edge: the clip turns about the edge', () => {
  // Edge distance (320 − 240)/2 = 40: a heel of 120 bears at 40 at most, T_b = 60·10/(2·40) = 7.5 kN, as with a heel of 40
  const far = run({ 'clip.heel': 120 }); near(stepOf(of(far, 'boltTension'), 'a_{p}').value, 40); near(kN(of(far, 'boltTension').demand), 7.5); near(of(far, 'flangePrying').ratio, 0.1349)
  // Heel 80, H = 60 kN without wheel load: U = 60·75/175 = 25.714 kN; T_b = [600 + 25.714·(50 + 40)]/(2·40) = 36.43 kN
  const tip = run({ 'clip.heel': 80 }, 'LRFD', [{ H: 60 }]); near(kN(of(tip, 'boltTension').demand), 36.43); near(of(tip, 'flangePrying').ratio, 0.655)
  // A heel inside the flange is its own pivot: a_h = 30, T_b = 600/(2·30) = 10 kN
  near(kN(of(run({ 'clip.heel': 30 }), 'boltTension').demand), 10)
})

test('an upward wheel load does not hold the rail down', () => {
  // P = −400, H = 60: M_s = 0, U = 25.714 kN, T_b = 36.43 kN as without wheel load; with P = +400 the rail is stable, T_b = 7.5 kN
  const up = run({}, 'LRFD', [{ P: -400, H: 60 }]); near(stepOf(of(up, 'boltTension'), 'M_{s}').value, 0); near(kN(of(up, 'boltTension').demand), 36.43); assert.ok(up.notes.some(n => /check the sign of P/.test(n[1])))
  const down = run({}, 'LRFD', [{ P: 400, H: 60 }]); near(kN(of(down, 'boltTension').demand), 7.5); assert.ok(!down.notes.some(n => /check the sign of P/.test(n[1])))
  near(of(up, 'webYield').ratio, of(down, 'webYield').ratio, 1e-9)
})

test('web and top flange under the eccentric wheel load', () => {
  // Case 2 governs: T = 250000·5 + 60000·97 = 7.07e6 N·mm; m_w = 7.07e6/(2·674.07)·1.00265 = 5258.2 N·mm/mm
  //   F11.1: m_n = 345·12²/4 = 12420; φm_n = 11178; m_n/Ω = 12420/1.67 = 7437.1 N·mm/mm
  //   LRFD: (250/803.16)² + 5258.2/11178 = 0.09689 + 0.47040 = 0.5673. ASD: (250/535.44)² + 5258.2/7437.1 = 0.21800 + 0.70702 = 0.9250
  const l = run({}); const a = run({}, 'ASD'); const wb = of(l, 'webBending'); assert.equal(wb.case, '2'); near(stepOf(wb, 'm_{w}').value, 5258.2); near(wb.ratio, 0.5673); near(of(a, 'webBending').ratio, 0.9250)
  // Flange strip, case 2: e_H = min(87.5; 60·75/250) = 18; c = 5 + 18 − 6 = 17; l_f = 2·(75 + 17) = 184
  //   m_f = 250000·17/184 = 23098 N·mm/mm; m_n = 345·22²/4 = 41745; φ: 37570.5, ratio 0.6148; /1.67: 24997, ratio 0.9240
  const f = of(l, 'flangeWheel'); assert.equal(f.case, '2'); assert.equal(f.clause, 'F11.1'); near(stepOf(f, 'e_{H}').value, 18); near(stepOf(f, 'l_{f}').value, 184); near(f.demand, 23098); near(f.ratio, 0.6148); near(of(a, 'flangeWheel').ratio, 0.9240)
  // Eccentricity and side thrust both raise the weld, the web and the flange.
  for (const id of ['weld', 'webBending', 'flangeWheel']) {
    assert.ok(of(run({ 'rail.e': 9 }), id).ratio > of(l, id).ratio, id); assert.ok(of(run({ 'rail.e': 0 }), id).ratio < of(l, id).ratio, id)
    const at = H => of(run({}, 'LRFD', [{ P: 400, H }]), id).ratio; assert.ok(at(60) > at(30) && at(30) > at(0), id)
  }
  // Centred wheel without side thrust: no moment; the weld is back at P/(2·l_w) = 380000/388 = 979.4 N/mm
  const plain = run({ 'rail.e': 0 }, 'LRFD', [{ P: 380 }]); near(of(plain, 'weld').demand, 979.38); near(of(plain, 'webBending').ratio, 0.4731 ** 2); assert.equal(of(plain, 'flangeWheel').ratio, 0)
  // At the very end of the girder the flange resists on one side only: twice the moment of a long girder.
  const input = x => toInput(C, form({ 'girder.end': x })); const P = 250e3; const H = 60e3
  near(twist(input(1e-6), { P, H }).m, 2 * twist(input(1e6), { P, H }).m, 1e-6)
  // Rail tipping: P = 20, H = 40 kN: e_H = 87.5, N = 20 + (40·75 − 20·87.5)/175 = 27.143 kN, c = 86.5, l_f = 2·161.5 = 323, m_f = 7269 N·mm/mm
  const s = flangeStrip(input(2000), { P: 20e3, H: 40e3 }); near(s.N, 27143); near(s.c, 86.5); near(s.l, 323); near(s.m, 7269)
  // Groove weld and rolled shape keep the web and flange checks. Rolled: lever h_r + k = 107, T = 1.25e6 + 6.42e6 = 7.67e6
  assert.ok(of(run({ 'girder.make': 'CJP' }), 'webBending')); near(stepOf(of(run({ 'girder.make': 'ROLLED' }), 'webBending'), 'T').value, 7.67e6)
})

test('pretension of the clip bolts, J1.10', () => {
  const state = (change, method) => { const r = run(change, method); return [r.verdict, of(r, 'pretension')?.status] }
  assert.deepEqual(state({}), ['PASS', undefined])
  assert.deepEqual(state({ 'bolt.grade': 'A307' }), ['REVIEW', 'REVIEW']); assert.deepEqual(state({ pretension: false }), ['REVIEW', 'REVIEW'])
  assert.deepEqual(state({ 'bolt.grade': 'A307', light: true }), ['PASS', undefined]); assert.deepEqual(state({ pretension: false, light: true }), ['PASS', undefined])
  // Slip resistance needs pretension at any capacity.
  assert.deepEqual(state({ pretension: false, light: true, 'bolt.type': 'SLIP' }), ['REVIEW', 'REVIEW'])
  assert.equal(of(run({ fix: 'HOOK', light: true }), 'pretension'), undefined)
})

test('slip-critical clip bolts, J3.8 and J3.9', () => {
  // M20 grade 8.8: T_b = 0.70·800·245 = 137 kN; Class A, μ = 0.30; standard holes, φ = 1.00 (Ω = 1.50)
  // LRFD: k_sc = 1 − 7.5/(1.13·137) = 0.95155; r_n = 0.30·1.13·1·137·1·0.95155 = 44.19 kN; ratio = 30.162/44.19 = 0.6825
  const l = of(run({ 'bolt.type': 'SLIP' }), 'slip'); near(stepOf(l, 'k_{sc}').value, 0.95155); near(kN(l.capacity), 44.193); near(l.ratio, 0.6825); assert.equal(l.clause, 'J3.8')
  // ASD: k_sc = 1 − 1.5·7.5/(1.13·137) = 0.92733; r_n = 43.07 kN; r_n/Ω = 28.71 kN; ratio = 30.162/28.71 = 1.0505: fails
  const a = of(run({ 'bolt.type': 'SLIP' }, 'ASD'), 'slip'); near(kN(a.capacity), 28.712); near(a.ratio, 1.0505); assert.equal(a.status, 'FAIL')
  // Class B: 0.50/0.30 times as much. A307 has no pretension: review.
  near(kN(of(run({ 'bolt.type': 'SLIP', 'bolt.surface': 'B' }), 'slip').capacity), 44.193 * 5 / 3)
  const soft = run({ 'bolt.type': 'SLIP', 'bolt.grade': 'A307' }); assert.equal(of(soft, 'slip').status, 'REVIEW'); assert.notEqual(soft.verdict, 'PASS')
  assert.equal(of(run({}), 'slip'), undefined)
})

test('hook bolts: tension of the inclined bolt, the bent hook stays a review item', () => {
  // The bolt runs from the hole in the rail web, h_w = 35 above the base, to the flange tip:
  //   α = atan((35 + 22)/(320/2)) = atan(0.35625) = 19.61°; case 2: T = 60/cos 19.61° = 60/0.94201 = 63.69 kN
  //   J3.6: φr_nt = 141.37 kN; ratio = 63.69/141.37 = 0.4505. ASD: 63.69/94.25 = 0.6758
  const r = run({ fix: 'HOOK' }); const h = of(r, 'hookTension'); near(stepOf(h, 'α').value, 19.61); near(kN(h.demand), 63.694); near(kN(h.capacity), 141.372); near(h.ratio, 0.4505); assert.equal(h.clause, 'J3.6'); assert.equal(h.case, '2')
  near(of(run({ fix: 'HOOK' }, 'ASD'), 'hookTension').ratio, 0.6758)
  near(hookForces(toInput(C, form({ fix: 'HOOK', share: 2 })), 60e3).T, 31847, 1e-3)
  assert.equal(of(r, 'hook').status, 'REVIEW'); assert.equal(r.verdict, 'REVIEW'); assert.equal(of(r, 'hook').ratio, null)
  assert.deepEqual(r.checks.map(k => k.id), ['hookTension', 'hook', 'pretension', 'webYield', 'webCrippling', 'webBending', 'flangeWheel', 'weld', 'webBase'])
  // Pairs not over 2 ft apart (Design Guide 7, 18.7.5); range of use and the longitudinal force are said.
  assert.equal(rule(r, 'spacing').limit, 610); assert.equal(rule(run({ fix: 'HOOK', s: 700 }), 'spacing').status, 'FAIL')
  const notes = r.notes.map(n => n[1]).join(' | '); assert.match(notes, /Classes A, B, C/); assert.match(notes, /20 tons/); assert.match(notes, /do not transfer the longitudinal force/)
  // The clip fields are hidden and may be empty.
  assert.equal(run({ fix: 'HOOK', gauge: null, nl: null, 'clip.nb': null, 'clip.p': null, 'clip.t': null, 'clip.L': null, 'clip.front': null, 'clip.heel': null, 'clip.hc': null, 'clip.Fu': null }).status, 'COMPUTED')
  assert.deepEqual(run({ fix: 'HOOK', 'hook.hw': null }).missing, ['hook.hw']); assert.equal(run({ 'hook.hw': null }).status, 'COMPUTED')
})

test('spread of the wheel load: rail joint, girder end, J10 as written, entered length', () => {
  // Wheel at an unwelded rail joint, one side only: l_b = 75; l_k = l_w = 97
  //   yielding R_n = 345·12·97 = 401.58 kN; ratio = 380/401.58 = 0.9463
  //   crippling: 3·75/700 = 0.32143; R_n = 115.2·(1 + 0.32143·0.40285)·11247.2 = 1463.5 kN; φR_n = 1097.6 kN
  //   weld: f_z = 380000/(2·97) + 153.0 = 2111.8 N/mm; f_r = √(2111.8² + 150²) = 2117.1 N/mm
  const j = run({ 'rail.joint': true }); near(kN(of(j, 'webYield').capacity), 401.58); near(of(j, 'webYield').ratio, 0.9463); near(kN(of(j, 'webCrippling').capacity), 1097.6); near(of(j, 'weld').demand, 2117.1)
  assert.deepEqual(j.geometry, { lb: 75, lk: 97, lw: 97 }); assert.ok(j.notes.some(n => /one side only/.test(n[1])))
  // Wheel 50 mm from the girder end: l_b = min(150; 75 + 50) = 125; l_k = min(194; 97 + 50) = 147: R_n = 345·12·147 = 608.58 kN
  //   crippling near the end (50 < d/2), l_b/d = 0.1786 ≤ 0.2, Eq. J10-5a: R_n = 0.40·144·(1 + 3·0.17857·0.40285)·11247.2 = 787.6 kN
  const e = run({ 'girder.end': 50 }); near(kN(of(e, 'webYield').capacity), 608.58); near(kN(of(e, 'webCrippling').capacity), 0.75 * 787.6); assert.equal(stepOf(of(e, 'webCrippling'), 'R_{n}').clause, 'Eq. J10-5a')
  // Rolled shape, k = 32, with the spread taken to the fillet of the web: l_k = 2·(75 + 32) = 214: R_n = 345·12·214 = 885.96 kN
  near(kN(of(run({ 'girder.make': 'ROLLED' }), 'webYield').capacity), 885.96)
  // J10.2 as written with l_b = 2·75 = 150 on the flange: R_n = 345·12·(5·32 + 150) = 1283.4 kN; ratio = 0.2961; crippling unchanged
  const w = run({ spread: 'J10' }); near(kN(of(w, 'webYield').capacity), 1283.4); near(of(w, 'webYield').ratio, 0.2961); assert.equal(stepOf(of(w, 'webYield'), 'R_{n}').clause, 'Eq. J10-2'); near(kN(of(w, 'webCrippling').capacity), 1223.4)
  //   at 100 mm from the end (≤ d): 2.5k, l_b = min(150; 175) = 150: R_n = 345·12·(2.5·32 + 150) = 952.2 kN
  //   crippling, l_b/d = 0.2143 > 0.2, Eq. J10-5b: R_n = 0.40·144·(1 + (4·0.21429 − 0.2)·0.40285)·11247.2 = 819.3 kN
  const we = run({ spread: 'J10', 'girder.end': 100 }); near(kN(of(we, 'webYield').capacity), 952.2); assert.equal(stepOf(of(we, 'webYield'), 'R_{n}').clause, 'Eq. J10-3'); near(kN(of(we, 'webCrippling').capacity), 0.75 * 819.35); assert.equal(stepOf(of(we, 'webCrippling'), 'R_{n}').clause, 'Eq. J10-5b')
  // Entered l_b = 200: yielding 345·12·(5·32 + 200) = 1490.4 kN; weld over l_w = 200 + 2·22 = 244: f_z = 380000/488 + 153.0 = 931.7 N/mm
  const u = run({ spread: 'USER', lb: 200 }); near(kN(of(u, 'webYield').capacity), 1490.4); near(stepOf(of(u, 'weld'), 'f_{z}').value, 931.7); near(stepOf(of(u, 'webCrippling'), 'l_{b}').value, 200)
  assert.deepEqual(run({ spread: 'USER', lb: null }).missing, ['lb']); assert.equal(run({ lb: null }).status, 'COMPUTED')
  const s = spread(toInput(C, form({ 'girder.make': 'ROLLED', 'rail.joint': true }))); assert.deepEqual([s.lb, s.lk, s.lw, s.sides], [75, 107, 97, 1])
})

test('web to flange joint: groove weld and rolled shape have no fillet check; no shear flow, no web shear check', () => {
  const g = run({ 'girder.make': 'CJP', 'weld.w': null, 'weld.Fexx': null }); assert.equal(g.status, 'COMPUTED'); assert.equal(of(g, 'weld'), undefined); assert.ok(g.notes.some(n => /CJP groove weld of web to flange/.test(n[1])))
  const rolled = run({ 'girder.make': 'ROLLED', 'weld.w': null }); assert.equal(of(rolled, 'weld'), undefined); assert.equal(rule(rolled, 'weld-min'), undefined)
  // Wheel load alone: θ = 90°, k_θ = 1.5; r_n = 0.60·482·0.7071·10·1.5 = 3067.4 N/mm; T = 400000·5 + 40000·97 = 5.88e6, f_m = 153.0·5.88/3.84 = 234.3;
  //   f_r = f_z = 400000/388 + 234.3 = 1265.2 N/mm
  const alone = run({}, 'LRFD', [{ P: 400, H: 40 }]); near(stepOf(of(alone, 'weld'), 'k_{θ}').value, 1.5); near(of(alone, 'weld').capacity, 0.75 * 3067.4); near(of(alone, 'weld').demand, 1265.2); assert.equal(of(alone, 'webBase'), undefined)
  // A 4 mm fillet on a 12 mm web is below Table J2.4.
  assert.equal(rule(run({ 'weld.w': 4 }), 'weld-min').status, 'FAIL')
  // Rail further off the web than 0.75t_w fails the tolerance of Design Guide 7.
  assert.equal(rule(run({ 'rail.e': 10 }), 'eccentricity').status, 'FAIL'); assert.equal(rule(run({ 'rail.e': 9 }), 'eccentricity').status, 'PASS')
})

test('geometry that cannot be built is reported by field', () => {
  const missing = change => run(change).missing
  assert.deepEqual(missing({ 'girder.k': 20 }), ['girder.k']) // k below t_f
  assert.deepEqual(missing({ 'girder.d': 60 }), ['girder.d']) // no web left between the fillets
  assert.deepEqual(missing({ 'rail.type': '', 'rail.b': 330, gauge: 400 }), ['rail.b', 'gauge']) // rail base wider than the flange
  assert.deepEqual(missing({ 'girder.bf': 180, gauge: 150 }), ['rail.e', 'gauge']) // the rail base passes the flange tip: (180 − 175)/2 = 2.5 ≤ e
  assert.deepEqual(missing({ gauge: 200 }), ['gauge']) // hole in the rail base: (200 − 175)/2 − 5 = 7.5 ≤ 11
  assert.deepEqual(missing({ gauge: 300 }), ['gauge', 'clip.front']) // hole cuts the flange tip: (320 − 300)/2 = 10 ≤ 11
  assert.deepEqual(missing({ 'clip.front': 37 }), ['clip.front']) // the clip does not reach the rail base: (240 − 175)/2 + 5 = 37.5
  assert.equal(run({ 'clip.front': 38 }).status, 'COMPUTED')
  assert.deepEqual(missing({ 'clip.p': 130 }), ['clip.p']) // two holes do not fit in the clip: 130 + 22 ≥ 150
  assert.deepEqual(missing({ 'clip.nb': 1, 'clip.L': 20 }), ['clip.L'])
  assert.deepEqual(missing({ s: 60 }), ['s']); assert.deepEqual(missing({ s: 149 }), ['s']); assert.equal(run({ s: 150 }).status, 'COMPUTED') // clips 150 long overlap
  // The clip nose stops short of the rail web: 240/2 − 5 − 0.1·175 = 97.5
  assert.deepEqual(missing({ 'clip.front': 200 }), ['clip.front']); assert.deepEqual(missing({ 'clip.front': 98 }), ['clip.front']); assert.equal(run({ 'clip.front': 97 }).status, 'COMPUTED')
  // The hole of the hook bolt (22 mm) lies within the rail height of 75: 11 < h_w < 64
  for (const hw of [100, 64, 11]) assert.deepEqual(missing({ fix: 'HOOK', 'hook.hw': hw }), ['hook.hw'])
  assert.equal(run({ fix: 'HOOK', 'hook.hw': 63 }).status, 'COMPUTED'); assert.equal(run({ 'hook.hw': 100 }).status, 'COMPUTED')
  // Hook bolts need neither gage nor clip.
  assert.equal(run({ fix: 'HOOK', gauge: 200, 'clip.front': 10 }).status, 'COMPUTED')
  // Required input.
  assert.deepEqual(missing({ 'rail.h': null }), ['rail.h']); assert.deepEqual(missing({ share: 1.5 }), ['share']); assert.deepEqual(missing({ 'clip.nb': 3 }), ['clip.nb']); assert.deepEqual(missing({ 'rail.e': -1 }), ['rail.e'])
  assert.deepEqual(run({}, 'LRFD', [{}]).missing, ['cases'])
})

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
function inspect(f, name) {
  const r = compute(C, f); assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason); assert.ok(GROUP_TEXT[k.group], k.group); assert.ok(k.label[0] && k.label[1])
    if (k.ratio !== null) assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0 && (Number.isFinite(k.ratio) || (k.capacity === 0 && k.status === 'FAIL')), `${name} ${k.id}`) // no tension strength left under the shear: ratio without bound, FAIL
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); english(d.clause); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english); for (const n of r.notes) { assert.ok(n[0] && n[1]); assert.ok(!/—/.test(n.join(' '))) }
  const fig = C.figure(toInput(C, f), r, false); assert.ok(fig.shapes.length > 3 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(fig.shapes)), `${name}: figure`); fig.shapes.forEach(s => english(s[2]))
  return r
}
const SHAPES = [{}, { fix: 'HOOK' }, { 'clip.nb': 1 }, { 'girder.make': 'ROLLED', spread: 'J10' }, { spread: 'USER', 'rail.joint': true }, { 'bolt.type': 'SLIP' }]
test('every option, both methods, all editions: printed lines equal the values, texts are bilingual', () => {
  english(C.title); english(C.scope); english(C.basis); assert.ok(!/—/.test(JSON.stringify([C.title, C.scope, C.basis])))
  for (const s of C.sections) { english(s.title); for (const f of s.fields) { english(f.label); assert.ok(f.label[0] && f.label[1]); for (const o of f.options ?? []) english(o[2]) } }
  for (const l of C.loads) english(l[1])
  for (const method of ['LRFD', 'ASD']) {
    for (const edition of EDITIONS) inspect({ ...form({}, method), edition }, edition)
    for (const shape of SHAPES) for (const f of fieldsOf(C)) {
      const start = form(shape, method)
      if (f.kind === 'select') for (const [v] of f.options) { const x = structuredClone(start); write(x, f.key, v); inspect(x, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const x = structuredClone(start); write(x, f.key, !f.value); inspect(x, `${method} ${f.key}`) }
      if (f.kind === 'num') { const x = structuredClone(start); write(x, f.key, null); if (!f.show || f.show(x)) assert.equal(compute(C, x).status, 'INPUT_REQUIRED', `${f.key} empty`); else assert.equal(compute(C, x).status, 'COMPUTED', `${f.key} hidden and empty`) }
    }
    for (const shape of SHAPES) for (const [k] of C.loads) for (const v of [-50, 0, 80]) { const x = form(shape, method); x.cases[0][k] = v; inspect(x, `${method} ${k}=${v}`) }
  }
  // Twice the load never lowers a utilisation; the sign of the horizontal loads and of the shear flow does not matter.
  for (const shape of SHAPES) {
    const one = compute(C, form(shape)); const f = form(shape); for (const c of f.cases) for (const [k] of C.loads) c[k] *= 2
    const two = compute(C, f); for (const k of one.checks) if (k.ratio !== null) { const q = two.checks.find(x => x.id === k.id); assert.ok(q && q.ratio >= k.ratio - 1e-9, k.id) }
    const g = form(shape); for (const c of g.cases) for (const [k] of C.loads) if (k !== 'P') c[k] *= -1
    const back = compute(C, g); for (const k of one.checks) if (k.ratio !== null) near(back.checks.find(x => x.id === k.id).ratio, k.ratio, 1e-9)
  }
  assert.ok(fieldsOf(C).every(f => read(defaults(C), f.key) !== undefined))
})

test('the 2D figure follows the dimensions', () => {
  const shapes = (change, vi = false) => C.figure(toInput(C, form(change)), null, vi).shapes
  const texts = (change, vi) => shapes(change, vi).filter(s => s[0] === 'text').map(s => s[2]).join(' | ')
  for (const t of [/b_\{r\} = 175/, /h_\{r\} = 75/, /b_\{f\} = 320/, /g = 240/, /s = 600/, /l_\{k\} = 194/, /DIN 536 A65/, /700 × 320 × 22 × 12/, /2 M20 8\.8/, /Cross-section/, /Side view: spread/]) assert.match(texts({}), t)
  // The figure shows the lengths of the calculation. 20 mm from the end: l_k = min(194; 97 + 20) = 117.
  assert.match(texts({ 'girder.end': 20 }), /l_\{k\} = 117/); assert.match(texts({ 'girder.end': 20 }), /x = 20/); assert.doesNotMatch(texts({}), /x = 2000/)
  //   J10.2 as written: 5·32 + 150 = 310, near the end 2.5·32 + 95 = 175 with l_b = min(150; 75 + 20) = 95; entered l_b = 400: 560
  for (const [change, all, onFlange] of [[{ spread: 'J10' }, /5k \+ l_\{b\} = 310/, /l_\{b\} = 150/], [{ spread: 'J10', 'girder.end': 20 }, /2\.5k \+ l_\{b\} = 175/, /l_\{b\} = 95/], [{ spread: 'USER', lb: 400 }, /5k \+ l_\{b\} = 560/, /l_\{b\} = 400/]]) { const t = texts(change); assert.match(t, all); assert.match(t, onFlange); assert.doesNotMatch(t, /l_\{k\}/) }
  for (const change of [{}, { 'girder.end': 20 }, { spread: 'J10' }, { spread: 'USER', lb: 400 }]) { const r = run(change); assert.match(C.figure(toInput(C, form(change)), r, false).shapes.map(s => s[2]).join(), new RegExp(`= ${Math.round(r.geometry.lk * 10) / 10}(,|$)`)); near(of(r, 'webYield').capacity, 345 * 12 * r.geometry.lk, 1e-9) }
  assert.match(texts({ 'rail.joint': true }), /l_\{k\} = 97/); assert.match(texts({ 'girder.make': 'ROLLED' }), /l_\{k\} = 214/); assert.match(texts({ fix: 'HOOK' }), /Hook bolts M20/); assert.doesNotMatch(texts({ fix: 'HOOK' }), /g = /)
  assert.match(texts({}, true), /Mặt cắt ngang/); assert.match(texts({ 'rail.type': '', 'rail.h': 100, 'rail.b': 140 }), /h_\{r\} = 100/)
  // Real proportions: in the cross-section the rail base and the flange are drawn in the ratio 175 : 320.
  const rects = shapes({}).filter(s => s[0] === 'rect'); const flange = rects[0][1]; assert.ok(Math.abs(flange.width / flange.height - 320 / 22) < 0.3)
  const rail = shapes({}).find(s => s[0] === 'path' && s[1].fill === '#eef3f8'); const xs = [...rail[1].d.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map(m => [Number(m[1]), Number(m[2])])
  const span = a => Math.max(...xs.map(p => p[a])) - Math.min(...xs.map(p => p[a])); near(span(0) / flange.width, 175 / 320, 0.01); near(span(1) / span(0), 75 / 175, 0.01)
  // Fillets are drawn for the built-up girder with fillets only.
  const red = change => shapes(change).filter(s => s[0] === 'path' && s[1].fill === '#c0392b').length; assert.equal(red({}), 2); assert.equal(red({ 'girder.make': 'CJP' }), 0)
  // Empty hidden fields leave no invalid number.
  for (const change of [{ fix: 'HOOK', gauge: null, 'clip.nb': null, 'clip.p': null, 'clip.t': null, 'clip.L': null, 'clip.front': null, 'clip.heel': null }, { 'hook.hw': null, lb: null }, { 'clip.nb': 1, 'clip.p': null }, { 'girder.make': 'CJP', 'weld.w': null }, { 'rail.type': '' }]) assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(shapes(change))), JSON.stringify(change))
})

test('the 3D model draws finite shapes in every view and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change, vi = false) => model3d(toInput(C, form(change)), vi)[0]
  const options = [{}, { fix: 'HOOK' }, { 'clip.nb': 1 }, { 'clip.nb': 1, 'clip.p': null }, { 'girder.make': 'CJP', 'weld.w': null }, { 'girder.make': 'ROLLED' }, { 'rail.type': 'CR175' }, { 'rail.type': '', 'rail.h': 100, 'rail.b': 140 }, { s: 300 }, { s: 900 },
    { fix: 'HOOK', gauge: null, nl: null, 'clip.nb': null, 'clip.p': null, 'clip.t': null, 'clip.L': null, 'clip.front': null, 'clip.heel': null, 'clip.hc': null }, { 'hook.hw': null, lb: null }, { 'rail.e': 0 }]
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
  // Height of the solids: girder 700 + rail 75; a taller rail raises it by the same amount. Width: the flange 320.
  assert.equal(Math.round(extent(modelOf({}).scene, 2)), 775); assert.equal(Math.round(extent(modelOf({ 'rail.type': '', 'rail.h': 100 }).scene, 2)), 800); assert.equal(Math.round(extent(modelOf({ 'girder.d': 900 }).scene, 2)), 975)
  assert.equal(Math.round(extent(modelOf({}).scene, 1)), 320); assert.equal(Math.round(extent(modelOf({ 'girder.bf': 400 }).scene, 1)), 400)
  // Length shown: max(2.6s; 1.3d; 900) = 1560 with s = 600, so three clip pairs fit: 1 + floor((1560 − 150)/600) = 3.
  assert.equal(Math.round(extent(modelOf({}).scene, 0)), 1560)
  // Each bolt is three hexagonal prisms of eight faces: the second bolt of the 2·3 clips adds 6 bolts.
  assert.equal(faces({}) - faces({ 'clip.nb': 1 }), 6 * 24)
  // Hook bolts are lines, without clips: the solids left are the girder and the rail only.
  assert.ok(faces({ fix: 'HOOK' }) < faces({ 'clip.nb': 1 }) - 6 * 24); assert.ok(modelOf({ fix: 'HOOK' }).scene.items.filter(i => i.line && i.color === '#b0673a').length >= 3 * 2 * 3)
  // Fillets are red lines; a groove weld and a rolled shape draw none.
  const red = change => modelOf(change).scene.items.filter(i => i.line && i.color === '#c0392b').length
  assert.equal(red({}), 2); assert.equal(red({ 'girder.make': 'CJP' }), 0); assert.equal(red({ 'girder.make': 'ROLLED' }), 0)
  // Larger things first in the legend.
  const legend = modelOf({}).scene.legend; assert.match(legend[0], /Runway girder 700 × 320 × 22 × 12/); assert.match(legend[1], /Rail DIN 536 A65: h_\{r\} = 75, b_\{r\} = 175/); assert.match(legend[2], /Rail clips 150 × 90 × 20, s = 600, each with 2 M20 8\.8/)
  assert.match(modelOf({}, true).scene.legend.join(' '), /Dầm đỡ ray/); assert.match(modelOf({ fix: 'HOOK' }).scene.legend.join(' '), /Hook bolts M20 8\.8, pairs at 600/)
  const dims = modelOf({}).scene.dims.map(d => d.label ?? d.text ?? JSON.stringify(d)).join(' | '); assert.match(dims, /s = 600/); assert.match(dims, /h_\{r\} = 75/); assert.match(dims, /g = 240/); assert.match(dims, /d = 700/)
  // The schematic rail outline keeps the true height and base width.
  const ring = railRing(75, 175); assert.equal(Math.max(...ring.map(p => p[1])), 75); assert.equal(Math.max(...ring.map(p => p[0])) - Math.min(...ring.map(p => p[0])), 175)
})

test('the report is complete in Vietnamese and English', () => {
  for (const change of SHAPES) for (const method of ['LRFD', 'ASD']) for (const locale of ['vi', 'en']) {
    const report = buildModuleReport({ calculator: C, form: form(change, method), locale }); const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${JSON.stringify(change)} ${method} ${locale}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
  }
  for (const locale of ['vi', 'en']) { const text = JSON.stringify(buildModuleReport({ calculator: C, form: defaults(C), locale })); assert.ok(!/undefined|NaN/.test(text)) }
  const en = buildModuleReport({ calculator: C, form: defaults(C), locale: 'en' })
  const refs = JSON.stringify(en.blocks.find(b => b.heading === 'References')); assert.match(refs, /360-10/); assert.match(refs, /Manual/); assert.match(refs, /Design Guide 7/); assert.match(refs, /Ricker/); assert.match(refs, /Design Guide 29/); assert.doesNotMatch(refs, /318|341|358/)
  assert.match(JSON.stringify(en), /Design Guide 7, Section 19/); assert.match(JSON.stringify(en), /AISE TR 13 after Ricker \(1982\), secondary source/)
  assert.equal(buildModuleReport({ calculator: C, form: defaults(C), locale: 'vi' }).title, 'Thuyết minh: Liên kết ray cầu trục với dầm đỡ')
})
