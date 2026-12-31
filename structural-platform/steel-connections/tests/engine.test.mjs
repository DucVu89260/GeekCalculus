/**
 * Engine against printed worked examples of AISC Design Guide 29 (2014, AISC 360-10), converted from US units.
 * Tolerance follows the three significant figures of the guide.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import { context } from '../engine/core.mjs'

const IN = 25.4; const KIP = 4448.2216; const KSI = 6.894757
const near = (value, expected, tolerance, what) => assert.ok(Math.abs(value / expected - 1) <= tolerance, `${what}: ${value} against ${expected}`)
const both = (state, lrfd, asd, tolerance = 0.006) => { near(context().available(state.Rn, state.phi) / KIP, lrfd, tolerance, state.label[1]); near(context({ method: 'ASD' }).available(state.Rn, state.phi) / KIP, asd, tolerance, state.label[1]) }
const at = (degrees, e) => { const a = degrees * Math.PI / 180; return { Px: Math.sin(a), Py: -Math.cos(a), M: -Math.cos(a) * e } }

test('bolt group coefficients C, instantaneous centre (values quoted from Manual Tables 7-7 and 7-8)', () => {
  const C = (rows, ex, angle) => B.boltCoefficient(B.pattern({ rows, columns: 2, pitch: 3 * IN, gauge: 3 * IN }), at(angle, ex * IN)).C
  near(C(4, 4.5, 15), 4.53, 0.01, '15°'); near(C(11, 3.5, 30), 19.6, 0.01, '30°'); near(C(4, 1.5, 30), 6.9, 0.02, '30°, interpolated')
})
test('weld group coefficients C, instantaneous centre (values quoted from Manual Tables 8-4 and 8-8)', () => {
  const l = 10; const unit = 0.6 * 70 * Math.SQRT1_2 / 16
  const C = (segments, a, angle) => W.weldCoefficient(segments, at(angle, a * l)).C * unit / l
  const lines = [[0, 0, 0, l], [0, 0, 0, l]]; const channel = k => [[0, 0, 0, l], [0, 0, k * l, 0], [0, l, k * l, l]]
  near(C(lines, 0.213, 0), 3.46, 0.006, '8-4'); near(C(lines, 0.129, 0), 3.69, 0.006, '8-4'); near(C(channel(0.28), 0.27, 0), 2.8, 0.006, '8-8'); near(C(channel(0.241), 0.237, 45), 2.98, 0.006, '8-8 at 45°')
})
test('Example 5.1: gusset plate and brace', () => {
  const s = IN * IN
  both(P.blockShear({ Agv: 39 * s, Anv: 26 * s, Ant: 7 * s, Fy: 36 * KSI, Fu: 58 * KSI }), 938, 625); both(P.blockShear({ Agv: 39 * s, Anv: 26 * s, Ant: 2 * s, Fy: 50 * KSI, Fu: 65 * KSI }), 855, 570)
  const w = P.whitmore({ start: 3, length: 18 }).w; near(w, 23.8, 0.003, 'Whitmore')
  both(P.tensionYield({ Ag: 21.5 * s, Fy: 50 * KSI }), 968, 644)
  both(P.compression({ t: IN, width: 20.9 * IN, L: 9.76 * IN, K: 0.5, Fy: 50 * KSI }), 941, 626)
  // 7/8 in. A490-X bolts: Fnv = 84 ksi; 14 bolts in two lines with 3 in. pitch
  const bolt = { d: 0.875 * IN, dh: 0.9375 * IN, dl: 0.9375 * IN, Ab: 0.601 * s, Fnv: 68 * KSI * 2, Fnt: 1 }
  const line = B.boltLine(context(), bolt, { rows: 7, columns: 2, pitch: 3 * IN, plies: [{ t: IN, Fu: 65 * KSI, edge: 1.5 * IN }] })
  both({ ...line, label: ['', 'bolt group'] }, 856, 571, 0.006)
})
test('Example 5.2: web local crippling and yielding of the beam', () => {
  const beam = { d: 20.7 * IN, tw: 0.35 * IN, tf: 0.45 * IN, k: 0.95 * IN, Fy: 50 * KSI }
  both(P.webYielding(beam, { lb: 31.5 * IN, end: 15 * IN }), 593, 395); both(P.webCrippling(beam, { lb: 31.5 * IN, end: 15 * IN }), 415, 276)
})
test('prying: thickness at which a bolt works without prying', () => {
  const r = P.prying(context(), { T: 10 * KIP, B: 24.2 * KIP, b: 2.25 * IN, a: 2.25 * IN, p: 3 * IN, t: 0.5 * IN, Fu: 65 * KSI, d: 0.875 * IN, dh: 0.9375 * IN })
  near(r.tc / IN, 0.999, 0.004, 'tc'); assert.ok(r.Ta < 24.2 * KIP)
  assert.equal(P.prying(context(), { T: 1, B: 24.2 * KIP, b: 2.25 * IN, a: 2.25 * IN, p: 3 * IN, t: 1.1 * IN, Fu: 65 * KSI, d: 0.875 * IN, dh: 0.9375 * IN }).Ta, 24.2 * KIP)
})
test('hand checks: fillets, elastic groups, editions', () => {
  near(W.fillet({ w: 6, L: 100, Fexx: 482, theta: 90 }).Rn, 1.5 * 0.6 * 482 * 6 * Math.SQRT1_2 * 100, 1e-9, 'transverse fillet')
  assert.equal(W.lengthFactor(1200, 6), 0.8); assert.equal(W.lengthFactor(600, 6), 1)
  const g = B.elasticGroup(B.pattern({ rows: 2, columns: 2, pitch: 100, gauge: 100 }), { Py: -40, M: -2000 }); near(g.J, 20000, 1e-9, 'J'); near(g.max, Math.hypot(5, 15), 1e-9, 'corner bolt')
  assert.equal(B.gradesOf('360-10').A490M.N, 457); assert.equal(B.gradesOf('360-10').A490M.X, 579); assert.throws(() => context({ edition: '360-05' }))
})

test('bolt line of a lap: the free edges of the two plies belong to two different end bolts', async () => {
  const B = await import('../engine/bolts.mjs'); const { context } = await import('../engine/core.mjs'); const ctx = context({ method: 'LRFD', edition: '360-10' }); const b = B.bolt({ d: 24, grade: '10.9', threads: 'X', type: 'STD' })
  const line = (e1, e2, rows = 3) => B.boltLine(ctx, b, { rows, pitch: 75, plies: [{ t: 8, Fu: 400, edge: e1 }, { t: 8, Fu: 400, edge: e2 }] }).Rn
  // End bolt: 1.2(40 − d_h/2)·8·400; inner bolt: 1.2(75 − d_h)·8·400, at most 2.4·24·8·400 = 184 320.
  const end = 1.2 * (40 - b.dl / 2) * 3200; const inner = Math.min(1.2 * (75 - b.dl) * 3200, 184320)
  assert.ok(end < inner); assert.ok(Math.abs(line(40, 40) - (2 * end + inner)) < 1); assert.ok(Math.abs(line(40, Infinity) - (end + 2 * inner)) < 1); assert.ok(Math.abs(line(40, 40, 1) - end) < 1)
})
test('cast-in anchors: a negative shear acts towards the other edge', async () => {
  const { headedAnchor } = await import('../modules/bases.mjs'); const { compute, defaults } = await import('../modules/base.mjs')
  const run = (cx1, cx2, V, M) => { const f = defaults(headedAnchor); f.cx1 = cx1; f.cx2 = cx2; f.cases = [{ name: 'a', N: 50, V, M }]; return compute(headedAnchor, f).checks.map(k => k.ratio) }
  assert.deepEqual(run(300, 700, -30, -5), run(700, 300, 30, 5)); assert.notDeepEqual(run(300, 700, -30, -5), run(300, 700, 30, 5))
})
