/**
 * Facade (curtain wall, cladding) bracket on supporting steel: an angle bolted or welded by one leg, or a plate welded
 * on edge, carrying the dead load W of the facade at e_out from the support face, the wind H normal to the facade and
 * an in-plane seismic force E.
 *
 * Axes of the calculation, in the support face: u along the root line of the bracket (its length L), v across it from
 * the heel of the angle to the toe of the attached leg, n outwards. The loads become
 *   P_l along u, P_t along v and H along n, all at e_out from the face and in the plane of the outstanding leg:
 *   horizontal leg: P_t = W (weak-axis bending of the leg), P_l = E;  vertical leg: P_l = W (in the plane of the leg), P_t = E.
 * Model: statics of the bracket on its bolts or welds (this file), strengths from the common engine
 * (AISC 360-10 F11, J2, J3, J4, J10; prying of the supporting flange by the AISC Manual, Part 9). The tip of the
 * outstanding leg is free, so nothing holds the heel of the angle against rotation: the whole moment about the bolt
 * line, H(g − t/2) ± P_t·e_out, bends the attached leg and is balanced by bearing of its toe or heel, which adds to the
 * bolt tension. The tee model of the Manual (stem held against rotation) does not apply to that leg.
 * AISC Design Guide 22 gives the practice (fixed and movable anchors, slotted holes, torsion of the spandrel) and, in
 * Example 7.5, the rotation of the attached leg in the deflection of a shelf angle.
 */
import { E as ES, given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { pretensionNote } from './shear.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { bolt as bolt3d, weld as weld3d } from './models3d.mjs'
const { num, zero, pick, show, fit } = F

const isAngle = f => f.kind === 'ANGLE'
const isBolted = f => isAngle(f) && f.attach === 'BOLT'
const isWelded = f => !isBolted(f)
const onFlange = f => f.support?.kind === 'FLANGE'
const isHoriz = f => f.orient === 'HORIZ'
const isSlotted = f => isBolted(f) && f.bolt?.hole !== 'STD'
const comma = (v, digits = 2) => v.toFixed(digits).replace('.', ',')
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d)
/** Table J3.5M: edge distance increment C_2 of a slot whose long axis points at the edge. */
export const slotIncrement = (d, hole) => (hole === 'LSL' ? 0.75 * d : hole === 'SSL' ? (d >= 27 ? 5 : 3) : 0)
/** Effective length factor of a cantilever free to sway at its tip: recommended value of Table C-A-7.1, case (e). */
export const K_CANTILEVER = 2.1

/**
 * Geometry shared by the calculation and the figures. Every value is finite, so a figure of a form with empty hidden
 * fields still draws. `us` are the bolt positions along the root line, measured from its middle.
 */
export function layout(i) {
  const k = i.bracket ?? {}; const s = i.support ?? {}; const bo = i.bolt ?? {}
  const angle = isAngle(i); const bolted = isBolted(i); const horiz = isHoriz(i); const flange = onFlange(i)
  const t = fin(k.t, 10); const L = fin(k.L, 150); const out = fin(k.bo, 100); const ba = angle ? fin(k.ba, 100) : t
  const e = fin(i.e, 70); const a = Math.max(0, angle ? e - t : e); const c = Math.max(0, fin(i.c))
  const n = bolted ? Math.max(1, Math.round(fin(i.n, 2))) : 0; const pitch = fin(i.pitch, 0); const gauge = fin(i.g, ba / 2)
  const us = Array.from({ length: n }, (_, q) => (q - (n - 1) / 2) * pitch)
  // v runs downwards when the attached leg hangs below a horizontal leg, upwards when it stands above
  const up = angle && horiz && i.leg === 'UP'
  const along = flange && (s.axis === 'V') === !horiz
  const ts = flange ? fin(s.tf, 12) : fin(s.t, 10)
  const x0 = flange ? fin(s.d, 200) / 2 : fin(s.x0)
  return { angle, bolted, horiz, flange, up, along, t, L, out, ba, e, a, c, be: Math.min(L, c + 2 * a), n, pitch, gauge, us, ts, x0,
    vertical: flange ? s.axis === 'V' : false, d: fin(bo.d, 16), w: fin(i.weld?.w, 6), s: { d: fin(s.d, 200), bf: fin(s.bf, 200), tf: fin(s.tf, 12), tw: fin(s.tw, 8), k: fin(s.k, 24), Fy: fin(s.Fy, 345), Fu: fin(s.Fu, 450) } }
}
/** Hole of the attached leg along u and along v; the support has standard holes. */
function holes(i, b) { const U = i.bolt.hole !== 'STD' && i.slot === 'U'; const V = i.bolt.hole !== 'STD' && i.slot === 'V'; return { U, V, hu: U ? b.dl : b.dh, hv: V ? b.dl : b.dh } }
/**
 * Attached leg of a bolted angle as a plate bent about lines parallel to the root: e_v = lever of the outstanding leg
 * about the bolt line, p = width that works with one bolt, `bear(m)` = lever z of the edge that bears when the moment
 * about the bolt line is m (positive: the toe bears).
 */
function legOf(g) {
  const end = (g.L - (g.n - 1) * g.pitch) / 2; const toe = g.ba - g.gauge; const ev = g.gauge - g.t / 2; const b = g.gauge - g.t
  return { end, toe, ev, b, p: Math.min(g.L / g.n, g.pitch / 2 + end, g.pitch, 2 * b),
    bear: m => (m >= 0 ? step('z', 'min(2(b_{a} − g)/3; 1.25(g − t) + d_{b}/2)', 'min(2 · ([ba] − [g]) / 3 ; 1.25 · ([g] − [t]) + [d] / 2)', { ba: g.ba, g: g.gauge, t: g.t, d: g.d }, Math.min(2 * toe / 3, 1.25 * b + g.d / 2), 'mm', ['mép cánh tì vào kết cấu đỡ, ứng suất ép tam giác', 'the toe of the leg bears on the support, triangular bearing'])
      : step('z', 'min(2g/3; g − t/2)', 'min(2 · [g] / 3 ; [g] − [t] / 2)', { g: g.gauge, t: g.t }, Math.min(2 * g.gauge / 3, ev), 'mm', ['sống thép góc tì vào kết cấu đỡ, ứng suất ép tam giác', 'the heel of the angle bears on the support, triangular bearing'])) }
}
/** Plate bent about the bolt line over the width p of one bolt: yielding of the gross section and rupture through the hole. */
function plateAtBolts(ctx, ids, group, { M, p, pf, t, Fy, Fu, dh }, lead, names) {
  const pl = given('p', p, 'mm', 'AISC Manual Part 9', pf); const wn = Math.max(0, p - dh - 2)
  ctx.check(ids[0], group, limit(names[0], Fy * p * t ** 2 / 4, 0.9, 'kN·m', 'F11.1', [pl, step('M_{n}', 'M_{p} = F_{y}pt^{2}/4', '[Fy] · [p] · [t]^{2} / 4', { Fy, p, t }, Fy * p * t ** 2 / 4, 'kN·m', 'Eq. F11-1')]), M, lead)
  ctx.check(ids[1], group, limit(names[1], Fu * wn * t ** 2 / 4, 0.75, 'kN·m', 'J4.5', [pl, step('p_{n}', "p − (d' + 2)", 'max(0 ; [p] − [dh] − 2)', { p, dh }, wn, 'mm', 'B4.3b'), step('M_{n}', 'F_{u}p_{n}t^{2}/4', '[Fu] · [p] · [t]^{2} / 4', { Fu, p: wn, t }, Fu * wn * t ** 2 / 4, 'kN·m', 'J4.5')]), M, lead)
}
/**
 * Rotation of the heel of an angle under the service dead load by bending of the attached leg, as in AISC Design Guide 22,
 * Example 7.5 (couple at the heel, far edge pinned: Ml/(3EI)). A pressed toe turns further: the bolt line is then the inner support.
 */
function legRotation(g, Ws) {
  if (!g.angle || (!g.bolted && !g.horiz)) return null
  const { t, L, e } = g; const M = Ws * e
  if (!g.bolted) {
    const l = g.ba - t / 2; const I = L * t ** 3 / 12; const c = g.up ? 3 : 1
    return { theta: M * l / (c * ES * I), steps: [step('I_{a}', 'Lt^{3}/12', '[L] · [t]^{3} / 12', { L, t }, I, 'mm⁴'), step('l', 'b_{a} − t/2', '[b] − [t] / 2', { b: g.ba, t }, l, 'mm', ['từ giữa cánh chìa đến đường hàn mép cánh', 'middle of the outstanding leg to the toe weld']),
      step('θ', g.up ? 'W_{s}e_{out}l/(3EI_{a})' : 'W_{s}e_{out}l/(EI_{a})', '1000 · [W] · [e] · [l] / ([c] · [E] · [I])', { W: Ws, e, l, c, E: ES, I }, 1000 * M * l / (c * ES * I), 'mrad', g.up ? ['sống thép góc tì, AISC Design Guide 22, Ví dụ 7.5', 'heel bearing, AISC Design Guide 22, Example 7.5'] : ['mép cánh tì; bỏ qua hai đường hàn đầu, thiên về an toàn', 'toe bearing; the end welds are left out, on the safe side'])] }
  }
  const leg = legOf(g); const l = leg.ev
  const lead = p => [step('l', 'g − t/2', '[g] − [t] / 2', { g: g.gauge, t }, l, 'mm', ['từ giữa cánh chìa đến hàng bu lông', 'middle of the outstanding leg to the bolt line']), given('p', leg.p, 'mm', '', 'min(L/n; s/2 + l_{e}; s; 2(g − t))'), step('I_{a}', p > 1 ? 'npt^{3}/12' : 'pt^{3}/12', '[n] · [p] · [t]^{3} / 12', { n: p, p: leg.p, t }, p * leg.p * t ** 3 / 12, 'mm⁴')]
  if (g.horiz) {
    const I = g.n * leg.p * t ** 3 / 12
    if (g.up) return { theta: M * l / (3 * ES * I), steps: [...lead(g.n), step('θ', 'W_{s}e_{out}l/(3EI_{a})', '1000 · [W] · [e] · [l] / (3 · [E] · [I])', { W: Ws, e, l, E: ES, I }, 1000 * M * l / (3 * ES * I), 'mrad', ['sống thép góc tì, AISC Design Guide 22, Ví dụ 7.5', 'heel bearing, AISC Design Guide 22, Example 7.5'])] }
    const z = leg.bear(1); const theta = M * (l + z.value / 3) / (ES * I)
    return { theta, steps: [...lead(g.n), z, step('θ', 'W_{s}e_{out}(l + z/3)/(EI_{a})', '1000 · [W] · [e] · ([l] + [z] / 3) / ([E] · [I])', { W: Ws, e, l, z: z.value, E: ES, I }, 1000 * theta, 'mrad', ['dầm tựa tại hàng bu lông và mép tì, mô men ở đầu hẫng', 'beam on the bolt line and the bearing edge, couple at the overhanging heel'])] }
  }
  // vertical leg: the heel lifts at the top bolt under N_b = W_s·e·u/Σu², a beam on the bolt line and the toe with overhang l
  const u = Math.max(...g.us); const S = g.us.reduce((x, v) => x + v * v, 0); if (!(S > 0)) return null
  const I = leg.p * t ** 3 / 12; const N = M * u / S; const z = leg.bear(1); const y = N * l ** 2 * (l + z.value) / (3 * ES * I)
  return { theta: y / u, steps: [...lead(1), z, step('N_{b}', 'W_{s}e_{out}u_{max}/Σu^{2}', '[W] · [e] · [u] / [S]', { W: Ws, e, u, S }, N, 'kN', ['lực kéo do W_{s} tại bu lông trên cùng', 'pull of W_{s} at the top bolt']),
    step('y', 'N_{b}l^{2}(l + z)/(3EI_{a})', '[N] · [l]^{2} · ([l] + [z]) / (3 · [E] · [I])', { N, l, z: z.value, E: ES, I }, y, 'mm', ['sống thép góc rời khỏi mặt đỡ', 'heel lifts off the support']), step('θ', 'y/u_{max}', '1000 · [y] / [u]', { y, u }, 1000 * y / u, 'mrad')] }
}
/** Fillet lines in the support face, [v1, u1, v2, u2]: toe and two ends of an angle leg, both sides of a plate. */
export const weldLines = g => (g.angle ? [[g.ba, 0, g.ba, g.L], [0, 0, g.ba, 0], [0, g.L, g.ba, g.L]] : [[-g.t / 2, 0, -g.t / 2, g.L], [g.t / 2, 0, g.t / 2, g.L]])
/** One bolt: the least of shear, bearing in the attached leg (long slot across the force: Eq. J3-6c) and in the support. */
function oneBolt(ctx, b, plies) {
  const all = [B.boltShear(b, 1), ...plies.map(p => B.boltBearing(ctx, b, { lc: Math.max(0, p.lc), t: p.t, Fu: p.Fu, perpendicularSlot: p.slot }, `r_{n,${p.tag}}`))]
  const least = all.reduce((x, y) => (y.Rn < x.Rn ? y : x))
  return limit(['Bu lông', 'Bolt'], least.Rn, 0.75, 'kN', 'J3.6, J3.10', [...all.flatMap(x => x.steps), given('r_{n}', least.Rn, 'kN', 'J3.6', ['giá trị nhỏ nhất của một bu lông', 'least value of one bolt'])])
}
const SIDE = ['Console', 'Bracket']; const named = (s, vi, en) => ({ ...s, label: [vi, en] })

export const facadeAttachment = {
  id: 'facade_attachment', title: ['Console liên kết mặt dựng', 'Facade attachment bracket'],
  scope: ['Console đỡ mặt dựng (vách kính, tấm ốp) gắn vào kết cấu thép: thép góc bắt bu lông hoặc hàn một cánh, hoặc bản thép hàn cạnh. Chịu trọng lượng mặt dựng W đặt cách mặt kết cấu đỡ e_{out}, gió H vuông góc mặt dựng và lực động đất E trong mặt phẳng mặt dựng. Lỗ ô van theo một phương để điều chỉnh: phương ô van không truyền lực bằng ép mặt. Kiểm tra: cánh chìa (uốn, cắt, kéo nén), nhóm bu lông hoặc nhóm hàn lệch tâm, cánh liên kết (uốn tại hàng bu lông, phá hoại cắt, block shear), lực bẩy trên cánh đỡ, cánh và bụng cấu kiện đỡ (J10.1 đến J10.3), độ võng đầu console dưới tải tiêu chuẩn. Không gồm: liên kết phía mặt dựng (bu lông và lỗ ô van trên cánh chìa), xoắn và võng của dầm biên, chuyển vị nhiệt, mỏi, cháy, ăn mòn.', 'Bracket carrying a facade (curtain wall, cladding) on supporting steel: an angle bolted or welded by one leg, or a plate welded on edge. It carries the facade dead load W at e_{out} from the support face, the wind H normal to the facade and a seismic force E in the plane of the facade. Slotted holes in one direction give adjustment: no bearing is counted in the slot direction. Checks: outstanding leg (bending, shear, axial force), eccentric bolt group or weld group, attached leg (bending at the bolt line, shear rupture, block shear), prying of the supporting flange, flange and web of the supporting member (J10.1 to J10.3), tip deflection under the service dead load. Not covered: the fixing on the facade side (bolts and slots in the outstanding leg), torsion and deflection of the spandrel beam, thermal movement, fatigue, fire, corrosion.'],
  basis: ['AISC 360-10 F11, H1, J2, J3, J4, J10 và L3; lực bẩy theo AISC Manual Part 9; nhóm bu lông lệch tâm theo AISC Manual Part 7, nhóm hàn đàn hồi theo AISC Manual Part 8. Cấu tạo neo cố định, neo trượt và lỗ ô van theo AISC Design Guide 22, mục 9.3 và 9.5; góc xoay của cánh liên kết theo Ví dụ 7.5 của tài liệu này.', 'AISC 360-10 F11, H1, J2, J3, J4, J10 and L3; prying by AISC Manual Part 9; eccentric bolt group by AISC Manual Part 7, elastic weld group by AISC Manual Part 8. Fixed and movable anchors and slotted holes follow AISC Design Guide 22, Sections 9.3 and 9.5; the rotation of the attached leg follows its Example 7.5.'],
  sections: [
    { title: ['Console', 'Bracket'], fields: [
      pick('kind', 'Loại console', 'Bracket type', 'ANGLE', [['ANGLE', 'Thép góc', 'Angle'], ['PLATE', 'Bản thép hàn cạnh vào kết cấu đỡ', 'Plate welded on edge to the support']]),
      pick('orient', 'Phương cánh chìa', 'Outstanding leg', 'HORIZ', [['HORIZ', 'Nằm ngang (W uốn cánh theo phương yếu)', 'Horizontal (W bends the leg about its weak axis)'], ['VERT', 'Thẳng đứng (W nằm trong mặt phẳng cánh)', 'Vertical (W acts in the plane of the leg)']]),
      pick('leg', 'Cánh liên kết', 'Attached leg', 'DOWN', [['DOWN', 'Nằm dưới cánh chìa', 'Below the outstanding leg'], ['UP', 'Nằm trên cánh chìa', 'Above the outstanding leg']], { show: f => isAngle(f) && isHoriz(f) }),
      num('bracket.bo', 'Bề rộng cánh chìa b_{o}', 'Outstanding leg b_{o}', 100), num('bracket.ba', 'Bề rộng cánh liên kết b_{a}', 'Attached leg b_{a}', 125, { show: isAngle }),
      num('bracket.t', 'Chiều dày t', 'Thickness t', 16), num('bracket.L', 'Chiều dài L dọc đường chân console', 'Length L along the root line', 150), ...F.steelFields('bracket', { Fy: 245, Fu: 400 }),
      num('e', 'Độ lệch tâm e_{out}: từ mặt kết cấu đỡ đến điểm đặt lực', 'Eccentricity e_{out}: support face to the load', 75), zero('c', 'Chiều dài đặt lực c dọc console', 'Loaded length c along the bracket', 50)] },
    { title: ['Liên kết với kết cấu đỡ', 'Attachment to the support'], fields: [
      pick('attach', 'Kiểu liên kết', 'Attachment', 'BOLT', [['BOLT', 'Bu lông, một hàng dọc console', 'Bolts, one line along the bracket'], ['WELD', 'Hàn góc: mép cánh và hai đầu', 'Fillet welds: toe and both ends']], { show: isAngle }),
      ...[num('n', 'Số bu lông', 'Number of bolts', 2, { integer: true, min: 2, max: 8 }), num('pitch', 'Bước bu lông s', 'Bolt pitch s', 90), num('g', 'Từ sống thép góc đến hàng bu lông g', 'Heel of the angle to the bolt line g', 50),
        ...F.boltFields({ d: 16 }, { slots: false }),
        pick('bolt.hole', 'Lỗ trên cánh liên kết', 'Holes in the attached leg', 'SSL', [['STD', 'Tiêu chuẩn', 'Standard'], ['SSL', 'Ô van ngắn', 'Short slots'], ['LSL', 'Ô van dài', 'Long slots']]),
        pick('slot', 'Phương ô van', 'Slot direction', 'U', [['U', 'Dọc hàng bu lông', 'Along the bolt line'], ['V', 'Vuông góc hàng bu lông', 'Across the bolt line']], { show: isSlotted }), F.analysisField].map(q => ({ ...q, show: f => isBolted(f) && (!q.show || q.show(f)) })),
      ...[F.weldField('weld.w', 'Chân hàn góc w', 'Fillet leg w', 6), F.fexx()].map(q => ({ ...q, show: isWelded }))] },
    { title: ['Cấu kiện đỡ', 'Supporting member'], fields: [
      pick('support.kind', 'Console gắn vào', 'The bracket sits on', 'FLANGE', [['FLANGE', 'Mặt cánh cấu kiện chữ I, cân giữa bụng', 'Flange face of an I member, centred on the web'], ['OTHER', 'Bụng dầm biên, bản thép hoặc phần đã có sườn', 'Spandrel web, plate or stiffened part']]),
      pick('support.axis', 'Trục cấu kiện đỡ', 'Axis of the supporting member', 'V', [['V', 'Thẳng đứng (cột, trụ mặt dựng)', 'Vertical (column, facade post)'], ['H', 'Nằm ngang (dầm biên, xà ngang)', 'Horizontal (edge beam, girt)']], { show: onFlange }),
      ...[num('support.d', 'Chiều cao tiết diện d', 'Depth d', 250), num('support.bf', 'Rộng cánh b_{f}', 'Flange width b_{f}', 250), num('support.tf', 'Dày cánh t_{f}', 'Flange thickness t_{f}', 14), num('support.tw', 'Dày bụng t_{w}', 'Web thickness t_{w}', 9), num('support.k', 'k = t_{f} + góc bo hoặc hàn', 'k = t_{f} + fillet or weld', 28),
        num('support.end', 'Từ console đến đầu cấu kiện', 'Bracket to the member end', 1000)].map(q => ({ ...q, show: onFlange })),
      num('support.t', 'Chiều dày phần đỡ', 'Thickness of the supporting part', 10, { show: f => !onFlange(f) }), zero('support.x0', 'Từ mặt đỡ đến tâm cắt của dầm biên x_{0}', 'Support face to the shear centre of the spandrel x_{0}', 4, { show: f => !onFlange(f) }),
      ...F.steelFields('support')] },
    { title: ['Độ võng đầu console', 'Tip deflection'], fields: [zero('serv.W', 'Trọng lượng mặt dựng tiêu chuẩn W_{s} (kN)', 'Service dead load of the facade W_{s} (kN)', 4.5), num('serv.limit', 'Độ võng cho phép tại điểm đặt lực', 'Deflection limit at the load', 1.5)] },
  ],
  loads: [['W', ['Trọng lượng mặt dựng W (+ hướng xuống)', 'Facade dead load W (+ downward)'], 'kN'], ['H', ['Gió vuông góc mặt dựng H (+ hút, − đẩy)', 'Wind normal to the facade H (+ suction, − pressure)'], 'kN'], ['E', ['Động đất trong mặt phẳng mặt dựng E', 'Seismic force in the plane of the facade E'], 'kN']],
  cases: [{ W: 6, H: 12 }, { W: 6, H: -15 }],
  geometryErrors(i) {
    const g = layout(i); const out = []; const s = i.support
    if (i.e > i.bracket.bo || (g.angle && i.e <= g.t)) out.push('e')
    if (g.angle && g.t >= Math.min(g.ba, g.out)) out.push('bracket.t')
    if (g.bolted) {
      const b = B.bolt(i.bolt, i.edition); const h = holes(i, b)
      if ((g.L - (g.n - 1) * g.pitch) / 2 <= h.hu / 2 || g.pitch <= h.hu) out.push('pitch')
      if (g.gauge - g.t <= Math.max(g.d, h.hv) / 2 || g.gauge + h.hv / 2 >= g.ba) out.push('g')
    }
    if (g.flange) {
      if (2 * s.tf >= s.d || s.tw >= s.bf) out.push('support.tf')
      if (s.k < s.tf || 2 * s.k >= s.d) out.push('support.k')
      if (g.along) {
        if (g.angle && g.ba - g.t / 2 > s.bf / 2) out.push('bracket.ba')
        if (g.bolted && g.gauge - g.t / 2 - s.tw / 2 < g.d) out.push('g')
      } else {
        if (g.L > s.bf) out.push('bracket.L')
        if (g.bolted && g.n % 2) out.push('n')
        else if (g.bolted && g.pitch / 2 - s.tw / 2 < g.d) out.push('pitch')
      }
    }
    return [...new Set(out)]
  },
  run(ctx, i, load) {
    const g = layout(i); const { t, L, e, a, ba, horiz } = g; const k = i.bracket; const s = i.support
    const Wd = load.W; const H = load.H; const Eq = Math.abs(load.E); const Ht = Math.max(0, H); const Hc = Math.max(0, -H)
    // Forces on the bracket: P_l along the root line, P_t across it. E acts either way; W has a sense.
    const Pl = horiz ? Eq : Math.abs(Wd); const Pt = horiz ? Math.abs(Wd) : Eq
    const senses = !horiz && Eq > 0 ? [1, -1] : [horiz && (Wd < 0) !== g.up ? -1 : 1] // sign of P_t along v (heel to toe)
    const [nl, nt] = horiz ? ['|E|', '|W|'] : ['|W|', '|E|']
    const forces = [...(Pl > 0 ? [given('P_{l}', Pl, 'kN', '', [`lực dọc đường chân console, ${nl}`, `force along the root line, ${nl}`])] : []), ...(Pt > 0 ? [given('P_{t}', Pt, 'kN', '', [`lực vuông góc đường chân, trong mặt đỡ, ${nt}`, `force across the root line, in the support face, ${nt}`])] : [])]

    // ---- outstanding leg at its root ----
    const arm = g.angle ? step('a', 'e_{out} − t', '[e] − [t]', { e, t }, a, 'mm', ['tiết diện tại mặt trong cánh liên kết', 'section at the inner face of the attached leg']) : given('a', a, 'mm', '', ['e_{out}: tiết diện tại mặt kết cấu đỡ', 'e_{out}: section at the support face'])
    const width = step('b_{eff}', 'min(L; c + 2a)', 'min([L] ; [c] + 2 · [a])', { L, c: g.c, a }, g.be, 'mm', ['lực lan tỏa 45° đến chân console', 'load spreading at 45° to the root'])
    const Ms = Pl * a; const Mw = Pt * a; const part = []
    if (Pl > 0) {
      const st = named(P.plateFlexure({ t, d: L, Fy: k.Fy, Lb: a }), 'Cánh chìa: uốn trong mặt phẳng cánh', 'Outstanding leg: bending in its plane')
      ctx.check('armStrong', 'plate', st, Ms, [...forces, arm, step('M_{l}', 'P_{l}·a', '[P] · [a]', { P: Pl, a }, Ms, 'kN·m')]); part.push(['M_{l}', Ms, 'M_{cl}', ctx.available(st.Rn, st.phi), 'F11'])
    }
    if (Pt > 0) {
      const f = P.plateFlexure({ t: g.be, d: t, Fy: k.Fy })
      const st = { ...f, label: ['Cánh chìa: uốn theo phương yếu tại chân', 'Outstanding leg: weak-axis bending at the root'], steps: [step('M_{n}', 'M_{p} = F_{y}b_{eff}t^{2}/4', '[Fy] · [b] · [t]^{2} / 4', { Fy: k.Fy, b: g.be, t }, f.Rn, 'kN·m', 'Eq. F11-1')] }
      ctx.check('armWeak', 'plate', st, Mw, [...forces, arm, width, step('M_{t}', 'P_{t}·a', '[P] · [a]', { P: Pt, a }, Mw, 'kN·m')]); part.push(['M_{t}', Mw, 'M_{ct}', ctx.available(st.Rn, st.phi), 'F11'])
    }
    if (H !== 0) {
      const st = H > 0 ? P.tensionYield({ Ag: L * t, Fy: k.Fy }, ['Cánh chìa: chảy dẻo do kéo (gió hút)', 'Outstanding leg: tensile yielding (suction)']) : P.compression({ t, width: L, L: a, K: K_CANTILEVER, Fy: k.Fy }, ['Cánh chìa: nén (gió đẩy)', 'Outstanding leg: compression (pressure)'])
      ctx.check('armAxial', 'plate', st, Math.abs(H), H > 0 ? [] : [arm, given('K', K_CANTILEVER, '', 'Table C-A-7.1', ['công xôn, đầu tự do', 'cantilever with a free tip'])]); part.unshift(['H', Math.abs(H), 'P_{c}', ctx.available(st.Rn, st.phi), st.clause])
    }
    const V = Math.hypot(Pl, Pt)
    if (V > 0) ctx.check('armShear', 'plate', P.shearYield({ Agv: (Pt > 0 ? g.be : L) * t, Fy: k.Fy }, ['Cánh chìa: chảy dẻo do cắt tại chân', 'Outstanding leg: shear yielding at the root']), V, [...forces, ...(Pt > 0 ? [arm, width] : []), step('V_{r}', '√(P_{l}^{2} + P_{t}^{2})', '√([a]^{2} + [b]^{2})', { a: Pl, b: Pt }, V, 'kN'), step('A_{gv}', Pt > 0 ? 'b_{eff}·t' : 'L·t', '[b] · [t]', { b: Pt > 0 ? g.be : L, t }, (Pt > 0 ? g.be : L) * t, 'mm²')])
    if (part.length > 1) {
      const u = part.reduce((x, p) => x + p[1] / p[3], 0); const vars = Object.fromEntries(part.flatMap((p, q) => [[`r${q}`, p[1]], [`c${q}`, p[3]]]))
      ctx.interaction('arm', 'plate', ['Cánh chìa: lực dọc và uốn đồng thời', 'Outstanding leg: axial force and bending together'], u, [...part.map(p => given(p[2], p[3], p[0] === 'H' ? 'kN' : 'kN·m', p[4], ['khả năng ở kiểm tra riêng phía trên', 'available strength of the separate check above'])),
        step(['Tỉ số', 'Ratio'], part.map(p => `${p[0]}/${p[2]}`).join(' + '), part.map((p, q) => `[r${q}] / [c${q}]`).join(' + '), vars, u, '', 'H1')], 'H1')
      ctx.note('Tương tác của cánh chìa lấy tổng tuyến tính các tỉ số, an toàn hơn Eq. H1-1a và H1-1b.', 'The interaction of the outstanding leg is the linear sum of the ratios, on the safe side of Eq. H1-1a and H1-1b.')
    }

    // ---- attachment to the support ----
    let Tsum = 0; let lever = null; let couple = null; let coupleSteps = []
    if (g.bolted) {
      const b = B.bolt(i.bolt, i.edition); pretensionNote(ctx, i.bolt); const h = holes(i, b); const n = g.n; const pts = g.us.map(u => [0, u]); const leg = legOf(g); const { ev, end, toe } = leg; const R = V
      // moment of the whole bracket about the bolt line, per sense of P_t; the edge that bears gives the lever z
      const lines = senses.map(q => { const m = Ht * ev + q * Pt * e; const zs = leg.bear(m); return { q, m, zs, T: Ht + Math.abs(m) / zs.value } }); const line = lines.reduce((x, y) => (y.T > x.T ? y : x))
      Tsum = line.T; couple = lines.reduce((x, y) => (Math.abs(y.m) / y.zs.value > Math.abs(x.m) / x.zs.value ? y : x))
      const sign = q => (q > 0 ? '+' : '−'); const evStep = step('e_{v}', 'g − t/2', '[g] − [t] / 2', { g: g.gauge, t }, ev, 'mm', ['từ giữa cánh chìa đến hàng bu lông', 'middle of the outstanding leg to the bolt line'])
      const lineSteps = x => [evStep, step('M_{b}', `H_{t}e_{v} ${sign(x.q)} P_{t}e_{out}`, `[H] · [ev] ${sign(x.q)} [Pt] · [e]`, { H: Ht, ev, Pt, e }, x.m, 'kN·m', ['mô men quanh hàng bu lông, dương khi mép cánh tì; bỏ qua lực đẩy H < 0', 'moment about the bolt line, positive when the toe bears; pressure H < 0 is left out']), x.zs]
      coupleSteps = lineSteps(couple)
      // in-plane forces on the group: P_t across the line through its centroid, P_l along it at e_v = g − t/2 from the line
      const classes = senses.map(q => ({ Px: q * Pt, Py: Pl, M: -ev * Pl })); const elastic = classes.map(c => B.elasticGroup(pts, c)); const el = elastic.reduce((x, y) => (y.max > x.max ? y : x))
      const alongSlot = (h.U || h.V) && elastic.some(q => q.forces.some(f => Math.abs(h.U ? f[1] : f[0]) > 1e-9 * Math.max(1, R)))
      if (R > 0) {
        const lc = Math.min(end - h.hu / 2, g.pitch - h.hu, toe - h.hv / 2)
        const one = oneBolt(ctx, b, [{ tag: 'a', lc, t, Fu: k.Fu, slot: true }, { tag: 's', lc: g.pitch - b.dh, t: g.ts, Fu: s.Fu }])
        const all = classes.map(c => B.eccentricBolts(ctx, pts, c, one, i.analysis, Pl > 0 ? undefined : ['Nhóm bu lông chịu cắt', 'Bolt group in shear'])); const worst = all.reduce((x, y) => (y.Rn < x.Rn ? y : x))
        ctx.check('boltGroup', 'bolts', worst, R, [...forces, step('R', '√(P_{l}^{2} + P_{t}^{2})', '√([a]^{2} + [b]^{2})', { a: Pl, b: Pt }, R, 'kN'), ...(Pl > 0 ? [evStep] : [])])
        if (alongSlot && b.type !== 'SLIP') ctx.review('slot', 'bolts', ['Lực theo phương lỗ ô van', 'Force along the slots'], ['Bu lông có thành phần lực cắt theo phương ô van: ép mặt không truyền được lực này (J3.2). Dùng liên kết chống trượt (slip-critical), vòng đệm bản răng cưa đã thử nghiệm, hoặc hàn tại hiện trường sau khi chỉnh (AISC Design Guide 22, mục 9.5); kiểm tra cắt và ép mặt bên trên chỉ đúng sau khi đã khóa trượt.', 'The bolts carry a shear component along the slots, which bearing cannot transfer (J3.2). Use a slip-critical joint, tested serrated plate washers, or a field weld after adjustment (AISC Design Guide 22, Section 9.5); the shear and bearing check above holds only once slip is prevented.'])
        if (b.type === 'SLIP') {
          const Tavg = Tsum / n; const sl = B.boltSlip(ctx, b, 1, Tavg, alongSlot)
          if (!sl) ctx.review('slip', 'bolts', ['Trượt', 'Slip'], ['Cấp bu lông này không có lực siết trước theo Table J3.1M.', 'This bolt grade has no pretension in Table J3.1M.'])
          else ctx.check('slip', 'bolts', limit(['Trượt của nhóm bu lông', 'Slip of the bolt group'], sl.Rn * worst.C, sl.phi, 'kN', 'J3.8', [...sl.steps, step('R_{n}', 'C·r_{n}', '[C] · [r]', { C: worst.C, r: sl.Rn }, sl.Rn * worst.C, 'kN', 'J3.8')]), R, Tavg > 0 ? [...lineSteps(line), step('T', '(H_{t} + |M_{b}|/z)/n', '([H] + [M] / [z]) / [n]', { H: Ht, M: Math.abs(line.m), z: line.zs.value, n }, Tavg, 'kN', ['lực kéo trung bình một bu lông (J3.9)', 'mean tension of one bolt (J3.9)'])] : [])
        }
      }
      // tension of one bolt: N_b = its share of H and of P_l·e (linear along the line), acting in the outstanding leg; the moment
      // N_b·e_v ± P_t·e/n about the bolt line is balanced by bearing of the toe or heel, which adds |M_1|/z
      const I = g.us.reduce((x, u) => x + u * u, 0); const top = Math.max(...g.us); const Nb = Ht / n + (I > 0 ? Pl * e * top / I : 0)
      const ones = senses.map(q => { const m = Nb * ev + q * Pt * e / n; const zs = leg.bear(m); return { q, m, zs, T: Nb + Math.abs(m) / zs.value } }); const o = ones.reduce((x, y) => (y.T > x.T ? y : x)); const Tb = o.T
      if (Tb > 0) {
        const lead = [...forces, step('N_{b}', 'H_{t}/n + P_{l}e_{out}u_{max}/Σu^{2}', '[H] / [n] + [Pl] · [e] · [u] / [I]', { H: Ht, n, Pl, e, u: top, I: I || 1 }, Nb, 'kN', 'AISC Manual Part 7'), evStep]
        const oneSteps = x => [step('M_{1}', `N_{b}e_{v} ${sign(x.q)} P_{t}e_{out}/n`, `[N] · [ev] ${sign(x.q)} [Pt] · [e] / [n]`, { N: Nb, ev, Pt, e, n }, x.m, 'kN·m', ['mô men quanh hàng bu lông ứng với một bu lông', 'moment about the bolt line for one bolt'])]
        const tensionLead = [...lead, ...oneSteps(o), o.zs, step('T_{b}', 'N_{b} + |M_{1}|/z', '[N] + [M] / [z]', { N: Nb, M: Math.abs(o.m), z: o.zs.value }, Tb, 'kN', ['kể cả lực ép ở mép tì', 'with the bearing force at the edge']), given('V_{b}', el.max, 'kN', '', ['lực cắt lớn nhất của một bu lông, phương pháp đàn hồi', 'largest shear of one bolt, elastic method'])]
        const st = B.boltTensionWithShear(ctx, b, el.max); ctx.check('boltTension', 'bolts', st, Tb, tensionLead)
        const Bv = Math.max(1, ctx.available(st.Rn, st.phi))
        // the leg takes P_t·e at the root (heel bearing or not) and M_1 at the bolt line
        const w = ones.reduce((x, y) => (Math.abs(y.m) > Math.abs(x.m) ? y : x)); const Mleg = Math.max(Math.abs(w.m), Pt * e / n)
        const legLead = [...lead, ...oneSteps(w), step('M_{r}', 'max(|M_{1}|; P_{t}e_{out}/n)', 'max([M] ; [Pt] · [e] / [n])', { M: Math.abs(w.m), Pt, e, n }, Mleg, 'kN·m', ['sống thép góc xoay tự do: cánh liên kết nhận toàn bộ mô men', 'the heel is free to rotate: the attached leg takes the whole moment'])]
        plateAtBolts(ctx, ['legBend', 'legNet'], 'plate', { M: Mleg, p: leg.p, pf: 'min(L/n; s/2 + l_{e}; s; 2(g − t))', t, Fy: k.Fy, Fu: k.Fu, dh: h.hu }, legLead, [['Cánh liên kết: chảy dẻo do uốn tại hàng bu lông', 'Attached leg: flexural yielding at the bolt line'], ['Cánh liên kết: phá hoại do uốn tại tiết diện thực', 'Attached leg: flexural rupture of the net section']])
        if (g.flange) {
          const f = g.s; const bs = g.along ? g.gauge - t / 2 - f.tw / 2 : top - f.tw / 2; const as = g.along ? Math.min(f.bf / 2 - (g.gauge - t / 2), toe) : Math.min(f.bf / 2 - top, end); const ps = g.along ? Math.min(g.pitch, 2 * bs) : Math.min(ba, 2 * bs)
          P.checkPrying(ctx, 'pryingSupport', 'support', { T: Tb, B: Bv, b: bs, a: Math.max(as, 0), p: ps, t: f.tf, Fu: f.Fu, d: b.d, dh: b.dh }, [...tensionLead, given('b', bs, 'mm', 'AISC Manual Part 9', g.along ? 'g − t/2 − t_{w}/2' : 'u_{max} − t_{w}/2'), given('p', ps, 'mm', 'AISC Manual Part 9', g.along ? 'min(s; 2b)' : 'min(b_{a}; 2b)')], ['Cánh cấu kiện đỡ: lực bẩy', 'Supporting flange: prying'])
          // bracket along the web: the toe presses on the same side of the web, so the flange has the moment M_1 at the bolt line as well
          if (g.along) plateAtBolts(ctx, ['flangeBend', 'flangeNet'], 'support', { M: Mleg, p: ps, pf: 'min(s; 2b)', t: f.tf, Fy: f.Fy, Fu: f.Fu, dh: b.dh }, legLead, [['Cánh cấu kiện đỡ: chảy dẻo do uốn tại hàng bu lông', 'Supporting flange: flexural yielding at the bolt line'], ['Cánh cấu kiện đỡ: phá hoại do uốn tại tiết diện thực', 'Supporting flange: flexural rupture of the net section']])
        }
      }
      // ruptures of the attached leg by the in-plane forces: along the bolt line, across it when P_t pulls the leg off the bolts towards the toe
      const pulls = Pt > 0 && senses.includes(-1); const du = h.hu + 2; const dv = h.hv + 2; const net = L - n * du; const run1 = (n - 1) * g.pitch
      const Rstep = step('R', '√(P_{l}^{2} + P_{t}^{2})', '√([a]^{2} + [b]^{2})', { a: Pl, b: Pt }, R, 'kN')
      const netStep = step('L_{n}', 'L − n(d_{u} + 2)', '[L] − [n] · ([d] + 2)', { L, n, d: h.hu }, net, 'mm', 'B4.3b')
      if (Pl > 0) ctx.check('legShear', 'plate', P.shearRupture({ Anv: net * t, Fu: k.Fu }, ['Cánh liên kết: phá hoại do cắt dọc hàng bu lông', 'Attached leg: shear rupture along the bolt line']), R, [...forces, Rstep, netStep, step('A_{nv}', 'L_{n}t', '[L] · [t]', { L: net, t }, net * t, 'mm²')])
      if (pulls) ctx.check('legTension', 'plate', P.tensionRupture({ An: Math.max(0, net * t), Fu: k.Fu }, ['Cánh liên kết: phá hoại do kéo tại hàng bu lông', 'Attached leg: tensile rupture at the bolt line']), Pt, [...forces, netStep, step('A_{n}', 'L_{n}t', 'max(0 ; [L] · [t])', { L: net, t }, Math.max(0, net * t), 'mm²')])
      if (Pl > 0 || pulls) {
        const path = (tag, gv, nv, nt) => ({ tag, Agv: gv * t, Anv: nv * t, Ant: nt * t })
        const paths = [...(Pl > 0 ? [path(['khối: cắt dọc hàng bu lông ra mép đầu, kéo ra mép cánh', 'block: shear along the bolt line to the end, tension to the toe'], run1 + end, run1 + end - (n - 0.5) * du, toe - dv / 2)] : []),
          ...(pulls ? [path(['khối: cắt hai bên ra mép cánh, kéo giữa các bu lông', 'block: shear on two sides to the toe, tension between the bolts'], 2 * toe, 2 * (toe - dv / 2), run1 - (n - 1) * du), path(['khối: cắt một bên ra mép cánh, kéo đến mép đầu', 'block: shear on one side to the toe, tension to the end'], toe, toe - dv / 2, run1 + end - (n - 0.5) * du)] : [])]
          .map(x => ({ ...x, st: P.blockShear({ ...x, Fy: k.Fy, Fu: k.Fu }, ['Cánh liên kết: phá hoại khối (block shear)', 'Attached leg: block shear rupture']) })).reduce((x, y) => (y.st.Rn < x.st.Rn ? y : x))
        ctx.check('legBlock', 'plate', paths.st, R, [...forces, Rstep, given('t', t, 'mm', '', paths.tag)])
      }
      B.boltRules(ctx, b, { pitch: g.pitch, t, edges: { u: [['Cánh liên kết: mép đầu', 'Attached leg: end distance'], end], v: [['Cánh liên kết: mép cánh', 'Attached leg: toe distance'], toe] } })
      if (h.U || h.V) {
        ctx.rule('slotEdge', ['Mép theo phương ô van, gồm C_{2}', 'Edge distance in the slot direction, with C_{2}'], h.U ? end : toe, B.minEdge(b.d) + slotIncrement(b.d, i.bolt.hole), 'min', 'Table J3.4M, J3.5M')
        ctx.note('Lỗ ô van chỉ ở cánh liên kết của thép góc; kết cấu đỡ khoan lỗ tiêu chuẩn. Ô van dài cần vòng đệm bản dày ít nhất 8 mm phủ kín lỗ (J3.2). Liên kết ép mặt chỉ được có lực vuông góc ô van (J3.2).', 'Slots are in the attached leg of the angle only; the support has standard holes. Long slots need plate washers at least 8 mm thick that cover the slot (J3.2). A bearing-type joint may carry force only across the slots (J3.2).')
      }
    } else {
      // elastic weld group in the support face (x = v, y = u): forces at the centroid from the load at (x_l, L/2, e_out)
      const seg = weldLines(g); const grp = W.lineGroup(seg); const rx = (g.angle ? t / 2 : 0) - grp.x
      const runs = senses.map(q => ({ q, r: W.elasticWeld(seg, { Px: q * Pt, Py: Pl, Pz: H, T: rx * Pl, Mx: -e * Pl, My: rx * H - e * q * Pt }) })); const { q, r } = runs.reduce((x, y) => (y.r.f > x.r.f ? y : x))
      const lead = [...forces, ...(g.angle ? [given('x_{H}', -rx, 'mm', '', ['từ đường lực đến trọng tâm nhóm hàn', 'load line to the centroid of the welds'])] : []),
        ...(Pl > 0 ? [step('M_{v}', 'P_{l}·e_{out}', '[P] · [e]', { P: Pl, e }, Pl * e, 'kN·m', ['quanh trục vuông góc đường chân', 'about the axis across the root line']), ...(g.angle ? [step('T', 'P_{l}·x_{H}', '[P] · [x]', { P: Pl, x: -rx }, -rx * Pl, 'kN·m', ['xoắn trong mặt đỡ', 'twist in the support face'])] : [])] : []),
        ...(Pt > 0 || (g.angle && H !== 0) ? [step('M_{u}', 'P_{t}·e_{out} + H·x_{H}', '[P] · [e] + [H] · [x]', { P: q * Pt, e, H, x: -rx }, e * q * Pt - rx * H, 'kN·m', ['quanh đường chân, dương khi kéo phía sống', 'about the root line, positive for tension at the heel'])] : []), ...W.elasticSteps(r)]
      ctx.check('weld', 'welds', W.filletUnit({ w: i.weld.w, Fexx: i.weld.Fexx }, g.angle ? ['Hàn cánh liên kết: mép cánh và hai đầu, phương pháp đàn hồi', 'Attached leg fillets: toe and both ends, elastic method'] : ['Hàn bản vào kết cấu đỡ, hai phía, phương pháp đàn hồi', 'Plate to support fillets, both sides, elastic method']), r.f, lead)
      const sides = g.angle ? 1 : 2
      ctx.check('weldBase', 'plate', W.weldBase({ t, Fu: k.Fu, L: 1 }, ['Console cạnh đường hàn', 'Bracket at the weld']), sides * r.f, [step('r', 'n·f_{r}', '[n] · [f]', { n: sides, f: r.f }, sides * r.f, 'N/mm')])
      ctx.check('weldSupport', 'support', W.weldBase({ t: g.ts, Fu: s.Fu, L: 1 }, ['Kết cấu đỡ cạnh đường hàn', 'Support at the weld']), r.f, [given('f_{r}', r.f, 'N/mm')])
      W.filletRules(ctx, 'weld', ['Đường hàn console', 'Bracket weld'], { w: i.weld.w, thinner: Math.min(t, g.ts), edge: g.angle ? t : null, length: g.angle ? Math.min(L, ba) : L })
      if (!g.angle) ctx.note('Hai đường hàn của bản lấy cách nhau t; mô men quanh đường chân do ngẫu lực của hai đường hàn chịu.', 'The two fillets of the plate are taken t apart; the moment about the root line is carried by the couple of the two welds.')
      lever = g.angle ? 2 * ba / 3 : null
    }

    // ---- supporting member ----
    if (g.flange) {
      const f = { ...g.s }; if (couple) lever = couple.zs.value; const Mlong = g.along ? Pl * e : couple ? Math.abs(couple.m) : Pt * e; const z = g.along ? 2 * L / 3 : lever; const lb = g.along ? (Mlong > 0 ? L / 3 : L) : t
      if (Mlong > 0 && !z) ctx.review('supportMoment', 'support', ['Cánh cấu kiện đỡ chịu mô men của bản hàn ngang cánh', 'Supporting flange under the moment of a plate across it'], ['Bản hàn ngang cánh truyền mô men quanh đường chân vào cánh không có sườn: J10 không có công thức cho trường hợp này. Bố trí sườn ngang thẳng hàng với bản hoặc kiểm tra riêng.', 'A plate welded across the flange delivers a moment about its root line to an unstiffened flange: J10 has no equation for this case. Provide a transverse stiffener in line with the plate or check it separately.'])
      const PM = Mlong > 0 && z ? Mlong / z : 0; const lead = [...(PM > 0 ? [...(g.along ? [] : coupleSteps), step('P_{M}', g.along ? 'M/(2L/3)' : couple ? '|M_{b}|/z' : 'M/z', '[M] / [z]', { M: Mlong, z }, PM, 'kN', g.along ? ['ngẫu lực của mô men P_{l}e_{out}, ứng suất tam giác trên L', 'couple of the moment P_{l}e_{out}, triangular stress over L'] : couple ? ['lực ép ở mép tì của cánh liên kết', 'bearing force at the edge of the attached leg'] : ['ngẫu lực của mô men P_{t}e_{out}', 'couple of the moment P_{t}e_{out}'])] : []), given('l_{b}', lb, 'mm', 'J10.2', g.along ? (Mlong > 0 ? 'L/3' : 'L') : 't')]
      const both = PM + Math.abs(H)
      if (both > 0) ctx.check('supportWeb', 'support', named(P.webYielding(f, { lb, end: s.end }), 'Bụng cấu kiện đỡ: chảy dẻo cục bộ', 'Supporting web: local yielding'), both, [...lead, step('P_{f}', 'P_{M} + |H|', '[a] + [b]', { a: PM, b: Math.abs(H) }, both, 'kN')])
      if (PM + Hc > 0) ctx.check('supportCrippling', 'support', named(P.webCrippling(f, { lb, end: s.end }), 'Bụng cấu kiện đỡ: bẹp cục bộ (phía nén)', 'Supporting web: local crippling (compression side)'), PM + Hc, [...lead, step('P_{c}', 'P_{M} + H_{c}', '[a] + [b]', { a: PM, b: Hc }, PM + Hc, 'kN', ['H_{c}: gió đẩy', 'H_{c}: wind pressure'])])
      if (!g.bolted && PM + Ht > 0) {
        const across = g.along ? (g.angle ? ba : t) : L
        if (across < 0.15 * f.bf) ctx.note('Bề rộng truyền lực ngang cánh cấu kiện đỡ nhỏ hơn 0,15b_{f}: không cần kiểm tra uốn cục bộ của cánh (J10.1).', 'The loaded width across the supporting flange is less than 0.15b_{f}: flange local bending need not be checked (J10.1).')
        else ctx.check('supportFlange', 'support', named(P.flangeBending(f, { end: s.end }), 'Cánh cấu kiện đỡ: uốn cục bộ (phía kéo)', 'Supporting flange: local bending (tension side)'), PM + Ht, [...lead.slice(0, -1), step('P_{t}', 'P_{M} + H_{t}', '[a] + [b]', { a: PM, b: Ht }, PM + Ht, 'kN', ['H_{t}: gió hút', 'H_{t}: wind suction'])])
      }
      const twist = (g.along ? Pt : Pl) * e
      if (twist > 0) ctx.review('supportTwist', 'support', ['Bụng cấu kiện đỡ: uốn ngoài mặt phẳng do cánh bị vặn', 'Supporting web: out-of-plane bending from twist of the flange'], [`Mô men ${g.along ? 'P_{t}' : 'P_{l}'}e_{out} = ${comma(twist / 1e6)} kN·m quanh trục cấu kiện đỡ vặn cánh quanh bụng: bụng chịu uốn ngoài mặt phẳng, J10 không bao gồm. Bố trí sườn sau console và kiểm tra sườn, hoặc kiểm tra riêng uốn của bụng cùng với xoắn của cấu kiện (AISC Design Guide 22, mục 9.5 yêu cầu cấu tạo kết cấu đỡ chịu được uốn cục bộ do neo mặt dựng).`, `The moment ${g.along ? 'P_{t}' : 'P_{l}'}e_{out} = ${(twist / 1e6).toFixed(2)} kN·m about the axis of the supporting member twists the flange about the web: the web bends out of its plane, which J10 does not cover. Provide a stiffener behind the bracket and check it, or check the web bending separately together with the torsion of the member (AISC Design Guide 22, Section 9.5 requires the supporting structure to be detailed for the localized bending from curtain wall anchors).`])
    } else ctx.review('supportLocal', 'support', ['Uốn cục bộ của phần đỡ', 'Local bending of the supporting part'], ['Bụng hoặc bản đỡ chịu lực và mô men của console như một tấm: AISC 360 J10 không áp dụng. Kiểm tra bằng đường chảy dẻo hoặc bố trí sườn sau console; khi đã có sườn, kiểm tra sườn và đường hàn của nó riêng.', 'A web or plate takes the force and moment of the bracket as a plate in bending: AISC 360 J10 does not apply. Check it by yield lines or provide a stiffener behind the bracket; where a stiffener exists, check it and its welds separately.'])

    // ---- torque on the supporting member: reported, not checked ----
    const arm0 = e + g.x0; const torque = Math.abs(Wd) * arm0; const kNm = v => v / 1e6
    if (torque > 0) {
      const vi = `W(e_{out} + x_{0}) = ${comma(Math.abs(Wd) / 1e3)} kN × ${comma(arm0 / 1e3, 3)} m = ${comma(kNm(torque))} kN·m`; const en = `W(e_{out} + x_{0}) = ${(Math.abs(Wd) / 1e3).toFixed(2)} kN × ${(arm0 / 1e3).toFixed(3)} m = ${kNm(torque).toFixed(2)} kN·m`
      if (g.vertical) ctx.note(`Mô men uốn yêu cầu trên cột đỡ do một console: M_{r} = ${vi} (x_{0} = d/2). Không kiểm tra ở đây; lực E còn gây xoắn cột E(e_{out} + x_{0}).`, `Required bending moment on the supporting column from one bracket: M_{r} = ${en} (x_{0} = d/2). Not checked here; E also twists the column by E(e_{out} + x_{0}).`)
      else ctx.note(`Mô men xoắn yêu cầu trên dầm đỡ do một console: T_{r} = ${vi} (x_{0}: từ mặt đỡ đến tâm cắt). Không kiểm tra ở đây: thiết kế dầm biên chịu xoắn hoặc bố trí thanh chống xoắn, dầm phụ theo AISC Design Guide 22, mục 6.3; H đặt lệch cao độ tâm cắt gây thêm mô men xoắn.`, `Required torque on the supporting beam from one bracket: T_{r} = ${en} (x_{0}: support face to the shear centre). Not checked here: design the spandrel for torsion or provide kickers or roll beams as in AISC Design Guide 22, Section 6.3; H applied above or below the shear centre adds torque.`)
    }

    // ---- tip deflection under the service dead load ----
    const Ws = i.serv.W * 1e3; const I = horiz ? g.be * t ** 3 / 12 : t * L ** 3 / 12; const d1 = Ws * a ** 3 / (3 * ES * I); const turn = legRotation(g, Ws); const d2 = turn ? turn.theta * e : 0; const dz = d1 + d2; const ratio = dz / i.serv.limit
    ctx.interaction('deflection', 'plate', ['Độ võng đầu console dưới W_{s}', 'Tip deflection under W_{s}'], ratio, [arm, ...(horiz ? [width] : []),
      step('I', horiz ? 'b_{eff}t^{3}/12' : 'tL^{3}/12', horiz ? '[b] · [t]^{3} / 12' : '[t] · [L]^{3} / 12', { b: g.be, t, L }, I, 'mm⁴'),
      step('δ_{1}', 'W_{s}a^{3}/(3EI)', '[W] · [a]^{3} / (3 · [E] · [I])', { W: Ws, a, E: ES, I }, d1, 'mm', ['công xôn đàn hồi ngàm tại chân', 'elastic cantilever fixed at the root']),
      ...(turn ? [...turn.steps, step('δ_{2}', 'θe_{out}', '[th] / 1000 · [e]', { th: 1000 * turn.theta, e }, d2, 'mm', ['do cánh liên kết xoay, AISC Design Guide 22, Ví dụ 7.5', 'from rotation of the attached leg, AISC Design Guide 22, Example 7.5'])] : []),
      step('δ', 'δ_{1} + δ_{2}', '[a] + [b]', { a: d1, b: d2 }, dz, 'mm'), step(['Tỉ số', 'Ratio'], 'δ/δ_{lim}', '[d] / [l]', { d: dz, l: i.serv.limit }, ratio, '', 'L3')], 'L3')

    ctx.note('Độ võng gồm uốn của cánh chìa và góc xoay của cánh liên kết do uốn. Chưa kể: góc xoay của cấu kiện đỡ (xoắn dầm biên), trượt bu lông trong lỗ ô van, biến dạng cắt.', 'The deflection is that of the outstanding leg and of the bending rotation of the attached leg. Not included: rotation of the supporting member (twist of the spandrel), bolt slip in the slots, shear deformation.')
    if (g.angle && !g.bolted && !horiz) ctx.note('Cánh chìa thẳng đứng, cánh liên kết hàn ở hai đầu: góc xoay của cánh liên kết được bỏ qua vì hai đường hàn đầu giữ trực tiếp sống thép góc.', 'Vertical outstanding leg with the attached leg welded at both ends: rotation of the attached leg is neglected, because the end welds hold the heel directly.')
    if (g.bolted) ctx.note('Bu lông và cánh liên kết: đầu cánh chìa tự do nên không có gì giữ sống thép góc chống xoay. Toàn bộ mô men quanh hàng bu lông, H(g − t/2) và P_{t}e_{out}, do cánh liên kết chịu; lực ép tại mép tì cộng vào lực kéo bu lông. Gió đẩy có lợi được bỏ qua. Không kiểm tra: ép mặt của mép cánh lên kết cấu đỡ, tương tác uốn ngoài mặt phẳng với cắt trong mặt phẳng của cánh liên kết, góc bo của thép góc, khoảng hở cho vòng đệm và cờ lê.', 'Bolts and attached leg: the tip of the outstanding leg is free, so nothing holds the heel of the angle against rotation. The attached leg takes the whole moment about the bolt line, H(g − t/2) and P_{t}e_{out}, and the bearing force at the edge adds to the bolt tension. Relief by wind pressure is left out. Not checked: bearing of the leg edge on the support, interaction of the out-of-plane bending with the in-plane shear of the attached leg, the fillet of the angle, clearance for washers and wrenches.')
    ctx.note('Không gồm trong phép tính này: chuyển vị nhiệt và độ lệch tầng (neo trượt phải cho phép chuyển vị, AISC Design Guide 22, mục 9.3.2 và 9.5), mỏi do gió lặp (AISC 360 Appendix 3), cháy, ăn mòn và cách ly thép với nhôm, dung sai lắp dựng, liên kết phía mặt dựng trên cánh chìa. Lực E lấy theo tiêu chuẩn tải trọng cho cấu kiện phi kết cấu.', 'Not part of this calculation: thermal movement and story drift (movable anchors have to allow them, AISC Design Guide 22, Sections 9.3.2 and 9.5), fatigue under repeated wind (AISC 360 Appendix 3), fire, corrosion and separation of steel from aluminium, erection tolerances, the fixing of the facade on the outstanding leg. E comes from the loading standard for nonstructural components.')
    return { torque, lever: arm0, Tsum }
  },
  figure(i, r, vi) {
    const g = layout(i); const f = F.canvas(760, 380); const { t, L, ba, e, out } = g
    // section across the root line: support on the left, x outwards, v down the page (up for a leg above the outstanding leg)
    const dir = g.up ? -1 : 1; const lo = g.angle ? Math.min(0, dir * ba) : -t / 2; const hi = g.angle ? Math.max(0, dir * ba) : t / 2; const m = 50; const body = g.angle ? ba : 60
    const k = fit(g.ts + out + 60, hi - lo + 2 * m, 300, 230); const v = f.view(120, 60 - (lo - m) * k, k); const mid = g.angle ? dir * t / 2 : 0
    v.rect(-g.ts, lo - m, g.ts, hi - lo + 2 * m, F.LIGHT)
    if (g.angle) { v.rect(0, lo, t, ba, F.PLATE); v.rect(0, dir > 0 ? 0 : -t, out, t, F.PLATE) } else v.rect(0, -t / 2, out, t, F.PLATE)
    if (g.bolted) v.line(-g.ts - 8 / k, dir * g.gauge, t + 10 / k, dir * g.gauge, F.BOLT, 4)
    else if (g.angle) v.line(t, dir * ba, t + 6 / k, dir * ba, F.WELD, 4)
    else for (const q of [-1, 1]) v.line(0, q * t / 2, 6 / k, q * t / 2, F.WELD, 4)
    // P_t at e_out (W for a horizontal leg, E for a vertical one) and H along the leg; a force normal to the section is a crossed circle
    const quake = (i.cases ?? []).some(c => Number.isFinite(c?.E) && c.E !== 0)
    if (g.horiz || quake) { v.line(e, mid - 46 / k, e, mid - 6 / k, F.WELD, 2); v.text(e + 10 / k, mid - 34 / k, g.horiz ? 'W' : 'E', { fill: F.WELD }) }
    if (!g.horiz || quake) {
      const q = 7 / k; const h = q * Math.SQRT1_2; v.circle(e, mid, q, '#ffffff'); v.line(e - h, mid - h, e + h, mid + h, F.WELD, 2); v.line(e - h, mid + h, e + h, mid - h, F.WELD, 2)
      v.text(e, mid + 22 / k, g.horiz ? 'E' : 'W', { fill: F.WELD })
    }
    v.line(out + 8 / k, mid, out + 44 / k, mid, F.WELD, 2); v.text(out + 54 / k, mid + 4 / k, 'H', { fill: F.WELD })
    if (dir > 0) v.dimH(mid - 58 / k, 0, e, `e_{out} = ${show(e)}`, -1); else v.dimH(mid + 26 / k, 0, e, `e_{out} = ${show(e)}`)
    v.dimH(dir > 0 ? hi + 22 / k : lo - 22 / k, 0, out, `b_{o} = ${show(out)}`, dir)
    if (g.angle) v.dimV(out + 76 / k, lo, hi, `b_{a} = ${show(ba)}`)
    if (g.bolted) v.dimV(-g.ts - 16 / k, Math.min(0, dir * g.gauge), Math.max(0, dir * g.gauge), `g = ${show(g.gauge)}`, -1)
    f.text(190, 372, vi ? 'Mặt cắt ngang đường chân console' : 'Section across the root line')
    // view on the support face: u to the right, v down the page
    const K = fit(L + 60, body + 60, 280, 200); const q = f.view(450, 150, K); const y0 = g.angle ? 0 : body / 2
    q.rect(-30, -30, L + 60, body + 60, F.LIGHT)
    if (g.angle) q.rect(0, 0, L, ba, F.PLATE); q.rect(0, g.angle ? 0 : y0 - t / 2, L, t, F.PLATE, { 'fill-opacity': 0.6 })
    if (g.bolted) {
      const slot = i.bolt?.hole === 'LSL' ? 2.5 * g.d : i.bolt?.hole === 'SSL' ? 1.4 * g.d : 0
      for (const u of g.us) { if (slot) { const [a, b] = i.slot === 'V' ? [0, slot / 2] : [slot / 2, 0]; q.line(L / 2 + u - a, g.gauge - b, L / 2 + u + a, g.gauge + b, F.MUTED, Math.max(3, (g.d + 2) * K), { 'stroke-linecap': 'round', 'stroke-opacity': 0.45 }) } q.bolt(L / 2 + u, g.gauge, g.d) }
      if (g.n > 1) q.dimH(body + 40 / K, L / 2 + g.us[0], L / 2 + g.us[g.n - 1], `${g.n - 1} × s ${show(g.pitch)}`)
    } else for (const [a, b, c, d] of weldLines(g)) q.line(b, y0 + a, d, y0 + c, F.WELD, 4)
    q.dimH(-30 - 10 / K, 0, L, `L = ${show(L)}`, -1)
    f.text(450 + L * K / 2, 372, vi ? 'Nhìn vào mặt đỡ' : 'View on the support face')
    const lines = [g.angle ? `${vi ? 'Thép góc' : 'Angle'} L${show(ba)} × ${show(out)} × ${show(t)}, L = ${show(L)}` : `${vi ? 'Bản' : 'Plate'} ${show(out)} × ${show(L)} × ${show(t)}`,
      g.bolted ? `${g.n} × M${g.d}${i.bolt?.grade ? `, ${i.bolt.grade}` : ''}` : `${vi ? 'Hàn góc' : 'Fillet'} w = ${show(g.w)} (${vi ? 'đường đỏ' : 'red lines'})`,
      g.flange ? `${vi ? 'Cánh đỡ' : 'Supporting flange'} t_{f} = ${show(g.ts)}` : `${vi ? 'Phần đỡ dày' : 'Support thickness'} ${show(g.ts)}`,
      g.horiz ? (vi ? 'Cánh chìa nằm ngang' : 'Horizontal outstanding leg') : (vi ? 'Cánh chìa thẳng đứng (hình xoay 90°)' : 'Vertical outstanding leg (figure turned 90°)')]
    lines.forEach((text, n) => f.text(420, 22 + 18 * n, text, { 'text-anchor': 'start' }))
    return f
  },
}

/**
 * 3D model. x outwards from the support face, z up; the root line runs along y (horizontal leg) or z (vertical leg).
 * Built in the axes (n, u, v) of the calculation and turned into place.
 */
export function model3d(input, vi) {
  const i = input ?? {}; const g = layout(i); const s = scene(); const { t, L, ba, out, e } = g
  const dir = g.up ? 1 : -1 // v on z for a horizontal leg: downwards unless the attached leg stands above
  // point (n, u, v) of the bracket to (x, y, z): horizontal leg u = y, v = ±z; vertical leg u = z, v = y
  const at = (n, u, v) => (g.horiz ? [n, u - L / 2, dir * v] : [n, v, u - L / 2])
  const box = (n0, u0, v0, n1, u1, v1, fill) => { const p = at(n0, u0, v0); const q = at(n1, u1, v1); s.box(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2]), Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]), Math.abs(q[2] - p[2]), fill) }
  // supporting member behind x = 0, centred on the bracket; a flange with its web, or a plate
  const f = g.s; const span = Math.max(L, ba, 150) + 180; const v0 = g.angle ? t / 2 : 0
  if (g.flange) {
    // member axis m: z for a column, y for a beam; the web is centred on the outstanding leg
    const [cy, cz] = g.horiz ? [0, dir * v0] : [v0, 0]
    if (g.vertical) { s.box(-f.tf, cy - f.bf / 2, cz - span / 2, f.tf, f.bf, span, F.LIGHT); s.box(-f.d + f.tf, cy - f.tw / 2, cz - span / 2, Math.max(f.d - 2 * f.tf, 1), f.tw, span, F.LIGHT); s.box(-f.d, cy - f.bf / 2, cz - span / 2, f.tf, f.bf, span, F.LIGHT) } else { s.box(-f.tf, cy - span / 2, cz - f.bf / 2, f.tf, span, f.bf, F.LIGHT); s.box(-f.d + f.tf, cy - span / 2, cz - f.tw / 2, Math.max(f.d - 2 * f.tf, 1), span, f.tw, F.LIGHT); s.box(-f.d, cy - span / 2, cz - f.bf / 2, f.tf, span, f.bf, F.LIGHT) }
  } else { const w = Math.max(L, ba) + 200; s.box(-g.ts, -w / 2, -w / 2, g.ts, w, w, F.LIGHT) }
  if (g.angle) { box(0, 0, 0, t, L, ba, F.PLATE); box(0, 0, 0, out, L, t, F.PLATE) } else box(0, 0, -t / 2, out, L, t / 2, F.PLATE)
  if (g.bolted) for (const u of g.us) { const p = at(0, L / 2 + u, g.gauge); bolt3d(s, 'x', p[1], p[2], -g.ts, t, g.d) } else for (const [a, b, c, d] of weldLines(g)) weld3d(s, at(g.angle ? t : 0, b, a), at(g.angle ? t : 0, d, c))
  // loads at e_out in the outstanding leg
  const tip = at(e, L / 2, v0); const far = Math.max(60, 0.6 * out)
  s.line([tip[0], tip[1], tip[2] + far], tip, { color: F.WELD, w: 2 }); s.line(at(out, L / 2, v0), at(out + far, L / 2, v0), { color: F.WELD, w: 2 })
  const edge = at(0, 0, v0); const side = g.horiz ? [0, -55, 0] : [0, 0, -55]
  s.dim(edge, at(e, 0, v0), side, `e_{out} = ${show(e)}`); s.dim(at(out, 0, v0), at(out, L, v0), [far + 30, 0, 0], `L = ${show(L)}`)
  if (g.angle) s.dim(at(0, L, 0), at(0, L, ba), g.horiz ? [0, 50, 0] : [0, 0, 50], `b_{a} = ${show(ba)}`)
  s.legend.push(g.flange ? `${vi ? (g.vertical ? 'Cột đỡ' : 'Dầm đỡ') : g.vertical ? 'Supporting column' : 'Supporting beam'} ${show(f.d)} × ${show(f.bf)} × ${show(f.tf)} × ${show(f.tw)}` : `${vi ? 'Phần đỡ dày' : 'Support thickness'} ${show(g.ts)}`,
    g.angle ? `${vi ? 'Thép góc' : 'Angle'} L${show(ba)} × ${show(out)} × ${show(t)}, L = ${show(L)}` : `${vi ? 'Bản console' : 'Bracket plate'} ${show(out)} × ${show(L)} × ${show(t)}`,
    g.bolted ? `${g.n} M${g.d}${i.bolt?.grade ? ` ${i.bolt.grade}` : ''}, s = ${show(g.pitch)}${i.bolt?.hole && i.bolt.hole !== 'STD' ? (vi ? ', lỗ ô van' : ', slotted holes') : ''}` : `${vi ? 'Đường đỏ: hàn góc' : 'Red lines: fillet welds'} ${show(g.w)}`,
    vi ? `Mũi tên đỏ: W tại e_{out} = ${show(e)} và H` : `Red arrows: W at e_{out} = ${show(e)} and H`)
  return [{ title: vi ? 'Mô hình 3D của console mặt dựng, mm' : '3D model of the facade bracket, mm', scene: s, view: { az: -50, el: 22 } }]
}
