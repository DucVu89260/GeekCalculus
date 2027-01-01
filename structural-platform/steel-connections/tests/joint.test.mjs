/** Joint of several beams: values by hand, agreement with the pages of the single connections, and what each force changes. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { compute, defaults, fieldsOf, read, write } from '../modules/base.mjs'
import { CALCULATORS } from '../modules/index.mjs'
import { KINDS } from '../modules/joint.mjs'

const joint = CALCULATORS.beam_column_joint
const form = (change = {}, cases) => { const f = defaults(joint); for (const [k, v] of Object.entries({ 'front.type': 'NONE', ...change })) write(f, k, v); if (cases) f.cases = cases.map((c, n) => ({ name: String(n + 1), ...Object.fromEntries(joint.loads.map(([k]) => [k, 0])), ...c })); return f }
const run = (...a) => { const r = compute(joint, form(...a)); assert.equal(r.status, 'COMPUTED', String(r.missing)); return r }
const of = (r, id) => r.checks.find(k => k.id === id)
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} against ${b}`)
const welded = { 'right.type': 'direct_welded_moment', 'left.type': 'direct_welded_moment' } // a = 500 − 16 = 484 mm

test('each connection gives the checks of its own page, with the column as support', () => {
  const beam = { d: 500, bf: 200, tf: 16, tw: 10 }
  for (const [id, c] of Object.entries(KINDS)) {
    const own = defaults(c); for (const [k, v] of Object.entries(beam)) own.beam[k] = v; const load = c.loads.some(l => l[0] === 'M') ? { M: 220, V: 150, Pc: 900, Vc: 20 } : { V: 150 }
    if (own.support) own.support = { t: 20, Fy: 345, Fu: 450 }; Object.assign(own.cases[0], load)
    const one = compute(c, own); assert.equal(one.status, 'COMPUTED')
    const r = run({ 'right.type': id, 'left.type': 'NONE' }, [{ MR: load.M ?? 0, VR: 150, Pc: 900, Vc: load.Vc ?? 0 }])
    for (const k of one.checks) {
      const other = of(r, `right.${k.id}`) ?? of(r, k.id) ?? of(r, { colYieldC: 'right.colYield', colFlange: 'right.colFlange' }[k.id]); assert.ok(other, `${id} ${k.id}`)
      near(other.demand, k.demand); near(other.capacity, k.capacity)
    }
  }
})
test('panel zone: gravity moments cancel, sway moments add, the column shear relieves', () => {
  const V = c => of(run(welded, [c]), 'panelZone').demand
  near(V({ MR: 200, ML: 150 }), (200e6 - 150e6) / 484); near(V({ MR: 200, ML: -150 }), 350e6 / 484); near(V({ MR: 200, ML: -150, Vc: 100 }), 350e6 / 484 - 1e5); near(V({ MR: -200, ML: 150, Vc: 100 }), 350e6 / 484 - 1e5)
  near(V({ MR: 200, ML: 200, Vc: 80 }), 8e4) // balanced beams leave the column shear itself
  near(V({ MR: 200, NR: 60 }), 200e6 / 484 + 3e4); near(V({ MR: 200, NR: -400 }), 200e6 / 484 + 2e5); near(V({ MR: -200, NR: -400 }), 200e6 / 484 + 2e5) // the same joint upside down
  const r = run(welded, [{ MR: 200, ML: -150, Pc: 900 }]); near(of(r, 'panelZone').capacity, 0.9 * 0.6 * 345 * 400 * 12)
})
test('beams of different depth: each region of the column web is checked', () => {
  // Left beam d = 300: arm 284. Region 1 down to the left bottom flange, region 2 from there to the right bottom flange.
  const change = { ...welded, 'left.beam.d': 300, 'left.direct_welded_moment.web.L': 200, 'left.direct_welded_moment.web.rows': 2 }
  const r = run(change, [{ MR: 200, ML: 200 }]); near(of(r, 'panelZone').demand, 200e6 / 284 - 200e6 / 484); near(of(r, 'panelZone1').demand, 200e6 / 484)
  const turned = run(change, [{ MR: 200, ML: 220, Vc: 60 }]); near(of(turned, 'panelZone').demand, 220e6 / 284 - 200e6 / 484 - 6e4); near(of(turned, 'panelZone1').demand, 200e6 / 484 + 6e4) // V_c opposes the net moment of 20 kN·m
  const sway = run(change, [{ MR: 200, ML: -100 }]); near(of(sway, 'panelZone').demand, 200e6 / 484 + 100e6 / 284); near(of(sway, 'panelZone1').demand, 200e6 / 484)
  // Same depth, left beam 200 mm lower: three regions.
  const low = run({ ...welded, 'left.drop': 200 }, [{ MR: 200, ML: 150 }]); near(of(low, 'panelZone').demand, 200e6 / 484); near(of(low, 'panelZone1').demand, 50e6 / 484); near(of(low, 'panelZone2').demand, 150e6 / 484)
  assert.equal(of(run({ ...welded, 'left.drop': 40 }, [{ MR: 200, ML: 150 }]), 'panelZone1'), undefined)
})
test('web compression buckling needs a pair of compression flanges and uses the smaller force', () => {
  const r = run(welded, [{ MR: 200, ML: 150 }]); near(of(r, 'right.colBuckle').demand, 150e6 / 484); near(of(r, 'right.colBuckle').capacity, 0.9 * 24 * 12 ** 3 * Math.sqrt(2e5 * 345) / 340)
  assert.equal(of(run(welded, [{ MR: 200, ML: -150 }]), 'right.colBuckle'), undefined)
  assert.equal(of(run({ ...welded, 'left.drop': 201 }, [{ MR: 200, ML: 150 }]), 'right.colBuckle'), undefined); near(of(run({ ...welded, 'left.drop': 120 }, [{ MR: 200, ML: 150 }]), 'right.colBuckle').demand, 150e6 / 484)
  // Near the column end the strength is half, from whichever side the joint is seen.
  const at = (a, b) => of(run({ ...welded, 'column.end': 190, 'right.drop': a, 'left.drop': b }, [{ MR: -80, ML: -80 }]), 'right.colBuckle').capacity; near(at(0, 20), at(20, 0))
})
test('continuity plates: force beyond the column strength, shared plates of beams slightly out of level', () => {
  // tcf = 12: flange bending 0.9·6.25·345·12² = 279.5 kN; P = 413.2 kN, so 133.8 kN to the plates.
  const thin = { ...welded, 'column.tf': 12, 'column.k': 24, 'column.stiff': true }
  const r = run(thin, [{ MR: 200, ML: -100 }]); const P = 200e6 / 484; const R = 0.9 * 6.25 * 345 * 144; const k = of(r, 'right.stiff-tension'); near(k.demand, P - R); near(k.capacity, 0.9 * 345 * 2 * (120 - 25) * 14)
  near(of(r, 'stiffShear').demand, P - R); near(of(r, 'stiffShear').capacity, 0.6 * 345 * 2 * (400 - 24 - 50) * 14)
  const off = run({ ...thin, 'left.drop': 40 }, [{ MR: 200, ML: -100 }]); near(of(off, 'right.stiff-tension').capacity, k.capacity * (1 - 0.35 * 40 / 50.8))
})
test('connections on both faces of the column web share its thickness', () => {
  const change = { 'right.type': 'NONE', 'left.type': 'NONE', 'front.type': 'shear_end_plate', 'back.type': 'shear_end_plate', 'column.tw': 6 }
  const one = run({ ...change, 'back.type': 'NONE' }, [{ VF: 100 }]); const two = run(change, [{ VF: 100, VB: 300 }]); const all = run({ ...change, 'back.type': 'NONE', 'column.tw': 1.5 }, [{ VF: 100 }])
  assert.ok(of(two, 'front.bolts').ratio > of(one, 'front.bolts').ratio); near(of(two, 'front.bolts').capacity, of(all, 'front.bolts').capacity)
  // The smallest fillet still follows the real thickness: 6 mm web, 3 mm fillet.
  const tab = run({ ...change, 'front.type': 'shear_tab', 'back.type': 'shear_tab', 'column.tw': 12 }, [{ VF: 100, VB: 300 }]); near(tab.detail.find(d => d.id === 'front.weld-min' || (d.id.startsWith('front.weld') && d.kind === 'min' && d.clause !== 'AISC Manual Part 10')).limit, 5)
})
test('a force that a connection cannot pass asks for a separate check', () => {
  const r = run({ 'right.type': 'double_angle_shear', 'left.type': 'shear_tab' }, [{ VR: 100, NR: 20, VL: 100, ML: 10 }]); assert.equal(r.verdict, 'REVIEW'); assert.equal(of(r, 'right.axial').status, 'REVIEW'); assert.equal(of(r, 'left.moment').status, 'REVIEW')
})
test('invalid input names the field of its own side', () => {
  const miss = change => compute(joint, form(change)).missing
  assert.deepEqual(miss({ 'right.type': 'NONE', 'left.type': 'NONE' }), ['right.type']); assert.deepEqual(miss({ 'left.type': 'shear_tab', 'left.shear_tab.plate.L': 200 }), ['left.shear_tab.plate.L']); assert.deepEqual(miss({ 'right.beam.d': null }), ['right.beam.d']); assert.deepEqual(miss({ 'column.k': 10 }), ['column.k'])
})
test('only the fields of the chosen connections show', () => {
  const shown = f => fieldsOf(joint).filter(k => !k.show || k.show(f)).map(k => k.key); const keys = shown(form({ 'right.type': 'shear_tab', 'left.type': 'NONE' }))
  assert.ok(keys.includes('right.shear_tab.plate.a') && !keys.some(k => k.startsWith('left.') && k !== 'left.type') && !keys.some(k => k.startsWith('right.bolted')) && !keys.includes('right.shear_tab.gauge')); assert.equal(new Set(fieldsOf(joint).map(f => f.key)).size, fieldsOf(joint).length); assert.ok(read(defaults(joint), 'back.shear_tab.plate.L') > 0)
})
test('the flange with the largest ratio governs, not the one with the largest force', () => {
  // Left beam 455 deep: bottoms 45 mm apart, plates there keep 1 − 0.35·45/50.8 of their strength.
  const change = { ...welded, 'column.tf': 12, 'column.k': 24, 'column.stiff': true, 'column.bs': 117, 'column.ts': 10, 'left.beam.d': 455 }; const r = of(run(change, [{ MR: 2, NR: 1500, NL: 1500 }]), 'right.stiff-tension')
  near(r.demand, 750e3 - 2e6 / 484 - 0.9 * 6.25 * 345 * 144); near(r.capacity, 0.9 * 345 * 2 * 92 * 10 * (1 - 0.35 * 45 / 50.8)); assert.equal(r.status, 'FAIL')
  const end = { ...welded, 'left.type': 'NONE', 'column.d': 600, 'column.tw': 20, 'column.end': 30, 'column.stiff': true, 'column.bs': 80, 'column.ts': 8 }; const s = m => of(run(end, [{ MR: m, NR: -5400 }]), 'right.stiffColumn'); assert.equal(s(2).status, 'FAIL'); assert.ok(Math.abs(s(2).ratio - s(-2).ratio) < 0.01)
})
test('axial force of a single plate enters the shear of the column web', () => {
  const change = { 'right.type': 'shear_tab', 'left.type': 'direct_welded_moment' }; const r = run(change, [{ ML: 200, VR: 50, NR: -200 }]); near(Math.max(...r.checks.filter(k => k.id.startsWith('panelZone')).map(k => k.demand)), 200e6 / 484 + 2e5)
})
test('forces of a beam that was removed do not count as entered', () => { assert.deepEqual(compute(joint, form({ 'left.type': 'NONE' }, [{ ML: 100, VL: 50 }])).missing, ['cases']) })
test('second review: pairs near the column end, axial couples, plates between unequal forces, two single plates', () => {
  const small = { 'direct_welded_moment.web.L': 150, 'direct_welded_moment.web.rows': 2 }; const side = (k, d) => ({ [`${k}.beam.d`]: d, ...Object.fromEntries(Object.entries(small).map(([q, v]) => [`${k}.${q}`, v])) })
  const col = { ...welded, 'column.d': 500, 'column.tf': 25, 'column.k': 35, 'column.tw': 8, 'column.end': 60, 'column.A': 20000 }
  const a = of(run({ ...col, ...side('right', 216), ...side('left', 456) }, [{ MR: 40, ML: 4.4, NL: -320 }]), 'right.colBuckle'); const b = of(run({ ...col, ...side('right', 456), ...side('left', 216) }, [{ ML: 40, MR: 4.4, NR: -320 }]), 'right.colBuckle')
  near(a.demand, 150e3); near(a.ratio, b.ratio); assert.equal(a.status, 'FAIL')
  // Axial forces 600 mm apart turn the net moment of the joint to the other side: V_c adds in the region between the left flanges.
  const r = run({ ...welded, 'column.tw': 10, 'right.beam.d': 900, 'right.drop': 300, 'left.beam.d': 300, 'left.direct_welded_moment.web.L': 200, 'left.direct_welded_moment.web.rows': 2 }, [{ MR: 250, ML: 294, NR: -582, NL: -582, Vc: 87.2 }]); near(of(r, 'panelZone').demand, 294e6 / 284 - 291e3 + 87200)
  const plates = run({ ...welded, 'column.tf': 12, 'column.k': 24, 'column.tw': 20, 'column.stiff': true }, [{ MR: 250, ML: 250, NL: -600 }]); near(of(plates, 'stiffShear').demand, 250e6 / 484 - 0.9 * 6.25 * 345 * 144)
  const tabs = run({ 'right.type': 'shear_tab', 'left.type': 'shear_tab', 'right.drop': 350 }, [{ VR: 20, VL: 20, NR: 260, NL: 260 }]); near(of(tabs, 'panelZone').demand, 260e3)
})
