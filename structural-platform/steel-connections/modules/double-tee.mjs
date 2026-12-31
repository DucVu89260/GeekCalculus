/**
 * Double-tee (T-stub) bolted moment connection of an I beam to a column flange, with a single-plate shear connection.
 *
 * Two identical tees cut from a W shape: the T-flange is bolted to the column flange with four tension bolts (two rows of
 * two, one row on each side of the stem), the T-stem is bolted to the outer face of the beam flange with rows of two shear
 * bolts. The flange force is F = M/(d + t_st) ± N/2. The beam shear goes through the shear plate alone.
 *
 * This module is a strength check for NON-SEISMIC use (wind, gravity) to AISC 360-10. The prequalification limits and the
 * capacity design of AISC 358-16 Chapter 13 (probable moment at the plastic hinge) are not applied, and the rotational
 * stiffness that makes the joint fully restrained (AISC 358-16 Eq. 13.6-28) is not computed.
 *
 * Sources. AISC 360-10 was read for D3 (Table D3.1), F13.1, G2.1, H4, J2, J3, J4 and J10. AISC 358-16 Chapter 13 (scanned copy, pages 9.2-141 to
 * 9.2-157) was read for the layout, the lever arm d + t_st (Eq. 13.6-40), the Whitmore width of the stem (Eq. 13.6-12),
 * the buckling length and K = 0.75 of the stem (Eq. 13.6-44), the tributary length p = 2W_T/n_tb (Eq. 13.6-22) and the limits
 * quoted under the seismic option. The prying model is that of the AISC Manual, 14th edition, Part 9, which was not
 * available: it is used as already coded in engine/plates.mjs and cited as "AISC Manual Part 9" (secondary source). The three
 * modes of AISC 358-16 Eq. 13.6-47 to 13.6-49 are the same expressions with φ_d·F_y in place of φ·F_u (see the tests).
 */
import { given, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as P from '../engine/plates.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import * as F from './base.mjs'
import { named, pretensionNote, slipCheck } from './shear.mjs'
import { columnExtra, columnLoads, columnSide, netFlange, tabFields, webTab } from './moment.mjs'
import { beam as beam3d, beamDim, bolt as bolt3d, column as column3d, lengthOf, section, weld as weld3d } from './models3d.mjs'
const { num, tick, show } = F

const STEM = ['Thân T', 'T-stem']; const TFL = ['Cánh T', 'T-flange']; const FL = ['Cánh dầm', 'Beam flange']
const MANUAL9 = 'AISC Manual Part 9'; const TAN30 = Math.tan(Math.PI / 6)

/** Dimensions derived from the input, in one place for run, figures and tests. */
export function layout(i) {
  const { beam, column: c, tee: t, web } = i
  const Lvb = (t.rows - 1) * t.pitch
  const bTee = (t.gt - t.ts) / 2; const bColumn = (t.gc - c.tw) / 2
  // column.end runs to the face of the beam flange; the force of the tee acts at mid-thickness of the stem, t_st/2 nearer the end
  const xe = c.end > 0 ? c.end - t.ts / 2 : null
  return {
    Lvb,
    endF: t.S1 - t.gap, // first shear bolt row to the beam end
    endS: t.d - t.S1 - Lvb, // last shear bolt row to the end of the stem
    free: t.S1 - t.tf, // stem between the T-flange and the first shear bolt row
    whitmore: Math.min(t.W, t.gauge + 2 * Lvb * TAN30),
    bTee, aTee: (t.bf - t.gt) / 2, // prying of the T-flange: bolt row to the face of the stem, and to the flange edge
    pTee: Math.min(t.gc / 2, bTee) + Math.min((t.W - t.gc) / 2, bTee), // towards the other bolt, and towards the side edge of the tee
    bColumn, aColumn: Math.min((c.bf - t.gc) / 2, (t.W - t.gc) / 2),
    xe, pColumn: Math.min(t.gt / 2, bColumn) + Math.min(t.gt / 2, bColumn, xe === null ? Infinity : xe - t.gt / 2),
    lev: (web.L - (web.rows - 1) * web.pitch) / 2, top: (beam.d - web.L) / 2,
  }
}
/** Force of one tee. sign = 1: tension side (M/(d + t_st) plus half of a tensile N); −1: compression side. */
export function teeForce(ctx, load, arm, sign) {
  const M = Math.abs(load.M); const N = Math.max(0, sign * load.N); const Pf = M / (arm.d + arm.t) + N / 2
  const name = `${ctx.lrfd ? 'F_{u' : 'F_{a'}${sign > 0 ? ',t}' : ',c}'}`
  return { Pf, step: step(name, sign > 0 ? '|M|/(d + t_{st}) + N_{t}/2' : '|M|/(d + t_{st}) + N_{c}/2', '[M] / ([d] + [t]) + [N] / 2', { M, d: arm.d, t: arm.t, N }, Pf, 'kN', '') }
}

/**
 * Rupture of the beam flange with holes under M and a tensile N, H4. All of N enters the beam through the two flanges, so the net
 * section (two holes in each flange) carries the shear lag factor of Table D3.1: Case 2, not below the area ratio of D3, or Case 7.
 */
function netTension(ctx, beam, t, dn, L, load) {
  const Af = beam.bf * beam.tf; const h = beam.d / 2 - beam.tf; const A = 2 * Af + 2 * h * beam.tw; const An = A - 4 * dn * beam.tf
  const x = (Af * beam.tf / 2 + h * beam.tw * (beam.tf + h / 2)) / (A / 2)
  const seven = t.rows < 3 ? 0 : beam.bf >= 2 / 3 * beam.d ? 0.9 : 0.85
  const U = Math.max(1 - x / L, 2 * Af / A, seven); const Pn = beam.Fu * U * An; const Pc = ctx.available(Pn, 0.75)
  const M = Math.abs(load.M); const Mc = ctx.checks.find(k => k.id === 'beamFlexure').capacity; const ratio = load.N / Pc + M / Mc
  ctx.interaction('beamFlangeNet', 'beam', ['Dầm tại lỗ bu lông cánh: phá hoại cánh kéo do M và N kéo', 'Beam at the flange holes: rupture of the tension flange under M and tensile N'], ratio, [
    step('A_{n}', 'A_{g} − 4d_{h}t_{f}', '[A] − 4 · [dh] · [tf]', { A, dh: dn, tf: beam.tf }, An, 'mm²', 'B4.3b'),
    step('x̄', ['trọng tâm nửa tiết diện dầm đến mặt cánh', 'centroid of half the beam section to the face of the flange'], '([Af] · [tf] / 2 + [h] · [tw] · ([tf] + [h] / 2)) / ([A] / 2)', { Af, tf: beam.tf, h, tw: beam.tw, A }, x, 'mm', 'Table D3.1'),
    step('U', seven ? ['max(1 − x̄/L_{vb}; 2A_{f}/A_{g}; U theo Case 7)', 'max(1 − x̄/L_{vb}; 2A_{f}/A_{g}; U of Case 7)'] : 'max(1 − x̄/L_{vb}; 2A_{f}/A_{g})', `max(1 − [x] / [L] ; 2 · [Af] / [A]${seven ? ' ; [u]' : ''})`, { x, L, Af, A, ...(seven ? { u: seven } : {}) }, U, '', seven ? 'D3, Table D3.1 (Cases 2, 7)' : 'D3, Table D3.1 (Case 2)'),
    step('P_{n}', 'F_{u}UA_{n}', '[Fu] · [U] · [An]', { Fu: beam.Fu, U, An }, Pn, 'kN', 'Eq. D2-2'), { ...ctx.design(Pn, 0.75, 'kN', 'D2'), label: 'P_{c}', formula: ctx.lrfd ? 'φP_{n}' : 'P_{n}/Ω' },
    given('M_{c}', Mc, 'kN·m', 'F13.1', ['khả năng chịu uốn tại lỗ bu lông cánh, xem kiểm tra trên', 'available flexural strength at the flange holes, see the check above']),
    step(['Tỉ số', 'Ratio'], 'P_{r}/P_{c} + M_{r}/M_{c}', '[P] / [Pc] + [M] / [Mc]', { P: load.N, Pc, M, Mc }, ratio, '', 'Eq. H4-1')], 'H4')
  ctx.note('Lực dọc kéo N đi vào dầm qua hai cánh: tiết diện thực tại lỗ bu lông được kiểm tra với M theo AISC 360-10 H4. Chảy dẻo và ổn định của dầm dưới M và N (AISC 360-10 H1) thuộc phần thiết kế cấu kiện.', 'A tensile axial force N enters the beam through both flanges: the net section at the bolt holes is checked together with M to AISC 360-10 H4. Yielding and stability of the beam under M and N (AISC 360-10 H1) belong to the member design.')
}

/** The bolt rules of the web plate and of the flanges share their ids in the engine: tell them apart so that the report prints both. */
function renameRules(ctx, from, prefix, part) {
  for (const d of ctx.detail.slice(from)) if (['pitch', 'gauge', 'edgeMax', 'pitchMax'].includes(d.id)) { d.id = prefix + d.id; d.label = d.label.map((text, q) => `${part[q]}: ${text[0].toLowerCase()}${text.slice(1)}`) }
}

const errors = i => {
  const { beam, column: c, tee: t, web, bolt } = i; const g = layout(i); const out = []; const r = bolt.d / 2
  const head = 0.9 * bolt.d // half width of a bolt head, nut or washer: about 0.85d across the flats, 1.0d across the corners
  if (c.d <= 2 * c.k || c.k < c.tf) out.push('column.k')
  if (c.end > 0 && c.end < (t.bf + t.ts) / 2) out.push('column.end')
  if (t.W > c.bf) out.push('tee.W')
  if (t.tf >= t.d) out.push('tee.tf')
  if (t.ts >= t.bf) out.push('tee.ts')
  if (t.gap < t.tf) out.push('tee.gap')
  if (g.endF <= r || t.S1 <= t.tf + r) out.push('tee.S1')
  if (g.endS <= r) out.push('tee.d')
  if (t.gauge >= Math.min(t.W, beam.bf) || t.gauge <= beam.tw + 2 * head) out.push('tee.gauge')
  if (t.gt >= t.bf - bolt.d || t.gt <= t.ts + 2 * head) out.push('tee.gt')
  if (t.gc >= Math.min(t.W, c.bf) - bolt.d || t.gc <= c.tw + 2 * head) out.push('tee.gc')
  // The heads (or nuts) of the inner tension bolts sit on the T-flange: where they overlap the beam flange in elevation and in plan,
  // the beam end has to stay about one bolt diameter (head with washer, or nut) off the T-flange.
  if (g.bTee - head < beam.tf && t.gc / 2 - head < beam.bf / 2 && t.gap - t.tf < bolt.d) out.push('tee.gap')
  if (g.lev <= r || web.L > beam.d - 2 * beam.tf || g.top < (t.bf - t.ts) / 2) out.push('web.L')
  if (web.a - t.gap <= r) out.push('web.a')
  return [...new Set(out)]
}

function figure(i, r, vi) {
  const f = F.canvas(760, 380); const { beam, column: c, tee: t, web } = i; const g = layout(i)
  const over = (t.bf + t.ts) / 2; const H = beam.d + 2 * over + 70
  const k = Math.min(320 / H, 430 / (c.d + t.d + 0.6 * beam.d)); const len = 430 / k - c.d
  const v = f.view(70, 28 + (over + 35) * k, k); const X = c.d
  v.rect(0, -over - 35, c.d, H, F.LIGHT); v.rect(0, -over - 35, c.tf, H); v.rect(c.d - c.tf, -over - 35, c.tf, H)
  if (c.stiff) for (const y of [-t.ts / 2, beam.d + t.ts / 2]) v.rect(c.tf, y - c.ts / 2, c.d - 2 * c.tf, c.ts, F.PLATE)
  v.rect(X + t.gap, 0, len - t.gap, beam.d, F.LIGHT); v.rect(X + t.gap, 0, len - t.gap, beam.tf); v.rect(X + t.gap, beam.d - beam.tf, len - t.gap, beam.tf)
  // shear plate
  v.rect(X, g.top, web.a + web.leh, web.L, F.PLATE)
  for (let q = 0; q < web.rows; q++) v.bolt(X + web.a, g.top + g.lev + q * web.pitch, i.bolt.d)
  v.line(X, g.top, X, g.top + web.L, F.WELD, 2.5)
  // tees: m = −1 above the top flange, 1 below the bottom flange
  for (const m of [-1, 1]) {
    const y0 = m < 0 ? 0 : beam.d; const yc = y0 + m * t.ts / 2
    v.rect(X, yc - t.bf / 2, t.tf, t.bf, F.PLATE); v.rect(X + t.tf, m < 0 ? -t.ts : beam.d, t.d - t.tf, t.ts, F.PLATE)
    for (let q = 0; q < t.rows; q++) { const x = X + t.S1 + q * t.pitch; v.line(x, y0 + m * (t.ts + 10), x, y0 - m * (beam.tf + 10), F.BOLT, 3) }
    for (const e of [-1, 1]) v.line(X - c.tf - 10, yc + e * t.gt / 2, X + t.tf + 10, yc + e * t.gt / 2, F.BOLT, 3)
  }
  v.text(c.d / 2, beam.d / 2, vi ? 'Cột' : 'Column')
  v.dimV(X + len + 14 / k, 0, beam.d, `d = ${show(beam.d)}`)
  v.dimV(X + t.tf + 28 / k, beam.d + t.ts / 2 - t.bf / 2, beam.d + t.ts / 2 + t.bf / 2, `b_{ft} = ${show(t.bf)}`); v.dimV(X + t.tf + 28 / k, -t.ts / 2 - t.gt / 2, -t.ts / 2 + t.gt / 2, `g_{tb} = ${show(t.gt)}`)
  v.dimH(-over - 12 / k, X, X + t.d, `${show(t.d)}`, -1); v.dimH(beam.d + over + 14 / k, X, X + t.S1, `S_{1} = ${show(t.S1)}`)
  const note = [vi ? `2 T: ${show(t.d)} × ${show(t.bf)} × ${show(t.tf)} × ${show(t.ts)}, W_{T} = ${show(t.W)}` : `2 tees: ${show(t.d)} × ${show(t.bf)} × ${show(t.tf)} × ${show(t.ts)}, W_{T} = ${show(t.W)}`,
    vi ? `Cánh dầm: 2 × ${t.rows} M${i.bolt.d} ${i.bolt.grade}, s = ${show(t.pitch)}` : `Beam flange: 2 × ${t.rows} M${i.bolt.d} ${i.bolt.grade}, s = ${show(t.pitch)}`,
    vi ? `Cánh cột: 4 M${i.bolt.d}, g_{ic} = ${show(t.gc)}` : `Column flange: 4 M${i.bolt.d}, g_{ic} = ${show(t.gc)}`,
    vi ? `Bản bụng ${show(web.a + web.leh)} × ${show(web.L)} × ${show(web.t)}, ${web.rows} M${i.bolt.d}` : `Shear plate ${show(web.a + web.leh)} × ${show(web.L)} × ${show(web.t)}, ${web.rows} M${i.bolt.d}`,
    vi ? `Khe hở đầu dầm ${show(t.gap)}` : `Beam setback ${show(t.gap)}`, vi ? 'Kiểm tra độ bền, không kháng chấn' : 'Strength check, non-seismic']
  note.forEach((text, q) => f.text(752, 22 + 18 * q, text, { 'text-anchor': 'end', 'font-size': 12 }))
  return f
}

export const doubleTeeMoment = {
  id: 'double_tee_moment', title: ['Liên kết mô men bằng hai thép T (double-tee) bắt bu lông', 'Double-tee (T-stub) bolted moment connection'],
  scope: ['Dầm chữ I vào cánh cột bằng hai thép T giống nhau cắt từ thép hình W: cánh T bắt vào cánh cột bằng bốn bu lông chịu kéo (hai hàng, mỗi hàng hai bu lông, hai phía thân T), thân T bắt vào mặt ngoài cánh dầm bằng các hàng hai bu lông chịu cắt; bản bụng đơn hàn vào cột chịu toàn bộ lực cắt. Kiểm tra độ bền theo AISC 360-10 cho thiết kế KHÔNG kháng chấn (gió, trọng lực), giả thiết liên kết cứng (FR). Không gồm: giới hạn tiền kiểm định và thiết kế theo mô men khả dĩ M_{pr} của AISC 358-16 Chương 13, AISC 341, độ cứng xoay của liên kết (AISC 358-16 Eq. 13.6-28), cấu hình tám bu lông chịu kéo, bản đệm (shim), mỏi, hàn của sườn ngang và bản ốp bụng.', 'I beam to a column flange with two identical tees cut from a W shape: the T-flange is bolted to the column flange with four tension bolts (two rows of two, one row on each side of the stem), the T-stem is bolted to the outer face of the beam flange with rows of two shear bolts; a single plate welded to the column carries all the shear. Strength check to AISC 360-10 for NON-SEISMIC design (wind, gravity), the joint being assumed fully restrained (FR). Not covered: prequalification limits and design for the probable moment M_{pr} of AISC 358-16 Chapter 13, AISC 341, rotational stiffness of the connection (AISC 358-16 Eq. 13.6-28), the layout with eight tension bolts, shims, fatigue, welds of continuity and doubler plates.'],
  basis: ['AISC 360-10 F13.1, G2.1, H4, J2, J3, J4, J10; bố trí, cánh tay đòn d + t_{st}, bề rộng Whitmore và chiều dài tính toán của thân T theo AISC 358-16 Chương 13 (Eq. 13.6-12, 13.6-40, 13.6-44); lực bẩy theo AISC Manual ấn bản 14, Part 9.', 'AISC 360-10 F13.1, G2.1, H4, J2, J3, J4 and J10; layout, lever arm d + t_{st}, Whitmore width and buckling length of the T-stem after AISC 358-16 Chapter 13 (Eq. 13.6-12, 13.6-40, 13.6-44); prying action by the AISC Manual, 14th edition, Part 9.'],
  sections: [
    { title: ['Dầm', 'Beam'], fields: F.beamFields({ d: 450, bf: 200, tf: 14, tw: 9 }) },
    { title: ['Cột', 'Column'], fields: [...F.columnFields(), ...columnExtra] },
    { title: ['Thép T (trên và dưới giống nhau)', 'Tees (top and bottom alike)'], fields: [
      num('tee.W', 'Bề rộng W_{T}, ngang cánh cột', 'Width W_{T} across the column flange', 280), num('tee.d', 'Chiều cao T: lưng cánh đến đầu thân', 'Tee depth: back of flange to end of stem', 410),
      num('tee.bf', 'Bề rộng cánh T b_{ft}, dọc cột', 'T-flange width b_{ft} along the column', 220), num('tee.tf', 'Dày cánh T t_{ft}', 'T-flange thickness t_{ft}', 28), num('tee.ts', 'Dày thân T t_{st}', 'T-stem thickness t_{st}', 16),
      num('tee.gt', 'g_{tb}: khoảng cách hai hàng bu lông kéo (qua thân T)', 'g_{tb}: gage of the two tension bolt rows (across the stem)', 120), num('tee.gc', 'g_{ic}: khoảng cách ngang bu lông kéo ở cánh cột', 'g_{ic}: gage of the tension bolts in the column flange', 140),
      num('tee.rows', 'Số hàng bu lông cắt ở thân T (mỗi hàng 2)', 'Shear bolt rows in the stem (2 per row)', 4, { integer: true, min: 2, max: 12 }), num('tee.pitch', 'Bước s_{vb} dọc dầm', 'Pitch s_{vb} along the beam', 75), num('tee.gauge', 'Khoảng cách ngang g_{vb} ở cánh dầm', 'Gage g_{vb} in the beam flange', 110),
      num('tee.S1', 'S_{1}: mặt cột đến hàng bu lông cắt đầu tiên', 'S_{1}: column face to the first shear bolt row', 85), num('tee.gap', 'Khe hở đầu dầm (từ mặt cột)', 'Beam setback (from the column face)', 40), ...F.steelFields('tee')] },
    { title: ['Bản bụng chịu cắt', 'Shear plate at the web'], fields: tabFields({ t: 10, L: 230, rows: 3 }).map(f => (f.key === 'web.a' ? { ...f, value: 85 } : f)) },
    { title: ['Bu lông và vật liệu hàn', 'Bolts and weld metal'], fields: [...F.boltFields({ d: 24, grade: '10.9' }, { slots: false }), F.fexx()] },
    { title: ['Phạm vi sử dụng', 'Use'], fields: [tick('seismic', 'Dùng trong khung kháng chấn SMF hoặc IMF (AISC 341, AISC 358)', 'Used in a seismic SMF or IMF frame (AISC 341, AISC 358)')] },
  ],
  loads: [F.LOAD.M, F.LOAD.V, F.LOAD.N, ...columnLoads], cases: [{ M: 180, V: 150 }], geometryErrors: errors,
  run(ctx, i, load) {
    const { beam, column: c, tee: t } = i; const g = layout(i); const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); const dn = B.deducted(b); const rows = t.rows
    pretensionNote(ctx, i.bolt)
    ctx.note('Module này kiểm tra độ bền cho thiết kế KHÔNG kháng chấn theo AISC 360-10. Với khung kháng chấn SMF hoặc IMF phải thiết kế theo AISC 358-16 Chương 13 và tiêu chuẩn kháng chấn AISC Seismic Provisions: giới hạn tiền kiểm định, mô men khả dĩ M_{pr} tại khớp dẻo, sườn ngang bắt buộc, bu lông siết trước và bề mặt chống trượt KHÔNG được kiểm tra ở đây.', 'This module checks strength for NON-SEISMIC design to AISC 360-10. In a seismic SMF or IMF frame the connection has to be designed to AISC 358-16 Chapter 13 and the AISC Seismic Provisions: the prequalification limits, the probable moment M_{pr} at the plastic hinge, the mandatory continuity plates, pretensioned bolts and slip-critical faying surfaces are NOT checked here.')
    ctx.note('Liên kết được giả thiết là cứng (FR). AISC 358-16 (User Note của 13.2 và Eq. 13.6-28) lưu ý liên kết hai thép T đủ bền vẫn có thể chỉ là nửa cứng: độ cứng xoay K_{i} ≥ 18EI/L KHÔNG được tính ở đây, người thiết kế phải kiểm tra riêng hoặc mô hình liên kết là nửa cứng (AISC 360-10 B3.6b).', 'The joint is assumed fully restrained (FR). AISC 358-16 (User Note of 13.2 and Eq. 13.6-28) warns that a double-tee connection of adequate strength may still be partially restrained: the rotational stiffness K_{i} ≥ 18EI/L is NOT computed here; the designer has to verify it separately or model the joint as partially restrained (AISC 360-10 B3.6b).')
    ctx.note('Lực của mỗi thép T: F = |M|/(d + t_{st}) ± N/2, cánh tay đòn lấy đến giữa chiều dày thân T như AISC 358-16 Eq. 13.6-40. Lực cắt V do bản bụng chịu toàn bộ; bu lông chịu kéo ở cánh cột không được giao lực cắt.', 'Force of each tee: F = |M|/(d + t_{st}) ± N/2, the lever arm running to mid-thickness of the stems as in AISC 358-16 Eq. 13.6-40. The shear plate carries all the shear V; the tension bolts in the column flange are given no shear.')
    ctx.note('Lực bẩy: mô hình của AISC Manual ấn bản 14, Part 9 (nguồn thứ cấp, bản gốc không có để đối chiếu). Với cánh T, b đo từ hàng bu lông đến mặt thân T (thiên về an toàn so với AISC 358-16 Eq. 13.6-53, đo đến giữa góc lượn); bề rộng tham gia của một bu lông p = min(g_{ic}/2; b) + min[(W_{T} − g_{ic})/2; b], phía ngoài bị mép thép T giới hạn, không vượt quá 2W_{T}/n_{tb} của AISC 358-16 Eq. 13.6-22. Ba dạng phá hoại trùng với AISC 358-16 Eq. 13.6-47 đến 13.6-49, trong đó tiêu chuẩn đó dùng F_{y} với φ_{d} = 1,0 còn Manual dùng F_{u} với φ = 0,9.', 'Prying: model of the AISC Manual, 14th edition, Part 9 (secondary source, the original was not available for comparison). For the T-flange, b runs from the bolt row to the face of the stem (on the safe side of AISC 358-16 Eq. 13.6-53, which measures to the middle of the fillet); tributary length of one bolt p = min(g_{ic}/2; b) + min[(W_{T} − g_{ic})/2; b], cut off on the outside by the edge of the tee and never more than 2W_{T}/n_{tb} of AISC 358-16 Eq. 13.6-22. The three failure modes are those of AISC 358-16 Eq. 13.6-47 to 13.6-49, where that standard uses F_{y} with φ_{d} = 1.0 and the Manual F_{u} with φ = 0.9.')
    ctx.note('Cánh cột chịu kéo từ bốn bu lông được kiểm tra bằng mô hình lực bẩy quanh bụng cột, p = min(g_{tb}; 2b), không kể sườn ngang. Công thức J10.1 (dành cho lực truyền qua bản hàn) được in thêm để tham khảo và cả hai đều phải đạt. Mô hình đường chảy dẻo có sườn của AISC 358-16 Eq. 13.6-55 không được dùng.', 'The column flange under the four tension bolts is checked with the prying model about the column web, p = min(g_{tb}; 2b), continuity plates not counted. The J10.1 expression (written for a force delivered by a welded plate) is printed as well and both have to pass. The yield line model with continuity plates of AISC 358-16 Eq. 13.6-55 is not used.')
    ctx.note('Thân T: bề rộng Whitmore min(W_{T}; g_{vb} + 2L_{vb}tan30°) và chiều dài tính toán K(S_{1} − t_{ft}) với K = 0,75 theo AISC 358-16 Eq. 13.6-12 và 13.6-44. Bụng cột chịu lực tập trung với l_{b} = t_{st}. Ép mặt và xé rách lấy theo chiều lực kéo cho cả thép T chịu nén. Phá hoại khối kiểu thay thế (AISC 358-16 Fig. 13.7) không cần kiểm tra theo 13.6 Bước 19. Bản đệm và khoảng hở của dụng cụ siết bu lông không được kiểm tra; module chỉ loại trường hợp đầu bu lông kéo phía trong chạm cánh dầm.', 'T-stem: Whitmore width min(W_{T}; g_{vb} + 2L_{vb}tan30°) and buckling length K(S_{1} − t_{ft}) with K = 0.75 after AISC 358-16 Eq. 13.6-12 and 13.6-44. The column web is checked for concentrated forces with l_{b} = t_{st}. Bearing and tearout use the direction of the tensile force for the tee in compression too. The alternate block shear mechanism (AISC 358-16 Fig. 13.7) need not be checked according to 13.6 Step 19. Shims and wrench clearances for tightening the bolts are not checked; only a clash of the inner tension bolt heads with the beam flange is ruled out.')
    const arm = { d: beam.d, t: t.ts }
    const tn = teeForce(ctx, load, arm, 1); const cp = teeForce(ctx, load, arm, -1); const Ft = tn.Pf; const Fc = cp.Pf
    const F0 = Math.max(Ft, Fc); const lead0 = [Ft >= Fc ? tn.step : cp.step]

    // ---- beam flange and the stem bolted to it ----
    netFlange(ctx, beam, b, 2, load, 'beam')
    if (load.N > 0) netTension(ctx, beam, t, dn, g.Lvb, load)
    const factor = g.Lvb > 965 ? 0.833 : 1
    ctx.check('flangeBolts', 'flange', B.boltLine(ctx, b, { rows, columns: 2, pitch: t.pitch, lengthFactor: factor, plies: [{ t: t.ts, Fu: t.Fu, edge: g.endS }, { t: beam.tf, Fu: beam.Fu, edge: g.endF }] }), F0, lead0, ['Bu lông thân T vào cánh dầm', 'T-stem bolts to the beam flange'])
    slipCheck(ctx, b, 'flangeSlip', 'flange', F0, 2 * rows)
    const w = P.whitmore({ start: t.gauge, length: g.Lvb, limitWidth: t.W }); const Ag = w.w * t.ts; const An = (w.w - 2 * dn) * t.ts
    const leadW = [tn.step, given('L_{vb}', g.Lvb, 'mm', '', '(n_{r} − 1)s_{vb}'), w.step]
    ctx.check('stemYield', 'flange', named(STEM, P.tensionYield({ Ag, Fy: t.Fy })), Ft, [...leadW, step('A_{g}', 'l_{w}t_{st}', '[w] · [t]', { w: w.w, t: t.ts }, Ag, 'mm²', 'J4.1')])
    ctx.check('stemRupture', 'flange', named(STEM, P.tensionRupture({ An, Fu: t.Fu, cap: ctx.edition === '360-10' ? Ag : null })), Ft, [...leadW, step('A_{n}', '(l_{w} − 2d_{h})t_{st}', '([w] − 2 · [dh]) · [t]', { w: w.w, dh: dn, t: t.ts }, An, 'mm²', 'B4.3b')])
    const q = g.endS + g.Lvb
    const between = P.blockShear({ Agv: 2 * q * t.ts, Anv: 2 * (q - (rows - 0.5) * dn) * t.ts, Ant: (t.gauge - dn) * t.ts, Fy: t.Fy, Fu: t.Fu })
    const outside = P.blockShear({ Agv: 2 * q * t.ts, Anv: 2 * (q - (rows - 0.5) * dn) * t.ts, Ant: 2 * ((t.W - t.gauge) / 2 - 0.5 * dn) * t.ts, Fy: t.Fy, Fu: t.Fu })
    ctx.check('stemBlock', 'flange', named(STEM, between.Rn < outside.Rn ? between : outside), Ft, [tn.step, given('l_{v}', q, 'mm', 'J4.3', ['mép đầu thân T + (n_{r} − 1)s_{vb}', 'stem end distance + (n_{r} − 1)s_{vb}'])])
    const qf = g.endF + g.Lvb
    ctx.check('flangeBlock', 'flange', named(FL, P.blockShear({ Agv: 2 * qf * beam.tf, Anv: 2 * (qf - (rows - 0.5) * dn) * beam.tf, Ant: 2 * ((beam.bf - t.gauge) / 2 - 0.5 * dn) * beam.tf, Fy: beam.Fy, Fu: beam.Fu })), Ft, [tn.step, given('l_{v}', qf, 'mm', 'J4.3', ['S_{1} − khe hở + (n_{r} − 1)s_{vb}', 'S_{1} − setback + (n_{r} − 1)s_{vb}'])])
    ctx.check('stemCompression', 'flange', named(STEM, P.compression({ t: t.ts, width: w.w, L: g.free, K: 0.75, Fy: t.Fy })), Fc, [cp.step, w.step, step('L', 'S_{1} − t_{ft}', '[S] − [t]', { S: t.S1, t: t.tf }, g.free, 'mm', 'AISC 358-16 Eq. 13.6-44')])

    // ---- T-flange bolted to the column: bolt tension, prying, shear of the flange beside the stem ----
    const T1 = Ft / 4; const leadT = [tn.step, step('T', ctx.lrfd ? 'F_{u,t}/4' : 'F_{a,t}/4', '[P] / 4', { P: Ft }, T1, 'kN', '')]
    const st = B.boltTension(b); const Bv = ctx.available(st.Rn, st.phi); const avail = given('B', Bv, 'kN', 'J3.6', ['khả năng chịu kéo của một bu lông', 'available tension of one bolt'])
    ctx.check('tensionBolts', 'bolts', st, T1, leadT, ['Bu lông vào cánh cột chịu kéo (chưa kể lực bẩy)', 'Bolts to the column flange in tension (prying not included)'])
    P.checkPrying(ctx, 'teePrying', 'bolts', { T: T1, B: Bv, b: g.bTee, a: g.aTee, p: g.pTee, t: t.tf, Fu: t.Fu, d: b.d, dh: b.dh },
      [...leadT, step('b', '(g_{tb} − t_{st})/2', '([g] − [t]) / 2', { g: t.gt, t: t.ts }, g.bTee, 'mm', MANUAL9), step('a', '(b_{ft} − g_{tb})/2', '([b] − [g]) / 2', { b: t.bf, g: t.gt }, g.aTee, 'mm', MANUAL9), step('p', 'min(g_{ic}/2; b) + min[(W_{T} − g_{ic})/2; b]', 'min([g] / 2 ; [b]) + min(([W] − [g]) / 2 ; [b])', { W: t.W, g: t.gc, b: g.bTee }, g.pTee, 'mm', MANUAL9), avail],
      ['Cánh T chịu uốn với lực bẩy lên bu lông vào cột', 'T-flange bending with prying on the bolts to the column'])
    const half = [tn.step, step('V_{1}', ctx.lrfd ? 'F_{u,t}/2' : 'F_{a,t}/2', '[P] / 2', { P: Ft }, Ft / 2, 'kN', '')]
    ctx.check('teeShearYield', 'bolts', named(TFL, P.shearYield({ Agv: t.W * t.tf, Fy: t.Fy })), Ft / 2, half)
    ctx.check('teeShearRupture', 'bolts', named(TFL, P.shearRupture({ Anv: (t.W - 2 * dn) * t.tf, Fu: t.Fu })), Ft / 2, half)

    // ---- column ----
    const leadEnd = g.xe === null ? [] : [step('x_{e}', ['khoảng cách từ đỉnh cột đến cánh dầm − t_{st}/2', 'column end to the beam flange − t_{st}/2'], '[e] − [t] / 2', { e: c.end, t: t.ts }, g.xe, 'mm', 'J10')]
    const pColumn = g.xe === null ? [step('p', 'min(g_{tb}; 2b)', 'min([g] ; 2 · [b])', { g: t.gt, b: g.bColumn }, g.pColumn, 'mm', MANUAL9)]
      : [...leadEnd, step('p', 'min(g_{tb}/2; b) + min(g_{tb}/2; b; x_{e} − g_{tb}/2)', 'min([g] / 2 ; [b]) + min([g] / 2 ; [b] ; [x] − [g] / 2)', { g: t.gt, b: g.bColumn, x: g.xe }, g.pColumn, 'mm', MANUAL9)]
    if (g.xe !== null) ctx.note('Gần đỉnh cột: các kiểm tra J10 dùng khoảng cách từ đỉnh cột đến giữa chiều dày thân T, và bề rộng p của cánh cột bị đỉnh cột giới hạn. Sơ đồ đường chảy dẻo của cánh cột có mép tự do ở đỉnh cột không được lập mô hình.', 'Near the column end the J10 checks use the distance from the column end to mid-thickness of the T-stem, and the tributary length p of the column flange is cut off by the column end. The yield line pattern of a column flange with a free edge at the column end is not modelled.')
    P.checkPrying(ctx, 'columnPrying', 'column', { T: T1, B: Bv, b: g.bColumn, a: g.aColumn, p: g.pColumn, t: c.tf, Fu: c.Fu, d: b.d, dh: b.dh },
      [...leadT, step('b', '(g_{ic} − t_{cw})/2', '([g] − [t]) / 2', { g: t.gc, t: c.tw }, g.bColumn, 'mm', MANUAL9), step('a', 'min[(b_{cf} − g_{ic})/2; (W_{T} − g_{ic})/2]', 'min(([bf] − [g]) / 2 ; ([W] − [g]) / 2)', { bf: c.bf, W: t.W, g: t.gc }, g.aColumn, 'mm', MANUAL9), ...pColumn, avail],
      ['Cánh cột chịu uốn với lực bẩy', 'Column flange bending with prying'])
    const before = ctx.checks.length
    columnSide(ctx, g.xe === null ? i : { ...i, column: { ...c, end: g.xe } }, load, { Ft, Fc, lb: t.ts, width: t.W, arm: beam.d + t.ts, lead: [...lead0, ...leadEnd] })
    const failed = ctx.checks.slice(before).filter(k => k.status === 'FAIL'); const pryFail = ctx.checks.find(k => k.id === 'columnPrying')?.status === 'FAIL'
    if (pryFail) ctx.note('Cánh cột không đạt khi uốn với lực bẩy: kiểm tra này không kể sườn ngang nên chọn thêm sườn ngang không làm thay đổi kết quả. Cách xử lý: tăng chiều dày cánh cột hoặc giảm g_{ic}. AISC 358-16 (13.6 Bước 21) cho phép thay kiểm tra lực bẩy của cánh cột có sườn ngang bằng mô hình đường chảy dẻo Eq. 13.6-55 và 13.6-56; mô hình đó không có trong module, người thiết kế phải tính riêng.', 'The column flange fails in bending with prying: this check does not count continuity plates, so adding them does not change the result. Remedy: a thicker column flange or a smaller g_{ic}. For a column flange with continuity plates AISC 358-16 (13.6 Step 21) replaces the prying check by the yield line model of Eq. 13.6-55 and 13.6-56; that model is not in this module and has to be worked out separately by the designer.')
    if (!c.stiff && failed.some(k => k.id !== 'panelZone')) ctx.note('Cột không đạt dưới lực tập trung của thép T: bố trí sườn ngang (continuity plates) ngang mức thân T theo AISC 360-10 J10.8 (chọn "Cột có sườn ngang" để thiết kế sườn), hoặc tăng chiều dày cánh, bụng cột. Sườn ngang là bắt buộc trong AISC 358-16 13.5.2.', 'The column fails under the concentrated forces of the tees: provide continuity plates at the level of the T-stems to AISC 360-10 J10.8 (tick "Column has continuity plates" to design them), or use a thicker column flange or web. Continuity plates are mandatory in AISC 358-16 13.5.2.')
    if (failed.some(k => k.id === 'panelZone')) ctx.note('Vùng bụng cột (panel zone) không đạt: thêm bản ốp bụng (doubler) theo AISC 360-10 J10.9 hoặc sườn chéo; nhập chiều dày bản ốp để kiểm tra lại.', 'The column panel zone fails: add a web doubler plate to AISC 360-10 J10.9 or diagonal stiffeners; enter the doubler thickness to check again.')

    // ---- shear plate under V ----
    let from = ctx.detail.length
    webTab(ctx, i, Math.abs(load.V))
    renameRules(ctx, from, 'web-', ['Bản bụng', 'Web plate'])
    ctx.rule('edge-ww', ['Bụng dầm: mép ngang đến đầu dầm', 'Beam web: horizontal edge to the beam end'], i.web.a - t.gap, B.minEdge(b.d), 'min', 'Table J3.4M')

    // ---- detailing ----
    from = ctx.detail.length
    B.boltRules(ctx, b, { pitch: t.pitch, gauge: t.gauge, t: Math.min(t.ts, beam.tf), edges: { se: [['Thân T: mép đầu', 'T-stem: end edge'], g.endS], ss: [['Thân T: mép bên', 'T-stem: side edge'], (t.W - t.gauge) / 2], fe: [['Cánh dầm: mép đầu', 'Beam flange: end edge'], g.endF], fs: [['Cánh dầm: mép bên', 'Beam flange: side edge'], (beam.bf - t.gauge) / 2] } })
    renameRules(ctx, from, '', ['Thân T và cánh dầm', 'T-stem and beam flange'])
    ctx.rule('tensionGauge', ['Khoảng cách g_{tb} giữa hai hàng bu lông kéo', 'Gage g_{tb} of the two tension bolt rows'], t.gt, 8 / 3 * b.d, 'min', 'J3.3')
    ctx.rule('columnGauge', ['Khoảng cách ngang g_{ic} của bu lông kéo', 'Gage g_{ic} of the tension bolts'], t.gc, 8 / 3 * b.d, 'min', 'J3.3')
    for (const [key, vi, en, value] of [['tv', 'Cánh T: mép đến hàng bu lông kéo', 'T-flange: edge to the tension bolt row', g.aTee], ['ts', 'Cánh T: mép bên', 'T-flange: side edge', (t.W - t.gc) / 2], ['cf', 'Cánh cột: mép bên', 'Column flange: side edge', (c.bf - t.gc) / 2]]) ctx.rule(`edge-${key}`, [vi, en], value, B.minEdge(b.d), 'min', 'Table J3.4M')

    // ---- seismic use: outside the scope, never a silent pass ----
    if (i.seismic) {
      ctx.review('seismic', 'beam', ['Sử dụng kháng chấn (SMF, IMF)', 'Seismic use (SMF, IMF)'], ['Ngoài phạm vi của module: phải thiết kế theo AISC 358-16 Chương 13 và AISC 341 với mô men khả dĩ M_{pr} = C_{pr}R_{y}F_{y}Z_{x} tại khớp dẻo, lực F_{pr}, các giới hạn tiền kiểm định của 13.3 đến 13.5 (dầm, cột, sườn ngang bắt buộc, bu lông siết trước, bề mặt chống trượt), tỉ số mô men cột trên dầm, panel zone và độ cứng xoay theo Eq. 13.6-28. Các kiểm tra ở đây chỉ dùng nội lực đã nhập.', 'Outside the scope of this module: design to AISC 358-16 Chapter 13 and AISC 341 with the probable moment M_{pr} = C_{pr}R_{y}F_{y}Z_{x} at the plastic hinge, the force F_{pr}, the prequalification limits of 13.3 to 13.5 (beam, column, mandatory continuity plates, pretensioned bolts, slip-critical faying surfaces), the column-beam moment ratio, the panel zone and the rotational stiffness of Eq. 13.6-28. The checks printed here use the entered forces only.'])
      ctx.rule('seismicFlange', ['AISC 358-16: chiều dày cánh dầm không quá 15 mm', 'AISC 358-16: beam flange thickness within 15 mm'], beam.tf, 15, 'max', 'AISC 358-16 13.3.1(4)')
      ctx.rule('seismicGage', ['AISC 358-16: g_{tb}/t_{ft} không quá 7,0', 'AISC 358-16: g_{tb}/t_{ft} within 7.0'], t.gt / t.tf, 7, 'max', 'AISC 358-16 13.5.4(5)', '')
    }
    return { Ft, Fc, ...g }
  },
  figure,
}

/** 3D model: x along the beam from the column face, y across, z up. */
export function model3d(input, vi) {
  const n = (v, d = 0) => (Number.isFinite(v) ? v : d)
  const clean = o => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, typeof v === 'number' || v === null || v === undefined ? n(v) : v]))
  const b = clean(input.beam); const c = clean(input.column); const t = clean(input.tee); const w = clean(input.web); const d = n(input.bolt?.d, 20)
  const rows = Math.max(1, Math.round(t.rows)); const wr = Math.max(1, Math.round(w.rows))
  const s = scene(); const margin = Math.max(220, 0.5 * b.d, t.bf / 2 + 80); const zTop = b.d + margin
  column3d(s, c, 0, b.d + 2 * margin)
  if (c.stiff === true) for (const z of [zTop + t.ts / 2, zTop - b.d - t.ts / 2]) for (const m of [-1, 1]) { const wide = Math.min(c.bs, (c.bf - c.tw) / 2); s.box(-c.d + c.tf, m > 0 ? c.tw / 2 : -c.tw / 2 - wide, z - c.ts / 2, c.d - 2 * c.tf, wide, c.ts, F.PLATE) }
  beam3d(s, b, t.gap, lengthOf(b.d), zTop)
  // shear plate on one side of the web
  const top = zTop - (b.d - w.L) / 2; const first = top - (w.L - (wr - 1) * w.pitch) / 2
  s.box(0, -b.tw / 2 - w.t, top - w.L, w.a + w.leh, w.t, w.L, F.PLATE)
  for (let q = 0; q < wr; q++) bolt3d(s, 'y', first - q * w.pitch, w.a, -b.tw / 2 - w.t, b.tw / 2, d, true)
  for (const y of [-b.tw / 2 - w.t, -b.tw / 2]) weld3d(s, [0, y, top - w.L], [0, y, top])
  // tees: up = 1 on the top flange, −1 under the bottom flange
  for (const up of [1, -1]) {
    const z0 = up > 0 ? zTop : zTop - b.d; const zc = z0 + up * t.ts / 2 // face of the beam flange, and mid-thickness of the stem
    s.box(0, -t.W / 2, zc - t.bf / 2, t.tf, t.W, t.bf, F.PLATE)
    s.box(t.tf, -t.W / 2, up > 0 ? z0 : z0 - t.ts, Math.max(0, t.d - t.tf), t.W, t.ts, F.PLATE)
    for (let q = 0; q < rows; q++) for (const m of [-1, 1]) bolt3d(s, 'z', t.S1 + q * t.pitch, m * t.gauge / 2, up > 0 ? z0 - b.tf : z0 - t.ts, up > 0 ? z0 + t.ts : z0 + b.tf, d, up < 0)
    for (const e of [-1, 1]) for (const m of [-1, 1]) bolt3d(s, 'x', m * t.gc / 2, zc + e * t.gt / 2, -c.tf, t.tf, d)
  }
  const zc = zTop + t.ts / 2
  s.dim([0, -t.W / 2, zTop + t.ts], [t.d, -t.W / 2, zTop + t.ts], [0, 0, t.bf / 2 + 40], `${show(t.d)}`)
  s.dim([t.tf, -t.W / 2, zc - t.bf / 2], [t.tf, -t.W / 2, zc + t.bf / 2], [0, -70, 0], `b_{ft} = ${show(t.bf)}`)
  s.dim([t.d, -t.W / 2, zTop + t.ts], [t.d, t.W / 2, zTop + t.ts], [60, 0, 0], `W_{T} = ${show(t.W)}`)
  s.dim([0, -b.tw / 2 - w.t, top - w.L], [0, -b.tw / 2 - w.t, top], [0, -b.bf / 2 - 90, 0], `L = ${show(w.L)}`)
  beamDim(s, b, t.gap, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Cột' : 'Column'} ${section(c)}`,
    `${vi ? 'Hai thép T' : 'Two tees'} ${show(t.d)} × ${show(t.bf)} × ${show(t.tf)} × ${show(t.ts)}, W_{T} = ${show(t.W)}`,
    `${vi ? 'Mỗi thép T' : 'Each tee'}: ${2 * rows} + 4 M${d} ${input.bolt?.grade ?? ''}`.trim(),
    `${vi ? 'Bản bụng' : 'Shear plate'} ${show(w.a + w.leh)} × ${show(w.L)} × ${show(w.t)}, ${wr} M${d}`,
    ...(c.stiff === true ? [`${vi ? 'Sườn ngang dày' : 'Continuity plates'} ${show(c.ts)}`] : []),
    vi ? 'Kiểm tra độ bền, không kháng chấn' : 'Strength check, non-seismic')
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}
