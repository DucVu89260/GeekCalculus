/** Adhesive anchors against hand calculations to ACI 318-19 Chapter 17 (SI form). Forces in N, lengths in mm, stresses in MPa. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { BOLT, PLATE, compute, defaults, toInput, write } from '../modules/base.mjs'
import { evaluate } from '../engine/core.mjs'
import { ADHESIVE_PRODUCTS, BOND_TABLE, NO_PRODUCT, adhesiveAnchor, adhesiveValues, bondTension, model3d } from '../modules/adhesive.mjs'
import { draw } from '../modules/models3d.mjs'
import { buildModuleReport } from '../../frontend/vue/src/connections/module-report.js'

const near = (value, expected, what, tolerance = 1e-3) => assert.ok(Math.abs(value / expected - 1) <= tolerance, `${what}: ${value} against ${expected}`)
function form(change = {}, load = { N: 22, V: 7 }, method = 'LRFD') {
  const f = defaults(adhesiveAnchor); f.method = method; f.cases = [load]
  // A product chosen in the form fills its fields first, as the page does; the other changes are edits made afterwards.
  for (const [k, v] of Object.entries({ ...(adhesiveValues(change['rod.product']) ?? {}), ...change })) write(f, k, v); return f
}
const run = (change, load, method) => compute(adhesiveAnchor, form(change, load, method))
function solve(change, load, method) {
  const r = run(change, load, method); assert.equal(r.status, 'COMPUTED', JSON.stringify(r.missing))
  return { r, at: id => { const c = r.checks.find(k => k.id === id); assert.ok(c, id); return c }, has: id => r.checks.some(k => k.id === id), rule: id => r.detail.find(d => d.id === id), note: text => r.notes.some(n => n[1].includes(text)) }
}
const value = (check, label) => { const s = check.steps.find(k => k.label === label); assert.ok(s, label); return s.value }

// Default case: 2 × 2 M16 class 8.8 rods in HIT-RE 500 V3 (ESR-3814, 01/2025, Table 19: τ_k,cr = 10.5, τ_k,uncr = 15.2 MPa at 17.2 MPa,
// exponents 0.15 and 0.25, k_c,cr = 7.1, category 1), h_ef = 125, s = 150 both ways, all edges 200, h_a = 300,
// f'c = 25 MPa, cracked, N = 22 kN, V = 7 kN, half of the tension sustained.
const T_CR = 10.5 * (25 / 17.2) ** 0.15 // 11.106 MPa
const T_UN = 15.2 * (25 / 17.2) ** 0.25 // 16.690 MPa
const C_NA = 10 * 16 * Math.sqrt(T_UN / 7.6) // 237.1 mm
const N_BA = T_CR * Math.PI * 16 * 125 // 69 780 N
// A_Na = (200 + 150 + 200)² = 302 500 (edges 200 < c_Na, spacing 150 < 2c_Na); A_Nao = (2 · 237.1)² = 224 871
// ψ_ed,Na = 0.7 + 0.3 · 200 / 237.1 = 0.953; N_ag = 302500 / 224871 · 0.953 · 69780 = 89 464 N
const N_AG = 550 ** 2 / (2 * C_NA) ** 2 * (0.7 + 0.3 * 200 / C_NA) * N_BA
// Breakout: 1.5h_ef = 187.5 < 200, A_Nc = (187.5 + 150 + 187.5)² = 275 625, A_Nco = 9 · 125² = 140 625,
// N_b = 7.1 · √25 · 125^1.5 = 49 613, N_cbg = 1.96 · 49613 = 97 241 N
const N_CBG = 525 ** 2 / (9 * 125 ** 2) * 7.1 * 5 * 125 ** 1.5
// Shear breakout at c_a1 = 200: l_e = min(125; 8 · 16) = 125, V_b = min(0.6 · (125/16)^0.2 · √16; 3.7) · √25 · 200^1.5 = 51 202 N,
// A_Vc = 550 · min(300; 300) = 165 000, A_Vco = 4.5 · 200² = 180 000, ψ_ed,V = 0.7 + 0.3 · 200 / 300 = 0.9, ψ_h,V = 1.
const V_B = Math.min(0.6 * (125 / 16) ** 0.2 * 4, 3.7) * 5 * 200 ** 1.5
const V_CBG = 165000 / 180000 * 0.9 * V_B // 42 242 N

test('default case, LRFD: every limit state against the hand calculation', () => {
  const { r, at, has, rule } = solve()
  assert.equal(r.verdict, 'PASS'); assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
  near(T_CR, 11.106, 'τ_cr'); near(T_UN, 16.69, 'τ_uncr'); near(C_NA, 237.1, 'c_Na'); near(N_BA, 69780, 'N_ba'); near(N_AG, 89464, 'N_ag'); near(N_CBG, 97241, 'N_cbg'); near(V_CBG, 42242, 'V_cbg')
  // Steel: A_se = 157 mm², f_uta = min(800; 1.9 · 640; 860) = 800; not ductile: φ = 0.65 in tension, 0.60 in shear.
  near(at('aciSteel').capacity, 0.65 * 157 * 800, 'steel tension'); near(at('aciSteel').demand, 22000 / 4, 'r_t')
  near(at('aciShear').capacity, 0.6 * 0.6 * 157 * 800, 'steel shear'); near(at('aciShear').demand, 7000 / 2, 'V on one row (17.7.1.1)')
  near(at('breakout').capacity, 0.65 * N_CBG, 'breakout'); near(at('breakout').ratio, 22000 / (0.65 * N_CBG), 'breakout ratio')
  near(at('bond').capacity, 0.65 * N_AG, 'bond'); near(at('bond').ratio, 0.3783, 'bond ratio')
  near(value(at('bond'), 'c_{Na}'), C_NA, 'printed c_Na'); near(value(at('bond'), 'N_{ba}'), N_BA, 'printed N_ba'); near(value(at('bond'), 'ψ_{ed,Na}'), 0.7 + 0.3 * 200 / C_NA, 'ψ_ed,Na'); assert.equal(value(at('bond'), 'ψ_{cp,Na}'), 1)
  // Sustained tension, 17.5.2.2: 0.55 · 0.65 · 69780 = 24 946 N against 0.5 · 5500 = 2750 N.
  near(at('sustained').capacity, 0.55 * 0.65 * N_BA, 'sustained'); near(at('sustained').demand, 2750, 'N_ua,s'); assert.equal(at('sustained').clause, 'ACI 318-19 17.5.2.2')
  // Shear: s = 150 < c_a1,1 = 200, so the front row carries the whole V (Fig. R17.7.2.1b, Case 3); far row V (c'_a1 = max(200/1.5; 300/1.5; 150/3) = 200 by 17.7.2.1.2), side edge 2 · V_cbg with ψ_ed,V = 1.
  near(at('shearBreakout').capacity, 0.7 * V_CBG, 'front row'); near(at('shearBreakout').demand, 7000, 'front demand')
  near(at('shearBreakoutBack').capacity, 0.7 * V_CBG, 'far row'); near(at('shearBreakoutBack').demand, 7000, 'far demand')
  near(at('shearBreakoutSide').capacity, 0.7 * 2 * 165000 / 180000 * V_B, 'side edge')
  // Pryout: k_cp = 2 (h_ef ≥ 65), N_cpg = min(N_ag; N_cbg) = min(89 464; 97 241) = N_ag: 0.7 · 2 · 89464 = 125 250 N.
  near(at('pryout').capacity, 0.7 * 2 * Math.min(N_AG, N_CBG), 'pryout'); near(value(at('pryout'), 'N_{cpg}'), N_AG, 'N_cpg is the bond strength')
  // Interaction: (0.3783 + 7000 / (0.7 · 42242)) / 1.2 = (0.3783 + 0.2367) / 1.2 = 0.5125.
  near(at('anchorInteraction').ratio, (22000 / (0.65 * N_AG) + 7000 / (0.7 * V_CBG)) / 1.2, 'interaction'); near(at('anchorInteraction').ratio, 0.5125, 'interaction value', 2e-3)
  assert.equal(r.governing.id, 'anchorInteraction'); assert.ok(!has('tableCondition'))
  // Limits: 4d_a = 64 ≤ 125 ≤ 20d_a = 320; product 80 to 320; c_min = s_min = 5d = 80; h_a ≥ 125 + max(30; 2 · 18) = 161.
  for (const [id, bound] of [['hefMin', 64], ['hefMax', 320], ['hefProductMin', 80], ['hefProductMax', 320], ['edge', 80], ['spacing', 80], ['thick', 161], ['fcMin', 17]]) { assert.equal(rule(id).limit, bound, id); assert.equal(rule(id).status, 'PASS', id) }
})

test('default case, ASD: forces raised by 1.5 against the same φR_n', () => {
  const { r, at, note } = solve({}, undefined, 'ASD')
  assert.equal(r.verdict, 'PASS'); assert.ok(r.governing.ratio > 0.4 && r.governing.ratio < 0.95)
  near(at('bond').capacity, 0.65 * N_AG, 'bond capacity unchanged'); near(at('bond').demand, 1.5 * 22000, 'raised tension'); near(at('bond').ratio, 1.5 * 22000 / (0.65 * N_AG), 'bond ratio')
  near(at('sustained').demand, 1.5 * 2750, 'raised sustained tension'); near(at('aciShear').demand, 1.5 * 7000 / 2, 'raised shear')
  // (0.5675 + 0.3551) / 1.2 = 0.769
  near(at('anchorInteraction').ratio, 1.5 * (22000 / (0.65 * N_AG) + 7000 / (0.7 * V_CBG)) / 1.2, 'interaction'); near(at('anchorInteraction').ratio, 0.769, 'value', 2e-3)
  assert.ok(note('ACI 318 has no ASD method'))
  near(solve({ factor: 1.6 }, undefined, 'ASD').at('bond').demand, 1.6 * 22000, 'other factor')
})

test('every printed line evaluates to its value, in the main branches', () => {
  const cases = [[{}, undefined, 'LRFD'], [{}, undefined, 'ASD'], [{ 'conc.cracked': false, cx1: 100 }, { N: 20, V: 3, M: 2 }, 'LRFD'], [{ 'rod.product': 'HY200V3-M20', 'rod.d0': 22, 'conc.cracked': false, cx1: 120 }, { N: 20, V: 3 }, 'LRFD'],
    [{ 'rod.product': '', 'rod.env': 'IN' }, { N: 8, V: 3 }, 'LRFD'], [{ 'rod.product': '', 'rod.env': 'OUT', 'conc.cracked': false }, { N: 8, V: 3 }, 'ASD'], [{ 'rod.product': '', 'rod.env': 'OWN', 'rod.element': 'BAR', 'rod.fy': 420, 'rod.fu': 620 }, { N: 20, V: 5, M: -1 }, 'LRFD'], [{ nx: 1, ny: 1 }, { N: 5, V: 2 }, 'LRFD']]
  for (const [change, load, method] of cases) {
    const { r } = solve(change, load, method)
    for (const c of r.checks) for (const s of c.steps) { const v = evaluate(s); assert.ok(Math.abs(v - s.value) <= 1e-6 * Math.max(1, Math.abs(s.value)), `${c.id} ${JSON.stringify(s.label)}: ${v} against ${s.value}`) }
  }
})

test('ACI 318-19 Table 17.6.5.2.5 when no product is chosen', () => {
  assert.deepEqual(BOND_TABLE, { OUT: { cr: 1.4, un: 4.5 }, IN: { cr: 2.1, un: 7.0 } })
  // Outdoor, cracked, sustained tension: τ = 0.4 · 1.4 = 0.56 MPa. Two values of c_Na are tried and the smaller N_ag governs:
  // with the unreduced τ_uncr = 4.5: c_Na = 10 · 16 · √(4.5/7.6) = 123.1 mm; spacings 150 < 2c_Na = 246.2 and edges 200 > c_Na:
  // A_Na = (123.1 + 150 + 123.1)², ψ_ed,Na = 1, N_ba = 0.56 · π · 16 · 125 = 3519 N; N_ag = (396.2/246.2)² · 3519 = 9111 N;
  // with 0.4 · 4.5 = 1.8: c_Na = 160 · √(1.8/7.6) = 77.87 mm, A_Na/A_Nao = (305.7/155.7)² = 3.854, N_ag = 13 563 N (does not govern). φ = 0.65.
  const cNa = 160 * Math.sqrt(4.5 / 7.6); const Nba = 0.56 * Math.PI * 16 * 125; const Nag = (2 * cNa + 150) ** 2 / (2 * cNa) ** 2 * Nba
  near(cNa, 123.1, 'c_Na'); near(Nba, 3519, 'N_ba'); near(Nag, 9111, 'N_ag')
  const cLow = 160 * Math.sqrt(1.8 / 7.6); const NagLow = (2 * cLow + 150) ** 2 / (2 * cLow) ** 2 * Nba; near(cLow, 77.87, 'reduced c_Na'); near(NagLow, 13563, 'N_ag with the reduced c_Na'); assert.ok(NagLow > Nag)
  const out = solve({ 'rod.product': '', 'rod.env': 'OUT' }, { N: 4, V: 3 })
  near(value(out.at('bond'), 'c_{Na}'), cNa, 'governing c_Na'); near(value(out.at('bond'), "N_{ag}'"), NagLow, 'the other N_ag is printed')
  near(out.at('bond').capacity, 0.65 * Nag, 'outdoor bond'); near(out.at('sustained').capacity, 0.55 * 0.65 * Nba, 'outdoor sustained'); assert.equal(value(out.at('bond'), 'ψ_{ed,Na}'), 1)
  assert.ok(out.note('rotary impact drill') && out.note('21 days old') && out.note('10 °C') && out.note('outdoor: τ_{cr} = 1.4 MPa'))
  // "No product" fills k_c = 7 (17.6.2.2.1): N_cbg = 1.96 · 7 · 5 · 125^1.5 = 95 871 N, φN_cbg = 62 316 N; 6d_a = 96 for spacing and edge;
  // thickness by the usual report value h_ef + max(30; 2d_0) = 125 + 36 = 161.
  near(out.at('breakout').capacity, 0.65 * 525 ** 2 / (9 * 125 ** 2) * 7 * 5 * 125 ** 1.5, 'breakout with k_c = 7'); near(out.at('breakout').capacity, 62316, 'value'); assert.equal(value(out.at('breakout'), 'N_{b}'), 7 * 5 * 125 ** 1.5)
  assert.equal(out.rule('edge').limit, 96); assert.equal(out.rule('spacing').limit, 96); assert.equal(out.rule('thick').limit, 161); assert.equal(out.rule('thick').status, 'PASS'); assert.ok(!out.note('differs from the value 7'))
  // Pryout: bond governs, 0.7 · 2 · N_ag of the whole group (same area, e = 0).
  near(out.at('pryout').capacity, 0.7 * 2 * Nag, 'pryout from bond')
  // No sustained tension: the full 1.4 MPa, and no sustained check.
  const short = solve({ 'rod.product': '', 'rod.env': 'OUT', sustained: 0 }, { N: 4, V: 3 })
  near(short.at('bond').capacity, 0.65 * Nag / 0.4, 'no 0.4 factor'); assert.ok(!short.has('sustained') && short.note('sustained share of the tension is entered as 0'))
  // Indoor, uncracked, no sustained tension: τ = τ_uncr = 7.0, c_Na = 160 · √(7/7.6) = 153.6; c_ac = 2h_ef = 250 > 200:
  // ψ_cp,Na = max(200/250; 153.6/250) = 0.8; A_Na = (153.6 + 150 + 153.6)²; N_ba = 7 · π · 16 · 125 = 43 982 N.
  const c2 = 160 * Math.sqrt(7 / 7.6); const N2 = (2 * c2 + 150) ** 2 / (2 * c2) ** 2 * 0.8 * 7 * Math.PI * 16 * 125
  const indoor = solve({ 'rod.product': '', 'rod.env': 'IN', 'conc.cracked': false, sustained: 0 }, { N: 30, V: 3 })
  near(indoor.at('bond').capacity, 0.65 * N2, 'indoor uncracked bond'); near(value(indoor.at('bond'), 'ψ_{cp,Na}'), 0.8, 'ψ_cp,Na'); near(value(indoor.at('bond'), 'c_{ac}'), 250, 'c_ac = 2h_ef')
  // Breakout, uncracked without product data: k_c = 7 with ψ_c,N = 1.4, ψ_cp,N = max(200/250; 187.5/250) = 0.8.
  near(indoor.at('breakout').capacity, 0.65 * 1.96 * 1.4 * 0.8 * 7 * 5 * 125 ** 1.5, 'indoor uncracked breakout')
  // The indoor row asks for dry concrete at installation.
  const wet = solve({ 'rod.product': '', 'rod.env': 'IN', 'rod.condition': 'SAT' }, { N: 4, V: 3 }); assert.equal(wet.at('tableCondition').status, 'REVIEW'); assert.equal(wet.r.verdict, 'REVIEW')
  assert.ok(!solve({ 'rod.product': '', 'rod.env': 'OUT', 'rod.condition': 'SAT' }, { N: 4, V: 3 }).has('tableCondition'))
})

test('uncracked concrete near an edge: splitting factors with c_ac of the product report', () => {
  // HIT-RE 500 V3 M16, uncracked, c_x1 = 100: τ_uncr = 16.69, c_Na = 237.1, h/h_ef = 2.4 (limit),
  // ESR-3814 4.1.10: τ_uncr need not exceed k_uncr√(h_ef f'c)/(πd_a) = 10 · √(125 · 25)/(π · 16) = 11.12 MPa < 16.69,
  // c_ac = 125 · (11.12/8)^0.4 · (3.1 − 0.7 · 2.4) = 125 · 1.141 · 1.42 = 202.5 mm.
  const tLim = 10 * Math.sqrt(125 * 25) / (Math.PI * 16); near(tLim, 11.12, 'τ limit'); assert.ok(tLim < T_UN)
  const cac = 125 * (tLim / 8) ** 0.4 * (3.1 - 0.7 * 2.4); near(cac, 202.5, 'c_ac')
  const u = solve({ 'conc.cracked': false, cx1: 100 }, { N: 30, V: 0 })
  near(value(u.at('bond'), 'c_{ac}'), cac, 'printed c_ac')
  // Bond: L_x = 100 + 150 + 200 = 450, L_y = 550, ψ_ed,Na = 0.7 + 0.3 · 100/237.1 = 0.8265, ψ_cp,Na = max(100; 237.1)/202.5 > 1, so 1.
  const Nag = 450 * 550 / (2 * C_NA) ** 2 * (0.7 + 0.3 * 100 / C_NA) * T_UN * Math.PI * 16 * 125
  near(u.at('bond').capacity, 0.65 * Nag, 'bond'); assert.equal(value(u.at('bond'), 'ψ_{cp,Na}'), 1)
  // Breakout: k_c,uncr = 10 with ψ_c,N = 1; L_x = 100 + 150 + 187.5 = 437.5, L_y = 525; ψ_ed,N = 0.7 + 0.3 · 100/187.5 = 0.86; ψ_cp,N = 187.5/202.5 = 0.926.
  near(u.at('breakout').capacity, 0.65 * 437.5 * 525 / (9 * 125 ** 2) * 0.86 * (187.5 / cac) * 10 * 5 * 125 ** 1.5, 'breakout')
  assert.ok(u.note('ICC-ES ESR-3814 Section 4.1.10') && u.note('τ_{uncr} not above'))
  // An entered c_ac replaces the equation: 400 mm gives ψ_cp,Na = 237.1/400.
  near(value(solve({ 'conc.cracked': false, cx1: 100, 'rod.cac': 400 }, { N: 30, V: 0 }).at('bond'), 'ψ_{cp,Na}'), C_NA / 400, 'entered c_ac')
  // HIT-HY 200 V3 M20 (ESR-4868: τ_k,uncr = 15.3, n = 0.1, limit on τ read in 4.1.10.2), h_ef = 125, h = 300:
  // τ_uncr = 15.3 · (25/17.2)^0.1 = 15.88; limit 10 · √(125 · 25)/(π · 20) = 8.897 governs;
  // c_ac = 125 · (8.897/8)^0.4 · (3.1 − 0.7 · 2.4) = 185.2 mm.
  const tU = 15.3 * (25 / 17.2) ** 0.1; const cap = 10 * Math.sqrt(125 * 25) / (Math.PI * 20); assert.ok(cap < tU); near(cap, 8.897, 'τ limit')
  const h = solve({ 'rod.product': 'HY200V3-M20', 'rod.d0': 22, 'conc.cracked': false, cx1: 120 }, { N: 30, V: 0 })
  near(value(h.at('bond'), 'c_{ac}'), 125 * (cap / 8) ** 0.4 * 1.42, 'c_ac with the limit'); near(value(h.at('bond'), 'c_{ac}'), 185.2, 'value')
  near(value(h.at('bond'), 'N_{ba}'), tU * Math.PI * 20 * 125, 'N_ba of HY 200 V3'); assert.ok(h.note('τ_{uncr} not above'))
})

test('moment on the group, single anchor, anchor category and steel options', () => {
  // N = 10 kN, M = 3 kN·m on two rows 150 apart: Σx² = 2 · 2 · 75² = 22 500; r_t = 10000/4 ± 3e6 · 75/22500 = 2500 ± 10000.
  // Only the row next to c_x1 is pulled: T = 2 · 12500 = 25 000 N, e = 0, x = { a: 200, n: 1, b: 200 + 150 }.
  const m = solve({}, { N: 10, V: 0, M: 3 })
  near(m.at('aciSteel').demand, 12500, 'largest anchor'); near(m.at('bond').demand, 25000, 'tension of the pulled row')
  // Bond of that row: L_x = 200 + min(350; 237.1) = 437.1, L_y = 550.
  near(m.at('bond').capacity, 0.65 * (200 + C_NA) * 550 / (2 * C_NA) ** 2 * (0.7 + 0.3 * 200 / C_NA) * N_BA, 'bond of one row'); near(m.at('sustained').demand, 0.5 * 12500, 'sustained share of the largest anchor')
  // Negative moment: the row next to c_x2 is pulled, so c_x2 = 100 governs ψ_ed,Na = 0.7 + 0.3 · 100/237.1 and L_x = 100 + 237.1.
  const neg = solve({ cx2: 100 }, { N: 10, V: 0, M: -3 }); near(neg.at('bond').capacity, 0.65 * (100 + C_NA) * 550 / (2 * C_NA) ** 2 * (0.7 + 0.3 * 100 / C_NA) * N_BA, 'negative moment')
  // Both rows pulled with eccentricity: N = 40, M = 1: r = 10000 ± 3333; e' = 2 · (13333 − 6667) · 75 / 40000 = 25 mm; ψ_ec,Na = 1/(1 + 25/237.1) = 0.9046.
  const ecc = solve({}, { N: 40, V: 0, M: 1 }); near(value(ecc.at('bond'), 'ψ_{ec,Na}'), 1 / (1 + 25 / C_NA), 'ψ_ec,Na'); near(ecc.at('bond').capacity, 0.65 * N_AG / (1 + 25 / C_NA), 'bond with eccentricity')
  // One row cannot carry a moment.
  const one = solve({ nx: 1 }, { N: 5, V: 0, M: 1 }); assert.equal(one.at('moment').status, 'REVIEW')
  // Single anchor: A_Na = (200 + 200)², N_a = 400²/(474.2)² · 0.953 · N_ba; equation 17.6.5.1a.
  const single = solve({ nx: 1, ny: 1 }, { N: 5, V: 2 }); near(single.at('bond').capacity, 0.65 * 400 ** 2 / (2 * C_NA) ** 2 * (0.7 + 0.3 * 200 / C_NA) * N_BA, 'single anchor')
  assert.ok(single.at('bond').steps.some(s => s.label === 'N_{a}' && s.clause === 'ACI 318-19 Eq. 17.6.5.1a')); assert.equal(single.rule('spacing'), undefined)
  // Category 2 in water-saturated concrete: φ = 0.55 for bond, breakout and sustained tension; shear breakout keeps 0.70.
  const wet = solve({ 'rod.condition': 'SAT', 'rod.categoryWet': '2' }); near(wet.at('bond').capacity, 0.55 * N_AG, 'category 2 bond'); near(wet.at('breakout').capacity, 0.55 * N_CBG, 'category 2 breakout'); near(wet.at('sustained').capacity, 0.55 * 0.55 * N_BA, 'category 2 sustained'); near(wet.at('shearBreakout').capacity, 0.7 * V_CBG, 'shear breakout')
  near(solve({ 'rod.category': '3' }).at('bond').capacity, 0.45 * N_AG, 'category 3, dry'); near(solve({ 'rod.categoryWet': '3' }).at('bond').capacity, 0.65 * N_AG, 'the wet category is not used in dry concrete')
  // Ductile steel: φ = 0.75 and 0.65. Class 5.8: f_uta = 500 (1.9 · 400 = 760 does not govern).
  const steel = solve({ 'rod.ductile': true, 'rod.fy': 400, 'rod.fu': 500 }); near(steel.at('aciSteel').capacity, 0.75 * 157 * 500, 'ductile tension'); near(steel.at('aciShear').capacity, 0.65 * 0.6 * 157 * 500, 'ductile shear')
  near(solve({ 'rod.fy': 420, 'rod.fu': 900 }).at('aciSteel').capacity, 0.65 * 157 * Math.min(1.9 * 420, 860), 'f_uta limited to 1.9f_ya')
  // Reinforcing bar d = 16 by manual data: A_se = π · 16²/4 = 201.1 mm².
  const bar = solve({ 'rod.product': '', 'rod.env': 'OWN', 'rod.element': 'BAR', 'rod.fy': 420, 'rod.fu': 620, 'rod.ncr': 0, 'rod.nun': 0 }); near(bar.at('aciSteel').capacity, 0.65 * Math.PI * 64 * 620, 'bar area'); assert.ok(bar.note('reinforcing bar'))
  // Manual bond data without exponents: N_ba = 10.5 · π · 16 · 125.
  near(value(bar.at('bond'), 'N_{ba}'), 10.5 * Math.PI * 16 * 125, 'manual τ without increase'); assert.ok(bar.note('manual input'))
})

test('pryout takes the smaller of bond and breakout; short anchors have k_cp = 1', () => {
  // Strong manual bond (τ_cr = 30 MPa): breakout governs the pryout, 0.7 · 2 · N_cbg with k_c = 7.1 kept from the form.
  const strong = solve({ 'rod.tcr': 30, 'rod.tun': 30 }, { N: 0, V: 20 }); near(strong.at('pryout').capacity, 0.7 * 2 * N_CBG, 'breakout governs')
  // M12 at h_ef = 60 < 65: k_cp = 1. τ_cr = 10.7 · (25/17.2)^0.15, τ_uncr = 16 · (25/17.2)^0.25, c_Na = 120 · √(τ_uncr/7.6) = 182.4;
  // bond: A_Na = (182.4 + 150 + 182.4)² (edges 200 > c_Na), ψ_ed,Na = 1; breakout: A_Nc = (90 + 150 + 90)², N_b = 7.1 · 5 · 60^1.5.
  const tU = 16 * (25 / 17.2) ** 0.25; const c = 120 * Math.sqrt(tU / 7.6); const Na = (2 * c + 150) ** 2 / (2 * c) ** 2 * 10.7 * (25 / 17.2) ** 0.15 * Math.PI * 12 * 60; const Ncb = 330 ** 2 / (9 * 60 ** 2) * 7.1 * 5 * 60 ** 1.5
  const short = solve({ 'rod.product': 'RE500V3-M12', 'rod.hef': 60, 'rod.d0': 14 }, { N: 0, V: 10 }); near(short.at('pryout').capacity, 0.7 * 1 * Math.min(Na, Ncb), 'k_cp = 1'); assert.equal(short.rule('hefProductMin').status, 'FAIL'); assert.equal(short.r.verdict, 'FAIL')
  // No tension: no tension checks and no interaction.
  assert.ok(!strong.has('bond') && !strong.has('sustained') && !strong.has('anchorInteraction'))
})

test('limits of embedment, spacing, edge and thickness; geometry errors', () => {
  // 4d_a = 64: h_ef = 60 fails 17.3.3 and the product range; h_ef = 330 > 20d_a = 320 in a 500 member.
  const low = solve({ 'rod.hef': 60 }, { N: 5, V: 1 }); assert.equal(low.rule('hefMin').status, 'FAIL'); assert.equal(low.rule('hefProductMin').status, 'FAIL'); assert.equal(low.r.verdict, 'FAIL')
  const deep = solve({ 'rod.hef': 330, 'conc.h': 500 }, { N: 5, V: 1 }); assert.equal(deep.rule('hefMax').status, 'FAIL'); assert.equal(deep.rule('hefProductMax').status, 'FAIL')
  // Product: s_min = c_min = 5 · 16 = 80; manual: 6 · 16 = 96.
  assert.equal(solve({ sx: 70 }).rule('spacing').status, 'FAIL'); assert.equal(solve({ cy2: 75 }).rule('edge').status, 'FAIL'); assert.equal(solve({ cy2: 90 }).rule('edge').status, 'PASS')
  assert.equal(solve({ 'rod.product': '', cy2: 90 }, { N: 4, V: 1 }).rule('edge').status, 'FAIL')
  // Thickness: h_ef + max(30; 2d_0): 125 + 36 = 161 with d_0 = 18; 125 + 30 = 155 with d_0 = 17 (hole just above d_a).
  assert.equal(solve({ 'conc.h': 160 }, { N: 5, V: 1 }).rule('thick').status, 'FAIL'); assert.equal(solve({ 'conc.h': 161 }, { N: 5, V: 1 }).rule('thick').status, 'PASS'); assert.equal(solve({ 'rod.d0': 12, 'rod.d': 10, 'rod.product': 'RE500V3-M10' }, { N: 5, V: 1 }).rule('thick').limit, 155)
  assert.equal(solve({ 'conc.fc': 15 }, { N: 5, V: 1 }).rule('fcMin').status, 'FAIL')
  // f'c above 55 MPa is cut to 55: τ_cr = 10.5 · (55/17.2)^0.15.
  const strong = solve({ 'conc.fc': 70 }); near(value(strong.at('bond'), 'N_{ba}'), 10.5 * (55 / 17.2) ** 0.15 * Math.PI * 16 * 125, 'f\'c limited'); assert.ok(strong.note('taken as 55 MPa'))
  // Geometry that cannot be built.
  assert.deepEqual(run({ 'rod.hef': 300 }).missing, ['rod.hef']); assert.deepEqual(run({ 'rod.d0': 16 }).missing, ['rod.d0']); assert.deepEqual(run({ 'rod.product': '', 'rod.d': 14 }).missing, ['rod.Ase'])
  assert.equal(run({ 'rod.product': '', 'rod.d': 14, 'rod.Ase': 115 }, { N: 3, V: 1 }).status, 'COMPUTED'); assert.equal(run({ 'rod.product': '', 'rod.env': 'OWN', 'rod.element': 'BAR', 'rod.d': 14 }, { N: 3, V: 1 }).status, 'COMPUTED')
  assert.deepEqual(run({ sustained: 1.2 }).missing, ['sustained']); assert.deepEqual(run({ nx: 2.5 }).missing, ['nx'])
  // Hidden fields may be empty: spacing with one row, τ fields when the table is used.
  assert.equal(run({ nx: 1, sx: '', ny: 1, sy: '' }, { N: 5, V: 1 }).status, 'COMPUTED'); assert.equal(run({ 'rod.product': '', 'rod.env': 'OUT', 'rod.tcr': '', 'rod.tun': '', 'rod.ncr': '', 'rod.nun': '', 'rod.fcp': '' }, { N: 4, V: 1 }).status, 'COMPUTED')
})

test('product library: values of the evaluation reports, fill and notes', () => {
  // MPa of the reports against the psi printed beside them (1 MPa = 145.04 psi, the reports round to 5 or 10 psi).
  // ESR-3814 (01/2025) Table 19 and ESR-4868 Table 21, temperature range A.
  const psi = { RE500V3: { cr: [1525, 1535, 1550, 1520, 1465, 1380, 1350, 1320], un: [2420, 2370, 2320, 2210, 2100, 2000, 1920, 1840] }, HY200V3: { cr: [1055, 1105, 1170, 1270, 1305, 1340, 1365], un: [2220, 2220, 2220, 2220, 2220, 2220, 2220] } }
  for (const [code, rows] of Object.entries(psi)) {
    const list = ADHESIVE_PRODUCTS.filter(p => p.key.startsWith(code)); assert.equal(list.length, rows.cr.length)
    list.forEach((p, k) => { assert.ok(Math.abs(p.tcr * 145.04 - rows.cr[k]) <= 8, `${p.key} cracked`); assert.ok(Math.abs(p.tun * 145.04 - rows.un[k]) <= 8, `${p.key} uncracked`); assert.equal(p.cap, true); assert.equal(p.hefmax, 20 * p.d); assert.equal(p.smin, 5 * p.d); assert.equal(p.kc, 7.1); assert.equal(p.kuncr, 10) })
  }
  assert.deepEqual(adhesiveValues('HY200V3-M24'), { 'rod.element': 'ROD', 'rod.cac': 0, 'rod.d': 24, 'rod.tcr': 9.0, 'rod.tun': 15.3, 'rod.fcp': 17.2, 'rod.ncr': 0.1, 'rod.nun': 0.1, 'rod.kc': 7.1, 'rod.kuncr': 10, 'rod.category': '1', 'rod.categoryWet': '1' }); assert.deepEqual(adhesiveValues(''), NO_PRODUCT); assert.deepEqual(NO_PRODUCT, { 'rod.kc': 7, 'rod.kuncr': 0, 'rod.cac': 0 }); assert.equal(adhesiveValues('unknown'), null)
  // The default form is filled by the default product; without fill the product is empty.
  const f = defaults(adhesiveAnchor); assert.equal(f.rod.tcr, 10.5); assert.equal(f.rod.kc, 7.1); assert.equal(f.rod.ncr, 0.15); assert.equal(defaults(adhesiveAnchor, false).rod.product, '')
  const field = adhesiveAnchor.sections[0].fields.find(k => k.key === 'rod.product'); assert.equal(field.options.length, 1 + ADHESIVE_PRODUCTS.length); assert.equal(field.fill('RE500V3-M30')['rod.tun'], 12.7)
  const d = solve(); assert.ok(d.note('Hilti HIT-RE 500 V3 + M16, ICC-ES ESR-3814') && d.note('temperature range A') && !d.note('Values changed from the library'))
  // A value edited after the fill is reported; a changed diameter drops the product limits.
  const edited = solve({ 'rod.tcr': 7 }); assert.ok(edited.note('Values changed from the library: τ_{k,cr}')); near(value(edited.at('bond'), 'N_{ba}'), 7 * (25 / 17.2) ** 0.15 * Math.PI * 16 * 125, 'edited τ')
  const other = solve({ 'rod.d': 20, 'rod.d0': 24 }, { N: 10, V: 2 }); assert.ok(other.note('changed from Hilti HIT-RE 500 V3 + M16') && !other.note('Bond data from the library')); assert.equal(other.rule('edge').limit, 120); assert.equal(other.rule('hefProductMin'), undefined)
  // TCVN class: B30 fills 24 MPa and prints the conversion note; an edited f'c is reported.
  const g = form(); const fill = adhesiveAnchor.sections[1].fields.find(k => k.key === 'conc.class').fill('B30'); assert.deepEqual(fill, { 'conc.fc': 24 })
  write(g, 'conc.class', 'B30'); write(g, 'conc.fc', 24); const b = compute(adhesiveAnchor, g); assert.ok(b.notes.some(n => n[1].includes('approximate conversion from class B30')) && !b.notes.some(n => n[1].includes('differs from the converted value')))
  write(g, 'conc.fc', 28); assert.ok(compute(adhesiveAnchor, g).notes.some(n => n[1].includes('differs from the converted value of B30')))
})

test('sign of V: shear breakout is checked at the edge the shear acts towards', () => {
  // One row of two M16 (s_y = 150, side edges 200, h_a = 300, h_ef = 125, f'c = 25, cracked), c_x1 = 600, c_x2 = 80, V = −16 kN.
  // A negative V acts towards c_x2, so c_a1 = 80: 1.5c_a1 = 120 < 200 and < h_a, no reduction of c_a1.
  // b_Vc = 120 + 150 + 120 = 390, A_Vc = min(2 · 4.5 · 80²; 390 · 120) = 46 800, A_Vco = 4.5 · 80² = 28 800,
  // l_e = min(125; 128) = 125, V_b = min(0.6 · (125/16)^0.2 · √16; 3.7) · √25 · 80^1.5 = 3.6205 · 5 · 715.5 = 12 953 N,
  // ψ_ed,V = 1 (c_a2 = 200 ≥ 120), ψ_h,V = 1: V_cbg = 46800/28800 · 12953 = 21 049 N, φV_cbg = 14 734 N < 16 000 N: ratio 1.086.
  const Vcbg = 46800 / 28800 * Math.min(0.6 * (125 / 16) ** 0.2 * 4, 3.7) * 5 * 80 ** 1.5; near(Vcbg, 21049, 'V_cbg at 80 mm')
  for (const method of ['LRFD', 'ASD']) {
    const k = method === 'ASD' ? 1.5 : 1
    const neg = solve({ nx: 1, cx1: 600, cx2: 80 }, { N: 0, V: -16 }, method); const mirror = solve({ nx: 1, cx1: 80, cx2: 600 }, { N: 0, V: 16 }, method)
    near(neg.at('shearBreakout').capacity, 0.7 * Vcbg, 'negative V breaks out towards c_x2'); near(neg.at('shearBreakout').ratio, k * 16000 / (0.7 * Vcbg), 'ratio'); assert.equal(neg.at('shearBreakout').status, 'FAIL'); assert.equal(neg.r.verdict, 'FAIL')
    for (const id of ['aciShear', 'shearBreakout', 'shearBreakoutSide', 'pryout']) { near(neg.at(id).capacity, mirror.at(id).capacity, `${id} capacity equals the mirrored case`); near(neg.at(id).ratio, mirror.at(id).ratio, `${id} ratio`) }
    // The same shear with a positive sign acts towards c_x1 = 600: c'_a1 = max(200/1.5; 300/1.5; 150/3) = 200 (17.7.2.1.2),
    // A_Vc = 550 · 300 = 165 000, A_Vco = 180 000, V_b = 51 202 N (as the default case), ψ_ed,V = 0.7 + 0.3 · 200/300 = 0.9: φV_cbg = 0.7 · 42 242 = 29 569 N.
    const pos = solve({ nx: 1, cx1: 600, cx2: 80 }, { N: 0, V: 16 }, method); near(pos.at('shearBreakout').capacity, 0.7 * V_CBG, 'positive V towards c_x1'); assert.equal(pos.at('shearBreakout').status, 'PASS')
    assert.ok(neg.at('shearBreakout').steps.some(s => s.label === 'V' && JSON.stringify(s).includes('negative V: acts towards edge c_{x2}')) && pos.at('shearBreakout').steps.some(s => JSON.stringify(s).includes('positive V: acts towards edge c_{x1}')))
  }
  // Two rows: the far row of a negative V is c_x2 + s_x from the edge. c_x2 = 100, s_x = 150: c_a1 = 250, 1.5c_a1 = 375 > 200 and > 300:
  // c'_a1 = max(200/1.5; 300/1.5; 150/3) = 200, the same V_cbg = 42 242 N as the default case; front row at c_a1 = 100:
  // b_Vc = 150 + 150 + 150 = 450, A_Vc = min(2 · 45000; 450 · 150) = 67 500, A_Vco = 45 000, V_b = 3.6205 · 5 · 100^1.5 = 18 102 N, ψ_ed,V = 1: 27 154 N.
  const two = solve({ cx2: 100 }, { N: 0, V: -7 }); near(two.at('shearBreakout').capacity, 0.7 * 1.5 * Math.min(0.6 * (125 / 16) ** 0.2 * 4, 3.7) * 5 * 100 ** 1.5, 'front row at c_x2'); near(two.at('shearBreakout').capacity, 0.7 * 27154, 'value'); near(two.at('shearBreakoutBack').capacity, 0.7 * V_CBG, 'far row from c_x2')
  near(solve({ cx2: 100 }, { N: 0, V: 7 }).at('shearBreakout').capacity, 0.7 * V_CBG, 'positive V does not see c_x2')
  // The sign of M stays tied to the edges, not to V: M < 0 pulls the row at c_x2 whatever the sign of V.
  near(solve({ cx2: 100 }, { N: 10, V: -3, M: -3 }).at('bond').capacity, solve({ cx2: 100 }, { N: 10, V: 3, M: -3 }).at('bond').capacity, 'bond does not depend on the sign of V')
  assert.ok(two.note('a positive V acts towards edge c_{x1}, a negative V towards edge c_{x2}'))
})

test('Table 17.6.5.2.5 with sustained tension: the smaller strength of both c_Na', () => {
  // Indoor, uncracked, half of the tension sustained, one M16 at c_x1 = 80 (other edges 600), h_ef = 125, h_a = 400:
  // τ = 0.4 · 7.0 = 2.8 MPa, N_ba = 2.8 · π · 16 · 125 = 17 593 N, c_ac = 2h_ef = 250.
  // (a) c_Na from τ_uncr = 7.0: 160 · √(7/7.6) = 153.6; A_Na/A_Nao = (80 + 153.6) · 307.1/307.1² = 0.7605; ψ_ed,Na = 0.7 + 0.3 · 80/153.6 = 0.8563;
  //     ψ_cp,Na = max(80; 153.6)/250 = 0.6142; N_a = 0.7605 · 0.8563 · 0.6142 · 17593 = 7037 N.
  // (b) c_Na from 0.4τ_uncr = 2.8: 160 · √(2.8/7.6) = 97.12; A_Na/A_Nao = (80 + 97.12)/194.2 = 0.9119; ψ_ed,Na = 0.7 + 0.3 · 80/97.12 = 0.9471;
  //     ψ_cp,Na = 97.12/250 = 0.3885; N_a = 0.9119 · 0.9471 · 0.3885 · 17593 = 5903 N: governs, φN_a = 0.65 · 5903 = 3837 N.
  const Nba = 2.8 * Math.PI * 16 * 125; const of = t => { const c = 160 * Math.sqrt(t / 7.6); return (80 + c) / (2 * c) * (0.7 + 0.3 * 80 / c) * (Math.max(80, c) / 250) * Nba }
  near(of(7), 7037, 'N_a with τ_uncr'); near(of(2.8), 5903, 'N_a with 0.4τ_uncr')
  const change = { 'rod.product': '', 'rod.env': 'IN', 'conc.cracked': false, nx: 1, ny: 1, cx1: 80, cx2: 600, cy1: 600, cy2: 600, 'conc.h': 400 }
  for (const method of ['LRFD', 'ASD']) {
    const s = solve(change, { N: 3, V: 0 }, method); const b = s.at('bond')
    near(b.capacity, 0.65 * of(2.8), 'the reduced c_Na governs'); near(b.capacity, 3837, 'value'); near(value(b, 'c_{Na}'), 97.12, 'printed c_Na'); near(value(b, 'ψ_{cp,Na}'), 0.3885, 'ψ_cp,Na'); near(value(b, "N_{a}'"), of(7), 'the other strength is printed')
    near(b.ratio, (method === 'ASD' ? 1.5 : 1) * 3000 / 3837, 'ratio', 2e-3); near(s.at('sustained').capacity, 0.55 * 0.65 * Nba, 'sustained check keeps N_ba')
    assert.ok(s.note('the smaller is used') && !s.note('which is on the safe side'))
    for (const st of b.steps) { const v = evaluate(st); assert.ok(Math.abs(v - st.value) <= 1e-6 * Math.max(1, Math.abs(st.value)), JSON.stringify(st.label)) }
  }
  // Without sustained tension there is one c_Na only (153.6) and no second strength: N_a = 0.7605 · 0.8563 · 0.6142 · 7 · π · 16 · 125.
  const short = solve({ ...change, sustained: 0 }, { N: 3, V: 0 }); near(short.at('bond').capacity, 0.65 * of(7) / 0.4, 'no sustained tension'); assert.ok(!short.at('bond').steps.some(s => s.label === "N_{a}'"))
  // Pryout uses the same smaller bond strength: k_cp = 2, N_cp = min(N_a; N_cb) = N_a = 5903 N.
  near(solve(change, { N: 3, V: 1 }).at('pryout').capacity, 0.7 * 2 * of(2.8), 'pryout')
  // Product data are not touched by this rule: one c_Na, no second strength.
  assert.ok(!solve().at('bond').steps.some(s => s.label === "N_{ag}'"))
})

test('no product: breakout factors of ACI 318 and member thickness', () => {
  // The page writes the fill of the chosen option: "No product" takes k_c back to 7 and the uncracked product factor to 0.
  const f = defaults(adhesiveAnchor); assert.equal(f.rod.kc, 7.1); assert.equal(f.rod.kuncr, 10)
  const field = adhesiveAnchor.sections[0].fields.find(k => k.key === 'rod.product'); write(f, 'rod.product', ''); for (const [k, v] of Object.entries(field.fill(''))) write(f, k, v)
  assert.equal(f.rod.kc, 7); assert.equal(f.rod.kuncr, 0); f.cases = [{ N: 8, V: 0 }]
  // N_cbg = 275625/140625 · 7 · √25 · 125^1.5 = 95 871 N; φN_cbg = 62 316 N (62.32 kN, not 63.21 kN with k_c = 7.1).
  const r = compute(adhesiveAnchor, f); near(r.checks.find(c => c.id === 'breakout').capacity, 62316, 'k_c = 7')
  // Uncracked: k_c = 7 with ψ_c,N = 1.4 (9.8, not the product value 10); edges 200 < c_ac = 250: ψ_cp,N = 0.8.
  f.conc.cracked = false; near(compute(adhesiveAnchor, f).checks.find(c => c.id === 'breakout').capacity, 0.65 * 1.96 * 1.4 * 0.8 * 7 * 5 * 125 ** 1.5, 'uncracked')
  // A product factor entered by hand together with the table is reported.
  assert.ok(solve({ 'rod.product': '', 'rod.kc': 7.1 }, { N: 8, V: 0 }).note('The entered k_{c} = 7.1 differs from the value 7'))
  assert.ok(solve({ 'rod.product': '', 'rod.kuncr': 10, 'conc.cracked': false }, { N: 8, V: 0 }).note('k_{c} = 10 for uncracked concrete is an entered product value'))
  assert.ok(!solve({ 'rod.product': '', 'rod.env': 'OWN', 'rod.kc': 7.1 }, { N: 8, V: 0 }).note('differs from the value 7'))
  // Thickness without a product: h_a ≥ h_ef + max(30; 2d_0). h_ef = 299 in h_a = 300 with d_0 = 18 needs 335: FAIL (h_ef ≤ 20d_a = 320 holds).
  for (const method of ['LRFD', 'ASD']) {
    const thin = solve({ 'rod.product': '', 'rod.hef': 299 }, { N: 8, V: 0 }, method); assert.equal(thin.rule('thick').limit, 335); assert.equal(thin.rule('thick').status, 'FAIL'); assert.equal(thin.r.verdict, 'FAIL')
  }
  const ok = solve({ 'rod.product': '', 'rod.hef': 200, 'conc.h': 236 }, { N: 8, V: 0 }); assert.equal(ok.rule('thick').limit, 236); assert.equal(ok.rule('thick').status, 'PASS'); assert.equal(solve({ 'rod.product': '', 'rod.hef': 200, 'conc.h': 235 }, { N: 8, V: 0 }).rule('thick').status, 'FAIL')
  assert.ok(ok.note('usual value of such reports') && ok.rule('thick').label[1].includes('to be confirmed for the product'))
  // Manual data and a product with a changed diameter use the same rule.
  assert.equal(solve({ 'rod.product': '', 'rod.env': 'OWN', 'rod.hef': 299 }, { N: 8, V: 0 }).rule('thick').status, 'FAIL'); assert.equal(solve({ 'rod.d': 20, 'rod.d0': 24, 'rod.hef': 280 }, { N: 8, V: 0 }).rule('thick').limit, 328)
})

test('bondTension as a function: far edges give n times the single anchor', () => {
  // Four anchors 600 apart with far edges, τ = 5, τ_uncr = 7.6: c_Na = 10d = 200, areas do not overlap, N_ag = 4 · 5 · π · 20 · 200.
  const far = { a: 1000, n: 2, s: 600, b: 1000 }; const s = bondTension({ x: far, y: far, d: 20, hef: 200, tau: 5, tauU: 7.6 })
  near(s.cNa, 200, 'c_Na'); near(s.Rn, 4 * 5 * Math.PI * 20 * 200, 'four single anchors'); assert.equal(s.phi, 0.65)
})

test('figure, 3D model and report', () => {
  const VIEWS = [{}, { az: -90, el: 6 }, { az: 0, el: 6 }, { az: -90, el: 89 }, { az: 125, el: 24 }]
  const bad = /NaN|Infinity|null|undefined/
  for (const vi of [true, false]) {
    const input = toInput(adhesiveAnchor, defaults(adhesiveAnchor)); const [m] = model3d(input, vi)
    assert.ok(m.title && m.scene.items.length > 20 && m.scene.dims.length === 7 && m.scene.legend.length === 4)
    assert.ok(m.scene.legend[0].includes('HIT-RE 500 V3') && m.scene.legend[0].includes('M16')); if (!vi) assert.ok(!/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(m.scene.legend.join(' ') + m.title))
    for (const view of VIEWS) { const f = draw(m.scene, { ...m.view, ...view }); assert.ok(!bad.test(JSON.stringify(f.shapes)) && f.shapes.length > 30) }
    const fig = adhesiveAnchor.figure(input, compute(adhesiveAnchor, defaults(adhesiveAnchor)), vi); assert.ok(fig.shapes.length > 15 && !bad.test(JSON.stringify(fig.shapes)))
    assert.ok(fig.shapes.some(s => s[0] === 'text' && String(s[2]).includes('hef = 125')) && fig.shapes.some(s => s[0] === 'text' && s[2] === '200') && fig.shapes.some(s => s[0] === 'text' && s[2] === 'cx1 = 200') && fig.shapes.some(s => s[0] === 'text' && s[2] === 'cx2 = 200') && fig.shapes.some(s => s[0] === 'text' && s[2] === '150'))
  }
  // The model follows the input: plan size of the concrete, embedment, and the anchors added by a third row.
  const model = change => model3d(toInput(adhesiveAnchor, form(change)), false)[0].scene; const extent = (s, axis) => { const v = s.items.filter(k => k.fill).flatMap(k => k.points.map(p => p[axis])); return Math.max(...v) - Math.min(...v) }
  assert.equal(Math.round(extent(model({}), 0)), 550); assert.equal(Math.round(extent(model({ cx1: 400, cy2: 300 }), 0)), 750); assert.equal(Math.round(extent(model({ cy2: 300 }), 1)), 650)
  const faces = change => model(change).items.filter(k => k.fill).length; assert.ok(faces({ nx: 3 }) > faces({})); assert.equal((faces({ nx: 3 }) - faces({})) % 2, 0)
  assert.ok(model({ 'rod.hef': 200 }).dims.some(d => JSON.stringify(d).includes('h_{ef} = 200')))
  // The anchor is a body of diameter d_a from the bottom of the hole to above the surface: its hexagon measures 2d_a/√3 over the corners.
  const steel = change => model({ nx: 1, ny: 1, ...change }).items.filter(k => k.fill === BOLT); const wide = list => { const v = list.flatMap(k => k.points.map(p => p[0])); return Math.max(...v) - Math.min(...v) }
  const zs = list => list.flatMap(k => k.points.map(p => p[2]))
  near(wide(steel({ 'rod.product': '', 'rod.element': 'BAR' })), 2 * 16 / Math.sqrt(3), 'bar d = 16'); near(wide(steel({ 'rod.product': '', 'rod.element': 'BAR', 'rod.d': 30, 'rod.d0': 35, 'rod.hef': 200 })), 2 * 30 / Math.sqrt(3), 'bar d = 30')
  const bar = steel({ 'rod.product': '', 'rod.element': 'BAR' }); assert.equal(bar.length, 8); assert.equal(Math.min(...zs(bar)), -125); near(Math.max(...zs(bar)), 2.4 * 16, 'projection')
  // A bar has no washer and no nut; a threaded rod has both (the nut is 1.6d_a across the flats).
  const all = change => model({ nx: 1, ny: 1, ...change }).items
  assert.equal(all({ 'rod.product': '', 'rod.element': 'BAR' }).filter(k => k.fill === PLATE).length, 0); assert.equal(all({}).filter(k => k.fill === PLATE).length, 8); assert.equal(steel({}).length, 16); near(wide(steel({})), 2 * 1.6 * 16 / Math.sqrt(3), 'nut')
  assert.ok(!all({}).some(k => k.line && k.w === 3))
  const legend = change => model3d(toInput(adhesiveAnchor, form(change)), false)[0].scene.legend.join(' | ')
  assert.ok(legend({ 'rod.product': '', 'rod.element': 'BAR' }).includes('no washer or nut') && legend({}).includes('with washer and nut'))
  // Every edge distance is a dimension.
  const dimTexts = model({ cx1: 210, cx2: 220, cy1: 230, cy2: 240 }).dims.map(d => d.text); for (const t of ['c_{x1} = 210', 'c_{x2} = 220', 'c_{y1} = 230', 'c_{y2} = 240', 's_{x} = 150', 's_{y} = 150', 'h_{ef} = 125']) assert.ok(dimTexts.includes(t), t)
  const span = (s, name) => { const d = s.dims.find(k => k.text.startsWith(name)); return Math.hypot(...d.p.map((v, k) => v - d.q[k])) }
  const dm = model({ cx1: 210, cx2: 220, cy1: 230, cy2: 240 }); assert.equal(span(dm, 'c_{x2}'), 220); assert.equal(span(dm, 'c_{y1}'), 230); assert.equal(span(dm, 'c_{y2}'), 240)
  // 2D section: washer and nut only on a threaded rod (two rectangles fewer for a bar).
  const rects = change => adhesiveAnchor.figure(toInput(adhesiveAnchor, form(change)), null, false).shapes.filter(s => s[0] === 'rect').length
  assert.equal(rects({ 'rod.product': '', 'rod.env': 'OWN' }) - rects({ 'rod.product': '', 'rod.env': 'OWN', 'rod.element': 'BAR' }), 2)
  // Hidden or empty fields never give an invalid number.
  for (const change of [{ nx: 1, sx: '', ny: 1, sy: '' }, { 'rod.d0': '', 'rod.hef': '', 'conc.h': '', cx1: '', cx2: '', cy1: '', cy2: '', 'rod.d': '' }, { nx: '', ny: '' }]) {
    const [m] = model3d(toInput(adhesiveAnchor, form(change)), true); for (const view of VIEWS) assert.ok(!bad.test(JSON.stringify(draw(m.scene, { ...m.view, ...view }).shapes)), JSON.stringify(change))
  }
  for (const locale of ['vi', 'en']) for (const method of ['LRFD', 'ASD']) {
    const f = defaults(adhesiveAnchor); f.method = method; const text = JSON.stringify(buildModuleReport({ calculator: adhesiveAnchor, form: f, locale }))
    assert.ok(text.length > 3000 && !/undefined|NaN|\[object/.test(text), `${locale} ${method}`)
    if (locale === 'en') assert.equal(text.match(/.{0,30}[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ].{0,30}/i)?.[0], undefined)
    assert.ok(text.includes('17.6.5') && text.includes('17.5.2.2') && text.includes('ESR-3814'))
  }
  // No em-dash and bilingual pairs in every text of the calculator; English without Vietnamese letters in every branch.
  const texts = []; for (const change of [{}, { 'rod.product': '', 'rod.env': 'IN', 'rod.condition': 'SAT' }, { 'rod.product': '', 'rod.env': 'OWN', 'rod.element': 'BAR' }, { 'conc.cracked': false, 'rod.product': 'HY200V3-M16' }, { 'rod.d': 20, 'rod.d0': 24, sustained: 0, 'conc.fc': 60, 'conc.class': 'M300' }, { nx: 1 }, { 'rod.product': '', 'rod.kc': 7.1 }, { 'rod.product': '', 'rod.env': 'IN', 'rod.kuncr': 10, 'conc.cracked': false, cx1: 100 }]) {
    const r = run(change, { N: 5, V: 2, M: 0.2 }); assert.equal(r.status, 'COMPUTED'); texts.push(...r.notes, ...r.checks.map(c => c.label), ...r.checks.filter(c => c.reason).map(c => c.reason), ...r.detail.map(d => d.label))
  }
  texts.push(adhesiveAnchor.title, adhesiveAnchor.scope, adhesiveAnchor.basis, ...adhesiveAnchor.sections.flatMap(s => [s.title, ...s.fields.flatMap(f => [f.label, ...(f.options ?? []).map(o => [o[1], o[2]])])]))
  for (const t of texts) { assert.ok(Array.isArray(t) && t.length === 2 && t[0] && t[1], JSON.stringify(t)); assert.ok(!/—/.test(t.join(' ')), t[1]); assert.ok(!/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(t[1]), t[1]) }
})
