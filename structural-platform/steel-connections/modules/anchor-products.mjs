/**
 * Published design data of common mechanical expansion anchors, and the approximate conversion of
 * Vietnamese concrete classes to the cylinder strength of ACI 318. Every filled value stays editable.
 *
 * Sources (read as published text, not checked against a printed copy):
 *  - Hilti Kwik Bolt TZ2, carbon steel: ICC-ES ESR-4266 (reissued 12/2025), Tables 3, 4 and 6. ACI 355.2 data.
 *  - Hilti HSL-3, carbon steel: ICC-ES ESR-1545 (reissued 03/2026), Tables 2 and 3, case A. ACI 355.2 data.
 *  - Hilti HSA and HSA-R: ETA-11/0374 of 23/05/2022, Tables B6, C1 and C2, compared value by value on the pages of
 *    the document; A_s, f_uk and f_yk from the Hilti data sheet 11/2023. These are EN 1992-4
 *    characteristic values for uncracked concrete only; no ACI 355.2 report was found for this anchor.
 * Left out: Kwik Bolt TZ2 3/4 in at h_ef 121 (k_cr not confirmed) and HSA at h_ef 30 (redundant fixings only).
 * The pullout exponent 0.5 and reference strength 17.2 MPa of HSL-3 are the usual ones and were not read in ESR-1545.
 */
import { cubeClasses, cylinderClasses, live } from '../../materials/library.mjs'
import { libraryPick } from './base.mjs'
/** The rows print k_c in inch-pound units as the reports do; the formulas are SI (N, mm, MPa), so the products carry the SI value (1/2.41). */
const K_SI = { 17: 7.1, 21: 8.8, 24: 10, 27: 11.3 }
const ESR4266 = 'ICC-ES ESR-4266'; const ESR1545 = 'ICC-ES ESR-1545'; const ETA = 'ETA-11/0374'

// size, d, hef, hmin, cac, [c1, s1, c2, s2], Ase, fya, futa, Nsa, kuncr, kcr, Np,uncr, Np,cr (kN at 17.2 MPa, 0: does not govern), n_uncr, n_cr, Vsa
const KBTZ2 = [
  ['3/8"', 9.5, 38, 83, 127, [127, 203, 203, 127], 33.2, 696, 870, 28.9, 24, 21, 0, 0, 0.22, 0.5, 14.4],
  ['3/8"', 9.5, 51, 102, 111, [64, 152, 89, 57], 33.2, 696, 870, 28.9, 24, 21, 0, 0, 0.24, 0.46, 15.1],
  ['3/8"', 9.5, 64, 127, 140, [64, 127, 102, 51], 33.2, 696, 870, 28.9, 24, 17, 18.6, 0, 0.35, 0.28, 15.1],
  ['1/2"', 12.7, 38, 89, 203, [203, 305, 203, 305], 63.6, 664, 786, 50, 27, 24, 0, 0, 0.5, 0.47, 24.6],
  ['1/2"', 12.7, 51, 102, 140, [70, 140, 254, 89], 63.6, 664, 786, 50, 27, 21, 0, 0, 0.42, 0.5, 24.6],
  ['1/2"', 12.7, 64, 127, 171, [70, 248, 203, 76], 63.6, 664, 786, 50, 24, 21, 0, 0, 0.29, 0.48, 30.6],
  ['1/2"', 12.7, 83, 140, 254, [57, 133, 121, 51], 63.6, 664, 786, 50, 24, 17, 0, 0, 0.35, 0.4, 30.6],
  ['5/8"', 15.9, 70, 127, 254, [114, 165, 140, 114], 106, 600, 736, 78, 24, 21, 23.9, 0, 0.5, 0.5, 45.6],
  ['5/8"', 15.9, 83, 140, 292, [89, 140, 178, 70], 106, 600, 736, 78, 24, 21, 0, 0, 0.48, 0.47, 45.6],
  ['5/8"', 15.9, 102, 152, 222, [70, 184, 108, 57], 106, 600, 736, 78, 24, 17, 40, 0, 0.5, 0.5, 45.6],
  ['3/4"', 19.1, 83, 140, 305, [127, 254, 152, 114], 154.4, 584, 730, 112.7, 27, 21, 0, 0, 0.35, 0.36, 61.4],
  ['3/4"', 19.1, 95, 152, 254, [102, 146, 184, 95], 154.4, 584, 730, 112.7, 27, 21, 0, 0, 0.31, 0.42, 61.4],
].map(([size, d, hef, hmin, cac, pts, Ase, fy, fu, Nsa, kuncr, kc, Npun, Npcr, nun, ncr, Vsa]) => ({
  key: `KBTZ2-${size}-${hef}`, name: `Hilti KB-TZ2 ${size} · hef ${hef}`, source: ESR4266, aci: true, type: 'TORQUE', sleeve: false, ductile: true, category: '1',
  d, hef, hmin, cac, pts, Ase, fy, fu, Nsa, kuncr: K_SI[kuncr], kc: K_SI[kc], Npun, Npcr, nun, ncr, fcp: 17.2, pmax: 0, Vsa, noPullout: true }))

// size, sleeve diameter, hef, hmin, cac, [c1, s1, c2, s2], Ase, Nsa, kcr, Np,uncr, Np,cr, Vsa
const HSL3 = [
  ['M8', 12, 60, 120, 110, [60, 140, 85, 60], 36.6, 29.4, 17, 18.7, 12.5, 32.2],
  ['M10', 15, 70, 140, 110, [70, 240, 125, 70], 58, 46.4, 24, 0, 20, 45.5],
  ['M12', 18, 80, 160, 120, [90, 280, 155, 80], 84.3, 67.6, 24, 0, 0, 65.5],
  ['M16', 24, 100, 200, 150, [120, 320, 200, 100], 157, 125.4, 24, 0, 0, 118.8],
  ['M20', 28, 125, 250, 225, [125, 350, 210, 125], 245, 196.1, 24, 0, 0, 175.8],
  ['M24', 32, 150, 300, 225, [150, 300, 210, 150], 353, 282.2, 24, 0, 0, 204.4],
].map(([size, d, hef, hmin, cac, pts, Ase, Nsa, kc, Npun, Npcr, Vsa]) => ({
  key: `HSL3-${size}`, name: `Hilti HSL-3 ${size} · hef ${hef}`, source: ESR1545, aci: true, type: 'TORQUE', sleeve: true, ductile: true, category: '1',
  d, hef, hmin, cac, pts, Ase, fy: 640, fu: 800, Nsa, kuncr: K_SI[24], kc: K_SI[kc], Npun, Npcr, nun: 0.5, ncr: 0.5, fcp: 17.2, pmax: 0, Vsa, noPullout: true }))

// d, hef, hmin, smin, cmin, As, [fuk, fyk, NRk,s, VRk,s] of HSA, the same of HSA-R, NRk,p in uncracked C20/25, c_cr,sp, k8
const HSA_ROWS = [
  [6, 40, 100, 35, 35, 20.1, [650, 520, 9, 6.5], [650, 520, 12.2, 7.2], 7.5, 60, 1], [6, 60, 120, 35, 35, 20.1, [650, 520, 9, 6.5], [650, 520, 12.2, 7.2], 9, 65, 2],
  [8, 40, 100, 35, 35, 36.6, [580, 464, 16.5, 10.6], [560, 448, 18.3, 12.3], 12.4, 90, 1.5], [8, 70, 120, 35, 35, 36.6, [580, 464, 16.5, 10.6], [560, 448, 18.3, 12.3], 16, 100, 2],
  [10, 40, 100, 50, 50, 58, [650, 520, 28, 18.9], [650, 520, 35.6, 22.6], 12.4, 95, 2.4], [10, 50, 120, 50, 40, 58, [650, 520, 28, 18.9], [650, 520, 35.6, 22.6], 17.4, 105, 2.4], [10, 80, 160, 50, 40, 58, [650, 520, 28, 18.9], [650, 520, 35.6, 22.6], 25, 145, 2.4],
  [12, 50, 100, 70, 70, 84.3, [700, 560, 41.4, 29.5], [580, 464, 44.6, 29.3], 17.4, 100, 2], [12, 65, 140, 70, 65, 84.3, [700, 560, 41.4, 29.5], [580, 464, 44.6, 29.3], 25.8, 125, 2], [12, 100, 180, 70, 55, 84.3, [700, 560, 41.4, 29.5], [580, 464, 44.6, 29.3], 35, 155, 2],
  [16, 65, 140, 90, 80, 157, [650, 520, 82.6, 51], [600, 480, 90.5, 56.5], 25.8, 115, 2.9], [16, 80, 160, 90, 75, 157, [650, 520, 82.6, 51], [600, 480, 90.5, 56.5], 35.2, 140, 2.9], [16, 120, 180, 90, 70, 157, [650, 520, 82.6, 51], [600, 480, 90.5, 56.5], 50, 190, 2.9],
  [20, 75, 160, 195, 130, 245, [700, 560, 124, 85.8], [625, 500, 97.6, 91.9], 32, 130, 2], [20, 100, 220, 175, 120, 245, [700, 560, 124, 85.8], [625, 500, 97.6, 91.9], 49.2, 185, 3.5], [20, 115, 220, 175, 120, 245, [700, 560, 124, 85.8], [625, 500, 97.6, 91.9], 60.7, 200, 3.5],
]
const hsa = (label, code, pickSteel) => HSA_ROWS.map(([d, hef, hmin, smin, cmin, Ase, carbon, stainless, Npun, cac, k8]) => { const [fu, fy, Nsa, Vsa] = pickSteel(carbon, stainless); return {
  key: `${code}-M${d}-${hef}`, name: `${label} M${d} · hef ${hef}`, source: ETA, aci: false, uncrackedOnly: true, type: 'TORQUE', sleeve: false, ductile: false, category: '1',
  d, hef, hmin, cac, pts: [cmin, smin, cmin, smin], Ase, fy, fu, Nsa, kuncr: 0, kc: 7, Npun, Npcr: 0, nun: 0.5, ncr: 0.5, fcp: 20, pmax: 1.55, Vsa, noPullout: false, fcRange: [20, 50], k8 } })

export const ANCHOR_PRODUCTS = [...HSL3, ...hsa('Hilti HSA', 'HSA', a => a), ...hsa('Hilti HSA-R', 'HSAR', (a, b) => b), ...KBTZ2]
export const productOf = key => ANCHOR_PRODUCTS.find(p => p.key === key) ?? null
/** Form values of the anchor section that a product fills. */
export const PRODUCT_FIELDS = ['type', 'd', 'Ase', 'fy', 'fu', 'ductile', 'hef', 'category', 'Nsa', 'Npcr', 'Npun', 'ncr', 'nun', 'fcp', 'pmax', 'noPullout', 'Vsa', 'kc', 'kuncr', 'sleeve', 'cac']
export const productValues = key => { const p = productOf(key); return p ? Object.fromEntries(PRODUCT_FIELDS.map(k => [`rod.${k}`, p[k]])) : null }
/** Smallest spacing the product allows at edge distance c: straight line between its two published pairs. Infinity below the smallest edge. */
export function spacingAt(p, c) { const [c1, s1, c2, s2] = p.pts; return c < c1 ? Infinity : c >= c2 ? s2 : s1 + (s2 - s1) * (c - c1) / (c2 - c1) }

/**
 * TCVN 5574:2018 class B (150 mm cube, 95 % assurance) and the old grade M to f'c of ACI 318 (150 × 300 cylinder), MPa.
 * f'c ≈ 0.8B, and 35 at B45 so that no class exceeds the cylinder value of the EN 1992-1-1 pair with the same cube
 * strength. Grade M: the lower of its customary class and 0.061M (B = 0.778M with a variation of 13.5 %).
 * An approximation, not a rule of either code: a specified or tested cylinder strength takes precedence.
 */
const GRADE_M = { 200: 15, 250: 20, 300: 22.5, 350: 25, 400: 30, 450: 35, 500: 40, 600: 45 }
/** Classes between those of TCVN 5574:2018 that older documents still use. */
const BETWEEN = [22.5, 27.5]
export const ofClass = B => (B === 45 ? 35 : Math.round(8 * B) / 10)
/** Classes of the material library: TCVN by cube strength, EN and ACI by cylinder strength, and the old grades M. */
export const CONCRETE = live(() => [...[...new Set([...cubeClasses.map(c => c.cube), ...BETWEEN])].sort((a, b) => a - b).map(B => ({ key: `B${B}`, name: `B${String(B).replace('.', ',')}`, en: `B${B}`, fc: ofClass(B), rule: 'B' })),
  ...Object.entries(GRADE_M).map(([M, B]) => ({ key: `M${M}`, name: `M${M}`, en: `M${M}`, fc: Math.min(ofClass(B), Math.round(0.61 * M) / 10), rule: 'M' })),
  ...cylinderClasses.map(c => ({ key: c.code, name: c.name, en: c.en, fc: c.fc, rule: 'CYLINDER', standard: c.standard }))])
export const concreteOf = key => CONCRETE.find(c => c.key === key) ?? null
/** Concrete class that fills f'_c; conversion notes below. */
export const concreteField = () => libraryPick('conc.class', "Cấp bê tông (cấp B và mác M quy đổi gần đúng sang f'_{c})", "Concrete class (classes B and grades M are converted approximately to f'_{c})", '', () => [['', "Nhập f'c trực tiếp", "Enter f'c directly"], ...CONCRETE.map(c => [c.key, `${c.name} → ${String(c.fc).replace('.', ',')} MPa`, `${c.en} → ${c.fc} MPa`])], { fill: key => { const c = concreteOf(key); return c ? { 'conc.fc': c.fc } : null } })
export function concreteNotes(ctx, i) {
  const grade = concreteOf(i.conc.class); if (!grade) return
  if (grade.rule === 'CYLINDER') ctx.note(`f'_{c} lấy bằng cường độ mẫu trụ của ${grade.name} (${grade.standard}).`, `f'_{c} is the cylinder strength of ${grade.en} (${grade.standard}).`)
  else ctx.note(grade.rule === 'B' ? `f'_{c} quy đổi gần đúng từ cấp ${grade.name} (TCVN 5574:2018, mẫu lập phương 150 mm, xác suất bảo đảm 95 %): f'_{c} ≈ 0,8B, riêng B45 lấy 35 MPa. Đây không phải quy định của TCVN hay ACI 318; sai lệch ước khoảng −5 % đến +7 % về f'_{c}, tức khoảng một nửa về sức kháng vỡ bê tông. Khi hồ sơ quy định f'_{c} hoặc có kết quả thí nghiệm mẫu trụ thì dùng giá trị đó.` : `f'_{c} quy đổi gần đúng từ mác ${grade.name} (cường độ trung bình mẫu lập phương, kG/cm²): lấy giá trị nhỏ hơn giữa cấp B tương ứng (f'_{c} ≈ 0,8B) và f'_{c} ≈ 0,061M. Kém tin cậy hơn quy đổi từ cấp B vì giả định hệ số biến động 13,5 %. Khi hồ sơ quy định f'_{c} hoặc có kết quả thí nghiệm mẫu trụ thì dùng giá trị đó.`,
    grade.rule === 'B' ? `f'_{c} is an approximate conversion from class ${grade.en} (TCVN 5574:2018, 150 mm cube, 95 % assurance): f'_{c} ≈ 0.8B, and 35 MPa at B45. This is not a rule of TCVN or ACI 318; the deviation is estimated at about −5 % to +7 % on f'_{c}, about half of that on concrete breakout. A specified or tested cylinder strength takes precedence.` : `f'_{c} is an approximate conversion from grade ${grade.en} (mean cube strength, kG/cm²): the lower of its customary class B (f'_{c} ≈ 0.8B) and f'_{c} ≈ 0.061M. Less reliable than the conversion from class B because a variation of 13.5 % is assumed. A specified or tested cylinder strength takes precedence.`)
  if (Math.abs(i.conc.fc - grade.fc) > 1e-9) ctx.note(`f'_{c} đã nhập (${i.conc.fc} MPa) khác giá trị quy đổi của ${grade.name} (${grade.fc} MPa); phép tính dùng giá trị đã nhập.`, `The entered f'_{c} (${i.conc.fc} MPa) differs from the converted value of ${grade.en} (${grade.fc} MPa); the entered value is used.`)
}
