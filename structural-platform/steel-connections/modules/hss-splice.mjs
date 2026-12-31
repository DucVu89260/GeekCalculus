/**
 * HSS member splice with bolted end plates (flange plates) under axial force and shear.
 * Rectangular or square HSS with bolts on two or four sides, round HSS with a bolt circle.
 *
 * Steel checks follow AISC 360-10 (J1.4, J2.4, J3.6, J3.7, J3.10, J4.1, J4.2, J4.4, J7). The end plate models are those
 * of AISC Design Guide 24 (Packer, Sherman and Lecce, 2010), read from the guide itself:
 *  - round, Section 5.4, Eq. 5-5 to 5-13 (printed page 51 to 52): plate yielding, bolt tension with the prying factor,
 *    weld for the load. The guide writes the model for a = b (r_1 = D/2 + 2b); here r_1 = r_2 + min(a; b).
 *  - two sides, Section 5.5, Eq. 5-14 to 5-22 (page 52 to 53): T-stub with the inner hinge inside the HSS wall,
 *    b' = b − d_b/2 + t. Eq. 5-14 prints 1 + δα while Eq. 5-15 and 5-21 print α where the T-stub model has δα, and
 *    Eq. 5-21 leaves the factor c out; the module keeps δα ≤ δ and c throughout.
 *  - four sides, Section 5.6, Eq. 5-23 to 5-27 (page 53 to 54): the hanger model with b' = b − d_b/2 and F_yp.
 * The three checks are written as an available tension per bolt, T_avail = B(t_p/t_c)²(1 + δα') ≤ B, which is the same
 * model solved for the load (the tests check the identity against the printed equations). The plate bends at F_yp, as
 * in the guide. The general prying function of the engine uses F_u and no wall term, so the model is written here and
 * the engine is left as it is.
 * Module choices that are not in the guide: p is also limited to the actual pitch (the guide defines p as the plate
 * side divided by the bolts on it and draws it as the pitch) and to 2b for a single bolt on a side; weld lengths use
 * the flats or the rounded perimeter (the guide: πD, 2B and 2(B + H)); shear V on the splice.
 * Not read in the original: Packer and Henderson (1997), Willibald, Packer and Puthli (2003), Igarashi et al. (1985),
 * the CIDECT design guides.
 */
import { given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { pretensionNote } from './shear.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { bolt as bolt3d, prism, weld as weld3d } from './models3d.mjs'
const { num, pick, tick, show, fit } = F

const DG = 'DG24'
const eq = (...n) => `${DG} Eq. ${n.join(', ')}`
const isRound = f => f.shape === 'ROUND'
const isFour = f => !isRound(f) && f.layout === 'FOUR'
const isTwo = f => !isRound(f) && f.layout !== 'FOUR'
const fillet = f => f.weld?.kind !== 'CJP'
/** A fillet can be laid on the two walls of height H only where the plate projects by at least the leg (two-sided plates). */
export const sideFillet = i => !isTwo(i) || (i.plate.w - i.chord.B) / 2 >= i.weld.w
/** Plate length tributary to one bolt of a line: plate side / bolts, not more than the pitch; 2b for a single bolt. */
export function tributary(L, n, s, b) {
  const p = n > 1 ? Math.min(L / n, s) : Math.min(L, 2 * b)
  return { p, line: n > 1 ? step('p', 'min(L/n; s)', 'min([L] / [n] ; [s])', { L, n, s }, p, 'mm') : step('p', 'min(L; 2b)', 'min([L] ; 2 · [b])', { L, b }, p, 'mm') }
}
/** Outside corner radius of a rectangular HSS taken as 2t; the flat of a wall is its side less 4t. */
const CORNER = 16 - 4 * Math.PI

/** Bolt positions and plate outline in the plane of the end plate. u runs along the walls of width B, v along H. */
export function layoutOf(i) {
  const { chord: hss, plate } = i; const dh = B.hole(Number(i.bolt.d), 'STD').across
  if (isRound(i)) {
    const n = i.n; const r3 = (hss.D - hss.t) / 2; const r2 = hss.D / 2 + i.b; const r1 = r2 + i.a; const chord = 2 * r2 * Math.sin(Math.PI / n)
    const points = Array.from({ length: Number.isFinite(n) ? n : 0 }, (_, k) => [r2 * Math.cos(2 * Math.PI * (k + 0.5) / n), r2 * Math.sin(2 * Math.PI * (k + 0.5) / n)])
    return { round: true, n, dh, r1, r2, r3, chord, points, edge: i.a, spacing: chord, Lu: 2 * r1, Lv: 2 * r1, size: hss.D }
  }
  const four = isFour(i); const n1 = i.n1; const s1 = n1 > 1 ? i.s1 : 0; const n2 = four ? i.n2 : 0; const s2 = n2 > 1 ? i.s2 : 0
  const Lv = hss.H + 2 * (i.b + i.a); const Lu = four ? hss.B + 2 * (i.b + i.a) : plate.w
  const points = []
  for (const m of [-1, 1]) for (let k = 0; k < n1; k++) points.push([(k - (n1 - 1) / 2) * s1, m * (hss.H / 2 + i.b)])
  for (const m of [-1, 1]) for (let k = 0; k < n2; k++) points.push([m * (hss.B / 2 + i.b), (k - (n2 - 1) / 2) * s2])
  const side1 = (Lu - (n1 - 1) * s1) / 2; const side2 = four ? (Lv - (n2 - 1) * s2) / 2 : Infinity
  const corner = four ? Math.hypot(hss.B / 2 + i.b - (n1 - 1) * s1 / 2, hss.H / 2 + i.b - (n2 - 1) * s2 / 2) : Infinity
  const spacing = Math.min(n1 > 1 ? s1 : Infinity, n2 > 1 ? s2 : Infinity, corner)
  return { round: false, four, n: 2 * n1 + 2 * n2, n1, n2, s1, s2, dh, points, Lu, Lv, side1, side2, corner, spacing, edge: Math.min(i.a, side1, side2), size: hss.H }
}

/**
 * Prying of a flange plate on a rectangular HSS, Design Guide 24 Section 5.5 (two sides) and 5.6 (four sides), written
 * as the available tension of one bolt.
 * T = required tension of one bolt, Bc = available tension of one bolt, b = HSS face to bolt line, a = bolt line to edge,
 * t = HSS wall (added to b for two-sided plates), p = plate length tributary to one bolt, tp = plate thickness.
 */
export function flangePrying(ctx, { T, Bc, b, a, t, p, tp, Fy, d, dh, two }) {
  const be = two ? b + t : b; const ae = Math.min(a, 1.25 * b)
  const b1 = be - d / 2; const a1 = ae + d / 2; const rho = b1 / a1; const delta = 1 - dh / p
  const c = ctx.lrfd ? 4 / 0.9 : 4 * 1.67; const code = ctx.lrfd ? '(4 / 0.9)' : '(4 · 1.67)'; const m = ctx.lrfd ? 'a' : 'b'
  const sec = `${DG} Sec. 5.6`
  const cite = two ? { be: eq('5-20'), ae: eq('5-19'), b1: eq('5-20'), a1: eq('5-18'), rho: eq('5-15'), delta: eq('5-22'), tc: eq('5-14', '5-17'), alpha: eq('5-15', '5-21'), Ta: eq('5-14', '5-15') }
    : { be: sec, ae: sec, b1: sec, a1: sec, rho: sec, delta: sec, tc: eq(`5-23${m}`), alpha: eq(`5-26${m}`, `5-27${m}`), Ta: eq(`5-26${m}`) }
  const tc = Math.sqrt(c * Bc * b1 / (p * Fy))
  const alpha = ((tc / tp) ** 2 - 1) / (delta * (1 + rho))
  const Ta = alpha < 0 ? Bc : Bc * Math.min(1, (tp / tc) ** 2 * (1 + delta * Math.min(1, alpha)))
  const steps = [
    two ? step('b_{e}', 'b + t', '[b] + [t]', { b, t }, be, 'mm', cite.be) : given('b_{e}', be, 'mm', cite.be, 'b'),
    step('a_{e}', 'min(a; 1.25b)', 'min([a] ; 1.25 · [b])', { a, b }, ae, 'mm', cite.ae),
    step("b'", 'b_{e} − d_{b}/2', '[b] − [d] / 2', { b: be, d }, b1, 'mm', cite.b1), step("a'", 'a_{e} + d_{b}/2', '[a] + [d] / 2', { a: ae, d }, a1, 'mm', cite.a1),
    step('ρ', "b'/a'", '[b] / [a]', { b: b1, a: a1 }, rho, '', cite.rho), step('δ', "1 − d'/p", '1 − [dh] / [p]', { dh, p }, delta, '', cite.delta),
    step('t_{c}', ctx.lrfd ? "√(4Bb'/(φpF_{yp}))" : "√(4ΩBb'/(pF_{yp}))", `√(${code} · [B] · [b] / ([p] · [Fy]))`, { B: Bc, b: b1, p, Fy }, tc, 'mm', cite.tc),
    step("α'", '[(t_{c}/t_{p})^{2} − 1]/[δ(1 + ρ)]', '(([tc] / [t])^{2} − 1) / ([d] · (1 + [r]))', { tc, t: tp, d: delta, r: rho }, alpha, '', cite.alpha),
    alpha < 0 ? step('T_{avail}', 'B', '[B]', { B: Bc }, Bc, 'kN', cite.Ta)
      : step('T_{avail}', alpha <= 1 ? "B(t_{p}/t_{c})^{2}(1 + δα') ≤ B" : 'B(t_{p}/t_{c})^{2}(1 + δ) ≤ B', '[B] · min(1 ; ([t] / [tc])^{2} · (1 + [d] · [al]))', { B: Bc, t: tp, tc, d: delta, al: Math.min(1, alpha) }, Ta, 'kN', cite.Ta)]
  return { T, Ta, tc, alpha, be, ae, b1, a1, rho, delta, steps, ratio: T / Ta }
}

/** Round flange plate, Design Guide 24 Section 5.4: f3 (Eq. 5-8) and the bolt force factor K = 1 − 1/f3 + 1/(f3·ln(r1/r2)) (Eq. 5-6). */
export function roundFlange({ D, t, b, a }) {
  const r3 = (D - t) / 2; const r2 = D / 2 + b; const r1 = r2 + Math.min(a, b)
  const k1 = Math.log(r2 / r3); const k3 = k1 + 2; const f3 = (k3 + Math.sqrt(k3 ** 2 - 4 * k1)) / (2 * k1); const k2 = Math.log(r1 / r2); const K = 1 - 1 / f3 + 1 / (f3 * k2)
  const steps = [
    step('r_{3}', '(D − t)/2', '([D] − [t]) / 2', { D, t }, r3, 'mm', eq('5-13')), step('r_{2}', 'D/2 + b', '[D] / 2 + [b]', { D, b }, r2, 'mm', eq('5-12')),
    step('r_{1}', 'r_{2} + min(a; b)', '[r] + min([a] ; [b])', { r: r2, a, b }, r1, 'mm', eq('5-11')),
    given('k_{1}', k1, '', eq('5-9'), 'ln(r_{2}/r_{3})'), step('k_{3}', 'k_{1} + 2', '[k] + 2', { k: k1 }, k3, '', eq('5-10')),
    step('f_{3}', '[k_{3} + √(k_{3}^{2} − 4k_{1})]/(2k_{1})', '([k3] + √([k3]^{2} − 4 · [k1])) / (2 · [k1])', { k1, k3 }, f3, '', eq('5-8'))]
  const pry = [given('k_{2}', k2, '', eq('5-6'), 'ln(r_{1}/r_{2})'), step('K_{p}', '1 − 1/f_{3} + 1/(f_{3}k_{2})', '1 − 1 / [f] + 1 / ([f] · [k])', { f: f3, k: k2 }, K, '', eq('5-6'))]
  return { r1, r2, r3, k1, k2, k3, f3, K, steps, pry }
}

const CHORD = ['Thanh HSS', 'HSS member']; const PLATE = ['Bản bích', 'End plate']
const lower = t => t[0].toLowerCase() + t.slice(1)
const named = (a, l) => ({ ...l, label: [`${a[0]}: ${lower(l.label[0])}`, `${a[1]}: ${lower(l.label[1])}`] })
const rect = f => !isRound(f)

export const hssSplice = {
  id: 'hss_splice', title: ['Nối thanh HSS bằng bản bích bu lông', 'HSS splice with bolted end plates'],
  basis: ['AISC 360-10 J1.4, J2, J3, J4, J7; bản bích và lực bẩy theo AISC Design Guide 24, Section 5.4 đến 5.6 (Eq. 5-5 đến 5-27).', 'AISC 360-10 J1.4, J2, J3, J4 and J7; end plates and prying by AISC Design Guide 24, Sections 5.4 to 5.6 (Eq. 5-5 to 5-27).'],
  scope: ['Mối nối thanh HSS chữ nhật, vuông (bu lông hai phía hoặc bốn phía) hoặc tròn (bu lông trên vòng tròn) bằng hai bản bích hàn vào đầu thanh, chịu lực dọc N và lực cắt V. Không gồm mô men uốn.', 'Splice of a rectangular or square HSS (bolts on two or four sides) or a round HSS (bolt circle) with two end plates welded to the member ends, under axial force N and shear V. Bending moment is not included.'],
  sections: [
    { title: ['Thanh HSS', 'HSS member'], fields: [
      pick('shape', 'Loại tiết diện', 'Section type', 'RECT', [['RECT', 'Chữ nhật, vuông', 'Rectangular, square'], ['ROUND', 'Tròn', 'Round']]),
      num('chord.H', 'Cạnh H (vuông góc hàng bu lông chính)', 'Side H (across the main bolt lines)', 200, { show: rect }), num('chord.B', 'Cạnh B (song song hàng bu lông chính)', 'Side B (along the main bolt lines)', 200, { show: rect }),
      num('chord.D', 'Đường kính D', 'Diameter D', 219.1, { show: isRound }), num('chord.t', 'Chiều dày thiết kế t', 'Design wall t', 8), ...F.steelFields('chord')] },
    { title: ['Bản bích', 'End plates'], fields: [
      pick('layout', 'Bố trí bu lông', 'Bolt layout', 'TWO', [['TWO', 'Hai phía (ngoài hai cạnh B)', 'On two sides (beyond the two sides B)'], ['FOUR', 'Bốn phía', 'On four sides']], { show: rect }),
      num('plate.t', 'Dày bản bích t_{p}', 'End plate thickness t_{p}', 20), num('plate.w', 'Bề rộng bản bích W_{p} (dọc hàng bu lông)', 'End plate width W_{p} (along the bolt lines)', 240, { show: isTwo }),
      num('b', 'Mặt ngoài HSS đến tâm bu lông b', 'HSS face to the bolt line b', 40), num('a', 'Tâm bu lông đến mép bản a', 'Bolt line to the plate edge a', 40), ...F.steelFields('plate')] },
    { title: ['Bu lông', 'Bolts'], fields: [
      num('n1', 'Số bu lông mỗi hàng chính (ngoài cạnh B)', 'Bolts in each main line (beyond a side B)', 3, { integer: true, min: 1, max: 12, show: rect }), num('s1', 'Bước bu lông hàng chính s_{1}', 'Pitch in the main lines s_{1}', 70, { show: f => rect(f) && f.n1 > 1 }),
      num('n2', 'Số bu lông mỗi hàng ngoài cạnh H', 'Bolts in each line beyond a side H', 2, { integer: true, min: 1, max: 12, show: isFour }), num('s2', 'Bước bu lông hàng ngoài cạnh H s_{2}', 'Pitch in the lines beyond the sides H s_{2}', 70, { show: f => isFour(f) && f.n2 > 1 }),
      num('n', 'Số bu lông trên vòng tròn', 'Bolts on the circle', 8, { integer: true, min: 4, max: 36, show: isRound }), ...F.boltFields({}, { slip: false, slots: false })] },
    { title: ['Đường hàn HSS vào bản bích', 'HSS to end plate weld'], fields: [
      pick('weld.kind', 'Loại đường hàn', 'Weld type', 'FILLET', [['FILLET', 'Hàn góc', 'Fillet weld'], ['CJP', 'Hàn đối đầu ngấu hoàn toàn', 'Complete penetration groove weld']]),
      F.weldField('weld.w', 'Chân hàn w', 'Fillet leg w', 10, { show: fillet }), { ...F.fexx(), show: fillet },
      pick('weld.eff', 'Chiều dài hữu hiệu của hàn và thành HSS', 'Effective length of the weld and the HSS wall', 'ADJ', [['ADJ', 'Chỉ phần phẳng của hai thành kề hàng bu lông', 'Flats of the two walls next to the bolt lines only'], ['ALL', 'Toàn chu vi (bản bích phải nhô ra đủ để hàn bốn thành)', 'Whole perimeter (the plate has to project for a weld on all four walls)']], { show: isTwo }),
      pick('weld.dir', 'Tăng cường độ theo hướng lực, J2.4(a)', 'Directional strength increase, J2.4(a)', 'NO', [['NO', 'Không dùng', 'Not used'], ['YES', 'Dùng 1,0 + 0,50sin^{1.5}θ khi V = 0', 'Use 1.0 + 0.50sin^{1.5}θ when V = 0']], { show: fillet }),
      tick('bear', 'Đầu HSS gia công tì sát bản bích (nén truyền qua tì)', 'HSS ends finished to bear on the end plates (compression by bearing)', false)] }],
  loads: [F.LOAD.N, F.LOAD.V], cases: [{ N: 280, V: 60 }, { N: -300, V: 60 }],
  geometryErrors(i) {
    const out = new Set(); const { chord: hss } = i; const g = layoutOf(i); const w = fillet(i) ? i.weld.w : 0
    if (isRound(i)) { if (hss.t >= hss.D / 2) out.add('chord.t'); if (!(g.chord > g.dh)) out.add('n') } else {
      if (hss.t >= Math.min(hss.H, hss.B) / 4) out.add('chord.t')
      if (!g.four && i.plate.w < hss.B) out.add('plate.w')
      // A fillet all round needs a shelf of at least the leg beyond the two walls of height H.
      if (!g.four && fillet(i) && i.weld.eff === 'ALL' && !sideFillet(i)) out.add('plate.w')
      if (g.n1 > 1 && g.s1 < g.dh) out.add('s1'); if (g.n2 > 1 && g.s2 < g.dh) out.add('s2')
      if ((g.n1 - 1) * g.s1 + g.dh >= g.Lu) out.add(g.n1 > 1 ? 's1' : g.four ? 'a' : 'plate.w')
      if (g.four && (g.n2 - 1) * g.s2 + g.dh >= g.Lv) out.add(g.n2 > 1 ? 's2' : 'a')
      if (g.four && g.corner < g.dh) { out.add(g.n1 > 1 ? 's1' : 'b'); if (g.n2 > 1) out.add('s2') }
    }
    if (i.b - g.dh / 2 - w <= 0) out.add('b'); if (i.a <= g.dh / 2) out.add('a')
    return [...out]
  },
  run(ctx, i, load) {
    const { chord: hss, plate } = i; const g = layoutOf(i); const round = g.round; const two = isTwo(i); const welded = fillet(i); const n = g.n
    const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition); pretensionNote(ctx, i.bolt)
    const T = Math.max(0, load.N); const C = Math.max(0, -load.N); const V = Math.abs(load.V)
    // Tension of the joint: the tension itself, or half of the compression for a bearing joint.
    const Tj = T > 0 ? T : 0.5 * C; const joint = C > 0 ? [step('T_{j}', '0.5P_{c}', '0.5 · [C]', { C }, Tj, 'kN', 'J1.4(2)(i)')] : []
    const rv = V / n; const shear = step('r_{v}', 'V/n', '[V] / [n]', { V, n }, rv, 'kN')
    const st = V > 0 ? B.boltTensionWithShear(ctx, b, rv) : B.boltTension(b); const Bc = ctx.available(st.Rn, st.phi)

    // ---- bolts and end plate in tension ----
    if (Tj > 0 && round) {
      const m = roundFlange({ D: hss.D, t: hss.t, b: i.b, a: i.a }); const Tb = Tj * m.K / n
      ctx.check('bolt', 'bolts', { ...st, label: ['Bu lông chịu kéo, có lực bẩy', 'Bolt tension with prying'] }, Tb, [...joint, ...m.steps, ...m.pry, step('r_{t}', 'T·K_{p}/n', '[T] · [K] / [n]', { T: Tj, K: m.K, n }, Tb, 'kN', eq('5-6')), ...(V > 0 ? [shear] : [])])
      const Rn = plate.Fy * Math.PI * m.f3 * plate.t ** 2 / 2
      ctx.check('plate', 'plate', limit(['Bản bích tròn: chảy dẻo do uốn', 'Round end plate: flexural yielding'], Rn, 0.9, 'kN', eq('5-5'), [...m.steps, step('R_{n}', 'F_{yp}πf_{3}t_{p}^{2}/2', '[Fy] · π · [f] · [t]^{2} / 2', { Fy: plate.Fy, f: m.f3, t: plate.t }, Rn, 'kN', eq('5-5'))]), Tj, joint)
    } else if (Tj > 0) {
      const Tb = Tj / n; const lead = [...joint, step('r_{t}', 'T/n', '[T] / [n]', { T: Tj, n }, Tb, 'kN'), ...(V > 0 ? [shear] : [])]
      ctx.check('bolt', 'bolts', st, Tb, lead)
      // Tributary length: plate side / bolts (the guide), not more than the pitch; 2b for a single bolt (module).
      const q1 = tributary(g.Lu, g.n1, g.s1, i.b); const q2 = g.four ? tributary(g.Lv, g.n2, g.s2, i.b) : null; const p = q2 ? Math.min(q1.p, q2.p) : q1.p
      const source = g.four ? `${DG} Sec. 5.6` : `${DG} Fig. 5-7`
      const pitch = q2 ? [{ ...q1.line, label: 'p_{1}', clause: source }, { ...q2.line, label: 'p_{2}', clause: source }, step('p', 'min(p_{1}; p_{2})', 'min([a] ; [b])', { a: q1.p, b: q2.p }, p, 'mm', source)] : [{ ...q1.line, clause: source }]
      const r = flangePrying(ctx, { T: Tb, Bc, b: i.b, a: i.a, t: hss.t, p, tp: plate.t, Fy: plate.Fy, d: b.d, dh: b.dh, two })
      const B0 = ctx.design(st.Rn, st.phi, 'kN', st.clause, 'r_{n}'); const lines = [...lead, ...st.steps, { ...B0, label: `B = ${B0.label}` }, ...pitch, ...r.steps]
      ctx.checks.push({ id: 'prying', group: 'plate', label: ['Bản bích và bu lông: lực bẩy', 'End plate and bolts: prying action'], demand: Tb, capacity: r.Ta, unit: 'kN', ratio: r.ratio, status: r.ratio <= 1 + 1e-9 ? 'PASS' : 'FAIL', clause: `${DG} Sec. ${two ? '5.5' : '5.6'}`, steps: lines })
      if ((g.n1 - 1) * g.s1 > hss.B || (g.four && (g.n2 - 1) * g.s2 > hss.H)) ctx.review('boltsOutside', 'plate', ['Bu lông nằm ngoài góc HSS', 'Bolts beyond the HSS corners'], ['Có tâm bu lông nằm ngoài góc của HSS: (n − 1)s lớn hơn cạnh HSS. AISC Design Guide 24 Section 5.5 và 5.6 chỉ coi mô hình là hợp lệ khi tâm bu lông không vượt quá góc HSS. Kết quả lực bẩy cần được người thiết kế xem xét.', 'Some bolt centres lie beyond the corners of the HSS: (n − 1)s is larger than the HSS side. AISC Design Guide 24 Sections 5.5 and 5.6 take the model as valid only with the bolt centres not beyond the HSS corners. The prying result needs the review of the designer.'])
    }

    // ---- shear on the bolts ----
    if (V > 0) {
      ctx.check('boltShear', 'bolts', B.boltShear(b), rv, [shear])
      const some = Number.isFinite(g.spacing); const lc = Math.min(g.edge - b.dh / 2, some ? g.spacing - b.dh : Infinity)
      const clear = some ? step('l_{c}', 'min(e_{min} − d_{h}/2; s_{min} − d_{h})', 'min([e] − [dh] / 2 ; [s] − [dh])', { e: g.edge, s: g.spacing, dh: b.dh }, lc, 'mm', 'J3.10') : step('l_{c}', 'e_{min} − d_{h}/2', '[e] − [dh] / 2', { e: g.edge, dh: b.dh }, lc, 'mm', 'J3.10')
      ctx.check('bearing', 'plate', named(PLATE, B.boltBearing(ctx, b, { lc, t: plate.t, Fu: plate.Fu })), rv, [shear, clear])
    }

    // ---- weld and HSS wall ----
    const Nw = T > 0 ? T : i.bear ? 0.5 * C : C
    // Two-sided plate flush with the walls of height H: no fillet can be laid there, so only the two walls B count.
    const sides = !welded || sideFillet(i)
    const all = round || !two || (i.weld.eff === 'ALL' && sides)
    const Le = round ? Math.PI * hss.D : all ? 2 * (hss.H + hss.B) - CORNER * hss.t : 2 * (hss.B - 4 * hss.t)
    const length = round ? step('L_{e}', 'πD', 'π · [D]', { D: hss.D }, Le, 'mm') : all ? step('L_{e}', '2(H + B) − (16 − 4π)t', '2 · ([H] + [B]) − (16 − 4 · π) · [t]', { H: hss.H, B: hss.B, t: hss.t }, Le, 'mm') : step('L_{e}', '2(B − 4t)', '2 · ([B] − 4 · [t])', { B: hss.B, t: hss.t }, Le, 'mm')
    const force = C > 0 ? [i.bear ? step('N_{w}', '0.5P_{c}', '0.5 · [C]', { C }, Nw, 'kN', 'J1.4(2)(i)') : given('N_{w}', Nw, 'kN', '', 'P_{c}')] : [given('N_{w}', Nw, 'kN', '', 'T')]
    if (welded && (Nw > 0 || V > 0)) {
      const R = Math.hypot(Nw, V); const theta = i.weld.dir === 'YES' && V === 0 ? 90 : 0
      ctx.check('weld', 'welds', W.fillet({ w: i.weld.w, L: Le, Fexx: i.weld.Fexx, theta }, ['Hàn góc HSS vào bản bích', 'HSS to end plate fillet']), R, [...force, step('R_{w}', '√(N_{w}^{2} + V^{2})', '√([N]^{2} + [V]^{2})', { N: Nw, V }, R, 'kN'), length])
      W.filletRules(ctx, 'weld', ['Hàn HSS vào bản bích', 'HSS to end plate weld'], { w: i.weld.w, thinner: Math.min(hss.t, plate.t) })
    }
    const Lt = all ? Le - Math.PI * hss.t : Le; const Aw = Lt * hss.t
    const area = [length, all ? step('A_{t}', '(L_{e} − πt)t', '([L] − π · [t]) · [t]', { L: Le, t: hss.t }, Aw, 'mm²') : step('A_{t}', 'L_{e}t', '[L] · [t]', { L: Le, t: hss.t }, Aw, 'mm²')]
    // Tension in the wall: the tension itself, or the notional tension of a joint finished to bear, J1.4(2)(i).
    const Tw = T > 0 ? T : i.bear ? 0.5 * C : 0
    if (Tw > 0) {
      const lead = [...(T > 0 ? [] : joint), ...area]
      ctx.check('wall', 'chord', named(CHORD, P.tensionYield({ Ag: Aw, Fy: hss.Fy }, ['Chảy dẻo do kéo của thành tại đường hàn', 'Tensile yielding of the wall at the weld'])), Tw, lead)
      ctx.check('wallRupture', 'chord', named(CHORD, P.tensionRupture({ An: Aw, U: 1, Fu: hss.Fu }, ['Kéo đứt thành tại đường hàn', 'Rupture of the wall at the weld'])), Tw, lead)
    }
    // Compression: the effective part of the wall carries all of it, through the weld or by contact.
    if (C > 0) ctx.check('wallCompression', 'chord', named(CHORD, limit(['Chảy dẻo do nén của thành tại đường hàn', 'Compressive yielding of the wall at the weld'], hss.Fy * Aw, 0.9, 'kN', 'J4.4', [step('P_{n}', 'F_{y}A_{t}', '[Fy] · [Ag]', { Fy: hss.Fy, Ag: Aw }, hss.Fy * Aw, 'kN', 'Eq. J4-6')])), C, [given('P_{c}', C, 'kN'), ...area])
    if (C > 0 && i.bear) { const A = Aw; ctx.check('contact', 'chord', named(CHORD, P.pinBearing({ Fy: Math.min(hss.Fy, plate.Fy), A }, ['Ép mặt đầu thanh lên bản bích', 'Bearing of the member end on the end plate'])), C, [...area, given('F_{y}', Math.min(hss.Fy, plate.Fy), 'MPa', 'J7', 'min(F_{y}; F_{yp})')]) }
    if (Tj > 0) {
      const Av = Le * plate.t; const lead = [...joint, length, step('A_{gv}', 'L_{e}t_{p}', '[L] · [t]', { L: Le, t: plate.t }, Av, 'mm²')]
      ctx.check('plateShear', 'plate', named(PLATE, P.shearYield({ Agv: Av, Fy: plate.Fy }, ['Chảy dẻo do cắt quanh thành HSS', 'Shear yielding around the HSS wall'])), Tj, lead)
      ctx.check('plateShearRupture', 'plate', named(PLATE, P.shearRupture({ Anv: Av, Fu: plate.Fu }, ['Phá hoại do cắt quanh thành HSS', 'Shear rupture around the HSS wall'])), Tj, lead)
    }

    // ---- detailing ----
    const edges = round ? { a: [['Mép bản theo phương bán kính a', 'Radial edge distance a'], i.a] } : { a: [['Mép bản a', 'Edge distance a'], i.a], side: [['Mép bên của hàng bu lông', 'Side edge of the bolt lines'], Math.min(g.side1, g.side2)] }
    B.boltRules(ctx, b, { pitch: Number.isFinite(g.spacing) ? g.spacing : null, t: plate.t, edges })
    ctx.rule('clearance', ['Khoảng hở lắp đai ốc: b − w ≥ d_{b}', 'Room for the nut: b − w ≥ d_{b}'], i.b - (welded ? i.weld.w : 0), b.d, 'min', '')

    // ---- notes ----
    if (round) ctx.note('Bản bích tròn theo AISC Design Guide 24 Section 5.4 (Eq. 5-5 đến 5-13), đã đối chiếu với tài liệu: chảy dẻo của bản, bu lông chịu kéo với hệ số lực bẩy K_{p}, đường hàn tính theo lực (Eq. 5-7; ở đây là kiểm tra J2.4 với L_{e} = πD). Tài liệu lập cho a = b với r_{1} = D/2 + 2b; ở đây r_{1} = r_{2} + min(a; b), nên phần a lớn hơn b không được kể, còn a nhỏ hơn b là ngoại suy của module. Mô hình gốc của Igarashi và cộng sự (1985) cũng có trong hướng dẫn CIDECT; theo các nguồn thứ cấp chưa đối chiếu bản gốc, mô hình đó giả thiết đường hàn phát huy hết giới hạn chảy của thành HSS, trong khi Design Guide 24 chỉ yêu cầu đường hàn đủ chịu lực tính toán.', 'The round end plate follows AISC Design Guide 24 Section 5.4 (Eq. 5-5 to 5-13), checked against the guide: plate yielding, bolt tension with the prying factor K_{p}, and a weld sized for the load (Eq. 5-7; here the J2.4 check with L_{e} = πD). The guide writes the model for a = b with r_{1} = D/2 + 2b; here r_{1} = r_{2} + min(a; b), so an edge distance a larger than b is not counted and a smaller than b is an extrapolation of the module. The original model of Igarashi et al. (1985) is also given in the CIDECT design guides; according to secondary sources that were not verified against an original, it assumes a weld that develops the yield strength of the HSS wall, while Design Guide 24 asks only for a weld that carries the required force.')
    else if (two) ctx.note("Bu lông hai phía theo AISC Design Guide 24 Section 5.5 (Eq. 5-14 đến 5-22), đã đối chiếu với tài liệu: mô hình chữ T với khớp dẻo trong nằm trong thành HSS, b' = b − d_{b}/2 + t, a ≤ 1,25b, bản bích uốn theo F_{yp}. Kiểm tra được viết dưới dạng lực kéo cho phép của một bu lông T_{avail}, là chính mô hình đó giải theo lực, giữ tích δα và hệ số c trong mọi công thức (Eq. 5-15 và 5-21 in α thay cho δα, Eq. 5-21 không in c). p = min(W_{p}/n_{1}; s_{1}), và min(W_{p}; 2b) khi mỗi hàng chỉ có một bu lông: giới hạn theo bước bu lông lấy theo Fig. 5-7, giới hạn 2b là giả thiết của module. Tài liệu nền của mô hình (Packer và Henderson, 1997) chưa được đối chiếu.", "Bolts on two sides follow AISC Design Guide 24 Section 5.5 (Eq. 5-14 to 5-22), checked against the guide: T-stub model with the inner hinge inside the HSS wall, b' = b − d_{b}/2 + t, a ≤ 1.25b, plate bending at F_{yp}. The check is written as the available tension of one bolt T_{avail}, which is the same model solved for the load, with the product δα and the factor c kept in every equation (Eq. 5-15 and 5-21 print α for δα and Eq. 5-21 prints no c). p = min(W_{p}/n_{1}; s_{1}), and min(W_{p}; 2b) for a single bolt in a line: the limit to the pitch follows Fig. 5-7, the limit 2b is an assumption of the module. The background reference of the model (Packer and Henderson, 1997) was not read.")
    else ctx.note("Bu lông bốn phía theo AISC Design Guide 24 Section 5.6 (Eq. 5-23 đến 5-27), đã đối chiếu với tài liệu: mô hình thanh treo với b' = b − d_{b}/2, a ≤ 1,25b, bản bích uốn theo F_{yp}; lực kéo chia đều cho các bu lông. Tài liệu lấy p bằng cạnh bản chia cho số bu lông trên cạnh đó, giá trị nhỏ hơn của hai phương; module còn giới hạn p theo bước bu lông thực tế và theo 2b khi một cạnh chỉ có một bu lông (giả thiết của module, thiên về an toàn). Chiều dài hàn của tài liệu là 2(B + H), ở đây trừ phần góc lượn. Theo các nguồn thứ cấp về Willibald, Packer và Puthli (2003), chưa đối chiếu bài báo gốc, thí nghiệm dùng bản dày khoảng 12 đến 16 mm, HSS đến 250 mm, không quá 10 bu lông; ngoài phạm vi đó là ngoại suy.", "Bolts on four sides follow AISC Design Guide 24 Section 5.6 (Eq. 5-23 to 5-27), checked against the guide: hanger model with b' = b − d_{b}/2, a ≤ 1.25b, plate bending at F_{yp}; the tension is shared equally by the bolts. The guide takes p as the plate side divided by the bolts on that side, the smaller of the two directions; the module also limits p to the actual pitch, and to 2b where a side has a single bolt (assumptions of the module, on the safe side). The weld length of the guide is 2(B + H); here the rounded corners are deducted. According to secondary sources on Willibald, Packer and Puthli (2003), not verified against the paper, the tests used plates of about 12 to 16 mm, HSS up to 250 mm and no more than 10 bolts; outside that range the model is extrapolated.")
    if (welded) {
      ctx.note('Cường độ đường hàn theo J2.4 không tăng theo hướng lực, trừ khi người dùng chọn J2.4(a) và V = 0. Section K4 không cho tăng với đường hàn vào HSS chữ nhật; hàn góc một phía quanh đầu HSS chịu kéo lệch tâm tại gốc hàn nên không dùng hệ số tăng là thiên về an toàn.', 'The weld strength of J2.4 is not increased for the direction of load unless J2.4(a) is chosen and V = 0. Section K4 allows no increase for welds to rectangular HSS; a one-sided fillet round an HSS end is loaded eccentrically at its root, so leaving the increase out is the safe choice.')
      if (i.weld.dir === 'YES' && V > 0) ctx.note('Có lực cắt V: đường hàn chịu lực xiên khác nhau trên từng đoạn, hệ số tăng theo hướng lực không được áp dụng.', 'With shear V the segments of the weld are loaded at different angles, so the directional increase is not applied.')
    } else ctx.note('Hàn đối đầu ngấu hoàn toàn: cường độ do thép cơ bản quyết định (Table J2.5), kiểm tra ở mục thành HSS tại đường hàn.', 'Complete penetration groove weld: the base metal governs (Table J2.5); see the check of the HSS wall at the weld.')
    if (two && !all) {
      ctx.note('Bu lông hai phía: chỉ phần phẳng của hai thành kề hàng bu lông (B − 4t mỗi thành, bán kính góc ngoài lấy 2t) được coi là truyền lực. AISC Design Guide 24 Eq. 5-16 lấy 2B cho đường hàn; trừ phần góc lượn là lựa chọn thiên về an toàn của module. Các chiều dài hữu hiệu của K4 chỉ áp dụng cho nhánh và bản hàn vào mặt HSS.', 'Bolts on two sides: only the flats of the two walls next to the bolt lines (B − 4t each, outside corner radius taken as 2t) are counted for load transfer. AISC Design Guide 24 Eq. 5-16 counts 2B for the weld; leaving the corners out is a conservative choice of the module. The effective lengths of K4 apply to branches and plates welded to an HSS face only.')
      if (!sides) ctx.note('Bản bích không nhô ra khỏi hai thành cao H đủ một chân hàn (W_{p} < B + 2w): không hàn góc được trên hai thành đó, đường hàn chỉ có trên hai thành B. Hình vẽ chỉ thể hiện các đường hàn này.', 'The end plate does not project beyond the two walls of height H by one fillet leg (W_{p} < B + 2w): no fillet can be laid on those walls, so the weld exists on the two walls B only. The figures show these welds only.')
    } else if (!round) ctx.note(`Chiều dài hàn lấy theo chu vi ngoài với bán kính góc ngoài 2t. Các chiều dài hữu hiệu của K4 áp dụng cho nhánh và bản hàn vào mặt HSS, không áp dụng cho bản bích đầu thanh.${two ? ' Với bu lông hai phía, AISC Design Guide 24 Eq. 5-16 chỉ tính 2B vì lực tập trung vào hai thành kề hàng bu lông; lựa chọn toàn chu vi nằm ngoài tài liệu và cần được người thiết kế cân nhắc.' : ''}`, `The weld length is the outside perimeter with an outside corner radius of 2t. The effective lengths of K4 apply to branches and plates welded to an HSS face, not to an end plate.${two ? ' With bolts on two sides AISC Design Guide 24 Eq. 5-16 counts 2B only, because the load concentrates in the two walls next to the bolt lines; the whole perimeter option is outside the guide and needs the judgement of the designer.' : ''}`)
    if (C > 0) ctx.note(i.bear ? 'Thanh chịu nén, đầu gia công tì sát: lực nén truyền qua ép mặt (J7); bu lông, bản bích và đường hàn tính với lực kéo bằng 50% lực nén theo J1.4(2)(i); thành HSS được kiểm tra chịu kéo với lực đó (J4.1) và chịu nén với toàn bộ lực nén (J4.4). J1.4(2) cho phép lấy giá trị nhỏ hơn giữa (i) và (ii); (ii) không được tính ở đây.' : 'Thanh chịu nén, đầu không gia công tì sát: đường hàn truyền toàn bộ lực nén vào bản bích, hai bản bích tì trực tiếp lên nhau. Bu lông và bản bích tính với lực kéo bằng 50% lực nén theo J1.4(2)(i), thiên về an toàn.',
      i.bear ? 'Member in compression with ends finished to bear: the compression passes by bearing (J7); bolts, end plates and weld are designed for a tension of 50% of the compression, J1.4(2)(i); the HSS wall is checked in tension for that force (J4.1) and in compression for all of it (J4.4). J1.4(2) allows the lesser of (i) and (ii); (ii) is not evaluated here.' : 'Member in compression with ends not finished to bear: the weld carries all the compression into the end plate and the two end plates bear on each other. Bolts and end plates are designed for a tension of 50% of the compression as in J1.4(2)(i), which is conservative.')
    if (V > 0) ctx.note('Lực cắt V chia đều cho các bu lông, hướng bất kỳ trong mặt phẳng bản bích; ma sát giữa hai bản bích không được kể đến. Kéo và cắt đồng thời của bu lông theo J3.7.', 'The shear V is shared equally by the bolts and may act in any direction in the plane of the end plates; friction between the plates is not counted. Bolt tension with shear follows J3.7.')
    if (hss.Fy > 360 || hss.Fy / hss.Fu > 0.8) ctx.note('Vật liệu HSS nằm ngoài phạm vi các bảng của Chapter K (F_{y} ≤ 360 MPa, F_{y}/F_{u} ≤ 0,8).', 'The HSS material is outside the range of the tables of Chapter K (F_{y} ≤ 360 MPa, F_{y}/F_{u} ≤ 0.8).')
    ctx.note('Chưa kiểm tra: khả năng chịu lực của bản thân thanh HSS (Chapter D, E, G), mô men uốn tại mối nối, mỏi, xé lớp của bản bích theo chiều dày, lực xiết và trượt của bu lông. t của HSS là chiều dày thiết kế (0,93 lần danh nghĩa với ống ERW, B4.2). Bản bích cần phẳng và tiếp xúc kín sau khi hàn.', 'Not checked: the HSS member itself (Chapters D, E and G), bending moment at the splice, fatigue, lamellar tearing of the end plate, bolt pretension and slip. The HSS wall t is the design thickness (0.93 times nominal for ERW tubes, B4.2). The end plates have to be flat and in full contact after welding.')
    return { n, Le }
  },
  figure(input, r, vi) {
    const i = clean(input); const f = F.canvas(760, 360); const g = layoutOf(i); const { chord: hss, plate } = i; const round = g.round; const S = round ? hss.D : hss.H; const Hp = g.Lv; const Wp = g.Lu; const tp = plate.t; const stub = Math.max(0.8 * S, 120)
    const k = fit(2 * (stub + tp) + 120, Math.max(Hp, 1) * 1.25, 330, 290); const v = f.view(190, 172, k)
    for (const m of [-1, 1]) { v.rect(m > 0 ? tp : -tp - stub, -S / 2, stub, S); v.line(m > 0 ? tp : -tp - stub, -S / 2 + hss.t, m > 0 ? tp + stub : -tp, -S / 2 + hss.t); v.line(m > 0 ? tp : -tp - stub, S / 2 - hss.t, m > 0 ? tp + stub : -tp, S / 2 - hss.t); v.rect(m > 0 ? 0 : -tp, -Hp / 2, tp, Hp, F.PLATE) }
    const off = S / 2 + i.b; const d = Number(i.bolt.d)
    for (const m of [-1, 1]) { v.line(-tp - 0.8 * d, m * off, tp + 0.8 * d, m * off, F.BOLT, Math.max(3, d * k)); if (fillet(i)) for (const q of [-1, 1]) v.poly([[q * tp, m * S / 2], [q * (tp + i.weld.w), m * S / 2], [q * tp, m * (S / 2 + i.weld.w)]], F.WELD) }
    v.dimV(tp + stub + 14 / k, -S / 2, S / 2, `${round ? 'D' : 'H'} = ${show(S)}`); v.dimV(-tp - stub - 14 / k, -off, -S / 2, `b = ${show(i.b)}`, -1); v.dimV(-tp - stub - 14 / k, -Hp / 2, -off, `a = ${show(i.a)}`, -1); v.dimH(Hp / 2 + 12 / k, -tp, tp, `t_{p} = ${show(tp)} (×2)`)
    f.text(190, 20, vi ? 'Mặt đứng' : 'Elevation')
    const K = fit(Math.max(Wp, 1) * 1.3, Math.max(Hp, 1) * 1.3, 300, 290); const q = f.view(570, 172, K)
    if (round) { q.circle(0, 0, g.r1, F.PLATE); q.circle(0, 0, hss.D / 2, F.STEEL); q.circle(0, 0, Math.max(hss.D / 2 - hss.t, 0), F.LIGHT) } else { q.rect(-Wp / 2, -Hp / 2, Wp, Hp, F.PLATE); q.rect(-hss.B / 2, -hss.H / 2, hss.B, hss.H); q.rect(-hss.B / 2 + hss.t, -hss.H / 2 + hss.t, Math.max(hss.B - 2 * hss.t, 0), Math.max(hss.H - 2 * hss.t, 0), F.LIGHT) }
    if (fillet(i) && !round) { for (const m of [-1, 1]) q.line(-hss.B / 2, m * hss.H / 2, hss.B / 2, m * hss.H / 2, F.WELD, 3); if (sideFillet(i)) for (const m of [-1, 1]) q.line(m * hss.B / 2, -hss.H / 2, m * hss.B / 2, hss.H / 2, F.WELD, 3) }
    for (const [x, y] of g.points) q.bolt(x, y, d)
    q.dimH(Hp / 2 + 10 / K, -Wp / 2, Wp / 2, round ? `D_{p} = ${show(Wp)}` : `${g.four ? '' : 'W_{p} = '}${show(Wp)}`); q.dimV(Wp / 2 + 10 / K, -Hp / 2, Hp / 2, show(Hp))
    if (!round && g.n1 > 1) q.dimH(-Hp / 2 - 8 / K, -(g.n1 - 1) * g.s1 / 2, -(g.n1 - 1) * g.s1 / 2 + g.s1, `s_{1} = ${show(g.s1)}`, -1)
    f.text(570, 20, vi ? 'Bản bích, nhìn dọc trục thanh' : 'End plate, seen along the member')
    f.text(380, 352, `${round ? `HSS D${show(hss.D)} × ${show(hss.t)}` : `HSS ${show(hss.H)} × ${show(hss.B)} × ${show(hss.t)}`}; ${g.n} M${d}; ${fillet(i) ? `w = ${show(i.weld.w)}${sideFillet(i) ? '' : vi ? ' (hai thành B)' : ' (two walls B)'}` : 'CJP'}`)
    return f
  },
}

/** A field hidden by another choice can be empty: it counts as 0 so that a figure never holds an invalid number. */
const clean = v => (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)
const ring = (D, n = 24) => Array.from({ length: n }, (_, k) => [D / 2 * Math.cos(2 * Math.PI * k / n), D / 2 * Math.sin(2 * Math.PI * k / n)])

/** 3D model: the member runs along x, the plates meet at x = 0; H is vertical, B across. */
export function model3d(input, vi) {
  const i = clean(input); const s = scene(); const g = layoutOf(i); const { chord: hss, plate } = i; const round = g.round; const tp = plate.t; const S = round ? hss.D : Math.max(hss.H, hss.B); const L = Math.max(1.2 * S, 260); const d = Number(i.bolt.d); const mm = show
  // Members first, then the plates, the bolts and the welds.
  for (const m of [-1, 1]) {
    const x0 = m > 0 ? tp : -tp - L
    if (round) prism(s, 'x', ring(hss.D), x0, x0 + L, F.STEEL)
    else { const t = Math.min(hss.t, hss.H / 2, hss.B / 2); for (const z of [-hss.H / 2, hss.H / 2 - t]) s.box(x0, -hss.B / 2, z, L, hss.B, t, F.STEEL); for (const y of [-hss.B / 2, hss.B / 2 - t]) s.box(x0, y, -hss.H / 2 + t, L, t, hss.H - 2 * t, F.STEEL) }
  }
  for (const x of [-tp, 0]) { if (round) prism(s, 'x', ring(2 * g.r1), x, x + tp, F.PLATE); else s.box(x, -g.Lu / 2, -g.Lv / 2, tp, g.Lu, g.Lv, F.PLATE) }
  for (const [y, z] of g.points) bolt3d(s, 'x', y, z, -tp, tp, d)
  if (fillet(i)) for (const x of [-tp, tp]) {
    const line = round ? ring(hss.D) : [[-hss.B / 2, -hss.H / 2], [hss.B / 2, -hss.H / 2], [hss.B / 2, hss.H / 2], [-hss.B / 2, hss.H / 2]]
    // Segments 0 and 2 run along the walls B; the other two exist only where the plate leaves a shelf for them.
    line.forEach(([y, z], k) => { const [y2, z2] = line[(k + 1) % line.length]; if (round || k % 2 === 0 || sideFillet(i)) weld3d(s, [x, y, z], [x, y2, z2]) })
  }
  const top = g.Lv / 2; const side = g.Lu / 2
  s.dim([tp, -side, -top], [tp, -side, top], [0, -170, 0], round ? `D_{p} = ${mm(g.Lv)}` : `${mm(g.Lv)}`)
  if (!round) s.dim([tp, -side, top], [tp, side, top], [0, 0, 70], `${g.four ? '' : 'W_{p} = '}${mm(g.Lu)}`)
  s.dim([tp + L, 0, -(round ? hss.D : hss.H) / 2], [tp + L, 0, (round ? hss.D : hss.H) / 2], [70, 0, 0], `${round ? 'D' : 'H'} = ${mm(round ? hss.D : hss.H)}`)
  s.dim([-tp, side, -top], [tp, side, -top], [0, 60, -40], `2 × ${mm(tp)}`)
  s.legend.push(round ? `HSS D${mm(hss.D)} × ${mm(hss.t)}` : `HSS ${mm(hss.H)} × ${mm(hss.B)} × ${mm(hss.t)}`,
    `${vi ? '2 bản bích' : '2 end plates'} ${round ? `D${mm(2 * g.r1)}` : `${mm(g.Lu)} × ${mm(g.Lv)}`} × ${mm(tp)}, b = ${mm(i.b)}, a = ${mm(i.a)}`,
    `${g.n} M${d} ${i.bolt.grade}${round ? '' : g.four ? (vi ? ', bốn phía' : ', on four sides') : (vi ? ', hai phía' : ', on two sides')}`,
    fillet(i) ? `${sideFillet(i) ? (vi ? 'Đường đỏ: hàn góc quanh chu vi' : 'Red lines: fillet all round') : (vi ? 'Đường đỏ: hàn góc trên hai thành B' : 'Red lines: fillet on the two walls B')} ${mm(i.weld.w)}` : (vi ? 'Hàn đối đầu ngấu hoàn toàn' : 'Complete penetration groove weld'))
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s, view: { az: -55, el: 18 } }]
}
