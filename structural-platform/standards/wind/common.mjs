/** Chapter 26: velocity pressure, topography, gust effect and enclosure, with their input fields. */
import { FT, FT2, num, pick, require, tick, zero } from './core.mjs'
import { EDITIONS, isLater, own, pureQ, rulesOf } from './editions.mjs'
import { evaluate as evaluateQuiet } from './expression.mjs'

/** Table 26.9-1 of ASCE 7-10, metric columns. zg and zmin in m. */
export const TERRAIN = EDITIONS['7-10'].terrain
export const terrainOf = i => rulesOf(i).terrain[i.exposure]
/** Fig. 26.8-1: K1/(H/Lh) for B, C, D; γ; μ upwind and downwind of the crest. */
export const TOPOGRAPHY = {
  ridge: { K1: { B: 1.3, C: 1.45, D: 1.55 }, gamma: 3, up: 1.5, down: 1.5 },
  escarpment: { K1: { B: 0.75, C: 0.85, D: 0.95 }, gamma: 2.5, up: 1.5, down: 4 },
  hill: { K1: { B: 0.95, C: 1.05, D: 1.15 }, gamma: 4, up: 1.5, down: 1.5 },
}
export const quiet = { calc: (label, formula, template, vars) => evaluateQuiet(template, vars), text: () => {}, note: () => {}, given: (label, v) => v }

const feature = i => ['ridge', 'escarpment', 'hill'].includes(i.topography)
/** Wind, exposure and topography fields. */
export const siteSection = ({ kd = 0.85, kdNote } = {}) => ({ title: ['Gió và địa hình', 'Wind and site'], fields: [
  num('V', 'Vận tốc gió cơ bản V (m/s, gió giật 3 giây)', 'Basic wind speed V (m/s, 3-second gust)', 45),
  pick('exposure', 'Dạng địa hình (Exposure)', 'Exposure category', 'C', [['B', 'B, đô thị, ngoại ô', 'B, urban and suburban'], ['C', 'C, trống trải', 'C, open terrain'], ['D', 'D, mặt nước, bãi phẳng', 'D, water and flat surfaces']]),
  num('Kd', `Hệ số hướng gió K_{d}${kdNote ? ` (${kdNote[0]})` : ''}`, `Directionality factor K_{d}${kdNote ? ` (${kdNote[1]})` : ''}`, kd, { max: 1 }),
  pick('topography', 'Địa hình đồi dốc', 'Topography', 'none', [['none', 'Bằng phẳng, K_{zt} = 1', 'Flat, K_{zt} = 1'], ['value', 'Nhập K_{zt}', 'Enter K_{zt}'], ['ridge', 'Sống núi 2D', '2-D ridge'], ['escarpment', 'Vách dốc 2D', '2-D escarpment'], ['hill', 'Đồi tròn 3D', '3-D axisymmetric hill']]),
  num('Kzt', 'K_{zt}', 'K_{zt}', 1, { min: 1, show: i => i.topography === 'value' }),
  num('hillH', 'Chiều cao đồi H (m)', 'Feature height H (m)', 30, { show: feature }), num('hillL', 'L_{h} (m)', 'L_{h} (m)', 100, { show: feature }), zero('hillX', 'Khoảng cách x tới đỉnh (m)', 'Distance x to the crest (m)', 0, { show: feature }),
  pick('hillSide', 'Vị trí so với đỉnh', 'Position', 'down', [['up', 'Phía đón gió', 'Upwind of the crest'], ['down', 'Phía khuất gió', 'Downwind of the crest']], { show: feature }),
] })

// ---- roof slope and member areas entered in another form ----
const byRidge = i => i.slopeBy === 'ridge'
/** Roof slope by angle, ridge height or percent. `eave` adds the eave height for calculators that ask for h. */
export const slopeFields = (theta, { eave = false, show = () => true } = {}) => [
  pick('slopeBy', 'Nhập độ dốc mái theo', 'Roof slope given by', 'angle', [['angle', 'Góc dốc θ', 'Angle θ'], ['ridge', 'Cao độ đỉnh mái', 'Ridge height'], ['percent', 'Độ dốc i (%)', 'Slope i (%)']], { show }),
  { ...theta, show: i => show(i) && !byRidge(i) && i.slopeBy !== 'percent' },
  zero('percent', 'Độ dốc i (%)', 'Slope i (%)', 10, { show: i => show(i) && i.slopeBy === 'percent' }),
  ...(eave ? [num('he', 'Chiều cao mép mái h_{e} (m)', 'Eave height h_{e} (m)', 8, { show: i => show(i) && byRidge(i) })] : []),
  num('hr', 'Cao độ đỉnh mái h_{r} (m)', 'Ridge height h_{r} (m)', 10, { show: i => show(i) && byRidge(i) }),
]
const slopeRun = i => (i.roof === 'mansard' ? [i.run, 'b'] : ['mono', 'sawtooth'].includes(i.roof) ? [i.D, 'D'] : [i.D / 2, 'D/2'])
const DEGREE = 180 / Math.PI
export function deriveSlope(i, { eave = false } = {}) {
  if (i.slopeBy === 'percent') i.theta = Math.atan(i.percent / 100) * DEGREE
  if (!byRidge(i)) return
  i.theta = Math.atan((i.hr - i.he) / slopeRun(i)[0]) * DEGREE
  if (eave) i.h = i.theta <= 10 ? i.he : (i.he + i.hr) / 2
}
/** Prints θ, and h with `eave`, when they were not entered directly. */
export function slopeLines(ctx, i, { eave = false } = {}) {
  if (i.slopeBy === 'percent') ctx.calc('θ', 'atan(i/100)', 'atan([i] / 100)', { i: i.percent }, '°')
  if (!byRidge(i)) return
  require(i.hr >= i.he, 'Đỉnh mái phải cao hơn hoặc bằng mép mái.', 'The ridge must not be below the eave.')
  const [b, name] = slopeRun(i); ctx.calc('θ', `atan((h_{r} − h_{e})/(${name}))`, 'atan(([r] − [e]) / [b])', { r: i.hr, e: i.he, b }, '°')
  if (!eave) return
  if (i.theta <= 10) ctx.given('h', i.he, 'm', '26.2', ['cao độ mép mái (θ ≤ 10°)', 'eave height (θ ≤ 10°)']); else ctx.calc('h', '(h_{e} + h_{r})/2', '([e] + [r]) / 2', { e: i.he, r: i.hr }, 'm', '26.2')
}

/** Kzt at height z, Fig. 26.8-1. Prints the constants K1 and K2 once per block. */
export function topographic(ctx, i, z) {
  if (i.topography === 'none') return 1
  if (i.topography === 'value') return i.Kzt
  const t = TOPOGRAPHY[i.topography]; const ratio = i.hillH / i.hillL; const lowest = i.exposure === 'B' ? 60 * FT : 15 * FT
  if (ratio < 0.2 || i.hillH < lowest - 0.08) { const no = i.edition === '7-22' ? [2, 3] : [4, 5]; ctx.note(`Gờ địa hình không đạt điều kiện ${no[0]} hoặc ${no[1]} của mục 26.8.1 nên K_{zt} = 1.`, `The feature does not meet condition ${no[0]} or ${no[1]} of Section 26.8.1, so K_{zt} = 1.`); return 1 }
  const L = ratio > 0.5 ? 2 * i.hillH : i.hillL; const mu = t[i.hillSide]
  // ASCE 7-22 keeps k by exposure, but note d of the figure uses the multipliers of Exposure C for any exposure: take the larger.
  const k = i.edition === '7-22' && i.exposure === 'B' ? t.K1.C : t.K1[i.exposure]; if (i.edition === '7-22' && i.exposure === 'B') ctx.note('K_{1} lấy theo Exposure C: chú thích d của Hình 26.8-1 dùng bảng hệ số này cho mọi dạng địa hình, lớn hơn giá trị của Exposure B.', 'K_{1} is that of Exposure C: note d of Fig. 26.8-1 applies these multipliers to any exposure, and they exceed the value of Exposure B.')
  const K1 = ctx.calc('K_{1}', 'k·min(H/L_{h}; 0.5)', '[k] · min([H] / [L]; 0.5)', { k, H: i.hillH, L: i.hillL }, '', 'Fig. 26.8-1')
  const K2 = ctx.calc('K_{2}', '1 − |x|/(μL_{h})', 'max(1 − [x] / ([m] · [L]); 0)', { x: i.hillX, m: mu, L }, '', 'Fig. 26.8-1')
  const K3 = ctx.calc(`K_{3}`, 'e^{−γz/L_{h}}', 'exp(−[g] · [z] / [L])', { g: t.gamma, z, L }, '', 'Fig. 26.8-1')
  return ctx.calc('K_{zt}', '(1 + K_{1}K_{2}K_{3})^{2}', '(1 + [a] · [b] · [c])^{2}', { a: K1, b: K2, c: K3 }, '', '26.8-1')
}
/** Table 26.9-1 of ASCE 7-16 and 7-22. */
export const groundFactor = z => Math.exp(-0.000119 * z)
/** Kz, Kzt and q at z. `floor30`: z of at least 30 ft in Exposure B, where the edition asks for it. In ASCE 7-22 the returned q includes Kd, and `pure` does not. */
export function velocityAt(ctx, i, z, { name = 'z', floor30 = false, table = '27.3-1', equation = '27.3-1' } = {}) {
  const r = rulesOf(i); const t = r.terrain[i.exposure]
  require(z <= t.zg, 'Chiều cao vượt chiều cao gradient z_{g}.', 'The height exceeds the gradient height z_{g}.')
  const high = floor30 && i.exposure === 'B' && r.floor.includes(Number(table.slice(0, 2))); const floor = high ? 30 * FT : 15 * FT
  // 7-22 prints 0.70 up to 30 ft; its formula gives 0.69 there.
  const least = high && r.apart
  const K = ctx.calc(`K_{${name}}`, `${least ? 'max(' : ''}${r.k}(z/z_{g})^{2/α}${least ? '; 0.70)' : ''}, z ≥ ${floor === 15 * FT ? '4.57' : '9.14'} m`, least ? `max(${r.k} · (max([z]; [f]) / [g])^{2 / [a]}; 0.7)` : `${r.k} · (max([z]; [f]) / [g])^{2 / [a]}`, { z, f: floor, g: t.zg, a: t.alpha }, '', `Table ${table}`)
  const Kzt = topographic(ctx, i, z)
  if (!r.ground) {
    const q = ctx.calc(`q_{${name}}`, `0.613K_{${name}}K_{zt}K_{d}V^{2}`, '[c] · [K] · [t] · [d] · [V]^{2} / 1000', { c: 0.613, K, t: Kzt, d: i.Kd, V: i.V }, 'kPa', `Eq. ${equation}`)
    return { z, K, Kzt, q, pure: q }
  }
  const e = i.ground ? ctx.calc('K_{e}', 'e^{−0.000119z_{e}}', 'exp(−0.000119 · [z])', { z: i.ground }, '', own('Table 26.9-1')) : ctx.given('K_{e}', 1, '', own('Table 26.9-1'), ['mặt đất lấy ngang mực nước biển', 'ground taken at sea level'])
  if (!r.apart) {
    const q = ctx.calc(`q_{${name}}`, `0.613K_{${name}}K_{zt}K_{d}K_{e}V^{2}`, `[c] · [K] · [t] · [d] · [e] · [V]^{2} / 1000`, { c: 0.613, K, t: Kzt, d: i.Kd, e, V: i.V }, 'kPa', `Eq. ${equation}`)
    return { z, K, Kzt, q, pure: q }
  }
  const pure = ctx.calc(`${pureQ}_{${name}}`, `0.613K_{${name}}K_{zt}K_{e}V^{2}`, `[c] · [K] · [t] · [e] · [V]^{2} / 1000`, { c: 0.613, K, t: Kzt, e, V: i.V }, 'kPa', `Eq. ${equation}`)
  const q = ctx.calc(`q_{${name}}`, '', '[q] · [d]', { q: pure, d: i.Kd }, 'kPa', own('Table 26.6-1'))
  return { z, K, Kzt, q, pure }
}
export const gustQuiet = (i, size) => gust(quiet, i, size)
export const velocityQuiet = (i, z, options) => velocityAt(quiet, i, z, options)

/** Velocity pressure used for the band from a to b: the larger of its two ends, since q may fall with height on a hill. */
export function bandPressure(i, a, b, options) { const top = velocityQuiet(i, b, options); const base = velocityQuiet(i, a, options); return { ...top, q: Math.max(top.q, base.q) } }

const LEVELS = [15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200, 250, 300, 350, 400, 450, 500].map(f => f * FT)
/** Heights of the wall bands: the rows of Table 27.3-1 below h, then h. */
export const levels = h => [...LEVELS.filter(z => z < h - 0.05), ...(h > 500 * FT ? Array.from({ length: Math.ceil((h - 500 * FT) / 15) - 1 }, (_, k) => 500 * FT + 15 * (k + 1)) : []), h]
export function profile(ctx, i, h, options) {
  const rows = levels(h).map(z => velocityQuiet(i, z, options))
  ctx.table(['Áp lực vận tốc theo chiều cao', 'Velocity pressure over the height'], ['z (m)', 'K_{z}', 'K_{zt}', 'q_{z} (kPa)'], rows.map(r => [r.z, r.K, r.Kzt, r.q]), `Table ${options?.table ?? '27.3-1'}`, { 0: 2, 1: 3, 2: 3, 3: 4 })
  return rows
}

// ---- gust effect ----
export const gustSection = ({ building = true } = {}) => ({ title: ['Hệ số giật G', 'Gust effect'], fields: [
  pick('gust', 'Cách xác định G', 'Gust effect factor', 'rigid', [['rigid', 'Công trình cứng, G = 0,85', 'Rigid, G = 0.85'], ['calc', 'Công trình cứng, tính theo 26.9-6', 'Rigid, calculated by 26.9-6'], ['flexible', 'Công trình mềm, tính G_{f}', 'Flexible, calculate G_{f}']]),
  pick('frequency', 'Tần số riêng n_{1}', 'Natural frequency n_{1}', 'none', [['none', 'Không kiểm tra (công trình đã biết là cứng)', 'Not checked (known to be rigid)'], ['known', 'Nhập n_{1}', 'Enter n_{1}'], ...(building ? [['steel', 'Khung thép chịu mô men, 26.9-2', 'Steel moment frame, 26.9-2'], ['concrete', 'Khung bê tông chịu mô men, 26.9-3', 'Concrete moment frame, 26.9-3'], ['other', 'Hệ khác (giằng, vách), 26.9-4', 'Other systems, 26.9-4']] : [])]),
  num('n1', 'n_{1} (Hz)', 'n_{1} (Hz)', 0.5, { show: i => i.frequency === 'known' }),
  num('beta', 'Tỉ số cản β', 'Damping ratio β', building ? 0.02 : 0.01, { max: 0.2, show: i => i.gust === 'flexible' }),
] })
/** Gust-effect factor for a structure of height h, width B normal to the wind and depth L along it. */
export function gust(ctx, i, { h, B, L }) {
  let n = null
  const hft = 'h[ft]'
  if (i.frequency === 'known') n = i.n1
  else if (i.frequency === 'steel') n = ctx.calc('n_{a}', `22.2/${hft}^{0.8}`, '22.2 / ([h] / 0.3048)^{0.8}', { h }, 'Hz', 'Eq. 26.9-2')
  else if (i.frequency === 'concrete') n = ctx.calc('n_{a}', `43.5/${hft}^{0.9}`, '43.5 / ([h] / 0.3048)^{0.9}', { h }, 'Hz', 'Eq. 26.9-3')
  else if (i.frequency === 'other') n = ctx.calc('n_{a}', `75/${hft}`, '75 / ([h] / 0.3048)', { h }, 'Hz', 'Eq. 26.9-4')
  if (['steel', 'concrete', 'other'].includes(i.frequency)) require(h <= 300 * FT && h < 4 * L, 'Công thức tần số gần đúng chỉ dùng khi h ≤ 91 m và h < 4L_{eff} (26.9.2.1). Hãy nhập n_{1} từ phân tích.', 'The approximate frequency needs h ≤ 91 m and h < 4L_{eff} (26.9.2.1). Enter n_{1} from an analysis.')
  if (i.gust !== 'flexible') {
    const lowRise = h <= 60 * FT && h <= Math.min(B, L)
    require(n === null || n >= 1 || lowRise, 'n_{1} < 1 Hz: công trình mềm, phải tính G_{f} theo 26.9.5.', 'n_{1} < 1 Hz: the building is flexible, calculate G_{f} by 26.9.5.')
    if (n === null) ctx.note('Công trình được coi là cứng (n_{1} ≥ 1 Hz); người thiết kế phải xác nhận theo 26.9.2.', 'The structure is taken as rigid (n_{1} ≥ 1 Hz); the designer must confirm it under 26.9.2.')
    else if (n < 1) ctx.note('n_{1} < 1 Hz nhưng nhà thấp tầng được phép coi là cứng (26.9.2).', 'n_{1} < 1 Hz, but a low-rise building may be taken as rigid (26.9.2).')
    if (i.gust === 'rigid') return { G: ctx.given('G', 0.85, '', '26.9.1', ['công trình cứng', 'rigid structure']), flexible: false }
  }
  const t = terrainOf(i)
  const z = ctx.calc('z̄', 'max(0.6h; z_{min})', 'max(0.6 · [h]; [m])', { h, m: t.zmin }, 'm', '26.9.4')
  const I = ctx.calc('I_{z̄}', 'c(10/z̄)^{1/6}', '[c] · (10 / [z])^{1 / 6}', { c: t.c, z }, '', 'Eq. 26.9-7')
  const Lz = ctx.calc('L_{z̄}', 'ℓ(z̄/10)^{ε̄}', '[l] · ([z] / 10)^{[e]}', { l: t.l, z, e: t.e }, 'm', 'Eq. 26.9-9')
  const Q = ctx.calc('Q', '√(1/(1 + 0.63((B + h)/L_{z̄})^{0.63}))', '√(1 / (1 + 0.63 · (([B] + [h]) / [L])^{0.63}))', { B, h, L: Lz }, '', 'Eq. 26.9-8')
  if (i.gust === 'calc') return { G: ctx.calc('G', '0.925(1 + 1.7g_{Q}I_{z̄}Q)/(1 + 1.7g_{v}I_{z̄})', '0.925 · (1 + 1.7 · 3.4 · [I] · [Q]) / (1 + 1.7 · 3.4 · [I])', { I, Q }, '', 'Eq. 26.9-6'), flexible: false }
  require(n !== null, 'Công trình mềm cần tần số n_{1}.', 'A flexible structure needs the frequency n_{1}.')
  const Vz = ctx.calc('V̄_{z̄}', 'b̄(z̄/10)^{ᾱ}V', '[b] · ([z] / 10)^{[a]} · [V]', { b: t.b, z, a: t.a, V: i.V }, 'm/s', 'Eq. 26.9-16')
  const N = ctx.calc('N_{1}', 'n_{1}L_{z̄}/V̄_{z̄}', '[n] · [L] / [V]', { n, L: Lz, V: Vz }, '', 'Eq. 26.9-14')
  const Rn = ctx.calc('R_{n}', '7.47N_{1}/(1 + 10.3N_{1})^{5/3}', '7.47 · [N] / (1 + 10.3 · [N])^{5 / 3}', { N }, '', 'Eq. 26.9-13')
  const part = (symbol, k, size, name) => {
    const eta = ctx.calc(`η_{${symbol}}`, `${k}n_{1}${name}/V̄_{z̄}`, `${k} · [n] · [s] / [V]`, { n, s: size, V: Vz }, '', '26.9.5')
    return ctx.calc(`R_{${symbol}}`, '1/η − (1 − e^{−2η})/(2η^{2})', '1 / [e] − (1 − exp(−2 · [e])) / (2 · [e]^{2})', { e: eta }, '', 'Eq. 26.9-15a')
  }
  const Rh = part('h', 4.6, h, 'h'); const RB = part('B', 4.6, B, 'B'); const RL = part('L', 15.4, L, 'L')
  const R = ctx.calc('R', '√((1/β)R_{n}R_{h}R_{B}(0.53 + 0.47R_{L}))', '√([n] · [h] · [B] · (0.53 + 0.47 · [L]) / [b])', { n: Rn, h: Rh, B: RB, L: RL, b: i.beta }, '', 'Eq. 26.9-12')
  const gR = ctx.calc('g_{R}', '√(2ln(3600n_{1})) + 0.577/√(2ln(3600n_{1}))', '√(2 · ln(3600 · [n])) + 0.577 / √(2 · ln(3600 · [n]))', { n }, '', 'Eq. 26.9-11')
  const G = ctx.calc('G_{f}', '0.925(1 + 1.7I_{z̄}√(g_{Q}^{2}Q^{2} + g_{R}^{2}R^{2}))/(1 + 1.7g_{v}I_{z̄})', '0.925 · (1 + 1.7 · [I] · √(3.4^{2} · [Q]^{2} + [g]^{2} · [R]^{2})) / (1 + 1.7 · 3.4 · [I])', { I, Q, g: gR, R }, '', 'Eq. 26.9-10')
  return { G, flexible: true, I, Q, R, gR }
}

// ---- enclosure ----
export const enclosureSection = (allowed = ['enclosed', 'partial', 'openings']) => ({ title: ['Mức độ kín', 'Enclosure'], fields: [
  pick('enclosure', 'Phân loại', 'Classification', 'enclosed', [['enclosed', 'Kín, GC_{pi} = ±0,18', 'Enclosed, GC_{pi} = ±0.18'], ['partial', 'Kín một phần, GC_{pi} = ±0,55', 'Partially enclosed, GC_{pi} = ±0.55'], ['openings', 'Xác định theo diện tích lỗ mở', 'Determined from the openings']].filter(o => allowed.includes(o[0]))),
  ...(allowed.includes('openings') ? [
    zero('Ao', 'A_{o}, lỗ mở trên tường đón gió (m²)', 'A_{o}, openings in the wall under pressure (m²)', 20, { show: i => i.enclosure === 'openings' }), num('Ag', 'A_{g}, diện tích tường đó (m²)', 'A_{g}, gross area of that wall (m²)', 200, { show: i => i.enclosure === 'openings' }),
    zero('Aoi', 'A_{oi}, lỗ mở trên phần còn lại (m²)', 'A_{oi}, openings in the rest of the envelope (m²)', 5, { show: i => i.enclosure === 'openings' }), num('Agi', 'A_{gi}, diện tích phần còn lại (m²)', 'A_{gi}, gross area of the rest (m²)', 1500, { show: i => i.enclosure === 'openings' })] : []),
  ...(allowed.includes('partial') ? [tick('large', 'Xét hệ số giảm R_{i} cho không gian lớn không vách ngăn', 'Apply R_{i} for a single unpartitioned large volume', false, { show: i => !['enclosed', 'partly'].includes(i.enclosure) }),
    num('Vi', 'Thể tích trong V_{i} (m³)', 'Internal volume V_{i} (m³)', 10000, { show: i => !['enclosed', 'partly'].includes(i.enclosure) && i.large }), num('Aog', 'Tổng diện tích lỗ mở A_{og} (m²)', 'Total openings A_{og} (m²)', 25, { show: i => !['enclosed', 'partly'].includes(i.enclosure) && i.large })] : []),
] })
export function internalPressure(ctx, i) {
  let kind = i.enclosure
  if (kind === 'openings') {
    const other = ctx.calc('1.10A_{oi}', '', '1.10 · [a]', { a: i.Aoi }, 'm²', '26.2')
    const least = ctx.calc('min(0.37 m²; 0.01A_{g})', '', 'min(0.37; 0.01 · [g])', { g: i.Ag }, 'm²', '26.2')
    const ratio = ctx.calc('A_{oi}/A_{gi}', '', '[a] / [g]', { a: i.Aoi, g: i.Agi }, '', '26.2')
    kind = i.Ao > other && i.Ao > least && ratio <= 0.2 ? 'partial' : 'enclosed'
    if (kind === 'enclosed' && isLater(i) && i.Ao > least) kind = 'partly'
    const [vi, en] = { partial: ['kín một phần', 'partially enclosed'], partly: ['hở một phần (không thuộc loại kín, kín một phần hay hở)', 'partially open (neither enclosed, partially enclosed nor open)'], enclosed: ['kín', 'enclosed'] }[kind]
    ctx.text(`A_{o} so với các giới hạn trên: công trình ${vi} (26.2, 26.10.4).`, `A_{o} against these limits: the building is ${en} (26.2, 26.10.4).`)
    ctx.note('Nếu mỗi bức tường đều hở từ 80% trở lên thì công trình là hở (26.2) và phải dùng quy định cho công trình hở.', 'If every wall is at least 80% open the building is open (26.2) and the rules for open buildings apply.')
  }
  if (kind !== 'partial') return { kind, GCpi: ctx.given('GC_{pi}', 0.18, '', 'Table 26.11-1', '±') }
  if (!i.large) return { kind, GCpi: ctx.given('GC_{pi}', 0.55, '', 'Table 26.11-1', '±') }
  const Ri = ctx.calc('R_{i}', '0.5(1 + 1/√(1 + V_{i}/(22800A_{og}))) ≤ 1', 'min(0.5 · (1 + 1 / √(1 + ([V] / 0.3048^{3}) / (22800 · [A] / 0.3048^{2}))); 1)', { V: i.Vi, A: i.Aog }, '', 'Eq. 26.11-1')
  return { kind, GCpi: ctx.calc('GC_{pi}', '±0.55R_{i}', '0.55 · [R]', { R: Ri }, '', 'Table 26.11-1') }
}
/** Edge zone width a of Chapters 28 and 30. Later editions limit it to 0.8h for flat buildings more than 90 m wide; `theta` is the roof angle. */
export function edgeWidth(ctx, i, least, h, clause, theta = 90) {
  if (rulesOf(i).wide && theta <= 7 && least > 300 * FT) return ctx.calc('a', ['min(max(min(0.1b; 0.4h); 0.04b; 0.9 m); 0.8h), θ ≤ 7° và b > 90 m', 'min(max(min(0.1b; 0.4h); 0.04b; 0.9 m); 0.8h), θ ≤ 7° and b > 90 m'], 'min(max(min(0.1 · [b]; 0.4 · [h]); 0.04 · [b]; 0.9); 0.8 · [h])', { b: least, h }, 'm', clause)
  return ctx.calc('a', 'max(min(0.1b; 0.4h); 0.04b; 0.9 m)', 'max(min(0.1 · [b]; 0.4 · [h]); 0.04 · [b]; 0.9)', { b: least, h }, 'm', clause)
}
export const SURFACE_NOTE = ['Dấu dương: áp lực đẩy vào bề mặt; dấu âm: hút ra khỏi bề mặt. Tải gió W ở mức tới hạn: hệ số 1,0W với LRFD và 0,6W với ASD (Chương 2).', 'Plus: pressure toward the surface; minus: away from it. W is a strength-level load: 1.0W in LRFD and 0.6W in ASD combinations (Chapter 2).']
export { FT, FT2 }
