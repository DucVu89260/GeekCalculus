/**
 * Builds database/seeds/materials.json, the material library shared by the Laravel seeder and the browser demo.
 *   node scripts/build-materials-seed.mjs          writes the file
 *   node scripts/build-materials-seed.mjs --check  fails when the committed file is out of date
 * Units: MPa, mm, kg/m³, 1/°C. Change SEED_VERSION when rows are added, so that installed databases receive them.
 * Status of a row: original = compared with the page of the standard; published = read from a published copy or table of
 * the standard; review = outside the cited standard or not confirmed, must be checked before use.
 */
import fs from 'node:fs'
import { ADHESIVE_PRODUCTS, BOND_TABLE } from '../steel-connections/modules/adhesive.mjs'
import { concreteOf } from '../steel-connections/modules/anchor-products.mjs'
import { gradesOf } from '../steel-connections/engine/bolts.mjs'
import { RODS } from '../steel-connections/engine/anchors.mjs'

const SEED_VERSION = 'materials-2027-01'
const rows = []
const round = (v, n) => Number(v.toFixed(n))
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined))
const add = (category, design_code, code, grade, names, standard, status, properties, more = {}) => {
  const [name_vi, name_en] = Array.isArray(names) ? names : [names, names]
  const row = { code, name_vi, name_en, category, design_code, standard, grade, status, source: more.source ?? standard, note_vi: more.note?.[0] ?? null, note_en: more.note?.[1] ?? null, properties: clean(properties), equivalents: [] }
  rows.push(row); return row
}
const ref = (row, target, purpose, basis) => row.equivalents.push({ code: target.code, purpose, basis_vi: basis[0], basis_en: basis[1] })

// ---- 1. Structural steel ----
const metal = E => ({ elastic_modulus: E, poisson_ratio: 0.3, density: 7850, thermal_expansion: 1.2e-5 })
const band = (lo, hi) => (!hi ? '' : lo ? ` (${lo} < t ≤ ${hi})` : ` (t ≤ ${hi})`)
const steel = (design, prefix, grade, standard, E, bands, more = {}) => bands.map(([lo, hi, fy, fu], i) => add('steel', design, more.codes?.[i] ?? `${prefix}${hi ? `_t${hi}` : ''}`, grade, `${grade}${band(lo, hi)}`, standard, 'published',
  { ...metal(E), yield_strength: fy, ultimate_strength: fu, thickness_min: hi ? lo : null, thickness_max: hi || null }, more))
const foreign = []
foreign.push(...steel('AISC/ACI', 'astm_a36', 'ASTM A36', 'ASTM A36/A36M', 200000, [[0, 0, 250, 400]]))
foreign.push(...steel('AISC/ACI', 'astm_a572_50', 'ASTM A572 Gr.50', 'ASTM A572/A572M', 200000, [[0, 0, 345, 450]]))
foreign.push(...steel('AISC/ACI', 'astm_a992', 'ASTM A992', 'ASTM A992/A992M', 200000, [[0, 0, 345, 450]]))
foreign.push(...steel('JIS', 'jis_ss400', 'JIS SS400', 'JIS G 3101', 205000, [[0, 16, 245, 400], [16, 40, 235, 400], [40, 100, 215, 400]]))
foreign.push(...steel('JIS', 'jis_sm490a', 'JIS SM490A', 'JIS G 3106', 205000, [[0, 16, 325, 490], [16, 40, 315, 490], [40, 100, 295, 490]]))
foreign.push(...steel('GB', 'gb_q235b', 'GB Q235B', 'GB/T 700-2006', 206000, [[0, 16, 235, 370], [16, 40, 225, 370], [40, 100, 215, 370]]))
foreign.push(...steel('GB', 'gb_q345b', 'GB Q345B', 'GB/T 1591-2008', 206000, [[0, 16, 345, 470], [16, 40, 335, 470], [40, 63, 325, 470], [63, 80, 315, 470], [80, 100, 305, 470]],
  { note: ['GB/T 1591-2018 đã thay mác Q345 bằng Q355.', 'GB/T 1591-2018 replaced grade Q345 with Q355.'] }))
foreign.push(...steel('GB', 'gb_q355b', 'GB Q355B', 'GB/T 1591-2018', 206000, [[0, 16, 355, 470], [16, 40, 345, 470], [40, 63, 335, 470], [63, 80, 325, 470], [80, 100, 315, 470]]))
// steel_s235 is the code of the first sample library; projects may refer to it.
foreign.push(...steel('EN', 'en_s235', 'EN S235', 'EN 10025-2', 210000, [[0, 16, 235, 360], [16, 40, 225, 360], [40, 100, 215, 360]], { codes: ['steel_s235'] }))
foreign.push(...steel('EN', 'en_s275', 'EN S275', 'EN 10025-2', 210000, [[0, 16, 275, 410], [16, 40, 265, 410], [40, 63, 255, 410], [63, 80, 245, 410], [80, 100, 235, 410]]))
foreign.push(...steel('EN', 'en_s355', 'EN S355', 'EN 10025-2', 210000, [[0, 16, 355, 470], [16, 40, 345, 470], [40, 63, 335, 470], [63, 80, 325, 470], [80, 100, 315, 470]]))
const cold = { note: ['Thép tấm mạ cán nguội cho xà gồ. f_u theo số liệu dự án; G450 chỉ dùng đủ 450 MPa khi có thí nghiệm độ dẻo.', 'Coated cold-formed sheet for purlins. f_u from project data; G450 may use the full 450 MPa only with ductility tests.'] }
steel('AS', 'as_g350', 'AS 1397 G350', 'AS 1397', 200000, [[0, 0, 350, 420]], cold)
steel('AS', 'as_g450', 'AS 1397 G450', 'AS 1397', 200000, [[0, 0, 450, 480]], cold)
const V12 = 'TCVN 5575:2012'
const old12 = ['TCVN 5575:2012 đã được thay bằng TCVN 5575:2024. Đối chiếu Phụ lục B của bản 2024 trước khi dùng cho hồ sơ mới.', 'TCVN 5575:2012 was replaced by TCVN 5575:2024. Compare with Annex B of the 2024 edition before use in a new design.']
const vnSteel = [
  ['cct34', 'CCT34', 5, [[0, 20, 220, 340, 210], [20, 40, 210, 340, 200], [40, 100, 200, 340, 190]]],
  ['cct38', 'CCT38', 5, [[0, 20, 240, 380, 230], [20, 40, 230, 380, 220], [40, 100, 220, 380, 210]]],
  ['cct42', 'CCT42', 5, [[0, 20, 260, 420, 245], [20, 40, 250, 420, 240], [40, 100, 240, 420, 230]]],
  ['09mn2', '09Mn2', 6, [[0, 20, 310, 450, 295], [20, 30, 300, 450, 285]]],
  ['14mn2', '14Mn2', 6, [[0, 20, 340, 460, 325], [20, 30, 330, 460, 315]]],
  ['16mnsi', '16MnSi', 6, [[0, 20, 320, 490, 305], [20, 30, 300, 480, 285], [30, 60, 290, 470, 275]]],
  ['09mn2si', '09Mn2Si', 6, [[0, 20, 330, 480, 315], [20, 30, 310, 470, 295], [30, 60, 290, 460, 275]]],
  ['10mn2si1', '10Mn2Si1', 6, [[0, 20, 360, 510, 345], [20, 30, 350, 500, 335], [30, 60, 340, 480, 325]]],
].flatMap(([id, grade, table, bands]) => bands.map(([lo, hi, fy, fu, f]) => add('steel', 'VN', `vn_${id}_t${hi}`, grade, `TCVN ${grade}${band(lo, hi)}`, V12, 'published',
  { ...metal(210000), yield_strength: fy, ultimate_strength: fu, design_yield_strength: f, thickness_min: lo, thickness_max: hi }, { source: `TCVN 5575:2012, Bảng ${table}`, note: old12 })))
for (const s of foreign) {
  const p = s.properties; const t = p.thickness_max ?? 20
  const fits = vnSteel.filter(v => v.properties.thickness_min < t && t <= v.properties.thickness_max && v.properties.yield_strength <= p.yield_strength && v.properties.ultimate_strength <= p.ultimate_strength)
  const best = fits.sort((a, b) => b.properties.yield_strength - a.properties.yield_strength || b.properties.ultimate_strength - a.properties.ultimate_strength)[0]
  if (!best) continue
  const limit = p.thickness_max ? ['', ''] : [' So ở t ≤ 20 mm.', ' Compared at t ≤ 20 mm.']
  ref(s, best, 'design', [`Mác Việt Nam cao nhất có f_y và f_u không vượt mác gốc (${best.properties.yield_strength}/${best.properties.ultimate_strength} so với ${p.yield_strength}/${p.ultimate_strength} MPa).${limit[0]} Dùng thẳng mác gốc theo TCVN 5575:2024 thì lấy γ_M = 1,10 cho thép theo tiêu chuẩn nước ngoài.`,
    `Highest Vietnamese grade with f_y and f_u not above the source (${best.properties.yield_strength}/${best.properties.ultimate_strength} against ${p.yield_strength}/${p.ultimate_strength} MPa).${limit[1]} To use the source grade itself with TCVN 5575:2024, take γ_M = 1.10 for steel to foreign standards.`])
}

// ---- 2. Bolts ----
const bolts = {}
const inVN = { 4.6: [150, 170], 5.6: [190, 210], 5.8: [200, 200], 6.6: [230, 250], 8.8: [320, 400], '10.9': [400, 500] }
const CLASSES = ['4.6', '5.6', '5.8', '6.6', '6.8', '8.8', '10.9', '12.9']
const strength = c => { const [a, b] = c.split('.').map(Number); return [a * b * 10, a * 100] }
for (const c of CLASSES.filter(c => inVN[c])) { const [fy, fu] = strength(c); bolts[c] = add('bolt', 'VN', `vn_bolt_${c.replace('.', '_')}`, c, [`Bu lông ${c} (TCVN)`, `Bolt ${c} (TCVN)`], V12, 'published',
  { yield_strength: fy, ultimate_strength: fu, design_shear_strength: inVN[c][0], design_bolt_tension: inVN[c][1] }, { source: 'TCVN 5575:2012, Bảng 10',
    note: ['f_vb, f_tb là cường độ tính toán theo TCVN 5575:2012. Bản 2024 tính lại theo hệ số nhân f_ub (Bảng 5).', 'f_vb and f_tb are design strengths of TCVN 5575:2012. The 2024 edition uses factors on f_ub (Table 5).'] }) }
const F = { 'ASTM A307': ['A307', 414, null, 'a307'], 'ASTM A325M': ['A325M', 830, 634, 'a325m'], 'ASTM A490M': ['A490M', 1040, 896, 'a490m'] }
const toVN = { A307: '4.6', A325M: '8.8', A490M: '10.9' }
for (const edition of ['360-10', '360-16']) for (const [name, [key, fu, fy, id]] of Object.entries(F)) {
  const g = gradesOf(edition)[key]
  const row = add('bolt', 'AISC/ACI', `aisc_${id}_${edition.slice(-2)}`, name, `${name} (AISC ${edition})`, `AISC ${edition}`, edition === '360-16' ? 'original' : 'published',
    { yield_strength: fy, ultimate_strength: fu, nominal_bolt_tension: g.Fnt, nominal_shear_threads_in: g.N, nominal_shear_threads_out: g.X }, { source: `AISC ${edition}, Table J3.2; ${key === 'A307' ? 'ASTM A307' : 'ASTM F3125/F3125M'}` })
  ref(row, bolts[toVN[key]], 'design', [`Cấp bền gần nhất theo f_ub (${strength(toVN[key])[1]} so với ${fu} MPa). Ren, lỗ và lực căng trước của hai hệ khác nhau.`, `Nearest class by f_ub (${strength(toVN[key])[1]} against ${fu} MPa). Threads, holes and pretension differ between the two systems.`])
}
const av = { 4.6: 0.6, 5.6: 0.6, 5.8: 0.5, 6.8: 0.5, 8.8: 0.6, '10.9': 0.5 }
for (const c of CLASSES) {
  const [fy, fu] = strength(c); const listed = av[c]
  const row = add('bolt', 'EN', `en_bolt_${c.replace('.', '_')}`, c, [`Bu lông ${c} (EN)`, `Bolt ${c} (EN)`], listed ? 'EN 1993-1-8' : c === '12.9' ? 'ISO 898-1' : 'ISO property class', listed ? 'published' : 'review', { yield_strength: fy, ultimate_strength: fu, shear_factor: listed }, {
    source: listed ? 'EN 1993-1-8, Table 3.1 and Table 3.4; ISO 898-1' : c === '12.9' ? 'ISO 898-1' : 'f_yb and f_ub from the class designation',
    note: listed ? null : c === '12.9' ? ['EN 1993-1-8 Bảng 3.1 không có cấp 12.9, nên không có hệ số α_v. Cần căn cứ riêng khi dùng cho liên kết.', 'EN 1993-1-8 Table 3.1 does not list class 12.9, so no α_v is given. A separate basis is needed for use in a connection.']
      : ['EN 1993-1-8 Bảng 3.1 và ISO 898-1 hiện hành không có cấp 6.6; TCVN 5575:2012 thì có. Giá trị suy từ ký hiệu cấp bền.', 'EN 1993-1-8 Table 3.1 and the current ISO 898-1 do not list class 6.6; TCVN 5575:2012 does. Values follow from the class designation.'] })
  const target = bolts[c] ?? bolts[{ 6.8: '6.6', 12.9: '10.9' }[c]]
  ref(row, target, 'design', bolts[c] ? ['Cùng cấp bền.', 'Same property class.'] : [`TCVN 5575:2012 không có cấp ${c}; lấy cấp thấp hơn liền kề.`, `TCVN 5575:2012 does not list class ${c}; the next lower class is taken.`])
}

// ---- 3. Chemical anchors: threaded rods and adhesives ----
const rodNote = ['Cấp bền ISO, không có mác thanh ren riêng trong TCVN; so theo f_y và f_u.', 'ISO property class; there is no separate Vietnamese rod grade, compared by f_y and f_u.']
const rod = (design, code, grade, standard, status, fy, fu, d, target, source) => {
  const row = add('anchor_rod', design, code, grade, [`Thanh ren ${grade}`, `Threaded rod ${grade}`], standard, status, { yield_strength: fy, ultimate_strength: fu, diameter_min: d?.[0], diameter_max: d?.[1] }, { source })
  if (target) ref(row, bolts[target], 'design', rodNote)
}
rod('EN', 'rod_hasu_5_8', 'HAS-U 5.8', 'ETA-20/0541', 'published', 400, 500, [8, 39], '5.8', 'Hilti HAS-U, ETA-20/0541 (Hilti data sheet)')
rod('EN', 'rod_hasu_8_8', 'HAS-U 8.8', 'ETA-20/0541', 'published', 640, 800, [8, 39], '8.8', 'Hilti HAS-U, ETA-20/0541 (Hilti data sheet)')
rod('EN', 'rod_hasu_a4_24', 'HAS-U A4 (M8–M24)', 'ETA-20/0541', 'published', 450, 700, [8, 24], '6.6', 'Hilti HAS-U A4, ETA-20/0541 (Hilti data sheet)')
rod('EN', 'rod_hasu_a4_39', 'HAS-U A4 (M27–M39)', 'ETA-20/0541', 'published', 210, 500, [27, 39], null, 'Hilti HAS-U A4, ETA-20/0541 (Hilti data sheet)')
for (const [g, target] of [['36', '4.6'], ['55', '5.6'], ['105', '8.8']]) { const [fy, fu] = RODS[`F1554_${g}`]; rod('AISC/ACI', `rod_f1554_${g}`, `ASTM F1554 Gr.${g}`, 'ASTM F1554', 'published', fy, fu, null, target, 'ASTM F1554') }
const perProduct = ['Chỉ dùng cho đúng sản phẩm, kiểu khoan và nhiệt độ của báo cáo (khoan búa, khô hoặc bão hòa nước, dải nhiệt A). Không quy đổi sang TCVN.', 'Valid only for the product, drilling method and temperature of the report (hammer-drilled, dry or water-saturated, range A). Not converted to TCVN.']
for (const p of ADHESIVE_PRODUCTS) add('adhesive', 'AISC/ACI', `adh_${p.key.toLowerCase().replaceAll('-', '_')}`, p.name.split(' + ')[0], p.name, p.source, 'published',
  { bond_strength_cracked: p.tcr, bond_strength_uncracked: p.tun, diameter_min: p.d, diameter_max: p.d, embedment_min: p.hefmin, embedment_max: p.hefmax, spacing_min: p.smin, edge_min: p.cmin, reference_concrete_strength: p.fcp, bond_exponent_cracked: p.ncr, bond_exponent_uncracked: p.nun, breakout_factor_cracked: p.kc, breakout_factor_uncracked: p.kuncr }, { note: perProduct })
for (const [k, vi, en] of [['OUT', 'ngoài trời', 'outdoor'], ['IN', 'trong nhà', 'indoor']]) add('adhesive', 'AISC/ACI', `adh_aci_${k.toLowerCase()}`, 'ACI 318-19', [`Keo tối thiểu ACI 318-19, ${vi}`, `ACI 318-19 minimum adhesive, ${en}`], 'ACI 318-19', 'original',
  { bond_strength_cracked: BOND_TABLE[k].cr, bond_strength_uncracked: BOND_TABLE[k].un }, { source: 'ACI 318-19, Table 17.6.5.2.5', note: ['Giá trị tối thiểu khi chưa chọn sản phẩm. Nhân 0,4 khi có lực kéo lâu dài.', 'Lower bound where no product is chosen. Multiply by 0.4 for sustained tension.'] })

// ---- 4. Welding electrodes ----
const welds = [['N42', 410, 180], ['N46', 450, 200], ['N50', 490, 215]].map(([g, fwun, fwf]) => add('weld', 'VN', `vn_weld_${g.toLowerCase()}`, g, [`Que hàn ${g}`, `Electrode ${g}`], V12, 'published', { weld_strength: fwun, design_weld_strength: fwf }, { source: 'TCVN 5575:2012, Bảng 8' }))
for (const [g, ksi, vn] of [['E60XX', 60, 0], ['E70XX', 70, 2], ['E80XX', 80, 2]]) {
  // 482 MPa for E70XX is the value used by the connection modules.
  const Fexx = Math.floor(ksi * 6.894757)
  const row = add('weld', 'AISC/ACI', `aws_${g.toLowerCase()}`, g, [`Que hàn ${g}`, `Electrode ${g}`], ksi === 80 ? 'AWS A5.5' : 'AWS A5.1', 'published', { weld_strength: Fexx }, { source: `${ksi === 80 ? 'AWS A5.5' : 'AWS A5.1'}: F_EXX = ${ksi} ksi` })
  const t = welds[vn]
  ref(row, t, 'design', g === 'E80XX' ? [`TCVN 5575:2012 không có loại cao hơn N50; ${t.properties.weld_strength} so với ${Fexx} MPa.`, `TCVN 5575:2012 lists no class above N50; ${t.properties.weld_strength} against ${Fexx} MPa.`]
    : [`Loại gần nhất theo cường độ kim loại hàn (${t.properties.weld_strength} so với ${Fexx} MPa).`, `Nearest class by weld metal strength (${t.properties.weld_strength} against ${Fexx} MPa).`])
}

// ---- 5. Concrete ----
const concrete = {}
// B: R_b,n, R_bt,n, R_b, R_bt, E_b/1000 for heavy concrete, TCVN 5574:2018 Tables 6, 7 and 10.
const TCVN = { 15: [11, 1.1, 8.5, 0.75, 24], 20: [15, 1.35, 11.5, 0.9, 27.5], 25: [18.5, 1.55, 14.5, 1.05, 30], 30: [22, 1.75, 17, 1.15, 32.5], 35: [25.5, 1.95, 19.5, 1.3, 34.5], 40: [29, 2.1, 22, 1.4, 36], 45: [32, 2.25, 25, 1.5, 37], 50: [36, 2.45, 27.5, 1.6, 38], 55: [39.5, 2.6, 30, 1.7, 39], 60: [43, 2.75, 33, 1.8, 39.5], 70: [50, 3, 37, 1.9, 41], 80: [57, 3.3, 41, 2.1, 42], 90: [64, 3.6, 44, 2.15, 42.5], 100: [71, 3.8, 47.5, 2.2, 43] }
for (const [B, [Rbn, Rbtn, Rb, Rbt, Eb]] of Object.entries(TCVN)) concrete[B] = add('concrete', 'VN', `concrete_b${B}`, `B${B}`, [`Bê tông B${B}`, `Concrete B${B}`], 'TCVN 5574:2018', 'published',
  { elastic_modulus: Eb * 1000, poisson_ratio: 0.2, density: 2500, thermal_expansion: 1e-5, cube_strength: Number(B), compressive_strength: Rbn, tensile_strength: Rbtn, design_compressive_strength: Rb, design_tensile_strength: Rbt, ultimate_strain: round(B <= 60 ? 0.0035 : 0.0033 - 0.0005 * (B - 70) / 30, 5) },
  { source: 'TCVN 5574:2018, Bảng 6, Bảng 7, Bảng 10 (bê tông nặng)' })
const EN = [[12, 15], [16, 20], [20, 25], [25, 30], [30, 37], [35, 45], [40, 50], [45, 55], [50, 60], [55, 67], [60, 75], [70, 85], [80, 95], [90, 105]]
const B = Object.keys(TCVN).map(Number)
const below = v => concrete[Math.max(...B.filter(b => b <= v))]; const above = v => { const k = B.filter(b => b >= v); return k.length ? concrete[Math.min(...k)] : null }
for (const [fck, cube] of EN) {
  const fcm = fck + 8
  const row = add('concrete', 'EN', `en_c${fck}_${cube}`, `C${fck}/${cube}`, [`Bê tông C${fck}/${cube}`, `Concrete C${fck}/${cube}`], 'EN 1992-1-1:2004', 'published',
    { elastic_modulus: Math.round(22000 * (fcm / 10) ** 0.3 / 10) * 10, poisson_ratio: 0.2, density: 2500, thermal_expansion: 1e-5, cube_strength: cube, compressive_strength: fck, tensile_strength: round(fck <= 50 ? 0.3 * fck ** (2 / 3) : 2.12 * Math.log(1 + fcm / 10), 2), ultimate_strain: round((fck <= 50 ? 3.5 : 2.6 + 35 * ((90 - fck) / 100) ** 4) / 1000, 5) },
    { source: 'EN 1992-1-1:2004, Table 3.1 (E_cm, f_ctm, ε_cu2)' })
  const lo = below(cube); const hi = above(cube)
  const exact = ['Cùng cường độ mẫu lập phương 150 mm, bảo đảm 95 %: B = f_ck,cube.', 'Same 150 mm cube strength at 95 % assurance: B = f_ck,cube.']
  if (lo === hi) { ref(row, lo, 'design', exact); ref(row, lo, 'supply', exact) } else {
    ref(row, lo, 'design', [`Cấp B lớn nhất không vượt f_ck,cube = ${cube} MPa.`, `Highest class B not above f_ck,cube = ${cube} MPa.`])
    if (hi) ref(row, hi, 'supply', [`Cấp B nhỏ nhất đạt f_ck,cube = ${cube} MPa.`, `Lowest class B that reaches f_ck,cube = ${cube} MPa.`])
  }
}
/** Cube strength that EN 1992-1-1 pairs with a 150 × 300 cylinder strength, straight line between classes. */
const cubeOf = fc => { const i = EN.findIndex(([f]) => f >= fc); const [f1, c1] = EN[i - 1]; const [f2, c2] = EN[i]; return c1 + (c2 - c1) * (fc - f1) / (f2 - f1) }
/** Cylinder strength of class B used by the connection modules: 0.8B, and 35 at B45. */
const cylinderOf = b => concreteOf(`B${b}`)?.fc ?? 0.8 * b
for (const [psi, fc] of [[2500, 17], [3000, 21], [3500, 24], [4000, 28], [4500, 31], [5000, 35], [6000, 41], [7000, 48], [8000, 55]]) {
  const row = add('concrete', 'AISC/ACI', `aci_fc${fc}`, `f'c ${fc}`, [`Bê tông f'c ${fc} MPa (${psi} psi)`, `Concrete f'c ${fc} MPa (${psi} psi)`], 'ACI 318-19', 'original',
    { elastic_modulus: Math.round(4700 * Math.sqrt(fc) / 10) * 10, poisson_ratio: 0.2, density: 2400, thermal_expansion: 1e-5, compressive_strength: fc, tensile_strength: round(0.62 * Math.sqrt(fc), 2), ultimate_strain: 0.003 },
    { source: 'ACI 318-19, 19.2.1, 19.2.2.1(b), 19.2.3.1, 22.2.2.1', note: ["Cường độ kéo là cường độ kéo khi uốn f_r = 0,62√f'c.", "The tensile strength is the modulus of rupture f_r = 0.62√f'c."] })
  const cube = cubeOf(fc); const lo = below(cube); const hi = concrete[Math.min(...B.filter(b => cylinderOf(b) >= fc))]
  ref(row, lo, 'design', [`Cấp B lớn nhất không vượt cường độ lập phương ${round(cube, 1)} MPa ứng với trụ ${fc} MPa theo các cặp của EN 1992-1-1. Gần đúng: f'c của ACI có xác suất bảo đảm thấp hơn 95 %.`, `Highest class B not above the cube strength ${round(cube, 1)} MPa that the EN 1992-1-1 pairs give for a ${fc} MPa cylinder. Approximate: the assurance of f'c in ACI is below 95 %.`])
  ref(row, hi, 'supply', [`Cấp B nhỏ nhất có f'c quy đổi 0,8B (35 ở B45) đạt ${fc} MPa: ${round(cylinderOf(hi.properties.cube_strength), 1)} MPa. Gần đúng, mẫu trụ thí nghiệm là căn cứ cuối.`, `Lowest class B whose converted f'c of 0.8B (35 at B45) reaches ${fc} MPa: ${round(cylinderOf(hi.properties.cube_strength), 1)} MPa. Approximate; cylinder tests decide.`])
}

// ---- 6. Reinforcing bars ----
const bars = {}
for (const [g, fy, fu, A, Rs, Rsw, code] of [['CB240-T', 240, 380, 20, 210, 170, 'rebar_cb240_t'], ['CB300-V', 300, 450, 16, 260, 210, 'rebar_cb300_v'], ['CB400-V', 400, 570, 14, 350, 280, 'steel_cb400'], ['CB500-V', 500, 650, 14, 435, 300, 'rebar_cb500_v']]) {
  const plain = g.endsWith('T'); const std = plain ? 'TCVN 1651-1:2018' : 'TCVN 1651-2:2018'
  bars[g] = add('rebar', 'VN', code, g, [`Cốt thép ${g}`, `Rebar ${g}`], std, 'published', { ...metal(200000), yield_strength: fy, ultimate_strength: fu, elongation: A, design_rebar_strength: Rs, design_rebar_compression: Rs, design_stirrup_strength: Rsw }, { source: `${std}; TCVN 5574:2018, Bảng 13, Bảng 14`,
    note: g === 'CB500-V' ? ['R_sc = 435 MPa chỉ khi tính với tải trọng ngắn hạn; các trường hợp khác lấy 400 MPa.', 'R_sc = 435 MPa applies to short-term loading only; otherwise 400 MPa.'] : plain ? ['Thép tròn trơn.', 'Plain round bar.'] : null })
}
bars['CB500-V'].properties.design_rebar_compression = 400
const bar = (design, code, grade, standard, status, fy, fu, source, lo, hi, note) => {
  const row = add('rebar', design, code, grade, [`Cốt thép ${grade}`, `Rebar ${grade}`], standard, status, { ...metal(200000), yield_strength: fy, ultimate_strength: fu }, { source, note })
  const same = bars[lo].properties.yield_strength === fy
  const plain = lo === 'CB240-T' ? [' CB240-T là thép trơn: kiểm tra lại neo và nối.', ' CB240-T is a plain bar: check anchorage and laps again.'] : ['', '']
  const text = same ? ['Cùng giới hạn chảy 500 MPa. Kiểm tra thêm f_u/f_y và độ giãn dài khi cần độ dẻo.', 'Same yield strength of 500 MPa. Also check f_u/f_y and elongation where ductility governs.']
    : [`Mác cao nhất có f_y không vượt ${fy} MPa.${plain[0]}`, `Highest grade with f_y not above ${fy} MPa.${plain[1]}`]
  ref(row, bars[lo], 'design', text)
  if (hi) ref(row, bars[hi], 'supply', same ? text : [`Mác thấp nhất có f_y đạt ${fy} MPa.`, `Lowest grade whose f_y reaches ${fy} MPa.`])
}
for (const [g, k, Agt] of [['B500A', 1.05, '2,5'], ['B500B', 1.08, '5,0'], ['B500C', 1.15, '7,5']]) bar('EN', `en_${g.toLowerCase()}`, g, 'EN 1992-1-1, Annex C', 'published', 500, 500 * k, `EN 1992-1-1, Annex C: k = ${k}`, 'CB500-V', 'CB500-V',
  [`f_u = k·f_yk với k = ${String(k).replace('.', ',')}; A_gt ≥ ${Agt} %.`, `f_u = k·f_yk with k = ${k}; A_gt ≥ ${Agt.replace(',', '.')} %.`])
for (const [g, fy, fu, lo, hi] of [[40, 280, 420, 'CB240-T', 'CB300-V'], [60, 420, 550, 'CB400-V', 'CB500-V'], [80, 550, 690, 'CB500-V', null], [100, 690, 790, 'CB500-V', null]]) bar('AISC/ACI', `astm_a615_${g}`, `ASTM A615 Gr.${g}`, 'ASTM A615/A615M', 'original', fy, fu, 'ACI 318-19, Table 20.2.1.3(a); ASTM A615/A615M-20', lo, hi, null)
for (const [g, fy, fu, lo, hi] of [[60, 420, 550, 'CB400-V', 'CB500-V'], [80, 550, 690, 'CB500-V', null]]) bar('AISC/ACI', `astm_a706_${g}`, `ASTM A706 Gr.${g}`, 'ASTM A706/A706M', 'review', fy, fu, 'ASTM A706/A706M', lo, hi, null)

const order = ['steel', 'bolt', 'anchor_rod', 'adhesive', 'weld', 'concrete', 'rebar']
rows.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category))
const text = `{"version":"${SEED_VERSION}","materials":[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]}\n`
const file = new URL('../database/seeds/materials.json', import.meta.url)
if (process.argv.includes('--check')) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) { console.error('materials.json is out of date: run node scripts/build-materials-seed.mjs'); process.exit(1) } } else { fs.writeFileSync(file, text); console.log(`${rows.length} materials`) }
