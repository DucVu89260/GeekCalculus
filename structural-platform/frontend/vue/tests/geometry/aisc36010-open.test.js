import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import katex from 'katex'
import { fileURLToPath } from 'node:url'

const bundle = buildSync({
  entryPoints: [fileURLToPath(new URL('../../../../standards/aisc360-10-open.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  alias: { 'decimal.js': 'decimal.js' },
})
const { calculateOpen } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
const base = {
  profile: 'channel',
  method: 'LRFD',
  fy: 320,
  fu: 450,
  depth: 200,
  width: 80,
  web_thickness: 8,
  flange_thickness: 10,
  thickness: 10,
  distance: 10,
  diameter: 100,
  klx: 3000,
  kly: 3000,
  klz: 3000,
  lb: 500,
  length: 2000,
  connector: 'welded',
  spacing: 300,
  angleMode: 'centroid',
  braced: true,
  reverse: false,
  n: -50,
  mx: 2,
  my: 0,
  vx: 0,
  vy: 0,
  torque: 0,
}
const near = (a, b) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-8 * Math.max(1, Math.abs(b)), a + ' vs ' + b)
const row = (r, id) => r.rows.find((v) => v.id === id)
async function calc(p = {}) {
  const r = await calculateOpen({ ...base, ...p })
  r.equations.forEach(([, tex]) => katex.renderToString(tex, { throwOnError: true }))
  return r
}
test('Solid round F11 yield cap, Euler branch, resultant bending and D2 rupture', async () => {
  const r = await calc({ profile: 'circle', klx: 6000, mx: 3, my: 4, vy: 1 })
  near(row(r, 'M').nominal, (1.6 * 320 * Math.PI) / 32)
  near(row(r, 'M').demand, 5)
  near(row(r, 'Pc').nominal, ((0.877 * Math.PI ** 2 * 200000) / 240 ** 2) * 2.5 * Math.PI)
  assert.equal(row(r, 'V').available, null)
  const asd = await calc({ profile: 'circle', method: 'ASD', ae: 2000, n: 90 })
  near(row(asd, 'Pu').available, 450)
  near(asd.interaction.ratio, 0.2 + ((8 / 9) * 2) / row(asd, 'M').available)
  assert.equal((await calc({ profile: 'circle', n: 10 })).interaction, null)
})
test('Channel F2 compact yield and LTB intervals, F6 and both shear areas', async () => {
  const r = await calc()
  near(row(r, 'Mx').nominal, (320 * (80 * 200 ** 2 - 72 * 180 ** 2)) / 4e6)
  near(row(r, 'Vx').nominal, 307.2)
  near(row(r, 'Vy').nominal, 307.2)
  const lp = r.trace['Lp (mm)'],
    lr = r.trace['Lr (mm)']
  const half = await calc({ lb: (lp + lr) / 2 })
  const ix = (80 * 200 ** 3 - 72 * 180 ** 3) / 12
  near(row(half, 'Mx').nominal, (row(r, 'Mx').nominal + (0.7 * 320 * ix) / 1e8) / 2)
  assert.equal(row(await calc({ lb: 2 * lr }), 'Mx').clause, 'F2-3')
  const wide = await calc({ width: 120 })
  assert.equal(row(wide, 'Mx').ratio, null)
  assert.equal(row(wide, 'My').clause, 'F6-2')
  assert.equal(wide.interaction, null)
  const long = await calc({ klz: 50000 })
  assert.ok(row(long, 'Pc').available <= row(r, 'Pc').available)
})
test('Tee stem sign and E4-2, local buckling, unsupported second axis', async () => {
  const plus = await calc({ profile: 'tee', depth: 140, width: 120 })
  const minus = await calc({ profile: 'tee', depth: 140, width: 120, mx: -2, my: 1 })
  near(plus.trace.A, 2240)
  assert.ok(plus.trace.B > 0 && minus.trace.B < 0)
  near(minus.trace['Mp (kN·m)'], (320 * minus.trace['Sx (mm³)']) / 1e6)
  near(minus.trace['MLB (kN·m)'], minus.trace['Mp (kN·m)'])
  assert.match(row(plus, 'Pc').clause, /E4-2/)
  assert.equal(minus.interaction, null)
  const slender = await calc({ profile: 'tee', depth: 300, mx: -2 })
  near(slender.trace['MLB (kN·m)'], (0.69 * 200000 * slender.trace['Sx (mm³)']) / 37.5 ** 2 / 1e6)
  assert.match(row(slender, 'Pc').clause, /E7/)
})
test('Single angle E5 equivalent length, E7, restraint and G4', async () => {
  const a = { profile: 'angle', depth: 80, mx: 0, angleMode: 'long' }
  const r = await calc(a)
  near(r.trace.A, 1500)
  near(r.trace.kx, 32 + (1.25 * 2000) / r.trace.ry)
  near(row(r, 'Vx').nominal, 153.6)
  near((await calc({ ...a, length: 1000 })).trace.kx, 72 + (0.75 * 1000) / r.trace.ry)
  assert.equal(row(await calc({ ...a, vy: 1 }), 'Pc').available, null)
  assert.equal(row(await calc({ ...a, depth: 210 }), 'Pc').available, null)
  const slender = await calc({ ...a, depth: 130 })
  near(slender.trace.Q, 1.34 - (0.76 * 13) / 25)
  const simple = await calc({ ...a, angleMode: 'centroid', mx: 2, n: 0 })
  near(row(simple, 'Mx').nominal, (1.5 * 320 * simple.trace['Sx (mm³)']) / 1e6)
  const bare = await calc({ ...a, n: 0, mx: 2, braced: false, lb: 2000 })
  near(
    bare.trace['Me,Mx (kN·m)'],
    (((0.66 * 200000 * 80 ** 4 * 10) / 2000 ** 2) * (Math.sqrt(1 + 0.78 * (20000 / 6400) ** 2) - 1)) / 1e6,
  )
  assert.equal((await calc({ ...a, mx: 2 })).interaction, null)
})
test('Single angle F10.3 checks the leg compressed by a reversed moment', async () => {
  // Hand section 200x200x6: two rectangles 200x6 and 6x194, moments about the centroid.
  const A = 1200 + 1164,
    c = (1200 * 3 + 1164 * 103) / A
  const I = (200 * 6 ** 3 + 6 * 194 ** 3) / 12 + 1200 * (c - 3) ** 2 + 1164 * (103 - c) ** 2
  // b/t = 33.3 > 0.91√(E/Fy) = 21.9: F10-9 Fcr = 0.71E/(b/t)², F10-8 Mn = Fcr Sc at the heel fibre.
  const mn = (((0.71 * 200000) / (200 / 6) ** 2) * (I / c)) / 1e6
  const thin = { profile: 'angle', fy: 345, depth: 200, width: 200, thickness: 6, n: 0 }
  near(Math.round(mn * 100) / 100, 23.4)
  const x = await calc({ ...thin, mx: -25 })
  near(row(x, 'Mx').nominal, mn)
  assert.match(row(x, 'Mx').clause, /F10\.3/)
  assert.equal(x.status, 'FAIL')
  near(row(await calc({ ...thin, mx: 0, my: -25 }), 'My').nominal, mn)
  // Without lateral-torsional restraint F10.3 uses 0.80 of the geometric-axis modulus.
  near(row(await calc({ ...thin, mx: -5, braced: false, lb: 500 }), 'Mx').nominal, 0.8 * mn)
  // Unequal legs: the slenderness belongs to the compressed leg (200/6), not to the 120 mm leg.
  const a2 = 1200 + 684,
    c2 = (1200 * 3 + 684 * 63) / a2
  const i2 = (200 * 6 ** 3 + 6 * 114 ** 3) / 12 + 1200 * (c2 - 3) ** 2 + 684 * (63 - c2) ** 2
  const expected = Math.min(1.5 * 345 * (i2 / (120 - c2)), (127.8 * i2) / c2) / 1e6
  near(row(await calc({ ...thin, depth: 120, mx: -5 }), 'Mx').nominal, expected)
  near(row(await calc({ ...thin, width: 120, mx: 0, my: -5 }), 'My').nominal, expected)
  // A compact compressed leg keeps the F10-1 yield limit.
  const compact = await calc({ profile: 'angle', depth: 80, n: 0, mx: -2 })
  near(row(compact, 'Mx').nominal, (1.5 * 320 * compact.trace['Sx (mm³)']) / 1e6)
  assert.equal(row(compact, 'Mx').clause, 'F10-1')
})
test('Back-to-back pair E6 connector modification, pitch limit and F9 sign', async () => {
  const p = { profile: 'double_angle', depth: 80 }
  const r = await calc(p)
  near(r.trace.A, 3000)
  assert.match(row(r, 'Pc').clause, /E6-2a/)
  assert.ok(r.trace.B < 0)
  const snug = await calc({ ...p, connector: 'snug', mx: -2 })
  near(snug.trace.ky, Math.hypot(3000 / snug.trace.ry, 300 / snug.trace['ri (mm)']))
  assert.ok(snug.trace.B > 0)
  near(row(snug, 'Vy').nominal, 307.2)
  assert.equal(row(await calc({ ...p, spacing: 5000 }), 'Pc').available, null)
  const spaced = await calc({ ...p, spacing: 700, klx: 6000 })
  near(spaced.trace.ky, Math.hypot(3000 / spaced.trace.ry, 350 / spaced.trace['ri (mm)']))
})
test('Invalid inputs, excluded checks and method-specific factors', async () => {
  for (const bad of [
    { depth: -1 },
    { lb: 0 },
    { ae: 1e5 },
    { torque: NaN },
    { profile: 'double_angle', distance: 0 },
    { profile: 'other' },
    { method: 'unknown' },
  ])
    await assert.rejects(() => calc(bad), RangeError)
  const r = await calc({ method: 'ASD', torque: 3 })
  near(row(r, 'Pt').available, (3040 * 0.32) / 1.67)
  assert.equal(r.interaction, null)
  assert.equal(r.status, 'REVIEW_REQUIRED')
  assert.equal((await calc({ mx: 2000 })).status, 'FAIL')
})
test('Solid round torsional elastic screen never substitutes for G or full H3', async () => {
  const r = await calc({ profile: 'circle', torque: 3, vy: 4, vx: -3 })
  near(row(r, 'τT+V').demand, (16 * 3) / Math.PI + (4 * 5000) / (3 * 2500 * Math.PI))
  near(row(r, 'τT+V').available, 172.8)
  assert.equal(row(r, 'T').available, null)
  assert.equal(row(r, 'V').available, null)
  assert.equal(r.interaction, null)
})
