/**
 * Flush end-plate moment connection of a beam to a column flange, AISC Design Guide 39 (2023) Chapter 5 with AISC 360.
 * Configurations of DG39 Fig. 1-3(a), (b), (c): two bolts, four bolts unstiffened, four bolts with web stiffeners between
 * the tension rows (Tables 5-2, 5-3, 5-4). The other flush configurations of DG39 are not included.
 * Column flange: DG39 Appendix A, continuous unstiffened [Fig. A-1(a), A-2(a)] and top of column unstiffened [Fig. A-1(c), A-2(d)].
 * M > 0 puts the flange with the tension bolt group in tension; for M < 0 the input is mirrored (see mirrored()).
 * The numbers of the DG39 formulas that hold a length in inches are converted to mm where they are used.
 */
import { given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { named, pretensionNote } from './shear.mjs'
import { columnLoads } from './moment.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { beam as beam3d, beamDim, bolt as bolt3d, column as column3d, lengthOf, prism, section, weld as weld3d } from './models3d.mjs'
const { num, zero, pick, tick, show, fit } = F

const DG = 'AISC Design Guide 39'
const INCH = 25.4
/** DG39 Eq. 5-1: the plate strength of a flush end plate is reduced so that the connection is fully restrained. */
const GAMMA_R = 0.8
/** DG39 3.7.2(9): the web tension region runs 6 in. beyond the innermost tension row. */
const WEB_REACH = 150
/** DG39 Eq. 4-3: 1 in. */
const WIDTH_EXTRA = 25
/** DG39 Table 5-1, tested range in mm before the ±10 % allowance: [low, high]. */
const TESTED = { pf: [1.3125 * INCH, 2.25 * INCH], pb: [1.875 * INCH, 3.5 * INCH], g: [2.25 * INCH, 4.5 * INCH], d: [16 * INCH, 24 * INCH], d2: [8 * INCH, 24 * INCH], bp: [5 * INCH, 14 * INCH], tf: [0.1875 * INCH, 0.75 * INCH] }

const EP = ['Bản đầu dầm', 'End plate']; const CO = ['Cột', 'Column']; const FL = ['Cánh dầm', 'Beam flange']; const WB = ['Bụng dầm', 'Beam web']; const WS = ['Sườn bụng dầm', 'Web stiffeners']
const finite = v => (Number.isFinite(v) ? v : 0)
/** Tensile stress area of metric coarse-thread bolts, mm² (ISO 898-1), for the pretension 0.70F_{ub}A_{s} of the 8.8 and 10.9 grades. */
const TENSILE_AREA = { 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 }
/** Largest F_nt of a Group A bolt (A325M, Table J3.2): J3.1(b) allows snug-tight bolts in tension for Group A only. */
const GROUP_A_FNT = 620
/** A column end farther than this from the beam is drawn as a continuous column. */
const endDrawn = i => (i.column.end > 0 && i.column.end <= i.beam.d ? i.column.end : 0)

/**
 * Negative moment: the bolts entered at the compression flange are the tension group (two bolts, or four in two rows,
 * without stiffeners) and the bolts entered as the tension group carry the shear. The same checks run on the mirrored input.
 */
export function mirrored(i) {
  const p = i.plate
  return { ...i, plate: { ...p, config: p.nc === '4' ? '4' : '2', pfi: p.pfc, pb: p.pc, nc: p.config === '2' ? '2' : '4', pfc: p.pfi, pc: p.pb } }
}

/** Bolt rows and derived lengths. Fields hidden by the configuration are not read. */
export function layout(i) {
  const { beam: b, plate: p } = i
  const four = p.config !== '2'; const stiff = p.config === '4S'
  const pb = four ? finite(p.pb) : 0
  const rowsC = p.nc === '4' ? 2 : 1; const pc = rowsC > 1 ? finite(p.pc) : 0
  const h1 = b.d - 1.5 * b.tf - p.pfi
  const hs = four ? [h1, h1 - pb] : [h1]
  // Depths below the top of the beam: the tension flange is drawn at the top.
  const tension = hs.map((_, q) => b.tf + p.pfi + q * pb)
  const compression = Array.from({ length: rowsC }, (_, q) => b.d - b.tf - p.pfc - q * pc)
  const ts = stiff ? finite(i.ws?.t) : 0
  const hws = (p.b - b.tw) / 2
  return { four, stiff, pb, pc, rowsC, hs, tension, compression, ts, hws, pso: (pb - ts) / 2, hw: b.d - 2 * b.tf, dp: b.d + 2 * finite(p.ext) }
}

/** End-plate yield-line parameter, DG39 Tables 5-2, 5-3 and 5-4. Returns { Y, s, steps }. */
export function plateYieldLine({ config, bp, g, pfi, pb = 0, pso = 0, hs }) {
  const s = Math.sqrt(bp * g) / 2
  const pf = Math.min(pfi, s); const [h1, h2] = hs
  const steps = [step('s', '√(b_{p}g)/2', '√([b] · [g]) / 2', { b: bp, g }, s, 'mm', `${DG} Table 5-2`),
    step('p_{fi}', ['giá trị dùng: min(p_{fi}; s)', 'value used: min(p_{fi}; s)'], 'min([p] ; [s])', { p: pfi, s }, pf, 'mm', `${DG} Table 5-2`)]
  if (config === '2') {
    const Y = bp / 2 * h1 * (1 / pf + 1 / s) + 2 / g * h1 * (pf + s)
    return { Y, s, steps: [...steps, step('Y_{p}', '(b_{p}/2)h_{1}(1/p_{fi} + 1/s) + (2/g)h_{1}(p_{fi} + s)', '[b] / 2 · [h] · (1 / [p] + 1 / [s]) + 2 / [g] · [h] · ([p] + [s])', { b: bp, h: h1, p: pf, s, g }, Y, 'mm', `${DG} Table 5-2`)] }
  }
  if (config === '4') {
    const Y = bp / 2 * (h1 / pf + h2 / s) + 2 / g * (h1 * (pf + 0.75 * pb) + h2 * (s + 0.25 * pb)) + g / 2
    return { Y, s, steps: [...steps, step('Y_{p}', '(b_{p}/2)(h_{1}/p_{fi} + h_{2}/s) + (2/g)[h_{1}(p_{fi} + 0.75p_{b}) + h_{2}(s + 0.25p_{b})] + g/2', '[b] / 2 · ([h1] / [p] + [h2] / [s]) + 2 / [g] · ([h1] · ([p] + 0.75 · [pb]) + [h2] · ([s] + 0.25 · [pb])) + [g] / 2', { b: bp, h1, h2, p: pf, s, g, pb }, Y, 'mm', `${DG} Table 5-3`)] }
  }
  const ps = Math.min(pso, s)
  const Y = bp / 2 * (h1 * (1 / pf + 1 / ps) + h2 * (1 / s + 1 / ps)) + 2 / g * (h1 * (pf + ps) + h2 * (s + ps))
  return { Y, s, steps: [...steps, step('p_{so} = p_{si}', ['min[(p_{b} − t_{s})/2; s]: sườn nằm giữa hai hàng', 'min[(p_{b} − t_{s})/2; s]: stiffener midway between the rows'], 'min([p] ; [s])', { p: pso, s }, ps, 'mm', `${DG} Table 5-4`),
    step('Y_{p}', '(b_{p}/2)[h_{1}(1/p_{fi} + 1/p_{so}) + h_{2}(1/s + 1/p_{si})] + (2/g)[h_{1}(p_{fi} + p_{so}) + h_{2}(s + p_{si})]', '[b] / 2 · ([h1] · (1 / [p] + 1 / [ps]) + [h2] · (1 / [s] + 1 / [ps])) + 2 / [g] · ([h1] · ([p] + [ps]) + [h2] · ([s] + [ps]))', { b: bp, h1, h2, p: pf, ps, s, g }, Y, 'mm', `${DG} Table 5-4`)] }
}

/** Yield-line parameter of a continuous column flange without continuity plates, DG39 Table A-1 [Fig. A-1(a)] and Table A-2 [Fig. A-2(a)]. */
export function columnYieldLine({ bcf, g, c = 0, hs }) {
  const s = Math.sqrt(bcf * g) / 2; const [h1, h2] = hs
  const first = step('s', '√(b_{cf}g)/2', '√([b] · [g]) / 2', { b: bcf, g }, s, 'mm', `${DG} Appendix A`)
  if (hs.length === 1) {
    const Y = bcf * h1 / s + 4 * h1 * s / g
    return { Y, s, steps: [first, step('Y_{c}', 'b_{cf}h_{1}/s + 4h_{1}s/g', '[b] · [h] / [s] + 4 · [h] · [s] / [g]', { b: bcf, h: h1, s, g }, Y, 'mm', `${DG} Table A-1`)] }
  }
  const Y = bcf / 2 * (h1 / s + h2 / s) + 2 / g * (h1 * (s + 0.75 * c) + h2 * (s + 0.25 * c)) + g / 2
  return { Y, s, steps: [first, step('Y_{c}', '(b_{cf}/2)(h_{1}/s + h_{2}/s) + (2/g)[h_{1}(s + 3c/4) + h_{2}(s + c/4)] + g/2', '[b] / 2 · ([h1] / [s] + [h2] / [s]) + 2 / [g] · ([h1] · ([s] + 0.75 · [c]) + [h2] · ([s] + 0.25 · [c])) + [g] / 2', { b: bcf, h1, h2, s, g, c }, Y, 'mm', `${DG} Table A-2`)] }
}

/**
 * Yield-line parameter of an unstiffened column flange at the top of the column (no cap plate), DG39 Table A-1 [Fig. A-1(c)]
 * and Table A-2 [Fig. A-2(d)]. de = distance from the column end to the first tension row. It grows with de without limit,
 * so the caller takes the lesser of this and the continuous pattern.
 */
export function columnTopYieldLine({ bcf, g, c = 0, hs, de }) {
  const s = Math.sqrt(bcf * g) / 2; const [h1, h2] = hs
  if (hs.length === 1) {
    const Y = bcf / 2 * (h1 / s - 0.5) + 2 / g * h1 * (s + de) + g / 4
    return { Y, s, steps: [step('Y_{c,top}', '(b_{cf}/2)(h_{1}/s − 1/2) + (2/g)h_{1}(s + d_{e}) + g/4', '[b] / 2 · ([h] / [s] − 1 / 2) + 2 / [g] · [h] · ([s] + [de]) + [g] / 4', { b: bcf, h: h1, s, g, de }, Y, 'mm', `${DG} Table A-1, Fig. A-1(c)`)] }
  }
  const Y = bcf / 2 * (h2 / s - 0.5) + 2 / g * (h1 * (de + 0.75 * c) + h2 * (s + 0.25 * c)) + 0.75 * g
  return { Y, s, steps: [step('Y_{c,top}', '(b_{cf}/2)(h_{2}/s − 1/2) + (2/g)[h_{1}(d_{e} + 3c/4) + h_{2}(s + c/4)] + 3g/4', '[b] / 2 · ([h2] / [s] − 1 / 2) + 2 / [g] · ([h1] · ([de] + 0.75 · [c]) + [h2] · ([s] + 0.25 · [c])) + 3 · [g] / 4', { b: bcf, h1, h2, s, g, c, de }, Y, 'mm', `${DG} Table A-2, Fig. A-2(d)`)] }
}

/**
 * Bolt strength of one position with the largest prying force, DG39 Eq. 3-23, 3-24, 3-26 and 3-27.
 * w = width of the effective tee stub, bd = bolt to the tee stem, edge = bolt to the plate edge or stiffener.
 */
export function pryingBolt({ n, tp, Fyp, bolt: b, w, bd, edge = Infinity }) {
  const tag = `${n}`; const Pt = b.Fnt * b.Ab; const Tb = b.Tb ?? 0
  const free = INCH * (3.62 * (tp / b.d) ** 3 - 0.085)
  const a = Math.min(free, edge); const w1 = w - b.dh
  const steps = [Number.isFinite(edge)
    ? step(`a_{${tag}}`, ['min[25.4(3.62(t_{p}/d_{b})^{3} − 0.085); khoảng cách đến mép hoặc sườn]', 'min[25.4(3.62(t_{p}/d_{b})^{3} − 0.085); distance to the edge or stiffener]'], 'min(25.4 · (3.62 · ([t] / [d])^{3} − 0.085) ; [e])', { t: tp, d: b.d, e: edge }, a, 'mm', `${DG} Eq. 3-24`)
    : step(`a_{${tag}}`, '25.4[3.62(t_{p}/d_{b})^{3} − 0.085]', '25.4 · (3.62 · ([t] / [d])^{3} − 0.085)', { t: tp, d: b.d }, a, 'mm', `${DG} Eq. 3-24`),
  step(`w'_{${tag}}`, `w_{${tag}} − d_{h}`, '[w] − [dh]', { w, dh: b.dh }, w1, 'mm', `${DG} Eq. 5-7`)]
  const Fi = (tp ** 2 * Fyp / 4 * (0.85 * w + 0.8 * w1) + Math.PI * b.d ** 3 * b.Fnt / 32) / bd
  steps.push(step(`F'_{${tag}}`, `[t_{p}^{2}F_{yp}(0.85w_{${tag}} + 0.80w'_{${tag}})/4 + πd_{b}^{3}F_{nt}/32]/b_{${tag}}`, '([t]^{2} · [Fy] / 4 · (0.85 · [w] + 0.8 · [w1]) + π · [d]^{3} · [Fnt] / 32) / [b]', { t: tp, Fy: Fyp, w, w1, d: b.d, Fnt: b.Fnt, b: bd }, Fi, 'kN', `${DG} Eq. 3-26`))
  const shear = w1 > 0 ? Fi / (w1 * tp) : Infinity
  const root = Fyp ** 2 - 3 * shear ** 2
  // No bending strength is left at the bolt line, or the reaction cannot form: the pretension alone is counted.
  const bounded = a > 0 && w1 > 0 && root >= 0
  if (!bounded) {
    steps.push(step(`P_{q${tag}}`, ['lực bẩy không xác định được: chỉ tính T_{b}', 'the prying force is not bounded: T_{b} alone is counted'], '[Tb]', { Tb }, Tb, 'kN', `${DG} Eq. 3-27`))
    return { Pq: Tb, Q: null, a, w1, Fi, shear, bounded, steps }
  }
  const Q = w1 * tp ** 2 / (4 * a) * Math.sqrt(root)
  const Pq = Math.max(Pt - Q, Tb)
  steps.push(step(`Q_{max,${tag}}`, `[w'_{${tag}}t_{p}^{2}/(4a_{${tag}})]√[F_{yp}^{2} − 3(F'_{${tag}}/(w'_{${tag}}t_{p}))^{2}]`, '[w1] · [t]^{2} / (4 · [a]) · √([Fy]^{2} − 3 · ([F] / ([w1] · [t]))^{2})', { w1, t: tp, a, Fy: Fyp, F: Fi }, Q, 'kN', `${DG} Eq. 3-23`),
    step(`P_{q${tag}}`, `max(P_{t} − Q_{max,${tag}}; T_{b})`, 'max([Pt] − [Q] ; [Tb])', { Pt, Q, Tb }, Pq, 'kN', `${DG} Eq. 3-27`))
  return { Pq, Q, a, w1, Fi, shear, bounded, steps }
}

const stiffened = f => f.plate?.config === '4S'
const fourBolt = f => f.plate?.config !== '2'
const GRADES = B.GRADES.filter(k => k !== 'A307')
const sections = [
  { title: ['Dầm', 'Beam'], fields: F.beamFields({ d: 450, bf: 200, tf: 14, tw: 9 }) },
  { title: ['Cột (cánh không có sườn ngang)', 'Column (flange without continuity plates)'], fields: [...F.columnFields(),
    zero('column.A', 'Diện tích cột A_{g} (mm²)', 'Column area A_{g} (mm²)', 16000), zero('column.end', 'Đỉnh cột (không bản nắp) đến mặt ngoài cánh dầm có nhóm bu lông kéo (0: cột liên tục)', 'Column end (no cap plate) to the outside of the beam flange with the tension bolt group (0: continuous)'),
    tick('column.both', 'Có dầm ở cả hai phía cột', 'Beams on both sides of the column'), zero('column.td', 'Bản ốp bụng cột (doubler)', 'Web doubler plate thickness')] },
  { title: ['Bản đầu dầm', 'End plate'], fields: [
    pick('plate.config', 'Cấu hình bu lông kéo (cánh chịu kéo khi M > 0)', 'Tension bolt configuration (flange in tension for M > 0)', '4', [['2', '2 bu lông, không sườn', 'Two bolts, unstiffened'], ['4', '4 bu lông (hai hàng), không sườn', 'Four bolts (two rows), unstiffened'], ['4S', '4 bu lông, sườn bụng giữa hai hàng', 'Four bolts, web stiffeners between the rows']]),
    num('plate.b', 'Bề rộng b_{p}', 'Width b_{p}', 200), num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', 20), zero('plate.ext', 'Phần nhô ra ngoài mỗi cánh dầm', 'Projection beyond each beam flange', 15),
    num('plate.g', 'Khoảng cách ngang g', 'Gage g', 110), num('plate.pfi', 'Mặt trong cánh kéo đến hàng thứ nhất p_{fi}', 'Inside of the tension flange to the first row p_{fi}', 45),
    num('plate.pb', 'Khoảng cách hai hàng kéo p_{b}', 'Spacing of the tension rows p_{b}', 80, { show: fourBolt }),
    pick('plate.nc', 'Bu lông phía cánh nén (chịu cắt; chịu kéo khi M < 0)', 'Bolts at the compression flange (shear; tension for M < 0)', '2', [['2', '2 (một hàng)', '2 (one row)'], ['4', '4 (hai hàng)', '4 (two rows)']]),
    num('plate.pfc', 'Mặt trong cánh nén đến hàng bu lông gần nhất', 'Inside of the compression flange to the nearest row', 45), num('plate.pc', 'Khoảng cách hai hàng phía nén', 'Spacing of the compression rows', 80, { show: f => f.plate?.nc === '4' }),
    pick('plate.design', 'Cách tính bản và bu lông', 'Plate and bolt procedure', 'AUTO', [['AUTO', 'Tự chọn theo bề dày bản', 'Chosen from the plate thickness'], ['THICK', 'Bản dày, không lực bẩy', 'Thick plate, no prying'], ['THIN', 'Bản mỏng, có lực bẩy', 'Thin plate, with prying']]),
    ...F.steelFields('plate')] },
  { title: ['Sườn bụng dầm (giữa hai hàng kéo)', 'Beam web stiffeners (between the tension rows)'], fields: [
    num('ws.t', 'Dày t_{s}', 'Thickness t_{s}', 10, { show: stiffened }), num('ws.L', 'Chiều dài dọc dầm L_{ws}', 'Length along the beam L_{ws}', 170, { show: stiffened }), zero('ws.clip', 'Vát góc r_{c}', 'Corner clip r_{c}', 15, { show: stiffened }),
    F.weldField('ws.w', 'Chân hàn sườn, hai phía', 'Stiffener fillet leg, both sides', 6, { show: stiffened }), num('ws.Fy', 'F_{y} (MPa)', 'F_{y} (MPa)', 345, { show: stiffened }), num('ws.Fu', 'F_{u} (MPa)', 'F_{u} (MPa)', 450, { show: stiffened })] },
  { title: ['Đường hàn dầm vào bản đầu dầm', 'Beam to end-plate welds'], fields: [
    pick('flangeW.type', 'Hàn cánh dầm', 'Beam flange weld', 'FILLET', [['FILLET', 'Hàn góc hai phía', 'Fillets on both sides'], ['CJP', 'Đối đầu ngấu hoàn toàn', 'Complete penetration']]), F.weldField('flangeW.w', 'Chân hàn cánh', 'Flange fillet leg', 10, { show: f => f.flangeW?.type === 'FILLET' }),
    F.weldField('webW.w', 'Chân hàn bụng, hai phía', 'Web fillet leg, both sides', 6), F.fexx()] },
  { title: ['Bu lông', 'Bolts'], fields: [
    pick('bolt.d', 'Đường kính', 'Diameter', 20, B.DIAMETERS.map(d => [d, `M${d}`, `M${d}`])), pick('bolt.grade', 'Cấp bu lông', 'Bolt grade', '10.9', GRADES.map(k => [k, k, k])),
    pick('bolt.threads', 'Ren trong mặt cắt', 'Threads in the shear plane', 'N', [['N', 'Có (N)', 'Yes (N)'], ['X', 'Không (X)', 'No (X)']]),
    pick('bolt.tight', 'Siết bu lông', 'Bolt installation', 'PRE', [['PRE', 'Siết căng trước (pretensioned)', 'Pretensioned'], ['SNUG', 'Siết chặt tay (snug-tight)', 'Snug-tight']])] },
]

function geometryErrors(i) {
  const { beam: b, column: c, plate: p, bolt } = i; const L = layout(i); const out = []
  if (c.d <= 2 * c.k || c.k < c.tf) out.push('column.k')
  if (p.g >= Math.min(p.b, c.bf) || p.g <= Math.max(b.tw, c.tw) + bolt.d) out.push('plate.g')
  if (p.pfi <= bolt.d / 2) out.push('plate.pfi')
  if (p.pfc <= bolt.d / 2) out.push('plate.pfc')
  // The tension and the compression rows must stay apart inside the web depth.
  if (p.pfi + L.pb + p.pfc + L.pc + bolt.d >= L.hw) out.push('beam.d')
  if (L.stiff) {
    if (L.pso <= bolt.d / 2) out.push('plate.pb')
    if (L.hws <= 0 || i.ws.clip >= Math.min(L.hws, i.ws.L)) out.push('ws.clip')
  }
  return out
}

function run(ctx, entered, load) {
  // M < 0: the other flange is in tension; the bolt groups change roles and the same checks run on the mirrored input.
  const reversed = load.M < 0; const i = reversed ? mirrored(entered) : entered
  const { beam, column: c, plate: p } = i; const L = layout(i)
  const tight = i.bolt.tight === 'PRE'
  const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); if (!tight) b.Tb = 0
  const Tb = b.Tb ?? 0
  pretensionNote(ctx, i.bolt)
  if (!tight) {
    ctx.rule('snugGroup', ['Bu lông siết chặt tay chịu kéo: chỉ cho Nhóm A (F_{nt} ≤ 620 MPa)', 'Snug-tight bolts in tension: Group A only (F_{nt} ≤ 620 MPa)'], b.Fnt, GROUP_A_FNT, 'max', 'J3.1(b)', 'MPa')
    ctx.note('Bu lông siết chặt tay chịu kéo: J3.1(b) chỉ cho phép với bu lông Nhóm A (A325M; 8.8 được coi là tương đương) và chỉ khi không phải xét lỏng bu lông hoặc mỏi do rung động, tải trọng thay đổi. DG39 4.1.3 cũng chỉ cho phép với A325, không có mỏi và không đổi chiều tải đáng kể. Bu lông A490M và 10.9 phải siết căng trước.', 'Snug-tight bolts in tension: J3.1(b) permits them for Group A bolts only (A325M; 8.8 is taken as equivalent) and only where loosening or fatigue due to vibration or load fluctuation is not a design consideration. DG39 4.1.3 likewise allows them for A325 bolts without fatigue or significant load reversal. A490M and 10.9 bolts have to be pretensioned.')
  }
  if (reversed) ctx.note('Tổ hợp có M < 0: cánh còn lại chịu kéo. Nhóm bu lông nhập ở phía cánh nén được kiểm tra như nhóm bu lông kéo (2 bu lông theo Table 5-2 hoặc 4 bu lông không sườn theo Table 5-3), lực cắt do nhóm bu lông còn lại chịu, sườn bụng dầm không được kể đến. Trong các bước tính của tổ hợp đó, p_{fi} và p_{b} là khoảng cách đã nhập cho phía cánh nén.', 'Case with M < 0: the other flange is in tension. The bolts entered at the compression flange are checked as the tension group (two bolts by Table 5-2 or four unstiffened bolts by Table 5-3), the shear goes to the other bolt group, and the beam web stiffeners are not counted. In the steps of that case p_{fi} and p_{b} are the distances entered for the compression flange.')
  const M = Math.abs(load.M); const V = Math.abs(load.V); const Nt = Math.max(0, load.N); const Nc = Math.max(0, -load.N)
  const arm = beam.d - beam.tf; const r = ctx.lrfd ? 'u' : 'a'
  const Meq = M + Nt / 2 * arm
  const eq = step(`M_{${r},eq}`, `M_{${r}} + (T_{${r}}/2)(d − t_{bf})`, '[M] + [T] / 2 · ([d] − [tf])', { M, T: Nt, d: beam.d, tf: beam.tf }, Meq, 'kN·m', `${DG} Eq. 3-30`)
  const hSteps = [step('h_{1}', 'd − 1.5t_{bf} − p_{fi}', '[d] − 1.5 · [tf] − [p]', { d: beam.d, tf: beam.tf, p: p.pfi }, L.hs[0], 'mm', `${DG} Table 5-2`),
    ...(L.four ? [step('h_{2}', 'h_{1} − p_{b}', '[h] − [p]', { h: L.hs[0], p: L.pb }, L.hs[1], 'mm', `${DG} Table 5-3`)] : [])]
  const sumH = L.hs.reduce((a, h) => a + 2 * h, 0)

  // ---- end plate and bolts, DG39 5.1 ----
  const bpe = Math.min(p.b, beam.bf + Math.max(p.t, WIDTH_EXTRA))
  const wide = step('b_{p,eff}', 'min[b_{p}; b_{bf} + max(t_{p}; 25)]', 'min([b] ; [bf] + max([t] ; 25))', { b: p.b, bf: beam.bf, t: p.t }, bpe, 'mm', `${DG} Eq. 4-3`)
  const yl = plateYieldLine({ config: p.config, bp: bpe, g: p.g, pfi: p.pfi, pb: L.pb, pso: L.pso, hs: L.hs })
  const Mpl = GAMMA_R * p.Fy * p.t ** 2 * yl.Y
  const table = { 2: 'Table 5-2', 4: 'Table 5-3', '4S': 'Table 5-4' }[p.config]
  const plateState = limit(['Chảy dẻo do uốn theo đường chảy dẻo', 'Flexural yielding along the yield lines'], Mpl, 0.9, 'kN·m', `${DG} ${table}`, [
    step('γ_{r}M_{pl}', 'γ_{r}F_{yp}t_{p}^{2}Y_{p}', '[g] · [Fy] · [t]^{2} · [Y]', { g: GAMMA_R, Fy: p.Fy, t: p.t, Y: yl.Y }, Mpl, 'kN·m', `${DG} Eq. 5-1, ${table}`)])
  const thick = p.design === 'AUTO' ? ctx.available(Mpl, 0.9) >= 1.1 * Meq - 1e-6 : p.design === 'THICK'
  const need = thick ? 1.1 * Meq : Meq
  // Thin plate: the demand is M_eq itself (DG39 Eq. 5-5) and the bolts carry the prying force.
  const needStep = thick ? [step(`1.10M_{${r},eq}`, ['bản dày: bản không chảy dẻo trước khi đạt mô men yêu cầu', 'thick plate: no yielding before the required moment'], '1.1 · [M]', { M: Meq }, need, 'kN·m', `${DG} Eq. 5-4`)] : []
  ctx.check('plateYield', 'plate', named(EP, plateState), need, [eq, ...hSteps, wide, ...yl.steps, ...needStep])

  const one = B.boltTension(b); const Pt = one.Rn
  const pt = step('P_{t}', 'F_{nt}A_{b}', '[Fnt] · [Ab]', { Fnt: b.Fnt, Ab: b.Ab }, Pt, 'kN', `${DG} Eq. 5-2; Eq. J3-1`)
  if (thick) {
    const Mnp = Pt * sumH
    ctx.check('boltTension', 'bolts', limit(['Bu lông đứt do kéo, không lực bẩy (bản dày)', 'Bolt tension rupture without prying (thick plate)'], Mnp, 0.75, 'kN·m', `${DG} Eq. 3-20; J3.6`, [pt,
      L.four ? step('M_{np}', 'P_{t}(2h_{1} + 2h_{2})', '[P] · (2 · [h1] + 2 · [h2])', { P: Pt, h1: L.hs[0], h2: L.hs[1] }, Mnp, 'kN·m', `${DG} ${table}`) : step('M_{np}', '2P_{t}h_{1}', '2 · [P] · [h1]', { P: Pt, h1: L.hs[0] }, Mnp, 'kN·m', `${DG} ${table}`)]), Meq, [eq, ...hSteps])
    ctx.note('Bản dày (DG39 5.1.1): bản đầu dầm đủ khả năng chịu 1,10 lần mô men yêu cầu nên bu lông được tính không có lực bẩy.', 'Thick plate (DG39 5.1.1): the end plate resists 1.10 times the required moment, so the bolts are designed without prying.')
  } else {
    const rows = [pryingBolt({ n: 1, tp: p.t, Fyp: p.Fy, bolt: b, w: bpe / 2, bd: p.pfi, edge: L.stiff ? L.pso : Infinity })]
    // Table J3.1M holds A325M and A490M only: for 8.8 and 10.9 the engine applies the rule of its footnote, 0.70F_{ub}A_{s} rounded to kN.
    const As = TENSILE_AREA[b.d]; const Fub = b.Fnt / 0.75; const raw = 0.7 * Fub * As
    const byRule = tight && ['8.8', '10.9'].includes(i.bolt.grade) && As > 0 && Math.abs(Math.round(raw / 1000) * 1000 - Tb) < 1
    const tbSteps = !tight ? [given('T_{b}', Tb, 'kN', `${DG} Eq. 3-27`, ['siết chặt tay: lấy bằng 0', 'snug-tight: taken as zero'])]
      : byRule ? [step('0.70F_{ub}A_{s}', ['lực căng trước của bu lông 8.8 và 10.9 theo quy tắc ở chú thích của Table J3.1M; A_{s} là diện tích chịu kéo của ren', 'pretension of 8.8 and 10.9 bolts by the rule in the footnote of Table J3.1M; A_{s} is the tensile stress area of the thread'], '0.7 · [Fub] · [As]', { Fub, As }, raw, 'kN', 'J3.1'),
        given('T_{b}', Tb, 'kN', 'J3.1', ['0,70F_{ub}A_{s} làm tròn đến kN; không phải giá trị tra bảng', '0.70F_{ub}A_{s} rounded to the nearest kN; not a tabulated value'])]
        : [given('T_{b}', Tb, 'kN', 'Table J3.1M', ['lực căng trước tối thiểu', 'minimum pretension'])]
    const lead = [eq, ...hSteps, wide, pt, ...tbSteps,
      given('w_{1}', bpe / 2, 'mm', `${DG} Fig. 5-1`, 'b_{p,eff}/2'), given('b_{1}', p.pfi, 'mm', `${DG} Fig. 5-1`, 'p_{fi}')]
    if (L.four) {
      const w2 = (L.stiff ? L.pso : L.pb / 2) + yl.s; const b2 = (p.g - beam.tw) / 2
      rows.push(pryingBolt({ n: 2, tp: p.t, Fyp: p.Fy, bolt: b, w: w2, bd: b2, edge: (p.b - p.g) / 2 }))
      rows[0].steps.push(L.stiff ? step('w_{2}', 'p_{si} + s', '[p] + [s]', { p: L.pso, s: yl.s }, w2, 'mm', `${DG} Fig. B-5`) : step('w_{2}', 'p_{b}/2 + s', '[p] / 2 + [s]', { p: L.pb, s: yl.s }, w2, 'mm', `${DG} Fig. B-3`),
        step('b_{2}', '(g − t_{bw})/2', '([g] − [tw]) / 2', { g: p.g, tw: beam.tw }, b2, 'mm', `${DG} Fig. B-3`))
    }
    const Mq = rows.reduce((a, q, k) => a + 2 * q.Pq * L.hs[k], 0)
    ctx.check('boltTension', 'bolts', limit(['Bu lông đứt do kéo, có lực bẩy (bản mỏng)', 'Bolt tension rupture with prying (thin plate)'], Mq, 0.75, 'kN·m', `${DG} Eq. 3-28; J3.6`, [...rows.flatMap(q => q.steps),
      L.four ? step('M_{q}', '2P_{q1}h_{1} + 2P_{q2}h_{2}', '2 · [P1] · [h1] + 2 · [P2] · [h2]', { P1: rows[0].Pq, h1: L.hs[0], P2: rows[1].Pq, h2: L.hs[1] }, Mq, 'kN·m', `${DG} ${table}`) : step('M_{q}', '2P_{q1}h_{1}', '2 · [P1] · [h1]', { P1: rows[0].Pq, h1: L.hs[0] }, Mq, 'kN·m', `${DG} ${table}`)]), Meq, lead)
    rows.forEach((q, k) => { if (Number.isFinite(q.shear)) ctx.rule(`pryShear${k + 1}`, [`Bản tại bu lông ${k + 1}: ứng suất cắt F'/(w't_{p}) ≤ F_{yp}/√3`, `Plate at bolt position ${k + 1}: shear stress F'/(w't_{p}) ≤ F_{yp}/√3`], q.shear, p.Fy / Math.sqrt(3), 'max', `${DG} Eq. 3-23`, 'MPa') })
    ctx.note('Bản mỏng (DG39 5.1.2): bu lông được tính với lực bẩy lớn nhất Q_{max} của tiết diện chữ T tương đương; lỗ bu lông lấy theo Table J3.3M.', 'Thin plate (DG39 5.1.2): the bolts are designed with the largest prying force Q_{max} of the effective tee stub; the bolt hole follows Table J3.3M.')
    if (!tight) ctx.note('Bu lông siết chặt tay: T_{b} trong Eq. 3-27 lấy bằng 0 (thiên về an toàn), vì Table 3-3 của DG39 chỉ cho bu lông hệ inch.', 'Snug-tight bolts: T_{b} of Eq. 3-27 is taken as zero (conservative), because DG39 Table 3-3 lists inch bolts only.')
  }

  // ---- shear at the compression side bolts, DG39 5.1.3 step A.4 ----
  const edgeC = p.pfc + beam.tf + p.ext
  ctx.check('boltShear', 'bolts', B.boltLine(ctx, b, { rows: L.rowsC, columns: 2, pitch: L.pc, plies: [{ t: p.t, Fu: p.Fu, edge: edgeC }, { t: c.tf, Fu: c.Fu, edge: Infinity }] }), V, [], ['Bu lông phía cánh nén: cắt, ép mặt và xé rách', 'Compression side bolts: shear, bearing and tearout'])

  // ---- beam to end-plate welds, DG39 3.7.5 ----
  const k = ctx.lrfd ? 0.6 : 0.4
  const Tcalc = M / arm + Nt / 2
  const tc = step(`T_{${r},calc}`, `M_{${r}}/(d − t_{bf}) + T_{${r}}/2`, '[M] / ([d] − [tf]) + [T] / 2', { M, d: beam.d, tf: beam.tf, T: Nt }, Tcalc, 'kN', `${DG} Eq. 3-39`)
  ctx.check('flangeYield', 'beam', named(FL, P.tensionYield({ Ag: beam.bf * beam.tf, Fy: beam.Fy })), Tcalc, [tc])
  const outer = i.flangeW.type === 'FILLET' && p.ext >= i.flangeW.w - 1e-9
  if (i.flangeW.type === 'FILLET') {
    // The fillet outside the flange needs a plate projection of at least its leg; otherwise only the inside fillets exist.
    const w = i.flangeW.w; const lw = (outer ? 2 * beam.bf : beam.bf) - beam.tw - 2 * i.webW.w; const Tmin = k * beam.Fy * beam.bf * beam.tf; const Tf = Math.max(Tcalc, Tmin)
    ctx.check('flangeWeld', 'welds', W.fillet({ w, L: lw, Fexx: i.weld.Fexx, theta: 90 }, ['Hàn góc cánh dầm vào bản đầu dầm', 'Beam flange to end-plate fillets']), Tf, [tc,
      step(`T_{${r}f}`, `max(T_{${r},calc}; ${k.toFixed(2)}F_{y}b_{bf}t_{bf})`, 'max([T] ; [k] · [Fy] · [b] · [t])', { T: Tcalc, k, Fy: beam.Fy, b: beam.bf, t: beam.tf }, Tf, 'kN', `${DG} Eq. 3-38`),
      outer ? step('l_{w}', '2b_{bf} − t_{bw} − 2w_{w}', '2 · [b] − [t] − 2 · [w]', { b: beam.bf, t: beam.tw, w: i.webW.w }, lw, 'mm', `${DG} Example 5.2-3`)
        : step('l_{w}', ['b_{bf} − t_{bw} − 2w_{w}: chỉ có đường hàn phía trong cánh, vì phần nhô e < w', 'b_{bf} − t_{bw} − 2w_{w}: inside fillets only, because the projection e < w'], '[b] − [t] − 2 · [w]', { b: beam.bf, t: beam.tw, w: i.webW.w }, lw, 'mm', 'J2.2a')])
    if (!outer) ctx.note('Phần nhô của bản đầu dầm ngoài cánh dầm nhỏ hơn chân hàn cánh: không đặt được đường hàn góc ở mặt ngoài cánh. Chỉ tính đường hàn phía trong cánh (l_{w} = b_{bf} − t_{bw} − 2w_{w}) và chiều dài ép mặt l_{b} không kể đường hàn ngoài. Tăng phần nhô (DG39 Example 5.2-1 để dư 1/4 in. ngoài chân hàn) hoặc dùng hàn đối đầu ngấu hoàn toàn.', 'The end-plate projection beyond the beam flange is less than the flange fillet leg: a fillet cannot be placed on the outside face of the flange. Only the fillets inside the flange are counted (l_{w} = b_{bf} − t_{bw} − 2w_{w}) and the bearing length l_{b} leaves out the outside fillet. Increase the projection (DG39 Example 5.2-1 keeps 1/4 in. beyond the weld toe) or use complete penetration welds.')
    W.filletRules(ctx, 'flangeWeld', ['Hàn cánh dầm', 'Beam flange weld'], { w, thinner: Math.min(beam.tf, p.t) })
    ctx.note('Chiều dài hàn góc cánh l_{w} = 2b_{bf} − t_{bw} − 2w_{w} đúng cho dầm tổ hợp hàn (DG39 Example 5.2-3). Với thép cán, góc lượn làm chiều dài ngắn hơn: 2b_{bf} − 2k_{1} (DG39 Example 5.2-1); khi đó cần kiểm tra riêng.', 'The flange fillet length l_{w} = 2b_{bf} − t_{bw} − 2w_{w} holds for welded built-up beams (DG39 Example 5.2-3). On rolled shapes the web fillet shortens it to 2b_{bf} − 2k_{1} (DG39 Example 5.2-1); check that case separately.')
  } else ctx.note('Đường hàn đối đầu ngấu hoàn toàn ở cánh dầm: cường độ bằng thép cơ bản (Table J2.5); hàn từ mặt ngoài cánh, không dùng lỗ thao tác hàn (DG39 3.7.2, 4.2.3); điều này áp dụng cả khi bản không nhô ra ngoài cánh.', 'Complete penetration welds of the beam flanges: the strength is that of the base metal (Table J2.5); welded from the outside face of the flange without weld access holes (DG39 3.7.2, 4.2.3), also where the plate does not project beyond the flange.')

  const ww = i.webW.w
  const reach = L.stiff ? yl.s : WEB_REACH
  const lwt = Math.min(p.pfi + L.pb + reach, L.hw)
  const lt = step('l_{wt}', L.stiff ? 'min(p_{fi} + p_{b} + s; d − 2t_{bf})' : 'min(p_{fi} + p_{b} + 150; d − 2t_{bf})', 'min([p] + [pb] + [x] ; [h])', { p: p.pfi, pb: L.pb, x: reach, h: L.hw }, lwt, 'mm', L.stiff ? `${DG} Example 5.2-3` : `${DG} 3.7.5`)
  const As = L.stiff ? 2 * L.ts * (L.hws - i.ws.clip) : 0; const Awt = beam.tw * lwt + As
  const Tyw = beam.Fy * beam.tw * lwt + (L.stiff ? i.ws.Fy * As : 0)
  const stiffSteps = L.stiff ? [step('h_{ws}', '(b_{p} − t_{bw})/2', '([b] − [t]) / 2', { b: p.b, t: beam.tw }, L.hws, 'mm', `${DG} Example 5.2-3`), step('A_{ws}', '2t_{s}(h_{ws} − r_{c})', '2 · [t] · ([h] − [r])', { t: L.ts, h: L.hws, r: i.ws.clip }, As, 'mm²', `${DG} Example 5.2-3`)] : []
  const yieldState = L.stiff
    ? limit(['Bụng dầm và sườn: chảy dẻo do kéo gần bu lông kéo', 'Beam web and stiffeners: tensile yielding near the tension bolts'], Tyw, 0.9, 'kN', 'J4.1', [step('R_{n}', 'F_{y}t_{bw}l_{wt} + F_{ys}A_{ws}', '[Fy] · [t] · [l] + [Fys] · [A]', { Fy: beam.Fy, t: beam.tw, l: lwt, Fys: i.ws.Fy, A: As }, Tyw, 'kN', 'Eq. J4-1')])
    : named(WB, P.tensionYield({ Ag: beam.tw * lwt, Fy: beam.Fy }, ['Chảy dẻo do kéo gần bu lông kéo', 'Tensile yielding near the tension bolts']))
  const trw = step(`T_{${r}w}`, `(n_{trib}/n)T_{${r},calc}`, '1 · [T]', { T: Tcalc }, Tcalc, 'kN', `${DG} Eq. 3-40`)
  ctx.check('webYield', 'beam', yieldState, Tcalc, [tc, trw, lt, ...stiffSteps])
  const Twd = Math.max(Tcalc, k * Tyw)
  const twd = step(`T_{${r}wd}`, `max(T_{${r}w}; ${k.toFixed(2)}T_{yw})`, 'max([T] ; [k] · [Ty])', { T: Tcalc, k, Ty: Tyw }, Twd, 'kN', `${DG} Eq. 3-41`)
  const webWeld = W.fillet({ w: ww, L: lwt, Fexx: i.weld.Fexx, theta: 90, lines: 2 })
  if (L.stiff) {
    const sw = W.fillet({ w: i.ws.w, L: L.hws - i.ws.clip, Fexx: i.weld.Fexx, theta: 90, lines: 4 }); const Rn = webWeld.Rn + sw.Rn
    ctx.check('webWeldTension', 'welds', limit(['Hàn bụng dầm và sườn vào bản đầu dầm, vùng kéo', 'Web and stiffener welds to the end plate, tension region'], Rn, 0.75, 'kN', 'J2.4', [
      ...webWeld.steps.map(s => (s.label === 'R_{n}' ? { ...s, label: 'R_{n,w}' } : s)), ...sw.steps.filter(s => s.label === 'R_{n}').map(s => ({ ...s, label: 'R_{n,s}' })),
      step('R_{n}', 'R_{n,w} + R_{n,s}', '[a] + [b]', { a: webWeld.Rn, b: sw.Rn }, Rn, 'kN', 'J2.4')]), Twd, [tc, trw, lt, ...stiffSteps, twd])
    const Lw = i.ws.L - i.ws.clip; const Tws = Awt > 0 ? Tcalc * As / Awt : 0
    const tws = [tc, ...stiffSteps, given('A_{wt}', Awt, 'mm²', `${DG} Example 5.2-3`, 't_{bw}l_{wt} + A_{ws}'), step(`T_{${r},ws}`, `(A_{ws}/A_{wt})T_{${r}w}`, '[A] / [At] · [T]', { A: As, At: Awt, T: Tcalc }, Tws, 'kN', `${DG} Example 5.2-3`)]
    ctx.check('stiffWeld', 'welds', W.fillet({ w: i.ws.w, L: Lw, Fexx: i.weld.Fexx, lines: 4 }, ['Hàn sườn vào bụng dầm', 'Stiffener to beam web welds']), Tws, tws)
    ctx.check('stiffWebBase', 'beam', named(WB, P.shearRupture({ Anv: 2 * Lw * beam.tw, Fu: beam.Fu }, ['Phá hoại do cắt dọc đường hàn sườn', 'Shear rupture along the stiffener welds'])), Tws, tws)
    ctx.check('stiffBase', 'beam', named(WS, P.shearRupture({ Anv: 2 * Lw * L.ts, Fu: i.ws.Fu }, ['Phá hoại do cắt dọc đường hàn vào bụng', 'Shear rupture along the web welds'])), Tws, tws)
    ctx.rule('stiffLength', ['Sườn bụng: L_{ws} ≥ h_{ws}/tan30°', 'Web stiffener: L_{ws} ≥ h_{ws}/tan30°'], i.ws.L, L.hws / Math.tan(Math.PI / 6), 'min', `${DG} Eq. 4-4`)
    W.filletRules(ctx, 'stiffWeld', ['Hàn sườn bụng', 'Web stiffener weld'], { w: i.ws.w, thinner: Math.min(L.ts, beam.tw, p.t) })
  } else ctx.check('webWeldTension', 'welds', { ...webWeld, label: ['Hàn bụng dầm vào bản đầu dầm, vùng kéo', 'Web to end-plate welds, tension region'] }, Twd, [tc, trw, lt, twd])
  W.filletRules(ctx, 'webWeld', ['Hàn bụng dầm', 'Beam web weld'], { w: ww, thinner: Math.min(beam.tw, p.t) })

  const lwv = Math.min(L.hw - lwt, L.hw / 2)
  if (lwv > 0) {
    const lv = step('l_{wv}', 'min(d − 2t_{bf} − l_{wt}; d/2 − t_{bf})', 'min([h] − [l] ; [h] / 2)', { h: L.hw, l: lwt }, lwv, 'mm', `${DG} 3.7.5`)
    ctx.check('webWeldShear', 'welds', W.fillet({ w: ww, L: lwv, Fexx: i.weld.Fexx, lines: 2 }, ['Hàn bụng dầm vào bản đầu dầm, chịu cắt', 'Web to end-plate welds in shear']), V, [lt, lv])
    ctx.check('webShearYield', 'beam', named(WB, P.shearYield({ Agv: lwv * beam.tw, Fy: beam.Fy }, ['Chảy dẻo do cắt tại đường hàn', 'Shear yielding at the weld'])), V, [lv])
    ctx.check('webShearRupture', 'beam', named(WB, P.shearRupture({ Anv: lwv * beam.tw, Fu: beam.Fu }, ['Phá hoại do cắt tại đường hàn', 'Shear rupture at the weld'])), V, [lv])
  } else ctx.review('webWeldShear', 'welds', ['Hàn bụng dầm vào bản đầu dầm, chịu cắt', 'Web to end-plate welds in shear'], ['Vùng kéo của bụng chiếm hết chiều cao bụng: không còn đường hàn bụng để chịu cắt theo DG39 3.7.5. Cần kiểm tra riêng.', 'The web tension region takes the whole web depth: no web weld is left for shear by DG39 3.7.5. Check separately.'])

  // ---- column side, DG39 3.7.6 with J10 ----
  const bce = Math.min(c.bf, beam.bf + Math.max(p.t, WIDTH_EXTRA))
  // Distance from the column end to the flange in question: the entered value belongs to the flange of the entered tension group.
  const endT = c.end > 0 ? c.end + (reversed ? beam.d : 0) : Infinity; const endC = c.end > 0 ? c.end + (reversed ? 0 : beam.d) : Infinity
  const cy = columnYieldLine({ bcf: bce, g: p.g, c: L.pb, hs: L.hs })
  const flangeLabel = ['Cột: cánh chảy dẻo do uốn theo đường chảy dẻo', 'Column: flange flexural yielding along the yield lines']
  const de = endT + beam.tf + p.pfi
  const top = c.end > 0 ? columnTopYieldLine({ bcf: bce, g: p.g, c: L.pb, hs: L.hs, de }) : null
  const Yc = top ? Math.min(cy.Y, top.Y) : cy.Y
  const topSteps = top ? [step('d_{e}', ['đỉnh cột đến hàng bu lông kéo thứ nhất', 'column end to the first tension row'], '[e] + [tf] + [p]', { e: endT, tf: beam.tf, p: p.pfi }, de, 'mm', `${DG} Fig. A-1(c), A-2(d)`), ...top.steps,
    step('Y_{c}', ['min(Y_{c}; Y_{c,top}): cơ cấu cho giá trị nhỏ hơn quyết định', 'min(Y_{c}; Y_{c,top}): the pattern with the lesser value governs'], 'min([a] ; [b])', { a: cy.Y, b: top.Y }, Yc, 'mm', `${DG} Appendix A`)] : []
  const Mcf = c.Fy * c.tf ** 2 * Yc
  ctx.check('colFlange', 'column', limit(flangeLabel, Mcf, 0.9, 'kN·m', `${DG} Eq. 3-43`, [step('M_{cf}', 'F_{yc}t_{cf}^{2}Y_{c}', '[Fy] · [t]^{2} · [Y]', { Fy: c.Fy, t: c.tf, Y: Yc }, Mcf, 'kN·m', `${DG} Eq. 3-43`)]), 1.1 * Meq, [eq, ...hSteps,
    step('b_{cf,eff}', 'min[b_{cf}; b_{bf} + max(t_{p}; 25)]', 'min([b] ; [bf] + max([t] ; 25))', { b: c.bf, bf: beam.bf, t: p.t }, bce, 'mm', `${DG} Eq. 4-3`), ...cy.steps, ...topSteps,
    step(`1.10M_{${r},eq}`, ['cánh cột làm việc như bản dày: không gây lực bẩy', 'the column flange acts as a thick plate: no prying'], '1.1 · [M]', { M: Meq }, 1.1 * Meq, 'kN·m', `${DG} Eq. 3-19`)])
  if (c.end > 0) {
    ctx.note('Cột kết thúc gần dầm (không có bản nắp): thông số đường chảy dẻo của cánh cột lấy giá trị nhỏ hơn giữa cột liên tục [DG39 Fig. A-1(a), A-2(a)] và đỉnh cột không sườn [Fig. A-1(c), A-2(d)]. Trường hợp có bản nắp cột hoặc sườn ngang không được tính ở đây.', 'The column ends near the beam (no cap plate): the yield-line parameter of the column flange is the lesser of the continuous column [DG39 Fig. A-1(a), A-2(a)] and the unstiffened top of column [Fig. A-1(c), A-2(d)]. Cap plates and continuity plates are not calculated here.')
    ctx.rule('edge-ce', ['Cánh cột, hàng bu lông ngoài cùng đến đỉnh cột', 'Column flange, outermost bolt row to the column end'], entered.column.end + beam.tf + entered.plate.pfi, B.minEdge(b.d), 'min', 'Table J3.4M')
    ctx.rule('colEnd', ['Đỉnh cột không thấp hơn mép trên của bản đầu dầm', 'Column end not below the top edge of the end plate'], c.end, p.ext, 'min', '')
  }
  const wf = i.flangeW.type === 'FILLET' ? i.flangeW.w : 0; const wo = outer ? wf : 0
  const lb = beam.tf + wf + p.t + wo + Math.min(p.t, Math.max(0, p.ext - wo))
  const lbStep = step('l_{b}', ['t_{bf} + w + t_{p} + w_{o} + min(t_{p}; e − w_{o}): phía ngoài cánh giới hạn bởi phần nhô e của bản; w_{o} = chân hàn ngoài cánh (0 nếu không có)', 't_{bf} + w + t_{p} + w_{o} + min(t_{p}; e − w_{o}): the spread outside the flange is limited by the plate projection e; w_{o} = fillet leg outside the flange (0 if none)'], '[tf] + [w] + [tp] + [wo] + min([tp] ; max(0 ; [e] − [wo]))', { tf: beam.tf, w: wf, tp: p.t, wo, e: p.ext }, lb, 'mm', `${DG} Eq. 3-47`)
  const Fc = M / arm + Nc / 2
  const fc = step(`P_{${r}f}`, `M_{${r}}/(d − t_{bf}) + C_{${r}}/2`, '[M] / ([d] − [tf]) + [C] / 2', { M, d: beam.d, tf: beam.tf, C: Nc }, Fc, 'kN', `${DG} 3.5`)
  const at = (state, vi, en) => ({ ...state, label: [`Cột: ${state.label[0].toLowerCase()} ${vi}`, `Column: ${state.label[1].toLowerCase()} ${en}`] })
  ctx.check('colYieldT', 'column', at(P.webYielding(c, { lb, end: endT }), 'tại cánh kéo', 'at the tension flange'), Tcalc, [tc, lbStep])
  ctx.check('colYieldC', 'column', at(P.webYielding(c, { lb, end: endC }), 'tại cánh nén', 'at the compression flange'), Fc, [fc, lbStep])
  ctx.check('colCripple', 'column', at(P.webCrippling(c, { lb, end: endC }), 'tại cánh nén', 'at the compression flange'), Fc, [fc, lbStep])
  if (c.both) ctx.check('colBuckle', 'column', named(CO, P.webBuckling(c, { end: endC })), Fc, [fc])
  const M2 = c.both ? Math.abs(load.M2) : 0
  const Vz = Math.max(0, (M + M2) / arm + Nt / 2 - Math.abs(load.Vc))
  if (c.A > 0) ctx.check('panelZone', 'column', P.panelZone(ctx, c, { P: Math.abs(load.Pc), Ag: c.A, td: c.td }), Vz, [step(`R_{${r}}`, '(M + M_{2})/(d − t_{bf}) + T/2 − V_{c}', 'max(0 ; ([M] + [N]) / [a] + [T] / 2 − [V])', { M, N: M2, a: arm, T: Nt, V: Math.abs(load.Vc) }, Vz, 'kN', `${DG} Eq. 3-34`)])
  else ctx.review('panelZone', 'column', ['Vùng bụng cột chịu cắt (panel zone)', 'Column panel zone shear'], ['Cần nhập diện tích cột A_{g}.', 'Enter the column area A_{g}.'])

  // ---- detailing and limits of the method ----
  ctx.rule('gaugeFlange', ['Khoảng cách ngang g không lớn hơn bề rộng cánh dầm', 'Gage g within the beam flange width'], p.g, beam.bf, 'max', `${DG} Eq. 4-1`)
  ctx.rule('plateWidth', ['Bản đầu dầm không hẹp hơn cánh dầm', 'End plate at least as wide as the beam flange'], p.b, beam.bf, 'min', '')
  ctx.rule('plateFy', ['Giới hạn chảy của bản đầu dầm (50 ksi)', 'Yield stress of the end plate (50 ksi)'], p.Fy, 345, 'max', `${DG} 3.7.2`, 'MPa')
  const share = M > 0 ? (Meq - M) / M : Nt > 0 ? 999 : 0
  ctx.rule('axial', ['Mô men quy đổi của lực kéo dọc so với M: (T/2)(d − t_{bf})/M', 'Moment equivalent of the axial tension over M: (T/2)(d − t_{bf})/M'], share, 0.5, 'max', `${DG} 3.7.2`, '')
  B.boltRules(ctx, b, { pitch: L.four ? L.pb : null, gauge: p.g, t: p.t, edges: { ps: [['Bản đầu dầm, mép bên', 'End plate, side edge'], (p.b - p.g) / 2] } })
  if (L.rowsC > 1) ctx.rule('pitchC', ['Bước bu lông phía nén', 'Pitch of the compression side bolts'], L.pc, 8 / 3 * b.d, 'min', 'J3.3')
  ctx.rule('edge-cs', ['Cánh cột, mép bên', 'Column flange, side edge'], (c.bf - p.g) / 2, B.minEdge(b.d), 'min', 'Table J3.4M')
  const range = (name, v, [lo, hi]) => (v < 0.9 * lo - 1e-9 || v > 1.1 * hi + 1e-9 ? [`${name} = ${show(v)} (${show(0.9 * lo)}–${show(1.1 * hi)})`] : [])
  const outside = [...range('p_{fi}', p.pfi, TESTED.pf), ...(L.four ? range('p_{b}', L.pb, TESTED.pb) : []), ...range('g', p.g, TESTED.g), ...range('d', beam.d, L.four ? TESTED.d : TESTED.d2), ...range('b_{p}', p.b, TESTED.bp), ...range('t_{bf}', beam.tf, TESTED.tf)]
  if (outside.length) ctx.review('range', 'plate', ['Phạm vi thí nghiệm của các công thức (DG39 Table 5-1)', 'Tested range of the design equations (DG39 Table 5-1)'], [`Ngoài phạm vi đã thí nghiệm ±10 % (mm): ${outside.join('; ')}. Cơ cấu đường chảy dẻo có thể khác: kỹ sư cần đánh giá riêng.`, `Outside the tested range ±10 % (mm): ${outside.join('; ')}. The yield-line mechanism may differ: the engineer has to assess this.`])

  ctx.note('Hệ số γ_{r} = 0,80 (DG39 Eq. 5-1) giảm khả năng của bản đầu dầm để liên kết flush đủ cứng (FR). Quy ước dấu: M > 0 gây kéo ở cánh có nhóm bu lông kéo (cánh trên trong hình); với M < 0 nhóm bu lông phía cánh nén được kiểm tra như nhóm bu lông kéo.', 'The factor γ_{r} = 0.80 (DG39 Eq. 5-1) reduces the end-plate strength so that the flush connection is stiff enough to be fully restrained. Sign convention: M > 0 puts the flange with the tension bolt group in tension (the top flange in the figure); for M < 0 the bolts at the compression flange are checked as the tension group.')
  ctx.note('Lực cắt do các bu lông phía cánh nén chịu (DG39 3.5); không yêu cầu liên kết chống trượt. Lực nén dọc không được dùng để giảm nội lực ở cánh kéo.', 'The shear is taken by the bolts at the compression flange (DG39 3.5); a slip-critical joint is not required. Axial compression is not used to relieve the tension flange.')
  ctx.note('Cánh cột phải đủ dày để chịu 1,10 lần mô men yêu cầu (DG39 Eq. 3-19); lực bẩy do cánh cột mỏng không được tính. Nếu kiểm tra cột không đạt, cần sườn ngang (J10.8) hoặc bản ốp: chúng và đường hàn của chúng không được thiết kế ở đây.', 'The column flange has to resist 1.10 times the required moment (DG39 Eq. 3-19); prying from a thin column flange is not calculated. If a column check fails, continuity plates (J10.8) or doublers are needed: they and their welds are not designed here.')
  ctx.note('Bụng cột chảy dẻo cục bộ tính theo J10.2 (5k + l_{b}), thấp hơn công thức 6k + l_{b} của DG39 Eq. 3-46.', 'Column web local yielding follows J10.2 (5k + l_{b}), which is lower than 6k + l_{b} of DG39 Eq. 3-46.')
  return reversed ? { reversedMode: thick ? 'THICK' : 'THIN' } : { mode: thick ? 'THICK' : 'THIN' }
}

function figure(i, r, vi) {
  const f = F.canvas(760, 380); const { beam: b, column: c, plate: p } = i; const L = layout(i); const ext = finite(p.ext)
  const stub = Math.max(0.75 * b.d, 280); const over = Math.max(70, 0.18 * b.d)
  // The column stops at its entered end above the flange with the tension group; a far or absent end is drawn running on.
  const end = endDrawn(i); const up = end > 0 ? Math.max(end, ext) : ext + over; const colTop = end > 0 ? -end : -up; const colH = b.d + ext + over - colTop
  const k = Math.min(fit(c.d + p.t + stub, up + b.d + ext + over, 330, 310), fit(p.b + 60, up + b.d + ext + over, 190, 310))
  const oy = 34 + up * k
  const v = f.view(34, oy, k); const X = c.d
  // Elevation: column, end plate, beam.
  v.rect(0, colTop, c.d, colH, F.LIGHT); v.rect(0, colTop, c.tf, colH); v.rect(c.d - c.tf, colTop, c.tf, colH)
  if (end > 0) v.dimV(-8 / k, colTop, 0, show(end), -1)
  v.rect(X, -ext, p.t, L.dp, F.PLATE)
  v.rect(X + p.t, 0, stub, b.d, F.LIGHT); v.rect(X + p.t, 0, stub, b.tf); v.rect(X + p.t, b.d - b.tf, stub, b.tf)
  if (L.stiff) v.rect(X + p.t, L.tension[0] + L.pb / 2 - L.ts / 2, Math.min(finite(i.ws.L), stub), L.ts, F.PLATE)
  for (const y of [...L.tension, ...L.compression]) v.line(X - c.tf - 9 / k, y, X + p.t + 9 / k, y, F.BOLT, 3)
  for (const y of [0, b.tf, b.d - b.tf, b.d]) v.line(X + p.t, y, X + p.t + 7 / k, y, F.WELD, 2.5)
  v.text(c.d / 2, end > 0 ? b.d / 2 + 4 / k : colTop + 16 / k, vi ? 'Cột' : 'Column'); v.text(X + p.t + stub / 2, b.d / 2 + 4 / k, vi ? 'Dầm' : 'Beam')
  v.dimV(X + p.t + stub + 10 / k, 0, b.d, `d = ${show(b.d)}`)
  v.dimH(L.dp - ext + over + 8 / k, X, X + p.t, `t_{p} = ${show(p.t)}`)
  // Face of the end plate, seen from the beam.
  const u = f.view(600, oy, k)
  u.rect(-p.b / 2, -ext, p.b, L.dp, F.PLATE)
  u.rect(-b.bf / 2, 0, b.bf, b.tf); u.rect(-b.bf / 2, b.d - b.tf, b.bf, b.tf); u.rect(-b.tw / 2, b.tf, b.tw, L.hw)
  if (L.stiff) for (const m of [-1, 1]) u.rect(m > 0 ? b.tw / 2 : -b.tw / 2 - L.hws, L.tension[0] + L.pb / 2 - L.ts / 2, L.hws, L.ts, F.LIGHT)
  for (const y of [...L.tension, ...L.compression]) for (const m of [-1, 1]) u.bolt(m * p.g / 2, y, i.bolt.d)
  u.dimH(-ext - 12 / k, -p.g / 2, p.g / 2, `g = ${show(p.g)}`, -1)
  u.dimH(L.dp - ext + 10 / k, -p.b / 2, p.b / 2, `b_{p} = ${show(p.b)}`)
  u.dimV(p.b / 2 + 10 / k, b.tf, L.tension[0], `p_{fi} = ${show(p.pfi)}`)
  if (L.four) u.dimV(p.b / 2 + 10 / k, L.tension[0], L.tension[1], `p_{b} = ${show(L.pb)}`)
  u.dimV(-p.b / 2 - 10 / k, -ext, L.dp - ext, show(L.dp), -1)
  f.text(600, 20, vi ? 'Mặt bản đầu dầm' : 'End-plate face', { fill: F.MUTED })
  f.text(200, 372, `${vi ? 'Bản' : 'Plate'} ${show(p.b)} × ${show(L.dp)} × ${show(p.t)}; ${2 * L.hs.length} + ${2 * L.rowsC} M${i.bolt.d} ${i.bolt.grade}${c.end > 0 && !end ? `; ${vi ? 'đỉnh cột cách cánh dầm' : 'column end above the beam flange'} ${show(c.end)}` : ''}`, { fill: F.MUTED })
  return f
}

export const flushEndPlate = {
  id: 'flush_end_plate', title: ['Liên kết mô men bản đầu dầm không mở rộng (flush)', 'Flush end-plate moment connection'],
  scope: ['Dầm I nối vào cánh cột bằng bản đầu dầm không vượt ra ngoài cánh dầm: 2 bu lông kéo, 4 bu lông kéo (hai hàng), hoặc 4 bu lông có sườn bụng giữa hai hàng, chịu M, V, N; tải trọng trọng lực, gió và hệ kháng chấn có độ dẻo thấp. Gồm bản đầu dầm, bu lông có hoặc không có lực bẩy, đường hàn dầm, cánh và bụng cột không sườn (cột liên tục hoặc đỉnh cột không bản nắp). Không gồm: cấu hình 6 bu lông và sườn dưới hàng bu lông, bản nắp cột, sườn ngang và bản ốp bụng cột, bản đầu dầm nghiêng, kháng chấn theo AISC 341/358, mỏi, kiểm tra cấu kiện dầm và cột.', 'I beam to a column flange with an end plate that stays within the beam flanges: two tension bolts, four tension bolts (two rows), or four bolts with web stiffeners between the rows, under M, V and N; gravity, wind and low-ductility seismic systems. Covers the end plate, the bolts with or without prying, the beam welds, and the flange and web of a column without stiffeners (continuous, or top of column without a cap plate). Not covered: six-bolt configurations and stiffeners below the rows, column cap plates, continuity and doubler plates, sloped end plates, seismic design to AISC 341/358, fatigue, member checks of the beam and the column.'],
  basis: ['AISC Design Guide 39 (2023) Chương 5, Tables 5-2 đến 5-4 và Phụ lục A; AISC 360-10 J2, J3, J4, J10.', 'AISC Design Guide 39 (2023) Chapter 5, Tables 5-2 to 5-4 and Appendix A; AISC 360-10 J2, J3, J4 and J10.'],
  sections, loads: [['M', ['Mô men M (+: kéo ở cánh có nhóm bu lông kéo)', 'Moment M (+: tension at the flange with the tension bolt group)'], 'kN·m'], F.LOAD.V, F.LOAD.N, ...columnLoads], cases: [{ M: 140, V: 120 }], geometryErrors, run, figure,
}

// ---- 3D model ----
const clean = v => (v === null || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)
/** 3D figure: column, end plate, beam, bolts, welds and stiffeners from the entered dimensions (mm). */
export function model3d(input, vi) {
  const i = clean(input); const s = scene(); const { beam: b, column: c, plate: p } = i; const L = layout(i)
  const margin = Math.max(220, 0.5 * b.d); const zTop = b.d + margin; const lo = zTop - b.d - p.ext
  // The column stops at its entered end above the flange with the tension group; a far or absent end is drawn running on.
  const end = endDrawn(i)
  column3d(s, c, 0, zTop + (end > 0 ? end : margin))
  s.box(0, -p.b / 2, lo, p.t, p.b, L.dp, F.PLATE)
  beam3d(s, b, p.t, lengthOf(b.d), zTop)
  for (const y of [...L.tension, ...L.compression]) for (const m of [-1, 1]) bolt3d(s, 'x', m * p.g / 2, zTop - y, -c.tf, p.t, i.bolt.d)
  for (const z of [zTop, zTop - b.tf, zTop - b.d + b.tf, zTop - b.d]) weld3d(s, [p.t, -b.bf / 2, z], [p.t, b.bf / 2, z])
  for (const y of [-b.tw / 2, b.tw / 2]) weld3d(s, [p.t, y, zTop - b.d + b.tf], [p.t, y, zTop - b.tf])
  if (L.stiff && L.ts > 0 && i.ws.L > 0 && L.hws > 0) {
    const z = zTop - (L.tension[0] + L.pb / 2); const land = Math.min(25, 0.3 * L.hws, 0.3 * i.ws.L)
    for (const m of [-1, 1]) {
      const y0 = m * b.tw / 2
      prism(s, 'z', [[p.t, y0], [p.t + i.ws.L, y0], [p.t + i.ws.L, y0 + m * land], [p.t + land, y0 + m * L.hws], [p.t, y0 + m * L.hws]], z - L.ts / 2, z + L.ts / 2, F.PLATE)
      weld3d(s, [p.t, y0, z], [p.t + i.ws.L, y0, z]); weld3d(s, [p.t, y0, z], [p.t, y0 + m * L.hws, z])
    }
  }
  s.dim([p.t, -p.b / 2, lo], [p.t, -p.b / 2, lo + L.dp], [0, -90, 0], `${show(L.dp)}`)
  s.dim([p.t, -p.g / 2, lo + L.dp], [p.t, p.g / 2, lo + L.dp], [0, 0, 70], `g = ${show(p.g)}`)
  s.dim([p.t, p.b / 2, zTop - b.tf], [p.t, p.b / 2, zTop - L.tension[0]], [0, 80, 0], `p_{fi} = ${show(p.pfi)}`)
  if (L.four) s.dim([p.t, p.b / 2, zTop - L.tension[0]], [p.t, p.b / 2, zTop - L.tension[1]], [0, 80, 0], `p_{b} = ${show(L.pb)}`)
  if (end > 0) s.dim([0, -c.bf / 2, zTop], [0, -c.bf / 2, zTop + end], [0, -70, 0], `${show(end)}`)
  beamDim(s, b, p.t, zTop)
  s.legend.push(`${vi ? 'Dầm' : 'Beam'} ${section(b)}`, `${vi ? 'Cột' : 'Column'} ${section(c)}`, `${vi ? 'Bản đầu dầm' : 'End plate'} ${show(p.b)} × ${show(L.dp)} × ${show(p.t)}`,
    `${vi ? 'Bu lông kéo' : 'Tension bolts'}: ${2 * L.hs.length} M${i.bolt.d} ${i.bolt.grade}; ${vi ? 'phía nén' : 'compression side'}: ${2 * L.rowsC}`,
    `${vi ? 'Hàn cánh' : 'Flange weld'}: ${i.flangeW.type === 'CJP' ? 'CJP' : `${vi ? 'góc' : 'fillets'} ${show(i.flangeW.w)}`}; ${vi ? 'hàn bụng' : 'web fillets'} ${show(i.webW.w)}`,
    ...(c.end > 0 ? [`${vi ? 'Đỉnh cột cách cánh dầm' : 'Column end above the beam flange'}: ${show(c.end)}`] : []),
    ...(L.stiff ? [`${vi ? 'Sườn bụng' : 'Web stiffeners'} 2 × ${show(L.hws)} × ${show(i.ws.L)} × ${show(L.ts)}`] : []))
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}
