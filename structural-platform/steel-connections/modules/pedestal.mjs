/**
 * Reinforcement of the pedestal around the anchors of a column base: bars and ties as built, what ACI 318-19 lets them do for
 * the anchors, and whether the pedestal is cracked. Units N, mm, MPa. x is along N of the plate, y across, depths are measured
 * from the top of the pedestal.
 *
 * ACI 318-19 never makes concrete "uncracked" because bars are present (17.6.2.5, 17.6.3.3, 17.7.2.5 ask for an analysis at service
 * load). The steel acts in three other ways: as anchor reinforcement in place of breakout (17.5.2.1: bars in tension, ties in shear),
 * as supplementary reinforcement (φ = 0.75, Table 17.5.3(b)), and through ψ_c,V (Table 17.7.2.5.1).
 */
import { context, E, given, limit, step } from '../engine/core.mjs'
import * as F from './base.mjs'
import { rodGrid } from './rod-grid.mjs'
const { num, zero, pick, tick } = F

const BARS = [12, 14, 16, 18, 20, 22, 25, 28, 32]; const TIES = [8, 10, 12, 13, 14, 16]
const COUNTS = Array.from({ length: 37 }, (_, k) => 4 + 2 * k) // even: the layout is symmetric about both axes
const on = f => f.cage.on === true
const paired = f => on(f) && f.cage.end === 'PAIR'
const sizes = list => list.map(d => [d, `D${d}`, `D${d}`])
/** Inputs of the section "Pedestal reinforcement". Files saved before it existed open without reinforcement. */
export const cageFields = [
  tick('cage.on', 'Có cốt thép dọc và đai quanh neo', 'Longitudinal bars and ties around the anchors', true, { absent: false }),
  pick('cage.db', 'Đường kính thép dọc', 'Longitudinal bar diameter', 20, sizes(BARS), { show: on }),
  num('cage.fy', 'Thép dọc f_{y} (MPa)', 'Longitudinal bars f_{y} (MPa)', 420, { show: on, max: 690 }),
  pick('cage.n', 'Số thép dọc, tự bố trí theo chu vi', 'Number of bars, placed around the perimeter by the program', 12, COUNTS.map(n => [n, String(n), String(n)]), { show: on }),
  pick('cage.end', 'Đầu trên thép dọc', 'Top end of the bars', 'PAIR', [['PAIR', 'Hai thanh L úp vào nhau thành chữ U', 'Two facing L bars that form a U'], ['HOOK', 'Móc chuẩn 90° hoặc 180°', 'Standard 90° or 180° hook'], ['STRAIGHT', 'Thẳng', 'Straight']], { show: on }),
  pick('cage.join', 'Mối nối hai chân L', 'Joint of the two top legs', 'WELD', [['WELD', 'Hàn chịu lực, thành chữ U liên tục', 'Load-bearing weld, a continuous U'], ['LAP', 'Nối chồng, không kể mối hàn', 'Lap splice, the weld not counted'], ['TACK', 'Hàn đính, mỗi thanh L làm việc riêng', 'Tack weld, each L on its own']], { show: paired }),
  num('cage.lap', 'Đoạn chồng của hai chân L', 'Overlap of the two top legs', 300, { show: f => paired(f) && f.cage.join !== 'WELD' }),
  pick('cage.legs', 'Phương của các chân L ở đỉnh', 'Direction of the top legs', 'BOTH', [['BOTH', 'Cả hai phương, thanh góc theo N', 'Both ways, corner bars along N'], ['N', 'Theo phương N (phương lực cắt)', 'Along N (the direction of the shear)'], ['B', 'Theo phương B', 'Along B']], { show: paired }),
  pick('cage.beside', 'Số chân L sát mỗi dãy bu lông', 'Top legs beside each anchor line', 1, [[1, '1 chân, thép dọc đặt thẳng hàng', '1 leg, bars placed in line with it'], [2, '2 chân, mỗi bên bu lông một chân', '2 legs, one on each side of the anchors'], [0, 'Không định trước, thép dọc rải đều', 'Not set, bars spread evenly']], { show: paired, absent: 0 }),
  num('cage.legz', 'Độ sâu tim chân L lớp trên, từ mặt bê tông', 'Depth of the upper leg axis below the concrete surface', 50, { show: paired }),
  zero('cage.legGap', 'Khe hở giữa chân L và bu lông neo', 'Clear distance between the top legs and the anchors', 0, { show: paired }),
  zero('cage.down', 'Đoạn thép dọc neo trong móng dưới bệ (có móc chuẩn)', 'Bar length in the footing below the pedestal (with a standard hook)', 400, { show: on }),
  pick('cage.dt', 'Đường kính đai', 'Tie diameter', 10, sizes(TIES), { show: on }),
  num('tie.fy', 'Thép đai f_{yt} (MPa)', 'Ties f_{yt} (MPa)', 420, { show: on, max: 690 }),
  num('cage.top', 'Số đai dày ở đỉnh bệ', 'Closely spaced ties at the top', 3, { integer: true, min: 1, max: 10, show: on }),
  num('cage.st0', 'Bước đai dày ở đỉnh', 'Spacing of the top ties', 40, { show: on }),
  num('cage.nt', 'Số đai bên dưới', 'Number of ties below', 5, { integer: true, rule: 'zero', min: 0, max: 60, show: on }),
  num('cage.st', 'Bước đai bên dưới', 'Spacing of the ties below', 150, { show: on }),
  tick('cage.cross', 'Đai móc giữ các thanh giữa cạnh', 'Crossties at the bars between the corners', true, { show: on }),
  num('cage.agg', 'Cỡ hạt cốt liệu lớn nhất', 'Largest aggregate size', 20, { show: on, max: 75 }),
  num('cage.cover', 'Lớp bê tông bảo vệ đến mặt đai', 'Clear cover to the ties', 40, { show: on }),
  zero('cage.esh', 'Biến dạng co ngót bị thép dọc cản (×10^{−6})', 'Shrinkage strain restrained by the bars (×10^{−6})', 300, { max: 1500, show: on }),
]
/** Whether the concrete is cracked at service load: by the analysis below, or stated by the designer. */
export const stateField = pick('conc.state', 'Trạng thái nứt của bê tông quanh neo', 'Cracking of the concrete around the anchors', 'ANALYSIS', [['ANALYSIS', 'Tự kiểm tra bằng ứng suất kéo', 'Checked by tensile stress'], ['CRACKED', 'Có nứt', 'Cracked'], ['UNCRACKED', 'Không nứt, người thiết kế xác nhận', 'Uncracked, confirmed by the designer']], { absent: 'CRACKED' })
const LEGS = { join: 'WELD', lap: 300, legs: 'BOTH', beside: 1, legz: 50, legGap: 0 }
/** Older files hold a tick "cracked" instead of the state, and bars per face instead of their number. */
export function upgradeForm(form) {
  const c = form.cage
  // Files saved while one grade served the bars and the ties keep it for both.
  if (c && Number.isFinite(c.fy) && form.tie?.fy === undefined) return upgradeForm({ ...form, tie: { ...form.tie, fy: c.fy }, ...(form.library?.['cage.rebar'] && { library: { ...form.library, 'tie.rebar': form.library['cage.rebar'] } }) })
  // Files from before the two facing L bars get the inputs of that detail, so that choosing it later leaves nothing blank.
  if (c && c.end !== undefined && c.legs === undefined) return upgradeForm({ ...form, cage: { ...c, ...LEGS } })
  const counted = c && c.n === undefined && Number.isInteger(c.nx) && Number.isInteger(c.ny)
  if (counted) { const { nx, ny, ...rest } = c; return upgradeState({ ...form, cage: { ...rest, n: 2 * (nx + ny) - 4 } }) }
  // A count left blank stays blank, so that the page asks for the number.
  return upgradeState(c && c.n === undefined && ('nx' in c || 'ny' in c) ? { ...form, cage: { ...c, n: null } } : form)
}
const upgradeState = form => (form.conc && form.conc.state === undefined && typeof form.conc.cracked === 'boolean' ? { ...form, conc: { ...form.conc, state: form.conc.cracked ? 'CRACKED' : 'UNCRACKED' } } : form)

const even = (half, n) => Array.from({ length: n }, (_, k) => -half + 2 * half * k / (n - 1))
const WIDE = 500; const MANY = 3 // Vietnamese detailing: a side longer than 500 mm has at least three bars
/**
 * Bars per face (with the corners) of n bars around the perimeter: the split that gives the smallest largest spacing, among those
 * with three bars on every side longer than 500 mm where n allows it.
 */
export function spread(n, X, Y, conc) {
  const splits = Array.from({ length: n / 2 - 1 }, (_, k) => { const nx = k + 2; const ny = n / 2 + 2 - nx; return { nx, ny, gap: Math.max(2 * X / (nx - 1), 2 * Y / (ny - 1)), ok: (conc.N <= WIDE || nx >= MANY) && (conc.B <= WIDE || ny >= MANY) } })
  const fit = splits.filter(k => k.ok); return (fit.length ? fit : splits).reduce((a, b) => (b.gap < a.gap - 1e-9 || (b.gap < a.gap + 1e-9 && b.nx > a.nx) ? b : a))
}
/** Anchor lines the legs of one direction run beside, as positions across those legs, and the distance of a leg from its line. */
const linesOf = (rods, k) => [...new Set(rods.map(r => Math.round(r[k] * 1e6) / 1e6))]
const roomOf = c => c.db + Math.max(25, c.db, 4 / 3 * c.agg) // clear spacing of parallel bars, 25.2.1
const apart = c => c.db + Math.max(38, 1.5 * c.db, 4 / 3 * c.agg) // clear spacing of longitudinal bars, 25.2.3
/** Two legs on both sides of a line come from bars in line with them, which keep the spacing of longitudinal bars. */
const offOf = i => { const off = (i.rod.d + i.cage.db) / 2 + i.cage.legGap; return i.cage.beside === 2 ? Math.max(off, apart(i.cage) / 2) : off }
const gaps = list => list.slice(1).map((v, k) => v - list[k])
/**
 * n bars on a face with the corners at ±half, where `beside` bars stand in line with the legs next to each anchor line and the others fill
 * the widest gaps, symmetric about the middle. With one leg per line it stands on one side of the line, outer or inner; a line in the middle
 * has one bar on it, whose leg passes to one side where the slope allows it (lead), or a bar on each side. Every layout keeps the clear
 * spacing of the bars and keeps them off the anchor lines; of those the one with the smallest largest gap is taken, null if there is none.
 */
function besideLines(half, n, lines, i, lead) {
  const { cage: c } = i; const beside = c.beside; const need = (i.rod.d + c.db) / 2; const off = offOf(i); const touch = need + c.legGap; const room = apart(c)
  const sound = list => gaps(list).every(v => v >= room - 1e-5) && list.every(v => lines.every(a => Math.abs(v - a) >= need - 1e-5 || (Math.abs(a) < 1e-5 && Math.abs(v) < 1e-5))) &&
    (!list.some(v => Math.abs(v) < 1e-5) || lines.every(a => Math.abs(a) >= need - 1e-5) || (touch <= lead + 1e-9 && list.every(v => v < 1e-5 || v - touch >= roomOf(c) - 1e-5) && lines.every(a => Math.abs(a - touch) >= need - 1e-5)))
  const fill = (fixed, strict) => {
    const seg = gaps(fixed).map((w, k) => ({ w, k, n: 0 })); const last = seg.length - 1; let rest = n - fixed.length; if (rest < 0) return null
    const split = (v, k, m) => Array.from({ length: m + 1 }, (_, q) => v + seg[k].w * q / (m + 1))
    while (rest > 0) { // a gap and its mirror image take a bar each; a gap in the middle takes one
      const best = seg.filter(q => q.k <= last - q.k && (q.k === last - q.k || rest >= 2) && q.w / (q.n + 2) >= room - 1e-5 && (!strict || split(fixed[q.k], q.k, q.n + 1).slice(1).every(v => lines.every(a => Math.abs(v - a) >= need - 1e-5)))).reduce((a, q) => (!a || q.w / (q.n + 1) > a.w / (a.n + 1) + 1e-9 ? q : a), null)
      if (!best) return null
      best.n++; rest--; if (best.k !== last - best.k) { seg[last - best.k].n++; rest-- }
    }
    return fixed.flatMap((v, k) => (k > last ? [v] : split(v, k, seg[k].n)))
  }
  const options = (beside === 2 ? [[1, 2]] : [[1, 1], [1, 2], [-1, 1], [-1, 2]]).map(([side, middle]) => {
    const at = lines.flatMap(a => { const m = Math.abs(a) < 1e-5; return beside === 2 || (m && middle === 2) ? [a - off, a + off] : m ? [0] : [a + Math.sign(a) * side * off] })
    return [-half, ...at, half].sort((a, b) => a - b) // places that two lines would share fail the spacing
  }).filter(f => f[0] >= -half - 1e-5 && sound(f))
  return options.flatMap(f => [fill(f, false), fill(f, true)]).filter(f => f && sound(f)).reduce((a, q) => (!a || Math.max(...gaps(q)) < Math.max(...gaps(a)) - 1e-6 ? q : a), null)
}
/** Largest shift of a top leg from the line of its bar: 1 in 6 up to the first anchor. */
const leadOf = (half, rods, k) => Math.max(0, half - Math.max(...rods.map(r => Math.abs(r[k])))) / 6
/**
 * Bar positions on both pairs of faces where the top legs have to run beside the anchors. The legs along N (the direction of the shear) come
 * first, then the clear spacing, then three bars on a side over 500 mm, then the legs along B. Returns null where the legs along N (or B, if
 * all legs are along B) cannot be placed; on, by direction: whether the bars stand in line with the legs.
 */
function besideAnchors(i, X, Y) {
  const { cage: c, conc } = i; if (!paired(i) || !c.beside || X <= 0 || Y <= 0) return null
  const { rods } = rodGrid(i)
  const options = Array.from({ length: c.n / 2 - 1 }, (_, k) => {
    const nx = k + 2; const ny = c.n / 2 + 2 - nx; const ys = c.legs === 'B' ? null : besideLines(Y, ny, linesOf(rods, 1), i, leadOf(X, rods, 0)); if (!ys && c.legs !== 'B') return null
    const xs = c.legs === 'N' ? null : besideLines(X, nx, linesOf(rods, 0), i, leadOf(Y, rods, 1)); if (!xs && c.legs === 'B') return null
    const all = { xs: xs ?? even(X, nx), ys: ys ?? even(Y, ny) }; const every = [...gaps(all.xs), ...gaps(all.ys)]; if (Math.min(...every) <= c.db) return null; const many = (conc.N <= WIDE || nx >= MANY) && (conc.B <= WIDE || ny >= MANY)
    return { nx, ny, ...all, on: { N: Boolean(ys), B: Boolean(xs) }, rank: (Math.min(...every) >= apart(c) - 1e-5 ? 4 : 0) + (many ? 2 : 0) + (c.legs !== 'BOTH' || xs ? 1 : 0), gap: Math.max(...every) }
  }).filter(Boolean)
  return options.reduce((a, q) => (!a || q.rank > a.rank || (q.rank === a.rank && q.gap < a.gap - 1e-9) ? q : a), null)
}
/** Number of legs that every anchor line has beside it in one direction of legLayout; a leg between two lines counts for one of them. */
export function besideLeast(i, d) {
  const reach = offOf(i) + 1e-5; const lines = [...d.lines].sort((a, b) => a - b)
  const serves = k => { const free = d.legs.filter(l => !l.clash).map(l => l.v).sort((a, b) => a - b); return lines.every(a => { for (let m = 0; m < k; m++) { const n = free.findIndex(v => Math.abs(v - a) <= reach); if (n < 0) return false; free.splice(n, 1) } return true }) }
  let k = 0; while (serves(k + 1)) k++
  return k
}
/** Bar centres and tie depths. sx, sy: smallest spacing on a face. */
export function cageLayout(i) {
  const { cage: c, conc } = i
  const inset = c.cover + c.dt + c.db / 2; const X = conc.N / 2 - inset; const Y = conc.B / 2 - inset; const set = besideAnchors(i, X, Y); const { nx, ny } = set ?? spread(c.n, X, Y, conc); const xs = set?.xs ?? even(X, nx); const ys = set?.ys ?? even(Y, ny)
  const bars = [...xs.flatMap(x => [[x, -Y], [x, Y]]), ...ys.slice(1, -1).flatMap(y => [[-X, y], [X, y]])]
  const first = c.cover + c.dt / 2; const ties = Array.from({ length: c.top }, (_, k) => first + k * c.st0)
  for (let k = 1; k <= c.nt; k++) ties.push(first + (c.top - 1) * c.st0 + k * c.st)
  return { X, Y, nx, ny, xs, ys, bars, ties, sx: Math.min(...gaps(xs)), sy: Math.min(...gaps(ys)), beside: set?.on ?? { N: false, B: false }, n: bars.length, As: bars.length * Math.PI * c.db ** 2 / 4, lateral: Y + c.db / 2 + c.dt / 2, along: X + c.db / 2 + c.dt / 2 }
}
/** Input errors: bars that do not fit in the pedestal. */
export const cageErrors = i => { if (!on(i)) return []; const g = cageLayout(i); return [...(g.X <= 0 || g.Y <= 0 ? ['cage.cover'] : []), ...(g.X > 0 && g.Y > 0 && Math.min(g.sx, g.sy) <= i.cage.db ? ['cage.n'] : []), ...(paired(i) && i.cage.legz <= i.cage.db / 2 ? ['cage.legz'] : []), ...(paired(i) && i.cage.join !== 'WELD' && i.cage.lap > 2 * Math.min(...(i.cage.legs === 'N' ? [g.X] : i.cage.legs === 'B' ? [g.Y] : [g.X, g.Y])) - 7 * i.cage.db ? ['cage.lap'] : [])] }

const bend = db => (db <= 25.4 ? 3 : 4) * db // inside radius, Table 25.3.1
/**
 * The top legs of two facing L bars: each bar turns at the top towards the bar on the opposite face, and the two legs meet. Along N they
 * lie at the depth entered, along B one bar diameter lower. A leg runs beside the anchors: in each half of the pedestal the bar that
 * needs the least shift takes the place beside an anchor line, one bar on each side of the line, as long as it leaves its own line by no
 * more than 1 in 6 (the slope of 10.7.4.1 for offset bars) up to the first anchor and keeps its distance from the next leg (25.2.1). The other legs run straight.
 * Returns for N and B (or null) the depth z, the length W of the U out to out, the length of one L, and the legs { v, from, corner, beside, clash }; a leg that clashes with an anchor does not count.
 */
export function legLayout(i, rods) {
  if (!paired(i)) return null
  const { cage: c } = i; const g = cageLayout(i); const both = c.legs === 'BOTH'; const need = (i.rod.d + c.db) / 2; const off = offOf(i)
  const one = (dir, k) => {
    if (!both && c.legs !== dir) return null
    const along = dir === 'N'; const own = along ? g.ys : g.xs; const face = along ? g.X : g.Y; const W = 2 * face + c.db; const most = leadOf(face, rods, along ? 0 : 1)
    const lines = linesOf(rods, along ? 1 : 0); const free = v => lines.every(a => Math.abs(v - a) >= need - 1e-6)
    const at = [...own]; const room = roomOf(c)
    const gapOf = (list, n) => Math.min(...list.flatMap((v, k) => (k === n ? [] : [Math.abs(v - list[n])])))
    // A move keeps the order of the legs and leaves them the clear spacing of parallel bars, or at least the spacing they had.
    const moved = (n, v) => { const list = [...at]; list[n] = v; const m = own.length - 1 - n; if (m !== n) list[m] = -v; return list }
    const fits = (n, v) => { const list = moved(n, v); return Math.abs(v - own[n]) <= most + 1e-9 && free(v) && list.every((x, k) => k === 0 || x > list[k - 1]) && gapOf(list, n) >= Math.min(room, gapOf(at, n)) - 1e-6 }
    const beside = new Set(); const middle = own.findIndex((v, n) => n > 0 && n < own.length - 1 && Math.abs(v) <= 1e-6); if (middle > 0 && !free(0) && fits(middle, need + c.legGap)) { at[middle] = need + c.legGap; beside.add(middle) }
    const half = own.map((v, n) => n).filter(n => n < own.length - 1 && own[n] > 1e-6); const spots = lines.filter(a => a > -1e-6).flatMap(a => (a > 1e-6 ? [a - off, a + off] : [off]).filter(v => v > 0).map(v => ({ a, v }))); const used = new Set(); const served = new Set()
    for (const second of g.beside[dir] && c.beside === 1 ? [false] : [false, true]) for (;;) { // every line first gets one leg, then a second one unless one was asked for
      const best = spots.filter(p => (second || !served.has(p.a)) && !used.has(p)).flatMap(p => half.filter(n => !beside.has(n) && fits(n, p.v)).map(n => ({ n, p, d: Math.abs(p.v - own[n]) }))).sort((p, q) => p.d - q.d)[0]
      if (!best) break
      at.splice(0, at.length, ...moved(best.n, best.p.v)); beside.add(best.n); beside.add(own.length - 1 - best.n); used.add(best.p); served.add(best.p.a)
    }
    const legs = own.map((v, n) => ({ v: at[n], from: v, corner: n === 0 || n === own.length - 1, beside: beside.has(n), clash: !free(at[n]) })).filter(l => !l.corner || (c.legs === 'B' ? !along : along))
    return { dir, z: c.legz + k * c.db, W, leg: c.join === 'WELD' ? W : (W + c.lap) / 2, legs, lines, most, room, hit: legs.some(l => l.clash) }
  }
  return { N: one('N', 0), B: one('B', both ? 1 : 0) }
}
/** Tie layers a leg in this direction can use: not above the top of the bars it hooks around. Crossties along B hold the bars whose legs lie lower. */
function holds(i, g) {
  const up = topOf(i, g); const level = { corner: up(g.X, g.Y), N: up(g.X, 0), B: up(0, g.Y) }
  return (z, kind) => !paired(i) || z >= level[kind] - 1e-9
}
/** Level of the top of a bar: its hook, or the top leg it ends in. */
function topOf(i, g) {
  const { cage: c } = i; if (!paired(i)) return () => c.cover
  const both = c.legs === 'BOTH'
  // Bars of the faces across B turn along B, one diameter lower than those along N; corner bars go along N, unless all legs are along B.
  return (x, y) => c.legz - c.db / 2 + (both && Math.abs(Math.abs(y) - g.Y) < 1e-6 && Math.abs(Math.abs(x) - g.X) > 1e-6 ? c.db : 0)
}

const root = fc => Math.min(Math.sqrt(fc), 8.3) // 25.4.1.4
/** Development lengths in tension, 25.4.2.4 with K_tr = 0 and 25.4.3; uncoated bars in normalweight concrete. */
export function development({ db, fy, fc, cb, spacing, cover, tie = false, cast = 1 }) {
  const [D, F] = tie ? ['d_{tie}', 'f_{yt}'] : ['d_{bar}', 'f_{y}']
  const grade = fy <= 420 ? 1 : fy <= 550 ? 1.15 : 1.3; const size = db <= 19.1 ? 0.8 : 1; const conf = Math.min(2.5, cb / db)
  const raw = cast * fy * size * grade / (1.1 * root(fc) * conf) * db; const ld = Math.max(300, raw)
  const pr = spacing >= 6 * db - 1e-9 ? 1 : 1.6; const po = cover >= 63.5 ? 1 : 1.25; const pc = fc < 41.4 ? fc / 103.4 + 0.6 : 1
  const ldh = Math.max(fy * pr * po * pc / (23 * root(fc)) * db ** 1.5, 8 * db, 150)
  return { ld, raw, ldh, grade, size, conf, pr, po, pc,
    straight: cast > 1 ? step('l_{d}', "f_{y}ψ_{t}ψ_{s}ψ_{g}/(1.1√f'_{c}·(c_{b} + K_{tr})/d_{bar})·d_{bar} ≥ 300", 'max(300 ; [fy] · [t] · [s] · [g] / (1.1 · min(√([fc]) ; 8.3) · [c]) · [d])', { fy, t: cast, s: size, g: grade, fc, c: conf, d: db }, ld, 'mm', 'ACI 318-19 Eq. 25.4.2.4a') : step('l_{d}', "f_{y}ψ_{s}ψ_{g}/(1.1√f'_{c}·(c_{b} + K_{tr})/d_{bar})·d_{bar} ≥ 300", 'max(300 ; [fy] · [s] · [g] / (1.1 · min(√([fc]) ; 8.3) · [c]) · [d])', { fy, s: size, g: grade, fc, c: conf, d: db }, ld, 'mm', 'ACI 318-19 Eq. 25.4.2.4a'),
    hook: step('l_{dh}', `${F}ψ_{r}ψ_{o}ψ_{c}/(23√f'_{c})·${D}^{1.5} ≥ 8${D}, 150`, 'max([fy] · [r] · [o] · [c] / (23 · min(√([fc]) ; 8.3)) · [d]^{1.5} ; 8 · [d] ; 150)', { fy, r: pr, o: po, c: pc, fc, d: db }, ldh, 'mm', 'ACI 318-19 25.4.3.1') }
}
/**
 * Largest number of bars that can work at once under equal rod tensions: for every set of anchors, the bars within reach of that set
 * have to carry its share. near[b] holds the anchors within reach of bar b as bits. Returns the governing set.
 */
function shareBars(near, rods) {
  const kinds = new Map(); for (const m of near) kinds.set(m, (kinds.get(m) ?? 0) + 1)
  let best = { anchors: rods, bars: near.length, n: near.length }
  for (let set = 1; set < 2 ** rods; set++) { let bars = 0; for (const [m, k] of kinds) if (m & set) bars += k; let anchors = 0; for (let v = set; v; v &= v - 1) anchors++; const n = rods * bars / anchors; if (n < best.n - 1e-9) best = { anchors, bars, n } }
  return best
}
/** Hooks at a free end with less than 63.5 mm of cover beside and above them need ties at 3d_b over l_dh, the first within 2d_b (25.4.3.4). */
function hookTied({ cage: c }, ties, ldh, top) {
  if (c.cover + c.dt >= 63.5) return true // both covers of a vertical bar are those to the side faces
  const within = ties.filter(z => z >= top && z <= top + ldh); return within.length > 0 && within[0] - top <= 2 * c.db && [...within.slice(1), top + ldh].every((z, k) => z - within[k] <= 3 * c.db + 1e-9)
}
/**
 * Bars that count as anchor reinforcement in tension: within 0.5h_ef of an anchor (R17.5.2.1(a)) and fully developed on both sides of
 * the breakout surface, which rises 1 in 1.5 from the head, as in DG1 Example 4.7-15. rods: anchor centres.
 */
export function anchorBars(i, rods) {
  const { cage: c, conc } = i; const g = cageLayout(i); const hef = i.rod.hef; const fy = Math.min(c.fy, 550); const clear = c.cover + c.dt; const spacing = Math.min(g.sx, g.sy)
  const d = development({ db: c.db, fy: c.fy, fc: conc.fc, cb: Math.min(clear + c.db / 2, spacing / 2), spacing, cover: clear }); const hooked = c.end !== 'STRAIGHT'; const above = topOf(i, g); const need = hooked ? d.ldh : d.ld
  // Each anchor has its own breakout surface, so reach and development are judged for every pair of bar and anchor.
  const pairs = g.bars.map(([x, y]) => rods.map(([a, b]) => { const r = Math.hypot(x - a, y - b); const depth = hef - r / 1.5; const level = above(x, y); const top = depth - level; const bottom = conc.h - depth + c.down; return { x, y, a, b, r, depth, level, top, bottom, ok: r <= 0.5 * hef + 1e-9 && top >= need - 1e-9 && bottom >= d.ld - 1e-9 } }))
  const rows = pairs.map(k => k.reduce((a, b) => (b.r < a.r ? b : a)))
  // Corner hooks lie along a face; the other hooks turn into the pedestal and have concrete on both sides.
  const tied = !hooked || hookTied(i, g.ties, d.ldh, above(g.X, g.Y)); const corner = k => Math.abs(Math.abs(k.x) - g.X) < 1e-6 && Math.abs(Math.abs(k.y) - g.Y) < 1e-6
  const usable = pairs.filter(k => tied || !corner(k[0])).filter(k => k.some(q => q.ok)); const far = usable.flat().filter(q => q.ok).reduce((a, b) => (!a || b.r > a.r ? b : a), null)
  const Ab = Math.PI * c.db ** 2 / 4; const share = shareBars(usable.map(k => k.reduce((m, q, n) => (q.ok ? m | (1 << n) : m), 0)), rods.length); const As = share.n * Ab
  // Every anchor has a bar near it that crosses the breakout surface: enough for supplementary reinforcement, which needs no full development beyond it.
  const supplementary = rods.every(([a, b]) => rows.some(k => k.top > 0 && Math.hypot(k.x - a, k.y - b) <= 0.5 * hef))
  const served = usable.length > 0 && share.n > 0; const byCorner = !served && !tied && pairs.some(k => corner(k[0]) && k.some(q => q.ok))
  const steps = far ? [given('r', far.r, 'mm', 'ACI 318-19 R17.5.2.1(a)', ['khoảng cách lớn nhất từ neo đến thép dọc được tính', 'largest distance from an anchor to a bar counted for it']), step('0.5h_{ef}', '', '0.5 · [h]', { h: hef }, 0.5 * hef, 'mm', 'ACI 318-19 R17.5.2.1(a)'),
    step('l_{top}', paired(i) ? 'h_{ef} − r/1.5 − c_{top}' : 'h_{ef} − r/1.5 − c_{c}', '[h] − [r] / 1.5 − [c]', { h: hef, r: far.r, c: far.level }, far.top, 'mm', 'DG1 Example 4.7-15'), hooked ? d.hook : d.straight,
    step('l_{bot}', 'h_{a} − h_{ef} + r/1.5 + l_{f}', '[a] − [h] + [r] / 1.5 + [f]', { a: conc.h, h: hef, r: far.r, f: c.down }, far.bottom, 'mm', 'DG1 Example 4.7-15'), ...(hooked ? [d.straight] : []),
    given('n', usable.length, '', 'ACI 318-19 R17.5.2.1(a)', ['số thép dọc trong 0,5h_{ef} và neo đủ chiều dài', 'bars within 0.5h_{ef} and fully developed']),
    step('n_{s}', 'n_{a}·n_{i}/a_{i}', '[a] · [b] / [c]', { a: rods.length, b: share.bars, c: share.anchors }, share.n, '', 'ACI 318-19 R17.5.2.1(a)'), step('A_{s}', 'n_{s}·πd_{bar}^{2}/4', '[n] · π · [d]^{2} / 4', { n: share.n, d: c.db }, As, 'mm²', 'ACI 318-19 17.5.2.1')] : []
  return { n: share.n, As, tied, paired: paired(i), top: above(g.X, g.Y), byCorner, fy, supplementary, served, rows, pairs, usable, corner, share, hooked, clear, spacing, d, need, steps, state: limit(['Thép dọc quanh neo chịu kéo thay chóp bê tông', 'Bars around the anchors in place of concrete breakout'], As * fy, 0.75, 'kN', 'ACI 318-19 17.5.2.1, 17.5.3', [...steps, step('N_{n}', 'A_{s}·min(f_{y}; 550)', '[A] · min([f] ; 550)', { A: As, f: c.fy }, As * fy, 'kN', 'ACI 318-19 17.5.2.1, Table 20.2.2.4(a)')]) }
}
/** As shareBars for bars of different strength: good[b] = { near, F, leg }. Returns the governing set with its ties, top legs and the force of the group. */
function shareForce(good, rods) {
  let best = null
  for (let set = 1; set < 2 ** rods; set++) { const k = { anchors: 0, ties: 0, legs: 0, F: 0 }; for (const g of good) if (g.near & set) { k.F += g.F; k[g.leg ? 'legs' : 'ties']++ } for (let v = set; v; v &= v - 1) k.anchors++; k.Rn = rods * k.F / k.anchors; if (!best || k.Rn < best.Rn - 1e-6) best = k }
  return best
}
/** Lengths the top legs of one direction need: hook at the bend, straight at the tip (ψ_t = 1.3, more than 300 mm of concrete below), lap. */
export function legLengths(i, d) {
  const { cage: c, conc } = i; const g = cageLayout(i); const along = d.dir === 'N'; const vs = d.legs.map(l => l.v).sort((a, b) => a - b); const gap = Math.min(along ? g.sy : g.sx, ...vs.slice(1).map((v, k) => v - vs[k])); const half = (along ? conc.B : conc.N) / 2
  const inner = d.legs.filter(l => !l.corner).map(l => half - Math.abs(l.v) - c.db / 2); const side = Math.min(...inner, Infinity)
  // ψ_o = 1 with 6d_b of concrete normal to the plane of the hook; the legs of corner bars have only the cover of the bar.
  const make = (cover, cb) => development({ db: c.db, fy: c.fy, fc: conc.fc, cb: Math.min(d.z, gap / 2, cb), spacing: gap, cover: cover >= 6 * c.db - 1e-9 ? 63.5 : cover, cast: conc.h - d.z > 300 ? 1.3 : 1 })
  const cs = c.cover + c.dt; const middle = make(side, Infinity); const corner = make(cs, cs + c.db / 2); const lst = Math.max(300, 1.3 * (d.legs.some(l => l.corner) ? corner : middle).raw)
  return { middle, corner, gap, lst, joined: c.join === 'WELD' || (c.join === 'LAP' && c.lap >= lst - 1e-9) }
}
/** A tie leg along V and one across it cross the breakout bodies in shear of the anchors, as in Fig. R17.5.2.1(b). */
export function tiesCross(i, rods) {
  const g = cageLayout(i); const inner = i.cage.cross; const fx = Math.max(...rods.map(r => r[0])); const fy = Math.max(...rods.map(r => r[1]))
  const lost = i.cage.cover + i.cage.dt / 2 // the leg ends at the front leg, not at the face of the concrete
  const reaches = (outer, lines, half, edge) => [outer, ...(inner ? lines.slice(1, -1).map(Math.abs) : [])].some(v => v < half + 1.5 * (edge - lost))
  return reaches(g.lateral, g.ys, fy, i.conc.N / 2 - fx) && reaches(g.along, g.xs, fx, i.conc.B / 2 - fy)
}
const TOP = 127 // 5 in, the depth in which 10.7.6.1.5 wants the top ties
/**
 * Ties as anchor reinforcement in shear, 17.5.2.1(b) and Fig. R17.5.2.1b(ii), for one line of anchors at ca1 from the edge the
 * breakout body leans on. Only ties within 127 mm of the top count, and of them the legs along the shear that are within
 * min(0.5c_a1, 0.3c_a2) of an anchor and developed as hooked bars on both sides of the surface, which runs 1 in 1.5 from the anchor.
 * side: the breakout body of a side edge, with the legs across V. `loaded`: rows along N that take
 * shear, counted from the edge ahead of it. Where an anchor has no such leg the result only says why: reach or length.
 */
export function tieAnchors(i, grid, ca1, side, loaded = grid.m, withLegs = false) {
  const { cage: c, conc } = i; const g = cageLayout(i); const at = side ? grid.xs.slice(-loaded) : grid.ys; const lines = side ? g.xs : g.ys; const outer = side ? g.along : g.lateral
  const width = side ? conc.N : conc.B; const length = side ? conc.B : conc.N; const ca2 = width / 2 - Math.max(...at.map(Math.abs)); const near = Math.min(0.5 * ca1, 0.3 * ca2)
  const legs = [[-outer, true], [outer, true], ...(c.cross ? lines.slice(1, -1).map(v => [v, false]) : [])]; const gaps = g.ties.slice(1).map((z, k) => z - g.ties[k]); const across = legs.map(l => l[0]).sort((a, b) => a - b); const fyt = i.tie.fy; const hold = holds(i, g); const layers = g.ties.filter(z => z <= TOP); const held = (z, edge) => hold(z, edge ? 'corner' : side ? 'B' : 'N')
  const spacing = Math.min(...gaps, ...across.slice(1).map((v, k) => v - across[k])) // of hooked bars, Table 25.4.3.2 [1]: between layers and within one
  const pairs = layers.flatMap(z => {
    const above = z - c.dt / 2; const d = development({ db: c.dt, fy: fyt, fc: conc.fc, cb: c.dt, spacing, cover: above >= 6 * c.dt ? 63.5 : 0, tie: true }) // ψ_o = 1 with 6d_b normal to the plane of the hook
    return legs.filter(l => held(z, l[1])).map(([v, edge]) => at.map(a => { const off = Math.abs(v - a); const front = ca1 - Math.hypot(off, z) / 1.5 - c.cover; const back = length - 2 * c.cover - front
      // A bend with less than 63.5 mm of cover both beside and above would need the ties of 25.4.3.4 around it.
      return { v, a, edge, above, z, off, front, back, d, ok: off <= near + 1e-9 && front >= d.ldh - 1e-9 && back >= d.ldh - 1e-9 && (!edge || c.cover >= 63.5 || above >= 63.5) } }))
  })
  const legged = withLegs ? topLegs(i, grid, { ca1, side, at, near }) : null; if (legged) return tiesAndLegs(i, { pairs, legged, at, near, ca1, ca2, side, length, spacing, fyt, deep: g.ties.filter(z => z > TOP).length, high: layers.filter(z => !held(z, false)).length, top: TOP })
  const good = pairs.filter(k => k.some(q => q.ok)); const share = good.length ? shareBars(good.map(k => k.reduce((m, q, n) => (q.ok ? m | (1 << n) : m), 0)), at.length) : null
  const reach = { pairs, at, near, ca1, ca2, side, length, spacing, fyt, deep: g.ties.filter(z => z > TOP).length, high: layers.filter(z => !held(z, false)).length, top: TOP }
  if (!share || share.n <= 0) return { ...reach, none: at.every((_, n) => pairs.some(k => k[n].off <= near + 1e-9)) ? 'length' : 'reach' }
  const all = good.flat().filter(q => q.ok); const far = all.reduce((a, b) => (b.front - b.d.ldh < a.front - a.d.ldh ? b : a)); const Ab = Math.PI * c.dt ** 2 / 4; const As = share.n * Ab; const fy = Math.min(fyt, 550)
  const es = good.reduce((m, k) => m + k[0].z, 0) / good.length + conc.grout; const arm = 0.85 * Math.min(2 * i.rod.hef, 2 * ca1); const raise = 1 + es / arm
  const steps = [step('min(0.5c_{a1}; 0.3c_{a2})', '', 'min(0.5 · [a] ; 0.3 · [b])', { a: ca1, b: ca2 }, near, 'mm', 'ACI 318-19 R17.5.2.1(b)'), given('r_{d}', Math.hypot(far.off, far.z), 'mm', '', ['từ neo ở mặt bê tông đến nhánh đai bất lợi nhất được tính', 'from the anchor at the surface to the least favourable leg counted']),
    step('l_{1}', 'c_{a1} − r_{d}/1.5 − c_{c}', '[a] − [r] / 1.5 − [c]', { a: ca1, r: Math.hypot(far.off, far.z), c: c.cover }, far.front, 'mm', 'ACI 318-19 Fig. R17.5.2.1b(ii)'), step('l_{2}', 'b − 2c_{c} − l_{1}', '[b] − 2 · [c] − [l]', { b: length, c: c.cover, l: far.front }, far.back, 'mm', 'ACI 318-19 Fig. R17.5.2.1b(ii)'), far.d.hook,
    given('n', good.length, '', 'ACI 318-19 R17.5.2.1(b)', ['số nhánh đai hữu hiệu, neo đủ hai phía mặt vỡ', 'effective tie legs, developed on both sides of the surface']), step('n_{s}', 'n_{a}·n_{i}/a_{i}', '[a] · [b] / [c]', { a: at.length, b: share.bars, c: share.anchors }, share.n, '', 'ACI 318-19 17.2.1'),
    step('A_{s}', 'n_{s}·πd_{tie}^{2}/4', '[n] · π · [d]^{2} / 4', { n: share.n, d: c.dt }, As, 'mm²', 'ACI 318-19 17.5.2.1(b)'), step('V_{n}', 'A_{s}·min(f_{yt}; 550)', '[A] · min([f] ; 550)', { A: As, f: fyt }, As * fy, 'kN', 'ACI 318-19 17.5.2.1, Table 20.2.2.4(a)')]
  const demand = D => [step('e_{s}', 'z_{t} + t_{g}', '[z] + [t]', { z: es - conc.grout, t: conc.grout }, es, 'mm'), step('z', '0.85·min(2h_{ef}; 2c_{a1})', '0.85 · min(2 · [h] ; 2 · [c])', { h: i.rod.hef, c: ca1 }, arm, 'mm'), step('T_{r}', 'V(1 + e_{s}/z)', '[V] · (1 + [e] / [z])', { V: D, e: es, z: arm }, D * raise, 'kN', 'ACI 318-19 R17.5.2.1')]
  return { ...reach, far, raise, es, arm, steps, demand, legs: good.length, Rn: As * fy, phi: 0.75 }
}
/**
 * The top legs of facing L bars as anchor reinforcement in shear: pairs of a leg and an anchor in the form of tieAnchors. A continuous U
 * is hooked at both faces. Where the legs are not joined each L stands for itself: hooked at its own face, straight to its tip.
 */
function topLegs(i, grid, { ca1, side, at, near }) {
  const d = legLayout(i, grid.rods)?.[side ? 'B' : 'N']; if (!d) return null
  const { cage: c, conc } = i; const L = legLengths(i, d); const cs = c.cover + c.dt; if (d.z > TOP) return { d, L, cs, pairs: [] }
  const top = d.z - c.db / 2
  const pairs = d.legs.flatMap(({ v, from, corner, clash }) => (L.joined ? ['U'] : ['FRONT', 'REAR']).map(part => at.map(a => {
    const off = Math.abs(v - a); const k = corner ? L.corner : L.middle; const front = ca1 - Math.hypot(off, d.z) / 1.5 - cs; const rest = d.W - front; const back = part === 'FRONT' ? d.leg - front : rest; const ahead = part === 'REAR' ? d.leg - rest : front
    const needFront = part === 'REAR' ? k.ld : k.ldh; const needBack = part === 'FRONT' ? k.ld : k.ldh
    // 25.4.3.4: the bend at a corner has little cover beside it; with less than 63.5 mm above as well it would need ties around the leg.
    const bare = corner && cs < 63.5 && top < 63.5
    return { leg: true, part, v, from, a, edge: corner, bare, clash, above: top, z: d.z, off, front: ahead, back, d: k, needFront, needBack, ok: off <= near + 1e-9 && ahead >= needFront - 1e-9 && back >= needBack - 1e-9 && !bare && !clash }
  })))
  return { d, L, cs, pairs }
}
/** Ties and top legs together in place of concrete breakout in shear: every bar with its own strength. */
function tiesAndLegs(i, { pairs: ties, legged, ...base }) {
  const { cage: c, conc } = i; const { at, near, ca1, ca2, length, fyt } = base; const pairs = [...ties, ...legged.pairs]; const good = pairs.filter(k => k.some(q => q.ok)); const reach = { ...base, pairs, legged }
  const Ft = Math.PI * c.dt ** 2 / 4 * Math.min(fyt, 550); const Fl = Math.PI * c.db ** 2 / 4 * Math.min(c.fy, 550)
  const share = good.length ? shareForce(good.map(k => ({ near: k.reduce((m, q, n) => (q.ok ? m | (1 << n) : m), 0), F: k[0].leg ? Fl : Ft, leg: k[0].leg })), at.length) : null
  if (!share || share.Rn <= 0) return { ...reach, none: at.every((_, n) => pairs.some(k => k[n].off <= near + 1e-9)) ? 'length' : 'reach' }
  const least = leg => good.filter(k => Boolean(k[0].leg) === leg).flat().filter(q => q.ok).reduce((a, q) => { const spare = p => Math.min(p.front - (p.needFront ?? p.d.ldh), p.back - (p.needBack ?? p.d.ldh)); return !a || spare(q) < spare(a) ? q : a }, null)
  const t = least(false); const l = least(true); const F = good.map(k => (k[0].leg ? Fl : Ft)); const Fs = F.reduce((a, b) => a + b, 0); const zs = good.reduce((m, k, n) => m + k[0].z * F[n], 0) / Fs
  const es = zs + conc.grout; const arm = 0.85 * Math.min(2 * i.rod.hef, 2 * ca1); const raise = 1 + es / arm; const nt = good.filter(k => !k[0].leg).length; const nl = good.length - nt; const Rn = share.Rn
  const r = q => Math.hypot(q.off, q.z); const FIG = 'ACI 318-19 Fig. R17.5.2.1b(ii)'
  const tieSteps = t ? [given('r_{d}', r(t), 'mm', '', ['từ neo ở mặt bê tông đến nhánh đai bất lợi nhất được tính', 'from the anchor at the surface to the least favourable tie leg counted']), step('l_{1}', 'c_{a1} − r_{d}/1.5 − c_{c}', '[a] − [r] / 1.5 − [c]', { a: ca1, r: r(t), c: c.cover }, t.front, 'mm', FIG), step('l_{2}', 'b − 2c_{c} − l_{1}', '[b] − 2 · [c] − [l]', { b: length, c: c.cover, l: t.front }, t.back, 'mm', FIG), t.d.hook] : []
  const W = legged.d.W; const inner = l && (l.part === 'REAR' ? W - l.back : l.front) // from the outside of the bend at the edge to the surface
  const legSteps = l ? [given('r_{d,L}', r(l), 'mm', '', ['từ neo ở mặt bê tông đến chân L bất lợi nhất được tính', 'from the anchor at the surface to the least favourable top leg counted']), given('W_{U}', W, 'mm', '', ['chiều dài chữ U, phủ bì', 'length of the U, out to out']),
    ...(l.part === 'REAR' ? [step('l_{2,L}', 'W_{U} − (c_{a1} − r_{d,L}/1.5 − c_{out})', '[W] − ([a] − [r] / 1.5 − [c])', { W, a: ca1, r: r(l), c: legged.cs }, l.back, 'mm', FIG), step('l_{1,L}', 'L_{L} − l_{2,L}', '[L] − [l]', { L: legged.d.leg, l: l.back }, l.front, 'mm', FIG)]
      : [step('l_{1,L}', 'c_{a1} − r_{d,L}/1.5 − c_{out}', '[a] − [r] / 1.5 − [c]', { a: ca1, r: r(l), c: legged.cs }, inner, 'mm', FIG), l.part === 'U' ? step('l_{2,L}', 'W_{U} − l_{1,L}', '[W] − [l]', { W, l: inner }, l.back, 'mm', FIG) : step('l_{2,L}', 'L_{L} − l_{1,L}', '[L] − [l]', { L: legged.d.leg, l: inner }, l.back, 'mm', FIG)]),
    { ...l.d.hook, label: 'l_{dh,L}' }, ...(l.part === 'U' ? [] : [{ ...l.d.straight, label: 'l_{d,L}' }])] : []
  const steps = [step('min(0.5c_{a1}; 0.3c_{a2})', '', 'min(0.5 · [a] ; 0.3 · [b])', { a: ca1, b: ca2 }, near, 'mm', 'ACI 318-19 R17.5.2.1(b)'), ...tieSteps, ...legSteps,
    given('n_{t}', nt, '', 'ACI 318-19 R17.5.2.1(b)', ['số nhánh đai hữu hiệu', 'effective tie legs']), given('n_{L}', nl, '', 'ACI 318-19 R17.5.2.1(b)', ['số chân L hữu hiệu', 'effective top legs']), ...(nt ? [step('F_{tie}', 'πd_{tie}^{2}/4·min(f_{yt}; 550)', 'π · [d]^{2} / 4 · min([f] ; 550)', { d: c.dt, f: fyt }, Ft, 'kN', 'ACI 318-19 17.5.2.1, Table 20.2.2.4(a)')] : []), ...(nl ? [step('F_{L}', 'πd_{bar}^{2}/4·min(f_{y}; 550)', 'π · [d]^{2} / 4 · min([f] ; 550)', { d: c.db, f: c.fy }, Fl, 'kN', 'ACI 318-19 17.5.2.1, Table 20.2.2.4(a)')] : []),
    step('V_{n}', 'n_{a}(n_{t,i}F_{tie} + n_{L,i}F_{L})/a_{i}', '[a] · ([t] · [T] + [l] · [L]) / [s]', { a: at.length, t: share.ties, T: Ft, l: share.legs, L: Fl, s: share.anchors }, Rn, 'kN', 'ACI 318-19 17.5.2.1(b), 17.2.1')]
  const demand = D => [step('e_{s}', 'z_{t} + t_{g}', '[z] + [t]', { z: zs, t: conc.grout }, es, 'mm'), step('z', '0.85·min(2h_{ef}; 2c_{a1})', '0.85 · min(2 · [h] ; 2 · [c])', { h: i.rod.hef, c: ca1 }, arm, 'mm'), step('T_{r}', 'V(1 + e_{s}/z)', '[V] · (1 + [e] / [z])', { V: D, e: es, z: arm }, D * raise, 'kN', 'ACI 318-19 R17.5.2.1')]
  return { ...reach, far: l ?? t, raise, es, arm, steps, demand, legs: good.length, topLegs: nl, share, Rn, phi: 0.75 }
}
/** A crosstie drawn in line with an anchor: it has to be moved aside on site. */
export const crosstieHits = (i, rods) => { const g = cageLayout(i); const room = (i.rod.d + i.cage.dt) / 2; const hit = (lines, k) => lines.slice(1, -1).some(v => rods.some(r => Math.abs(r[k] - v) < room)); return i.cage.cross && (hit(g.ys, 1) || hit(g.xs, 0)) }
/** Whether a crosstie meets a top leg that crosses it at the same depth. */
export function crosstieMeetsLeg(i, rods) {
  const U = legLayout(i, rods); if (!U || !i.cage.cross) return false
  const g = cageLayout(i); const hold = holds(i, g); const room = (i.cage.dt + i.cage.db) / 2 - 1e-6
  return g.ties.some(z => [['B', U.N, g.nx], ['N', U.B, g.ny]].some(([dir, d, n]) => d && n > 2 && hold(z, dir) && Math.abs(z - d.z) < room))
}
/** Ties within 125 mm (5 in) of the top: at least three No. 3 or two No. 4, 10.7.6.1.5. */
export const topTies = i => { const g = cageLayout(i); const hold = holds(i, g); const n = g.ties.filter(z => z <= 127 && hold(z, 'corner')).length; return { n, need: i.cage.dt >= 12.7 ? 2 : 3, ok: i.cage.dt >= 9.5 && n >= (i.cage.dt >= 12.7 ? 2 : 3) } }

/**
 * Tensile stress of the pedestal at the depth of the anchor heads, elastic and uncracked section, against the modulus of rupture.
 * N tension positive; V acts at the top. Compression is not counted as relief: a factored compression can be larger than the one at service load.
 */
export function crackAnalysis(i, axial, V) {
  const N = Math.max(0, axial)
  const { conc } = i; const cage = i.cage?.on ? cageLayout(i) : null; const As = cage?.As ?? 0; const Ec = 4700 * root(conc.fc); const n = E / Ec; const Ag = conc.N * conc.B; const At = Ag + (n - 1) * As
  const S = conc.B * conc.N ** 2 / 6; const z = i.rod.hef + conc.grout; const fn = N / At; const fm = Math.abs(V) * z / S; const e = (i.cage?.esh ?? 0) * 1e-6; const fs = As ? e * E * As / At : 0
  const ft = fn + fm + fs; const fr = 0.62 * root(conc.fc); const cracked = ft > fr
  const steps = [step('n_{E}', 'E_{s}/(4700√f\'_{c})', '[E] / (4700 · min(√([fc]) ; 8.3))', { E, fc: conc.fc }, n, '', 'ACI 318-19 19.2.2.1'), step('A_{tr}', 'b_{x}b_{y} + (n_{E} − 1)A_{s}', '[N] · [B] + ([n] − 1) · [As]', { N: conc.N, B: conc.B, n, As }, At, 'mm²', 'ACI 318-19 20.2.2.2, 19.2.2.1'),
    step('f_{t}', 'T/A_{tr} + 6V(h_{ef} + t_{g})/(b_{y}b_{x}^{2}) + ε_{sh}E_{s}A_{s}/A_{tr}', '[P] / [A] + 6 · [V] · [z] / ([B] · [N]^{2}) + [e] · [E] · [As] / [A]', { P: N, A: At, V: Math.abs(V), z, B: conc.B, N: conc.N, e: As ? e : 0, E, As }, ft, 'MPa', 'ACI 318-19 R17.6.2.5.1'),
    step('f_{r}', "0.62√f'_{c}", '0.62 · min(√([fc]) ; 8.3)', { fc: conc.fc }, fr, 'MPa', 'ACI 318-19 19.2.3.1')]
  return { ft, fr, cracked, steps }
}
/** Cracks do not close again for the next combination, so the worst of all load cases decides for every one. */
const worstCrack = new WeakMap()
function worst(i) { if (!worstCrack.has(i)) worstCrack.set(i, i.cases.map(c => crackAnalysis(i, c.N, c.V)).reduce((a, b) => (b.ft > a.ft ? b : a))); return worstCrack.get(i) }
/** State of the concrete, with the lines and the note that explain it. */
export function concreteState(ctx, i) {
  const { state } = i.conc
  if (state === 'CRACKED') return { cracked: true, steps: [] }
  if (state === 'UNCRACKED') { ctx.note('Người thiết kế tự xác nhận bê tông quanh neo không nứt ở tải trọng sử dụng. ACI 318-19 (17.6.2.5, 17.6.3.3, 17.7.2.5) yêu cầu có phân tích chứng minh, kể cả co ngót bị cản.', 'The designer states that the concrete around the anchors is not cracked at service load. ACI 318-19 (17.6.2.5, 17.6.3.3, 17.7.2.5) asks for an analysis that shows it, with restrained shrinkage.'); return { cracked: false, steps: [] } }
  const a = worst(i)
  ctx.note("Trạng thái nứt: bê tông coi là không nứt khi ứng suất kéo đàn hồi f_{t} của bệ tại đầu neo, gồm lực kéo, uốn do lực cắt và co ngót bị thép dọc cản, không vượt f_{r} = 0,62√f'_{c}. Lấy tổ hợp nhập có f_{t} lớn nhất và dùng kết quả đó cho mọi tổ hợp; lực nén không được tính là có lợi. Chưa kể ứng suất do nhiệt, do móng cản và ứng suất cục bộ quanh đầu neo. Riêng việc có cốt thép không đủ để coi bê tông là không nứt.", "Cracking: the concrete counts as uncracked while the elastic tensile stress f_{t} of the pedestal at the anchor heads, from the uplift, the bending due to shear and the shrinkage restrained by the bars, does not exceed f_{r} = 0.62√f'_{c}. The entered combination with the largest f_{t} decides for all combinations; compression is not counted as relief. Thermal stresses, restraint by the footing and local stresses at the heads are not included. The presence of bars alone does not make the concrete uncracked.")
  if (a.cracked) ctx.note('f_{t} > f_{r}: mọi tổ hợp tính theo bê tông nứt.', 'f_{t} > f_{r}: all combinations are calculated with cracked concrete.')
  return { cracked: a.cracked, steps: a.steps }
}

/** ASD force raised to strength level. */
const raised = (sym, v, k) => (k === 1 ? [] : [step(`${sym}_{u}`, `k·${sym}`, '[k] · [v]', { k, v }, k * v, 'kN')])
/** Largest tie spacing; 0 with a single tie. */
const tieStep = c => Math.max(c.nt > 0 ? c.st : 0, c.top > 1 ? c.st0 : 0)
/**
 * Moment strength of the pedestal about the axis across N under the axial force Pu (compression positive), by strain compatibility:
 * 0.003 at the edge, a rectangular stress block, bars elastic up to f_y. Where φ makes more than one neutral axis possible, the least
 * moment is kept. Returns null where no neutral axis balances Pu.
 */
export function sectionMoment(i, Pu) {
  const { cage: c, conc } = i; const g = cageLayout(i); const fy = Math.min(c.fy, 550); const fc = conc.fc; const h = conc.N; const Ab = Math.PI * c.db ** 2 / 4; const b1 = Math.max(0.65, Math.min(0.85, 0.85 - 0.05 * (fc - 27.6) / 6.9)); const ey = c.fy / E // of the grade itself, 21.2.2.1
  const layers = g.xs.map((x, n) => ({ d: h / 2 + x, A: (n === 0 || n === g.nx - 1 ? g.ny : 2) * Ab })); const dt = layers.at(-1).d
  const at = z => { const a = Math.min(b1 * z, h); const Cc = 0.85 * fc * a * conc.B; const F = layers.map(l => { const q = l.d < a ? 0.85 * fc : 0; return { ...l, q, F: l.A * (Math.max(-fy, Math.min(fy, E * 0.003 * (1 - l.d / z))) - q) } }); const et = 0.003 * (dt / z - 1); const phi = Math.min(0.9, Math.max(0.65, 0.65 + 0.25 * (et - ey) / 0.003)); const S = F.reduce((m, l) => m + l.F, 0); const K = F.reduce((m, l) => m + l.F * (h / 2 - l.d), 0); const Pn = Cc + S; return { z, a, Cc, F, et, phi, S, K, Pn, Mn: Cc * (h - a) / 2 + K, miss: phi * Pn - Pu } }
  let best = null; let low = at(h * 1e-7)
  for (let n = 1; n <= 600; n++) {
    const high = at(h * 1e-7 * 5e7 ** (n / 600)); if (low.miss <= 0 !== high.miss <= 0) { let [p, q] = [low, high]; for (let m = 0; m < 80; m++) { const mid = at((p.z + q.z) / 2); if (mid.miss <= 0 === p.miss <= 0) p = mid; else q = mid }; if (q.Mn > 0 && (!best || q.phi * q.Mn < best.phi * best.Mn)) best = q }
    low = high
  }
  if (!best) return null
  const { z, a, Cc, F, et, phi, S, K, Pn, Mn } = best
  return { ...best, steps: [step('β_{1}', "0.85 − 0.05(f'_{c} − 27.6)/6.9", 'max(0.65 ; min(0.85 ; 0.85 − 0.05 · ([c] − 27.6) / 6.9))', { c: fc }, b1, '', 'ACI 318-19 Table 22.2.2.4.3'), given('c', z, 'mm', 'ACI 318-19 22.2.1', ['trục trung hòa, tìm từ φP_{n} = P_{u}', 'neutral axis, found from φP_{n} = P_{u}']), step('a', 'β_{1}c ≤ b_{x}', 'min([b] · [c] ; [h])', { b: b1, c: z, h }, a, 'mm', 'ACI 318-19 Eq. 22.2.2.4.1'), step('C_{c}', "0.85f'_{c}ab_{y}", '0.85 · [f] · [a] · [b]', { f: fc, a, b: conc.B }, Cc, 'kN', 'ACI 318-19 22.2.2.4.1'),
    ...F.map((l, n) => step(`F_{s${n + 1}}`, l.q ? "A_{si}(f_{si} − 0.85f'_{c})" : 'A_{si}f_{si}', '[A] · (max(−[y] ; min([y] ; 200000 · 0.003 · (1 − [d] / [c]))) − [q])', { A: l.A, y: fy, d: l.d, c: z, q: l.q }, l.F, 'kN', 'ACI 318-19 22.2.1, 20.2.2')), step('P_{n}', 'C_{c} + ΣF_{si}', '[C] + [F]', { C: Cc, F: S }, Pn, 'kN', 'ACI 318-19 22.4'), step('ε_{t}', '0.003(d_{t}/c − 1)', '0.003 · ([d] / [c] − 1)', { d: dt, c: z }, et, '', 'ACI 318-19 22.2.1.2'), step('φ', '0.65 + 0.25(ε_{t} − f_{y}/E_{s})/0.003', 'min(0.9 ; max(0.65 ; 0.65 + 0.25 · ([e] − [y] / 200000) / 0.003))', { e: et, y: c.fy }, phi, '', 'ACI 318-19 Table 21.2.2'),
    step('φP_{n}', '= P_{u}', '[p] · [P]', { p: phi, P: Pn }, phi * Pn, 'kN'), given('ΣF_{si}y_{i}', K, 'kN·m', '', ['mô men của các lớp thép quanh tâm tiết diện', 'moment of the bar layers about the centre of the section']), step('M_{n}', 'C_{c}(b_{x} − a)/2 + ΣF_{si}y_{i}', '[C] · ([h] − [a]) / 2 + [K]', { C: Cc, h, a, K }, Mn, 'kN·m', 'ACI 318-19 22.3, 22.4')] }
}
/**
 * The bars that replace concrete breakout also bend with the pedestal, and their top legs may work in shear: at the depth of the heads
 * the uses are added. T: rod tension, Vu: shear, both at strength level; legs: share of their strength the top legs use in shear.
 * The help of compression is left out. replace: the bars stand in for breakout; if not, T only passes
 * through all the bars of the section.
 */
export function barsTogether(ctx, i, T, Vu, bars, legs = null, replace = true) {
  const H = i.rod.hef + i.conc.grout; const Mu = Vu * H; const q = sectionMoment(i, 0); if (!q || !(Mu > 0)) return
  const fy = Math.min(i.cage.fy, 550); const As = cageLayout(i).As; const pulled = replace || T > 0; const R = replace ? bars.state.phi * bars.state.Rn : 0.9 * As * fy; const M = q.phi * q.Mn; const u = (pulled ? T / R : 0) + (legs ?? 0) + Mu / M
  const tension = !pulled ? [] : [given('T_{u}', T, 'kN'), replace ? given('φN_{n}', R, 'kN', 'ACI 318-19 17.5.2.1') : step('φN_{n}', '0.9A_{st}f_{y}', '0.9 · [A] · [f]', { A: As, f: fy }, R, 'kN', 'ACI 318-19 22.4.3.1, 21.2.2')]; const top = legs === null ? [] : [given('η_{V}', legs, '', 'ACI 318-19 17.5.2.1(b)', ['tỉ số lớn nhất của các kiểm tra chịu cắt có dùng chân L', 'largest ratio of the shear checks that use the top legs'])]
  const name = legs === null ? ['Thép dọc vừa thay chóp bê tông vừa chịu uốn, tại đầu neo', 'Bars replacing breakout and in bending, at the anchor heads'] : !pulled ? ['Thép dọc vừa chịu cắt bằng chân L vừa chịu uốn bệ', 'Bars in shear through their top legs and in pedestal bending'] : ['Thép dọc vừa chịu kéo, vừa chịu cắt bằng chân L, vừa chịu uốn bệ', 'Bars in tension, in shear through their top legs and in pedestal bending']
  const parts = [...(!pulled ? [] : [['T_{u}/φN_{n}', '[T] / [R]']]), ...(legs === null ? [] : [['η_{V}', '[L]']]), ['M_{u}/φM_{n}', '[M] / [Q]']]
  ctx.interaction('rebarBend', 'pedestal', name, u, [...q.steps, ...tension, ...top, step('M_{u}', 'V_{u}(h_{ef} + t_{g})', '[V] · [h]', { V: Vu, h: H }, Mu, 'kN·m'), step('φM_{n}', '', '[p] · [M]', { p: q.phi, M: q.Mn }, M, 'kN·m', 'ACI 318-19 22.3, 21.2.2'), step(['Tỉ số', 'Ratio'], parts.map(k => k[0]).join(' + '), parts.map(k => k[1]).join(' + '), { T, R, L: legs ?? 0, M: Mu, Q: M }, u)], 'ACI 318-19 R17.5.2.1, DG1 4.4.1')
}
/**
 * Strength of the pedestal at its base: axial force with the moment V(h_a + t_g), shear in the ties and shear friction on the footing.
 * k raises ASD forces to strength level. The concrete is given no share of the shear, which is on the safe side.
 */
export function cageStrength(ctx, i, load, k, { d, tied }) {
  const aci = context({ edition: ctx.edition }) // strength level, also where the method is ASD
  const { cage: c, conc } = i; const g = cageLayout(i); const fy = Math.min(c.fy, 550); const Ab = Math.PI * c.db ** 2 / 4; const Nu = k * Math.max(0, load.N); const Vu = k * Math.abs(load.V); const H = conc.h + conc.grout; const Mu = Vu * H
  const raisedN = raised('N', Math.abs(load.N), k); const raisedV = raised('V', Math.abs(load.V), k)
  if (Nu > 0) aci.check('cageTension', 'pedestal', limit(['Thép dọc bệ móng chịu kéo', 'Pedestal bars in tension'], g.As * fy, 0.9, 'kN', 'ACI 318-19 22.4.3.1', [step('P_{nt}', 'A_{st}f_{y}', '[A] · [f]', { A: g.As, f: fy }, g.As * fy, 'kN', 'ACI 318-19 Eq. 22.4.3.1')]), Nu, raisedN)
  const Pu = -k * load.N
  if (Pu > 0) {
    const Ag = conc.N * conc.B; const Po = 0.85 * conc.fc * (Ag - g.As) + fy * g.As
    aci.check('cageCompression', 'pedestal', limit(['Bệ móng chịu nén', 'Pedestal in compression'], 0.8 * Po, 0.65, 'kN', 'ACI 318-19 22.4.2.1', [step('P_{o}', "0.85f'_{c}(A_{g} − A_{st}) + f_{y}A_{st}", '0.85 · [c] · ([G] − [A]) + [f] · [A]', { c: conc.fc, G: Ag, A: g.As, f: fy }, Po, 'kN', 'ACI 318-19 Eq. 22.4.2.2'), step('P_{n,max}', '0.80P_{o}', '0.80 · [P]', { P: Po }, 0.8 * Po, 'kN', 'ACI 318-19 Table 22.4.2.1(a)')]), Pu, raisedN)
    ctx.rule('cageSlender', ['Bệ ngắn, bỏ qua ảnh hưởng độ mảnh: 2h_{a}/(0,3·cạnh nhỏ)', 'Short pedestal, slenderness neglected: 2h_{a}/(0.3·least side)'], 2 * conc.h / (0.3 * Math.min(conc.N, conc.B)), 22, 'max', 'ACI 318-19 6.2.5.1(a)', '')
  }
  if (Mu > 0) {
    const q = sectionMoment(i, Pu)
    const name = Nu > 0 ? ['Tiết diện bệ tại chân: kéo và uốn đồng thời', 'Pedestal section at its base: tension and bending'] : Pu > 0 ? ['Tiết diện bệ tại chân: nén và uốn đồng thời', 'Pedestal section at its base: compression and bending'] : ['Tiết diện bệ tại chân: chịu uốn', 'Pedestal section at its base: bending']
    if (q) aci.check('cageFlexure', 'pedestal', limit(name, q.Mn, q.phi, 'kN·m', 'ACI 318-19 22.4, 21.2.2', q.steps), Mu, [...raisedN, ...raisedV, step('M_{u}', 'V_{u}(h_{a} + t_{g})', '[V] · [h]', { V: Vu, h: H }, Mu, 'kN·m')])
    else { // no neutral axis balances the axial force: nothing is left for bending
      const top = Pu > 0 ? 0.52 * (0.85 * conc.fc * (conc.N * conc.B - g.As) + fy * g.As) : 0.9 * g.As * fy; const pure = sectionMoment(i, 0); const M = pure.phi * pure.Mn; const u = Math.max(1, Math.abs(Pu) / top) + Mu / M
      aci.interaction('cageFlexure', 'pedestal', name, u, [step('M_{u}', 'V_{u}(h_{a} + t_{g})', '[V] · [h]', { V: Vu, h: H }, Mu, 'kN·m'), given('φM_{n}', M, 'kN·m', 'ACI 318-19 22.3', ['khi lực dọc bằng 0; với lực dọc này tiết diện không còn khả năng chịu uốn', 'without axial force; under this axial force no moment strength is left']), step(['Tỉ số', 'Ratio'], Pu > 0 ? 'max(1; P_{u}/φP_{n,max}) + M_{u}/φM_{n}' : 'max(1; N_{u}/φP_{nt}) + M_{u}/φM_{n}', 'max(1 ; [P] / [R]) + [M] / [Q]', { P: Math.abs(Pu), R: top, M: Mu, Q: M }, u)], 'ACI 318-19 22.4')
    }
  }
  if (Vu > 0) {
    const fv = Math.min(c.fy, 420); const spare = g.As - Nu / (0.75 * fv); const Ac = conc.N * conc.B; const top = Math.min(0.2 * conc.fc, 5.5) * Ac; const name = ['Cắt ma sát tại mặt tiếp giáp bệ và móng', 'Shear friction between pedestal and footing']
    const mu = given('μ', 0.6, '', 'ACI 318-19 Table 22.9.4.2(c)', ['mặt tiếp giáp sạch, không tạo nhám', 'clean joint, not roughened'])
    const friction = A => step('V_{n}', "μA_{vf}f_{y} ≤ min(0.2f'_{c}; 5.5)A_{c}", 'min(0.6 · [A] · [f] ; min(0.2 · [c] ; 5.5) · [G])', { A, f: fv, c: conc.fc, G: Ac }, Math.min(0.6 * A * fv, top), 'kN', 'ACI 318-19 Eq. 22.9.4.2, Table 22.9.4.4')
    if (spare > 0) { const Vn = friction(spare); aci.check('cageFriction', 'pedestal', limit(name, Vn.value, 0.75, 'kN', 'ACI 318-19 22.9.4.2', [mu, step('A_{vf}', 'A_{st} − N_{u}/(0.75f_{y})', '[A] − [N] / (0.75 · [f])', { A: g.As, N: Nu, f: fv }, spare, 'mm²', 'ACI 318-19 22.9.4.6'), Vn]), Vu, raisedV) } else { // the uplift alone uses all the bars
      const Vn = friction(g.As); const R = 0.75 * g.As * fv; const u = Nu / R + Vu / (0.75 * Vn.value); aci.interaction('cageFriction', 'pedestal', name, u, [...raisedN, ...raisedV, mu, { ...Vn, label: 'V_{n0}', formula: Vn.formula.replace('A_{vf}', 'A_{st}') }, step(['Tỉ số', 'Ratio'], 'N_{u}/(0.75A_{st}f_{y}) + V_{u}/(0.75V_{n0})', '[N] / [R] + [V] / (0.75 · [Q])', { N: Nu, R, V: Vu, Q: Vn.value }, u)], 'ACI 318-19 22.9.4.2, 22.9.4.6')
    }
  }
  const s = tieStep(c)
  if (Vu > 0 && s > 0) {
    const legs = 2 + (c.cross ? g.ny - 2 : 0); const Av = legs * Math.PI * c.dt ** 2 / 4; const dd = conc.N / 2 + g.X; const f = Math.min(i.tie.fy, 420); const most = 0.66 * root(conc.fc) * conc.B * dd; const Vs = Math.min(Av * f * dd / s, most); const cap = 0.75 * Vs
    aci.checks.push({ id: 'cageShear', group: 'pedestal', label: ['Đai bệ móng chịu cắt', 'Pedestal ties in shear'], demand: Vu, capacity: cap, unit: 'kN', ratio: Vu / cap, status: Vu <= cap ? 'PASS' : 'FAIL', clause: 'ACI 318-19 22.5.8.5.3', steps: [...raised('V', Math.abs(load.V), k), step('A_{v}', 'n·πd_{tie}^{2}/4', '[n] · π · [d]^{2} / 4', { n: legs, d: c.dt }, Av, 'mm²'), given('d', dd, 'mm'), step('V_{s}', "A_{v}f_{yt}d/s ≤ 0.66√f'_{c}·Bd", 'min([A] · [f] · [d] / [s] ; 0.66 · min(√([fc]) ; 8.3) · [B] · [d])', { A: Av, f, d: dd, s, fc: conc.fc, B: conc.B }, Vs, 'kN', 'ACI 318-19 Eq. 22.5.8.5.3, 22.5.1.2'), step('φV_{n}', '', '0.75 · [V]', { V: Vs }, cap, 'kN', 'ACI 318-19 21.2.1')] })
    // 10.6.2: least ties where V_u > 0.5φV_c, with V_c of sections below it (Table 22.5.5.1(c)); compression is left out, tension is not.
    const size = Math.min(1, Math.sqrt(2 / (1 + 0.004 * dd))); const Vc = Math.max(0, 0.66 * size * (2 / 3 * g.As / (conc.B * dd)) ** (1 / 3) * root(conc.fc) - Nu / (6 * conc.N * conc.B)) * conc.B * dd
    if (Vu > 0.5 * 0.75 * Vc) ctx.rule('tieLeast', ["Diện tích đai A_{v} ≥ max(0,062√f'_{c}; 0,35)·b_{y}s/f_{yt}", "Tie area A_{v} ≥ max(0.062√f'_{c}; 0.35)·b_{y}s/f_{yt}"], Av, Math.max(0.062 * Math.sqrt(conc.fc), 0.35) * conc.B * s / f, 'min', 'ACI 318-19 10.6.2.2', 'mm²')
    const high = Vu / 0.75 > 0.33 * root(conc.fc) * conc.B * dd
    ctx.rule('tieShear', high ? ['Bước đai ≤ d/4, 300 mm khi đai chịu cắt lớn', 'Tie spacing ≤ d/4, 300 mm where the ties carry a high shear'] : ['Bước đai ≤ d/2, 600 mm khi đai chịu cắt', 'Tie spacing ≤ d/2, 600 mm where the ties carry shear'], s, high ? Math.min(dd / 4, 300) : Math.min(dd / 2, 600), 'max', 'ACI 318-19 10.7.6.5.2')
  }
  ctx.checks.push(...aci.checks)
  const hooked = c.end !== 'STRAIGHT' && tied // without the ties of 25.4.3.4 the corner hooks give nothing
  ctx.rule('cageAbove', hooked ? ['Đoạn thép dọc trên chân bệ ≥ l_{dh}', 'Bars developed above the base of the pedestal ≥ l_{dh}'] : ['Đoạn thép dọc trên chân bệ ≥ l_{d}', 'Bars developed above the base of the pedestal ≥ l_{d}'], conc.h - (paired(i) ? c.legz + c.db * (c.legs === 'BOTH' ? 0.5 : -0.5) : c.cover), hooked ? d.ldh : d.ld, 'min', 'ACI 318-19 25.4.1.1, 22.9.5.1')
  ctx.rule('cageFoot', ['Thép dọc neo trong móng ≥ l_{dh}', 'Bars developed in the footing ≥ l_{dh}'], c.down, d.ldh, 'min', 'ACI 318-19 25.4.3.1')
}
/** Detailing of the cage, ACI 318-19 Chapters 10, 16, 20 and 25. */
export function cageRules(ctx, i, rods, headWidth) {
  const { cage: c, conc } = i; const g = cageLayout(i); const Ag = conc.N * conc.B; const least = Math.min(conc.N, conc.B); const tall = conc.h > 3 * least; const t = topTies(i)
  ctx.rule('cageArea', [`Thép dọc ≥ ${tall ? '1' : '0,5'} % tiết diện bệ`, `Bars ≥ ${tall ? '1' : '0.5'} % of the pedestal section`], g.As, (tall ? 0.01 : 0.005) * Ag, 'min', `ACI 318-19 ${tall ? '10.6.1.1' : '16.3.4.1'}`, 'mm²')
  ctx.rule('cageMost', ['Thép dọc ≤ 8 % tiết diện bệ', 'Bars ≤ 8 % of the pedestal section'], g.As, 0.08 * Ag, 'max', 'ACI 318-19 10.6.1.1', 'mm²')
  ctx.rule('cageClear', ['Khoảng hở giữa các thép dọc ', 'Clear spacing of the longitudinal bars'], Math.min(g.sx, g.sy) - c.db, apart(c) - c.db, 'min', 'ACI 318-19 25.2.3')
  for (const [id, side, n, name] of [['barsN', conc.N, g.nx, 'N'], ['barsB', conc.B, g.ny, 'B']]) if (side > WIDE) ctx.rule(id, [`Cạnh bệ theo ${name} dài hơn 500 mm: số thép dọc ≥ 3 `, `Pedestal side along ${name} longer than 500 mm: at least 3 bars`], n, MANY, 'min', ['Cấu tạo Việt Nam', 'Vietnamese detailing'], '')
  ctx.rule('cageCover', ['Lớp bảo vệ ≥ 38 mm', 'Cover ≥ 38 mm'], c.cover, 38, 'min', 'ACI 318-19 Table 20.5.1.3.1')
  const U = legLayout(i, rods)
  if (U) {
    const dirs = [U.N, U.B].filter(Boolean); const long = bend(c.db) + 13 * c.db
    ctx.rule('legCover', ['Lớp bảo vệ trên chân L ≥ 38 mm', 'Cover above the top legs ≥ 38 mm'], c.legz - c.db / 2, 38, 'min', 'ACI 318-19 Table 20.5.1.3.1')
    ctx.rule('legHook', [`Chân L dài đủ móc chuẩn 90°: bán kính uốn ${bend(c.db) / c.db}d_{bar} + d_{bar} + 12d_{bar}`, `Top leg long enough for a standard 90° hook: bend radius ${bend(c.db) / c.db}d_{bar} + d_{bar} + 12d_{bar}`], Math.min(...dirs.map(d => d.leg)), long, 'min', 'ACI 318-19 Table 25.3.1')
    ctx.rule('legClear', ['Khoảng hở giữa các chân L song song', 'Clear spacing of parallel top legs'], Math.min(...dirs.map(d => { const v = d.legs.map(l => l.v).sort((a, b) => a - b); return Math.min(...v.slice(1).map((x, k) => x - v[k])) })) - c.db, Math.max(25, c.db, 4 / 3 * c.agg), 'min', 'ACI 318-19 25.2.1')
  }
  if (U && c.beside) ctx.rule('legBeside', [`Số chân L theo phương ${U.N ? 'N' : 'B'} nằm sát mỗi dãy bu lông`, `Top legs along ${U.N ? 'N' : 'B'} beside each anchor line`], besideLeast(i, U.N ?? U.B), c.beside, 'min', ['Theo số đã chọn', 'As selected'], '')
  ctx.rule('tieSize', ['Đường kính đai (No. 3)', 'Tie diameter (No. 3)'], c.dt, 9.5, 'min', 'ACI 318-19 25.7.2.2')
  if (tieStep(c) > 0) ctx.rule('tieSpacing', ['Bước đai ≤ 16d_{bar}, 48d_{tie}, cạnh nhỏ của bệ', 'Tie spacing ≤ 16d_{bar}, 48d_{tie}, least pedestal side'], tieStep(c), Math.min(16 * c.db, 48 * c.dt, least), 'max', 'ACI 318-19 25.7.2.1')
  const close = Math.min(c.nt > 0 ? c.st : Infinity, c.top > 1 ? c.st0 : Infinity); if (Number.isFinite(close)) ctx.rule('tieClear', ['Khoảng hở giữa các đai ≥ 4/3 cỡ cốt liệu', 'Clear spacing of the ties ≥ 4/3 of the aggregate size'], close - c.dt, 4 / 3 * c.agg, 'min', 'ACI 318-19 25.7.2.1(a)')
  if (c.fy >= 550 && tieStep(c) > 0) ctx.rule('tieKtr', ['K_{tr} ≥ 0,5d_{bar} với cốt thép f_{y} ≥ 550 MPa', 'K_{tr} ≥ 0.5d_{bar} for bars of f_{y} ≥ 550 MPa'], 40 * Math.PI * c.dt ** 2 / 4 * (c.cross ? 1 : 2 / Math.max(g.nx, g.ny)) / tieStep(c), 0.5 * c.db, 'min', 'ACI 318-19 10.7.1.3')
  ctx.rule('topTies', ['Số đai trong 125 mm từ đỉnh bệ', 'Ties within 125 mm of the pedestal top'], t.n, t.need, 'min', 'ACI 318-19 10.7.6.1.5', '')
  ctx.rule('tieDepth', ['Đai cuối nằm dưới đầu neo', 'Last tie below the anchor heads'], g.ties.at(-1), i.rod.hef, 'min', '')
  ctx.rule('tieFit', ['Đai cuối nằm trong bệ', 'Last tie within the pedestal'], g.ties.at(-1), conc.h, 'max', '')
  ctx.rule('tieFoot', ['Đai cuối cách mặt móng ≤ nửa bước đai', 'Last tie within half a tie spacing of the footing'], conc.h - g.ties.at(-1), (c.nt > 0 ? c.st : tieStep(c)) / 2, 'max', 'ACI 318-19 10.7.6.2.1')
  const loose = c.cross ? 0 : Math.max(g.nx, g.ny) - 2
  ctx.rule('tieCorner', ['Số thép dọc liền nhau không được đai giữ', 'Adjacent bars without support by a tie corner'], loose, 1, 'max', 'ACI 318-19 25.7.2.3(a)', '')
  if (loose === 1) ctx.rule('tieReach', ['Khoảng hở từ thanh không được giữ đến thanh được giữ', 'Clear distance from an unsupported bar to a supported one'], Math.max(...[[g.nx, g.sx], [g.ny, g.sy]].filter(k => k[0] === 3).map(k => k[1])) - c.db, 150, 'max', 'ACI 318-19 25.7.2.3(b)')
  ctx.rule('rodsInside', ['Khoảng hở giữa neo và đai ngoài, neo nằm trong đai', 'Clear distance from the anchors to the outer tie, anchors inside it'], Math.min(g.along - Math.max(...rods.map(q => Math.abs(q[0]))), g.lateral - Math.max(...rods.map(q => Math.abs(q[1])))) - (c.dt + i.rod.d) / 2, 25, 'min', 'ACI 318-19 10.7.6.1.5')
  const gap = Math.min(...g.bars.flatMap(([x, y]) => rods.map(([a, b]) => Math.hypot(x - a, y - b)))) - c.db / 2 - headWidth / 2
  ctx.rule('cageRods', ['Khoảng hở giữa đầu neo và thép dọc ≥ 25 mm', 'Clear distance between anchor head and bars ≥ 25 mm'], gap, 25, 'min', '')
}

// ---- drawing ----
export const BAR = '#3f6b4f'; export const TIE = '#8a5a9e'
export const cageText = (i, vi) => { const c = i.cage; const g = cageLayout(i); const a = v => F.show(v); return [`${g.n} D${c.db} ${vi ? `dọc, mỗi cạnh ${g.nx} × ${g.ny}` : `longitudinal, ${g.nx} × ${g.ny} per face`}${paired(i) ? (vi ? ', đầu chữ U' : ', U tops') : ''}`, `${vi ? 'đai' : 'ties'} D${c.dt}: ${c.top}${c.top > 1 ? ` @ ${a(c.st0)}` : ''}${c.nt ? ` + ${c.nt} @ ${a(c.st)}` : ''}`] }
const WELD = '#d0216f' // apart from the brown of the anchors and the green of the bars
/** Drawn length of the weld between the two legs: the overlap, or a fixed length where the weld is only stated. */
const weldOf = (i, d) => (i.cage.join === 'WELD' ? Math.min(10 * i.cage.db, 0.5 * d.W) : i.cage.join === 'TACK' ? 2 * i.cage.db : 0)
/** Whether the bar at x, y ends in one of the top legs of U. */
const turned = (U, g, x, y) => { if (!U) return false; const X = Math.abs(Math.abs(x) - g.X) < 1e-6; const Y = Math.abs(Math.abs(y) - g.Y) < 1e-6; return X && Y ? true : Boolean(X ? U.N : U.B) }
/** Axes of the top legs in plan as [from, to, kind, depth]; a leg beside an anchor leaves the line of its bar before the first anchor. */
function legLines(i, rods) {
  const U = legLayout(i, rods); if (!U) return []
  const g = cageLayout(i)
  return [U.N, U.B].filter(Boolean).flatMap(d => { const along = d.dir === 'N'; const end = along ? g.X : g.Y; const first = Math.min(0.98 * end, Math.max(...rods.map(r => Math.abs(r[along ? 0 : 1])))); const at = (u, v) => (along ? [u, v] : [v, u]); const w = weldOf(i, d) / 2
    return d.legs.flatMap(l => [...(Math.abs(l.v - l.from) > 1e-6 ? [[at(-end, l.from), at(-first, l.v)], [at(-first, l.v), at(first, l.v)], [at(first, l.v), at(end, l.from)]] : [[at(-end, l.v), at(end, l.v)]]).map(k => [...k, 'bar', d.z]), ...(w ? [[at(-w, l.v), at(w, l.v), 'weld', d.z]] : [])]) })
}
/** Elevation: z0 is the level of the pedestal top in the view. */
export function cageElevation(v, i, z0, rods) {
  const g = cageLayout(i); const { cage: c, conc } = i
  for (const z of g.ties.filter(k => k < conc.h)) v.line(-g.along, z0 + z, g.along, z0 + z, TIE, 1.6)
const U = legLayout(i, rods); const up = topOf(i, g)
  for (const x of g.xs) { const z = z0 + (U ? up(x, Math.abs(Math.abs(x) - g.X) < 1e-6 ? 0 : g.Y) : c.cover) + c.db / 2; v.line(x, z, x, z0 + conc.h, BAR, 2.4); if (c.end !== 'STRAIGHT' && !U && Math.abs(x) > 1e-6) v.line(x, z, x - Math.sign(x) * Math.min(12 * c.db, 0.8 * g.X), z, BAR, 2.4) }
  if (U?.N) { v.line(-g.X, z0 + U.N.z, g.X, z0 + U.N.z, BAR, 2.4); if (c.join !== 'LAP') v.line(-weldOf(i, U.N) / 2, z0 + U.N.z, weldOf(i, U.N) / 2, z0 + U.N.z, WELD, 4) }
  if (U?.B) for (const l of U.B.legs) v.circle(l.v, z0 + U.B.z, Math.max(c.db / 2, 2.4 / v.k), BAR)
}
export function cagePlan(q, i, rods) {
  const g = cageLayout(i); const ring = [[-g.along, -g.lateral], [g.along, -g.lateral], [g.along, g.lateral], [-g.along, g.lateral]]; ring.forEach((p, k) => q.line(...p, ...ring[(k + 1) % 4], TIE, 1.8))
  if (i.cage.cross) { for (const x of g.xs.slice(1, -1)) q.line(x, -g.lateral, x, g.lateral, TIE, 1); for (const y of g.ys.slice(1, -1)) q.line(-g.along, y, g.along, y, TIE, 1) }
  for (const [x, y] of g.bars) q.circle(x, y, Math.max(i.cage.db / 2, 2.6 / q.k), BAR)
  for (const [p, r, kind] of legLines(i, rods)) q.line(...p, ...r, kind === 'weld' ? WELD : BAR, kind === 'weld' ? 4 : 2)
}
/** Bars and ties in the 3D scene; top of the pedestal at z = 0, cut at `depth`. */
export function drawCage(s, i, depth, rods) {
  const { cage: c } = i; const g = cageLayout(i); const end = -depth; const hook = Math.min(12 * c.db, 0.8 * Math.min(g.X, g.Y)); const up = topOf(i, g); const U = legLayout(i, rods)
  for (const [x, y] of g.bars) { const z0 = -up(x, y) - c.db / 2; s.line([x, y, end], [x, y, z0], { color: BAR, w: 3.2 }); if (c.end !== 'STRAIGHT' && !turned(U, g, x, y)) { const side = Math.abs(Math.abs(y) - g.Y) < 1e-6; s.line([x, y, z0], side ? [x, y - Math.sign(y) * hook, z0] : [x - Math.sign(x) * hook, y, z0], { color: BAR, w: 3.2 }) } }
  for (const [p, r, kind, z] of legLines(i, rods)) s.line([...p, -z], [...r, -z], kind === 'weld' ? { color: WELD, w: 5 } : { color: BAR, w: 3.2 })
  const a = g.along; const b = g.lateral; const hold = holds(i, g)
  for (const z of g.ties.filter(k => k < depth)) {
    const ring = [[-a, -b], [a, -b], [a, b], [-a, b]]; ring.forEach((p, k) => s.line([...p, -z], [...ring[(k + 1) % 4], -z], { color: TIE, w: 2 }))
    if (c.cross) { if (hold(z, 'B')) for (const x of g.xs.slice(1, -1)) s.line([x, -b, -z], [x, b, -z], { color: TIE, w: 1.2 }); if (hold(z, 'N')) for (const y of g.ys.slice(1, -1)) s.line([-a, y, -z], [a, y, -z], { color: TIE, w: 1.2 }) }
  }
  return g
}
/** Spacing of the ties and height of the pedestal, beside the left corner. */
export function cageDims(s, i) {
  const { cage: c, conc } = i; const g = cageLayout(i); const at = z => [-conc.N / 2, -conc.B / 2, -z]; const out = [-0.22 * conc.N, 0, 0]; const a = v => F.show(v)
  if (c.top > 1) s.dim(at(g.ties[0]), at(g.ties[c.top - 1]), out, `${c.top - 1} × ${a(c.st0)}`)
  if (c.nt > 0) s.dim(at(g.ties[c.top - 1]), at(g.ties.at(-1)), out, `${c.nt} × ${a(c.st)}`)
}
