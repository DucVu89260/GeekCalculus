/** RBS and WUF-W against a hand calculation to AISC 358-16 and 341-16, and the net section under M and N, AISC 360-10 H4. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { CALCULATORS } from '../modules/index.mjs'
import { compute, defaults, write } from '../modules/base.mjs'
const near = (a, b, name, tol = 1e-5) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${name}: ${a} against ${b}`)
const run = (id, set = {}, load, method = 'LRFD') => { const f = defaults(CALCULATORS[id]); for (const [k, v] of Object.entries(set)) write(f, k, v); f.method = method; if (load) f.cases = [load]; const r = compute(CALCULATORS[id], f); assert.ok(r.checks.length, `${id} computed`); return r }
const check = (r, id) => r.checks.find(k => k.id === id); const rule = (r, id) => r.detail.find(k => k.id === id)
const value = (k, label) => k.steps.find(s => s.label === label)?.value

test('RBS chain, H610x229x11.9x19.6 into H399x401x22.6x36.6, two sides', () => {
  const r = run('rbs'); const face = check(r, 'face')
  near(value(face, 'M_{pr}'), 932.5738e6, 'Mpr'); near(value(face, 'V_{h}'), 357568.2, 'Vh'); near(face.demand, 1066.6619e6, 'Mf'); near(face.capacity, 1.1 * 345 * 3290000, 'Mpe')
  const panel = check(r, 'panel'); near(panel.demand, 3044354.8, 'Ru'); near(panel.capacity, 3188089.8, 'phi 1.00 Rn'); near(check(r, 'ratio').ratio, 0.581438, 'ratio')
})
test('WUF-W chain, hinge at the column face', () => {
  const r = run('wuf_w'); const panel = check(r, 'panel'); near(panel.demand, 2497414.3, 'Ru'); near(check(r, 'shear').demand, 526459, 'Vh'); near(check(r, 'ratio').ratio, 0.439417, 'ratio')
  const col = check(r, 'continuityColumn'); near(col.demand, 2516565.8, 'Pf'); near(value(col, 'A'), 2 * 130 * 16 + 25 * 22.6 ** 2, 'A cruciform'); near(value(check(r, 'continuity'), 'A_{st}'), 2 * (130 - 25) * 16, 'Ast')
})
test('IMF panel zone: phi 0.90 and no thickness rule of E3', () => {
  const r = run('rbs', { system: 'IMF' }); near(check(r, 'panel').capacity, 0.9 * 3188089.8, 'phi Rn'); assert.equal(rule(r, 'panelT'), undefined); assert.equal(rule(r, 'doublerT'), undefined); assert.equal(check(r, 'ratio'), undefined)
})
test('each doubler plate meets E3-7 and 6 mm', () => {
  const tz = (610 - 39.2 + 399 - 73.2) / 90
  const one = rule(run('rbs'), 'doublerT'); near(one.limit, tz, 'tz'); assert.equal(one.status, 'PASS')
  const two = rule(run('rbs', { 'dp.n': '2' }), 'doublerT'); near(two.value, 8, 't of one plate'); assert.equal(two.status, 'FAIL')
  assert.equal(rule(run('rbs', { 'dp.t': 0 }), 'doublerT'), undefined)
})
test('IMF doubler plates: no shear buckling, G2', () => {
  // Two plates of 4 mm on a column with h = 850 − 2·45 = 760: t needed = 760·√(345/(5·200000))/1.10 = 12.83 mm.
  const r = run('rbs', { system: 'IMF', 'column.d': 850, 'column.k': 45, 'dp.t': 8, 'dp.n': '2' }); near(rule(r, 'doublerSlender').limit, 12.833, 't', 1e-3); assert.equal(rule(r, 'doublerSlender').status, 'FAIL')
  assert.equal(rule(run('rbs'), 'doublerSlender'), undefined)
})
test('plates of a lower grade than the column', () => {
  const r = run('rbs', { 'dp.Fy': 250, 'cp.Fy': 250 }); near(check(r, 'panel').capacity, 0.6 * 399 * (345 * 22.6 + 250 * 16), 'panel'); near(check(r, 'continuity').capacity, 0.9 * 250 * 3360, 'continuity')
  near(check(run('rbs', { 'dp.Fy': 460 }), 'panel').capacity, 3188089.8, 'not above the column')
})
test('A3.1 grades, and continuity plates up to the beam flange tips', () => {
  assert.equal(rule(run('rbs', { 'beam.Fy': 460, 'beam.Fu': 550 }), 'beamFy').status, 'FAIL'); assert.equal(rule(run('rbs', { 'column.Fy': 460, 'column.Fu': 550 }), 'columnFy').status, 'PASS'); assert.equal(rule(run('rbs', { system: 'IMF', 'column.Fy': 460, 'column.Fu': 550 }), 'columnFy').status, 'FAIL')
  const wide = rule(run('rbs', { 'beam.bf': 300, 'column.bf': 250, 'cp.b': 114 }), 'cpb'); near(wide.limit, (300 - 22.6) / 2, 'width'); assert.equal(wide.status, 'FAIL')
})
test('column deeper than W920 and a clip wider than the plate', () => {
  assert.equal(rule(run('wuf_w', { 'column.d': 1000 }), 'colDepth').status, 'FAIL')
  const f = defaults(CALCULATORS.rbs); f.cp.clip = f.cp.b; assert.deepEqual(compute(CALCULATORS.rbs, f).missing, ['cp.clip'])
})

/** Hand values: two lines of holes in each flange, hole deduction = hole + 2 mm. */
const net = (id, web) => { const f = defaults(CALCULATORS[id]); const b = f.beam ?? f.column; const dn = f.bolt.d + 4; const A = 2 * b.bf * b.tf + (b.d - 2 * b.tf) * b.tw; return { b, An: A - 4 * dn * b.tf - web * dn * b.tw } }
test('H4, bolted flange plate: N through the flanges', () => {
  const { b, An } = net('bolted_flange_plate', defaults(CALCULATORS.bolted_flange_plate).web.rows); const r = run('bolted_flange_plate', {}, { M: 250, V: 150, N: 300 }); const k = check(r, 'beamFlangeNet')
  near(value(k, 'A_{n}'), An, 'An'); near(value(k, 'P_{n}'), b.Fu * value(k, 'U') * An, 'Pn'); near(k.ratio, 300e3 / (0.75 * b.Fu * value(k, 'U') * An) + 250e6 / check(r, 'beamFlexure').capacity, 'H4')
  const a = run('bolted_flange_plate', {}, { M: 150, V: 90, N: 200 }, 'ASD'); const q = check(a, 'beamFlangeNet'); near(q.ratio, 200e3 * 2 / (b.Fu * value(q, 'U') * An) + 150e6 / check(a, 'beamFlexure').capacity, 'H4 ASD')
  for (const N of [0, -300]) assert.equal(check(run('bolted_flange_plate', {}, { M: 250, V: 150, N }), 'beamFlangeNet'), undefined)
})
test('H4, beam and column splices: whole section, web holes deducted', () => {
  const web = defaults(CALCULATORS.bolted_beam_splice).web.rows; const { b, An } = net('bolted_beam_splice', web)
  const r = run('bolted_beam_splice', {}, { M: 250, V: 150, N: 300 }); near(check(r, 'beamFlangeNet').ratio, 300e3 / (0.75 * b.Fu * An) + 250e6 / check(r, 'beamFlexure').capacity, 'beam')
  const column = net('bolted_column_splice', defaults(CALCULATORS.bolted_column_splice).web.rows)
  const at = N => check(run('bolted_column_splice', {}, { M: 350, V: 60, N }), 'beamFlangeNet')
  const zero = at(0).ratio; near(at(-300).ratio, zero - 300e3 / (0.75 * column.b.Fu * column.An), 'compression relieves'); near(at(300).ratio, zero + 300e3 / (0.75 * column.b.Fu * column.An), 'tension adds')
  assert.equal(check(run('bolted_column_splice', {}, { M: 150, V: 60, N: -1200 }), 'beamFlangeNet'), undefined)
})

test('short slots across the force: their length is deducted', () => {
  // M22 SSL: 24 x 30, Table J3.3M. Flange: 200·16 − 2·32·16 = 2176; section 11080 − 4·32·16 − 4·26·10 = 7992; plate 200 wide, 2 x 32 out.
  const set = { 'bolt.hole': 'SSL' }; const r = run('bolted_flange_plate', set, { M: 250, V: 150, N: 300 }); const plate = defaults(CALCULATORS.bolted_flange_plate).plate
  near(value(check(r, 'beamFlexure'), 'F_{u}A_{fn}'), 450 * 2176, 'Fu Afn'); near(value(check(r, 'beamFlangeNet'), 'A_{n}'), 7992, 'An')
  const std = run('bolted_flange_plate', {}, { M: 250, V: 150, N: 300 }); near(check(r, 'plateRupture').capacity / check(std, 'plateRupture').capacity, (plate.b - 64) / (plate.b - 52), 'plate rupture')
  near(rule(r, 'edge-ps').limit, 28 + 3, 'side edge, C2'); near(rule(r, 'edge-pe').limit, 28, 'end edge')
  // Block shear of a shear tab: only the tension plane changes, by half of 6 mm.
  const tab = h => check(run('bolted_flange_plate', { 'bolt.hole': h }, { M: 250, V: 150, N: 0 }), 'webBlock').capacity; const web = defaults(CALCULATORS.bolted_flange_plate).web; near(tab('STD') - tab('SSL'), 0.75 * web.Fu * 3 * web.t, 'web block shear')
})
test('continuity plates wider than the column flange: contact width only', () => {
  const r = run('wuf_w', { 'beam.bf': 300, 'column.bf': 250, 'column.tf': 30, 'column.tw': 20, 'column.k': 45, 'cp.b': 140, 'cp.t': 20 }); near(check(r, 'continuity').capacity, 0.9 * 345 * 2 * (115 - 25) * 20, 'contact width')
})
test('without doubler plates their hidden inputs do not enter', () => {
  const f = defaults(CALCULATORS.rbs); f.dp.t = 0; f.dp.Fy = null; near(check(compute(CALCULATORS.rbs, f), 'panel').capacity, 0.6 * 345 * 399 * 22.6, 'column web alone')
})
test('slots and the direction of the force', () => {
  // Single angle, M20 SSL 22 x 26, side edge 90 − 55 = 35: l_c = 22 instead of 24, so the tear-out value falls by 22/24.
  const set = { 'bolt.grade': '10.9' }; const sup = h => check(run('single_angle_shear', { ...set, 'bolt.hole': h }), 'supportBolts').capacity; near(sup('SSL') / sup('STD'), 22 / 24, 'side edge')
  const line = h => check(run('bolted_flange_plate', { 'bolt.hole': h }, { M: 250, V: 150, N: 0 }), 'webBolts').capacity; near(line('SSL'), line('STD'), 'tear-out along the force')
  const tab = (h, type, load) => run('shear_tab', { 'bolt.hole': h, 'bolt.type': type }, load); const N = { V: 0, N: 80 }
  near(check(tab('SSL', 'SLIP', N), 'slip').capacity / check(tab('STD', 'SLIP', N), 'slip').capacity, 0.85, 'J3.8'); assert.equal(rule(tab('SSL', 'BEARING', N), 'slotAngle').status, 'FAIL'); assert.equal(rule(tab('SSL', 'BEARING', { V: 100, N: 0 }), 'slotAngle'), undefined)
})
