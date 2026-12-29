import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import katex from 'katex'
import { fileURLToPath } from 'node:url'

const bundle = buildSync({
  entryPoints: [fileURLToPath(new URL('../../../../standards/aisc360-10-hss.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  alias: { 'decimal.js': 'decimal.js' },
})
const { calculateHss, hssEquations } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
const base = {
  profile: 'chs',
  method: 'LRFD',
  fabrication: 'SAW',
  diameter: 200,
  tn: 10,
  fy: 320,
  fu: 450,
  klx: 3000,
  kly: 3000,
  lv: 1500,
  length: 3000,
  n: -100,
  mx: 10,
  my: 0,
  vx: 3,
  vy: 4,
  torque: 0,
}
const rhs = { profile: 'shs_rhs', width: 200, height: 300 }
const near = (x, y) =>
  assert.ok(Number.isFinite(x) && Math.abs(x - y) <= 1e-8 * Math.max(1, Math.abs(y)), x + ' vs ' + y)
const row = (r, id) => r.rows.find((a) => a.id === id)
async function calc(p = {}) {
  const result = await calculateHss({ ...base, ...p })
  for (const [, tex] of hssEquations(result)) katex.renderToString(tex, { throwOnError: true })
  return result
}

test('CHS annulus hand check, D2 E3 F8 G6 and LRFD/ASD', async () => {
  const r = await calc()
  const area = 1900 * Math.PI,
    radius = Math.sqrt(4525)
  near(r.trace.A, area)
  near(r.trace.rx, radius)
  near(row(r, 'Pt').available, (0.9 * 320 * area) / 1000)
  near(row(r, 'Mx').nominal, (320 * (200 ** 3 - 180 ** 3)) / 6e6)
  near(row(r, 'V').nominal, (96 * area) / 1000)
  near(row(r, 'V').demand, 5)
  const fe = (Math.PI ** 2 * 200000 * 4525) / 9000000
  near(row(r, 'Pc').nominal, (area * 320 * Math.exp((Math.log(0.658) * 320) / fe)) / 1000)
  const asd = await calc({ method: 'ASD', ae: 3000, n: 200, klx: 20000 })
  near(row(asd, 'Pu').available, 675)
  near(row(asd, 'Pc').available, (0.877 * fe * (3 / 20) ** 2 * area) / 1670)
  near(row(asd, 'Mx').available, row(r, 'Mx').nominal / 1.67)
  near(asd.interaction.ratio, 200 / 675 + ((8 / 9) * 10) / row(asd, 'Mx').available)
  near((await calc({ fabrication: 'ERW' })).trace.t, 9.3)
})

test('B4.1 CHS exact boundaries and F8 / E7 exclusion', async () => {
  for (const [ratio, state] of [
    [43.75, 'compact'],
    [43.76, 'noncompact'],
    [193.75, 'noncompact'],
    [194, 'slender'],
  ]) {
    const r = await calc({ diameter: ratio * 10 })
    assert.equal(r.x.flange, state)
    const stress = state === 'noncompact' ? 320 + 4200 / ratio : 66000 / ratio
    if (state !== 'compact') near(row(r, 'Mx').nominal, (stress * r.x.S) / 1e6)
  }
  near((await calc({ diameter: 1000 })).trace.Q, 0.2375 + 2 / 3)
  const limit = await calc({ diameter: 2812.5 })
  assert.equal(limit.interaction, null)
  assert.equal(row(limit, 'Mx').available, null)
  assert.equal(row(limit, 'Pc').available, null)
  const thin = await calc({ diameter: 2000, lv: 2e6 })
  near(thin.trace.Fv, 156000 / 200 ** 1.5)
  near((await calc({ diameter: 2000, lv: 8000 })).trace.Fv, 192)
  near((await calc({ diameter: 2000, lv: 18000 })).trace.Fv, 320000 / 3 / 200 ** 1.25)
})

test('RHS independent rectangle difference and 90 degree rotation, G5 flat dimensions', async () => {
  const a = await calc(rhs),
    b = await calc({ ...rhs, width: 300, height: 200 })
  near(a.trace.A, 9600)
  near(a.x.S, (200 * 300 ** 3 - 180 * 280 ** 3) / 1800)
  near(row(a, 'Mx').nominal, (320 * (200 * 300 ** 2 - 180 * 280 ** 2)) / 4e6)
  near(row(a, 'Vx').nominal, (192 * 3400) / 1000)
  near(row(a, 'Vy').nominal, (192 * 5400) / 1000)
  near(row(a, 'Mx').available, row(b, 'My').available)
  near(row(a, 'Vy').available, row(b, 'Vx').available)
  near(row(a, 'Pc').available, row(b, 'Pc').available)
})

test('RHS noncompact and slender plates, G2 branches and F7 web exclusion', async () => {
  const f = await calc({ ...rhs, width: 330, height: 730 })
  assert.equal(f.x.flange, 'noncompact')
  assert.equal(f.x.web, 'noncompact')
  const mp = (f.x.Z * 320) / 1e6,
    my = (f.x.S * 320) / 1e6
  near(row(f, 'Mx').nominal, mp - (mp - my) * Math.max(3.57 * 1.2 - 4, 0.305 * 2.8 - 0.738))
  near(f.trace.Cvy, (1.1 * Math.sqrt(3125)) / 70)
  const thin = await calc({ ...rhs, width: 530, height: 830 })
  near(thin.x.be, 388.8)
  near(thin.trace.Cvy, (1.51 * 3125) / 6400)
  near(thin.trace.Q, 1 - ((500 - 388.8 + 800 - 423) * 20) / 26800)
  const eff = 26800 - 1112,
    delta = (1112 * 410) / eff
  near(
    thin.x.Se,
    ((530 * 830 ** 3 - 510 * 810 ** 3 - 111.2 * 10 ** 3) / 12 - 1112 * 410 ** 2 - eff * delta ** 2) /
      (415 + delta),
  )
  const blocked = await calc({ ...rhs, height: 1500 })
  assert.equal(blocked.interaction, null)
  assert.equal(blocked.x.capacity, null)
})

test('H1 ratio switch and H3 torsion strength, scalar scope', async () => {
  const r = await calc({ torque: 1 })
  const tc = (0.9 * 192 * Math.PI * 190 ** 2 * 5) / 1e6
  near(row(r, 'T').available, tc)
  assert.equal(r.interaction.clause, 'H1-1b')
  const t = await calc({ torque: tc / 2 })
  near(t.interaction.ratio, t.trace.p + t.trace.mx + (0.5 + 5 / row(t, 'V').available) ** 2)
  // H3-6, printed 16.1-78: only the shear + torsion term is squared. 0.95 + 0.30² = 1.04.
  const mc = (0.9 * 320 * (200 ** 3 - 180 ** 3)) / 6e6
  const h36 = await calc({ n: 0, mx: 0.95 * mc, vx: 0, vy: 0, torque: 0.3 * tc })
  assert.equal(h36.interaction.clause, 'H3-6')
  near(h36.interaction.ratio, 1.04)
  assert.equal(h36.status, 'FAIL')
  const h36Tex = hssEquations(h36).find(([id]) => id === 'H3-6')[1]
  assert.equal(h36Tex.match(/\^2/g).length, 1)
  assert.match(h36Tex, /T_c\}\\right\)\^2\\le1$/)
  assert.equal((await calc({ torque: tc / 2, my: 1 })).interaction, null)
  const tensile = await calc({ n: 135, ae: 3000, method: 'ASD' })
  assert.equal(tensile.interaction.clause, 'H1-1a')
  for (const [height, stress] of [
    [300, 192],
    [730, (192 * 61.25) / 70],
    [830, (0.458 * Math.PI ** 2 * 200000) / 6400],
  ]) {
    const q = await calc({ ...rhs, height, torque: 5 })
    near(q.trace.Ft, stress)
    near(row(q, 'T').nominal, (stress * (3800 * (height - 10) - 4500 * (4 - Math.PI))) / 1e6)
  }
  assert.equal((await calc({ ...rhs, height: 2700, torque: 10 })).interaction, null)
})

test('Missing, invalid, excessive and unsupported inputs never produce a PASS', async () => {
  for (const bad of [
    { tn: 0 },
    { diameter: 20 },
    { fy: NaN },
    { klx: -1 },
    { method: 'unknown' },
    { lv: 0 },
    { ae: 99999 },
    { torque: NaN },
    { n: '' },
    { profile: 'i' },
    { fabrication: 'unknown' },
    { fu: 200 },
    { ...rhs, width: 30 },
  ]) {
    await assert.rejects(() => calc(bad), RangeError)
  }
  assert.equal((await calc({ n: 30 })).interaction, null)
  assert.equal((await calc({ n: -1e5 })).status, 'FAIL')
  assert.equal((await calc()).status, 'REVIEW_REQUIRED')
})
