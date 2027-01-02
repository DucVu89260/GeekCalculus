/** GCp of ASCE 7-10 Figs. 30.4-1 to 30.4-7 and 30.6-1. Points are [effective wind area in ft², GCp], straight between them on a logarithmic area scale. */
import { logArea } from './core.mjs'
import { own } from './editions.mjs'

const flat = v => [[10, v]]
const wall = { ref: 'Fig. 30.4-1', zones: { 4: { minus: [[10, -1.1], [500, -0.8]], plus: [[10, 1], [500, 0.7]] }, 5: { minus: [[10, -1.4], [500, -0.8]], plus: [[10, 1], [500, 0.7]] } } }
export const LOW_WALL = wall
export const LOW_ROOFS = {
  a: { ref: 'Fig. 30.4-2A', zones: { 1: { minus: [[10, -1], [100, -0.9]], plus: [[10, 0.3], [100, 0.2]] }, 2: { minus: [[10, -1.8], [100, -1.1]], plus: [[10, 0.3], [100, 0.2]] }, 3: { minus: [[10, -2.8], [100, -1.1]], plus: [[10, 0.3], [100, 0.2]] } },
    overhang: { '1, 2': [[10, -1.7], [100, -1.6], [500, -1.1]], 3: [[10, -2.8], [100, -0.8]] } },
  b: { ref: 'Fig. 30.4-2B', zones: { 1: { minus: [[10, -0.9], [100, -0.8]], plus: [[10, 0.5], [100, 0.3]] }, 2: { minus: [[10, -1.7], [100, -1.2]], plus: [[10, 0.5], [100, 0.3]] }, 3: { minus: [[10, -2.6], [100, -2]], plus: [[10, 0.5], [100, 0.3]] } },
    overhang: { 2: flat(-2.2), 3: [[10, -3.7], [100, -2.5]] } },
  c: { ref: 'Fig. 30.4-2C', zones: { 1: { minus: [[10, -1], [100, -0.8]], plus: [[10, 0.9], [100, 0.8]] }, 2: { minus: [[10, -1.2], [100, -1]], plus: [[10, 0.9], [100, 0.8]] }, 3: { minus: [[10, -1.2], [100, -1]], plus: [[10, 0.9], [100, 0.8]] } },
    overhang: { '2, 3': [[10, -2], [100, -1.8]] } },
  multispan30: { ref: 'Fig. 30.4-4, 10° < θ ≤ 30°', zones: { 1: { minus: [[10, -1.6], [100, -1.4]], plus: [[10, 0.6], [100, 0.4]] }, 2: { minus: [[10, -2.2], [100, -1.7]], plus: [[10, 0.6], [100, 0.4]] }, 3: { minus: [[10, -2.7], [100, -1.7]], plus: [[10, 0.6], [100, 0.4]] } } },
  multispan45: { ref: 'Fig. 30.4-4, 30° < θ ≤ 45°', zones: { 1: { minus: [[10, -2], [100, -1.1]], plus: [[10, 1], [100, 0.8]] }, 2: { minus: [[10, -2.5], [100, -1.7]], plus: [[10, 1], [100, 0.8]] }, 3: { minus: [[10, -2.6], [100, -1.7]], plus: [[10, 1], [100, 0.8]] } } },
  mono10: { ref: 'Fig. 30.4-5A', zones: { 1: { minus: flat(-1.1), plus: [[10, 0.3], [100, 0.2]] }, 2: { minus: [[10, -1.3], [100, -1.2]], plus: [[10, 0.3], [100, 0.2]] }, "2'": { minus: [[10, -1.6], [100, -1.5]], plus: [[10, 0.3], [100, 0.2]] }, 3: { minus: [[10, -1.8], [100, -1.2]], plus: [[10, 0.3], [100, 0.2]] }, "3'": { minus: [[10, -2.6], [100, -1.6]], plus: [[10, 0.3], [100, 0.2]] } } },
  mono30: { ref: 'Fig. 30.4-5B', zones: { 1: { minus: [[10, -1.3], [100, -1.1]], plus: [[10, 0.4], [100, 0.3]] }, 2: { minus: [[10, -1.6], [100, -1.2]], plus: [[10, 0.4], [100, 0.3]] }, 3: { minus: [[10, -2.9], [100, -2]], plus: [[10, 0.4], [100, 0.3]] } } },
  sawtooth: { ref: 'Fig. 30.4-6', zones: { 1: { minus: [[10, -2.2], [500, -1.1]], plus: [[10, 0.7], [500, 0.4]] }, 2: { minus: [[10, -3.2], [500, -1.6]], plus: [[10, 1.1], [100, 0.8]] }, '3, A': { minus: [[10, -4.1], [100, -3.7], [500, -2.1]], plus: [[10, 0.8], [100, 0.7]] }, '3, B–D': { minus: [[100, -2.6], [500, -1.9]], plus: [[10, 0.8], [100, 0.7]] } } },
}
export const HIGH = {
  wall: { ref: 'Fig. 30.6-1', zones: { 4: { minus: [[20, -0.9], [500, -0.7]], plus: [[20, 0.9], [500, 0.6]] }, 5: { minus: [[20, -1.8], [500, -1]], plus: [[20, 0.9], [500, 0.6]] } } },
  roof: { ref: 'Fig. 30.6-1', zones: { 1: { minus: [[10, -1.4], [500, -0.9]] }, 2: { minus: [[10, -2.3], [500, -1.6]] }, 3: { minus: [[10, -3.2], [500, -2.3]] } } },
}
/** Gable, hip and flat roofs by slope. */
export const slopeFigure = theta => (theta <= 7 ? 'a' : theta <= 27 ? 'b' : 'c')
export const GCp = (points, areaFt2) => logArea(points, areaFt2)

// ---- ASCE 7-16 and 7-22 ----
const fig = n => own(`Fig. 30.3-2${n}`)
/** Straight on the logarithmic area scale from [a, v] to [b, w]. */
const line = (a, v, b, w) => [[a, v], [b, w]]
const ZONES_A = { "1'": { minus: line(100, -0.9, 1000, -0.4), plus: line(10, 0.3, 100, 0.2) }, 1: { minus: line(10, -1.7, 500, -1), plus: line(10, 0.3, 100, 0.2) }, 2: { minus: line(10, -2.3, 500, -1.4), plus: line(10, 0.3, 100, 0.2) }, 3: { minus: line(10, -3.2, 500, -1.4), plus: line(10, 0.3, 100, 0.2) } }
/** Figs. 30.3-2A of both editions: θ ≤ 7°, zones set out by the height h. */
const LATER_A = { ref: fig('A'), layout: 'flat16', zones: ZONES_A, overhang: { "1, 1'": [[10, -1.7], [100, -1.6], [500, -1]], 2: line(10, -2.3, 500, -1.1), 3: line(10, -3.2, 500, -1.1) } }
const withPlus = (plus, minus) => Object.fromEntries(minus.map(([name, points]) => [name, { minus: points, plus }]))
/** Figs. 30.3-2C, H and I, their equations in the Commentary and the tables of Fig. 30.4-1 disagree on where some lines start to fall. The largest suction of the three is used. */
const READ = own(['Đường biểu diễn của vùng 3r (20° < θ ≤ 27°) và của vùng 2e, 2r (mái bốn dốc θ > 27°) không thống nhất giữa Hình 30.3-2, công thức ở phần giải thích và bảng p_{net30} của ASCE 7-16; module lấy giá trị bất lợi nhất.', 'The lines of zone 3r (20° < θ ≤ 27°) and of zones 2e and 2r (hip roofs, θ > 27°) differ between Fig. 30.3-2, the equations of the Commentary and the p_{net30} tables of ASCE 7-16; the module takes the least favourable value.'])
const GABLE_16 = {
  B: { ref: fig('B'), zones: withPlus(line(2, 0.7, 100, 0.3), [['1, 2e', line(20, -2, 100, -0.5)], ['2n, 2r, 3e', line(10, -3, 250, -1)], ['3r', line(10, -3.6, 100, -1.8)]]), overhang: { '1, 2e': line(20, -2.5, 100, -1.5), '2n, 2r': line(10, -3.5, 250, -2), '3e': line(10, -4.1, 250, -1.5), '3r': line(10, -4.7, 100, -2.3) } },
  C: { ref: fig('C'), remark: READ, zones: withPlus(line(2, 0.7, 100, 0.3), [['1, 2e', line(20, -1.5, 300, -0.8)], ['2n, 2r, 3e', line(10, -2.5, 150, -1.2)], ['3r', line(7, -3.6, 50, -1.8)]]), overhang: { '1, 2e': line(20, -2, 350, -1.8), '2n, 2r': line(10, -3, 150, -2.2), '3e': line(10, -3.6, 150, -1.7), '3r': line(6, -4.7, 50, -2.5) } },
  D: { ref: fig('D'), zones: withPlus(line(10, 0.9, 100, 0.5), [['1, 2e, 2r', line(10, -1.8, 100, -0.8)], ['2n, 3r', line(10, -2, 200, -1)], ['3e', line(2, -3.2, 300, -1)]]), overhang: { '1, 2e, 2r': line(10, -2.6, 100, -1.6), '2n, 3r': line(10, -2.8, 200, -1.8), '3e': line(2, -4, 300, -1.8) } },
}
const PLUS_HIP = line(10, 0.7, 100, 0.3)
/** Fig. 30.3-2E and F: h/B ≥ 0.8 and h/B ≤ 0.5. */
const HIP_16E = {
  tall: { ref: fig('E'), zones: withPlus(PLUS_HIP, [['1', line(20, -1.8, 100, -1)], ['2r', line(10, -2.4, 200, -1.3)], ['2e, 3', line(10, -2.6, 200, -1.4)]]), overhang: { 1: line(20, -2.3, 100, -2), '2r': line(10, -2.9, 200, -2.3), '2e': line(10, -3.1, 200, -2.4), 3: line(10, -3.7, 200, -1.9) } },
  low: { ref: fig('E'), zones: withPlus(PLUS_HIP, [['1', line(20, -1.3, 100, -1)], ['2r', line(10, -2.4, 200, -1.3)], ['2e, 3', line(10, -1.8, 200, -1.1)]]), overhang: { 1: line(10, -1.8, 100, -2), '2r': line(10, -2.9, 200, -2.3), '2e': line(10, -2.3, 200, -2.1), 3: line(10, -2.9, 200, -1.6) } },
}
const HIP_16G = { ref: fig('G'), zones: withPlus(PLUS_HIP, [['1', line(10, -1.4, 100, -0.8)], ['2e, 2r, 3', line(10, -2, 200, -1)]]), overhang: { 1: line(10, -1.9, 100, -1.8), '2e, 2r': line(10, -2.5, 200, -2), 3: line(10, -3.1, 200, -1.5) } }
/** Fig. 30.3-2H and I: the coefficients are functions of θ. */
function hip16H(t) {
  const roof = [['1', line(10, -0.6175 - 0.02 * t, 200, -0.095 - 0.0135 * t)], ['2e', line(3, 0.2 - 0.067 * t, 280 - 5 * t, -0.8)], ['2r', line(8, 1 - 0.082 * t, 100, -1)], ['3', line(9 - 0.135 * t, 1.25 - 0.108 * t, 50, -1)]]
  return { ref: fig('H'), remark: READ, zones: withPlus(line(3, 0.9, 100, 0.3), roof), overhang: Object.fromEntries(roof.map(([z, p]) => [z, p.map(([a, v]) => [a, v - 0.8])])) }
}
const GABLE_22 = {
  B: { ref: fig('B'), zones: withPlus(line(10, 0.6, 200, 0.3), [['1', line(10, -2, 300, -0.5)], ['2', line(10, -2.7, 200, -1)], ['3', line(10, -3.6, 100, -1.8)]]) },
  C: { ref: fig('C'), zones: withPlus(line(10, 0.6, 200, 0.3), [['1', line(10, -1.5, 200, -0.8)], ['2', line(10, -2.5, 100, -1.2)], ['3', line(10, -3, 100, -1.4)]]) },
  D: { ref: fig('D'), zones: withPlus(line(10, 0.9, 200, 0.5), [['1', line(10, -1.8, 100, -0.8)], ['2', line(10, -2, 200, -1)], ['3', line(10, -2.5, 200, -1)]]) },
}
const HIP_22 = {
  E: { ref: fig('E'), zones: withPlus(PLUS_HIP, [['1', line(10, -1.8, 200, -0.8)], ['2', line(10, -2.4, 200, -1.3)], ['3', line(10, -2.6, 200, -1.4)]]) },
  F: { ref: fig('F'), zones: withPlus(PLUS_HIP, [['1', line(10, -1.4, 100, -0.8)], ['2', line(10, -2, 100, -1)], ['3', line(10, -2, 100, -1)]]) },
  G: { ref: fig('G'), zones: withPlus(PLUS_HIP, [['1', line(10, -1.5, 100, -0.7)], ['2', line(10, -1.8, 100, -0.8)], ['3', line(10, -2.4, 100, -1)]]) },
}
/** Point list between two others, t = 0 … 1, exact at every break point of either. */
const between = (p, q, t) => [...new Set([...p, ...q].map(k => k[0]))].sort((a, b) => a - b).map(a => [a, GCp(p, a) * (1 - t) + GCp(q, a) * t])
function blend(a, b, t, ref) {
  const zones = Object.fromEntries(Object.entries(a.zones).map(([z, v]) => [z, { minus: between(v.minus, b.zones[z].minus, t), plus: between(v.plus, b.zones[z].plus, t) }]))
  return { ref, zones, ...(a.overhang && { overhang: Object.fromEntries(Object.entries(a.overhang).map(([z, p]) => [z, between(p, b.overhang[z], t)])) }) }
}
/** Zones of ASCE 7-16 that ASCE 7-22 joins, for the same plan. */
const JOIN = { B: { '2e': '1', '2n': '2', '2r': '2', '3e': '2', '3r': '3' }, D: { '2e': '1', '2r': '1', '2n': '2', '3r': '2', '3e': '3' }, hip: { '2e': '3', '2r': '2' } }
/** Roof set of ASCE 7-16 or 7-22 for a gable or hip roof up to 45°; `ratio` is h/B, B the least plan dimension. */
export function laterRoof(edition, type, theta, ratio) {
  if (theta <= 7) return LATER_A
  if (type !== 'hip') {
    const key = theta <= 20 ? 'B' : theta <= 27 ? 'C' : 'D'
    return edition === '7-16' ? { ...GABLE_16[key], layout: 'gable16', names: {} } : { ...GABLE_22[key], layout: 'gable16', names: JOIN[key === 'D' ? 'D' : 'B'] }
  }
  if (edition === '7-22') {
    const set = theta <= 20 ? HIP_22.E : theta <= 27 ? HIP_22.F : blend(HIP_22.F, HIP_22.G, (theta - 27) / 18, fig('G'))
    return { ...set, layout: 'hip16', names: JOIN.hip }
  }
  const t = Math.min(1, Math.max(0, (ratio - 0.5) / 0.3)); const set = theta <= 20 ? { ...blend(HIP_16E.low, HIP_16E.tall, t, fig('E')), overhangRef: fig('F'), byHeight: true } : theta <= 27 ? HIP_16G : { ...hip16H(theta), overhangRef: fig('I') }
  return { ...set, layout: 'hip16', names: {} }
}
/** Least favourable GCp, by area in ft², of the zones whose names start with `digit`. */
export const groupOf = (zones, digit) => Object.keys(zones).filter(k => k.split(', ').some(n => n.startsWith(digit)))
