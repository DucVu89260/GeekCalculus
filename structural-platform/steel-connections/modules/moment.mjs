/** Moment connections of a beam to a column flange, and bolted or welded splices of I members. */
import { given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { named, pretensionNote, slipCheck, slotDirection, T } from './shear.mjs'
const { num, zero, pick, tick, show, fit } = F

const FL = ['Cánh dầm', 'Beam flange']; const FP = ['Bản nối cánh', 'Flange plate']; const WP = ['Bản nối bụng', 'Web plate']; const CO = ['Cột', 'Column']
/** Flange force from M and N at the given lever arm; N is shared by the two flanges. */
export function flangeForce(ctx, load, arm, armText, sign = 1) {
  const M = Math.abs(load.M); const A = Math.max(0, sign * load.N); const Ff = M / arm + A / 2
  return { Ff, step: step(ctx.lrfd ? 'P_{uf}' : 'P_{af}', `M/${armText} + N/2`, '[M] / [a] + [N] / 2', { M, a: arm, N: A }, Ff, 'kN', 'J10') }
}

// ---- column side ----
export const columnExtra = [zero('column.A', 'Diện tích cột A_{g} (mm²)', 'Column area A_{g} (mm²)', 16000), zero('column.end', 'Đỉnh cột đến cánh dầm (0: cột liên tục)', 'Column end to the beam flange (0: continuous)'), tick('column.both', 'Có dầm ở cả hai phía cột', 'Beams on both sides of the column'), tick('column.stiff', 'Cột có sườn ngang (continuity plates)', 'Column has continuity plates'),
  num('column.bs', 'Sườn: bề rộng mỗi bên b_{s}', 'Stiffener width each side b_{s}', 120, { show: f => f.column.stiff }), num('column.ts', 'Sườn: chiều dày t_{s}', 'Stiffener thickness t_{s}', 14, { show: f => f.column.stiff }), num('column.clip', 'Sườn: vát góc', 'Stiffener corner clip', 25, { show: f => f.column.stiff }), num('column.Fys', 'Sườn: F_{y} (MPa)', 'Stiffener F_{y} (MPa)', 345, { show: f => f.column.stiff }), zero('column.td', 'Bản ốp bụng cột (doubler)', 'Web doubler plate thickness')]
export const columnLoads = [['Pc', ['Lực dọc cột P', 'Column axial P'], 'kN'], ['Vc', ['Lực cắt cột V_{c}', 'Column shear V_{c}'], 'kN'], ['M2', ['Mô men dầm đối diện', 'Moment of the other beam'], 'kN·m']]
/** Flange and web of the column under the beam flange forces, J10. `lb` = thickness of what delivers the force; `width` its width. */
export function columnSide(ctx, i, load, { Ft, Fc, lb, width, arm, lead }) {
  if (i.deliver) { i.deliver({ lb, width, arm }); return } // a joint checks its column once, with the forces of all its beams
  const c = i.column; const end = c.end > 0 ? c.end : Infinity
  const tens = [['colFlange', P.flangeBending(c, { end })], ['colYieldT', P.webYielding(c, { lb, end })]]
  const comp = [['colYieldC', P.webYielding(c, { lb, end })], ['colCripple', P.webCrippling(c, { lb, end })], ...(c.both ? [['colBuckle', P.webBuckling(c, { end })]] : [])]
  if (width < 0.15 * c.bf) tens.shift()
  if (!c.stiff) {
    for (const [id, s] of tens) if (id !== 'colYieldT' || Ft > Fc) ctx.check(id, 'column', named(CO, s), Ft, lead)
    for (const [id, s] of comp) ctx.check(id, 'column', named(CO, s), Fc, lead)
  } else {
    const net = 2 * (c.bs - c.clip) * c.ts
    for (const [id, list, Ff, vi, en] of [['stiffTension', tens, Ft, 'Sườn ngang chịu kéo', 'Continuity plates in tension'], ['stiffCompression', comp, Fc, 'Sườn ngang chịu nén', 'Continuity plates in compression']]) {
      const least = list.map(s => ({ s: s[1], a: ctx.available(s[1].Rn, s[1].phi) })).reduce((a, b) => (b.a < a.a ? b : a))
      const need = Math.max(0, Ff - least.a)
      ctx.check(id, 'column', P.tensionYield({ Ag: net, Fy: c.Fys }, [vi, en]), need, [...(lead ?? []), given('R_{c}', least.a, 'kN', least.s.clause, [`khả năng nhỏ nhất của cột khi không có sườn: ${least.s.label[0].toLowerCase()}`, `least column strength without stiffeners: ${least.s.label[1].toLowerCase()}`]), step('F_{s}', 'P_{f} − R_{c}', 'max(0 ; [P] − [R])', { P: Ff, R: least.a }, need, 'kN', 'J10.8'), step('A_{s}', '2(b_{s} − c)t_{s}', '2 · ([b] − [c]) · [t]', { b: c.bs, c: c.clip, t: c.ts }, net, 'mm²', 'J10.8')])
    }
    // Buckling of the stiffened section, J10.8: two stiffeners with 25tw of web (12tw at the end), length 0.75h
    const h = c.d - 2 * c.k; const strip = (end < c.d / 2 ? 12 : 25) * c.tw; const A = 2 * c.bs * c.ts + strip * c.tw; const I = c.ts * (2 * c.bs + c.tw) ** 3 / 12; const r = Math.sqrt(I / A)
    ctx.check('stiffColumn', 'column', P.compression({ t: r * Math.sqrt(12), width: A / (r * Math.sqrt(12)), L: h, K: 0.75, Fy: Math.min(c.Fy, c.Fys) }, ['Tiết diện sườn và dải bụng chịu nén', 'Stiffeners with web strip in compression']), Fc, [given('A', A, 'mm²', 'J10.8'), given('r', r, 'mm', 'J10.8')])
    ctx.rule('stiffWidth', ['Sườn: b_{s} + t_{cw}/2 ≥ b/3', 'Stiffener: b_{s} + t_{cw}/2 ≥ b/3'], c.bs + c.tw / 2, width / 3, 'min', 'J10.8(1)'); ctx.rule('stiffFit', ['Sườn nằm trong cánh cột', 'Stiffeners within the column flange'], 2 * c.bs + c.tw, c.bf, 'max', 'J10.8')
    ctx.rule('stiffThick', ['Sườn: t_{s} ≥ t/2 và b_{s}/16', 'Stiffener: t_{s} ≥ t/2 and b_{s}/16'], c.ts, Math.max(lb / 2, c.bs / 16), 'min', 'J10.8(2)')
  }
  const M2 = c.both ? Math.abs(load.M2) : 0
  const Vz = Math.max(0, (Math.abs(load.M) + M2) / arm - Math.abs(load.Vc))
  if (c.A > 0) ctx.check('panelZone', 'column', P.panelZone(ctx, c, { P: Math.abs(load.Pc), Ag: c.A, td: c.td }), Vz, [step('V_{pz}', '(M + M_{2})/a − V_{c}', 'max(0 ; ([M] + [N]) / [a] − [V])', { M: Math.abs(load.M), N: M2, a: arm, V: Math.abs(load.Vc) }, Vz, 'kN', 'J10.6')])
  else ctx.review('panelZone', 'column', ['Vùng bụng cột chịu cắt (panel zone)', 'Column panel zone shear'], ['Cần nhập diện tích cột A_{g}.', 'Enter the column area A_{g}.'])
}

// ---- web shear plate with moment connections ----
export const tabFields = v => [num('web.t', 'Dày', 'Thickness', v?.t ?? 10), num('web.L', 'Chiều cao', 'Depth', v?.L ?? 300), num('web.rows', 'Số hàng bu lông', 'Bolt rows', v?.rows ?? 4, { integer: true, min: 2, max: 12 }), num('web.pitch', 'Bước s', 'Pitch s', 75), num('web.leh', 'Mép ngang', 'Horizontal edge', 40), num('web.a', 'Mặt cột đến bu lông', 'Column face to bolts', 60), F.weldField('web.w', 'Chân hàn vào cột, hai phía', 'Fillet to the column, both sides', 6), ...F.steelFields('web')]
export function webTab(ctx, i, V) {
  const { web, beam } = i; const b = B.bolt(i.bolt, i.edition); const dn = B.deducted(b); const lev = (web.L - (web.rows - 1) * web.pitch) / 2
  ctx.check('webBolts', 'web', B.boltLine(ctx, b, { rows: web.rows, pitch: web.pitch, plies: [{ t: web.t, Fu: web.Fu, edge: lev }, { t: beam.tw, Fu: beam.Fu, edge: Infinity }] }, ['Bu lông bụng', 'Web bolts']), V, [], ['Bu lông ở bản bụng', 'Bolts of the web plate'])
  slipCheck(ctx, b, 'webSlip', 'web', V, web.rows)
  ctx.check('webYield', 'web', named(WP, P.shearYield({ Agv: web.L * web.t, Fy: web.Fy })), V); ctx.check('webRupture', 'web', named(WP, P.shearRupture({ Anv: (web.L - web.rows * dn) * web.t, Fu: web.Fu })), V)
  ctx.check('webBlock', 'web', named(WP, P.blockShear({ Agv: (web.L - lev) * web.t, Anv: (web.L - lev - (web.rows - 0.5) * dn) * web.t, Ant: (web.leh - 0.5 * B.deductedAcross(b)) * web.t, Fy: web.Fy, Fu: web.Fu })), V)
  ctx.check('webWeld', 'web', W.fillet({ w: web.w, L: web.L, Fexx: i.weld.Fexx, lines: 2 }, ['Hàn bản bụng vào cột', 'Web plate to column weld']), V)
  ctx.check('beamShear', 'web', named(T.web, P.webShear({ d: beam.d, tw: beam.tw, h: beam.d - 2 * beam.tf, Fy: beam.Fy }, ['Chảy dẻo do cắt', 'Shear yielding'])), V); ctx.check('beamNet', 'web', named(T.web, P.shearRupture({ Anv: (beam.d - web.rows * dn) * beam.tw, Fu: beam.Fu })), V)
  ctx.note('Lệch tâm của bản bụng được bỏ qua vì liên kết cánh giữ góc xoay (AISC Manual Part 12).', 'The eccentricity of the web plate is neglected because the flange connection prevents rotation (AISC Manual Part 12).')
  B.boltRules(ctx, b, { pitch: web.pitch, t: web.t, edges: { wv: [['Bản bụng, mép đứng', 'Web plate, vertical edge'], lev], wh: [['Bản bụng, mép ngang', 'Web plate, horizontal edge'], web.leh] } })
  W.filletRules(ctx, 'webWeld', ['Hàn bản bụng', 'Web plate weld'], { w: web.w, thinner: Math.min(web.t, i.column.tf) })
}
/** Flexural strength of an I member at bolted flanges, F13.1. */
function netFlexure(beam, b, columns) {
  const dn = B.deductedAcross(b); const Afg = beam.bf * beam.tf; const Afn = Afg - columns * dn * beam.tf; const Yt = beam.Fy / beam.Fu <= 0.8 ? 1 : 1.1
  const I = beam.bf * beam.d ** 3 / 12 - (beam.bf - beam.tw) * (beam.d - 2 * beam.tf) ** 3 / 12; const S = 2 * I / beam.d
  const Z = beam.bf * beam.tf * (beam.d - beam.tf) + beam.tw * (beam.d - 2 * beam.tf) ** 2 / 4
  const rupture = beam.Fu * Afn < Yt * beam.Fy * Afg
  const Mn = rupture ? Math.min(beam.Fu * Afn / Afg * S, beam.Fy * Z) : beam.Fy * Z
  return limit(['Dầm tại lỗ bu lông cánh: chảy dẻo, phá hoại cánh kéo', 'Beam at the flange holes: yielding, tension flange rupture'], Mn, 0.9, 'kN·m', 'F13.1', [step('F_{u}A_{fn}', 'F_{u}(A_{fg} − n·d_{h}t_{f})', '[Fu] · ([Ag] − [n] · [dh] · [tf])', { Fu: beam.Fu, Ag: Afg, n: columns, dh: dn, tf: beam.tf }, beam.Fu * Afn, 'kN', 'F13.1'), step('Y_{t}F_{y}A_{fg}', '', '[Y] · [Fy] · [Ag]', { Y: Yt, Fy: beam.Fy, Ag: Afg }, Yt * beam.Fy * Afg, 'kN', 'F13.1'),
    rupture ? step('M_{n}', 'F_{u}A_{fn}S_{x}/A_{fg} ≤ F_{y}Z_{x}', 'min([Fu] · [An] / [Ag] · [S] ; [Fy] · [Z])', { Fu: beam.Fu, An: Afn, Ag: Afg, S, Fy: beam.Fy, Z }, Mn, 'kN·m', 'Eq. F13-1') : step('M_{n}', 'F_{y}Z_{x}', '[Fy] · [Z]', { Fy: beam.Fy, Z }, Mn, 'kN·m', 'Eq. F2-1')])
}
export const netFlange = (ctx, beam, b, columns, load, group = 'flange') => ctx.check('beamFlexure', group, netFlexure(beam, b, columns), Math.abs(load.M))
/**
 * Rupture of a flange with two bolt lines under M and N, H4 (N positive in tension).
 * The web holes are deducted too: with the usual layout they are in the section of the first flange bolts; on the safe side otherwise.
 * Without `splice` the whole of N passes through the two flanges: U is that of Table D3.1, Case 2 over the length L of the bolts, not below
 * the area ratio of D3, or Case 7. With `splice` flanges and web pass N in proportion to their areas: U = 1.
 */
export function netFlangeAxial(ctx, beam, b, load, { rows = 0, L = 0, symbol = 'L', group = 'flange', web, splice = false, column = false }) {
  const dn = B.deductedAcross(b); const Af = beam.bf * beam.tf; const h = beam.d / 2 - beam.tf; const A = 2 * Af + 2 * h * beam.tw; const dw = B.deducted(b); const An = A - 4 * dn * beam.tf - web.rows * dw * beam.tw
  const x = (Af * beam.tf / 2 + h * beam.tw * (beam.tf + h / 2)) / (A / 2)
  const seven = rows < 3 ? 0 : beam.bf >= 2 / 3 * beam.d ? 0.9 : 0.85
  const U = splice ? 1 : Math.max(1 - x / L, 2 * Af / A, seven); const Pn = beam.Fu * U * An; const Pc = ctx.available(Pn, 0.75)
  const state = netFlexure(beam, b, 2); const M = Math.abs(load.M); const Mc = ctx.available(state.Rn, state.phi); const ratio = Math.max(0, load.N / Pc + M / Mc)
  const part = column ? ['Cột', 'Column'] : ['Dầm', 'Beam']
  ctx.interaction('beamFlangeNet', group, [`${part[0]} tại lỗ bu lông cánh: phá hoại cánh kéo do M và N`, `${part[1]} at the flange holes: rupture of the tension flange under M and N`], ratio, [
    step('A_{n}', 'A_{g} − 4d_{h}t_{f} − n_{w}d_{hw}t_{w}', '[A] − 4 · [dh] · [tf] − [n] · [dw] · [tw]', { A, dh: dn, dw, tf: beam.tf, n: web.rows, tw: beam.tw }, An, 'mm²', 'B4.3b'),
    ...(splice ? [given('U', 1, '', 'Table D3.1 (Case 1)', ['cánh và bụng cùng truyền lực dọc', 'flanges and web both pass the axial force'])] : [
      step('x̄', ['trọng tâm nửa tiết diện dầm đến mặt cánh', 'centroid of half the beam section to the face of the flange'], '([Af] · [tf] / 2 + [h] · [tw] · ([tf] + [h] / 2)) / ([A] / 2)', { Af, tf: beam.tf, h, tw: beam.tw, A }, x, 'mm', 'Table D3.1'),
      step('U', seven ? [`max(1 − x̄/${symbol}; 2A_{f}/A_{g}; U theo Case 7)`, `max(1 − x̄/${symbol}; 2A_{f}/A_{g}; U of Case 7)`] : `max(1 − x̄/${symbol}; 2A_{f}/A_{g})`, `max(1 − [x] / [L] ; 2 · [Af] / [A]${seven ? ' ; [u]' : ''})`, { x, L, Af, A, ...(seven ? { u: seven } : {}) }, U, '', seven ? 'D3, Table D3.1 (Cases 2, 7)' : 'D3, Table D3.1 (Case 2)')]),
    step('P_{n}', 'F_{u}UA_{n}', '[Fu] · [U] · [An]', { Fu: beam.Fu, U, An }, Pn, 'kN', 'Eq. D2-2'), { ...ctx.design(Pn, 0.75, 'kN', 'D2'), label: 'P_{c}', formula: ctx.lrfd ? 'φP_{n}' : 'P_{n}/Ω' },
    ...(column ? [...state.steps, { ...ctx.design(state.Rn, state.phi, 'kN·m', 'F13.1'), label: 'M_{c}', formula: ctx.lrfd ? 'φM_{n}' : 'M_{n}/Ω' }] : [given('M_{c}', Mc, 'kN·m', 'F13.1', ['khả năng chịu uốn tại lỗ bu lông cánh, xem kiểm tra trên', 'available flexural strength at the flange holes, see the check above'])]),
    step(['Tỉ số', 'Ratio'], 'P_{r}/P_{c} + M_{r}/M_{c}', 'max(0 ; [P] / [Pc] + [M] / [Mc])', { P: load.N, Pc, M, Mc }, ratio, '', 'Eq. H4-1')], 'H4')
  if (!column) ctx.note(splice ? 'Lực dọc kéo N: tiết diện thực của dầm tại lỗ bu lông cánh được kiểm tra với M theo AISC 360-10 H4, trừ cả lỗ ở bụng. Chảy dẻo và ổn định của dầm dưới M và N (AISC 360-10 H1) thuộc phần thiết kế cấu kiện.' : 'Lực dọc kéo N đi vào dầm qua hai cánh: tiết diện thực tại lỗ bu lông được kiểm tra với M theo AISC 360-10 H4, trừ cả lỗ ở bụng. Chảy dẻo và ổn định của dầm dưới M và N (AISC 360-10 H1) thuộc phần thiết kế cấu kiện.', splice ? 'Tensile axial force N: the net section of the beam at the flange holes is checked together with M to AISC 360-10 H4, with the web holes deducted too. Yielding and stability of the beam under M and N (AISC 360-10 H1) belong to the member design.' : 'A tensile axial force N enters the beam through both flanges: the net section at the bolt holes is checked together with M to AISC 360-10 H4, with the web holes deducted too. Yielding and stability of the beam under M and N (AISC 360-10 H1) belong to the member design.')
}
/** Bolted plate on one flange. p: { t, b, L..., Fy, Fu, rows, pitch, gauge, end (plate edge), flangeEnd, gap }; planes = 2 with inner plates. */
export function boltedFlange(ctx, i, b, { Ft, Fc, leadT, leadC, planes = 1, inner = null, free, group = 'flange', K = 0.65 }) {
  const { beam, plate: p } = i; const dn = B.deducted(b); const da = B.deductedAcross(b); const columns = p.columns ?? 2
  const share = planes === 2 ? 0.5 : 1
  const F0 = Math.max(Ft, Fc); const lead = Ft >= Fc ? leadT : leadC
  const factor = (p.rows - 1) * p.pitch > 965 ? 0.833 : 1
  ctx.check('flangeBolts', group, B.boltLine(ctx, b, { rows: p.rows, columns, pitch: p.pitch, planes, lengthFactor: factor, plies: [{ t: p.t, Fu: p.Fu, edge: p.end, share }, ...(inner ? [{ t: inner.t, Fu: p.Fu, edge: p.end, share }] : []), { t: beam.tf, Fu: beam.Fu, edge: p.flangeEnd }] }), F0, lead, ['Bu lông ở bản nối cánh', 'Bolts of the flange plate'])
  slipCheck(ctx, b, 'flangeSlip', group, F0, p.rows * columns, planes)
  const outer = planes === 2 ? 0.5 : 1 // inner plates take half of the force
  const Ag = p.b * p.t; const An = (p.b - columns * da) * p.t
  const more = outer < 1 ? [step('P', 'P_{f}/2', '[P] / 2', { P: Ft }, Ft / 2, 'kN')] : []
  ctx.check('plateYield', group, named(FP, P.tensionYield({ Ag, Fy: p.Fy })), Ft * outer, [...leadT, ...more]); ctx.check('plateRupture', group, named(FP, P.tensionRupture({ An, Fu: p.Fu, cap: ctx.edition === '360-10' ? Ag : null })), Ft * outer, [...leadT, ...more])
  const l = p.end + (p.rows - 1) * p.pitch
  const block = (t, side, Fy, Fu, end) => { const q = end + (p.rows - 1) * p.pitch; return P.blockShear({ Agv: 2 * q * t, Anv: 2 * (q - (p.rows - 0.5) * dn) * t, Ant: 2 * (side - 0.5 * da) * t, Fy, Fu }) }
  const between = P.blockShear({ Agv: 2 * l * p.t, Anv: 2 * (l - (p.rows - 0.5) * dn) * p.t, Ant: (p.gauge - da) * p.t, Fy: p.Fy, Fu: p.Fu })
  const outside = block(p.t, (p.b - p.gauge) / 2, p.Fy, p.Fu, p.end)
  if (columns === 2) ctx.check('plateBlock', group, named(FP, between.Rn < outside.Rn ? between : outside), Ft * outer, [...leadT, ...more])
  if (columns === 2) ctx.check('flangeBlock', group, named(FL, block(beam.tf, (beam.bf - p.gauge) / 2, beam.Fy, beam.Fu, p.flangeEnd)), Ft, leadT)
  if (Fc > 0) ctx.check('plateCompression', group, named(FP, P.compression({ t: p.t, width: p.b, L: free, K, Fy: p.Fy })), Fc * outer, leadC)
  if (inner) {
    const Ai = 2 * inner.b * inner.t; const Ani = Ai - columns * da * inner.t
    ctx.check('innerYield', group, named(['Bản nối phía trong', 'Inner plates'], P.tensionYield({ Ag: Ai, Fy: p.Fy })), Ft / 2); ctx.check('innerRupture', group, named(['Bản nối phía trong', 'Inner plates'], P.tensionRupture({ An: Ani, Fu: p.Fu, cap: ctx.edition === '360-10' ? Ai : null })), Ft / 2)
    ctx.rule('innerFit', ['Bản trong nằm gọn bên cạnh bụng', 'Inner plates fit beside the web'], 2 * inner.b + beam.tw, beam.bf, 'max', 'J3')
  }
  B.boltRules(ctx, b, { pitch: p.pitch, gauge: p.gauge, t: Math.min(p.t, beam.tf), edges: { pe: [['Bản nối cánh, mép đầu', 'Flange plate, end edge'], p.end], ps: [['Bản nối cánh, mép bên', 'Flange plate, side edge'], (p.b - p.gauge) / 2], fe: [['Cánh dầm, mép đầu', 'Beam flange, end edge'], p.flangeEnd], fs: [['Cánh dầm, mép bên', 'Beam flange, side edge'], (beam.bf - p.gauge) / 2] } })
}
const flangePlateFields = v => [num('plate.b', 'Bề rộng', 'Width', v?.b ?? 200), num('plate.t', 'Dày', 'Thickness', v?.t ?? 18), num('plate.rows', 'Số hàng bu lông', 'Bolt rows', v?.rows ?? 4, { integer: true, min: 2, max: 20 }), num('plate.pitch', 'Bước s', 'Pitch s', 70), num('plate.gauge', 'Khoảng cách ngang g', 'Gage g', 110), num('plate.end', 'Mép đầu bản', 'Plate end edge', 40), num('plate.flangeEnd', 'Mép đầu cánh dầm', 'Beam flange end edge', 45), ...F.steelFields('plate')]

function momentFigure(i, vi, plates, note = []) {
  const f = F.canvas(760, 380); const { beam, column: c } = i; const k = fit(beam.d + 180, beam.d + 180, 360, 330); const v = f.view(60, 30 + 90 * k, k); const X = c.d; const len = 330 / k
  v.rect(0, -80, c.d, beam.d + 160, F.LIGHT); v.rect(0, -80, c.tf, beam.d + 160); v.rect(c.d - c.tf, -80, c.tf, beam.d + 160)
  if (c.stiff) for (const y of [0, beam.d - beam.tf]) v.rect(c.tf, y, c.d - 2 * c.tf, c.ts, F.PLATE)
  v.rect(X + 10, 0, len, beam.d, F.LIGHT); v.rect(X + 10, 0, len, beam.tf); v.rect(X + 10, beam.d - beam.tf, len, beam.tf)
  if (i.web) { const y0 = (beam.d - i.web.L) / 2; const lev = (i.web.L - (i.web.rows - 1) * i.web.pitch) / 2; v.rect(X, y0, i.web.a + i.web.leh, i.web.L, F.PLATE); for (let q = 0; q < i.web.rows; q++) v.bolt(X + i.web.a, y0 + lev + q * i.web.pitch, i.bolt.d) }
  plates?.(v, X)
  v.text(c.d / 2, beam.d / 2, vi ? 'Cột' : 'Column'); v.dimV(X + len + 18 / k, 0, beam.d, `d = ${show(beam.d)}`)
  note.forEach((t, q) => f.text(640, 60 + 20 * q, t, { 'text-anchor': 'middle' }))
  return f
}
const momentLoads = [F.LOAD.M, F.LOAD.V, F.LOAD.N, ...columnLoads]
const momentScope = (vi, en) => [`${vi} Kèm kiểm tra bản bụng chịu cắt và cột (J10). Không gồm: kháng chấn theo AISC 341/358, mỏi, hàn của sườn ngang và bản ốp bụng.`, `${en} Includes the shear plate at the web and the column (J10). Not covered: seismic design to AISC 341/358, fatigue, welds of continuity and doubler plates.`]
const beamSection = { title: ['Dầm', 'Beam'], fields: F.beamFields({ d: 500, bf: 200, tf: 16, tw: 10 }) }
const columnSection = { title: ['Cột', 'Column'], fields: [...F.columnFields(), ...columnExtra] }
const webSection = { title: ['Bản bụng chịu cắt', 'Shear plate at the web'], fields: tabFields() }
const webErrors = i => ((i.web.L - (i.web.rows - 1) * i.web.pitch) / 2 <= i.bolt.d / 2 || i.web.L > i.beam.d - 2 * i.beam.tf ? ['web.L'] : [])
const colErrors = i => (i.column.d <= 2 * i.column.k || i.column.k < i.column.tf ? ['column.k'] : [])

export const boltedFlangePlate = {
  id: 'bolted_flange_plate', title: ['Bản nối cánh bằng bu lông', 'Bolted flange-plate moment connection'],
  scope: momentScope('Hai bản nối cánh bắt bu lông vào cánh dầm, hàn vào cánh cột.', 'Flange plates bolted to the beam flanges and welded to the column flange.'),
  basis: ['AISC 360-10 F13.1, H4, J2, J3, J4, J10; quy trình AISC Manual ấn bản 14, Part 12.', 'AISC 360-10 F13.1, H4, J2, J3, J4 and J10; procedure of the AISC Manual, 14th edition, Part 12.'],
  sections: [beamSection, columnSection, { title: ['Bản nối cánh (mỗi cánh một bản)', 'Flange plates (one per flange)'], fields: [...flangePlateFields(), num('plate.first', 'Mặt cột đến hàng bu lông đầu', 'Column face to first bolts', 60), pick('plate.weld', 'Hàn bản vào cột', 'Plate to column weld', 'CJP', [['CJP', 'Đối đầu ngấu hoàn toàn', 'Complete penetration'], ['FILLET', 'Hàn góc hai phía', 'Fillets on both sides']]), F.weldField('plate.w', 'Chân hàn', 'Fillet leg', 12, { show: f => f.plate.weld === 'FILLET' })] }, webSection, { title: ['Bu lông và vật liệu hàn', 'Bolts and weld metal'], fields: [...F.boltFields({ d: 22, grade: '10.9' }), F.fexx()] }],
  loads: momentLoads, cases: [{ M: 250, V: 150 }], geometryErrors: i => [...webErrors(i), ...colErrors(i), ...(i.plate.gauge >= Math.min(i.plate.b, i.beam.bf) ? ['plate.gauge'] : [])],
  run(ctx, i, load) {
    const { beam, plate: p } = i; const b = B.bolt(i.bolt, i.edition); pretensionNote(ctx, i.bolt); const arm = beam.d; const wide = beam.d + p.t
    const t = flangeForce(ctx, load, arm, 'd'); const c = flangeForce(ctx, load, arm, 'd', -1)
    netFlange(ctx, beam, b, 2, load); if (load.N > 0) netFlangeAxial(ctx, beam, b, load, { rows: p.rows, L: (p.rows - 1) * p.pitch, web: i.web })
    boltedFlange(ctx, i, b, { Ft: t.Ff, Fc: c.Ff, leadT: [t.step], leadC: [c.step], free: p.first })
    if (p.weld === 'FILLET') { ctx.check('plateWeld', 'flange', W.fillet({ w: p.w, L: p.b, Fexx: i.weld.Fexx, theta: 90, lines: 2 }, ['Hàn bản nối cánh vào cột', 'Flange plate to column weld']), t.Ff, [t.step]); W.filletRules(ctx, 'plateWeld', ['Hàn bản nối cánh', 'Flange plate weld'], { w: p.w, thinner: Math.min(p.t, i.column.tf) }) } else ctx.note('Đường hàn đối đầu ngấu hoàn toàn: cường độ bằng thép cơ bản (Table J2.5).', 'Complete penetration welds: the strength is that of the base metal (Table J2.5).')
    webTab(ctx, i, Math.abs(load.V))
    const Ft = Math.abs(load.M) / wide + Math.max(0, load.N) / 2; const Fc = Math.abs(load.M) / wide + Math.max(0, -load.N) / 2
    columnSide(ctx, i, load, { Ft, Fc, lb: p.t + (p.weld === 'FILLET' ? 2 * p.w : 0), width: p.b, arm: wide, lead: [step('P_{f}', 'M/(d + t_{p}) + |N|/2', '[M] / ([d] + [t]) + [N] / 2', { M: Math.abs(load.M), d: beam.d, t: p.t, N: Math.abs(load.N) }, Math.abs(load.M) / wide + Math.abs(load.N) / 2, 'kN', 'J10')] })
    return {}
  },
  figure: (i, r, vi) => momentFigure(i, vi, (v, X) => { const p = i.plate; const len = p.first + (p.rows - 1) * p.pitch + p.end; for (const y of [-p.t, i.beam.d]) v.rect(X, y, len, p.t, F.PLATE); for (let q = 0; q < p.rows; q++) for (const y of [-p.t - 5, i.beam.d - i.beam.tf - 5]) v.line(X + p.first + q * p.pitch, y, X + p.first + q * p.pitch, y + p.t + i.beam.tf + 10, F.BOLT, 3) }, [`${show(i.plate.b)} × ${show(i.plate.t)}`, `2 × ${i.plate.rows} M${i.bolt.d}`]),
}

export const weldedFlangePlate = {
  id: 'welded_flange_plate', title: ['Bản nối cánh hàn', 'Welded flange-plate moment connection'],
  scope: momentScope('Hai bản nối cánh hàn góc vào cánh dầm (hai cạnh dọc và cạnh đầu), hàn vào cánh cột.', 'Flange plates fillet welded to the beam flanges (two longitudinal edges and the end) and welded to the column flange.'),
  basis: ['AISC 360-10 J2, J3, J4, J10; quy trình AISC Manual ấn bản 14, Part 12.', 'AISC 360-10 J2, J3, J4 and J10; procedure of the AISC Manual, 14th edition, Part 12.'],
  sections: [beamSection, columnSection, { title: ['Bản nối cánh', 'Flange plates'], fields: [num('plate.b', 'Bề rộng', 'Width', 170), num('plate.t', 'Dày', 'Thickness', 20), num('plate.Lw', 'Chiều dài hàn dọc mỗi bên', 'Longitudinal weld length per side', 250), num('plate.free', 'Đoạn không hàn sát cột', 'Unwelded length at the column', 40), tick('plate.across', 'Có hàn cạnh đầu bản', 'Weld across the plate end', true), F.weldField('plate.w', 'Chân hàn vào cánh dầm', 'Fillet to the beam flange', 10), pick('plate.weld', 'Hàn bản vào cột', 'Plate to column weld', 'CJP', [['CJP', 'Đối đầu ngấu hoàn toàn', 'Complete penetration'], ['FILLET', 'Hàn góc hai phía', 'Fillets on both sides']]), F.weldField('plate.wc', 'Chân hàn vào cột', 'Fillet to the column', 12, { show: f => f.plate.weld === 'FILLET' }), ...F.steelFields('plate')] }, webSection, { title: ['Bu lông và vật liệu hàn', 'Bolts and weld metal'], fields: [...F.boltFields({ d: 22 }), F.fexx()] }],
  loads: momentLoads, cases: [{ M: 250, V: 150 }], geometryErrors: i => [...webErrors(i), ...colErrors(i)],
  run(ctx, i, load) {
    const { beam, plate: p } = i; pretensionNote(ctx, i.bolt); const t = flangeForce(ctx, load, beam.d, 'd'); const c = flangeForce(ctx, load, beam.d, 'd', -1); const top = Math.max(t.Ff, c.Ff); const lead = [t.Ff >= c.Ff ? t.step : c.step]
    ctx.check('plateYield', 'flange', named(FP, P.tensionYield({ Ag: p.b * p.t, Fy: p.Fy })), t.Ff, [t.step])
    const U = p.across ? 1 : p.Lw >= 2 * p.b ? 1 : p.Lw >= 1.5 * p.b ? 0.87 : 0.75
    if (!p.across) ctx.rule('weldLength', ['Hàn dọc không ngắn hơn bề rộng bản', 'Longitudinal welds at least as long as the plate width'], p.Lw, p.b, 'min', 'J2.2b')
    ctx.check('plateRupture', 'flange', named(FP, P.tensionRupture({ An: p.b * p.t, U, Fu: p.Fu })), t.Ff, [given('U', U, '', 'Table D3.1')])
    ctx.check('plateCompression', 'flange', named(FP, P.compression({ t: p.t, width: p.b, L: p.free, K: 0.65, Fy: p.Fy })), c.Ff, [c.step])
    ctx.check('flangeWeld', 'flange', W.filletGroup({ w: p.w, Fexx: i.weld.Fexx, Ll: 2 * p.Lw, Lt: p.across ? p.b : 0 }, ['Hàn bản nối vào cánh dầm', 'Flange plate to beam flange weld']), top, lead)
    ctx.check('flangeBase', 'flange', named(FL, W.weldBase({ t: beam.tf, Fu: beam.Fu, L: 2 * p.Lw + (p.across ? p.b : 0) })), top)
    ctx.check('flangeBlock', 'flange', named(FL, P.blockShear({ Agv: 2 * p.Lw * beam.tf, Anv: 2 * p.Lw * beam.tf, Ant: p.b * beam.tf, Fy: beam.Fy, Fu: beam.Fu })), t.Ff)
    W.filletRules(ctx, 'flangeWeld', ['Hàn vào cánh dầm', 'Weld to the beam flange'], { w: p.w, thinner: Math.min(p.t, beam.tf), edge: Math.min(p.t, beam.tf), length: p.Lw })
    if (p.weld === 'FILLET') { ctx.check('plateWeld', 'flange', W.fillet({ w: p.wc, L: p.b, Fexx: i.weld.Fexx, theta: 90, lines: 2 }, ['Hàn bản nối cánh vào cột', 'Flange plate to column weld']), t.Ff); W.filletRules(ctx, 'plateWeld', ['Hàn bản nối cánh', 'Flange plate weld'], { w: p.wc, thinner: Math.min(p.t, i.column.tf) }) }
    webTab(ctx, i, Math.abs(load.V))
    const arm = beam.d + p.t
    columnSide(ctx, i, load, { Ft: Math.abs(load.M) / arm + Math.max(0, load.N) / 2, Fc: Math.abs(load.M) / arm + Math.max(0, -load.N) / 2, lb: p.t + (p.weld === 'FILLET' ? 2 * p.wc : 0), width: p.b, arm, lead: [step('P_{f}', 'M/(d + t_{p}) + |N|/2', '[M] / [a] + [N] / 2', { M: Math.abs(load.M), a: arm, N: Math.abs(load.N) }, Math.abs(load.M) / arm + Math.abs(load.N) / 2, 'kN', 'J10')] })
    return {}
  },
  figure: (i, r, vi) => momentFigure(i, vi, (v, X) => { const p = i.plate; for (const [y, w] of [[-p.t, 0], [i.beam.d, i.beam.d]]) { v.rect(X, y, p.free + p.Lw, p.t, F.PLATE); v.line(X + p.free, w, X + p.free + p.Lw, w, F.WELD, 3) } }, [`${show(i.plate.b)} × ${show(i.plate.t)}`, `${vi ? 'hàn' : 'weld'} ${show(i.plate.w)} – ${show(i.plate.Lw)}`]),
}

export const directWelded = {
  id: 'direct_welded_moment', title: ['Hàn trực tiếp cánh dầm', 'Direct welded moment connection'],
  scope: momentScope('Cánh dầm hàn trực tiếp vào cánh cột (đối đầu ngấu hoàn toàn hoặc hàn góc hai phía).', 'Beam flanges welded directly to the column flange (complete penetration or fillets on both sides).'), basis: ['AISC 360-10 J2, J3, J4, J10; quy trình AISC Manual ấn bản 14, Part 12.', 'AISC 360-10 J2, J3, J4 and J10; procedure of the AISC Manual, 14th edition, Part 12.'],
  sections: [beamSection, columnSection, { title: ['Hàn cánh dầm', 'Beam flange weld'], fields: [pick('flange.weld', 'Loại hàn', 'Weld type', 'CJP', [['CJP', 'Đối đầu ngấu hoàn toàn', 'Complete penetration'], ['FILLET', 'Hàn góc hai phía', 'Fillets on both sides']]), F.weldField('flange.w', 'Chân hàn', 'Fillet leg', 12, { show: f => f.flange.weld === 'FILLET' }), F.fexx()] }, webSection, { title: ['Bu lông bụng', 'Web bolts'], fields: F.boltFields({ d: 22 }) }],
  loads: momentLoads, cases: [{ M: 300, V: 150 }], geometryErrors: i => [...webErrors(i), ...colErrors(i)],
  run(ctx, i, load) {
    const { beam } = i; pretensionNote(ctx, i.bolt); const arm = beam.d - beam.tf; const t = flangeForce(ctx, load, arm, '(d − t_{f})'); const c = flangeForce(ctx, load, arm, '(d − t_{f})', -1); const top = t.Ff >= c.Ff ? t : c
    ctx.check('flangeYield', 'flange', named(FL, P.tensionYield({ Ag: beam.bf * beam.tf, Fy: beam.Fy }, ['Chảy dẻo tại đường hàn', 'Yielding at the weld'])), top.Ff, [top.step])
    if (i.flange.weld === 'FILLET') { ctx.check('flangeWeld', 'flange', W.fillet({ w: i.flange.w, L: 2 * beam.bf - beam.tw, Fexx: i.weld.Fexx, theta: 90 }, ['Hàn góc cánh dầm vào cột', 'Beam flange to column fillets']), t.Ff, [t.step, step('L_{w}', '2b_{f} − t_{w}', '2 · [b] − [t]', { b: beam.bf, t: beam.tw }, 2 * beam.bf - beam.tw, 'mm')]); W.filletRules(ctx, 'flangeWeld', ['Hàn cánh dầm', 'Beam flange weld'], { w: i.flange.w, thinner: Math.min(beam.tf, i.column.tf) }) } else ctx.note('Đường hàn đối đầu ngấu hoàn toàn: cường độ bằng thép cơ bản (Table J2.5).', 'Complete penetration welds: the strength is that of the base metal (Table J2.5).')
    webTab(ctx, i, Math.abs(load.V))
    columnSide(ctx, i, load, { Ft: t.Ff, Fc: c.Ff, lb: beam.tf + (i.flange.weld === 'FILLET' ? 2 * i.flange.w : 0), width: beam.bf, arm, lead: [top.step] })
    return {}
  },
  figure: (i, r, vi) => momentFigure(i, vi, (v, X) => { v.rect(X, 0, 12, i.beam.tf); v.rect(X, i.beam.d - i.beam.tf, 12, i.beam.tf); for (const y of [0, i.beam.d - i.beam.tf]) v.line(X, y - 2, X, y + i.beam.tf + 2, F.WELD, 4) }, [i.flange.weld === 'CJP' ? 'CJP' : `${vi ? 'hàn góc' : 'fillets'} ${show(i.flange.w)}`]),
}

// ---- splices ----
const spliceWeb = [num('web.t', 'Dày mỗi bản', 'Thickness of each plate', 8), num('web.L', 'Chiều cao', 'Depth', 300), num('web.rows', 'Số hàng bu lông', 'Bolt rows', 4, { integer: true, min: 2, max: 14 }), num('web.columns', 'Số cột mỗi bên', 'Columns per side', 1, { integer: true, min: 1, max: 3 }), num('web.pitch', 'Bước s', 'Pitch s', 75), num('web.gauge', 'Khoảng cách cột', 'Column gage', 70, { show: f => f.web.columns > 1 }), num('web.end', 'Mép ngang ở bản', 'Plate horizontal edge', 40), num('web.beamEnd', 'Mép ngang ở bụng dầm', 'Web horizontal edge', 40), ...F.steelFields('web')]
const spliceFields = [...flangePlateFields({ t: 16, rows: 4 }), num('gap', 'Khe hở giữa hai đầu cấu kiện', 'Gap between the members', 10), tick('inner.on', 'Có bản nối phía trong (hai mặt cắt)', 'Inner plates (double shear)'), num('inner.b', 'Bản trong: bề rộng mỗi bản', 'Inner plate width, each', 85, { show: f => f.inner.on }), num('inner.t', 'Bản trong: dày', 'Inner plate thickness', 12, { show: f => f.inner.on })]
const spliceErrors = i => [...((i.web.L - (i.web.rows - 1) * i.web.pitch) / 2 <= i.bolt.d / 2 || i.web.L > i.beam.d - 2 * i.beam.tf ? ['web.L'] : []), ...(i.plate.gauge >= Math.min(i.plate.b, i.beam.bf) ? ['plate.gauge'] : [])]
/** Web plates on both sides: shear V at an eccentricity from the joint to the bolt group, with axial force H. */
function webSplice(ctx, i, V, H) {
  const { web, beam, gap } = i; const b = B.bolt(i.bolt, i.edition); const dn = B.deducted(b); const g = web.columns > 1 ? web.gauge : 0; const lev = (web.L - (web.rows - 1) * web.pitch) / 2
  const e = gap / 2 + web.beamEnd + (web.columns - 1) * g / 2; const R = Math.hypot(V, H)
  if (!(R > 0)) return
  const one = leastOf(ctx, b, web, beam, lev, g)
  const group = B.eccentricBolts(ctx, B.pattern({ rows: web.rows, columns: web.columns, pitch: web.pitch, gauge: g }), { Px: H, Py: -V, M: V * e }, one, i.analysis)
  const lead = [step('e', 'gap/2 + l_{eh} + (n_{c} − 1)g/2', '[a] / 2 + [l] + ([n] − 1) · [g] / 2', { a: gap, l: web.beamEnd, n: web.columns, g }, e, 'mm'), step('R', '√(V^{2} + N_{w}^{2})', '√([V]^{2} + [H]^{2})', { V, H }, R, 'kN')]
  ctx.check('webBolts', 'web', group, R, lead, ['Bu lông ở bản nối bụng, lệch tâm', 'Bolts of the web splice plates, eccentric']); slipCheck(ctx, b, 'webSlip', 'web', R, web.rows * web.columns, 2, group.C, Math.abs(H) > 0); slotDirection(ctx, b, V, H)
  const t = 2 * web.t; const Ag = web.L * t
  ctx.check('webYield', 'web', named(WP, P.shearYield({ Agv: Ag, Fy: web.Fy })), V); ctx.check('webRupture', 'web', named(WP, P.shearRupture({ Anv: (web.L - web.rows * dn) * t, Fu: web.Fu })), V)
  ctx.check('webBlock', 'web', named(WP, P.blockShear({ Agv: (web.L - lev) * t, Anv: (web.L - lev - (web.rows - 0.5) * dn) * t, Ant: (web.end + (web.columns - 1) * g - (web.columns - 0.5) * B.deductedAcross(b)) * t, Ubs: web.columns > 1 ? 0.5 : 1, Fy: web.Fy, Fu: web.Fu })), V)
  ctx.check('webFlexure', 'web', named(WP, P.plateFlexure({ t, d: web.L, Fy: web.Fy })), V * e, [step('M', 'V·e', '[V] · [e]', { V, e }, V * e, 'kN·m')]); ctx.check('webFlexRupture', 'web', P.flexuralRupture({ t, d: web.L, n: web.rows, s: web.pitch, dh: dn, Fu: web.Fu }, ['Bản nối bụng: phá hoại do uốn tại tiết diện thực', 'Web plate: flexural rupture of the net section']), V * e)
  ctx.check('beamShear', 'web', named(T.web, P.webShear({ d: beam.d, tw: beam.tw, h: beam.d - 2 * beam.tf, Fy: beam.Fy }, ['Chảy dẻo do cắt', 'Shear yielding'])), V)
  if (H) ctx.check('webAxial', 'web', named(WP, P.tensionRupture({ An: (web.L - web.rows * dn) * t, Fu: web.Fu, cap: ctx.edition === '360-10' ? Ag : null })), H)
  B.boltRules(ctx, b, { pitch: web.pitch, gauge: g || null, t: web.t, edges: { wv: [['Bản nối bụng, mép đứng', 'Web plate, vertical edge'], lev], wh: [['Bản nối bụng, mép ngang', 'Web plate, horizontal edge'], web.end], bw: [['Bụng dầm, mép ngang', 'Beam web, horizontal edge'], web.beamEnd] } })
}
function leastOf(ctx, b, web, beam, lev, g) {
  const shear = B.boltShear(b, 2); const p = B.boltBearing(ctx, b, { lc: Math.min(lev - b.dh / 2, web.end - b.dl / 2, web.pitch - b.dh, g ? g - b.dl : Infinity), t: 2 * web.t, Fu: web.Fu }, 'r_{n,p}'); const w = B.boltBearing(ctx, b, { lc: Math.min(web.beamEnd - b.dl / 2, web.pitch - b.dh, g ? g - b.dl : Infinity), t: beam.tw, Fu: beam.Fu }, 'r_{n,w}')
  const least = [shear, p, w].reduce((a, c) => (c.Rn < a.Rn ? c : a))
  return limit(['Bu lông', 'Bolt'], least.Rn, 0.75, 'kN', 'J3.6, J3.10', [...shear.steps, ...p.steps, ...w.steps, given('r_{n}', least.Rn, 'kN', 'J3.6', ['giá trị nhỏ nhất của một bu lông', 'least value of one bolt'])])
}
function spliceFigure(i, vi, column) {
  const f = F.canvas(760, 360); const { beam, plate: p, web } = i; const half = 330; const len = p.end + p.flangeEnd + (p.rows - 1) * p.pitch + i.gap / 2
  const k = fit(2 * Math.max(len + 40, 200), beam.d + 60, 2 * half, 250); const v = f.view(380, 50, k); const L = half / k
  for (const s of [-1, 1]) { const x = s < 0 ? -L : i.gap / 2; const w = L - i.gap / 2; v.rect(x, 0, w, beam.d, F.LIGHT); v.rect(x, 0, w, beam.tf); v.rect(x, beam.d - beam.tf, w, beam.tf) }
  for (const y of [-p.t, beam.d]) v.rect(-len, y, 2 * len, p.t, F.PLATE)
  if (i.inner.on) for (const y of [beam.tf, beam.d - beam.tf - i.inner.t]) v.rect(-len, y, 2 * len, i.inner.t, F.PLATE)
  for (const s of [-1, 1]) for (let q = 0; q < p.rows; q++) for (const y of [-p.t - 5, beam.d - beam.tf - 5]) { const x = s * (i.gap / 2 + p.flangeEnd + q * p.pitch); v.line(x, y, x, y + p.t + beam.tf + 10, F.BOLT, 3) }
  const g = web.columns > 1 ? web.gauge : 0; const wl = i.gap / 2 + web.beamEnd + (web.columns - 1) * g + web.end; const y0 = (beam.d - web.L) / 2; const lev = (web.L - (web.rows - 1) * web.pitch) / 2
  v.rect(-wl, y0, 2 * wl, web.L, F.PLATE); for (const s of [-1, 1]) for (let c = 0; c < web.columns; c++) for (let q = 0; q < web.rows; q++) v.bolt(s * (i.gap / 2 + web.beamEnd + c * g), y0 + lev + q * web.pitch, i.bolt.d)
  f.text(380, 345, `${vi ? 'Cánh' : 'Flange'}: ${show(p.b)} × ${show(p.t)}, 2 × ${p.rows} M${i.bolt.d}; ${vi ? 'bụng' : 'web'}: 2 × ${show(web.L)} × ${show(web.t)}${column ? (vi ? ' (cột vẽ nằm ngang)' : ' (column drawn horizontally)') : ''}`)
  return f
}
const spliceSections = name => [{ title: name, fields: F.beamFields({ d: 500, bf: 200, tf: 16, tw: 10 }) }, { title: ['Bản nối cánh (mỗi bên mối nối)', 'Flange plates (each side of the joint)'], fields: spliceFields }, { title: ['Hai bản nối bụng', 'Two web plates'], fields: spliceWeb }, { title: ['Bu lông', 'Bolts'], fields: [...F.boltFields({ d: 22, grade: '10.9' }), F.analysisField] }]
const spliceBasis = ['AISC 360-10 F13.1, H4, J1.4, J3, J4, J6. Toàn bộ mô men do bản cánh chịu; bản bụng chịu lực cắt lệch tâm và phần lực dọc của bụng.', 'AISC 360-10 F13.1, H4, J1.4, J3, J4 and J6. The flange plates take the whole moment; the web plates take the eccentric shear and the web share of the axial force.']
export const beamSplice = {
  id: 'bolted_beam_splice', title: ['Nối dầm bằng bu lông', 'Bolted beam splice'],
  scope: ['Nối dầm I đối xứng bằng bản cánh ngoài (có thể thêm bản trong) và hai bản bụng, chịu M, V, N. Không gồm bản chêm, kháng chấn, mỏi.', 'Splice of a doubly symmetric I beam with outer flange plates (inner plates optional) and two web plates, under M, V and N. Fillers, seismic design and fatigue are not covered.'],
  basis: spliceBasis, sections: spliceSections(['Dầm', 'Beam']), loads: [F.LOAD.M, F.LOAD.V, F.LOAD.N], cases: [{ M: 250, V: 150 }], geometryErrors: spliceErrors,
  run(ctx, i, load) {
    const { beam, plate: p } = i; const b = B.bolt(i.bolt, i.edition); pretensionNote(ctx, i.bolt); const inner = i.inner.on ? i.inner : null; const arm = inner ? beam.d - beam.tf : beam.d
    const A = 2 * beam.bf * beam.tf + (beam.d - 2 * beam.tf) * beam.tw; const share = beam.bf * beam.tf / A; const M = Math.abs(load.M)
    const force = N => { const v = M / arm + N * share; return { v, s: step('P_{f}', `M/${inner ? '(d − t_{f})' : 'd'} + N·A_{f}/A`, '[M] / [a] + [N] · [k]', { M, a: arm, N, k: share }, v, 'kN', 'J6') } }
    const t = force(Math.max(0, load.N)); const c = force(Math.max(0, -load.N))
    netFlange(ctx, beam, b, 2, load); if (load.N > 0) netFlangeAxial(ctx, beam, b, load, { web: i.web, splice: true }); boltedFlange(ctx, i, b, { Ft: t.v, Fc: c.v, leadT: [t.s], leadC: [c.s], planes: inner ? 2 : 1, inner, free: i.gap + 2 * p.flangeEnd })
    webSplice(ctx, i, Math.abs(load.V), Math.abs(load.N) * (1 - 2 * share))
    ctx.note('Cường độ mối nối được tính theo nội lực tại vị trí nối (J6); mối nối không được mặc định đạt cường độ toàn tiết diện.', 'The splice is designed for the forces at the splice (J6); full member strength is not implied.')
    return {}
  },
  figure: (i, r, vi) => spliceFigure(i, vi, false),
}
export const columnSplice = {
  id: 'bolted_column_splice', title: ['Nối cột bằng bu lông', 'Bolted column splice'],
  scope: ['Nối cột I đối xứng cùng chiều cao bằng bản cánh và bản bụng, chịu N, M, V. Có thể truyền nén qua mặt tiếp xúc gia công phẳng. Không gồm bản chêm khi đổi tiết diện, kháng chấn, uốn trục yếu.', 'Splice of doubly symmetric I columns of the same depth with flange and web plates, under N, M and V. Compression may pass by contact bearing. Fillers at section changes, seismic design and weak-axis bending are not covered.'],
  basis: spliceBasis, sections: [...spliceSections(['Cột', 'Column']), { title: ['Truyền lực nén', 'Compression transfer'], fields: [tick('bearing', 'Mặt cắt gia công phẳng, nén truyền bằng ép mặt', 'Finished surfaces, compression by contact bearing', true)] }],
  loads: [F.LOAD.N, F.LOAD.M, F.LOAD.V], cases: [{ N: -1200, M: 150, V: 60 }], geometryErrors: spliceErrors,
  run(ctx, i, load) {
    const { beam, plate: p } = i; const b = B.bolt(i.bolt, i.edition); pretensionNote(ctx, i.bolt); const inner = i.inner.on ? i.inner : null; const arm = beam.d - beam.tf; const Af = beam.bf * beam.tf; const Aw = (beam.d - 2 * beam.tf) * beam.tw; const A = 2 * Af + Aw; const M = Math.abs(load.M); const C = Math.max(0, -load.N); const N = Math.max(0, load.N)
    const Ft = Math.max(0, M / arm + N * Af / A - C * Af / A); const full = M / arm + C * Af / A; const Fc = i.bearing ? 0 : full
    const lt = step('P_{ft}', 'M/(d − t_{f}) + N·A_{f}/A', 'max(0 ; [M] / [a] + [N] · [k])', { M, a: arm, N: load.N, k: Af / A }, Ft, 'kN', 'J6'); const lc = step('P_{fc}', 'M/(d − t_{f}) + C·A_{f}/A', '[M] / [a] + [C] · [k]', { M, a: arm, C, k: Af / A }, full, 'kN', 'J6')
    if (Ft > 0) netFlangeAxial(ctx, beam, b, load, { web: i.web, splice: true, column: true })
    ctx.note('Tiết diện thực của cột tại lỗ bu lông cánh được kiểm tra với M và N theo AISC 360-10 H4 khi có cánh chịu kéo; N nén lấy dấu âm. Độ bền và ổn định của cột dưới M và N (H1) thuộc phần thiết kế cấu kiện.', 'The net section of the column at the flange holes is checked under M and N to AISC 360-10 H4 when a flange is in tension; a compressive N is negative. Strength and stability of the column under M and N (H1) belong to the member design.')
    if (Ft > 0 || Fc > 0) boltedFlange(ctx, i, b, { Ft, Fc, leadT: [lt], leadC: [lc], planes: inner ? 2 : 1, inner, free: i.gap + 2 * p.flangeEnd })
    if (i.bearing) {
      ctx.check('bearing', 'flange', P.pinBearing({ Fy: beam.Fy, A: Af }, ['Ép mặt tại cánh nén', 'Contact bearing at the compression flange']), full, [lc])
      ctx.note('Nén truyền qua mặt tiếp xúc gia công phẳng (J1.4(1)); bản nối giữ các phần đúng vị trí và chịu lực kéo, nếu có. Phần giảm kéo do nén chỉ được dùng với tĩnh tải: hãy nhập tổ hợp có lực nén nhỏ nhất.', 'Compression passes by contact of finished surfaces (J1.4(1)); the plates hold the parts in place and take any tension. Relief of tension by compression is valid for dead load only: enter the combination with the least compression.')
      ctx.rule('contact', ['Khe hở khi truyền nén bằng tiếp xúc', 'Gap with contact bearing'], i.gap, 2, 'max', 'M4.4')
    }
    webSplice(ctx, i, Math.abs(load.V), (i.bearing ? N : Math.abs(load.N)) * Aw / A)
    return {}
  },
  figure: (i, r, vi) => spliceFigure(i, vi, true),
}
columnSplice.sections = columnSplice.sections.map(s => ({ ...s, fields: s.fields.map(f => (f.key === 'gap' ? { ...f, value: 0, rule: 'zero' } : f.key === 'web.rows' ? { ...f, value: 3 } : f)) }))

const groove = (key, vi, en) => [pick(`${key}.type`, `${vi}: loại hàn`, `${en}: weld type`, 'CJP', [['CJP', 'Ngấu hoàn toàn', 'Complete penetration'], ['PJP', 'Ngấu một phần', 'Partial penetration']]), num(`${key}.e`, `${vi}: chiều cao hữu hiệu`, `${en}: effective throat`, 8, { show: f => f[key]?.type === 'PJP' })]
const weldedSplice = (id, title, column) => ({
  id, title, scope: ['Nối đối đầu hàn cánh và bụng của cấu kiện I đối xứng, chịu M, V, N. Không gồm kháng chấn, mỏi, lỗ thao tác hàn.', 'Butt welded flanges and web of a doubly symmetric I member, under M, V and N. Seismic design, fatigue and weld access holes are not covered.'],
  basis: ['AISC 360-10 J1.4, J2.1, Table J2.3, Table J2.5, J4, J6. Phân bố ứng suất đàn hồi trên tiết diện.', 'AISC 360-10 J1.4, J2.1, Table J2.3, Table J2.5, J4 and J6. Elastic stress distribution over the section.'],
  sections: [{ title: column ? ['Cột', 'Column'] : ['Dầm', 'Beam'], fields: F.beamFields({ d: 500, bf: 200, tf: 16, tw: 10 }) }, { title: ['Đường hàn', 'Welds'], fields: [...groove('flangeW', 'Cánh', 'Flange'), ...groove('webW', 'Bụng', 'Web'), F.fexx(), ...(column ? [tick('bearing', 'Mặt cắt gia công phẳng, nén truyền bằng ép mặt', 'Finished surfaces, compression by contact bearing', true)] : [])] }],
  loads: column ? [F.LOAD.N, F.LOAD.M, F.LOAD.V] : [F.LOAD.M, F.LOAD.V, F.LOAD.N], cases: [column ? { N: -1200, M: 150, V: 60 } : { M: 300, V: 200 }],
  geometryErrors: i => ['flangeW', 'webW'].filter((k, q) => i[k].type === 'PJP' && i[k].e > (q ? i.beam.tw : i.beam.tf)).map(k => `${k}.e`),
  run(ctx, i, load) {
    const { beam } = i; const Af = beam.bf * beam.tf; const hw = beam.d - 2 * beam.tf; const A = 2 * Af + hw * beam.tw; const I = beam.bf * beam.d ** 3 / 12 - (beam.bf - beam.tw) * hw ** 3 / 12; const M = Math.abs(load.M); const V = Math.abs(load.V)
    const fT = M * (beam.d / 2) / I + load.N / A; const fC = M * (beam.d / 2) / I - load.N / A
    const st = step('f_{t}', 'M(d/2)/I + N/A', '[M] · [d] / 2 / [I] + [N] / [A]', { M, d: beam.d, I, N: load.N, A }, fT, 'MPa', ''); const sc = step('f_{c}', 'M(d/2)/I − N/A', '[M] · [d] / 2 / [I] − [N] / [A]', { M, d: beam.d, I, N: load.N, A }, fC, 'MPa', '')
    ctx.check('flangeYield', 'flange', named(FL, limit(['Chảy dẻo tại mối nối', 'Yielding at the splice'], beam.Fy, 0.9, 'MPa', 'J4.1', [given('F_{n}', beam.Fy, 'MPa', 'J4.1', 'F_{y}')])), Math.max(fT, fC), [fT >= fC ? st : sc])
    if (i.flangeW.type === 'PJP') {
      if (fT > 0) ctx.check('flangeWeld', 'flange', W.pjp({ throat: i.flangeW.e, L: beam.bf, Fexx: i.weld.Fexx }, ['Hàn ngấu một phần ở cánh kéo', 'Partial penetration weld, tension flange']), fT * Af, [st, step('P_{f}', 'f_{t}A_{f}', '[f] · [A]', { f: fT, A: Af }, fT * Af, 'kN')])
      if (fC > 0 && !(column && i.bearing)) ctx.check('flangeWeldC', 'flange', limit(['Hàn ngấu một phần ở cánh nén', 'Partial penetration weld, compression flange'], 0.9 * i.weld.Fexx * i.flangeW.e * beam.bf, 0.8, 'kN', 'Table J2.5', [step('R_{n}', '0.90F_{EXX}E·b_{f}', '0.9 · [Fexx] · [e] · [b]', { Fexx: i.weld.Fexx, e: i.flangeW.e, b: beam.bf }, 0.9 * i.weld.Fexx * i.flangeW.e * beam.bf, 'kN', 'Eq. J2-3')]), fC * Af, [sc])
      ctx.rule('flangeThroat', ['Chiều cao hữu hiệu tối thiểu ở cánh', 'Least effective throat, flange'], i.flangeW.e, W.minGroove(beam.tf), 'min', 'Table J2.3')
    }
    if (column && i.bearing && fC > 0) ctx.check('bearing', 'flange', P.pinBearing({ Fy: beam.Fy, A: Af }, ['Ép mặt tại cánh nén', 'Contact bearing at the compression flange']), fC * Af, [sc])
    ctx.check('webShear', 'web', named(T.web, P.webShear({ d: beam.d, tw: beam.tw, h: hw, Fy: beam.Fy }, ['Chảy dẻo do cắt', 'Shear yielding'])), V)
    if (i.webW.type === 'PJP') { const fw = Math.max(0, M * (hw / 2) / I + load.N / A) * beam.tw; const v = V / hw; const r = Math.hypot(fw, v)
      ctx.check('webWeld', 'web', limit(['Hàn ngấu một phần ở bụng, trên đơn vị chiều dài', 'Partial penetration web weld, per unit length'], 0.6 * i.weld.Fexx * i.webW.e, 0.75, 'N/mm', 'Table J2.5', [step('r_{n}', '0.60F_{EXX}E', '0.6 · [Fexx] · [e]', { Fexx: i.weld.Fexx, e: i.webW.e }, 0.6 * i.weld.Fexx * i.webW.e, 'N/mm', 'Eq. J2-3')]), r, [step('r', '√(f_{w}^{2} + v^{2})', '√([f]^{2} + [v]^{2})', { f: fw, v }, r, 'N/mm')]); ctx.rule('webThroat', ['Chiều cao hữu hiệu tối thiểu ở bụng', 'Least effective throat, web'], i.webW.e, W.minGroove(beam.tw), 'min', 'Table J2.3') }
    ctx.note('Đường hàn ngấu hoàn toàn: cường độ bằng thép cơ bản, dùng vật liệu hàn tương thích (Table J2.5).', 'Complete penetration welds: the strength is that of the base metal, with matching filler metal (Table J2.5).')
    if (!column) ctx.rule('develop', ['J6: mối nối đối đầu của dầm phải đạt cường độ tiết diện nhỏ hơn. Chiều cao hữu hiệu ở cánh', 'J6: groove splices of beams develop the smaller section. Effective throat of the flange'], i.flangeW.type === 'CJP' ? beam.tf : i.flangeW.e, beam.tf, 'min', 'J6')
    return {}
  },
  figure(i, r, vi) {
    const f = F.canvas(760, 330); const { beam } = i; const k = fit(beam.d + 40, beam.d + 40, 280, 270); const v = f.view(300, 30, k); const L = 230 / k
    v.rect(-L, 0, 2 * L, beam.d, F.LIGHT); v.rect(-L, 0, 2 * L, beam.tf); v.rect(-L, beam.d - beam.tf, 2 * L, beam.tf); v.line(0, 0, 0, beam.d, F.WELD, 4); v.dimV(L + 14 / k, 0, beam.d, `d = ${show(beam.d)}`)
    f.text(650, 60, `${vi ? 'Cánh' : 'Flange'}: ${i.flangeW.type}`); f.text(650, 80, `${vi ? 'Bụng' : 'Web'}: ${i.webW.type}`); return f
  },
})
export const weldedBeamSplice = weldedSplice('welded_beam_splice', ['Nối dầm hàn', 'Welded beam splice'], false)
export const weldedColumnSplice = weldedSplice('welded_column_splice', ['Nối cột hàn', 'Welded column splice'], true)
