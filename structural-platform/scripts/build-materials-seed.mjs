/**
 * Builds database/seeds/materials.json, the material library shared by the Laravel seeder and the browser demo.
 *   node scripts/build-materials-seed.mjs          writes the file
 *   node scripts/build-materials-seed.mjs --check  fails when the committed file is out of date
 * Units: MPa, mm, kg/m³, 1/°C. Change SEED_VERSION when rows are added, so that installed databases receive them.
 * Status of a row: original = compared with the page of the standard; published = read from a published copy or table of
 * the standard; review = outside the cited standard or not confirmed, must be checked before use.
 */
import fs from 'node:fs'

const SEED_VERSION = 'materials-2027-04'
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
  { note: ['GB/T 1591-2018 đã thay mác Q345 bằng Q355. TCVN 5575:2024 Bảng M.2 ghi f_y thấp hơn cho t > 16 mm: 325 (đến 35 mm) và 295 (đến 50 mm).', 'GB/T 1591-2018 replaced grade Q345 with Q355. TCVN 5575:2024 Table M.2 gives a lower f_y for t > 16 mm: 325 (to 35 mm) and 295 (to 50 mm).'] }))
foreign.push(...steel('GB', 'gb_q355b', 'GB Q355B', 'GB/T 1591-2018', 206000, [[0, 16, 355, 470], [16, 40, 345, 470], [40, 63, 335, 470], [63, 80, 325, 470], [80, 100, 315, 470]]))
// steel_s235 is the code of the first sample library; projects may refer to it.
foreign.push(...steel('EN', 'en_s235', 'EN S235', 'EN 10025-2', 210000, [[0, 16, 235, 360], [16, 40, 225, 360], [40, 100, 215, 360]], { codes: ['steel_s235'] }))
foreign.push(...steel('EN', 'en_s275', 'EN S275', 'EN 10025-2', 210000, [[0, 16, 275, 410], [16, 40, 265, 410], [40, 63, 255, 410], [63, 80, 245, 410], [80, 100, 235, 410]]))
foreign.push(...steel('EN', 'en_s355', 'EN S355', 'EN 10025-2', 210000, [[0, 16, 355, 470], [16, 40, 345, 470], [40, 63, 335, 470], [63, 80, 325, 470], [80, 100, 315, 470]]))
const cold = { note: ['Thép tấm mạ cán nguội cho xà gồ. f_u theo số liệu dự án; G450 chỉ dùng đủ 450 MPa khi có thí nghiệm độ dẻo.', 'Coated cold-formed sheet for purlins. f_u from project data; G450 may use the full 450 MPa only with ductility tests.'] }
steel('AS', 'as_g350', 'AS 1397 G350', 'AS 1397', 200000, [[0, 0, 350, 420]], cold)
steel('AS', 'as_g450', 'AS 1397 G450', 'AS 1397', 200000, [[0, 0, 450, 480]], cold)
const V24 = 'TCVN 5575:2024'
/** One row per thickness band of a table of TCVN 5575:2024 Annex B. gamma is γ_M of Table 3; E, ρ and α are of Table B.1. */
const TO = [16, 40, 63, 80, 100]
const vn = (id, grade, table, product, fu, yields, { to = TO, gamma = 1.05, note } = {}) => yields.map((fy, i) => add('steel', 'VN', `vn_${id}${to[i] ? `_t${to[i]}` : ''}`, grade, `TCVN ${grade}${band(to[i - 1] ?? 0, to[i])}`, product, 'original',
  { ...metal(206000), yield_strength: fy, ultimate_strength: fu, design_yield_strength: round(fy / gamma, 1), thickness_min: to[i] ? to[i - 1] ?? 0 : null, thickness_max: to[i] ?? null },
  { source: `TCVN 5575:2024, Bảng ${table}`, note: [`f_yd = f_y/γ_M với γ_M = ${String(gamma).replace('.', ',')}${gamma === 1.05 ? '' : '0'} (Bảng 3).${note ? ` ${note[0]}` : ''}`, `f_yd = f_y/γ_M with γ_M = ${gamma}${gamma === 1.05 ? '' : '0'} (Table 3).${note ? ` ${note[1]}` : ''}`] }))
const ISO2 = 'TCVN 9986-2:2013', ISO3 = 'TCVN 9986-3:2014', HR = 'TCVN 6522:2018', HS = 'TCVN 6523:2018', SHAPE = 'TCVN 7571:2019', TUBE = 'TCVN 11228-1:2015'
const plates = [vn('s235', 'S235', 'B.2', ISO2, 360, [235, 225, 215, 215, 215]), vn('s275', 'S275', 'B.2', ISO2, 410, [275, 265, 255, 245, 235]), vn('s355', 'S355', 'B.2', ISO2, 470, [355, 345, 335, 325, 315])].flat()
vn('s450', 'S450', 'B.2', ISO2, 550, [450, 430, 410, 390, 380], { note: ['Chỉ áp dụng cho sản phẩm dài.', 'Long products only.'] })
const normalized = { note: ['Thép thường hóa, chất lượng D, E.', 'Normalized steel, qualities D and E.'] }
for (const [g, fu, y] of [['S275N', 370, [275, 265, 255, 245, 235]], ['S355N', 470, [355, 345, 335, 325, 315]], ['S420N', 520, [420, 400, 390, 370, 360]], ['S460N', 540, [460, 440, 430, 410, 400]]]) vn(g.toLowerCase(), g, 'B.5', ISO3, fu, y, normalized)
const sheet = { to: [], note: ['Tấm mỏng cán nóng, dày đến 6 mm.', 'Hot-rolled sheet, up to 6 mm thick.'] }
for (const [fy, fu] of [[235, 330], [275, 370], [355, 450]]) vn(`hr${fy}`, `HR${fy}`, 'B.6', HR, fu, [fy], sheet)
for (const [fy, fu] of [[355, 430], [390, 460], [420, 490], [460, 530], [490, 590]]) vn(`hs${fy}`, `HS${fy}`, 'B.7', HS, fu, [fy], sheet)
const forShape = (vi, en) => ({ note: [`Thép hình (góc A, chữ U, I, H) ${vi}.`, `Sections (angle A, channel US, IS, HS) ${en}.`] })
const shapes = [[['GS400', 400, [245, 235]], ['GS490', 490, [285, 275]], ['GS540', 540, [400, 390]]].map(([g, fu, y]) => vn(g.toLowerCase(), g, 'B.8', SHAPE, fu, y, forShape('công dụng chung', 'for general purposes'))),
  [['WS400', 400, [245, 235]], ['WS490', 490, [325, 315]], ['WS520', 520, [365, 355]], ['WS570', 570, [460, 450]]].map(([g, fu, y]) => vn(g.toLowerCase(), g, 'B.9', SHAPE, fu, y, forShape('cho kết cấu hàn', 'for welded structures')))].flat(2)
vn('bs400', 'BS400', 'B.10', SHAPE, 400, [235, 235], forShape('cho kết cấu xây dựng', 'for building structures'))
// Hot-finished hollow sections: γ_M = 1.10 by row 1 of Table 3.
for (const [g, table, fu, y] of [['S235JRH', 'B.11', 340, [235, 225]], ['S275J0H', 'B.11', 410, [275, 265]], ['S355J0H', 'B.11', 490, [355, 345]], ['S275NH', 'B.12', 370, [275, 265]], ['S355NH', 'B.12', 470, [355, 345]], ['S460NH', 'B.12', 470, [460, 440]]]) vn(g.toLowerCase(), g, table, TUBE, fu, y,
  { gamma: 1.1, note: ['Thép ống, thép hộp tạo hình nóng; f_u cho chiều dày từ 3 mm.', 'Hot-finished hollow section; f_u for a thickness of 3 mm and more.'] })
const values = p => `${p.yield_strength}/${p.ultimate_strength}`
for (const s of foreign) {
  const p = s.properties; const t = p.thickness_max ?? 16
  const fits = [...plates, ...shapes].filter(v => v.properties.thickness_min < t && t <= v.properties.thickness_max)
  // Nearest grade on each side; a plate grade comes before a section grade of the same strength.
  const nearest = (ok, sign) => fits.filter(v => ok(v.properties.yield_strength, p.yield_strength) && ok(v.properties.ultimate_strength, p.ultimate_strength))
    .sort((a, b) => sign * (a.properties.yield_strength - b.properties.yield_strength) || sign * (a.properties.ultimate_strength - b.properties.ultimate_strength))[0]
  const lo = nearest((a, b) => a <= b, -1); const hi = nearest((a, b) => a >= b, 1)
  const tail = [` So ở t = ${t} mm. Dùng thẳng mác gốc theo TCVN 5575:2024 thì lấy γ_M = 1,10 (Bảng 3, thép theo tiêu chuẩn nước ngoài).`, ` Compared at t = ${t} mm. To use the source grade itself with TCVN 5575:2024, take γ_M = 1.10 (Table 3, steel to foreign standards).`]
  const equal = lo && lo === hi
  for (const [target, purpose, vi, en] of [[lo, 'design', 'Mác Việt Nam cao nhất có f_y và f_u không vượt mác gốc', 'Highest Vietnamese grade with f_y and f_u not above the source'], [hi, 'supply', 'Mác Việt Nam thấp nhất có f_y và f_u không dưới mác gốc', 'Lowest Vietnamese grade with f_y and f_u not below the source']]) {
    if (!target) continue
    ref(s, target, purpose, [`${equal ? 'Cùng f_y và f_u' : vi} (${values(target.properties)} so với ${values(p)} MPa).${tail[0]}`, `${equal ? 'Same f_y and f_u' : en} (${values(target.properties)} against ${values(p)} MPa).${tail[1]}`])
  }
}

// ---- 2. Bolts ----
const bolts = {}
// f_ub, f_yb, f_vb, f_tb of TCVN 5575:2024 Table C.4.
const inVN = { 5.6: [500, 300, 210, 225], 5.8: [500, 400, 210, 210], 8.8: [830, 660, 332, 448], '10.9': [1040, 940, 416, 728], 12.9: [1220, 1100, 427, 854] }
const CLASSES = ['4.6', '5.6', '5.8', '6.6', '6.8', '8.8', '10.9', '12.9']
const strength = c => { const [a, b] = c.split('.').map(Number); return [a * b * 10, a * 100] }
for (const c of CLASSES.filter(c => inVN[c])) { const [fu, fy, fvb, ftb] = inVN[c]; bolts[c] = add('bolt', 'VN', `vn_bolt_${c.replace('.', '_')}`, c, [`Bu lông ${c} (TCVN)`, `Bolt ${c} (TCVN)`], V24, 'original',
  { yield_strength: fy, ultimate_strength: fu, design_shear_strength: fvb, design_bolt_tension: ftb }, { source: 'TCVN 5575:2024, Bảng C.4 và Bảng 5',
    note: ['f_ub, f_yb là giá trị nhỏ nhất theo TCVN 1916:1995, nên có thể cao hơn trị danh nghĩa của cấp bền. f_vb, f_tb là cường độ tính toán của liên kết một bu lông.' + (c === '5.8' ? ' Bảng C.4 in 210 MPa; công thức của Bảng 5 cho 0,41·500 = 205 MPa.' : ''), 'f_ub and f_yb are the minimum values of TCVN 1916:1995 and may exceed the nominal values of the class. f_vb and f_tb are design strengths of a single-bolt connection.' + (c === '5.8' ? ' Table C.4 prints 210 MPa; the formula of Table 5 gives 0.41·500 = 205 MPa.' : '')] }) }
const sameClass = ['Cùng cấp bền; TCVN 5575:2024 lấy f_ub, f_yb nhỏ nhất theo TCVN 1916:1995.', 'Same property class; TCVN 5575:2024 uses the minimum f_ub and f_yb of TCVN 1916:1995.']
const F = { 'ASTM A307': ['A307', 414, null, 'a307'], 'ASTM A325M': ['A325M', 830, 634, 'a325m'], 'ASTM A490M': ['A490M', 1040, 896, 'a490m'] }
const toVN = { A307: '5.6', A325M: '8.8', A490M: '10.9' }
// AISC Table J3.2M: F_nt, F_nv with and without threads in the shear plane. 360-10 prints 457 MPa for 68 ksi, which 360-16 corrects to 469.
const J32 = { '360-10': { A307: [310, 188, 188], A325M: [620, 372, 457], A490M: [780, 457, 579] }, '360-16': { A307: [310, 186, 186], A325M: [620, 372, 469], A490M: [780, 469, 579] } }
for (const edition of ['360-10', '360-16']) for (const [name, [key, fu, fy, id]] of Object.entries(F)) {
  const [Fnt, N, X] = J32[edition][key]
  const row = add('bolt', 'AISC/ACI', `aisc_${id}_${edition.slice(-2)}`, name, `${name} (AISC ${edition})`, `AISC ${edition}`, edition === '360-16' ? 'original' : 'published',
    { yield_strength: fy, ultimate_strength: fu, nominal_bolt_tension: Fnt, nominal_shear_threads_in: N, nominal_shear_threads_out: X }, { source: `AISC ${edition}, Table J3.2; ${key === 'A307' ? 'ASTM A307' : 'ASTM F3125/F3125M'}` })
  const t = bolts[toVN[key]], own = t.properties.ultimate_strength
  ref(row, t, own <= fu ? 'design' : 'supply', own <= fu ? [`Cấp bền gần nhất theo f_ub (${own} so với ${fu} MPa). Ren, lỗ và lực căng trước của hai hệ khác nhau.`, `Nearest class by f_ub (${own} against ${fu} MPa). Threads, holes and pretension differ between the two systems.`]
    : [`TCVN 5575:2024 bắt đầu từ cấp 5.6 (f_ub = ${own} so với ${fu} MPa), nên chỉ thay được theo hướng mạnh hơn.`, `TCVN 5575:2024 starts at class 5.6 (f_ub = ${own} against ${fu} MPa), so only a stronger class is available.`])
}
const av = { 4.6: 0.6, 5.6: 0.6, 5.8: 0.5, 6.8: 0.5, 8.8: 0.6, '10.9': 0.5 }
for (const c of CLASSES) {
  const [fy, fu] = strength(c); const listed = av[c]
  const row = add('bolt', 'EN', `en_bolt_${c.replace('.', '_')}`, c, [`Bu lông ${c} (EN)`, `Bolt ${c} (EN)`], listed ? 'EN 1993-1-8' : c === '12.9' ? 'ISO 898-1' : 'ISO property class', listed ? 'published' : 'review', { yield_strength: fy, ultimate_strength: fu, shear_factor: listed }, {
    source: listed ? 'EN 1993-1-8, Table 3.1 and Table 3.4; ISO 898-1' : c === '12.9' ? 'ISO 898-1' : 'f_yb and f_ub from the class designation',
    note: listed ? null : c === '12.9' ? ['EN 1993-1-8 Bảng 3.1 không có cấp 12.9, nên không có hệ số α_v. Cần căn cứ riêng khi dùng cho liên kết.', 'EN 1993-1-8 Table 3.1 does not list class 12.9, so no α_v is given. A separate basis is needed for use in a connection.']
      : ['EN 1993-1-8 Bảng 3.1, ISO 898-1 hiện hành và TCVN 5575:2024 đều không có cấp 6.6. Giá trị suy từ ký hiệu cấp bền.', 'EN 1993-1-8 Table 3.1, the current ISO 898-1 and TCVN 5575:2024 do not list class 6.6. Values follow from the class designation.'] })
  if (bolts[c]) { ref(row, bolts[c], 'design', sameClass); ref(row, bolts[c], 'supply', sameClass); continue }
  const lower = { 6.6: '5.6', 6.8: '5.8' }[c]; const higher = c === '4.6' ? '5.6' : '8.8'
  if (lower) ref(row, bolts[lower], 'design', [`TCVN 5575:2024 không có cấp ${c}; lấy cấp thấp hơn liền kề.`, `TCVN 5575:2024 does not list class ${c}; the next lower class is taken.`])
  ref(row, bolts[higher], 'supply', [`TCVN 5575:2024 không có cấp ${c}${lower ? '' : ' và không có cấp thấp hơn'}; lấy cấp cao hơn liền kề.`, `TCVN 5575:2024 does not list class ${c}${lower ? '' : ' or any lower one'}; the next higher class is taken.`])
}

// ---- 3. Chemical anchors: threaded rods and adhesives ----
const rodNote = ['Cấp bền ISO, không có mác thanh ren riêng trong TCVN; so theo f_y và f_u.', 'ISO property class; there is no separate Vietnamese rod grade, compared by f_y and f_u.']
const rod = (design, code, grade, standard, status, fy, fu, d, target, source) => {
  const row = add('anchor_rod', design, code, grade, [`Thanh ren ${grade}`, `Threaded rod ${grade}`], standard, status, { yield_strength: fy, ultimate_strength: fu, diameter_min: d?.[0], diameter_max: d?.[1] }, { source })
  if (target) ref(row, bolts[target], 'design', rodNote)
  return row
}
rod('EN', 'rod_hasu_5_8', 'HAS-U 5.8', 'ETA-20/0541', 'published', 400, 500, [8, 39], '5.8', 'Hilti HAS-U, ETA-20/0541 (Hilti data sheet)')
rod('EN', 'rod_hasu_8_8', 'HAS-U 8.8', 'ETA-20/0541', 'published', 640, 800, [8, 39], '8.8', 'Hilti HAS-U, ETA-20/0541 (Hilti data sheet)')
rod('EN', 'rod_hasu_a4_24', 'HAS-U A4 (M8–M24)', 'ETA-20/0541', 'published', 450, 700, [8, 24], '5.8', 'Hilti HAS-U A4, ETA-20/0541 (Hilti data sheet)')
rod('EN', 'rod_hasu_a4_39', 'HAS-U A4 (M27–M39)', 'ETA-20/0541', 'published', 210, 500, [27, 39], null, 'Hilti HAS-U A4, ETA-20/0541 (Hilti data sheet)')
for (const [g, fy, fu, target] of [['36', 248, 400, null], ['55', 379, 517, '5.6'], ['105', 724, 862, '8.8']]) {
  const row = rod('AISC/ACI', `rod_f1554_${g}`, `ASTM F1554 Gr.${g}`, 'ASTM F1554', 'published', fy, fu, null, target, 'ASTM F1554')
  if (!target) ref(row, plates[0], 'design', ['Bu lông móng theo TCVN 5575:2024 Bảng C.3 làm bằng thép S235B; f_y và f_u lấy theo thép này (235/360 so với 248/400 MPa), f_ba = 0,8f_y.', 'TCVN 5575:2024 Table C.3 makes anchor bolts of steel S235B; f_y and f_u follow that steel (235/360 against 248/400 MPa), f_ba = 0.8f_y.'])
}
add('anchor_rod', 'AISC/ACI', 'stud_aws_type_b', 'AWS D1.1 Type B', ['Đinh hàn có mũ AWS D1.1 loại B', 'Headed stud AWS D1.1 Type B'], 'AWS D1.1', 'published', { yield_strength: 350, ultimate_strength: 450 }, { source: 'AWS D1.1, Type B stud', note: ['Đinh chống cắt của sàn liên hợp, hàn vào dầm; không phải thanh ren.', 'Shear stud of composite slabs, welded to the beam; not a threaded rod.'] })
const perProduct = ['Chỉ dùng cho đúng sản phẩm, kiểu khoan và nhiệt độ của báo cáo (khoan búa, khô hoặc bão hòa nước, dải nhiệt A). Không quy đổi sang TCVN.', 'Valid only for the product, drilling method and temperature of the report (hammer-drilled, dry or water-saturated, range A). Not converted to TCVN.']
const ESR3814 = 'ICC-ES ESR-3814'; const ESR4868 = 'ICC-ES ESR-4868'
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
const ADHESIVE_PRODUCTS = [...family('RE500V3', 'Hilti HIT-RE 500 V3', ESR3814, RE500V3, 0.15, 0.25, true), ...family('HY200V3', 'Hilti HIT-HY 200 V3', ESR4868, HY200V3, 0.1, 0.1, true)]
/** ACI 318-19 Table 17.6.5.2.5: minimum characteristic bond stresses, MPa (200, 650, 300 and 1000 psi). */
const BOND_TABLE = { OUT: { cr: 1.4, un: 4.5 }, IN: { cr: 2.1, un: 7.0 } }
for (const p of ADHESIVE_PRODUCTS) add('adhesive', 'AISC/ACI', `adh_${p.key.toLowerCase().replaceAll('-', '_')}`, p.name.split(' + ')[0], p.name, p.source, 'published',
  { bond_strength_cracked: p.tcr, bond_strength_uncracked: p.tun, diameter_min: p.d, diameter_max: p.d, embedment_min: p.hefmin, embedment_max: p.hefmax, spacing_min: p.smin, edge_min: p.cmin, reference_concrete_strength: p.fcp, bond_exponent_cracked: p.ncr, bond_exponent_uncracked: p.nun, breakout_factor_cracked: p.kc, breakout_factor_uncracked: p.kuncr, anchor_category: Number(p.category) }, { note: perProduct })
for (const [k, vi, en] of [['OUT', 'ngoài trời', 'outdoor'], ['IN', 'trong nhà', 'indoor']]) add('adhesive', 'AISC/ACI', `adh_aci_${k.toLowerCase()}`, 'ACI 318-19', [`Keo tối thiểu ACI 318-19, ${vi}`, `ACI 318-19 minimum adhesive, ${en}`], 'ACI 318-19', 'original',
  { bond_strength_cracked: BOND_TABLE[k].cr, bond_strength_uncracked: BOND_TABLE[k].un }, { source: 'ACI 318-19, Table 17.6.5.2.5', note: ['Giá trị tối thiểu khi chưa chọn sản phẩm. Nhân 0,4 khi có lực kéo lâu dài.', 'Lower bound where no product is chosen. Multiply by 0.4 for sustained tension.'] })

// ---- 4. Welding electrodes ----
const welds = [['E43', 430, 180], ['E51', 510, 225]].map(([g, fwun, fwf]) => add('weld', 'VN', `vn_weld_${g.toLowerCase()}`, g, [`Que hàn ${g} (TCVN)`, `Electrode ${g} (TCVN)`], V24, 'original', { weld_strength: fwun, design_weld_strength: fwf }, { source: 'TCVN 5575:2024, Bảng C.1; TCVN 3223:2000' }))
for (const [g, ksi] of [['E60XX', 60], ['E70XX', 70], ['E80XX', 80]]) {
  // 482 MPa for E70XX is the value used by the connection modules.
  const Fexx = Math.floor(ksi * 6.894757)
  const row = add('weld', 'AISC/ACI', `aws_${g.toLowerCase()}`, g, [`Que hàn ${g}`, `Electrode ${g}`], ksi === 80 ? 'AWS A5.5' : 'AWS A5.1', 'published', { weld_strength: Fexx }, { source: `${ksi === 80 ? 'AWS A5.5' : 'AWS A5.1'}: F_EXX = ${ksi} ksi` })
  const lo = welds.findLast(w => w.properties.weld_strength <= Fexx); const hi = welds.find(w => w.properties.weld_strength >= Fexx)
  const compare = w => `${w.properties.weld_strength} so với ${Fexx} MPa`; const against = w => `${w.properties.weld_strength} against ${Fexx} MPa`
  if (lo) ref(row, lo, 'design', [`Loại cao nhất có f_wun không vượt que hàn gốc (${compare(lo)}).`, `Highest class with f_wun not above the source electrode (${against(lo)}).`])
  if (hi) ref(row, hi, 'supply', [`Loại thấp nhất có f_wun không dưới que hàn gốc (${compare(hi)}).`, `Lowest class with f_wun not below the source electrode (${against(hi)}).`])
}

// ---- 5. Concrete ----
const concrete = {}
// B: R_b,n, R_bt,n, R_b, R_bt, E_b/1000 for heavy concrete, TCVN 5574:2018 Tables 6, 7 and 10.
const TCVN = { 15: [11, 1.1, 8.5, 0.75, 24], 20: [15, 1.35, 11.5, 0.9, 27.5], 25: [18.5, 1.55, 14.5, 1.05, 30], 30: [22, 1.75, 17, 1.15, 32.5], 35: [25.5, 1.95, 19.5, 1.3, 34.5], 40: [29, 2.1, 22, 1.4, 36], 45: [32, 2.25, 25, 1.5, 37], 50: [36, 2.45, 27.5, 1.6, 38], 55: [39.5, 2.6, 30, 1.7, 39], 60: [43, 2.75, 33, 1.8, 39.5], 70: [50, 3, 37, 1.9, 41], 80: [57, 3.3, 41, 2.1, 42], 90: [64, 3.6, 44, 2.15, 42.5], 100: [71, 3.8, 47.5, 2.2, 43] }
// B22.5 (the former M300) and B27.5 are not classes of TCVN 5574:2018. Their values are the straight line between the neighbouring classes.
const middle = (a, b) => TCVN[a].map((v, i) => round((v + TCVN[b][i]) / 2, 3))
const between = { '22.5': middle(20, 25), '27.5': middle(25, 30) }
const interpolated = B => { const [lo, hi, vi, en] = B === '22.5' ? [20, 25, ' (tương ứng mác M300 trước đây)', ' (the former grade M300)'] : [25, 30, '', '']; return [`Cấp trung gian, không có trong bảng của TCVN 5574:2018${vi}. Các giá trị nội suy tuyến tính giữa B${lo} và B${hi}; cần xác nhận trước khi dùng trong thuyết minh nộp thẩm tra.`, `Intermediate class, not in the tables of TCVN 5574:2018${en}. Values are a straight line between B${lo} and B${hi}; confirm them before use in a report for design review.`] }
for (const [B, [Rbn, Rbtn, Rb, Rbt, Eb]] of Object.entries({ ...TCVN, ...between }).sort((a, b) => a[0] - b[0])) concrete[B] = add('concrete', 'VN', `concrete_b${B.replace('.', '_')}`, `B${B}`, [`Bê tông B${B.replace('.', ',')}`, `Concrete B${B}`], between[B] ? 'TCVN 5574:2018 (nội suy / interpolated)' : 'TCVN 5574:2018', between[B] ? 'review' : 'published',
  { elastic_modulus: round(Eb * 1000, 0), poisson_ratio: 0.2, density: 2500, thermal_expansion: 1e-5, cube_strength: Number(B), compressive_strength: Rbn, tensile_strength: Rbtn, design_compressive_strength: Rb, design_tensile_strength: Rbt, ultimate_strain: round(B <= 60 ? 0.0035 : 0.0033 - 0.0005 * (B - 70) / 30, 5) },
  between[B] ? { source: 'Nội suy từ TCVN 5574:2018, Bảng 6, Bảng 7, Bảng 10 (bê tông nặng)', note: interpolated(B) } : { source: 'TCVN 5574:2018, Bảng 6, Bảng 7, Bảng 10 (bê tông nặng)' })
const EN = [[12, 15], [16, 20], [20, 25], [25, 30], [30, 37], [35, 45], [40, 50], [45, 55], [50, 60], [55, 67], [60, 75], [70, 85], [80, 95], [90, 105]]
// Former grades M (mean cube strength, kG/cm²) with the class B they customarily stand for; the other values are those of that class.
for (const [M, B] of [[200, 15], [250, 20], [300, 22.5], [350, 25], [400, 30], [450, 35], [500, 40], [600, 45]]) add('concrete', 'VN', `concrete_m${M}`, `M${M}`, [`Bê tông M${M} (mác cũ)`, `Concrete M${M} (former grade)`], 'Mác cũ / former grade', 'review', concrete[B].properties,
  { source: `Quy đổi thông dụng M${M} ≈ B${B}`, note: [`Mác là cường độ trung bình mẫu lập phương (kG/cm²). Các giá trị lấy theo cấp tương ứng B${String(B).replace('.', ',')}; cần xác nhận với hồ sơ bê tông.`, `The grade is the mean cube strength (kG/cm²). Values are those of the corresponding class B${B}; confirm them with the concrete documents.`] })
// B27.5 is rarely supplied, so it is not proposed as an equivalent.
const B = Object.keys(concrete).map(Number).filter(b => b !== 27.5)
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
/** Cylinder strength of class B used by the connection modules (steel-connections/modules/anchor-products.mjs): 0.8B, and 35 at B45. */
const cylinderOf = b => (b === 45 ? 35 : Math.round(8 * b) / 10)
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
if (process.argv.includes('--check')) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== text) { console.error('materials.json is out of date: run node scripts/build-materials-seed.mjs'); process.exit(1) } } else { fs.writeFileSync(file, text); console.log(`${rows.length} materials`) }
