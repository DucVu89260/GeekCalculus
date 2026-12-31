/**
 * Crane rail fastening to a runway girder: bolted rail clips or hook bolts, and the girder under the wheel load.
 *
 * Parts:
 *  1. Clips: side thrust of one wheel on the clips of one side, bolt shear, tension from the overturning of the clip
 *     (J3.6, J3.7), slip (J3.8, J3.9), bearing on the girder flange and on the clip (J3.10), flange bending under the
 *     bolt tension (prying, AISC Manual Part 9). Statics of the clip is the model of this file.
 *  2. Hook bolts: tension of the inclined bolt (J3.6). The bent hook is outside AISC 360 and stays a review item.
 *  3. Girder under the wheel: web local yielding (J10.2) and web local crippling (J10.3) with the wheel load spread
 *     through rail and flange, and the web to flange fillets (J2.4) with the longitudinal shear flow.
 *  4. Twist of the top flange by the rail eccentricity and the side thrust: bending of the web across its thickness, its
 *     effect on the fillets, and bending of the flange beside the web. Statics and elasticity, model of this file.
 *
 * Sources read: AISC 360-10 (J1.10, J2.4, J3, J10.2, J10.3) and AISC Design Guide 7, 2nd edition: 18.7 (hook bolts,
 * clips and clamps, spacing of the attachments), 18.8 (rail joints), Section 19 (rail eccentricity within 0.75t_w),
 * 18.2 and 12.2 (cracks at the web to top flange joint; AISE recommends a full penetration weld there); AISC Design
 * Guide 29 (interaction of axial force and bending of a plate after Neal). Design Guide 7 gives no model for the spread
 * of the wheel load and calls the design of the attachments largely empirical. Secondary source for the 45° spread of
 * the wheel load: D. T. Ricker, "Tips for Avoiding Crane Runway Problems", Engineering Journal, AISC, 4th quarter 1982,
 * which reports it as the rule of AISE Technical Report No. 13 (Ricker himself uses 30°, 3.5 times the depth).
 * AISE/AIST TR 13 and CMAA 70 were not available. Rail sizes: DIN 536 A rails and American crane rails, height and
 * base width as printed in the public tables of two suppliers (ArcelorMittal, Atlantic Track), not checked against
 * DIN 536 or ASTM A759.
 */
import { E, G, given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { pretensionNote } from './shear.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { beam as beam3d, bolt as bolt3d, prism, section, weld as weld3d } from './models3d.mjs'
const { num, zero, pick, tick, show, fit } = F

/** Rail library: [key, name, height h_r, base width b_r], mm. */
export const RAILS = [
  ['A45', 'DIN 536 A45', 55, 125], ['A55', 'DIN 536 A55', 65, 150], ['A65', 'DIN 536 A65', 75, 175], ['A75', 'DIN 536 A75', 85, 200], ['A100', 'DIN 536 A100', 95, 200], ['A120', 'DIN 536 A120', 105, 220], ['A150', 'DIN 536 A150', 150, 220],
  ['CR104', 'CR104', 127, 127], ['CR105', 'CR105', 131.8, 131.8], ['CR135', 'CR135', 146.1, 131.8], ['CR171', 'CR171', 152.4, 152.4], ['CR175', 'CR175', 152.4, 152.4],
].map(([key, name, h, b]) => ({ key, name, h, b }))
export const railValues = key => { const r = RAILS.find(k => k.key === key); return r ? { 'rail.h': r.h, 'rail.b': r.b } : null }

/** Web width of the schematic rail outline, as a part of the base width. */
const WEB = 0.2
const DG7 = section => `AISC Design Guide 7, ${section}`
const AISE = ['AISE TR 13 theo Ricker (1982), nguồn thứ cấp', 'AISE TR 13 after Ricker (1982), secondary source']
const INTERACTION = ['AISC Design Guide 29, tương tác dẻo theo Neal', 'AISC Design Guide 29, plastic interaction after Neal']
const MODEL = ['tĩnh học, mô hình của phần mềm', 'statics, model of this software']
const F11 = 'F11.1'
const isClip = f => f.fix !== 'HOOK'; const isHook = f => f.fix === 'HOOK'
const two = f => isClip(f) && f.clip?.nb > 1
const fillet = f => f.girder?.make === 'FILLET'
const built = i => i.girder.make !== 'ROLLED'

/**
 * Lengths over which the wheel load reaches the girder. `a` is the depth below the rail head; the load spreads at 45° to
 * both sides, to one side only at an unwelded rail joint, and not beyond the girder end at x from the wheel.
 */
export function spread(i) {
  const r = i.rail; const g = i.girder; const sides = r.joint ? 1 : 2; const x = g.end
  const over = a => Math.min(sides * a, a + x)
  const ks = built(i) ? g.tf : g.k // depth of the critical web section: flange thickness of a plate girder, k of a rolled shape
  const lb = i.spread === 'USER' ? i.lb : over(r.h)
  const run = x > g.d ? 5 : 2.5 // J10.2: the load spreads to both sides, or to one side near the girder end
  const lk = i.spread === 'AISE' ? over(r.h + ks) : run * g.k + lb // length of the web that yields
  return { sides, x, ks, run, user: i.spread === 'USER', lb, lw: i.spread === 'USER' ? lb + 2 * g.tf : over(r.h + g.tf), lk }
}
/**
 * Twist of the top flange under the wheel. The rail eccentricity and the side thrust give the torque T about the top of
 * the web. The flange is a bar in St. Venant torsion on the web, the web being a row of strips clamped at the bottom
 * flange (rotational stiffness 4D/h per unit length); the girder end x is free to twist. Stiffeners are not counted.
 */
export function twist(i, { P: wheel, H }) {
  const g = i.girder; const ks = built(i) ? g.tf : g.k; const h = g.d - 2 * ks; const arm = i.rail.h + ks
  const T = wheel * i.rail.e + H * arm
  const kw = E * g.tw ** 3 / (3 * (1 - 0.3 ** 2) * h); const J = g.bf * g.tf ** 3 / 3; const Lt = Math.sqrt(G * J / kw) // length over which the twist dies out
  return { h, arm, T, kw, J, Lt, m: T / (2 * Lt) * (1 + Math.exp(-2 * g.end / Lt)) }
}
/** Rail base on the flange: the resultant of the wheel load moves towards the edge of the base under the side thrust. */
export function flangeStrip(i, { P: wheel, H }) {
  const r = i.rail; const g = i.girder; const sp = spread(i)
  const shift = wheel > 0 ? Math.min(r.b / 2, H * r.h / wheel) : H > 0 ? r.b / 2 : 0
  const N = wheel + Math.max(0, H * r.h - wheel * r.b / 2) / r.b // with the hold-down force of the fastening once the rail tips
  const c = Math.max(0, r.e + shift - g.tw / 2)
  const l = sp.user ? sp.lb + sp.sides * c : Math.min(sp.sides * (r.h + c), r.h + c + sp.x)
  return { shift, N, c, l, m: N * c / l }
}
const spreadStep = (name, sides, a, x, formula, clause) => step(name, sides > 1 ? `min(2${formula}; ${formula} + x)` : `min(${formula}; ${formula} + x)`, 'min([m] · [a] ; [a] + [x])', { m: sides, a, x }, Math.min(sides * a, a + x), 'mm', clause)

/** Forces of one clip and of one of its bolts. All forces in N. */
export function clipForces(i, { P: wheel, H, L }) {
  const c = i.clip; const r = i.rail; const n = i.share; const nb = c.nb
  const Hc = H / n
  const Vt = Hc / nb; const Vl = L / (i.nl * nb); const Vb = Math.hypot(Vt, Vl)
  // Overturning of the rail under the wheel about the edge of its base: the clip nose holds the rail down. Only a
  // downward wheel load (positive P) stabilises the rail.
  const Mo = H * r.h; const Ms = Math.max(0, wheel) * r.b / 2; const U = Math.max(0, Mo - Ms) / r.b / n
  const ap = Math.min(c.heel, (i.girder.bf - i.gauge) / 2) // the clip bears on the flange at the heel, at most at the flange edge
  const T = (Hc * c.hc + U * (c.front + ap)) / (nb * ap)
  return { Hc, Vt, Vl, Vb, Mo, Ms, U, ap, T }
}
/** Tension of one hook bolt: the bolt runs from the hole in the rail web to the tip of the girder flange. */
export function hookForces(i, H) {
  const g = i.girder; const Hc = H / i.share; const rise = i.hook.hw + g.tf; const run = g.bf / 2
  const alpha = Math.atan2(rise, run) * 180 / Math.PI
  return { Hc, alpha, T: Hc / Math.cos(alpha * Math.PI / 180) }
}

export const craneRail = {
  id: 'crane_rail_attachment', title: ['Liên kết ray cầu trục với dầm đỡ', 'Crane rail fastening to the runway girder'],
  scope: ['Ray cầu trục đặt trên cánh trên của dầm đỡ chữ I, giữ bằng kẹp ray bắt bu lông hoặc bu lông móc. Tải trọng của một bánh xe: lực đứng P (đã kể xung kích), lực ngang H đặt tại đỉnh ray, lực dọc L. Kiểm tra kẹp và bu lông kẹp, cánh dầm tại bu lông; cánh trên, bụng dầm và đường hàn bụng-cánh dưới bánh xe, kể cả độ lệch tâm của ray và lực ngang. Không gồm: mỏi (Appendix 3), cường độ của thân kẹp đúc hoặc rèn và của ray, đệm đàn hồi dưới ray, uốn tổng thể và xoắn của dầm, dầm hộp có ray không nằm trên bụng.', 'Crane rail on the top flange of an I-shaped runway girder, held by bolted rail clips or by hook bolts. Loads of one wheel: vertical load P (impact included), side thrust H at the rail head, longitudinal force L. Checked: clips and clip bolts, girder flange at the bolts; top flange, web and web to flange weld under the wheel, with the rail eccentricity and the side thrust. Not covered: fatigue (Appendix 3), strength of cast or forged clip bodies and of the rail, elastomeric pads under the rail, overall bending and torsion of the girder, box girders with the rail away from a web.'],
  basis: ['AISC 360-10 F11, J1.10, J2.4, J3.6 đến J3.10, J10.2, J10.3; lực bẩy theo AISC Manual Part 9. Khoảng cách kẹp và bu lông móc, phạm vi dùng bu lông móc, mối nối ray và giới hạn lệch tâm ray theo AISC Design Guide 7 (xuất bản lần 2) mục 18.7, 18.8 và 19. Phân tán tải bánh xe 45° qua ray và cánh lấy theo D. T. Ricker, "Tips for Avoiding Crane Runway Problems", Engineering Journal, AISC, quý 4 năm 1982 (nguồn thứ cấp, dẫn lại AISE Technical Report No. 13). Tương tác lực nén và uốn của bụng theo Neal, dẫn trong AISC Design Guide 29. Tĩnh học của kẹp và bu lông móc, xoắn cánh trên trên bụng và uốn cánh dưới đế ray là mô hình của phần mềm.', 'AISC 360-10 F11, J1.10, J2.4, J3.6 to J3.10, J10.2 and J10.3; prying action by AISC Manual Part 9. Spacing of clips and hook bolts, range of use of hook bolts, rail joints and the limit on rail eccentricity follow AISC Design Guide 7 (2nd edition), 18.7, 18.8 and Section 19. The 45° spread of the wheel load through rail and flange follows D. T. Ricker, "Tips for Avoiding Crane Runway Problems", Engineering Journal, AISC, 4th quarter 1982 (secondary source, which reports AISE Technical Report No. 13). The interaction of compression and bending of the web follows Neal as given in AISC Design Guide 29. The statics of the clip and of the hook bolt, the twist of the top flange on the web and the bending of the flange under the rail base are the model of this software.'],
  sections: [
    { title: ['Ray', 'Rail'], fields: [
      pick('rail.type', 'Loại ray (điền sẵn h_{r}, b_{r}; vẫn sửa được)', 'Rail (fills h_{r} and b_{r}, still editable)', 'A65', [['', 'Nhập trực tiếp', 'Direct input'], ...RAILS.map(r => [r.key, r.name, r.name])], { fill: railValues }),
      num('rail.h', 'Chiều cao ray h_{r}', 'Rail height h_{r}', 75), num('rail.b', 'Bề rộng đế ray b_{r}', 'Rail base width b_{r}', 175),
      zero('rail.e', 'Độ lệch tâm của ray so với bụng dầm e', 'Eccentricity of the rail from the girder web e', 5),
      tick('rail.joint', 'Bánh xe tại mối nối ray không hàn (phân tán một phía)', 'Wheel at an unwelded rail joint (spread to one side only)', false)] },
    { title: ['Liên kết ray', 'Rail fastening'], fields: [
      pick('fix', 'Kiểu liên kết', 'Fastening', 'CLIP', [['CLIP', 'Kẹp ray bắt bu lông', 'Bolted rail clips'], ['HOOK', 'Bu lông móc', 'Hook bolts']]),
      num('s', 'Khoảng cách kẹp hoặc cặp bu lông móc dọc ray s', 'Spacing of the clips or hook bolt pairs along the rail s', 600),
      num('share', 'Số kẹp (bu lông móc) một phía cùng chịu lực ngang của một bánh xe n_{c}', 'Clips (hook bolts) on one side sharing the side thrust of one wheel n_{c}', 1, { integer: true, min: 1, max: 6 }),
      num('nl', 'Số kẹp cùng chịu lực dọc của một bánh xe n_{l}', 'Clips sharing the longitudinal force of one wheel n_{l}', 4, { integer: true, min: 1, max: 20, show: isClip }),
      num('clip.nb', 'Số bu lông mỗi kẹp n_{b}', 'Bolts per clip n_{b}', 2, { integer: true, min: 1, max: 2, show: isClip }),
      num('clip.p', 'Bước bu lông trong kẹp, dọc ray p', 'Bolt pitch in the clip, along the rail p', 70, { show: two }),
      num('gauge', 'Khoảng cách hai hàng bu lông hai bên ray g', 'Gage of the two bolt lines across the rail g', 240, { show: isClip }),
      num('clip.t', 'Chiều dày kẹp tại lỗ bu lông t_{c}', 'Clip thickness at the bolt hole t_{c}', 20, { show: isClip }),
      num('clip.L', 'Chiều dài kẹp dọc ray L_{c}', 'Clip length along the rail L_{c}', 150, { show: isClip }),
      num('clip.front', 'Tâm bu lông đến đầu kẹp phía ray a_{n}', 'Bolt to the clip end on the rail side a_{n}', 50, { show: isClip }),
      num('clip.heel', 'Tâm bu lông đến gót kẹp a_{h}', 'Bolt to the clip heel a_{h}', 40, { show: isClip }),
      num('clip.hc', 'Cao độ điểm tì ngang của đế ray trên mặt cánh h_{c}', 'Height of the lateral contact of the rail base above the flange h_{c}', 10, { show: isClip }),
      num('clip.Fu', 'F_{u} của kẹp (MPa)', 'Clip F_{u} (MPa)', 450, { show: isClip }),
      num('hook.hw', 'Cao độ lỗ trên bụng ray so với đế ray h_{w}', 'Height of the hole in the rail web above the rail base h_{w}', 35, { show: isHook }),
      ...F.boltFields({ d: 20 }, { slots: false }).map(q => ({ ...q, show: f => (isClip(f) || ['bolt.d', 'bolt.grade'].includes(q.key)) && (!q.show || q.show(f)) })),
      tick('pretension', 'Bu lông kẹp được siết trước theo Table J3.1M', 'Clip bolts pretensioned to Table J3.1M', true, { show: isClip }),
      tick('light', 'Cầu trục sức nâng không quá 50 kN (5 tấn)', 'Crane capacity not over 50 kN (5 tons)', false)] },
    { title: ['Dầm đỡ ray', 'Runway girder'], fields: [
      pick('girder.make', 'Loại dầm', 'Girder type', 'FILLET', [['FILLET', 'Dầm tổ hợp, hàn góc hai phía bụng-cánh', 'Built-up, fillets on both sides of the web'], ['CJP', 'Dầm tổ hợp, hàn thấu hoàn toàn bụng-cánh', 'Built-up, CJP groove weld of web to flange'], ['ROLLED', 'Thép cán', 'Rolled shape']]),
      num('girder.d', 'Chiều cao d', 'Depth d', 700), num('girder.bf', 'Rộng cánh trên b_{f}', 'Top flange width b_{f}', 320), num('girder.tf', 'Dày cánh trên t_{f}', 'Top flange thickness t_{f}', 22), num('girder.tw', 'Dày bụng t_{w}', 'Web thickness t_{w}', 12),
      num('girder.k', 'k = t_{f} + góc bo hoặc chân hàn', 'k = t_{f} + fillet radius or weld leg', 32), ...F.steelFields('girder'),
      num('girder.end', 'Từ bánh xe đến đầu dầm x', 'Wheel to the girder end x', 2000),
      pick('spread', 'Phân tán tải bánh xe', 'Spread of the wheel load', 'AISE', [['AISE', '45° qua ray và cánh đến mép bụng (AISE, theo Ricker 1982)', '45° through rail and flange to the web (AISE, after Ricker 1982)'], ['J10', '45° qua ray, sau đó 5k + l_{b} của J10.2', '45° through the rail, then 5k + l_{b} of J10.2'], ['USER', 'Nhập l_{b} trên mặt cánh', 'Enter l_{b} on the flange']]),
      num('lb', 'Chiều dài truyền lực l_{b} trên mặt cánh', 'Bearing length l_{b} on the flange', 150, { show: f => f.spread === 'USER' }),
      F.weldField('weld.w', 'Chân hàn góc bụng-cánh, mỗi phía', 'Web to flange fillet leg, each side', 10, { show: fillet }), { ...F.fexx(), show: fillet }] },
  ],
  loads: [['P', ['Lực đứng của bánh xe P (+ xuống, đã kể xung kích)', 'Vertical wheel load P (+ down, impact included)'], 'kN'], ['H', ['Lực ngang của một bánh xe H', 'Side thrust of one wheel H'], 'kN'], ['L', ['Lực dọc của một bánh xe L', 'Longitudinal force of one wheel L'], 'kN'], ['q', ['Lực trượt dọc VQ/I tại mối nối bụng-cánh q', 'Longitudinal shear flow VQ/I at the web to flange joint q'], 'N/mm']],
  cases: [{ P: 380, H: 20, L: 20, q: 300 }, { P: 250, H: 60, L: 25, q: 200 }],
  geometryErrors(i) {
    const out = []; const g = i.girder; const r = i.rail
    if (g.k < g.tf) out.push('girder.k')
    if (g.d <= 2 * g.k) out.push('girder.d')
    if (g.tw >= g.bf) out.push('girder.tw')
    if (r.b > g.bf) out.push('rail.b')
    else if (r.e >= (g.bf - r.b) / 2 && r.e > 0) out.push('rail.e')
    if (isClip(i)) {
      const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); const c = i.clip
      // The hole has to clear the rail base on the tight side and the edge of the flange.
      if ((i.gauge - r.b) / 2 - r.e <= b.dh / 2 || (g.bf - i.gauge) / 2 <= b.dh / 2) out.push('gauge')
      if (c.nb > 1 && c.p + b.dh >= c.L) out.push('clip.p')
      else if (c.nb === 1 && b.dh >= c.L) out.push('clip.L')
      // The clip has to reach over the rail base, also on the side the rail moved away from, and stop short of the rail
      // web on the other side (half web 0.1b_r, as in the drawing).
      if (c.front <= (i.gauge - r.b) / 2 + r.e || c.front >= i.gauge / 2 - r.e - WEB * r.b / 2) out.push('clip.front')
      if (c.L > i.s) out.push('s') // clips overlap
    } else {
      const b = B.bolt({ ...i.bolt, hole: 'STD', threads: 'N' }, i.edition)
      if (i.hook.hw + b.dh / 2 >= r.h || i.hook.hw <= b.dh / 2) out.push('hook.hw') // the hole has to lie within the rail height
    }
    return out
  },
  run(ctx, i, load) {
    const wheel = Math.abs(load.P); const H = Math.abs(load.H); const L = Math.abs(load.L); const q = Math.abs(load.q)
    const r = i.rail; const g = i.girder; const sp = spread(i)

    // ---- 1. fastening ----
    if (isClip(i)) {
      const c = i.clip; const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); pretensionNote(ctx, i.bolt)
      const f = clipForces(i, { P: load.P, H, L }); const nb = c.nb
      const shearLead = [
        step('H_{c}', 'H/n_{c}', '[H] / [n]', { H, n: i.share }, f.Hc, 'kN', MODEL),
        step('V_{t}', 'H_{c}/n_{b}', '[H] / [n]', { H: f.Hc, n: nb }, f.Vt, 'kN', MODEL),
        step('V_{l}', 'L/(n_{l}n_{b})', '[L] / ([a] · [n])', { L, a: i.nl, n: nb }, f.Vl, 'kN', MODEL),
        step('V_{b}', '√(V_{t}^{2} + V_{l}^{2})', '√([t]^{2} + [l]^{2})', { t: f.Vt, l: f.Vl }, f.Vb, 'kN', '')]
      ctx.check('boltShear', 'bolts', { ...B.boltShear(b), label: ['Bu lông kẹp chịu cắt, một bu lông', 'Clip bolt shear, one bolt'] }, f.Vb, shearLead)
      const tensionLead = [...shearLead,
        step('M_{o}', 'H·h_{r}', '[H] · [h]', { H, h: r.h }, f.Mo, 'kN·m', MODEL), step('M_{s}', 'P·b_{r}/2', '[P] · [b] / 2', { P: Math.max(0, load.P), b: r.b }, f.Ms, 'kN·m', MODEL),
        step('U', 'max(0; M_{o} − M_{s})/(b_{r}n_{c})', 'max(0 ; [o] − [s]) / ([b] · [n])', { o: f.Mo, s: f.Ms, b: r.b, n: i.share }, f.U, 'kN', MODEL),
        step('a_{p}', 'min(a_{h}; (b_{f} − g)/2)', 'min([a] ; ([b] − [g]) / 2)', { a: c.heel, b: g.bf, g: i.gauge }, f.ap, 'mm', MODEL),
        step('T_{b}', '[H_{c}h_{c} + U(a_{n} + a_{p})]/(n_{b}a_{p})', '([H] · [h] + [U] · ([a] + [c])) / ([n] · [c])', { H: f.Hc, h: c.hc, U: f.U, a: c.front, c: f.ap, n: nb }, f.T, 'kN', MODEL)]
      const st = B.boltTensionWithShear(ctx, b, f.Vb)
      ctx.check('boltTension', 'bolts', { ...st, label: ['Bu lông kẹp chịu kéo và cắt đồng thời', 'Clip bolt under tension and shear'] }, f.T, tensionLead)
      if (b.type === 'SLIP') {
        const slip = B.boltSlip(ctx, b, 1, f.T)
        if (slip) ctx.check('slip', 'bolts', { ...slip, label: ['Trượt của bu lông kẹp, một bu lông', 'Slip of the clip bolt, one bolt'] }, f.Vb, tensionLead)
        else ctx.review('slip', 'bolts', ['Trượt', 'Slip'], ['Cấp bu lông này không có lực siết trước theo Table J3.1M.', 'This bolt grade has no pretension in Table J3.1M.'])
      }
      // Bearing: the least clear distance in any direction is used with the resultant, on the safe side.
      const between = nb > 1 ? c.p - b.dh : Infinity; const eFlange = (g.bf - i.gauge) / 2; const eEnd = (c.L - (nb > 1 ? c.p : 0)) / 2
      const lcFlange = Math.max(0, Math.min(eFlange - b.dh / 2, between)); const lcClip = Math.max(0, Math.min(c.front - b.dh / 2, eEnd - b.dh / 2, between))
      const clear = (lc, formula) => given('l_{c}', lc, 'mm', 'J3.10', formula)
      ctx.check('flangeBearing', 'flange', { ...B.boltBearing(ctx, b, { lc: lcFlange, t: g.tf, Fu: g.Fu }), label: ['Cánh dầm: ép mặt và xé rách tại bu lông kẹp', 'Girder flange: bearing and tearout at the clip bolt'] }, f.Vb, [...shearLead, clear(lcFlange, nb > 1 ? 'min((b_{f} − g)/2 − d_{h}/2; p − d_{h})' : '(b_{f} − g)/2 − d_{h}/2')])
      ctx.check('clipBearing', 'plate', { ...B.boltBearing(ctx, b, { lc: lcClip, t: c.t, Fu: c.Fu }), label: ['Kẹp ray: ép mặt và xé rách tại bu lông', 'Rail clip: bearing and tearout at the bolt'] }, f.Vb, [...shearLead, clear(lcClip, nb > 1 ? 'min(a_{n} − d_{h}/2; (L_{c} − p)/2 − d_{h}/2; p − d_{h})' : 'min(a_{n} − d_{h}/2; L_{c}/2 − d_{h}/2)')])
      if (f.T > 0) {
        const bb = (i.gauge - g.tw) / 2; const p = Math.min(nb > 1 ? c.p : Infinity, 2 * bb, i.s)
        P.checkPrying(ctx, 'flangePrying', 'flange', { T: f.T, B: Math.max(1, ctx.available(st.Rn, st.phi)), b: bb, a: eFlange, p, t: g.tf, Fu: g.Fu, d: b.d, dh: b.dh },
          [tensionLead.at(-1), given('b', bb, 'mm', 'AISC Manual Part 9', '(g − t_{w})/2'), given('a', eFlange, 'mm', 'AISC Manual Part 9', '(b_{f} − g)/2'), given('p', p, 'mm', 'AISC Manual Part 9', nb > 1 ? 'min(p; 2b; s)' : 'min(2b; s)')], ['Cánh dầm chịu uốn cục bộ do lực kéo bu lông kẹp (lực bẩy)', 'Girder flange local bending under the clip bolt tension (prying)'])
      }
      B.boltRules(ctx, b, { pitch: nb > 1 ? c.p : null, t: Math.min(c.t, g.tf), edges: { flange: [['Cánh dầm: mép ngang tại bu lông kẹp', 'Girder flange: edge distance at the clip bolt'], eFlange], front: [['Kẹp: đầu phía ray', 'Clip: end on the rail side'], c.front], heel: [['Kẹp: gót', 'Clip: heel'], c.heel], end: [['Kẹp: mép dọc ray', 'Clip: end along the rail'], eEnd] } })
      ctx.rule('spacing', ['Khoảng cách kẹp dọc ray không quá 3 ft (915 mm)', 'Clip spacing along the rail within 3 ft (915 mm)'], i.s, 915, 'max', DG7('18.7.5'))
      if (f.U > 0) ctx.note('Lực ngang gây lật ray tại bánh xe (H·h_{r} > P·b_{r}/2): lực nhổ U do mũi kẹp giữ và được cộng vào lực kéo của chính bu lông đang chịu cắt, thiên về an toàn.', 'The side thrust overturns the rail at the wheel (H·h_{r} > P·b_{r}/2): the uplift U is held by the clip nose and is added to the tension of the same bolt that carries the shear, on the safe side.')
      if (load.P < 0) ctx.note('Lực đứng P âm (hướng lên) không được tính là lực giữ ổn định ray: M_{s} = 0. Bánh xe không kéo ray lên; hãy kiểm tra lại dấu của P. Các kiểm tra của dầm dùng trị tuyệt đối |P|.', 'A negative (upward) vertical load P is not counted as holding the rail down: M_{s} = 0. A wheel does not pull the rail up; check the sign of P. The girder checks use the absolute value |P|.')
      if ((!i.light || b.type === 'SLIP') && (!i.pretension || !b.Tb)) ctx.review('pretension', 'bolts', ['Lực siết trước của bu lông kẹp', 'Pretension of the clip bolts'], b.Tb
        ? ['Bu lông không khai báo siết trước. AISC 360-10 J1.10(3) yêu cầu bu lông siết trước hoặc hàn cho gối đỡ cầu trục sức nâng trên 50 kN; liên kết chống trượt cũng cần siết trước (J3.8).', 'The bolts are not declared pretensioned. AISC 360-10 J1.10(3) requires pretensioned bolts or welds for crane supports with a capacity over 50 kN; a slip-critical joint needs pretension as well (J3.8).']
        : ['Cấp hoặc đường kính bu lông này không có lực siết trước trong Table J3.1M. AISC 360-10 J1.10(3) yêu cầu bu lông siết trước hoặc hàn cho gối đỡ cầu trục sức nâng trên 50 kN.', 'This bolt grade or diameter has no pretension in Table J3.1M. AISC 360-10 J1.10(3) requires pretensioned bolts or welds for crane supports with a capacity over 50 kN.'])
      if (nb === 1) ctx.note('Kẹp một bu lông có thể xoay khi ray dịch chuyển dọc và đẩy lệch ray; AISC Design Guide 7 mục 18.7.2 và 18.7.3 chỉ dùng kẹp một bu lông cho cầu trục ít hoạt động, đường chạy ngắn hơn 500 ft (150 m), và khuyên dùng kẹp hai bu lông.', 'A clip with one bolt can rotate as the rail moves along and force the rail out of line; AISC Design Guide 7, 18.7.2 and 18.7.3, keeps one-bolt clips to cranes in infrequent use on runways shorter than 500 ft (150 m) and recommends two bolts per clamp.')
      ctx.note('Mô hình kẹp (tĩnh học, giả định của phần mềm): lực ngang H của một bánh xe do n_{c} kẹp ở một phía ray chịu qua tì đế ray vào kẹp; n_{c} = 1 ứng với bánh xe đứng tại kẹp và là giả định an toàn, n_{c} > 1 cần được chứng minh bằng độ cứng ngang của ray và kẹp. Lực tì đặt cách mặt cánh h_{c}, kẹp xoay quanh gót (hoặc quanh mép cánh dầm khi gót nhô ra ngoài cánh, a_{p}), bu lông chịu kéo T_{b}. Kẹp phía đối diện không tham gia.', 'Clip model (statics, assumption of this software): the side thrust H of one wheel is taken by n_{c} clips on one side of the rail through bearing of the rail base on the clips; n_{c} = 1 is the wheel standing at a clip and is the safe assumption, n_{c} > 1 has to be justified by the lateral stiffness of rail and clips. The contact force acts h_{c} above the flange, the clip turns about its heel (or about the flange edge when the heel overhangs it, a_{p}) and the bolts take the tension T_{b}. The clips on the opposite side do not take part.')
      ctx.note('Lực dọc L truyền từ ray sang kẹp bằng ma sát do lực ép của kẹp, hoặc qua gối chặn ray; sự truyền lực này và cường độ thân kẹp (đúc, rèn, loại điều chỉnh có lỗ ô van và vòng đệm cam) lấy theo số liệu của nhà sản xuất, không kiểm tra ở đây. Bu lông kẹp được kiểm tra với L/(n_{l}n_{b}).', 'The longitudinal force L passes from the rail to the clips by friction under the clamping force, or through rail stops; this transfer and the strength of the clip body (cast, forged, adjustable types with slots and cam washers) follow the data of the manufacturer and are not checked here. The clip bolts are checked for L/(n_{l}n_{b}).')
      ctx.note('AISC 360-10 J1.10: trong kết cấu có cầu trục sức nâng trên 50 kN, liên kết của kết cấu đỡ cầu trục dùng bu lông siết trước hoặc hàn; J1.10(4) yêu cầu như vậy cho mọi liên kết đỡ hoạt tải gây xung kích hoặc đổi chiều, kể cả sức nâng nhỏ hơn. AISC Design Guide 7 mục 18.7.5: không hàn ray vào dầm; thiết kế liên kết ray chủ yếu theo kinh nghiệm, cỡ và khoảng cách kẹp chọn theo cỡ ray.', 'AISC 360-10 J1.10: in structures carrying cranes of over 50 kN capacity the crane supports are joined with pretensioned bolts or welds; J1.10(4) asks the same of connections supporting live loads that produce impact or reversal, also at lower capacities. AISC Design Guide 7, 18.7.5: the rail is never welded to the girder; the design of rail attachments is largely empirical, size and spacing of the clips being chosen with the rail size.')
    } else {
      const b = B.bolt({ ...i.bolt, hole: 'STD', threads: 'N' }, i.edition); pretensionNote(ctx, i.bolt); const f = hookForces(i, H)
      ctx.check('hookTension', 'bolts', { ...B.boltTension(b), label: ['Bu lông móc chịu kéo', 'Hook bolt tension'] }, f.T, [
        step('H_{c}', 'H/n_{c}', '[H] / [n]', { H, n: i.share }, f.Hc, 'kN', MODEL),
        given('α', f.alpha, '°', MODEL, 'atan((h_{w} + t_{f})/(b_{f}/2))'),
        step('T', 'H_{c}/cosα', '[H] / cos([a] · π / 180)', { H: f.Hc, a: f.alpha }, f.T, 'kN', MODEL)])
      ctx.review('hook', 'bolts', ['Đầu móc của bu lông móc và mép cánh dầm tại móc', 'Bent hook of the hook bolt and the flange tip at the hook'], ['AISC 360 không có công thức cho đầu móc bị uốn duỗi và cho ép mặt của móc lên mép cánh. Lấy khả năng theo thử nghiệm hoặc số liệu của nhà sản xuất.', 'AISC 360 has no formula for the straightening of the bent hook or for its bearing on the flange tip. Take the capacity from tests or from the data of the manufacturer.'])
      if (!i.light) ctx.review('pretension', 'bolts', ['Lực siết trước của bu lông móc', 'Pretension of the hook bolts'], ['AISC 360-10 J1.10(3) yêu cầu bu lông siết trước hoặc hàn cho gối đỡ cầu trục sức nâng trên 50 kN. Bu lông móc không phải bu lông siết trước theo Table J3.1M: việc dùng chúng phải được bên thẩm tra chấp nhận.', 'AISC 360-10 J1.10(3) requires pretensioned bolts or welds for crane supports with a capacity over 50 kN. Hook bolts are not pretensioned bolts of Table J3.1M: their use has to be accepted by the reviewer.'])
      ctx.rule('spacing', ['Khoảng cách các cặp bu lông móc không quá 2 ft (610 mm)', 'Spacing of the hook bolt pairs within 2 ft (610 mm)'], i.s, 610, 'max', DG7('18.7.5'))
      ctx.note('Mô hình bu lông móc (tĩnh học, giả định của phần mềm): lực ngang H do n_{c} bu lông móc ở phía đối diện chịu kéo; bu lông chạy từ lỗ trên bụng ray đến mép cánh dầm, nghiêng góc α so với phương ngang, T = H_{c}/cosα. Diện tích và F_{nt} lấy theo J3.6 cho phần ren.', 'Hook bolt model (statics, assumption of this software): the side thrust H is taken in tension by n_{c} hook bolts on the opposite side; the bolt runs from the hole in the rail web to the tip of the girder flange at the angle α to the horizontal, T = H_{c}/cosα. Area and F_{nt} follow J3.6 for the threaded part.')
      ctx.note('AISC Design Guide 7 mục 18.7.1 và 18.7.5: bu lông móc dùng cho ray nhẹ (40 đến 60 lb/yd) và cầu trục chế độ nhẹ (CMAA 70 Class A, B, C); không dùng cho Class D, E, F, cho sức nâng trên 20 tấn hoặc đường chạy dài hơn 500 ft (150 m); đặt thành cặp đối nhau, hai bu lông trong cặp cách nhau 75 đến 100 mm, các cặp cách nhau không quá 2 ft; cần kiểm tra và siết lại định kỳ. Ricker (1982) chặt hơn: sức nâng không quá khoảng 5 tấn, nhịp cầu dưới khoảng 15 m.', 'AISC Design Guide 7, 18.7.1 and 18.7.5: hook bolts are for light rails (40 to 60 lb/yd) and light duty cranes (CMAA 70 Classes A, B, C); they are not for Classes D, E, F, for capacities over 20 tons or for runways longer than 500 ft (150 m); they go in opposing pairs, 3 to 4 in. (75 to 100 mm) between the two bolts of a pair, the pairs not over 2 ft apart; periodic inspection and tightening are needed. Ricker (1982) is stricter: capacity not over about 5 tons, bridge span under about 50 ft.')
      if (L > 0) ctx.note('Bu lông móc không truyền lực dọc L: cần gối chặn ray hoặc cấu tạo khác, không kiểm tra ở đây.', 'Hook bolts do not transfer the longitudinal force L: rail stops or another detail are needed and are not checked here.')
    }

    // ---- 2. girder web under the wheel ----
    const lbStep = sp.user ? given('l_{b}', sp.lb, 'mm', 'J10.2', ['nhập trực tiếp', 'entered']) : spreadStep('l_{b}', sp.sides, r.h, sp.x, 'h_{r}', AISE)
    let used // utilisation of the web in yielding, for the interaction with bending
    if (i.spread === 'AISE') {
      const Rn = g.Fy * g.tw * sp.lk
      used = ctx.check('webYield', 'beam', limit(['Bụng dầm chảy dẻo cục bộ dưới bánh xe', 'Girder web local yielding under the wheel'], Rn, 1, 'kN', 'J10.2', [
        spreadStep('l_{k}', sp.sides, r.h + sp.ks, sp.x, built(i) ? '(h_{r} + t_{f})' : '(h_{r} + k)', AISE),
        step('R_{n}', 'F_{yw}t_{w}l_{k}', '[Fy] · [tw] · [l]', { Fy: g.Fy, tw: g.tw, l: sp.lk }, Rn, 'kN', 'J10.2')]), wheel)
    } else {
      const y = P.webYielding(g, { lb: sp.lb, end: sp.x })
      used = ctx.check('webYield', 'beam', { ...y, label: ['Bụng dầm chảy dẻo cục bộ dưới bánh xe', 'Girder web local yielding under the wheel'] }, wheel, [lbStep])
    }
    const cr = P.webCrippling(g, { lb: sp.lb, end: sp.x })
    ctx.check('webCrippling', 'beam', { ...cr, label: ['Bụng dầm bẹp cục bộ dưới bánh xe', 'Girder web local crippling under the wheel'] }, wheel, [lbStep])

    // ---- twist of the top flange: bending of the web and of the flange ----
    const tw = twist(i, { P: wheel, H }); const kName = built(i) ? 't_{f}' : 'k'
    const twistLead = [
      step('T', `P·e + H(h_{r} + ${kName})`, '[P] · [e] + [H] · ([h] + [k])', { P: wheel, e: r.e, H, h: r.h, k: sp.ks }, tw.T, 'kN·m', MODEL),
      step('k_{w}', `Et_{w}^{3}/[3(1 − ν^{2})(d − 2${kName})]`, '[E] · [t]^{3} / (3 · (1 − 0.3^{2}) · ([d] − 2 · [k]))', { E, t: g.tw, d: g.d, k: sp.ks }, tw.kw, 'N·mm/mm', MODEL),
      step('J_{f}', 'b_{f}t_{f}^{3}/3', '[b] · [t]^{3} / 3', { b: g.bf, t: g.tf }, tw.J, 'mm⁴', MODEL),
      step('L_{t}', '√(GJ_{f}/k_{w})', '√([G] · [J] / [k])', { G, J: tw.J, k: tw.kw }, tw.Lt, 'mm', MODEL),
      step('m_{w}', 'T/(2L_{t})·(1 + e^{−2x/L_{t}})', '[T] / (2 · [l]) · (1 + exp(−2 · [x] / [l]))', { T: tw.T, l: tw.Lt, x: sp.x }, tw.m, 'N·mm/mm', MODEL)]
    const mn = g.Fy * g.tw ** 2 / 4; const mc = ctx.available(mn, 0.9); const both = used ** 2 + tw.m / mc
    ctx.interaction('webBending', 'beam', ['Bụng dầm dưới bánh xe: nén cục bộ và uốn ngang bụng do lệch tâm ray và lực ngang', 'Girder web under the wheel: local compression with out-of-plane bending from rail eccentricity and side thrust'], both, [
      ...twistLead,
      step('m_{n}', 'F_{yw}t_{w}^{2}/4', '[F] · [t]^{2} / 4', { F: g.Fy, t: g.tw }, mn, 'N·mm/mm', F11),
      ctx.lrfd ? step('m_{c}', 'φm_{n}', '0.9 · [m]', { m: mn }, mc, 'N·mm/mm', F11) : step('m_{c}', 'm_{n}/Ω', '[m] / [o]', { m: mn, o: ctx.omega(0.9) }, mc, 'N·mm/mm', F11),
      given('P/P_{c}', used, '', 'J10.2', ['tỉ số của kiểm tra chảy dẻo cục bộ', 'ratio of the local yielding check']),
      step('u', '(P/P_{c})^{2} + m_{w}/m_{c}', '[p]^{2} + [m] / [c]', { p: used, m: tw.m, c: mc }, both, '', INTERACTION)], INTERACTION)
    const fs = flangeStrip(i, { P: wheel, H }); const strip = sp.sides > 1 ? '2' : ''
    ctx.check('flangeWheel', 'flange', limit(['Cánh trên uốn cục bộ dưới bánh xe, tại mặt bụng, trên đơn vị chiều dài', 'Top flange local bending under the wheel, at the web face, per unit length'], g.Fy * g.tf ** 2 / 4, 0.9, 'N·mm/mm', F11, [
      step('m_{n}', 'F_{yf}t_{f}^{2}/4', '[F] · [t]^{2} / 4', { F: g.Fy, t: g.tf }, g.Fy * g.tf ** 2 / 4, 'N·mm/mm', F11)]), fs.m, [
      wheel > 0 ? step('e_{H}', 'min(b_{r}/2; H·h_{r}/P)', 'min([b] / 2 ; [H] · [h] / [P])', { b: r.b, H, h: r.h, P: wheel }, fs.shift, 'mm', MODEL) : given('e_{H}', fs.shift, 'mm', MODEL, 'b_{r}/2'),
      step('N', 'P + max(0; H·h_{r} − P·b_{r}/2)/b_{r}', '[P] + max(0 ; [H] · [h] − [P] · [b] / 2) / [b]', { P: wheel, H, h: r.h, b: r.b }, fs.N, 'kN', MODEL),
      step('c', 'max(0; e + e_{H} − t_{w}/2)', 'max(0 ; [e] + [s] − [t] / 2)', { e: r.e, s: fs.shift, t: g.tw }, fs.c, 'mm', MODEL),
      sp.user ? step('l_{f}', `l_{b} + ${strip}c`, '[l] + [m] · [c]', { l: sp.lb, m: sp.sides, c: fs.c }, fs.l, 'mm', MODEL)
        : step('l_{f}', `min(${strip}(h_{r} + c); h_{r} + c + x)`, 'min([m] · ([h] + [c]) ; [h] + [c] + [x])', { m: sp.sides, h: r.h, c: fs.c, x: sp.x }, fs.l, 'mm', MODEL),
      step('m_{f}', 'N·c/l_{f}', '[N] · [c] / [l]', { N: fs.N, c: fs.c, l: fs.l }, fs.m, 'N·mm/mm', MODEL)])

    // ---- 3. web to flange joint ----
    if (g.make === 'FILLET') {
      const w = i.weld.w; const zw = g.tw + 2 * w / 3; const fm = tw.m / zw; const fz = wheel / (2 * sp.lw) + fm; const fx = q / 2; const fr = Math.hypot(fz, fx)
      const theta = fr > 0 ? Math.atan2(fz, fx) * 180 / Math.PI : 90; const k = 1 + 0.5 * Math.sin(theta * Math.PI / 180) ** 1.5
      const rn = 0.6 * i.weld.Fexx * Math.SQRT1_2 * w * k
      ctx.check('weld', 'welds', limit(['Đường hàn góc bụng-cánh dưới bánh xe, một đường, trên đơn vị chiều dài', 'Web to flange fillet under the wheel, one line, per unit length'], rn, 0.75, 'N/mm', 'J2.4', [
        given('θ', theta, '°', 'J2.4', 'atan(f_{z}/f_{x})'),
        step('k_{θ}', '1.0 + 0.50sin^{1.5}θ', '1 + 0.5 · sin([a] · π / 180)^{1.5}', { a: theta }, k, '', 'Eq. J2-5'),
        step('r_{n}', '0.60F_{EXX}·0.707w·k_{θ}', '0.6 · [Fexx] · [c] · [w] · [k]', { Fexx: i.weld.Fexx, c: Math.SQRT1_2, w, k }, rn, 'N/mm', 'Eq. J2-4')]), fr, [
        sp.user ? step('l_{w}', 'l_{b} + 2t_{f}', '[l] + 2 · [t]', { l: sp.lb, t: g.tf }, sp.lw, 'mm', MODEL) : spreadStep('l_{w}', sp.sides, r.h + g.tf, sp.x, '(h_{r} + t_{f})', AISE),
        ...twistLead,
        step('z_{w}', 't_{w} + 2w/3', '[t] + 2 · [w] / 3', { t: g.tw, w }, zw, 'mm', MODEL),
        step('f_{m}', 'm_{w}/z_{w}', '[m] / [z]', { m: tw.m, z: zw }, fm, 'N/mm', MODEL),
        step('f_{z}', 'P/(2l_{w}) + f_{m}', '[P] / (2 · [l]) + [m]', { P: wheel, l: sp.lw, m: fm }, fz, 'N/mm', MODEL),
        step('f_{x}', 'q/2', '[q] / 2', { q }, fx, 'N/mm', ''),
        step('f_{r}', '√(f_{z}^{2} + f_{x}^{2})', '√([z]^{2} + [x]^{2})', { z: fz, x: fx }, fr, 'N/mm', '')])
      if (q > 0) ctx.check('webBase', 'welds', W.weldBase({ t: g.tw, Fu: g.Fu, L: 1 }, ['Bụng dầm cạnh đường hàn: phá hoại do cắt dọc', 'Girder web at the welds: longitudinal shear rupture']), q, [given('q', q, 'N/mm', '', 'VQ/I')])
      W.filletRules(ctx, 'weld', ['Hàn bụng-cánh', 'Web to flange weld'], { w, thinner: Math.min(g.tw, g.tf) })
      ctx.note('Đường hàn bụng-cánh: toàn bộ lực bánh xe P được coi là truyền qua hai đường hàn góc trên chiều dài l_{w} (phân tán 45° qua ray và cánh), không kể ép mặt trực tiếp giữa cánh và bụng; mô men m_{w} do lệch tâm ray và lực ngang truyền thành ngẫu lực giữa hai đường hàn (cánh tay đòn z_{w}); cộng véc tơ với lực trượt dọc q do người dùng nhập. Kiểm tra này là cường độ tĩnh, không phải mỏi. AISC Design Guide 7 mục 12.2 ghi AISE Technical Report No. 13 khuyến nghị hàn thấu hoàn toàn, có hàn góc gia cường, cho mối nối bụng với cánh trên để hạn chế nứt mỏi: nên chọn hàn thấu hoàn toàn cho dầm cầu trục làm việc thường xuyên.', 'Web to flange weld: the whole wheel load P is taken through the two fillets over the length l_{w} (45° spread through rail and flange), without direct bearing of the flange on the web; the moment m_{w} from the rail eccentricity and the side thrust passes as a couple between the two fillets (lever z_{w}); the sum is added as a vector to the longitudinal shear flow q entered by the user. This is a static strength check, not a fatigue check. AISC Design Guide 7, 12.2, reports that AISE Technical Report No. 13 recommends a full penetration weld with fillet reinforcement for the top flange to web joint, to limit fatigue cracks: the CJP weld is the better choice for a girder in regular crane service.')
    } else if (g.make === 'CJP') ctx.note('Hàn thấu hoàn toàn bụng-cánh: cường độ do thép cơ bản quyết định (Table J2.5), đã kiểm tra qua chảy dẻo cục bộ và uốn ngang của bụng; không có kiểm tra đường hàn riêng.', 'CJP groove weld of web to flange: the strength is governed by the base metal (Table J2.5), which the web local yielding and web bending checks cover; there is no separate weld check.')

    // ---- detailing and limits of the method ----
    ctx.rule('eccentricity', ['Độ lệch tâm của ray so với bụng dầm không quá 0,75t_{w}', 'Rail eccentricity from the girder web within 0.75t_{w}'], r.e, 0.75 * g.tw, 'max', DG7('Section 19'))
    ctx.note(i.spread === 'AISE'
      ? 'Phân tán tải bánh xe: 45° từ đỉnh ray qua ray và cánh (AISE TR 13, dẫn theo Ricker 1982): chiều dài chảy dẻo của bụng l_{k} = 2(h_{r} + k), với dầm tổ hợp k lấy bằng t_{f}; công thức J10.2 được dùng với l_{k} thay cho 5k + l_{b}, an toàn hơn. Bẹp bụng (J10.3) dùng l_{b} = 2h_{r} trên mặt cánh. Không kể mòn ray và đệm đàn hồi.'
      : 'Phân tán tải bánh xe: 45° từ đỉnh ray qua chiều cao ray cho l_{b} trên mặt cánh (hoặc l_{b} do người dùng nhập), sau đó dùng nguyên công thức J10.2 và J10.3. Góc 45° qua ray theo AISE TR 13, dẫn theo Ricker (1982). Không kể mòn ray và đệm đàn hồi.',
    i.spread === 'AISE'
      ? 'Spread of the wheel load: 45° from the rail head through rail and flange (AISE TR 13 as reported by Ricker 1982): yielding length of the web l_{k} = 2(h_{r} + k), with k taken as t_{f} for a built-up girder; J10.2 is used with l_{k} in place of 5k + l_{b}, which is on the safe side. Web crippling (J10.3) uses l_{b} = 2h_{r} on the flange. Rail wear and elastomeric pads are not considered.'
      : 'Spread of the wheel load: 45° from the rail head through the rail height gives l_{b} on the flange (or l_{b} is entered), then J10.2 and J10.3 are used as written. The 45° angle through the rail follows AISE TR 13 as reported by Ricker (1982). Rail wear and elastomeric pads are not considered.')
    if (r.joint) ctx.note('Bánh xe tại mối nối ray không hàn: tải chỉ phân tán về một phía, các chiều dài l_{b}, l_{k}, l_{w} giảm một nửa.', 'Wheel at an unwelded rail joint: the load spreads to one side only, so the lengths l_{b}, l_{k} and l_{w} are halved.')
    ctx.note('Lệch tâm e của ray và lực ngang H tại đỉnh ray (lấy cùng phía bất lợi) gây xoắn cánh trên và uốn ngang bụng. Mô hình của phần mềm: cánh trên là thanh chịu xoắn St. Venant (J_{f}, không kể ray) tựa trên bụng, bụng là các dải ngàm tại cánh dưới, đầu dầm tự do xoắn, không kể sườn ngang; m_{w} là mô men lớn nhất tại đỉnh bụng, trên đơn vị chiều dài. Tiêu chuẩn AISC 360-10 không có điều khoản cho trạng thái này.', 'The rail eccentricity e and the side thrust H at the rail head (taken on the same, unfavourable side) twist the top flange and bend the web out of its plane. Model of this software: the top flange is a bar in St. Venant torsion (J_{f}, rail not counted) resting on the web, the web is a row of strips clamped at the bottom flange, the girder end is free to twist, transverse stiffeners are not counted; m_{w} is the largest moment at the top of the web per unit length. AISC 360-10 has no clause for this state.')
    ctx.note('Uốn cục bộ cánh trên dưới bánh xe: hợp lực của đế ray dời khỏi bụng đoạn e + e_{H}; dải cánh dài l_{f} (phân tán 45°) làm việc như công xôn từ mặt bụng, thiên về an toàn. Ứng suất kéo cục bộ ở mặt dưới cánh trên tại mỗi lượt bánh xe đã gây nứt mối nối bụng-cánh của dầm tổ hợp; AISC Design Guide 7 mục 12.2 cho rằng phép tính ứng suất này quá phức tạp và không tin cậy, nên dùng yêu cầu cấu tạo (hàn thấu hoàn toàn). Kiểm tra ở đây chỉ là cường độ tĩnh, không thay cho cấu tạo chống mỏi. Các ứng suất cục bộ này không cộng với ứng suất uốn tổng thể của dầm.', 'Local bending of the top flange under the wheel: the resultant under the rail base moves e + e_{H} away from the web; a strip of flange of length l_{f} (45° spread) acts as a cantilever from the web face, on the safe side. Local tension at the underside of the top flange at each wheel passage has cracked the web to flange joint of built-up girders; AISC Design Guide 7, 12.2, calls the calculation of these stresses complex and unreliable and relies on detailing instead (full penetration weld). The check here is for static strength only and does not replace fatigue detailing. These local stresses are not added to the overall bending stresses of the girder.')
    ctx.note('Mối nối ray (AISC Design Guide 7 mục 18.8): mối nối đối đầu bắt bu lông với bản nối phải được giữ chặt, mối nối lỏng hoặc lệch làm tăng xung kích và đã gây hỏng bụng dầm; mối nối hàn đối đầu loại bỏ xung kích tại mối nối. Mối nối của hai ray đặt so le ít nhất 1 ft (300 mm) và không bằng khoảng cách bánh xe; theo Ricker (1982) không đặt mối nối ray gần mối nối dầm. Khe hở mối nối ray và hệ số xung kích tại khe không được tính ở đây: chọn ô "bánh xe tại mối nối ray không hàn" để phân tán tải về một phía.', 'Rail joints (AISC Design Guide 7, 18.8): bolted butt joints with splice bars have to be kept tight, loose or misaligned joints raise the impact and have caused girder web failures; welded butt joints remove the impact at the joint. The joints of the two rails are staggered by at least 1 ft (300 mm) and not by the wheel spacing; after Ricker (1982) a rail joint is kept away from a girder splice. The gap of a rail joint and the impact factor at the gap are not computed here: tick "wheel at an unwelded rail joint" to spread the load to one side only.')
    ctx.note('Không kiểm tra: mỏi của bụng, đường hàn và bu lông (Appendix 3), mất ổn định ngang của bụng (J10.4), bụng mất ổn định do nén (J10.5), sườn gia cường, uốn hai phương và xoắn tổng thể của dầm.', 'Not checked: fatigue of the web, welds and bolts (Appendix 3), web sidesway buckling (J10.4), web compression buckling (J10.5), stiffeners, biaxial bending and overall torsion of the girder.')
    return { lb: sp.lb, lk: sp.lk, lw: sp.lw }
  },
  figure,
}

// ---- drawings ----
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d)
/** Dimensions for the drawings, with hidden or empty fields replaced so that no figure holds an invalid number. */
function layout(input) {
  const r = input?.rail ?? {}; const g = input?.girder ?? {}; const c = input?.clip ?? {}; const hook = input?.fix === 'HOOK'
  const girder = { d: fin(g.d), bf: fin(g.bf), tf: fin(g.tf), tw: fin(g.tw), k: fin(g.k) }
  const h = fin(r.h); const b = fin(r.b); const e = fin(r.e); const s = fin(input?.s); const nb = Math.min(2, Math.max(1, Math.round(fin(c.nb, 1))))
  const clip = { nb, p: nb > 1 ? fin(c.p) : 0, t: fin(c.t), L: fin(c.L), front: fin(c.front), heel: fin(c.heel) }
  const ks = g.make === 'ROLLED' ? girder.k : girder.tf
  return { hook, girder, h, b, e, s, clip, gauge: fin(input?.gauge), hw: fin(input?.hook?.hw), d: fin(input?.bolt?.d, 20), grade: input?.bolt?.grade ?? '', make: g.make, w: fin(input?.weld?.w), ks, sides: r.joint ? 1 : 2, foot: 0.14 * h, name: RAILS.find(k => k.key === r.type)?.name ?? '' }
}
/** Outline of the rail, [across, up] from the middle of its base. Height and base width are true; head and web are schematic. */
export function railRing(h, b) {
  const head = 0.42 * b; const web = WEB * b
  return [[-b / 2, 0], [b / 2, 0], [b / 2, 0.14 * h], [web / 2, 0.3 * h], [web / 2, 0.62 * h], [head / 2, 0.68 * h], [head / 2, h], [-head / 2, h], [-head / 2, 0.68 * h], [-web / 2, 0.62 * h], [-web / 2, 0.3 * h], [-b / 2, 0.14 * h]]
}

/** Cross-section and side elevation, both to scale. The elevation shows the 45° spread of the wheel load. */
function figure(input, result, vi) {
  const L = layout(input); const { girder: g, clip: c } = L; const f = F.canvas(760, 380)
  const depth = Math.min(g.d, Math.max(2.2 * (L.h + g.tf), 160)); const wide = Math.max(g.bf, L.b, 1)
  // cross-section: y down, origin at the top of the flange on the web line
  const k = fit(wide * 1.25, L.h + depth + 60, 300, 285); const v = f.view(215, 62 + (L.h + 40) * k, k)
  v.rect(-g.bf / 2, 0, g.bf, g.tf); v.rect(-g.tw / 2, g.tf, g.tw, Math.max(depth - g.tf, 1))
  v.poly(railRing(L.h, L.b).map(([x, y]) => [x + L.e, -y]), F.LIGHT)
  if (L.hook) {
    for (const m of [-1, 1]) { v.line(L.e, -L.hw, m * g.bf / 2, g.tf, F.BOLT, 3); v.line(m * g.bf / 2, g.tf, m * (g.bf / 2 - 1.2 * L.d), g.tf, F.BOLT, 3) }
  } else {
    for (const m of [-1, 1]) {
      const xb = m * L.gauge / 2; const x1 = xb - m * c.front; const x2 = xb + m * c.heel; const edge = L.e + m * L.b / 2
      v.rect(Math.min(edge, x2), -L.foot, Math.abs(x2 - edge), L.foot, F.PLATE); v.rect(Math.min(x1, x2), -L.foot - c.t, Math.abs(x2 - x1), c.t, F.PLATE)
      v.line(xb, -L.foot - c.t - 0.9 * L.d, xb, g.tf + 0.9 * L.d, F.BOLT, 4)
    }
    v.dimH(g.tf + 1.4 * L.d + 8 / k, -L.gauge / 2, L.gauge / 2, `g = ${show(L.gauge)}`)
  }
  if (L.make === 'FILLET') for (const m of [-1, 1]) v.poly([[m * g.tw / 2, g.tf], [m * (g.tw / 2 + L.w), g.tf], [m * g.tw / 2, g.tf + L.w]], F.WELD, { stroke: 'none' })
  v.dimH(-L.h - 10 / k, L.e - L.b / 2, L.e + L.b / 2, `b_{r} = ${show(L.b)}`, -1)
  v.dimV(-wide / 2 - 14 / k, -L.h, 0, `h_{r} = ${show(L.h)}`, -1)
  v.dimH(depth + 8 / k, -g.bf / 2, g.bf / 2, `b_{f} = ${show(g.bf)}`)
  f.text(215, 372, vi ? 'Mặt cắt ngang (phần trên của dầm)' : 'Cross-section (upper part of the girder)')
  // side elevation: wheel at the middle, clips at the spacing s
  // Lengths of the calculation: on the flange and at the web. At a rail joint the load spreads away from the girder end.
  const sp = spread(input); const lb = fin(result?.geometry?.lb, fin(sp.lb)); const lk = fin(result?.geometry?.lk, fin(sp.lk)); const x = fin(sp.x, 1e6)
  const aise = input.spread === 'AISE'; const deep = aise ? L.ks : g.k
  const split = (l, half) => { const right = L.sides < 2 && !sp.user ? 0 : Math.min(half, x); return [right - l, right] }
  const onFlange = split(lb, sp.user ? lb / 2 : L.h)
  const atWeb = aise ? split(lk, L.h + L.ks) : [onFlange[0] - 2.5 * g.k, onFlange[1] + (sp.run - 2.5) * g.k]
  const reach = Math.max(-atWeb[0], atWeb[1], -onFlange[0]); const span = Math.max(2.4 * L.s, 2 * reach + 200, 400); const xr = Math.min(span / 2, x)
  const K = fit(span, L.h + depth + 60, 330, 285); const u = f.view(590, 62 + (L.h + 40) * K, K)
  const shown = span / 2 + xr
  u.rect(-span / 2, 0, shown, g.tf); u.rect(-span / 2, g.tf, shown, Math.max(depth - g.tf, 1), F.LIGHT); u.rect(-span / 2, -L.h, shown, L.h, F.LIGHT)
  if (L.s > 0) for (let n = -Math.floor(span / 2 / L.s); n * L.s <= span / 2; n++) {
    const xc = (n + 0.5) * L.s; if (xc < 10 - span / 2 || xc > xr - 10) continue
    if (L.hook) u.line(xc, -L.hw, xc, g.tf, F.BOLT, 3)
    else { const len = Math.min(c.L, L.s); u.rect(xc - len / 2, -L.foot - c.t, len, c.t + L.foot, F.PLATE); for (let q = 0; q < c.nb; q++) u.bolt(xc + (q - (c.nb - 1) / 2) * c.p, -L.foot - c.t / 2, L.d) }
  }
  const dash = { 'stroke-dasharray': '5 3' }
  for (const n of [0, 1]) {
    if (aise) u.line(0, -L.h, atWeb[n], L.ks, F.WELD, 1.2, dash)
    else { u.line(0, -L.h, onFlange[n], 0, F.WELD, 1.2, dash); u.line(onFlange[n], 0, atWeb[n], g.k, F.WELD, 1.2, dash) }
  }
  if (L.sides < 2) u.line(0, -L.h - 12 / K, 0, 0, F.INK, 2)
  u.line(0, -L.h - 46 / K, 0, -L.h, '#1d4ed8', 2.4); u.line(0, -L.h, -5 / K, -L.h - 10 / K, '#1d4ed8', 2.4); u.line(0, -L.h, 5 / K, -L.h - 10 / K, '#1d4ed8', 2.4); u.text(12 / K, -L.h - 34 / K, 'P', { fill: '#1d4ed8' })
  u.dimH(deep + 6 / K, atWeb[0], atWeb[1], `${aise ? 'l_{k}' : `${sp.run}k + l_{b}`} = ${show(lk)}`)
  // One row under the girder for each further dimension.
  let row = 0; const under = (from, to, label) => { u.dimH(depth + (8 + 22 * row) / K, from, to, label); row += 1 }
  if (L.s > 0 && L.s / 2 <= xr - 10) under(-L.s / 2, L.s / 2, `s = ${show(L.s)}`)
  if (!aise) under(onFlange[0], onFlange[1], `l_{b} = ${show(lb)}`)
  if (x < span / 2) under(0, x, `x = ${show(x)}`)
  f.text(590, 372, vi ? 'Mặt bên: phân tán tải bánh xe' : 'Side view: spread of the wheel load')
  const lines = [`${vi ? 'Ray' : 'Rail'} ${L.name ? `${L.name}, ` : ''}h_{r} = ${show(L.h)}, e = ${show(L.e)}`, `${vi ? 'Dầm' : 'Girder'} ${section(g)}`,
    L.hook ? `${vi ? 'Bu lông móc' : 'Hook bolts'} M${L.d}${L.grade ? ` ${L.grade}` : ''}, s = ${show(L.s)}` : `${vi ? 'Kẹp' : 'Clips'} ${show(c.L)} × ${show(c.front + c.heel)} × ${show(c.t)}, ${c.nb} M${L.d}${L.grade ? ` ${L.grade}` : ''}, s = ${show(L.s)}`]
  lines.forEach((t, n) => f.text(20, 18 + 17 * n, t, { 'text-anchor': 'start' }))
  return f
}

/** 3D model: x along the girder, y across, z up. Larger parts first: girder, rail, clips, bolts, welds. */
export function model3d(input, vi) {
  const L = layout(input); const { girder: g, clip: c } = L; const s = scene()
  const zTop = g.d; const len = Math.min(Math.max(2.6 * L.s, 1.3 * g.d, 900), 4000)
  beam3d(s, g, 0, len, zTop)
  prism(s, 'x', railRing(L.h, L.b).map(([y, z]) => [y + L.e, zTop + z]), 0, len, F.LIGHT)
  const count = L.s > 0 ? Math.min(8, Math.max(1, Math.floor((len - Math.max(c.L, 60)) / L.s) + 1)) : 1; const x0 = (len - (count - 1) * L.s) / 2
  for (let n = 0; n < count; n++) {
    const x = x0 + n * L.s
    if (L.hook) {
      // a pair of hook bolts, one to each flange tip
      for (const m of [-1, 1]) { const xb = x + m * Math.min(45, L.s / 4); const tip = [xb, m * g.bf / 2, zTop - g.tf]; s.line([xb, L.e, zTop + L.hw], tip, { color: F.BOLT, w: 3.2 }); s.line(tip, [xb, m * (g.bf / 2 - 1.5 * L.d), zTop - g.tf], { color: F.BOLT, w: 3.2 }); s.line([xb, L.e, zTop + L.hw], [xb, L.e - m * (0.1 * L.b + 0.8 * L.d), zTop + L.hw], { color: F.BOLT, w: 4.5 }) }
      continue
    }
    for (const m of [-1, 1]) {
      const yb = m * L.gauge / 2; const yFront = yb - m * c.front; const yHeel = yb + m * c.heel; const edge = L.e + m * L.b / 2
      s.box(x - c.L / 2, Math.min(edge, yHeel), zTop, c.L, Math.abs(yHeel - edge), L.foot, F.PLATE)
      s.box(x - c.L / 2, Math.min(yFront, yHeel), zTop + L.foot, c.L, Math.abs(yHeel - yFront), c.t, F.PLATE)
      for (let q = 0; q < c.nb; q++) bolt3d(s, 'z', x + (q - (c.nb - 1) / 2) * c.p, yb, zTop - g.tf, zTop + L.foot + c.t, L.d)
    }
  }
  if (L.make === 'FILLET') for (const m of [-1, 1]) weld3d(s, [0, m * g.tw / 2, zTop - g.tf], [len, m * g.tw / 2, zTop - g.tf])
  // wheel load at the middle
  const tip = [len / 2, L.e, zTop + L.h]; const up = Math.max(160, 1.6 * L.h)
  s.line([tip[0], tip[1], tip[2] + up], tip, { color: '#1d4ed8', w: 2.6 }); for (const m of [-1, 1]) s.line(tip, [tip[0] + m * 0.1 * up, tip[1], tip[2] + 0.24 * up], { color: '#1d4ed8', w: 2.6 })
  const side = -Math.max(g.bf, L.b) / 2
  if (count > 1) s.dim([x0, side, zTop], [x0 + L.s, side, zTop], [0, -80, 0], `s = ${show(L.s)}`)
  s.dim([len, L.e + L.b / 2, zTop], [len, L.e + L.b / 2, zTop + L.h], [60, 0, 0], `h_{r} = ${show(L.h)}`)
  s.dim([len, -g.bf / 2, 0], [len, -g.bf / 2, zTop], [90, 0, 0], `d = ${show(g.d)}`)
  if (!L.hook) s.dim([0, -L.gauge / 2, zTop + L.foot + c.t], [0, L.gauge / 2, zTop + L.foot + c.t], [-70, 0, 0], `g = ${show(L.gauge)}`)
  else s.dim([0, -g.bf / 2, zTop], [0, g.bf / 2, zTop], [-70, 0, 0], `b_{f} = ${show(g.bf)}`)
  s.legend.push(`${vi ? 'Dầm đỡ ray' : 'Runway girder'} ${section(g)}`, `${vi ? 'Ray' : 'Rail'} ${L.name ? `${L.name}: ` : ''}h_{r} = ${show(L.h)}, b_{r} = ${show(L.b)}, e = ${show(L.e)}`,
    L.hook ? `${vi ? 'Bu lông móc' : 'Hook bolts'} M${L.d}${L.grade ? ` ${L.grade}` : ''}, ${vi ? 'cặp cách nhau' : 'pairs at'} ${show(L.s)}` : `${vi ? 'Kẹp ray' : 'Rail clips'} ${show(c.L)} × ${show(c.front + c.heel)} × ${show(c.t)}, s = ${show(L.s)}, ${vi ? 'mỗi kẹp' : 'each with'} ${c.nb} M${L.d}${L.grade ? ` ${L.grade}` : ''}`,
    L.make === 'FILLET' ? `${vi ? 'Đường đỏ: hàn góc bụng-cánh hai phía' : 'Red lines: web to flange fillets on both sides'} ${show(L.w)}` : L.make === 'CJP' ? (vi ? 'Bụng-cánh: hàn thấu hoàn toàn' : 'Web to flange: CJP groove weld') : (vi ? 'Dầm thép cán' : 'Rolled girder'),
    vi ? 'Mũi tên xanh: tải bánh xe P' : 'Blue arrow: wheel load P')
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s, view: { az: -58, el: 22 } }]
}
