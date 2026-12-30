/** Limit states of plates and connecting elements: AISC 360 D, E, F11, G, J4, J7, J10, and prying. Units: N, mm, MPa. */
import { E, limit, step } from './core.mjs'

export const tensionYield = ({ Ag, Fy }, label = ['Chảy dẻo do kéo', 'Tensile yielding']) => limit(label, Fy * Ag, 0.9, 'kN', 'J4.1', [step('R_{n}', 'F_{y}A_{g}', '[Fy] · [Ag]', { Fy, Ag }, Fy * Ag, 'kN', 'Eq. J4-1')])
/** Net section. `cap` = gross area of a bolted splice plate: A_e = A_n ≤ 0.85A_g (360-10 J4.1). */
export function tensionRupture({ An, U = 1, Fu, cap = null }, label = ['Phá hoại do kéo tại tiết diện thực', 'Tensile rupture']) {
  const Ae = Math.min(An * U, cap ? 0.85 * cap : Infinity)
  return limit(label, Fu * Ae, 0.75, 'kN', 'J4.1', [
    cap ? step('A_{e}', 'min(A_{n}U; 0.85A_{g})', 'min([An] · [U] ; 0.85 · [Ag])', { An, U, Ag: cap }, Ae, 'mm²', 'J4.1') : step('A_{e}', 'A_{n}U', '[An] · [U]', { An, U }, Ae, 'mm²', 'Eq. D3-1'),
    step('R_{n}', 'F_{u}A_{e}', '[Fu] · [Ae]', { Fu, Ae }, Fu * Ae, 'kN', 'Eq. J4-2')])
}
export const shearYield = ({ Agv, Fy }, label = ['Chảy dẻo do cắt', 'Shear yielding']) => limit(label, 0.6 * Fy * Agv, 1, 'kN', 'J4.2', [step('R_{n}', '0.60F_{y}A_{gv}', '0.6 · [Fy] · [Agv]', { Fy, Agv }, 0.6 * Fy * Agv, 'kN', 'Eq. J4-3')])
export const shearRupture = ({ Anv, Fu }, label = ['Phá hoại do cắt', 'Shear rupture']) => limit(label, 0.6 * Fu * Math.max(0, Anv), 0.75, 'kN', 'J4.2', [step('R_{n}', '0.60F_{u}A_{nv}', '0.6 · [Fu] · max(0 ; [Anv])', { Fu, Anv }, 0.6 * Fu * Math.max(0, Anv), 'kN', 'Eq. J4-4')])
export function blockShear({ Agv, Anv, Ant, Ubs = 1, Fy, Fu }, label = ['Phá hoại khối (block shear)', 'Block shear rupture']) {
  const T = Ubs * Fu * Math.max(0, Ant)
  const Rn = Math.min(0.6 * Fu * Math.max(0, Anv), 0.6 * Fy * Agv) + T
  return limit(label, Rn, 0.75, 'kN', 'J4.3', [
    step('A_{gv}', '', '[v]', { v: Agv }, Agv, 'mm²', 'J4.3'), step('A_{nv}', '', '[v]', { v: Anv }, Anv, 'mm²', 'J4.3'), step('A_{nt}', '', '[v]', { v: Ant }, Ant, 'mm²', 'J4.3'),
    step('R_{n}', 'min(0.60F_{u}A_{nv}; 0.60F_{y}A_{gv}) + U_{bs}F_{u}A_{nt}', 'min(0.6 · [Fu] · max(0 ; [Anv]) ; 0.6 · [Fy] · [Agv]) + [U] · [Fu] · max(0 ; [Ant])', { Fu, Fy, Anv, Agv, U: Ubs, Ant }, Rn, 'kN', 'Eq. J4-5')])
}
/** Plate in compression, J4.4, with Chapter E beyond KL/r = 25. */
export function compression({ t, width, L, K, Fy }, label = ['Mất ổn định do nén', 'Compression buckling']) {
  const r = t / Math.sqrt(12)
  const slender = K * L / r
  const Ag = width * t
  const first = step('KL/r', 'KL√12/t', '[K] · [L] · √(12) / [t]', { K, L, t }, slender, '', 'J4.4')
  if (slender <= 25) return limit(label, Fy * Ag, 0.9, 'kN', 'J4.4', [first, step('P_{n}', 'F_{y}A_{g}', '[Fy] · [b] · [t]', { Fy, b: width, t }, Fy * Ag, 'kN', 'Eq. J4-6')])
  const Fe = Math.PI ** 2 * E / slender ** 2
  const inelastic = Fy / Fe <= 2.25
  const Fcr = inelastic ? 0.658 ** (Fy / Fe) * Fy : 0.877 * Fe
  return limit(label, Fcr * Ag, 0.9, 'kN', 'J4.4, E3', [first, step('F_{e}', 'π^{2}E/(KL/r)^{2}', 'π^{2} · [E] / [s]^{2}', { E, s: slender }, Fe, 'MPa', 'Eq. E3-4'),
    inelastic ? step('F_{cr}', '0.658^{Fy/Fe}F_{y}', '0.658^{[Fy] / [Fe]} · [Fy]', { Fy, Fe }, Fcr, 'MPa', 'Eq. E3-2') : step('F_{cr}', '0.877F_{e}', '0.877 · [Fe]', { Fe }, Fcr, 'MPa', 'Eq. E3-3'),
    step('P_{n}', 'F_{cr}A_{g}', '[Fcr] · [b] · [t]', { Fcr, b: width, t }, Fcr * Ag, 'kN', 'Eq. E3-1')])
}
/** Whitmore width: spread of 30° over the joint length. */
export function whitmore({ start, length, limitWidth = Infinity }) {
  const free = start + 2 * length * Math.tan(Math.PI / 6)
  const w = Math.min(free, limitWidth)
  return { w, step: Number.isFinite(limitWidth) ? step('l_{w}', 'min(b_{0} + 2L·tan30°; b_{g})', 'min([b] + 2 · [L] · tan(π / 6) ; [g])', { b: start, L: length, g: limitWidth }, w, 'mm', 'AISC Manual Part 9') : step('l_{w}', 'b_{0} + 2L·tan30°', '[b] + 2 · [L] · tan(π / 6)', { b: start, L: length }, w, 'mm', 'AISC Manual Part 9') }
}
/** Flexure of a rectangular plate in its plane, F11 with C_b. L = distance between points braced laterally. */
export function plateFlexure({ t, d, Fy, Lb = 0, Cb = 1 }, label = ['Bản thép chịu uốn', 'Plate flexure']) {
  const Mp = Fy * t * d ** 2 / 4; const My = Fy * t * d ** 2 / 6
  const q = Lb * d / t ** 2
  const base = [step('M_{p}', 'F_{y}td^{2}/4', '[Fy] · [t] · [d]^{2} / 4', { Fy, t, d }, Mp, 'kN·m', 'Eq. F11-1')]
  if (q <= 0.08 * E / Fy) return limit(label, Mp, 0.9, 'kN·m', 'F11.1', base)
  const sl = step('L_{b}d/t^{2}', '', '[L] · [d] / [t]^{2}', { L: Lb, d, t }, q, '', 'F11.2')
  if (q <= 1.9 * E / Fy) {
    const Mn = Math.min(Mp, Cb * (1.52 - 0.274 * q * Fy / E) * My)
    return limit(label, Mn, 0.9, 'kN·m', 'F11.2', [...base, sl, step('M_{n}', 'C_{b}[1.52 − 0.274(L_{b}d/t^{2})F_{y}/E]M_{y} ≤ M_{p}', 'min([Mp] ; [Cb] · (1.52 − 0.274 · [q] · [Fy] / [E]) · [My])', { Mp, Cb, q, Fy, E, My }, Mn, 'kN·m', 'Eq. F11-2')])
  }
  const Fcr = 1.9 * E * Cb / q
  const Mn = Math.min(Mp, Fcr * t * d ** 2 / 6)
  return limit(label, Mn, 0.9, 'kN·m', 'F11.2', [...base, sl, step('F_{cr}', '1.9EC_{b}/(L_{b}d/t^{2})', '1.9 · [E] · [Cb] / [q]', { E, Cb, q }, Fcr, 'MPa', 'Eq. F11-4'), step('M_{n}', 'F_{cr}S_{x} ≤ M_{p}', 'min([Mp] ; [Fcr] · [t] · [d]^{2} / 6)', { Mp, Fcr, t, d }, Mn, 'kN·m', 'Eq. F11-3')])
}
/** Flexural rupture of a plate with one vertical row of n holes. */
export function flexuralRupture({ t, d, n, s, dh, Fu }, label = ['Bản thép bị phá hoại do uốn tại tiết diện thực', 'Flexural rupture of the net section']) {
  let removed = 0
  for (let i = 0; i < n; i++) removed += Math.abs((i - (n - 1) / 2) * s)
  const middle = n % 2 ? dh ** 2 / 4 : 0
  const Z = t * (d ** 2 / 4 - dh * removed - middle)
  return limit(label, Fu * Z, 0.75, 'kN·m', 'AISC Manual Part 9', [step('Z_{net}', 't[d^{2}/4 − d_{h}Σ|y_{i}| − (d_{h}^{2}/4)]', '[t] · ([d]^{2} / 4 − [dh] · [y] − [m])', { t, d, dh, y: removed, m: middle }, Z, 'mm³', ''), step('M_{n}', 'F_{u}Z_{net}', '[Fu] · [Z]', { Fu, Z }, Fu * Z, 'kN·m', 'J4.5')])
}
/** Strong-axis interaction of shear and bending of a plate, quadratic: AISC Manual Part 10. */
export function shearBending(ctx, id, group, { V, Vc, M, Mc }, label = ['Bản thép: cắt và uốn đồng thời', 'Plate: combined shear and bending']) {
  const r = (V / Vc) ** 2 + (M / Mc) ** 2
  ctx.interaction(id, group, label, r, [step('V_{r}/V_{c}', '', '[a] / [b]', { a: V, b: Vc }, V / Vc), step('M_{r}/M_{c}', '', '[a] / [b]', { a: M, b: Mc }, M / Mc), step(['Tỉ số', 'Ratio'], '(V_{r}/V_{c})^{2} + (M_{r}/M_{c})^{2}', '([V] / [Vc])^{2} + ([M] / [Mc])^{2}', { V, Vc, M, Mc }, r, '', 'AISC Manual Part 10')], 'AISC Manual Part 10')
}
/** Gusset or plate section under normal force, bending and shear: DG29 uses the equivalent normal force N + 4M/L. */
export const equivalentNormal = ({ N, M, L }) => step('N_{eq}', '|N| + 4|M|/L', '[N] + 4 · [M] / [L]', { N: Math.abs(N), M: Math.abs(M), L }, Math.abs(N) + 4 * Math.abs(M) / L, 'kN', 'AISC Design Guide 29')

/**
 * Prying action, AISC Manual Part 9. T is the required tension of one bolt, B the available tension of one bolt.
 * b = bolt line to face of the stem, a = bolt line to the edge, p = tributary length, dh = hole along the length.
 */
export function prying(ctx, { T, B, b, a, p, t, Fu, d, dh }, label = ['Lực bẩy: bu lông và cánh bản', 'Prying: bolt and flange']) {
  const b1 = b - d / 2
  const a1 = Math.min(a + d / 2, 1.25 * b + d / 2)
  const rho = b1 / a1
  const delta = 1 - dh / p
  const c = ctx.lrfd ? 4 / 0.9 : 4 * 1.67
  const tc = Math.sqrt(c * B * b1 / (p * Fu))
  const alpha = ((tc / t) ** 2 - 1) / (delta * (1 + rho))
  const Q = alpha < 0 ? 1 : alpha <= 1 ? (t / tc) ** 2 * (1 + delta * alpha) : (t / tc) ** 2 * (1 + delta)
  const Ta = B * Math.min(1, Q)
  const code = ctx.lrfd ? '(4 / 0.9)' : '(4 · 1.67)'
  const steps = [
    step("b'", 'b − d_{b}/2', '[b] − [d] / 2', { b, d }, b1, 'mm', 'AISC Manual Part 9'), step("a'", 'min(a; 1.25b) + d_{b}/2', 'min([a] ; 1.25 · [b]) + [d] / 2', { a, b, d }, a1, 'mm', 'AISC Manual Part 9'),
    step('ρ', "b'/a'", '[b] / [a]', { b: b1, a: a1 }, rho), step('δ', "1 − d'/p", '1 − [dh] / [p]', { dh, p }, delta),
    step('t_{c}', ctx.lrfd ? "√(4Bb'/(φpF_{u}))" : "√(4ΩBb'/(pF_{u}))", `√(${code} · [B] · [b] / ([p] · [Fu]))`, { B, b: b1, p, Fu }, tc, 'mm', 'AISC Manual Part 9'),
    step("α'", '[(t_{c}/t)^{2} − 1]/[δ(1 + ρ)]', '(([tc] / [t])^{2} − 1) / ([d] · (1 + [r]))', { tc, t, d: delta, r: rho }, alpha, '', 'AISC Manual Part 9'),
    alpha < 0 ? step('T_{avail}', 'B', '[B]', { B }, B, 'kN', 'AISC Manual Part 9') : step('T_{avail}', alpha <= 1 ? "B(t/t_{c})^{2}(1 + δα')" : 'B(t/t_{c})^{2}(1 + δ)', '[B] · min(1 ; ([t] / [tc])^{2} · (1 + [d] · [al]))', { B, t, tc, d: delta, al: Math.min(1, alpha) }, Ta, 'kN', 'AISC Manual Part 9')]
  return { label, T, Ta, tc, alpha, steps, ratio: T / Ta }
}
export const checkPrying = (ctx, id, group, args, lead = [], label) => { const r = prying(ctx, args, label); ctx.checks.push({ id, group, label: r.label, demand: Math.max(0, r.T), capacity: r.Ta, unit: 'kN', ratio: Math.max(0, r.ratio), status: r.ratio <= 1 + 1e-9 ? 'PASS' : 'FAIL', clause: 'AISC Manual Part 9', steps: [...lead, ...r.steps] }); return r }

/**
 * Flexure of a coped beam end, AISC Manual Part 9. c = cope length, dc = cope depth, ho = remaining depth.
 * Yielding uses the net elastic modulus of the remaining section; buckling the plate coefficients of the Manual.
 */
export function copedBeam({ d, bf, tf, tw, Fy, c, dct, dcb = 0 }, label = ['Đầu dầm khoét: chảy dẻo và mất ổn định cục bộ do uốn', 'Coped beam end: flexural yielding and local buckling']) {
  const ho = d - dct - dcb
  let S; let Fcr; const steps = [step('h_{o}', 'd − d_{ct} − d_{cb}', '[d] − [a] − [b]', { d, a: dct, b: dcb }, ho, 'mm', 'AISC Manual Part 9')]
  if (dcb > 0) {
    S = tw * ho ** 2 / 6
    const fd = 3.5 - 7.5 * dct / d
    Fcr = Math.min(Fy, 0.62 * Math.PI * E * tw ** 2 / (c * ho) * fd)
    steps.push(step('S_{net}', 't_{w}h_{o}^{2}/6', '[tw] · [ho]^{2} / 6', { tw, ho }, S, 'mm³', ''), step('F_{cr}', '0.62πEt_{w}^{2}f_{d}/(ch_{o}) ≤ F_{y}', 'min([Fy] ; 0.62 · π · [E] · [tw]^{2} / ([c] · [ho]) · (3.5 − 7.5 · [dc] / [d]))', { Fy, E, tw, c, ho, dc: dct, d }, Fcr, 'MPa', 'AISC Manual Part 9'))
  } else {
    const Af = bf * tf; const Aw = tw * (ho - tf)
    const y = (Af * tf / 2 + Aw * (tf + (ho - tf) / 2)) / (Af + Aw)
    const I = bf * tf ** 3 / 12 + Af * (y - tf / 2) ** 2 + tw * (ho - tf) ** 3 / 12 + Aw * (tf + (ho - tf) / 2 - y) ** 2
    S = I / (ho - y)
    const f = c / d <= 1 ? 2 * c / d : 1 + c / d
    const k = c / ho <= 1 ? 2.2 * (ho / c) ** 1.65 : 2.2 * ho / c
    Fcr = Math.min(Fy, 0.903 * E * (tw / ho) ** 2 * f * k)
    steps.push(step('S_{net}', 'I/(h_{o} − y)', '[I] / ([ho] − [y])', { I, ho, y }, S, 'mm³', ''), step('f', c / d <= 1 ? '2c/d' : '1 + c/d', c / d <= 1 ? '2 · [c] / [d]' : '1 + [c] / [d]', { c, d }, f, '', 'AISC Manual Part 9'), step('k', c / ho <= 1 ? '2.2(h_{o}/c)^{1.65}' : '2.2h_{o}/c', c / ho <= 1 ? '2.2 · ([ho] / [c])^{1.65}' : '2.2 · [ho] / [c]', { ho, c }, k, '', 'AISC Manual Part 9'),
      step('F_{cr}', '0.903E(t_{w}/h_{o})^{2}fk ≤ F_{y}', 'min([Fy] ; 0.903 · [E] · ([tw] / [ho])^{2} · [f] · [k])', { Fy, E, tw, ho, f, k }, Fcr, 'MPa', 'AISC Manual Part 9'))
  }
  return limit(label, Fcr * S, 0.9, 'kN·m', 'AISC Manual Part 9', [...steps, step('M_{n}', 'F_{cr}S_{net}', '[Fcr] · [S]', { Fcr, S }, Fcr * S, 'kN·m', 'AISC Manual Part 9')])
}

// ---- J10: flanges and webs under concentrated forces. s = { d, bf, tf, tw, k, Fy } ----
export const flangeBending = (s, { end = Infinity } = {}) => {
  const half = end < 10 * s.tf ? 0.5 : 1
  const Rn = half * 6.25 * s.Fy * s.tf ** 2
  return limit(['Cánh chịu uốn cục bộ', 'Flange local bending'], Rn, 0.9, 'kN', 'J10.1', [step('R_{n}', `${half < 1 ? '0.5·' : ''}6.25F_{yf}t_{f}^{2}`, '[h] · 6.25 · [Fy] · [tf]^{2}', { h: half, Fy: s.Fy, tf: s.tf }, Rn, 'kN', 'Eq. J10-1')])
}
export function webYielding(s, { lb, end = Infinity }) {
  const c = end > s.d ? 5 : 2.5
  const Rn = s.Fy * s.tw * (c * s.k + lb)
  return limit(['Bụng chảy dẻo cục bộ', 'Web local yielding'], Rn, 1, 'kN', 'J10.2', [step('R_{n}', `F_{yw}t_{w}(${c}k + l_{b})`, '[Fy] · [tw] · ([c] · [k] + [lb])', { Fy: s.Fy, tw: s.tw, c, k: s.k, lb }, Rn, 'kN', c === 5 ? 'Eq. J10-2' : 'Eq. J10-3')])
}
export function webCrippling(s, { lb, end = Infinity }) {
  const inner = end >= s.d / 2
  const x = lb / s.d
  const c = inner ? 0.8 : 0.4
  const g = inner || x <= 0.2 ? 3 * x : 4 * x - 0.2
  const Rn = c * s.tw ** 2 * (1 + g * (s.tw / s.tf) ** 1.5) * Math.sqrt(E * s.Fy * s.tf / s.tw)
  return limit(['Bụng bẹp cục bộ', 'Web local crippling'], Rn, 0.75, 'kN', 'J10.3', [step('R_{n}', `${c.toFixed(2)}t_{w}^{2}[1 + ${inner || x <= 0.2 ? '3l_{b}/d' : '(4l_{b}/d − 0.2)'}(t_{w}/t_{f})^{1.5}]√(EF_{yw}t_{f}/t_{w})`, `[c] · [tw]^{2} · (1 + ${inner || x <= 0.2 ? '3 · [lb] / [d]' : '(4 · [lb] / [d] − 0.2)'} · ([tw] / [tf])^{1.5}) · √([E] · [Fy] · [tf] / [tw])`, { c, tw: s.tw, lb, d: s.d, tf: s.tf, E, Fy: s.Fy }, Rn, 'kN', inner ? 'Eq. J10-4' : x <= 0.2 ? 'Eq. J10-5a' : 'Eq. J10-5b')])
}
export function webBuckling(s, { end = Infinity } = {}) {
  const h = s.d - 2 * s.k; const half = end < s.d / 2 ? 0.5 : 1
  const Rn = half * 24 * s.tw ** 3 * Math.sqrt(E * s.Fy) / h
  return limit(['Bụng mất ổn định do nén', 'Web compression buckling'], Rn, 0.9, 'kN', 'J10.5', [step('R_{n}', `${half < 1 ? '0.5·' : ''}24t_{w}^{3}√(EF_{yw})/h`, '[q] · 24 · [tw]^{3} · √([E] · [Fy]) / [h]', { q: half, tw: s.tw, E, Fy: s.Fy, h }, Rn, 'kN', 'Eq. J10-8')])
}
/** Panel zone without the effect of its deformation on frame stability, J10.6(a). P = required axial force of the column. */
export function panelZone(ctx, s, { P = 0, Ag, td = 0 }) {
  const Py = s.Fy * Ag
  const ratio = P / (ctx.lrfd ? Py : 0.6 * Py) // 360-16 writes αP/Py with α = 1.6, the inverse of 0.6 rounded
  const x = ctx.edition === '360-10' ? ratio : (ctx.lrfd ? 1 : 1.6) * P / Py
  const f = x <= 0.4 ? 1 : Math.max(0, 1.4 - x)
  const t = s.tw + td
  const Rn = 0.6 * s.Fy * s.d * t * f
  return limit(['Vùng bụng cột chịu cắt (panel zone)', 'Column panel zone shear'], Rn, 0.9, 'kN', 'J10.6', [
    ctx.edition === '360-10' ? step('P_{r}/P_{c}', ctx.lrfd ? 'P_{r}/(F_{y}A_{g})' : 'P_{r}/(0.60F_{y}A_{g})', '[P] / ([c] · [Fy] · [Ag])', { P, c: ctx.lrfd ? 1 : 0.6, Fy: s.Fy, Ag }, x, '', 'J10.6') : step('αP_{r}/P_{y}', '', '[a] · [P] / ([Fy] · [Ag])', { a: ctx.lrfd ? 1 : 1.6, P, Fy: s.Fy, Ag }, x, '', 'J10.6'),
    step('R_{n}', x <= 0.4 ? '0.60F_{y}d_{c}t_{w}' : '0.60F_{y}d_{c}t_{w}(1.4 − P_{r}/P_{c})', '0.6 · [Fy] · [d] · [t] · [f]', { Fy: s.Fy, d: s.d, t, f }, Rn, 'kN', x <= 0.4 ? 'Eq. J10-9' : 'Eq. J10-10')])
}
/** Web shear of a rolled or built-up I member, G2.1. */
export function webShear({ d, tw, h, Fy }, label = ['Bụng dầm chịu cắt', 'Beam web shear']) {
  const x = h / tw
  const rolled = x <= 2.24 * Math.sqrt(E / Fy)
  const kv = 5; const q = Math.sqrt(kv * E / Fy)
  const Cv = x <= 1.1 * q ? 1 : x <= 1.37 * q ? 1.1 * q / x : 1.51 * E * kv / (x ** 2 * Fy)
  const Rn = 0.6 * Fy * d * tw * Cv
  // φ = 1.00 of G2.1(a) holds for rolled shapes only; 0.90 is used for all.
  return limit(label, Rn, 0.9, 'kN', 'G2.1', [step('h/t_{w}', '', '[h] / [tw]', { h, tw }, x, '', 'G2.1'), step('C_{v}', '', '[v]', { v: rolled ? 1 : Cv }, rolled ? 1 : Cv, '', 'G2.1'), step('V_{n}', '0.60F_{y}dt_{w}C_{v}', '0.6 · [Fy] · [d] · [tw] · [Cv]', { Fy, d, tw, Cv }, Rn, 'kN', 'Eq. G2-1')])
}
export function pinBearing({ Fy, A }, label = ['Ép mặt lên bề mặt gia công', 'Bearing on finished surfaces']) { return limit(label, 1.8 * Fy * A, 0.75, 'kN', 'J7', [step('R_{n}', '1.8F_{y}A_{pb}', '1.8 · [Fy] · [A]', { Fy, A }, 1.8 * Fy * A, 'kN', 'Eq. J7-1')]) }
