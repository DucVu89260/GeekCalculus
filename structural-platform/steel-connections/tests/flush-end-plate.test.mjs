/**
 * Flush end-plate moment connection (AISC Design Guide 39, Chapter 5, with AISC 360-10).
 * The hand calculations are written out in the comments; forces in kN, moments in kN·m, lengths in mm, stresses in MPa.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { EDITIONS, evaluate } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import { compute, defaults, fieldsOf, read, toInput, write } from '../modules/base.mjs'
import { draw } from '../modules/models3d.mjs'
import { columnTopYieldLine, columnYieldLine, flushEndPlate as calculator, layout, mirrored, model3d, plateYieldLine, pryingBolt } from '../modules/flush-end-plate.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]/
const english = v => { const t = Array.isArray(v) ? v[1] : v; if (t) assert.ok(!VIETNAMESE.test(t), `Vietnamese in English text: ${t}`) }
const formOf = (method = 'LRFD', change = {}, loads = {}) => { const form = defaults(calculator); form.method = method; for (const [k, v] of Object.entries(change)) write(form, k, v); Object.assign(form.cases[0], loads); return form }
const run = (method, change, loads) => compute(calculator, formOf(method, change, loads))
const near = (actual, expected, tolerance = 2e-3) => assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1e-9, Math.abs(expected)), `${actual} is not ${expected}`)
const of = (r, id) => { const k = r.checks.find(c => c.id === id); assert.ok(k, `${id} missing in ${r.checks.map(c => c.id)}`); return k }
/** Capacity and demand in kN or kN·m, and the ratio. */
const expectCheck = (r, id, demand, capacity) => { const k = of(r, id); const scale = k.unit === 'kN·m' ? 1e6 : 1e3; near(k.demand / scale, demand); near(k.capacity / scale, capacity); near(k.ratio, demand / capacity); return k }
const stepOf = (k, label) => { const s = k.steps.find(q => (Array.isArray(q.label) ? q.label[1] : q.label) === label); assert.ok(s, `${label} missing in ${k.id}`); return s.value }

function inspect(form, name) {
  const r = compute(calculator, form)
  assert.equal(r.status, 'COMPUTED', `${name}: ${r.missing}`)
  for (const k of r.checks) {
    english(k.label); english(k.clause); english(k.reason)
    if (k.ratio === null) continue
    assert.ok(Number.isFinite(k.demand) && Number.isFinite(k.capacity) && k.capacity >= 0, `${name} ${k.id}`)
    for (const s of k.steps) { english(s.label); english(s.formula); english(s.clause); const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1e-6, Math.abs(s.value)), `${name} ${k.id} ${s.label}: printed ${v}, used ${s.value}`) }
  }
  for (const d of r.detail) { english(d.label); assert.ok(Number.isFinite(d.value) && Number.isFinite(d.limit), `${name} ${d.id}`) }
  r.notes.forEach(english)
  const f = calculator.figure(toInput(calculator, form), r, false)
  assert.ok(f.shapes.length > 10 && !/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), `${name}: figure`); f.shapes.forEach(s => english(s[2]))
  return r
}

test('every option, both methods, all editions: printed lines equal the values used', () => {
  assert.equal(calculator.id, 'flush_end_plate'); english(calculator.title); english(calculator.scope); english(calculator.basis)
  for (const method of ['LRFD', 'ASD']) {
    const base = formOf(method)
    const r = inspect(base, method)
    assert.equal(r.verdict, 'PASS', `defaults ${method}: ${[...r.checks, ...r.detail].filter(k => k.status !== 'PASS').map(k => `${k.id} ${k.ratio}`)}`)
    assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95, `${method} ${r.governing.ratio}`)
    for (const edition of EDITIONS) inspect({ ...base, edition }, edition)
    for (const f of fieldsOf(calculator)) {
      if (f.kind === 'select') for (const [v] of f.options) { const form = structuredClone(base); write(form, f.key, v); inspect(form, `${method} ${f.key}=${v}`) }
      if (f.kind === 'check') { const form = structuredClone(base); write(form, f.key, !f.value); inspect(form, `${method} ${f.key}=${!f.value}`) }
      if (f.kind === 'num') for (const config of ['2', '4', '4S']) { const form = structuredClone(base); form.plate.config = config; write(form, f.key, null); if (!f.show || f.show(form)) assert.equal(compute(calculator, form).status, 'INPUT_REQUIRED', `${f.key} empty`); else assert.equal(compute(calculator, form).status, 'COMPUTED', `${f.key} hidden and empty`) }
    }
    for (const config of ['2', '4', '4S']) for (const design of ['AUTO', 'THICK', 'THIN']) for (const tight of ['PRE', 'SNUG']) inspect(formOf(method, { 'plate.config': config, 'plate.design': design, 'bolt.tight': tight, 'plate.t': 12 }), `${method} ${config} ${design} ${tight}`)
    for (const end of [5, 40, 300, 900]) for (const config of ['2', '4', '4S']) for (const M of [140, -60]) inspect(formOf(method, { 'column.end': end, 'plate.config': config, 'plate.ext': end === 5 ? 0 : 15 }, { M }), `${method} end ${end} ${config} M ${M}`)
    for (const [k, , unit] of calculator.loads) for (const v of [-50, 0, 80]) { const form = structuredClone(base); form.cases[0][k] = v; if (form.cases.some(c => calculator.loads.some(([q]) => c[q] !== 0))) inspect(form, `${method} ${k}=${v} ${unit}`) }
  }
  // Twice the load never lowers a utilisation.
  const one = compute(calculator, formOf()); const form = formOf(); for (const c of form.cases) for (const [k] of calculator.loads) c[k] *= 2
  const two = compute(calculator, form)
  for (const k of one.checks) { const q = two.checks.find(x => x.id === k.id); if (q && k.ratio !== null && q.ratio !== null) assert.ok(q.ratio >= k.ratio - 1e-9, `${k.id}: ${k.ratio} then ${q.ratio}`) }
  assert.ok(fieldsOf(calculator).every(f => read(form, f.key) !== undefined))
})

/*
 * DEFAULT CASE. Beam 450 × 200 × 14 × 9, column 400 × 300 × 20 × 12 with k = 30, all F_y = 345, F_u = 450.
 * End plate 200 × 480 × 20, projection 15, g = 110, p_fi = 45, p_b = 80, four M20 10.9 (N) tension bolts, pretensioned,
 * two bolts at the compression flange. Flange fillets 10, web fillets 6, F_EXX = 482. M = 140 kN·m, V = 120 kN.
 *
 * Geometry (DG39 Table 5-3): h1 = 450 − 1.5·14 − 45 = 384; h2 = 384 − 80 = 304.
 *   b_p,eff = min(200; 200 + max(20; 25)) = 200; s = √(200·110)/2 = 74.162; p_fi = 45 < s.
 *   Y_p = (200/2)(384/45 + 304/74.162) + (2/110)[384(45 + 60) + 304(74.162 + 20)] + 110/2
 *       = 100·12.6325 + (2/110)(40 320 + 28 625.2) + 55 = 1263.25 + 1253.55 + 55 = 2571.80 mm
 * End plate: γ_r M_pl = 0.80·345·20²·2571.80 = 283.93 kN·m
 *   LRFD 0.90·283.93 = 255.53 ≥ 1.10·140 = 154: thick plate, ratio 154/255.53 = 0.603
 *   ASD  283.93/1.67 = 170.02 ≥ 154: thick plate, ratio 0.906
 * Bolts without prying: P_t = 0.75·1000·π·20²/4 = 235.62 kN; M_np = 235.62(2·384 + 2·304) = 324.21 kN·m
 *   LRFD 0.75·324.21 = 243.16, ratio 140/243.16 = 0.576; ASD 324.21/2.00 = 162.11, ratio 0.864
 * Shear at the two compression bolts: r_nv = 0.45·1000·314.16 = 141.37 kN
 *   plate: edge 45 + 14 + 15 = 74, l_c = 74 − 22/2 = 63: min(1.2·63·20·450; 2.4·20·20·450) = min(680.4; 432) = 432 kN
 *   column flange, no edge: 2.4·20·20·450 = 432 kN; R_n = 2·141.37 = 282.74 kN
 *   LRFD 212.06, ratio 120/212.06 = 0.566; ASD 141.37, ratio 0.849
 * Flange force: T_calc = 140 000/(450 − 14) = 321.10 kN
 *   flange yielding: 345·200·14 = 966 kN; LRFD 869.4, ratio 0.369; ASD 966/1.67 = 578.44, ratio 0.555
 *   flange fillets: demand max(321.10; 0.60·966 = 579.6) = 579.6 (ASD: max(321.10; 0.40·966 = 386.4) = 386.4)
 *     l_w = 2·200 − 9 − 2·6 = 379; R_n = 0.60·482·0.7071·10·379·1.5 = 1162.56 kN
 *     LRFD 871.92, ratio 0.665; ASD 581.28, ratio 0.665
 * Web near the tension bolts: l_wt = min(45 + 80 + 150; 450 − 28 = 422) = 275
 *   yielding: 345·9·275 = 853.88 kN; LRFD 768.49, ratio 321.10/768.49 = 0.418; ASD 511.30, ratio 0.628
 *   welds: demand max(321.10; 0.60·853.88 = 512.33) = 512.33 (ASD max(321.10; 341.55) = 341.55)
 *     R_n = 0.60·482·0.7071·6·2·275·1.5 = 1012.25 kN; LRFD 759.19, ratio 0.675; ASD 506.13, ratio 0.675
 * Web in shear: l_wv = min(422 − 275; 422/2) = 147
 *   welds: 0.60·482·0.7071·6·2·147 = 360.73 kN; LRFD 270.55, ratio 0.444; ASD 180.37, ratio 0.665
 *   yielding: 0.60·345·147·9 = 273.86 kN; LRFD (φ = 1.00) 273.86, ratio 0.438; ASD /1.50 = 182.57, ratio 0.657
 *   rupture: 0.60·450·147·9 = 357.21 kN; LRFD 267.91, ratio 0.448; ASD 178.61, ratio 0.672
 * Column flange (DG39 Table A-2, Fig. A-2(a), c = p_b): b_cf,eff = min(300; 200 + 25) = 225; s = √(225·110)/2 = 78.661
 *   Y_c = (225/2)(384 + 304)/78.661 + (2/110)[384(78.661 + 60) + 304(78.661 + 20)] + 55
 *       = 983.97 + (2/110)(53 245.7 + 29 992.9) + 55 = 983.97 + 1513.43 + 55 = 2552.40 mm
 *   M_cf = 345·20²·2552.40 = 352.23 kN·m; LRFD 317.01, ratio 154/317.01 = 0.486; ASD 210.92, ratio 0.730
 * Column web: l_b = 14 + 2·10 + 20 + min(20; 15 − 10) = 59
 *   yielding: 345·12(5·30 + 59) = 865.26 kN; LRFD (φ = 1.00) ratio 321.10/865.26 = 0.371; ASD /1.50 = 576.84, ratio 0.557
 *   crippling: 0.80·12²[1 + 3(59/400)(12/20)^1.5]√(200 000·345·20/12) = 115.2·1.20566·10 723.8 = 1489.45 kN
 *     LRFD 1117.08, ratio 0.287; ASD 744.72, ratio 0.431
 *   panel zone: 0.60·345·400·12 = 993.6 kN; LRFD 894.24, ratio 0.359; ASD 993.6/1.67 = 594.97, ratio 0.540
 */
test('default case: every limit state, LRFD and ASD', () => {
  const s = Math.sqrt(200 * 110) / 2; near(s, 74.162, 1e-4)
  const Yp = 100 * (384 / 45 + 304 / s) + 2 / 110 * (384 * 105 + 304 * (s + 20)) + 55; near(Yp, 2571.80, 1e-4)
  const sc = Math.sqrt(225 * 110) / 2; const Yc = 112.5 * 688 / sc + 2 / 110 * (384 * (sc + 60) + 304 * (sc + 20)) + 55; near(Yc, 2552.40, 1e-4)
  const weld = 0.6 * 482 * Math.SQRT1_2
  const nominal = { plateYield: 0.8 * 345 * 400 * Yp / 1e6, boltTension: 235.619 * 1.376, boltShear: 282.743, flangeYield: 966, flangeWeld: weld * 10 * 379 * 1.5 / 1e3, webYield: 853.875, webWeldTension: weld * 6 * 2 * 275 * 1.5 / 1e3,
    webWeldShear: weld * 6 * 2 * 147 / 1e3, webShearYield: 273.861, webShearRupture: 357.21, colFlange: 345 * 400 * Yc / 1e6, colYieldT: 865.26, colYieldC: 865.26, colCripple: 1489.45, panelZone: 993.6 }
  near(nominal.plateYield, 283.93); near(nominal.boltTension, 324.21); near(nominal.flangeWeld, 1162.56); near(nominal.webWeldTension, 1012.25); near(nominal.webWeldShear, 360.73); near(nominal.colFlange, 352.23)
  const phi = { plateYield: 0.9, boltTension: 0.75, boltShear: 0.75, flangeYield: 0.9, flangeWeld: 0.75, webYield: 0.9, webWeldTension: 0.75, webWeldShear: 0.75, webShearYield: 1, webShearRupture: 0.75, colFlange: 0.9, colYieldT: 1, colYieldC: 1, colCripple: 0.75, panelZone: 0.9 }
  const omega = { 1: 1.5, 0.9: 1.67, 0.75: 2 }
  const T = 140e3 / 436; near(T, 321.10, 1e-4)
  const demand = k => ({ plateYield: 154, boltTension: 140, boltShear: 120, flangeYield: T, flangeWeld: Math.max(T, k * 966), webYield: T, webWeldTension: Math.max(T, k * 853.875), webWeldShear: 120, webShearYield: 120, webShearRupture: 120, colFlange: 154, colYieldT: T, colYieldC: T, colCripple: T, panelZone: T })
  const ratios = { LRFD: { plateYield: 0.603, boltTension: 0.576, boltShear: 0.566, flangeYield: 0.369, flangeWeld: 0.665, webYield: 0.418, webWeldTension: 0.675, webWeldShear: 0.444, webShearYield: 0.438, webShearRupture: 0.448, colFlange: 0.486, colYieldT: 0.371, colYieldC: 0.371, colCripple: 0.287, panelZone: 0.359 },
    ASD: { plateYield: 0.906, boltTension: 0.864, boltShear: 0.849, flangeYield: 0.555, flangeWeld: 0.665, webYield: 0.628, webWeldTension: 0.675, webWeldShear: 0.665, webShearYield: 0.657, webShearRupture: 0.672, colFlange: 0.730, colYieldT: 0.557, colYieldC: 0.557, colCripple: 0.431, panelZone: 0.540 } }
  for (const method of ['LRFD', 'ASD']) {
    const r = run(method); assert.equal(r.status, 'COMPUTED'); assert.equal(r.verdict, 'PASS'); assert.equal(r.geometry.mode, 'THICK')
    assert.deepEqual(r.checks.map(k => k.id).sort(), Object.keys(nominal).sort())
    const d = demand(method === 'LRFD' ? 0.6 : 0.4)
    for (const id of Object.keys(nominal)) { const k = expectCheck(r, id, d[id], method === 'LRFD' ? phi[id] * nominal[id] : nominal[id] / omega[phi[id]]); assert.ok(Math.abs(k.ratio - ratios[method][id]) < 6e-4, `${method} ${id} ${k.ratio}`) }
    assert.equal(r.governing.id, method === 'LRFD' ? 'webWeldTension' : 'plateYield')
    assert.ok(r.detail.every(k => k.status === 'PASS')); assert.ok(r.checks.every(k => k.status === 'PASS'))
    // Detailing: gage within the flange (Eq. 4-1), J3.3 pitch 8/3·20 = 53.3, Table J3.4M edge 26, Table J2.4 fillets 6 and 5.
    const rule = id => r.detail.find(k => k.id === id)
    assert.equal(rule('gaugeFlange').limit, 200); near(rule('pitch').limit, 53.333); assert.equal(rule('edge-ps').value, 45); assert.equal(rule('edge-ps').limit, 26); assert.equal(rule('edge-cs').value, 95)
    assert.equal(rule('flangeWeld-min').limit, 6); assert.equal(rule('webWeld-min').limit, 5); assert.equal(rule('axial').value, 0)
  }
  const k = of(run('LRFD'), 'plateYield'); near(stepOf(k, 'h_{1}'), 384); near(stepOf(k, 'h_{2}'), 304); near(stepOf(k, 'Y_{p}'), 2571.80, 1e-4); assert.match(k.clause, /Design Guide 39 Table 5-3/)
  near(stepOf(of(run('LRFD'), 'colYieldC'), 'l_{b}'), 59); assert.match(of(run('LRFD'), 'colFlange').steps.map(q => q.clause).join(), /Table A-2/)
})

/*
 * TWO BOLTS (DG39 Table 5-2), M = 80 kN·m: h1 = 384, s = 74.162.
 *   Y_p = (200/2)·384(1/45 + 1/74.162) + (2/110)·384(45 + 74.162) = 38 400·0.035706 + 831.97 = 1371.12 + 831.97 = 2203.09 mm
 *   γ_r M_pl = 0.80·345·400·2203.09 = 243.22 kN·m; LRFD 218.90; ratio 1.10·80/218.90 = 0.402
 *   M_np = 2·235.62·384 = 180.96 kN·m; LRFD 135.72; ratio 80/135.72 = 0.589
 *   Column flange (Table A-1, Fig. A-1(a)): Y_c = 225·384/78.661 + 4·384·78.661/110 = 1098.38 + 1098.39 = 2196.78 mm
 *   M_cf = 345·400·2196.78 = 303.16 kN·m; LRFD 272.84; ratio 88/272.84 = 0.323
 *   Web: l_wt = 45 + 150 = 195; T_yw = 345·9·195 = 605.48 kN; T_calc = 80 000/436 = 183.49 kN
 *   weld demand max(183.49; 0.60·605.48 = 363.29); R_n = 0.60·482·0.7071·6·2·195·1.5 = 717.78; LRFD 538.33; ratio 0.675
 *   l_wv = min(422 − 195; 211) = 211: weld 0.60·482·0.7071·6·2·211 = 517.78; LRFD 388.34; ratio 120/388.34 = 0.309
 */
test('two-bolt configuration', () => {
  const r = run('LRFD', { 'plate.config': '2' }, { M: 80 }); assert.equal(r.verdict, 'PASS')
  near(stepOf(of(r, 'plateYield'), 'Y_{p}'), 2203.09, 1e-4); expectCheck(r, 'plateYield', 88, 218.90); assert.match(of(r, 'plateYield').clause, /Table 5-2/)
  expectCheck(r, 'boltTension', 80, 135.72)
  near(stepOf(of(r, 'colFlange'), 'Y_{c}'), 2196.78, 1e-4); expectCheck(r, 'colFlange', 88, 272.84); assert.match(of(r, 'colFlange').steps.map(q => q.clause).join(), /Table A-1/)
  expectCheck(r, 'webYield', 183.486, 0.9 * 605.475); expectCheck(r, 'webWeldTension', 363.285, 538.33); expectCheck(r, 'webWeldShear', 120, 388.34)
  assert.ok(!r.detail.some(k => k.id === 'pitch'))
  // The same bolts fail under the default moment: 140/135.72 = 1.032.
  const hard = run('LRFD', { 'plate.config': '2' }); assert.equal(hard.verdict, 'FAIL'); near(of(hard, 'boltTension').ratio, 1.0316)
  // ASD: γ_r M_pl/1.67 = 145.64; M_np/2 = 90.48; with M = 60: ratios 66/145.64 = 0.453 and 60/90.48 = 0.663.
  const a = run('ASD', { 'plate.config': '2' }, { M: 60 }); expectCheck(a, 'plateYield', 66, 145.64); expectCheck(a, 'boltTension', 60, 90.478)
})

/*
 * FOUR BOLTS WITH WEB STIFFENERS BETWEEN THE ROWS (DG39 Table 5-4). Stiffeners 10 thick, L_ws = 170, clip 15, fillets 6.
 *   p_so = p_si = (80 − 10)/2 = 35 < s
 *   Y_p = 100[384(1/45 + 1/35) + 304(1/74.162 + 1/35)] + (2/110)[384(45 + 35) + 304(74.162 + 35)]
 *       = 100(19.5048 + 12.7848) + (2/110)(30 720 + 33 185.2) = 3228.96 + 1161.91 = 4390.87 mm
 *   γ_r M_pl = 0.80·345·400·4390.87 = 484.75 kN·m; LRFD 436.28; ratio 154/436.28 = 0.353
 *   l_wt = 45 + 80 + 74.162 = 199.162; h_ws = (200 − 9)/2 = 95.5; A_ws = 2·10(95.5 − 15) = 1610 mm²
 *   yielding: 345·9·199.162 + 345·1610 = 618.40 + 555.45 = 1173.85 kN; LRFD 1056.46; ratio 321.10/1056.46 = 0.304
 *   welds to the plate: demand max(321.10; 0.60·1173.85 = 704.31) = 704.31
 *     web 0.60·482·0.7071·6·2·199.162·1.5 = 733.10; stiffeners 0.60·482·0.7071·6·4·80.5·1.5 = 592.63; sum 1325.73
 *     LRFD 994.29; ratio 0.708
 *   stiffener to web: A_wt = 9·199.162 + 1610 = 3402.46; T_ws = 321.10·1610/3402.46 = 151.94 kN
 *     welds 0.60·482·0.7071·6·4·(170 − 15) = 760.72; LRFD 570.54; ratio 0.266
 *     web base metal 0.60·450·2·155·9 = 753.3; LRFD 564.98; ratio 0.269
 *     stiffener base metal 0.60·450·2·155·10 = 837; LRFD 627.75; ratio 0.242
 *   L_ws ≥ h_ws/tan30° = 95.5/0.57735 = 165.41 (Eq. 4-4)
 */
test('four bolts with web stiffeners between the rows', () => {
  const r = run('LRFD', { 'plate.config': '4S' }); assert.equal(r.verdict, 'PASS')
  near(stepOf(of(r, 'plateYield'), 'Y_{p}'), 4390.87, 1e-4); expectCheck(r, 'plateYield', 154, 436.28); assert.match(of(r, 'plateYield').clause, /Table 5-4/)
  expectCheck(r, 'boltTension', 140, 243.16); expectCheck(r, 'webYield', 321.10, 1056.46); expectCheck(r, 'webWeldTension', 704.31, 994.29)
  expectCheck(r, 'stiffWeld', 151.94, 570.54); expectCheck(r, 'stiffWebBase', 151.94, 564.98); expectCheck(r, 'stiffBase', 151.94, 627.75)
  const rule = r.detail.find(k => k.id === 'stiffLength'); near(rule.limit, 165.41, 1e-4); assert.equal(rule.status, 'PASS')
  assert.equal(run('LRFD', { 'plate.config': '4S', 'ws.L': 150 }).detail.find(k => k.id === 'stiffLength').status, 'FAIL')
  // The column flange has no stiffener: the pattern of the unstiffened four-bolt case, as in the default case.
  expectCheck(r, 'colFlange', 154, 317.01)
  // ASD: yielding 1173.85/1.67 = 702.90; weld demand max(321.10; 0.40·1173.85 = 469.54); welds 1325.73/2 = 662.86.
  const a = run('ASD', { 'plate.config': '4S' }); assert.equal(a.verdict, 'PASS'); expectCheck(a, 'webYield', 321.10, 702.90); expectCheck(a, 'webWeldTension', 469.54, 662.86); expectCheck(a, 'plateYield', 154, 484.75 / 1.67)
})

/*
 * THIN PLATE WITH PRYING (DG39 5.1.2), default geometry, pretensioned M20 10.9: T_b = 0.70·1000·245 = 171.5 → 172 kN.
 *   a = 25.4[3.62(20/20)³ − 0.085] = 89.789 mm; d_h = 22 (Table J3.3M)
 *   Position 1, tee stub across the flange: w1 = 200/2 = 100; w'1 = 78; b1 = p_fi = 45
 *     F'1 = [20²·345/4·(0.85·100 + 0.80·78) + π·20³·750/32]/45 = (34 500·147.4 + 589 049)/45 = 126.10 kN
 *     Q1 = 78·20²/(4·89.789)·√[345² − 3(126 097/(78·20))²] = 86.870·√(119 025 − 19 601) = 86.870·315.32 = 27.39 kN
 *     P_q1 = max(235.62 − 27.39; 172) = 208.23 kN
 *   Position 2, tee stub across the web: w2 = 80/2 + 74.162 = 114.162; w'2 = 92.162; b2 = (110 − 9)/2 = 50.5
 *     a2 = min(89.789; (200 − 110)/2) = 45
 *     F'2 = [34 500(0.85·114.162 + 0.80·92.162) + 589 049]/50.5 = (5 891 490 + 589 049)/50.5 = 128.33 kN
 *     Q2 = 92.162·400/(4·45)·√[119 025 − 3(128 327/(92.162·20))²] = 204.80·√(119 025 − 14 541) = 204.80·323.24 = 66.20 kN
 *     P_q2 = max(235.62 − 66.20 = 169.42; 172) = 172 kN (snug-tight, T_b = 0: 169.42 kN)
 *   M_q = 2·208.23·384 + 2·172·304 = 159.92 + 104.58 = 264.50 kN·m; LRFD 198.37; ratio 140/198.37 = 0.706
 *   Snug-tight: M_q = 159.92 + 2·169.42·304 = 262.93 kN·m; LRFD 197.19, ratio 0.710; ASD 131.46, ratio 1.065
 *   End plate, thin: demand M itself: 140/255.53 = 0.548
 */
test('thin plate: bolts with prying', () => {
  const r = run('LRFD', { 'plate.design': 'THIN' }); assert.equal(r.geometry.mode, 'THIN'); assert.equal(r.verdict, 'PASS')
  expectCheck(r, 'plateYield', 140, 255.53); const k = expectCheck(r, 'boltTension', 140, 198.37)
  near(stepOf(k, 'a_{1}'), 89.789, 1e-4); near(stepOf(k, "w'_{1}"), 78); near(stepOf(k, "F'_{1}") / 1e3, 126.10, 1e-3); near(stepOf(k, 'Q_{max,1}') / 1e3, 27.39, 1e-3); near(stepOf(k, 'P_{q1}') / 1e3, 208.23, 1e-3)
  near(stepOf(k, 'w_{2}'), 114.162, 1e-4); near(stepOf(k, 'b_{2}'), 50.5); near(stepOf(k, 'a_{2}'), 45); near(stepOf(k, "F'_{2}") / 1e3, 128.33, 1e-3); near(stepOf(k, 'Q_{max,2}') / 1e3, 66.20, 1e-3); near(stepOf(k, 'P_{q2}') / 1e3, 172); near(stepOf(k, 'T_{b}') / 1e3, 172)
  assert.match(k.clause, /Eq\. 3-28/); assert.ok(r.detail.filter(d => /^pryShear/.test(d.id)).length === 2 && r.detail.every(d => d.status === 'PASS'))
  const snug = run('LRFD', { 'plate.design': 'THIN', 'bolt.tight': 'SNUG' }); const q = expectCheck(snug, 'boltTension', 140, 197.19); near(stepOf(q, 'P_{q2}') / 1e3, 169.42, 1e-3); assert.equal(stepOf(q, 'T_{b}'), 0)
  assert.ok(snug.notes.some(n => /Table 3-3/.test(n[1])))
  const asd = run('ASD', { 'plate.design': 'THIN', 'bolt.tight': 'SNUG' }); near(of(asd, 'boltTension').ratio, 1.065); assert.equal(asd.verdict, 'FAIL')
  // Two bolts, thin, M = 80: M_q = 2·208.23·384 = 159.92; LRFD 119.94; ratio 0.667.
  expectCheck(run('LRFD', { 'plate.config': '2', 'plate.design': 'THIN' }, { M: 80 }), 'boltTension', 80, 119.94)
  // Thick forced on a plate that is too thin: t_p = 15: 0.90·0.80·345·15²·2571.80 = 143.74 < 154: fails, and AUTO turns to the thin procedure.
  const forced = run('LRFD', { 'plate.design': 'THICK', 'plate.t': 15 }); near(of(forced, 'plateYield').ratio, 154 / 143.74); assert.equal(forced.verdict, 'FAIL'); assert.equal(forced.geometry.mode, 'THICK')
  const auto = run('LRFD', { 'plate.t': 15 }); assert.equal(auto.geometry.mode, 'THIN'); expectCheck(auto, 'plateYield', 140, 143.74); assert.match(of(auto, 'boltTension').label[1], /with prying/)
  assert.equal(run('LRFD', { 'plate.t': 20 }).geometry.mode, 'THICK')
})

/*
 * STIFFENED, THIN, t_p = 12: a = 25.4[3.62(12/20)³ − 0.085] = 25.4(0.78192 − 0.085) = 17.702 ≤ p_so = 35
 *   Position 1: F'1 = [144·345/4·147.4 + 589 049]/45 = (1 830 708 + 589 049)/45 = 53.77 kN
 *     Q1 = 78·144/(4·17.702)·√[119 025 − 3(53 772/(78·12))²] = 158.63·√(119 025 − 9901) = 158.63·330.34 = 52.40 kN; P_q1 = 183.22 kN
 *   Position 2: w2 = p_si + s = 35 + 74.162 = 109.162; w'2 = 87.162; b2 = 50.5; a2 = min(17.702; 45)
 *     F'2 = [12 420(0.85·109.162 + 0.80·87.162) + 589 049]/50.5 = 51.63 kN
 *     Q2 = 87.162·144/(4·17.702)·√[119 025 − 3(51 634/(87.162·12))²] = 177.26·334.24 = 59.25 kN; P_q2 = 176.37 kN
 *   M_q = 2·183.22·384 + 2·176.37·304 = 247.95 kN·m; LRFD 185.96; ratio 0.753
 */
test('stiffened thin plate and the limits of the prying model', () => {
  const r = run('LRFD', { 'plate.config': '4S', 'plate.design': 'THIN', 'plate.t': 12 }); const k = expectCheck(r, 'boltTension', 140, 185.96)
  near(stepOf(k, 'a_{1}'), 17.702, 1e-4); near(stepOf(k, 'w_{2}'), 109.162, 1e-4); near(stepOf(k, 'P_{q1}') / 1e3, 183.22, 1e-3); near(stepOf(k, 'P_{q2}') / 1e3, 176.37, 1e-3)
  const b = B.bolt({ d: 20, grade: '10.9', threads: 'N' })
  // The reaction cannot lie beyond the stiffener: a = min(89.789; 30).
  assert.equal(pryingBolt({ n: 1, tp: 20, Fyp: 345, bolt: b, w: 100, bd: 45, edge: 30 }).a, 30)
  // A plate much thinner than the bolt: 3.62(6/24)³ = 0.0566 < 0.085, no reaction point: only T_b counts.
  const m24 = B.bolt({ d: 24, grade: '8.8', threads: 'N' }); const thin = pryingBolt({ n: 1, tp: 6, Fyp: 345, bolt: m24, w: 100, bd: 45 }); assert.ok(thin.a < 0 && !thin.bounded); assert.equal(thin.Pq, m24.Tb); assert.equal(thin.Q, null)
  // Shear takes the whole section: F'/(w't_p) > F_y/√3 = 199.2: b = 12, F' = (5 085 300 + 589 049)/12 = 472.86 kN, 472 862/(78·20) = 303.1 MPa.
  const short = pryingBolt({ n: 1, tp: 20, Fyp: 345, bolt: { ...b, Tb: 0 }, w: 100, bd: 12 }); near(short.shear, 303.12, 1e-3); assert.ok(!short.bounded); assert.equal(short.Pq, 0)
  for (const q of [thin, short]) for (const s of q.steps) near(evaluate(s), s.value, 1e-9)
  // In the calculator the same condition fails a detailing rule and the bolts give no moment.
  const bad = run('LRFD', { 'plate.config': '2', 'plate.design': 'THIN', 'plate.pfi': 12, 'bolt.tight': 'SNUG', 'bolt.d': 16 }, { M: 20 })
  assert.equal(bad.status, 'COMPUTED'); assert.equal(bad.detail.find(d => d.id === 'pryShear1').status, 'FAIL'); assert.equal(of(bad, 'boltTension').capacity, 0); assert.equal(bad.verdict, 'FAIL')
})

/*
 * AXIAL FORCE (DG39 Eq. 3-30, 3-39). T = 100 kN: M_eq = 140 + (100/2)·0.436 = 161.8 kN·m; T_calc = 321.10 + 50 = 371.10 kN.
 *   plate 1.10·161.8/255.53 = 0.697; bolts 161.8/243.16 = 0.665; panel zone 371.10/894.24 = 0.415;
 *   the compression flange force stays 321.10 kN; (T/2)(d − t_f)/M = 21.8/140 = 0.156 ≤ 0.5.
 * T = 400 kN: 87.2/140 = 0.623 > 0.5: outside the method (DG39 3.7.2).
 * C = 100 kN: no relief of the tension side; compression flange force 321.10 + 50 = 371.10 kN.
 */
test('axial tension and compression', () => {
  const t = run('LRFD', {}, { N: 100 }); expectCheck(t, 'plateYield', 177.98, 255.53); expectCheck(t, 'boltTension', 161.8, 243.16); expectCheck(t, 'flangeYield', 371.10, 869.4); expectCheck(t, 'panelZone', 371.10, 894.24); expectCheck(t, 'colYieldC', 321.10, 865.26); expectCheck(t, 'colYieldT', 371.10, 865.26)
  near(t.detail.find(k => k.id === 'axial').value, 0.1557, 1e-3); assert.equal(t.verdict, 'PASS')
  const big = run('LRFD', {}, { N: 400, M: 140 }); assert.equal(big.detail.find(k => k.id === 'axial').status, 'FAIL'); assert.equal(big.verdict, 'FAIL')
  assert.equal(run('LRFD', {}, { N: 50, M: 0 }).detail.find(k => k.id === 'axial').status, 'FAIL')
  const c = run('LRFD', {}, { N: -100 }); expectCheck(c, 'plateYield', 154, 255.53); expectCheck(c, 'colYieldC', 371.10, 865.26); expectCheck(c, 'colCripple', 371.10, 1117.08); expectCheck(c, 'colYieldT', 321.10, 865.26); expectCheck(c, 'flangeYield', 321.10, 869.4)
})

/*
 * COLUMN SIDE. Beams on both sides, ASD, M2 = 60 kN·m, V_c = 30 kN, P = 1800 kN, C = 100 kN:
 *   web buckling (J10.5): h = 400 − 2·30 = 340; 24·12³·√(200 000·345)/340 = 24·1728·8306.6/340 = 1013.21 kN; /1.67 = 606.71
 *     demand 321.10 + 50 = 371.10; ratio 0.612
 *   panel zone: R = (140 + 60)/0.436 − 30 = 428.72 kN; P_r/P_c = 1800/(0.60·345·16 000/1000) = 0.5435 > 0.4
 *     R_n = 993.6(1.4 − 0.5435) = 851.02 kN (Eq. J10-10); /1.67 = 509.59; ratio 0.841
 * Column end 10 mm above the tension flange (no cap plate), plate projection 10 so that the plate stays below the column end:
 *   d_e = 10 + 14 + 45 = 69 to the first row; l_b = 14 + 10 + 20 + 10 + min(20; 0) = 54.
 *   Top of column, unstiffened, four bolts (DG39 Table A-2, Fig. A-2(d)), b_cf,eff = 225, s = 78.661, c = p_b = 80:
 *   Y_c,top = (225/2)(304/78.661 − 1/2) + (2/110)[384(69 + 60) + 304(78.661 + 20)] + 3·110/4
 *           = 112.5·3.36469 + (2/110)(49 536 + 29 992.9) + 82.5 = 378.53 + 1445.98 + 82.5 = 1907.01 mm < 2552.40 (continuous): governs
 *   M_cf = 345·20²·1907.01 = 263.17 kN·m; LRFD 236.85; ratio 154/236.85 = 0.650
 *   web yielding at the tension flange with 2.5k: 345·12(2.5·30 + 54) = 534.06 kN; ratio 321.10/534.06 = 0.601
 *   at the compression flange, 460 > d_c from the end, 5k: 345·12(150 + 54) = 844.56 kN
 * Column end 300 mm above (projection 15, l_b = 59: 345·12(75 + 59) = 554.76 kN): d_e = 359: Y_c,top = 378.53 + (2/110)(384·419 + 29 992.9) + 82.5 = 3931.74 > 2552.40: the continuous
 *   pattern governs; the end is still within d_c = 400: 2.5k at the tension flange.
 * The two patterns cross at d_e = 69 + (2552.40 − 1907.01)·110/(2·384) = 161.4 mm, about 2s, not at s.
 * A thinner flange close to the end fails: column.end = 20, t_cf = 14, k = 24: d_e = 79:
 *   Y_c,top = 378.53 + (2/110)(384·139 + 29 992.9) + 82.5 = 1976.83; 0.90·345·14²·1976.83 = 120.31 kN·m; ratio 154/120.31 = 1.280
 * Two bolts, column.end = 20, M = 80 (DG39 Table A-1, Fig. A-1(c)): d_e = 79:
 *   Y_c,top = (225/2)(384/78.661 − 1/2) + (2/110)·384(78.661 + 79) + 110/4 = 492.94 + 1100.76 + 27.5 = 1621.20 < 2196.78
 *   M_cf = 345·400·1621.20 = 223.73 kN·m; LRFD 201.35; ratio 88/201.35 = 0.437; ASD (M = 60): 223.73/1.67 = 133.97; ratio 66/133.97 = 0.493
 * Edge distance of the first row to the column end (Table J3.4M, M20: 26): column.end 5: 5 + 14 + 45 = 64 passes; the plate
 *   projection 15 then stands above the column end: the rule "column end not below the plate" fails.
 * Complete penetration flange welds: l_b = 14 + 20 + min(20; 15) = 49: 345·12(150 + 49) = 823.86 kN.
 */
test('column side: both sides, panel zone, column end, bearing length', () => {
  const r = run('ASD', { 'column.both': true }, { N: -100, M2: 60, Vc: 30, Pc: 1800 })
  expectCheck(r, 'colBuckle', 371.10, 606.71); const pz = expectCheck(r, 'panelZone', 428.72, 509.59); assert.match(pz.steps.map(s => s.clause).join(), /J10-10/)
  assert.ok(!run('ASD').checks.some(k => k.id === 'colBuckle'))
  const top = run('LRFD', { 'column.end': 10, 'plate.ext': 10 }); const cf = expectCheck(top, 'colFlange', 154, 236.85); near(cf.ratio, 0.650, 1e-3); assert.equal(top.verdict, 'PASS'); expectCheck(top, 'colYieldT', 321.10, 534.06); expectCheck(top, 'colYieldC', 321.10, 844.56)
  near(stepOf(cf, 'd_{e}'), 69); near(stepOf(cf, 'Y_{c,top}'), 1907.01, 1e-4); assert.equal(cf.steps.filter(q => q.label === 'Y_{c}').length, 2); near(cf.steps.filter(q => q.label === 'Y_{c}')[0].value, 2552.40, 1e-4); near(cf.steps.filter(q => q.label === 'Y_{c}')[1].value, 1907.01, 1e-4)
  assert.match(cf.steps.map(q => q.clause).join(), /Fig\. A-2\(d\)/); assert.ok(top.notes.some(n => /top of column/.test(n[1]))); assert.equal(top.detail.find(k => k.id === 'edge-ce').value, 69); assert.equal(top.detail.find(k => k.id === 'colEnd').status, 'PASS')
  assert.ok(!run('LRFD').detail.some(k => k.id === 'edge-ce' || k.id === 'colEnd')); assert.ok(!of(run('LRFD'), 'colFlange').steps.some(q => q.label === 'Y_{c,top}'))
  const far = run('LRFD', { 'column.end': 300 }); const ff = expectCheck(far, 'colFlange', 154, 317.01); near(stepOf(ff, 'Y_{c,top}'), 3931.74, 1e-4); expectCheck(far, 'colYieldT', 321.10, 554.76); assert.equal(far.verdict, 'PASS')
  // The reviewer's case: the continuous pattern alone gave 0.991 and PASS.
  const weak = run('LRFD', { 'column.end': 20, 'column.tf': 14, 'column.k': 24 }); near(stepOf(of(weak, 'colFlange'), 'Y_{c,top}'), 1976.83, 1e-4); expectCheck(weak, 'colFlange', 154, 120.31); assert.equal(of(weak, 'colFlange').status, 'FAIL'); assert.equal(weak.verdict, 'FAIL')
  const two = run('LRFD', { 'plate.config': '2', 'column.end': 20 }, { M: 80 }); const tf = expectCheck(two, 'colFlange', 88, 201.35); near(stepOf(tf, 'Y_{c,top}'), 1621.20, 1e-4); assert.match(tf.steps.map(q => q.clause).join(), /Fig\. A-1\(c\)/); assert.equal(two.verdict, 'PASS')
  expectCheck(run('ASD', { 'plate.config': '2', 'column.end': 20 }, { M: 60 }), 'colFlange', 66, 133.97)
  // The functions: the top pattern rises by (2/g)h1 per mm of d_e and meets the continuous pattern near 2s.
  const pair = de => [columnYieldLine({ bcf: 225, g: 110, c: 80, hs: [384, 304] }).Y, columnTopYieldLine({ bcf: 225, g: 110, c: 80, hs: [384, 304], de }).Y]
  assert.ok(pair(161)[1] < pair(161)[0] && pair(162)[1] > pair(162)[0]); near(pair(100)[1] - pair(99)[1], 2 / 110 * 384, 1e-9); for (const q of columnTopYieldLine({ bcf: 225, g: 110, c: 80, hs: [384, 304], de: 69 }).steps) near(evaluate(q), q.value, 1e-9)
  const low = run('LRFD', { 'column.end': 5 }); assert.equal(low.detail.find(k => k.id === 'edge-ce').status, 'PASS'); assert.equal(low.detail.find(k => k.id === 'colEnd').status, 'FAIL'); assert.equal(low.verdict, 'FAIL')
  const cjp = run('LRFD', { 'flangeW.type': 'CJP' }); assert.ok(!cjp.checks.some(k => k.id === 'flangeWeld')); near(stepOf(of(cjp, 'colYieldC'), 'l_{b}'), 49); expectCheck(cjp, 'colYieldC', 321.10, 823.86); assert.ok(cjp.notes.some(n => /Complete penetration/.test(n[1]))); assert.equal(cjp.verdict, 'PASS')
  const noArea = run('LRFD', { 'column.A': 0 }); assert.equal(of(noArea, 'panelZone').status, 'REVIEW'); assert.equal(noArea.verdict, 'REVIEW')
  // A thin column flange fails as a thick plate: t_cf = 12: 0.90·345·144·Y_c with Y_c unchanged = 114.12 kN·m < 154.
  const thin = run('LRFD', { 'column.tf': 12, 'column.k': 22 }); near(of(thin, 'colFlange').capacity / 1e6, 0.9 * 345 * 144 * 2552.40 / 1e6); assert.equal(of(thin, 'colFlange').status, 'FAIL')
})

/*
 * SIGN OF THE MOMENT. M > 0: tension at the flange with the tension bolt group. M < 0: the other flange is in tension, so the
 * bolts entered at the compression flange are the tension group and the entered tension group takes the shear.
 * Default geometry, M = −140, V = 120: two M20 at p_fc = 45: h1 = 450 − 21 − 45 = 384 (Table 5-2):
 *   Y_p = 2203.09 (as the two-bolt case); plate 0.90·0.80·345·400·2203.09 = 218.90; ratio 154/218.90 = 0.703
 *   M_np = 2·235.62·384 = 180.96; LRFD 135.72; ratio 140/135.72 = 1.032: FAILS (|M| on the four-bolt group gave 0.576)
 *   shear on the four bolts of the other group (two rows, 80 apart): 4·141.37 = 565.49; LRFD 424.12; ratio 0.283
 *   column flange, two bolts, continuous: Y_c = 2196.78; 272.84; ratio 154/272.84 = 0.564
 * M = −80: bolts 80/135.72 = 0.589: passes.
 * Four bolts at the compression flange, 70 apart, M = −140: Table 5-3 with p_b = 70: h2 = 314
 *   Y_p = 100(384/45 + 314/74.162) + (2/110)[384(45 + 52.5) + 314(74.162 + 17.5)] + 55 = 1276.73 + 1204.03 + 55 = 2535.76
 *   plate 0.72·345·400·2535.76 = 251.95; ratio 0.611; M_np = 235.62(768 + 628) = 328.93; LRFD 246.69; ratio 0.567
 * Column end 10 above the entered tension flange (projection 10, l_b = 54), M = −80: the flange in tension is 10 + 450 = 460 > d_c
 *   from the end: 5k: 345·12(150 + 54) = 844.56 kN; the compression flange is 10 from the end: 2.5k: 345·12(75 + 54) = 534.06 kN;
 *   crippling with 0.40 (Eq. J10-5a, l_b/d = 54/400 = 0.135): 0.40·144[1 + 3·0.135·(12/20)^1.5]·10 723.8 = 57.6·1.18823·10 723.8
 *   = 733.96 kN; LRFD 550.47; flange force 80 000/436 = 183.49 kN. d_e = 460 + 14 + 45 = 519: the continuous pattern governs.
 */
test('negative moment: the bolt groups change roles', () => {
  const neg = run('LRFD', {}, { M: -140 }); assert.equal(neg.verdict, 'FAIL'); const bt = expectCheck(neg, 'boltTension', 140, 135.72); assert.equal(bt.status, 'FAIL'); assert.match(bt.steps.map(q => q.clause).join(), /Table 5-2/)
  expectCheck(neg, 'plateYield', 154, 218.90); expectCheck(neg, 'boltShear', 120, 424.12); expectCheck(neg, 'colFlange', 154, 272.84); assert.ok(neg.notes.some(n => /M < 0/.test(n[1])))
  // The same numbers as the two-bolt configuration under +140, and not those of +140 on the entered layout.
  near(of(neg, 'boltTension').ratio, of(run('LRFD', { 'plate.config': '2' }), 'boltTension').ratio, 1e-9); assert.ok(of(run('LRFD'), 'boltTension').ratio < 0.6)
  const small = run('LRFD', {}, { M: -80 }); assert.equal(small.verdict, 'PASS'); expectCheck(small, 'boltTension', 80, 135.72)
  const four = run('LRFD', { 'plate.nc': '4', 'plate.pc': 70 }, { M: -140 }); assert.equal(four.verdict, 'PASS'); near(stepOf(of(four, 'plateYield'), 'Y_{p}'), 2535.76, 1e-4); expectCheck(four, 'plateYield', 154, 251.95); expectCheck(four, 'boltTension', 140, 246.69); expectCheck(four, 'boltShear', 120, 424.12)
  // ASD, M = −60 on two bolts: 180.96/2 = 90.48; ratio 0.663.
  expectCheck(run('ASD', {}, { M: -60 }), 'boltTension', 60, 90.478)
  // Stiffeners between the entered tension rows do not help the other flange; the entered two-bolt group shears with two bolts.
  const st = run('LRFD', { 'plate.config': '4S' }, { M: -80 }); assert.ok(!st.checks.some(k => k.id === 'stiffWeld')); expectCheck(st, 'plateYield', 88, 218.90)
  expectCheck(run('LRFD', { 'plate.config': '2', 'plate.nc': '4', 'plate.pc': 70 }, { M: -140 }), 'boltShear', 120, 212.06)
  const input = toInput(calculator, formOf('LRFD', { 'plate.config': '4S', 'plate.nc': '4', 'plate.pc': 70, 'plate.pfc': 50 })); const m = mirrored(input).plate
  assert.deepEqual([m.config, m.pfi, m.pb, m.nc, m.pfc, m.pc], ['4', 50, 70, '4', 45, 80]); assert.equal(input.plate.config, '4S')
  // Envelope of two cases: each check keeps the worse sign.
  const form = formOf(); form.cases.push({ ...form.cases[0], name: '2', M: -80, V: 120 }); const both = compute(calculator, form); assert.equal(both.verdict, 'PASS'); near(of(both, 'boltTension').ratio, 80 / 135.72); assert.equal(of(both, 'boltTension').case, '2'); near(of(both, 'webWeldTension').ratio, 0.675, 1e-3)
  form.cases[1].M = -140; assert.equal(compute(calculator, form).verdict, 'FAIL')
  const end = run('LRFD', { 'column.end': 10, 'plate.ext': 10 }, { M: -80 }); expectCheck(end, 'colYieldT', 183.486, 844.56); expectCheck(end, 'colYieldC', 183.486, 534.06); expectCheck(end, 'colCripple', 183.486, 550.47); near(stepOf(of(end, 'colFlange'), 'd_{e}'), 519); expectCheck(end, 'colFlange', 88, 272.84)
  assert.match(calculator.loads[0][1][1], /\+: tension at the flange with the tension bolt group/); english(calculator.loads[0][1])
})

/*
 * FLANGE FILLETS AND THE PLATE PROJECTION. A fillet of leg w on the outside face of the flange needs a projection e ≥ w.
 *   e = 5 < w = 10: inside fillets only: l_w = 200 − 9 − 2·6 = 179; R_n = 0.60·482·0.7071·10·179·1.5 = 549.07 kN
 *     LRFD 411.80; ratio 579.6/411.80 = 1.407; ASD 274.54; ratio 386.4/274.54 = 1.407: FAILS (379 mm gave 0.665)
 *     l_b = 14 + 10 + 20 + 0 + min(20; 5) = 49: column web yielding 345·12(150 + 49) = 823.86 kN
 *   e = 10 = w: both sides, l_w = 379; l_b = 14 + 10 + 20 + 10 + min(20; 0) = 54
 *   e = 0 with complete penetration welds: no fillet is needed: l_b = 14 + 20 = 34.
 */
test('flange fillets need the plate projection', () => {
  for (const ext of [0, 5, 9]) { const r = run('LRFD', { 'plate.ext': ext }); const k = expectCheck(r, 'flangeWeld', 579.6, 411.80); near(stepOf(k, 'l_{w}'), 179); assert.equal(k.status, 'FAIL'); assert.equal(r.verdict, 'FAIL'); assert.ok(r.notes.some(n => /Only the fillets inside the flange/.test(n[1]))) }
  expectCheck(run('ASD', { 'plate.ext': 5 }), 'flangeWeld', 386.4, 274.54)
  const five = run('LRFD', { 'plate.ext': 5 }); near(stepOf(of(five, 'colYieldC'), 'l_{b}'), 49); expectCheck(five, 'colYieldC', 321.10, 823.86)
  const ten = run('LRFD', { 'plate.ext': 10 }); near(stepOf(of(ten, 'flangeWeld'), 'l_{w}'), 379); near(stepOf(of(ten, 'colYieldC'), 'l_{b}'), 54); assert.equal(ten.verdict, 'PASS'); assert.ok(!ten.notes.some(n => /Only the fillets inside/.test(n[1])))
  const cjp = run('LRFD', { 'plate.ext': 0, 'flangeW.type': 'CJP' }); assert.equal(cjp.verdict, 'PASS'); near(stepOf(of(cjp, 'colYieldC'), 'l_{b}'), 34); assert.ok(cjp.notes.some(n => /outside face of the flange.*does not project/.test(n[1])))
})

/*
 * SNUG-TIGHT BOLTS IN TENSION (AISC 360-10 J3.1(b)): Group A only. F_nt: 8.8 600, A325M 620 (Group A); 10.9 750, A490M 780.
 *   8.8 snug: P_t = 0.75·800·314.16 = 188.50 kN; M_np = 188.50·1.376 = 259.37; LRFD 194.53; ratio 140/194.53 = 0.720
 *     shear 2·0.45·800·314.16 = 226.19; LRFD 169.65; ratio 0.707: passes
 *   A325M snug: P_t = 620·314.16 = 194.78 kN; M_np = 268.02; LRFD 201.01; ratio 0.696
 * PRETENSION. Table J3.1M lists A325M and A490M (M20: 142 and 179 kN). 8.8 and 10.9 are not in the table: the rule of its
 *   footnote gives 0.70·800·245 = 137.2 → 137 kN and 0.70·1000·245 = 171.5 → 172 kN.
 */
test('snug-tight bolts in tension and the source of the pretension', () => {
  for (const grade of ['10.9', 'A490M']) for (const design of ['AUTO', 'THIN']) { const r = run('LRFD', { 'bolt.grade': grade, 'bolt.tight': 'SNUG', 'plate.design': design }); const rule = r.detail.find(k => k.id === 'snugGroup'); assert.equal(rule.status, 'FAIL'); assert.equal(rule.limit, 620); assert.equal(rule.clause, 'J3.1(b)'); assert.equal(r.verdict, 'FAIL'); assert.ok(r.notes.some(n => /J3\.1\(b\)/.test(n[1]))) }
  const g88 = run('LRFD', { 'bolt.grade': '8.8', 'bolt.tight': 'SNUG' }); assert.equal(g88.detail.find(k => k.id === 'snugGroup').value, 600); assert.equal(g88.verdict, 'PASS'); expectCheck(g88, 'boltTension', 140, 194.53); expectCheck(g88, 'boltShear', 120, 169.65); assert.ok(g88.notes.some(n => /loosening or fatigue/.test(n[1])))
  const a325 = run('LRFD', { 'bolt.grade': 'A325M', 'bolt.tight': 'SNUG' }); assert.equal(a325.detail.find(k => k.id === 'snugGroup').status, 'PASS'); assert.equal(a325.verdict, 'PASS'); expectCheck(a325, 'boltTension', 140, 201.01)
  assert.ok(!run('LRFD').detail.some(k => k.id === 'snugGroup')); assert.ok(!run('LRFD').notes.some(n => /J3\.1\(b\)/.test(n[1])))
  const tb = grade => { const k = of(run('LRFD', { 'bolt.grade': grade, 'plate.design': 'THIN' }), 'boltTension'); return [k.steps.find(q => q.label === 'T_{b}'), k.steps.find(q => q.label === '0.70F_{ub}A_{s}')] }
  for (const [grade, value, raw] of [['10.9', 172e3, 171.5e3], ['8.8', 137e3, 137.2e3]]) { const [t, rule] = tb(grade); assert.equal(t.value, value); assert.equal(t.clause, 'J3.1'); assert.doesNotMatch(t.clause, /Table/); near(rule.value, raw, 1e-9); near(evaluate(rule), raw, 1e-9); assert.match(rule.formula[1], /footnote of Table J3\.1M/) }
  for (const [grade, value] of [['A325M', 142e3], ['A490M', 179e3]]) { const [t, rule] = tb(grade); assert.equal(t.value, value); assert.equal(t.clause, 'Table J3.1M'); assert.equal(rule, undefined) }
})

/*
 * SHEAR BOLTS. Four bolts in two rows 70 apart: every bolt is governed by shear, R_n = 4·141.37 = 565.49 kN; LRFD 424.12.
 * Thin plate and flange in bearing: t_p = 8, column flange 8: inner clear distance 70 − 22 = 48:
 *   plate: edge bolt min(1.2·63·8·450; 2.4·20·8·450) = min(272.2; 172.8) = 172.8; inner min(1.2·48·8·450 = 207.4; 172.8) = 172.8: shear 141.37 governs.
 * M16 10.9 X: r_nv = 0.563·1000·201.06 = 113.20 kN.
 */
test('shear at the compression side bolts', () => {
  const r = run('LRFD', { 'plate.nc': '4', 'plate.pc': 70 }); expectCheck(r, 'boltShear', 120, 424.12); assert.equal(r.detail.find(k => k.id === 'pitchC').status, 'PASS')
  assert.equal(run('LRFD', { 'plate.nc': '4', 'plate.pc': 50 }).detail.find(k => k.id === 'pitchC').status, 'FAIL')
  // A 5 mm plate bears less than the bolt shears: 2.4·20·5·450 = 108 kN per bolt: R_n = 216 kN.
  near(of(run('LRFD', { 'plate.t': 5, 'plate.design': 'THIN' }), 'boltShear').capacity / 1e3, 0.75 * 216)
  near(of(run('ASD', { 'bolt.d': 16, 'bolt.threads': 'X' }), 'boltShear').capacity / 1e3, 2 * 0.563 * 1000 * Math.PI * 64 / 1e3 / 2)
})

test('geometry that cannot be built, and input outside the tested range', () => {
  const missing = change => compute(calculator, formOf('LRFD', change)).missing
  assert.deepEqual(missing({ 'plate.g': 200 }), ['plate.g']); assert.deepEqual(missing({ 'plate.g': 30 }), ['plate.g']); assert.deepEqual(missing({ 'plate.g': 320, 'plate.b': 400 }), ['plate.g'])
  assert.deepEqual(missing({ 'column.k': 15 }), ['column.k']); assert.deepEqual(missing({ 'column.k': 210 }), ['column.k'])
  assert.deepEqual(missing({ 'plate.pfi': 10 }), ['plate.pfi']); assert.deepEqual(missing({ 'plate.pfc': 8 }), ['plate.pfc'])
  assert.deepEqual(missing({ 'beam.d': 210 }), ['beam.d']) // 45 + 80 + 45 + 20 = 190 ≥ 210 − 28 = 182
  assert.deepEqual(missing({ 'plate.config': '4S', 'plate.pb': 28 }), ['plate.pb']) // (28 − 10)/2 = 9 ≤ 10
  assert.deepEqual(missing({ 'plate.config': '4S', 'ws.clip': 96 }), ['ws.clip'])
  assert.deepEqual(missing({ 'plate.config': '2', 'plate.pb': null, 'ws.t': null, 'plate.pc': null }), undefined)
  assert.equal(run('LRFD', { 'plate.t': null }).status, 'INPUT_REQUIRED'); assert.equal(run('LRFD', {}, { M: 0, V: 0 }).status, 'INPUT_REQUIRED')
  // Table 5-1 with ±10 %: d up to 1.1·24·25.4 = 670.6; p_fi from 0.9·1.3125·25.4 = 30.0 to 1.1·2.25·25.4 = 62.9.
  assert.equal(run('LRFD', { 'beam.d': 660 }).checks.some(k => k.id === 'range'), false)
  const deep = run('LRFD', { 'beam.d': 700 }); assert.equal(of(deep, 'range').status, 'REVIEW'); assert.equal(deep.verdict, 'REVIEW'); assert.match(of(deep, 'range').reason[1], /d = 700 \(365\.8–670\.6\)/); english(of(deep, 'range').reason)
  assert.match(of(run('LRFD', { 'plate.pfi': 70 }), 'range').reason[1], /p_\{fi\} = 70 \(30–62\.9\)/)
  assert.match(of(run('LRFD', { 'plate.g': 130, 'plate.pb': 100 }), 'range').reason[1], /p_\{b\} = 100.*g = 130/)
  // Two bolts are tested down to 8 in.: d = 200 is inside (182.9), but the web tension region takes the whole web: no shear weld left.
  const small = run('LRFD', { 'plate.config': '2', 'beam.d': 200 }, { M: 20, V: 40 }); assert.ok(!small.checks.some(k => k.id === 'range')); assert.equal(of(small, 'webWeldShear').status, 'REVIEW'); assert.equal(small.verdict, 'REVIEW')
  // Rules of the method: gage within the flange, plate at least as wide as the flange, plate steel up to 345 MPa.
  assert.equal(run('LRFD', { 'beam.bf': 100, 'plate.b': 200 }).detail.find(k => k.id === 'gaugeFlange').status, 'FAIL')
  assert.equal(run('LRFD', { 'plate.b': 180 }).detail.find(k => k.id === 'plateWidth').status, 'FAIL'); assert.equal(run('LRFD', { 'plate.Fy': 355 }).detail.find(k => k.id === 'plateFy').status, 'FAIL')
  // Effective width: a 300 plate on a 200 flange counts as 200 + max(20; 25) = 225.
  near(stepOf(of(run('LRFD', { 'plate.b': 300 }), 'plateYield'), 'b_{p,eff}'), 225)
})

/*
 * DG39 examples, converted from inches (1 in. = 25.4 mm, 1 ksi = 6.894757 MPa, 1 kip = 4.44822 kN).
 *   Example 5.2-1 (two bolts): Y_p = 93.9 in. with h1 rounded to 15.6 in.; exactly 93.7 in.
 *   Example 5.2-2 (four bolts): Y_p = 114 in. (113.3 in. with unrounded h).
 *   Example 5.2-3 (stiffened between the rows): Y_p = 181 in.
 *   Example B.2-1: F' = 14.4 kips, Q_max = 12.5 kips, P_q = 41.6 kips, a = 0.590 in.
 *   Example B.2-2: position 1: 17.6, 7.19, 46.9 kips; position 2: 23.3, 9.32, 44.8 kips.
 *   Example B.2-3: position 1: 19.1, 9.49, 61.2 kips; position 2: 21.5, 14.6, 56.1 kips.
 */
test('the yield-line and prying functions reproduce the DG39 examples', () => {
  const inch = 25.4; const ksi = 6.894757; const kip = 4448.22
  near(plateYieldLine({ config: '2', bp: 7 * inch, g: 3.5 * inch, pfi: 1.5 * inch, hs: [15.5625 * inch] }).Y / inch, 93.9, 4e-3)
  near(plateYieldLine({ config: '4', bp: 6 * inch, g: 3 * inch, pfi: 1.5 * inch, pb: 3 * inch, hs: [15.5625 * inch, 12.5625 * inch] }).Y / inch, 114, 7e-3)
  near(plateYieldLine({ config: '4S', bp: 6 * inch, g: 3.5 * inch, pfi: 1.5 * inch, pb: 3.25 * inch, pso: 1.5 * inch, hs: [17.75 * inch, 14.5 * inch] }).Y / inch, 181, 2e-3)
  // p_fi larger than s is replaced by s.
  const capped = plateYieldLine({ config: '2', bp: 200, g: 110, pfi: 90, hs: [300] }); near(capped.Y, 100 * 300 * 2 / capped.s + 2 / 110 * 300 * 2 * capped.s)
  const a325 = (d, extra, Tb) => ({ d: d * inch, Ab: Math.PI * (d * inch) ** 2 / 4, Fnt: 90 * ksi, dh: (d + extra) * inch, Tb: Tb * kip })
  const cases = [
    [{ n: 1, tp: 0.5 * inch, bolt: a325(0.875, 1 / 16, 14.6), w: 3.5 * inch, bd: 1.5 * inch }, 14.4, 12.5, 41.6],
    [{ n: 1, tp: 0.625 * inch, bolt: a325(0.875, 1 / 16, 14.6), w: 3 * inch, bd: 1.5 * inch }, 17.6, 7.19, 46.9],
    [{ n: 2, tp: 0.625 * inch, bolt: a325(0.875, 1 / 16, 14.6), w: 3.62 * inch, bd: 1.35 * inch, edge: 1.5 * inch }, 23.3, 9.32, 44.8],
    [{ n: 1, tp: 0.625 * inch, bolt: a325(1, 1 / 8, 12.8), w: 3 * inch, bd: 1.5 * inch, edge: 1.5 * inch }, 19.1, 9.49, 61.2],
    [{ n: 2, tp: 0.625 * inch, bolt: a325(1, 1 / 8, 12.8), w: 3.79 * inch, bd: 1.625 * inch, edge: 1.25 * inch }, 21.5, 14.6, 56.1]]
  for (const [input, F1, Q, Pq] of cases) { const q = pryingBolt({ ...input, Fyp: 50 * ksi }); near(q.Fi / kip, F1, 4e-3); near(q.Q / kip, Q, 4e-3); near(q.Pq / kip, Pq, 2e-3); for (const s of q.steps) near(evaluate(s), s.value, 1e-9) }
  near(pryingBolt({ ...cases[0][0], Fyp: 50 * ksi }).a / inch, 0.590, 2e-3)
  // Column flange: Table A-1(a) is the limit of the stiffened pattern (b_cf/2)h1(1/p + 1/s) + (2/g)h1(p + s) for p = s.
  const col = columnYieldLine({ bcf: 225, g: 110, hs: [384] }); near(col.Y, 225 / 2 * 384 * (2 / col.s) + 2 / 110 * 384 * 2 * col.s)
  // Table A-2(a) equals DG39 Eq. 3-44, which carries the term c²/2: h1(s + c/4) + h2(s + 3c/4) + c²/2 with h1 − h2 = c.
  const four = columnYieldLine({ bcf: 225, g: 110, c: 80, hs: [384, 304] }); near(four.Y, 225 / 2 * (384 + 304) / four.s + 2 / 110 * (384 * (four.s + 20) + 304 * (four.s + 60) + 80 ** 2 / 2) + 55, 1e-9)
})

test('layout: rows measured from the top of the beam and lever arms from the compression flange centre', () => {
  const input = toInput(calculator, formOf('LRFD', { 'plate.config': '4S', 'plate.nc': '4', 'plate.pc': 70 })); const L = layout(input)
  assert.deepEqual(L.tension, [59, 139]); assert.deepEqual(L.compression, [391, 321]); assert.deepEqual(L.hs, [384, 304]); assert.equal(L.pso, 35); assert.equal(L.hws, 95.5); assert.equal(L.dp, 480)
  // h = distance to the centre of the compression flange: 450 − 7 − 59 = 384.
  assert.equal(450 - 14 / 2 - L.tension[0], L.hs[0])
  const two = layout(toInput(calculator, formOf('LRFD', { 'plate.config': '2', 'plate.pb': null, 'ws.t': null, 'plate.pc': null }))); assert.deepEqual(two.tension, [59]); assert.equal(two.pb, 0); assert.equal(two.ts, 0); assert.deepEqual(two.compression, [391])
})

test('the 3D model draws and follows the input', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const modelOf = (change = {}, vi = false) => model3d(toInput(calculator, formOf('LRFD', change)), vi)[0]
  const faces = change => modelOf(change).scene.items.filter(i => i.fill).length
  const extent = (scene, axis) => { const v = scene.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  for (const change of [{}, { 'plate.config': '2' }, { 'plate.config': '4S' }, { 'plate.nc': '4' }, { 'flangeW.type': 'CJP' }, { 'plate.config': '2', 'plate.pb': null, 'plate.pc': null, 'ws.t': null, 'ws.L': null, 'ws.clip': null, 'ws.w': null, 'flangeW.w': null }, { 'plate.config': '4S', 'ws.t': null }, { 'plate.ext': null }]) for (const vi of [true, false]) {
    const model = modelOf(change, vi)
    assert.ok(model.title && model.scene.items.length > 20 && model.scene.dims.length > 0 && model.scene.legend.length >= 5, JSON.stringify(change))
    assert.ok(!/NaN|undefined|Infinity|null/.test(model.scene.legend.join()), model.scene.legend.join()); if (!vi) model.scene.legend.forEach(english)
    for (const view of VIEWS) {
      const f = draw(model.scene, { ...model.view, ...view })
      assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(f.shapes)), `${JSON.stringify(change)} ${JSON.stringify(view)}`)
      const texts = f.shapes.filter(s => s[0] === 'text'); assert.ok(texts.length > 0 && texts.every(s => s[1]['font-size'] === 14))
    }
  }
  // A bolt is three hexagonal prisms of eight faces: two more tension bolts, two more compression bolts.
  assert.equal(faces({}) - faces({ 'plate.config': '2' }), 48); assert.equal(faces({ 'plate.nc': '4' }) - faces({}), 48)
  // Two stiffeners of seven faces each.
  assert.equal(faces({ 'plate.config': '4S' }) - faces({}), 14)
  // The beam depth and the plate width are those entered: the column is 2·max(220; d/2) taller than the beam.
  assert.equal(Math.round(extent(modelOf({ 'beam.d': 600 }).scene, 2) - extent(modelOf().scene, 2)), 300)
  assert.equal(Math.round(extent(modelOf({ 'plate.b': 420, 'column.bf': 300 }).scene, 1)), 420)
  assert.match(modelOf({}, true).scene.legend[2], /Bản đầu dầm 200 × 480 × 20/); assert.match(modelOf().scene.legend[2], /End plate 200 × 480 × 20/); assert.match(modelOf({ 'plate.config': '4S' }).scene.legend.at(-1), /Web stiffeners 2 × 95\.5 × 170 × 10/)
  assert.match(modelOf().scene.legend[0], /^Beam/); assert.match(modelOf().scene.legend[1], /^Column/)
  // Column end 50 above the beam: the column stops there: 225 + 450 + 50 = 725 high instead of 900, with its dimension.
  const ended = modelOf({ 'column.end': 50 }).scene; const column = sc => { const z = sc.items.filter(i => i.fill).flatMap(i => i.points.map(p => p[2])); return Math.max(...z) }
  assert.equal(Math.round(column(modelOf().scene)), 900); assert.equal(Math.round(column(ended)), 725); assert.ok(ended.dims.some(d => d.text === '50')); assert.equal(ended.dims.length, modelOf().scene.dims.length + 1)
  assert.match(ended.legend.join(' | '), /Column end above the beam flange: 50/); assert.match(modelOf({ 'column.end': 50 }, true).scene.legend.join(' | '), /Đỉnh cột cách cánh dầm: 50/)
  // An end farther than the beam depth is drawn as a continuous column and named in the legend.
  const farEnd = modelOf({ 'column.end': 600 }).scene; assert.equal(Math.round(column(farEnd)), 900); assert.match(farEnd.legend.join(' | '), /Column end above the beam flange: 600/)
  for (const end of [3, 50, 450, 600]) for (const view of VIEWS) assert.ok(!/NaN|Infinity|null|undefined/.test(JSON.stringify(draw(modelOf({ 'column.end': end }).scene, view).shapes)))
})

test('the 2D figure shows the plate, the bolts and the key dimensions', () => {
  for (const [change, bolts] of [[{}, 6], [{ 'plate.config': '2' }, 4], [{ 'plate.config': '4S', 'plate.nc': '4' }, 8], [{ 'plate.config': '2', 'plate.pb': null, 'ws.t': null, 'ws.L': null, 'plate.pc': null }, 4]]) for (const vi of [true, false]) {
    const form = formOf('LRFD', change); const f = calculator.figure(toInput(calculator, form), compute(calculator, form), vi)
    assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(f.shapes)), JSON.stringify(change))
    assert.equal(f.shapes.filter(s => s[0] === 'circle').length, bolts)
    const text = f.shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | '); assert.match(text, /g = 110/); assert.match(text, /p_\{fi\} = 45/); assert.match(text, /b_\{p\} = 200/); assert.match(text, /d = 450/); assert.match(text, /480/)
    assert.equal(/p_\{b\} = 80/.test(text), form.plate.config !== '2'); if (!vi) english(text)
    assert.ok(f.shapes.every(s => s[0] !== 'rect' || (s[1].x >= 0 && s[1].x + s[1].width <= f.width + 1 && s[1].y >= 0 && s[1].y + s[1].height <= f.height + 1)), 'figure inside the canvas')
  }
  // True proportions: the plate face is drawn at the same scale in both directions.
  const form = formOf(); const f = calculator.figure(toInput(calculator, form), compute(calculator, form), false); const plate = f.shapes.filter(s => s[0] === 'rect').map(s => s[1]).find(a => Math.abs(a.height / a.width - 480 / 200) < 0.01)
  assert.ok(plate, 'plate face 200 × 480')
  // Column end 50 above the beam: the column web rectangle is 50 + 450 + 15 + max(70; 81) = 596 high at the scale of the plate (480), and the end is dimensioned.
  const figureOf = change => { const q = formOf('LRFD', change); return calculator.figure(toInput(calculator, q), compute(calculator, q), false) }
  const rects = g => g.shapes.filter(s => s[0] === 'rect').map(s => s[1]); const tallest = g => Math.max(...rects(g).map(a => a.height)); const face = g => rects(g).find(a => Math.abs(a.height / a.width - 480 / 200) < 0.01).height
  const ended = figureOf({ 'column.end': 50 }); near(tallest(ended) / face(ended), 596 / 480, 5e-3); near(tallest(f) / face(f), (480 + 2 * 81) / 480, 5e-3)
  assert.ok(ended.shapes.some(s => s[0] === 'text' && s[2] === '50')); assert.notEqual(JSON.stringify(ended.shapes), JSON.stringify(f.shapes))
  const farEnd = figureOf({ 'column.end': 600 }); assert.match(farEnd.shapes.filter(s => s[0] === 'text').map(s => s[2]).join(' | '), /column end above the beam flange 600/)
  for (const end of [3, 50, 450, 600]) { const g = figureOf({ 'column.end': end }); assert.ok(!/NaN|null|undefined|Infinity/.test(JSON.stringify(g.shapes))); assert.ok(g.shapes.every(s => s[0] !== 'rect' || (s[1].x >= 0 && s[1].x + s[1].width <= g.width + 1 && s[1].y >= 0 && s[1].y + s[1].height <= g.height + 1)), `figure inside the canvas, end ${end}`) }
})

test('the report is complete in both languages', () => {
  for (const change of [{}, { 'plate.config': '2' }, { 'plate.config': '4S', 'plate.design': 'THIN' }, { 'column.end': 10, 'beam.d': 700 }, { 'bolt.tight': 'SNUG', 'plate.ext': 5, 'plate.design': 'THIN' }]) for (const method of ['LRFD', 'ASD']) for (const locale of ['vi', 'en']) {
    const report = buildModuleReport({ calculator, form: formOf(method, change), locale }); assert.ok(report, `${JSON.stringify(change)} ${method}`)
    const text = JSON.stringify(report)
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${JSON.stringify(change)} ${method} ${locale}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
    assert.ok(!text.includes('—') || !/[a-z] — [a-z]/i.test(text), 'no em-dash in running text')
  }
  const en = buildModuleReport({ calculator, form: formOf(), locale: 'en' }); const heading = h => JSON.stringify(en.blocks.find(b => b.heading === h))
  assert.match(heading('References'), /360-10.*Design Guide 39/); assert.doesNotMatch(heading('References'), /318|341-16|358-16/); assert.match(en.title, /Flush end-plate moment connection/)
  for (const h of ['Bolts', 'Plate', 'Welds', 'Beam', 'Column']) assert.ok(en.blocks.some(b => b.heading === h), h)
  // No em-dash in any text of the calculator itself.
  const own = JSON.stringify([calculator.title, calculator.scope, calculator.basis, calculator.sections.map(s => [s.title, s.fields.map(f => [f.label, f.options])]), run('LRFD', { 'plate.config': '4S', 'plate.design': 'THIN', 'bolt.tight': 'SNUG', 'column.end': 10, 'beam.d': 700 })])
  assert.ok(!own.includes('—'))
})
