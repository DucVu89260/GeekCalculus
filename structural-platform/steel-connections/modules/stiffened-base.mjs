/**
 * Column base with stiffeners (ribs welded to the column flange and to the base plate) under N, M and V.
 *
 * Bearing, rod tension, anchorage to concrete, shear transfer and the column welds are those of the moment base of
 * bases.mjs (AISC Design Guide 1, 3rd edition; ACI 318-19 Chapter 17). Design Guide 1 leaves stiffened bases outside its
 * scope (Section 3.2.1: an elastic approach with an established load path, or a yield line approach). The load path used here:
 *
 * - Bearing side: the plate outside the flange is divided by the stiffeners into panels. A panel between two stiffeners
 *   is a plate simply supported on three edges (flange, two stiffeners) with the plate edge free; its largest moment is
 *   α·f_p·a², α from the Lévy series solution for ν = 0.3 (table ALPHA below, reproduced by the tests). The plate outside
 *   the outer stiffener is a cantilever strip from that stiffener. Each of these is an equilibrium moment field, and so is the
 *   cantilever of Design Guide 1 from the column; the smaller moment is used (lower bound theorem for a ductile plate).
 *   Beside the column there are no stiffeners: the overhang n of DG1 is always checked, and the three-edge panel is used
 *   only between the flanges (depth (b_f − t_w)/2), as an alternative to the λn' term of DG1.
 * - Tension side: one rod is carried by 45° cantilever strips to the flange (DG1 4.3.2, only the width that faces the
 *   flange) and to each adjacent stiffener (this calculator's model). The rod force is shared by the strip stiffness
 *   b/e³ and the strength is reached when the stiffest strip yields, so that the moments are compatible (DG1 4.3.2).
 * - Stiffener: cantilever from the column under its share of the bearing pressure or of the rod forces (shear, flexure
 *   with lateral-torsional buckling, interaction), a compression strut on its diagonal (J4.4), local yielding at the
 *   plate (J10.2) and fillet welds (J2.4). The bearing reaction enters the stiffener over l_e = l_b + 2.5t_p (J10.2,
 *   k = t_p), not more than the welded length, so that a short bearing length does not give a load-independent stress.
 */
import { E, context, given, limit, step } from '../engine/core.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { baseForces, columnBase, concrete, factorField, plateBase, rodFields, runBase, shearFields } from './bases.mjs'
import { MODELS, prism, weld } from './models3d.mjs'
const { num, zero, pick, show, fit } = F

/**
 * Largest moment per unit width, M = α·q·a², of a plate with three edges simply supported and the fourth free, under
 * uniform load q. a = length of the free edge, b = depth normal to it; rows are [b/a, α]. Lévy series, ν = 0.3; the moment
 * is at the middle of the free edge, which is the largest principal moment of the plate for b/a ≥ 0.5.
 */
export const ALPHA = [[0.5, 0.0602], [0.6, 0.0748], [0.7, 0.0872], [0.8, 0.0973], [0.9, 0.1054], [1, 0.1117], [1.2, 0.1206], [1.4, 0.1258], [1.6, 0.1289], [1.8, 0.1306], [2, 0.1317], [3, 0.1329]]
/** α by linear interpolation; below b/a = 0.5 the value at 0.5 is kept (safe: α grows with b/a), above 3 it is 0.133. */
export function alphaOf(ratio) {
  if (ratio <= ALPHA[0][0]) return ALPHA[0][1]
  if (ratio > ALPHA[ALPHA.length - 1][0]) return 0.133
  const k = ALPHA.findIndex(([r]) => r >= ratio); const [r0, a0] = ALPHA[k - 1]; const [r1, a1] = ALPHA[k]
  return a0 + (a1 - a0) * (ratio - r0) / (r1 - r0)
}
const SOURCE = 'Timoshenko, Theory of Plates and Shells'
const STRIP = 'DG1 4.3.2'
const MODEL = ['mô hình của bảng tính này', 'model of this calculator']

/** Positions of the stiffeners of one flange across the plate. */
export const ribsOf = i => { const g = Number.isFinite(i.stiff.g) ? i.stiff.g : 0; return i.stiff.layout === 'WEB' ? [0] : i.stiff.layout === 'PAIR' ? [-g / 2, g / 2] : [-g / 2, 0, g / 2] }
const rodsOf = p => Array.from({ length: p.rods }, (_, n) => (n - (p.rods - 1) / 2) * p.s)
const flangeOf = c => (c.shape === 'HSS' ? c.tw : c.tf)

/**
 * Strips that carry one rod at y: to the flange and to the stiffener next to it on each side, where no other rod lies
 * between. Each strip is { e: lever, b: width, rib: position of the stiffener or null }; the flange strip also holds
 * reach: the 45° reach to each side before it is cut at the flange tips.
 */
export function stripsOf(i, y) {
  const { column: c, plate: p, stiff } = i; const f = p.N / 2 - p.edge; const face = f - c.d / 2; const x = face + (c.shape === 'HSS' ? 0 : c.tf / 2)
  const rods = rodsOf(p); const ribs = ribsOf(i); const left = Math.max(-Infinity, ...rods.filter(v => v < y - 1e-9)); const right = Math.min(Infinity, ...rods.filter(v => v > y + 1e-9))
  // Flange strip: 45° each side, not beyond half the spacing to the next rod, and only the part that faces the flange.
  const reach = next => Math.min(x, Number.isFinite(next) ? Math.abs(next - y) / 2 : Infinity); const r1 = reach(left); const r2 = reach(right)
  const out = [{ e: x, b: Math.max(0, Math.min(y + r2, c.bf / 2) - Math.max(y - r1, -c.bf / 2)), rib: null, reach: [r1, r2] }]
  const a = Math.max(-Infinity, ...ribs.filter(v => v < y)); const b = Math.min(Infinity, ...ribs.filter(v => v > y))
  for (const [rib, free] of [[a, left < a], [b, right > b]]) if (Number.isFinite(rib) && free) { const e = Math.abs(y - rib) - stiff.t / 2; out.push({ e, b: Math.min(e, p.edge) + Math.min(e, face), rib }) }
  return out
}

function geometryErrors(i) {
  const { column: c, plate: p, stiff, rod } = i; const out = []; const f = p.N / 2 - p.edge; const ls = (p.N - c.d) / 2; const ribs = ribsOf(i); const rods = rodsOf(p)
  if (f <= 0 || f - c.d / 2 < rod.d / 2) out.push('plate.edge')
  if ((p.rods - 1) * p.s >= p.B) out.push('plate.s')
  if (p.N < c.d || ls <= stiff.c) out.push('plate.N')
  if (p.B < c.bf) out.push('plate.B')
  if (i.conc.N < p.N) out.push('conc.N')
  if (i.conc.B < p.B) out.push('conc.B')
  if (stiff.h <= stiff.c) out.push('stiff.h')
  if (stiff.ht > stiff.h) out.push('stiff.ht')
  if (stiff.layout !== 'WEB' && (stiff.g / 2 + stiff.t / 2 > c.bf / 2 || stiff.g / (stiff.layout === 'PAIR' ? 1 : 2) <= stiff.t)) out.push('stiff.g')
  // A rod cannot pass through a stiffener.
  const hit = ribs.filter(r => rods.some(y => Math.abs(y - r) - stiff.t / 2 < rod.d / 2))
  if (hit.some(r => r !== 0)) out.push('stiff.g'); if (hit.includes(0)) out.push('stiff.layout')
  return [...new Set(out)]
}

const DROP = new Set(['plateBearing', 'plateTension'])
const per = 'N·mm/mm'
const name = (vi, en) => [`Sườn: ${vi}`, `Stiffener: ${en}`]

function run(ctx, i, load) {
  const { column: c, plate: p, conc, stiff, rod } = i; const hss = c.shape === 'HSS'; const tfc = flangeOf(c)
  // Bearing, rods, anchorage, shear transfer and column welds: the moment base, without its plate bending checks.
  const sub = context({ method: ctx.method, edition: ctx.edition }); const base = runBase(sub, i, load, false)
  for (const k of sub.checks) if (!DROP.has(k.id)) ctx.checks.push(k)
  ctx.detail.push(...sub.detail); for (const n of sub.notes) ctx.note(...n)
  ctx.note('Design Guide 1 không có công thức cho bản đế có sườn (DG1 3.2.1: ngoài phạm vi, gợi ý dùng cách tính đàn hồi với đường truyền lực xác định hoặc đường chảy dẻo). Ở đây: ứng suất ép mặt và lực neo theo DG1 4.3 (bản đế cứng, ứng suất đều); bản đế chia thành các ô bản kê lên cánh cột và sườn; sườn tính như công xôn ngàm vào cột và thanh chống chéo chịu nén.', 'Design Guide 1 gives no formula for stiffened base plates (DG1 3.2.1: outside its scope, it suggests an elastic approach with an established load path or yield lines). Used here: bearing stress and rod forces to DG1 4.3 (rigid plate, uniform stress); the plate divided into panels supported on the column flange and the stiffeners; each stiffener as a cantilever from the column and as a diagonal compression strut.')
  if (base.kind === undefined) return base
  const f = p.N / 2 - p.edge; const C = -load.N; const M = Math.abs(load.M ?? 0); const ratio = Math.max(1, Math.min(2, conc.N / p.N, conc.B / p.B))
  const z = baseForces(ctx, { N: p.N, B: p.B, f, fc: conc.fc, ratio }, C, M); const fp = z.fp; const Y = z.Y
  const ls = (p.N - c.d) / 2; const ts = stiff.t; const ribs = ribsOf(i); const web = stiff.layout === 'WEB'; const yOut = web ? 0 : stiff.g / 2
  const a1 = web ? 0 : (stiff.layout === 'PAIR' ? stiff.g : stiff.g / 2) - ts; const c1 = p.B / 2 - yOut - ts / 2
  const mn = label => limit(label, p.Fy * p.t ** 2 / 4, 0.9, per, 'F11.1', [step('m_{n}', 'F_{y}t_{p}^{2}/4', '[Fy] · [t]^{2} / 4', { Fy: p.Fy, t: p.t }, p.Fy * p.t ** 2 / 4, per, 'Eq. F11-1')])
  const lsStep = step('l_{s}', '(N − d)/2', '([N] − [d]) / 2', { N: p.N, d: c.d }, ls, 'mm')

  // ---- base plate at the bearing side ----
  if (fp > 0) {
    const m = (p.N - 0.95 * c.d) / 2; const full = Y >= m; const Mdg = full ? fp * m * m / 2 : fp * Y * (m - Y / 2)
    const dg = [step('m', '(N − 0.95d)/2', '([N] − 0.95 · [d]) / 2', { N: p.N, d: c.d }, m, 'mm', 'DG1 Eq. 4-10'), full ? step('M_{2}', 'f_{p}m^{2}/2', '[f] · [m]^{2} / 2', { f: fp, m }, Mdg, per, 'DG1 Eq. 4-47') : step('M_{2}', 'f_{p}Y(m − Y/2)', '[f] · [Y] · ([m] − [Y] / 2)', { f: fp, Y, m }, Mdg, per, 'DG1 Eq. 4-48')]
    const least = (a, b) => step('M_{pl}', 'min(M_{1}; M_{2})', 'min([a] ; [b])', { a, b }, Math.min(a, b), per)
    const fpStep = given('f_{p}', fp, 'MPa', z.kind === 'LOW' ? 'DG1 Eq. 4-44' : 'DG1 Eq. 4-3')
    const panel = (a, b) => { const r = b / a; const al = alphaOf(r); const M1 = al * fp * a * a; return { M1, steps: [step('b/a', '', '[b] / [a]', { b, a }, r), given('α', al, '', SOURCE, ['bản kê ba cạnh, một cạnh tự do', 'three edges supported, one free']), step('M_{1}', 'α·f_{p}a^{2}', '[al] · [f] · [a]^{2}', { al, f: fp, a }, M1, per, SOURCE)] } }
    if (!web) {
      const q = panel(a1, ls)
      ctx.check('plateInner', 'base', mn(['Bản đế phía ép mặt: ô bản giữa hai sườn, trên đơn vị bề rộng', 'Base plate at the bearing side: panel between two stiffeners, per unit width']), Math.min(q.M1, Mdg),
        [...z.steps, fpStep, step('a', stiff.layout === 'PAIR' ? 'g_{s} − t_{s}' : 'g_{s}/2 − t_{s}', stiff.layout === 'PAIR' ? '[g] − [t]' : '[g] / 2 − [t]', { g: stiff.g, t: ts }, a1, 'mm'), { ...lsStep, label: 'b' }, ...q.steps, ...dg, least(q.M1, Mdg)])
    }
    if (c1 > 0) {
      const M1 = fp * c1 * c1 / 2
      ctx.check('plateOuter', 'base', mn(['Bản đế phía ép mặt: phần ngoài sườn biên, trên đơn vị bề rộng', 'Base plate at the bearing side: outside the outer stiffener, per unit width']), Math.min(M1, Mdg),
        [...z.steps, fpStep, step('c_{1}', web ? 'B/2 − t_{s}/2' : 'B/2 − g_{s}/2 − t_{s}/2', '[B] / 2 − [y] − [t] / 2', { B: p.B, y: yOut, t: ts }, c1, 'mm'), step('M_{1}', 'f_{p}c_{1}^{2}/2', '[f] · [c]^{2} / 2', { f: fp, c: c1 }, M1, per, ['công xôn từ sườn', 'cantilever from the stiffener']), ...dg, least(M1, Mdg)])
    }
    if (Y > ls + tfc) {
      // Beside the column there is no stiffener: the overhang n of DG1 is always checked. Between the flanges of an I shape
      // the plate is held on the web and both flanges: the three-edge panel or the λn' cantilever of DG1, the smaller.
      const n = Math.max(0, (p.B - (hss ? 0.95 : 0.8) * c.bf) / 2); const M2 = fp * n * n / 2
      const steps = [step('n', hss ? '(B − 0.95b)/2' : '(B − 0.8b_{f})/2', `max(0 ; ([B] − ${hss ? '0.95' : '0.8'} · [b]) / 2)`, { B: p.B, b: c.bf }, n, 'mm', 'DG1 Eq. 4-11'), step('M_{2}', 'f_{p}n^{2}/2', '[f] · [n]^{2} / 2', { f: fp, n }, M2, per, 'DG1 Eq. 4-47')]
      if (hss) ctx.check('plateSide', 'base', mn(['Bản đế phía ép mặt: phần bên hông cột, trên đơn vị bề rộng', 'Base plate at the bearing side: beside the column, per unit width']), M2, [...z.steps, fpStep, ...steps])
      else {
        const X = Math.min(1, 4 * c.d * c.bf / (c.d + c.bf) ** 2 * fp / z.fpmax); const ln = (M === 0 ? Math.min(1, 2 * Math.sqrt(X) / (1 + Math.sqrt(1 - X))) : 1) * Math.sqrt(c.d * c.bf) / 4; const M3 = fp * ln * ln / 2
        const a = c.d - 2 * c.tf; const b = (c.bf - c.tw) / 2; const q = panel(a, b); const Mi = Math.min(q.M1, M3); const Ms = Math.max(M2, Mi)
        ctx.check('plateSide', 'base', mn(['Bản đế phía ép mặt: phần bên hông cột và ô bản giữa hai cánh cột, trên đơn vị bề rộng', 'Base plate at the bearing side: beside the column and between its flanges, per unit width']), Ms,
          [...z.steps, fpStep, ...steps, step('a', 'd − 2t_{f}', '[d] − 2 · [t]', { d: c.d, t: c.tf }, a, 'mm'), step('b', '(b_{f} − t_{w})/2', '([b] − [t]) / 2', { b: c.bf, t: c.tw }, b, 'mm', ['ô bản chỉ đến mép cánh cột', 'the panel ends at the flange tips']), ...q.steps,
            M === 0 ? step("λn'", '2√X/(1 + √(1 − X))·√(db_{f})/4', 'min(1 ; 2 · √([X]) / (1 + √(1 − [X]))) · √([d] · [b]) / 4', { X, d: c.d, b: c.bf }, ln, 'mm', 'DG1 Eq. 4-12') : step("λn'", '√(db_{f})/4, λ = 1', '√([d] · [b]) / 4', { d: c.d, b: c.bf }, ln, 'mm', 'DG1 Eq. 4-12'),
            step('M_{3}', "f_{p}(λn')^{2}/2", '[f] · [l]^{2} / 2', { f: fp, l: ln }, M3, per, 'DG1 Eq. 4-9'), step('M_{pl}', 'max(M_{2}; min(M_{1}; M_{3}))', 'max([a] ; min([b] ; [c]))', { a: M2, b: q.M1, c: M3 }, Ms, per)])
      }
    }
  }

  // ---- base plate at the tension rods ----
  const T = z.T[0]; const ru = T / p.rods; const face = f - c.d / 2; const mp = p.Fy * p.t ** 2 / 4
  const pulls = new Map(ribs.map(r => [r, { n: 0, b: Infinity }]))
  if (T > 0) {
    // The rod force is shared by the strip stiffness b/e³ (cantilevers of equal thickness); the stiffest strip, that of the shortest lever, yields first.
    const all = rodsOf(p).reverse().map(y => { const strips = stripsOf(i, y); const live = strips.filter(q => q.b > 0); const em = Math.min(...live.map(q => q.e)); return { y, strips, live, em, k: live.reduce((s, q) => s + q.b / q.e * (em / q.e) ** 2, 0) } })
    for (const r of all) for (const q of r.strips) if (q.rib !== null) { const hit = pulls.get(q.rib); hit.n += 1; hit.b = Math.min(hit.b, q.b) }
    const worst = all.reduce((a, b) => (b.k < a.k - 1e-12 ? b : a)); const steps = [step('r_{t}', 'T/n_{b}', '[T] / [n]', { T, n: p.rods }, ru, 'kN'), step('m_{n}', 'F_{y}t_{p}^{2}/4', '[Fy] · [t]^{2} / 4', { Fy: p.Fy, t: p.t }, mp, per, 'Eq. F11-1'), given('a_{e}', p.edge, 'mm', '', ['từ tâm neo đến mép bản đế', 'rod centre to plate edge'])]
    const title = ['Bản đế tại một neo kéo: các dải 45° tới cánh cột và sườn, chia lực theo độ cứng', 'Base plate at one tension rod: 45° strips to the flange and the stiffeners, sharing by stiffness']
    if (!worst.live.length) ctx.review('plateTension', 'base', title, ['Có neo nằm ngoài mép cánh cột và không kề sườn nào: không có dải bản nào truyền lực neo tới cột. Hãy dời neo hoặc thêm sườn cạnh neo.', 'A rod lies beyond the flange tip with no stiffener next to it: no plate strip carries its force to the column. Move the rod or add a stiffener beside it.'])
    else {
      const vars = { m: mp, em: worst.em }
      worst.strips.forEach((q, n) => {
        if (q.rib === null) steps.push(step('x', hss ? 'f − d/2' : 'f − d/2 + t_{f}/2', '[f] − [d] / 2 + [t] / 2', { f, d: c.d, t: hss ? 0 : c.tf }, q.e, 'mm', 'DG1 Eq. 4-61'), given('y_{r}', worst.y, 'mm', '', ['vị trí neo tính từ trục bụng cột', 'rod position from the web axis']),
          given('r_{1}', q.reach[0], 'mm', STRIP, ['tầm 45° về một phía: min(x; nửa khoảng cách tới neo kề)', '45° reach to one side: min(x; half the spacing to the next rod)']), given('r_{2}', q.reach[1], 'mm', STRIP, ['tầm 45° về phía kia', '45° reach to the other side']),
          step('b_{0}', 'min(y_{r} + r_{2}; b_{f}/2) − max(y_{r} − r_{1}; −b_{f}/2) ≥ 0', 'max(0 ; min([y] + [q] ; [h]) − max([y] − [p] ; 0 − [h]))', { y: worst.y, p: q.reach[0], q: q.reach[1], h: c.bf / 2 }, q.b, 'mm', STRIP))
        else steps.push(step(`e_{${n}}`, '|y_{r} − y_{s}| − t_{s}/2', '[y] − [t] / 2', { y: Math.abs(worst.y - q.rib), t: ts }, q.e, 'mm', MODEL), step(`b_{${n}}`, `min(e_{${n}}; a_{e}) + min(e_{${n}}; f − d/2)`, 'min([e] ; [a]) + min([e] ; [c])', { e: q.e, a: p.edge, c: face }, q.b, 'mm', MODEL))
      })
      const used = worst.strips.map((q, n) => ({ q, n })).filter(v => v.q.b > 0); for (const { q, n } of used) { vars[`b${n}`] = q.b; vars[`e${n}`] = q.e }
      const Rn = mp * worst.k
      steps.push(given('e_{min}', worst.em, 'mm', MODEL, ['cánh tay đòn ngắn nhất: dải cứng nhất chảy dẻo trước', 'shortest lever: the stiffest strip yields first']),
        step('R_{n}', `m_{n}(${used.map(({ q, n }) => (q.rib === null ? '(b_{0}/x)(e_{min}/x)^{2}' : `(b_{${n}}/e_{${n}})(e_{min}/e_{${n}})^{2}`)).join(' + ')})`, `[m] · (${used.map(({ n }) => `[b${n}] / [e${n}] · ([em] / [e${n}])^{2}`).join(' + ')})`, vars, Rn, 'kN', MODEL))
      ctx.check('plateTension', 'base', limit(title, Rn, 0.9, 'kN', 'F11.1', steps), ru, z.steps)
    }
  }

  // ---- stiffener ----
  const he = stiff.h - stiff.c; const Ld = Math.hypot(ls, stiff.h)
  // Bearing share: half of each panel beside the stiffener; outside the outer stiffener not more than its own length (45°).
  const outer = Math.min(Math.max(c1, 0), ls); const widths = web ? [[outer, outer]] : stiff.layout === 'PAIR' ? [[a1 / 2, outer]] : [[a1 / 2, outer], [a1 / 2, a1 / 2]]
  const [wa, wb] = widths.reduce((a, b) => (b[0] + b[1] > a[0] + a[1] ? b : a)); const bs = wa + wb + ts
  const lp = ls - stiff.c; const lb = Math.min(Y, ls); const le = Math.min(lb + 2.5 * p.t, lp); const Rs = fp > 0 ? fp * bs * lb : 0; const es = ls - lb / 2; const Mc = Rs * es
  const pull = [...pulls.values()].reduce((a, b) => (b.n > a.n || (b.n === a.n && b.b < a.b) ? b : a)); const Vt = T > 0 ? pull.n * ru : 0; const Mt = Vt * face; const Ht = Vt * face / stiff.h; const fxt = Ht / (2 * lp)
  const bearing = Rs > 0 ? [given('f_{p}', fp, 'MPa', z.kind === 'LOW' ? 'DG1 Eq. 4-44' : 'DG1 Eq. 4-3'), step('b_{s}', ['b_{1} + b_{2} + t_{s}; mỗi phía: nửa ô bản, hoặc min(c_{1}; l_{s}) ở phía ngoài', 'b_{1} + b_{2} + t_{s}; each side: half the panel, or min(c_{1}; l_{s}) on the outside'], '[a] + [b] + [t]', { a: wa, b: wb, t: ts }, bs, 'mm'), lsStep,
    step('l_{b}', 'min(Y; l_{s})', 'min([Y] ; [l])', { Y, l: ls }, lb, 'mm'), step('R_{s}', 'f_{p}b_{s}l_{b}', '[f] · [b] · [l]', { f: fp, b: bs, l: lb }, Rs, 'kN')] : []
  // The reaction enters the stiffener through the plate over l_b and a 2.5:1 spread in the plate thickness, on the side away from the plate edge (as Eq. J10-3 with k = t_p).
  const spread = step('l_{e}', 'min(l_{b} + 2.5t_{p}; l_{s} − c)', 'min([b] + 2.5 · [t] ; [l] − [c])', { b: lb, t: p.t, l: ls, c: stiff.c }, le, 'mm', 'J10.2')
  const tension = Vt > 0 ? [step('V_{t}', 'n·r_{t}', '[n] · [r]', { n: pull.n, r: ru }, Vt, 'kN', ['lực của các neo kề sườn', 'rods next to the stiffener'])] : []
  if (Rs > 0 || Vt > 0) {
    const V = Math.max(Rs, Vt); const Mr = Math.max(Mc, Mt); const heStep = step('h_{e}', 'h_{s} − c', '[h] − [c]', { h: stiff.h, c: stiff.c }, he, 'mm')
    const moments = [...(Rs > 0 ? [step('M_{c}', 'R_{s}(l_{s} − l_{b}/2)', '[R] · ([l] − [b] / 2)', { R: Rs, l: ls, b: lb }, Mc, 'kN·m')] : []), ...(Vt > 0 ? [step('M_{t}', 'V_{t}(f − d/2)', '[V] · ([f] − [d] / 2)', { V: Vt, f, d: c.d }, Mt, 'kN·m')] : [])]
    const sy = P.shearYield({ Agv: ts * he, Fy: stiff.Fy }, name('chảy dẻo do cắt tại mặt cột', 'shear yielding at the column face'))
    const my = P.plateFlexure({ t: ts, d: he, Fy: stiff.Fy, Lb: ls, Cb: 1 }, name('uốn tại mặt cột', 'flexure at the column face'))
    ctx.check('ribShear', 'plate', sy, V, [...bearing, ...tension, heStep])
    ctx.check('ribRupture', 'plate', P.shearRupture({ Anv: ts * he, Fu: stiff.Fu }, name('phá hoại do cắt tại mặt cột', 'shear rupture at the column face')), V, [...bearing, ...tension, heStep])
    ctx.check('ribFlexure', 'plate', my, Mr, [...bearing, ...tension, ...moments, heStep])
    const Vc = ctx.available(sy.Rn, sy.phi); const Ma = ctx.available(my.Rn, my.phi); const side = (Rs / Vc) ** 2 + (Mc / Ma) ** 2 >= (Vt / Vc) ** 2 + (Mt / Ma) ** 2 ? [Rs, Mc] : [Vt, Mt]
    P.shearBending(ctx, 'ribInteraction', 'plate', { V: side[0], Vc, M: side[1], Mc: Ma }, name('cắt và uốn đồng thời', 'combined shear and bending'))
    if (Rs > 0) {
      const Cs = Rs * Ld / stiff.h; const ws = le * stiff.h / Ld
      ctx.check('ribStrut', 'plate', P.compression({ t: ts, width: ws, L: Ld, K: 0.65, Fy: stiff.Fy }, name('thanh chống chéo chịu nén', 'diagonal strut in compression')), Cs,
        [...bearing, spread, step('L_{d}', '√(l_{s}^{2} + h_{s}^{2})', '√([l]^{2} + [h]^{2})', { l: ls, h: stiff.h }, Ld, 'mm'), step('C_{s}', 'R_{s}L_{d}/h_{s}', '[R] · [L] / [h]', { R: Rs, L: Ld, h: stiff.h }, Cs, 'kN'), step('w_{s}', 'l_{e}h_{s}/L_{d}', '[l] · [h] / [L]', { l: le, h: stiff.h, L: Ld }, ws, 'mm'), given('K', 0.65, '', 'Table C-A-7.1', ['hai đầu hàn vào cột và bản đế', 'both ends welded, to the column and to the base plate'])])
      ctx.check('ribYield', 'plate', limit(name('chảy dẻo cục bộ tại bản đế', 'local yielding at the base plate'), stiff.Fy * ts * le, 1, 'kN', 'J10.2', [step('R_{n}', 'F_{y}t_{s}l_{e}', '[Fy] · [t] · [l]', { Fy: stiff.Fy, t: ts, l: le }, stiff.Fy * ts * le, 'kN', 'Eq. J10-3')]), Rs, [...bearing, spread])
    }
    // Fillets to the column: two lines of length h_e under V and M, elastic.
    const lineC = (Vx, Mx) => Math.hypot(Vx / (2 * he), 3 * Mx / he ** 2); const [Vw, Mw] = lineC(Rs, Mc) >= lineC(Vt, Mt) ? [Rs, Mc] : [Vt, Mt]; const fc = lineC(Vw, Mw)
    const weldC = [...bearing, ...tension, ...moments, heStep, step('f_{v}', 'V/(2h_{e})', '[V] / (2 · [h])', { V: Vw, h: he }, Vw / (2 * he), 'N/mm'), step('f_{m}', '3M/h_{e}^{2}', '3 · [M] / [h]^{2}', { M: Mw, h: he }, 3 * Mw / he ** 2, 'N/mm', ['mô đun chống uốn đàn hồi của hai đường hàn dài h_{e}: S = h_{e}^{2}/3', 'elastic section modulus of the two weld lines of length h_{e}: S = h_{e}^{2}/3']), step('f_{r}', '√(f_{v}^{2} + f_{m}^{2})', '√([a]^{2} + [b]^{2})', { a: Vw / (2 * he), b: 3 * Mw / he ** 2 }, fc, 'N/mm')]
    ctx.check('ribWeldColumn', 'welds', W.filletUnit({ w: stiff.wc, Fexx: i.weld.Fexx }, ['Hàn sườn vào cánh cột, hai phía, trên đơn vị chiều dài mỗi đường', 'Stiffener to column fillets, both sides, per unit length of one line']), fc, weldC)
    // Fillets to the plate: the bearing reaction over l_e with the horizontal force of the strut, or the rod forces with the horizontal force that balances their moment.
    const fit = Boolean(stiff.fit); const fz = Rs > 0 && !fit ? Rs / (2 * le) : 0; const H = Rs * ls / stiff.h; const fx = H / (2 * lp); const fb = Math.hypot(fz, fx); const ft = Vt > 0 ? Vt / (2 * pull.b) : 0; const ftr = Math.hypot(ft, fxt); const fpl = Math.max(fb, ftr)
    const weldP = [...(Rs > 0 ? [...bearing, spread, fit ? given('f_{z}', 0, 'N/mm', 'J7', ['lực nén truyền bằng tiếp xúc', 'compression passes by contact']) : step('f_{z}', 'R_{s}/(2l_{e})', '[R] / (2 · [l])', { R: Rs, l: le }, fz, 'N/mm'), step('H', 'R_{s}l_{s}/h_{s}', '[R] · [l] / [h]', { R: Rs, l: ls, h: stiff.h }, H, 'kN', ['thành phần ngang của thanh chống', 'horizontal component of the strut']), step('f_{x}', 'H/(2(l_{s} − c))', '[H] / (2 · ([l] − [c]))', { H, l: ls, c: stiff.c }, fx, 'N/mm'), step('f_{c}', '√(f_{z}^{2} + f_{x}^{2})', '√([a]^{2} + [b]^{2})', { a: fz, b: fx }, fb, 'N/mm')] : []),
      ...(Vt > 0 ? [...tension, step('f_{t}', 'V_{t}/(2b)', '[V] / (2 · [b])', { V: Vt, b: pull.b }, ft, 'N/mm', ['trên bề rộng dải 45° tại sườn', 'over the width of the 45° strip at the stiffener']), step('H_{t}', 'V_{t}(f − d/2)/h_{s}', '[V] · ([f] − [d] / 2) / [h]', { V: Vt, f, d: c.d, h: stiff.h }, Ht, 'kN', ['lực ngang cân bằng mô men của lực neo', 'horizontal force balancing the moment of the rod forces']), step('f_{xt}', 'H_{t}/(2(l_{s} − c))', '[H] / (2 · ([l] − [c]))', { H: Ht, l: ls, c: stiff.c }, fxt, 'N/mm'), step('f_{tr}', '√(f_{t}^{2} + f_{xt}^{2})', '√([a]^{2} + [b]^{2})', { a: ft, b: fxt }, ftr, 'N/mm')] : []), step('f_{r}', 'max(f_{c}; f_{tr})', 'max([a] ; [b])', { a: fb, b: ftr }, fpl, 'N/mm')]
    ctx.check('ribWeldPlate', 'welds', W.filletUnit({ w: stiff.wp, Fexx: i.weld.Fexx }, ['Hàn sườn vào bản đế, hai phía, trên đơn vị chiều dài mỗi đường', 'Stiffener to base plate fillets, both sides, per unit length of one line']), fpl, weldP)
    if (Rs > 0 && fit) ctx.check('ribBearing', 'plate', P.pinBearing({ Fy: Math.min(stiff.Fy, p.Fy), A: ts * le }, name('ép mặt tiếp xúc lên bản đế', 'contact bearing on the base plate')), Rs, [...bearing, spread, step('A_{pb}', 't_{s}l_{e}', '[t] · [l]', { t: ts, l: le }, ts * le, 'mm²', 'J7')])
    // Base metal of the stiffener beside its welds: the shear components only. The normal ones are the flexure, strut, yielding and bearing checks above.
    const sv = V / (2 * he); const twice = 2 * Math.max(sv, fx, fxt)
    ctx.check('ribBase', 'plate', W.weldBase({ t: ts, Fu: stiff.Fu, L: 1 }, name('phá hoại do cắt dọc hai đường hàn, trên đơn vị chiều dài', 'shear rupture along the two welds, per unit length')), twice, [step('f_{v}', 'max(R_{s}; V_{t})/(2h_{e})', '[V] / (2 · [h])', { V, h: he }, sv, 'N/mm'), step('2f', '2·max(f_{v}; f_{x}; f_{xt})', '2 · max([a] ; [b] ; [c])', { a: sv, b: fx, c: fxt }, twice, 'N/mm', ['lực cắt dọc hai đường hàn, tại cột hoặc tại bản đế', 'shear along the two welds, at the column or at the base plate'])])
  }
  W.filletRules(ctx, 'ribWeldColumn', ['Hàn sườn vào cột', 'Stiffener to column weld'], { w: stiff.wc, thinner: Math.min(ts, tfc), length: he })
  W.filletRules(ctx, 'ribWeldPlate', ['Hàn sườn vào bản đế', 'Stiffener to base plate weld'], { w: stiff.wp, thinner: Math.min(ts, p.t), length: ls - stiff.c })
  const clear = Math.min(f - c.d / 2, ...rodsOf(p).flatMap(y => ribs.map(r => Math.abs(y - r) - ts / 2)))
  ctx.rule('rodClear', ['Tâm neo đến mặt sườn và mặt cánh cột ≥ d_{a} (chỗ cho đai ốc)', 'Rod centre to the stiffener and flange faces ≥ d_{a} (room for the nut)'], clear, rod.d, 'min', '')
  ctx.rule('ribSlender', ['Độ mảnh sườn l_{s}/t_{s} ≤ 0,45√(E/F_{y})', 'Stiffener slenderness l_{s}/t_{s} ≤ 0.45√(E/F_{y})'], ls / ts, 0.45 * Math.sqrt(E / stiff.Fy), 'max', 'Table B4.1a', '')
  ctx.note('Mô men ô bản kê ba cạnh (một cạnh tự do) lấy theo lời giải chuỗi Lévy với ν = 0,3; hệ số α do bảng tính này tính lại từ chuỗi và đối chiếu với các giá trị quen thuộc 0,060; 0,112; 0,133 của Timoshenko và Woinowsky-Krieger, Theory of Plates and Shells (nguồn thứ cấp). Tải đều trên cả ô dù vùng ép mặt Y ngắn hơn. Mô men này và mô men công xôn theo DG1 đều là trường mô men cân bằng nên lấy giá trị nhỏ hơn, so với F_{y}t_{p}^{2}/4.', 'Moments of the panels supported on three edges (one edge free) follow the Lévy series solution for ν = 0.3; the coefficients α are computed from the series by this calculator and compared with the familiar values 0.060, 0.112 and 0.133 of Timoshenko and Woinowsky-Krieger, Theory of Plates and Shells (secondary source). The uniform load is on the whole panel even where the bearing length Y is shorter. This moment and the cantilever moment of DG1 are both equilibrium moment fields, so the smaller is used, against F_{y}t_{p}^{2}/4.')
  if (!hss) ctx.note("Bên hông cột không có sườn: phần bản vươn ngoài cánh cột luôn kiểm tra theo công xôn n của DG1 (Eq. 4-11). Ô bản kê ba cạnh chỉ dùng giữa hai cánh cột, sâu (b_{f} − t_{w})/2, thay cho λn' của DG1 (Eq. 4-12) khi nhỏ hơn; khi có mô men lấy λ = 1 (DG1: thiên về an toàn).", "Beside the column there are no stiffeners: the plate beyond the flanges is always checked as the cantilever n of DG1 (Eq. 4-11). The three-edge panel is used only between the flanges, with depth (b_{f} − t_{w})/2, in place of λn' of DG1 (Eq. 4-12) where it is smaller; with a moment λ = 1 is used (DG1: conservative).")
  ctx.note('Phía neo kéo: mỗi neo truyền lực qua các dải công xôn 45° tới cánh cột (DG1 4.3.2, chỉ tính bề rộng đối diện cánh cột) và tới sườn kề bên (mô hình của bảng tính này, không có trong DG1). Lực neo chia cho các dải theo độ cứng b/e^{3}; sức kháng đạt khi dải cứng nhất chảy dẻo, để mô men phù hợp điều kiện tương thích biến dạng mà DG1 4.3.2 yêu cầu. Tổng sức kháng dẻo của các dải (lớn hơn) không được dùng. Sườn và đường hàn của nó được tính với toàn bộ lực của các neo kề bên.', 'Tension side: each rod is carried by 45° cantilever strips to the flange (DG1 4.3.2, only the width that faces the flange) and to the stiffeners next to it (model of this calculator, not in DG1). The rod force is shared by the strip stiffness b/e^{3}; the strength is reached when the stiffest strip yields, so that the moments agree with the deformation compatibility asked by DG1 4.3.2. The sum of the plastic strip strengths (larger) is not used. The stiffener and its welds are designed for the whole force of the rods next to it.')
  ctx.note('Sườn chạy từ mặt cánh cột đến mép bản đế, l_{s} = (N − d)/2. Sườn nhận ứng suất ép mặt trên nửa ô bản mỗi phía; không kể phần lực truyền thẳng vào cánh cột. Phản lực R_{s} vào sườn trên chiều dài l_{e} = l_{b} + 2,5t_{p}, không quá chiều dài hàn l_{s} − c: giả thiết lan truyền 2,5:1 qua chiều dày bản đế về phía cột, như AISC 360-10 J10.2 (Eq. J10-3) với k = t_{p}. Chiều dài này dùng cho thanh chống, chảy dẻo cục bộ, đường hàn và ép mặt tiếp xúc. Lực nén truyền qua đường hàn, trừ khi chọn sườn gia công tì sát (AISC 360-10 J7). Phía neo kéo, đường hàn vào bản đế chịu thêm lực ngang H_{t} = V_{t}(f − d/2)/h_{s}.', 'The stiffeners run from the flange face to the plate edge, l_{s} = (N − d)/2. A stiffener takes the bearing stress on half the panel on each side; the part that goes straight to the flange is not counted. The reaction R_{s} enters the stiffener over l_{e} = l_{b} + 2.5t_{p}, not more than the welded length l_{s} − c: a 2.5:1 spread through the plate thickness towards the column is assumed, as in AISC 360-10 J10.2 (Eq. J10-3) with k = t_{p}. This length is used for the strut, local yielding, the welds and contact bearing. The compression passes through the welds, unless the stiffener is finished to bear (AISC 360-10 J7). At the tension rods the plate welds also carry the horizontal force H_{t} = V_{t}(f − d/2)/h_{s}.')
  ctx.note(hss ? 'Chưa kiểm tra: thành cột hộp chịu lực ngang cục bộ của sườn (AISC 360-10 K1). Nên đặt sườn gần góc hộp.' : 'Chưa kiểm tra: cánh và bụng cột chịu lực ngang cục bộ của sườn (AISC 360-10 J10). Nên đặt sườn thẳng hàng với bụng cột hoặc bố trí sườn ngang trong cột.', hss ? 'Not checked: the HSS wall under the local horizontal forces of the stiffeners (AISC 360-10 K1). Place the stiffeners near the corners of the HSS.' : 'Not checked: the column flange and web under the local horizontal forces of the stiffeners (AISC 360-10 J10). Place a stiffener in line with the web, or provide transverse stiffeners in the column.')
  ctx.note('Chưa kiểm tra: khoảng hở lắp vòng đệm và cờ lê cạnh sườn, uốn hai phương, sườn theo phương B.', 'Not checked: washer and wrench clearance beside the stiffeners, biaxial bending, stiffeners along B.')
  return { ...base, ls }
}

function figure(i, r, vi) {
  const f = F.canvas(760, 390); const { column: c, plate: p, conc, stiff } = i; const hss = c.shape === 'HSS'; const tf = flangeOf(c); const ls = (p.N - c.d) / 2; const e = p.N / 2 - p.edge; const y1 = p.t + conc.grout
  // Elevation. The embedment is drawn to scale up to 500 mm; a longer rod is cut short with a break mark and keeps its true h_ef in the label.
  const w = Math.min(conc.N, p.N * 1.5) / 2; const up = Math.max(stiff.h * 1.25, 0.4 * c.d); const hef = Math.min(i.rod.hef, 500); const cut = i.rod.hef > hef; const k = fit(2 * w, up + y1 + hef + 60, 350, 290); const v = f.view(205, 40 + up * k, k)
  v.rect(-w, y1, 2 * w, hef + 60, F.CONCRETE); if (conc.grout > 0) v.rect(-p.N / 2, p.t, p.N, conc.grout, '#f3efe4')
  v.rect(-c.d / 2, -up, c.d, up, F.LIGHT); v.rect(-c.d / 2, -up, tf, up); v.rect(c.d / 2 - tf, -up, tf, up); v.rect(-p.N / 2, 0, p.N, p.t, F.PLATE)
  for (const s of [-1, 1]) {
    v.poly([[s * (c.d / 2 + stiff.c), 0], [s * p.N / 2, 0], [s * p.N / 2, -stiff.ht], [s * c.d / 2, -stiff.h], [s * c.d / 2, -stiff.c]], F.PLATE)
    v.line(s * e, -1.5 * i.rod.d, s * e, y1 + hef, F.BOLT, 3); v.line(s * e - 9 / k, y1 + hef, s * e + 9 / k, y1 + hef, F.BOLT, 4)
    if (cut) for (const o of [-3, 3]) v.line(s * e - 8 / k, y1 + hef / 2 + (o + 3) / k, s * e + 8 / k, y1 + hef / 2 + (o - 3) / k, F.INK, 1.2)
    v.line(s * c.d / 2, -stiff.c, s * c.d / 2, -stiff.h, F.WELD, 2); v.line(s * (c.d / 2 + stiff.c), 0, s * p.N / 2, 0, F.WELD, 2)
  }
  v.dimV(p.N / 2 + 14 / k, -stiff.h, 0, `h_{s} = ${show(stiff.h)}`); v.dimH(-up - 6 / k, c.d / 2, p.N / 2, `l_{s} = ${show(ls)}`, -1); v.dimH(y1 + hef + 60 + 8 / k, -p.N / 2, p.N / 2, `N = ${show(p.N)}`)
  v.dimV(-e - 12 / k, y1, y1 + hef, `h_{ef} = ${show(i.rod.hef)}`, -1)
  if (stiff.c > 0) v.text(-c.d / 2 + tf + 5 / k, -stiff.c - 5 / k, `c = ${show(stiff.c)}`, { 'text-anchor': 'start', fill: F.MUTED, 'font-size': 12 })
  f.text(205, 385, vi ? 'Mặt đứng' : 'Elevation')
  // Plan
  const K = fit(Math.min(conc.N, p.N * 1.3), Math.min(conc.B, p.B * 1.3), 300, 250); const q = f.view(580, 165, K); const a = Math.min(conc.N, p.N * 1.3) / 2; const b = Math.min(conc.B, p.B * 1.3) / 2
  q.rect(-a, -b, 2 * a, 2 * b, F.CONCRETE); q.rect(-p.N / 2, -p.B / 2, p.N, p.B, F.LIGHT)
  if (r?.geometry?.Y > 0) q.rect(p.N / 2 - Math.min(p.N, r.geometry.Y), -p.B / 2, Math.min(p.N, r.geometry.Y), p.B, '#d9c9a8')
  q.rect(-c.d / 2, -c.bf / 2, tf, c.bf); q.rect(c.d / 2 - tf, -c.bf / 2, tf, c.bf)
  if (hss) for (const y of [-c.bf / 2, c.bf / 2 - c.tw]) q.rect(-c.d / 2, y, c.d, c.tw); else q.rect(-c.d / 2, -c.tw / 2, c.d, c.tw)
  for (const s of [-1, 1]) { for (const y of ribsOf(i)) q.rect(s > 0 ? c.d / 2 : -p.N / 2, y - stiff.t / 2, ls, stiff.t, F.PLATE); for (const y of rodsOf(p)) q.bolt(s * e, y, i.rod.d) }
  q.dimV(-p.N / 2 - 12 / K, -p.B / 2, p.B / 2, `B = ${show(p.B)}`, -1)
  // Rod edge distance along N and rod spacing in a row.
  q.dimH(p.B / 2 + 8 / K, e, p.N / 2, `a_{e} = ${show(p.edge)}`); const ys = rodsOf(p); if (ys.length > 1) q.dimV(0, ys[0], ys[1], `s = ${show(p.s)}`)
  if (stiff.layout !== 'WEB' && Number.isFinite(stiff.g)) q.dimV(p.N / 2 + 10 / K, -stiff.g / 2, stiff.g / 2, `g_{s} = ${show(stiff.g)}`)
  f.text(580, 345, `${show(p.N)} × ${show(p.B)} × ${show(p.t)}, ${2 * p.rods} M${i.rod.d}, ${2 * ribsOf(i).length} ${vi ? 'sườn dày' : 'stiffeners, thickness'} ${show(stiff.t)}`); f.text(580, 362, vi ? 'Mặt bằng (phần tô: vùng ép mặt)' : 'Plan (shaded: bearing area)')
  return f
}

export const stiffenedBase = {
  id: 'stiffened_base', title: ['Chân cột có sườn', 'Stiffened column base'],
  scope: ['Bản đế chịu N, M và V theo phương N, hai hàng neo ngoài cánh cột, có sườn đứng hàn vào cánh cột và bản đế, chạy theo phương uốn đến mép bản đế. Cột chữ I hoặc hộp chữ nhật. Không gồm uốn hai phương, sườn theo phương B, kiểm tra cục bộ cánh cột hoặc thành hộp tại sườn, neo khoan cấy, kháng chấn.', 'Base plate under N, M and V along N with two rod rows outside the flanges and vertical stiffeners welded to the column flange and to the base plate, running in the bending direction to the plate edge. I-shaped or rectangular HSS columns. Biaxial bending, stiffeners along B, local checks of the column flange or HSS wall at the stiffeners, post-installed anchors and seismic design are not covered.'],
  basis: ['AISC Design Guide 1, ấn bản 3 (2024), ký hiệu DG1, cho ép mặt, lực neo và truyền lực cắt; neo trong bê tông theo ACI 318-19 Chương 17; AISC 360-10 F11, J2, J4, J8 cho bản đế, sườn và đường hàn. DG1 không có phương pháp cho bản đế có sườn: ô bản tính theo lý thuyết bản đàn hồi (Timoshenko và Woinowsky-Krieger, Theory of Plates and Shells), sườn tính từ điều kiện cân bằng.', 'AISC Design Guide 1, 3rd edition (2024), cited as DG1, for bearing, rod forces and shear transfer; anchorage to concrete by ACI 318-19 Chapter 17; AISC 360-10 F11, J2, J4 and J8 for the base plate, stiffeners and welds. DG1 has no method for stiffened base plates: the panels follow elastic plate theory (Timoshenko and Woinowsky-Krieger, Theory of Plates and Shells) and the stiffeners follow from equilibrium.'],
  sections: [
    { title: ['Cột', 'Column'], fields: columnBase },
    { title: ['Bản đế', 'Base plate'], fields: plateBase({ N: 600, B: 400, t: 30, s: 130, edge: 60 }) },
    { title: ['Sườn', 'Stiffeners'], fields: [
      pick('stiff.layout', 'Bố trí sườn ở mỗi cánh', 'Stiffeners at each flange', 'THREE', [['WEB', 'Một sườn trên trục bụng cột', 'One, on the web axis'], ['PAIR', 'Hai sườn đối xứng', 'Two, symmetric'], ['THREE', 'Ba sườn: trục bụng và hai bên', 'Three: web axis and both sides']]),
      num('stiff.g', 'Khoảng cách giữa hai sườn biên g_{s}', 'Distance between the outer stiffeners g_{s}', 260, { show: f => f.stiff.layout !== 'WEB' }),
      num('stiff.h', 'Chiều cao sườn tại cột h_{s}', 'Stiffener height at the column h_{s}', 300), num('stiff.ht', 'Chiều cao sườn tại mép bản đế', 'Stiffener height at the plate edge', 40), num('stiff.t', 'Dày sườn t_{s}', 'Stiffener thickness t_{s}', 20),
      zero('stiff.c', 'Vát góc sườn c', 'Corner clip c', 20), F.tick('stiff.fit', 'Sườn gia công tì sát bản đế: lực nén truyền bằng tiếp xúc', 'Stiffener finished to bear on the base plate: compression by contact', false), ...F.steelFields('stiff'), F.weldField('stiff.wc', 'Chân hàn sườn vào cột, hai phía', 'Fillet to the column, both sides', 12), F.weldField('stiff.wp', 'Chân hàn sườn vào bản đế, hai phía', 'Fillet to the base plate, both sides', 14)] },
    { title: ['Bu lông neo', 'Anchor rods'], fields: [...rodFields(false, 450).map(f => (f.key === 'rod.d' ? { ...f, value: 30 } : f)), ...shearFields, factorField] },
    { title: ['Bê tông', 'Concrete'], fields: concrete({ N: 1300, B: 1300 }) }],
  loads: [F.LOAD.N, F.LOAD.M, F.LOAD.V], cases: [{ N: -600, M: 180, V: 40 }, { N: -100, M: 80, V: 40 }],
  geometryErrors, run, figure,
}

/** 3D model: the moment base with its stiffeners, welds and their dimensions. */
export function model3d(input, vi) {
  const [model] = MODELS.moment_base(input, vi); const s = model.scene; const ok = v => (Number.isFinite(v) ? v : 0)
  const c = input.column ?? {}; const p = input.plate ?? {}; const st = input.stiff ?? {}; const d = ok(c.d); const N = ok(p.N); const ls = Math.max(0, (N - d) / 2); const h = ok(st.h); const ht = Math.min(ok(st.ht), h); const t = ok(st.t); const clip = Math.min(ok(st.c), 0.9 * Math.min(h, ls))
  const z = ok(input.conc?.grout) + ok(p.t); const ribs = ribsOf({ stiff: { layout: st.layout, g: ok(st.g) } })
  if (ls > 0 && h > 0 && t > 0) {
    for (const m of [-1, 1]) for (const y of ribs) {
      const x = v => m * (d / 2 + v); const ring = [...(clip > 0 ? [[z, x(clip)]] : [[z, x(0)]]), [z, x(ls)], ...(ht > 0 ? [[z + ht, x(ls)]] : []), [z + h, x(0)], ...(clip > 0 ? [[z + clip, x(0)]] : [])]
      prism(s, 'y', ring, y - t / 2, y + t / 2, F.PLATE)
      for (const side of [-1, 1]) { const yw = y + side * t / 2; weld(s, [x(0), yw, z + clip], [x(0), yw, z + h]); weld(s, [x(clip), yw, z], [x(ls), yw, z]) }
    }
    const y0 = Math.min(...ribs) - t / 2
    s.dim([N / 2, y0, z], [N / 2, y0, z + h], [0.12 * N + 40, 0, 0], `h_{s} = ${show(h)}`)
    s.dim([d / 2, y0, z + h], [N / 2, y0, z + h], [0, 0, 0.25 * h + 40], `l_{s} = ${show(ls)}`)
    if (st.layout !== 'WEB' && ok(st.g) > 0) s.dim([-N / 2, -ok(st.g) / 2, z], [-N / 2, ok(st.g) / 2, z], [-(0.1 * N + 40), 0, 0], `g_{s} = ${show(ok(st.g))}`)
    s.legend.splice(2, 0, `${2 * ribs.length} ${vi ? 'sườn' : 'stiffeners'} ${show(ls)} × ${show(h)} × ${show(t)}`, `${vi ? 'Hàn sườn: vào cột' : 'Stiffener fillets: column'} ${show(ok(st.wc))}, ${vi ? 'vào bản đế' : 'base plate'} ${show(ok(st.wp))}`)
  }
  return [{ ...model, title: vi ? 'Mô hình 3D của chân cột có sườn, mm' : '3D model of the stiffened column base, mm' }]
}
