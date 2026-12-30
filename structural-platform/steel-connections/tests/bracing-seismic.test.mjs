/** Printed examples: Design Guide 29 Example 5.1 (uniform force method) and a published RBS design for a W30x99. US units converted to SI. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { uniformForce } from '../modules/bracing.mjs'
import { CALCULATORS } from '../modules/index.mjs'
import { compute, defaults, write } from '../modules/base.mjs'
const IN = 25.4; const KIP = 4.4482216
const near = (a, b, tol, name) => assert.ok(Math.abs(a / b - 1) <= tol, `${name}: ${a} against ${b}`)

test('uniform force method, DG29 Example 5.1', () => {
  for (const [P, Vc, Vb, Hc, Hb] of [[840, 302, 269, 176, 440], [560, 201, 179, 117, 293]]) {
    const u = uniformForce({ P: P * KIP, theta: Math.atan(12 / 11.125) * 180 / Math.PI, eb: 10.7 * IN, ec: 7 * IN, abar: 17.5 * IN, bbar: 12 * IN, moment: 'BEAM' })
    near(u.a, 17.5 * IN, 0.005, 'alpha'); near(u.r, 33.4 * IN, 0.005, 'r'); near(u.Vc, Vc * KIP, 0.006, 'Vc'); near(u.Vb, Vb * KIP, 0.006, 'Vb'); near(u.Hc, Hc * KIP, 0.006, 'Hc'); near(u.Hb, Hb * KIP, 0.006, 'Hb')
    near(Math.hypot(u.Vc + u.Vb, u.Hc + u.Hb), P * KIP, 1e-9, 'equilibrium')
  }
})
test('plastic modulus at the centre of the reduced section, W30x99', () => {
  const c = CALCULATORS.rbs; const form = defaults(c)
  for (const [k, v] of Object.entries({ 'beam.d': 29.7 * IN, 'beam.bf': 10.5 * IN, 'beam.tf': 0.67 * IN, 'beam.tw': 0.52 * IN, 'beam.Zx': 312 * IN ** 3, 'rbs.a': 7 * IN, 'rbs.b': 20 * IN, 'rbs.c': 2.63 * IN })) write(form, k, v)
  const step = compute(c, form).checks.flatMap(k => k.steps).find(s => s.label === 'Z_{RBS}')
  near(step.value, 209.9 * IN ** 3, 0.003, 'Z_RBS')
})
