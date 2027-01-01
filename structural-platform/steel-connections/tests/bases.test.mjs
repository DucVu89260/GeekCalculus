/** Column bases against printed worked examples of AISC Design Guide 1, 3rd edition (2024), converted from US units. */
import assert from 'node:assert/strict'
import test from 'node:test'
import * as A from '../engine/anchors.mjs'
import { compute, defaults } from '../modules/base.mjs'
import { momentBase, shearLug, simpleBase } from '../modules/bases.mjs'

const IN = 25.4; const KIP = 4.4482216; const KSI = 6.894757; const LBF = KIP * 1000; const KIN = KIP * IN / 1000
const near = (value, expected, what, tolerance = 0.01) => assert.ok(Math.abs(value / expected - 1) <= tolerance, `${what}: ${value} against ${expected}`)
const inch = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? v * IN : v]))
const W12x96 = { shape: 'I', ...inch({ d: 12.7, bf: 12.2, tf: 0.9, tw: 0.55 }), Fy: 50 * KSI }
function solve(calculator, method, { column, plate, conc, rod = {}, lug, load, more = {} }) {
  const form = { ...defaults(calculator), ...more, method, cases: [load] }
  Object.assign(form.column, column); Object.assign(form.plate, inch(plate), { Fy: 50 * KSI, rods: 2 }); if (calculator === simpleBase) Object.assign(form.plate, { bolts: 4, g: plate.s * IN, p: (plate.N - 2 * plate.edge) * IN }); Object.assign(form.conc, conc); Object.assign(form.rod, rod); if (lug) Object.assign(form.lug, inch(lug), { Fy: 50 * KSI, Fu: 65 * KSI }); Object.assign(form.weld, { Fexx: 70 * KSI })
  const r = compute(calculator, form); return { r, at: (id, label) => { const c = r.checks.find(k => k.id === id); assert.ok(c, id); return label ? c.steps.find(s => s.label === label).value : c } }
}
// Required thickness from the flexure ratio of a plate of known thickness.
const required = (check, t) => t * Math.sqrt(check.ratio)

test('Example 4.7-2: concentric compression, W12×96', () => {
  for (const [method, P] of [['LRFD', 700], ['ASD', 466]]) {
    const { at } = solve(simpleBase, method, { column: W12x96, plate: { N: 20, B: 18, t: 1.25, s: 4, edge: 6 }, conc: { fc: 4 * KSI, N: 1000, B: 900 }, load: { N: -P * KIP, V: 0 } })
    near(required(at('plateBearing'), 1.25), 1.21, `${method} thickness`); near(at('plateBearing', "n") / IN, 4.12, 'n')
  }
})
test('Example 4.7-3: uplift, rods inside a W10×45', () => {
  for (const [method, P, t, unit] of [['LRFD', 70, 0.882, 4.78], ['ASD', 45, 0.869, 3.09]]) {
    const { at } = solve(simpleBase, method, { column: { shape: 'I', ...inch({ d: 10.1, bf: 8.02, tf: 0.62, tw: 0.35 }), Fy: 50 * KSI }, plate: { N: 14, B: 14, t: 1, s: 4, edge: 5, w: 3 / 16 }, conc: { fc: 4 * KSI, N: 5000, B: 5000 }, load: { N: P * KIP, V: 0 } })
    near(required(at('plateTension'), 1), t, `${method} thickness`); near(at('webWeld').demand / (LBF / IN), unit, `${method} weld force`); near(at('webTension').ratio, method === 'LRFD' ? 27.3 / 45 : 17.7 / 29.9, 'web')
  }
  const r = A.rod({ d: 22, grade: 'F1554_36', Fy: 36 * KSI, Fu: 58 * KSI }); const inch78 = { ...r, d: 7 / 8 * IN, Abrg: 1.19 * IN * IN }
  near(A.pullout({ r: inch78, fc: 4 * KSI }).Rn * 0.7 / LBF, 26.7, 'nut'); near(A.pullout({ r: inch78, fc: 4 * KSI, eh: 2.63 * IN }).Rn * 0.7 / LBF, 5.8, 'hook')
})
test('Example 4.7-5: shear lug', () => {
  for (const [method, V, Y, T, need, u] of [['LRFD', 25, 0.0967, 6.41, 7.91, 0.833], ['ASD', 16, 0.093, 4.1, 5.06, 0.801]]) {
    const { at } = solve(shearLug, method, { column: { shape: 'I', ...inch({ d: 14, bf: 14.5, tf: 0.71, tw: 0.44 }), Fy: 50 * KSI }, plate: { N: 15, B: 15, t: 1.25, s: 8.5, edge: 3.25 }, conc: { fc: 4 * KSI, N: 30 * IN, B: 10000, h: 2000, grout: 2 * IN }, rod: { hef: 12 * IN, d: 20 }, lug: { b: 8, h: 2, t: 1, w: 5 / 16 }, load: { N: 0, M: 0, V: V * KIP }, more: { factor: 1 } })
    if (method === 'LRFD') { near(at('lugBearing').capacity / LBF, 70.9, 'bearing'); near(at('lugBreakout').capacity / LBF, 26.1, 'shear breakout', 0.02); near(at('breakout').capacity / LBF, 38.6, 'tension breakout', 0.02) }
    near(at('equilibrium', 'Y') / IN, Y, `${method} Y`, 0.012); near(at('equilibrium', 'T') / LBF, T, `${method} T`, 0.012); near(at('lugWeld').demand / (LBF / IN), need, `${method} weld`); near(at('lugInteraction').ratio, u, `${method} interaction`)
  }
})
test('Example 4.7-11: large moment, W12×96', () => {
  for (const [method, P, M, Y, T, tension] of [['LRFD', 376, 3600, 8.6, 42, 0.755], ['ASD', 260, 2500, 9.1, 33.9, 0.829]]) {
    const plate = { N: 24, B: 22, t: 2, s: 12, edge: 2.75 }; const { at } = solve(momentBase, method, { column: W12x96, plate, conc: { fc: 4 * KSI, N: 24 * IN, B: 22 * IN, h: 900 }, load: { N: -P * KIP, M: M * KIN, V: 0 }, rod: { hef: 18 * IN } })
    near(at('equilibrium', 'Y') / IN, Y, `${method} Y`, 0.012); near(at('equilibrium', 'T') / LBF, T, `${method} T`, 0.05); near(required(at('plateBearing'), 2), 1.92, 'bearing side'); near(at('plateTension', 'x') / IN, 3.35, 'x')
    near(required(at('plateTension'), 2) * Math.sqrt(at('plateTension', 'b_{eff}') / IN / 22), tension, `${method} tension side at the guide's full width`, 0.03) // the module uses a smaller effective width
  }
  const c = A.breakoutTension({ x: { a: 27 * IN, n: 1, s: 0, b: 27 * IN }, y: { a: 1e4, n: 2, s: 12 * IN, b: 1e4 }, hef: 18 * IN, fc: 4 * KSI })
  near(c.Rn * 0.7 / LBF, 106, 'breakout')
})
