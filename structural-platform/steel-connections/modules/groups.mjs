/** Stand-alone tools of the common engine: a bolt group and a fillet weld group under in-plane and normal forces. */
import { given, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { leastBolt, pretensionNote, slipCheck, slotDirection } from './shear.mjs'
const { num, any, pick, show, fit } = F

export const boltGroup = {
  id: 'bolt_group', title: ['Nhóm bu lông', 'Bolt group'],
  scope: ['Nhóm bu lông hình chữ nhật chịu lực trong mặt phẳng (V đứng, H ngang), độ lệch tâm e, và lực kéo T, mô men ngoài mặt phẳng M. Kèm kiểm tra bản thép: ép mặt, xé rách, tiết diện thực, phá hoại khối. Lực bẩy chưa tính ở công cụ này.', 'Rectangular bolt group under in-plane forces (vertical V, horizontal H), eccentricity e, tension T and out-of-plane moment M. Includes the plate: bearing, tearout, net section, block shear. Prying is not part of this tool.'],
  basis: ['AISC 360-10 J3, J4. Nhóm lệch tâm: phương pháp tâm quay tức thời (AISC Manual Part 7) hoặc đàn hồi.', 'AISC 360-10 J3 and J4. Eccentric groups: instantaneous centre method (AISC Manual Part 7) or elastic method.'],
  sections: [{ title: ['Bu lông', 'Bolts'], fields: [num('rows', 'Số hàng', 'Rows', 4, { integer: true, min: 1, max: 20 }), num('columns', 'Số cột', 'Columns', 2, { integer: true, min: 1, max: 8 }), num('pitch', 'Bước đứng s', 'Vertical pitch s', 75), num('gauge', 'Khoảng cách ngang g', 'Horizontal gage g', 75), num('planes', 'Số mặt cắt', 'Shear planes', 1, { integer: true, min: 1, max: 2 }), ...F.boltFields(), F.analysisField, any('e', 'Độ lệch tâm e của V', 'Eccentricity e of V', 100)] },
    { title: ['Bản thép', 'Plate'], fields: [num('plate.t', 'Dày t', 'Thickness t', 12), num('plate.lev', 'Mép theo phương V', 'Edge distance along V', 40), num('plate.leh', 'Mép theo phương ngang', 'Edge distance across V', 40), ...F.steelFields('plate')] }],
  loads: [F.LOAD.V, ['H', ['Lực ngang H', 'Horizontal H'], 'kN'], ['T', ['Lực kéo T', 'Tension T'], 'kN'], ['M', ['Mô men ngoài mặt phẳng M', 'Out-of-plane moment M'], 'kN·m']], cases: [{ V: 250 }],
  geometryErrors: i => (i.rows * i.columns < 1 ? ['rows'] : []),
  run(ctx, i, load) {
    const b = B.bolt(i.bolt, i.edition); const { plate, rows, columns, pitch, gauge } = i; const n = rows * columns
    pretensionNote(ctx, i.bolt)
    const pts = B.pattern({ rows, columns, pitch, gauge }); const V = Math.abs(load.V); const H = Math.abs(load.H); const R = Math.hypot(V, H); const Mz = V * i.e
    const lc = Math.min(plate.lev - b.dh / 2, rows > 1 ? pitch - b.dh : Infinity, H || Mz ? plate.leh - b.dl / 2 : Infinity, (H || Mz) && columns > 1 ? gauge - b.dl : Infinity)
    const el = B.elasticGroup(pts, { Px: H, Py: -V, M: -Mz })
    if (R > 0) {
      const one = leastBolt(ctx, b, i.planes, [{ tag: 'p', lc, t: plate.t, Fu: plate.Fu }])
      const g = B.eccentricBolts(ctx, pts, { Px: H, Py: -V, M: -Mz }, one, i.analysis, Mz ? undefined : ['Nhóm bu lông chịu cắt', 'Bolt group in shear'])
      ctx.check('group', 'bolts', g, R, [step('R', '√(V^{2} + H^{2})', '√([V]^{2} + [H]^{2})', { V, H }, R, 'kN')]); slipCheck(ctx, b, 'slip', 'bolts', R, n, i.planes, g.C, H > 0); slotDirection(ctx, b, V, H)
      const dn = B.deducted(b); const depth = 2 * plate.lev + (rows - 1) * pitch; const lv = plate.lev + (rows - 1) * pitch; const wide = plate.leh + (columns - 1) * gauge
      ctx.check('plateYield', 'plate', P.shearYield({ Agv: depth * plate.t, Fy: plate.Fy }), V); ctx.check('plateRupture', 'plate', P.shearRupture({ Anv: (depth - rows * dn) * plate.t, Fu: plate.Fu }), V)
      ctx.check('plateBlock', 'plate', P.blockShear({ Agv: lv * plate.t, Anv: (lv - (rows - 0.5) * dn) * plate.t, Ant: (wide - (columns - 0.5) * B.deductedAcross(b)) * plate.t, Ubs: columns > 1 ? 0.5 : 1, Fy: plate.Fy, Fu: plate.Fu }), V)
      if (Mz) ctx.check('plateFlexure', 'plate', P.plateFlexure({ t: plate.t, d: depth, Fy: plate.Fy }), Math.abs(Mz), [step('M', 'V·e', '[V] · [e]', { V, e: Math.abs(i.e) }, Math.abs(Mz), 'kN·m')])
    }
    const T = Math.max(0, load.T); const M = Math.abs(load.M)
    if (T > 0 || M > 0) {
      const I = pts.reduce((a, p) => a + p[1] ** 2, 0); const top = Math.max(...pts.map(p => p[1])); if (M > 0 && !I) { ctx.review('tension', 'bolts', ['Bu lông chịu kéo do mô men', 'Bolt tension from the moment'], ['Cần ít nhất hai hàng bu lông để chịu mô men ngoài mặt phẳng.', 'At least two rows are needed for an out-of-plane moment.']); return {} }
      const Tb = T / n + (I ? M * top / I : 0); const Vb = el.max / i.planes
      ctx.check('tension', 'bolts', B.boltTensionWithShear(ctx, b, Vb), Tb, [step('T_{b}', 'T/n + M·y_{max}/Σy^{2}', '[T] / [n] + [M] · [y] / [I]', { T, n, M, y: top, I: I || 1 }, Tb, 'kN', ''), given('V_{b}', Vb, 'kN', '', ['lực cắt lớn nhất trên một mặt cắt, phương pháp đàn hồi', 'largest shear on one plane, elastic method'])])
      ctx.note('Trục trung hòa của mô men ngoài mặt phẳng lấy qua trọng tâm nhóm bu lông. Lực bẩy của bản cần kiểm tra riêng.', 'The neutral axis for the out-of-plane moment passes through the centroid of the bolt group. Prying of the plate needs a separate check.')
    }
    B.boltRules(ctx, b, { pitch: rows > 1 ? pitch : null, gauge: columns > 1 ? gauge : null, t: plate.t, edges: { v: [['Mép theo phương V', 'Edge along V'], plate.lev], h: [['Mép theo phương ngang', 'Edge across V'], plate.leh] } })
    return { C: null }
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 340); const w = 2 * i.plate.leh + (i.columns - 1) * i.gauge; const h = 2 * i.plate.lev + (i.rows - 1) * i.pitch; const reach = Math.max(w / 2, Math.abs(i.e)) + w / 2
    const k = fit(reach + w / 2, h, 480, 240); const v = f.view(120 + w * k / 2, 40 + h * k / 2, k)
    v.rect(-w / 2, -h / 2, w, h, F.LIGHT); for (const [x, y] of B.pattern(i)) v.bolt(x, y, i.bolt.d)
    v.line(i.e, -h / 2 - 6 / k, i.e, h / 2, F.WELD, 1.6); v.text(i.e + 14 / k, h / 2, 'V', { fill: F.WELD })
    if (i.e) v.dimH(h / 2 + 12 / k, 0, i.e, `e = ${show(i.e)}`)
    v.dimV(-w / 2 - 14 / k, -h / 2 + i.plate.lev, h / 2 - i.plate.lev, `${i.rows} × s ${show(i.pitch)}`, -1)
    return f
  },
}

const SHAPES = [['LINES', 'Hai đường đứng', 'Two vertical lines'], ['C', 'Chữ C', 'C shape'], ['L', 'Chữ L', 'L shape'], ['BOX', 'Chu vi chữ nhật', 'Rectangle'], ['HORIZ', 'Hai đường ngang', 'Two horizontal lines'], ['LINE', 'Một đường đứng', 'One vertical line']]
export const weldShape = ({ shape, L, b }) => ({ LINES: [[0, 0, 0, L], [b, 0, b, L]], C: [[0, 0, 0, L], [0, 0, b, 0], [0, L, b, L]], L: [[0, 0, 0, L], [0, 0, b, 0]], BOX: [[0, 0, 0, L], [b, 0, b, L], [0, 0, b, 0], [0, L, b, L]], HORIZ: [[0, 0, b, 0], [0, L, b, L]], LINE: [[0, 0, 0, L]] })[shape]
export const weldGroup = {
  id: 'weld_group', title: ['Nhóm đường hàn góc', 'Fillet weld group'],
  scope: ['Nhóm hàn góc chịu lực trong mặt phẳng lệch tâm (V, H, e) và lực ngoài mặt phẳng (T, M). Có lực ngoài mặt phẳng thì tính đàn hồi. Thép cơ bản kiểm tra theo J4.2.', 'Fillet weld group under eccentric in-plane forces (V, H, e) and out-of-plane actions (T, M). The elastic method is used when out-of-plane actions exist. Base metal is checked to J4.2.'],
  basis: ['AISC 360-10 J2.4: phương pháp tâm quay tức thời, hoặc đàn hồi (AISC Manual Part 8).', 'AISC 360-10 J2.4: instantaneous centre method, or elastic method (AISC Manual Part 8).'],
  sections: [{ title: ['Đường hàn', 'Weld'], fields: [pick('shape', 'Hình dạng', 'Shape', 'C', SHAPES), num('L', 'Chiều cao L', 'Height L', 250), num('b', 'Bề rộng b', 'Width b', 100, { show: f => f.shape !== 'LINE' }), num('weld.w', 'Chân hàn w', 'Leg w', 8), F.fexx(), F.analysisField, any('e', 'Độ lệch tâm e của V, từ trọng tâm nhóm hàn', 'Eccentricity e of V from the weld centroid', 150)] },
    { title: ['Thép cơ bản', 'Base metal'], fields: [num('plate.t', 'Dày bản mỏng hơn', 'Thinner part', 10), num('plate.sides', 'Số đường hàn trên cùng chiều dày (1 hoặc 2)', 'Welds sharing the thickness (1 or 2)', 1, { integer: true, min: 1, max: 2 }), num('plate.Fu', 'F_{u} (MPa)', 'F_{u} (MPa)', 450)] }],
  loads: [F.LOAD.V, ['H', ['Lực ngang H', 'Horizontal H'], 'kN'], ['T', ['Lực kéo vuông góc T', 'Normal tension T'], 'kN'], ['M', ['Mô men ngoài mặt phẳng M', 'Out-of-plane moment M'], 'kN·m']], cases: [{ V: 150 }],
  run(ctx, i, load) {
    const seg = weldShape(i); const V = Math.abs(load.V); const H = Math.abs(load.H); const Mz = V * i.e; const out = load.T !== 0 || load.M !== 0
    const R = Math.hypot(V, H); let r
    if (!out && i.analysis === 'ICR') {
      const w = W.eccentricWeld(seg, { Px: H, Py: -V, M: -Mz }, i.weld, 'ICR'); ctx.check('weld', 'welds', w, R, [step('R', '√(V^{2} + H^{2})', '√([V]^{2} + [H]^{2})', { V, H }, R, 'kN')]); const unit = 0.6 * i.weld.Fexx * Math.SQRT1_2 * i.weld.w; r = unit * R / w.Rn
    } else { const q = W.elasticWeld(seg, { Px: H, Py: -V, T: -Mz, Pz: Math.abs(load.T), Mx: Math.abs(load.M) }); ctx.check('weld', 'welds', W.filletUnit(i.weld, ['Nhóm đường hàn, phương pháp đàn hồi', 'Weld group, elastic method']), q.f, W.elasticSteps(q)); r = q.f }
    ctx.check('base', 'plate', W.weldBase({ t: i.plate.t, Fu: i.plate.Fu, L: 1 }), r * i.plate.sides, [step('r', 'n·f_{r}', '[n] · [f]', { n: i.plate.sides, f: r }, r * i.plate.sides, 'N/mm')])
    W.filletRules(ctx, 'weld', ['Đường hàn', 'Weld'], { w: i.weld.w, thinner: i.plate.t, length: Math.min(...seg.map(s => Math.hypot(s[2] - s[0], s[3] - s[1]))) })
    return {}
  },
  figure(i) {
    const f = F.canvas(760, 340); const seg = weldShape(i); const g = W.lineGroup(seg); const b = i.shape === 'LINE' ? 0 : i.b; const k = fit(b + Math.abs(i.e) + 60, i.L, 440, 240); const v = f.view(160 - Math.min(0, i.e) * k, 40, k)
    v.rect(-15 / k, -15 / k, b + 30 / k, i.L + 30 / k, F.LIGHT); for (const [x1, y1, x2, y2] of seg) v.line(x1, i.L - y1, x2, i.L - y2, F.WELD, 4)
    const cy = i.L - g.y; v.line(g.x - 6 / k, cy, g.x + 6 / k, cy, F.INK); v.line(g.x, cy - 6 / k, g.x, cy + 6 / k, F.INK); v.line(g.x + i.e, 0, g.x + i.e, i.L, F.INK, 1.4); v.text(g.x + i.e + 12 / k, i.L, 'V'); if (i.e) v.dimH(i.L + 24 / k, g.x, g.x + i.e, `e = ${show(i.e)}`); v.dimV(-24 / k, 0, i.L, `L = ${show(i.L)}`, -1)
    return f
  },
}
