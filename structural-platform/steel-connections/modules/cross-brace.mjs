/**
 * Crossing of X-bracing: brace 1 runs through, brace 2 is either cut and spliced through a centre plate (type SPLICE)
 * or also runs through and is joined to brace 1 by one bolt (type PIN). AISC 360-10 D, E, J and Appendix 6.
 *
 * In the plane of the bracing: brace 1 rises at θ = atan(H/W), brace 2 falls at θ; both have the length L = √(W² + H²)
 * between work points and cross at mid-length. The reference line of a brace is its bolt gage line (angles) or its
 * centreline (flat bars). Forces are positive in tension.
 *
 * Out-of-plane effective length: elastic buckling analysis of the pair under proportional loading, the other brace acting as a
 * spring at mid-length (E3 permits F_e from an elastic buckling analysis). A brace that runs through restrains by bending and by
 * its axial force; a spliced brace is taken as hinged at the splice, so it restrains only as a taut string (4N/L) and, when it is
 * the strut, it leans on the spring. The published results for identical continuous diagonals (Picard and Beaulieu 1987,
 * AISC 360-16 Commentary 7.2) are the special cases K = 0.5 for T ≥ about 0.6C and K = 0.71 for T = 0.
 */
import { E, G, given, limit, step } from '../engine/core.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { pretensionNote, slipCheck } from './shear.mjs'
import { bolt as bolt3d, prism, weld as weld3d } from './models3d.mjs'
const { num, pick, show } = F

const fin = (v, d = 0) => (Number.isFinite(v) ? v : d)
const named = (n, s) => ({ ...s, label: [`${n[0]}: ${s.label[0][0].toLowerCase()}${s.label[0].slice(1)}`, `${n[1]}: ${s.label[1][0].toLowerCase()}${s.label[1].slice(1)}`] })
const B1 = ['Thanh 1 (liên tục)', 'Brace 1 (continuous)']
const nameOf2 = pin => (pin ? ['Thanh 2 (liên tục)', 'Brace 2 (continuous)'] : ['Thanh 2 (gián đoạn)', 'Brace 2 (interrupted)'])
const PL = ['Bản nối', 'Centre plate']
const C72 = 'AISC 360-16 Commentary 7.2'
export const shapeOf = i => (i.type === 'PIN' ? i.shape1 ?? 'L' : i.shape ?? '2L')

/**
 * Section of one brace from its leg sizes, corners sharp (root fillets ignored). Angles: b = leg on the plate, d = outstanding leg.
 * `op` is bending out of the bracing plane (axis parallel to the connected leg), `ip` bending in the plane.
 */
export function section(shape, m, gap = 0) {
  const b = fin(m?.b); const t = fin(m?.t)
  if (shape === 'FLAT') {
    const A = b * t
    return { shape, n: 1, b, t, A, xbar: t / 2, Iop: b * t ** 3 / 12, Iip: t * b ** 3 / 12, rop: t / Math.sqrt(12), rip: b / Math.sqrt(12), Q: 1, lam: 0,
      steps: [step('A_{g}', 'bt', '[b] · [t]', { b, t }, A, 'mm²'), step('r_{op}', 't/√12', '[t] / √(12)', { t }, t / Math.sqrt(12), 'mm'), step('r_{ip}', 'b/√12', '[b] / √(12)', { b }, b / Math.sqrt(12), 'mm')] }
  }
  const d = fin(m?.d); const c = d - t; const A1 = t * (b + c)
  const x = (b * t ** 2 / 2 + c * t * (t + c / 2)) / A1 // from the face on the plate
  const y = (t * b ** 2 / 2 + c * t ** 2 / 2) / A1 // from the heel
  const Iop = b * t ** 3 / 12 + b * t * (x - t / 2) ** 2 + t * c ** 3 / 12 + t * c * (t + c / 2 - x) ** 2
  const Iip = t * b ** 3 / 12 + b * t * (b / 2 - y) ** 2 + c * t ** 3 / 12 + c * t * (y - t / 2) ** 2
  const Ixy = b * t * (t / 2 - x) * (b / 2 - y) + c * t * (t + c / 2 - x) * (t / 2 - y)
  const Iz = (Iop + Iip) / 2 - Math.hypot((Iop - Iip) / 2, Ixy); const rz = Math.sqrt(Iz / A1)
  const lam = Math.max(b, d) / t; const q = Math.sqrt(E / fin(m?.Fy, 345))
  const Q = lam <= 0.45 * q ? 1 : lam <= 0.91 * q ? 1.34 - 0.76 * lam / q : 0.53 * q ** 2 / lam ** 2
  const base = [
    step('A_{1}', 't(b + d − t)', '[t] · ([b] + [d] − [t])', { t, b, d }, A1, 'mm²'),
    step('x̄', '[bt^{2}/2 + (d − t)t(t + (d − t)/2)]/A_{1}', '([b] · [t]^{2} / 2 + ([d] − [t]) · [t] · ([t] + ([d] − [t]) / 2)) / [A]', { b, t, d, A: A1 }, x, 'mm'),
    step('ȳ', '[tb^{2}/2 + (d − t)t^{2}/2]/A_{1}', '([t] · [b]^{2} / 2 + ([d] − [t]) · [t]^{2} / 2) / [A]', { b, t, d, A: A1 }, y, 'mm'),
    step('I_{op,1}', 'bt^{3}/12 + bt(x̄ − t/2)^{2} + t(d − t)^{3}/12 + t(d − t)(t + (d − t)/2 − x̄)^{2}', '[b] · [t]^{3} / 12 + [b] · [t] · ([x] − [t] / 2)^{2} + [t] · ([d] − [t])^{3} / 12 + [t] · ([d] − [t]) · ([t] + ([d] − [t]) / 2 − [x])^{2}', { b, t, d, x }, Iop, 'mm⁴'),
    step('I_{ip,1}', 'tb^{3}/12 + bt(b/2 − ȳ)^{2} + (d − t)t^{3}/12 + (d − t)t(ȳ − t/2)^{2}', '[t] · [b]^{3} / 12 + [b] · [t] · ([b] / 2 − [y])^{2} + ([d] − [t]) · [t]^{3} / 12 + ([d] − [t]) · [t] · ([y] − [t] / 2)^{2}', { b, t, d, y }, Iip, 'mm⁴'),
    step('I_{xy,1}', 'bt(t/2 − x̄)(b/2 − ȳ) + (d − t)t(t + (d − t)/2 − x̄)(t/2 − ȳ)', '[b] · [t] · ([t] / 2 − [x]) · ([b] / 2 − [y]) + ([d] − [t]) · [t] · ([t] + ([d] − [t]) / 2 − [x]) · ([t] / 2 − [y])', { b, t, d, x, y }, Ixy, 'mm⁴'),
    step('r_{z}', '√{[(I_{op,1} + I_{ip,1})/2 − √(((I_{op,1} − I_{ip,1})/2)^{2} + I_{xy,1}^{2})]/A_{1}}', '√((([a] + [c]) / 2 − √((([a] − [c]) / 2)^{2} + [x]^{2})) / [A])', { a: Iop, c: Iip, x: Ixy, A: A1 }, rz, 'mm')]
  const slender = lam <= 0.45 * q ? [] : [step('b/t', '', '[b] / [t]', { b: Math.max(b, d), t }, lam, '', 'Table B4.1a, Case 3'),
    lam <= 0.91 * q ? step('Q_{s}', '1.34 − 0.76(b/t)√(F_{y}/E)', '1.34 − 0.76 · [l] · √([Fy] / [E])', { l: lam, Fy: m.Fy, E }, Q, '', 'Eq. E7-11') : step('Q_{s}', '0.53E/[F_{y}(b/t)^{2}]', '0.53 · [E] / ([Fy] · [l]^{2})', { E, Fy: m.Fy, l: lam }, Q, '', 'Eq. E7-12')]
  if (shape === 'L') return { shape, n: 1, b, d, t, A: A1, A1, xbar: x, ybar: y, Iop: Iz, Iip: Iz, rop: rz, rip: rz, rz, Ixy, Iop1: Iop, Iip1: Iip, Q, lam, steps: [...base, ...slender] }
  const A = 2 * A1; const I2 = 2 * (Iop + A1 * (x + gap / 2) ** 2); const rop = Math.sqrt(I2 / A); const rip = Math.sqrt(Iip / A1)
  const y0 = y - t / 2; const r02 = y0 ** 2 + (I2 + 2 * Iip) / A; const H = 1 - y0 ** 2 / r02; const J = 2 * (b + c) * t ** 3 / 3
  return { shape, n: 2, b, d, t, A, A1, xbar: x, ybar: y, Iop: I2, Iip: 2 * Iip, rop, rip, rz, Ixy, Iop1: Iop, Iip1: Iip, y0, r02, H, J, Q, lam, gap,
    steps: [...base,
      step('A_{g}', '2A_{1}', '2 · [A]', { A: A1 }, A, 'mm²'), step('r_{ip}', '√(I_{ip,1}/A_{1})', '√([I] / [A])', { I: Iip, A: A1 }, rip, 'mm'),
      step('r_{op}', '√{[I_{op,1} + A_{1}(x̄ + t_{p}/2)^{2}]/A_{1}}', '√(([I] + [A] · ([x] + [g] / 2)^{2}) / [A])', { I: Iop, A: A1, x, g: gap }, rop, 'mm'), ...slender] }
}

/** Root of a function that changes sign once between lo and hi. */
function bisect(f, lo, hi) {
  const up = f(hi) > 0
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if ((f(mid) > 0) === up) hi = mid; else lo = mid }
  return (lo + hi) / 2
}
const tanhc = x => (1 - 2 / (Math.exp(2 * x) + 1)) / x // tanh(x)/x
/**
 * Out-of-plane effective length factor, on the full length L, of a brace with the compression C that is held at mid-length by the
 * other, identical brace with the force N (+ tension). Elastic buckling of the pair under proportional loading, so K depends on
 * ρ = N/C only. `strut` and `restraint` are 'CONT' (runs through) or 'HINGED' (spliced, no bending stiffness at mid-length).
 * With v = (L/2)√(C/EI) at buckling, K = π/(2v):
 *   continuous strut, hinged restraint (taut string k = 4N/L):   tan v = v(1 − 1/ρ)
 *   continuous strut, continuous restraint in tension:           tan v − v + (v/ρ)[1 − tanh(v√ρ)/(v√ρ)] = 0
 *   continuous strut, continuous restraint in compression:       tan v − v + (v/|ρ|)[tan(v√|ρ|)/(v√|ρ|) − 1] = 0
 *   hinged strut (leans on the spring, C = kL/4), restraint in tension, u = (L/2)√(N/EI):  1 − tanh(u)/u = ρ, K = π√ρ/(2u)
 *   hinged strut, restraint in compression:                      tan(u)/u − 1 = |ρ|, K = π√|ρ|/(2u)
 * and never less than 0.5, the buckling of the half lengths.
 */
export function effectiveK({ C, N, strut, restraint }) {
  const rho = N / C; const q = Math.abs(rho); const PI = Math.PI; const src = 'E3'; const eps = 1e-9
  const steps = [step('ρ', 'N/C', '[N] / [C]', { N, C }, rho, '', src)]
  const half = why => { steps.push(given('K_{op}', 0.5, '', src, why)); return { K: 0.5, rho, steps } }
  const done = (name, root, text, K, formula, template, vars) => { steps.push(given(name, root, '', src, text), step('K_{op}', formula, template, vars, K, '', src)); return { K, rho, [name]: root, steps } }
  // The sway mode lies above the mode of the half lengths: its root and its K are printed before the bound of 0.5.
  const bounded = (name, root, eq, K, formula, template, vars) => {
    steps.push(given(name, root, '', src, [`${least[0]} ${eq}`, `${least[1]} ${eq}`]), step('K_{op,s}', formula, template, vars, K, '', src), step('K_{op}', ['max(0,5; K_{op,s}): hai nửa thanh mất ổn định riêng', 'max(0.5; K_{op,s}): the halves buckle separately'], 'max(0.5 ; [K])', { K }, 0.5, '', src))
    return { K: 0.5, rho, [name]: root, steps }
  }
  const least = ['nghiệm dương nhỏ nhất của', 'least positive root of']
  if (strut === 'HINGED') {
    if (rho >= 1) return half(['ρ ≥ 1: thanh liên tục chịu kéo giữ được mối nối, hai nửa thanh mất ổn định riêng', 'ρ ≥ 1: the continuous brace in tension holds the splice, the halves buckle separately'])
    if (q < 1e-9) { const K = PI / Math.sqrt(12); steps.push(step('K_{op}', 'π/√12 (k = 48EI/L^{3}, C = kL/4)', 'π / √(12)', {}, K, '', src)); return { K, rho, steps } }
    const u = rho > 0 ? bisect(x => 1 - tanhc(x) - rho, 1e-6, 2 / (1 - rho)) : bisect(x => Math.tan(x) / x - 1 - q, 1e-6, PI / 2 - eps)
    const K = PI * Math.sqrt(q) / (2 * u)
    if (K <= 0.5) return bounded('u', u, '1 − tanh(u)/u = ρ', K, 'π√ρ/(2u)', 'π · √([q]) / (2 · [u])', { q, u })
    return done('u', u, rho > 0 ? [`${least[0]} 1 − tanh(u)/u = ρ`, `${least[1]} 1 − tanh(u)/u = ρ`] : [`${least[0]} tan(u)/u − 1 = |ρ|`, `${least[1]} tan(u)/u − 1 = |ρ|`], K, 'π√|ρ|/(2u)', 'π · √([q]) / (2 · [u])', { q, u })
  }
  const say = eq => v => done('v', v, [`${least[0]} ${eq}`, `${least[1]} ${eq}`], PI / (2 * v), 'π/(2v)', 'π / (2 · [v])', { v })
  if (restraint === 'HINGED') {
    if (rho >= 1) return half(['ρ ≥ 1: thanh kéo giữ được giao điểm, hai nửa thanh mất ổn định riêng', 'ρ ≥ 1: the tension brace holds the crossing, the halves buckle separately'])
    if (q < 1e-9) { steps.push(given('K_{op}', 1, '', src, ['thanh kia không có lực và không có độ cứng uốn tại mối nối', 'the other brace has no force and no bending stiffness at its splice'])); return { K: 1, rho, steps } }
    const f = v => Math.tan(v) - v * (1 - 1 / rho)
    return say('tan v = v(1 − 1/ρ)')(rho > 0 ? bisect(f, PI / 2 + eps, PI) : bisect(f, 1e-6, PI / 2 - eps))
  }
  if (rho < -1) { // the other brace is the more compressed one: the pair buckles at its load
    const o = effectiveK({ C: -N, N: -C, strut, restraint }); const k = o.K * Math.sqrt(q)
    steps.push(...o.steps.slice(1).map(s => (s.label === 'K_{op}' ? { ...s, label: 'K_{op,2}' } : s)), step('K_{op}', 'K_{op,2}√|ρ|', '[K] · √([q])', { K: o.K, q }, k, '', src))
    return { K: k, rho, steps }
  }
  if (q < 1e-9) return say('tan v − v + v^{3}/3 = 0')(bisect(v => Math.tan(v) - v + v ** 3 / 3, PI / 2 + eps, PI))
  if (rho > 0) {
    const f = v => Math.tan(v) - v + v / rho * (1 - tanhc(v * Math.sqrt(rho)))
    if (f(PI) <= 0) { const v = bisect(f, PI, 1.5 * PI - eps); return bounded('v', v, 'tan v − v + (v/ρ)[1 − tanh(v√ρ)/(v√ρ)] = 0', PI / (2 * v), 'π/(2v)', 'π / (2 · [v])', { v }) }
    return say('tan v − v + (v/ρ)[1 − tanh(v√ρ)/(v√ρ)] = 0')(bisect(f, PI / 2 + eps, PI))
  }
  if (q > 1 - 1e-9) { steps.push(given('K_{op}', 1, '', src, ['hai thanh chịu nén bằng nhau: không thanh nào giữ thanh nào', 'both braces carry the same compression: neither restrains the other'])); return { K: 1, rho, steps } }
  const f = v => Math.tan(v) - v + v / q * (Math.tan(v * Math.sqrt(q)) / (v * Math.sqrt(q)) - 1)
  return say('tan v − v + (v/|ρ|)[tan(v√|ρ|)/(v√|ρ|) − 1] = 0')(bisect(f, PI / 2 + eps, Math.min(PI, PI / (2 * Math.sqrt(q)) - eps)))
}

/** E3 or E7 column curve for the elastic stress Fe. */
function curve(Fe, Fy, Q, name = 'F_{cr}') {
  const x = Q * Fy / Fe; const inelastic = x <= 2.25; const Fcr = inelastic ? Q * 0.658 ** x * Fy : 0.877 * Fe
  const s = Q === 1
    ? (inelastic ? step(name, '0.658^{F_{y}/F_{e}}F_{y}', '0.658^{[Fy] / [Fe]} · [Fy]', { Fy, Fe }, Fcr, 'MPa', 'Eq. E3-2') : step(name, '0.877F_{e}', '0.877 · [Fe]', { Fe }, Fcr, 'MPa', 'Eq. E3-3'))
    : (inelastic ? step(name, 'Q·0.658^{QF_{y}/F_{e}}F_{y}', '[Q] · 0.658^{[Q] · [Fy] / [Fe]} · [Fy]', { Q, Fy, Fe }, Fcr, 'MPa', 'Eq. E7-2') : step(name, '0.877F_{e}', '0.877 · [Fe]', { Fe }, Fcr, 'MPa', 'Eq. E7-3'))
  return { Fcr, step: s }
}
/** Flexural buckling, E3 (E7 with Q < 1). */
export function flexural(label, { A, KL, r, Fy, Q = 1, lead = [] }) {
  const s = KL / r; const Fe = Math.PI ** 2 * E / s ** 2; const c = curve(Fe, Fy, Q)
  return { ...limit(label, c.Fcr * A, 0.9, 'kN', Q === 1 ? 'E3' : 'E7', [...lead, step('KL/r', '', '[KL] / [r]', { KL, r }, s, '', 'E2'), step('F_{e}', 'π^{2}E/(KL/r)^{2}', 'π^{2} · [E] / [s]^{2}', { E, s }, Fe, 'MPa', 'Eq. E3-4'), c.step,
    step('P_{n}', 'F_{cr}A_{g}', '[Fcr] · [A]', { Fcr: c.Fcr, A }, c.Fcr * A, 'kN', Q === 1 ? 'Eq. E3-1' : 'Eq. E7-1')]), slender: s }
}
/** Double angles about the axis of symmetry: built-up slenderness of E6 and flexural-torsional buckling of E4 (E7 with Q < 1). */
export function flexuralTorsional(label, { sec, KL, Fy, a, conn, lead = [] }) {
  const so = KL / sec.rop; const ai = a / sec.rz; const tight = conn !== 'SNUG'
  const sm = tight ? (ai <= 40 ? so : Math.hypot(so, 0.5 * ai)) : Math.hypot(so, ai)
  const Fey = Math.PI ** 2 * E / sm ** 2; const Fz = G * sec.J / (sec.A * sec.r02); const { H, Q } = sec
  const ftb = (x, z) => (x + z) / (2 * H) * (1 - Math.sqrt(1 - 4 * x * z * H / (x + z) ** 2)); const T = '([a] + [b]) / (2 · [H]) · (1 − √(1 − 4 · [a] · [b] · [H] / ([a] + [b])^{2}))'
  const steps = [...lead, step('(KL/r)_{o}', 'KL/r_{op}', '[KL] / [r]', { KL, r: sec.rop }, so, '', 'E6.1'), step('a/r_{i}', 'a/r_{z}', '[a] / [r]', { a, r: sec.rz }, ai, '', 'E6.1'),
    tight ? (ai <= 40 ? step('(KL/r)_{m}', '(KL/r)_{o}', '[s]', { s: so }, sm, '', 'Eq. E6-2a') : step('(KL/r)_{m}', '√[(KL/r)_{o}^{2} + (K_{i}a/r_{i})^{2}], K_{i} = 0.50', '√([s]^{2} + (0.5 · [a])^{2})', { s: so, a: ai }, sm, '', 'Eq. E6-2b')) : step('(KL/r)_{m}', '√[(KL/r)_{o}^{2} + (a/r_{i})^{2}]', '√([s]^{2} + [a]^{2})', { s: so, a: ai }, sm, '', 'Eq. E6-1'),
    step('F_{ey}', 'π^{2}E/(KL/r)_{m}^{2}', 'π^{2} · [E] / [s]^{2}', { E, s: sm }, Fey, 'MPa', 'Eq. E3-4'),
    step('y_{o}', 'ȳ − t/2', '[y] − [t] / 2', { y: sec.ybar, t: sec.t }, sec.y0, 'mm', 'E4'), step('r̄_{o}^{2}', 'y_{o}^{2} + (I_{x} + I_{y})/A_{g}', '[y]^{2} + ([a] + [b]) / [A]', { y: sec.y0, a: sec.Iip, b: sec.Iop, A: sec.A }, sec.r02, 'mm²', 'Eq. E4-11'),
    step('H', '1 − y_{o}^{2}/r̄_{o}^{2}', '1 − [y]^{2} / [r]', { y: sec.y0, r: sec.r02 }, H, '', 'Eq. E4-10'), step('J', '2(b + d − t)t^{3}/3', '2 · ([b] + [d] − [t]) · [t]^{3} / 3', { b: sec.b, d: sec.d, t: sec.t }, sec.J, 'mm⁴', 'E4'),
    step('F_{crz}', 'GJ/(A_{g}r̄_{o}^{2})', '[G] · [J] / ([A] · [r])', { G, J: sec.J, A: sec.A, r: sec.r02 }, Fz, 'MPa', 'Eq. E4-3')]
  let Fcr
  if (Q === 1) { const y = curve(Fey, Fy, 1, 'F_{cry}'); Fcr = ftb(y.Fcr, Fz); steps.push(y.step, step('F_{cr}', '[(F_{cry} + F_{crz})/(2H)]·[1 − √(1 − 4F_{cry}F_{crz}H/(F_{cry} + F_{crz})^{2})]', T, { a: y.Fcr, b: Fz, H }, Fcr, 'MPa', 'Eq. E4-2')) } else {
    const Fe = ftb(Fey, Fz); const c = curve(Fe, Fy, Q); Fcr = c.Fcr
    steps.push(step('F_{e}', '[(F_{ey} + F_{ez})/(2H)]·[1 − √(1 − 4F_{ey}F_{ez}H/(F_{ey} + F_{ez})^{2})]', T, { a: Fey, b: Fz, H }, Fe, 'MPa', 'Eq. E4-5'), c.step)
  }
  steps.push(step('P_{n}', 'F_{cr}A_{g}', '[Fcr] · [A]', { Fcr, A: sec.A }, Fcr * sec.A, 'kN', Q === 1 ? 'Eq. E4-1' : 'Eq. E7-1'))
  return { ...limit(label, Fcr * sec.A, 0.9, 'kN', Q === 1 ? 'E4, E6' : 'E7, E4, E6', steps), slender: sm }
}

/** Block shear: the weakest of the tear-out shapes of `lines` (positions across the width, from the heel or one edge). `heel`: no free edge at 0. */
export function blockOf({ lines, width, heel, lv, rows, dn, t, Fy, Fu }) {
  const n = lines.length; const first = lines[0]; const last = lines[n - 1]; const shapes = []
  if (n > 1) shapes.push({ planes: 2, wt: last - first - (n - 1) * dn, how: ['giữa hai hàng ngoài cùng', 'between the outer lines'] })
  shapes.push({ planes: 1, wt: width - first - (n - 0.5) * dn, how: [heel ? 'từ hàng gần sống đến mép cánh' : 'từ hàng đầu đến mép xa', heel ? 'from the line next to the heel to the toe' : 'from the first line to the far edge'] })
  if (!heel) shapes.push({ planes: 1, wt: last - (n - 0.5) * dn, how: ['từ hàng cuối đến mép gần', 'from the last line to the near edge'] })
  const all = shapes.map(s => { const Agv = s.planes * lv * t; const Anv = s.planes * (lv - (rows - 0.5) * dn) * t; const Ant = Math.max(0, s.wt) * t; return { ...s, Agv, Anv, Ant, Rn: Math.min(0.6 * Fu * Math.max(0, Anv), 0.6 * Fy * Agv) + Fu * Ant } })
  const w = all.reduce((a, c) => (c.Rn < a.Rn ? c : a)); const state = P.blockShear({ Agv: w.Agv, Anv: w.Anv, Ant: w.Ant, Fy, Fu })
  return { ...state, shape: w, steps: [given('n_{v}', w.planes, '', 'J4.3', ['số mặt cắt của dạng phá hoại chi phối', 'shear planes of the governing shape']), given('b_{nt}', Math.max(0, w.wt), 'mm', 'J4.3', [`bề rộng thực chịu kéo, ${w.how[0]}`, `net tension width, ${w.how[1]}`]),
    step('A_{gv}', 'n_{v}l_{v}t', '[n] · [l] · [t]', { n: w.planes, l: lv, t }, w.Agv, 'mm²', 'J4.3'), step('A_{nv}', 'n_{v}[l_{v} − (n_{r} − 0.5)(d_{h} + 2)]t', '[n] · ([l] − ([r] − 0.5) · [d]) · [t]', { n: w.planes, l: lv, r: rows, d: dn, t }, w.Anv, 'mm²', 'J4.3'),
    step('A_{nt}', 'b_{nt}t', '[b] · [t]', { b: Math.max(0, w.wt), t }, w.Ant, 'mm²', 'J4.3'), state.steps[3]] }
}

/** Lengths in the plane of the bracing that the checks and the figures share. */
export function layout(i) {
  const Wd = fin(i.W, 1); const Hd = fin(i.H, 1); const L = Math.hypot(Wd, Hd); const theta = Math.atan2(Hd, Wd); const sin = Math.abs(Math.sin(2 * theta)); const cos = Math.abs(Math.cos(2 * theta))
  const pin = i.type === 'PIN'; const shape = shapeOf(i); const flat = shape === 'FLAT'; const m = i.brace ?? {}; const b = fin(m.b)
  // Reference line: the bolt gage line of an angle; the middle of the width for flat bars and for angles without any bolt (g_{1} is then not asked).
  const g1 = flat || (!pin && i.attach === 'WELD' && i.cattach === 'WELD') ? b / 2 : fin(m.g1)
  const sec = section(shape, m, !pin && shape === '2L' ? fin(i.plate?.t) : 0)
  const o0 = -g1; const o1 = b - g1; const hw = Math.max(g1, b - g1) // band of a brace about its reference line
  const bolted = !pin && i.attach !== 'WELD'; const rows = bolted ? Math.max(1, Math.round(fin(i.rows, 1))) : 0; const columns = bolted ? Math.max(1, Math.round(fin(i.columns, 1))) : 1; const gauge = columns > 1 ? fin(i.gauge) : 0; const pitch = fin(i.pitch)
  const offs = Array.from({ length: columns }, (_, k) => (flat ? (k - (columns - 1) / 2) * gauge : k * gauge)); const lines = offs.map(o => o + g1) // from the heel or edge
  const c = fin(i.plate?.c); const len = bolted ? (rows - 1) * pitch : fin(i.l); const near = bolted ? c + fin(i.edge) : c; const far = near + len; const half = bolted ? far + fin(i.edgeP) : far + 20
  const oc = bolted ? (offs[0] + offs[columns - 1]) / 2 : (o0 + o1) / 2; const bp = fin(i.plate?.b)
  const cb = pin || i.cattach !== 'WELD'; const nc = pin ? 1 : cb ? Math.max(1, Math.round(fin(i.nc, 1))) : 0; const pc = nc > 1 ? fin(i.pc) : 0
  const s1 = Array.from({ length: nc }, (_, k) => (k - (nc - 1) / 2) * pc)
  // Least c: the cut end of brace 2 (offsets o0..o1 at ±c along brace 2) has to stay outside the band o0..o1 of brace 1. Across brace 1 a point (a, o) of brace 2 lies at −a·sin 2θ + o·cos 2θ.
  const k2 = Math.cos(2 * theta); const cmin = sin > 1e-9 ? Math.max(Math.max(o0 * k2, o1 * k2) - o0, o1 - Math.min(o0 * k2, o1 * k2)) / sin : Infinity
  // Attachment to brace 1 in the axes of the plate: a point (a, o) of brace 1 lies at a·sin 2θ + o·cos 2θ across and at a·cos 2θ − o·sin 2θ along brace 2.
  const lc = fin(i.lc); const node = pin ? [] : cb ? s1.map(a => [a, 0]) : [-lc / 2, lc / 2].flatMap(a => [[a, o0], [a, o1]])
  const inside = node.reduce((q, [a, o]) => ({ side: Math.min(q.side, bp / 2 - Math.abs(a * sin + o * k2 - oc)), end: Math.min(q.end, half - Math.abs(a * k2 - o * sin)) }), { side: Infinity, end: Infinity })
  return { L, theta, sin, cos, inside, pin, shape, flat, sec, b, g1, o0, o1, hw, bolted, rows, columns, gauge, pitch, offs, lines, c, len, near, far, half, oc, bp, cb, nc, pc, s1, cmin }
}
function geometryErrors(i) {
  const g = layout(i); const out = new Set(); const m = i.brace; const anyBolt = g.pin || g.bolted || g.cb; const dh = anyBolt ? B.bolt({ ...i.bolt, hole: 'STD' }).dh : 0
  if (!g.flat && !(m.t < m.b && m.t < m.d)) out.add('brace.t')
  if (!g.flat && anyBolt && !(m.g1 - dh / 2 >= m.t && m.g1 + dh / 2 < m.b)) out.add('brace.g1')
  if (g.flat && anyBolt && dh >= m.b) out.add('brace.b')
  // Half a brace has to hold the splice and an end connection that is as long as one half of the splice (it takes the same force).
  if (g.pin ? g.cmin >= g.L / 2 : 2 * g.half - g.c > g.L / 2) { out.add('W'); out.add('H') }
  if (g.pin) return [...out]
  if (g.c < g.cmin) out.add('plate.c')
  if (g.bolted) {
    if (g.columns > 1 && (g.flat ? (g.columns - 1) * g.gauge + dh >= m.b : g.lines[g.columns - 1] + dh / 2 >= m.b)) out.add('gauge')
    if (g.bp <= (g.columns - 1) * g.gauge + dh) out.add('plate.b')
  } else if (g.bp < m.b) out.add('plate.b')
  // Holes and welds of the attachment to brace 1 have to lie on the plate.
  if (g.cb && g.nc > 1) { if (g.inside.side <= dh / 2) { out.add('plate.b'); out.add('pc') } if (g.inside.end <= dh / 2) out.add('pc') }
  if (!g.cb) { if (g.inside.side < 0) { out.add('plate.b'); out.add('lc') } if (g.inside.end < 0) out.add('lc') }
  return [...out]
}

const isSplice = f => f.type !== 'PIN'; const isAngle = f => shapeOf(f) !== 'FLAT'; const is2L = f => isSplice(f) && f.shape === '2L'
const boltedSplice = f => isSplice(f) && f.attach === 'BOLT'; const weldedSplice = f => isSplice(f) && f.attach === 'WELD'
const boltedNode = f => !isSplice(f) || f.cattach === 'BOLT'; const weldedNode = f => isSplice(f) && f.cattach === 'WELD'
const anyBolts = f => boltedSplice(f) || boltedNode(f); const anyWelds = f => weldedSplice(f) || weldedNode(f)

/** Compression of one brace: in the plane with K = 0.5, out of the plane with K from the restraint of the other brace. */
function strut(ctx, i, g, n, own, other) {
  const C = Math.max(0, -own); if (!(C > 0)) return 0
  const { sec, L } = g; const m = i.brace; const name = n === 1 ? B1 : nameOf2(g.pin); const id = `c${n}`
  const continuous = n === 1 || g.pin; const lead = [...sec.steps]
  let K
  if (i.kmode === 'USER') { K = i.Kuser; lead.push(given('K_{op}', K, '', '', ['do người dùng nhập', 'entered by the user'])) } else {
    const r = effectiveK({ C, N: other, strut: continuous ? 'CONT' : 'HINGED', restraint: n === 2 || g.pin ? 'CONT' : 'HINGED' })
    K = r.K; lead.push(...r.steps)
  }
  const ratios = []; const out = [`${name[0]}: mất ổn định ngoài mặt phẳng`, `${name[1]}: out-of-plane buckling`]
  if (sec.shape === 'L') {
    if (sec.lam > 20) ctx.review(`${id}Out`, 'brace', [`${name[0]}: mất ổn định do nén`, `${name[1]}: compression buckling`], ['Thép góc đơn có b/t > 20: phải tính mất ổn định uốn xoắn theo E4, không nằm trong phạm vi.', 'Single angle with b/t > 20: flexural-torsional buckling to E4 is required and is outside the scope.'])
    else { const s = flexural([`${name[0]}: mất ổn định quanh trục chính yếu z`, `${name[1]}: buckling about the minor principal axis z`], { A: sec.A, KL: K * L, r: sec.rz, Fy: m.Fy, Q: sec.Q, lead }); ratios.push(ctx.check(`${id}Out`, 'brace', s, C)); g.slender = Math.max(g.slender ?? 0, s.slender) }
    return Math.max(0, ...ratios)
  }
  const kin = given('K_{ip}', 0.5, '', C72, ['giao điểm là điểm giằng trong mặt phẳng', 'the crossing is a braced point in the plane'])
  const a = flexural([`${name[0]}: mất ổn định trong mặt phẳng`, `${name[1]}: in-plane buckling`], { A: sec.A, KL: 0.5 * L, r: sec.rip, Fy: m.Fy, Q: sec.Q, lead: [...sec.steps, kin] })
  ratios.push(ctx.check(`${id}In`, 'brace', a, C)); let governing = a.slender
  const s = sec.shape === '2L' ? flexuralTorsional(out, { sec, KL: K * L, Fy: m.Fy, a: m.a, conn: m.conn, lead }) : flexural(out, { A: sec.A, KL: K * L, r: sec.rop, Fy: m.Fy, lead })
  ratios.push(ctx.check(`${id}Out`, 'brace', s, C)); governing = Math.max(governing, s.slender)
  if (sec.shape === '2L') ctx.rule('stitch', ['Thép góc ghép: a/r_{i} ≤ 0,75 độ mảnh chi phối', 'Built-up angles: a/r_{i} ≤ 0.75 of the governing slenderness'], m.a / sec.rz, 0.75 * governing, 'max', 'E6.2', '')
  g.slender = Math.max(g.slender ?? 0, governing)
  return Math.max(0, ...ratios)
}
const yieldOf = (A, Fy) => limit(['Chảy dẻo tiết diện nguyên', 'Yielding of the gross section'], Fy * A, 0.9, 'kN', 'D2', [step('P_{n}', 'F_{y}A_{g}', '[Fy] · [A]', { Fy, A }, Fy * A, 'kN', 'Eq. D2-1')])
const ruptureOf = (An, U, Fu, label, lead = []) => limit(label, Fu * An * U, 0.75, 'kN', 'D2', [...lead, step('A_{e}', 'A_{n}U', '[An] · [U]', { An, U }, An * U, 'mm²', 'Eq. D3-1'), step('P_{n}', 'F_{u}A_{e}', '[Fu] · [Ae]', { Fu, Ae: An * U }, Fu * An * U, 'kN', 'Eq. D2-2')])

export const crossBrace = {
  id: 'cross_brace', title: ['Giao điểm giằng chữ X', 'X-bracing intersection'],
  basis: ['AISC 360-10 D, E (E3, E4, E6, E7), J và Appendix 6; chiều dài tính toán của thanh nén trong hệ giằng chữ X theo phân tích ổn định đàn hồi, đối chiếu AISC 360-16 Commentary 7.2.', 'AISC 360-10 D, E (E3, E4, E6, E7), J and Appendix 6; effective length of the compression brace of X-bracing by elastic buckling analysis, compared with AISC 360-16 Commentary 7.2.'],
  scope: ['Hai thanh giằng cùng tiết diện, cùng chiều dài, cắt nhau tại giữa nhịp. Thanh 1 liên tục; thanh 2 bị cắt và nối qua bản thép tại giao điểm bằng bu lông hoặc hàn góc, hoặc cả hai thanh liên tục và nối với nhau bằng một bu lông. Tiết diện: hai thép góc ghép, thép góc đơn, thép dẹt.', 'Two braces of the same section and length that cross at mid-length. Brace 1 runs through; brace 2 is cut and spliced through a plate at the crossing with bolts or fillet welds, or both braces run through and are joined by one bolt. Sections: double angles, single angles, flat bars.'],
  sections: [
    { title: ['Hệ giằng chữ X', 'X-bracing'], fields: [num('W', 'Bề rộng ô giằng giữa các điểm giao trục W', 'Bay width between work points W', 5000), num('H', 'Chiều cao ô giằng giữa các điểm giao trục H', 'Bay height between work points H', 3500),
      pick('type', 'Cấu tạo tại giao điểm', 'Detail at the crossing', 'SPLICE', [['SPLICE', 'Thanh 2 gián đoạn, nối qua bản thép', 'Brace 2 interrupted, spliced through a plate'], ['PIN', 'Hai thanh liên tục, một bu lông tại giao điểm', 'Both braces continuous, one bolt at the crossing']]),
      pick('kmode', 'Hệ số chiều dài tính toán ngoài mặt phẳng', 'Out-of-plane effective length factor', 'ANALYSIS', [['ANALYSIS', 'Phân tích ổn định đàn hồi của hai thanh', 'Elastic buckling analysis of the two braces'], ['USER', 'Nhập K', 'Enter K']]),
      num('Kuser', 'K ngoài mặt phẳng, theo chiều dài cả thanh', 'Out-of-plane K, on the full brace length', 0.5, { min: 0.5, max: 2, show: f => f.kmode === 'USER' })] },
    { title: ['Thanh giằng (hai thanh cùng tiết diện)', 'Braces (both of the same section)'], fields: [
      pick('shape', 'Tiết diện', 'Section', '2L', [['2L', 'Hai thép góc ghép, bản nối ở giữa', 'Double angles, plate between'], ['L', 'Thép góc đơn', 'Single angle'], ['FLAT', 'Thép dẹt', 'Flat bar']], { show: isSplice }),
      pick('shape1', 'Tiết diện', 'Section', 'L', [['L', 'Thép góc đơn, lưng áp lưng', 'Single angles, back to back'], ['FLAT', 'Thép dẹt', 'Flat bars']], { show: f => !isSplice(f) }),
      num('brace.b', 'Cánh liên kết (trong mặt phẳng giằng) hoặc bề rộng thép dẹt b', 'Connected leg (in the bracing plane) or flat bar width b', 100), num('brace.d', 'Cánh vuông góc mặt phẳng giằng d', 'Outstanding leg d', 100, { show: isAngle }), num('brace.t', 'Chiều dày t', 'Thickness t', 10),
      num('brace.g1', 'Đường bu lông cách sống thép góc g_{1}', 'Bolt gage line from the heel g_{1}', 55, { show: f => isAngle(f) && anyBolts(f) }), ...F.steelFields('brace'),
      num('brace.a', 'Khoảng cách bản đệm ghép hai thép góc a', 'Spacing of the connectors between the angles a', 600, { show: is2L }),
      pick('brace.conn', 'Liên kết tại bản đệm', 'Intermediate connectors', 'TIGHT', [['TIGHT', 'Hàn hoặc bu lông siết căng trước', 'Welded or pretensioned bolts'], ['SNUG', 'Bu lông siết chặt thường', 'Snug-tight bolts']], { show: is2L })] },
    { title: ['Bản nối tại giao điểm', 'Centre plate'], fields: [num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', 12), num('plate.b', 'Bề rộng vuông góc thanh 2 b_{p}', 'Width normal to brace 2 b_{p}', 240), num('plate.c', 'Từ giao điểm đến đầu cắt của thanh 2, dọc trục thanh 2, c', 'Crossing to the cut end of brace 2, along brace 2, c', 110), ...F.steelFields('plate'),
      num('plate.K', 'Hệ số K của bản khi nén (0,65: hai đầu được giữ)', 'Factor K of the plate in compression (0.65: both ends held)', 0.65, { show: is2L }),
      num('plate.K1', 'Hệ số K của bản khi nén, nối chồng một mặt (1,2: hai đầu ngàm, có chuyển vị ngang)', 'Factor K of the plate in compression, lapped on one face (1.2: both ends fixed, free to sway)', 1.2, { show: f => isSplice(f) && f.shape !== '2L' })].map(q => ({ ...q, show: q.show ?? isSplice })) },
    { title: ['Nối thanh 2 vào bản', 'Brace 2 to the plate'], fields: [pick('attach', 'Kiểu', 'Type', 'BOLT', [['BOLT', 'Bu lông', 'Bolted'], ['WELD', 'Hàn góc dọc hai mép', 'Longitudinal fillets on both edges']], { show: isSplice }),
      num('rows', 'Số bu lông dọc lực mỗi hàng, mỗi nửa thanh', 'Bolts along the force per line, each half', 3, { integer: true, min: 2, max: 10, show: boltedSplice }), num('columns', 'Số hàng song song lực', 'Bolt lines along the force', 1, { integer: true, min: 1, max: 2, show: boltedSplice }),
      num('pitch', 'Bước s', 'Pitch s', 70, { show: boltedSplice }), num('gauge', 'Khoảng cách giữa hai hàng g', 'Gage between the lines g', 60, { show: f => boltedSplice(f) && f.columns > 1 }),
      num('edge', 'Từ bu lông đến đầu cắt của thanh', 'Bolt to the cut end of the brace', 40, { show: boltedSplice }), num('edgeP', 'Từ bu lông ngoài cùng đến mép bản', 'Outermost bolt to the plate end', 40, { show: boltedSplice }),
      num('l', 'Chiều dài mỗi đường hàn l', 'Length of each fillet l', 160, { show: weldedSplice }), F.weldField('w', 'Chân hàn', 'Fillet leg', 6, { show: weldedSplice })] },
    { title: ['Liên kết tại giao điểm', 'Attachment at the crossing'], fields: [pick('cattach', 'Bản nối vào thanh 1', 'Plate to brace 1', 'BOLT', [['BOLT', 'Bu lông', 'Bolted'], ['WELD', 'Hàn góc dọc hai mép thanh 1', 'Fillets along both edges of brace 1']], { show: isSplice }),
      num('nc', 'Số bu lông dọc thanh 1', 'Bolts along brace 1', 2, { integer: true, min: 1, max: 4, show: f => isSplice(f) && f.cattach === 'BOLT' }), num('pc', 'Bước bu lông dọc thanh 1', 'Bolt pitch along brace 1', 80, { show: f => isSplice(f) && f.cattach === 'BOLT' && f.nc > 1 }),
      num('lc', 'Chiều dài mỗi đường hàn vào thanh 1', 'Length of each fillet on brace 1', 120, { show: weldedNode }), F.weldField('wc', 'Chân hàn vào thanh 1', 'Fillet leg on brace 1', 6, { show: weldedNode })] },
    { title: ['Bu lông và que hàn', 'Bolts and weld metal'], fields: [...F.boltFields({ d: 20 }, { slots: false }).map(q => ({ ...q, show: f => anyBolts(f) && (!q.show || q.show(f)) })), { ...F.fexx(), show: anyWelds }] }],
  loads: [['N1', ['Lực thanh 1 N_{1} (+ kéo)', 'Brace 1 force N_{1} (+ tension)'], 'kN'], ['N2', ['Lực thanh 2 N_{2} (+ kéo)', 'Brace 2 force N_{2} (+ tension)'], 'kN']],
  cases: [{ N1: 200, N2: -250 }, { N1: -250, N2: 200 }],
  geometryErrors,
  run(ctx, i, load) {
    const g = layout(i); const { sec, L, pin } = g; const m = i.brace; const { N1, N2 } = load; const T1 = Math.max(0, N1); const T2 = Math.max(0, N2); const C2 = Math.max(0, -N2); const Cmax = Math.max(0, -N1, -N2)
    const B2 = nameOf2(pin); const anyBolt = pin || g.bolted || g.cb; const b = anyBolt ? B.bolt({ ...i.bolt, hole: 'STD' }, i.edition) : null; const dn = b ? B.deducted(b) : 0; if (b) pretensionNote(ctx, i.bolt)
    const area = sec.steps.filter(s => ['A_{g}', 'A_{1}'].includes(s.label))
    const netAt = (holes, text) => step('A_{n}', text, '[A] − [n] · [d] · [t]', { A: sec.A, n: holes * sec.n, d: dn, t: sec.t }, sec.A - holes * sec.n * dn * sec.t, 'mm²', 'B4.3b')
    const whole = given('U', 1, '', 'D3', ['lực nằm trong toàn tiết diện tại giao điểm, không truyền qua lỗ', 'the force is in the whole section at the crossing and is not transferred at the holes'])
    // Brace 1.
    ctx.check('c1Yield', 'brace', named(B1, yieldOf(sec.A, m.Fy)), T1, area)
    if (g.cb) { const An = netAt(1, 'A_{g} − n(d_{h} + 2)t'); ctx.check('c1Net', 'brace', named(B1, ruptureOf(An.value, 1, m.Fu, ['Phá hoại tiết diện thực tại lỗ ở giao điểm', 'Net section rupture at the holes of the crossing'], [...area, An, whole])), T1) }
    strut(ctx, i, g, 1, N1, N2)
    // Brace 2.
    ctx.check('c2Yield', 'brace', named(B2, yieldOf(sec.A, m.Fy)), T2, area)
    strut(ctx, i, g, 2, N2, N1)
    // Nodal brace force at the crossing.
    const Prb = 0.01 * Cmax; const need = step('P_{rb}', '0.01P_{r}', '0.01 · [P]', { P: Cmax }, Prb, 'kN', 'Eq. A-6-3')
    if (g.cb) {
      const one = B.boltTension(b)
      ctx.check('node', 'bolts', limit(['Bu lông tại giao điểm: lực giằng ngoài mặt phẳng', 'Bolts at the crossing: out-of-plane bracing force'], g.nc * one.Rn, 0.75, 'kN', 'J3.6, Appendix 6.2', [...one.steps, step('R_{n}', 'n·r_{nt}', '[n] · [r]', { n: g.nc, r: one.Rn }, g.nc * one.Rn, 'kN', 'J3.6')]), Prb, [need])
      const toe = g.flat ? m.b / 2 : m.b - m.g1
      ctx.rule('edge-node', ['Bu lông tại giao điểm: khoảng cách đến mép thanh', 'Bolt at the crossing: distance to the edge of the brace'], toe, B.minEdge(b.d), 'min', 'Table J3.4M')
      if (!pin) ctx.rule('edge-node-plate', ['Bu lông tại giao điểm: khoảng cách đến mép gần nhất của bản nối', 'Bolt at the crossing: distance to the nearest edge of the plate'], Math.min(g.inside.side, g.inside.end), B.minEdge(b.d), 'min', 'Table J3.4M')
      if (g.nc > 1) ctx.rule('pitchC', ['Bước bu lông dọc thanh 1', 'Bolt pitch along brace 1'], g.pc, 8 / 3 * b.d, 'min', 'J3.3')
    } else {
      ctx.check('nodeWeld', 'welds', W.fillet({ w: i.wc, L: i.lc, Fexx: i.weld.Fexx, lines: 2 }, ['Hàn bản nối vào thanh 1: lực giằng ngoài mặt phẳng', 'Plate to brace 1 fillets: out-of-plane bracing force']), Prb, [need])
      W.filletRules(ctx, 'nodeWeld', ['Hàn vào thanh 1', 'Weld on brace 1'], { w: i.wc, thinner: Math.min(i.plate.t, m.t), length: i.lc })
    }
    if (pin) {
      const An = netAt(1, 'A_{g} − (d_{h} + 2)t'); ctx.check('c2Net', 'brace', named(B2, ruptureOf(An.value, 1, m.Fu, ['Phá hoại tiết diện thực tại lỗ ở giao điểm', 'Net section rupture at the hole of the crossing'], [...area, An, whole])), T2)
      ctx.note('Hai thanh liên tục áp lưng vào nhau; bu lông tại giao điểm chỉ giữ hai thanh với nhau và chịu lực giằng 0,01P_{r} (Appendix 6.2), không truyền lực dọc. Nếu hai thanh không áp sát nhau phải có bản đệm dày bằng khe hở.', 'Both braces run through back to back; the bolt at the crossing only ties them together and takes the bracing force 0.01P_{r} (Appendix 6.2), it transfers no axial force. If the braces are not in contact a filler as thick as the gap is required.')
    } else splice(ctx, i, g, { b, dn, N2, T2, C2, area })
    // Notes.
    if (i.kmode === 'USER') ctx.note('Hệ số K ngoài mặt phẳng do người dùng nhập, áp dụng cho cả hai thanh. AISC 360-16 Commentary 7.2 cho phép 0,5L cả trong và ngoài mặt phẳng khi hai thanh cùng tiết diện, nối với nhau tại giữa nhịp và lực kéo, nén xấp xỉ bằng nhau; mối nối gián đoạn hoặc lực không cân bằng có thể cần chiều dài lớn hơn.', 'The out-of-plane K is entered by the user and applies to both braces. AISC 360-16 Commentary 7.2 permits 0.5L in and out of the plane for identical braces attached at mid-length with about equal tension and compression; discontinuous midpoint connections or unbalanced forces may need a greater length.')
    else ctx.note('Chiều dài tính toán ngoài mặt phẳng lấy từ phân tích ổn định đàn hồi của cặp thanh khi hai lực tăng tỉ lệ (E3 cho phép F_{e} từ phân tích mất ổn định đàn hồi): thanh nén tựa lên lò xo tại giữa nhịp do thanh kia tạo ra, nên K chỉ phụ thuộc ρ = N/C. Thanh liên tục giữ bằng độ cứng uốn và lực dọc của nó; thanh gián đoạn được coi là khớp tại mối nối (bỏ qua độ cứng uốn của bản nối, thiên về an toàn) nên chỉ giữ như dây căng, k = 4N/L. Với hai thanh liên tục giống nhau, mô hình cho K = 0,5 khi N ≥ 0,60C và K = 0,71 khi N = 0, phù hợp với Picard và Beaulieu (AISC Engineering Journal, 1987; nguồn thứ cấp) và AISC 360-16 Commentary 7.2. Sai lệch lắp ghép tại mối nối gián đoạn không nằm trong mô hình.', 'The out-of-plane effective length comes from an elastic buckling analysis of the pair of braces with both forces growing in proportion (E3 permits F_{e} from an elastic buckling analysis): the strut rests on the spring that the other brace forms at mid-length, so K depends on ρ = N/C only. A continuous brace restrains by its bending stiffness and its axial force; the interrupted brace is taken as hinged at the splice (the bending stiffness of the plate is ignored, on the safe side), so it restrains only as a taut string, k = 4N/L. For two identical continuous braces the model gives K = 0.5 for N ≥ 0.60C and K = 0.71 for N = 0, in line with Picard and Beaulieu (AISC Engineering Journal, 1987; secondary source) and AISC 360-16 Commentary 7.2. Fit-up misalignment at the interrupted splice is not part of the model.')
    ctx.note('Trong mặt phẳng giằng, giao điểm là điểm giằng: KL = 0,5L (AISC 360-16 Commentary 7.2). Lực giằng tại giao điểm lấy 0,01P_{r} theo Eq. A-6-3; yêu cầu độ cứng Eq. A-6-4 không áp dụng vì độ cứng giữ đã nằm trong phân tích ổn định.', 'In the plane of the bracing the crossing is a braced point: KL = 0.5L (AISC 360-16 Commentary 7.2). The bracing force at the crossing is 0.01P_{r} from Eq. A-6-3; the stiffness requirement of Eq. A-6-4 is not applied because the restraint stiffness is part of the buckling analysis.')
    if (sec.shape === 'L') ctx.note('Thép góc đơn chịu nén: mục E5 không dùng cho giằng chữ X (AISC 360-10 Commentary E5). Ở đây thanh được tính như cấu kiện nén đúng tâm quanh trục chính yếu z với chiều dài KL ≥ 0,5L; độ lệch tâm của liên kết qua một cánh không được xét (El-Tayem và Goel, AISC Engineering Journal, 1986, đề nghị 0,85 lần nửa đường chéo cho trường hợp này; nguồn thứ cấp). Bên thẩm tra cần chấp nhận giả thiết này, hoặc thiết kế giằng chỉ chịu kéo.', 'Single angles in compression: Section E5 is not meant for X-bracing (AISC 360-10 Commentary E5). Here the brace is treated as a concentrically loaded member buckling about the minor principal axis z with KL ≥ 0.5L; the eccentricity of the connection through one leg is not considered (El-Tayem and Goel, AISC Engineering Journal, 1986, propose 0.85 times the half diagonal for this case; secondary source). The reviewer has to accept this assumption, or the bracing is designed as tension-only.')
    if (sec.shape === '2L') ctx.note('Hai thép góc ghép: mất ổn định ngoài mặt phẳng tính theo E4 (uốn xoắn) với độ mảnh điều chỉnh của E6.1; liên kết đầu thanh phải hàn hoặc dùng bu lông siết căng trước (E6.1). Tính chất tiết diện tính từ kích thước cánh, bỏ qua góc lượn.', 'Double angles: out-of-plane buckling follows E4 (flexural-torsional) with the modified slenderness of E6.1; the end connections have to be welded or pretensioned (E6.1). Section properties come from the leg sizes, root fillets ignored.')
    if (sec.shape === 'FLAT') ctx.note('Thép dẹt có độ mảnh ngoài mặt phẳng rất lớn: thông thường hệ giằng thép dẹt được thiết kế chỉ chịu kéo (nhập lực nén bằng 0).', 'Flat bars are very slender out of the plane: such bracing is normally designed as tension-only (enter zero compression).')
    if ((g.slender ?? 0) > 200) ctx.note('Độ mảnh KL/r của thanh nén vượt 200, lớn hơn giá trị nên dùng theo E2.', 'The slenderness KL/r of the compression brace exceeds 200, more than E2 advises.')
    ctx.note('Chưa kiểm tra: liên kết đầu thanh giằng vào bản mã góc (dùng module giằng liên kết bản mã), yêu cầu kháng chấn (AISC Seismic Provisions), mỏi, thanh HSS xẻ rãnh và thanh tròn có ren. Hai thanh phải cùng tiết diện và cắt nhau tại giữa chiều dài.', 'Not checked: the end connections of the braces to the corner gussets (use the brace to gusset module), seismic requirements (AISC Seismic Provisions), fatigue, slotted HSS braces and threaded rods. The braces have to be of the same section and cross at mid-length.')
    return { L, theta: g.theta * 180 / Math.PI }
  },
  figure,
}

/**
 * Bolts of one half of the splice, bolt by bolt (User Note of J3.6). Under tension the bolt next to the crossing tears out of the cut
 * end of the brace and the outermost bolt out of the plate end: two different bolts. Under compression no free edge lies ahead of a bolt.
 */
export function lapBolts(ctx, b, { rows, columns, pitch, planes, long, tension, plate, brace }) {
  const k = long ? 0.833 : 1; const rnv = planes * b.Fnv * b.Ab * k
  const bear = (ply, lc, name) => B.boltBearing(ctx, b, { lc, t: ply.t, Fu: ply.Fu }, name)
  const [p1, p2] = [bear(plate, pitch - b.dl, 'r_{ni1}'), bear(brace, pitch - b.dl, 'r_{ni2}')]; const ri = Math.min(rnv, p1.Rn, p2.Rn)
  const steps = [step('r_{nv}', long ? 'n_{s}F_{nv}A_{b}·0.833' : 'n_{s}F_{nv}A_{b}', '[n] · [Fnv] · [Ab] · [k]', { n: planes, Fnv: b.Fnv, Ab: b.Ab, k }, rnv, 'kN', 'Eq. J3-1'), ...p1.steps, ...p2.steps]
  const inner = step('r_{i}', ['min(r_{nv}; r_{ni1}; r_{ni2}), 1: bản, 2: thanh', 'min(r_{nv}; r_{ni1}; r_{ni2}), 1: plate, 2: brace'], 'min([v] ; [a] ; [b])', { v: rnv, a: p1.Rn, b: p2.Rn }, ri, 'kN', 'J3.6, J3.10')
  let Rn
  if (tension) {
    const [e1, e2] = [bear(plate, plate.edge - b.dl / 2, 'r_{ne1}'), bear(brace, brace.edge - b.dl / 2, 'r_{ne2}')]; const ra = Math.min(rnv, e2.Rn, p1.Rn); const ro = Math.min(rnv, e1.Rn, p2.Rn); Rn = columns * (ra + ro + (rows - 2) * ri)
    steps.push(...e1.steps, ...e2.steps, inner, step('r_{a}', ['min(r_{nv}; r_{ne2}; r_{ni1}), bu lông gần giao điểm nhất', 'min(r_{nv}; r_{ne2}; r_{ni1}), bolt nearest to the crossing'], 'min([v] ; [a] ; [b])', { v: rnv, a: e2.Rn, b: p1.Rn }, ra, 'kN', 'J3.6, J3.10'),
      step('r_{o}', ['min(r_{nv}; r_{ne1}; r_{ni2}), bu lông ngoài cùng', 'min(r_{nv}; r_{ne1}; r_{ni2}), outermost bolt'], 'min([v] ; [a] ; [b])', { v: rnv, a: e1.Rn, b: p2.Rn }, ro, 'kN', 'J3.6, J3.10'),
      step('R_{n}', 'n_{c}[r_{a} + r_{o} + (n_{r} − 2)r_{i}]', '[c] · ([a] + [o] + ([r] − 2) · [i])', { c: columns, a: ra, o: ro, r: rows, i: ri }, Rn, 'kN', 'J3.6, J3.10'))
  } else { Rn = columns * rows * ri; steps.push(inner, step('R_{n}', 'n_{c}n_{r}r_{i}', '[c] · [r] · [i]', { c: columns, r: rows, i: ri }, Rn, 'kN', 'J3.6, J3.10')) }
  return limit(['Nhóm bu lông: cắt, ép mặt và xé rách', 'Bolt group: shear, bearing and tearout'], Rn, 0.75, 'kN', 'J3.6, J3.10', steps)
}
/**
 * Plate lapped on one face in compression: H1-1 with the moment N·e of the lap. The plate takes the whole moment, so that the brace stays
 * concentrically loaded (a lower bound distribution). Both laps are on the same face, so the moment is constant between them: C_m = 1.
 */
function lapEccentricity(ctx, { C, t, tp, width, L, K, Fy, axial }) {
  const e = (t + tp) / 2; const M = C * e; const Pc = ctx.available(axial.Rn, axial.phi); const Mn = Fy * width * tp ** 2 / 4; const Mc = ctx.available(Mn, 0.9)
  const I = width * tp ** 3 / 12; const Pe = Math.PI ** 2 * E * I / (K * L) ** 2; const al = ctx.lrfd ? 1 : 1.6; const q = C / Pc
  const label = ['Bản nối: nén và uốn do độ lệch tâm của mối nối chồng một mặt', 'Centre plate: compression and bending from the eccentricity of the single lap']
  const lead = [step('e', '(t + t_{p})/2', '([t] + [p]) / 2', { t, p: tp }, e, 'mm', 'AISC Design Guide 24, 5.2'), step('M', 'P_{r}e', '[P] · [e]', { P: C, e }, M, 'kN·m'), step('I', 'l_{w}t_{p}^{3}/12', '[w] · [t]^{3} / 12', { w: width, t: tp }, I, 'mm⁴'),
    step('P_{e1}', 'π^{2}EI/(KL)^{2}', 'π^{2} · [E] · [I] / ([K] · [L])^{2}', { E, I, K, L }, Pe, 'kN', 'Eq. A-8-5'), ctx.design(axial.Rn, axial.phi, 'kN', axial.clause, 'P_{n}'), step('P_{r}/P_{c}', '', '[P] / [c]', { P: C, c: Pc }, q, '', 'H1.1')]
  // Beyond the elastic buckling load no amplified moment exists; P_c ≤ 0.9·0.877P_{e1} (LRFD), so P_r/P_c alone is above 1.
  if (al * C >= Pe) { ctx.interaction('plateLap', 'plate', label, q, [...lead, step(['Tỉ số', 'Ratio'], ['αP_{r} ≥ P_{e1}: bản mất ổn định', 'αP_{r} ≥ P_{e1}: the plate buckles'], '[q]', { q }, q, '', 'Eq. A-8-3')], 'H1.1, Appendix 8'); return }
  const B1x = 1 / (1 - al * C / Pe); const Mr = B1x * M; const m = Mr / Mc; const ratio = q >= 0.2 ? q + 8 / 9 * m : q / 2 + m
  ctx.interaction('plateLap', 'plate', label, ratio, [...lead,
    step('B_{1}', 'C_{m}/(1 − αP_{r}/P_{e1}), C_{m} = 1', '1 / (1 − [a] · [P] / [Pe])', { a: al, P: C, Pe }, B1x, '', 'Eq. A-8-3'), step('M_{r}', 'B_{1}M', '[B] · [M]', { B: B1x, M }, Mr, 'kN·m', 'Eq. A-8-1'),
    step('M_{n}', 'F_{y}l_{w}t_{p}^{2}/4', '[Fy] · [w] · [t]^{2} / 4', { Fy, w: width, t: tp }, Mn, 'kN·m', 'Eq. F11-1'), ctx.design(Mn, 0.9, 'kN·m', 'F11.1', 'M_{n}'),
    q >= 0.2 ? step(['Tỉ số', 'Ratio'], 'P_{r}/P_{c} + (8/9)M_{r}/M_{c}', '[q] + 8 / 9 · [M] / [c]', { q, M: Mr, c: Mc }, ratio, '', 'Eq. H1-1a') : step(['Tỉ số', 'Ratio'], 'P_{r}/(2P_{c}) + M_{r}/M_{c}', '[q] / 2 + [M] / [c]', { q, M: Mr, c: Mc }, ratio, '', 'Eq. H1-1b')], 'H1.1, Appendix 8')
}

/** Splice of brace 2 through the centre plate. */
function splice(ctx, i, g, { b, dn, N2, T2, C2, area }) {
  const { sec } = g; const m = i.brace; const p = i.plate; const N = Math.abs(N2); const B2 = nameOf2(false); const tb = sec.n * sec.t
  let lw
  if (g.bolted) {
    const n = g.rows * g.columns; const Lc = g.len; const lvB = Lc + i.edge; const lvP = Lc + i.edgeP
    ctx.check('bolts', 'bolts', lapBolts(ctx, b, { rows: g.rows, columns: g.columns, pitch: g.pitch, planes: sec.n, long: Lc > 965, tension: N2 >= 0, plate: { t: p.t, Fu: p.Fu, edge: i.edgeP }, brace: { t: tb, Fu: m.Fu, edge: i.edge } }), N)
    slipCheck(ctx, b, 'slip', 'bolts', N, n, sec.n)
    // Brace 2 at the splice.
    const An = step('A_{n}', 'A_{g} − n(d_{h} + 2)t', '[A] − [n] · [d] · [t]', { A: sec.A, n: g.columns * sec.n, d: dn, t: sec.t }, sec.A - g.columns * sec.n * dn * sec.t, 'mm²', 'B4.3b')
    let U; let us
    if (g.flat) { U = 1; us = [given('U', 1, '', 'Table D3.1, Case 1', ['lực truyền trực tiếp qua toàn tiết diện', 'the force is transferred by the whole section'])] } else {
      const U2 = Math.max(0, 1 - sec.xbar / Lc); const U8 = g.rows >= 4 ? 0.8 : g.rows === 3 ? 0.6 : 0; U = Math.max(U2, U8)
      us = [step('U', U8 > U2 ? ['max(1 − x̄/l; U theo Case 8)', 'max(1 − x̄/l; U of Case 8)'] : '1 − x̄/l', 'max(0 ; 1 − [x] / [l] ; [u])', { x: sec.xbar, l: Lc, u: U8 }, U, '', U8 > U2 ? 'Table D3.1, Case 8' : 'Table D3.1, Case 2')]
    }
    ctx.check('c2Net', 'brace', named(B2, ruptureOf(An.value, U, m.Fu, ['Phá hoại tiết diện thực tại mối nối', 'Net section rupture at the splice'], [...area, An, ...us])), T2)
    const lead = edge => [step('l_{v}', '(n_{r} − 1)s + l_{e}', '([r] − 1) · [s] + [e]', { r: g.rows, s: g.pitch, e: edge }, Lc + edge, 'mm', 'J4.3')]
    const bb = blockOf({ lines: g.lines, width: m.b, heel: !g.flat, lv: lvB, rows: g.rows, dn, t: tb, Fy: m.Fy, Fu: m.Fu }); ctx.check('c2Block', 'brace', named(B2, bb), T2, lead(i.edge))
    // Plate.
    const edgeSide = (g.bp - (g.columns - 1) * g.gauge) / 2; const pl = Array.from({ length: g.columns }, (_, k) => edgeSide + k * g.gauge)
    const pb = blockOf({ lines: pl, width: g.bp, heel: false, lv: lvP, rows: g.rows, dn, t: p.t, Fy: p.Fy, Fu: p.Fu }); ctx.check('plateBlock', 'plate', named(PL, pb), T2, lead(i.edgeP))
    const wh = P.whitmore({ start: (g.columns - 1) * g.gauge, length: Lc, limitWidth: g.bp }); lw = wh
    const Anp = (wh.w - g.columns * dn) * p.t
    ctx.check('plateNet', 'plate', named(PL, P.tensionRupture({ An: Anp, Fu: p.Fu, cap: wh.w * p.t }, ['Phá hoại tiết diện thực Whitmore', 'Rupture of the net Whitmore section'])), T2, [wh.step, step('A_{n}', '(l_{w} − n(d_{h} + 2))t_{p}', '([w] − [n] · [d]) · [t]', { w: wh.w, n: g.columns, d: dn, t: p.t }, Anp, 'mm²', 'B4.3b'), step('A_{g}', 'l_{w}t_{p}', '[w] · [t]', { w: wh.w, t: p.t }, wh.w * p.t, 'mm²')])
    const toe = g.flat ? (m.b - (g.columns - 1) * g.gauge) / 2 : m.b - g.lines[g.columns - 1]
    B.boltRules(ctx, b, { pitch: g.pitch, gauge: g.columns > 1 ? g.gauge : null, t: Math.min(p.t, sec.t), edges: { end: [['Từ bu lông đến đầu cắt của thanh', 'Bolt to the cut end of the brace'], i.edge], plate: [['Từ bu lông ngoài cùng đến mép bản', 'Outermost bolt to the plate end'], i.edgeP], toe: [['Từ đường bu lông đến mép cánh thanh', 'Bolt line to the edge of the brace'], toe] } })
    ctx.rule('edge-side', ['Từ đường bu lông đến mép bên của bản', 'Bolt line to the side of the plate'], edgeSide, B.minEdge(b.d), 'min', 'Table J3.4M')
  } else {
    const lines = 2 * sec.n
    ctx.check('weld', 'welds', W.fillet({ w: i.w, L: i.l, Fexx: i.weld.Fexx, lines, endLoaded: true }, ['Hàn thanh 2 vào bản nối, mỗi nửa thanh', 'Brace 2 to plate fillets, each half']), N)
    let us
    if (g.flat) { const r = i.l / m.b; const U = r >= 2 ? 1 : r >= 1.5 ? 0.87 : 0.75; us = [step('l/w', '', '[l] / [w]', { l: i.l, w: m.b }, r, '', 'Table D3.1, Case 4'), given('U', U, '', 'Table D3.1, Case 4', r >= 2 ? 'l ≥ 2w' : r >= 1.5 ? '2w > l ≥ 1.5w' : '1.5w > l ≥ w')] } else us = [step('U', '1 − x̄/l', 'max(0 ; 1 − [x] / [l])', { x: sec.xbar, l: i.l }, Math.max(0, 1 - sec.xbar / i.l), '', 'Table D3.1, Case 2')]
    ctx.check('c2Net', 'brace', named(B2, ruptureOf(sec.A, us[us.length - 1].value, m.Fu, ['Phá hoại do trễ cắt tại mối nối', 'Shear lag rupture at the splice'], [...area, ...us])), T2)
    ctx.check('c2Base', 'brace', named(B2, P.shearRupture({ Anv: lines * i.l * sec.t, Fu: m.Fu }, ['Phá hoại do cắt cạnh đường hàn', 'Shear rupture at the welds'])), N)
    ctx.check('plateBase', 'plate', named(PL, P.shearRupture({ Anv: 2 * i.l * p.t, Fu: p.Fu }, ['Phá hoại do cắt cạnh đường hàn', 'Shear rupture at the welds'])), N)
    ctx.check('plateBlock', 'plate', named(PL, P.blockShear({ Agv: 2 * i.l * p.t, Anv: 2 * i.l * p.t, Ant: m.b * p.t, Fy: p.Fy, Fu: p.Fu })), T2)
    W.filletRules(ctx, 'weld', ['Hàn thanh 2', 'Brace 2 weld'], { w: i.w, thinner: Math.min(p.t, sec.t), edge: sec.t, length: i.l })
    if (g.flat) ctx.rule('weldLength', ['Chiều dài hàn ≥ bề rộng thép dẹt', 'Weld length ≥ flat bar width'], i.l, m.b, 'min', 'J2.2b')
    lw = P.whitmore({ start: m.b, length: i.l, limitWidth: g.bp })
    ctx.note('Hai đường hàn dọc của thép góc không cần cân bằng quanh trục trọng tâm (J1.7); hai đường hàn được tính chia đều lực.', 'The two longitudinal fillets of an angle need not be balanced about its centroidal axis (J1.7); they are taken to share the force equally.')
  }
  ctx.check('whitmore', 'plate', named(PL, P.tensionYield({ Ag: lw.w * p.t, Fy: p.Fy }, ['Chảy dẻo trên tiết diện Whitmore', 'Yielding on the Whitmore section'])), N, [lw.step])
  // Section of the plate through the crossing, with the holes of the attachment to brace 1 (zigzag chain, B4.3b).
  if (g.cb) {
    const s = g.pc * g.cos; const gg = g.pc * g.sin; const gain = g.nc > 1 && gg > 0 ? s ** 2 / (4 * gg) : 0; const mh = g.nc > 1 && gain < dn ? g.nc : 1; const bn = g.bp - mh * dn + (mh - 1) * gain
    const lead = [...(g.nc > 1 ? [step('s', 'p_{c}|cos 2θ|', '[p] · [c]', { p: g.pc, c: g.cos }, s, 'mm', 'B4.3b'), step('g', 'p_{c}·sin 2θ', '[p] · [c]', { p: g.pc, c: g.sin }, gg, 'mm', 'B4.3b')] : []),
      step('b_{n}', 'b_{p} − m(d_{h} + 2) + (m − 1)s^{2}/(4g)', '[b] − [m] · [d] + ([m] − 1) · [q]', { b: g.bp, m: mh, d: dn, q: gain }, bn, 'mm', 'B4.3b'), step('A_{n}', 'b_{n}t_{p}', '[b] · [t]', { b: bn, t: p.t }, bn * p.t, 'mm²', 'B4.3b'), step('A_{g}', 'b_{p}t_{p}', '[b] · [t]', { b: g.bp, t: p.t }, g.bp * p.t, 'mm²')]
    ctx.check('plateCentre', 'plate', named(PL, P.tensionRupture({ An: bn * p.t, Fu: p.Fu, cap: g.bp * p.t }, ['Phá hoại tiết diện thực qua giao điểm', 'Rupture of the net section through the crossing'])), T2, lead)
  }
  const free = g.near; const single = sec.n === 1; const K = single ? p.K1 : p.K; const buckling = P.compression({ t: p.t, width: lw.w, L: free, K, Fy: p.Fy }, ['Mất ổn định do nén giữa mối nối và giao điểm', 'Compression buckling between the splice and the crossing'])
  ctx.check('plateBuckling', 'plate', named(PL, buckling), C2,
    [lw.step, given('L', free, 'mm', 'J4.4', [g.bolted ? 'từ bu lông trong cùng đến giao điểm, c + l_{e}' : 'từ đầu đường hàn đến giao điểm, c', g.bolted ? 'innermost bolt to the crossing, c + l_{e}' : 'start of the weld to the crossing, c'])])
  ctx.note('Lực của thanh 2 đi thẳng qua bản nối từ nửa thanh này sang nửa thanh kia; liên kết bản nối với thanh 1 chỉ chịu lực giằng 0,01P_{r}. Bề rộng Whitmore giới hạn bởi bề rộng bản b_{p}; nhóm bu lông hoặc đường hàn được coi là nằm giữa bề rộng bản.', 'The force of brace 2 passes straight through the plate from one half to the other; the attachment of the plate to brace 1 takes only the bracing force 0.01P_{r}. The Whitmore width is limited by the plate width b_{p}; the bolt group or the welds are taken as centred on the plate.')
  if (single && C2 > 0) lapEccentricity(ctx, { C: C2, t: sec.t, tp: p.t, width: lw.w, L: free, K, Fy: p.Fy, axial: buckling })
  if (single) ctx.note('Thanh 2 nối chồng lên một mặt của bản. Khi chịu nén, bản được kiểm tra nén và uốn đồng thời với e = (t + t_{p})/2 và K = 1,2 theo mô hình mối nối chồng lệch tâm của AISC Design Guide 24, mục 5.2; tài liệu đó chia mô men P_{r}e cho hai đầu, ở đây bản chịu toàn bộ P_{r}e (thiên về an toàn, vì thanh giằng mảnh có thể không nhận được phần mô men của nó) và mô men được khuếch đại theo Appendix 8. Khi chịu kéo, độ lệch tâm làm mối nối tự thẳng lại và không được xét. Lực kéo phụ trong bu lông hoặc đường hàn do độ lệch tâm này không được kiểm tra.', 'Brace 2 is lapped on one face of the plate. In compression the plate is checked for combined compression and bending with e = (t + t_{p})/2 and K = 1.2 after the model of the eccentric lap in AISC Design Guide 24, Section 5.2; that guide shares the moment P_{r}e between the two ends, here the plate takes all of P_{r}e (on the safe side, because a slender brace may not take its share) and the moment is amplified to Appendix 8. In tension the eccentricity tends to straighten the joint and is not considered. The additional tension in the bolts or welds from this eccentricity is not checked.')
  else ctx.note('Bản nối chịu nén được coi là được thanh 1 giữ tại giao điểm; chiều dài tự do lấy từ liên kết của nửa thanh đến giao điểm.', 'The plate in compression is taken as held by brace 1 at the crossing; its free length runs from the connection of the half brace to the crossing.')
}

// ---- figures ----
const rot = th => { const c = Math.cos(th); const s = Math.sin(th); return (a, o) => [a * c - o * s, a * s + o * c] } // along the axis, across it
/** Outlines in the plane (x to the right, y up): brace 1 along +θ, brace 2 along −θ. */
function outlines(i) {
  const g = layout(i); const r1 = rot(g.theta); const r2 = rot(-g.theta); const ext = Math.max(g.pin ? 0 : g.half, 2.2 * g.hw, 150) + 1.4 * g.hw + 90
  const band = (r, a0, a1) => [r(a0, g.o0), r(a1, g.o0), r(a1, g.o1), r(a0, g.o1)]
  const d = fin(i.bolt?.d, 20); const bolts2 = g.bolted ? [-1, 1].flatMap(s => g.offs.flatMap(o => Array.from({ length: g.rows }, (_, k) => r2(s * (g.near + k * g.pitch), o)))) : []
  const bolts1 = g.cb ? g.s1.map(s => r1(s, 0)) : []
  const welds2 = !g.pin && !g.bolted ? [-1, 1].flatMap(s => [g.o0, g.o1].map(o => [r2(s * g.near, o), r2(s * g.far, o)])) : []
  const lc = fin(i.lc); const welds1 = !g.pin && !g.cb ? [g.o0, g.o1].map(o => [r1(-lc / 2, o), r1(lc / 2, o)]) : []
  const plate = g.pin ? null : [r2(-g.half, g.oc - g.bp / 2), r2(g.half, g.oc - g.bp / 2), r2(g.half, g.oc + g.bp / 2), r2(-g.half, g.oc + g.bp / 2)]
  const two = g.pin ? [band(r2, -ext, ext)] : [band(r2, g.c, ext), band(r2, -ext, -g.c)]
  return { g, r1, r2, ext, d, one: band(r1, -ext, ext), two, plate, bolts1, bolts2, welds1, welds2 }
}
function figure(i, r, vi) {
  const f = F.canvas(760, 420); const o = outlines(i); const { g } = o; const t = fin(i.brace?.t)
  // Left: the bay to scale.
  const Wd = fin(i.W, 1); const Hd = fin(i.H, 1); const kb = F.fit(Wd, Hd, 190, 250); const v0 = f.view(30, 70, kb)
  v0.rect(0, 0, Wd, Hd, 'none'); v0.line(0, Hd, Wd, 0, F.INK, 1.6); v0.line(0, 0, Wd, Hd, F.INK, 1.6, g.pin ? {} : { 'stroke-dasharray': '7 3' }); v0.circle(Wd / 2, Hd / 2, 5 / kb, F.BOLT)
  v0.dimH(Hd + 14 / kb, 0, Wd, `W = ${show(Wd)}`); v0.dimV(Wd + 10 / kb, 0, Hd, `H = ${show(Hd)}`)
  f.text(125, 40, `L = ${show(g.L)} mm, θ = ${show(g.theta * 180 / Math.PI)}°`); f.text(125, 58, vi ? '1: liên tục (nét liền)' : '1: continuous (solid line)', { fill: F.MUTED })
  // Right: the crossing to scale, y up.
  const pts = [...o.one, ...o.two.flat(), ...(o.plate ?? [])]; const xs = pts.map(p => p[0]); const ys = pts.map(p => p[1]); const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const k = F.fit(Math.max(x1 - x0, 1), Math.max(y1 - y0, 1), 400, 300); const v = f.view(530 - (x0 + x1) / 2 * k, 215 + (y0 + y1) / 2 * k, k); const up = ps => ps.map(([x, y]) => [x, -y])
  if (g.shape === '2L') { v.poly(up(o.one), F.STEEL); if (o.plate) v.poly(up(o.plate), F.PLATE, { 'fill-opacity': 0.85 }); for (const q of o.two) v.poly(up(q), F.LIGHT, { 'fill-opacity': 0.8 }) } else { if (o.plate) v.poly(up(o.plate), F.PLATE); for (const q of g.pin ? [...o.two, o.one] : [o.one, ...o.two]) v.poly(up(q), g.pin && q === o.one ? F.STEEL : F.LIGHT, { 'fill-opacity': 0.85 }) }
  const edgeLine = (rr, a0, a1) => { const [p, q] = [rr(a0, g.o0 + t), rr(a1, g.o0 + t)]; v.line(p[0], -p[1], q[0], -q[1], F.MUTED, 0.8) }
  if (!g.flat) { edgeLine(o.r1, -o.ext, o.ext); if (g.pin) edgeLine(o.r2, -o.ext, o.ext); else { edgeLine(o.r2, g.c, o.ext); edgeLine(o.r2, -o.ext, -g.c) } }
  for (const [x, y] of [...o.bolts2, ...o.bolts1]) v.bolt(x, -y, o.d)
  for (const [p, q] of [...o.welds2, ...o.welds1]) v.line(p[0], -p[1], q[0], -q[1], F.WELD, 3)
  for (const [rr, a] of [[o.r1, o.ext], [o.r2, o.ext]]) { const [p, q] = [rr(-a, 0), rr(a, 0)]; v.line(p[0], -p[1], q[0], -q[1], F.MUTED, 0.6, { 'stroke-dasharray': '10 4 2 4' }) }
  /** Dimension between two points of the plane, moved by `off` px across. */
  const dim = (p, q, off, label) => { const dx = q[0] - p[0]; const dy = q[1] - p[1]; const len = Math.hypot(dx, dy) || 1; const nx = -dy / len * off / k; const ny = dx / len * off / k; const a = [p[0] + nx, p[1] + ny]; const c = [q[0] + nx, q[1] + ny]
    v.line(a[0], -a[1], c[0], -c[1], F.MUTED, 0.8); v.line(p[0], -p[1], a[0], -a[1], F.MUTED, 0.5); v.line(q[0], -q[1], c[0], -c[1], F.MUTED, 0.5); v.text((a[0] + c[0]) / 2 + nx * 0.55, -((a[1] + c[1]) / 2 + ny * 0.55) + 4 / k, label, { fill: F.MUTED }) }
  const [e1, e2] = [o.r1(o.ext, 0), o.r2(o.ext, 0)]; v.text(e1[0], -e1[1] - 10 / k, '1'); v.text(e2[0], -e2[1] + 20 / k, '2')
  if (!g.pin) {
    dim(o.r2(-g.half, g.oc - g.bp / 2), o.r2(g.half, g.oc - g.bp / 2), -26, show(2 * g.half)); dim(o.r2(g.half, g.oc - g.bp / 2), o.r2(g.half, g.oc + g.bp / 2), -22, `bp = ${show(g.bp)}`)
    dim(o.r2(0, g.o1), o.r2(g.c, g.o1), 16, `c = ${show(g.c)}`); if (g.bolted && g.rows > 1) dim(o.r2(-g.near, g.o1), o.r2(-g.near - g.pitch, g.o1), -16, `s = ${show(g.pitch)}`)
  }
  dim(o.r1(-o.ext, g.o0), o.r1(-o.ext, g.o1), -18, `b = ${show(g.b)}`)
  const sec = g.shape === 'FLAT' ? `${show(g.b)} × ${show(t)}` : `${g.shape} ${show(g.b)} × ${show(fin(i.brace?.d))} × ${show(t)}`
  const how = g.pin ? `1 M${o.d}` : `${g.bolted ? `2 × ${g.rows * g.columns} M${o.d}` : `${vi ? 'hàn' : 'fillets'} ${show(fin(i.w))} × ${show(fin(i.l))}`}, tp = ${show(fin(i.plate?.t))}`
  f.text(530, 22, `${vi ? 'Thanh giằng' : 'Braces'} ${sec}; ${how}`)
  f.text(530, 408, vi ? 'Chấm nâu: bu lông. Đường đỏ: hàn. Nét chấm gạch: đường chuẩn của thanh.' : 'Brown dots: bolts. Red lines: welds. Chain lines: reference lines of the braces.'); return f
}

/** A field hidden by another choice can be empty: it counts as 0 so the figure never holds an invalid number. */
const clean = v => (v === null || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)
/** 3D model of the crossing: x along the bay, y out of the bracing plane, z up. */
export function model3d(input, vi) {
  const i = clean(input); const s = scene(); const o = outlines(i); const { g } = o; const m = i.brace ?? {}; const t = fin(m.t); const d = fin(m.d); const tp = g.pin ? 0 : fin(i.plate?.t); const z0 = o.ext + 60
  const ring = ps => ps.map(([x, y]) => [z0 + y, x]) // prism about y takes [z, x]
  const P3 = ([x, y], w) => [x, w, z0 + y]
  /** One bar of a brace on the face y = w0, growing towards `dir`: the leg in the plane and, for angles, the outstanding leg at the heel. */
  const bar = (rr, a0, a1, w0, dir, fill) => {
    prism(s, 'y', ring([rr(a0, g.o0), rr(a1, g.o0), rr(a1, g.o1), rr(a0, g.o1)]), w0, w0 + dir * t, fill)
    if (!g.flat && d > t) prism(s, 'y', ring([rr(a0, g.o0), rr(a1, g.o0), rr(a1, g.o0 + t), rr(a0, g.o0 + t)]), w0 + dir * t, w0 + dir * d, fill)
  }
  const faces = g.shape === '2L' ? [[tp / 2, 1], [-tp / 2, -1]] : [[-tp / 2, -1]] // single bars lie on the face towards the viewer
  if (o.plate) prism(s, 'y', ring(o.plate), -tp / 2, tp / 2, F.PLATE)
  if (g.pin) { bar(o.r1, -o.ext, o.ext, 0, 1, F.STEEL); bar(o.r2, -o.ext, o.ext, 0, -1, F.LIGHT) } else for (const [w0, dir] of faces) { bar(o.r1, -o.ext, o.ext, w0, dir, F.STEEL); bar(o.r2, g.c, o.ext, w0, dir, F.LIGHT); bar(o.r2, -o.ext, -g.c, w0, dir, F.LIGHT) }
  const lo = g.pin ? -t : -tp / 2 - t; const hi = g.pin ? t : g.shape === '2L' ? tp / 2 + t : tp / 2; const front = lo
  for (const [x, y] of [...o.bolts2, ...o.bolts1]) bolt3d(s, 'y', z0 + y, x, lo, hi, o.d)
  for (const [w0] of faces) for (const [p, q] of [...o.welds2, ...o.welds1]) weld3d(s, P3(p, w0), P3(q, w0))
  for (const [rr, a] of [[o.r1, o.ext + 40], [o.r2, o.ext + 40]]) s.line(P3(rr(-a, 0), 0), P3(rr(a, 0), 0), { dash: '6 4' })
  const yf = -(tp / 2 + (g.flat ? t : Math.max(d, t)) + 40)
  if (!g.pin) {
    s.dim(P3(o.r2(-g.half, g.oc - g.bp / 2), -tp / 2), P3(o.r2(g.half, g.oc - g.bp / 2), -tp / 2), [0, yf, -30], show(2 * g.half))
    s.dim(P3(o.r2(g.half, g.oc - g.bp / 2), -tp / 2), P3(o.r2(g.half, g.oc + g.bp / 2), -tp / 2), [40, yf, 0], `b_{p} = ${show(g.bp)}`)
    s.dim(P3(o.r2(0, g.o1), front), P3(o.r2(g.c, g.o1), front), [0, 0, 50], `c = ${show(g.c)}`)
  }
  s.dim(P3(o.r1(-o.ext, g.o0), front), P3(o.r1(-o.ext, g.o1), front), [-50, 0, 0], `b = ${show(g.b)}`)
  const sec = g.shape === 'FLAT' ? `${show(g.b)} × ${show(t)}` : `${g.shape} ${show(g.b)} × ${show(d)} × ${show(t)}`
  s.legend.push(`${vi ? 'Thanh 1, liên tục' : 'Brace 1, continuous'}: ${sec}`, `${vi ? (g.pin ? 'Thanh 2, liên tục' : 'Thanh 2, gián đoạn') : (g.pin ? 'Brace 2, continuous' : 'Brace 2, interrupted')}: ${sec}`,
    ...(g.pin ? [] : [`${vi ? 'Bản nối' : 'Centre plate'} ${show(2 * g.half)} × ${show(g.bp)} × ${show(tp)}`, g.bolted ? `${vi ? 'Nối thanh 2' : 'Splice of brace 2'}: 2 × ${g.rows * g.columns} M${o.d} ${i.bolt?.grade ?? ''}, s = ${show(g.pitch)}` : `${vi ? 'Nối thanh 2: hàn góc' : 'Splice of brace 2: fillets'} ${show(fin(i.w))} × ${show(fin(i.l))}`]),
    g.cb ? `${vi ? 'Tại giao điểm' : 'At the crossing'}: ${g.nc} M${o.d} ${i.bolt?.grade ?? ''}` : `${vi ? 'Tại giao điểm: hàn góc' : 'At the crossing: fillets'} ${show(fin(i.wc))} × ${show(fin(i.lc))}`,
    `${vi ? 'Góc giữa hai thanh' : 'Angle between the braces'} ${show(2 * g.theta * 180 / Math.PI)}°, L = ${show(g.L)}`, ...(o.welds1.length || o.welds2.length ? [vi ? 'Đường đỏ: hàn' : 'Red lines: welds'] : []))
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s, view: { az: -62, el: 18 } }]
}
