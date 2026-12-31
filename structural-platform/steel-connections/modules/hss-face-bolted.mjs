/**
 * Plate bolted to the face of a rectangular HSS column: a beam end plate or a bracket plate with two vertical bolt
 * lines, under shear V along the column and a force N normal to the face (+ tension, − compression).
 * Bolts either pass through both walls (through bolts, with or without internal sleeves) or are one-sided
 * (blind) bolts whose resistances are product data.
 *
 * What comes from AISC 360-10 as read in the Specification:
 *  - bolts: J3.6 (Eq. J3-1), J3.7 (Eq. J3-3a, J3-3b), J3.10(a) (Eq. J3-6a) for the plate and for the wall under a
 *    one-sided bolt, J3.10(c) with Eq. J7-1 for a bolt that passes completely through the HSS;
 *  - J3.11: special fasteners are verified by tests (one-sided bolts); J3.12 with its Commentary: the wall under
 *    tension fasteners is found by rational analysis, a yield line mechanism and pull-out through the wall;
 *  - plate: J4.2, J4.3; HSS walls: Table K2.2 (Eq. K2-7 to K2-10) with Q_f of Eq. K1-16 and U of Eq. K1-6;
 *    Table K1.2 (Eq. K1-12 with Q_f of Eq. K1-17) for the stem alone.
 * What comes from AISC Design Guide 24 (2010, written for AISC 360-05), Sections 3.1 and 3.2, for the rational analysis
 * that J3.12 asks for:
 *  - face flexure under bolt tension (Examples 3.2 and 3.3): Eq. K2-7 with the bolt group as the branch of a
 *    T-connection. The module takes the width g and the net length between the first and last rows; the Design Guide
 *    does not deduct the holes, so the module is on the safe side;
 *  - pull-out through the wall: 0.6F_u·π·d_w·t, φ = 0.67, Ω = 2.25;
 *  - through bolts: bearing as pins, J3.10(c) with Eq. J7-1 (Example 3.1).
 * What is an assumption of this module:
 *  - compression enters the plate through the stem only and spreads 2.5:1 through the plate (the slope of Eq. K1-14a
 *    for cap plates); the footprint so found is the branch of Eq. K2-7 to K2-10, and the plate is checked in flexure;
 *  - a through bolt in single shear is a pin on two supports (the two walls).
 * Prying of the plate uses the engine (AISC Manual Part 9, not available as an original; the same steps are printed in
 * Design Guide 24, Example 3.3(b)).
 */
import { E, given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { pretensionNote } from './shear.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { bolt as bolt3d, prism } from './models3d.mjs'
const { num, zero, pick, tick, show, fit } = F

const isBlind = f => f.kind === 'BLIND'
const isThrough = f => !isBlind(f)
const COLUMN = ['Cột HSS', 'HSS column']; const PLATE = ['Bản thép', 'Plate']
const named = (name, state) => ({ ...state, label: [`${name[0]}: ${state.label[0][0].toLowerCase()}${state.label[0].slice(1)}`, `${name[1]}: ${state.label[1][0].toLowerCase()}${state.label[1].slice(1)}`] })
const finite = v => (Number.isFinite(v) ? v : 0)

/** Bolt pattern and the dimensions that follow from it. */
export function layoutOf(i) {
  const blind = isBlind(i); const d = Number(i.bolt.d); const rows = i.rows; const pitch = rows > 1 ? i.pitch : 0
  const dh = blind ? i.blind.dh : B.hole(d, 'STD').across; const dw = blind ? i.blind.dw : i.bolt.dw > 0 ? i.bolt.dw : WASHER[i.bolt.d]
  const lev = (i.plate.h - (rows - 1) * pitch) / 2; const leh = (i.plate.b - i.gauge) / 2
  const points = []
  for (const m of [-1, 1]) for (let k = 0; k < (Number.isFinite(rows) ? rows : 0); k++) points.push([m * i.gauge / 2, (k - (rows - 1) / 2) * pitch])
  return { blind, d, rows, pitch, dh, dw, lev, leh, n: 2 * rows, points }
}

/** Column stress function of Table K2.2: U of Eq. K1-6 with both stresses taken as compression, Q_f of Eq. K1-16. */
function stress(ctx, c, load, beta) {
  const Ag = c.B * c.H - (c.B - 2 * c.t) * (c.H - 2 * c.t); const I = (c.B * c.H ** 3 - (c.B - 2 * c.t) * (c.H - 2 * c.t) ** 3) / 12; const S = I / (c.H / 2)
  const Fc = ctx.lrfd ? c.Fy : 0.6 * c.Fy; const Pc = Math.max(0, -load.P0); const M = Math.abs(load.M0); const U = Pc / (Fc * Ag) + M / (Fc * S)
  const steps = [given('A_{g}', Ag, 'mm²', 'K2.1'), given('S', S, 'mm³', 'K2.1'), given('F_{c}', Fc, 'MPa', 'K2.1', ctx.lrfd ? 'F_{y}' : '0.60F_{y}'),
    step('U', 'P_{ro}/(F_{c}A_{g}) + M_{ro}/(F_{c}S)', '[P] / ([F] · [A]) + [M] / ([F] · [S])', { P: Pc, M, F: Fc, A: Ag, S }, U, '', 'Eq. K1-6')]
  let Q = 1
  if (U > 0) { Q = Math.max(0, Math.min(1, 1.3 - 0.4 * U / beta)); steps.push(step('Q_{f}', '1.3 − 0.4U/β ≤ 1.0', 'max(0 ; min(1 ; 1.3 − 0.4 · [U] / [b]))', { U, b: beta }, Q, '', 'Eq. K1-16')) }
  else steps.push(given('Q_{f}', 1, '', 'Table K2.2', ['cột không chịu nén', 'column not in compression']))
  return { Q, U, steps }
}
/** Q_f of Eq. K1-17 (longitudinal plate) for a known U. */
const plateStress = U => step('Q_{f}', '√(1 − U^{2})', '√(max(0 ; 1 − [U]^{2}))', { U }, Math.sqrt(Math.max(0, 1 - U * U)), '', 'Eq. K1-17')
/** Adds a check whose φ and Ω are not in the table of the engine (Design Guide 24: 0.67 and 2.25). */
function checkFactored(ctx, id, group, { label, Rn, phi, omega, unit, clause, steps }, demand, lead = []) {
  const capacity = ctx.lrfd ? phi * Rn : Rn / omega; const ratio = demand <= 0 ? 0 : demand / capacity
  const last = ctx.lrfd ? step('φR_{n}', '', '[f] · [R]', { f: phi, R: Rn }, capacity, unit, clause) : step('R_{n}/Ω', '', '[R] / [f]', { f: omega, R: Rn }, capacity, unit, clause)
  ctx.checks.push({ id, group, label, demand: Math.max(0, demand), capacity, unit, ratio, status: ratio <= 1 + 1e-9 ? 'PASS' : 'FAIL', clause, steps: [...lead, ...steps, last] })
}
/** Yield line strength of the HSS face under a rigid rectangle of width βB and length ηB: the form of Eq. K2-7. */
function faceYield(c, { beta, eta, Q }, label, clause) {
  const Rn = c.Fy * c.t ** 2 * (2 * eta / (1 - beta) + 4 / Math.sqrt(1 - beta)) * Q
  return limit(label, Rn, 1, 'kN', clause, [step('R_{n}', 'F_{y}t^{2}[2η/(1 − β) + 4/√(1 − β)]Q_{f}', '[Fy] · [t]^{2} · (2 · [e] / (1 − [b]) + 4 / √(1 − [b])) · [Q]', { Fy: c.Fy, t: c.t, e: eta, b: beta, Q }, Rn, 'kN', 'Eq. K2-7')])
}
/** Resistance of a product given as a design value: R_n = φR_n/0.75, so that LRFD returns the value and ASD the value over 1.5. */
function product(label, R, sym) {
  return limit(label, R / 0.75, 0.75, 'kN', 'J3.11', [given(`φ${sym}`, R, 'kN', 'J3.11', ['giá trị thiết kế do nhà sản xuất công bố', 'design value published by the manufacturer']), step(sym, `φ${sym}/0.75`, '[R] / 0.75', { R }, R / 0.75, 'kN', 'J3.11')])
}

function run(ctx, i, load) {
  const { col: c, plate } = i; const g = layoutOf(i); const { blind, d, rows, pitch, dh, dw, lev, leh, n } = g
  const through = !blind; const tp = plate.t; const V = Math.abs(load.V); const N = load.N; const T = Math.max(0, N) / n; const C = Math.max(0, -N)
  const b = B.bolt({ ...i.bolt, hole: 'STD', dh: blind ? dh : undefined }, i.edition)
  const Rv = blind ? i.blind.Rv * 1000 : 0; const Rt = blind ? i.blind.Rt * 1000 : 0
  if (blind) b.Fnv = Rv / 0.75 / b.Ab
  const r = V / n; const lead = [step('r_{v}', 'V/n', '[V] / [n]', { V, n }, r, 'kN')]
  if (through) pretensionNote(ctx, i.bolt)

  // ---- shear ----
  if (V > 0) {
    const plies = [{ t: tp, Fu: plate.Fu, edge: lev }, ...(blind ? [{ t: c.t, Fu: c.Fu, edge: Infinity }] : [])]
    const first = blind ? [given('φr_{v}', Rv, 'kN', 'J3.11', ['giá trị thiết kế do nhà sản xuất công bố', 'design value published by the manufacturer']), step('F_{nv}', 'φr_{v}/(0.75A_{b})', '[R] / (0.75 · [A])', { R: Rv, A: b.Ab }, b.Fnv, 'MPa', 'J3.11')] : []
    const line = B.boltLine(ctx, b, { rows, columns: 2, pitch, plies })
    ctx.check('bolts', 'bolts', blind ? { ...line, label: ['Nhóm bu lông một phía: cắt, ép mặt và xé rách của bản và thành cột', 'One-sided bolt group: shear, bearing and tearout of the plate and the wall'], clause: 'J3.11, J3.10' } : { ...line, label: ['Nhóm bu lông xuyên: cắt, ép mặt và xé rách của bản', 'Through bolt group: shear, bearing and tearout of the plate'] }, V, first)
    if (through) {
      // J3.10(c): the bolt is a pin. It rests on the two walls and is loaded by the plate outside the near wall.
      const e = (tp + c.t) / 2; const s = c.H - c.t; const k = 1 + e / s; const rw = r * k
      ctx.check('wallPin', 'column', named(COLUMN, P.pinBearing({ Fy: c.Fy, A: d * c.t }, ['Ép mặt của bu lông xuyên lên thành gần', 'Bearing of the through bolt on the near wall'])), rw, [...lead,
        step('e', '(t_{p} + t)/2', '([a] + [b]) / 2', { a: tp, b: c.t }, e, 'mm'), step('s', 'H − t', '[H] − [t]', { H: c.H, t: c.t }, s, 'mm'),
        step('r_{w}', 'r_{v}(1 + e/s)', '[r] · (1 + [e] / [s])', { r, e, s }, rw, 'kN', ['cân bằng của chốt trên hai gối', 'statics of a pin on two supports']), step('A_{pb}', 'd_{b}t', '[d] · [t]', { d, t: c.t }, d * c.t, 'mm²', 'J3.10(c)')])
      ctx.check('platePin', 'plate', named(PLATE, P.pinBearing({ Fy: plate.Fy, A: d * tp }, ['Ép mặt của bu lông xuyên (chốt)', 'Bearing of the through bolt as a pin'])), r, [...lead, step('A_{pb}', 'd_{b}t_{p}', '[d] · [t]', { d, t: tp }, d * tp, 'mm²', 'J3.10(c)')])
    }
    // Each half of the plate carries V/2 from the stem to its bolt line.
    const hole = B.deducted(b); const half = [step('V/2', '', '[V] / 2', { V }, V / 2, 'kN')]
    const Agv = plate.h * tp; const Anv = (plate.h - rows * hole) * tp
    ctx.check('plateShear', 'plate', named(PLATE, P.shearYield({ Agv, Fy: plate.Fy })), V / 2, [...half, step('A_{gv}', 'h_{p}t_{p}', '[h] · [t]', { h: plate.h, t: tp }, Agv, 'mm²')])
    ctx.check('plateRupture', 'plate', named(PLATE, P.shearRupture({ Anv, Fu: plate.Fu })), V / 2, [...half, step('A_{nv}', '(h_{p} − n_{r}d_{h}′)t_{p}', '([h] − [n] · [d]) · [t]', { h: plate.h, n: rows, d: hole, t: tp }, Anv, 'mm²', 'B4.3b')])
    const lv = plate.h - lev
    ctx.check('plateBlock', 'plate', named(PLATE, P.blockShear({ Agv: lv * tp, Anv: (lv - (rows - 0.5) * hole) * tp, Ant: (leh - hole / 2) * tp, Ubs: 1, Fy: plate.Fy, Fu: plate.Fu })), V / 2, half)
  }

  // ---- tension ----
  let q = 0; let force = []
  if (T > 0) {
    const tl = step('T', 'N/n', '[N] / [n]', { N, n }, T, 'kN')
    let Bav
    if (through) {
      const state = V > 0 ? B.boltTensionWithShear(ctx, b, r) : B.boltTension(b)
      ctx.check('boltTension', 'bolts', state, T, V > 0 ? [tl, ...lead] : [tl]); Bav = ctx.available(state.Rn, state.phi)
    } else {
      const tension = product(['Bu lông một phía chịu kéo, một bu lông', 'One-sided bolt in tension, one bolt'], Rt, 'r_{t}')
      ctx.check('boltTension', 'bolts', tension, T, [tl]); const Tc = ctx.available(tension.Rn, 0.75); Bav = Tc
      if (V > 0) {
        const Vc = ctx.available(Rv / 0.75, 0.75); const u = T / Tc + r / Vc; Bav = Tc * Math.max(0, 1 - r / Vc)
        ctx.interaction('boltCombined', 'bolts', ['Bu lông một phía chịu kéo và cắt đồng thời', 'One-sided bolt under tension and shear'], u, [tl, ...lead, given('T_{c}', Tc, 'kN', 'J3.11', ctx.lrfd ? 'φr_{t}' : 'φr_{t}/1.5'), given('V_{c}', Vc, 'kN', 'J3.11', ctx.lrfd ? 'φr_{v}' : 'φr_{v}/1.5'),
          step(['Tỉ số', 'Ratio'], 'T/T_{c} + r_{v}/V_{c}', '[T] / [Tc] + [r] / [Vc]', { T, Tc, r, Vc }, u, '', ['tương tác tuyến tính, giả thiết của module', 'linear interaction, assumption of the module'])], 'J3.11')
      }
    }
    // Plate between the stem and the bolt lines: prying, AISC Manual Part 9.
    const pb = (i.gauge - i.stem.t) / 2; const pt = Math.min(rows > 1 ? pitch : plate.h, rows > 1 ? lev + pitch / 2 : plate.h, 2 * pb)
    if (Bav > 0) {
      const pr = P.checkPrying(ctx, 'prying', 'plate', { T, B: Bav, b: pb, a: leh, p: pt, t: tp, Fu: plate.Fu, d, dh }, [tl,
        step('b', '(g − t_{s})/2', '([g] − [s]) / 2', { g: i.gauge, s: i.stem.t }, pb, 'mm'), given('a', leh, 'mm', '', '(b_{p} − g)/2'),
        step('p', rows > 1 ? 'min(s; l_{ev} + s/2; 2b)' : 'min(h_{p}; 2b)', rows > 1 ? 'min([s] ; [l] + [s] / 2 ; 2 · [b])' : 'min([h] ; 2 · [b])', { s: pitch, l: lev, b: pb, h: plate.h }, pt, 'mm', 'AISC Manual Part 9'),
        given('B', Bav, 'kN', 'J3.6, J3.7', ['khả năng chịu kéo của một bu lông', 'available tension of one bolt'])], ['Bản thép và bu lông: lực bẩy (prying)', 'Plate and bolts: prying action'])
      // Prying force that goes with T, for the wall behind the bolts.
      const b1 = pb - d / 2; const a1 = Math.min(leh + d / 2, 1.25 * pb + d / 2); const rho = b1 / a1; const delta = 1 - dh / pt
      const alpha = Math.max(0, Math.min(1, ((T / Bav) * (pr.tc / tp) ** 2 - 1) / delta)); q = Bav * delta * alpha * rho * (tp / pr.tc) ** 2
      force = [tl, step('α', 'max(0; min(1; [(T/B)(t_{c}/t_{p})^{2} − 1]/δ))', 'max(0 ; min(1 ; (([T] / [B]) · ([tc] / [t])^{2} − 1) / [d]))', { T, B: Bav, tc: pr.tc, t: tp, d: delta }, alpha, '', 'AISC Manual Part 9'),
        step('q', 'Bδαρ(t_{p}/t_{c})^{2}', '[B] · [d] · [a] · [r] · ([t] / [tc])^{2}', { B: Bav, d: delta, a: alpha, r: rho, t: tp, tc: pr.tc }, q, 'kN', 'AISC Manual Part 9'),
        step('T_{q}', 'T + q', '[T] + [q]', { T, q }, T + q, 'kN')]
    } else force = [tl, step('T_{q}', 'T', '[T]', { T }, T, 'kN')]
    const Tq = T + q
    // Wall behind the bolts: the far wall under the washers of through bolts, the near wall under one-sided bolts.
    const wall = through ? ['thành xa', 'far wall'] : ['thành gần', 'near wall']
    const beta = i.gauge / c.B; const ln = (rows - 1) * (pitch - dh); const eta = Math.max(0, ln) / c.B
    if (beta <= 0.85) {
      const sf = stress(ctx, c, load, beta)
      ctx.check('faceFlexure', 'column', faceYield(c, { beta, eta, Q: sf.Q }, [`Cột HSS: ${wall[0]} chịu uốn do lực kéo của nhóm bu lông (đường chảy dẻo)`, `HSS column: flexure of the ${wall[1]} under the bolt group tension (yield lines)`], 'J3.12, AISC Design Guide 24, Table K2.2'), n * Tq, [...force,
        step('ΣT_{q}', 'n·T_{q}', '[n] · [T]', { n, T: Tq }, n * Tq, 'kN'), step('β', 'g/B', '[g] / [B]', { g: i.gauge, B: c.B }, beta, '', 'K2.1'),
        step('l_{n}', '(n_{r} − 1)(s − d_{h})', '([n] − 1) · ([s] − [d])', { n: rows, s: pitch, d: dh }, ln, 'mm', ['chiều dài thực giữa hàng đầu và hàng cuối', 'net length between the first and last rows']),
        step('η', 'l_{n}/B', 'max(0 ; [l]) / [B]', { l: ln, B: c.B }, eta, '', 'K2.1'), ...sf.steps])
    } else ctx.review('faceFlexure', 'column', [`Cột HSS: ${wall[0]} chịu uốn do lực kéo của nhóm bu lông`, `HSS column: flexure of the ${wall[1]} under the bolt group tension`], ['g/B > 0,85: mô hình đường chảy dẻo của Eq. K2-7 không áp dụng; lực truyền gần thành bên, cần kiểm tra riêng.', 'g/B > 0.85: the yield line model of Eq. K2-7 does not apply; the force passes close to the sidewalls and has to be checked separately.'])
    const Rp = 0.6 * c.Fu * c.t * Math.PI * dw
    checkFactored(ctx, 'punching', 'column', { label: [`Cột HSS: chọc thủng ${wall[0]} quanh ${through ? 'vòng đệm' : 'đầu nở của bu lông'}, một bu lông`, `HSS column: pull-out through the ${wall[1]} around the ${through ? 'washer' : 'expanded end of the bolt'}, one bolt`], Rn: Rp, phi: 0.67, omega: 2.25, unit: 'kN', clause: 'J3.12, AISC Design Guide 24', steps: [
      step('R_{n}', '0.6F_{u}t·πd_{w}', '0.6 · [Fu] · [t] · π · [dw]', { Fu: c.Fu, t: c.t, dw }, Rp, 'kN', 'AISC Design Guide 24, Section 3.2')] }, Tq, force)
    if (through) {
      const A = Math.PI / 4 * (dw ** 2 - dh ** 2)
      ctx.check('washer', 'column', named(COLUMN, P.pinBearing({ Fy: c.Fy, A }, ['Ép mặt dưới vòng đệm ở thành xa, một bu lông', 'Bearing under the washer on the far wall, one bolt'])), Tq, [...force, step('A_{pb}', 'π(d_{w}^{2} − d_{h}^{2})/4', 'π · ([dw]^{2} − [dh]^{2}) / 4', { dw, dh }, A, 'mm²', 'J7')])
    }
  }

  // ---- compression: the plate bears on the near face ----
  if (C > 0) {
    // The force enters through the stem and spreads 2.5:1 through the plate: the footprint on the face is b_e wide.
    const be = Math.min(plate.b, i.stem.t + 5 * tp); const beta = be / c.B; const gamma = c.B / (2 * c.t); const eta = plate.h / c.B; const side = be > c.B - 2 * c.t
    const geo = [step('b_{e}', 'min(b_{p}; t_{s} + 5t_{p})', 'min([b] ; [s] + 5 · [t])', { b: plate.b, s: i.stem.t, t: tp }, be, 'mm', ['truyền 2,5:1 như Eq. K1-14a', 'spread 2.5:1 as in Eq. K1-14a']), step('β', 'b_{e}/B', '[b] / [B]', { b: be, B: c.B }, beta, '', 'K2.1'), step('η', 'h_{p}/B', '[h] / [B]', { h: plate.h, B: c.B }, eta, '', 'K2.1')]
    // Stem alone as a longitudinal plate on the face: what the column carries without any help of the plate.
    const sf = stress(ctx, c, load, beta); const Qp = plateStress(sf.U); const w = 1 - i.stem.t / c.B
    const Rs = c.Fy * c.t ** 2 / w * (2 * eta + 4 * Math.sqrt(w)) * Qp.value
    if (beta <= 0.85) {
      const label = ['Cột HSS: thành gần chịu uốn do bản ép vào (đường chảy dẻo)', 'HSS column: flexure of the near wall under the bearing plate (yield lines)']
      const spread = faceYield(c, { beta, eta, Q: sf.Q }, label, 'Table K2.2')
      if (spread.Rn >= Rs) ctx.check('faceComp', 'column', spread, C, [...geo, ...sf.steps])
      else ctx.check('faceComp', 'column', limit(label, Rs, 1, 'kN', 'Table K1.2', [step(['R_{n} theo b_{e}', 'R_{n} with b_{e}'], 'F_{y}t^{2}[2η/(1 − β) + 4/√(1 − β)]Q_{f}', '[Fy] · [t]^{2} · (2 · [e] / (1 − [b]) + 4 / √(1 − [b])) · [Q]', { Fy: c.Fy, t: c.t, e: eta, b: beta, Q: sf.Q }, spread.Rn, 'kN', 'Eq. K2-7'), Qp,
        step('R_{n}', 'F_{y}t^{2}/(1 − t_{s}/B)·[2h_{p}/B + 4√(1 − t_{s}/B)]Q_{f}', '[Fy] · [t]^{2} / (1 − [s] / [B]) · (2 · [h] / [B] + 4 · √(1 − [s] / [B])) · [Q]', { Fy: c.Fy, t: c.t, s: i.stem.t, B: c.B, h: plate.h, Q: Qp.value }, Rs, 'kN', ['Eq. K1-12, sườn không có bản, trị số lớn hơn', 'Eq. K1-12, stem without the plate, the larger value'])]), C, [...geo, ...sf.steps])
    }
    if (C > ctx.available(Rs, 1) && be > i.stem.t) {
      // The plate has to spread the force: cantilever strips beside the stem under uniform bearing over b_e.
      const l = (be - i.stem.t) / 2; const Mr = C * l ** 2 / (2 * be); const Mn = plate.Fy * plate.h * tp ** 2 / 4
      ctx.check('plateSpread', 'plate', limit(['Bản thép: uốn khi truyền lực nén từ sườn ra bề rộng b_{e}', 'Plate: flexure when spreading the compression from the stem over b_{e}'], Mn, 0.9, 'kN·m', 'F11.1', [step('M_{n}', 'F_{y}h_{p}t_{p}^{2}/4', '[Fy] · [h] · [t]^{2} / 4', { Fy: plate.Fy, h: plate.h, t: tp }, Mn, 'kN·m', 'Eq. F11-1')]), Mr, [geo[0],
        step('l', '(b_{e} − t_{s})/2', '([b] − [s]) / 2', { b: be, s: i.stem.t }, l, 'mm'), step('M_{r}', '(C/b_{e})l^{2}/2', '[C] / [b] · [l]^{2} / 2', { C, b: be, l }, Mr, 'kN·m', ['ép mặt phân bố đều trên b_{e}', 'uniform bearing over b_{e}'])])
    }
    if (!side && (beta > 0.85 || c.B / c.t < 10)) {
      const bp = Math.min(beta, 5 * beta / gamma); const Rn = 0.6 * c.Fy * c.t * c.B * (2 * eta + 2 * bp)
      ctx.check('facePunch', 'column', limit(['Cột HSS: chọc thủng thành gần quanh bản', 'HSS column: punching shear of the near wall around the plate'], Rn, 0.95, 'kN', 'Table K2.2', [...geo, step('γ', 'B/2t', '[B] / (2 · [t])', { B: c.B, t: c.t }, gamma, '', 'K2.1'),
        step('β_{eop}', '5β/γ ≤ β', 'min([b] ; 5 · [b] / [g])', { b: beta, g: gamma }, bp, '', 'Eq. K2-25'), step('R_{n}', '0.6F_{y}tB(2η + 2β_{eop})', '0.6 · [Fy] · [t] · [B] · (2 · [e] + 2 · [p])', { Fy: c.Fy, t: c.t, B: c.B, e: eta, p: bp }, Rn, 'kN', 'Eq. K2-8')]), C)
    }
    if (side) {
      const k = 1.5 * c.t; const Ry = 2 * c.Fy * c.t * (5 * k + plate.h); const s1 = stress(ctx, c, load, 1); const Rc = 1.6 * c.t ** 2 * (1 + 3 * plate.h / (c.H - 3 * c.t)) * Math.sqrt(E * c.Fy) * s1.Q
      ctx.check('sidewall', 'column', limit(['Cột HSS: thành bên chảy dẻo cục bộ', 'HSS column: sidewall local yielding'], Ry, 1, 'kN', 'Table K2.2', [given('k', k, 'mm', 'Table K1.2', '1.5t'), given('l_{b}', plate.h, 'mm', 'K2.1', 'h_{p}'), step('R_{n}', '2F_{y}t(5k + l_{b})', '2 · [Fy] · [t] · (5 · [k] + [l])', { Fy: c.Fy, t: c.t, k, l: plate.h }, Ry, 'kN', 'Eq. K2-9')]), C)
      ctx.check('crippling', 'column', limit(['Cột HSS: thành bên oằn cục bộ', 'HSS column: sidewall local crippling'], Rc, 0.75, 'kN', 'Table K2.2', [given('l_{b}', plate.h, 'mm', 'K2.1', 'h_{p}'), ...s1.steps, step('R_{n}', '1.6t^{2}[1 + 3l_{b}/(H − 3t)]√(EF_{y})·Q_{f}', '1.6 · [t]^{2} · (1 + 3 · [l] / ([H] − 3 · [t])) · √([E] · [Fy]) · [Q]', { t: c.t, l: plate.h, H: c.H, E, Fy: c.Fy, Q: s1.Q }, Rc, 'kN', 'Eq. K2-10')]), C)
      if (beta < 1) ctx.note('Với B − 2t < b_{e} < B, các trạng thái của thành bên được kiểm tra như khi β = 1,0 (thiên về an toàn).', 'For B − 2t < b_{e} < B the sidewall limit states are checked as for β = 1.0 (safe side).')
    }
    ctx.note('Lực nén N: bản thép tì trực tiếp lên mặt cột; bu lông không chịu lực nén này. Lực nén vào bản qua bụng dầm hoặc sườn dày t_{s} (giả thiết hàn suốt chiều cao h_{p}) và truyền theo độ dốc 2,5:1 qua bản (độ dốc của Eq. K1-14a), nên bề rộng tì là b_{e} = min(b_{p}; t_{s} + 5t_{p}); b_{e} × h_{p} được dùng như tiết diện nhánh trong Eq. K2-7 đến K2-10 của Table K2.2 (giả thiết của module). Với bản mỏng, lấy sườn không có bản theo Eq. K1-12 nếu trị số này lớn hơn. Khi lực nén vượt khả năng của sườn không có bản (Eq. K1-12), uốn của bản để truyền lực ra b_{e} được kiểm tra. Cánh dầm hoặc sườn ngang hàn vào bản không được kể đến (thiên về an toàn).', 'Compression N: the plate bears on the column face; the bolts take no part of this compression. The compression enters the plate through the beam web or stem of thickness t_{s} (assumed welded over the full height h_{p}) and spreads 2.5:1 through the plate (the slope of Eq. K1-14a), so that the bearing width is b_{e} = min(b_{p}; t_{s} + 5t_{p}); b_{e} × h_{p} is used as the branch footprint in Eq. K2-7 to K2-10 of Table K2.2 (assumption of the module). For a thin plate the stem without the plate by Eq. K1-12 is used if it gives more. When the compression exceeds what the stem carries without the plate (Eq. K1-12), flexure of the plate that spreads it over b_{e} is checked. Beam flanges or transverse stiffeners welded to the plate are not counted (safe side).')
  }

  // ---- detailing ----
  B.boltRules(ctx, b, { pitch: rows > 1 ? pitch : null, gauge: i.gauge, t: tp, edges: { v: [['Mép trên, dưới của bản l_{ev}', 'Top and bottom edge distance l_{ev}'], lev], h: [['Mép bên của bản l_{eh}', 'Side edge distance l_{eh}'], leh] } })
  ctx.rule('flat', through ? ['Vòng đệm nằm trên phần phẳng của mặt cột: g + d_{w} ≤ B − 4t', 'Washers on the flat of the face: g + d_{w} ≤ B − 4t'] : ['Đầu nở nằm trên phần phẳng của mặt cột: g + d_{w} ≤ B − 4t', 'Expanded ends on the flat of the face: g + d_{w} ≤ B − 4t'], i.gauge + dw, c.B - 4 * c.t, 'max', '')
  ctx.rule('room', ['Khoảng hở lắp bu lông cạnh bụng dầm hoặc sườn: (g − t_{s})/2 ≥ 1,5d_{b}', 'Room for the bolt beside the stem: (g − t_{s})/2 ≥ 1.5d_{b}'], (i.gauge - i.stem.t) / 2, 1.5 * d, 'min', '')
  ctx.rule('slender', ['Cột HSS: B/t, H/t', 'HSS column: B/t, H/t'], Math.max(c.B, c.H) / c.t, 35, 'max', 'Table K2.2A', '')
  ctx.rule('colFy', ['Cột HSS: F_{y} ≤ 360 MPa', 'HSS column: F_{y} ≤ 360 MPa'], c.Fy, 360, 'max', 'Table K2.2A', 'MPa')
  ctx.rule('colDuct', ['Cột HSS: F_{y}/F_{u} ≤ 0,8', 'HSS column: F_{y}/F_{u} ≤ 0.8'], c.Fy / c.Fu, 0.8, 'max', 'Table K2.2A', '')

  if (T > 0) ctx.rule('widthRatio', ['Nhóm bu lông: g/B ≥ 0,25', 'Bolt group: g/B ≥ 0.25'], i.gauge / c.B, 0.25, 'min', 'Table K2.2A', '')
  if (T > 0 || C > 0) ctx.rule('aspect', ['Cột HSS: 0,5 ≤ H/B ≤ 2,0, tức max(H/B; B/H)', 'HSS column: 0.5 ≤ H/B ≤ 2.0, that is max(H/B; B/H)'], Math.max(c.H / c.B, c.B / c.H), 2, 'max', 'Table K2.2A', '')

  // ---- notes ----
  if (through) {
    ctx.note('Bu lông xuyên qua hai thành HSS: ép mặt lên thành cột theo J3.10(c) và Eq. J7-1 (bu lông làm việc như chốt; AISC Design Guide 24, Section 3.1 và Example 3.1), A_{pb} = d_{b}t cho một thành. Bu lông chịu cắt một mặt tại mặt tiếp xúc giữa bản và cột; coi bu lông là chốt tựa trên hai thành thì phản lực ở thành gần bằng r_{v}(1 + e/s) và ở thành xa bằng r_{v}e/s (nhỏ hơn, không kiểm tra riêng). Uốn của thân bu lông không được kiểm tra: AISC 360 không có quy định; bản phải áp sát mặt cột.', 'Bolts through both HSS walls: bearing on the walls follows J3.10(c) and Eq. J7-1 (the bolt acts as a pin; AISC Design Guide 24, Section 3.1 and Example 3.1), A_{pb} = d_{b}t for one wall. The bolt is in single shear at the plate to column interface; as a pin resting on the two walls its reaction is r_{v}(1 + e/s) on the near wall and r_{v}e/s on the far wall (smaller, not checked separately). Bending of the bolt shank is not checked: AISC 360 has no rule for it; the plate has to be in firm contact with the face.')
    ctx.note(i.sleeve ? 'Có ống lót (sleeve) giữa hai thành: bu lông có thể xiết căng trước mà không làm móp thành cột, với điều kiện ống lót vừa khít hai thành và chịu được lực xiết (người thiết kế kiểm tra ống lót chịu nén). Tính toán ở đây không kể đến phần lực mà ống lót truyền sang thành gần, thiên về an toàn. Liên kết vẫn được tính là liên kết ép mặt; liên kết chống trượt không thuộc phạm vi.' : 'Không có ống lót (sleeve): bu lông xuyên chỉ được xiết chặt vừa (snug-tight), không được xiết căng trước vì lực xiết làm móp hai thành cột; do đó không dùng cho liên kết chống trượt hoặc liên kết bắt buộc xiết căng (tải trọng mỏi, đổi dấu, động đất). Yêu cầu này lấy từ tài liệu thứ cấp (Steel Tube Institute).',
      i.sleeve ? 'Sleeves between the walls: the bolts may be pretensioned without crushing the walls, provided the sleeves fit tightly between the walls and carry the pretension (the designer checks the sleeve in compression). The part of the force that a sleeve passes to the near wall is not counted here, which is on the safe side. The joint is still designed as a bearing joint; slip-critical joints are outside the scope.' : 'No sleeves: through bolts are snug-tight only and must not be pretensioned, because the pretension pulls the two walls in; they are therefore not suited to slip-critical joints or joints that require pretension (fatigue, load reversal, seismic). This requirement is taken from a secondary source (Steel Tube Institute).')
    if (T > 0) ctx.note('Lực kéo N với bu lông xuyên: bu lông truyền lực sang thành xa qua vòng đệm; thành xa được kiểm tra uốn (đường chảy dẻo), chọc thủng quanh vòng đệm và ép mặt dưới vòng đệm (J7). d_{w} là đường kính ngoài của vòng đệm hoặc bản đệm tròn tương đương.', 'Tension N with through bolts: the bolts pass the force to the far wall through their washers; the far wall is checked for flexure (yield lines), pull-out around the washer and bearing under the washer (J7). d_{w} is the outside diameter of the washer or of an equivalent round plate washer.')
  } else {
    ctx.note('Bu lông một phía (blind bolt) là liên kết đặc biệt theo J3.11: cường độ phải được xác định bằng thí nghiệm. Sức kháng kéo và cắt nhập vào là giá trị thiết kế (mức LRFD) do nhà sản xuất công bố cho đúng loại bu lông, chiều dày thành và mác thép của cột; sản phẩm cần có chứng nhận hợp chuẩn (ví dụ báo cáo đánh giá ICC-ES hoặc ETA) và được bên thẩm tra chấp nhận. Đường kính lỗ và đường kính tì d_{w} lấy theo tài liệu của sản phẩm.', 'One-sided (blind) bolts are special fasteners under J3.11: their strength has to be verified by tests. The tension and shear resistances entered are design values (LRFD level) published by the manufacturer for this bolt, wall thickness and column grade; the product needs a qualification (for example an ICC-ES evaluation report or an ETA) and the acceptance of the reviewer. The hole diameter and the bearing diameter d_{w} come from the product data.')
    ctx.note(ctx.lrfd ? 'Giá trị thiết kế của sản phẩm được dùng trực tiếp làm φR_{n} (in ra dưới dạng R_{n} = φR_{n}/0,75 với φ = 0,75).' : 'ASD: khả năng cho phép của sản phẩm lấy bằng giá trị thiết kế chia 1,5 (R_{n} = φR_{n}/0,75, Ω = 2,00), trừ khi nhà sản xuất công bố giá trị cho phép riêng.',
      ctx.lrfd ? 'The design value of the product is used directly as φR_{n} (printed as R_{n} = φR_{n}/0.75 with φ = 0.75).' : 'ASD: the allowable value of the product is its design value divided by 1.5 (R_{n} = φR_{n}/0.75, Ω = 2.00), unless the manufacturer publishes allowable values.')
    if (T > 0 && V > 0) ctx.note('Kéo và cắt đồng thời của bu lông một phía: dùng tương tác tuyến tính T/T_{c} + r_{v}/V_{c} ≤ 1 (giả thiết thiên về an toàn của module) nếu nhà sản xuất không cho công thức khác.', 'Tension with shear of one-sided bolts: the linear interaction T/T_{c} + r_{v}/V_{c} ≤ 1 is used (a safe assumption of the module) unless the manufacturer gives another rule.')
    if (T > 0) ctx.note('Chọc thủng thành gần quanh đầu nở của bu lông một phía được tính theo chu vi πd_{w}; sức kháng kéo của sản phẩm phải bao gồm cả dạng phá hoại kéo tuột đầu nở qua lỗ với chiều dày thành này.', 'Pull-out through the near wall around the expanded end of a one-sided bolt is calculated on the perimeter πd_{w}; the tension resistance of the product also has to cover pull-through of the expanded end for this wall thickness.')
  }
  if (T > 0) {
    ctx.note('Thành cột chịu lực kéo của bu lông được tính bằng phân tích hợp lý theo AISC 360-10 J3.12 với mô hình của AISC Design Guide 24, Section 3.2, Examples 3.2 và 3.3: (1) uốn của mặt cột theo Eq. K2-7, coi nhóm bu lông là nhánh của nút chữ T, φ = 1,00; bề rộng lấy bằng g, chiều dài lấy bằng chiều dài thực l_{n} = (n_{r} − 1)(s − d_{h}) giữa hàng bu lông đầu và cuối. Design Guide 24 không trừ lỗ, nên module thiên về an toàn; (2) chọc thủng: 0,6F_{u}tπd_{w}, φ = 0,67, Ω = 2,25. Các giới hạn của Table K2.2A về chiều dài nhánh (H_{b}/B, H_{b}/B_{b}) không áp dụng cho nhóm bu lông, như Example 3.2 của Design Guide 24. Biến dạng của mặt cột ở trạng thái sử dụng không được kiểm tra.', 'The wall under bolt tension is found by rational analysis as AISC 360-10 J3.12 requires, with the model of AISC Design Guide 24, Section 3.2, Examples 3.2 and 3.3: (1) flexure of the face by Eq. K2-7 with the bolt group as the branch of a T-connection, φ = 1.00; the width is g and the length is the net length l_{n} = (n_{r} − 1)(s − d_{h}) between the first and last bolt rows. Design Guide 24 does not deduct the holes, so the module is on the safe side; (2) pull-out: 0.6F_{u}tπd_{w}, φ = 0.67, Ω = 2.25. The limits of Table K2.2A on the branch length (H_{b}/B, H_{b}/B_{b}) are not applied to the bolt group, as in Example 3.2 of Design Guide 24. The deformation of the face at service load is not checked.')
    ctx.note('Lực bẩy của bản theo AISC Manual Part 9 (hàm chung của phần mềm, dùng F_{u} của bản): b tính từ tim bu lông đến mặt bụng dầm hoặc sườn hàn vào bản. Lực bẩy q = Bδαρ(t_{p}/t_{c})^{2} được cộng vào lực bu lông khi kiểm tra thành cột. Mặt HSS mềm làm giảm lực bẩy thực tế; không kể đến điều này là thiên về an toàn. Công thức khớp với AISC Design Guide 24, Example 3.3(b), có dẫn Manual; chưa đối chiếu với bản gốc của Manual.', 'Prying of the plate follows the AISC Manual Part 9 (general function of the software, with F_{u} of the plate): b runs from the bolt line to the face of the beam web or stem welded to the plate. The prying force q = Bδαρ(t_{p}/t_{c})^{2} is added to the bolt force for the wall checks. A flexible HSS face reduces the real prying; leaving this out is on the safe side. The formulas agree with AISC Design Guide 24, Example 3.3(b), which quotes the Manual; they were not compared with the original Manual.')
  }
  ctx.note('Q_{f} theo Eq. K1-16 với U của Eq. K1-6; lực dọc nén và mô men của cột đều được coi là gây nén ở mặt đang xét (thiên về an toàn). Nhập nội lực của cột ở phía có ứng suất nén lớn hơn.', 'Q_{f} follows Eq. K1-16 with U of Eq. K1-6; the column compression and the column moment are both taken to compress the face considered (safe side). Enter the column forces on the side with the higher compressive stress.')
  ctx.note('Phạm vi: bản ở một mặt cột, hai cột bu lông đối xứng, lực cắt V dọc trục cột đặt tại mặt cột (không lệch tâm), lực N vuông góc mặt cột đi qua trọng tâm nhóm bu lông. Chưa kiểm tra: mô men tại liên kết (bản công xôn có lực lệch tâm), liên kết ở mặt đối diện, nhóm bu lông gần đầu cột (cột phải liên tục về hai phía, tối thiểu khoảng B kể từ hàng bu lông ngoài cùng), đường hàn giữa dầm hoặc sườn với bản, dầm, khả năng chịu lực của thân cột (Chapter E, F, G, H), mỏi và động đất.', 'Scope: a plate on one face of the column, two symmetric bolt lines, shear V along the column acting at the face (no eccentricity), force N normal to the face through the centroid of the bolts. Not checked: moment at the joint (bracket with an eccentric load), a connection on the opposite face, bolts near the column end (the column has to continue both ways, at least about B beyond the outer rows), the weld of the beam or stem to the plate, the beam, the column member itself (Chapters E, F, G and H), fatigue and seismic design.')
  ctx.note('t của cột là chiều dày thiết kế (0,93 lần danh nghĩa với ống hàn điện trở ERW, B4.2). Bán kính góc ngoài lấy bằng 2t cho điều kiện phần phẳng và k = 1,5t cho thành bên (Table K1.2).', 'The column wall t is the design thickness (0.93 times nominal for ERW tubes, B4.2). The outside corner radius is taken as 2t for the flat width and k = 1.5t for the sidewalls (Table K1.2).')
  return { n, lev, leh }
}

function geometryErrors(i) {
  const g = layoutOf(i); const c = i.col; const out = []; const add = k => { if (!out.includes(k)) out.push(k) }
  if (Math.min(c.B, c.H) <= 3 * c.t) add('col.t')
  if (i.plate.b > c.B) add('plate.b')
  if (g.dw <= g.dh) add(g.blind ? 'blind.dw' : 'bolt.dw')
  if (i.gauge + g.dh >= c.B - 2 * c.t || i.gauge + g.dh >= i.plate.b) add('gauge')
  if (g.blind && g.dh <= g.d) add('blind.dh')
  // The strip between the stem and the bolt line is 2b = g − t_s long at most; a hole as long as the strip leaves no plate.
  if (i.gauge - i.stem.t <= Math.max(g.d, g.dh)) add('stem.t')
  if (g.rows > 1 && g.pitch <= g.dh) add('pitch')
  if ((g.rows - 1) * g.pitch + g.dh >= i.plate.h) add('plate.h')
  return out
}

function figure(input, result, vi) {
  const i = clean(input); const f = F.canvas(760, 380); const g = layoutOf(i); const { col: c, plate } = i; const tp = plate.t; const ts = i.stem.t; const d = g.d; const stub = Math.max(0.6 * c.H, 100)
  // Section through the column, seen from above.
  const k = fit(c.H + tp + stub + 2 * d + 40, Math.max(c.B, plate.b) * 1.35, 290, 280); const v = f.view(85 + (c.H + d) * k, 185, k)
  v.rect(-c.H, -c.B / 2, c.H, c.B); v.rect(-c.H + c.t, -c.B / 2 + c.t, Math.max(c.H - 2 * c.t, 0), Math.max(c.B - 2 * c.t, 0), '#fff')
  v.rect(0, -plate.b / 2, tp, plate.b, F.PLATE); v.rect(tp, -ts / 2, stub, ts, F.LIGHT)
  for (const m of [-1, 1]) {
    const y = m * i.gauge / 2; const x0 = g.blind ? -c.t - 0.9 * d : -c.H - 0.9 * d
    if (!g.blind && i.sleeve) v.rect(-c.H + c.t, y - 0.8 * d, Math.max(c.H - 2 * c.t, 0), 1.6 * d, F.LIGHT)
    v.line(x0, y, tp + 0.7 * d, y, F.BOLT, Math.max(3, d * k))
    v.rect(g.blind ? -c.t - 0.25 * d : -c.H - 0.2 * d, y - g.dw / 2, (g.blind ? 0.25 : 0.2) * d, g.dw, F.BOLT)
  }
  v.dimV(-c.H - d - 12 / k, -c.B / 2, c.B / 2, `B = ${show(c.B)}`, -1); v.dimH(Math.max(c.B, plate.b) / 2 + 12 / k, -c.H, 0, `H = ${show(c.H)}`)
  v.dimV(tp + stub + 10 / k, -i.gauge / 2, i.gauge / 2, `g = ${show(i.gauge)}`); v.dimH(-Math.max(c.B, plate.b) / 2 - 8 / k, 0, tp, `t_{p} = ${show(tp)}`, -1)
  f.text(200, 20, vi ? 'Mặt cắt ngang cột' : 'Section through the column')
  // Elevation of the connected face.
  const Hh = plate.h * 1.5; const K = fit(Math.max(c.B, plate.b) * 1.6, Hh * 1.15, 300, 300); const q = f.view(570, 190, K)
  q.rect(-c.B / 2, -Hh / 2, c.B, Hh); q.rect(-plate.b / 2, -plate.h / 2, plate.b, plate.h, F.PLATE); q.line(0, -plate.h / 2, 0, plate.h / 2, F.WELD, Math.max(2, ts * K))
  for (const [x, y] of g.points) q.bolt(x, y, d)
  q.dimH(plate.h / 2 + 10 / K, -plate.b / 2, plate.b / 2, `b_{p} = ${show(plate.b)}`); q.dimV(Math.max(c.B, plate.b) / 2 + 10 / K, -plate.h / 2, plate.h / 2, `h_{p} = ${show(plate.h)}`)
  q.dimH(-plate.h / 2 - 8 / K, -i.gauge / 2, i.gauge / 2, `g = ${show(i.gauge)}`, -1)
  const top = -(g.rows - 1) * g.pitch / 2; const left = -Math.max(c.B, plate.b) / 2 - 10 / K
  if (g.rows > 1) q.dimV(left, top, top + g.pitch, `s = ${show(g.pitch)}`, -1)
  q.dimV(left, -plate.h / 2, top, `${show(g.lev)}`, -1)
  f.text(570, 20, vi ? 'Mặt đứng của mặt cột' : 'Elevation of the column face')
  f.text(380, 372, `HSS ${show(c.B)} × ${show(c.H)} × ${show(c.t)}; PL ${show(plate.b)} × ${show(plate.h)} × ${show(tp)}; ${g.n} M${d} ${g.blind ? (vi ? 'một phía' : 'one-sided') : (vi ? 'xuyên' : 'through')}`)
  return f
}

/** Outside diameter of the plain washer ISO 7089 by bolt size, mm. */
const WASHER = { 12: 24, 16: 30, 20: 37, 22: 39, 24: 44, 27: 50, 30: 56, 36: 66 }
const boltFields = [
  pick('kind', 'Loại bu lông', 'Bolt type', 'THROUGH', [['THROUGH', 'Bu lông xuyên qua hai thành', 'Through bolts, both walls'], ['BLIND', 'Bu lông một phía (blind bolt), theo số liệu sản phẩm', 'One-sided (blind) bolts, product data']]),
  pick('bolt.d', 'Đường kính', 'Diameter', 20, B.DIAMETERS.map(d => [d, `M${d}`, `M${d}`])),
  pick('bolt.grade', 'Cấp bu lông', 'Bolt grade', '8.8', B.GRADES.map(k => [k, k, k]), { show: isThrough }),
  pick('bolt.threads', 'Ren trong mặt cắt', 'Threads in the shear plane', 'N', [['N', 'Có (N)', 'Yes (N)'], ['X', 'Không (X)', 'No (X)']], { show: isThrough }),
  zero('bolt.dw', 'Đường kính ngoài vòng đệm ở thành xa d_{w} (0: vòng đệm ISO 7089)', 'Washer outside diameter on the far wall d_{w} (0: ISO 7089 washer)', 0, { show: isThrough }),
  tick('sleeve', 'Có ống lót (sleeve) giữa hai thành', 'Sleeves between the walls', false, { show: isThrough }),
  num('blind.Rt', 'Sức kháng kéo thiết kế của một bu lông φr_{t} (kN)', 'Design tension resistance of one bolt φr_{t} (kN)', 90, { show: isBlind }),
  num('blind.Rv', 'Sức kháng cắt thiết kế của một bu lông φr_{v} (kN)', 'Design shear resistance of one bolt φr_{v} (kN)', 120, { show: isBlind }),
  num('blind.dh', 'Đường kính lỗ theo sản phẩm d_{h}', 'Hole diameter of the product d_{h}', 33, { show: isBlind }),
  num('blind.dw', 'Đường kính tì của đầu nở trong cột d_{w}', 'Bearing diameter of the expanded end d_{w}', 42, { show: isBlind }),
  num('rows', 'Số hàng bu lông n_{r} (mỗi hàng 2 bu lông)', 'Bolt rows n_{r} (2 bolts each)', 3, { integer: true, min: 1, max: 8 }),
  num('pitch', 'Bước bu lông s', 'Bolt pitch s', 80, { show: f => f.rows > 1 }),
  num('gauge', 'Khoảng cách hai cột bu lông g', 'Gage between the bolt lines g', 120),
]

export const hssFaceBolted = {
  id: 'hss_face_bolted', title: ['Bản bắt bu lông vào mặt cột HSS', 'Plate bolted to an HSS column face'],
  basis: ['AISC 360-10: J3.6, J3.7, J3.10, J3.11, J3.12, J4, J7 và Chapter K (Table K1.2, K2.2). Thành cột dưới lực kéo của bu lông tính bằng phân tích hợp lý theo J3.12 với mô hình của AISC Design Guide 24, Section 3.2.', 'AISC 360-10: J3.6, J3.7, J3.10, J3.11, J3.12, J4, J7 and Chapter K (Tables K1.2 and K2.2). The wall under bolt tension is found by rational analysis as J3.12 requires, with the model of AISC Design Guide 24, Section 3.2.'],
  scope: ['Bản đầu dầm hoặc bản công xôn bắt bu lông vào một mặt của cột HSS chữ nhật bằng bu lông xuyên qua hai thành (có hoặc không có ống lót) hoặc bu lông một phía, chịu lực cắt V dọc cột và lực N vuông góc mặt cột.', 'Beam end plate or bracket plate bolted to one face of a rectangular HSS column with bolts through both walls (with or without sleeves) or with one-sided bolts, under shear V along the column and a force N normal to the face.'],
  sections: [
    { title: COLUMN, fields: [num('col.B', 'Bề rộng mặt liên kết B', 'Width of the connected face B', 250), num('col.H', 'Chiều sâu H (phương bu lông)', 'Depth H (along the bolts)', 250), num('col.t', 'Chiều dày thiết kế t', 'Design wall thickness t', 12), ...F.steelFields('col')] },
    { title: PLATE, fields: [num('plate.b', 'Bề rộng bản b_{p}', 'Plate width b_{p}', 200), num('plate.h', 'Chiều cao bản h_{p}', 'Plate height h_{p}', 260), num('plate.t', 'Dày bản t_{p}', 'Plate thickness t_{p}', 16), ...F.steelFields('plate'), num('stem.t', 'Dày bụng dầm hoặc sườn hàn vào bản t_{s}', 'Thickness of the beam web or stem welded to the plate t_{s}', 10)] },
    { title: ['Bu lông', 'Bolts'], fields: boltFields },
  ],
  loads: [F.LOAD.V, F.LOAD.N, ['P0', ['Lực dọc cột (+ kéo)', 'Column axial (+ tension)'], 'kN'], ['M0', ['Mô men cột', 'Column moment'], 'kN·m']],
  cases: [{ V: 150, N: 200, P0: -600 }, { V: 120, N: -250, P0: -600 }],
  geometryErrors, run, figure,
}

/** A field hidden by another choice can be empty: it counts as 0 so that a figure never holds an invalid number. */
const clean = v => (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)

/** 3D model: the column stands along z, the connected face is the plane x = 0 and the bolts run along x. */
export function model3d(input, vi) {
  const i = clean(input); const s = scene(); const g = layoutOf(i); const { col: c, plate } = i; const tp = plate.t; const ts = finite(i.stem.t); const d = g.d; const mm = show
  const L = Math.max(plate.h + 2 * Math.max(c.B, 150), 500); const t = Math.min(c.t, c.B / 2, c.H / 2); const stub = Math.max(0.8 * c.H, 160)
  // Column first, then the plate, the stem, the bolts.
  for (const x of [-c.H, -t]) s.box(x, -c.B / 2, -L / 2, t, c.B, L, F.STEEL)
  for (const y of [-c.B / 2, c.B / 2 - t]) s.box(-c.H + t, y, -L / 2, Math.max(c.H - 2 * t, 0), t, L, F.STEEL)
  s.box(0, -plate.b / 2, -plate.h / 2, tp, plate.b, plate.h, F.PLATE)
  if (ts > 0) s.box(tp, -ts / 2, -plate.h / 2, stub, ts, plate.h, F.LIGHT)
  for (const [y, z] of g.points) {
    bolt3d(s, 'x', y, z, g.blind ? -t : -c.H, tp, d)
    if (!g.blind) { s.line([-c.H + t, y, z], [-t, y, z], { color: F.BOLT, w: 3 }); if (i.sleeve) prism(s, 'x', ring(y, z, 1.6 * d), -c.H + t, -t, F.LIGHT) }
  }
  s.dim([0, -c.B / 2, -L / 2], [0, c.B / 2, -L / 2], [60, 0, -40], `B = ${mm(c.B)}`)
  s.dim([-c.H, c.B / 2, -L / 2], [0, c.B / 2, -L / 2], [0, 70, -40], `H = ${mm(c.H)}`)
  s.dim([tp, plate.b / 2, -plate.h / 2], [tp, plate.b / 2, plate.h / 2], [0, Math.max((c.B - plate.b) / 2, 0) + 80, 0], `h_{p} = ${mm(plate.h)}`)
  s.dim([tp, -plate.b / 2, plate.h / 2], [tp, plate.b / 2, plate.h / 2], [0, 0, 70], `b_{p} = ${mm(plate.b)}`)
  s.dim([tp, -i.gauge / 2, -plate.h / 2], [tp, i.gauge / 2, -plate.h / 2], [40, 0, -50], `g = ${mm(i.gauge)}`)
  s.legend.push(`${vi ? 'Cột' : 'Column'} HSS ${mm(c.B)} × ${mm(c.H)} × ${mm(c.t)}`, `${vi ? 'Bản thép' : 'Plate'} ${mm(plate.b)} × ${mm(plate.h)} × ${mm(tp)}`,
    `${g.n} M${d}${g.blind ? '' : ` ${i.bolt.grade}`}, ${g.blind ? (vi ? 'bu lông một phía' : 'one-sided bolts') : (vi ? 'bu lông xuyên hai thành' : 'bolts through both walls')}${g.rows > 1 ? `, s = ${mm(g.pitch)}` : ''}, g = ${mm(i.gauge)}`,
    g.blind ? `${vi ? 'Lỗ' : 'Holes'} ${mm(g.dh)}, d_{w} = ${mm(g.dw)}` : `${vi ? 'Vòng đệm thành xa' : 'Far wall washers'} d_{w} = ${mm(g.dw)}${i.sleeve ? (vi ? ', có ống lót' : ', with sleeves') : (vi ? ', không ống lót' : ', no sleeves')}`,
    `${vi ? 'Bụng dầm hoặc sườn dày' : 'Beam web or stem thickness'} ${mm(ts)}`)
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s, view: { az: -55, el: 18 } }]
}
const ring = (u, v, D, n = 12) => Array.from({ length: n }, (_, k) => [u + D / 2 * Math.cos(2 * Math.PI * k / n), v + D / 2 * Math.sin(2 * Math.PI * k / n)])
