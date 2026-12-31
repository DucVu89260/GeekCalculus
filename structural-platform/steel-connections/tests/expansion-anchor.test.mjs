/** Post-installed expansion anchors against hand calculations to ACI 318-19 Chapter 17 (SI form). */
import assert from 'node:assert/strict'
import test from 'node:test'
import { compute, defaults, toInput, write } from '../modules/base.mjs'
import { expansionAnchor } from '../modules/bases.mjs'
import { ANCHOR_PRODUCTS, CONCRETE_TCVN, productValues, spacingAt } from '../modules/anchor-products.mjs'

const near = (value, expected, what, tolerance = 1e-3) => assert.ok(Math.abs(value / expected - 1) <= tolerance, `${what}: ${value} against ${expected}`)
// Manual input without product data: M16 8.8, h_ef 100, pullout stated as not governing.
const MANUAL = { 'rod.product': '', 'rod.type': 'TORQUE', 'rod.d': 16, 'rod.Ase': 0, 'rod.Nsa': 0, 'rod.fy': 640, 'rod.fu': 800, 'rod.ductile': true, 'rod.hef': 100, 'rod.category': '1', 'rod.Npcr': 0, 'rod.Npun': 0, 'rod.fcp': 17.2, 'rod.ncr': 0.5, 'rod.nun': 0.5, 'rod.noPullout': true, 'rod.Vsa': 0, 'rod.kc': 7, 'rod.kuncr': 0, 'rod.sleeve': false, 'rod.cac': 0 }
function run(change = {}, load = { N: 20, V: 10 }, method = 'LRFD', base = MANUAL) {
  const form = defaults(expansionAnchor); form.method = method; form.cases = [load]; for (const [k, v] of Object.entries({ ...base, ...change })) write(form, k, v)
  return compute(expansionAnchor, form)
}
function solve(change, load, method, base) {
  const r = run(change, load, method, base); assert.equal(r.status, 'COMPUTED'); return { r, at: id => { const c = r.checks.find(k => k.id === id); assert.ok(c, id); return c }, has: id => r.checks.some(k => k.id === id), rule: id => r.detail.find(d => d.id === id) }
}

test('2 × 2 M16 group in cracked concrete: steel, breakout, shear', () => {
  const { at, has } = solve()
  // Steel: 157 mm² · 800 MPa, φ = 0.75 in tension and 0.65 · 0.6 in shear.
  near(at('aciSteel').capacity, 0.75 * 157 * 800, 'steel tension'); near(at('aciShear').capacity, 0.65 * 0.6 * 157 * 800, 'steel shear')
  // Breakout: A_Nc = (150 + 150 + 150)², A_Nco = 9 · 100², N_b = 7√25 · 100^1.5, category 1.
  near(at('breakout').capacity, 0.65 * 450 ** 2 / 90000 * 7 * 5 * 1000, 'tension breakout')
  // Shear breakout of the front row: c_a1 = 200, width 200 + 150 + 200, depth min(300; h_a = 300), ψ_ed = 0.9.
  const Vb = Math.min(0.6 * (100 / 16) ** 0.2 * 4, 3.7) * 5 * 200 ** 1.5
  near(at('shearBreakout').capacity, 0.7 * 550 * 300 / (4.5 * 200 ** 2) * 0.9 * Vb, 'shear breakout')
  // Pryout: k_cp = 2 on the breakout strength of the whole group.
  near(at('pryout').capacity, 0.7 * 2 * 450 ** 2 / 90000 * 35000, 'pryout')
  assert.equal(has('pullout'), false); assert.equal(has('blowout'), false)
  near(at('anchorInteraction').ratio, (at('breakout').ratio + at('shearBreakoutBack').ratio) / 1.2, 'interaction')
})

test('one anchor near an edge in uncracked concrete: splitting factor and category', () => {
  const { at } = solve({ nx: 1, ny: 1, cx1: 120, cx2: 400, cy1: 400, cy2: 400, 'conc.cracked': false, 'rod.category': '2', 'conc.h': 400 }, { N: 5, V: 0 })
  // ψ_ed = 0.7 + 0.3 · 120/150, ψ_c = 1.4, c_ac = 4h_ef = 400: ψ_cp = max(120; 150)/400.
  near(at('breakout').capacity, 0.55 * (120 + 150) * 300 / 90000 * 0.94 * 1.4 * 0.375 * 35000, 'breakout with splitting')
  // A product value of c_ac replaces 4h_ef; at c_ac ≤ c_a,min the factor is 1.
  near(solve({ nx: 1, ny: 1, cx1: 120, cx2: 400, cy1: 400, cy2: 400, 'conc.cracked': false, 'rod.cac': 120, 'conc.h': 400 }, { N: 5, V: 0 }).at('breakout').capacity, 0.65 * 0.9 * 0.94 * 1.4 * 35000, 'c_ac from the product')
  // Cracked concrete: no splitting factor and ψ_c = 1.
  near(solve({ nx: 1, ny: 1, cx1: 120, cx2: 400, cy1: 400, cy2: 400, 'conc.h': 400 }, { N: 5, V: 0 }).at('breakout').capacity, 0.65 * 0.9 * 0.94 * 35000, 'cracked')
})

test('product data: pullout, steel shear, area, brittle steel, k_c', () => {
  near(solve({ 'rod.Npcr': 20, 'conc.fc': 30 }).at('pullout').capacity, 0.65 * 20000 * Math.sqrt(30 / 17.2), 'pullout')
  assert.equal(solve({ 'rod.Npun': 20 }).has('pullout'), false) // the uncracked value is not used in cracked concrete
  near(solve({ 'rod.Npun': 25, 'conc.cracked': false }).at('pullout').capacity, 0.65 * 25000 * Math.sqrt(25 / 17.2), 'pullout, uncracked')
  near(solve({ 'rod.Vsa': 40, 'rod.ductile': false }).at('aciShear').capacity, 0.6 * 40000, 'product V_sa, brittle')
  near(solve({ 'rod.Ase': 120, 'rod.ductile': false }).at('aciSteel').capacity, 0.65 * 120 * 800, 'product A_se, brittle')
  near(solve({ 'rod.fy': 400, 'rod.fu': 800 }).at('aciSteel').capacity, 0.75 * 157 * 760, 'f_uta ≤ 1.9 f_ya')
  near(solve({ 'rod.kc': 8.5 }).at('breakout').capacity, 0.65 * 2.25 * 8.5 * 5000, 'k_c of the product')
  near(solve({ 'rod.Nsa': 100 }).at('aciSteel').capacity, 0.75 * 100000, 'product N_sa')
  near(solve({ 'rod.category': '3' }).at('breakout').capacity, 0.45 * 2.25 * 35000, 'category 3')
})

test('ASD forces are raised to strength level; moment loads the far row', () => {
  const lrfd = solve(); const asd = solve({}, { N: 20, V: 10 }, 'ASD')
  near(asd.at('breakout').ratio, 1.5 * lrfd.at('breakout').ratio, 'ASD factor'); near(asd.at('breakout').capacity, lrfd.at('breakout').capacity, 'same φN_n')
  // M = 3 kN·m on two rows 150 apart: ± 3000/150/2 = ±10 kN per anchor; with N = 8 kN (2 each) one row carries 12, the other −8.
  const m = solve({}, { N: 8, V: 0, M: 3 }); near(m.at('aciSteel').demand, 12000, 'largest anchor'); near(m.at('breakout').demand, 24000, 'tension of the pulled row')
  // The pulled row alone: A_Nc = (150 + 150) · 450 where the other row is 150 behind it (c = 200 + 150 > 1.5h_ef).
  near(m.at('breakout').capacity, 0.65 * 300 * 450 / 90000 * 35000, 'breakout of one row')
})

test('installation limits without product data', () => {
  const ok = solve(); for (const id of ['spacing', 'edge', 'embed']) assert.equal(ok.rule(id).status, 'PASS', id)
  assert.equal(solve({ sx: 90 }).rule('spacing').status, 'FAIL') // 6d_a = 96
  assert.equal(solve({ cx1: 120 }).rule('edge').status, 'FAIL'); assert.equal(solve({ cx1: 130 }).rule('edge').status, 'PASS') // 8d_a = 128
  assert.equal(solve({ cx1: 150, 'rod.type': 'DISP' }).rule('edge').status, 'FAIL') // 10d_a = 160
  assert.equal(solve({ 'conc.h': 140 }).rule('embed').status, 'FAIL'); assert.equal(solve({ 'conc.h': 150 }).rule('embed').status, 'PASS') // max(2h/3; h − 100)
})

test('review findings: splitting factor, f\'c limit, sleeve, uncracked k_c, moment sign, single row, pullout', () => {
  const one = { nx: 1, ny: 1, cx1: 100, cx2: 400, cy1: 400, cy2: 400, 'conc.cracked': false, 'conc.h': 400 }
  // ψ_cp,N never exceeds 1: c_ac = 120 < 1.5h_ef with c_a,min = 100. A_Nc = 250 · 300, ψ_ed = 0.9.
  near(solve({ ...one, 'rod.cac': 120 }, { N: 5, V: 0 }).at('breakout').capacity, 0.65 * 250 * 300 / 90000 * 0.9 * 1.4 * 35000, 'ψ_cp ≤ 1')
  // Three edges within 1.5h_ef reduce h_ef to 40 for the breakout, but ψ_cp,N keeps the actual h_ef: 150/400.
  const three = solve({ nx: 1, ny: 1, cx1: 60, cx2: 60, cy1: 60, cy2: 400, 'conc.cracked': false, 'conc.h': 400 }, { N: 5, V: 0 }).at('breakout')
  near(three.capacity, 0.65 * (120 * 120) / (9 * 40 ** 2) * 1 * 1.4 * 0.375 * 7 * 5 * 40 ** 1.5, 'ψ_cp with the actual h_ef')
  // f'c above 55 MPa is taken as 55 MPa.
  near(solve({ 'conc.fc': 80 }).at('breakout').capacity, 0.65 * 2.25 * 7 * Math.sqrt(55) * 1000, "f'c limit")
  // Distance sleeve: l_e = 2d_a.
  near(solve({ 'rod.sleeve': true, 'rod.Ase': 157 }).at('shearBreakout').capacity, 0.7 * 550 * 300 / (4.5 * 200 ** 2) * 0.9 * 0.6 * 2 ** 0.2 * 4 * 5 * 200 ** 1.5, 'l_e = 2d_a')
  // Uncracked: a product k_uncr comes with ψ_c,N = 1; without it k_c = 7 with ψ_c,N = 1.4.
  near(solve({ 'conc.cracked': false, 'rod.kuncr': 10, cx1: 500, cx2: 500, cy1: 500, cy2: 500 }).at('breakout').capacity, 0.65 * 2.25 * 10 * 5000, 'k_uncr'); near(solve({ 'conc.cracked': false, cx1: 500, cx2: 500, cy1: 500, cy2: 500 }).at('breakout').capacity, 0.65 * 2.25 * 9.8 * 5000, '7 · 1.4')
  // The sign of M chooses the pulled row: +M the row at cx1, −M the row at cx2 = 130 (A_Nc = 280 · 450, ψ_ed = 0.7 + 0.3 · 130/150).
  const edges = { cx1: 400, cx2: 130 }; near(solve(edges, { N: 0, V: 0, M: 3 }).at('breakout').capacity, 0.65 * 300 * 450 / 90000 * 35000, '+M'); near(solve(edges, { N: 0, V: 0, M: -3 }).at('breakout').capacity, 0.65 * 280 * 450 / 90000 * 0.96 * 35000, '−M')
  // One row cannot carry a moment: the other checks are still rated and the result asks for a separate check.
  const single = run({ nx: 1 }, { N: 5, V: 0, M: 1 }); assert.equal(single.status, 'COMPUTED'); assert.equal(single.verdict, 'REVIEW'); assert.ok(single.checks.some(k => k.id === 'moment' && k.status === 'REVIEW')); assert.ok(single.checks.some(k => k.id === 'breakout'))
  // No pullout value and no statement that it does not govern: no verdict of OK.
  assert.equal(run({ 'rod.noPullout': false }).verdict, 'REVIEW'); assert.equal(run().verdict, 'PASS')
  // A single anchor has no spacing rule.
  assert.equal(solve({ nx: 1, ny: 1 }).rule('spacing'), undefined)
})

test('product library: fills the form, installation limits and pullout normalisation', () => {
  assert.equal(new Set(ANCHOR_PRODUCTS.map(p => p.key)).size, ANCHOR_PRODUCTS.length)
  for (const p of ANCHOR_PRODUCTS) { const r = run({}, { N: 1, V: 1 }, 'LRFD', { 'rod.product': p.key, ...productValues(p.key), 'conc.cracked': !p.uncrackedOnly, 'conc.h': 400, cx1: 400, cx2: 400, cy1: 400, cy2: 400, sx: 400, sy: 400 }); assert.equal(r.status, 'COMPUTED', p.key); assert.equal(r.verdict, 'PASS', p.key) }
  // Default: Hilti HSL-3 M16 (ESR-1545): N_sa 125.4 kN, V_sa 118.8 kN, k_cr = 24, sleeve anchor (l_e = 2d_a = 48).
  const d = solve({}, { N: 40, V: 12 }, 'LRFD', {}); near(d.at('aciSteel').capacity, 0.75 * 125400, 'HSL-3 steel'); near(d.at('aciShear').capacity, 0.65 * 118800, 'HSL-3 shear'); near(d.at('breakout').capacity, 0.65 * 2.25 * 10 * 5000, 'HSL-3 breakout')
  // k_c is the SI coefficient: no product may carry an inch-pound value (17 to 27).
  for (const p of ANCHOR_PRODUCTS) assert.ok(p.kc >= 7 && p.kc <= 10 && p.kuncr <= 11.3, p.key)
  near(d.at('shearBreakout').capacity, 0.7 * 550 * 300 / (4.5 * 200 ** 2) * 0.9 * 0.6 * 2 ** 0.2 * Math.sqrt(24) * 5 * 200 ** 1.5, 'HSL-3 shear breakout'); assert.equal(d.r.verdict, 'PASS')
  for (const id of ['edge', 'spacing', 'thick', 'fcMin']) assert.equal(d.rule(id).status, 'PASS', id); assert.equal(d.rule('embed'), undefined)
  // Its pairs (c 120, s 320) and (c 200, s 100): at c = 160 the spacing must reach 210.
  const hsl = ANCHOR_PRODUCTS.find(p => p.key === 'HSL3-M16'); near(spacingAt(hsl, 160), 210, 'interpolated spacing'); assert.equal(spacingAt(hsl, 100), Infinity); assert.equal(spacingAt(hsl, 300), 100)
  const tight = solve({ cx1: 160 }, { N: 40, V: 12 }, 'LRFD', {}); assert.equal(tight.rule('spacing').status, 'FAIL'); near(tight.rule('spacing').limit, 210, 'required spacing')
  assert.equal(solve({ 'conc.h': 190 }, { N: 40, V: 12 }, 'LRFD', {}).rule('thick').status, 'FAIL'); assert.equal(solve({ cx1: 110 }, { N: 40, V: 12 }, 'LRFD', {}).rule('edge').status, 'FAIL')
  // Kwik Bolt TZ2 5/8 at h_ef 102 in uncracked concrete (ESR-4266): N_p,uncr = 40 kN at 17.2 MPa with n = 0.5, k_uncr = 24.
  const kb = 'KBTZ2-5/8"-102'; const u = solve({ 'conc.cracked': false, 'conc.fc': 30, cx1: 400, cx2: 400, cy1: 400, cy2: 400 }, { N: 20, V: 0 }, 'LRFD', { 'rod.product': kb, ...productValues(kb) })
  near(u.at('pullout').capacity, 0.65 * 40000 * (30 / 17.2) ** 0.5, 'KB-TZ2 pullout'); near(u.at('breakout').capacity, 0.65 * (150 + 306) ** 2 / (9 * 102 ** 2) * 10 * Math.sqrt(30) * 102 ** 1.5, 'KB-TZ2 breakout')
  // Its exponent differs by size: 3/8 at h_ef 64 has n_uncr = 0.35.
  const kb3 = 'KBTZ2-3/8"-64'; near(solve({ 'conc.cracked': false, 'conc.fc': 30, 'conc.h': 400, cx1: 400, cx2: 400, cy1: 400, cy2: 400 }, { N: 5, V: 0 }, 'LRFD', { 'rod.product': kb3, ...productValues(kb3) }).at('pullout').capacity, 0.65 * 18600 * (30 / 17.2) ** 0.35, 'exponent 0.35')
  // Hilti HSA M16 at h_ef 80 (ETA-11/0374): uncracked only, N_Rk,p = 35.2 kN at C20/25 raised by at most 1.55, steel N_Rk,s = 82.6 kN with φ for a steel that is not ductile.
  const hsa = { 'rod.product': 'HSA-M16-80', ...productValues('HSA-M16-80') }; const wide = { cx1: 400, cx2: 400, cy1: 400, cy2: 400 }
  const h = solve({ ...wide, 'conc.cracked': false, 'conc.fc': 30 }, { N: 20, V: 10 }, 'LRFD', hsa); near(h.at('pullout').capacity, 0.65 * 35200 * Math.sqrt(30 / 20), 'HSA pullout'); near(h.at('aciSteel').capacity, 0.65 * 82600, 'HSA steel'); near(h.at('aciShear').capacity, 0.6 * 51000, 'HSA shear')
  near(solve({ ...wide, 'conc.cracked': false, 'conc.fc': 55 }, { N: 20, V: 10 }, 'LRFD', hsa).at('pullout').capacity, 0.65 * 35200 * 1.55, 'HSA pullout cap')
  assert.ok(h.r.notes.some(n => /EN 1992-4/.test(n[1]))); const cracked = run({ ...wide }, { N: 20, V: 10 }, 'LRFD', hsa); assert.equal(cracked.verdict, 'REVIEW'); assert.ok(cracked.checks.some(k => k.id === 'crackedProduct'))
  // An edited value is reported.
  assert.ok(solve({ 'rod.fu': 700 }, { N: 40, V: 12 }, 'LRFD', {}).r.notes.some(n => /changed from the library: f_\{uta\}/.test(n[1]))); assert.ok(!d.r.notes.some(n => /changed from the library/.test(n[1])))
  // A hidden field left empty is not an edit (c_ac is hidden in cracked concrete).
  assert.ok(!solve({ 'rod.cac': null }, { N: 40, V: 12 }, 'LRFD', {}).r.notes.some(n => /changed from the library/.test(n[1])))
  // Another diameter or embedment is no longer that product: the general limits of 17.9 return, with the embedment rule.
  const other = solve({ 'rod.hef': 250, 'conc.h': 200 }, { N: 40, V: 12 }, 'LRFD', {}); assert.equal(other.rule('embed').status, 'FAIL'); assert.equal(other.rule('thick'), undefined); assert.ok(other.r.notes.some(n => /no longer apply/.test(n[1])))
  // ETA product near an edge: splitting on the area set by c_cr,sp = 100. A = 135 · 200, N⁰ = min(16 kN; cone), ψ_s = 0.7 + 0.3 · 35/100.
  const m8 = { 'rod.product': 'HSA-M8-70', ...productValues('HSA-M8-70') }; const edge = solve({ nx: 1, ny: 1, cx1: 35, cx2: 400, cy1: 400, cy2: 400, 'conc.cracked': false, 'conc.fc': 20, 'conc.h': 120 }, { N: 2, V: 1 }, 'LRFD', m8)
  near(edge.at('splitting').capacity, 0.65 * 16000 * 135 * 200 / 40000 * 0.805, 'ETA splitting'); assert.ok(edge.at('splitting').capacity < edge.at('breakout').capacity)
  // Pryout takes the lower of k_8 of the ETA and k_cp of ACI: 2 for M8 at h_ef 70, and 1 for M8 at h_ef 40 (k_8 = 1.5, h_ef < 65). Concrete below C20/25 is outside the ETA.
  near(edge.at('pryout').capacity / 0.7, 2 * edge.at('breakout').capacity / 0.65, 'k_cp = 2'); const m840 = { 'rod.product': 'HSA-M8-40', ...productValues('HSA-M8-40') }; const shallow = solve({ nx: 1, ny: 1, ...wide, 'conc.cracked': false }, { N: 2, V: 1 }, 'LRFD', m840); near(shallow.at('pryout').capacity / 0.7, shallow.at('breakout').capacity / 0.65, 'k_cp = 1')
  assert.deepEqual(ANCHOR_PRODUCTS.filter(p => p.key.startsWith('HSA-')).map(p => p.k8), [1, 2, 1.5, 2, 2.4, 2.4, 2.4, 2, 2, 2, 2.9, 2.9, 2.9, 2, 3.5, 3.5]); assert.equal(edge.rule('fcRange').status, 'PASS')
  assert.equal(solve({ ...wide, 'conc.cracked': false, 'conc.fc': 18 }, { N: 5, V: 1 }, 'LRFD', hsa).rule('fcRange').status, 'FAIL')
  // Switching to manual input keeps the filled cap on the pullout rise.
  near(solve({ ...wide, 'rod.product': '', 'conc.cracked': false, 'conc.fc': 55 }, { N: 20, V: 10 }, 'LRFD', hsa).at('pullout').capacity, 0.65 * 35200 * 1.55, 'cap kept')
  // A diameter that is not an ISO size needs the area of the product.
  assert.deepEqual(run({ 'rod.d': 15.9 }).missing, ['rod.Ase']); assert.deepEqual(run({ 'rod.sleeve': true }).missing, ['rod.Ase']); assert.equal(run({ 'rod.d': 15.9, 'rod.Nsa': 78, 'rod.Vsa': 45.6 }).status, 'COMPUTED')
  // A form built without library fill is manual input with the plain defaults.
  const plain = defaults(expansionAnchor, false); assert.equal(plain.rod.product, ''); assert.equal(plain.rod.Nsa, 0); assert.equal(plain.rod.noPullout, false); assert.equal(defaults(expansionAnchor).rod.Nsa, 125.4)
})

test('TCVN 5574:2018 concrete classes to f\'c', () => {
  const fc = Object.fromEntries(CONCRETE_TCVN.map(c => [c.key, c.fc]))
  assert.deepEqual([fc.B15, fc.B20, fc['B22.5'], fc.B25, fc.B30, fc.B35, fc.B40, fc.B45, fc.B50, fc.B60], [12, 16, 18, 20, 24, 28, 32, 35, 40, 48])
  assert.deepEqual([fc.M200, fc.M250, fc.M300, fc.M350, fc.M400, fc.M450, fc.M500, fc.M600], [12, 15.3, 18, 20, 24, 27.5, 30.5, 35])
  const field = expansionAnchor.sections[1].fields.find(f => f.key === 'conc.class'); assert.deepEqual(field.fill('B30'), { 'conc.fc': 24 }); assert.equal(field.fill(''), null)
  const b = solve({ 'conc.class': 'B30', 'conc.fc': 24 }); near(b.at('breakout').capacity, 0.65 * 2.25 * 7 * Math.sqrt(24) * 1000, 'B30'); assert.ok(b.r.notes.some(n => /0\.8B/.test(n[1])))
  assert.ok(solve({ 'conc.class': 'B30', 'conc.fc': 28 }).r.notes.some(n => /differs from the converted value/.test(n[1])))
  // B15 and B20 convert to less than the 17 MPa of structural concrete.
  assert.equal(solve({ 'conc.class': 'B20', 'conc.fc': 16 }).rule('fcMin').status, 'FAIL'); assert.equal(solve().rule('fcMin').status, 'PASS')
})

test('sign of V, printed demand, input limits and figure', () => {
  // c_x2 = 130, V = −10 kN, h_ef 100: c_a1 = 130, b = 195 + 150 + 195 = 540, depth 195: A_Vc = 105 300, A_Vco = 4.5 · 130² = 76 050, ψ_ed = 1 (200 ≥ 195);
  // V_b = 0.6 · (100/16)^0.2 · 4 · 5 · 130^1.5 = 25 662 N; φV_cbg = 0.7 · 1.3846 · V_b.
  const Vb = 0.6 * (100 / 16) ** 0.2 * 4 * 5 * 130 ** 1.5
  for (const method of ['LRFD', 'ASD']) {
    const neg = solve({ cx2: 130 }, { N: 20, V: -10 }, method); const mirror = solve({ cx1: 130 }, { N: 20, V: 10 }, method)
    near(neg.at('shearBreakout').capacity, 0.7 * 105300 / 76050 * Vb, 'towards c_x2'); for (const c of neg.r.checks) near(c.ratio, mirror.at(c.id).ratio, c.id)
    near(solve({ cx2: 130 }, { N: 20, V: 10 }, method).at('shearBreakout').capacity, solve().at('shearBreakout').capacity, 'positive V keeps c_x1')
  }
  const steel = solve({}, { N: 20, V: 10 }, 'ASD').at('aciSteel'); near(steel.steps.find(s => s.label === 'r_{t,u}').value, steel.demand, 'r_t,u'); near(steel.demand, 7500, '1.5 · 20/4')
  assert.ok(!/ạ|ớ|ị/.test(JSON.stringify(solve({ 'rod.Npcr': 20, 'rod.pmax': 1.1 }).at('pullout').steps.find(s => s.label === 'N_{pn}'))))
  assert.deepEqual(run({ sx: 10 }).missing, ['sx']); assert.deepEqual(run({ 'rod.Ase': 500 }).missing, ['rod.Ase']); assert.deepEqual(run({ factor: 0.5 }, undefined, 'ASD').missing, ['factor'])
  assert.equal(solve().rule('fcMin').unit, 'MPa')
  // An inch-pound k_c in the SI formula is reported; SI values are not.
  assert.ok(solve({ 'rod.kc': 24 }).r.notes.some(n => /above every value of the SI form/.test(n[1]))); assert.ok(!solve({ 'rod.kc': 10 }).r.notes.some(n => /SI form/.test(n[1])))
  const f = defaults(expansionAnchor); Object.assign(f, { cx1: 210, cx2: 260, cy1: 140, cy2: 230, sx: 180, sy: 120 }); const texts = expansionAnchor.figure(toInput(expansionAnchor, f), null, false).shapes.filter(s => s[0] === 'text').map(s => s[2])
  for (const t of ['cx1 = 210', 'cx2 = 260', '140', '230', '180', '120', 'ha = 300', 'hef = 100']) assert.ok(texts.includes(t), t)
})
