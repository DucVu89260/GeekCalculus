// Published design examples of AISC Design Guide 39 (2023), 1st edition. Printed page numbers are given with each example.
// The input is converted from inches, kips and ksi; the expected values are the printed ones, rounded there to three digits.
import test from 'node:test'
import assert from 'node:assert/strict'
import { boltRows, checkConnection, columnYieldLine } from '../extended-end-plate.mjs'

const IN = 25.4; const KIP = 4448.2216; const KSI = KIP / IN ** 2; const KIN = KIP * IN
const near = (a, b, label, tol = 0.006) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${label}: ${a} against ${b}`)
const scale = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? v * f(k) : v]))
const lengths = o => scale(o, k => (/^F/.test(k) ? KSI : IN))
const bolt = (d, a490, Tb) => ({ d: d * IN, threads: 'N', grade: a490 ? 'A490M' : 'A325M', data: { Fnt: (a490 ? 113 : 90) * KSI, Fnv: (a490 ? 68 : 54) * KSI, dh: (d + (d < 1 ? 1 / 16 : 1 / 8)) * IN, edge: 0, Tb: Tb * KIP } })
const load = (M, V = 0, N = 0, Vc = 0) => [{ name: '1', M: M * KIN, V: V * KIP, N: N * KIP, Vc: Vc * KIP }]
const steel = { Fy: 50, Fu: 65 }
/** Weld constant of the guide is 1/√2; the core uses 0.707 as AISC does. */
function run(p) {
  const r = checkConnection({ method: 'LRFD', plateModel: 'THICK', ...p, beam: lengths(p.beam), column: { ...lengths(p.column), top: p.column.top === undefined ? null : p.column.top * IN }, plate: lengths(p.plate), stiffener: lengths(p.stiffener ?? {}), weld: { ...lengths(p.weld), Fexx: 70 * KSI } })
  assert.equal(r.status, 'COMPUTED', JSON.stringify(r.missing))
  const check = id => { const k = r.checks.find(c => c.id === id); assert.ok(k, id); return k }
  return { r, check, value: (id, label) => { const s = check(id).steps.find(l => l.label === label); assert.ok(s, `${id} ${label}`); return s.value } }
}
/** Column with no part in the example. */
const anyColumn = { d: 30, bf: 14, tf: 1.5, tw: 1, k: 2, ...steel, continuity: false, bothSides: false }

// ---- Example 5.3-1, printed pages 123 to 137: 4E gable frame knee, thick plate, snug-tight A325 ----
const knee = {
  type: '4E', beam: { d: 24, bf: 8, tf: 3 / 8, tw: 1 / 4, ...steel }, plate: { bp: 8, tp: 5 / 8, g: 3, pfi: 1.75, pfo: 2.5, de: 2.5, ...steel },
  bolt: bolt(0.75, false, 28), weld: { flange: 'FILLET', flangeLeg: 1 / 4, webLeg: 3 / 16, contLeg: 1 / 4, contWebLeg: 3 / 16 },
  column: { d: 26, bf: 8, tf: 3 / 8, tw: 1 / 4, k: 3 / 8 + 3 / 16, ...steel, continuity: true, bs: 3, ts: 3 / 8, Fys: 50, clip: 0.75, top: 8, bothSides: false },
}
for (const [method, M, V, T, x] of [
  ['LRFD', 2510, 33.8, 11, { Meq: 2640, tp: 0.589, Vup: 55.9, vy: 150, vu: 114, Vn: 71.7, Tf: 112, wf: 132, Trw: 56, Tyw: 87.2, Twd: 58.1, wt: 96.8, wv: 96.8, wr: 84.8, Rwy: 47.7, Pst: 102, wsf: 75.0 }],
  ['ASD', 1670, 22.5, 7.3, { Meq: 1760, tp: 0.59, Vup: 37.2, vy: 100, vu: 76, Vn: 47.8, Tf: 74.3, wf: 88, Trw: 37.2, Tyw: 58, Twd: 38.8, wt: 64.5, wv: 64.5, wr: 56.5, Rwy: 31.8, Pst: 67.7, wsf: 50.0 }],
]) test(`Example 5.3-1, ${method}`, () => {
  const { r, check, value } = run({ ...knee, method, cases: load(M, V, T) })
  r.geometry.h.forEach((v, i) => near(v / IN, [26.3, 21.7][i], `h${i + 1}`))
  near(r.geometry.s / IN, 2.45, 's'); near(r.geometry.Y / IN, 186, 'Yp')
  const [p, k] = [KIP, KIN]
  near(check('boltTension').demand / k, x.Meq, 'Meq')
  // Required bolt diameter 0.720 in: the ratio of the check is its square.
  near(0.75 * Math.sqrt(check('boltTension').ratio), 0.72, 'db')
  near(value('plateBending', 't_{p,req}') / IN, x.tp, 'tp'); assert.equal(check('plateBending').status, 'PASS')
  near(check('extensionYield').demand / p, x.Vup, 'Vup'); near(check('extensionYield').capacity / p, x.vy, 'shear yielding'); near(check('extensionRupture').capacity / p, x.vu, 'shear rupture', 0.02)
  near(check('boltShear').capacity / p, x.Vn, 'bolt shear'); near(check('bearingPlate').capacity / p, x.Vn, 'bolts at the plate'); near(check('bearingColumn').capacity / p, x.Vn, 'bolts at the column')
  near(check('flangeWeld').demand / p, x.Tf, 'flange force'); near(check('flangeWeld').capacity / p, x.wf, 'flange weld')
  near(check('webTension').demand / p, x.Trw, 'Trw'); near(check('webTension').capacity / p, x.Tyw, 'Tyw')
  near(check('webWeldTension').demand / p, x.Twd, 'Trwd'); near(check('webWeldTension').capacity / p, x.wt, 'web weld, tension')
  near(check('webWeldShear').capacity / p, x.wv, 'web weld, shear'); near(check('webShearRupture').capacity / p, x.wr, 'web rupture')
  near(check('continuityPlate').capacity / p, x.Pst * 2.25 / 3, 'stiffener', 0.01); near(check('continuityFlangeWeld').capacity / p, x.wsf, 'stiffener to flange weld')
  // (This example does not deduct the 3/4 in clip from the plate area, 102 kips; Example 5.3-2 does, and so does the module.)
  // Web local yielding is a check of its own only without plates.
  const bare = run({ ...knee, method, cases: load(M, V, T), column: { ...knee.column, continuity: false } })
  near(bare.check('webYielding').capacity / p, x.Rwy, 'web yielding'); assert.equal(bare.check('webYielding').status, 'FAIL')
})

// ---- Example 5.3-2, printed pages 138 to 152: 4ES, W24x84 to W14x99, thick plate, A490 ----
const wide = {
  type: '4ES', beam: { d: 24.1, bf: 9.02, tf: 0.77, tw: 0.47, ...steel }, plate: { bp: 9, tp: 1, g: 5.75, pfi: 2, pfo: 2.75, de: 1.75, ...steel }, stiffener: { ts: 0.5, L: 8, Fy: 50 },
  bolt: bolt(1.125, true, 80), weld: { flange: 'CJP', webLeg: 3 / 8, stiffenerLeg: 3 / 8, contLeg: 3 / 8, contWebLeg: 1 / 4 },
  column: { d: 14.2, bf: 14.6, tf: 0.78, tw: 0.485, k: 1.38, ...steel, continuity: true, bs: 6, ts: 0.5, Fys: 50, clip: 1.375, Ls: 6.5, tdp: 3 / 8, bothSides: false },
}
for (const [method, M, V, T, Vc, x] of [
  ['LRFD', 7620, 45.8, 20.4, 19.6, { Meq: 7860, tp: 0.908, Vn: 203, Trw: 169, Tyw: 169, sf: [15, 16.7], sp: [25, 25.1], wt: 200, wr: 155, Rcf: 237, Rwy: 268, Rwc: 278, P: 100, Pst: 209, wsf: 232, wsw: 114, Vpz: 297, Rpz: 329 }],
  ['ASD', 5080, 30.5, 13.6, 13.1, { Meq: 5240, tp: 0.909, Vn: 135, Trw: 113, Tyw: 113, sf: [10, 11.2], sp: [16.7, 16.7], wt: 134, wr: 104, Rcf: 157, Rwy: 179, Rwc: 185, P: 68, Pst: 139, wsf: 155, wsw: 76, Vpz: 198, Rpz: 219 }],
]) test(`Example 5.3-2, ${method}`, () => {
  const { r, check, value } = run({ ...wide, method, cases: load(M, V, T, Vc) })
  const p = KIP; const line = KIP / IN
  r.geometry.h.forEach((v, i) => near(v / IN, [26.5, 20.9][i], `h${i + 1}`))
  near(r.geometry.s / IN, 3.6, 's'); near(r.geometry.Y / IN, 233, 'Yp')
  near(check('boltTension').demand / KIN, x.Meq, 'Meq'); near(1.125 * Math.sqrt(check('boltTension').ratio), 1.12, 'db'); near(value('plateBending', 't_{p,req}') / IN, x.tp, 'tp')
  near(check('boltShear').capacity / p, x.Vn, 'bolt shear')
  near(check('stiffenerFlangeWeld').demand / line, x.sf[0], 'stiffener to flange, demand'); near(check('stiffenerFlangeWeld').capacity / line, x.sf[1], 'stiffener to flange')
  near(check('stiffenerPlateWeld').demand / line, x.sp[0], 'stiffener to plate, demand'); near(check('stiffenerPlateWeld').capacity / line, x.sp[1], 'stiffener to plate')
  near(check('webTension').demand / p, x.Trw, 'Trw', 0.008); near(check('webTension').capacity / p, x.Tyw, 'Tyw'); near(check('webWeldTension').capacity / p, x.wt, 'web weld'); near(check('webShearRupture').capacity / p, x.wr, 'web rupture')
  // The guide takes one weld size for the tension zone and another for shear; the shear weld of 1/4 in gives 168 kips.
  near(value('webWeldShear', 'R_{n}') / p / 1.5, 168, 'web weld, shear')
  // Column without plates: flange bending, web yielding, web crippling.
  const bare = run({ ...wide, method, cases: load(M, V, T, Vc), column: { ...wide.column, continuity: false } })
  near(bare.r.geometry.Yc / IN, 202, 'Yc'); near(bare.check('columnFlange').capacity * 1.1 / KIN / (24.1 - 0.77), x.Rcf, 'flange bending')
  near(bare.check('webYielding').capacity / p, x.Rwy, 'web yielding'); near(bare.check('webCrippling').capacity / p, x.Rwc, 'web crippling')
  near(check('continuityPlate').demand / p, x.P, 'plate force', 0.02); near(check('continuityPlate').capacity / p, x.Pst, 'plate strength')
  near(check('continuityFlangeWeld').capacity / p, x.wsf, 'plate to flange weld'); near(check('continuityWebWeld').capacity / p, x.wsw, 'plate to web weld')
  near(check('panelZone').capacity / p, x.Rpz, 'panel zone')
  // The guide deducts half of the axial tension from the panel shear, this module adds it.
  near(check('panelZone').demand / p - T, x.Vpz, 'panel zone shear')
})
test('Example 5.3-2: stiffened column flange, Yc = 321 in and Mcf = 9,760 kip-in', () => {
  const h = boltRows({ type: '4ES', beam: wide.beam, plate: wide.plate })
  // The guide enters the bolt distances to the beam flange; the module uses those to the thinner plate, which gives less.
  const y = columnYieldLine({ type: '4ES', bcf: 13.485, g: 5.75, c: 5.52, h, stiffened: true, pso: 2.75, psi: 2 })
  near(y.Y, 321, 'Yc'); near(50 * 0.78 ** 2 * y.Y, 9760, 'Mcf')
  const own = run({ ...wide, cases: load(7620, 45.8, 20.4, 19.6) }).r.geometry.Yc / IN
  assert.ok(own < 321 && own > 0.95 * 321, String(own))
})

// ---- Example 5.3-7, printed pages 180 to 187: 8ES, W36x150, thick plate ----
test('Example 5.3-7', () => {
  const { r, check, value } = run({ type: '8ES', beam: { d: 35.9, bf: 12, tf: 0.94, tw: 0.625, ...steel }, plate: { bp: 12, tp: 1.125, g: 5.5, pfi: 2, pfo: 2, de: 1.75, pb: 3.75, ...steel }, stiffener: { ts: 0.625, L: 13, Fy: 50 }, bolt: bolt(1.25, false, 71), weld: { flange: 'CJP', webLeg: 0.5, stiffenerLeg: 0.5 }, column: anyColumn, cases: load(23100, 90) })
  r.geometry.h.forEach((v, i) => near(v / IN, [41.2, 37.4, 32.5, 28.7][i], `h${i + 1}`))
  near(r.geometry.s / IN, 4.06, 's'); near(r.geometry.Y / IN, 546, 'Yp')
  near(1.25 * Math.sqrt(check('boltTension').ratio), 1.25, 'db'); near(value('plateBending', 't_{p,req}') / IN, 1.02, 'tp')
  near(check('stiffenerPlateWeld').demand / (KIP / IN), 31.3, 'stiffener weld demand'); near(check('stiffenerPlateWeld').capacity / (KIP / IN), 33.4, 'stiffener weld')
  near(check('webTension').demand / KIP, 331, 'Trw'); near(check('webTension').capacity / KIP, 332, 'Tyw')
})

// ---- Examples B.3-1, B.3-2 and B.3-7, printed pages 307 to 356: thin plates with prying ----
const prying = (p, rows, Mq, Y) => {
  const { r, check, value } = run({ ...p, plateModel: 'PRYING' })
  assert.equal(r.thick, false); near(r.geometry.Y / IN, Y, 'Yp')
  rows.forEach(([w, net, a, b, F, Q, P], i) => {
    const q = r.prying.positions[i]
    near(q.w / IN, w, `w${i + 1}`); near(q.net / IN, net, `w'${i + 1}`); near(q.a / IN, a, `a${i + 1}`); near(q.b / IN, b, `b${i + 1}`)
    near(q.F / KIP, F, `F'${i + 1}`); near(q.Q / KIP, Q, `Q${i + 1}`, 0.012); near(q.Pq / KIP, P, `Pq${i + 1}`)
  })
  near(value('boltPrying', 'M_{q}') / KIN, Mq, 'Mq')
  assert.equal(check('boltPrying').status, 'PASS')
  return { r, check, value }
}
test('Example B.3-1: 4E, 9/16 in plate, 7/8 in snug-tight A325', () => {
  // Table B-6 prints a = 0.887 in; the text of the example gives 0.877 in, which is the value of the formula.
  const { value } = prying({ ...knee, plate: { ...knee.plate, tp: 9 / 16 }, bolt: bolt(7 / 8, false, 14.6), cases: load(2510, 33.8, 11) }, [[4, 3.06, 0.877, 2.5, 11.6, 13.4, 40.7], [4, 3.06, 0.877, 1.75, 16.6, 13, 41.1]], 3920, 186)
  near(value('plateYield', 't_{p,req}') / IN, Math.sqrt(2640 / (0.9 * 50 * 186)), 'tp')
})
test('Example B.3-2: 4ES, 7/8 in plate, 1-1/4 in A490', () => {
  const { value } = prying({ ...wide, plate: { ...wide.plate, tp: 7 / 8 }, bolt: bolt(1.25, true, 102), cases: load(7620, 45.8, 20.4, 19.6) }, [[4.5, 3.13, 1.16, 2.75, 29.9, 23.9, 115], [4.5, 3.13, 1.16, 2, 41.1, 22.1, 117]], 11000, 233)
  near(value('plateYield', 't_{p,req}') / IN, 0.866, 'tp')
})
test('Example B.3-7: 8ES, 3/4 in plate, 1 in A325', () => {
  // With the moment of the example, 9,000 kip-in, the plate already meets the thick plate condition of Eq. 5-4 and the
  // module does not use prying. 10,000 kip-in brings it to the thin plate procedure; strengths do not depend on it.
  const { r, check, value } = prying({ type: '8ES', beam: { d: 36, bf: 8, tf: 0.5, tw: 3 / 8, ...steel }, plate: { bp: 8, tp: 3 / 4, g: 5.5, pfi: 2, pfo: 2, de: 1.75, pb: 3, ...steel }, stiffener: { ts: 0.5, L: 12, Fy: 50 }, bolt: bolt(1, false, 51), weld: { flange: 'CJP', webLeg: 5 / 16, stiffenerLeg: 3 / 8 }, column: anyColumn, cases: load(10000) },
    [[3.25, 2.13, 1.25, 2.56, 15.7, 11.3, 59.4], [4, 2.88, 1.44, 2, 24.5, 12.9, 57.8], [4, 2.88, 1.44, 2, 24.5, 12.9, 57.8], [4.82, 3.7, 1.25, 2.56, 22.8, 20, 51]], 16200, 424)
  r.geometry.h.forEach((v, i) => near(v / IN, [40.8, 37.8, 33.3, 30.3][i], `h${i + 1}`))
  near(value('plateYield', 't_{p,req}') / IN, 0.687 * Math.sqrt(10 / 9), 'tp'); near(check('boltPrying').capacity / KIN, 12200, 'φMq', 0.01); near(check('webTension').demand / KIP, 127 * 10 / 9, 'Trw')
})
