/**
 * Through-plate connection of a beam to an HSS column: the plate passes through slots in both walls of the column and is
 * fillet welded to each wall, on both sides of the plate. It carries the beam shear V as a single-plate connection and
 * the axial force N of the beam or brace.
 *
 * Three parts, the first two taken from the existing calculators so that nothing is derived twice:
 *  1. bolts, plate and beam web: the single-plate engine of shear.mjs (AISC Manual Part 10 procedure, AISC 360-10 J3, J4);
 *  2. HSS walls under N: the longitudinal plate of hss.mjs with the through option, AISC 360-10 Table K1.2, Eq. K1-13
 *     (twice Eq. K1-12) for a rectangular HSS, and Eq. K1-2 of Table K1.1, not doubled, for a round HSS;
 *  3. welds to the two walls and the walls beside them, from statics of the plate on its two supports (this file).
 */
import { E, context, given, limit, step } from '../engine/core.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { hssLongitudinal } from './hss.mjs'
import { beamWeb, copeFields, shearTab } from './shear.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { beam as beam3d, beamDim, bolt as bolt3d, lengthOf, section, weld as weld3d } from './models3d.mjs'
const { num, zero, pick, show, fit } = F

const isRect = f => f.shape === 'RECT'; const isRound = f => f.shape === 'ROUND'
/** Hidden fields do not act: without a top cope the bottom cope and the cope length are zero, also when left empty. */
const clean = i => { const b = i.beam; const coped = b.dct > 0; const v = x => (coped && Number.isFinite(x) ? x : 0); return { ...i, beam: { ...b, dcb: v(b.dcb), c: v(b.c) } } }
/** Input of the single-plate calculator: the support is the HSS wall. */
const tabInput = i => ({ ...clean(i), support: { t: i.column.t, Fy: i.column.Fy, Fu: i.column.Fu } })
/** Least distance from the column face to the beam end: erection clearance, and room for the fillet on the beam side. */
const setback = w => Math.max(10, w)
/** F_y/F_u of ASTM A500 Grade C shaped HSS in SI (345/425), accepted by the note of Tables K1.1A and K1.2A. */
const GRADE_C = 345 / 425
/** Input of the longitudinal plate calculator: l_b is the plate depth along the column. */
const hssInput = i => ({ ...i, chord: i.column, plate: { l: i.plate.L, t: i.plate.t, Fy: i.plate.Fy, Fu: i.plate.Fu }, w: i.weld.w, through: true })
/** Checks of the single-plate calculator that a through plate replaces: one-sided weld and support. */
const REPLACED = ['weld', 'supportBase', 'supportLocal']
const comma = v => show(v).replace('.', ',')
/** Statics of the plate on the two walls. e runs from the centre of the near wall to the centroid of the bolt group. */
export function wallForces(i, V, N) {
  const c = i.column; const p = i.plate; const columns = i.columns ?? 1; const gauge = columns > 1 ? i.gauge : 0
  const through = isRound(i) ? c.D : c.H; const s = through - c.t; const e = p.a + (columns - 1) * gauge / 2 + c.t / 2
  const V2 = V * e / s; const V1 = V + V2
  return { through, s, e, V1, V2, r: Math.hypot(V1 / (2 * p.L), N / (4 * p.L)), columns, gauge }
}

export const hssThroughPlate = {
  id: 'hss_through_plate', title: ['Bản xuyên qua cột HSS', 'Through plate in an HSS column'],
  scope: ['Bản thép xuyên qua hai khe xẻ ở hai mặt đối diện của cột HSS chữ nhật hoặc tròn, hàn góc vào từng mặt ở hai phía bản, bắt bu lông vào bụng dầm. Chịu lực cắt V của dầm (liên kết bản đơn) và lực dọc N của dầm hoặc thanh giằng. Không gồm: cường độ tổng thể của cột có khe xẻ, mô men của cột do phản lực lệch tâm, kháng chấn, mỏi.', 'Plate passing through slots in two opposite walls of a rectangular or round HSS column, fillet welded to each wall on both sides of the plate and bolted to the beam web. It carries the beam shear V (single-plate connection) and the axial force N of the beam or brace. Not covered: overall strength of the slotted column, column moment from the eccentric reaction, seismic design, fatigue.'],
  basis: ['AISC 360-10 Chương K (K1, Table K1.1, K1.2, K1.2A; Eq. K1-13 cho bản xuyên qua HSS chữ nhật), chương J (J2, J3, J4) và F11; liên kết bản đơn theo quy trình AISC Manual ấn bản 14, Part 10.', 'AISC 360-10 Chapter K (K1, Tables K1.1, K1.2 and K1.2A; Eq. K1-13 for a plate through a rectangular HSS), Chapter J (J2, J3, J4) and F11; single-plate connection by the procedure of the AISC Manual, 14th edition, Part 10.'],
  sections: [
    { title: ['Cột HSS', 'HSS column'], fields: [
      pick('shape', 'Loại tiết diện', 'Section type', 'RECT', [['RECT', 'HSS chữ nhật, vuông (RHS, SHS)', 'Rectangular, square HSS'], ['ROUND', 'HSS tròn (CHS)', 'Round HSS']]),
      num('column.B', 'Bề rộng B của mặt có bản xuyên qua', 'Width B of the walls the plate passes through', 200, { show: isRect }), num('column.H', 'Chiều cao H theo phương dầm', 'Depth H along the beam', 200, { show: isRect }), num('column.D', 'Đường kính D', 'Diameter D', 219, { show: isRound }),
      num('column.t', 'Chiều dày thiết kế của thành t', 'Design wall thickness t', 10), num('column.Fy', 'F_{y} (MPa)', 'F_{y} (MPa)', 345), num('column.Fu', 'F_{u} (MPa)', 'F_{u} (MPa)', 450)] },
    { title: ['Dầm', 'Beam'], fields: [...beamWeb({}), ...copeFields] },
    { title: ['Bản xuyên', 'Through plate'], fields: [num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', 10), num('plate.L', 'Chiều cao L (dọc trục cột)', 'Depth L (along the column)', 300), num('plate.a', 'a: mặt gần của cột đến cột bu lông đầu', 'a: near column face to first bolt column', 75), num('plate.leh', 'Khoảng cách mép ngang', 'Horizontal edge distance', 40), zero('plate.out', 'Phần nhô ra sau mặt xa của cột', 'Projection beyond the far column face', 20), ...F.steelFields('plate')] },
    { title: ['Bu lông', 'Bolts'], fields: [num('rows', 'Số hàng bu lông', 'Bolt rows', 4, { integer: true, min: 2, max: 12 }), num('pitch', 'Bước đứng s', 'Vertical pitch s', 75), num('columns', 'Số cột bu lông', 'Bolt columns', 1, { integer: true, min: 1, max: 3 }), num('gauge', 'Khoảng cách cột', 'Column gage', 75, { show: f => f.columns > 1 }), ...F.boltFields(), F.analysisField] },
    { title: ['Đường hàn', 'Welds'], fields: [F.weldField('weld.w', 'Chân hàn góc, hai phía bản, ở mỗi mặt cột', 'Fillet leg, both sides of the plate, at each column wall', 8), F.fexx()] },
  ],
  loads: [F.LOAD.V, F.LOAD.N, ['P0', ['Lực dọc cột (+ kéo)', 'Column axial (+ tension)'], 'kN'], ['M0', ['Mô men cột trong mặt phẳng bản', 'Column moment in the plane of the plate'], 'kN·m']],
  cases: [{ V: 180, P0: -600 }, { V: 150, N: 80, P0: -600, M0: 15 }],
  geometryErrors(raw) {
    const i = clean(raw); const c = i.column; const p = i.plate; const b = i.beam; const round = isRound(i); const out = [...shearTab.geometryErrors(tabInput(i))]
    const add = key => { if (!out.includes(key)) out.push(key) }
    if (round ? c.D <= 2 * c.t : Math.min(c.B, c.H) <= 3 * c.t) add('column.t')
    // The plate passes through the bore; the plate and its two fillets sit on the flat of the wall, B − 3t with the
    // corner radius k = 1.5t of Table K1.2 (round HSS: on the wall beside the slot, within the bore).
    if (p.t >= (round ? c.D - 2 * c.t : c.B - 2 * c.t)) add('plate.t')
    else if (!out.includes('column.t') && (round ? p.t + 2 * i.weld.w >= c.D - 2 * c.t : p.t + 2 * i.weld.w > c.B - 3 * c.t + 1e-9)) add(round ? 'column.D' : 'column.B')
    // The beam end stays outside the near column face.
    const x0 = p.a - b.leh; if (!(x0 > 0)) add('plate.a')
    // The plate lies beside the web between the flanges; a cope frees a side only when it reaches past the end of the plate.
    const columns = i.columns ?? 1; const right = p.a + (columns - 1) * (columns > 1 ? i.gauge : 0) + p.leh; const freed = b.c >= right - x0 - 1e-9
    const y0 = b.top - (p.L - (i.rows - 1) * i.pitch) / 2
    if (y0 < (b.dct > 0 && freed ? 0 : b.tf) - 1e-9) add('beam.top')
    if (y0 + p.L > (b.dcb > 0 && freed ? b.d : b.d - b.tf) + 1e-9) add('plate.L')
    return out
  },
  run(ctx, raw, load) {
    const i = clean(raw); const c = i.column; const p = i.plate; const round = isRound(i); const V = Math.abs(load.V); const N = Math.abs(load.N)
    // HSS walls: the longitudinal plate calculator with the through option, Table K1.2 (K1.1 for a round HSS).
    const hss = context(i); hssLongitudinal.run(hss, hssInput(i), { N: load.N, V: 0, P0: load.P0, M0: Math.abs(load.M0) })
    const stress = hss.checks.find(k => k.id === 'chord'); if (stress) ctx.checks.push({ ...stress, id: 'columnStress', group: 'column', label: ['Ứng suất cột HSS', 'HSS column stress'] })
    // A load case with column forces only loads no part of the connection.
    if (V === 0 && N === 0) return {}
    // 1. Bolts, plate and beam web: the single-plate calculator, without its one-sided weld and support checks.
    const tab = context(i); const geo = shearTab.run(tab, tabInput(i), { V: load.V, N: load.N })
    for (const k of tab.checks) if (!REPLACED.includes(k.id)) ctx.checks.push(k)
    ctx.detail.push(...tab.detail); for (const n of tab.notes) ctx.note(...n)

    // 2. HSS walls under the axial force: Eq. K1-13 (rectangular), Eq. K1-2 (round).
    const wall = hss.checks.find(k => k.id === 'plastification')
    if (wall) ctx.checks.push({ ...wall, id: 'wallPlastification', group: 'column', label: round ? ['Chảy dẻo thành HSS tròn do lực dọc N (một mặt, không nhân đôi)', 'Round HSS plastification under axial N (one wall, not doubled)'] : ['Chảy dẻo hai mặt HSS do lực dọc N, bản xuyên qua', 'HSS wall plastification under axial N, through plate'] })
    // Limits of applicability, Table K1.1A (round) and K1.2A (rectangular). The slenderness rows for plate axial load act
    // in load cases with N only; under plate shear load Table K1.1A gives D/t ≤ 0.11E/F_y and Table K1.2A nothing for a through plate.
    const table = round ? 'Table K1.1A' : 'Table K1.2A'
    for (const d of hss.detail) if (d.id === 'chordFy') ctx.detail.push({ ...d, clause: table })
    if (N > 0) ctx.rule('slender', round ? ['D/t, bản chịu lực dọc', 'D/t, plate axial load'] : ['B/t của mặt liên kết, bản chịu lực dọc', 'B/t of the loaded wall, plate axial load'], (round ? c.D : c.B) / c.t, round ? 50 : 40, 'max', table, '')
    if (V > 0 && round) ctx.rule('slenderShear', ['D/t ≤ 0,11E/F_{y}, bản chịu cắt', 'D/t ≤ 0.11E/F_{y}, plate shear load'], c.D / c.t, 0.11 * E / c.Fy, 'max', table, '')
    const duct = c.Fy / c.Fu; const gradeC = duct > 0.8 + 1e-6 && duct <= GRADE_C + 1e-6
    if (gradeC) {
      ctx.rule('chordDuct', ['HSS: F_{y}/F_{u} ≤ 345/425, chấp nhận như ASTM A500 Grade C', 'HSS: F_{y}/F_{u} ≤ 345/425, accepted as ASTM A500 Grade C'], duct, GRADE_C, 'max', table, '')
      ctx.note(`F_{y}/F_{u} của cột = ${comma(duct)} vượt 0,8 nhưng không vượt 345/425 = 0,81 của ASTM A500 Grade C, mác thép mà ghi chú của ${table} chấp nhận. Kết quả chỉ đúng khi cột là ASTM A500 Grade C; với mác thép khác, giới hạn là F_{y}/F_{u} ≤ 0,8.`, `F_{y}/F_{u} of the column = ${show(duct)} is above 0.8 but within 345/425 = 0.81 of ASTM A500 Grade C, the grade accepted by the note of ${table}. The result holds only if the column is ASTM A500 Grade C; for another grade the limit is F_{y}/F_{u} ≤ 0.8.`)
    } else ctx.rule('chordDuct', ['HSS: F_{y}/F_{u} ≤ 0,8', 'HSS: F_{y}/F_{u} ≤ 0.8'], duct, 0.8, 'max', table, '')
    for (const n of hss.notes) if (/design wall thickness/.test(n[1])) ctx.note(...n)

    // 3. Welds to the two walls. The plate is a beam on two supports (the walls) with the reaction V on the overhang.
    const f = wallForces(i, V, N); const lead = [
      step('e', 'a + (n_{c} − 1)g/2 + t/2', '[a] + ([n] − 1) · [g] / 2 + [t] / 2', { a: p.a, n: f.columns, g: f.gauge, t: c.t }, f.e, 'mm', ''),
      step('s', round ? 'D − t' : 'H − t', '[H] − [t]', { H: f.through, t: c.t }, f.s, 'mm', ''),
      step('V_{2}', 'V·e/s', '[V] · [e] / [s]', { V, e: f.e, s: f.s }, f.V2, 'kN', ['mặt xa', 'far wall']),
      step('V_{1}', 'V + V_{2}', '[V] + [W]', { V, W: f.V2 }, f.V1, 'kN', ['mặt gần', 'near wall']),
      step('r', '√((V_{1}/2L)^{2} + (N/4L)^{2})', '√(([V] / (2 · [L]))^{2} + ([N] / (4 · [L]))^{2})', { V: f.V1, N, L: p.L }, f.r, 'N/mm', '')]
    ctx.check('weld', 'welds', W.filletUnit(i.weld, ['Đường hàn bản vào mặt gần của cột, trên đơn vị chiều dài', 'Plate to near column wall weld, per unit length']), f.r, lead)
    const fromWeld = [given('r', f.r, 'N/mm', '', ['lực của một đường hàn ở mặt gần', 'force of one weld at the near wall'])]
    ctx.check('wallShearYield', 'column', limit(['Thành HSS cạnh đường hàn: chảy dẻo do cắt', 'HSS wall at the weld: shear yielding'], 0.6 * c.Fy * c.t, 1, 'N/mm', 'J4.2', [step('r_{n}', '0.60F_{y}t', '0.6 · [Fy] · [t]', { Fy: c.Fy, t: c.t }, 0.6 * c.Fy * c.t, 'N/mm', 'Eq. J4-3')]), f.r, fromWeld)
    ctx.check('wallShear', 'column', W.weldBase({ t: c.t, Fu: c.Fu, L: 1 }, ['Thành HSS cạnh đường hàn: phá hoại do cắt', 'HSS wall at the weld: shear rupture']), f.r, fromWeld)
    ctx.check('plateAtWeld', 'plate', W.weldBase({ t: p.t, Fu: p.Fu, L: 1 }, ['Bản xuyên giữa hai đường hàn ở mặt gần: phá hoại do cắt', 'Through plate between the two welds at the near wall: shear rupture']), 2 * f.r, [step('2r', '', '2 · [r]', { r: f.r }, 2 * f.r, 'N/mm', '')])
    if (V > 0) {
      const M = V * f.e
      ctx.check('throughFlexure', 'plate', P.plateFlexure({ t: p.t, d: p.L, Fy: p.Fy, Lb: f.s }, ['Bản xuyên chịu uốn tại mặt gần, không giằng trong lòng cột', 'Through plate in flexure at the near wall, unbraced inside the column']), M,
        [step(ctx.lrfd ? 'M_{u}' : 'M_{a}', 'V·e', '[V] · [e]', { V, e: f.e }, M, 'kN·m', ''), given('L_{b}', f.s, 'mm', 'F11.2', round ? 'D − t' : 'H − t')])
    }
    ctx.rule('setback', ['Khe hở từ mặt cột đến đầu dầm a − l_{eh} không nhỏ hơn 10 mm và chân hàn', 'Clearance from the column face to the beam end a − l_{eh} at least 10 mm and the fillet leg'], p.a - i.beam.leh, setback(i.weld.w), 'min', '')
    if (round && p.t + 2 * i.weld.w > c.D / 2 + 1e-9) ctx.review('weldSkew', 'welds', ['Đường hàn góc trên mặt cong của HSS tròn', 'Fillets on the curved wall of the round HSS'], ['Bề rộng t_{p} + 2w lớn hơn D/2: tại chân đường hàn, mặt ống nghiêng quá 30° so với phương vuông góc với bản. Đường hàn là hàn góc xiên; cường độ J2.4 của hàn góc 90° và hình dạng khe xẻ cần được kiểm tra riêng.', 'The width t_{p} + 2w is more than D/2: at the toe of the weld the tube surface is inclined more than 30° from the perpendicular to the plate. The fillets are skewed; the strength of J2.4 for a 90° fillet and the shape of the slot have to be checked separately.'])
    ctx.rule('projection', ['Phần nhô ra sau mặt xa không nhỏ hơn chân hàn', 'Projection beyond the far wall at least the fillet leg'], p.out, i.weld.w, 'min', '')

    ctx.note('Mô hình đường hàn (tĩnh học, giả định của phần mềm): bản làm việc như dầm hai gối tựa lên hai mặt cột, phản lực V đặt tại trọng tâm nhóm bu lông. Mặt xa chịu V_{2} = V·e/s, mặt gần chịu V_{1} = V + V_{2}; lực dọc N chia đều cho hai mặt. Không kể tăng cường độ theo hướng lực của đường hàn.', 'Weld model (statics, assumption of this software): the plate acts as a beam on two supports, the two column walls, with the reaction V at the centroid of the bolt group. The far wall takes V_{2} = V·e/s and the near wall V_{1} = V + V_{2}; the axial force N is shared equally by the two walls. The directional strength increase of the fillets is not used.')
    ctx.note('Đường hàn góc chỉ đặt ở mặt ngoài của hai mặt cột, dọc hai phía bản; không hàn ngang qua chiều dày bản.', 'The fillets are placed on the outside of the two column walls only, along both sides of the plate; there is no weld across the plate thickness.')
    const tmax = c.Fu * c.t / p.Fy
    if (round) {
      ctx.note('AISC 360-10 không có công thức cho bản xuyên qua HSS tròn. Lực dọc N được kiểm tra an toàn theo Eq. K1-2 của bản dọc hàn một mặt (không nhân đôi), với D/t ≤ 50 của Table K1.1A. AISC Design Guide 24, Chương 7 cũng lưu ý rằng cường độ của bản xuyên qua HSS tròn nhỏ hơn hai lần cường độ của bản nhánh.', 'AISC 360-10 has no formula for a plate through a round HSS. The axial force N is checked on the safe side by Eq. K1-2 of a longitudinal plate welded to one wall (not doubled), with D/t ≤ 50 of Table K1.1A. AISC Design Guide 24, Chapter 7 also cautions that the strength of a plate through a round HSS is less than twice that of the branch plate.')
      ctx.note(`Để tham khảo: bản đơn chỉ hàn vào một mặt (Table K1.1, bản chịu cắt) cần t_{p} ≤ F_{u}t/F_{yp} = ${comma(tmax)} mm (Eq. K1-3); ở đây t_{p} = ${comma(p.t)} mm: ${p.t <= tmax + 1e-9 ? 'đạt' : 'không đạt'}. Giới hạn này viết cho bản nhánh hàn một mặt nên không áp dụng cho bản xuyên (cách hiểu của phần mềm); hai mặt cột được kiểm tra trực tiếp theo J4.2 với lực V_{1} của mặt gần.`, `For information: a single plate welded to one wall only (Table K1.1, plate shear load) would need t_{p} ≤ F_{u}t/F_{yp} = ${show(tmax)} mm (Eq. K1-3); here t_{p} = ${show(p.t)} mm: ${p.t <= tmax + 1e-9 ? 'met' : 'not met'}. This limit is written for a branch plate welded to one wall and is not applied to the through plate (reading of this software); the two walls are checked directly by J4.2 under the force V_{1} of the near wall.`)
    } else {
      const lim = 1.4 * Math.sqrt(E / c.Fy); const x = (c.B - 3 * c.t) / c.t; const ok = p.t <= tmax + 1e-9 && x <= lim + 1e-9
      ctx.note(`Để tham khảo: bản đơn chỉ hàn vào mặt gần (Table K1.2, bản chịu cắt) cần t_{p} ≤ F_{u}t/F_{yp} = ${comma(tmax)} mm (Eq. K1-3) và (B − 3t)/t ≤ 1,40√(E/F_{y}) = ${comma(lim)} (Table K1.2A); ở đây t_{p} = ${comma(p.t)} mm và (B − 3t)/t = ${comma(x)}: ${ok ? 'đạt cả hai' : 'không đạt, cần bản xuyên'}. Hai giới hạn này viết cho bản nhánh hàn một mặt nên không áp dụng cho bản xuyên (cách hiểu của phần mềm); hai mặt cột được kiểm tra trực tiếp theo J4.2.`, `For information: a single plate welded to the near wall only (Table K1.2, plate shear load) would need t_{p} ≤ F_{u}t/F_{yp} = ${show(tmax)} mm (Eq. K1-3) and (B − 3t)/t ≤ 1.40√(E/F_{y}) = ${show(lim)} (Table K1.2A); here t_{p} = ${show(p.t)} mm and (B − 3t)/t = ${show(x)}: ${ok ? 'both are met' : 'not met, a through plate is needed'}. These two limits are written for a branch plate welded to one wall and are not applied to the through plate (reading of this software); the two walls are checked directly by J4.2.`)
      ctx.note('Giới hạn B/t ≤ 40 của Table K1.2A viết cho bản dọc và bản xuyên chịu lực dọc: chỉ áp dụng ở các tổ hợp có lực dọc N. Khi chỉ có lực cắt, Table K1.2A không có giới hạn độ mảnh cho bản xuyên; ổn định cục bộ của thành cột không được kiểm tra ở đây.', 'The limit B/t ≤ 40 of Table K1.2A is written for longitudinal and through plates under axial load: it is applied in load cases with an axial force N only. Under shear alone Table K1.2A has no slenderness limit for a through plate; local stability of the column wall is not checked here.')
    }
    ctx.note('Q_{f} tính với lực dọc và mô men của cột ở phía nút có ứng suất nén nhỏ hơn (Eq. K1-6); mô men cột được coi là gây nén mặt có bản xuyên qua.', 'Q_{f} uses the column axial force and moment on the side of the joint with the lower compression stress (Eq. K1-6); the column moment is taken as compressing a wall the plate passes through.')
    ctx.note('Không kiểm tra: tiết diện thực và ổn định cục bộ của cột tại khe xẻ, cột chịu mô men do phản lực lệch tâm, khe hở chế tạo của khe xẻ.', 'Not checked: net section and local stability of the column at the slots, the column under the moment of the eccentric reaction, fabrication clearance of the slots.')
    return { ...geo, eWall: f.e, V1: f.V1, V2: f.V2 }
  },
  figure,
}

const fin = (v, d = 0) => (Number.isFinite(v) ? v : d)
/** Dimensions for the drawings, with hidden or empty fields replaced so that no figure holds an invalid number. */
function layout(input) {
  const c = input.column ?? {}; const b = input.beam ?? {}; const p = input.plate ?? {}; const round = input.shape === 'ROUND'
  const t = fin(c.t); const D = fin(c.D); const through = round ? D : fin(c.H); const wide = round ? D : fin(c.B)
  const rows = Math.max(1, Math.round(fin(input.rows, 1))); const columns = Math.max(1, Math.round(fin(input.columns, 1))); const gauge = columns > 1 ? fin(input.gauge) : 0; const pitch = rows > 1 ? fin(input.pitch) : 0
  const coped = fin(b.dct) > 0 // hidden cope fields do not draw
  const beam = { d: fin(b.d), bf: fin(b.bf), tf: fin(b.tf), tw: fin(b.tw), top: fin(b.top), leh: fin(b.leh), c: coped ? fin(b.c) : 0, dct: fin(b.dct), dcb: coped ? fin(b.dcb) : 0 }
  const plate = { t: fin(p.t), L: fin(p.L), a: fin(p.a), leh: fin(p.leh), out: fin(p.out) }
  const right = plate.a + (columns - 1) * gauge + plate.leh // near face to the free end of the plate
  return { round, t, through, wide, rows, columns, gauge, pitch, beam, plate, right, x0: plate.a - beam.leh, d: fin(input.bolt?.d, 20), grade: input.bolt?.grade ?? '', w: fin(input.weld?.w), size: round ? `D${show(D)} × ${show(t)}` : `${show(through)} × ${show(wide)} × ${show(t)}` }
}

/** Elevation in the plane of the plate (column cut along the plate) and plan, both to scale. */
function figure(input, result, vi) {
  const g = layout(input); const { beam: b, plate: p } = g; const f = F.canvas(760, 380)
  const len = Math.max(0.9 * b.d, g.right + 120); const left = g.through + p.out + 30; const over = 50
  const k = fit(left + g.x0 + len, b.d + 2 * over, 380, 290); const v = f.view(70 + left * k, 34 + over * k, k)
  const y0 = b.top - (p.L - (g.rows - 1) * g.pitch) / 2
  // column: section along the plate, the two walls the plate passes through
  v.rect(-g.through, -over, g.through, b.d + 2 * over, F.LIGHT); v.rect(-g.through, -over, g.t, b.d + 2 * over, F.STEEL); v.rect(-g.t, -over, g.t, b.d + 2 * over, F.STEEL)
  // beam
  v.rect(g.x0, 0, len, b.d, F.LIGHT); v.rect(g.x0, 0, len, b.tf); v.rect(g.x0, b.d - b.tf, len, b.tf)
  if (b.dct > 0) { v.rect(g.x0, -2, b.c, b.dct + 2, '#ffffff', { stroke: 'none' }); v.line(g.x0, b.dct, g.x0 + b.c, b.dct, F.INK); v.line(g.x0 + b.c, b.dct, g.x0 + b.c, 0, F.INK) }
  if (b.dcb > 0) { v.rect(g.x0, b.d - b.dcb, b.c, b.dcb + 2, '#ffffff', { stroke: 'none' }); v.line(g.x0, b.d - b.dcb, g.x0 + b.c, b.d - b.dcb, F.INK); v.line(g.x0 + b.c, b.d - b.dcb, g.x0 + b.c, b.d, F.INK) }
  // through plate, bolts, welds at the two walls
  v.rect(-g.through - p.out, y0, g.through + p.out + g.right, p.L, F.PLATE)
  for (let n = 0; n < g.columns; n++) for (let q = 0; q < g.rows; q++) v.bolt(p.a + n * g.gauge, b.top + q * g.pitch, g.d)
  for (const x of [0, -g.through]) v.line(x, y0, x, y0 + p.L, F.WELD, 3)
  v.dimH(b.d + over + 6, -g.through, 0, `${g.round ? 'D' : 'H'} = ${show(g.through)}`); v.dimH(b.d + over + 6, 0, p.a, `a = ${show(p.a)}`)
  v.dimV(-g.through - p.out - 8, y0, y0 + p.L, `L = ${show(p.L)}`, -1); v.dimV(g.x0 + len + 8, 0, b.d, `d = ${show(b.d)}`)
  f.text(70 + (left + g.x0 + len) * k / 2, 372, vi ? 'Mặt đứng (cắt cột theo mặt phẳng bản)' : 'Elevation (column cut along the plate)')
  // plan
  const span = g.through + p.out + g.right + 40; const kq = fit(span + 20, Math.max(g.wide, b.bf) + 20, 220, 130)
  const u = f.view(520 + (p.out + 10 + g.through / 2) * kq, 250, kq); const yc = -(b.tw + p.t) / 2 // the column is centred on the plate
  if (g.round) { u.circle(0, yc, g.through / 2, F.STEEL); u.circle(0, yc, Math.max(g.through / 2 - g.t, 0), '#ffffff') } else { u.rect(-g.through / 2, yc - g.wide / 2, g.through, g.wide, F.STEEL); u.rect(-g.through / 2 + g.t, yc - g.wide / 2 + g.t, Math.max(g.through - 2 * g.t, 0), Math.max(g.wide - 2 * g.t, 0), '#ffffff') }
  u.rect(g.through / 2 + g.x0, -b.tw / 2, g.right + 40 - g.x0, b.tw, F.LIGHT)
  u.rect(-g.through / 2 - p.out, -b.tw / 2 - p.t, g.through + p.out + g.right, p.t, F.PLATE)
  for (const x of [-g.through / 2, g.through / 2]) u.line(x, -b.tw / 2 - p.t - 3 / kq, x, -b.tw / 2 + 3 / kq, F.WELD, 3)
  for (let n = 0; n < g.columns; n++) u.line(g.through / 2 + p.a + n * g.gauge, -b.tw / 2 - p.t - 0.8 * g.d, g.through / 2 + p.a + n * g.gauge, b.tw / 2 + 0.8 * g.d, F.BOLT, 3)
  u.dimV(-g.through / 2 - p.out - 8, yc - g.wide / 2, yc + g.wide / 2, `${g.round ? 'D' : 'B'} = ${show(g.wide)}`, -1)
  f.text(630, 372, vi ? 'Mặt bằng' : 'Plan')
  const lines = [`HSS ${g.size}`, `${vi ? 'Bản xuyên' : 'Through plate'} ${show(g.through + p.out + g.right)} × ${show(p.L)} × ${show(p.t)}`, `${g.rows * g.columns} × M${g.d}${g.grade ? `, ${g.grade}` : ''}, s = ${show(g.pitch)}${g.columns > 1 ? `, g = ${show(g.gauge)}` : ''}`, `${vi ? 'Hàn góc 2 phía, 2 mặt cột' : 'Fillets both sides, both walls'} ${show(g.w)}`]
  lines.forEach((t, n) => f.text(520, 40 + 20 * n, t, { 'text-anchor': 'start' }))
  return f
}

const circle = (D, n = 24) => Array.from({ length: n }, (_, k) => [D / 2 * Math.cos(2 * Math.PI * (k + 0.5) / n), D / 2 * Math.sin(2 * Math.PI * (k + 0.5) / n)])
const rect = (a, b) => [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]]
/** Hollow vertical tube about (cx, cy) between z0 and z1; `ring` and `inner` are [x, y] outlines with the same number of points. */
function tube(s, ring, inner, cx, cy, z0, z1, fill) {
  const n = ring.length; const edge = n < 6; const at = ([x, y], z) => [cx + x, cy + y, z]
  ring.forEach((p, k) => {
    const m = (k + 1) % n
    s.face([at(p, z0), at(ring[m], z0), at(ring[m], z1), at(p, z1)], fill, { edge })
    s.face([at(inner[k], z0), at(inner[m], z0), at(inner[m], z1), at(inner[k], z1)], fill, { edge })
    for (const z of [z0, z1]) { s.face([at(p, z), at(ring[m], z), at(inner[m], z), at(inner[k], z)], fill, { edge: false }); s.line(at(p, z), at(ring[m], z)); s.line(at(inner[k], z), at(inner[m], z)) }
  })
}
/** 3D model: x along the beam from the near column face, y across, z up. The column is centred on the plate. */
export function model3d(input, vi) {
  const g = layout(input ?? {}); const { beam: b, plate: p } = g; const s = scene()
  const margin = Math.max(200, 0.45 * b.d); const zTop = b.d + margin; const high = b.d + 2 * margin; const yc = -(b.tw + p.t) / 2; const cx = -g.through / 2
  const hole = size => Math.max(size - 2 * g.t, 0) // a wall thicker than half the size leaves no hole
  if (g.round) tube(s, circle(g.through), circle(hole(g.through)), cx, yc, 0, high, F.LIGHT)
  else tube(s, rect(g.through, g.wide), rect(hole(g.through), hole(g.wide)), cx, yc, 0, high, F.LIGHT)
  beam3d(s, b, g.x0, lengthOf(b.d), zTop, b)
  const first = zTop - b.top; const top = first + (p.L - (g.rows - 1) * g.pitch) / 2; const lo = top - p.L; const y1 = -b.tw / 2 - p.t
  s.box(-g.through - p.out, y1, lo, g.through + p.out + g.right, p.t, p.L, F.PLATE)
  for (let n = 0; n < g.columns; n++) for (let q = 0; q < g.rows; q++) bolt3d(s, 'y', first - q * g.pitch, p.a + n * g.gauge, y1, b.tw / 2, g.d, true)
  for (const x of [0, -g.through]) for (const y of [y1, -b.tw / 2]) weld3d(s, [x, y, lo], [x, y, top])
  const side = yc - g.wide / 2
  s.dim([-g.through - p.out, y1, lo], [-g.through - p.out, y1, top], [-60, 0, 0], `L = ${show(p.L)}`)
  s.dim([0, y1, lo], [p.a, y1, lo], [0, 0, zTop - b.d - lo - 60], `a = ${show(p.a)}`)
  s.dim([-g.through, side, 0], [0, side, 0], [0, -50, 0], `${g.round ? 'D' : 'H'} = ${show(g.through)}`)
  if (!g.round) s.dim([-g.through, side, high], [-g.through, side + g.wide, high], [-50, 0, 0], `B = ${show(g.wide)}`)
  beamDim(s, b, g.x0, zTop)
  s.legend.push(`${vi ? 'Cột' : 'Column'} HSS ${g.size}`, `${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Bản xuyên' : 'Through plate'} ${show(g.through + p.out + g.right)} × ${show(p.L)} × ${show(p.t)}`,
    `${g.rows * g.columns} M${g.d}${g.grade ? ` ${g.grade}` : ''}, s = ${show(g.pitch)}`, `${vi ? 'Đường đỏ: hàn góc 2 phía bản ở 2 mặt cột' : 'Red lines: fillets on both sides of the plate at both walls'} ${show(g.w)}`)
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s, view: { az: -60, el: 20 } }]
}
