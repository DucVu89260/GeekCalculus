import test from 'node:test'
import assert from 'node:assert/strict'
import { BOLT_GRADES, EDITIONS, boltRows, checkConnection, columnYieldLine, plateYieldLine, proposeBoltsAndPlate, pryingForce } from '../extended-end-plate.mjs'

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${a} against ${b}`)
export const sample = (patch = {}) => ({
  method: 'LRFD', type: '4E', plateModel: 'THICK',
  beam: { d: 600, bf: 200, tf: 12, tw: 8, Fy: 345, Fu: 450 },
  column: { d: 500, bf: 250, tf: 20, tw: 12, k: 28, Fy: 345, Fu: 450, top: null, continuity: false, bs: 110, ts: 12, Fys: 345, clip: null, Ls: null, tdp: null, P: 300e3, bothSides: false, Mother: 0 },
  plate: { bp: 220, tp: 25, Fy: 345, Fu: 450, g: 120, pfi: 40, pfo: 40, de: 40, pb: 75 },
  bolt: { d: 24, grade: '10.9', threads: 'N' },
  stiffener: { ts: 10, L: 270, Fy: 345 },
  weld: { Fexx: 482, flange: 'FILLET', flangeLeg: 10, webLeg: 6, stiffenerLeg: 8, contLeg: 8, contWebLeg: 6 },
  cases: [{ name: '1', M: 350e6, V: 200e3, N: -50e3, Vc: 0 }, { name: '2', M: -250e6, V: 260e3, N: 40e3, Vc: 0 }],
  ...patch,
})

/**
 * Independent check of the yield line tables: internal work of a folded surface with the bolts as nodes.
 * `profile` is the relative displacement along the bolt lines, zero at the web. Every fold contributes
 * length times the jump of the slope. Returns Y with M = Fy t² Y.
 */
function foldWork(b, g, profile, freeEnd = false) {
  const quads = []
  for (let i = 0; i + 1 < profile.length; i++) quads.push([...profile[i], ...profile[i + 1]])
  const end = profile.at(-1)[0]
  const gradient = ([[x1, y1, a], [x2, y2, c], [x3, y3, d]]) => { const D = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1); return [((c - a) * (y3 - y1) - (d - a) * (y2 - y1)) / D, ((d - a) * (x2 - x1) - (c - a) * (x3 - x1)) / D] }
  let least = Infinity
  for (let mask = 0; mask < 1 << quads.length; mask++) {
    const edges = new Map()
    quads.forEach(([ya, va, yb, vb], i) => [[0, g / 2, 0], [g / 2, b / 2, 1]].forEach(([x0, x1, outer]) => {
      const p = [[x0, ya, outer ? va : 0], [x1, ya, va], [x1, yb, vb], [x0, yb, outer ? vb : 0]]
      const triangles = mask >> i & 1 ? [[p[0], p[1], p[3]], [p[1], p[2], p[3]]] : [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]
      for (const t of triangles) for (const [m, n] of [[0, 1], [1, 2], [2, 0]]) {
        const id = [t[m], t[n]].map(q => `${q[0].toFixed(6)},${q[1].toFixed(6)}`).sort().join('|')
        if (!edges.has(id)) edges.set(id, { ends: [t[m], t[n]], slopes: [] })
        edges.get(id).slopes.push(gradient(t))
      }
    }))
    let work = 0
    for (const { ends, slopes } of edges.values()) {
      const free = ends.every(q => Math.abs(q[0] - b / 2) < 1e-6) || (freeEnd && ends.every(q => Math.abs(q[1] - end) < 1e-6))
      const [s1, s2 = [0, 0]] = slopes
      if (slopes.length === 2 || !free) work += Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1]) * Math.hypot(s1[0] - s2[0], s1[1] - s2[1])
    }
    least = Math.min(least, 2 * work / 4)
  }
  return least
}

test('OSU benchmark: 4E, W24x68, and the sum of the row distances of W36x150 and W30x99', () => {
  const inch = 25.4
  const p = { type: '4E', beam: { d: 23.7 * inch, tf: 0.585 * inch }, plate: { pfi: 2 * inch, pfo: 2 * inch } }
  const h = boltRows(p)
  // Published: Mply = 15492 kip-in with Fy = 38.1 ksi and tp = 1.5 in; Mbnp = 12821 kip-in with 1-1/4 in bolts, Fnt = 113 ksi.
  // bp, g and pf are not printed in the text of the source; 10, 6 and 2 in are inferred from Mply.
  near(plateYieldLine({ type: '4E', bp: 10 * inch, g: 6 * inch, pfi: 2 * inch, pfo: 2 * inch, h }).Y / inch, 15492 / (38.1 * 2.25), 1e-4)
  near(2 * 113 * Math.PI * 1.25 ** 2 / 4 * (h[0] + h[1]) / inch, 12821, 1e-3)
  for (const [d, tf, M, Fnt] of [[35.9, 0.94, 38780, 113], [29.7, 0.67, 32210, 113], [29.7, 0.67, 25650, 90], [35.9, 0.94, 30890, 90]]) {
    const rows = boltRows({ type: '8ES', beam: { d, tf }, plate: { pfi: 2, pfo: 2, pb: 3.75 } })
    near(2 * Fnt * Math.PI * 1.25 ** 2 / 4 * rows.reduce((a, b) => a + b), M, 1.5e-3)
  }
})

test('yield line parameters agree with the internal work of the fold pattern', () => {
  const bp = 250; const g = 130; const pf = 50; const tf = 16; const pb = 90; const c = 2 * pf + tf
  const s = Math.sqrt(bp * g) / 2
  const [h0, h1] = [700, 700 - c]
  const inner = foldWork(bp, g, [[h1 - s, 0], [h1, h1], [h1 + pf, 0]])
  const outer4E = bp / 2 * h0 / pf - bp / 4 // folds at the flange and the bolts only
  near(plateYieldLine({ type: '4E', bp, g, pfi: pf, pfo: pf, h: [h0, h1] }).Y, inner + outer4E, 1e-9)
  const far = foldWork(bp, g, [[h0 - pf, 0], [h0, h0], [h0 + s, 0]])
  near(plateYieldLine({ type: '4ES', bp, g, pfi: pf, pfo: pf, de: 3 * s, h: [h0, h1] }).Y, inner + far, 1e-9)
  for (const de of [40, 60, s]) near(plateYieldLine({ type: '4ES', bp, g, pfi: pf, pfo: pf, de, h: [h0, h1] }).Y, inner + foldWork(bp, g, [[h0 - pf, 0], [h0, h0], [h0 + de, 0]], true), 1e-9)
  const h = [600 + 2 * pb + c, 600 + pb + c, 600 + pb, 600]
  const lower = foldWork(bp, g, [[h[3] - s, 0], [h[3], h[3]], [h[2], h[2]], [h[2] + pf, 0]])
  for (const de of [45, 70, 3 * s]) {
    const e = Math.min(de, s)
    const upper = foldWork(bp, g, [[h[1] - pf, 0], [h[1], h[1]], [h[0], h[0]], [h[0] + e, 0]], de <= s)
    near(plateYieldLine({ type: '8ES', bp, g, pfi: pf, pfo: pf, pb, de, h }).Y, lower + upper, 0.01)
  }
  near(columnYieldLine({ type: '4E', bcf: bp, g, c, h: [h0, h1] }).Y, foldWork(bp, g, [[h1 - s, 0], [h1, h1], [h0, h0], [h0 + s, 0]]), 0.01)
  near(columnYieldLine({ type: '8ES', bcf: bp, g, c, pb, h }).Y, foldWork(bp, g, [[h[3] - s, 0], [h[3], h[3]], [h[0], h[0]], [h[0] + s, 0]]), 0.01)
  const pso = 45; const psi = 60
  near(columnYieldLine({ type: '4ES', bcf: bp, g, c, h: [h0, h1], stiffened: true, pso, psi }).Y, foldWork(bp, g, [[h1 - s, 0], [h1, h1], [h1 + psi, 0]]) + foldWork(bp, g, [[h0 - pso, 0], [h0, h0], [h0 + s, 0]]), 1e-9)
  near(columnYieldLine({ type: '8ES', bcf: bp, g, c, pb, h, stiffened: true, pso, psi }).Y, foldWork(bp, g, [[h[3] - s, 0], [h[3], h[3]], [h[2], h[2]], [h[2] + psi, 0]]) + foldWork(bp, g, [[h[1] - pso, 0], [h[1], h[1]], [h[0], h[0]], [h[0] + s, 0]]), 0.01)
  // Column end just above the outer bolts: the flange beyond them turns with the bolts.
  const dce = 40
  const free = rows => foldWork(bp, g, rows, true)
  near(columnYieldLine({ type: '4E', bcf: bp, g, c, h: [h0, h1], dce }).Y, free([[h1 - s, 0], [h1, h1], [h0, h0], [h0 + dce, h0 + dce]]), 0.02)
  // Table A-5(d) is 5 % below the fold model, on the safe side.
  const eightEnd = free([[h[3] - s, 0], [h[3], h[3]], [h[0], h[0]], [h[0] + dce, h[0] + dce]])
  const tableEnd = columnYieldLine({ type: '8ES', bcf: bp, g, c, pb, h, dce }).Y
  assert.ok(tableEnd < eightEnd && tableEnd > 0.94 * eightEnd)
  near(columnYieldLine({ type: '4E', bcf: bp, g, c, h: [h0, h1], stiffened: true, pso, psi, dce }).Y, foldWork(bp, g, [[h1 - s, 0], [h1, h1], [h1 + psi, 0]]) + free([[h0 - pso, 0], [h0, h0], [h0 + dce, h0 + dce]]), 0.02)
  near(columnYieldLine({ type: '8ES', bcf: bp, g, c, pb, h, stiffened: true, pso, psi, dce }).Y, foldWork(bp, g, [[h[3] - s, 0], [h[3], h[3]], [h[2], h[2]], [h[2] + psi, 0]]) + free([[h[1] - pso, 0], [h[1], h[1]], [h[0], h[0]], [h[0] + dce, h[0] + dce]]), 0.02)
})

test('hand calculation of the 4E sample, LRFD', () => {
  const r = checkConnection(sample())
  const by = Object.fromEntries(r.checks.map(k => [k.id, k]))
  // h1 = 600 - 6 + 40 = 634, h2 = 600 - 18 - 40 = 542; Pt = 750 · 452.389 = 339.292 kN
  assert.deepEqual(r.geometry.h, [634, 542])
  near(by.boltTension.capacity, 0.75 * 2 * 339292 * 1176, 1e-5)
  near(by.plateBending.demand, 350e6, 1e-9) // case 2: 250e6 + 40e3 · 588 / 2 is smaller
  near(by.boltShear.capacity, 0.75 * 4 * 450 * 452.389, 1e-5)
  near(by.extensionYield.demand, 350e6 / 588 / 2, 1e-9)
  near(by.webYielding.demand, 350e6 / 588 + 25e3, 1e-9)
  near(by.webTension.demand, 350e6 / 588 / 2, 1e-9); near(by.webTension.capacity, 0.9 * 345 * 8 * 192.4, 1e-9)
  near(by.webYielding.capacity, (6 * 28 + 32 + 50) * 345 * 12, 1e-9)
  near(by.panelZone.demand, 350e6 / 588 + 25e3, 1e-9)
  near(by.panelZone.capacity, 0.9 * 0.6 * 345 * 500 * 12, 1e-9)
})

/** Evaluates the template that the report prints. */
export function evaluate(template, vars) {
  let e = template.replace(/\[(\w+)\]/g, (_, k) => { assert.ok(Number.isFinite(vars[k]), `${k} in ${template}`); return `(${vars[k]})` })
  e = e.replace(/−/g, '-').replace(/·/g, '*').replace(/π/g, 'Math.PI').replace(/;/g, ',').replace(/\^\{([\d.]+)\}/g, '**$1').replace(/√/g, 'Math.sqrt').replace(/\b(min|max)\(/g, 'Math.$1(')
  return Function(`return ${e}`)()
}
const variants = []
for (const method of ['LRFD', 'ASD']) for (const type of ['4E', '4ES', '8ES']) for (const continuity of [false, true]) for (const plateModel of ['THICK', 'PRYING']) for (const tp of [16, 20, 25]) for (const tw of [5, 7, 12]) variants.push({ method, type, continuity, plateModel, tp, tw })
const build = v => { const s = sample({ method: v.method, type: v.type, plateModel: v.plateModel }); s.plate.tp = v.tp; s.column.continuity = v.continuity; s.column.tw = v.tw; s.column.top = v.tw === 5 ? (v.tp === 16 ? 160 : 400) : null; s.column.tdp = v.tw === 7 ? 6 : null; s.column.Ls = v.tw === 7 ? 260 : null; s.column.bothSides = v.tw === 7; s.column.Mother = 100e6; s.column.P = v.tw === 5 ? 3e6 : 0; return s }

test('every printed calculation gives the reported value', () => {
  let lines = 0
  const seen = new Set()
  for (const v of variants) {
    const r = checkConnection(build(v))
    assert.equal(r.status, 'COMPUTED')
    for (const k of r.checks) {
      seen.add(k.id)
      for (const s of k.steps) { const x = evaluate(s.template, s.vars); assert.ok(Math.abs(x - s.value) <= 1e-9 * Math.max(1, Math.abs(s.value)), `${k.id} ${s.label}: ${x} ${s.value}`); lines++ }
      if (k.ratio !== null && !['plateBending', 'plateYield', 'columnFlange'].includes(k.id)) near(k.steps.at(-1).value, k.capacity, 1e-9)
    }
  }
  assert.ok(lines > 5000)
  for (const id of ['boltTension', 'plateBending', 'plateYield', 'boltPrying', 'extensionYield', 'extensionRupture', 'boltShear', 'bearingPlate', 'bearingColumn', 'flangeWeld', 'webWeldTension', 'webTension', 'webWeldShear', 'webShear', 'webShearRupture', 'stiffenerFlangeWeld', 'stiffenerPlateWeld', 'continuityFlangeWeld', 'continuityWebWeld', 'continuityShear', 'columnWebRupture', 'columnFlange', 'webYielding', 'webCrippling', 'webBuckling', 'continuityPlate', 'panelZone']) assert.ok(seen.has(id), id)
})

test('the required plate thickness is the thickness at which the thick plate check is exactly met', () => {
  for (const method of ['LRFD', 'ASD']) {
    const s = sample({ method })
    const k = checkConnection(s).checks.find(c => c.id === 'plateBending')
    s.plate.tp = k.steps.at(-1).value
    near(checkConnection(s).checks.find(c => c.id === 'plateBending').ratio, 1, 1e-9)
  }
})

test('prying lowers the bolt strength and is used only below the thick plate limit', () => {
  const heavy = [{ name: '1', M: 500e6, V: 100e3, N: 0 }]
  const thin = checkConnection(sample({ plateModel: 'PRYING', plate: { ...sample().plate, tp: 16 }, cases: heavy }))
  assert.equal(thin.thick, false)
  const k = thin.checks.find(c => c.id === 'boltPrying')
  const full = checkConnection(sample()).checks.find(c => c.id === 'boltTension').capacity
  assert.ok(k.capacity < full && k.capacity > 0.5 * full)
  assert.ok(checkConnection(sample({ plateModel: 'PRYING' })).checks.some(c => c.id === 'boltTension'))
  assert.equal(pryingForce({ w: 110, b: 40, tp: 5, Fyp: 345, db: 24, dh: 27, Fnt: 750 }).Q, null)
  // Snug-tight bolts are covered for A325 only.
  const snug = checkConnection(sample({ bolt: { d: 24, grade: '10.9', threads: 'N', tightening: 'SNUG' } }))
  assert.equal(snug.checks.find(k => k.id === 'snugTight').status, 'REVIEW')
})

test('ASD at M/1.5 needs about the same as LRFD at M', () => {
  const a = checkConnection(sample()); const s = sample({ method: 'ASD' })
  for (const c of s.cases) for (const k of ['M', 'V', 'N']) c[k] /= 1.5
  s.column.P /= 1.5
  const b = checkConnection(s)
  a.checks.forEach((k, i) => { assert.equal(k.id, b.checks[i].id); near(b.checks[i].ratio, k.ratio, 0.01) })
})

test('cases that are not covered are left open, not passed', () => {
  const top = sample(); top.column.top = 30
  const r = checkConnection(top)
  assert.equal(r.checks.find(k => k.id === 'columnFlange').status, 'REVIEW')
  assert.notEqual(r.verdict, 'PASS')
  // A column that ends 60 mm above the outer bolts is weaker than a continuous one.
  const capacity = t => { const q = sample(); q.column.top = t; return checkConnection(q).checks.find(k => k.id === 'columnFlange').capacity }
  assert.ok(capacity(100) < 0.95 * capacity(null)); assert.equal(capacity(900), capacity(null))
  const pull = checkConnection(sample({ cases: [{ name: 'a', M: 100e6, V: 0, N: 200e3 }] }))
  assert.ok(pull.checks.some(k => k.reason === 'LARGE_AXIAL'))
  const bad = sample(); bad.beam.tw = null
  assert.deepEqual(checkConnection(bad), { status: 'INPUT_REQUIRED', missing: ['beam.tw'] })
  assert.equal(checkConnection(sample({ cases: [] })).status, 'INPUT_REQUIRED')
})

test('a zero shear case passes and a sign change of the moment has no effect', () => {
  const s = sample({ cases: [{ name: '1', M: 200e6, V: 0, N: 0 }] })
  const a = checkConnection(s); s.cases[0].M *= -1
  assert.deepEqual(checkConnection(s).checks.map(k => k.ratio), a.checks.map(k => k.ratio))
  assert.equal(a.checks.find(k => k.id === 'boltShear').status, 'PASS')
})

test('the proposal passes its own checks', () => {
  for (const type of ['4E', '4ES', '8ES']) for (const method of ['LRFD', 'ASD']) {
    const s = sample({ type, method, cases: [{ name: '1', M: 450e6, V: 200e3, N: 0 }] })
    const p = proposeBoltsAndPlate(s)
    assert.ok(p, type)
    const r = checkConnection({ ...s, ...p })
    for (const k of r.checks.filter(c => ['bolts', 'plate'].includes(c.group) && c.id !== 'bearingColumn')) assert.equal(k.status, 'PASS', k.id)
    for (const id of ['pfi', 'pfo', 'g', 'de', 'sidePlate']) assert.equal(r.detail.find(k => k.id === id).status, 'PASS')
  }
})

test('the bolt and web shear data of the later editions are kept apart from AISC 360-10', () => {
  assert.equal(BOLT_GRADES.A325M.X, 457); assert.equal(BOLT_GRADES.A490M.N, 457)
  const shear = (edition, threads) => checkConnection({ ...sample({ bolt: { d: 24, grade: 'A325M', threads } }), edition }).checks.find(k => k.id === 'boltShear').capacity
  near(shear('360-16', 'X') / shear(undefined, 'X'), 469 / 457, 1e-9); assert.equal(shear('360-22', 'N'), shear(undefined, 'N'))
  const slender = edition => { const s = sample(); Object.assign(s.column, { d: 900, tw: 5, k: 28 }); return checkConnection({ ...s, edition }).checks.find(k => k.id === 'panelZone') }
  assert.ok(slender('360-16').capacity > slender('360-10').capacity)
  for (const edition of Object.keys(EDITIONS)) for (const k of checkConnection({ ...sample({ type: '8ES' }), edition }).checks) for (const l of k.steps) near(evaluate(l.template, l.vars), l.value, 1e-9)
})
