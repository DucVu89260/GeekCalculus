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
const { num, zero, pick, tick } = F

const BARS = [12, 14, 16, 18, 20, 22, 25, 28, 32]; const TIES = [8, 10, 12, 13, 14, 16]
const COUNTS = Array.from({ length: 37 }, (_, k) => 4 + 2 * k) // even: the layout is symmetric about both axes
const on = f => f.cage.on === true
const sizes = list => list.map(d => [d, `D${d}`, `D${d}`])
/** Inputs of the section "Pedestal reinforcement". Files saved before it existed open without reinforcement. */
export const cageFields = [
  tick('cage.on', 'Có cốt thép dọc và đai quanh neo', 'Longitudinal bars and ties around the anchors', true, { absent: false }),
  pick('cage.db', 'Đường kính thép dọc', 'Longitudinal bar diameter', 20, sizes(BARS), { show: on }),
  num('cage.fy', 'Thép dọc f_{y} (MPa)', 'Longitudinal bars f_{y} (MPa)', 420, { show: on, max: 690 }),
  pick('cage.n', 'Số thép dọc, tự bố trí đều theo chu vi', 'Number of bars, spread evenly around the perimeter', 12, COUNTS.map(n => [n, String(n), String(n)]), { show: on }),
  pick('cage.end', 'Đầu trên thép dọc', 'Top end of the bars', 'HOOK', [['HOOK', 'Móc chuẩn 90° hoặc 180°', 'Standard 90° or 180° hook'], ['STRAIGHT', 'Thẳng', 'Straight']], { show: on }),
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
/** Older files hold a tick "cracked" instead of the state, and bars per face instead of their number. */
export function upgradeForm(form) {
  const c = form.cage
  // Files saved while one grade served the bars and the ties keep it for both.
  if (c && Number.isFinite(c.fy) && form.tie?.fy === undefined) return upgradeForm({ ...form, tie: { ...form.tie, fy: c.fy }, ...(form.library?.['cage.rebar'] && { library: { ...form.library, 'tie.rebar': form.library['cage.rebar'] } }) })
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
/** Bar centres and tie depths. */
export function cageLayout({ cage: c, conc }) {
  const inset = c.cover + c.dt + c.db / 2; const X = conc.N / 2 - inset; const Y = conc.B / 2 - inset; const { nx, ny } = spread(c.n, X, Y, conc); const xs = even(X, nx); const ys = even(Y, ny)
  const bars = [...xs.flatMap(x => [[x, -Y], [x, Y]]), ...ys.slice(1, -1).flatMap(y => [[-X, y], [X, y]])]
  const first = c.cover + c.dt / 2; const ties = Array.from({ length: c.top }, (_, k) => first + k * c.st0)
  for (let k = 1; k <= c.nt; k++) ties.push(first + (c.top - 1) * c.st0 + k * c.st)
  return { X, Y, nx, ny, xs, ys, bars, ties, sx: 2 * X / (nx - 1), sy: 2 * Y / (ny - 1), n: bars.length, As: bars.length * Math.PI * c.db ** 2 / 4, lateral: Y + c.db / 2 + c.dt / 2, along: X + c.db / 2 + c.dt / 2 }
}
/** Input errors: bars that do not fit in the pedestal. */
export const cageErrors = i => { if (!on(i)) return []; const g = cageLayout(i); return [...(g.X <= 0 || g.Y <= 0 ? ['cage.cover'] : []), ...(g.X > 0 && g.Y > 0 && Math.min(g.sx, g.sy) <= i.cage.db ? ['cage.n'] : [])] }

const root = fc => Math.min(Math.sqrt(fc), 8.3) // 25.4.1.4
/** Development lengths in tension, 25.4.2.4 with K_tr = 0 and 25.4.3; uncoated bars in normalweight concrete. */
export function development({ db, fy, fc, cb, spacing, cover, tie = false }) {
  const [D, F] = tie ? ['d_{tie}', 'f_{yt}'] : ['d_{bar}', 'f_{y}']
  const grade = fy <= 420 ? 1 : fy <= 550 ? 1.15 : 1.3; const size = db <= 19.1 ? 0.8 : 1; const conf = Math.min(2.5, cb / db)
  const ld = Math.max(300, fy * size * grade / (1.1 * root(fc) * conf) * db)
  const pr = spacing >= 6 * db - 1e-9 ? 1 : 1.6; const po = cover >= 63.5 ? 1 : 1.25; const pc = fc < 41.4 ? fc / 103.4 + 0.6 : 1
  const ldh = Math.max(fy * pr * po * pc / (23 * root(fc)) * db ** 1.5, 8 * db, 150)
  return { ld, ldh, grade, size, conf, pr, po, pc,
    straight: step('l_{d}', "f_{y}ψ_{s}ψ_{g}/(1.1√f'_{c}·(c_{b} + K_{tr})/d_{bar})·d_{bar} ≥ 300", 'max(300 ; [fy] · [s] · [g] / (1.1 · min(√([fc]) ; 8.3) · [c]) · [d])', { fy, s: size, g: grade, fc, c: conf, d: db }, ld, 'mm', 'ACI 318-19 Eq. 25.4.2.4a'),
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
function hookTied({ cage: c }, ties, ldh) {
  if (c.cover >= 63.5 || c.cover + c.dt >= 63.5) return true
  const within = ties.filter(z => z <= c.cover + ldh); return within.length > 0 && within[0] - c.cover <= 2 * c.db && [...within.slice(1), c.cover + ldh].every((z, k) => z - within[k] <= 3 * c.db + 1e-9)
}
/**
 * Bars that count as anchor reinforcement in tension: within 0.5h_ef of an anchor (R17.5.2.1(a)) and fully developed on both sides of
 * the breakout surface, which rises 1 in 1.5 from the head, as in DG1 Example 4.7-15. rods: anchor centres.
 */
export function anchorBars(i, rods) {
  const { cage: c, conc } = i; const g = cageLayout(i); const hef = i.rod.hef; const fy = Math.min(c.fy, 550); const clear = c.cover + c.dt; const spacing = Math.min(g.sx, g.sy)
  const d = development({ db: c.db, fy: c.fy, fc: conc.fc, cb: Math.min(clear + c.db / 2, spacing / 2), spacing, cover: clear }); const hooked = c.end === 'HOOK'; const need = hooked ? d.ldh : d.ld
  // Each anchor has its own breakout surface, so reach and development are judged for every pair of bar and anchor.
  const pairs = g.bars.map(([x, y]) => rods.map(([a, b]) => { const r = Math.hypot(x - a, y - b); const depth = hef - r / 1.5; const top = depth - c.cover; const bottom = conc.h - depth + c.down; return { x, y, a, b, r, depth, top, bottom, ok: r <= 0.5 * hef + 1e-9 && top >= need - 1e-9 && bottom >= d.ld - 1e-9 } }))
  const rows = pairs.map(k => k.reduce((a, b) => (b.r < a.r ? b : a)))
  // Corner hooks lie along a face; the other hooks turn into the pedestal and have concrete on both sides.
  const tied = !hooked || hookTied(i, g.ties, d.ldh); const corner = k => Math.abs(Math.abs(k.x) - g.X) < 1e-6 && Math.abs(Math.abs(k.y) - g.Y) < 1e-6
  const usable = pairs.filter(k => tied || !corner(k[0])).filter(k => k.some(q => q.ok)); const far = usable.flat().filter(q => q.ok).reduce((a, b) => (!a || b.r > a.r ? b : a), null)
  const Ab = Math.PI * c.db ** 2 / 4; const share = shareBars(usable.map(k => k.reduce((m, q, n) => (q.ok ? m | (1 << n) : m), 0)), rods.length); const As = share.n * Ab
  // Every anchor has a bar near it that crosses the breakout surface: enough for supplementary reinforcement, which needs no full development beyond it.
  const supplementary = rods.every(([a, b]) => rows.some(k => k.top > 0 && Math.hypot(k.x - a, k.y - b) <= 0.5 * hef))
  const served = usable.length > 0 && share.n > 0; const byCorner = !served && !tied && pairs.some(k => corner(k[0]) && k.some(q => q.ok))
  const steps = far ? [given('r', far.r, 'mm', 'ACI 318-19 R17.5.2.1(a)', ['khoảng cách lớn nhất từ neo đến thép dọc được tính', 'largest distance from an anchor to a bar counted for it']), step('0.5h_{ef}', '', '0.5 · [h]', { h: hef }, 0.5 * hef, 'mm', 'ACI 318-19 R17.5.2.1(a)'),
    step('l_{top}', 'h_{ef} − r/1.5 − c_{c}', '[h] − [r] / 1.5 − [c]', { h: hef, r: far.r, c: c.cover }, far.top, 'mm', 'DG1 Example 4.7-15'), hooked ? d.hook : d.straight,
    step('l_{bot}', 'h_{a} − h_{ef} + r/1.5 + l_{f}', '[a] − [h] + [r] / 1.5 + [f]', { a: conc.h, h: hef, r: far.r, f: c.down }, far.bottom, 'mm', 'DG1 Example 4.7-15'), ...(hooked ? [d.straight] : []),
    given('n', usable.length, '', 'ACI 318-19 R17.5.2.1(a)', ['số thép dọc trong 0,5h_{ef} và neo đủ chiều dài', 'bars within 0.5h_{ef} and fully developed']),
    step('n_{s}', 'n_{a}·n_{i}/a_{i}', '[a] · [b] / [c]', { a: rods.length, b: share.bars, c: share.anchors }, share.n, '', 'ACI 318-19 R17.5.2.1(a)'), step('A_{s}', 'n_{s}·πd_{bar}^{2}/4', '[n] · π · [d]^{2} / 4', { n: share.n, d: c.db }, As, 'mm²', 'ACI 318-19 17.5.2.1')] : []
  return { n: share.n, As, tied, byCorner, fy, supplementary, served, rows, pairs, usable, corner, share, hooked, clear, spacing, d, need, steps, state: limit(['Thép dọc quanh neo chịu kéo thay chóp bê tông', 'Bars around the anchors in place of concrete breakout'], As * fy, 0.75, 'kN', 'ACI 318-19 17.5.2.1, 17.5.3', [...steps, step('N_{n}', 'A_{s}·min(f_{y}; 550)', '[A] · min([f] ; 550)', { A: As, f: c.fy }, As * fy, 'kN', 'ACI 318-19 17.5.2.1, Table 20.2.2.4(a)')]) }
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
export function tieAnchors(i, grid, ca1, side, loaded = grid.m) {
  const { cage: c, conc } = i; const g = cageLayout(i); const at = side ? grid.xs.slice(-loaded) : grid.ys; const lines = side ? g.xs : g.ys; const outer = side ? g.along : g.lateral
  const width = side ? conc.N : conc.B; const length = side ? conc.B : conc.N; const ca2 = width / 2 - Math.max(...at.map(Math.abs)); const near = Math.min(0.5 * ca1, 0.3 * ca2)
  const legs = [[-outer, true], [outer, true], ...(c.cross ? lines.slice(1, -1).map(v => [v, false]) : [])]; const gaps = g.ties.slice(1).map((z, k) => z - g.ties[k]); const across = legs.map(l => l[0]).sort((a, b) => a - b); const fyt = i.tie.fy
  const spacing = Math.min(...gaps, ...across.slice(1).map((v, k) => v - across[k])) // of hooked bars, Table 25.4.3.2 [1]: between layers and within one
  const pairs = g.ties.filter(z => z <= TOP).flatMap(z => {
    const above = z - c.dt / 2; const d = development({ db: c.dt, fy: fyt, fc: conc.fc, cb: c.dt, spacing, cover: above >= 6 * c.dt ? 63.5 : 0, tie: true }) // ψ_o = 1 with 6d_b normal to the plane of the hook
    return legs.map(([v, edge]) => at.map(a => { const off = Math.abs(v - a); const front = ca1 - Math.hypot(off, z) / 1.5 - c.cover; const back = length - 2 * c.cover - front
      // A bend with less than 63.5 mm of cover both beside and above would need the ties of 25.4.3.4 around it.
      return { v, a, edge, above, z, off, front, back, d, ok: off <= near + 1e-9 && front >= d.ldh - 1e-9 && back >= d.ldh - 1e-9 && (!edge || c.cover >= 63.5 || above >= 63.5) } }))
  })
  const good = pairs.filter(k => k.some(q => q.ok)); const share = good.length ? shareBars(good.map(k => k.reduce((m, q, n) => (q.ok ? m | (1 << n) : m), 0)), at.length) : null
  const reach = { pairs, at, near, ca1, ca2, side, length, spacing, fyt, deep: g.ties.filter(z => z > TOP).length, top: TOP }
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
/** A crosstie drawn in line with an anchor: it has to be moved aside on site. */
export const crosstieHits = (i, rods) => { const g = cageLayout(i); const room = (i.rod.d + i.cage.dt) / 2; const hit = (lines, k) => lines.slice(1, -1).some(v => rods.some(r => Math.abs(r[k] - v) < room)); return i.cage.cross && (hit(g.ys, 1) || hit(g.xs, 0)) }
/** Ties within 125 mm (5 in) of the top: at least three No. 3 or two No. 4, 10.7.6.1.5. */
export const topTies = i => { const n = cageLayout(i).ties.filter(z => z <= 127).length; return { n, need: i.cage.dt >= 12.7 ? 2 : 3, ok: i.cage.dt >= 9.5 && n >= (i.cage.dt >= 12.7 ? 2 : 3) } }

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
 * The bars that replace concrete breakout also bend with the pedestal: at the depth of the heads the two uses are added.
 * T: rod tension, Vu: shear, both at strength level. The help of compression is left out.
 */
export function barsTogether(ctx, i, T, Vu, bars) {
  const H = i.rod.hef + i.conc.grout; const Mu = Vu * H; const q = sectionMoment(i, 0); if (!q || !(Mu > 0)) return
  const R = bars.state.phi * bars.state.Rn; const M = q.phi * q.Mn; const u = T / R + Mu / M
  ctx.interaction('rebarBend', 'pedestal', ['Thép dọc vừa thay chóp bê tông vừa chịu uốn, tại đầu neo', 'Bars replacing breakout and in bending, at the anchor heads'], u, [...q.steps, given('T_{u}', T, 'kN'), given('φN_{n}', R, 'kN', 'ACI 318-19 17.5.2.1'), step('M_{u}', 'V_{u}(h_{ef} + t_{g})', '[V] · [h]', { V: Vu, h: H }, Mu, 'kN·m'), step('φM_{n}', '', '[p] · [M]', { p: q.phi, M: q.Mn }, M, 'kN·m', 'ACI 318-19 22.3, 21.2.2'), step(['Tỉ số', 'Ratio'], 'T_{u}/φN_{n} + M_{u}/φM_{n}', '[T] / [R] + [M] / [Q]', { T, R, M: Mu, Q: M }, u)], 'ACI 318-19 R17.5.2.1, DG1 4.4.1')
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
  const hooked = c.end === 'HOOK' && tied // without the ties of 25.4.3.4 the corner hooks give nothing
  ctx.rule('cageAbove', hooked ? ['Đoạn thép dọc trên chân bệ ≥ l_{dh}', 'Bars developed above the base of the pedestal ≥ l_{dh}'] : ['Đoạn thép dọc trên chân bệ ≥ l_{d}', 'Bars developed above the base of the pedestal ≥ l_{d}'], conc.h - c.cover, hooked ? d.ldh : d.ld, 'min', 'ACI 318-19 25.4.1.1, 22.9.5.1')
  ctx.rule('cageFoot', ['Thép dọc neo trong móng ≥ l_{dh}', 'Bars developed in the footing ≥ l_{dh}'], c.down, d.ldh, 'min', 'ACI 318-19 25.4.3.1')
}
/** Detailing of the cage, ACI 318-19 Chapters 10, 16, 20 and 25. */
export function cageRules(ctx, i, rods, headWidth) {
  const { cage: c, conc } = i; const g = cageLayout(i); const Ag = conc.N * conc.B; const least = Math.min(conc.N, conc.B); const tall = conc.h > 3 * least; const t = topTies(i)
  ctx.rule('cageArea', [`Thép dọc ≥ ${tall ? '1' : '0,5'} % tiết diện bệ`, `Bars ≥ ${tall ? '1' : '0.5'} % of the pedestal section`], g.As, (tall ? 0.01 : 0.005) * Ag, 'min', `ACI 318-19 ${tall ? '10.6.1.1' : '16.3.4.1'}`, 'mm²')
  ctx.rule('cageMost', ['Thép dọc ≤ 8 % tiết diện bệ', 'Bars ≤ 8 % of the pedestal section'], g.As, 0.08 * Ag, 'max', 'ACI 318-19 10.6.1.1', 'mm²')
  ctx.rule('cageClear', ['Khoảng hở giữa các thép dọc ', 'Clear spacing of the longitudinal bars'], Math.min(g.sx, g.sy) - c.db, Math.max(38, 1.5 * c.db, 4 / 3 * c.agg), 'min', 'ACI 318-19 25.2.3')
  for (const [id, side, n, name] of [['barsN', conc.N, g.nx, 'N'], ['barsB', conc.B, g.ny, 'B']]) if (side > WIDE) ctx.rule(id, [`Cạnh bệ theo ${name} dài hơn 500 mm: số thép dọc ≥ 3 `, `Pedestal side along ${name} longer than 500 mm: at least 3 bars`], n, MANY, 'min', ['Cấu tạo Việt Nam', 'Vietnamese detailing'], '')
  ctx.rule('cageCover', ['Lớp bảo vệ ≥ 38 mm', 'Cover ≥ 38 mm'], c.cover, 38, 'min', 'ACI 318-19 Table 20.5.1.3.1')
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
export const cageText = (i, vi) => { const c = i.cage; const g = cageLayout(i); const a = v => F.show(v); return [`${g.n} D${c.db} ${vi ? `dọc, mỗi cạnh ${g.nx} × ${g.ny}` : `longitudinal, ${g.nx} × ${g.ny} per face`}`, `${vi ? 'đai' : 'ties'} D${c.dt}: ${c.top}${c.top > 1 ? ` @ ${a(c.st0)}` : ''}${c.nt ? ` + ${c.nt} @ ${a(c.st)}` : ''}`] }
/** Elevation: z0 is the level of the pedestal top in the view. */
export function cageElevation(v, i, z0) {
  const g = cageLayout(i); const { cage: c, conc } = i
  for (const z of g.ties.filter(k => k < conc.h)) v.line(-g.along, z0 + z, g.along, z0 + z, TIE, 1.6)
  for (const x of g.xs) { v.line(x, z0 + c.cover + c.db / 2, x, z0 + conc.h, BAR, 2.4); if (c.end === 'HOOK' && Math.abs(x) > 1e-6) v.line(x, z0 + c.cover + c.db / 2, x - Math.sign(x) * Math.min(12 * c.db, 0.8 * g.X), z0 + c.cover + c.db / 2, BAR, 2.4) }
}
export function cagePlan(q, i) {
  const g = cageLayout(i); const ring = [[-g.along, -g.lateral], [g.along, -g.lateral], [g.along, g.lateral], [-g.along, g.lateral]]; ring.forEach((p, k) => q.line(...p, ...ring[(k + 1) % 4], TIE, 1.8))
  if (i.cage.cross) { for (const x of g.xs.slice(1, -1)) q.line(x, -g.lateral, x, g.lateral, TIE, 1); for (const y of g.ys.slice(1, -1)) q.line(-g.along, y, g.along, y, TIE, 1) }
  for (const [x, y] of g.bars) q.circle(x, y, Math.max(i.cage.db / 2, 2.6 / q.k), BAR)
}
/** Bars and ties in the 3D scene; top of the pedestal at z = 0, cut at `depth`. */
export function drawCage(s, i, depth) {
  const { cage: c } = i; const g = cageLayout(i); const end = -depth; const hook = Math.min(12 * c.db, 0.8 * Math.min(g.X, g.Y)); const z0 = -c.cover - c.db / 2
  for (const [x, y] of g.bars) { s.line([x, y, end], [x, y, z0], { color: BAR, w: 3.2 }); if (c.end === 'HOOK') { const side = Math.abs(Math.abs(y) - g.Y) < 1e-6; s.line([x, y, z0], side ? [x, y - Math.sign(y) * hook, z0] : [x - Math.sign(x) * hook, y, z0], { color: BAR, w: 3.2 }) } }
  const a = g.along; const b = g.lateral
  for (const z of g.ties.filter(k => k < depth)) {
    const ring = [[-a, -b], [a, -b], [a, b], [-a, b]]; ring.forEach((p, k) => s.line([...p, -z], [...ring[(k + 1) % 4], -z], { color: TIE, w: 2 }))
    if (c.cross) { for (const x of g.xs.slice(1, -1)) s.line([x, -b, -z], [x, b, -z], { color: TIE, w: 1.2 }); for (const y of g.ys.slice(1, -1)) s.line([-a, y, -z], [a, y, -z], { color: TIE, w: 1.2 }) }
  }
  return g
}
/** Spacing of the ties and height of the pedestal, beside the left corner. */
export function cageDims(s, i) {
  const { cage: c, conc } = i; const g = cageLayout(i); const at = z => [-conc.N / 2, -conc.B / 2, -z]; const out = [-0.22 * conc.N, 0, 0]; const a = v => F.show(v)
  if (c.top > 1) s.dim(at(g.ties[0]), at(g.ties[c.top - 1]), out, `${c.top - 1} × ${a(c.st0)}`)
  if (c.nt > 0) s.dim(at(g.ties[c.top - 1]), at(g.ties.at(-1)), out, `${c.nt} × ${a(c.st)}`)
}
