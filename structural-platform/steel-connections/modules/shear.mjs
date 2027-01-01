/** Simple shear connections: single plate, double and single angles, shear end plate, seats. */
import { E, given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
const { num, zero, pick, show, fit } = F

const T = {
  web: ['Bụng dầm', 'Beam web'], plate: ['Bản thép', 'Plate'], angle: ['Thép góc', 'Angles'], support: ['Cấu kiện đỡ', 'Supporting member'],
}
export const join = (a, b) => [`${a[0]}: ${b[0].toLowerCase()}`, `${a[1]}: ${b[1].toLowerCase()}`]
const named = (part, state) => ({ ...state, label: join(part, state.label) })

export const copeFields = [
  zero('beam.dct', 'Khoét cánh trên: chiều sâu (0: không khoét)', 'Top cope depth (0: none)'), zero('beam.dcb', 'Khoét cánh dưới: chiều sâu', 'Bottom cope depth', 0, { show: f => f.beam.dct > 0 }), zero('beam.c', 'Khoét: chiều dài', 'Cope length', 0, { show: f => f.beam.dct > 0 })]
const beamWeb = v => [...F.beamFields(v), zero('beam.top', 'Từ mặt trên dầm đến bu lông đầu', 'Beam top to first bolt', 100), num('beam.leh', 'Khoảng cách mép ngang ở bụng dầm', 'Horizontal edge distance in the beam web', 40)]
const rowsFields = v => [num('rows', 'Số hàng bu lông', 'Bolt rows', v.rows ?? 4, { integer: true, min: 2, max: 12 }), num('pitch', 'Bước đứng s', 'Vertical pitch s', v.pitch ?? 75)]
const supportFields = [num('support.t', 'Chiều dày bản đỡ (cánh hoặc bụng)', 'Thickness of the supporting flange or web', 15), num('support.Fy', 'F_{y} (MPa)', 'F_{y} (MPa)', 345), num('support.Fu', 'F_{u} (MPa)', 'F_{u} (MPa)', 450)]
const beamErrors = i => {
  const out = []
  if (i.beam.dct + i.beam.dcb >= i.beam.d / 2 + 1e-9) out.push('beam.dct')
  if (i.beam.dct > 0 && i.beam.top <= i.beam.dct) out.push('beam.top')
  if (i.beam.dct > 0 && !(i.beam.c > 0)) out.push('beam.c')
  if (i.beam.top + (i.rows - 1) * i.pitch >= i.beam.d - i.beam.dcb) out.push('rows')
  return out
}

/** Beam web at a bolted end: net shear, block shear when coped, coped flexure. `reach` = face of support to beam end. */
export function boltedBeamEnd(ctx, i, b, V, { reach, columns = 1, gauge = 0 }) {
  const { beam, rows, pitch } = i
  const ho = beam.d - beam.dct - beam.dcb
  const dn = B.deducted(b)
  ctx.check('webShear', 'beam', named(T.web, P.webShear({ d: ho, tw: beam.tw, h: ho - 2 * (beam.dct ? 0 : beam.tf), Fy: beam.Fy }, P.shearYield({ Agv: 1, Fy: 1 }).label)), V)
  ctx.check('webNet', 'beam', named(T.web, P.shearRupture({ Anv: (ho - rows * dn) * beam.tw, Fu: beam.Fu })), V)
  if (beam.dct > 0) {
    const lv = beam.top - beam.dct + (rows - 1) * pitch
    const wide = beam.leh - 6 + (columns - 1) * gauge
    ctx.check('webBlock', 'beam', named(T.web, P.blockShear({ Agv: lv * beam.tw, Anv: (lv - (rows - 0.5) * dn) * beam.tw, Ant: (wide - (columns - 0.5) * B.deductedAcross(b)) * beam.tw, Ubs: columns > 1 ? 0.5 : 1, Fy: beam.Fy, Fu: beam.Fu })), V)
    ctx.note('Khoảng cách mép ngang ở bụng dầm được trừ 6 mm khi tính phá hoại khối, xét dung sai chiều dài dầm.', 'The horizontal edge distance in the beam web is reduced by 6 mm in block shear to allow for beam length tolerance.')
    const M = V * (reach + beam.c)
    ctx.check('cope', 'beam', P.copedBeam({ ...beam }), M, [step(ctx.lrfd ? 'M_{u}' : 'M_{a}', 'V(a_{0} + c)', '[V] · ([a] + [c])', { V, a: reach, c: beam.c }, M, 'kN·m', 'AISC Manual Part 9')])
    ctx.rule('copeLength', ['Chiều dài khoét không quá 2d', 'Cope length within 2d'], beam.c, 2 * beam.d, 'max', 'AISC Manual Part 9')
    ctx.rule('copeDepth', ['Chiều sâu khoét không quá d/2 (0,2d nếu khoét hai cánh)', 'Cope depth within d/2 (0.2d when both flanges are coped)'], Math.max(beam.dct, beam.dcb), beam.dcb ? 0.2 * beam.d : beam.d / 2, 'max', 'AISC Manual Part 9')
  }
}
/** One bolt: the least of shear and bearing in all plies, for eccentric groups. */
export function leastBolt(ctx, b, planes, plies) {
  const all = [{ ...B.boltShear(b, planes), name: ['cắt', 'shear'] }]
  for (const p of plies) { const one = B.boltBearing(ctx, b, { lc: Math.max(0, p.lc), t: p.t, Fu: p.Fu }, `r_{n,${p.tag}}`); all.push({ ...one, Rn: one.Rn / (p.share ?? 1) }) }
  const least = all.reduce((a, c) => (c.Rn < a.Rn ? c : a))
  return { ...limit(['Bu lông', 'Bolt'], least.Rn, 0.75, 'kN', 'J3.6, J3.10', [...all.flatMap(a => a.steps), given('r_{n}', least.Rn, 'kN', 'J3.6', ['giá trị nhỏ nhất của một bu lông', 'least value of one bolt'])]) }
}
export function slipCheck(ctx, b, id, group, R, n, planes = 1, C = n, along = false) {
  if (b.type !== 'SLIP') return
  const s = B.boltSlip(ctx, b, planes, 0, along)
  if (!s) { ctx.review(id, group, ['Trượt', 'Slip'], ['Cấp bu lông này không có lực siết trước theo Table J3.1M.', 'This bolt grade has no pretension in Table J3.1M.']); return }
  ctx.check(id, group, limit(['Trượt của nhóm bu lông', 'Slip of the bolt group'], s.Rn * C, s.phi, 'kN', 'J3.8', [...s.steps, step('R_{n}', 'C·r_{n}', '[C] · [r]', { C, r: s.Rn }, s.Rn * C, 'kN', 'J3.8')]), R)
}
/**
 * The slots lie across V, so a force H has a part along them. J3.8 then gives φ = 0.85 for slip (the caller passes `along`), and J3.2
 * wants the slot normal to the load in bearing: 80° to 100° is taken as normal.
 */
export function slotDirection(ctx, b, V, H) {
  if (b.hole !== 'SSL' || !(Math.abs(H) > 0) || b.type === 'SLIP') return
  ctx.rule('slotAngle', ['Góc giữa lỗ ô van và lực (độ), liên kết ép mặt: lỗ vuông góc với lực', 'Angle between slot and force (degrees), bearing joint: slot normal to the force'], Math.atan2(Math.abs(V), Math.abs(H)) * 180 / Math.PI, 80, 'min', 'J3.2', '°')
}
export const pretensionNote = (ctx, b) => { if (B.isIso(b.grade) && !['8.8', '10.9'].includes(b.grade)) ctx.note(`Bu lông cấp ${b.grade}: cường độ lấy theo dòng vật liệu tổng quát của Table J3.2 (0,75F_{ub}; 0,450F_{ub}; 0,563F_{ub}). AISC 360 không liệt kê cấp này; cần được bên thẩm tra chấp nhận.`, `Class ${b.grade} bolts: stresses follow the general material rows of Table J3.2 (0.75F_{ub}; 0.450F_{ub}; 0.563F_{ub}). AISC 360 does not list this class; the reviewer has to accept it.`)
  if (['8.8', '10.9'].includes(b.grade)) ctx.note('Bu lông 8.8 và 10.9: cường độ lấy theo dòng vật liệu tổng quát của Table J3.2 (0,75F_{ub}; 0,450F_{ub}; 0,563F_{ub}). Cần được bên thẩm tra chấp nhận.', '8.8 and 10.9 bolts: stresses follow the general material rows of Table J3.2 (0.75F_{ub}; 0.450F_{ub}; 0.563F_{ub}). The reviewer has to accept this.') }

function shearFigure(i, { depth, kind, vi }) {
  const f = F.canvas(760, 370)
  const { beam, rows, pitch } = i
  const k = fit(beam.d + 60, beam.d + 60, 330, 300)
  const v = f.view(90, 36, k)
  const reach = kind === 'plate' ? i.plate.a - i.beam.leh : 12
  const y0 = beam.top - (depth - (rows - 1) * pitch) / 2
  v.rect(-24, -20, 24, beam.d + 40, F.LIGHT)
  const len = 300 / k
  const x0 = Math.max(reach, 6)
  v.rect(x0, 0, len, beam.d, F.LIGHT); v.rect(x0, 0, len, beam.tf); v.rect(x0, beam.d - beam.tf, len, beam.tf)
  if (beam.dct > 0) { v.rect(x0, -2, beam.c, beam.dct + 2, '#ffffff', { stroke: 'none' }); v.line(x0, beam.dct, x0 + beam.c, beam.dct, F.INK); v.line(x0 + beam.c, beam.dct, x0 + beam.c, 0, F.INK) }
  if (beam.dcb > 0) { v.rect(x0, beam.d - beam.dcb, beam.c, beam.dcb + 2, '#ffffff', { stroke: 'none' }); v.line(x0, beam.d - beam.dcb, x0 + beam.c, beam.d - beam.dcb, F.INK); v.line(x0 + beam.c, beam.d - beam.dcb, x0 + beam.c, beam.d, F.INK) }
  return { f, v, y0, x0, len, k, vi }
}
const cols = (i, x) => Array.from({ length: i.columns ?? 1 }, (_, c) => x + c * (i.gauge ?? 0))

export const shearTab = {
  id: 'shear_tab', title: ['Bản bụng đơn (shear tab)', 'Single plate (shear tab)'],
  scope: ['Bản đơn hàn vào cấu kiện đỡ và bắt bu lông vào bụng dầm, chịu lực cắt V và lực dọc N của dầm. Một cột bu lông theo cấu hình thông thường, hoặc cấu hình kéo dài. Không gồm: kháng chấn, mỏi, cường độ tổng thể của dầm và cột.', 'Single plate welded to the support and bolted to the beam web, under beam shear V and axial force N. One bolt column in the conventional configuration, or the extended configuration. Not covered: seismic design, fatigue, overall strength of the beam and column.'],
  basis: ['Quy trình AISC Manual ấn bản 14, Part 10 (cấu hình thông thường và kéo dài) và AISC 360-10 chương J.', 'Procedure of the AISC Manual, 14th edition, Part 10 (conventional and extended configurations) and AISC 360-10 Chapter J.'],
  sections: [
    { title: ['Dầm', 'Beam'], fields: [...beamWeb({}), ...copeFields] },
    { title: ['Bản thép', 'Plate'], fields: [num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', 10), num('plate.L', 'Chiều cao L', 'Depth L', 300), num('plate.a', 'a: mặt gối đến cột bu lông đầu', 'a: support face to first bolt column', 75), num('plate.leh', 'Khoảng cách mép ngang', 'Horizontal edge distance', 40), ...F.steelFields('plate')] },
    { title: ['Bu lông', 'Bolts'], fields: [...rowsFields({}), num('columns', 'Số cột bu lông', 'Bolt columns', 1, { integer: true, min: 1, max: 3 }), num('gauge', 'Khoảng cách cột', 'Column gage', 75, { show: f => f.columns > 1 }), ...F.boltFields(), F.analysisField] },
    { title: ['Đường hàn và cấu kiện đỡ', 'Weld and support'], fields: [F.weldField('weld.w', 'Chân hàn, hai phía', 'Fillet leg, both sides', 8), F.fexx(), ...supportFields] },
  ],
  loads: [F.LOAD.V, F.LOAD.N], cases: [{ V: 200 }],
  geometryErrors: i => [...beamErrors(i), ...((i.plate.L - (i.rows - 1) * i.pitch) / 2 <= i.bolt.d / 2 ? ['plate.L'] : [])],
  run(ctx, i, load) {
    const V = Math.abs(load.V); const N = Math.abs(load.N)
    const { plate, beam, rows, pitch, columns } = i
    const gauge = columns > 1 ? i.gauge : 0
    const b = B.bolt(i.bolt, i.edition)
    const lev = (plate.L - (rows - 1) * pitch) / 2
    const dn = B.deducted(b)
    const conventional = columns === 1 && plate.a <= 89 && rows <= 12 && plate.leh >= 2 * b.d - 1e-9 && beam.leh >= 2 * b.d - 1e-9
    const slots = b.hole === 'SSL'
    const e = conventional ? (rows <= 5 || slots ? plate.a / 2 : plate.a) : plate.a + (columns - 1) * gauge / 2
    const R = Math.hypot(V, N)
    ctx.note(...(conventional ? ['Cấu hình thông thường của AISC Manual: một cột bu lông, a ≤ 89 mm, mép ngang ≥ 2d_{b}.', 'Conventional configuration of the AISC Manual: one bolt column, a ≤ 89 mm, horizontal edges ≥ 2d_{b}.'] : ['Cấu hình kéo dài của AISC Manual (nhiều cột bu lông, a > 89 mm hoặc mép ngang < 2d_{b}): độ lệch tâm lấy đến trọng tâm nhóm bu lông.', 'Extended configuration of the AISC Manual (several bolt columns, a > 89 mm or horizontal edges < 2d_{b}): the eccentricity runs to the centroid of the bolt group.']))
    pretensionNote(ctx, i.bolt)
    const pts = B.pattern({ rows, columns, pitch, gauge })
    const lateral = N > 0 || columns > 1 || e > 0
    const plies = [
      { tag: 'p', lc: Math.min(lev - b.dh / 2, pitch - b.dh, lateral ? plate.leh - b.dl / 2 : Infinity), t: plate.t, Fu: plate.Fu },
      { tag: 'w', lc: Math.min(pitch - b.dh, beam.dct > 0 ? beam.top - beam.dct - b.dh / 2 : Infinity, lateral ? beam.leh - b.dl / 2 : Infinity), t: beam.tw, Fu: beam.Fu }]
    const one = leastBolt(ctx, b, 1, plies)
    const group = B.eccentricBolts(ctx, pts, { Px: N, Py: -V, M: V * e }, one, i.analysis)
    const eStep = given('e', e, 'mm', 'AISC Manual Part 10', conventional ? (e < plate.a ? 'a/2' : 'a') : columns > 1 ? 'a + (n_{c} − 1)g/2' : 'a')
    ctx.check('bolts', 'bolts', group, R, [eStep, ...(N ? [step('R', '√(V^{2} + N^{2})', '√([V]^{2} + [N]^{2})', { V, N }, R, 'kN')] : [])], ['Nhóm bu lông lệch tâm: cắt, ép mặt, xé rách', 'Eccentric bolt group: shear, bearing, tearout'])
    slipCheck(ctx, b, 'slip', 'bolts', R, rows * columns, 1, group.C, N > 0); slotDirection(ctx, b, V, N)

    const Ag = plate.L * plate.t; const An = (plate.L - rows * dn) * plate.t
    const yieldV = P.shearYield({ Agv: Ag, Fy: plate.Fy })
    ctx.check('plateYield', 'plate', named(T.plate, yieldV), V)
    ctx.check('plateRupture', 'plate', named(T.plate, P.shearRupture({ Anv: An, Fu: plate.Fu })), V)
    const lv = plate.L - lev; const wide = plate.leh + (columns - 1) * gauge
    ctx.check('plateBlock', 'plate', named(T.plate, P.blockShear({ Agv: lv * plate.t, Anv: (lv - (rows - 0.5) * dn) * plate.t, Ant: (wide - (columns - 0.5) * B.deductedAcross(b)) * plate.t, Ubs: columns > 1 ? 0.5 : 1, Fy: plate.Fy, Fu: plate.Fu })), V)
    if (load.N > 0) {
      ctx.check('plateTension', 'plate', named(T.plate, P.tensionYield({ Ag, Fy: plate.Fy })), N)
      ctx.check('plateNet', 'plate', named(T.plate, P.tensionRupture({ An, Fu: plate.Fu })), N)
      for (const [id, part, t, edge, Fy, Fu] of [['plateBlockN', T.plate, plate.t, plate.leh, plate.Fy, plate.Fu], ['webBlockN', T.web, beam.tw, beam.leh - 6, beam.Fy, beam.Fu]]) {
        const l = edge + (columns - 1) * gauge
        ctx.check(id, id === 'webBlockN' ? 'beam' : 'plate', named(part, P.blockShear({ Agv: 2 * l * t, Anv: 2 * (l - (columns - 0.5) * B.deductedAcross(b)) * t, Ant: ((rows - 1) * pitch - (rows - 1) * dn) * t, Fy, Fu }, ['Phá hoại khối do lực kéo dọc trục', 'Block shear under axial tension'])), N)
      }
    } else if (load.N < 0) ctx.check('plateCompression', 'plate', named(T.plate, P.compression({ t: plate.t, width: plate.L, L: plate.a, K: 1.2, Fy: plate.Fy })), N)
    if (!conventional || N) {
      const M = V * plate.a
      const lead = [step(ctx.lrfd ? 'M_{u}' : 'M_{a}', 'V·a', '[V] · [a]', { V, a: plate.a }, M, 'kN·m', 'AISC Manual Part 10')]
      const flex = P.plateFlexure({ t: plate.t, d: plate.L, Fy: plate.Fy, Lb: plate.a })
      ctx.check('plateFlexure', 'plate', named(T.plate, flex), M, lead)
      const Vc = ctx.available(yieldV.Rn, 1); const Mc = ctx.available(flex.Rn, 0.9)
      if (N) {
        const Nc = load.N > 0 ? ctx.available(plate.Fy * Ag, 0.9) : ctx.available(P.compression({ t: plate.t, width: plate.L, L: plate.a, K: 1.2, Fy: plate.Fy }).Rn, 0.9)
        const q = (N / Nc + M / Mc) ** 2 + (V / Vc) ** 2
        ctx.interaction('plateInteraction', 'plate', ['Bản thép: kéo (nén), uốn và cắt đồng thời', 'Plate: axial, bending and shear together'], q, [step(['Tỉ số', 'Ratio'], '(N_{r}/N_{c} + M_{r}/M_{c})^{2} + (V_{r}/V_{c})^{2}', '([N] / [Nc] + [M] / [Mc])^{2} + ([V] / [Vc])^{2}', { N, Nc, M, Mc, V, Vc }, q, '', 'AISC Manual Part 10')], 'AISC Manual Part 10')
      } else P.shearBending(ctx, 'plateInteraction', 'plate', { V, Vc, M, Mc })
      ctx.check('plateFlexRupture', 'plate', P.flexuralRupture({ t: plate.t, d: plate.L, n: rows, s: pitch, dh: dn, Fu: plate.Fu }), M, lead)
      const Rn = 1500 * Math.PI * 6.894757 * plate.L * plate.t ** 3 / plate.a ** 2
      ctx.check('plateStability', 'plate', limit(['Ổn định ngang của bản khi không có sườn', 'Lateral stability of the plate without stiffeners'], Rn, 0.9, 'kN', 'AISC Manual Part 10', [step('R_{n}', '1500πLt_{p}^{3}/a^{2} (ksi)', '1500 · π · 6.894757 · [L] · [t]^{3} / [a]^{2}', { L: plate.L, t: plate.t, a: plate.a }, Rn, 'kN', 'AISC Manual Part 10')]), V)
    }
    // Ductility: the plate or web yields before the bolts or weld fracture.
    if (conventional && (rows > 5 || !slots)) {
      const tmax = rows > 5 && !slots ? b.d / 2 - 1.6 : b.d / 2 + 1.6
      ctx.rule('ductile', ['Bản hoặc bụng dầm đủ mỏng để xoay được', 'Plate or beam web thin enough to rotate'], Math.min(plate.t, beam.tw), tmax, 'max', 'AISC Manual Part 10')
    } else if (!conventional) {
      const Cm = B.boltCoefficient(pts, { Px: 0, Py: 0 }).Cm
      const Mmax = b.Fnv / 0.9 * b.Ab * Cm
      const tmax = 6 * Mmax / (plate.Fy * plate.L ** 2)
      const exempt = columns === 1 && Math.min(plate.t, beam.tw) <= b.d / 2 + 1.6 && plate.leh >= 2 * b.d && beam.leh >= 2 * b.d
      if (!exempt) ctx.rule('ductile', ["Dày bản t_{p} ≤ 6M_{max}/(F_{y}L^{2}), M_{max} = F_{nv}A_{b}C'/0,90", "Plate t_{p} ≤ 6M_{max}/(F_{y}L^{2}), M_{max} = F_{nv}A_{b}C'/0.90"], plate.t, tmax, 'max', 'AISC Manual Part 10')
    }
    ctx.rule('weldDuctile', ['Chân hàn không nhỏ hơn 5t_{p}/8', 'Fillet leg at least 5t_{p}/8'], i.weld.w, 0.625 * plate.t, 'min', 'AISC Manual Part 10')
    ctx.rule('plateDepth', ['Chiều cao bản không nhỏ hơn nửa chiều cao phần bụng phẳng', 'Plate depth at least half of the clear web depth'], plate.L, (beam.d - 2 * beam.tf) / 2, 'min', 'AISC Manual Part 10')
    B.boltRules(ctx, b, { pitch, gauge, t: Math.min(plate.t, beam.tw), edges: { pv: [['Mép đứng của bản', 'Vertical edge, plate'], lev], ph: [['Mép ngang của bản', 'Horizontal edge, plate'], plate.leh], wh: [['Mép ngang của bụng dầm', 'Horizontal edge, beam web'], beam.leh] } })
    W.filletRules(ctx, 'weld', ['Hàn bản vào gối', 'Plate to support'], { w: i.weld.w, thinner: Math.min(plate.t, i.support.full ?? i.support.t) })

    const theta = Math.atan2(N, V) * 180 / Math.PI
    ctx.check('weld', 'welds', W.fillet({ w: i.weld.w, L: plate.L, Fexx: i.weld.Fexx, theta, lines: 2 }, ['Đường hàn bản vào cấu kiện đỡ', 'Plate to support weld']), R, [step('R', '√(V^{2} + N^{2})', '√([V]^{2} + [N]^{2})', { V, N }, R, 'kN')])
    ctx.check('supportBase', 'support', named(T.support, W.weldBase({ t: i.support.t, Fu: i.support.Fu, L: 2 * plate.L })), R)
    if (N) ctx.review('supportLocal', 'support', ['Bản đỡ chịu uốn cục bộ do lực dọc trục', 'Local bending of the supporting element under axial force'], ['Lực dọc truyền vuông góc vào cánh hoặc bụng cấu kiện đỡ phải kiểm tra riêng (đường chảy dẻo hoặc J10).', 'The axial force acts normal to the supporting flange or web; check it separately (yield line or J10).'])
    boltedBeamEnd(ctx, i, b, V, { reach: Math.max(0, plate.a - beam.leh), columns, gauge })
    return { lev, e, conventional }
  },
  figure(i, r, vi) {
    const s = shearFigure(i, { depth: i.plate.L, kind: 'plate', vi })
    const { v, y0, f } = s; const p = i.plate
    const right = p.a + ((i.columns ?? 1) - 1) * (i.gauge || 0) + p.leh
    v.rect(0, y0, right, p.L, F.PLATE)
    for (const x of cols(i, p.a)) for (let q = 0; q < i.rows; q++) v.bolt(x, i.beam.top + q * i.pitch, i.bolt.d)
    v.line(0, y0, 0, y0 + p.L, F.WELD, 3)
    v.dimH(i.beam.d + 22, 0, p.a, `a = ${show(p.a)}`)
    v.dimV(s.x0 + s.len + 8, y0, y0 + p.L, `L = ${show(p.L)}`)
    f.text(560, 80, `${i.rows * i.columns} × M${i.bolt.d}, ${i.bolt.grade}`, { 'text-anchor': 'start' }); f.text(560, 100, `${vi ? 'Bản' : 'Plate'} ${show(right)} × ${show(p.L)} × ${show(p.t)}`, { 'text-anchor': 'start' })
    f.text(560, 120, `s = ${show(i.pitch)}${i.columns > 1 ? `, g = ${show(i.gauge)}` : ''}`, { 'text-anchor': 'start' }); f.text(560, 140, `${vi ? 'Hàn góc 2 phía' : 'Fillets both sides'} ${show(i.weld.w)}`, { 'text-anchor': 'start' })
    return f
  },
}

/** Angle sections per angle: checks of the leg in shear, for legs with one bolt column or a weld. */
function angleShear(ctx, id, V, { L, t, Fy, Fu, rows, pitch, lev, leh, dn, da, bolted }) {
  ctx.check(`${id}Yield`, 'plate', named(T.angle, P.shearYield({ Agv: L * t, Fy })), V)
  if (bolted) {
    ctx.check(`${id}Rupture`, 'plate', named(T.angle, P.shearRupture({ Anv: (L - rows * dn) * t, Fu })), V)
    ctx.check(`${id}Block`, 'plate', named(T.angle, P.blockShear({ Agv: (L - lev) * t, Anv: (L - lev - (rows - 0.5) * dn) * t, Ant: (leh - 0.5 * da) * t, Fy, Fu })), V)
  }
}
const angleFields = (more = []) => [num('angle.L', 'Chiều dài thép góc L', 'Angle length L', 300), num('angle.t', 'Dày t', 'Thickness t', 10), num('angle.b1', 'Cánh vào bụng dầm', 'Leg on the beam web', 90), num('angle.b2', 'Cánh vào gối', 'Leg on the support', 90), num('angle.g1', 'Gờ g_{1}: lưng góc đến bu lông, cánh dầm', 'Gage g_{1}: heel to bolts, beam leg', 50), num('angle.g2', 'Gờ g_{2}: lưng góc đến bu lông, cánh gối', 'Gage g_{2}: heel to bolts, support leg', 55), num('angle.gap', 'Khe hở đầu dầm', 'Beam setback', 12), ...F.steelFields('angle', { Fy: 245, Fu: 400 }), ...more]
const attach = (key, vi, en, v = 'BOLT') => pick(key, vi, en, v, [['BOLT', 'Bu lông', 'Bolted'], ['WELD', 'Hàn', 'Welded']])
const angleSections = (single) => [
  { title: ['Dầm', 'Beam'], fields: [...beamWeb({}), ...copeFields] },
  { title: single ? ['Thép góc', 'Angle'] : ['Hai thép góc', 'Double angles'], fields: angleFields() },
  { title: ['Liên kết', 'Attachment'], fields: [attach('atBeam', 'Vào bụng dầm', 'To the beam web'), attach('atSupport', 'Vào cấu kiện đỡ', 'To the support'), ...rowsFields({}), ...F.boltFields(), F.analysisField, F.weldField('weld.w', 'Chân hàn', 'Fillet leg', 6, { show: f => f.atBeam === 'WELD' || f.atSupport === 'WELD' }), { ...F.fexx(), show: f => f.atBeam === 'WELD' || f.atSupport === 'WELD' }] },
  { title: ['Cấu kiện đỡ', 'Support'], fields: supportFields },
]
const angleErrors = i => [...beamErrors(i), ...((i.angle.L - (i.rows - 1) * i.pitch) / 2 <= i.bolt.d / 2 ? ['angle.L'] : []), ...(i.atBeam === 'WELD' && i.angle.b1 <= i.angle.gap ? ['angle.b1'] : []), ...(i.angle.g1 >= i.angle.b1 ? ['angle.g1'] : []), ...(i.angle.g2 >= i.angle.b2 ? ['angle.g2'] : [])]
function angleRun(ctx, i, load, count) {
  const V = Math.abs(load.V)
  const { beam, angle, rows, pitch } = i
  const b = B.bolt(i.bolt, i.edition); const dn = B.deducted(b)
  const lev = (angle.L - (rows - 1) * pitch) / 2
  const each = V / count
  const anyBolt = i.atBeam === 'BOLT' || i.atSupport === 'BOLT'
  if (anyBolt) pretensionNote(ctx, i.bolt)
  const webEnd = beam.dct > 0 ? beam.top - beam.dct : Infinity
  // --- beam side ---
  if (i.atBeam === 'BOLT') {
    const e = count === 2 ? 0 : angle.g1
    if (count === 2) ctx.note('Cánh thép góc vào bụng dầm: bỏ qua độ lệch tâm của một cột bu lông (g_{1} ≤ 75 mm), theo AISC Manual Part 10.', 'Beam leg of the double angles: the eccentricity of a single bolt column (g_{1} ≤ 75 mm) is neglected, after the AISC Manual Part 10.')
    if (count === 2) {
      const g = B.boltLine(ctx, b, { rows, pitch, planes: 2, plies: [{ t: angle.t, Fu: angle.Fu, edge: lev, share: 0.5 }, { t: beam.tw, Fu: beam.Fu, edge: Number.isFinite(webEnd) ? webEnd : Infinity }] })
      ctx.check('beamBolts', 'bolts', g, V, [], ['Bu lông vào bụng dầm (hai mặt cắt)', 'Bolts to the beam web (double shear)'])
      slipCheck(ctx, b, 'beamSlip', 'bolts', V, rows, 2)
      ctx.rule('gage1', ['g_{1} trong giới hạn bỏ qua lệch tâm', 'g_{1} within the limit for neglecting eccentricity'], angle.g1, 76.5, 'max', 'AISC Manual Part 10')
    } else {
      const one = leastBolt(ctx, b, 1, [{ tag: 'a', lc: Math.min(lev - b.dh / 2, angle.b1 - angle.g1 - b.dl / 2, pitch - b.dh), t: angle.t, Fu: angle.Fu }, { tag: 'w', lc: Math.min(webEnd - b.dh / 2, beam.leh - b.dl / 2, pitch - b.dh), t: beam.tw, Fu: beam.Fu }])
      const g = B.eccentricBolts(ctx, B.pattern({ rows, pitch }), { Py: -V, M: V * e }, one, i.analysis)
      ctx.check('beamBolts', 'bolts', g, V, [], ['Bu lông vào bụng dầm, lệch tâm g_{1}', 'Bolts to the beam web, eccentricity g_{1}'])
      slipCheck(ctx, b, 'beamSlip', 'bolts', V, rows, 1, g.C)
    }
    angleShear(ctx, 'beamLeg', each, { ...angle, rows, pitch, lev, leh: angle.b1 - angle.g1, dn, da: B.deductedAcross(b), bolted: true })
    boltedBeamEnd(ctx, i, b, V, { reach: angle.gap })
  } else {
    // C-shaped weld: vertical line at the heel side of the web, horizontal returns towards the toe
    const w = angle.b1 - angle.gap
    const seg = [[0, 0, 0, angle.L], [0, 0, w, 0], [0, angle.L, w, angle.L]].map(([x1, y1, x2, y2]) => [angle.b1 - x1, y1, angle.b1 - x2, y2])
    const g = W.lineGroup(seg)
    const e = g.x
    const weld = W.eccentricWeld(seg, { Py: -each, M: each * e }, i.weld, i.analysis, ['Hàn chữ C vào bụng dầm, một thép góc', 'C-shaped weld to the beam web, one angle'])
    ctx.check('beamWeld', 'welds', weld, each, [given('x', e, 'mm', '', ['lưng góc đến trọng tâm đường hàn', 'heel to centroid of the weld'])])
    const unit = 0.6 * i.weld.Fexx * Math.SQRT1_2 * i.weld.w; const force = count * unit * each / weld.Rn
    ctx.check('beamWeldBase', 'beam', named(T.web, W.weldBase({ t: beam.tw, Fu: beam.Fu, L: 1 }, ['Phá hoại do cắt tại đường hàn, trên đơn vị chiều dài', 'Shear rupture at the weld, per unit length'])), force, [step('r', 'n·0.60F_{EXX}·0.707w·V_{1}/R_{n}', '[n] · [u] · [V] / [R]', { n: count, u: unit, V: each, R: weld.Rn }, force, 'N/mm', 'AISC Manual Part 9')])
    W.filletRules(ctx, 'beamWeld', ['Hàn vào bụng dầm', 'Weld to the beam web'], { w: i.weld.w, thinner: Math.min(angle.t, beam.tw), edge: angle.t, length: w })
    angleShear(ctx, 'beamLeg', each, { ...angle, bolted: false })
    if (beam.dct > 0) { const lv = beam.top - beam.dct + (rows - 1) * pitch + lev; ctx.check('webBlock', 'beam', named(T.web, P.blockShear({ Agv: lv * beam.tw, Anv: lv * beam.tw, Ant: w * beam.tw, Fy: beam.Fy, Fu: beam.Fu })), V)
      const M = V * (angle.gap + beam.c); ctx.check('cope', 'beam', P.copedBeam({ ...beam }), M, [step('M', 'V(a_{0} + c)', '[V] · ([a] + [c])', { V, a: angle.gap, c: beam.c }, M, 'kN·m', 'AISC Manual Part 9')]) }
    const ho = beam.d - beam.dct - beam.dcb
    ctx.check('webShear', 'beam', named(T.web, P.webShear({ d: ho, tw: beam.tw, h: ho - 2 * (beam.dct ? 0 : beam.tf), Fy: beam.Fy }, ['Chảy dẻo do cắt', 'Shear yielding'])), V)
  }
  // --- support side ---
  if (i.atSupport === 'BOLT') {
    const plies = [{ t: angle.t, Fu: angle.Fu, edge: lev }, { t: i.support.t, Fu: i.support.Fu, edge: Infinity }]
    if (count === 2) {
      const g = B.boltLine(ctx, b, { rows, columns: 2, pitch, plies })
      ctx.check('supportBolts', 'bolts', g, V, [], ['Bu lông vào cấu kiện đỡ (một mặt cắt)', 'Bolts to the support (single shear)'])
      slipCheck(ctx, b, 'supportSlip', 'bolts', V, 2 * rows, 1)
    } else {
      const e = angle.g2 + beam.tw / 2
      const one = leastBolt(ctx, b, 1, [{ tag: 'a', lc: Math.min(lev - b.dh / 2, angle.b2 - angle.g2 - b.dl / 2, pitch - b.dh), t: angle.t, Fu: angle.Fu }, { tag: 's', lc: pitch - b.dh, t: i.support.t, Fu: i.support.Fu }])
      const g = B.eccentricBolts(ctx, B.pattern({ rows, pitch }), { Py: -V, M: V * e }, one, i.analysis)
      ctx.check('supportBolts', 'bolts', g, V, [], ['Bu lông vào cấu kiện đỡ, lệch tâm g_{2} + t_{w}/2', 'Bolts to the support, eccentricity g_{2} + t_{w}/2'])
      slipCheck(ctx, b, 'supportSlip', 'bolts', V, rows, 1, g.C)
    }
    angleShear(ctx, 'supportLeg', each, { ...angle, rows, pitch, lev, leh: angle.b2 - angle.g2, dn, da: B.deductedAcross(b), bolted: true })
  } else {
    if (count === 2) ctx.check('supportWeld', 'welds', W.returnedAngleWeld({ ...i.weld, L: angle.L, e: angle.b2 }), V)
    else {
      // L-shaped weld: toe and bottom edge of the outstanding leg
      const seg = [[angle.b2, 0, angle.b2, angle.L], [0, 0, angle.b2, 0]]
      const g = W.lineGroup(seg); const e = g.x + beam.tw / 2
      ctx.check('supportWeld', 'welds', W.eccentricWeld(seg, { Py: -V, M: V * e }, i.weld, i.analysis, ['Hàn chữ L vào cấu kiện đỡ', 'L-shaped weld to the support']), V)
    }
    ctx.check('supportBase', 'support', named(T.support, W.weldBase({ t: i.support.t, Fu: i.support.Fu, L: count * angle.L })), V)
    W.filletRules(ctx, 'supportWeld', ['Hàn vào gối', 'Weld to the support'], { w: i.weld.w, thinner: Math.min(angle.t, i.support.full ?? i.support.t), edge: angle.t })
    ctx.check('supportLegYield', 'plate', named(T.angle, P.shearYield({ Agv: angle.L * angle.t, Fy: angle.Fy }, ['Cánh vào gối, chảy dẻo do cắt', 'Support leg, shear yielding'])), each)
  }
  if (count === 1) {
    const e = i.atSupport === 'BOLT' ? angle.g2 : angle.b2; const M = V * (e + beam.tw / 2)
    const lead = [step('M', 'V(g_{2} + t_{w}/2)', '[V] · ([e] + [tw] / 2)', { V, e, tw: beam.tw }, M, 'kN·m', 'AISC Manual Part 10')]
    const flex = P.plateFlexure({ t: angle.t, d: angle.L, Fy: angle.Fy }, ['Cánh thép góc vào gối chịu uốn', 'Support leg in flexure'])
    ctx.check('legFlexure', 'plate', flex, M, lead)
    if (i.atSupport === 'BOLT') ctx.check('legRupture', 'plate', P.flexuralRupture({ t: angle.t, d: angle.L, n: rows, s: pitch, dh: dn, Fu: angle.Fu }), M, lead)
  }
  if (anyBolt) B.boltRules(ctx, b, { pitch, t: angle.t, edges: { v: [['Mép đứng của thép góc', 'Vertical edge, angle'], lev], ...(i.atBeam === 'BOLT' && { h1: [['Mép ngang, cánh vào dầm', 'Horizontal edge, beam leg'], angle.b1 - angle.g1], w: [['Mép ngang của bụng dầm', 'Horizontal edge, beam web'], beam.leh] }), ...(i.atSupport === 'BOLT' && { h2: [['Mép ngang, cánh vào gối', 'Horizontal edge, support leg'], angle.b2 - angle.g2] }) } })
  ctx.rule('depth', ['Chiều dài thép góc không nhỏ hơn nửa chiều cao phần bụng phẳng', 'Angle length at least half of the clear web depth'], angle.L, (beam.d - 2 * beam.tf) / 2, 'min', 'AISC Manual Part 10')
  ctx.rule('legThickness', ['Thép góc đủ mềm để xoay: t ≤ 16 mm', 'Angle flexible enough to rotate: t ≤ 16 mm'], angle.t, 16, 'max', 'AISC Manual Part 10')
  return { lev }
}
function angleFigure(i, r, vi, count) {
  const s = shearFigure(i, { depth: i.angle.L, kind: 'angle', vi }); const { v, f, y0 } = s; const a = i.angle
  v.rect(0, y0, a.b1, a.L, F.PLATE); v.rect(0, y0, Math.max(a.t, 2), a.L, F.STEEL)
  if (i.atBeam === 'BOLT') for (let q = 0; q < i.rows; q++) v.bolt(a.g1, i.beam.top + q * i.pitch, i.bolt.d)
  else { v.line(a.b1, y0, a.b1, y0 + a.L, F.WELD, 3); v.line(a.gap, y0, a.b1, y0, F.WELD, 3); v.line(a.gap, y0 + a.L, a.b1, y0 + a.L, F.WELD, 3) }
  if (i.atSupport === 'BOLT') for (let q = 0; q < i.rows; q++) v.line(-26, i.beam.top + q * i.pitch, a.t + 8, i.beam.top + q * i.pitch, F.BOLT, 3)
  v.dimV(s.x0 + s.len + 8, y0, y0 + a.L, `L = ${show(a.L)}`)
  f.text(560, 80, `${count === 2 ? '2L' : 'L'} ${show(a.b1)} × ${show(a.b2)} × ${show(a.t)}`, { 'text-anchor': 'start' }); f.text(560, 100, `${i.rows} ${vi ? 'hàng' : 'rows'} M${i.bolt.d}, ${i.bolt.grade}, s = ${show(i.pitch)}`, { 'text-anchor': 'start' })
  return f
}
const angleBasis = ['AISC 360-10 chương J; mô hình lệch tâm và cấu tạo theo AISC Manual ấn bản 14, Part 7, 8, 9, 10.', 'AISC 360-10 Chapter J; eccentricities and detailing after the AISC Manual, 14th edition, Parts 7, 8, 9 and 10.']
export const doubleAngle = {
  id: 'double_angle_shear', title: ['Hai thép góc chịu cắt', 'Double-angle shear connection'],
  scope: ['Hai thép góc ở hai phía bụng dầm, bắt bu lông hoặc hàn vào dầm và vào gối, chịu lực cắt V. Không gồm lực dọc trục, kháng chấn, mỏi.', 'Angles on both sides of the beam web, bolted or welded to the beam and to the support, under shear V. Axial force, seismic design and fatigue are not covered.'], basis: angleBasis,
  sections: angleSections(false), loads: [F.LOAD.V], cases: [{ V: 250 }], geometryErrors: angleErrors, run: (ctx, i, load) => angleRun(ctx, i, load, 2), figure: (i, r, vi) => angleFigure(i, r, vi, 2),
}
export const singleAngle = {
  id: 'single_angle_shear', title: ['Một thép góc chịu cắt', 'Single-angle shear connection'],
  scope: ['Một thép góc ở một phía bụng dầm, bắt bu lông hoặc hàn, chịu lực cắt V, có xét lệch tâm ở cả hai cánh. Không gồm lực dọc trục, kháng chấn, mỏi.', 'One angle on one side of the beam web, bolted or welded, under shear V, with the eccentricity on both legs. Axial force, seismic design and fatigue are not covered.'], basis: angleBasis,
  sections: angleSections(true), loads: [F.LOAD.V], cases: [{ V: 100 }], geometryErrors: angleErrors, run: (ctx, i, load) => angleRun(ctx, i, load, 1), figure: (i, r, vi) => angleFigure(i, r, vi, 1),
}

export const shearEndPlate = {
  id: 'shear_end_plate', title: ['Bản đầu dầm chịu cắt', 'Shear end plate'],
  scope: ['Bản đầu dầm hàn vào bụng dầm và bắt bu lông hai cột vào gối, chịu lực cắt V. Không gồm lực dọc trục, kháng chấn, mỏi.', 'End plate welded to the beam web and bolted in two columns to the support, under shear V. Axial force, seismic design and fatigue are not covered.'],
  basis: ['AISC 360-10 chương J; cấu tạo theo AISC Manual ấn bản 14, Part 10.', 'AISC 360-10 Chapter J; detailing after the AISC Manual, 14th edition, Part 10.'],
  sections: [{ title: ['Dầm', 'Beam'], fields: [...F.beamFields(), zero('beam.top', 'Từ mặt trên dầm đến bu lông đầu', 'Beam top to first bolt', 100), ...copeFields] },
    { title: ['Bản đầu dầm', 'End plate'], fields: [num('plate.L', 'Chiều cao L', 'Depth L', 300), num('plate.b', 'Bề rộng b', 'Width b', 200), num('plate.t', 'Dày t', 'Thickness t', 8), num('gauge', 'Khoảng cách ngang g', 'Gage g', 120), ...F.steelFields('plate', { Fy: 245, Fu: 400 })] },
    { title: ['Bu lông', 'Bolts'], fields: [...rowsFields({}), ...F.boltFields()] }, { title: ['Đường hàn và cấu kiện đỡ', 'Weld and support'], fields: [F.weldField('weld.w', 'Chân hàn vào bụng dầm, hai phía', 'Fillet to the beam web, both sides', 5), F.fexx(), ...supportFields] }],
  loads: [F.LOAD.V], cases: [{ V: 250 }],
  geometryErrors: i => [...beamErrors(i), ...((i.plate.L - (i.rows - 1) * i.pitch) / 2 <= i.bolt.d / 2 ? ['plate.L'] : []), ...(i.gauge >= i.plate.b ? ['gauge'] : [])],
  run(ctx, i, load) {
    const V = Math.abs(load.V); const { beam, plate, rows, pitch } = i
    const b = B.bolt(i.bolt, i.edition); const dn = B.deducted(b); const lev = (plate.L - (rows - 1) * pitch) / 2; const leh = (plate.b - i.gauge) / 2
    pretensionNote(ctx, i.bolt)
    ctx.check('bolts', 'bolts', B.boltLine(ctx, b, { rows, columns: 2, pitch, plies: [{ t: plate.t, Fu: plate.Fu, edge: lev }, { t: i.support.t, Fu: i.support.Fu, edge: Infinity }] }), V)
    slipCheck(ctx, b, 'slip', 'bolts', V, 2 * rows)
    angleShear(ctx, 'plate', V / 2, { L: plate.L, t: plate.t, Fy: plate.Fy, Fu: plate.Fu, rows, pitch, lev, leh, dn, da: B.deductedAcross(b), bolted: true })
    for (const c of ctx.checks) if (c.group === 'plate') c.label = [c.label[0].replace('Thép góc', 'Nửa bản đầu dầm'), c.label[1].replace('Angles', 'Half of the end plate')]
    const Lw = plate.L - 2 * i.weld.w
    ctx.check('weld', 'welds', W.fillet({ w: i.weld.w, L: Lw, Fexx: i.weld.Fexx, lines: 2 }, ['Hàn bản vào bụng dầm', 'Plate to beam web weld']), V, [step('L_{w}', 'L − 2w', '[L] − 2 · [w]', { L: plate.L, w: i.weld.w }, Lw, 'mm', 'AISC Manual Part 10')])
    ctx.check('webBase', 'beam', named(T.web, W.weldBase({ t: beam.tw, Fu: beam.Fu, L: Lw })), V)
    const ho = beam.d - beam.dct - beam.dcb
    ctx.check('webShear', 'beam', named(T.web, P.webShear({ d: ho, tw: beam.tw, h: ho - 2 * (beam.dct ? 0 : beam.tf), Fy: beam.Fy }, ['Chảy dẻo do cắt', 'Shear yielding'])), V)
    if (beam.dct > 0) { const M = V * (plate.t + beam.c); ctx.check('cope', 'beam', P.copedBeam({ ...beam }), M, [step('M', 'V(t + c)', '[V] · ([t] + [c])', { V, t: plate.t, c: beam.c }, M, 'kN·m', 'AISC Manual Part 9')]) }
    B.boltRules(ctx, b, { pitch, gauge: i.gauge, t: plate.t, edges: { v: [['Mép đứng của bản', 'Vertical edge, plate'], lev], h: [['Mép ngang của bản', 'Horizontal edge, plate'], leh] } })
    W.filletRules(ctx, 'weld', ['Hàn vào bụng dầm', 'Weld to the beam web'], { w: i.weld.w, thinner: Math.min(plate.t, beam.tw) })
    ctx.rule('thin', ['Bản đủ mỏng để xoay: 6 ≤ t ≤ 10 mm', 'Plate thin enough to rotate: 6 ≤ t ≤ 10 mm'], plate.t, 10, 'max', 'AISC Manual Part 10')
    ctx.rule('depth', ['Chiều cao bản không nhỏ hơn nửa chiều cao phần bụng phẳng', 'Plate depth at least half of the clear web depth'], plate.L, (beam.d - 2 * beam.tf) / 2, 'min', 'AISC Manual Part 10')
    return {}
  },
  figure(i, r, vi) {
    const s = shearFigure(i, { depth: i.plate.L, kind: 'end', vi }); const { v, f, y0 } = s
    v.rect(0, y0, Math.max(12, i.plate.t), i.plate.L, F.PLATE)
    for (let q = 0; q < i.rows; q++) v.line(-26, i.beam.top + q * i.pitch, 20, i.beam.top + q * i.pitch, F.BOLT, 3)
    const w = f.view(610, 36 + y0 * s.k, s.k); w.rect(-i.plate.b / 2, 0, i.plate.b, i.plate.L, F.PLATE); w.rect(-i.beam.tw / 2, 0, i.beam.tw, i.plate.L)
    const lev = (i.plate.L - (i.rows - 1) * i.pitch) / 2
    for (let q = 0; q < i.rows; q++) for (const m of [-1, 1]) w.bolt(m * i.gauge / 2, lev + q * i.pitch, i.bolt.d)
    w.dimH(i.plate.L + 14, -i.gauge / 2, i.gauge / 2, `g = ${show(i.gauge)}`); w.dimV(i.plate.b / 2 + 12, 0, i.plate.L, `L = ${show(i.plate.L)}`)
    return f
  },
}

// ---- seats ----
const seatFields = [F.beamFields({}), [num('beam.k', 'k = t_{f} + góc bo hoặc hàn', 'k = t_{f} + fillet or weld', 26), num('gap', 'Khe hở đầu dầm (tính cả dung sai)', 'Beam setback including tolerance', 20)]].flat()
/** Bearing length that the beam web needs for reaction R: least lb meeting J10.2(b) and J10.3(b). */
export function bearingLength(ctx, beam, R) {
  const ok = lb => ctx.available(P.webYielding(beam, { lb, end: 0 }).Rn, 1) >= R && ctx.available(P.webCrippling(beam, { lb, end: 0 }).Rn, 0.75) >= R
  let a = 0; let z = beam.d
  if (!ok(z)) return null
  if (!ok(0)) for (let n = 0; n < 60; n++) { const m = (a + z) / 2; if (ok(m)) z = m; else a = m } else z = 0
  return Math.max(z, beam.k)
}
export const unstiffenedSeat = {
  id: 'unstiffened_seat', title: ['Gối đỡ thép góc không sườn', 'Unstiffened seated connection'],
  scope: ['Thép góc đỡ dưới cánh dầm, bắt bu lông hoặc hàn vào gối, chịu phản lực V. Cần thêm thép góc ổn định ở cánh trên hoặc bụng dầm. Không gồm lực dọc trục, kháng chấn, mỏi.', 'Seat angle under the beam flange, bolted or welded to the support, under reaction V. A stabilising angle at the top flange or web is required. Axial force, seismic design and fatigue are not covered.'],
  basis: ['AISC 360-10 J3, J4, J10.2, J10.3, F11; mô hình chịu uốn của cánh góc theo AISC Manual ấn bản 14, Part 10.', 'AISC 360-10 J3, J4, J10.2, J10.3 and F11; bending of the angle leg after the AISC Manual, 14th edition, Part 10.'],
  sections: [{ title: ['Dầm', 'Beam'], fields: seatFields }, { title: ['Thép góc đỡ', 'Seat angle'], fields: [num('angle.L', 'Chiều dài L', 'Length L', 200), num('angle.v', 'Cánh đứng', 'Vertical leg', 150), num('angle.h', 'Cánh ngang', 'Horizontal leg', 100), num('angle.t', 'Dày t', 'Thickness t', 16), num('angle.r', 'Bán kính góc trong', 'Inner fillet radius', 12), ...F.steelFields('angle', { Fy: 245, Fu: 400 })] },
    { title: ['Liên kết vào gối', 'Attachment to the support'], fields: [attach('atSupport', 'Vào cấu kiện đỡ', 'To the support'), num('rows', 'Số hàng bu lông (2 cột)', 'Bolt rows (2 columns)', 2, { integer: true, min: 1, max: 4, show: f => f.atSupport === 'BOLT' }), num('pitch', 'Bước đứng s', 'Vertical pitch s', 65, { show: f => f.atSupport === 'BOLT' && f.rows > 1 }), num('gauge', 'Khoảng cách ngang g', 'Gage g', 100, { show: f => f.atSupport === 'BOLT' }), num('edge', 'Hàng bu lông dưới đến mép dưới', 'Lowest bolts to the bottom edge', 35, { show: f => f.atSupport === 'BOLT' }), ...F.boltFields({}, { slip: false, slots: false }), F.weldField('weld.w', 'Chân hàn', 'Fillet leg', 8, { show: f => f.atSupport === 'WELD' }), { ...F.fexx(), show: f => f.atSupport === 'WELD' }, ...supportFields] }],
  loads: [F.LOAD.V], cases: [{ V: 90 }],
  geometryErrors: i => (i.gap >= i.angle.h ? ['gap'] : i.atSupport === 'BOLT' && i.edge + (i.rows - 1) * (i.rows > 1 ? i.pitch : 0) >= i.angle.v - i.angle.t ? ['angle.v'] : []),
  run(ctx, i, load) {
    const V = Math.abs(load.V); const { beam, angle } = i
    const lb = bearingLength(ctx, beam, V)
    const room = angle.h - i.gap
    ctx.check('webYield', 'beam', named(T.web, P.webYielding(beam, { lb: room, end: 0 })), V, [given('l_{b}', room, 'mm', '', ['chiều dài tựa có sẵn', 'bearing length available'])])
    ctx.check('webCripple', 'beam', named(T.web, P.webCrippling(beam, { lb: room, end: 0 })), V)
    if (lb === null) { ctx.review('seatFlexure', 'plate', ['Cánh ngang của thép góc chịu uốn', 'Bending of the horizontal leg'], ['Bụng dầm không chịu nổi phản lực với bất kỳ chiều dài tựa nào.', 'The beam web cannot take the reaction at any bearing length.']); return {} }
    // The reaction acts at the middle of the bearing length needed at the beam end.
    const e = i.gap + lb / 2 - angle.t - Math.min(10, angle.r)
    const M = V * Math.max(0, e)
    ctx.check('seatFlexure', 'plate', P.plateFlexure({ t: angle.L, d: angle.t, Fy: angle.Fy }, ['Cánh ngang của thép góc chịu uốn', 'Bending of the horizontal leg']), M, [given('l_{b,req}', lb, 'mm', 'J10.2, J10.3', ['chiều dài tựa cần thiết', 'bearing length required']), step('e', 'a_{0} + l_{b}/2 − t − min(10; r)', 'max(0 ; [a] + [lb] / 2 − [t] − min(10 ; [r]))', { a: i.gap, lb, t: angle.t, r: angle.r }, Math.max(0, e), 'mm', 'AISC Manual Part 10'), step('M', 'V·e', '[V] · [e]', { V, e: Math.max(0, e) }, M, 'kN·m')])
    ctx.check('seatShear', 'plate', named(T.angle, P.shearYield({ Agv: angle.L * angle.t, Fy: angle.Fy })), V)
    ctx.rule('room', ['Chiều dài tựa có sẵn', 'Bearing length available'], room, lb, 'min', 'J10.2, J10.3')
    const arm = i.gap + lb / 2
    if (i.atSupport === 'BOLT') {
      const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); pretensionNote(ctx, i.bolt)
      ctx.check('bolts', 'bolts', B.boltLine(ctx, b, { rows: i.rows, columns: 2, pitch: i.pitch, plies: [{ t: angle.t, Fu: angle.Fu, edge: i.edge }, { t: i.support.t, Fu: i.support.Fu, edge: Infinity }] }), V)
      // Tension from the eccentricity: rows rotate about the bottom edge of the angle.
      const ys = Array.from({ length: i.rows }, (_, q) => i.edge + q * (i.rows > 1 ? i.pitch : 0)); const S = ys.reduce((a, y) => a + y * y, 0)
      const Tb = V * arm * ys.at(-1) / (2 * S)
      const each = V / (2 * i.rows)
      ctx.check('boltsTension', 'bolts', B.boltTensionWithShear(ctx, b, each), Tb, [step('T', 'V·e·y_{max}/(2Σy^{2})', '[V] · [e] · [y] / (2 · [S])', { V, e: arm, y: ys.at(-1), S }, Tb, 'kN', ''), step('V_{b}', 'V/n', '[V] / [n]', { V, n: 2 * i.rows }, each, 'kN')], ['Bu lông chịu kéo do lệch tâm, có xét cắt', 'Bolt tension from the eccentricity, with shear'])
      B.boltRules(ctx, b, { pitch: i.rows > 1 ? i.pitch : null, gauge: i.gauge, t: angle.t, edges: { v: [['Mép dưới của thép góc', 'Bottom edge, angle'], i.edge], h: [['Mép bên của thép góc', 'Side edge, angle'], (angle.L - i.gauge) / 2] } })
    } else {
      const seg = [[0, 0, 0, angle.v], [angle.L, 0, angle.L, angle.v]]
      const r = W.elasticWeld(seg, { Py: V, Mx: V * arm })
      ctx.check('weld', 'welds', W.filletUnit(i.weld, ['Hai đường hàn đứng vào gối, lệch tâm', 'Two vertical welds at the support, eccentric']), r.f, [given('e', arm, 'mm', '', 'a_{0} + l_{b}/2'), ...W.elasticSteps(r)])
      ctx.check('supportBase', 'support', named(T.support, W.weldBase({ t: i.support.t, Fu: i.support.Fu, L: 1 }, ['Phá hoại do cắt tại đường hàn, trên đơn vị chiều dài', 'Shear rupture at the weld, per unit length'])), r.f)
      W.filletRules(ctx, 'weld', ['Hàn vào gối', 'Weld to the support'], { w: i.weld.w, thinner: Math.min(angle.t, i.support.full ?? i.support.t), edge: angle.t })
    }
    ctx.note('Cần thép góc ổn định ở cánh trên hoặc phần trên bụng dầm, liên kết vào gối.', 'A stabilising angle is required at the top flange or the upper part of the web, attached to the support.')
    return { lb }
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 360); const k = fit(i.beam.d + i.angle.v + 40, i.beam.d + i.angle.v + 40, 320, 310); const v = f.view(110, 24, k); const { beam, angle } = i
    v.rect(-26, -10, 26, beam.d + angle.v + 20, F.LIGHT); v.rect(i.gap, 0, 260 / k, beam.d, F.LIGHT); v.rect(i.gap, 0, 260 / k, beam.tf); v.rect(i.gap, beam.d - beam.tf, 260 / k, beam.tf)
    v.rect(0, beam.d, angle.h, angle.t, F.PLATE); v.rect(0, beam.d, angle.t, angle.v, F.PLATE)
    if (i.atSupport === 'BOLT') for (let q = 0; q < i.rows; q++) { const y = beam.d + angle.v - i.edge - q * i.pitch; v.line(-30, y, angle.t + 10, y, F.BOLT, 3) } else v.line(0, beam.d, 0, beam.d + angle.v, F.WELD, 3)
    v.dimH(beam.d + angle.v + 8, 0, angle.h, show(angle.h)); f.text(520, 90, `L ${show(angle.v)} × ${show(angle.h)} × ${show(angle.t)}`, { 'text-anchor': 'start' }); f.text(520, 110, `${vi ? 'Dài' : 'Length'} ${show(angle.L)}`, { 'text-anchor': 'start' })
    return f
  },
}
export const stiffenedSeat = {
  id: 'stiffened_seat', title: ['Gối đỡ có sườn', 'Stiffened seated connection'],
  scope: ['Bản ngang và sườn đứng (dạng chữ T) hàn vào gối, đỡ cánh dưới dầm, chịu phản lực V. Cần chi tiết ổn định cánh trên. Không gồm lực dọc trục, kháng chấn, mỏi.', 'Seat plate and vertical stiffener (a tee) welded to the support under the beam flange, under reaction V. A top stabilising detail is required. Axial force, seismic design and fatigue are not covered.'],
  basis: ['AISC 360-10 J2, J7, J10; đường hàn tính đàn hồi; vị trí phản lực và cấu tạo sườn theo AISC Manual ấn bản 14, Part 10.', 'AISC 360-10 J2, J7 and J10; elastic weld analysis; position of the reaction and stiffener detailing after the AISC Manual, 14th edition, Part 10.'],
  sections: [{ title: ['Dầm', 'Beam'], fields: seatFields }, { title: ['Gối', 'Seat'], fields: [num('seat.W', 'Bề rộng tựa W (từ mặt gối)', 'Seat width W (from the support)', 150), num('seat.L', 'Chiều cao sườn L', 'Stiffener depth L', 300), num('seat.t', 'Dày sườn t', 'Stiffener thickness t', 14), num('seat.tp', 'Dày bản ngang', 'Seat plate thickness', 12), num('seat.b', 'Bề rộng bản ngang', 'Seat plate width', 200), ...F.steelFields('seat')] },
    { title: ['Đường hàn và cấu kiện đỡ', 'Weld and support'], fields: [F.weldField('weld.w', 'Chân hàn vào gối', 'Fillet to the support', 8), F.fexx(), ...supportFields] }],
  loads: [F.LOAD.V], cases: [{ V: 300 }], geometryErrors: i => (i.gap >= i.seat.W ? ['gap'] : 0.4 * i.seat.L > i.seat.b ? ['seat.b'] : []),
  run(ctx, i, load) {
    const V = Math.abs(load.V); const { beam, seat } = i; const lb = bearingLength(ctx, beam, V); const room = seat.W - i.gap
    ctx.check('webYield', 'beam', named(T.web, P.webYielding(beam, { lb: room, end: 0 })), V); ctx.check('webCripple', 'beam', named(T.web, P.webCrippling(beam, { lb: room, end: 0 })), V)
    if (lb === null) return {}
    const e = Math.max(0.8 * seat.W, seat.W - lb / 2)
    // Tee-shaped weld: two verticals at the stiffener, returns of 0.2L under the seat plate on each side
    const side = seat.t / 2; const q = 0.2 * seat.L
    const seg = [[-side, 0, -side, seat.L], [side, 0, side, seat.L], [-side - q, seat.L, -side, seat.L], [side, seat.L, side + q, seat.L]]
    const r = W.elasticWeld(seg, { Py: V, Mx: V * e })
    const lead = [step('e', 'max(0.8W; W − l_{b}/2)', 'max(0.8 · [W] ; [W] − [lb] / 2)', { W: seat.W, lb }, e, 'mm', 'AISC Manual Part 10'), ...W.elasticSteps(r)]
    ctx.check('weld', 'welds', W.filletUnit(i.weld, ['Đường hàn chữ T vào gối, lệch tâm', 'Tee-shaped weld at the support, eccentric']), r.f, lead)
    ctx.check('supportBase', 'support', named(T.support, W.weldBase({ t: i.support.t, Fu: i.support.Fu, L: 1 }, ['Phá hoại do cắt tại đường hàn, trên đơn vị chiều dài', 'Shear rupture at the weld, per unit length'])), r.f)
    ctx.check('stiffenerBase', 'plate', W.weldBase({ t: seat.t, Fu: seat.Fu, L: 1 }, ['Sườn: phá hoại do cắt tại hai đường hàn, trên đơn vị chiều dài', 'Stiffener: shear rupture at the two welds, per unit length']), V / seat.L)
    ctx.check('stiffenerBearing', 'plate', P.pinBearing({ Fy: Math.min(seat.Fy, beam.Fy), A: seat.t * Math.min(room, 2 * (seat.W - e)) }, ['Ép mặt giữa bản ngang và sườn', 'Bearing of the seat on the stiffener']), V)
    ctx.rule('stiffT1', ['Dày sườn không nhỏ hơn t_{w} dầm·F_{yb}/F_{ys}', 'Stiffener thickness at least beam t_{w}·F_{yb}/F_{ys}'], seat.t, beam.tw * Math.max(1, beam.Fy / seat.Fy), 'min', 'AISC Manual Part 10')
    ctx.rule('stiffSlender', ['Độ mảnh sườn W/t', 'Stiffener slenderness W/t'], seat.W / seat.t, 0.56 * Math.sqrt(E / seat.Fy), 'max', 'Table B4.1a', '')
    ctx.rule('stiffT2', ['Dày sườn không nhỏ hơn 2w (F_{y} 250) hoặc 1,5w (F_{y} 345)', 'Stiffener thickness at least 2w (F_{y} 250) or 1.5w (F_{y} 345)'], seat.t, (seat.Fy >= 340 ? 1.5 : 2) * i.weld.w, 'min', 'AISC Manual Part 10')
    ctx.rule('room', ['Chiều dài tựa có sẵn', 'Bearing length available'], room, lb, 'min', 'J10.2, J10.3')
    W.filletRules(ctx, 'weld', ['Hàn vào gối', 'Weld to the support'], { w: i.weld.w, thinner: Math.min(seat.t, i.support.full ?? i.support.t) })
    ctx.note('Đường hàn vòng 0,2L ở mỗi phía dưới bản ngang được tính vào nhóm hàn.', 'Returns of 0.2L on each side under the seat plate are part of the weld group.')
    ctx.note('Cần thép góc ổn định ở cánh trên hoặc phần trên bụng dầm, liên kết vào gối.', 'A stabilising angle is required at the top flange or the upper part of the web, attached to the support.')
    return { lb, e }
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 360); const { beam, seat } = i; const k = fit(beam.d + seat.L + 40, beam.d + seat.L + 40, 320, 310); const v = f.view(110, 24, k)
    v.rect(-26, -10, 26, beam.d + seat.L + 30, F.LIGHT); v.rect(i.gap, 0, 260 / k, beam.d, F.LIGHT); v.rect(i.gap, 0, 260 / k, beam.tf); v.rect(i.gap, beam.d - beam.tf, 260 / k, beam.tf)
    v.poly([[0, beam.d], [seat.W, beam.d], [seat.W, beam.d + seat.tp + seat.L * 0.25], [seat.W * 0.3, beam.d + seat.tp + seat.L], [0, beam.d + seat.tp + seat.L]], F.PLATE); v.rect(0, beam.d, seat.W, seat.tp); v.line(0, beam.d + seat.tp, 0, beam.d + seat.tp + seat.L, F.WELD, 3)
    v.dimV(seat.W + 40, beam.d + seat.tp, beam.d + seat.tp + seat.L, `L = ${show(seat.L)}`); v.dimH(beam.d + seat.tp + seat.L + 6, 0, seat.W, `W = ${show(seat.W)}`)
    f.text(520, 90, `${vi ? 'Sườn dày' : 'Stiffener'} ${show(seat.t)}`, { 'text-anchor': 'start' }); f.text(520, 110, `${vi ? 'Bản ngang' : 'Seat plate'} ${show(seat.b)} × ${show(seat.tp)}`, { 'text-anchor': 'start' })
    return f
  },
}
export { beamWeb, supportFields, named, T, seatFields }
