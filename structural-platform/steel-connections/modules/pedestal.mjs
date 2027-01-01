/**
 * Reinforcement of the pedestal around the anchors of a column base: bars and ties as built, what ACI 318-19 lets them do for
 * the anchors, and whether the pedestal is cracked. Units N, mm, MPa. x is along N of the plate, y across, depths are measured
 * from the top of the pedestal.
 *
 * ACI 318-19 never makes concrete "uncracked" because bars are present (17.6.2.5, 17.6.3.3, 17.7.2.5 ask for an analysis at service
 * load). The bars act in three other ways: as anchor reinforcement in place of breakout (17.5.2.1), as supplementary reinforcement
 * (φ = 0.75, Table 17.5.3(b)), and through ψ_c,V (Table 17.7.2.5.1).
 */
import { E, given, limit, step } from '../engine/core.mjs'
import * as F from './base.mjs'
const { num, zero, pick, tick } = F

const BARS = [12, 14, 16, 18, 20, 22, 25, 28, 32]; const TIES = [8, 10, 12, 13, 14, 16]
const on = f => f.cage.on === true
const sizes = list => list.map(d => [d, `D${d}`, `D${d}`])
/** Inputs of the section "Pedestal reinforcement". Files saved before it existed open without reinforcement. */
export const cageFields = [
  tick('cage.on', 'Có cốt thép dọc và đai quanh neo', 'Longitudinal bars and ties around the anchors', true, { absent: false }),
  pick('cage.db', 'Đường kính thép dọc', 'Longitudinal bar diameter', 20, sizes(BARS), { show: on }),
  num('cage.nx', 'Số thanh mỗi cạnh theo phương N (kể cả góc)', 'Bars per face along N (with the corners)', 4, { integer: true, min: 2, max: 20, show: on }),
  num('cage.ny', 'Số thanh mỗi cạnh theo phương B (kể cả góc)', 'Bars per face along B (with the corners)', 4, { integer: true, min: 2, max: 20, show: on }),
  pick('cage.end', 'Đầu trên thép dọc', 'Top end of the bars', 'HOOK', [['HOOK', 'Móc chuẩn 90° hoặc 180°', 'Standard 90° or 180° hook'], ['STRAIGHT', 'Thẳng', 'Straight']], { show: on }),
  zero('cage.down', 'Đoạn thép dọc neo trong móng dưới bệ (có móc chuẩn)', 'Bar length in the footing below the pedestal (with a standard hook)', 400, { show: on }),
  num('cage.fy', 'Cốt thép f_{y} (MPa)', 'Reinforcement f_{y} (MPa)', 420, { show: on, max: 690 }),
  pick('cage.dt', 'Đường kính đai', 'Tie diameter', 10, sizes(TIES), { show: on }),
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
/** Older files hold a tick "cracked" instead of the state. */
export const upgradeState = form => (form.conc && form.conc.state === undefined && typeof form.conc.cracked === 'boolean' ? { ...form, conc: { ...form.conc, state: form.conc.cracked ? 'CRACKED' : 'UNCRACKED' } } : form)

const even = (half, n) => Array.from({ length: n }, (_, k) => -half + 2 * half * k / (n - 1))
/** Bar centres and tie depths. */
export function cageLayout({ cage: c, conc }) {
  const inset = c.cover + c.dt + c.db / 2; const X = conc.N / 2 - inset; const Y = conc.B / 2 - inset; const xs = even(X, c.nx); const ys = even(Y, c.ny)
  const bars = [...xs.flatMap(x => [[x, -Y], [x, Y]]), ...ys.slice(1, -1).flatMap(y => [[-X, y], [X, y]])]
  const first = c.cover + c.dt / 2; const ties = Array.from({ length: c.top }, (_, k) => first + k * c.st0)
  for (let k = 1; k <= c.nt; k++) ties.push(first + (c.top - 1) * c.st0 + k * c.st)
  return { X, Y, xs, ys, bars, ties, sx: 2 * X / (c.nx - 1), sy: 2 * Y / (c.ny - 1), n: bars.length, As: bars.length * Math.PI * c.db ** 2 / 4, lateral: Y + c.db / 2 + c.dt / 2, along: X + c.db / 2 + c.dt / 2 }
}
/** Input errors: bars that do not fit in the pedestal. */
export const cageErrors = i => { if (!on(i)) return []; const g = cageLayout(i); return [...(g.X <= 0 || g.Y <= 0 ? ['cage.cover'] : []), ...(g.X > 0 && g.sx <= i.cage.db ? ['cage.nx'] : []), ...(g.Y > 0 && g.sy <= i.cage.db ? ['cage.ny'] : [])] }

const root = fc => Math.min(Math.sqrt(fc), 8.3) // 25.4.1.4
/** Development lengths in tension, 25.4.2.4 with K_tr = 0 and 25.4.3; uncoated bars in normalweight concrete. */
export function development({ db, fy, fc, cb, spacing, cover }) {
  const grade = fy <= 420 ? 1 : fy <= 550 ? 1.15 : 1.3; const size = db <= 19.1 ? 0.8 : 1; const conf = Math.min(2.5, cb / db)
  const ld = Math.max(300, fy * size * grade / (1.1 * root(fc) * conf) * db)
  const pr = spacing >= 6 * db - 1e-9 ? 1 : 1.6; const po = cover >= 63.5 ? 1 : 1.25; const pc = fc < 41.4 ? fc / 103.4 + 0.6 : 1
  const ldh = Math.max(fy * pr * po * pc / (23 * root(fc)) * db ** 1.5, 8 * db, 150)
  return { ld, ldh, grade, size, conf, pr, po, pc,
    straight: step('l_{d}', "f_{y}ψ_{s}ψ_{g}/(1.1√f'_{c}·(c_{b} + K_{tr})/d_{bar})·d_{bar} ≥ 300", 'max(300 ; [fy] · [s] · [g] / (1.1 · min(√([fc]) ; 8.3) · [c]) · [d])', { fy, s: size, g: grade, fc, c: conf, d: db }, ld, 'mm', 'ACI 318-19 Eq. 25.4.2.4a'),
    hook: step('l_{dh}', "f_{y}ψ_{r}ψ_{o}ψ_{c}/(23√f'_{c})·d_{bar}^{1.5} ≥ 8d_{bar}, 150", 'max([fy] · [r] · [o] · [c] / (23 · min(√([fc]) ; 8.3)) · [d]^{1.5} ; 8 · [d] ; 150)', { fy, r: pr, o: po, c: pc, fc, d: db }, ldh, 'mm', 'ACI 318-19 25.4.3.1') }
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
  const pairs = g.bars.map(([x, y]) => rods.map(([a, b]) => { const r = Math.hypot(x - a, y - b); const depth = hef - r / 1.5; const top = depth - c.cover; const bottom = conc.h - depth + c.down; return { x, y, r, depth, top, bottom, ok: r <= 0.5 * hef + 1e-9 && top >= need - 1e-9 && bottom >= d.ld - 1e-9 } }))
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
  return { n: share.n, As, tied, byCorner, fy, supplementary, served, rows, d, need, steps, state: limit(['Thép dọc quanh neo chịu kéo thay chóp bê tông', 'Bars around the anchors in place of concrete breakout'], As * fy, 0.75, 'kN', 'ACI 318-19 17.5.2.1, 17.5.3', [...steps, step('N_{n}', 'A_{s}·min(f_{y}; 550)', '[A] · min([f] ; 550)', { A: As, f: c.fy }, As * fy, 'kN', 'ACI 318-19 17.5.2.1, Table 20.2.2.4(a)')]) }
}
/** A tie leg along V and one across it cross the breakout bodies in shear of the anchors, as in Fig. R17.5.2.1(b). */
export function tiesCross(i, rods) {
  const g = cageLayout(i); const inner = i.cage.cross; const fx = Math.max(...rods.map(r => r[0])); const fy = Math.max(...rods.map(r => r[1]))
  const lost = i.cage.cover + i.cage.dt / 2 // the leg ends at the front leg, not at the face of the concrete
  const reaches = (outer, lines, half, edge) => [outer, ...(inner ? lines.slice(1, -1).map(Math.abs) : [])].some(v => v < half + 1.5 * (edge - lost))
  return reaches(g.lateral, g.ys, fy, i.conc.N / 2 - fx) && reaches(g.along, g.xs, fx, i.conc.B / 2 - fy)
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
 * Strength of the pedestal section: the bars carry the uplift on to the footing with the moment V(h_a + t_g), and the ties the shear.
 * k raises ASD forces to strength level. The concrete is given no share of the tension or of the shear, which is on the safe side.
 */
export function cageStrength(ctx, i, load, k, { d }) {
  const { cage: c, conc } = i; const g = cageLayout(i); const fy = Math.min(c.fy, 550); const Ab = Math.PI * c.db ** 2 / 4; const Nu = k * Math.max(0, load.N); const Vu = k * Math.abs(load.V); const H = conc.h + conc.grout; const Mu = Vu * H
  const Nn = 0.9 * g.As * fy; const Mn = 0.9 * c.ny * Ab * fy * 2 * g.X
  // Straight line between pure tension and pure bending: below the real curve of a symmetric section. The bending term uses the bars of one face only.
  if (Nu > 0 || Mu > 0) { const u = Nu / Nn + Mu / Mn; const lead = [...raised('N', Math.max(0, load.N), k), ...raised('V', Math.abs(load.V), k)]; ctx.interaction('cageTension', 'pedestal', ['Thép dọc bệ móng chịu kéo và uốn tại chân bệ', 'Pedestal bars in tension and bending at its base'], u, [...lead, step('φP_{nt}', '0.90A_{st}f_{y}', '0.90 · [A] · [f]', { A: g.As, f: fy }, Nn, 'kN', 'ACI 318-19 22.4.3.1, 21.2.2'), step('M_{u}', 'V_{u}(h_{a} + t_{g})', '[V] · [h]', { V: Vu, h: H }, Mu, 'kN·m'), step('φM_{n}', '0.90n_{y}A_{bar}f_{y}·2x_{s}', '0.90 · [n] · [A] · [f] · 2 · [x]', { n: c.ny, A: Ab, f: fy, x: g.X }, Mn, 'kN·m', 'ACI 318-19 22.3, 21.2.2'), step(['Tỉ số', 'Ratio'], 'N_{u}/φP_{nt} + M_{u}/φM_{n}', '[N] / [P] + [M] / [R]', { N: Nu, P: Nn, M: Mu, R: Mn }, u)], 'ACI 318-19 22.4') }
  const s = tieStep(c)
  if (Vu > 0 && s > 0) {
    const legs = 2 + (c.cross ? c.ny - 2 : 0); const Av = legs * Math.PI * c.dt ** 2 / 4; const dd = conc.N / 2 + g.X; const f = Math.min(c.fy, 420); const most = 0.66 * root(conc.fc) * conc.B * dd; const Vs = Math.min(Av * f * dd / s, most); const cap = 0.75 * Vs
    ctx.checks.push({ id: 'cageShear', group: 'pedestal', label: ['Đai bệ móng chịu cắt', 'Pedestal ties in shear'], demand: Vu, capacity: cap, unit: 'kN', ratio: Vu / cap, status: Vu <= cap ? 'PASS' : 'FAIL', clause: 'ACI 318-19 22.5.8.5.3', steps: [...raised('V', Math.abs(load.V), k), step('A_{v}', 'n·πd_{t}^{2}/4', '[n] · π · [d]^{2} / 4', { n: legs, d: c.dt }, Av, 'mm²'), given('d', dd, 'mm'), step('V_{s}', "A_{v}f_{yt}d/s ≤ 0.66√f'_{c}·Bd", 'min([A] · [f] · [d] / [s] ; 0.66 · min(√([fc]) ; 8.3) · [B] · [d])', { A: Av, f, d: dd, s, fc: conc.fc, B: conc.B }, Vs, 'kN', 'ACI 318-19 Eq. 22.5.8.5.3, 22.5.1.2'), step('φV_{n}', '', '0.75 · [V]', { V: Vs }, cap, 'kN', 'ACI 318-19 21.2.1')] })
    const high = Vu / 0.75 > 0.33 * root(conc.fc) * conc.B * dd
    ctx.rule('tieShear', high ? ['Bước đai ≤ d/4, 300 mm khi đai chịu cắt lớn', 'Tie spacing ≤ d/4, 300 mm where the ties carry a high shear'] : ['Bước đai ≤ d/2, 600 mm khi đai chịu cắt', 'Tie spacing ≤ d/2, 600 mm where the ties carry shear'], s, high ? Math.min(dd / 4, 300) : Math.min(dd / 2, 600), 'max', 'ACI 318-19 10.7.6.5.2')
  }
  ctx.rule('cageFoot', ['Thép dọc neo trong móng ≥ l_{dh}', 'Bars developed in the footing ≥ l_{dh}'], c.down, d.ldh, 'min', 'ACI 318-19 25.4.3.1')
}
/** Detailing of the cage, ACI 318-19 Chapters 10, 16, 20 and 25. */
export function cageRules(ctx, i, rods, headWidth) {
  const { cage: c, conc } = i; const g = cageLayout(i); const Ag = conc.N * conc.B; const least = Math.min(conc.N, conc.B); const tall = conc.h > 3 * least; const t = topTies(i)
  ctx.rule('cageArea', [`Thép dọc ≥ ${tall ? '1' : '0,5'} % tiết diện bệ`, `Bars ≥ ${tall ? '1' : '0.5'} % of the pedestal section`], g.As, (tall ? 0.01 : 0.005) * Ag, 'min', `ACI 318-19 ${tall ? '10.6.1.1' : '16.3.4.1'}`, 'mm²')
  ctx.rule('cageMost', ['Thép dọc ≤ 8 % tiết diện bệ', 'Bars ≤ 8 % of the pedestal section'], g.As, 0.08 * Ag, 'max', 'ACI 318-19 10.6.1.1', 'mm²')
  ctx.rule('cageClear', ['Khoảng hở giữa các thép dọc ', 'Clear spacing of the longitudinal bars'], Math.min(g.sx, g.sy) - c.db, Math.max(38, 1.5 * c.db, 4 / 3 * c.agg), 'min', 'ACI 318-19 25.2.3')
  ctx.rule('cageCover', ['Lớp bảo vệ ≥ 38 mm', 'Cover ≥ 38 mm'], c.cover, 38, 'min', 'ACI 318-19 Table 20.5.1.3.1')
  ctx.rule('tieSize', ['Đường kính đai (No. 3)', 'Tie diameter (No. 3)'], c.dt, 9.5, 'min', 'ACI 318-19 25.7.2.2')
  if (tieStep(c) > 0) ctx.rule('tieSpacing', ['Bước đai ≤ 16d_{bar}, 48d_{t}, cạnh nhỏ của bệ', 'Tie spacing ≤ 16d_{bar}, 48d_{t}, least pedestal side'], tieStep(c), Math.min(16 * c.db, 48 * c.dt, least), 'max', 'ACI 318-19 25.7.2.1')
  const close = Math.min(c.nt > 0 ? c.st : Infinity, c.top > 1 ? c.st0 : Infinity); if (Number.isFinite(close)) ctx.rule('tieClear', ['Khoảng hở giữa các đai ≥ 4/3 cỡ cốt liệu', 'Clear spacing of the ties ≥ 4/3 of the aggregate size'], close - c.dt, 4 / 3 * c.agg, 'min', 'ACI 318-19 25.7.2.1(a)')
  if (c.fy >= 550 && tieStep(c) > 0) ctx.rule('tieKtr', ['K_{tr} ≥ 0,5d_{bar} với cốt thép f_{y} ≥ 550 MPa', 'K_{tr} ≥ 0.5d_{bar} for bars of f_{y} ≥ 550 MPa'], 40 * Math.PI * c.dt ** 2 / 4 * (c.cross ? 1 : 2 / Math.max(c.nx, c.ny)) / tieStep(c), 0.5 * c.db, 'min', 'ACI 318-19 10.7.1.3')
  ctx.rule('topTies', ['Số đai trong 125 mm từ đỉnh bệ', 'Ties within 125 mm of the pedestal top'], t.n, t.need, 'min', 'ACI 318-19 10.7.6.1.5', '')
  ctx.rule('tieDepth', ['Đai cuối nằm dưới đầu neo', 'Last tie below the anchor heads'], g.ties.at(-1), i.rod.hef, 'min', '')
  ctx.rule('tieFit', ['Đai cuối nằm trong bệ', 'Last tie within the pedestal'], g.ties.at(-1), conc.h, 'max', '')
  ctx.rule('tieFoot', ['Đai cuối cách mặt móng ≤ nửa bước đai', 'Last tie within half a tie spacing of the footing'], conc.h - g.ties.at(-1), (c.nt > 0 ? c.st : tieStep(c)) / 2, 'max', 'ACI 318-19 10.7.6.2.1')
  const loose = c.cross ? 0 : Math.max(c.nx, c.ny) - 2
  ctx.rule('tieCorner', ['Số thép dọc liền nhau không được đai giữ', 'Adjacent bars without support by a tie corner'], loose, 1, 'max', 'ACI 318-19 25.7.2.3(a)', '')
  if (loose === 1) ctx.rule('tieReach', ['Khoảng hở từ thanh không được giữ đến thanh được giữ', 'Clear distance from an unsupported bar to a supported one'], Math.max(...[[c.nx, g.sx], [c.ny, g.sy]].filter(k => k[0] === 3).map(k => k[1])) - c.db, 150, 'max', 'ACI 318-19 25.7.2.3(b)')
  const gap = Math.min(...g.bars.flatMap(([x, y]) => rods.map(([a, b]) => Math.hypot(x - a, y - b)))) - c.db / 2 - headWidth / 2
  ctx.rule('cageRods', ['Khoảng hở giữa đầu neo và thép dọc ≥ 25 mm', 'Clear distance between anchor head and bars ≥ 25 mm'], gap, 25, 'min', '')
}

// ---- drawing ----
export const BAR = '#3f6b4f'; export const TIE = '#8a5a9e'
export const cageText = (i, vi) => { const c = i.cage; const g = cageLayout(i); const a = v => F.show(v); return [`${g.n} D${c.db} ${vi ? 'dọc' : 'longitudinal'}`, `${vi ? 'đai' : 'ties'} D${c.dt}: ${c.top}${c.top > 1 ? ` @ ${a(c.st0)}` : ''}${c.nt ? ` + ${c.nt} @ ${a(c.st)}` : ''}`] }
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
