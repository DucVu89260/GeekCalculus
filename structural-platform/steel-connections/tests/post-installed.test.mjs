import assert from 'node:assert/strict'
import test from 'node:test'
import { compute, defaults, toInput } from '../modules/base.mjs'
import { evaluate } from '../engine/core.mjs'
import { expansionAnchor } from '../modules/bases.mjs'
import { screwAnchor, undercutAnchor } from '../modules/post-installed.mjs'
import { MODELS, draw } from '../modules/models3d.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const run = (c, change = {}, method = 'LRFD') => { const f = defaults(c); f.method = method; for (const [k, v] of Object.entries(change)) { const p = k.split('.'); const last = p.pop(); p.reduce((o, q) => o[q], f)[last] = v } return compute(c, f) }
const of = (r, id) => r.checks.find(c => c.id === id) ?? r.detail?.find(c => c.id === id)

test('undercut and screw anchors pass at their defaults in both methods', () => {
  for (const c of [undercutAnchor, screwAnchor]) for (const m of ['LRFD', 'ASD']) { const r = run(c, {}, m); assert.equal(r.status, 'COMPUTED', c.id); assert.equal(r.verdict, 'PASS', `${c.id} ${m}`); assert.ok(Math.max(...r.checks.map(k => k.ratio)) > 0.4) }
})

test('undercut: breakout by hand, installation limits of its own type', () => {
  // 2 × 2 anchors, h_ef 125, s 150, edges 200 (> 1.5h_ef = 187.5), f'c 25 cracked, k_c 7, N 28 kN, V 9 kN.
  // A_Nco = 9·125² = 140 625; A_Nc = (187.5 + 150 + 187.5)² = 275 625; N_b = 7·√25·125^1.5 = 48 914 N
  // N_cbg = 275 625/140 625 · 48 914 = 95.87 kN; φ = 0.65 (category 1): 62.3 kN; ratio 28/62.3 = 0.449
  const r = run(undercutAnchor); const b = of(r, 'breakout'); assert.ok(Math.abs(b.capacity - 0.65 * 275625 / 140625 * 7 * 5 * 125 ** 1.5) < 1); assert.ok(Math.abs(b.ratio - 0.449) < 0.002)
  // The smallest edge distance is 6d_a = 96 mm, not the 8d_a of a torque-controlled expansion anchor.
  assert.equal(of(run(undercutAnchor, { cy1: 100 }), 'edge').status, 'PASS'); assert.equal(of(run(undercutAnchor, { cy1: 90 }), 'edge').status, 'FAIL')
  const same = { 'rod.product': '', 'rod.kuncr': 0, 'rod.cac': 0, 'rod.kc': 7, 'rod.Ase': 157, 'rod.hef': 125, 'rod.noPullout': true, cy1: 100 }; assert.equal(of(run(expansionAnchor, same), 'edge').status, 'FAIL')
  // Uncracked near an edge: ψ_cp,N uses c_ac = 2.5h_ef, so the undercut anchor keeps more than the expansion anchor with 4h_ef.
  const near = { 'conc.cracked': false, cy1: 120 }; assert.ok(of(run(undercutAnchor, near), 'breakout').capacity > of(run(expansionAnchor, { ...same, ...near }), 'breakout').capacity)
  assert.deepEqual(run(undercutAnchor, { 'rod.Ase': 0 }).missing, ['rod.Ase'])
})

test('screw: steel from the product, pullout, embedment and spacing limits', () => {
  // N_sa 60 kN, not ductile: φ 0.65: 39 kN; N 14 kN on 4 screws: 3.5 kN each.
  const r = run(screwAnchor); const s = of(r, 'aciSteel'); assert.ok(Math.abs(s.capacity - 39000) < 1); assert.ok(Math.abs(s.ratio - 3.5 / 39) < 0.001)
  // Pullout in cracked concrete: 12·(25/17.2)^0.5 = 14.47 kN, φ 0.65: 9.40 kN.
  assert.ok(Math.abs(of(r, 'pullout').capacity - 650 * 12 * Math.sqrt(25 / 17.2)) < 1)
  // V_sa 30 kN, not ductile: φ 0.60: 18 kN; 8 kN on 4 screws.
  assert.ok(Math.abs(of(r, 'aciShear').capacity - 18000) < 1)
  // h_ef between max(5d_a; 38) = 60 and 10d_a = 120; spacing at least max(0.6h_ef; 6d_a) = 72.
  assert.equal(of(r, 'screwMin').status, 'PASS'); assert.equal(of(run(screwAnchor, { 'rod.hef': 55 }), 'screwMin').status, 'FAIL'); assert.equal(of(run(screwAnchor, { 'rod.hef': 125, 'conc.h': 400 }), 'screwMax').status, 'FAIL')
  assert.equal(of(run(screwAnchor, { sx: 70 }), 'spacing').status, 'FAIL'); assert.equal(of(run(screwAnchor, { sx: 75 }), 'spacing').status, 'PASS')
  assert.equal(of(run(screwAnchor, { 'rod.hef': 130, 'conc.h': 400, sx: 75 }), 'spacing').status, 'FAIL') // 0.6 × 130 = 78
  assert.equal(run(screwAnchor, { 'rod.Nsa': 0 }).status !== 'COMPUTED', true)
  assert.equal(of(run(expansionAnchor), 'screwMin'), undefined)
})

const near = (value, expected, what, tolerance = 1e-3) => assert.ok(Math.abs(value / expected - 1) <= tolerance, `${what}: ${value} against ${expected}`)
const loaded = (c, change, load, method) => run(c, { ...change, cases: [{ name: '1', N: 0, V: 0, M: 0, ...load }] }, method)
const stepOf = (check, label) => check.steps.find(s => s.label === label)
const VIET = /[ăđơưâêôạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i

// Capacities in N at strength level (the same in ASD), demands in N for LRFD; in ASD the demands are multiplied by 1.5.
const HAND = {
  // Undercut: 2 × 2, d_a 16, A_se 157, f_uta 800, ductile, h_ef 125, s 150, edges 200, h_a 300, f'c 25 cracked, N 28 kN, V 9 kN.
  undercut_anchor: {
    aciSteel: [0.75 * 157 * 800, 7000], // 94 200; 28/4
    breakout: [62316, 28000], // 0.65 · 1.96 · 7 · 5 · 125^1.5 = 0.65 · 95 871
    aciShear: [0.65 * 0.6 * 157 * 800, 4500], // 48 984; 9/2, one row (17.7.1.1)
    // c_a1 = 200, b = 200 + 150 + 200 = 550, depth 300: A_Vc/A_Vco = 165 000/180 000; l_e = 125: V_b = 0.6 · (125/16)^0.2 · 4 · 5 · 200^1.5 = 51 202;
    // ψ_ed = 0.7 + 0.3 · 200/300 = 0.9; V_cbg = 42 242; φ 0.70.
    shearBreakout: [29569, 9000], // s = 150 < 200: front row carries V (Case 3)
    shearBreakoutBack: [29569, 9000], // c_a1 = 350, all edges and h_a below 525: c'_a1 = max(200/1.5; 300/1.5; 150/3) = 200, all V
    shearBreakoutSide: [65709, 9000], // 2 · 165/180 · 1.0 · 51 202 · 0.70, V on the outer line as in Case 3
    shearBreakoutSideBack: [65709, 9000], // c_a1 = 350, c'_a1 = 200 again
    pryout: [134220, 9000], // 0.70 · 2 · 95 871
    interaction: [0.6281, 0.9421], // (28/62.316 + 9/29.569)/1.2; (42/62.316 + 13.5/29.569)/1.2
  },
  // Screw: 2 × 2, d_a 12, N_sa 60, V_sa 30, not ductile, h_ef 80, s 120, edges 200, h_a 300, f'c 25 cracked, N 14 kN, V 8 kN.
  screw_anchor: {
    aciSteel: [39000, 3500], // 0.65 · 60 000
    breakout: [36627, 14000], // A = (120 + 120 + 120)²/(9 · 80²) = 2.25; N_b = 35 · 80^1.5 = 25 044; 0.65 · 56 349
    pullout: [9404, 3500], // 0.65 · 12 000 · √(25/17.2)
    aciShear: [18000, 4000], // 0.60 · 30 000; 8/2
    // b = 200 + 120 + 200 = 520: 156 000/180 000; V_b = 0.6 · (80/12)^0.2 · √12 · 5 · 200^1.5 = 42 958; ψ_ed 0.9: 33 507; φ 0.70.
    shearBreakout: [23455, 8000], shearBreakoutBack: [23455, 8000], // c'_a1 = 200 again
    shearBreakoutSide: [52122, 8000], shearBreakoutSideBack: [52122, 8000], // 2 · 156/180 · 42 958 · 0.70
    pryout: [78888, 8000], // 0.70 · 2 · 56 349 (h_ef ≥ 65)
    interaction: [0.6028, 0.9041], // (14/36.627 + 8/23.455)/1.2; 1.5 times
  },
}
test('every limit state of both default cases by hand, LRFD and ASD', () => {
  for (const c of [undercutAnchor, screwAnchor]) for (const m of ['LRFD', 'ASD']) {
    const r = run(c, {}, m); const k = m === 'ASD' ? 1.5 : 1; const { interaction, ...states } = HAND[c.id]
    assert.deepEqual(r.checks.map(q => q.id).sort(), [...Object.keys(states), 'anchorInteraction'].sort())
    for (const [id, [capacity, demand]] of Object.entries(states)) { const q = of(r, id); near(q.capacity, capacity, `${c.id} ${m} ${id}`); near(q.demand, k * demand, `${c.id} ${m} ${id} demand`); near(q.ratio, k * demand / capacity, `${c.id} ${m} ${id} ratio`) }
    near(of(r, 'anchorInteraction').ratio, interaction[m === 'ASD' ? 1 : 0], `${c.id} ${m} interaction`)
    for (const q of r.checks) for (const s of q.steps) { const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1, Math.abs(s.value)), `${q.id} ${JSON.stringify(s.label)}`) }
  }
})

test('a negative V breaks out towards c_x2 and the sign of M keeps its row', () => {
  // c_x2 = 100, V = −9 kN: b = 150 + 150 + 150 = 450, A_Vc = 450 · 150 = 67 500, A_Vco = 45 000, V_b = 3.6205 · 5 · 100^1.5 = 18 102, ψ_ed = 1:
  // V_cbg = 27 154 N, φ 0.70: 19 008 N (not the 29 569 N of the far edge).
  for (const [m, k] of [['LRFD', 1], ['ASD', 1.5]]) {
    const neg = loaded(undercutAnchor, { cx2: 100 }, { N: 28, V: -9 }, m); const mirror = loaded(undercutAnchor, { cx1: 100 }, { N: 28, V: 9 }, m)
    near(of(neg, 'shearBreakout').capacity, 19008, m); near(of(neg, 'shearBreakout').ratio, k * 4500 / 19008, m)
    for (const q of neg.checks) near(q.ratio, of(mirror, q.id).ratio, `${m} ${q.id} mirrored`)
    near(of(loaded(undercutAnchor, { cx2: 100 }, { N: 28, V: 9 }, m), 'shearBreakout').capacity, 29569, 'positive V does not see c_x2')
    assert.deepEqual(stepOf(of(neg, 'shearBreakout'), 'V').formula, ['V âm: hướng về mép c_{x2}', 'negative V: acts towards edge c_{x2}'])
    assert.ok(neg.notes.some(n => n[1].includes('a positive V acts towards edge c_{x1}, a negative V towards edge c_{x2}')))
  }
  // M = −3 kN·m pulls the row at c_x2 = 100 with 10 kN per anchor, whatever the sign of V:
  // A_Nc = (100 + 187.5) · 525 (the other row is 150 behind, c = 200 + 150), ψ_ed = 0.7 + 0.3 · 100/187.5 = 0.86: 0.65 · 150 938/140 625 · 0.86 · 48 914 = 29 348 N.
  for (const V of [2, -2]) { const b = of(loaded(undercutAnchor, { cx2: 100 }, { M: -3, V }), 'breakout'); near(b.capacity, 29348, `M < 0, V ${V}`); near(b.demand, 20000, 'pulled row') }
  near(of(loaded(undercutAnchor, { cx2: 100 }, { M: 3 }), 'breakout').capacity, 0.65 * (187.5 + 187.5) * 525 / 140625 * 48914, 'M > 0 pulls the row at c_x1')
})

test('k_c is bounded in the SI form', () => {
  for (const c of [undercutAnchor, screwAnchor]) for (const m of ['LRFD', 'ASD']) {
    assert.equal(of(run(c, { 'rod.kc': 10 }, m), 'kcMax').status, 'PASS')
    const high = run(c, { 'rod.kc': 24 }, m); assert.equal(of(high, 'kcMax').status, 'FAIL'); assert.equal(high.verdict, 'FAIL'); assert.ok(high.notes.some(n => n[1].includes('overstated about 2.4 times')))
    const wide = { 'conc.cracked': false, 'rod.kc': 30 }; assert.equal(run(c, { ...wide, 'rod.kuncr': 12.6 }, m).verdict, 'PASS') // k_c of cracked concrete is hidden and not judged
    const un = run(c, { ...wide, 'rod.kuncr': 24 }, m); assert.equal(un.verdict, 'REVIEW'); assert.equal(of(un, 'kcUncracked').status, 'REVIEW')
  }
})

test('uncracked concrete near an edge: splitting factor with c_ac = 2.5h_ef and 4h_ef', () => {
  // Undercut, c_y1 = 120: A_Nc = 525 · 457.5 = 240 188, ψ_ed = 0.7 + 0.3 · 120/187.5 = 0.892, ψ_c = 1.4, c_ac = 312.5: ψ_cp = 187.5/312.5 = 0.6.
  const u = of(run(undercutAnchor, { 'conc.cracked': false, cy1: 120 }), 'breakout'); near(stepOf(u, 'ψ_{cp,N}').value, 0.6, 'undercut ψ_cp'); near(u.capacity, 0.65 * 240187.5 / 140625 * 0.892 * 1.4 * 0.6 * 48914, 'undercut')
  // Screw, c_y1 = 100: A_Nc = 360 · 340 = 122 400, ψ_ed = 0.7 + 0.3 · 100/120 = 0.95, c_ac = 320: ψ_cp = 120/320 = 0.375.
  const s = of(run(screwAnchor, { 'conc.cracked': false, cy1: 100 }), 'breakout'); near(stepOf(s, 'ψ_{cp,N}').value, 0.375, 'screw ψ_cp'); near(s.capacity, 0.65 * 122400 / 57600 * 0.95 * 1.4 * 0.375 * 25044, 'screw')
  // One anchor far from edges, h_ef 125: A_Nc = 375², so φN_cb = 0.65 · 48 914; category 3 has φ 0.45.
  near(of(run(undercutAnchor, { nx: 1, ny: 1 }), 'breakout').capacity, 0.65 * 48914, 'single anchor'); near(of(run(undercutAnchor, { nx: 1, ny: 1, 'rod.category': '3' }), 'breakout').capacity, 0.45 * 48914, 'category 3')
  const moment = loaded(undercutAnchor, { nx: 1 }, { N: 5, M: 1 }); assert.equal(moment.verdict, 'REVIEW'); assert.equal(of(moment, 'moment').status, 'REVIEW')
})

test('the demand of one anchor is derived in the printed steps', () => {
  // N 28 kN, M 3 kN·m: r_t = 28/4 + 3000 · 75/(4 · 75²) = 17 kN; ASD: r_t,u = 1.5 · 17 = 25.5 kN.
  for (const id of ['aciSteel', 'pullout']) {
    const asd = of(loaded(undercutAnchor, { 'rod.Npcr': 60 }, { N: 28, M: 3 }, 'ASD'), id); near(asd.demand, 25500, id); near(stepOf(asd, 'r_{t}').value, 17000, id); near(stepOf(asd, 'r_{t,u}').value, asd.demand, id)
    assert.equal(stepOf(of(loaded(undercutAnchor, { 'rod.Npcr': 60 }, { N: 28, M: 3 }), id), 'r_{t,u}'), undefined)
  }
  // Upper limit of the product on the pullout rise: 40 · min(√(25/17.2) = 1.206; 1.1) = 44 kN, φ 0.65: 28.6 kN.
  const p = of(run(undercutAnchor, { 'rod.Npcr': 40, 'rod.pmax': 1.1 }), 'pullout'); near(p.capacity, 28600, 'pullout limit'); assert.ok(!VIET.test(stepOf(p, 'N_{pn}').formula)); near(stepOf(p, 'k_{max}').value, 1.1, 'printed limit')
})

test('geometry that cannot be built, impossible steel area and ASD factor below 1', () => {
  for (const c of [undercutAnchor, screwAnchor]) {
    const missing = (change, method) => run(c, change, method).missing
    assert.deepEqual(missing({ 'rod.hef': 300 }), ['rod.hef']); assert.deepEqual(missing({ 'rod.hef': 400 }), ['rod.hef'])
    assert.deepEqual(missing({ sx: 5 }), ['sx']); assert.deepEqual(missing({ sy: 12 }), ['sy']); assert.equal(run(c, { nx: 1, ny: 1, sx: '', sy: '' }).status, 'COMPUTED')
    assert.deepEqual(missing({ 'rod.Ase': 500 }), ['rod.Ase']) // gross area 201 mm² at d_a = 16, 113 mm² at 12
    assert.deepEqual(missing({ factor: 0.5 }, 'ASD'), ['factor']); assert.equal(run(c, { factor: 0.5 }).status, 'COMPUTED'); assert.equal(run(c, { factor: 1 }, 'ASD').status, 'COMPUTED')
  }
  assert.deepEqual(run(undercutAnchor, { 'rod.Ase': 202 }).missing, ['rod.Ase']); assert.equal(run(undercutAnchor, { 'rod.Ase': 201 }).status, 'COMPUTED')
})

test('figure, 3D model and report', () => {
  const change = { cx1: 210, cx2: 260, cy1: 140, cy2: 230, sx: 180, sy: 120, nx: 3 }; const bad = /NaN|Infinity|undefined|null/
  for (const c of [undercutAnchor, screwAnchor]) {
    const f = defaults(c); Object.assign(f, change); const input = toInput(c, f)
    for (const vi of [true, false]) {
      const fig = c.figure(input, compute(c, f), vi); const texts = fig.shapes.filter(s => s[0] === 'text').map(s => s[2]); assert.ok(!bad.test(JSON.stringify(fig.shapes)))
      for (const t of ['cx1 = 210', 'cx2 = 260', '140', '230', '180', '120', 'ha = 300', `hef = ${f.rod.hef}`]) assert.ok(texts.includes(t), `${c.id} ${t}`)
      if (!vi) assert.ok(!VIET.test(texts.join(' ')))
      // The section shows every row at its true distance: plan 6 bolts, section 3 shafts and one block, plan one block.
      assert.equal(fig.shapes.filter(s => s[0] === 'circle').length, 6); const [block, ...shafts] = fig.shapes.filter(s => s[0] === 'rect').slice(1); assert.equal(shafts.length, 3)
      const K = block[1].width / (210 + 260 + 2 * 180); near(block[1].height / K, 300, 'member thickness', 5e-3); near((block[1].x + block[1].width - shafts[0][1].x - shafts[0][1].width / 2) / K, 210, 'edge c_x1', 5e-3)
      // The model is registered elsewhere; where it is, it draws.
      for (const m of MODELS[c.id]?.(input, vi) ?? []) assert.ok(!bad.test(JSON.stringify(draw(m.scene, m.view).shapes)))
    }
    for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) for (const more of [{}, { cx2: 100, V: -9 }, { pullout: true }, { uncracked: true }]) {
      const g = defaults(c); g.method = method; if (more.V) { g.cx2 = 100; g.cases[0].V = -9 } if (more.pullout) { g.rod.Npcr = 40; g.rod.pmax = 1.1 } if (more.uncracked) { g.conc.cracked = false; g.rod.kuncr = 24 }
      const text = JSON.stringify(buildModuleReport({ calculator: c, form: g, locale })).replaceAll('"—"', '""'); assert.ok(text.length > 3000 && !/undefined|NaN|\[object|—/.test(text), `${c.id} ${locale} ${method}`)
      if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưâêôạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
    }
  }
})
