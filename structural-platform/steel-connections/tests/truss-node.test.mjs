/**
 * Truss or chevron node with a gusset (modules/truss-node.mjs): hand calculations of every limit state of the default case,
 * the important branches, AISC Design Guide 29 Example 5.9 (US units converted to SI), geometry errors, figures and report.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import { compute, defaults, fieldsOf, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { freeEdge, interfaceForces, layout, model3d, sectionForces, trussNode, weldDemand } from '../modules/truss-node.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const IN = 25.4; const KIP = 4448.2216; const KSI = 6.894757
const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const near = (a, b, tol, name) => assert.ok(Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1e-9), `${name}: ${a} against ${b}`)
const formOf = (change = {}, method = 'LRFD') => { const form = defaults(trussNode); form.method = method; for (const [k, v] of Object.entries(change)) if (k === 'cases') form.cases = v; else write(form, k, v); return form }
const run = (change, method) => compute(trussNode, formOf(change, method))
const one = (P1, P2) => [{ name: '1', P1, P2 }]
const check = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `check ${id} missing: ${r.checks.map(c => c.id)}`); return k }
const stepOf = (r, id, label) => { const s = check(r, id).steps.find(k => k.label === label); assert.ok(s, `${id} ${label}`); return s.value }

test('statics of Sections a-a and b-b: Design Guide 29 Example 5.9', () => {
  // W27x114 beam, two braces at +-289 kips (LRFD), work point on the beam axis e = 13.65 in. above the gusset, L = 64 in., h = 18 in.
  // Printed: horizontal components 204 kips each, V = 408 kips, N = 0, M = 5 560 kip-in; Section b-b: V' = 30.3 kips, N' = M' = 0.
  const theta = Math.acos(204 / 289) * 180 / Math.PI; const P = 289 * KIP; const a = 13.65 * IN; const L = 64 * IN; const h = 18 * IN
  const f = interfaceForces({ P1: P, P2: -P, theta1: theta, theta2: theta, a, ex: 0 })
  near(Math.abs(f.Va), 408 * KIP, 1e-9, 'V'); assert.ok(Math.abs(f.Na) < 1e-6 * P); near(Math.abs(f.Ma), 5560 * KIP * IN, 0.003, 'M') // 408 x 13.65 = 5 569
  const s = sectionForces({ P1: P, theta1: theta, a, ex: 0, L, h, ...f })
  near(Math.abs(s.Vb), 30.3 * KIP, 0.02, "V'"); assert.ok(Math.abs(s.Nb) < 1e-6 * P && Math.abs(s.Mb) < 1e-6 * P * L) // 204.7 - 2 x 5 569 / 64 = 30.7
  // Weld: N_max = N_min = 4 x 5 560 / 64 = 348 kips, R_peak = sqrt(408^2 + 348^2) = 536 kips, 1.25 R_avg = 670 kips governs, theta = 40.5 degrees.
  const w = weldDemand({ V: Math.abs(f.Va), N: f.Na, M: f.Ma, L })
  near(w.Nmax, 348 * KIP, 0.003, 'Nmax'); near(w.Nmin, 348 * KIP, 0.003, 'Nmin'); near(w.peak, 536 * KIP, 0.003, 'Rpeak'); near(w.R, 1.25 * 536 * KIP, 0.003, 'R'); near(w.theta, 40.5, 0.003, 'theta')
  // Hypothetical case of the example, both braces in compression: N' = 204 kips compression, M' = 1 350 kip-in, N_ue = 204 + 4 x 1 350 / 18 = 504 kips.
  const g = interfaceForces({ P1: -P, P2: -P, theta1: theta, theta2: theta, a, ex: 0 }); const c = sectionForces({ P1: -P, theta1: theta, a, ex: 0, L, h, ...g })
  assert.ok(Math.abs(g.Va) < 1e-6 * P && Math.abs(g.Ma) < 1e-6 * P * L); near(c.Nb, -204 * KIP, 1e-9, "N'"); near(Math.abs(c.Mb), 1350 * KIP * IN, 0.006, "M'") // 204 x 22.65 - 204.7 x 16 = 1 345
  // Free edge, a = 52 in., b = 18 in., t = 3/4 in., F_y = 50 ksi: lambda = 1.38, Q = 0.670, phi F_cr = 30.2 ksi.
  const e = freeEdge({ a: 52 * IN, b: h, t: 0.75 * IN, Fy: 50 * KSI }); near(e.steps[0].value, 1.38, 0.004, 'lambda'); near(e.steps[1].value, 0.670, 0.006, 'Q'); near(0.9 * e.Rn / (h * 0.75 * IN), 30.2 * KSI, 0.006, 'phi Fcr'); assert.equal(e.phi, 0.9)
})

test('Design Guide 29 Example 5.9 through the calculator: gusset stresses on Section a-a and beam web local yielding', () => {
  // Printed (LRFD): shear stress 408 / (0.75 x 64) = 8.50 ksi against 30 ksi; normal stress 5 560 / (0.75 x 64^2 / 4) = 7.24 ksi against 45 ksi;
  // web local yielding 1.00 x 50 x 0.570 x (5 x 1.53 + 64) = 2 040 kips against N_max = 348 kips.
  const theta = Math.acos(204 / 289) * 180 / Math.PI; const fy = 50 * KSI
  const r = run({ 'gusset.L': 64 * IN, 'gusset.h': 18 * IN, 'gusset.t': 0.75 * IN, 'gusset.Fy': fy, 'chord.d': 27.3 * IN, 'chord.bf': 10.1 * IN, 'chord.tf': 0.93 * IN, 'chord.tw': 0.57 * IN, 'chord.k': 1.53 * IN, 'chord.Fy': fy, 'b1.theta': theta, 'b2.theta': theta, 'b1.Ag': 9000, 'b2.Ag': 9000, cases: one(289 * KIP / 1000, -289 * KIP / 1000) })
  assert.equal(r.status, 'COMPUTED')
  near(check(r, 'aShear').ratio, 8.5 / 30, 0.003, 'shear'); near(check(r, 'aNormal').ratio, 7.24 / 45, 0.004, 'normal'); near(check(r, 'chordYielding').capacity, 2040 * KIP, 0.003, 'web yielding'); near(check(r, 'chordYielding').demand, 348 * KIP, 0.003, 'Nmax')
  near(check(r, 'bShear').demand, 30.3 * KIP, 0.02, "V'"); near(check(r, 'bShear').capacity, 405 * KIP, 0.003, 'section b-b shear') // 1.00 x 0.60 x 50 x 18 x 0.75 = 405 kips
})

test('mirror image: the forces on Section b-b do not depend on the side from which they are found', () => {
  const d = { P1: 310e3, P2: -140e3, theta1: 38, theta2: 61, a: 170, ex: 45 }; const L = 880; const h = 300
  const f = interfaceForces(d); const s = sectionForces({ ...d, L, h, ...f })
  const m = { P1: d.P2, P2: d.P1, theta1: d.theta2, theta2: d.theta1, a: d.a, ex: -d.ex }; const g = interfaceForces(m); const q = sectionForces({ ...m, L, h, ...g })
  near(g.Va, -f.Va, 1e-12, 'Va'); near(g.Na, f.Na, 1e-12, 'Na'); near(g.Ma, -f.Ma, 1e-12, 'Ma'); near(q.Nb, s.Nb, 1e-9, "N'"); near(q.Vb, -s.Vb, 1e-9, "V'"); near(q.Mb, s.Mb, 1e-9, "M'")
})

/*
 * Default case. Chord d = 300, t_f = 14, t_w = 9, k = 28, F_y = 345. Gusset 900 x 320 x 10, F_y = 345, F_u = 450, K = 0.65, fillets 6 mm both sides, F_EXX = 482.
 * Braces at 45 degrees: A_g = 3 100 mm2, t = 16, x = 27.5, width 100, end at c = 90 mm from the chord face; 4 M20 8.8 (N) in one line, s = 70, end distance 40, two shear planes.
 * Work point on the chord axis: a = 150 mm, e_x = 0. Case 1: P1 = +400 kN, P2 = -350 kN. Case 2 is its mirror image. Case 3: P1 = P2 = +240 kN.
 *
 * Brace 1, 400 kN tension (case 1):
 *   yielding        R_n = 345 x 3 100 = 1 069.5 kN; phi R_n = 962.55; ratio 0.4156
 *   bolts           r_nv = 2 x 360 x 314.16 = 226.19 kN. Last bolt at 90 + 40 + 210 = 340 mm along the axis: x = -150 - 340 cos45 = -390.42, y = 240.42;
 *                   gusset beyond it along the force: min((450 - 390.42)/cos45; (320 - 240.42)/sin45) = 84.26 mm.
 *                   gusset: end l_c = 84.26 - 11 = 73.26 -> min(1.2 x 73.26 x 10 x 450; 2.4 x 20 x 10 x 450) = 216.0; inner l_c = 48 -> 216.0
 *                   brace:  end l_c = 29 -> min(1.2 x 29 x 16 x 450; 2.4 x 20 x 16 x 450) = 250.56; inner 345.6
 *                   R_n = 216 + 3 x 216 = 864 kN; phi R_n = 648; ratio 0.6173 (governs)
 *   net section     A_n = 3 100 - 24 x 16 = 2 716; U = 1 - 27.5/210 = 0.8690; R_n = 450 x 2 360.3 = 1 062.2 kN; phi R_n = 796.6; ratio 0.5021
 *   block shear     A_gv = 250 x 16 = 4 000; A_nv = (250 - 3.5 x 24) x 16 = 2 656; A_nt = (50 - 12) x 16 = 608
 *                   R_n = min(0.6 x 450 x 2 656; 0.6 x 345 x 4 000) + 450 x 608 = 717.12 + 273.6 = 990.72 kN; phi R_n = 743.04; ratio 0.5383
 *   Whitmore        l_w = 2 x 210 x tan30 = 242.49 mm; first row at 130 mm along the axis, 130 mm from the chord face across the axis > l_w/2: no reduction
 *                   yielding R_n = 345 x 242.49 x 10 = 836.58 kN; phi R_n = 752.9; ratio 0.5313
 *                   net rupture A_n = (242.49 - 24) x 10 = 2 184.9; R_n = 983.2 kN; phi R_n = 737.4; ratio 0.5424
 * Brace 2, 350 kN compression (case 1): buckling with l_1 = 90 + 40 = 130 mm: KL/r = 0.65 x 130 x sqrt(12)/10 = 29.27 > 25
 *                   F_e = pi^2 x 200 000 / 29.27^2 = 2 303.9 MPa; F_cr = 0.658^(345/2 303.9) x 345 = 324.04 MPa; P_n = 324.04 x 2 424.9 = 785.8 kN; phi P_n = 707.2; ratio 0.4949
 * Section a-a (case 1): V_a = (-350 - 400) cos45 = -530.33 kN; N_a = (400 - 350) sin45 = 35.36 kN; M_a = -530.33 x 0.150 = -79.55 kN.m
 *   shear yielding  R_n = 0.6 x 345 x 900 x 10 = 1 863 kN; phi = 1.00; ratio 0.2847
 *   normal          N_eq = 35.36 + 4 x 79.55/0.9 = 388.91 kN; R_n = 345 x 9 000 = 3 105 kN; phi R_n = 2 794.5; ratio 0.1392
 *   interaction     M_n = 345 x 10 x 900^2/4 = 698.63 kN.m; M_c = 628.76; N_c = 2 794.5; V_c = 1 863
 *                   79.55/628.76 + (35.36/2 794.5)^2 + (530.33/1 863)^4 = 0.1265 + 0.0002 + 0.0066 = 0.1333
 *   weld            N_max = 388.91; N_min = |35.36 - 353.55| = 318.19; R_peak = sqrt(530.33^2 + 388.91^2) = 657.65; R_avg = (657.65 + 618.46)/2 = 638.06
 *                   R = max(657.65; 1.25 x 638.06) = 797.57 kN; theta = atan(388.91/530.33) = 36.25 degrees; k = 1 + 0.5 sin^1.5 = 1.2273
 *                   R_n = 0.6 x 482 x 0.7071 x 6 x 2 x 900 x 1.2273 = 2 710.6 kN; phi R_n = 2 033; ratio 0.3923
 *   base metal      R_n = 0.6 x 450 x 10 x 900 = 2 430 kN; phi R_n = 1 822.5; R_peak/phi R_n = 0.3608
 * Chord (case 1): web local yielding R_n = 345 x 9 x (5 x 28 + 900) = 3 229.2 kN; phi = 1.00; 388.91/3 229.2 = 0.1204
 *                 web crippling N_c = 353.55 - 35.36 = 318.19 kN; R_n = 0.80 x 9^2 x [1 + 3 x (900/300) x (9/14)^1.5] x sqrt(200 000 x 345 x 14/9) = 64.8 x 5.6389 x 10 360.2 = 3 785.6 kN; phi R_n = 2 839.2; ratio 0.1121
 * Section b-b: case 1: N' = 400 cos45 - 530.33/2 = 17.68 kN; V' = -282.84 + 17.68 + 2 x 79.55/0.9 = -88.39 kN; R_n = 0.6 x 345 x 320 x 10 = 662.4 kN; ratio 0.1334
 *              case 3 (V_a = 0, N_a = 339.41, M_a = 0): N' = 169.71; V' = 0; M' = 240 x (0.150 + 0.160) cos45 - 339.41 x 0.9/8 = 52.61 - 38.18 = 14.43 kN.m
 *              N'_eq = 169.71 + 4 x 14.43/0.32 = 350.0 kN; R_n = 345 x 3 200 = 1 104 kN; phi R_n = 993.6; ratio 0.3523
 *              free edge: lambda = (320/10) sqrt(345/6.895) / [5 sqrt(475 + 1 120/(900/320)^2)] = 226.36/124.16 = 1.823 > 1.41; Q = 1.30/1.823^2 = 0.3911
 *              R_n = 0.3911 x 345 x 3 200 = 431.8 kN; phi R_n = 388.6; N'_c = 180.3 - 169.7 = 10.6 kN; ratio 0.027
 */
const LRFD = { b1Yield: 0.4156, b1Bolts: 0.6173, b1Net: 0.5021, b1Block: 0.5383, b1Whitmore: 0.5313, b1GussetNet: 0.5424, b2Buckling: 0.4949, aShear: 0.2847, aNormal: 0.1392, aCombined: 0.1333, aWeld: 0.3923, aBase: 0.3608, chordYielding: 0.1204, chordCrippling: 0.1121, bShear: 0.1334, bNormal: 0.3523 }
test('defaults, LRFD: every limit state against the hand calculation', () => {
  const r = run()
  assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'b1Bolts'); assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
  for (const [id, v] of Object.entries(LRFD)) near(check(r, id).ratio, v, 0.004, id)
  near(check(r, 'bBuckling').ratio, 0.027, 0.05, 'free edge'); assert.equal(check(r, 'bNormal').case, '3'); assert.equal(check(r, 'aWeld').case, '1')
  // Mirror case 2 gives brace 2 what case 1 gives brace 1.
  for (const id of ['Yield', 'Bolts', 'Net', 'Block', 'Whitmore', 'GussetNet']) { near(check(r, `b2${id}`).ratio, check(r, `b1${id}`).ratio, 1e-9, id); assert.equal(check(r, `b2${id}`).case, '2') }
  near(check(r, 'b1Buckling').ratio, 0.4949, 0.004, 'b1 buckling'); assert.equal(check(r, 'b1Buckling').case, '2')
  near(check(r, 'b1Bolts').capacity, 648e3, 1e-6, 'bolts'); near(stepOf(r, 'b1Bolts', 'l_{e,g}'), 84.26, 1e-3, 'gusset end distance'); near(stepOf(r, 'b1Whitmore', 'l_{w,eff}'), 242.49, 1e-4, 'Whitmore')
  near(stepOf(r, 'aWeld', 'V_{a}'), -530.33e3, 1e-4, 'Va'); near(stepOf(r, 'aWeld', 'N_{a}'), 35.355e3, 1e-4, 'Na'); near(stepOf(r, 'aWeld', 'M_{a}'), -79.55e6, 1e-4, 'Ma'); near(stepOf(r, 'aWeld', 'R'), 797.57e3, 1e-4, 'R'); near(stepOf(r, 'aWeld', 'θ'), 36.25, 1e-3, 'theta')
  near(check(r, 'aWeld').capacity, 2033e3, 1e-3, 'weld'); near(check(r, 'chordCrippling').capacity, 2839.2e3, 1e-3, 'crippling'); near(stepOf(r, 'b2Buckling', 'F_{cr}'), 324.04, 1e-4, 'Fcr'); near(stepOf(r, 'bBuckling', 'Q'), 0.3911, 1e-3, 'Q')
  assert.ok(r.detail.length >= 8 && r.detail.every(d => d.status === 'PASS'))
  assert.ok(r.notes.some(n => /Not checked/.test(n[1])) && r.notes.some(n => /J10\.1/.test(n[1])) && r.notes.some(n => /1\.25 times/.test(n[1])))
})
test('defaults, ASD: R_n / Ω of the same nominal strengths', () => {
  // Omega = 1.67 for phi = 0.90, 2.00 for 0.75, 1.50 for 1.00. Bolts 400/(864/2) = 0.9259 governs; yielding 400/(1 069.5/1.67) = 0.6246;
  // shear on a-a 530.33/(1 863/1.5) = 0.4270; weld 797.57/(2 710.6/2) = 0.5885; web yielding 388.91/(3 229.2/1.5) = 0.1807; crippling 318.19/(3 785.6/2) = 0.1681;
  // interaction 79.55/(698.63/1.67) + (35.36/(3 105/1.67))^2 + (530.33/1 242)^4 = 0.1902 + 0.0004 + 0.0332 = 0.2238; buckling 350/(785.8/1.67) = 0.7438.
  const r = run({}, 'ASD')
  assert.equal(r.verdict, 'PASS'); assert.equal(r.governing.id, 'b1Bolts'); assert.ok(r.governing.ratio < 0.95)
  for (const [id, v] of Object.entries({ b1Bolts: 0.9259, b1Yield: 0.6246, aShear: 0.4270, aWeld: 0.5885, chordYielding: 0.1807, chordCrippling: 0.1681, aCombined: 0.2238, b2Buckling: 0.7438 })) near(check(r, id).ratio, v, 0.004, id)
  assert.ok(check(r, 'b1Bolts').steps.at(-1).label.includes('Ω'))
})

test('welded brace: fillets, shear lag, block shear and a Whitmore section cut by the chord', () => {
  // Case 1, brace 1 welded with 4 fillets 6 x 200 (two gusset faces): R_n = 0.6 x 482 x 0.7071 x 6 x 4 x 200 = 981.6 kN; phi R_n = 736.2; ratio 0.5433.
  // U = 1 - 27.5/200 = 0.8625: R_n = 450 x 3 100 x 0.8625 = 1 203.2 kN; ratio 400/902.4 = 0.4433.
  // Gusset block shear: min(0.6 x 450 x 4 000; 0.6 x 345 x 4 000) + 450 x 100 x 10 = 828 + 450 = 1 278 kN; ratio 400/958.5 = 0.4173.
  // Shear rupture along the welds: brace 0.6 x 450 x 2 x 200 x 16 = 1 728 kN -> 0.3086; gusset 0.6 x 450 x 2 x 200 x 10 = 1 080 kN -> 0.4938.
  // Whitmore: l_w = 100 + 2 x 200 tan30 = 330.94 mm at the brace end, 90 mm from the chord across the axis: 90 + 165.47 = 255.47 mm; R_n = 345 x 2 554.7 = 881.4 kN; ratio 400/793.2 = 0.5043.
  const r = run({ 'b1.attach': 'WELD', cases: one(400, -350) })
  for (const [id, v] of Object.entries({ b1Weld: 0.5433, b1Net: 0.4433, b1GussetBlock: 0.4173, b1Base: 0.3086, b1GussetBase: 0.4938, b1Whitmore: 0.5043 })) near(check(r, id).ratio, v, 0.004, id)
  near(stepOf(r, 'b1Whitmore', 'l_{w,eff}'), 255.47, 1e-4, 'cut Whitmore'); assert.ok(!r.checks.some(k => k.id === 'b1Bolts')); assert.ok(r.detail.some(d => d.id === 'b1-weldLength') && r.detail.some(d => d.id === 'b1Weld-min'))
  // In compression the buckling length is the distance of the brace end from the chord, 90 mm: KL/r = 0.65 x 90 x sqrt(12)/10 = 20.3 < 25, so F_y governs (J4.4).
  const c = run({ 'b1.attach': 'WELD', cases: one(-400, 350) }); near(check(c, 'b1Buckling').capacity, 0.9 * 345 * 2554.7, 1e-3, 'J4.4 yielding'); assert.equal(check(c, 'b1Net').ratio, 0); assert.equal(check(c, 'b1Yield').ratio, 0)
})
test('two bolt lines: block shear of the gusset with its real end distance', () => {
  // Lines at +-30 mm. Last bolts at 340 mm: the outer one at x = -390.42 - 21.21 = -411.63 -> (450 - 411.63)/cos45 = 54.26 mm to the gusset end.
  // A_gv = 2 x (210 + 54.26) x 10 = 5 285.2; A_nv = 2 x (264.26 - 3.5 x 24) x 10 = 3 605.2; A_nt = (60 - 24) x 10 = 360
  // R_n = min(0.6 x 450 x 3 605.2; 0.6 x 345 x 5 285.2) + 450 x 360 = 973.4 + 162 = 1 135.4 kN; phi R_n = 851.6; ratio 0.4697. Bolts: 2 x 864 = 1 728 kN.
  const r = run({ 'b1.columns': 2, cases: one(400, -350) })
  near(check(r, 'b1GussetBlock').ratio, 0.4697, 0.004, 'block'); near(stepOf(r, 'b1GussetBlock', 'l_{e,g}'), 54.26, 1e-3, 'end'); near(check(r, 'b1Bolts').capacity, 0.75 * 1728e3, 1e-6, 'bolts'); assert.ok(r.detail.some(d => d.id === 'b1-gauge'))
  // Whitmore: 60 + 242.49 = 302.49 mm, but only 130 mm lie between the brace axis and the chord: 130 + 151.24 = 281.24 mm; net area (281.24 - 2 x 24) x 10 = 2 332.4 mm2.
  near(stepOf(r, 'b1Whitmore', 'l_{w,eff}'), 281.24, 1e-4, 'cut Whitmore'); near(stepOf(r, 'b1GussetNet', 'A_{n}'), 2332.4, 1e-4, 'An')
})
test('slip-critical bolts and bolt options', () => {
  // M20 8.8: T_b = 0.7 x 800 x 245 = 137 kN; r_n = 0.30 x 1.13 x 137 x 2 = 92.89 kN; 4 bolts 371.5 kN; phi = 1.00: 400/371.5 = 1.077.
  const r = run({ 'bolt.type': 'SLIP', cases: one(400, -350) }); near(check(r, 'b1Slip').ratio, 1.0767, 0.003, 'slip'); assert.equal(r.verdict, 'FAIL'); assert.match(check(r, 'b1Slip').label[1], /^Brace 1: /); assert.match(check(r, 'b2Slip').label[1], /^Brace 2: /)
  // One shear plane halves the bolt shear: 4 x 113.1 = 452.4 kN < bearing.
  near(check(run({ 'b1.planes': 1, cases: one(400, -350) }), 'b1Bolts').capacity, 0.75 * 4 * 360 * Math.PI * 100, 1e-6, 'single shear')
})
test('both braces in compression: the long free edge of the gusset', () => {
  // P1 = P2 = -240 kN: N' = -169.71 kN, M' = -14.43 kN.m, N'_c = 4 x 14.43/0.32 + 169.71 = 350.0 kN against phi R_n = 388.6 kN: 0.9007.
  const r = run({ cases: one(-240, -240) }); near(check(r, 'bBuckling').ratio, 0.9007, 0.004, 'free edge'); near(stepOf(r, 'bBuckling', "N'"), -169.71e3, 1e-4, "N'"); near(stepOf(r, 'bBuckling', "M'"), -14.43e6, 2e-3, "M'")
  // The chord web sees the whole normal force in compression: 339.41 kN on both J10.2 and J10.3.
  near(check(r, 'chordCrippling').demand, 339.41e3, 1e-4, 'crippling demand'); near(check(r, 'chordYielding').demand, 339.41e3, 1e-4, 'yielding demand'); assert.ok(r.checks.some(k => k.id === 'b1Buckling') && r.checks.some(k => k.id === 'b2Buckling'))
  // Both in tension: no compression on the chord web, crippling has no demand.
  assert.equal(check(run({ cases: one(240, 240) }), 'chordCrippling').ratio, 0)
  // A thicker gusset is stockier: t = 20 mm gives lambda = 0.912, Q = 1.34 - 0.486 x 0.912 = 0.897.
  near(stepOf(run({ 'gusset.t': 20, cases: one(-240, -240) }), 'bBuckling', 'Q'), 0.897, 2e-3, 'inelastic Q'); assert.equal(stepOf(run({ 'gusset.t': 30, cases: one(-240, -240) }), 'bBuckling', 'Q'), 1)
})
test('work point off the chord axis and off the middle of the gusset', () => {
  // e_v = 30 towards the gusset: a = 120 mm; e_x = 50: M_a = 35.36 x 0.050 - 530.33 x 0.120 = -61.87 kN.m.
  const r = run({ ev: 30, ex: 50, cases: one(400, -350) }); near(stepOf(r, 'aWeld', 'a'), 120, 1e-9, 'a'); near(stepOf(r, 'aWeld', 'M_{a}'), -61.87e6, 2e-4, 'Ma'); assert.ok(r.notes.some(n => /V_\{a\}e_\{v\}/.test(n[1])))
  assert.ok(!run({ cases: one(400, -350) }).notes.some(n => /V_\{a\}e_\{v\}/.test(n[1])))
  // Different angles: 35 and 60 degrees, a = 150: V_a = -350 cos60 - 400 cos35 = -502.66 kN; N_a = 400 sin35 - 350 sin60 = -73.68 kN; M_a = -75.40 kN.m.
  const q = run({ 'b1.theta': 35, 'b2.theta': 60, 'gusset.L': 1100, 'gusset.h': 360, cases: one(400, -350) }); assert.equal(q.status, 'COMPUTED'); near(stepOf(q, 'aWeld', 'V_{a}'), -502.66e3, 1e-4, 'Va'); near(stepOf(q, 'aWeld', 'N_{a}'), -73.68e3, 2e-4, 'Na'); near(stepOf(q, 'aWeld', 'M_{a}'), -75.40e6, 2e-4, 'Ma')
  const lay = layout(toInput(trussNode, formOf({ 'b1.theta': 35, 'b2.theta': 60 }))); near(lay.braces[0].x0, -150 / Math.tan(35 * Math.PI / 180), 1e-9, 'x1'); near(lay.braces[1].x0, 150 / Math.tan(60 * Math.PI / 180), 1e-9, 'x2')
})
test('a brace over the middle of the gusset: Section b-b is left to the engineer', () => {
  const r = run({ 'b1.theta': 90, 'gusset.h': 400 }); assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'REVIEW'); assert.equal(check(r, 'bShear').status, 'REVIEW'); assert.ok(!VIETNAMESE.test(check(r, 'bShear').reason[1]))
})

test('Whitmore sections of steep braces stop at the bisector: no part of the gusset is counted twice', () => {
  // 70 degrees, 6 bolts, brace end at 150 mm: l_1 = 190; free l_w = 2 x 350 tan30 = 404.1 mm. Middle of the section at x = -(150/tan70 + 190 cos70) = -119.6 mm.
  // Along the axis the work point is 150/sin70 = 159.63 mm further: a_f = (159.63 + 190) tan20 = 127.25 mm; chord face at 190 sin70/cos70 = 522 mm; l_w,eff = 254.51 mm.
  // phi R_n = 0.9 x 345 x 2 545.1 = 790.2 kN; 450/790.2 = 0.5694. Net rupture: 0.75 x 450 x (254.51 - 24) x 10 = 778.0 kN; 0.5784.
  const change = { 'b1.theta': 70, 'b2.theta': 70, 'b1.rows': 6, 'b2.rows': 6, 'gusset.h': 620, 'b1.c': 150, 'b2.c': 150 }; const r = run({ ...change, cases: one(450, 450) })
  assert.equal(r.status, 'COMPUTED'); near(stepOf(r, 'b1Whitmore', 'l_{w}'), 404.1, 1e-3, 'free width'); near(stepOf(r, 'b1Whitmore', 'x_{w}'), -119.6, 1e-3, 'x_w'); near(stepOf(r, 'b1Whitmore', 'a_{f}'), 127.25, 1e-3, 'a_f')
  for (const k of ['b1', 'b2']) { near(stepOf(r, `${k}Whitmore`, 'l_{w,eff}'), 254.51, 1e-3, 'l_w,eff'); near(check(r, `${k}Whitmore`).ratio, 0.5694, 0.002, 'yielding'); near(check(r, `${k}GussetNet`).ratio, 0.5784, 0.002, 'rupture') }
  // Any pair of angles and an eccentric work point: each segment stays on its own side of the bisector through the work point (e_x, -a).
  for (const [t1, t2, ex] of [[70, 70, 0], [45, 70, 0], [70, 50, 30], [60, 60, -40]]) {
    const lay = layout(toInput(trussNode, formOf({ ...change, 'b1.theta': t1, 'b2.theta': t2, ex }))); const dir = (t1 + (180 - t2)) / 2 * Math.PI / 180
    // Direction of the bisector measured from -x: positive side holds brace 2.
    for (const q of lay.braces) for (const [x, y] of q.whitmore) assert.ok(q.side * ((x - lay.ex) * Math.sin(dir) + (y + lay.a) * Math.cos(dir)) >= -1e-6, `${t1} ${t2} ${ex} brace ${q.n}`)
  }
  // The gusset end cuts the section on both sides alike, as Design Guide 29 Example 5.10 does (31.9 in. less 2 in. on each side).
  // Braces at 70 and 45 degrees, L = 480 mm: brace 1 has (240 - 119.6)/sin70 = 128.1 mm to the gusset end and (159.63 + 190) tan32.5 = 222.7 mm to the bisector: l_w,eff = 2 x 128.1 = 256.3 mm.
  const cut = layout(toInput(trussNode, formOf({ ...change, 'b2.theta': 45, 'gusset.L': 480 }))).braces[0]; near(cut.lw, 256.3, 1e-3, 'gusset end'); near(cut.outer, cut.half, 1e-9, 'symmetric')
})
test('chord end: J10.2 and J10.3 use the distance to the nearest edge of the gusset', () => {
  // l_end = 460: x_e = 460 - 450 = 10 mm. Yielding, Eq. J10-3: 345 x 9 x (2.5 x 28 + 900) = 3 011.9 kN.
  // Crippling, Eq. J10-5b: 0.40 x 81 x [1 + (4 x 3 - 0.2) x 0.51536] x 10 360.2 = 2 377.0 kN; phi R_n = 1 782.7 kN.
  const near10 = run({ 'chord.end': 460 }); near(stepOf(near10, 'chordYielding', 'x_{e}'), 10, 1e-9, 'x_e'); near(stepOf(near10, 'chordYielding', 'R_{n}'), 3011.85e3, 1e-6, 'J10-3'); near(check(near10, 'chordCrippling').capacity, 1782.7e3, 1e-3, 'J10-5b'); assert.ok(near10.notes.some(n => /within d of the chord end/.test(n[1])))
  // x_e = 200 mm lies between d/2 = 150 and d = 300: end formula for yielding, interior formula for crippling.
  const mid = run({ 'chord.end': 650 }); near(stepOf(mid, 'chordYielding', 'R_{n}'), 3011.85e3, 1e-6, 'J10-3'); near(check(mid, 'chordCrippling').capacity, 2839.2e3, 1e-3, 'J10-4')
  // x_e = 301 mm: interior formulas.
  const far = run({ 'chord.end': 751 }); near(stepOf(far, 'chordYielding', 'R_{n}'), 3229.2e3, 1e-6, 'J10-2'); assert.ok(!far.notes.some(n => /within d of the chord end/.test(n[1])))
})
test('detailing of the brace: side edge distance and limits of one ply', () => {
  const rule = (r, id) => { const d = r.detail.find(k => k.id === id); assert.ok(d, `${id} missing: ${r.detail.map(k => k.id)}`); return d }
  // Two lines at 60 mm in 100 mm: (100 - 60)/2 = 20 mm against 26 mm for M20 (Table J3.4M).
  const two = run({ 'b1.columns': 2 }); assert.equal(rule(two, 'b1-edge-h').value, 20); assert.equal(rule(two, 'b1-edge-h').limit, 26); assert.equal(rule(two, 'b1-edge-h').status, 'FAIL'); assert.equal(two.verdict, 'FAIL')
  assert.equal(rule(run({ 'b1.columns': 2, 'b1.width': 112 }), 'b1-edge-h').status, 'PASS')
  const slim = run({ 'b1.width': 40, 'b1.Ag': 1200, cases: one(100, -100) }); assert.equal(rule(slim, 'b1-edge-h').value, 20); assert.equal(slim.verdict, 'FAIL')
  // Total thickness 12 mm. Two shear planes: plies of 6 mm, 24t = 144 and 12t = 72 mm. One shear plane: 288 and 144 mm. (J3.5)
  const thin = { 'b1.t': 12, 'gusset.t': 16, 'b1.pitch': 200, 'b1.rows': 3, 'gusset.L': 1400, 'gusset.h': 520, cases: one(200, -200) }
  const pair = run(thin); assert.equal(rule(pair, 'b1-pitchMax').limit, 144); assert.equal(rule(pair, 'b1-pitchMax').status, 'FAIL'); assert.equal(rule(pair, 'b1-edgeMax').limit, 72)
  const single = run({ ...thin, 'b1.planes': 1 }); assert.equal(rule(single, 'b1-pitchMax').limit, 288); assert.equal(rule(single, 'b1-edgeMax').limit, 144)
  // The largest edge distance of J3.5 covers the side edge too: (200 - 0)/2 = 100 mm > 72 mm.
  assert.equal(rule(run({ ...thin, 'b1.pitch': 70, 'b1.width': 200, 'b1.c': 130 }), 'b1-edgeMax').status, 'FAIL')
  // Table J2.4, thinner part joined: 6 mm ply -> 3 mm fillet; one 12 mm part -> 5 mm.
  assert.equal(rule(run({ 'b1.attach': 'WELD', 'b1.t': 12, 'gusset.t': 16 }), 'b1Weld-min').limit, 3); assert.equal(rule(run({ 'b1.attach': 'WELD', 'b1.t': 12, 'gusset.t': 16, 'b1.faces': 1 }), 'b1Weld-min').limit, 5)
})
test('derived lengths and the weld angle are printed from the inputs', () => {
  const r = run(); const full = (id, label, keys) => { const s = check(r, id).steps.find(k => k.label === label); assert.ok(s, `${id} ${label}`); assert.deepEqual(Object.keys(s.vars).sort(), [...keys].sort(), `${id} ${label}`) }
  full('b1Bolts', 'l_{e,g}', ['L', 'h', 'x', 'y', 't']); full('b1Bolts', 'x_{b}', ['x', 'a', 's', 't']); full('b1Bolts', 'y_{b}', ['s', 't']); full('b1Bolts', 's_{n}', ['c', 'e', 'n', 's'])
  full('b2Buckling', 'l_{1}', ['c', 'e']); full('b1Whitmore', 'a_{c}', ['y', 't']); full('b1Whitmore', 'a_{f}', ['L', 'h', 'x', 'y', 'a', 'l', 't', 'p', 'q']); full('aWeld', 'sin θ', ['N', 'R'])
  near(stepOf(r, 'b1Bolts', 'x_{b}'), -390.42, 1e-4, 'x_b'); near(stepOf(r, 'b1Bolts', 'y_{b}'), 240.42, 1e-4, 'y_b'); near(stepOf(r, 'b2Buckling', 'l_{1}'), 130, 1e-9, 'l_1'); near(stepOf(r, 'aWeld', 'sin θ'), Math.sin(stepOf(r, 'aWeld', 'θ') * Math.PI / 180), 1e-9, 'theta')
  assert.equal(stepOf(run({ 'b1.columns': 2 }), 'b1Bolts', 'g_{o}'), 30)
  assert.ok(check(r, 'b1Whitmore').steps.find(s => s.label === 'l_{w}').clause.startsWith('AISC Design Guide 29'))
})

test('geometry that cannot be built', () => {
  const missing = change => { const r = run(change); assert.equal(r.status, 'INPUT_REQUIRED', JSON.stringify(change)); return r.missing }
  assert.deepEqual(missing({ 'gusset.h': 200 }), ['gusset.h']) // last bolts at y = 240 mm
  assert.deepEqual(missing({ 'gusset.L': 700 }), ['gusset.L']) // last bolts at x = +-390 mm, 26 mm edge needed
  assert.deepEqual(missing({ 'b1.c': 20 }), ['b1.c']) // corner of the brace end inside the chord: 20 sin45 - 50 cos45 < 0
  assert.deepEqual(missing({ 'b1.Ag': 380 }), ['b1.Ag']) // one hole takes 24 x 16 = 384 mm2
  assert.deepEqual(missing({ ex: 500 }), ['gusset.L']) // axis of brace 2 meets the chord face beyond the gusset
  assert.deepEqual(missing({ 'b1.theta': 80, 'b2.theta': 80, 'gusset.h': 400 }), ['b1.c', 'b2.c']) // the braces overlap
  assert.deepEqual(missing({ 'b2.columns': 2, 'b2.gauge': 100, 'gusset.L': 1000 }), ['b2.gauge']) // lines wider than the brace
  assert.deepEqual(missing({ 'chord.end': 100 }), ['chord.end']); assert.deepEqual(missing({ 'chord.end': 449 }), ['chord.end']); assert.equal(run({ 'chord.end': 450 }).status, 'COMPUTED') // 900/2 = 450 mm of gusset on each side
  assert.deepEqual(missing({ 'b2.attach': 'WELD', 'b2.l': 400 }), ['gusset.L', 'gusset.h'])
  assert.deepEqual(missing({ 'b1.theta': 10 }), ['b1.theta']); assert.deepEqual(missing({ 'gusset.t': 0 }), ['gusset.t']); assert.deepEqual(missing({ cases: one(0, 0) }), ['cases'])
})

function inspect(form, name) {
  const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t) && !/—/.test(t), `${name}: ${t}`) }
  const r = compute(trussNode, form); assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason); if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0 && Number.isFinite(k.ratio), `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english)
  for (const vi of [true, false]) { const f = trussNode.figure(toInput(trussNode, form), r, vi); assert.ok(f.shapes.length > 15 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); if (!vi) f.shapes.forEach(s => english(s[2])) }
  return r
}
test('every option, both methods, all editions: printed lines equal the values used, English text is English', () => {
  for (const t of [trussNode.title, trussNode.scope, trussNode.basis]) { assert.ok(!VIETNAMESE.test(t[1]) && !/—/.test(t.join())) }
  for (const f of fieldsOf(trussNode)) assert.ok(!VIETNAMESE.test(f.label[1]) && f.label[0] && !/—/.test(f.label.join()), f.key)
  for (const method of ['LRFD', 'ASD']) {
    const base = formOf({}, method); inspect(base, method)
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(trussNode)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'num') { const form = structuredClone(base); write(form, f.key, null); assert.equal(compute(trussNode, form).status, !f.show || f.show(form) ? 'INPUT_REQUIRED' : 'COMPUTED', `${f.key} empty`) }
    }
    for (const k of ['P1', 'P2']) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; inspect(form, `${method} ${k}=${v}`) }
    for (const change of [{ 'b1.attach': 'WELD', 'b2.attach': 'WELD' }, { 'b1.attach': 'WELD', 'b1.faces': 1 }, { 'b2.columns': 2 }, { ev: -30, ex: -40, 'gusset.L': 1000 }, { 'b1.theta': 90, 'gusset.h': 400 }, { 'b1.theta': 35, 'b2.theta': 60, 'gusset.L': 1100, 'gusset.h': 360 }, { 'chord.end': 460 }, { 'bolt.type': 'SLIP', 'bolt.grade': 'A307' }]) inspect(formOf(change, method), `${method} ${JSON.stringify(change)}`)
  }
  // Twice the load never lowers a utilisation.
  const a = run(); const form = formOf(); for (const c of form.cases) { c.P1 *= 2; c.P2 *= 2 } const b = compute(trussNode, form)
  for (const k of a.checks) assert.ok(check(b, k.id).ratio >= k.ratio - 1e-9, k.id)
  // Hidden fields left empty do not stop the calculation.
  const welded = formOf({ 'b1.attach': 'WELD', 'b2.attach': 'WELD' }); for (const k of ['b1.rows', 'b1.pitch', 'b2.edge', 'b2.planes', 'bolt.d', 'b1.gauge']) write(welded, k, null)
  assert.equal(compute(trussNode, welded).status, 'COMPUTED')
})

test('the 3D model and the 2D figure draw from the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const welded = formOf({ 'b1.attach': 'WELD', 'b2.attach': 'WELD' }); for (const k of ['b1.rows', 'b1.columns', 'b1.pitch', 'b1.gauge', 'b1.edge', 'b1.planes', 'b2.rows', 'b2.pitch', 'bolt.d']) write(welded, k, null)
  const forms = [formOf(), welded, formOf({ 'b1.attach': 'WELD', 'b1.faces': 1 }), formOf({ 'b2.columns': 2, 'b2.planes': 1 }), formOf({ 'b1.theta': 90, 'gusset.h': 400, ev: 40, ex: -30 }), formOf({ 'b1.l': null, 'b1.w': null, 'b1.faces': null, 'b1.gauge': null })]
  for (const form of forms) for (const vi of [true, false]) {
    const [model] = model3d(toInput(trussNode, form), vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length === 3 && model.scene.legend.length >= 6)
    assert.ok(!/NaN|undefined|Infinity/.test(model.scene.legend.join()) && (vi || !VIETNAMESE.test(model.scene.legend.join() + model.title)))
    for (const view of VIEWS) { const f = draw(model.scene, { ...model.view, ...view }); assert.ok(f.shapes.length > 50 && !/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes))) }
    const f = trussNode.figure(toInput(trussNode, form), null, vi); assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)))
  }
  // The model follows the input: gusset length and height, and three prisms of eight faces for each added bolt.
  const sceneOf = change => model3d(toInput(trussNode, formOf(change)), false)[0].scene
  const extent = (s, axis, fill) => { const v = s.items.filter(i => i.fill === fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  const PLATE = '#8fb0cf'; assert.equal(Math.round(extent(sceneOf({}), 0, PLATE)), 900); assert.equal(Math.round(extent(sceneOf({}), 2, PLATE)), 320); assert.equal(Math.round(extent(sceneOf({ 'gusset.L': 1000, 'gusset.h': 350 }), 0, PLATE)), 1000)
  const faces = change => sceneOf(change).items.filter(i => i.fill).length; assert.equal(faces({ 'b1.rows': 5, 'gusset.h': 380, 'gusset.L': 1000 }) - faces({ 'gusset.h': 380, 'gusset.L': 1000 }), 24)
  // 2D figure: the gusset rectangle keeps its proportions and both dimensions are written.
  const fig = trussNode.figure(toInput(trussNode, formOf()), null, false); const plate = fig.shapes.find(s => s[0] === 'rect' && s[1].fill === PLATE)[1]
  near(plate.width / plate.height, 900 / 320, 0.01, 'proportion'); const texts = fig.shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | '); assert.match(texts, /L = 900/); assert.match(texts, /h = 320/); assert.match(texts, /1: θ = 45°/); assert.match(texts, /2: θ = 45°/)
  assert.equal(fig.shapes.filter(s => s[0] === 'circle').length, 8 + 1) // eight bolts and the work point
})

test('report in both languages', () => {
  for (const method of ['LRFD', 'ASD']) for (const locale of ['vi', 'en']) {
    const report = buildModuleReport({ calculator: trussNode, form: formOf({}, method), locale }); const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object|—/.test(text.replace(/"—"/g, '""')), `${method} ${locale}`)
    if (locale === 'en') { assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined); const refs = JSON.stringify(report.blocks.find(b => b.heading === 'References')); assert.match(refs, /360-10/); assert.match(refs, /Design Guide 29/); assert.doesNotMatch(text, /AISC Manual|Steel Construction Manual/); assert.doesNotMatch(refs, /318|341-16|358/) }
  }
})
