/**
 * Top-and-seat flange-angle moment connection with double web angles, all bolted, to a column flange.
 *
 * The flange force M/d ± N/2 goes through the angle leg bolted to the beam flange and, on the tension side, bends the leg
 * bolted to the column flange (prying). The shear goes through the web angles alone. The joint is partially restrained
 * (AISC 360-10 B3.6b): its moment-rotation response is NOT computed here.
 *
 * Sources. AISC 360-10 was read for B3.6b, F13.1, G2.1, J3, J4 and J10. The prying model and the rule for the web angles
 * come from the AISC Manual, 14th edition, Parts 9 and 10, which was not available: they are used as already coded in
 * engine/plates.mjs and modules/shear.mjs and are cited as "AISC Manual Part 9 / Part 10" (secondary source).
 */
import { given, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as P from '../engine/plates.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import * as F from './base.mjs'
import { named, pretensionNote, slipCheck, T } from './shear.mjs'
import { columnLoads, netFlange } from './moment.mjs'
import { beam as beam3d, beamDim, bolt as bolt3d, column as column3d, lengthOf, section } from './models3d.mjs'
const { num, zero, tick, show } = F

const LEG = ['Thép góc cánh, cánh vào dầm', 'Flange angle, leg on the beam']; const UP = ['Thép góc cánh, cánh vào cột', 'Flange angle, leg on the column']
const FL = ['Cánh dầm', 'Beam flange']; const CO = ['Cột', 'Column']; const WA = ['Thép góc bụng', 'Web angles']
const MANUAL9 = 'AISC Manual Part 9'

/** Dimensions derived from the input, in one place for run, figures and tests. */
export function layout(i) {
  const { beam, column: c, fa, wa } = i
  const pitch = fa.rows > 1 ? fa.pitch : 0
  const last = fa.gb + (fa.rows - 1) * pitch
  return {
    pitch, last,
    endA: fa.lh - last, // last bolt row to the toe of the leg on the beam
    endF: fa.gb - fa.gap, // first bolt row to the beam end
    bAngle: fa.gv - fa.t / 2, aAngle: fa.lv - fa.gv, // prying of the leg on the column: bolt line to mid-thickness of the other leg
    bColumn: (fa.gc - c.tw) / 2, aColumn: Math.min((c.bf - fa.gc) / 2, (fa.L - fa.gc) / 2),
    // Tributary length of one bolt: a 45 degree spread of b to each side, cut by the side edge of the angle and by half of
    // the gage (angle leg), or by the distance from the bolt row to the column end (column flange).
    pAngle: Math.min(fa.gv - fa.t / 2, (fa.L - fa.gc) / 2) + Math.min(fa.gv - fa.t / 2, fa.gc / 2),
    endBolt: c.end > 0 ? c.end - fa.gv : Infinity, // bolt row of the top angle to the column end
    pColumn: (fa.gc - c.tw) / 2 + Math.min((fa.gc - c.tw) / 2, c.end > 0 ? c.end - fa.gv : Infinity),
    lev: (wa.L - (wa.rows - 1) * wa.pitch) / 2, top: (beam.d - wa.L) / 2,
  }
}
/** Force of one flange. sign = 1: tension side (M/d plus half of a tensile N); −1: compression side. */
export function flangeForce(ctx, load, d, sign) {
  const M = Math.abs(load.M); const N = Math.max(0, sign * load.N); const Pf = M / d + N / 2
  const name = `${ctx.lrfd ? 'P_{uf' : 'P_{af'}${sign > 0 ? ',t}' : ',c}'}`
  return { Pf, step: step(name, sign > 0 ? '|M|/d + N_{t}/2' : '|M|/d + N_{c}/2', '[M] / [d] + [N] / 2', { M, d, N }, Pf, 'kN', '') }
}

/**
 * A bolt next to the heel of an angle needs room for its nut or washer on the face of the other leg: the half width across
 * the corners of a heavy hex nut is about one bolt diameter (M24: 47 mm across corners). A gage below t + d cannot be
 * built and is a geometry error; the fillet of the angle and the socket clearance come on top and are left to the detailer.
 */
const errors = i => {
  const { beam, column: c, fa, wa, bolt } = i; const g = layout(i); const out = []; const r = bolt.d / 2
  if (c.d <= 2 * c.k || c.k < c.tf) out.push('column.k')
  if (c.end > 0 && c.end < fa.lv) out.push('column.end')
  if (fa.L > c.bf) out.push('fa.L')
  if (fa.t >= Math.min(fa.lh, fa.lv)) out.push('fa.t')
  if (fa.gauge >= Math.min(fa.L, beam.bf) || fa.gauge <= beam.tw + bolt.d) out.push('fa.gauge')
  if (g.endF <= r || fa.gb < fa.t + bolt.d) out.push('fa.gb')
  if (g.endA <= r) out.push('fa.lh')
  if (fa.gv >= fa.lv - r || fa.gv < fa.t + bolt.d) out.push('fa.gv')
  if (fa.gc >= Math.min(fa.L, c.bf) || fa.gc <= c.tw + bolt.d) out.push('fa.gc')
  if (g.lev <= r || wa.L > beam.d - 2 * beam.tf) out.push('wa.L')
  if (wa.g1 >= wa.b1 - r || wa.g1 < wa.t + bolt.d || wa.g1 <= fa.gap + r) out.push('wa.g1')
  if (wa.g2 >= wa.b2 - r || wa.g2 < wa.t + bolt.d) out.push('wa.g2')
  if (beam.tw + 2 * wa.b2 > c.bf) out.push('wa.b2')
  return [...new Set(out)]
}

/** Double web angles bolted to the beam web and to the column flange under V: the calls of the double-angle shear module. */
function webAngles(ctx, i, b, V, g) {
  const { beam, column: c, wa } = i; const dn = B.deducted(b); const { rows, pitch } = wa; const each = V / 2
  ctx.check('webBolts', 'web', B.boltLine(ctx, b, { rows, pitch, planes: 2, plies: [{ t: wa.t, Fu: wa.Fu, edge: g.lev, share: 0.5 }, { t: beam.tw, Fu: beam.Fu, edge: Infinity }] }), V, [], ['Bu lông thép góc bụng vào bụng dầm (hai mặt cắt)', 'Web angle bolts to the beam web (double shear)'])
  slipCheck(ctx, b, 'webSlip', 'web', V, rows, 2)
  ctx.check('supportBolts', 'web', B.boltLine(ctx, b, { rows, columns: 2, pitch, plies: [{ t: wa.t, Fu: wa.Fu, edge: g.lev }, { t: c.tf, Fu: c.Fu, edge: Infinity }] }), V, [], ['Bu lông thép góc bụng vào cánh cột (một mặt cắt)', 'Web angle bolts to the column flange (single shear)'])
  slipCheck(ctx, b, 'supportSlip', 'web', V, 2 * rows, 1)
  const lead = [step('V_{1}', 'V/2', '[V] / 2', { V }, each, 'kN', '')]
  for (const [id, leh, vi, en] of [['webLeg', wa.b1 - wa.g1, 'cánh vào dầm', 'beam leg'], ['supportLeg', wa.b2 - wa.g2, 'cánh vào cột', 'column leg']]) {
    const part = [`${WA[0]}, ${vi}`, `${WA[1]}, ${en}`]
    ctx.check(`${id}Yield`, 'web', named(part, P.shearYield({ Agv: wa.L * wa.t, Fy: wa.Fy })), each, lead)
    ctx.check(`${id}Rupture`, 'web', named(part, P.shearRupture({ Anv: (wa.L - rows * dn) * wa.t, Fu: wa.Fu })), each, lead)
    ctx.check(`${id}Block`, 'web', named(part, P.blockShear({ Agv: (wa.L - g.lev) * wa.t, Anv: (wa.L - g.lev - (rows - 0.5) * dn) * wa.t, Ant: (leh - 0.5 * B.deductedAcross(b)) * wa.t, Fy: wa.Fy, Fu: wa.Fu })), each, lead)
  }
  ctx.check('webShear', 'beam', named(T.web, P.webShear({ d: beam.d, tw: beam.tw, h: beam.d - 2 * beam.tf, Fy: beam.Fy }, ['Chảy dẻo do cắt', 'Shear yielding'])), V)
  ctx.check('webNet', 'beam', named(T.web, P.shearRupture({ Anv: (beam.d - rows * dn) * beam.tw, Fu: beam.Fu })), V)
  ctx.rule('webPitch', ['Thép góc bụng: bước bu lông', 'Web angles: bolt pitch'], pitch, 8 / 3 * b.d, 'min', 'J3.3')
  for (const [key, vi, en, value] of [['wv', 'mép đứng', 'vertical edge', g.lev], ['w1', 'mép ngang, cánh vào dầm', 'horizontal edge, beam leg', wa.b1 - wa.g1], ['w2', 'mép ngang, cánh vào cột', 'horizontal edge, column leg', wa.b2 - wa.g2]]) ctx.rule(`edge-${key}`, [`${WA[0]}: ${vi}`, `${WA[1]}: ${en}`], value, B.minEdge(b.d), 'min', 'Table J3.4M')
  ctx.rule('edge-ww', ['Bụng dầm: mép ngang đến đầu dầm', 'Beam web: horizontal edge to the beam end'], wa.g1 - i.fa.gap, B.minEdge(b.d), 'min', 'Table J3.4M')
  ctx.rule('gage1', ['g_{1} trong giới hạn bỏ qua lệch tâm', 'g_{1} within the limit for neglecting eccentricity'], wa.g1, 76.5, 'max', 'AISC Manual Part 10')
  ctx.rule('waDepth', ['Chiều dài thép góc bụng không nhỏ hơn nửa chiều cao phần bụng phẳng', 'Web angle length at least half of the clear web depth'], wa.L, (beam.d - 2 * beam.tf) / 2, 'min', 'AISC Manual Part 10')
}

function figure(i, r, vi) {
  const f = F.canvas(760, 380); const { beam, column: c, fa, wa } = i; const g = layout(i)
  const reach = Math.max(fa.lh, wa.b1); const H = beam.d + 2 * fa.lv + 70
  const k = Math.min(320 / H, 430 / (c.d + reach + 0.6 * beam.d)); const len = 430 / k - c.d
  const v = f.view(70, 28 + (fa.lv + 35) * k, k); const X = c.d
  v.rect(0, -fa.lv - 35, c.d, H, F.LIGHT); v.rect(0, -fa.lv - 35, c.tf, H); v.rect(c.d - c.tf, -fa.lv - 35, c.tf, H)
  v.rect(X + fa.gap, 0, len - fa.gap, beam.d, F.LIGHT); v.rect(X + fa.gap, 0, len - fa.gap, beam.tf); v.rect(X + fa.gap, beam.d - beam.tf, len - fa.gap, beam.tf)
  // web angles
  v.rect(X, g.top, wa.b1, wa.L, F.PLATE); v.rect(X, g.top, Math.max(wa.t, 2), wa.L, F.STEEL)
  for (let q = 0; q < wa.rows; q++) { const y = g.top + g.lev + q * wa.pitch; v.bolt(X + wa.g1, y, i.bolt.d); v.line(X - c.tf - 10, y, X + wa.t + 10, y, F.BOLT, 3) }
  // flange angles: m = −1 above the top flange, 1 below the bottom flange
  for (const m of [-1, 1]) {
    const y0 = m < 0 ? 0 : beam.d
    v.rect(X, m < 0 ? -fa.t : beam.d, fa.lh, fa.t, F.PLATE); v.rect(X, m < 0 ? -fa.lv : beam.d, fa.t, fa.lv, F.PLATE)
    for (let q = 0; q < fa.rows; q++) { const x = X + fa.gb + q * g.pitch; v.line(x, y0 + m * (fa.t + 10), x, y0 - m * (beam.tf + 10), F.BOLT, 3) }
    v.line(X - c.tf - 10, y0 + m * fa.gv, X + fa.t + 10, y0 + m * fa.gv, F.BOLT, 3)
  }
  v.text(c.d / 2, beam.d / 2, vi ? 'Cột' : 'Column')
  v.dimV(X + len + 14 / k, 0, beam.d, `d = ${show(beam.d)}`)
  v.dimV(-16 / k, -fa.lv, 0, `${show(fa.lv)}`, -1); v.dimV(X + fa.t + 26 / k, -fa.gv, 0, `g_{v} = ${show(fa.gv)}`)
  v.dimH(-fa.lv - 12 / k, X, X + fa.lh, `${show(fa.lh)}`, -1); v.dimH(beam.d + fa.lv + 14 / k, X, X + fa.gb, `g_{b} = ${show(fa.gb)}`)
  const note = [`2L ${show(fa.lh)} × ${show(fa.lv)} × ${show(fa.t)}, L = ${show(fa.L)}`, vi ? `Cánh dầm: 2 × ${fa.rows} M${i.bolt.d} ${i.bolt.grade}` : `Beam flange: 2 × ${fa.rows} M${i.bolt.d} ${i.bolt.grade}`, vi ? `Cánh cột: 2 M${i.bolt.d}, g_{c} = ${show(fa.gc)}` : `Column flange: 2 M${i.bolt.d}, g_{c} = ${show(fa.gc)}`,
    vi ? `Thép góc bụng 2L ${show(wa.b1)} × ${show(wa.b2)} × ${show(wa.t)}, L = ${show(wa.L)}` : `Web angles 2L ${show(wa.b1)} × ${show(wa.b2)} × ${show(wa.t)}, L = ${show(wa.L)}`, vi ? `${wa.rows} hàng, s = ${show(wa.pitch)}` : `${wa.rows} rows, s = ${show(wa.pitch)}`, vi ? 'Liên kết nửa cứng (PR)' : 'Partially restrained (PR)']
  note.forEach((t, q) => f.text(752, 22 + 18 * q, t, { 'text-anchor': 'end', 'font-size': 12 }))
  return f
}

export const flangeAngleMoment = {
  id: 'flange_angle_moment', title: ['Liên kết mô men bằng thép góc cánh trên, cánh dưới và thép góc bụng', 'Top-and-seat flange-angle moment connection with web angles'],
  scope: ['Dầm chữ I vào cánh cột: mỗi cánh dầm một thép góc bắt bu lông vào cánh dầm và vào cánh cột (một hàng hai bu lông), hai thép góc bụng bắt bu lông chịu toàn bộ lực cắt. Liên kết nửa cứng (PR, AISC 360-10 B3.6b): độ cứng xoay và quan hệ mô men, góc xoay KHÔNG được tính ở đây. Không gồm: sườn ngang và bản ốp bụng cột, kháng chấn theo AISC 341/358, mỏi, khả năng xoay của thép góc.', 'I beam to a column flange: one angle per beam flange bolted to the beam flange and to the column flange (one row of two bolts), and double web angles, bolted, that carry all the shear. The joint is partially restrained (PR, AISC 360-10 B3.6b): its rotational stiffness and moment-rotation response are NOT computed here. Not covered: continuity and doubler plates of the column, seismic design to AISC 341/358, fatigue, rotation capacity of the angles.'],
  basis: ['AISC 360-10 B3.6b, F13.1, G2.1, J3, J4, J10; lực bẩy theo AISC Manual ấn bản 14, Part 9; thép góc bụng theo Part 10.', 'AISC 360-10 B3.6b, F13.1, G2.1, J3, J4 and J10; prying action by the AISC Manual, 14th edition, Part 9; web angles after Part 10.'],
  sections: [
    { title: ['Dầm', 'Beam'], fields: F.beamFields({ d: 400, bf: 200, tf: 13, tw: 8 }) },
    { title: ['Cột', 'Column'], fields: [...F.columnFields(), zero('column.A', 'Diện tích cột A_{g} (mm²)', 'Column area A_{g} (mm²)', 16000), zero('column.end', 'Đỉnh cột đến cánh dầm (0: cột liên tục)', 'Column end to the beam flange (0: continuous)'), tick('column.both', 'Có dầm ở cả hai phía cột', 'Beams on both sides of the column')] },
    { title: ['Thép góc cánh (trên và dưới giống nhau)', 'Flange angles (top and seat alike)'], fields: [
      num('fa.L', 'Chiều dài thép góc, ngang cánh L', 'Angle length across the flange L', 250), num('fa.t', 'Dày t', 'Thickness t', 15), num('fa.lh', 'Cánh vào cánh dầm', 'Leg on the beam flange', 180), num('fa.lv', 'Cánh vào cánh cột', 'Leg on the column flange', 150),
      num('fa.rows', 'Số hàng bu lông vào cánh dầm (mỗi hàng 2)', 'Bolt rows in the beam flange (2 per row)', 2, { integer: true, min: 1, max: 8 }), num('fa.pitch', 'Bước s dọc dầm', 'Pitch s along the beam', 75, { show: f => f.fa.rows > 1 }),
      num('fa.gb', 'g_{b}: lưng góc đến hàng bu lông đầu, cánh vào dầm', 'g_{b}: heel to the first bolt row, beam leg', 60), num('fa.gauge', 'Khoảng cách ngang g ở cánh dầm', 'Gage g in the beam flange', 110),
      num('fa.gv', 'g_{v}: lưng góc đến bu lông, cánh vào cột', 'g_{v}: heel to the bolts, column leg', 65), num('fa.gc', 'Khoảng cách ngang g_{c} ở cánh cột', 'Gage g_{c} in the column flange', 140), num('fa.gap', 'Khe hở đầu dầm', 'Beam setback', 12), ...F.steelFields('fa')] },
    { title: ['Hai thép góc bụng', 'Double web angles'], fields: [num('wa.L', 'Chiều dài L', 'Length L', 230), num('wa.t', 'Dày t', 'Thickness t', 10), num('wa.b1', 'Cánh vào bụng dầm', 'Leg on the beam web', 90), num('wa.b2', 'Cánh vào cột', 'Leg on the column', 90), num('wa.g1', 'Gờ g_{1}: lưng góc đến bu lông, cánh dầm', 'Gage g_{1}: heel to bolts, beam leg', 50), num('wa.g2', 'Gờ g_{2}: lưng góc đến bu lông, cánh cột', 'Gage g_{2}: heel to bolts, column leg', 55),
      num('wa.rows', 'Số hàng bu lông', 'Bolt rows', 3, { integer: true, min: 2, max: 12 }), num('wa.pitch', 'Bước đứng s', 'Vertical pitch s', 75), ...F.steelFields('wa')] },
    { title: ['Bu lông', 'Bolts'], fields: F.boltFields({ d: 24, grade: '10.9' }, { slots: false }) },
  ],
  loads: [F.LOAD.M, F.LOAD.V, F.LOAD.N, ...columnLoads], cases: [{ M: 48, V: 120 }], geometryErrors: errors,
  run(ctx, i, load) {
    const { beam, column: c, fa } = i; const g = layout(i); const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); const dn = B.deducted(b); const rows = fa.rows
    pretensionNote(ctx, i.bolt)
    ctx.note('Liên kết nửa cứng (PR), AISC 360-10 B3.6b: phân tích kết cấu phải dùng quan hệ mô men, góc xoay của liên kết lấy từ tài liệu kỹ thuật hoặc thí nghiệm. Module này chỉ kiểm tra độ bền; độ cứng xoay và khả năng xoay KHÔNG được tính.', 'Partially restrained (PR) joint, AISC 360-10 B3.6b: the structural analysis has to use the moment-rotation response of the connection taken from the technical literature or from tests. This module checks strength only; rotational stiffness and rotation capacity are NOT computed.')
    ctx.note('Lực cắt V do hai thép góc bụng chịu toàn bộ; bu lông của thép góc cánh vào cột không được giao lực cắt. Phần mô men do thép góc bụng chịu được bỏ qua, và lực kéo phát sinh ở bu lông thép góc bụng gần cánh kéo không được tính.', 'The web angles carry all the shear V; the bolts of the flange angles to the column are given no shear. The moment taken by the web angles is neglected, and the tension it puts into the web angle bolts near the tension flange is not calculated.')
    ctx.note('Lực bẩy: mô hình của AISC Manual ấn bản 14, Part 9 (nguồn thứ cấp, bản gốc không có để đối chiếu). Với thép góc, b đo từ trục bu lông đến giữa chiều dày cánh kia; bề rộng tham gia của một bu lông p = min(b; (L − g_{c})/2) + min(b; g_{c}/2): lan tỏa 45 độ về mỗi phía, giới hạn bởi mép bên của thép góc và nửa khoảng cách hai bu lông. Ở cánh cột p = 2b, và khi cột kết thúc gần hàng bu lông thì p = b + min(b; khoảng cách đến đầu cột).', 'Prying: model of the AISC Manual, 14th edition, Part 9 (secondary source, the original was not available for comparison). For the angle, b runs from the bolt line to mid-thickness of the other leg; tributary length of one bolt p = min(b; (L − g_{c})/2) + min(b; g_{c}/2): a 45 degree spread to each side, cut by the side edge of the angle and by half of the bolt gage. In the column flange p = 2b, and where the column stops near the bolt row p = b + min(b; distance to the column end).')
    ctx.note('Cánh cột chịu kéo từ hai bu lông được kiểm tra bằng mô hình lực bẩy thay cho J10.1 (công thức J10.1 dành cho lực truyền qua bản hàn). Sườn ngang và bản ốp bụng cột không được thiết kế ở đây: nếu kiểm tra cột không đạt thì phải thiết kế riêng.', 'The column flange under the tension of the two bolts is checked with the prying model in place of J10.1 (the J10.1 expression is for a force delivered by a welded plate). Continuity and doubler plates are not designed here: when a column check fails they have to be designed separately.')
    ctx.note('Ép mặt và xé rách ở cánh dầm và thép góc lấy theo chiều lực kéo (mép đầu ngắn hơn), dùng cho cả cánh nén. Bu lông cạnh lưng thép góc: khoảng cách từ lưng góc nhỏ hơn t + d thì không lắp được đai ốc và bị báo lỗi hình học; bán kính lượn của thép góc và khoảng hở cho dụng cụ siết KHÔNG được kiểm tra.', 'Bearing and tearout in the beam flange and the angle use the edge distances of the tension side (the shorter ones) for the compression flange too. Bolts next to the heel of an angle: a gage below t + d leaves no room for the nut and is reported as a geometry error; the fillet of the angle and the clearance for the tightening tool are NOT checked.')
    ctx.note('Dầm: chỉ kiểm tra tại liên kết, gồm F13.1 với |M| và cánh kéo tại lỗ bu lông với toàn bộ lực cánh |M|/d + N/2 (J4.1). Cấu kiện dầm chịu M và N đồng thời (H1, cùng D2 hoặc E3) KHÔNG được kiểm tra ở đây.', 'Beam: checked at the connection only, by F13.1 under |M| and by the tension flange at the bolt holes under the whole flange force |M|/d + N/2 (J4.1). The beam as a member under combined M and N (H1, with D2 or E3) is NOT checked here.')
    const t = flangeForce(ctx, load, beam.d, 1); const k = flangeForce(ctx, load, beam.d, -1); const Ft = t.Pf; const Fc = k.Pf
    const F0 = Math.max(Ft, Fc); const lead0 = [Ft >= Fc ? t.step : k.step]

    // ---- beam flange and the leg bolted to it ----
    netFlange(ctx, beam, b, 2, load, 'beam')
    // F13.1 sees |M| only. The flange force of the model also holds half of a tensile N, so the tension flange itself is
    // checked as a connected element (J4.1) on its gross area and on its net area at the two holes of a bolt row.
    const Afg = beam.bf * beam.tf; const Afn = (beam.bf - 2 * dn) * beam.tf
    const areas = [t.step, step('A_{fg}', 'b_{f}t_{f}', '[b] · [t]', { b: beam.bf, t: beam.tf }, Afg, 'mm²', ''), step('A_{fn}', '(b_{f} − 2d_{h})t_{f}', '([b] − 2 · [dh]) · [t]', { b: beam.bf, dh: dn, t: beam.tf }, Afn, 'mm²', 'B4.3b')]
    ctx.check('flangeYield', 'beam', named(FL, P.tensionYield({ Ag: Afg, Fy: beam.Fy })), Ft, areas.slice(0, 2))
    ctx.check('flangeRupture', 'beam', named(FL, P.tensionRupture({ An: Afn, Fu: beam.Fu })), Ft, areas)
    const factor = (rows - 1) * g.pitch > 965 ? 0.833 : 1
    ctx.check('flangeBolts', 'flange', B.boltLine(ctx, b, { rows, columns: 2, pitch: g.pitch, lengthFactor: factor, plies: [{ t: fa.t, Fu: fa.Fu, edge: g.endA }, { t: beam.tf, Fu: beam.Fu, edge: g.endF }] }), F0, lead0, ['Bu lông thép góc cánh vào cánh dầm', 'Flange angle bolts to the beam flange'])
    slipCheck(ctx, b, 'flangeSlip', 'flange', F0, 2 * rows)
    const Ag = fa.L * fa.t; const An = (fa.L - 2 * dn) * fa.t
    ctx.check('legYield', 'angle', named(LEG, P.tensionYield({ Ag, Fy: fa.Fy })), Ft, [t.step])
    ctx.check('legRupture', 'angle', named(LEG, P.tensionRupture({ An, Fu: fa.Fu, cap: ctx.edition === '360-10' ? Ag : null })), Ft, [t.step])
    const q = g.endA + (rows - 1) * g.pitch
    const between = P.blockShear({ Agv: 2 * q * fa.t, Anv: 2 * (q - (rows - 0.5) * dn) * fa.t, Ant: (fa.gauge - dn) * fa.t, Fy: fa.Fy, Fu: fa.Fu })
    const outside = P.blockShear({ Agv: 2 * q * fa.t, Anv: 2 * (q - (rows - 0.5) * dn) * fa.t, Ant: 2 * ((fa.L - fa.gauge) / 2 - 0.5 * dn) * fa.t, Fy: fa.Fy, Fu: fa.Fu })
    ctx.check('legBlock', 'angle', named(LEG, between.Rn < outside.Rn ? between : outside), Ft, [t.step, given('l_{v}', q, 'mm', 'J4.3', ['mép đầu + (n_{r} − 1)s', 'end distance + (n_{r} − 1)s'])])
    const qf = g.endF + (rows - 1) * g.pitch
    ctx.check('flangeBlock', 'flange', named(FL, P.blockShear({ Agv: 2 * qf * beam.tf, Anv: 2 * (qf - (rows - 0.5) * dn) * beam.tf, Ant: 2 * ((beam.bf - fa.gauge) / 2 - 0.5 * dn) * beam.tf, Fy: beam.Fy, Fu: beam.Fu })), Ft, [t.step, given('l_{v}', qf, 'mm', 'J4.3', ['g_{b} − khe hở + (n_{r} − 1)s', 'g_{b} − setback + (n_{r} − 1)s'])])
    ctx.check('legCompression', 'angle', named(LEG, P.compression({ t: fa.t, width: fa.L, L: fa.gb, K: 0.65, Fy: fa.Fy })), Fc, [k.step, given('L', fa.gb, 'mm', 'J4.4', ['lưng góc đến hàng bu lông đầu, K = 0,65', 'heel to the first bolt row, K = 0.65'])])

    // ---- leg bolted to the column: bolt tension, prying, shear of the leg ----
    const T1 = Ft / 2; const leadT = [t.step, step('T', ctx.lrfd ? 'P_{uf,t}/2' : 'P_{af,t}/2', '[P] / 2', { P: Ft }, T1, 'kN', '')]
    const st = B.boltTension(b); const Bv = ctx.available(st.Rn, st.phi)
    ctx.check('columnBolts', 'bolts', st, T1, leadT, ['Bu lông vào cánh cột chịu kéo (chưa kể lực bẩy)', 'Bolts to the column flange in tension (prying not included)'])
    const pa = g.pAngle
    P.checkPrying(ctx, 'anglePrying', 'angle', { T: T1, B: Bv, b: g.bAngle, a: g.aAngle, p: pa, t: fa.t, Fu: fa.Fu, d: b.d, dh: b.dh },
      [...leadT, step('b', 'g_{v} − t/2', '[g] − [t] / 2', { g: fa.gv, t: fa.t }, g.bAngle, 'mm', MANUAL9), step('a', 'l_{v} − g_{v}', '[l] − [g]', { l: fa.lv, g: fa.gv }, g.aAngle, 'mm', MANUAL9), step('p', 'min(b; (L − g_{c})/2) + min(b; g_{c}/2)', 'min([b] ; ([L] − [g]) / 2) + min([b] ; [g] / 2)', { b: g.bAngle, L: fa.L, g: fa.gc }, pa, 'mm', MANUAL9), given('B', Bv, 'kN', 'J3.6', ['khả năng chịu kéo của một bu lông', 'available tension of one bolt'])],
      ['Thép góc cánh chịu uốn với lực bẩy lên bu lông vào cột', 'Flange angle bending with prying on the bolts to the column'])
    ctx.check('upYield', 'angle', named(UP, P.shearYield({ Agv: fa.L * fa.t, Fy: fa.Fy })), Ft, [t.step])
    ctx.check('upRupture', 'angle', named(UP, P.shearRupture({ Anv: (fa.L - 2 * dn) * fa.t, Fu: fa.Fu })), Ft, [t.step])

    // ---- column ----
    const pc = g.pColumn
    const pStep = c.end > 0
      ? step('p', 'b + min(b; e_{c} − g_{v})', '[b] + min([b] ; [e] − [gv])', { b: g.bColumn, e: c.end, gv: fa.gv }, pc, 'mm', MANUAL9)
      : step('p', '2b', '2 · [b]', { b: g.bColumn }, pc, 'mm', MANUAL9)
    P.checkPrying(ctx, 'columnPrying', 'column', { T: T1, B: Bv, b: g.bColumn, a: g.aColumn, p: pc, t: c.tf, Fu: c.Fu, d: b.d, dh: b.dh },
      [...leadT, step('b', '(g_{c} − t_{cw})/2', '([g] − [t]) / 2', { g: fa.gc, t: c.tw }, g.bColumn, 'mm', MANUAL9), step('a', 'min[(b_{cf} − g_{c})/2; (L − g_{c})/2]', 'min(([bf] − [g]) / 2 ; ([L] − [g]) / 2)', { bf: c.bf, L: fa.L, g: fa.gc }, g.aColumn, 'mm', MANUAL9), pStep, given('B', Bv, 'kN', 'J3.6', ['khả năng chịu kéo của một bu lông', 'available tension of one bolt'])],
      ['Cánh cột chịu uốn với lực bẩy', 'Column flange bending with prying'])
    const endT = g.endBolt; const endC = c.end > 0 ? c.end : Infinity
    const yT = P.webYielding(c, { lb: 0, end: endT })
    ctx.check('colYieldT', 'column', named(CO, { ...yT, label: ['Bụng chảy dẻo cục bộ do kéo', 'Web local yielding in tension'] }), Ft, [t.step, given('l_{b}', 0, 'mm', 'J10.2', ['một hàng bu lông', 'one bolt row'])])
    const yC = P.webYielding(c, { lb: fa.t, end: endC })
    ctx.check('colYieldC', 'column', named(CO, { ...yC, label: ['Bụng chảy dẻo cục bộ do nén', 'Web local yielding in compression'] }), Fc, [k.step, given('l_{b}', fa.t, 'mm', 'J10.2', ['chiều dày thép góc', 'angle thickness'])])
    ctx.check('colCripple', 'column', named(CO, P.webCrippling(c, { lb: fa.t, end: endC })), Fc, [k.step])
    if (c.both) ctx.check('colBuckle', 'column', named(CO, P.webBuckling(c, { end: endC })), Fc, [k.step])
    const M2 = c.both ? Math.abs(load.M2) : 0; const Vz = Math.max(0, (Math.abs(load.M) + M2) / beam.d - Math.abs(load.Vc))
    if (c.A > 0) ctx.check('panelZone', 'column', P.panelZone(ctx, c, { P: Math.abs(load.Pc), Ag: c.A }), Vz, [step('V_{pz}', '(|M| + M_{2})/d − V_{c}', 'max(0 ; ([M] + [N]) / [a] − [V])', { M: Math.abs(load.M), N: M2, a: beam.d, V: Math.abs(load.Vc) }, Vz, 'kN', 'J10.6')])
    else ctx.review('panelZone', 'column', ['Vùng bụng cột chịu cắt (panel zone)', 'Column panel zone shear'], ['Cần nhập diện tích cột A_{g}.', 'Enter the column area A_{g}.'])

    // ---- web angles under V ----
    webAngles(ctx, i, b, Math.abs(load.V), g)

    // ---- detailing ----
    B.boltRules(ctx, b, { pitch: rows > 1 ? g.pitch : null, gauge: fa.gauge, t: Math.min(fa.t, beam.tf), edges: { ae: [['Thép góc cánh: mép đầu, cánh vào dầm', 'Flange angle: end edge, beam leg'], g.endA], as: [['Thép góc cánh: mép bên', 'Flange angle: side edge'], (fa.L - fa.gauge) / 2], fe: [['Cánh dầm: mép đầu', 'Beam flange: end edge'], g.endF], fs: [['Cánh dầm: mép bên', 'Beam flange: side edge'], (beam.bf - fa.gauge) / 2] } })
    ctx.rule('columnGauge', ['Khoảng cách ngang g_{c} giữa hai bu lông vào cột', 'Gage g_{c} of the two bolts to the column'], fa.gc, 8 / 3 * b.d, 'min', 'J3.3')
    for (const [key, vi, en, value] of [['cv', 'Thép góc cánh: mép đầu, cánh vào cột', 'Flange angle: end edge, column leg', g.aAngle], ['cs', 'Thép góc cánh: mép bên ở cánh vào cột', 'Flange angle: side edge of the column leg', (fa.L - fa.gc) / 2], ['cf', 'Cánh cột: mép bên', 'Column flange: side edge', (c.bf - fa.gc) / 2]]) ctx.rule(`edge-${key}`, [vi, en], value, B.minEdge(b.d), 'min', 'Table J3.4M')
    if (c.end > 0) ctx.rule('edge-ce', ['Cánh cột: hàng bu lông của thép góc trên đến đầu cột', 'Column flange: bolt row of the top angle to the column end'], g.endBolt, B.minEdge(b.d), 'min', 'Table J3.4M')
    return { Ft, Fc, ...g }
  },
  figure,
}

/** 3D model: x along the beam from the column face, y across, z up. */
export function model3d(input, vi) {
  const n = (v, d = 0) => (Number.isFinite(v) ? v : d)
  const clean = o => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, typeof v === 'number' || v === null || v === undefined ? n(v) : v]))
  const b = clean(input.beam); const c = clean(input.column); const fa = clean(input.fa); const wa = clean(input.wa); const d = n(input.bolt?.d, 20)
  const rows = Math.max(1, Math.round(fa.rows)); const pitch = rows > 1 ? fa.pitch : 0; const wr = Math.max(1, Math.round(wa.rows))
  const s = scene(); const margin = Math.max(220, 0.5 * b.d, fa.lv + 80); const zTop = b.d + margin
  column3d(s, c, 0, b.d + 2 * margin); beam3d(s, b, fa.gap, lengthOf(b.d), zTop)
  // web angles on both sides of the web
  const top = zTop - (b.d - wa.L) / 2; const lo = top - wa.L; const first = top - (wa.L - (wr - 1) * wa.pitch) / 2
  for (const m of [-1, 1]) {
    const y0 = m * b.tw / 2
    s.box(0, m > 0 ? y0 : y0 - wa.t, lo, wa.b1, wa.t, wa.L, F.PLATE); s.box(0, m > 0 ? y0 + wa.t : y0 - wa.b2, lo, wa.t, wa.b2 - wa.t, wa.L, F.PLATE)
    for (let q = 0; q < wr; q++) bolt3d(s, 'x', m * (b.tw / 2 + wa.g2), first - q * wa.pitch, -c.tf, wa.t, d)
  }
  for (let q = 0; q < wr; q++) bolt3d(s, 'y', first - q * wa.pitch, wa.g1, -b.tw / 2 - wa.t, b.tw / 2 + wa.t, d, true)
  // flange angles: up = 1 on the top flange, −1 under the bottom flange
  for (const up of [1, -1]) {
    const z0 = up > 0 ? zTop : zTop - b.d // face of the beam flange the angle sits on
    s.box(0, -fa.L / 2, up > 0 ? z0 : z0 - fa.t, fa.lh, fa.L, fa.t, F.PLATE)
    s.box(0, -fa.L / 2, up > 0 ? z0 + fa.t : z0 - fa.lv, fa.t, fa.L, fa.lv - fa.t, F.PLATE)
    for (let q = 0; q < rows; q++) for (const m of [-1, 1]) bolt3d(s, 'z', fa.gb + q * pitch, m * fa.gauge / 2, up > 0 ? z0 - b.tf : z0 - fa.t, up > 0 ? z0 + fa.t : z0 + b.tf, d, up < 0)
    for (const m of [-1, 1]) bolt3d(s, 'x', m * fa.gc / 2, z0 + up * fa.gv, -c.tf, fa.t, d)
  }
  s.dim([0, -fa.L / 2, zTop + fa.t], [fa.lh, -fa.L / 2, zTop + fa.t], [0, 0, fa.lv + 40], `${show(fa.lh)}`)
  s.dim([fa.t, -fa.L / 2, zTop], [fa.t, -fa.L / 2, zTop + fa.lv], [0, -70, 0], `${show(fa.lv)}`)
  s.dim([fa.lh, -fa.L / 2, zTop + fa.t], [fa.lh, fa.L / 2, zTop + fa.t], [60, 0, 0], `L = ${show(fa.L)}`)
  s.dim([0, -b.tw / 2 - wa.b2, lo], [0, -b.tw / 2 - wa.b2, top], [0, -70, 0], `${show(wa.L)}`)
  beamDim(s, b, fa.gap, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Cột' : 'Column'} ${section(c)}`,
    `${vi ? 'Thép góc cánh' : 'Flange angles'} 2L ${show(fa.lh)} × ${show(fa.lv)} × ${show(fa.t)}, L = ${show(fa.L)}`,
    `${vi ? 'Mỗi thép góc cánh' : 'Each flange angle'}: ${2 * rows} + 2 M${d} ${input.bolt?.grade ?? ''}`.trim(),
    `${vi ? 'Thép góc bụng' : 'Web angles'} 2L ${show(wa.b1)} × ${show(wa.b2)} × ${show(wa.t)}, L = ${show(wa.L)}, ${wr} + ${2 * wr} M${d}`,
    vi ? 'Liên kết nửa cứng (PR)' : 'Partially restrained (PR)')
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}
