/**
 * Adhesive (bonded) anchors: threaded rod or reinforcing bar in an injected adhesive, ACI 318-19 Chapter 17 (SI form).
 * Group nx × ny under N, V along x and M in the x plane, with the layout and conventions of the expansion anchors of bases.mjs.
 *
 * Product library. Only values read in the public evaluation reports are stored; every filled value stays editable.
 *  - Hilti HIT-RE 500 V3 with metric threaded rod: ICC-ES ESR-3814 (reissued 01/2025; copy of the ICC-ES site read on
 *    2026-12-07, which shows a revision of 11/2026 for a supplement), Table 19 (bond, hammer-drilled holes, dry and
 *    water-saturated concrete, temperature range A), Table 15 (breakout, spacing, edge) and Section 4.1.10 (c_ac).
 *    The cracked bond stresses of an earlier build of this file (8.8 to 8.4 MPa) are not in that report and were replaced.
 *  - Hilti HIT-HY 200 V3 with metric threaded rod: ICC-ES ESR-4868 (reissued 11/2024), Table 21 (bond, as above) and Table 18.
 * The reports were read as published text through a text extraction (two separate readings of Table 19 of ESR-3814 gave
 * the same numbers), MPa against the psi printed beside them; they were not compared with a printed copy. Left out because not read reliably: hole diameters d_0, steel data of the rods,
 * temperature ranges B and C, water-filled and submerged holes, core-drilled holes, reinforcing bars, HIT-Z rods,
 * seismic factors α_N,seis, and HIT-HY 200 of ESR-3187 (the report could not be opened).
 * Table 17.6.5.2.5, 17.6.5, 17.5.2.2, 17.3.3, 17.9.2 and 17.9.5 were compared with the original ACI 318-19.
 */
import { given, limit, step } from '../engine/core.mjs'
import * as A from '../engine/anchors.mjs'
import * as F from './base.mjs'
import { CATEGORY_PHI, ISO_AREA, anchorShear, checkPart, factorField, groupTension, groutStep, postInstalled, raised, ratioOf, strengthLevel, wholeGroup, worstPart } from './bases.mjs'
import { CONCRETE_TCVN, concreteOf } from './anchor-products.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { hexagon, prism } from './models3d.mjs'
const { num, zero, pick, tick, show, fit } = F

const ESR3814 = 'ICC-ES ESR-3814'; const ESR4868 = 'ICC-ES ESR-4868'
/** Tensile stress areas of ISO threads, mm²; M27 and M30 added to the sizes of bases.mjs (ISO 898-1). */
const AREA = { ...ISO_AREA, 27: 459, 30: 561 }

// d: [h_ef,min, h_ef,max, τ_k,cr, τ_k,uncr] in mm and MPa at f'c = 17.2 MPa, temperature range A, dry and water-saturated concrete.
// ESR-3814 (01/2025) Table 19. psi printed beside: cracked 1525 1535 1550 1520 1465 1380 1350 1320, uncracked 2420 2370 2320 2210 2100 2000 1920 1840.
const RE500V3 = { 8: [60, 160, 10.5, 16.7], 10: [60, 200, 10.6, 16.3], 12: [70, 240, 10.7, 16.0], 16: [80, 320, 10.5, 15.2], 20: [90, 400, 10.1, 14.5], 24: [100, 480, 9.5, 13.8], 27: [110, 540, 9.3, 13.2], 30: [120, 600, 9.1, 12.7] }
// ESR-4868 Table 21. psi printed beside: cracked 1055 1105 1170 1270 1305 1340 1365, uncracked 2220 for every size.
const HY200V3 = { 10: [60, 200, 7.3, 15.3], 12: [70, 240, 7.6, 15.3], 16: [80, 320, 8.1, 15.3], 20: [90, 400, 8.8, 15.3], 24: [96, 480, 9.0, 15.3], 27: [108, 540, 9.2, 15.3], 30: [120, 600, 9.4, 15.3] }
/**
 * Common to both reports (ESR-3814 Tables 15 and 19, ESR-4868 Tables 18 and 21): k_c,cr = 7.1 and k_c,uncr = 10 (SI),
 * s_min = 5d (40 to 150 mm for M8 to M30), c_min = 5d, h_min = h_ef + 30 mm or h_ef + 2d_0, anchor category 1 with
 * φ = 0.65 in dry and in water-saturated concrete, bond stress raised by (f'c/17.2)^n up to 55 MPa:
 * n = 0.15 cracked and 0.25 uncracked for HIT-RE 500 V3, n = 0.1 for HIT-HY 200 V3.
 * `cap`: τ_k,uncr in the critical edge distance need not exceed k_uncr√(h_ef f'c)/(π d_a); read in ESR-4868 4.1.10.2 and
 * in ESR-3814 4.1.10, so it applies to both families.
 */
const family = (code, name, source, rows, ncr, nun, cap) => Object.entries(rows).map(([d, [hefmin, hefmax, tcr, tun]]) => ({
  key: `${code}-M${d}`, name: `${name} + M${d}`, source, d: Number(d), hefmin, hefmax, tcr, tun, smin: 5 * d, cmin: 5 * d, kc: 7.1, kuncr: 10, category: '1', categoryWet: '1', fcp: 17.2, ncr, nun, cap }))
export const ADHESIVE_PRODUCTS = [...family('RE500V3', 'Hilti HIT-RE 500 V3', ESR3814, RE500V3, 0.15, 0.25, true), ...family('HY200V3', 'Hilti HIT-HY 200 V3', ESR4868, HY200V3, 0.1, 0.1, true)]
export const adhesiveProductOf = key => ADHESIVE_PRODUCTS.find(p => p.key === key) ?? null
/** Form values that a product fills. The embedment, the hole diameter and the steel of the rod stay as entered. */
const PRODUCT_FIELDS = ['d', 'tcr', 'tun', 'fcp', 'ncr', 'nun', 'kc', 'kuncr', 'category', 'categoryWet']
/** "No product" takes the product factors of the breakout back to the values of ACI 318-19 17.6.2.2.1 and 17.6.2.5.1. */
export const NO_PRODUCT = { 'rod.kc': 7, 'rod.kuncr': 0, 'rod.cac': 0 }
export const adhesiveValues = key => { const p = adhesiveProductOf(key); return p ? { 'rod.element': 'ROD', 'rod.cac': 0, ...Object.fromEntries(PRODUCT_FIELDS.map(k => [`rod.${k}`, p[k]])) } : key === '' ? { ...NO_PRODUCT } : null }

/** ACI 318-19 Table 17.6.5.2.5: minimum characteristic bond stresses, MPa (200, 650, 300 and 1000 psi). */
export const BOND_TABLE = { OUT: { cr: 1.4, un: 4.5 }, IN: { cr: 2.1, un: 7.0 } }
const SUSTAINED = 0.4 // footnote of the table where the design includes sustained tension

const own = f => f.rod.product !== '' || f.rod.env === 'OWN'
const fieldOf = key => adhesiveAnchor.sections.flatMap(s => s.fields).find(f => f.key === key)
const CATEGORIES = [['1', 'Cấp 1', 'Category 1'], ['2', 'Cấp 2', 'Category 2'], ['3', 'Cấp 3', 'Category 3']]

/**
 * Bond strength in tension of a group, 17.6.5. x and y: { a, n, s, b } = edge, anchors, spacing, opposite edge.
 * tau: bond stress of the state of the concrete; tauU: τ_uncr for the projected distance c_Na.
 */
export function bondTension({ x, y, d, hef, tau, tauU, cracked = true, e = 0, cac = 0, phi = 0.65, lead = [] }, label = ['Phá hoại bám dính do kéo', 'Bond failure in tension']) {
  const n = x.n * y.n; const cNa = 10 * d * Math.sqrt(tauU / 7.6); const span = q => A.reach(q.a, q.n, q.s, q.b, cNa / 1.5); const Lx = span(x); const Ly = span(y)
  const Ao = 4 * cNa * cNa; const area = Math.min(n * Ao, Lx * Ly); const c = Math.min(x.a, x.b, y.a, y.b)
  const Nba = tau * Math.PI * d * hef; const ec = 1 / (1 + e / cNa); const ed = c >= cNa ? 1 : 0.7 + 0.3 * c / cNa
  const cp = !cracked && cac > 0 && c < cac ? Math.min(1, Math.max(c / cac, cNa / cac)) : 1
  const Rn = area / Ao * ec * ed * cp * Nba; const sym = n > 1 ? 'N_{ag}' : 'N_{a}'
  const steps = [...lead,
    step('c_{Na}', '10d_{a}√(τ_{uncr}/7.6)', '10 · [d] · √([t] / 7.6)', { d, t: tauU }, cNa, 'mm', 'ACI 318-19 Eq. 17.6.5.1.2b'),
    step('A_{Na}', 'L_{x}L_{y} ≤ nA_{Nao}', 'min([x] · [y] ; [n] · 4 · [c]^{2})', { x: Lx, y: Ly, n, c: cNa }, area, 'mm²', 'ACI 318-19 17.6.5.1'),
    step('A_{Nao}', '(2c_{Na})^{2}', '(2 · [c])^{2}', { c: cNa }, Ao, 'mm²', 'ACI 318-19 Eq. 17.6.5.1.2a'),
    step('N_{ba}', 'λ_{a}τπd_{a}h_{ef}', '1 · [t] · π · [d] · [h]', { t: tau, d, h: hef }, Nba, 'kN', 'ACI 318-19 Eq. 17.6.5.2.1'),
    step('ψ_{ec,Na}', "1/(1 + e'_{N}/c_{Na})", '1 / (1 + [e] / [c])', { e, c: cNa }, ec, '', 'ACI 318-19 17.6.5.3'),
    step('ψ_{ed,Na}', '0.7 + 0.3c_{a,min}/c_{Na} ≤ 1', 'min(1 ; 0.7 + 0.3 · [c] / [n])', { c, n: cNa }, ed, '', 'ACI 318-19 17.6.5.4'),
    !cracked && cac > 0 ? step('ψ_{cp,Na}', 'max(c_{a,min}/c_{ac}; c_{Na}/c_{ac}) ≤ 1', 'min(1 ; max([c] / [cac] ; [n] / [cac]))', { c, cac, n: cNa }, cp, '', 'ACI 318-19 17.6.5.5') : given('ψ_{cp,Na}', cp, '', 'ACI 318-19 17.6.5.5'),
    step(sym, `(A_{Na}/A_{Nao})${n > 1 ? 'ψ_{ec,Na}' : ''}ψ_{ed,Na}ψ_{cp,Na}N_{ba}`, '[A] / [Ao] · [a] · [b] · [p] · [N]', { A: area, Ao, a: ec, b: ed, p: cp, N: Nba }, Rn, 'kN', n > 1 ? 'ACI 318-19 Eq. 17.6.5.1b' : 'ACI 318-19 Eq. 17.6.5.1a')]
  return { ...limit(label, Rn, phi, 'kN', 'ACI 318-19 17.6.5', steps), cNa, Nba }
}

export const adhesiveAnchor = {
  id: 'adhesive_anchor', title: ['Neo cấy hóa chất', 'Adhesive anchors'],
  scope: ['Nhóm neo cấy bằng keo (thanh ren hoặc cốt thép trong lỗ khoan bơm keo) chịu kéo N, cắt V theo phương x và mô men M trong mặt phẳng x. Ứng suất bám dính đặc trưng, cấp neo và các hệ số riêng lấy từ báo cáo đánh giá sản phẩm theo ACI 355.4, hoặc lấy giá trị tối thiểu của ACI 318-19 Bảng 17.6.5.2.5. Bản thép coi là cứng. Không gồm kháng chấn, lỗ ngập nước, bê tông nhẹ.', 'Adhesive anchors (threaded rod or reinforcing bar in a drilled hole filled with injected adhesive) under tension N, shear V along x and moment M in the x plane. Characteristic bond stress, anchor category and product factors come from the evaluation report of the product to ACI 355.4, or the minimum values of ACI 318-19 Table 17.6.5.2.5 are used. The attachment is taken as rigid. Seismic design, water-filled holes and lightweight concrete are not covered.'],
  basis: ['ACI 318-19 Chương 17 (dạng SI) cho neo dính bám lắp sau: 17.6.1, 17.6.2, 17.6.5, 17.5.2.2, 17.7, 17.8; hệ số φ khi không có cốt thép bổ sung. Số liệu sản phẩm theo ACI 355.4 (báo cáo ICC-ES).', 'ACI 318-19 Chapter 17 (SI form) for post-installed adhesive anchors: 17.6.1, 17.6.2, 17.6.5, 17.5.2.2, 17.7 and 17.8; φ factors without supplementary reinforcement. Product data to ACI 355.4 (ICC-ES reports).'],
  sections: [{ title: ['Neo', 'Anchors'], fields: [
    pick('rod.product', 'Sản phẩm (điền sẵn số liệu, vẫn sửa được)', 'Product (fills the data, still editable)', 'RE500V3-M16', [['', 'Không chọn sản phẩm', 'No product'], ...ADHESIVE_PRODUCTS.map(p => [p.key, p.name, p.name])], { fill: adhesiveValues }),
    pick('rod.env', 'Ứng suất bám dính khi không chọn sản phẩm', 'Bond stress without a product', 'OUT', [['OUT', 'ACI 318-19 Bảng 17.6.5.2.5, ngoài trời', 'ACI 318-19 Table 17.6.5.2.5, outdoor'], ['IN', 'ACI 318-19 Bảng 17.6.5.2.5, trong nhà', 'ACI 318-19 Table 17.6.5.2.5, indoor'], ['OWN', 'Nhập theo báo cáo ACI 355.4 của sản phẩm', 'Entered from the ACI 355.4 report of the product']], { show: f => f.rod.product === '' }),
    pick('rod.element', 'Thân neo', 'Anchor element', 'ROD', [['ROD', 'Thanh ren hệ mét', 'Metric threaded rod'], ['BAR', 'Cốt thép có gờ', 'Deformed reinforcing bar']]),
    num('rod.d', 'Đường kính neo d_{a}', 'Anchor diameter d_{a}', 16),
    zero('rod.Ase', 'A_{se} (mm², 0: theo ren ISO hoặc πd_{a}^{2}/4 với cốt thép)', 'A_{se} (mm², 0: ISO thread, or πd_{a}^{2}/4 for a bar)'),
    num('rod.fy', 'f_{ya} (MPa)', 'f_{ya} (MPa)', 640), num('rod.fu', 'f_{uta} (MPa)', 'f_{uta} (MPa)', 800),
    tick('rod.ductile', 'Thép neo dẻo (giãn dài ≥ 14 %, thắt tiết diện ≥ 30 %)', 'Ductile steel element (elongation ≥ 14 %, reduction of area ≥ 30 %)', false),
    num('rod.hef', 'Chiều sâu chôn hiệu quả h_{ef}', 'Effective embedment h_{ef}', 125),
    num('rod.d0', 'Đường kính lỗ khoan d_{0} (theo hướng dẫn của sản phẩm)', 'Hole diameter d_{0} (from the product instructions)', 18),
    num('rod.tcr', 'τ_{k,cr}: bám dính đặc trưng, bê tông nứt (MPa)', 'τ_{k,cr}: characteristic bond stress, cracked concrete (MPa)', 10.5, { show: f => own(f) && f.conc.cracked }),
    num('rod.tun', 'τ_{k,uncr}: bám dính đặc trưng, bê tông không nứt (MPa)', 'τ_{k,uncr}: characteristic bond stress, uncracked concrete (MPa)', 15.2, { show: own }),
    zero('rod.ncr', "Số mũ n của (f'_{c}/f_{ref}) cho τ_{k,cr} (0: không tăng)", "Exponent n of (f'_{c}/f_{ref}) for τ_{k,cr} (0: no increase)", 0, { show: f => own(f) && f.conc.cracked }),
    zero('rod.nun', "Số mũ n của (f'_{c}/f_{ref}) cho τ_{k,uncr} (0: không tăng)", "Exponent n of (f'_{c}/f_{ref}) for τ_{k,uncr} (0: no increase)", 0, { show: own }),
    num('rod.fcp', 'Cường độ bê tông tham chiếu f_{ref} của τ_{k} (MPa)', 'Reference concrete strength f_{ref} of τ_{k} (MPa)', 17.2, { show: f => own(f) && ((f.conc.cracked && f.rod.ncr > 0) || f.rod.nun > 0) }),
    pick('rod.condition', 'Bê tông khi lắp neo', 'Concrete at installation', 'DRY', [['DRY', 'Khô', 'Dry'], ['SAT', 'Bão hòa nước', 'Water-saturated']]),
    pick('rod.category', 'Cấp neo theo ACI 355.4, bê tông khô', 'Anchor category (ACI 355.4), dry concrete', '1', CATEGORIES, { show: f => f.rod.condition !== 'SAT' }),
    pick('rod.categoryWet', 'Cấp neo theo ACI 355.4, bê tông bão hòa nước', 'Anchor category (ACI 355.4), water-saturated concrete', '1', CATEGORIES, { show: f => f.rod.condition === 'SAT' }),
    num('rod.kc', 'k_{c} cho bê tông nứt, dạng SI (7 nếu không có số liệu sản phẩm)', 'k_{c} for cracked concrete, SI form (7 without product data)', 7, { show: f => f.conc.cracked }),
    zero('rod.kuncr', 'k_{c} cho bê tông không nứt theo sản phẩm, dạng SI, ψ_{c,N} = 1 (0: k_{c} = 7 với ψ_{c,N} = 1,4)', 'k_{c} for uncracked concrete from the product, SI form, ψ_{c,N} = 1 (0: k_{c} = 7 with ψ_{c,N} = 1.4)', 0, { show: f => !f.conc.cracked }),
    zero('rod.cac', 'Khoảng cách mép tới hạn c_{ac} (0: theo báo cáo sản phẩm, hoặc 2h_{ef})', 'Critical edge distance c_{ac} (0: from the product report, or 2h_{ef})', 0, { show: f => !f.conc.cracked }),
    tick('rod.grout', 'Có lớp vữa đệm dưới bản thép (V_{sa} nhân 0,80)', 'Built-up grout pad under the plate (V_{sa} times 0.80)', false),
    zero('sustained', 'Phần lực kéo dài hạn trong lực kéo của neo (0 đến 1)', 'Sustained share of the anchor tension (0 to 1)', 0.5, { max: 1 }),
    num('nx', 'Số hàng theo phương x (phương V)', 'Rows along x (direction of V)', 2, { integer: true, min: 1, max: 6 }), num('sx', 'Khoảng cách theo x', 'Spacing along x', 150, { show: f => f.nx > 1 }), num('ny', 'Số neo mỗi hàng theo y', 'Anchors per row along y', 2, { integer: true, min: 1, max: 6 }), num('sy', 'Khoảng cách theo y', 'Spacing along y', 150, { show: f => f.ny > 1 }), factorField] },
  { title: ['Bê tông', 'Concrete'], fields: [pick('conc.class', "Cấp bê tông TCVN 5574:2018 (quy đổi gần đúng sang f'_{c})", "Concrete class to TCVN 5574:2018 (approximate conversion to f'_{c})", '', [['', "Nhập f'c trực tiếp", "Enter f'c directly"], ...CONCRETE_TCVN.map(c => [c.key, `${c.name} → ${String(c.fc).replace('.', ',')} MPa`, `${c.en} → ${c.fc} MPa`])], { fill: key => { const c = concreteOf(key); return c ? { 'conc.fc': c.fc } : null } }),
    num('conc.fc', "f'_{c} mẫu trụ 150 × 300 (MPa)", "f'_{c}, 150 × 300 cylinder (MPa)", 25), num('cx1', 'Mép c_{x1} theo chiều V dương: hàng ngoài đến mép', 'Edge c_{x1} ahead of positive V: outer row to edge', 200), num('cx2', 'Mép c_{x2} phía sau (theo chiều V âm)', 'Edge c_{x2} behind (ahead of negative V)', 200), num('cy1', 'Mép bên 1', 'Side edge 1', 200), num('cy2', 'Mép bên 2', 'Side edge 2', 200), num('conc.h', 'Chiều dày cấu kiện h_{a}', 'Member thickness h_{a}', 300), tick('conc.cracked', 'Bê tông có nứt ở tải trọng sử dụng', 'Concrete cracked at service load', true)] }],
  loads: [F.LOAD.N, F.LOAD.V, F.LOAD.M], cases: [{ N: 22, V: 7 }],
  // A thread area follows from d_a only for an ISO size; the hole is wider than the anchor and shorter than the member.
  geometryErrors: i => [...(i.rod.Ase > 0 || i.rod.element === 'BAR' || AREA[i.rod.d] ? [] : ['rod.Ase']), ...(i.rod.Ase > Math.PI * i.rod.d ** 2 / 4 + 1e-6 ? ['rod.Ase'] : []), ...(i.nx > 1 && i.sx <= i.rod.d ? ['sx'] : []), ...(i.ny > 1 && i.sy <= i.rod.d ? ['sy'] : []), ...(i.method === 'ASD' && i.factor < 1 ? ['factor'] : []), ...(i.rod.hef >= i.conc.h ? ['rod.hef'] : []), ...(i.rod.d0 <= i.rod.d ? ['rod.d0'] : [])],
  run(ctx, i, load) {
    const rod = i.rod; const bar = rod.element === 'BAR'; const d = rod.d; const hef = rod.hef; const g = 'anchor'
    const Ase = rod.Ase > 0 ? rod.Ase : bar ? Math.PI * d * d / 4 : AREA[d]; const r = { d, Ase, futa: Math.min(rod.fu, 1.9 * rod.fy, 860) }; const grade = concreteOf(i.conc.class)
    // The library row governs installation limits and notes only while the anchor is still that product.
    const row = adhesiveProductOf(rod.product); const product = row && row.d === d && !bar ? row : null
    const table = !row && rod.env !== 'OWN' ? rod.env === 'IN' ? 'IN' : 'OUT' : null; const wet = rod.condition === 'SAT'
    const phiC = CATEGORY_PHI[wet ? rod.categoryWet : rod.category] ?? 0.45; const cracked = i.conc.cracked; const fc = Math.min(i.conc.fc, 55); const conc = { ...i.conc, fc, grout: 0 }
    const share = Math.min(1, Math.max(0, i.sustained || 0))
    // Bond stress of the state of the concrete, and τ_uncr for c_Na.
    const where = product ? `${product.source}` : table ? 'ACI 318-19 Table 17.6.5.2.5' : 'ACI 355.4'; const bondLead = []; let tau; let tauU; let tauLow = 0
    if (table) {
      // Sustained tension: the footnote of the table multiplies τ_cr and τ_uncr by 0.4. A smaller τ_uncr shortens c_Na, which
      // may raise or lower N_a (A_Na/A_Nao and ψ_ed,Na rise, ψ_cp,Na falls), so both values of c_Na are tried: see bondOf.
      const t = BOND_TABLE[table]; const base = cracked ? t.cr : t.un; const k = share > 0 ? SUSTAINED : 1; tau = k * base; tauU = t.un; if (k < 1) tauLow = k * t.un
      bondLead.push(given(cracked ? 'τ_{cr}' : 'τ_{uncr}', base, 'MPa', where, [table === 'IN' ? 'giá trị tối thiểu, trong nhà' : 'giá trị tối thiểu, ngoài trời', table === 'IN' ? 'minimum value, indoor' : 'minimum value, outdoor']))
      if (k < 1) bondLead.push(step('τ', cracked ? '0.4τ_{cr}' : '0.4τ_{uncr}', '0.4 · [t]', { t: base }, tau, 'MPa', where))
      if (cracked && !tauLow) bondLead.push(given('τ_{uncr}', tauU, 'MPa', where, ['cho c_{Na}', 'for c_{Na}']))
    } else {
      const rise = (t, n) => (n > 0 ? t * (fc / rod.fcp) ** n : t); const line = (sym, t, n) => (n > 0 ? [given(`τ_{k,${sym}}`, t, 'MPa', where), step(`τ_{${sym}}`, `τ_{k,${sym}}(f'_{c}/f_{ref})^{n}`, '[t] · ([fc] / [ref])^{[n]}', { t, fc, ref: rod.fcp, n }, rise(t, n), 'MPa', where)] : [given(`τ_{${sym}}`, t, 'MPa', where)])
      tauU = rise(rod.tun, rod.nun); tau = cracked ? rise(rod.tcr, rod.ncr) : tauU
      if (cracked) bondLead.push(...line('cr', rod.tcr, rod.ncr)); bondLead.push(...line('uncr', rod.tun, rod.nun))
    }
    // Critical edge distance for splitting, uncracked concrete only.
    const ratio = Math.min(i.conc.h / hef, 2.4); const limitT = 10 * Math.sqrt(hef * fc) / (Math.PI * d); const tSplit = product?.cap ? Math.min(tauU, limitT) : tauU
    const cac = rod.cac > 0 ? rod.cac : product ? hef * (tSplit / 8) ** 0.4 * (3.1 - 0.7 * ratio) : 2 * hef
    const cacLead = cracked ? [] : [rod.cac > 0 ? given('c_{ac}', cac, 'mm', '', ['giá trị nhập', 'entered value']) : product ? step('c_{ac}', product.cap ? "h_{ef}(min(τ_{uncr}; 10√(h_{ef}f'_{c})/(πd_{a}))/8)^{0.4}(3.1 − 0.7h/h_{ef})" : 'h_{ef}(τ_{uncr}/8)^{0.4}(3.1 − 0.7h/h_{ef})', product.cap ? '[h] · (min([t] ; 10 · √([h] · [fc]) / (π · [d])) / 8)^{0.4} · (3.1 − 0.7 · [r])' : '[h] · ([t] / 8)^{0.4} · (3.1 − 0.7 · [r])', product.cap ? { h: hef, t: tauU, fc, d, r: ratio } : { h: hef, t: tauU, r: ratio }, cac, 'mm', product.source) : step('c_{ac}', '2h_{ef}', '2 · [h]', { h: hef }, cac, 'mm', 'ACI 318-19 17.9.5')]
    const post = cracked ? { kc: rod.kc, psi: 1, cac, phi: phiC } : rod.kuncr > 0 ? { kc: rod.kuncr, psi: 1, cac, phi: phiC } : { kc: 7, psi: 1.4, cac, phi: phiC }
    const { aci, k, join } = strengthLevel(ctx, i.factor); const nx = i.nx; const ny = i.ny; const sx = nx > 1 ? i.sx : 0; const sy = ny > 1 ? i.sy : 0; const n = nx * ny; let M = Math.abs(load.M); const V = Math.abs(load.V)
    // A positive moment pulls the rows next to edge cx1, a negative one those next to cx2.
    const [front, back] = load.M < 0 ? [i.cx2, i.cx1] : [i.cx1, i.cx2]
    // A positive shear acts towards edge cx1, a negative one towards cx2: the edge ahead of the shear is the one that breaks out.
    const [ahead, behind] = load.V < 0 ? [i.cx2, i.cx1] : [i.cx1, i.cx2]
    const xs = Array.from({ length: nx }, (_, q) => (q - (nx - 1) / 2) * sx); const I = ny * xs.reduce((a, x) => a + x * x, 0)
    if (M > 0 && !I) { ctx.review('moment', g, ['Neo chịu mô men', 'Anchors in bending'], ['Cần ít nhất hai hàng neo theo phương x để chịu mô men. Các kiểm tra còn lại chưa kể mô men này.', 'At least two rows along x are needed to carry the moment. The other checks leave this moment out.']); M = 0 }
    const all = xs.map(x => load.N / n + (I ? M * x / I : 0)); const pulled = all.filter(t => t > 1e-9); let nr = () => 0; let vr = () => 0; const y = { a: i.cy1, n: ny, s: sy, b: i.cy2 }
    // Table 17.6.5.2.5 with sustained tension: c_Na from τ_uncr and from 0.4τ_uncr, the worse result governs. Each goes with its own
    // critical spacing 2c_Na, at or beyond which the anchors do not act as a group in bond (Table 17.5.1.3.1).
    const trials = tauLow ? [tauU, tauLow] : [tauU]; const bondSpacing = u => 20 * d * Math.sqrt(u / 7.6)
    const bondOf = (u, lead = []) => (x, across, e = 0) => bondTension({ x, y: across, d, hef, tau, tauU: u, cracked, e, cac, phi: phiC, lead })
    const bondLine = u => (!tauLow ? [] : u === tauLow ? [step('τ_{uncr}', ['0.4τ_{uncr} cho c_{Na}: giá trị cho kết quả bất lợi hơn', '0.4τ_{uncr} for c_{Na}: the value that gives the worse result'], '0.4 · [t]', { t: tauU }, u, 'MPa', where)] : [given('τ_{uncr}', u, 'MPa', where, ['cho c_{Na}, chưa nhân 0,4: giá trị cho kết quả bất lợi hơn', 'for c_{Na}, not multiplied by 0.4: the value that gives the worse result'])])
    const worstBond = (o, lead) => {
      const all = trials.map(u => ({ u, ...worstPart({ ...o, critical: bondSpacing(u) }, bondOf(u, [...lead, ...bondLine(u)])) })).sort((a, b) => b.demand / b.q.Rn - a.demand / a.q.Rn); const [w, other] = all
      if (other) w.q.steps.push(given(`${o.x.n * o.y.n > other.parts ? 'N_{ag}' : 'N_{a}'}'`, other.q.Rn, 'kN', where, [`với c_{Na} tính từ τ_{uncr} = ${show(other.u)} MPa: không khống chế`, `with c_{Na} from τ_{uncr} = ${show(other.u)} MPa: does not govern`]))
      return w
    }
    if (pulled.length) {
      const T = ny * pulled.reduce((a, b) => a + b, 0); const top = Math.max(...pulled); const m = pulled.length; const first = nx - m; const mean = xs.slice(first).reduce((a, x) => a + x, 0) / m; const e = Math.abs(ny * all.slice(first).reduce((a, t, q) => a + t * xs[first + q], 0) / T - mean)
      const x = { a: front, n: m, s: sx, b: back + first * sx }
      const lead = [step('r_{t}', 'N/n + M·x/Σx^{2}', '[N] / [n] + [M] · [x] / [I]', { N: load.N, n, M, x: Math.max(...xs), I: I || 1 }, top, 'kN'), given('T', T, 'kN', '', ['tổng lực kéo của nhóm', 'tension of the group']), ...raised('T', T, k)]
      aci.check('aciSteel', g, A.steelTension(r, ['Thân neo chịu kéo, một neo', 'Anchor steel in tension, one anchor'], rod.ductile ? 0.75 : 0.65), k * top, lead)
      const pull = { x, y, T: k * T, Tmax: k * top, e }
      groupTension(aci, 'breakout', { ...pull, lead: [...lead, ...cacLead], critical: 3 * hef }, (p, q, ec) => A.breakoutTension({ x: p, y: q, hef, fc, cracked, e: ec, post }))
      const bond = checkPart(aci, 'bond', lead, worstBond(pull, [...bondLead, ...cacLead]))
      if (share > 0) {
        const Ns = share * top
        aci.check('sustained', g, limit(['Bám dính dưới lực kéo dài hạn, một neo', 'Bond under sustained tension, one anchor'], 0.55 * bond.Nba, phiC, 'kN', 'ACI 318-19 17.5.2.2', [...bondLead, step('N_{ba}', 'λ_{a}τπd_{a}h_{ef}', '1 · [t] · π · [d] · [h]', { t: tau, d, h: hef }, bond.Nba, 'kN', 'ACI 318-19 Eq. 17.6.5.2.1'), step('0.55N_{ba}', '', '0.55 · [N]', { N: bond.Nba }, 0.55 * bond.Nba, 'kN', 'ACI 318-19 17.5.2.2')]),
          k * Ns, [lead[0], step('N_{s}', 'ρ_{s}r_{t}', '[p] · [r]', { p: share, r: top }, Ns, 'kN'), ...raised('N', Ns, k).map(s => ({ ...s, label: 'N_{ua,s}', formula: 'k·N_{s}' }))])
      } else ctx.note('Phần lực kéo dài hạn nhập bằng 0: không kiểm tra 0,55φN_{ba} ≥ N_{ua,s} (ACI 318-19 17.5.2.2). Chỉ đúng khi neo không chịu kéo thường xuyên.', 'The sustained share of the tension is entered as 0: 0.55φN_{ba} ≥ N_{ua,s} is not checked (ACI 318-19 17.5.2.2). This holds only where the anchors carry no permanent tension.')
      nr = () => Math.max(...['aciSteel', 'breakout', 'bond'].map(id => ratioOf(aci, id)))
    }
    if (V > 0) {
      const lead = [given('V', V, 'kN', '', load.V < 0 ? ['V âm: hướng về mép c_{x2}', 'negative V: acts towards edge c_{x2}'] : ['V dương: hướng về mép c_{x1}', 'positive V: acts towards edge c_{x1}']), ...raised('V', V, k)]; const x = { a: ahead, n: nx, s: sx, b: behind }; const Vsa = 0.6 * r.Ase * r.futa
      const steel = limit(['Thân neo chịu cắt, một neo', 'Anchor steel in shear, one anchor'], rod.grout ? 0.8 * Vsa : Vsa, rod.ductile ? 0.65 : 0.6, 'kN', 'ACI 318-19 17.7.1', [step('V_{sa}', '0.6A_{se,V}f_{uta}', '0.6 · [A] · [f]', { A: r.Ase, f: r.futa }, Vsa, 'kN', 'ACI 318-19 Eq. 17.7.1.2b'), ...groutStep(rod, Vsa)])
      // Pryout of the whole group: the smaller of the breakout and the bond strength in tension, 17.7.3.
      const Ncb = wholeGroup(x, y, 3 * hef, (p, q) => A.breakoutTension({ x: p, y: q, hef, fc, cracked, post })); const Na = Math.min(...trials.map(u => wholeGroup(x, y, bondSpacing(u), bondOf(u)))); const kcp = A.kcpOf(hef); const Ncp = Math.min(Ncb, Na)
      const [cb, na, cp, vp, eqs] = n > 1 ? ['N_{cbg}', 'N_{ag}', 'N_{cpg}', 'V_{cpg}', ['17.7.3.1.2', 'Eq. 17.7.3.1b']] : ['N_{cb}', 'N_{a}', 'N_{cp}', 'V_{cp}', ['17.7.3.1.1', 'Eq. 17.7.3.1a']]
      const pry = limit(['Bê tông bật ngược do cắt (pryout)', 'Concrete pryout'], kcp * Ncp, 0.7, 'kN', 'ACI 318-19 17.7.3', [given(cb, Ncb, 'kN', 'ACI 318-19 17.6.2', ['vỡ chóp của cả nhóm', 'breakout of the whole group']), given(na, Na, 'kN', 'ACI 318-19 17.6.5', ['bám dính của cả nhóm', 'bond of the whole group']), step(cp, `min(${na}; ${cb})`, 'min([a] ; [c])', { a: Na, c: Ncb }, Ncp, 'kN', `ACI 318-19 ${eqs[0]}`), step(vp, `k_{cp}${cp}`, '[k] · [N]', { k: kcp, N: Ncp }, kcp * Ncp, 'kN', `ACI 318-19 ${eqs[1]}`)])
      vr = anchorShear(aci, { r, x, y, hef, conc, V: k * V, lead, steel, pry })
    }
    if (!aci.checks.length) aci.checks.push({ id: 'none', group: g, label: ['Neo không chịu kéo hoặc cắt', 'No tension or shear in the anchors'], demand: 0, capacity: 1, unit: '', ratio: 0, status: 'PASS', clause: '', steps: [] })
    A.anchorInteraction(aci, g, nr(), vr()); join()

    // Limits and installation
    postInstalled(ctx, { rod, fc: i.conc.fc, cracked, active: pulled.length > 0 || V > 0, rows: n > 1 && V > 0 })
    ctx.rule('holeMax', ['d_{0} ≤ 1,5d_{a}', 'd_{0} ≤ 1.5d_{a}'], rod.d0, 1.5 * d, 'max', 'ACI 318-19 2.3')
    if (i.conc.fc > 55) ctx.note("f'_{c} lấy bằng 55 MPa khi tính bê tông và bám dính: neo lắp sau trong bê tông mạnh hơn phải có thử nghiệm riêng (ACI 318-19 17.3.1).", "f'_{c} is taken as 55 MPa in the concrete and bond checks: post-installed anchors in stronger concrete need their own tests (ACI 318-19 17.3.1).")
    const cmin = Math.min(i.cx1, i.cx2, i.cy1, i.cy2); const smin = Math.min(nx > 1 ? i.sx : 1e4, ny > 1 ? i.sy : 1e4); const many = nx > 1 || ny > 1
    ctx.rule('fcMin', ["f'_{c} ≥ 17 MPa", "f'_{c} ≥ 17 MPa"], i.conc.fc, 17, 'min', 'ACI 318-19 19.2.1.1', 'MPa')
    ctx.rule('hefMin', ['h_{ef} ≥ 4d_{a}', 'h_{ef} ≥ 4d_{a}'], hef, 4 * d, 'min', 'ACI 318-19 17.3.3'); ctx.rule('hefMax', ['h_{ef} ≤ 20d_{a}', 'h_{ef} ≤ 20d_{a}'], hef, 20 * d, 'max', 'ACI 318-19 17.3.3')
    if (product) {
      const of = [`theo ${product.source}`, `to ${product.source}`]
      ctx.rule('hefProductMin', [`h_{ef} ≥ h_{ef,min} của sản phẩm (${of[0]})`, `h_{ef} ≥ h_{ef,min} of the product (${of[1]})`], hef, product.hefmin, 'min', product.source); ctx.rule('hefProductMax', [`h_{ef} ≤ h_{ef,max} của sản phẩm (${of[0]})`, `h_{ef} ≤ h_{ef,max} of the product (${of[1]})`], hef, product.hefmax, 'max', product.source)
      ctx.rule('edge', [`Khoảng cách mép ≥ c_{min} = 5d_{a} của sản phẩm (${of[0]})`, `Edge distance ≥ c_{min} = 5d_{a} of the product (${of[1]})`], cmin, product.cmin, 'min', product.source)
      if (many) ctx.rule('spacing', [`Khoảng cách neo ≥ s_{min} = 5d_{a} của sản phẩm (${of[0]})`, `Anchor spacing ≥ s_{min} = 5d_{a} of the product (${of[1]})`], smin, product.smin, 'min', product.source)
      ctx.rule('thick', [`Chiều dày cấu kiện ≥ h_{ef} + max(30; 2d_{0}) (${of[0]})`, `Member thickness ≥ h_{ef} + max(30; 2d_{0}) (${of[1]})`], i.conc.h, hef + Math.max(30, 2 * rod.d0), 'min', product.source)
      const changed = Object.entries(adhesiveValues(product.key)).filter(([key, v]) => { const f = fieldOf(key); const now = key.split('.').reduce((o, q) => o?.[q], i); return !(f?.show && !f.show(i)) && now !== v && !(Number.isNaN(now) && v === 0) }).map(([key]) => fieldOf(key)?.label ?? [key, key])
      ctx.note(`Số liệu bám dính lấy từ thư viện: ${product.name}, ${product.source}, lỗ khoan búa, bê tông khô hoặc bão hòa nước, dải nhiệt độ A (ngắn hạn đến 55 °C, dài hạn đến 43 °C). Phải đối chiếu với báo cáo hiện hành của nhà sản xuất trước khi dùng.`, `Bond data from the library: ${product.name}, ${product.source}, hammer-drilled holes, dry or water-saturated concrete, temperature range A (short term up to 55 °C, long term up to 43 °C). Check against the current report of the manufacturer before use.`)
      ctx.note(`Thư viện không chứa: đường kính lỗ d_{0} và số liệu thép của thanh ren (lấy theo hướng dẫn và chứng chỉ của sản phẩm), dải nhiệt độ B và C, lỗ ngập nước, lỗ khoan rút lõi, cốt thép, hệ số kháng chấn. Báo cáo ghi chiều dày nhỏ nhất là h_{ef} + 30 mm hoặc h_{ef} + 2d_{0} tùy cỡ neo: ở đây lấy giá trị lớn hơn. Khoảng cách mép nhỏ hơn 5d_{a} (kèm giảm mô men xiết) không được xét.`, `Not in the library: the hole diameter d_{0} and the steel data of the rod (take them from the product instructions and certificates), temperature ranges B and C, water-filled holes, core-drilled holes, reinforcing bars, seismic factors. The report gives the smallest thickness as h_{ef} + 30 mm or h_{ef} + 2d_{0} by anchor size: the larger is used here. Edge distances below 5d_{a} (with reduced installation torque) are not considered.`)
      if (!cracked && !(rod.cac > 0)) ctx.note(product.cap ? `c_{ac} tính theo ${product.source} mục 4.1.10 (dạng SI, 1160 psi = 8 MPa), với h/h_{ef} ≤ 2,4 và τ_{uncr} không quá 10√(h_{ef}f'_{c})/(πd_{a}).` : `c_{ac} tính theo ${product.source} mục 4.1.10 (dạng SI, 1160 psi = 8 MPa), với h/h_{ef} ≤ 2,4; không áp dụng giới hạn trên của τ_{uncr} nên thiên về an toàn.`, product.cap ? `c_{ac} follows ${product.source} Section 4.1.10 (SI form, 1160 psi = 8 MPa), with h/h_{ef} ≤ 2.4 and τ_{uncr} not above 10√(h_{ef}f'_{c})/(πd_{a}).` : `c_{ac} follows ${product.source} Section 4.1.10 (SI form, 1160 psi = 8 MPa), with h/h_{ef} ≤ 2.4; the upper limit on τ_{uncr} is not applied, which is on the safe side.`)
      if (changed.length) ctx.note(`Các giá trị đã sửa khác với thư viện: ${changed.map(c => c[0]).join('; ')}.`, `Values changed from the library: ${changed.map(c => c[1]).join('; ')}.`)
    } else {
      if (row) ctx.note(`Đường kính hoặc loại thân neo đã sửa khác với ${row.name}: không dùng giới hạn lắp đặt và ghi chú của sản phẩm này nữa, các số liệu còn lại là số liệu nhập tay.`, `The diameter or the anchor element was changed from ${row.name}: the installation limits and notes of that product no longer apply, and the remaining data count as manual input.`)
      if (many) ctx.rule('spacing', ['Khoảng cách neo ≥ 6d_{a} (bảng không nêu riêng neo cấy keo: lấy như neo nở, báo cáo sản phẩm quyết định)', 'Anchor spacing ≥ 6d_{a} (the table has no column for adhesive anchors: value of expansion anchors, the product report governs)'], smin, 6 * d, 'min', 'ACI 318-19 Table 17.9.2(a)')
      ctx.rule('edge', ['Khoảng cách mép ≥ 6d_{a} khi không có số liệu sản phẩm', 'Edge distance ≥ 6d_{a} without product data'], cmin, 6 * d, 'min', 'ACI 318-19 Table 17.9.2(b)')
      ctx.rule('thick', ['Chiều dày cấu kiện ≥ h_{ef} + max(30; 2d_{0}) (giá trị thường gặp trong báo cáo ACI 355.4, phải đối chiếu với sản phẩm)', 'Member thickness ≥ h_{ef} + max(30; 2d_{0}) (usual value of ACI 355.4 reports, to be confirmed for the product)'], i.conc.h, hef + Math.max(30, 2 * rod.d0), 'min', '')
      ctx.note('Chiều dày cấu kiện nhỏ nhất của neo cấy keo do báo cáo ACI 355.4 của sản phẩm quy định; ACI 318-19 không cho giá trị. Khi không chọn sản phẩm, ở đây kiểm tra với h_{ef} + max(30 mm; 2d_{0}), là giá trị thường gặp trong các báo cáo (đọc trong ICC-ES ESR-3814 và ESR-4868); phải thay bằng giá trị của sản phẩm thực tế.', 'The smallest member thickness of an adhesive anchor is set by the ACI 355.4 report of the product; ACI 318-19 gives no value. Without a product the check here uses h_{ef} + max(30 mm; 2d_{0}), the usual value of such reports (read in ICC-ES ESR-3814 and ESR-4868); replace it with the value of the actual product.')
    }
    if (table) {
      ctx.note(`Ứng suất bám dính lấy giá trị tối thiểu của ACI 318-19 Bảng 17.6.5.2.5 (${table === 'IN' ? 'trong nhà: τ_{cr} = 2,1 MPa, τ_{uncr} = 7,0 MPa' : 'ngoài trời: τ_{cr} = 1,4 MPa, τ_{uncr} = 4,5 MPa'}). Bảng chỉ dùng được khi: neo đạt ACI 355.4; lỗ khoan bằng máy khoan búa xoay hoặc khoan đá; f'_{c} khi lắp ít nhất 17 MPa; bê tông ít nhất 21 ngày tuổi; nhiệt độ bê tông khi lắp ít nhất 10 °C. ${table === 'IN' ? 'Hàng trong nhà: bê tông khô khi lắp, nhiệt độ làm việc cao nhất 43 °C.' : 'Hàng ngoài trời: bê tông từ khô đến bão hòa nước khi lắp, nhiệt độ làm việc cao nhất 79 °C.'} Khi có lực kéo dài hạn, chú thích của bảng nhân τ_{cr} và τ_{uncr} với 0,4. τ_{uncr} nhỏ hơn làm c_{Na} ngắn lại, có thể làm tăng hoặc giảm sức kháng (A_{Na}/A_{Nao} và ψ_{ed,Na} tăng, ψ_{cp,Na} giảm), nên ở đây tính với cả hai giá trị c_{Na} (từ τ_{uncr} và từ 0,4τ_{uncr}) và lấy sức kháng nhỏ hơn: chú thích của bảng dùng 0,4τ_{uncr}, lấy giá trị nhỏ hơn là lựa chọn thiên về an toàn. Hệ số giảm cho động đất của bảng không được xét. Cấp neo (hệ số φ) vẫn phải lấy theo báo cáo ACI 355.4 của sản phẩm.`, `The bond stress is the minimum value of ACI 318-19 Table 17.6.5.2.5 (${table === 'IN' ? 'indoor: τ_{cr} = 2.1 MPa, τ_{uncr} = 7.0 MPa' : 'outdoor: τ_{cr} = 1.4 MPa, τ_{uncr} = 4.5 MPa'}). The table may be used only where: the anchors meet ACI 355.4; the holes are drilled with a rotary impact drill or a rock drill; f'_{c} at installation is at least 17 MPa; the concrete is at least 21 days old; the concrete temperature at installation is at least 10 °C. ${table === 'IN' ? 'Indoor row: dry concrete at installation, peak service temperature 43 °C.' : 'Outdoor row: dry to fully saturated concrete at installation, peak service temperature 79 °C.'} With sustained tension the footnote of the table multiplies τ_{cr} and τ_{uncr} by 0.4. A smaller τ_{uncr} shortens c_{Na}, which may raise or lower the strength (A_{Na}/A_{Nao} and ψ_{ed,Na} rise, ψ_{cp,Na} falls), so the strength is computed here for both values of c_{Na} (from τ_{uncr} and from 0.4τ_{uncr}) and the smaller is used: the footnote means 0.4τ_{uncr}, and taking the smaller is a deliberate conservative choice. The seismic reduction factors of the table are not considered. The anchor category (φ factor) must still come from the ACI 355.4 report of the product.`)
      if ((cracked && rod.kc !== 7) || (!cracked && rod.kuncr > 0)) ctx.note(cracked ? `k_{c} = ${show(rod.kc)} đã nhập khác giá trị 7 của ACI 318-19 17.6.2.2.1 cho neo lắp sau khi không có số liệu sản phẩm: chỉ dùng được nếu lấy từ báo cáo ACI 355.4 của đúng sản phẩm.` : `k_{c} = ${show(rod.kuncr)} cho bê tông không nứt là giá trị nhập theo sản phẩm; khi không có số liệu sản phẩm ACI 318-19 dùng k_{c} = 7 với ψ_{c,N} = 1,4 (17.6.2.2.1, 17.6.2.5.1): chỉ dùng được nếu lấy từ báo cáo ACI 355.4 của đúng sản phẩm.`, cracked ? `The entered k_{c} = ${show(rod.kc)} differs from the value 7 of ACI 318-19 17.6.2.2.1 for post-installed anchors without product data: it may be used only if it comes from the ACI 355.4 report of the actual product.` : `k_{c} = ${show(rod.kuncr)} for uncracked concrete is an entered product value; without product data ACI 318-19 uses k_{c} = 7 with ψ_{c,N} = 1.4 (17.6.2.2.1, 17.6.2.5.1): it may be used only if it comes from the ACI 355.4 report of the actual product.`)
      if (table === 'IN' && wet) ctx.review('tableCondition', g, ['Bảng 17.6.5.2.5 với bê tông bão hòa nước', 'Table 17.6.5.2.5 in water-saturated concrete'], ['Hàng trong nhà của bảng chỉ áp dụng cho bê tông khô khi lắp neo. Hãy dùng hàng ngoài trời hoặc số liệu của sản phẩm.', 'The indoor row of the table applies to dry concrete at installation only. Use the outdoor row or the data of a product.'])
    } else if (!product) ctx.note('Ứng suất bám dính, số mũ và cấp neo là số liệu nhập tay: phải lấy từ báo cáo đánh giá theo ACI 355.4 của đúng sản phẩm, đúng phương pháp khoan, điều kiện ẩm và dải nhiệt độ (ACI 318-19 17.6.5.2).', 'Bond stress, exponents and anchor category are manual input: they must come from the ACI 355.4 evaluation report of the actual product, for its drilling method, moisture condition and temperature range (ACI 318-19 17.6.5.2).')
    if (bar) ctx.note('Thân neo là cốt thép: A_{se} lấy bằng πd_{a}^{2}/4 nếu không nhập; ứng suất bám dính phải là giá trị của báo cáo cho cốt thép. Đây là neo theo Chương 17, không phải thép chờ tính theo chiều dài neo của Chương 25.', 'The anchor element is a reinforcing bar: A_{se} is πd_{a}^{2}/4 unless entered; the bond stress must be the value of the report for bars. This is an anchor to Chapter 17, not a post-installed bar designed by the development length of Chapter 25.')
    if (grade) {
      ctx.note(grade.rule === 'B' ? `f'_{c} quy đổi gần đúng từ cấp ${grade.name} (TCVN 5574:2018, mẫu lập phương 150 mm, xác suất bảo đảm 95 %): f'_{c} ≈ 0,8B, riêng B45 lấy 35 MPa. Đây không phải quy định của TCVN hay ACI 318; sai lệch ước khoảng −5 % đến +7 % về f'_{c}, tức khoảng một nửa về sức kháng vỡ bê tông. Khi hồ sơ quy định f'_{c} hoặc có kết quả thí nghiệm mẫu trụ thì dùng giá trị đó.` : `f'_{c} quy đổi gần đúng từ mác ${grade.name} (cường độ trung bình mẫu lập phương, kG/cm²): lấy giá trị nhỏ hơn giữa cấp B tương ứng (f'_{c} ≈ 0,8B) và f'_{c} ≈ 0,061M. Kém tin cậy hơn quy đổi từ cấp B vì giả định hệ số biến động 13,5 %. Khi hồ sơ quy định f'_{c} hoặc có kết quả thí nghiệm mẫu trụ thì dùng giá trị đó.`,
        grade.rule === 'B' ? `f'_{c} is an approximate conversion from class ${grade.en} (TCVN 5574:2018, 150 mm cube, 95 % assurance): f'_{c} ≈ 0.8B, and 35 MPa at B45. This is not a rule of TCVN or ACI 318; the deviation is estimated at about −5 % to +7 % on f'_{c}, about half of that on concrete breakout. A specified or tested cylinder strength takes precedence.` : `f'_{c} is an approximate conversion from grade ${grade.en} (mean cube strength, kG/cm²): the lower of its customary class B (f'_{c} ≈ 0.8B) and f'_{c} ≈ 0.061M. Less reliable than the conversion from class B because a variation of 13.5 % is assumed. A specified or tested cylinder strength takes precedence.`)
      if (Math.abs(i.conc.fc - grade.fc) > 1e-9) ctx.note(`f'_{c} đã nhập (${i.conc.fc} MPa) khác giá trị quy đổi của ${grade.name} (${grade.fc} MPa); phép tính dùng giá trị đã nhập.`, `The entered f'_{c} (${i.conc.fc} MPa) differs from the converted value of ${grade.en} (${grade.fc} MPa); the entered value is used.`)
    }
    ctx.note('Trục trung hòa của mô men lấy qua trọng tâm nhóm neo. Quy ước dấu: V dương hướng về mép c_{x1}, V âm hướng về mép c_{x2} (vỡ bê tông do cắt kiểm tra với mép ở phía lực cắt hướng tới); mô men dương gây kéo các hàng neo phía mép c_{x1}, mô men âm gây kéo các hàng phía mép c_{x2}, không phụ thuộc dấu của V. Bê tông thường (λ_{a} = 1). Lực kéo dài hạn của neo lấy bằng tỉ lệ đã nhập nhân với lực kéo của neo chịu kéo lớn nhất.', 'The neutral axis for the moment passes through the centroid of the group. Sign convention: a positive V acts towards edge c_{x1}, a negative V towards edge c_{x2} (shear breakout is checked at the edge the shear acts towards); a positive moment pulls the rows next to edge c_{x1}, a negative one those next to edge c_{x2}, whatever the sign of V. Normalweight concrete (λ_{a} = 1). The sustained tension of an anchor is the entered share of the tension of the most loaded anchor.')
    ctx.note('Lắp đặt: bê tông ít nhất 21 ngày tuổi khi cấy neo (ACI 318-19 17.2.2); làm sạch lỗ, bơm keo, thời gian đóng rắn và nhiệt độ theo đúng hướng dẫn của nhà sản xuất. Neo lắp ngang hoặc hướng lên phải được đánh giá theo ACI 355.4 về độ nhạy với hướng lắp (17.2.3); nếu chịu kéo dài hạn thì cần người lắp có chứng chỉ và giám sát liên tục (26.7.2(e), 26.13.3.2(e)). Mọi neo cấy keo cần giám sát viên có chứng chỉ (26.13.1.6). Khoảng cách mép còn không nhỏ hơn lớp bê tông bảo vệ và hai lần cỡ hạt cốt liệu lớn nhất.', 'Installation: the concrete is at least 21 days old when the anchors are installed (ACI 318-19 17.2.2); hole cleaning, injection, curing time and temperature follow the instructions of the manufacturer. Anchors installed horizontally or upwardly inclined must be qualified to ACI 355.4 for sensitivity to the installation direction (17.2.3); under sustained tension they also need a certified installer and continuous inspection (26.7.2(e), 26.13.3.2(e)). Every adhesive anchor needs a certified inspector (26.13.1.6). The edge distance is also not less than the cover and twice the largest aggregate size.')
    if (cracked) ctx.note('Bê tông nứt: neo phải được đánh giá cho bê tông nứt theo ACI 355.4 và vết nứt phải được khống chế bằng cốt thép bố trí theo ACI 318-19 24.3.2 hoặc cốt thép bó tương đương (17.6.2.5.2, 17.6.5.2.3).', 'Cracked concrete: the anchor must be qualified for cracked concrete to ACI 355.4, and cracking must be controlled by reinforcement distributed to ACI 318-19 24.3.2 or equivalent confinement (17.6.2.5.2, 17.6.5.2.3).')
    ctx.note('Chưa kiểm tra: động đất (ACI 318-19 17.10), tải mỏi chu kỳ lớn và va đập (17.1.4), lỗ ngập nước hoặc dưới nước, bê tông nhẹ, nhiệt độ cao hơn dải đã nêu, cháy, bản thép, cánh tay đòn khi có lớp đệm, cốt thép neo.', 'Not checked: seismic design (ACI 318-19 17.10), high-cycle fatigue and impact (17.1.4), water-filled or submerged holes, lightweight concrete, temperatures above the stated range, fire, the attachment plate, a lever arm over a levelling layer, anchor reinforcement.')
    return {}
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 360); const sx = i.nx > 1 ? i.sx : 0; const sy = i.ny > 1 ? i.sy : 0; const Lx = i.cx1 + i.cx2 + (i.nx - 1) * sx; const Ly = i.cy1 + i.cy2 + (i.ny - 1) * sy; const k = fit(Lx, Ly, 320, 250); const v = f.view(60, 30, k); const d = i.rod.d
    v.rect(0, 0, Lx, Ly, F.CONCRETE); for (let a = 0; a < i.nx; a++) for (let b = 0; b < i.ny; b++) { v.circle(Lx - i.cx1 - a * sx, i.cy1 + b * sy, i.rod.d0 / 2 + 1 / k); v.bolt(Lx - i.cx1 - a * sx, i.cy1 + b * sy, d) }
    v.dimH(Ly + 6 / k, Lx - i.cx1, Lx, `cx1 = ${show(i.cx1)}`); if (i.nx > 1) v.dimH(Ly + 6 / k, Lx - i.cx1 - sx, Lx - i.cx1, show(sx)); v.dimH(Ly + 6 / k, 0, i.cx2, `cx2 = ${show(i.cx2)}`)
    v.dimV(-8 / k, 0, i.cy1, show(i.cy1), -1); if (i.ny > 1) v.dimV(-8 / k, i.cy1, i.cy1 + sy, show(sy), -1); v.dimV(-8 / k, Ly - i.cy2, Ly, show(i.cy2), -1)
    f.text(60 + Lx * k / 2, 350, vi ? 'Mặt bằng, V dương hướng sang phải (về mép cx1)' : 'Plan, positive V acts to the right (towards cx1)')
    // Section through one anchor: hole filled with adhesive and the rod with washer and nut; a reinforcing bar has neither.
    const W = Math.max(8 * i.rod.d0, 0.9 * i.conc.h); const K = fit(W, i.conc.h + 3 * d, 170, 270); const q = f.view(585, 60, K); const hef = Math.min(i.rod.hef, i.conc.h)
    q.rect(-W / 2, 0, W, i.conc.h, F.CONCRETE); q.rect(-i.rod.d0 / 2, 0, i.rod.d0, hef, '#f1d9a0'); q.rect(-d / 2, -2.2 * d, d, 2.2 * d + hef, F.BOLT); if (i.rod.element !== 'BAR') { q.rect(-1.1 * d, -0.3 * d, 2.2 * d, 0.3 * d, F.PLATE); q.rect(-0.8 * d, -1.1 * d, 1.6 * d, 0.8 * d, F.BOLT) }
    q.dimV(W / 2 + 6 / K, 0, hef, `hef = ${show(i.rod.hef)}`); q.dimV(-W / 2 - 6 / K, 0, i.conc.h, `ha = ${show(i.conc.h)}`, -1)
    f.text(585, 350, `${i.rod.element === 'BAR' ? (vi ? 'Cốt thép' : 'Bar') : (vi ? 'Thanh ren' : 'Rod')} d = ${show(d)}, d0 = ${show(i.rod.d0)}`)
    return f
  },
}

// ---- 3D model: same axes as the other anchor groups (x along V, z up, concrete surface at z = 0) ----
const LOAD_COLOUR = '#1d4ed8'; const GLUE = '#e8c56a'
const finite = (v, other = 0) => (Number.isFinite(Number(v)) ? Number(v) : other)
export function model3d(input, vi) {
  const s = scene(); const rod = input.rod ?? {}; const conc = input.conc ?? {}; const mm = v => show(v)
  const nx = Math.max(1, Math.round(finite(input.nx, 1))); const ny = Math.max(1, Math.round(finite(input.ny, 1))); const sx = nx > 1 ? finite(input.sx) : 0; const sy = ny > 1 ? finite(input.sy) : 0
  const d = Math.max(finite(rod.d, 16), 1); const d0 = Math.max(finite(rod.d0, d + 2), d); const hef = Math.max(finite(rod.hef, 100), 1); const ha = Math.max(finite(conc.h, hef + 100), 1)
  const cx1 = finite(input.cx1, 200); const cx2 = finite(input.cx2, 200); const cy1 = finite(input.cy1, 200); const cy2 = finite(input.cy2, 200)
  const hx = (nx - 1) * sx / 2; const hy = (ny - 1) * sy / 2; const depth = Math.min(ha, Math.max(hef + 120, 300)); const low = -Math.min(hef, depth); const X = [-hx - cx2, hx + cx1]; const Y = [-hy - cy2, hy + cy1]; const up = 2.4 * d
  // Larger things first: adhesive plugs (translucent, so the anchor body of diameter d_a shows inside the hole of diameter d_0)
  // and anchors, then the translucent concrete so the embedded length stays visible. A reinforcing bar has no washer or nut.
  const bar = rod.element === 'BAR'
  for (let a = 0; a < nx; a++) for (let c = 0; c < ny; c++) {
    const x = -hx + a * sx; const y = -hy + c * sy
    if (d0 > d) prism(s, 'z', hexagon(x, y, d0), low, 0, GLUE, { opacity: 0.6 }); prism(s, 'z', hexagon(x, y, d), low, up, F.BOLT)
    if (!bar) { prism(s, 'z', hexagon(x, y, 2.2 * d), 0, 0.25 * d, F.PLATE); prism(s, 'z', hexagon(x, y, 1.6 * d), 0.25 * d, 1.15 * d, F.BOLT) }
  }
  s.box(X[0], Y[0], -depth, X[1] - X[0], Y[1] - Y[0], depth, F.CONCRETE, { opacity: 0.55 })
  for (const x of X) for (const y of Y) s.line([x, y, -depth], [x, y, 0])
  for (const z of [0, -depth]) { for (const x of X) s.line([x, Y[0], z], [x, Y[1], z]); for (const y of Y) s.line([X[0], y, z], [X[1], y, z]) }
  const tip = [hx + 0.6 * cx1, 0, up]; const len = Math.max(120, 0.5 * cx1); s.line([tip[0] - len, 0, up], tip, { color: LOAD_COLOUR, w: 2.6 })
  for (const m of [-1, 1]) s.line(tip, [tip[0] - 0.24 * len, 0, up + m * 0.1 * len], { color: LOAD_COLOUR, w: 2.6 })
  if (nx > 1) s.dim([hx - sx, Y[0], 0], [hx, Y[0], 0], [0, -60, 0], `s_{x} = ${mm(sx)}`)
  s.dim([hx, Y[0], 0], [X[1], Y[0], 0], [0, -140, 0], `c_{x1} = ${mm(cx1)}`); s.dim([X[0], Y[0], 0], [-hx, Y[0], 0], [0, -140, 0], `c_{x2} = ${mm(cx2)}`)
  if (ny > 1) s.dim([X[1], -hy, 0], [X[1], -hy + sy, 0], [60, 0, 0], `s_{y} = ${mm(sy)}`)
  s.dim([X[1], hy, 0], [X[1], Y[1], 0], [140, 0, 0], `c_{y1} = ${mm(cy1)}`); s.dim([X[1], Y[0], 0], [X[1], -hy, 0], [140, 0, 0], `c_{y2} = ${mm(cy2)}`)
  s.dim([X[1], Y[0], low], [X[1], Y[0], 0], [50, -50, 0], `h_{ef} = ${mm(hef)}`)
  const row = adhesiveProductOf(rod.product); const name = row && row.d === d && rod.element !== 'BAR' ? row.name.replace(/ \+ M\d+$/, '') : vi ? 'keo cấy' : 'injected adhesive'
  s.legend.push(`${nx * ny} ${vi ? 'neo' : 'anchors'} ${rod.element === 'BAR' ? `${vi ? 'cốt thép' : 'bar'} d_{a} = ${mm(d)}` : `M${mm(d)}`}, ${name}, d_{0} = ${mm(d0)}`, bar ? (vi ? 'Cốt thép cấy: không có vòng đệm và đai ốc' : 'Bonded bar: no washer or nut') : (vi ? 'Thanh ren có vòng đệm và đai ốc' : 'Threaded rod with washer and nut'), `${vi ? 'Bê tông dày' : 'Concrete depth'} h_{a} = ${mm(ha)}${depth < ha ? (vi ? ' (hình cắt bớt)' : ' (cut in the figure)') : ''}`, vi ? 'Mũi tên xanh: V dương, hướng về mép c_{x1}' : 'Blue arrow: positive V, towards edge c_{x1}')
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s, view: { az: -55, el: 22 } }]
}
