/**
 * Partially restrained (semi-rigid) beam end connections: an analysis aid, not a design of the connection parts.
 *
 * A prismatic beam of span L under a uniform load w has the same rotational spring at both ends; the supports do not rotate.
 * Beam line (slope deflection): M = wL²/12 − (2EI/L)θ. The connection gives M = K_{s}θ (entered secant stiffness) or the
 * three-parameter power model M = R_{ki}θ / (1 + (θ/θ_{0})^{n})^{1/n}, θ_{0} = M_{u}/R_{ki} (Kishi, Chen, Goto and Matsuoka,
 * "Design Aid of Semi-rigid Connections for Frame Analysis", AISC Engineering Journal, 3rd quarter 1993, Eq. 16 and Table 1).
 * Table 1 was compared with the text of the article in the archive of the AISC Engineering Journal.
 * The linear beam-line result M/M_F = 1/(1 + 2EI/(KL)) is also Table 6 of AISC Design Guide 8 (beam-line analysis: Part I, Section 5.2).
 * Classification, strength and rotation capacity follow the Commentary of AISC 360-10 Section B3.6.
 *
 * ASD: the Commentary asks for the rotation from an analysis at 1.6 times the ASD combination. With a nonlinear law the
 * moments are taken from that same analysis and divided by 1.6, as Section C2.1(4) prescribes for a second-order analysis,
 * so that LRFD and ASD see the same softening of the connection. With a linear law both ways give the same moments.
 *
 * Frame moment M_a: antisymmetric (sway). One end carries M_w + M_a, the far end M_w − M_a; the bending moment along the span is
 * M(x) = wx(L − x)/2 − M_w + M_a(1 − 2x/L) with x from the far end, largest at x = L/2 − 2M_a/(wL):
 * M_span = wL²/8 − M_w + 2M_a²/(wL²) while M_a ≤ wL²/4, else M_a − M_w at the far end.
 *
 * Units: N, mm, MPa, rad inside; the form holds kN/m, kN·m and kN·m/rad. Printed rotations are in mrad (1/1000 rad);
 * they carry the unit in the label so that the report prints three decimals.
 */
import { E, given, limit, step } from '../engine/core.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import * as F from './base.mjs'
const { num, pick, show } = F

const COMM = 'AISC 360-10 Comm. B3.6'
const KC = 'Kishi et al. (1993)'
const FR_LIMIT = 20; const SIMPLE_LIMIT = 2
/** Factor on ASD loads for the nonlinear analysis at the strength limit state (Commentary B3.6; C2.1(4) for the division). */
const ASD_ROTATION = 1.6
/** Largest rotation capacity relied on (Commentary B3.6, Connection Ductility). */
export const THETA_MAX = 0.03
/** Accepted range of an entered shape parameter; Table 1 gives about 0.3 to 5. */
export const N_RANGE = [0.2, 20]
const DG8 = ['AISC Design Guide 8, Bảng 6', 'AISC Design Guide 8, Table 6']
/** Rotation at which the strength of a curve without a peak is read (Commentary B3.6, Connection Strength). */
const THETA_STRENGTH = 0.02
/**
 * Shape parameter n of the power model, Table 1 of Kishi et al. (1993): n = a·log10(θ0) + b for log10(θ0) > lim, else n = low.
 */
export const SHAPE = { SWA: [0.520, 2.291, -3.073, 0.695], DWA: [1.322, 3.952, -2.582, 0.573], TSDW: [1.398, 4.631, -2.721, 0.827], TS: [2.003, 6.070, -2.880, 0.302] }
export function shapeParameter(type, theta0) { const [a, b, lim, low] = SHAPE[type]; const x = Math.log10(theta0); return x > lim ? a * x + b : low }

const power = f => f.model === 'POWER'
const r2 = v => String(Math.round(v * 100) / 100)
const fin = (v, d) => (Number.isFinite(v) && v > 0 ? v : d)

/** Moment-rotation law of the connection from the input: curve(θ) in N·mm, rotation(M) in rad, nominal strength Mn. */
export function connectionOf(i) {
  if (!power(i)) { const K = i.conn.Ks * 1e6; return { linear: true, K, Mn: i.conn.Mn * 1e6, curve: t => K * t, rotation: M => M / K } }
  const K = i.pm.Rki * 1e6; const Mu = i.pm.Mu * 1e6; const theta0 = Mu / K; const n = i.pm.type === 'USER' ? i.pm.n : shapeParameter(i.pm.type, theta0)
  // Through logarithms, so that a large n tends to the bilinear law min(R_ki θ, M_u) instead of overflowing.
  const curve = t => { if (t <= 0) return 0; const x = t / theta0; return x <= 1 ? K * t * Math.exp(-Math.log1p(x ** n) / n) : Mu * Math.exp(-Math.log1p(x ** -n) / n) }
  const rotation = M => { const m = M / Mu; return m <= 0 ? 0 : m >= 1 ? Infinity : theta0 * m * Math.exp(-Math.log1p(-(m ** n)) / n) }
  return { linear: false, K, Mu, theta0, n, Mn: curve(THETA_STRENGTH), curve, rotation }
}
/** Intersection of the beam line of the load w (N/mm) with the connection curve: end moment and rotation. */
export function beamLine(i, c, w) {
  const EI = E * i.beam.Ix; const kb = 2 * EI / i.L; const MF = w * i.L ** 2 / 12
  if (c.linear) { const theta = MF / (c.K + kb); return { MF, kb, theta, M: MF / (1 + kb / c.K) } }
  let lo = 0; let hi = MF / kb
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (c.curve(mid) + kb * mid < MF) lo = mid; else hi = mid }
  const theta = (lo + hi) / 2
  return { MF, kb, theta, M: MF - kb * theta }
}

/** Printed lines of the connection law. */
function lawSteps(i, c) {
  if (c.linear) return [given('K_{s}', i.conn.Ks, 'kN·m/rad', COMM, ['độ cứng cát tuyến đã nhập', 'entered secant stiffness'])]
  const how = i.pm.type === 'USER' ? ['đã nhập', 'entered'] : (() => { const [a, b, lim, low] = SHAPE[i.pm.type]; return Math.log10(c.theta0) > lim ? `${a}log_{10}θ_{0} + ${b}` : [`${low} (log_{10}θ_{0} ≤ ${lim})`, `${low} (log_{10}θ_{0} ≤ ${lim})`] })()
  return [
    step('θ_{0} (mrad)', 'M_{u}/R_{ki}', '[M] / ([R] · 10^{6}) · 1000', { M: c.Mu, R: i.pm.Rki }, c.theta0 * 1000, '', `${KC} Eq. 16`),
    given('n', c.n, '', `${KC} Table 1`, how),
  ]
}
const strengthSteps = (i, c) => (c.linear ? [given('M_{n}', c.Mn, 'kN·m', 'B3.6b', ['khả năng chịu mô men danh nghĩa của liên kết, đã nhập', 'entered nominal moment strength of the connection'])]
  : [step('M_{n}', 'R_{ki} · 0.02/(1 + (0.02/θ_{0})^{n})^{1/n}', '[R] · 10^{6} · 0.02 / (1 + (20 / [o])^{[n]})^{1 / [n]}', { R: i.pm.Rki, o: c.theta0 * 1000, n: c.n }, c.Mn, 'kN·m', `${COMM}; ${KC} Eq. 16`)])

/**
 * End moment and rotation under g·w and g·Ma, with the printed lines. `tag` is the subscript of the symbols:
 * w for the load case, s for the service load, γ for the ASD load raised by γ = 1.6.
 * rotation is null when the moment is not below M_u of the power model.
 */
export function analyse(i, c, w, Ma, g = 1, tag = 'w') {
  const { beam: b, L } = i; const s = beamLine(i, c, g * w); const G = g === 1 ? '' : '[g] · '; const gf = g === 1 ? '' : `${g}`
  const sym = `M_{${tag}}`; const th = `θ_{${tag}}`
  const steps = [step(`M_{F${tag === 'w' ? '' : `,${tag}`}}`, `${gf}${tag === 's' ? 'w_{s}' : 'w'}L^{2}/12`, `${G}[w] · [L]^{2} / 12`, { g, w, L }, s.MF, 'kN·m', ['mô men ngàm hai đầu', 'fixed-end moment'])]
  if (c.linear) steps.push(step(sym, 'M_{F}/(1 + 2EI/(K_{s}L))', '[M] / (1 + 2 · [E] · [I] / ([K] · 10^{6} · [L]))', { M: s.MF, E, I: b.Ix, K: i.conn.Ks, L }, s.M, 'kN·m', ['giao điểm đường dầm và đường liên kết; ' + DG8[0], 'beam line with the connection line; ' + DG8[1]]))
  else steps.push(
    given(`${th} (mrad)`, s.theta * 1000, '', '', ['nghiệm chung của hai dòng dưới đây', 'common root of the two lines below']),
    step([`${sym} (liên kết)`, `${sym} (connection)`], `R_{ki}${th}/(1 + (${th}/θ_{0})^{n})^{1/n}`, '[R] · 10^{6} · [t] / 1000 / (1 + ([t] / [o])^{[n]})^{1 / [n]}', { R: i.pm.Rki, t: s.theta * 1000, o: c.theta0 * 1000, n: c.n }, c.curve(s.theta), 'kN·m', `${KC} Eq. 16`),
    step([`${sym} (đường dầm)`, `${sym} (beam line)`], `M_{F} − 2EI${th}/L`, '[M] − 2 · [E] · [I] · [t] / 1000 / [L]', { M: s.MF, E, I: b.Ix, t: s.theta * 1000, L }, s.M, 'kN·m', ''))
  const Mr = s.M + g * Ma; const name = Ma > 0 ? `M_{r${tag === 'w' ? '' : `,${tag}`}}` : sym
  if (Ma > 0) steps.push(step(name, `${sym} + ${gf}M_{a}`, `[M] + ${G}[a]`, { M: s.M, g, a: Ma }, Mr, 'kN·m', ''))
  const theta = c.rotation(Mr)
  return { ...s, Mw: s.M, Mr, name, rotation: Number.isFinite(theta) ? theta : null, steps }
}
/**
 * Strength-level moments of one combination. `a` is the analysis at the combination itself, `r` the analysis that gives the
 * required rotation (LRFD: the same; ASD: at 1.6 times the combination). With a nonlinear law in ASD the moments are those
 * of `r` divided by 1.6 (`scaled`); with a line through the origin that division gives the moments of `a` again.
 */
export function strengthLevel(i, c, w, Ma, lrfd) {
  const g = lrfd ? 1 : ASD_ROTATION; const a = analyse(i, c, w, Ma); const r = g === 1 ? a : analyse(i, c, w, Ma, g, 'γ'); const scaled = !c.linear && g !== 1
  const Mw = scaled ? r.Mw / g : a.Mw; const Mr = scaled ? r.Mr / g : a.Mr
  const clause = ['chia cho 1,6 như C2.1(4)', 'divided by 1.6 as in C2.1(4)']
  const steps = scaled ? [...r.steps.slice(0, Ma > 0 ? -1 : undefined), step('M_{w}', `M_{γ}/${g}`, '[M] / [g]', { M: r.Mw, g }, Mw, 'kN·m', clause), ...(Ma > 0 ? [r.steps.at(-1), step('M_{r}', `M_{r,γ}/${g}`, '[M] / [g]', { M: r.Mr, g }, Mr, 'kN·m', clause)] : [])] : a.steps
  return { g, a, r, scaled, Mw, Mr, name: Ma > 0 ? 'M_{r}' : 'M_{w}', steps }
}
/**
 * Largest sagging moment in the span with the antisymmetric frame moment Ma (N·mm), w in N/mm:
 * at x = L/2 − 2Ma/(wL) from the far end while Ma ≤ wL²/4, else at the far end itself.
 */
export function spanMoment(w, L, Mw, Ma) {
  const Mmid = w * L ** 2 / 8 - Mw
  if (!(Ma > 0)) return { Mmid, M: Mmid, x: L / 2, inside: true }
  const inside = w > 0 && Ma <= w * L ** 2 / 4
  return inside ? { Mmid, M: Mmid + 2 * Ma ** 2 / (w * L ** 2), x: L / 2 - 2 * Ma / (w * L), inside } : { Mmid, M: Ma - Mw, x: 0, inside }
}
/** Line of the rotation that goes with the moment Mr. */
function rotationStep(i, c, a, label) {
  const M = a.name
  if (c.linear) return step(label, `${M}/K_{s}`, '[M] / ([K] · 10^{6}) · 1000', { M: a.Mr, K: i.conn.Ks }, a.rotation * 1000, '', COMM)
  return step(label, `θ_{0}(${M}/M_{u})/(1 − (${M}/M_{u})^{n})^{1/n}`, '[o] · ([M] / [U]) / (1 − ([M] / [U])^{[n]})^{1 / [n]}', { o: c.theta0 * 1000, M: a.Mr, U: c.Mu, n: c.n }, a.rotation * 1000, '', `${KC} Eq. 16`)
}
export const classOf = alpha => (alpha >= FR_LIMIT ? 'FR' : alpha <= SIMPLE_LIMIT ? 'SIMPLE' : 'PR')

const TYPES = [['TSDW', 'Thép góc trên, dưới và hai thép góc bụng', 'Top and seat angles with double web angles'], ['TS', 'Thép góc trên và dưới, không có thép góc bụng', 'Top and seat angles without web angles'], ['DWA', 'Hai thép góc bụng', 'Double web angles'], ['SWA', 'Một thép góc bụng', 'Single web angle'], ['USER', 'Nhập n', 'Entered n']]

export const partiallyRestrained = {
  id: 'partially_restrained', title: ['Liên kết nửa cứng (PR): đánh giá theo đường dầm', 'Partially restrained (PR) connection: beam-line assessment'],
  basis: ['AISC 360-10 B3.6b và Phần chú giải B3.6 (phân loại theo K_{s}L/EI, khả năng chịu mô men, khả năng xoay); đường dầm theo phương trình góc xoay (cũng là Bảng 6 của AISC Design Guide 8); mô hình lũy thừa ba tham số theo Kishi, Chen, Goto và Matsuoka, AISC Engineering Journal, quý 3 năm 1993.', 'AISC 360-10 B3.6b and the Commentary on B3.6 (classification by K_{s}L/EI, moment strength, rotation capacity); beam line from the slope-deflection equations (also Table 6 of AISC Design Guide 8); three-parameter power model by Kishi, Chen, Goto and Matsuoka, AISC Engineering Journal, 3rd quarter 1993.'],
  scope: ['Công cụ hỗ trợ phân tích, không phải thiết kế chi tiết liên kết: dầm tiết diện không đổi, nhịp L, tải phân bố đều w, hai đầu có cùng quan hệ mô men và góc xoay; gối không xoay. Tính phân loại liên kết, mô men đầu dầm và góc xoay tại giao điểm đường dầm, mô men lớn nhất trong nhịp và độ võng giữa nhịp; kiểm tra mô men liên kết và góc xoay yêu cầu.', 'Analysis aid, not a design of the connection parts: prismatic beam of span L under a uniform load w with the same moment-rotation law at both ends, on supports that do not rotate. Gives the classification of the connection, the end moment and rotation at the beam-line intersection, the largest span moment and the midspan deflection, and checks the connection moment and the required rotation.'],
  sections: [
    { title: ['Dầm', 'Beam'], fields: [num('L', 'Nhịp L', 'Span L', 8000), num('beam.d', 'Chiều cao d', 'Depth d', 457), num('beam.bf', 'Rộng cánh b_{f}', 'Flange width b_{f}', 190), num('beam.tf', 'Dày cánh t_{f}', 'Flange thickness t_{f}', 14.5), num('beam.tw', 'Dày bụng t_{w}', 'Web thickness t_{w}', 9), num('beam.Ix', 'I_{x} (mm⁴)', 'I_{x} (mm⁴)', 333e6), num('beam.Zx', 'Z_{x} (mm³)', 'Z_{x} (mm³)', 1650e3), num('beam.Fy', 'F_{y} (MPa)', 'F_{y} (MPa)', 345)] },
    { title: ['Liên kết: quan hệ mô men và góc xoay', 'Connection: moment-rotation law'], fields: [
      pick('model', 'Mô hình', 'Model', 'LINEAR', [['LINEAR', 'Nhập độ cứng cát tuyến K_{s} và M_{n}', 'Entered secant stiffness K_{s} and M_{n}'], ['POWER', 'Mô hình lũy thừa ba tham số (R_{ki}, M_{u}, n)', 'Three-parameter power model (R_{ki}, M_{u}, n)']]),
      num('conn.Ks', 'Độ cứng cát tuyến K_{s} (kN·m/rad)', 'Secant stiffness K_{s} (kN·m/rad)', 60000, { show: f => !power(f) }), num('conn.Mn', 'Khả năng chịu mô men danh nghĩa M_{n} (kN·m)', 'Nominal moment strength M_{n} (kN·m)', 300, { show: f => !power(f) }),
      num('pm.Rki', 'Độ cứng ban đầu R_{ki} (kN·m/rad)', 'Initial stiffness R_{ki} (kN·m/rad)', 90000, { show: power }), num('pm.Mu', 'Mô men giới hạn M_{u} (kN·m)', 'Ultimate moment M_{u} (kN·m)', 340, { show: power }),
      pick('pm.type', 'Tham số hình dạng n theo loại liên kết', 'Shape parameter n by connection type', 'TSDW', TYPES, { show: power }), num('pm.n', `Tham số hình dạng n (${String(N_RANGE[0]).replace('.', ',')} đến ${N_RANGE[1]})`, `Shape parameter n (${N_RANGE[0]} to ${N_RANGE[1]})`, 1.2, { show: f => power(f) && f.pm.type === 'USER', min: N_RANGE[0], max: N_RANGE[1] }),
      pick('conn.phi', 'Hệ số φ của trạng thái giới hạn chi phối M_{n}', 'φ of the limit state that governs M_{n}', '0.75', [['0.75', 'φ = 0,75 (bu lông, đường hàn, kéo đứt)', 'φ = 0.75 (bolts, welds, rupture)'], ['0.9', 'φ = 0,90 (chảy dẻo)', 'φ = 0.90 (yielding)']]),
      num('conn.thetaU', 'Khả năng xoay θ_{u} (rad), tính toán không lấy quá 0,03', 'Rotation capacity θ_{u} (rad), not more than 0.03 is used', 0.03)] },
    { title: ['Điều kiện sử dụng', 'Serviceability'], fields: [num('ws', 'Tải phân bố đều tiêu chuẩn w_{s} (kN/m)', 'Service uniform load w_{s} (kN/m)', 20), num('defl', 'Giới hạn độ võng L/…', 'Deflection limit L/…', 360)] },
  ],
  loads: [['w', ['Tải phân bố đều w', 'Uniform load w'], 'kN/m'], ['M', ['Mô men đầu dầm từ phân tích khung M_{a}', 'End moment from the frame analysis M_{a}'], 'kN·m']],
  cases: [{ w: 30, M: 15 }],
  geometryErrors: i => {
    const b = i.beam; const out = [...(2 * b.tf >= b.d ? ['beam.tf'] : []), ...(b.tw >= b.bf ? ['beam.tw'] : []), ...(i.L <= 2 * b.d ? ['L'] : []), ...(b.Ix > b.bf * b.d ** 3 / 12 ? ['beam.Ix'] : []), ...(b.Zx > b.bf * b.d ** 2 / 4 ? ['beam.Zx'] : [])]
    // I_x and Z_x of one section: Z_x is not below S_x = 2I_x/d and the shape factor Z_x/S_x is not above 1.5 (solid rectangle).
    // Which of the two is wrong cannot be told, so both are named.
    const Sx = 2 * b.Ix / b.d; if (!out.includes('beam.Ix') && !out.includes('beam.Zx') && (b.Zx < Sx * (1 - 1e-9) || b.Zx > 1.5 * Sx * (1 + 1e-9))) out.push('beam.Ix', 'beam.Zx')
    return out
  },
  run(ctx, i, load) {
    const { beam: b, L } = i; const c = connectionOf(i); const w = Math.abs(load.w); const Ma = Math.abs(load.M); const EI = E * b.Ix; const law = lawSteps(i, c)
    const phi = Number(i.conn.phi); const Mp = b.Fy * b.Zx

    // Strength level: connection moment. ASD with a nonlinear law: analysis at 1.6 times the combination, moments divided by 1.6.
    const q = strengthLevel(i, c, w, Ma, ctx.lrfd); const { a, r, g } = q; const lead = [...law, ...q.steps]
    ctx.check('strength', 'beam', limit(['Liên kết: mô men yêu cầu so với khả năng chịu mô men', 'Connection: required moment against the moment strength'], c.Mn, phi, 'kN·m', 'B3.6b', strengthSteps(i, c)), q.Mr, lead)

    // Rotation required at the strength limit state; ASD loads are raised by 1.6 (Commentary B3.6). Capacity not above 0.03 rad.
    const rotLabel = ['Liên kết: góc xoay yêu cầu so với khả năng xoay', 'Connection: required rotation against the rotation capacity']
    const cap = Math.min(i.conn.thetaU, THETA_MAX); const capped = i.conn.thetaU > THETA_MAX
    if (r.rotation === null) ctx.review('rotation', 'beam', rotLabel, ['Mô men yêu cầu không nhỏ hơn M_{u} của mô hình lũy thừa nên không xác định được góc xoay.', 'The required moment is not below M_{u} of the power model, so the rotation is not defined.'])
    else {
      const ratio = r.rotation / cap
      const linearAsd = c.linear && g !== 1 // a line through the origin: 1.6 times the moment gives 1.6 times the rotation
      const lines = linearAsd ? [...law, ...a.steps, step('θ_{r} (mrad)', `${g}${a.name}/K_{s}`, '[g] · [M] / ([K] · 10^{6}) · 1000', { g, M: a.Mr, K: i.conn.Ks }, r.rotation * 1000, '', COMM)] : [...law, ...r.steps, rotationStep(i, c, r, 'θ_{r} (mrad)')]
      const limitLine = capped ? step('θ_{u,d} (mrad)', `min(θ_{u}; ${THETA_MAX}) · 1000`, `min([u]; ${THETA_MAX}) · 1000`, { u: i.conn.thetaU }, cap * 1000, '', COMM) : given('θ_{u} (mrad)', cap * 1000, '', COMM, ['khả năng xoay đã nhập', 'entered rotation capacity'])
      ctx.interaction('rotation', 'beam', rotLabel, ratio, [...lines, limitLine, step(['Tỉ số', 'Ratio'], capped ? 'θ_{r}/θ_{u,d}' : 'θ_{r}/θ_{u}', '[t] / [u]', { t: r.rotation * 1000, u: cap * 1000 }, ratio, '', COMM)], COMM)
    }
    if (!ctx.lrfd) ctx.note(`ASD: góc xoay yêu cầu ở trạng thái giới hạn độ bền được tính với ${ASD_ROTATION} lần tổ hợp ASD (Phần chú giải AISC 360-10 B3.6).`, `ASD: the rotation required at the strength limit state is found at ${ASD_ROTATION} times the ASD combination (AISC 360-10 Commentary B3.6).`)
    if (q.scaled) ctx.note(`ASD với quan hệ phi tuyến: mô men đầu dầm và mô men trong nhịp lấy từ chính phân tích ở ${ASD_ROTATION} lần tổ hợp ASD rồi chia cho ${ASD_ROTATION}, theo cách AISC 360-10 C2.1(4) quy định cho phân tích bậc hai; góc xoay yêu cầu không chia.`, `ASD with a nonlinear law: the end moment and the span moment are taken from the same analysis at ${ASD_ROTATION} times the ASD combination and divided by ${ASD_ROTATION}, the way AISC 360-10 C2.1(4) prescribes for a second-order analysis; the required rotation is not divided.`)
    if (capped) ctx.note(`θ_{u} đã nhập = ${show(i.conn.thetaU)} rad lớn hơn ${THETA_MAX} rad: kiểm tra dùng ${THETA_MAX} rad. Phần chú giải AISC 360-10 B3.6 (Connection Ductility) cho rằng không nên dựa vào các góc xoay lớn hơn trong thiết kế.`, `The entered θ_{u} = ${show(i.conn.thetaU)} rad is above ${THETA_MAX} rad: the check uses ${THETA_MAX} rad. AISC 360-10 Commentary B3.6 (Connection Ductility) holds that it is not prudent to rely on larger rotations in design.`)
    ctx.note(`θ_{u} phải là góc xoay tại đó sức kháng của liên kết giảm còn 0,8M_{n}, lấy từ thí nghiệm hoặc mô hình của chính liên kết, và không quá ${THETA_MAX} rad (Phần chú giải AISC 360-10 B3.6). Chương trình không tính θ_{u}.`, `θ_{u} has to be the rotation at which the resistance of the connection has dropped to 0.8M_{n}, from a test or a model of the connection itself, and not more than ${THETA_MAX} rad (AISC 360-10 Commentary B3.6). It is not derived here.`)

    // Beam: end moment and largest span moment with the semi-rigid ends
    const yielding = label => limit(label, Mp, 0.9, 'kN·m', 'F2.1', [step('M_{p}', 'F_{y}Z_{x}', '[F] · [Z]', { F: b.Fy, Z: b.Zx }, Mp, 'kN·m', 'F2.1 (F2-1)')])
    ctx.check('beamEnd', 'beam', yielding(['Dầm: mô men tại đầu dầm (chảy dẻo)', 'Beam: moment at the end (yielding)']), q.Mr, lead)
    const sp = spanMoment(w, L, q.Mw, Ma); const Mmid = sp.Mmid; const statics = ['tĩnh học', 'statics']
    const spanSteps = Ma > 0 && !sp.inside ? [step('M_{span}', 'M_{a} − M_{w}', '[a] − [M]', { a: Ma, M: q.Mw }, sp.M, 'kN·m', ['M_{a} > wL^{2}/4: lớn nhất tại đầu xa', 'M_{a} > wL^{2}/4: largest at the far end'])]
      : [step('M_{mid}', 'wL^{2}/8 − M_{w}', '[w] · [L]^{2} / 8 − [M]', { w, L, M: q.Mw }, Mmid, 'kN·m', statics),
        ...(Ma > 0 ? [step('x_{m}', 'L/2 − 2M_{a}/(wL)', '[L] / 2 − 2 · [a] / ([w] · [L])', { L, a: Ma, w }, sp.x, 'mm', ['vị trí mô men lớn nhất, tính từ đầu xa', 'position of the largest moment, from the far end']), step('M_{span}', 'M_{mid} + 2M_{a}^{2}/(wL^{2})', '[m] + 2 · [a]^{2} / ([w] · [L]^{2})', { m: Mmid, a: Ma, w, L }, sp.M, 'kN·m', statics)] : [])]
    ctx.check('beamSpan', 'beam', yielding(['Dầm: mô men lớn nhất trong nhịp (chảy dẻo)', 'Beam: largest span moment (yielding)']), sp.M, [...lead, ...spanSteps])

    // Far end with the frame moment: M_w − M_a, reversed when M_a > M_w
    const Mfar = q.Mw - Ma
    if (Ma > 0 && Mfar < 0) ctx.review('farEnd', 'beam', ['Liên kết đầu xa: mô men đổi dấu', 'Far-end connection: reversed moment'], [`Liên kết đầu xa chịu M_{a} − M_{w} = ${show(-Mfar / 1e6)} kN·m ngược dấu với mô men do w. Quan hệ mô men và góc xoay đã nhập chỉ được dùng cho một chiều uốn: cần xác nhận độ cứng, M_{n} và θ_{u} của liên kết theo chiều ngược lại (ví dụ thép góc trên và dưới khác nhau, hoặc có bản sàn liên hợp).`, `The far-end connection carries M_{a} − M_{w} = ${show(-Mfar / 1e6)} kN·m of the sign opposite to the moment from w. The entered moment-rotation law is used for one direction of bending only: the stiffness, M_{n} and θ_{u} of the connection in the reverse direction have to be confirmed (for example unequal top and seat angles, or a composite slab).`])

    // Service level: secant stiffness, classification, deflection
    const s = analyse(i, c, i.ws, 0, 1, 's'); const Ks = c.linear ? i.conn.Ks : s.Mw / s.theta / 1e6; const alpha = Ks * 1e6 * L / EI; const cls = classOf(alpha)
    const delta = 5 * i.ws * L ** 4 / (384 * EI) - s.Mw * L ** 2 / (8 * EI); const allow = L / i.defl; const use = delta / allow
    ctx.interaction('deflection', 'beam', ['Dầm: độ võng giữa nhịp dưới tải tiêu chuẩn', 'Beam: midspan deflection under the service load'], use, [...law, ...s.steps,
      ...(c.linear ? [] : [step('K_{s}', 'M_{s}/θ_{s}', '[M] / ([t] / 1000) / 10^{6}', { M: s.Mw, t: s.theta * 1000 }, Ks, 'kN·m/rad', `${COMM} (C-B3-6)`)]),
      step('K_{s}L/EI', '', '[K] · 10^{6} · [L] / ([E] · [I])', { K: Ks, L, E, I: b.Ix }, alpha, '', COMM),
      step('δ', '5w_{s}L^{4}/(384EI) − M_{s}L^{2}/(8EI)', '5 · [w] · [L]^{4} / (384 · [E] · [I]) − [M] · [L]^{2} / (8 · [E] · [I])', { w: i.ws, L, E, I: b.Ix, M: s.Mw }, delta, 'mm', ['cộng tác dụng đàn hồi', 'elastic superposition']),
      step('δ_{a}', `L/${show(i.defl)}`, '[L] / [r]', { L, r: i.defl }, allow, 'mm', ['giới hạn đã nhập', 'entered limit']),
      step(['Tỉ số', 'Ratio'], 'δ/δ_{a}', '[d] / [a]', { d: delta, a: allow }, use, '', 'L3')], 'L3')

    const cl = { FR: [`có thể coi là ngàm hoàn toàn (FR), K_{s}L/EI ≥ ${FR_LIMIT}`, `it may be considered fully restrained (FR), K_{s}L/EI ≥ ${FR_LIMIT}`], SIMPLE: [`có thể coi là liên kết khớp (simple), K_{s}L/EI ≤ ${SIMPLE_LIMIT}; có thể bỏ qua mô men đầu dầm`, `it may be considered simple, K_{s}L/EI ≤ ${SIMPLE_LIMIT}; the end moment may be neglected`], PR: [`liên kết nửa cứng (PR), ${SIMPLE_LIMIT} < K_{s}L/EI < ${FR_LIMIT}; phân tích kết cấu phải kể đến độ cứng, độ bền và độ dẻo của liên kết`, `partially restrained (PR), ${SIMPLE_LIMIT} < K_{s}L/EI < ${FR_LIMIT}; the structural analysis has to include the stiffness, strength and ductility of the connection`] }[cls]
    ctx.note(`Phân loại theo độ cứng ở tải tiêu chuẩn: K_{s} = ${show(Ks)} kN·m/rad, K_{s}L/EI = ${r2(alpha)}: ${cl[0]} (Phần chú giải AISC 360-10 B3.6).`, `Classification by stiffness at the service load: K_{s} = ${show(Ks)} kN·m/rad, K_{s}L/EI = ${r2(alpha)}: ${cl[1]} (AISC 360-10 Commentary B3.6).`)
    const mm = c.Mn / Mp
    ctx.note(`Phân loại theo độ bền: M_{n}/M_{p} = ${r2(mm)}: ${mm >= 1 ? 'liên kết đủ bền (độ bền không nhỏ hơn mô men dẻo của dầm)' : mm < 0.2 ? 'nhỏ hơn 0,2; Phần chú giải B3.6 cho phép coi liên kết truyền dưới 20% M_{p} ở góc xoay 0,02 rad là không có khả năng chịu uốn' : 'liên kết bền một phần, biến dạng có thể tập trung tại liên kết'}.`, `Classification by strength: M_{n}/M_{p} = ${r2(mm)}: ${mm >= 1 ? 'full strength (not less than the plastic moment of the beam)' : mm < 0.2 ? 'below 0.2; Commentary B3.6 allows a connection that transmits less than 20% of M_{p} at a rotation of 0.02 rad to be taken as having no flexural strength' : 'partial strength, deformations can concentrate in the connection'}.`)
    if (c.linear) ctx.note('K_{s} đã nhập được dùng cho mọi mức tải. Quan hệ mô men và góc xoay thực là phi tuyến: ở mức tải tính toán độ cứng cát tuyến nhỏ hơn, khi đó mô men đầu dầm giảm, mô men giữa nhịp và góc xoay tăng. Nên nhập K_{s} ứng với mức tải đang xét hoặc dùng mô hình lũy thừa.', 'The entered K_{s} is used at every load level. The real moment-rotation law is nonlinear: at the strength level the secant stiffness is lower, so the end moment drops while the midspan moment and the rotation grow. Enter K_{s} for the load level considered or use the power model.')
    else {
      ctx.note('Mô hình lũy thừa: M = R_{ki}θ/(1 + (θ/θ_{0})^{n})^{1/n}, θ_{0} = M_{u}/R_{ki}; n theo Bảng 1 của Kishi, Chen, Goto và Matsuoka (1993), Design Aid of Semi-rigid Connections for Frame Analysis, AISC Engineering Journal, quý 3 năm 1993; các hằng số đã được đối chiếu với nội dung bài báo trong kho lưu trữ của tạp chí. R_{ki} và M_{u} phải lấy từ thí nghiệm hoặc tính riêng: chương trình không tính chúng từ kích thước thép góc.', 'Power model: M = R_{ki}θ/(1 + (θ/θ_{0})^{n})^{1/n}, θ_{0} = M_{u}/R_{ki}; n from Table 1 of Kishi, Chen, Goto and Matsuoka (1993), Design Aid of Semi-rigid Connections for Frame Analysis, AISC Engineering Journal, 3rd quarter 1993; the constants were compared with the text of the article in the archive of the journal. R_{ki} and M_{u} have to come from tests or a separate calculation: they are not derived from the angle sizes here.')
      ctx.note('Đường cong không có đỉnh nên M_{n} lấy bằng mô men tại góc xoay 0,02 rad (Phần chú giải AISC 360-10 B3.6).', 'The curve has no peak, so M_{n} is the moment at a rotation of 0.02 rad (AISC 360-10 Commentary B3.6).')
    }
    if (Ma > 0) ctx.note('M_{a} được cộng trị tuyệt đối vào mô men đầu dầm do w và coi là phản đối xứng (do chuyển vị ngang), nên không làm đổi mô men và độ võng tại giữa nhịp, nhưng dời mô men lớn nhất trong nhịp về phía đầu xa. M_{a} phải lấy từ phân tích khung có kể đến độ cứng liên kết.', 'M_{a} is added in absolute value to the end moment from w and taken as antisymmetric (sway), so it changes neither the moment nor the deflection at midspan, but it moves the largest span moment towards the far end. M_{a} has to come from a frame analysis that includes the connection stiffness.')
    if (Ma > 0 && Mfar >= 0) ctx.note(`Liên kết đầu xa chịu M_{w} − M_{a} = ${show(Mfar / 1e6)} kN·m, cùng dấu và nhỏ hơn mô men đã kiểm tra.`, `The far-end connection carries M_{w} − M_{a} = ${show(Mfar / 1e6)} kN·m, of the same sign and smaller than the moment checked.`)
    if (Ma > 0 && !c.linear) ctx.note('Mô hình lũy thừa với M_{a}: M_{w} được tìm với hai đầu giống nhau rồi cộng M_{a}. Khi có M_{a} hai đầu làm việc ở hai điểm khác nhau trên đường cong nên phép cộng này là gần đúng; kết quả chính xác cần phân tích khung phi tuyến.', 'Power model with M_{a}: M_{w} is found with both ends alike and M_{a} is then added. With M_{a} the two ends work at different points of the curve, so this superposition is approximate; an exact result needs a nonlinear frame analysis.')
    ctx.note('Không kiểm tra: các bộ phận của liên kết (thép góc, bu lông, đường hàn, cánh và bụng cột) quyết định M_{n} và θ_{u}; độ mềm của cột và vùng nút; ổn định khung và hiệu ứng bậc hai; lực cắt, oằn bên xoắn và ổn định cục bộ của dầm (M_{p} giả thiết tiết diện đặc chắc, giằng đầy đủ); tải lặp và động đất.', 'Not checked: the connection parts (angles, bolts, welds, column flange and web) that set M_{n} and θ_{u}; flexibility of the column and of the panel zone; frame stability and second-order effects; shear, lateral-torsional and local buckling of the beam (M_{p} assumes a compact, fully braced section); cyclic and seismic loading.')
    return { Ks, alpha, classification: cls, Mn: c.Mn, Mend: q.Mr, Mw: q.Mw, theta: a.rotation, thetaRequired: r.rotation, Mmid, Mspan: sp.M, delta }
  },
  figure(i, result, vi) {
    const f = F.canvas(760, 380); const { beam: b } = i; const L = fin(i.L, 8000); const d = fin(b?.d, 400); const px = f.view(0, 0, 1)
    // Elevation to scale
    const k = 330 / L; const v = f.view(50, 95, k); const col = Math.max(0.03 * L, 0.6 * d)
    for (const x of [-col, L]) v.rect(x, -1.2 * d, col, 3.4 * d, F.LIGHT)
    v.rect(0, 0, L, d); v.rect(0, 0, L, fin(b?.tf, 12)); v.rect(0, d - fin(b?.tf, 12), L, fin(b?.tf, 12))
    for (const x of [0, L]) v.circle(x, d / 2, 5 / k, F.PLATE)
    for (let q = 0; q <= 10; q++) { const x = L * q / 10; v.line(x, -32 / k, x, -6 / k, F.WELD, 1.2); v.line(x - 3 / k, -11 / k, x, -6 / k, F.WELD, 1.2); v.line(x + 3 / k, -11 / k, x, -6 / k, F.WELD, 1.2) }
    v.line(0, -32 / k, L, -32 / k, F.WELD, 1.2); v.text(L / 2, -38 / k, 'w', { fill: F.WELD })
    v.dimH(d + 16 / k, 0, L, `L = ${show(L)}`); v.dimV(L + col + 8 / k, 0, d, `d = ${show(d)}`)
    f.text(215, 30, vi ? 'Sơ đồ dầm (đúng tỉ lệ), chấm tròn: liên kết nửa cứng' : 'Beam layout (to scale), dots: partially restrained joints', { fill: F.MUTED })
    // Bending moments of the first combination
    const w = Math.abs(i.cases?.[0]?.w ?? 0); const Ma = Math.abs(i.cases?.[0]?.M ?? 0); let c = null; let a = null
    let Mw = NaN
    try { c = connectionOf(i); const q = strengthLevel(i, c, w, Ma, i.method !== 'ASD'); a = q.a; Mw = q.Mw } catch { c = null }
    const ok = c && a && [a.MF, a.Mw, Mw, a.theta, c.Mn].every(Number.isFinite) && Number.isFinite(i.conn?.thetaU)
    if (ok && a.MF > 0) {
      const M0 = w * L ** 2 / 8; const y0 = 250; const ky = 70 / M0; const pts = []; for (let q = 0; q <= 24; q++) { const x = L * q / 24; pts.push([50 + x * k, y0 + (w * x * (L - x) / 2 - Mw) * ky]) }
      px.line(50, y0, 50 + L * k, y0, F.INK, 0.8); px.poly([[50, y0], ...pts, [50 + L * k, y0]], F.STEEL, { 'fill-opacity': 0.6 })
      f.text(50 + L * k / 2, y0 + (M0 - Mw) * ky + 16, `M_{mid} = ${show((M0 - Mw) / 1e6)} kN·m`); f.text(50, y0 - Mw * ky - 6, `M_{w} = ${show(Mw / 1e6)} kN·m`, { 'text-anchor': 'start' })
      f.text(215, 352, vi ? 'Biểu đồ mô men do w, tổ hợp đầu tiên' : 'Bending moments from w, first combination', { fill: F.MUTED })
    }
    // Moment-rotation diagram: connection curve and beam line
    if (ok) {
      const x0 = 470; const y0 = 300; const W = 250; const H = 230; const tss = a.MF > 0 ? a.MF / a.kb : 0; const tMax = Math.max(1.15 * tss, 2 * a.theta, 0.004); const top = Math.max(a.MF, c.Mn, 1) * 1.1
      const X = t => x0 + W * t / tMax; const Y = M => y0 - H * Math.min(M, top) / top
      px.line(x0, y0, x0 + W, y0, F.INK, 1); px.line(x0, y0, x0, y0 - H, F.INK, 1)
      for (let q = 0; q < 40; q++) { const t1 = tMax * q / 40; const t2 = tMax * (q + 1) / 40; px.line(X(t1), Y(c.curve(t1)), X(t2), Y(c.curve(t2)), F.BOLT, 2) }
      if (tss > 0) { px.line(X(0), Y(a.MF), X(tss), Y(0), F.INK, 1.6); px.circle(X(a.theta), Y(a.Mw), 4, F.WELD); f.text(X(a.theta) + 8, Y(a.Mw) - 8, `${show(a.Mw / 1e6)} kN·m; ${show(a.theta * 1000)} mrad`, { 'text-anchor': 'start' }); f.text(x0 - 6, Y(a.MF) + 4, `${show(a.MF / 1e6)}`, { 'text-anchor': 'end', fill: F.MUTED }) }
      px.line(x0, Y(c.Mn), x0 + W, Y(c.Mn), F.MUTED, 0.8, { 'stroke-dasharray': '4 3' }); f.text(x0 + W, Y(c.Mn) - 5, `M_{n} = ${show(c.Mn / 1e6)} kN·m`, { 'text-anchor': 'end', fill: F.MUTED })
      f.text(x0 + W, y0 + 16, `θ, ${show(tMax * 1000)} mrad`, { 'text-anchor': 'end', fill: F.MUTED }); f.text(x0, y0 - H - 8, 'M (kN·m)', { 'text-anchor': 'start', fill: F.MUTED })
      f.text(x0 + W / 2, 352, vi ? 'Nâu: liên kết; đen: đường dầm' : 'Brown: connection; black: beam line', { fill: F.MUTED })
      if (Number.isFinite(result?.geometry?.alpha)) f.text(x0 + W / 2, 30, `K_{s}L/EI = ${r2(result.geometry.alpha)} (${result.geometry.classification === 'SIMPLE' ? (vi ? 'khớp' : 'simple') : result.geometry.classification})`)
    }
    return f
  },
}

/** 3D model: the beam over its span between two supports, drawn from the entered sizes. */
export function model3d(input, vi) {
  const s = scene(); const b = input?.beam ?? {}; const L = fin(input?.L, 8000); const d = fin(b.d, 400); const bf = fin(b.bf, 200); const tf = Math.min(fin(b.tf, 12), d / 2.2); const tw = Math.min(fin(b.tw, 8), bf)
  const margin = Math.max(200, 0.6 * d); const zTop = d + margin; const H = d + 2 * margin; const t = Math.max(20, 0.05 * d); const wide = bf + 160; const LOAD = '#1d4ed8'
  for (const x of [-t, L]) s.box(x, -wide / 2, 0, t, wide, H, F.LIGHT)
  s.box(0, -bf / 2, zTop - tf, L, bf, tf, F.STEEL); s.box(0, -bf / 2, zTop - d, L, bf, tf, F.STEEL); s.box(0, -tw / 2, zTop - d + tf, L, tw, d - 2 * tf, F.STEEL)
  // Partially restrained joints: a blue line across each end of the beam
  for (const x of [0, L]) for (const z of [zTop, zTop - d]) s.line([x, -bf / 2, z], [x, bf / 2, z], { color: LOAD, w: 3.2 })
  // Uniform load
  const up = Math.max(0.5 * d, 180)
  for (let q = 0; q <= 8; q++) { const x = L * q / 8; s.line([x, 0, zTop + up], [x, 0, zTop], { color: LOAD, w: 2 }); for (const m of [-1, 1]) s.line([x, 0, zTop], [x + m * 0.12 * up, 0, zTop + 0.3 * up], { color: LOAD, w: 2 }) }
  s.line([0, 0, zTop + up], [L, 0, zTop + up], { color: LOAD, w: 2 })
  s.dim([0, -bf / 2, zTop - d], [L, -bf / 2, zTop - d], [0, -80, -margin * 0.6], `L = ${show(L)}`)
  s.dim([L, -bf / 2, zTop - d], [L, -bf / 2, zTop], [0, -wide / 2 - 40, 0], `d = ${show(d)}`)
  const linear = input?.model !== 'POWER'; const val = (v, unit) => (Number.isFinite(v) ? `${show(v)} ${unit}` : '?')
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${show(d)} × ${show(bf)} × ${show(tf)} × ${show(tw)}, L = ${show(L)}`,
    linear ? `${vi ? 'Liên kết nửa cứng hai đầu' : 'Partially restrained joints at both ends'}: K_{s} = ${val(input?.conn?.Ks, 'kN·m/rad')}, M_{n} = ${val(input?.conn?.Mn, 'kN·m')}` : `${vi ? 'Liên kết nửa cứng hai đầu, mô hình lũy thừa' : 'Partially restrained joints at both ends, power model'}: R_{ki} = ${val(input?.pm?.Rki, 'kN·m/rad')}, M_{u} = ${val(input?.pm?.Mu, 'kN·m')}`,
    `θ_{u} = ${Number.isFinite(input?.conn?.thetaU) ? input.conn.thetaU : '?'} rad`, vi ? 'Xanh: tải phân bố đều w và vị trí liên kết' : 'Blue: uniform load w and the joints')
  return [{ title: vi ? 'Mô hình 3D của dầm và liên kết, mm' : '3D model of the beam and its joints, mm', scene: s, view: { az: -62, el: 14 } }]
}
