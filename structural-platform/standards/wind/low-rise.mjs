/** Chapter 28: low-rise buildings, Envelope Procedure. Part 1 (coefficients) and Part 2 (simplified). */
import { SURFACE_NOTE, deriveSlope, edgeWidth, enclosureSection, internalPressure, siteSection, slopeFields, slopeLines, topographic, velocityAt } from './common.mjs'
import { FT, PSF, linear, num, pick, require, tick } from './core.mjs'
import { canvas, local } from './figure.mjs'
import { areaLoads } from './sap-areas.mjs'
import { LAMBDA, PS30_200 } from './tables.mjs'

/** Fig. 28.4-1. Load case A by θ: zones 1, 2, 3, 4, 1E, 2E, 3E, 4E. */
const CASE_A = [[5, [0.4, -0.69, -0.37, -0.29, 0.61, -1.07, -0.53, -0.43]], [20, [0.53, -0.69, -0.48, -0.43, 0.8, -1.07, -0.69, -0.64]], [30, [0.56, 0.21, -0.43, -0.37, 0.69, 0.27, -0.53, -0.48]], [45, [0.56, 0.21, -0.43, -0.37, 0.69, 0.27, -0.53, -0.48]], [90, [0.56, 0.56, -0.37, -0.37, 0.69, 0.69, -0.48, -0.48]]]
const NAMES_A = ['1', '2', '3', '4', '1E', '2E', '3E', '4E']
export const CASE_B = { 1: -0.45, 2: -0.69, 3: -0.37, 4: -0.45, 5: 0.4, 6: -0.29, '1E': -0.48, '2E': -1.07, '3E': -0.53, '4E': -0.48, '5E': 0.61, '6E': -0.43 }
export const caseA = theta => Object.fromEntries(NAMES_A.map((z, k) => [z, linear(CASE_A.map(([t, v]) => [t, v[k]]), theta)]))
export { CASE_B as caseB }

const geometrySection = more => ({ title: ['Hình dạng nhà', 'Building geometry'], fields: [
  pick('roof', 'Dạng mái', 'Roof', 'gable', [['gable', 'Hai dốc', 'Gable'], ['hip', 'Bốn dốc', 'Hip'], ['flat', 'Bằng', 'Flat']]),
  num('D', 'Bề rộng D, vuông góc đỉnh mái (m)', 'Width D, normal to the ridge (m)', 24), num('W', 'Chiều dài W, dọc đỉnh mái (m)', 'Length W, along the ridge (m)', 48), num('he', 'Chiều cao mép mái h_{e} (m)', 'Eave height h_{e} (m)', 8), ...slopeFields(num('theta', 'Góc dốc mái θ (độ)', 'Roof angle θ (deg)', 10, { max: 90 }), { show: i => i.roof !== 'flat' }), ...more] })
function geometry(ctx, i, clause, limit = 10) {
  const theta = i.roof === 'flat' ? 0 : i.theta; const rise = i.D / 2 * Math.tan(theta * Math.PI / 180); const eave = limit === 10 ? theta <= 10 : theta < 10
  if (i.roof === 'hip') require(i.W >= i.D, 'Mái bốn dốc: cần W ≥ D.', 'Hip roof: W ≥ D is needed.')
  if (i.roof !== 'flat') slopeLines(ctx, i)
  const h = eave ? ctx.given('h', i.he, 'm', '26.2', ['cao độ mép mái', 'eave height']) : ctx.calc('h', ['h_{e} + chiều cao mái/2', 'h_{e} + rise/2'], '[e] + [r] / 2', { e: i.he, r: rise }, 'm', '26.2')
  ctx.limit(['Chiều cao h', 'Height h'], h, '≤', 60 * FT, 'm', '26.2', 'h > 18,3 m: không phải nhà thấp tầng.', 'h > 18.3 m: not a low-rise building.'); ctx.limit(['Chiều cao h so với cạnh nhỏ nhất của mặt bằng', 'Height h against the least plan dimension'], h, '≤', Math.min(i.D, i.W), 'm', '26.2', 'h lớn hơn cạnh nhỏ nhất của mặt bằng: không phải nhà thấp tầng (26.2).', 'h exceeds the least plan dimension: not a low-rise building (26.2).')
  const a = edgeWidth(ctx, Math.min(i.D, i.W), h, clause)
  return { theta, rise, h, a }
}

export const envelopeFull = {
  id: 'low-rise-envelope', group: 'envelope', ref: 'Fig. 28.4-1', shape: 'gable', editions: ['7-10'],
  title: ['Nhà thấp tầng: đủ tường chắn mái, mái đua, địa hình', 'Low-rise buildings with parapets, overhangs and topography'],
  scope: ['MWFRS của nhà thấp tầng (h ≤ 18,3 m và không lớn hơn cạnh nhỏ nhất) kín hoặc kín một phần: trường hợp A, B, xoắn, tường chắn mái, mái đua, lực đáy và tải tối thiểu.', 'MWFRS of enclosed or partially enclosed low-rise buildings (h ≤ 18.3 m and not above the least plan dimension): load cases A and B, torsion, parapets, overhangs, base forces and the minimum load.'],
  basis: ['ASCE/SEI 7-10, Chương 26 và Chương 28 Phần 1 (phương pháp đường bao).', 'ASCE/SEI 7-10, Chapter 26 and Chapter 28 Part 1 (Envelope Procedure).'],
  sections: [geometrySection([tick('hasParapet', 'Có tường chắn mái (parapet)', 'Parapet', false), num('hp', 'Cao độ đỉnh tường chắn mái h_{p} (m)', 'Height to the top of the parapet h_{p} (m)', 9, { show: i => i.hasParapet }), tick('overhang', 'Có mái đua phía đón gió', 'Windward roof overhang', false)]), siteSection(), enclosureSection(),
    { title: ['Tải nhập SAP2000', 'SAP2000 loads'], fields: [tick('sap', 'Lập bảng tải lên phần tử tấm (mái bằng, hai dốc)', 'Tabulate the area loads (flat and gable roofs)', false, { show: i => i.roof !== 'hip' }), pick('sapCorners', 'Dải mép E', 'Edge strips E', 'both', [['both', 'Đặt ở cả hai góc, 8 trường hợp', 'At both corners, 8 patterns'], ['each', 'Lần lượt từng góc, 16 trường hợp', 'Each corner in turn, 16 patterns']], { show: i => i.roof !== 'hip' && i.sap })] }],
  derive: deriveSlope,
  run(ctx, i) {
    if (i.hasParapet) require(i.hp >= i.he, 'Đỉnh tường chắn mái phải cao hơn mép mái.', 'The top of the parapet must be above the eave.')
    ctx.block('Kích thước, áp lực vận tốc, áp lực trong', 'Geometry, velocity pressure, internal pressure')
    const { theta, rise, h, a } = geometry(ctx, i, 'Fig. 28.4-1'); const options = { floor30: true, table: '28.3-1', equation: '28.3-1' }
    const { q } = velocityAt(ctx, i, h, { ...options, name: 'h' }); const { GCpi } = internalPressure(ctx, i)
    const zone2 = (L, name) => ctx.calc(name, 'min(0.5L; 2.5h_{e})', 'min(0.5 · [L]; 2.5 · [e])', { L, e: i.he }, 'm', ['Hình 28.4-1, chú thích 8', 'Fig. 28.4-1, note 8'])
    const A = caseA(theta); const row = (z, g) => [z, g, q * g, q * (g - GCpi), q * (g + GCpi)]; const head = [['Vùng', 'Zone'], 'GC_{pf}', 'q_{h}GC_{pf} (kPa)', ['p, trong dương', 'p, +GC_{pi}'], ['p, trong âm', 'p, −GC_{pi}']]
    ctx.block('Trường hợp A, gió vuông góc đỉnh mái', 'Load case A, wind normal to the ridge')
    ctx.calc(['p, vùng 1', 'p, zone 1'], 'q_{h}(GC_{pf} − GC_{pi})', '[q] · ([g] − (−[i]))', { q, g: A[1], i: GCpi }, 'kPa', 'Eq. 28.4-1'); ctx.table(['Áp lực thiết kế', 'Design pressures'], head, NAMES_A.map(z => row(z, A[z])), 'Fig. 28.4-1', { 1: 3 })
    if (rise > 0) zone2(i.D, ['Bề rộng vùng 2 tính từ mép mái', 'Zone 2 width from the eave'])
    ctx.block('Trường hợp B, gió song song đỉnh mái', 'Load case B, wind parallel to the ridge')
    ctx.table(['Áp lực thiết kế', 'Design pressures'], head, ['1', '2', '3', '4', '5', '6', '1E', '2E', '3E', '4E', '5E', '6E'].map(z => row(z, CASE_B[z])), 'Fig. 28.4-1', { 1: 2 }); zone2(i.W, ['Bề rộng vùng 2 tính từ mép đón gió', 'Zone 2 width from the windward edge'])
    const torsion = h > 30 * FT
    ctx.block('Trường hợp xoắn', 'Torsional load cases')
    ctx.text('Vùng 1T đến 6T lấy 25% áp lực thiết kế toàn phần của vùng 1 đến 6; tải khác giữ nguyên. Áp dụng lần lượt tại từng góc nhà.', 'Zones 1T to 6T take 25% of the full design pressure of zones 1 to 6; the other pressures are unchanged. Apply at each corner in turn.')
    ctx.table(['25% áp lực thiết kế (kPa)', '25% of the design pressure (kPa)'], [['Vùng', 'Zone'], ['trong dương', '+GC_{pi}'], ['trong âm', '−GC_{pi}']], [...['1', '2', '3', '4'].map(z => [`${z}T`, 0.25 * q * (A[z] - GCpi), 0.25 * q * (A[z] + GCpi)]), ...['5', '6'].map(z => [`${z}T`, 0.25 * q * (CASE_B[z] - GCpi), 0.25 * q * (CASE_B[z] + GCpi)])], ['Hình 28.4-1, chú thích 5', 'Fig. 28.4-1, note 5'])
    ctx.note(torsion ? 'Miễn trường hợp xoắn: nhà một tầng h ≤ 9,1 m; nhà khung nhẹ đến hai tầng; nhà đến hai tầng có sàn mềm (chú thích 5).' : 'Nhà một tầng h ≤ 9,1 m được miễn trường hợp xoắn (Hình 28.4-1, chú thích 5).', torsion ? 'Exempt from torsion: one-storey buildings with h ≤ 9.1 m; light-frame buildings up to two storeys; buildings up to two storeys with flexible diaphragms (note 5).' : 'One-storey buildings with h ≤ 9.1 m are exempt from the torsional cases (Fig. 28.4-1, note 5).')
    let pw = 0
    if (i.hasParapet || i.overhang) {
      ctx.block('Tường chắn mái và mái đua', 'Parapets and overhangs')
      if (i.hasParapet) { const { q: qp } = velocityAt(ctx, i, i.hp, { ...options, name: 'p' }); pw = ctx.calc(['p_{p}, đón gió', 'p_{p}, windward'], '1.5q_{p}', '1.5 · [q]', { q: qp }, 'kPa', 'Eq. 28.4-2'); ctx.calc(['p_{p}, khuất gió', 'p_{p}, leeward'], '−1.0q_{p}', '−1 · [q]', { q: qp }, 'kPa', 'Eq. 28.4-2') }
      if (i.overhang) ctx.calc(['Mặt dưới mái đua đón gió', 'Underside of the windward overhang'], '0.7q_{h}', '0.7 · [q]', { q }, 'kPa', '28.4.3')
    }
    ctx.block('Lực đáy', 'Base forces')
    const forces = (name, width, wall, edge, roofMain, roofEdge, area, edgeArea, roofArea, roofEdgeArea) => {
      const w = ctx.calc([`${name[0]}: tường`, `${name[1]}: walls`], ['chênh áp vùng × diện tích', 'pressure difference × area'], '[q] · ([m] · [A] + [e] · [E])', { q, m: wall, A: area - edgeArea, e: edge, E: edgeArea }, 'kN', 'Fig. 28.4-1')
      const r = roofArea > 0 ? ctx.calc([`${name[0]}: mái`, `${name[1]}: roof`], ['chênh áp vùng × hình chiếu đứng', 'pressure difference × vertical projection'], '[q] · ([m] · [A] + [e] · [E])', { q, m: roofMain, A: roofArea - roofEdgeArea, e: roofEdge, E: roofEdgeArea }, 'kN', 'Fig. 28.4-1') : 0
      const p = i.hasParapet ? ctx.calc([`${name[0]}: parapet`, `${name[1]}: parapets`], '2.5q_{p}(h_{p} − h_{e})B', '[p] / 1.5 · 2.5 · ([t] − [e]) · [B]', { p: pw, t: i.hp, e: i.he, B: width }, 'kN', '28.4.2') : 0
      const min = ctx.calc([`${name[0]}: tối thiểu`, `${name[1]}: minimum`], '0.77A_{w} + 0.38A_{r}', '0.77 · [w] + 0.38 · [r]', { w: area + (i.hasParapet ? (i.hp - i.he) * width : 0), r: roofArea }, 'kN', '28.4.4')
      const F = ctx.calc([`${name[0]}: F thiết kế`, `${name[1]}: design F`], ['lớn nhất; mái không được làm giảm tổng lực', 'largest; the roof may not reduce the total'], 'max([w] + max([r]; 0) + [p]; [m])', { w, r, p, m: min }, 'kN', ['Hình 28.4-1, chú thích 6; 28.4.4', 'Fig. 28.4-1, note 6; 28.4.4']); ctx.result([`${name[0]}: lực ngang F`, `${name[1]}: horizontal force F`], F, 'kN')
    }
    const roofA = i.roof === 'hip' ? (2 * i.W - i.D) / 2 * rise : i.W * rise; const tan = Math.tan(theta * Math.PI / 180)
    forces(['Vuông góc đỉnh mái', 'Normal to the ridge'], i.W, A[1] - A[4], A['1E'] - A['4E'], A[2] - A[3], A['2E'] - A['3E'], i.W * i.he, 2 * a * i.he, roofA, i.roof === 'hip' ? 0 : 2 * a * rise)
    const end = i.D * i.he + (i.roof === 'gable' ? i.D * rise / 2 : 0); const endEdge = a * i.he + (i.roof === 'gable' ? a * a * tan / 2 : 0) // zones 5E, 6E are a wide, not 2a
    forces(['Song song đỉnh mái', 'Parallel to the ridge'], i.D, CASE_B[5] - CASE_B[6], CASE_B['5E'] - CASE_B['6E'], 0, 0, end, endEdge, 0, 0)
    if (i.roof === 'hip') ctx.note('Hình 28.4-1 vẽ cho mái hai dốc; mái bốn dốc áp dụng theo hướng dẫn của Hình C28.4-1. Lực ngang mái dùng hệ số vùng trong cho cả dải mép.', 'Fig. 28.4-1 is drawn for gable roofs; hip roofs follow the guidance of Fig. C28.4-1. The roof force uses the interior-zone coefficients along the whole length.')
    ctx.result(['Áp lực lớn nhất, vùng 1E', 'Largest pressure, zone 1E'], q * (A['1E'] + GCpi), 'kPa'); ctx.result(['Hút lớn nhất, vùng 2E', 'Largest suction, zone 2E'], q * (Math.min(A['2E'], CASE_B['2E']) - GCpi), 'kPa'); ctx.note(...SURFACE_NOTE)
    if (i.sap && i.roof !== 'hip') sapBlock(ctx, i, { q, GCpi, theta })
    return { q, A, GCpi, theta, rise, h, a }
  },
  sap(i, { geometry: g }) { return i.sap && i.roof !== 'hip' ? areaLoads({ q: g.q, GCpi: g.GCpi, caseA: caseA(g.theta), caseB: CASE_B, corners: i.sapCorners === 'each' }) : null },
  figure(i, { geometry: g }, vi) { return section(i, g, [[g.q * g.A[1], g.q * g.A[2], g.q * g.A[3], g.q * g.A[4]], vi ? 'Trường hợp A, vùng 1 đến 4: áp lực ngoài q_{h}GC_{pf}' : 'Load case A, zones 1 to 4: external pressure q_{h}GC_{pf}'], vi) },
}
function sapBlock(ctx, i, { q, GCpi, theta }) {
  const each = i.sapCorners === 'each'; const loads = areaLoads({ q, GCpi, caseA: caseA(theta), caseB: CASE_B, corners: each })
  ctx.block('Tải lên phần tử tấm SAP2000', 'SAP2000 area loads')
  ctx.text('Gió X dọc đỉnh mái, từ tường hồi A sang C; gió Y ngang nhà, từ tường dọc B sang D; dấu + và − của tên tải là chiều gió. Số 1: áp lực trong dương, số 2: áp lực trong âm.', 'Wind X runs along the ridge from end wall A to C, wind Y across from side wall B to D; + and − in a pattern name give the direction. Number 1: positive internal pressure, 2: negative.')
  ctx.text('Giá trị dương ép vào mặt tấm: trục địa phương 3 của tấm phải hướng vào trong nhà, nếu hướng ra ngoài thì đổi dấu.', 'Plus presses on the surface: local axis 3 of the areas must point into the building; reverse the signs when it points outward.')
  for (let k = 0; k < loads.patterns.length; k += 8) ctx.table(['p (kPa)', 'p (kPa)'], [['Tấm', 'Area'], ['Vị trí', 'Position'], ...loads.patterns.slice(k, k + 8).map(p => p.replace('-', '−'))], loads.rows.map(r => [r.area, r.name, ...r.values.slice(k, k + 8)]), 'Fig. 28.4-1')
  const zone = Math.min(0.5 * i.D, 2.5 * i.he)
  if (theta > 0 && i.D / 2 > zone) ctx.text(`Hệ số vùng 2 và 2E chỉ áp dụng trong ${zone.toFixed(2).replace('.', ',')} m từ mép mái, phần còn lại đến đỉnh mái lấy vùng 3 và 3E. Gán vùng 2 cho cả mặt dốc là thiên về an toàn với lực nhổ (Hình 28.4-1, chú thích 8).`, `Zones 2 and 2E apply within ${zone.toFixed(2)} m of the eave; the rest up to the ridge takes zones 3 and 3E. Zone 2 on the whole slope is conservative for uplift (Fig. 28.4-1, note 8).`)
  ctx.text(each ? 'Chữ cuối của tên tải là góc đón gió đang xét. Trường hợp xoắn và tải tối thiểu 28.4.4 phải xét riêng.' : 'Dải mép E đặt đồng thời ở hai góc của mặt đón gió nên tổng lực lớn hơn tiêu chuẩn, nhưng không thể hiện độ lệch tâm của từng góc. Trường hợp xoắn và tải tối thiểu 28.4.4 phải xét riêng.', each ? 'The last letter of a pattern name is the windward corner considered. Torsional cases and the minimum load of 28.4.4 are separate.' : 'The edge strips E act at both corners of the windward face at once, so the total is above the standard, but the eccentricity of a single corner is not represented. Torsional cases and the minimum load of 28.4.4 are separate.')
}
function section(i, g, [p, title], vi) {
  const f = canvas(760, 310); const k = Math.min(320 / i.D, 150 / (i.he + g.rise)); const G = 265; const x0 = 380 - i.D * k / 2; const x1 = 380 + i.D * k / 2; const eave = G - i.he * k; const top = eave - g.rise * k; const n = v => `${local(v, vi)} kPa`
  f.ground(G); f.poly([[x0, G], [x0, eave], [380, top], [x1, eave], [x1, G]]); f.pressure(x0, G, x0, eave, p[0], n(p[0])); f.pressure(x0, eave, 380, top, p[1], n(p[1])); f.pressure(380, top, x1, eave, p[2], n(p[2])); f.pressure(x1, eave, x1, G, p[3], n(p[3]))
  f.wind(30, G - 60, vi ? 'Gió' : 'Wind'); f.dimH(G + 10, x0, x1, `D = ${local(i.D, vi)} m`); f.dimV(705, G, G - g.h * k, `h = ${local(g.h, vi)} m`, -1); f.title = title
  return f
}

const ZONES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'EOH', 'GOH']; const LABEL = { EOH: 'E_{OH}', GOH: 'G_{OH}' }
/** pS30 in psf at 200 mph for a zone and load case. */
export function ps30(zone, load, theta) {
  const k = ZONES.indexOf(zone); const rows = load === 2 ? PS30_200.filter(r => r[2]).map(r => [r[0], r[2][k]]) : PS30_200.map(r => [r[0], r[1][k]])
  return linear(rows, theta)
}
export const lambda = (exposure, h) => linear(LAMBDA.map(r => [r[0], r[1 + 'BCD'.indexOf(exposure)]]), h / FT)
export const SPEED_NOTE = ['Bảng của tiêu chuẩn tỉ lệ đúng với V^{2}; mô-đun dùng cột V = 200 mph (89,4 m/s, nhiều chữ số nhất) nhân (V/89,4)^{2}, trùng các cột khác tới sai số làm tròn 0,1 psf.', 'The printed table is proportional to V^{2}; the module takes the 200 mph (89.4 m/s) column, which carries the most digits, times (V/89.4)^{2}. This reproduces the other columns within the 0.1 psf rounding.']
/** Prints Kzt at 0.33h and λ, and returns λ·Kzt·(V/89.408)²·0.0479. */
export function simplifiedFactor(ctx, i, h, figure) {
  const z = i.topography === 'none' ? 0 : ctx.calc('z', '0.33h', '0.33 · [h]', { h }, 'm', figure === '28.6-1' ? '28.6.3' : '30.5.2'); const Kzt = topographic(ctx, i, z)
  const l = ctx.given('λ', lambda(i.exposure, h), '', `Fig. ${figure}`, ['nội suy theo h', 'interpolated in h'])
  const S = ctx.calc('(V/V_{200})^{2}', ['V_{200} = 89.408 m/s = 200 mph', 'V_{200} = 89.408 m/s = 200 mph'], '([V] / 89.408)^{2}', { V: i.V }, '', `Fig. ${figure}`)
  return { k: l * Kzt * S * PSF, l, Kzt, S }
}
export const envelopeSimplified = {
  id: 'low-rise-simplified', group: 'envelope', ref: 'Fig. 28.6-1', shape: 'gable', editions: ['7-10'],
  title: ['Nhà thấp tầng có tấm cứng, phương pháp đơn giản', 'Simple diaphragm low-rise buildings, simplified method'],
  scope: ['Nhà thấp tầng kín, truyền lực gió qua sàn, mái (simple diaphragm), cứng, hình dạng đều, θ ≤ 45°: áp lực trên hình chiếu đứng và ngang.', 'Enclosed, rigid, regular simple diaphragm low-rise buildings, θ ≤ 45°: pressures on the vertical and horizontal projections.'],
  basis: ['ASCE/SEI 7-10, Chương 28 Phần 2.', 'ASCE/SEI 7-10, Chapter 28 Part 2.'],
  sections: [geometrySection([]), siteSection({ kdNote: ['đã gồm trong bảng', 'included in the table'] })],
  derive: deriveSlope,
  run(ctx, i) {
    require(Math.abs(i.Kd - 0.85) < 1e-9, 'Bảng p_{S30} lập với K_{d} = 0,85.', 'Table p_{S30} is based on K_{d} = 0.85.')
    ctx.block('Kích thước và hệ số điều chỉnh', 'Geometry and adjustment factors'); const { theta, rise, h, a } = geometry(ctx, i, 'Fig. 28.6-1', 9.99); ctx.limit(['Góc dốc mái θ', 'Roof angle θ'], theta, '≤', 45, '°', '28.6.2', 'θ > 45° nằm ngoài 28.6.2.', 'θ > 45° is outside 28.6.2.')
    const s = simplifiedFactor(ctx, i, h, '28.6-1'); const loads = theta > 25 ? [1, 2] : [1]; const P = {}
    const floor = z => ({ A: 16, C: 16, B: 8, D: 8 })[z]
    const report = (name, t, cases) => {
      ctx.block(...name); const rows = []
      for (const load of cases) { P[`${name[1]}${load}`] = {}; for (const z of ZONES) { const table = ps30(z, load, t); const p = table * s.k; P[`${name[1]}${load}`][z] = p; rows.push([z === 'A' ? String(load) : '', LABEL[z] ?? z, table, table * s.S, p, floor(z) ? floor(z) * PSF : 0]) } }
      ctx.calc(['p_{s}, vùng A', 'p_{s}, zone A'], 'λK_{zt}p_{S30}', '[l] · [K] · [t] · [S] · 0.04788', { l: s.l, K: s.Kzt, t: ps30('A', 1, t), S: s.S }, 'kPa', 'Eq. 28.6-1')
      ctx.table(['Áp lực thiết kế', 'Design pressures'], [['Trường hợp', 'Case'], ['Vùng', 'Zone'], ['p_{S30} tại 200 mph (psf)', 'p_{S30} at 200 mph (psf)'], ['p_{S30} tại V (psf)', 'p_{S30} at V (psf)'], 'p_{s} (kPa)', ['Tối thiểu (kPa)', 'Minimum (kPa)']], rows, 'Fig. 28.6-1; 28.6.4', { 2: 1, 3: 1 })
      return P[`${name[1]}1`]
    }
    const A = report(['Trường hợp A, gió vuông góc đỉnh mái', 'Case A, wind normal to the ridge'], Math.max(theta, 5), loads); const B = report(['Trường hợp B, gió song song đỉnh mái (θ = 0°)', 'Case B, wind parallel to the ridge (θ = 0°)'], 5, [1])
    ctx.block('Lực đáy', 'Base forces')
    const roofA = (i.roof === 'hip' ? (2 * i.W - i.D) / 2 : i.W) * rise; const edgeA = i.roof === 'hip' ? 0 : 2 * a * rise
    const force = (name, p, wall, edge, roof, roofEdge) => {
      const F = ctx.calc([`${name[0]}: áp lực bảng`, `${name[1]}: tabulated pressures`], 'p_{A}A_{A} + p_{C}A_{C} + max(p_{B}; 0)A_{B} + max(p_{D}; 0)A_{D}', '[a] · [s] + [c] · [t] + max([b]; 0) · [u] + max([d]; 0) · [v]', { a: p.A, s: edge, c: p.C, t: wall - edge, b: p.B, u: roofEdge, d: p.D, v: roof - roofEdge }, 'kN', ['Hình 28.6-1, chú thích 7', 'Fig. 28.6-1, note 7'])
      const M = ctx.calc([`${name[0]}: tối thiểu`, `${name[1]}: minimum`], '0.77A_{w} + 0.38A_{r}', '0.77 · [w] + 0.38 · [r]', { w: wall, r: roof }, 'kN', '28.6.4'); ctx.result([`${name[0]}: lực ngang F`, `${name[1]}: horizontal force F`], ctx.calc([`${name[0]}: F thiết kế`, `${name[1]}: design F`], '', 'max([f]; [m])', { f: F, m: M }, 'kN'), 'kN')
    }
    force(['Vuông góc đỉnh mái', 'Normal to the ridge'], A, i.W * i.he, 2 * a * i.he, roofA, edgeA); const gable = i.roof === 'gable'
    force(['Song song đỉnh mái', 'Parallel to the ridge'], B, i.D * i.he + (gable ? i.D * rise / 2 : 0), a * i.he + (gable ? a * a * Math.tan(theta * Math.PI / 180) / 2 : 0), 0, 0)
    ctx.note(...SPEED_NOTE); ctx.note('Người thiết kế phải xác nhận các điều kiện của 28.6.2: nhà truyền lực gió qua sàn, mái cứng (simple diaphragm), kín, đều đặn, không mềm, và trường hợp xoắn không chi phối.', 'The designer must confirm the conditions of 28.6.2: simple diaphragm, enclosed, regular, not flexible, and torsion not governing.'); ctx.note('Vùng A đến D: áp lực ngang trên hình chiếu đứng; E đến H: áp lực đứng trên hình chiếu bằng, dấu âm là hút lên. W ở mức tới hạn: 1,0W với LRFD, 0,6W với ASD.', 'Zones A to D: horizontal pressures on the vertical projection; E to H: vertical pressures on the plan, minus is uplift. W is strength level: 1.0W in LRFD, 0.6W in ASD.')
    return { theta, rise, h, a, A }
  },
  figure(i, { geometry: g }, vi) {
    const f = canvas(760, 310); f.title = vi ? 'Trường hợp A, dải giữa: áp lực ngang vùng C (gộp hai mặt tường), áp lực đứng vùng G và H' : 'Case A, interior strip: horizontal pressure of zone C (both walls combined), vertical pressures of zones G and H'
    const k = Math.min(320 / i.D, 150 / (i.he + g.rise)); const G = 265; const x0 = 380 - i.D * k / 2; const x1 = 380 + i.D * k / 2; const eave = G - i.he * k; const top = eave - g.rise * k; const n = v => `${local(v, vi)} kPa`
    f.ground(G); f.poly([[x0, G], [x0, eave], [380, top], [x1, eave], [x1, G]]); f.pressure(x0, G, x0, eave, g.A.C, `C: ${n(g.A.C)}`); f.pressure(x0, top - 6, 380, top - 6, g.A.G, `G: ${n(g.A.G)}`); f.pressure(380, top - 6, x1, top - 6, g.A.H, `H: ${n(g.A.H)}`); f.wind(30, G - 60, vi ? 'Gió' : 'Wind'); f.dimH(G + 10, x0, x1, `D = ${local(i.D, vi)} m`)
    return f
  },
}
