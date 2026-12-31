/**
 * Haunched knee (eaves) joint of a portal frame: rafter with a haunch, bolted through a vertical end plate to the column flange.
 * AISC 360-10 J2, J3, J4, J10 and Table B4.1a; AISC Design Guide 39 (2023) Sections 3.3 to 3.7 for the bolt force model,
 * the sloped end plate, the welds and the knee panel zone. The yield-line tables of DG39 cover its own flush and extended
 * configurations only; a haunched knee with several rows is outside them, so plate and column flange are checked row by row
 * as tee stubs with prying (AISC Manual Part 9, through the engine).
 * z is measured down the end plate from the outside face of the rafter top flange.
 */
import { E, given, limit, step } from '../engine/core.mjs'
import * as B from '../engine/bolts.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { named, pretensionNote } from './shear.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import { bolt as bolt3d, column as column3d, prism, section, weld as weld3d } from './models3d.mjs'
const { num, zero, pick, tick, show, fit } = F

const DG = 'AISC Design Guide 39'
const M9 = 'AISC Manual Part 9'
const RAD = Math.PI / 180
/** DG39 3.7.2(9): the web tension region reaches 6 in. beyond a tension row. */
const WEB_REACH = 150
const EP = ['Bản đầu xà', 'End plate']; const CO = ['Cột', 'Column']; const RA = ['Xà', 'Rafter']; const HA = ['Nách xà', 'Haunch']
const finite = v => (Number.isFinite(v) ? v : 0)
/** DG39 3.7.2(5), Eq. 4-3: end-plate width that a flange of width bf can mobilise. */
const effectiveWidth = (p, bf) => Math.min(p.b, bf + Math.max(p.t, 25))

/** Geometry along the end plate. Fields hidden by the configuration are not read. */
export function layout(i) {
  const { rafter: r, haunch: h, plate: p } = i
  const th = finite(r.slope) * RAD
  const dr = r.d / Math.cos(th); const tft = r.tf / Math.cos(th)
  const D = dr + h.dh
  const beta = Math.atan2(h.L * Math.sin(th) + h.dh, h.L * Math.cos(th)); const alpha = beta - th
  const thv = h.tf / Math.cos(beta)
  const out = p.out === '1'; const n = finite(p.n); const nl = finite(p.nl)
  const pu = n > 1 ? finite(p.p) : 0; const pl = nl > 1 ? finite(p.pl) : 0
  const rows = []
  if (out) rows.push({ z: -finite(p.pfo), kind: 'out' })
  for (let k = 0; k < n; k++) rows.push({ z: tft + p.pfi + k * pu, kind: 'up' })
  for (let k = nl - 1; k >= 0; k--) rows.push({ z: D - thv - finite(p.pfc) - k * pl, kind: 'low' })
  const mid = h.mid === 'YES'
  const top = -finite(p.ext); const bottom = D + finite(p.extb)
  return { th, beta, alpha, dr, tft, D, thv, zt: tft / 2, zc: D - thv / 2, h0: D - thv / 2 - tft / 2, rows, out, mid, n, nl, pu, pl, top, bottom, dp: bottom - top,
    /** Faces that end a tributary length on the end plate: flange faces and plate edges. */
    bounds: [top, 0, tft, ...(mid ? [dr - tft, dr] : []), D - thv, D, bottom] }
}

/** Lengths above and below row k to the nearer of the next row (half way) and a boundary. Infinity where nothing ends it. */
export function reach(rows, k, bounds) {
  const z = rows[k].z
  const side = dir => {
    const other = rows[k + dir]; const edges = bounds.filter(e => (dir < 0 ? e <= z : e >= z))
    const edge = edges.length ? Math.abs((dir < 0 ? Math.max(...edges) : Math.min(...edges)) - z) : Infinity
    return Math.min(edge, other ? Math.abs(other.z - z) / 2 : Infinity)
  }
  return [side(-1), side(1)]
}
/** Tributary length with each side limited to `cap`, and its printed line. */
function tributary(name, [u, d], cap, capText, clause) {
  const value = Math.min(u, cap) + Math.min(d, cap)
  const term = (v, k) => (Number.isFinite(v) ? `min([${k}] ; [c])` : '[c]')
  const vars = { c: cap, ...(Number.isFinite(u) ? { u } : {}), ...(Number.isFinite(d) ? { d } : {}) }
  return { value, step: step(name, [`min(l_{trên}; ${capText}) + min(l_{dưới}; ${capText})`, `min(l_{above}; ${capText}) + min(l_{below}; ${capText})`], `${term(u, 'u')} + ${term(d, 'd')}`, vars, value, 'mm', clause) }
}

/**
 * Bolt tensions of one load: rotation about the centreline of the compression flange. T is the tension of one bolt of a row.
 * `near` is the distance from the tension flange to its nearest row on the side of the flange faces, Infinity without such a row.
 */
export function boltForces(i, L, load) {
  const up = load.M >= 0
  const near = Math.min(...(up ? [L.out ? finite(i.plate.pfo) : Infinity, L.n > 0 ? i.plate.pfi : Infinity] : [L.nl > 0 ? finite(i.plate.pfc) : Infinity]))
  const s = Math.sqrt(effectiveWidth(i.plate, up ? i.rafter.bf : i.haunch.bf) * i.plate.g) / 2
  const zcomp = up ? L.zc : L.zt
  const za = i.model.axis === 'MID' ? L.D / 2 : L.dr / 2
  const a = Math.abs(zcomp - za)
  const M = Math.abs(load.M); const Nt = Math.max(0, load.N); const Nc = Math.max(0, -load.N)
  const Mc = M + Nt * a
  const rows = L.rows.map((r, k) => ({ ...r, k, h: up ? zcomp - r.z : r.z - zcomp })).filter(r => r.h > 0).sort((p, q) => q.h - p.h)
  // Plastic: the rows next to the tension flange, as in the DG39 configurations (one outside and one inside, or two inside).
  // DG39 has no equal-force model for rows away from the tension flange (beyond its yield-line reach s): elastic then.
  const asked = i.model.dist === 'PLASTIC'
  const plastic = asked && rows.length > 0 && (up ? [...(L.out ? [i.plate.pfo] : []), i.plate.pfi] : [near]).every(e => e <= s)
  let used = rows
  if (plastic) { const first = rows[0]; const second = rows[1]; used = second && (first.kind === 'out' || second.kind === first.kind) ? [first, second] : [first] }
  const S2 = used.reduce((s, r) => s + r.h ** 2, 0); const S1 = used.reduce((s, r) => s + r.h, 0)
  for (const r of rows) r.T = !used.includes(r) ? 0 : plastic ? Mc / (2 * S1) : Mc * r.h / (2 * S2)
  const sumT = rows.reduce((s, r) => s + 2 * r.T, 0)
  return { up, zcomp, a, M, Nt, Nc, Mc, rows, used, plastic, asked, near, s, S1, S2, sumT, C: Math.max(0, sumT - Nt + Nc), Tmax: rows[0]?.T ?? 0, Pf: Mc / L.h0 }
}

const outside = f => f.plate?.out === '1'
const stiffC = f => !!f.column?.stiff
const stiffH = f => !!f.haunch?.stiff
const GRADES = B.GRADES.filter(k => k !== 'A307')
const sections = [
  { title: ['Xà (thép nách xà cùng mác với xà)', 'Rafter (the haunch has the same steel grade)'], fields: [...F.beamFields({ d: 500, bf: 220, tf: 14, tw: 9 }, false, 'rafter'),
    num('rafter.k', 'k = t_{f} + chân hàn bụng hoặc góc lượn', 'k = t_{f} + web fillet or root radius', 22), zero('rafter.slope', 'Độ dốc mái θ (độ)', 'Roof slope θ (degrees)', 6, { max: 30 })] },
  { title: ['Nách xà', 'Haunch'], fields: [
    num('haunch.dh', 'Chiều cao nách tại bản đầu xà d_{h}', 'Haunch depth at the end plate d_{h}', 400), num('haunch.L', 'Chiều dài nách dọc bụng dưới xà L_{h}', 'Haunch length along the rafter soffit L_{h}', 1500),
    num('haunch.bf', 'Rộng cánh nách b_{hf}', 'Haunch flange width b_{hf}', 220), num('haunch.tf', 'Dày cánh nách t_{hf}', 'Haunch flange thickness t_{hf}', 14), num('haunch.tw', 'Dày bụng nách t_{hw}', 'Haunch web thickness t_{hw}', 9),
    pick('haunch.mid', 'Cánh dưới của xà chạy đến bản đầu xà', 'Rafter bottom flange runs to the end plate', 'YES', [['YES', 'Có (nách hàn dưới xà)', 'Yes (haunch welded under the rafter)'], ['NO', 'Không (bụng vát liền)', 'No (one tapered web)']]),
    tick('haunch.stiff', 'Có sườn bụng xà tại cuối nách', 'Rafter web stiffeners at the haunch end'),
    num('haunch.bs', 'Sườn: bề rộng mỗi bên b_{s}', 'Stiffener width each side b_{s}', 100, { show: stiffH }), num('haunch.ts', 'Sườn: chiều dày t_{s}', 'Stiffener thickness t_{s}', 10, { show: stiffH })] },
  { title: ['Cột', 'Column'], fields: [...F.columnFields({ d: 500, bf: 250, tf: 20, tw: 12, k: 30 }),
    zero('column.A', 'Diện tích cột A_{g} (mm²)', 'Column area A_{g} (mm²)', 15500), zero('column.top', 'Đỉnh cột cao hơn mặt trên cánh xà', 'Column top above the top of the rafter flange', 120),
    zero('column.td', 'Bản ốp bụng cột (doubler)', 'Web doubler plate thickness'),
    tick('column.stiff', 'Có sườn ngang cột ngang hai cánh xà', 'Column stiffeners level with both rafter flanges'),
    num('column.bs', 'Sườn: bề rộng mỗi bên b_{s}', 'Stiffener width each side b_{s}', 110, { show: stiffC }), num('column.ts', 'Sườn: chiều dày t_{s}', 'Stiffener thickness t_{s}', 14, { show: stiffC }),
    zero('column.clip', 'Sườn: vát góc', 'Stiffener corner clip', 25, { show: stiffC }), num('column.Fys', 'Sườn: F_{y} (MPa)', 'Stiffener F_{y} (MPa)', 345, { show: stiffC })] },
  { title: ['Bản đầu xà và các hàng bu lông', 'End plate and bolt rows'], fields: [
    num('plate.b', 'Bề rộng b_{p}', 'Width b_{p}', 250), num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', 25), num('plate.g', 'Khoảng cách ngang g', 'Gage g', 120),
    zero('plate.ext', 'Phần nhô lên trên cánh xà', 'Projection above the rafter flange', 90), zero('plate.extb', 'Phần nhô xuống dưới cánh nách', 'Projection below the haunch flange', 20),
    pick('plate.out', 'Hàng bu lông ngoài cánh trên', 'Bolt row outside the top flange', '1', [['1', 'Có một hàng', 'One row'], ['0', 'Không', 'None']]),
    num('plate.pfo', 'Mặt ngoài cánh trên đến hàng ngoài p_{fo}', 'Outside of the top flange to the outside row p_{fo}', 45, { show: outside }),
    num('plate.pfi', 'Mặt trong cánh trên đến hàng thứ nhất p_{fi}', 'Inside of the top flange to the first row p_{fi}', 45),
    num('plate.n', 'Số hàng phía trên (trong cánh)', 'Rows of the upper group (inside the flange)', 3, { integer: true, min: 1, max: 8 }), num('plate.p', 'Bước hàng phía trên p', 'Pitch of the upper rows p', 90, { show: f => f.plate?.n > 1 }),
    zero('plate.nl', 'Số hàng phía cánh nách', 'Rows at the haunch flange', 2, { integer: true, max: 4 }), num('plate.pfc', 'Mặt trong cánh nách đến hàng gần nhất p_{fc}', 'Inside of the haunch flange to the nearest row p_{fc}', 50, { show: f => f.plate?.nl > 0 }),
    num('plate.pl', 'Bước hàng phía cánh nách p_{l}', 'Pitch of the rows at the haunch flange p_{l}', 90, { show: f => f.plate?.nl > 1 }),
    ...F.steelFields('plate')] },
  { title: ['Đường hàn vào bản đầu xà', 'Welds to the end plate'], fields: [
    pick('flangeW.type', 'Hàn cánh xà và cánh nách', 'Rafter and haunch flange welds', 'FILLET', [['FILLET', 'Hàn góc hai phía', 'Fillets on both sides'], ['CJP', 'Đối đầu ngấu hoàn toàn', 'Complete penetration']]),
    F.weldField('flangeW.w', 'Chân hàn cánh', 'Flange fillet leg', 10, { show: f => f.flangeW?.type === 'FILLET' }), F.weldField('webW.w', 'Chân hàn bụng, hai phía', 'Web fillet leg, both sides', 6), F.fexx()] },
  { title: ['Bu lông', 'Bolts'], fields: [
    pick('bolt.d', 'Đường kính', 'Diameter', 24, B.DIAMETERS.map(d => [d, `M${d}`, `M${d}`])), pick('bolt.grade', 'Cấp bu lông', 'Bolt grade', '10.9', GRADES.map(k => [k, k, k])),
    pick('bolt.threads', 'Ren trong mặt cắt', 'Threads in the shear plane', 'N', [['N', 'Có (N)', 'Yes (N)'], ['X', 'Không (X)', 'No (X)']])] },
  { title: ['Mô hình tính', 'Design model'], fields: [
    pick('model.dist', 'Phân bố lực kéo bu lông', 'Distribution of the bolt tension', 'ELASTIC', [['ELASTIC', 'Tuyến tính (đàn hồi), mọi hàng', 'Linear (elastic), all rows'], ['PLASTIC', 'Đều (dẻo), chỉ các hàng sát cánh kéo', 'Equal (plastic), rows next to the tension flange only']]),
    pick('model.axis', 'Trục đặt M và N', 'Axis on which M and N act', 'RAFTER', [['RAFTER', 'Trục xà (giữa chiều cao xà)', 'Rafter axis (mid-depth of the rafter)'], ['MID', 'Giữa chiều cao tiết diện có nách', 'Mid-depth of the haunched section']])] },
]

function geometryErrors(i) {
  const { rafter: r, haunch: h, column: c, plate: p, bolt } = i; const L = layout(i); const out = []; const half = bolt.d / 2
  if (c.d <= 2 * c.k || c.k < c.tf) out.push('column.k')
  if (r.k < r.tf || r.d <= 2 * r.k) out.push('rafter.k')
  if (h.dh > 1.5 * h.L) out.push('haunch.L')
  if (h.dh <= 2 * L.thv) out.push('haunch.dh')
  if (p.g >= Math.min(p.b, c.bf) || p.g <= Math.max(r.tw, h.tw, c.tw) + bolt.d) out.push('plate.g')
  if (p.pfi <= half) out.push('plate.pfi')
  if (L.out) {
    if (p.pfo <= half) out.push('plate.pfo')
    if (p.ext < p.pfo + half) out.push('plate.ext')
    if (c.top < p.pfo + half) out.push('column.top')
  }
  if (L.nl > 0 && p.pfc <= half) out.push('plate.pfc')
  const lastUp = L.tft + p.pfi + (L.n - 1) * L.pu; const firstLow = L.nl > 0 ? L.D - L.thv - p.pfc - (L.nl - 1) * L.pl : L.D - L.thv - half
  if (lastUp + bolt.d >= firstLow) out.push('plate.n')
  if (L.mid) for (const row of L.rows) if (row.z > L.dr - L.tft - half && row.z < L.dr + half) out.push(row.kind === 'low' ? 'plate.pfc' : 'plate.pfi')
  if (c.stiff && 2 * c.bs + c.tw > c.bf) out.push('column.bs')
  if (c.stiff && c.clip >= c.bs) out.push('column.clip')
  if (h.stiff && 2 * h.bs + r.tw > r.bf) out.push('haunch.bs')
  return [...new Set(out)]
}

/** Stiffeners for the part of a concentrated force that the unstiffened member cannot take, J10.8. s = member, st = { bs, ts, clip, Fy }. */
function stiffened(ctx, id, group, part, s, st, { states, force, lead, compression, width, lb, end = Infinity }) {
  const least = states.map(q => ({ q, a: ctx.available(q.Rn, q.phi) })).reduce((a, b) => (b.a < a.a ? b : a))
  const need = Math.max(0, force - least.a); const A = 2 * (st.bs - st.clip) * st.ts
  const state = compression
    ? limit([`${part[0]}: sườn chịu nén`, `${part[1]}: stiffeners in compression`], st.Fy * A, 0.9, 'kN', 'J10.8, J4.4', [step('P_{n}', 'F_{y}A_{s}', '[Fy] · [A]', { Fy: st.Fy, A }, st.Fy * A, 'kN', 'Eq. J4-6')])
    : P.tensionYield({ Ag: A, Fy: st.Fy }, [`${part[0]}: sườn chịu kéo`, `${part[1]}: stiffeners in tension`])
  ctx.check(id, group, state, need, [...lead,
    given('R_{c}', least.a, 'kN', least.q.clause, [`khả năng nhỏ nhất khi không có sườn: ${least.q.label[0].toLowerCase()}`, `least strength without stiffeners: ${least.q.label[1].toLowerCase()}`]),
    step('F_{s}', 'P − R_{c}', 'max(0 ; [P] − [R])', { P: force, R: least.a }, need, 'kN', 'J10.8'), step('A_{s}', '2(b_{s} − c)t_{s}', '2 · ([b] − [c]) · [t]', { b: st.bs, c: st.clip, t: st.ts }, A, 'mm²', 'J10.8')])
  if (compression) {
    // Cross of two stiffeners and a web strip of 25t_w (12t_w at a member end), effective length 0.75h: J10.8 with J4.4.
    const h = s.d - 2 * s.k; const n = end < s.d / 2 ? 12 : 25; const Ac = 2 * st.bs * st.ts + n * s.tw ** 2; const I = st.ts * (2 * st.bs + s.tw) ** 3 / 12; const r = Math.sqrt(I / Ac)
    const slender = 0.75 * h / r; const Fy = Math.min(s.Fy, st.Fy); const Fe = Math.PI ** 2 * E / slender ** 2; const inelastic = Fy / Fe <= 2.25
    const Fcr = slender <= 25 ? Fy : inelastic ? 0.658 ** (Fy / Fe) * Fy : 0.877 * Fe
    const steps = [
      step('A', `2b_{s}t_{s} + ${n}t_{w}^{2}`, '2 · [b] · [t] + [n] · [tw]^{2}', { b: st.bs, t: st.ts, n, tw: s.tw }, Ac, 'mm²', 'J10.8'),
      step('r', '√(I/A), I = t_{s}(2b_{s} + t_{w})^{3}/12', '√([t] · (2 · [b] + [tw])^{3} / 12 / [A])', { t: st.ts, b: st.bs, tw: s.tw, A: Ac }, r, 'mm', 'J10.8'),
      step('KL/r', '0.75h/r, h = d − 2k', '0.75 · ([d] − 2 · [k]) / [r]', { d: s.d, k: s.k, r }, slender, '', 'J10.8'),
      ...(slender <= 25 ? [step('P_{n}', 'F_{y}A', '[Fy] · [A]', { Fy, A: Ac }, Fy * Ac, 'kN', 'Eq. J4-6')] : [
        step('F_{e}', 'π^{2}E/(KL/r)^{2}', 'π^{2} · [E] / [s]^{2}', { E, s: slender }, Fe, 'MPa', 'Eq. E3-4'),
        inelastic ? step('F_{cr}', '0.658^{Fy/Fe}F_{y}', '0.658^{[Fy] / [Fe]} · [Fy]', { Fy, Fe }, Fcr, 'MPa', 'Eq. E3-2') : step('F_{cr}', '0.877F_{e}', '0.877 · [Fe]', { Fe }, Fcr, 'MPa', 'Eq. E3-3'),
        step('P_{n}', 'F_{cr}A', '[Fcr] · [A]', { Fcr, A: Ac }, Fcr * Ac, 'kN', 'Eq. E3-1')])]
    ctx.check(`${id}Buckling`, group, limit([`${part[0]}: sườn và dải bụng chịu nén như cột`, `${part[1]}: stiffeners with web strip as a column`], Fcr * Ac, 0.9, 'kN', slender <= 25 ? 'J10.8, J4.4' : 'J10.8, J4.4, E3', steps), force, lead)
  }
  ctx.rule(`${id}Width`, [`${part[0]}: sườn b_{s} + t_{w}/2 ≥ b/3`, `${part[1]}: stiffener b_{s} + t_{w}/2 ≥ b/3`], st.bs + s.tw / 2, width / 3, 'min', 'J10.8(1)')
  ctx.rule(`${id}Thick`, [`${part[0]}: sườn t_{s} ≥ t/2 và b_{s}/16`, `${part[1]}: stiffener t_{s} ≥ t/2 and b_{s}/16`], st.ts, Math.max(lb / 2, st.bs / 16), 'min', 'J10.8(2)')
}

function run(ctx, i, load) {
  const { rafter: r, haunch: hn, column: c, plate: p } = i; const L = layout(i)
  const b = B.bolt({ ...i.bolt, hole: 'STD' }, i.edition)
  pretensionNote(ctx, i.bolt)
  const f = boltForces(i, L, load); const q = ctx.lrfd ? 'u' : 'a'
  const V = Math.abs(load.V); const nb = 2 * L.rows.length
  const fillet = i.flangeW.type === 'FILLET'; const wf = fillet ? i.flangeW.w : 0; const ww = i.webW.w
  // Flanges: tension and compression side of this load.
  const top = { name: RA, bf: r.bf, tf: r.tf, tv: L.tft, angle: L.th, sym: 'θ' }; const low = { name: HA, bf: hn.bf, tf: hn.tf, tv: L.thv, angle: L.beta, sym: 'β' }
  const [ft, fc] = f.up ? [top, low] : [low, top]
  const flangeName = ['cánh', 'flange']
  const part = (m, vi, en) => [`${m.name[0]}: ${flangeName[0]} ${vi}`, `${m.name[1]}: ${flangeName[1]} ${en}`]

  // ---- forces ----
  const mc = step(`M_{${q}c}`, ['M + T·a: mô men quanh trục cánh nén', 'M + T·a: moment about the centreline of the compression flange'], '[M] + [T] · [a]', { M: f.M, T: f.Nt, a: f.a }, f.Mc, 'kN·m', f.Nt > 0 ? `${DG} 3.5` : '')
  const hs = f.used.map((row, k) => given(`h_{${k + 1}}`, row.h, 'mm', f.plastic ? `${DG} Eq. 3-20` : '', k ? '' : ['hàng bu lông đến trục cánh nén, đo dọc bản đầu xà', 'bolt row to the centreline of the compression flange, along the end plate']))
  const sumVars = Object.fromEntries(f.used.map((row, k) => [`h${k + 1}`, row.h]))
  const sum = f.plastic
    ? step('Σh_{i}', '', f.used.map((_, k) => `[h${k + 1}]`).join(' + '), sumVars, f.S1, 'mm', `${DG} Eq. 3-20`)
    : step('Σh_{i}^{2}', '', f.used.map((_, k) => `[h${k + 1}]^{2}`).join(' + '), sumVars, f.S2, 'mm²', '')
  const tOf = (row, name = `T_{${q}}`) => (!f.used.includes(row) ? given(name, 0, 'kN', '', ['hàng không tham gia chịu kéo', 'row not counted in tension'])
    : f.plastic ? step(name, `M_{${q}c}/(2Σh_{i})`, '[M] / (2 · [S])', { M: f.Mc, S: f.S1 }, row.T, 'kN', `${DG} Eq. 3-20`)
      : step(name, `M_{${q}c}h/(2Σh_{i}^{2})`, '[M] · [h] / (2 · [S])', { M: f.Mc, h: row.h, S: f.S2 }, row.T, 'kN', ''))
  const forces = f.rows.length ? [mc, ...hs, sum] : [mc]
  const pf = step(`P_{${q}f}`, `M_{${q}c}/h_{0}`, '[M] / [h]', { M: f.Mc, h: L.h0 }, f.Pf, 'kN', `${DG} Eq. 3-39`)
  const sumT = f.plastic ? step('ΣT', `M_{${q}c}n/(2Σh_{i})·2`, '[M] · [n] / [S]', { M: f.Mc, n: f.used.length, S: f.S1 }, f.sumT, 'kN', '')
    : step('ΣT', `M_{${q}c}Σh_{i}/Σh_{i}^{2}`, '[M] · [a] / [S]', { M: f.Mc, a: f.S1, S: f.S2 }, f.sumT, 'kN', '')
  const cc = step(`C_{${q}}`, ['ΣT − T + C: lực nén tại cánh nén', 'ΣT − T + C: force at the compression flange'], 'max(0 ; [S] − [T] + [C])', { S: f.sumT, T: f.Nt, C: f.Nc }, f.C, 'kN', '')
  const comp = f.rows.length ? [...forces, sumT, cc] : [mc, sumT, cc]
  const axial = (m, force, name) => step(name, `P/cos${m.sym}`, '[P] / cos([a] · π / 180)', { P: force, a: m.angle / RAD }, force / Math.cos(m.angle), 'kN', '')

  // ---- bolts ----
  const Vb = V / nb
  const vb = step(`V_{${q}b}`, 'V/n_{b}', '[V] / [n]', { V, n: nb }, Vb, 'kN', 'J3.7')
  const bt = B.boltTensionWithShear(ctx, b, Vb); const Bav = ctx.available(bt.Rn, bt.phi)
  ctx.check('boltTension', 'bolts', { ...bt, label: ['Bu lông xa nhất: kéo đồng thời với cắt, chưa kể lực bẩy', 'Outermost bolt: tension with shear, before prying'] }, f.Tmax, [...forces, ...(f.rows.length ? [tOf(f.rows[0], `T_{${q},max}`)] : []), vb])
  const gaps = L.rows.slice(1).map((row, k) => row.z - L.rows[k].z); const pitchMin = gaps.length ? Math.min(...gaps) : 0
  const first = L.rows[0].z; const last = L.rows.at(-1).z
  const edgeP = Math.min(first - L.top, L.bottom - last)
  ctx.check('boltShear', 'bolts', B.boltLine(ctx, b, { rows: L.rows.length, columns: 2, pitch: pitchMin, plies: [{ t: p.t, Fu: p.Fu, edge: edgeP }, { t: c.tf, Fu: c.Fu, edge: c.top + first }] }), V, [], ['Tất cả bu lông: cắt, ép mặt và xé rách', 'All bolts: shear, bearing and tearout'])

  // ---- tee stubs with prying: end plate and column flange, the governing row ----
  const aSide = Math.min((p.b - p.g) / 2, (c.bf - p.g) / 2)
  const bAvail = [...bt.steps, ctx.design(bt.Rn, bt.phi, 'kN', 'J3.7', 'r_{n}'), given('B', Bav, 'kN', M9, ['khả năng chịu kéo của một bu lông', 'available tension of one bolt'])]
  const tee = (id, label, t, Fu, args) => {
    let worst = null
    for (const row of f.rows) { const a = args(row); const res = P.prying(ctx, { T: row.T, B: Bav, b: a.b, a: a.a, p: a.p.value, t, Fu, d: b.d, dh: b.dh }); if (!worst || res.ratio > worst.res.ratio) worst = { row, a, res } }
    if (!worst) return
    const { row, a } = worst
    P.checkPrying(ctx, id, id === 'pryColumn' ? 'column' : 'plate', { T: row.T, B: Bav, b: a.b, a: a.a, p: a.p.value, t, Fu, d: b.d, dh: b.dh }, [...forces,
      given('i', row.k + 1, '', '', ['hàng chi phối, đếm từ trên xuống', 'governing row, counted from the top']), given('h', row.h, 'mm', '', ['cánh tay đòn của hàng này', 'lever arm of this row']), tOf(row), vb, ...bAvail,
      a.bStep, given('a', a.a, 'mm', M9, a.aText), ...(a.extra ?? []), a.p.step], label)
  }
  const be = effectiveWidth(p, r.bf)
  const beStep = step('b_{e}', 'min[b_{p}; b_{f} + max(t_{p}; 25)]', 'min([b] ; [bf] + max([t] ; 25))', { b: p.b, bf: r.bf, t: p.t }, be, 'mm', `${DG} Eq. 4-3`)
  const plateArgs = row => {
    if (row.kind === 'out') {
      const cap = p.pfo
      const value = Math.min(p.g / 2, cap) + Math.min(Math.max(0, be - p.g) / 2, cap)
      return { b: p.pfo, a: p.ext - p.pfo, aText: ['hàng ngoài đến mép trên bản', 'outside row to the top edge of the plate'], bStep: given('b', p.pfo, 'mm', M9, ['p_{fo}: chữ T có thân là cánh xà', 'p_{fo}: tee stub with the rafter flange as stem']),
        extra: [beStep], p: { value, step: step('p', 'min(g/2; b) + min((b_{e} − g)/2; b)', 'min([g] / 2 ; [b]) + min(max(0 ; [be] − [g]) / 2 ; [b])', { g: p.g, b: cap, be }, value, 'mm', M9) } }
    }
    const tw = row.z < L.dr ? r.tw : hn.tw; const bw = (p.g - tw) / 2
    return { b: bw, a: aSide, aText: ['min[(b_{p} − g)/2; (b_{cf} − g)/2]', 'min[(b_{p} − g)/2; (b_{cf} − g)/2]'], bStep: step('b', '(g − t_{w})/2', '([g] − [t]) / 2', { g: p.g, t: tw }, bw, 'mm', M9), p: tributary('p', reach(L.rows, row.k, L.bounds), bw, 'b', M9) }
  }
  const bc = (p.g - c.tw) / 2
  const columnArgs = row => ({ b: bc, a: aSide, aText: ['min[(b_{p} − g)/2; (b_{cf} − g)/2]', 'min[(b_{p} − g)/2; (b_{cf} − g)/2]'], bStep: step('b', '(g − t_{cw})/2', '([g] − [t]) / 2', { g: p.g, t: c.tw }, bc, 'mm', M9), p: tributary('p', reach(L.rows, row.k, [-c.top]), bc, 'b', M9) })
  tee('pryPlate', ['Bản đầu xà: chữ T tương đương có lực bẩy, hàng chi phối', 'End plate: tee stub with prying, governing row'], p.t, p.Fu, plateArgs)
  tee('pryColumn', ['Cánh cột: chữ T tương đương có lực bẩy, hàng chi phối', 'Column flange: tee stub with prying, governing row'], c.tf, c.Fu, columnArgs)

  // ---- shear of the plate projection under the outside row ----
  const outRow = f.rows.find(row => row.kind === 'out')
  if (outRow) {
    const Fo = 2 * outRow.T; const lead = [...forces, tOf(outRow), step(`F_{${q}o}`, `2T_{${q}}`, '2 · [T]', { T: outRow.T }, Fo, 'kN', ''), beStep]
    ctx.check('plateShear', 'plate', named(EP, P.shearYield({ Agv: be * p.t, Fy: p.Fy }, ['Phần nhô chảy dẻo do cắt', 'Projection in shear yielding'])), Fo, lead)
    ctx.check('plateRupture', 'plate', named(EP, P.shearRupture({ Anv: (be - 2 * B.deducted(b)) * p.t, Fu: p.Fu }, ['Phần nhô phá hoại do cắt qua hàng lỗ', 'Projection in shear rupture through the holes'])), Fo, [...lead,
      step('A_{nv}', '[b_{e} − 2(d_{h} + 2)]t_{p}', '([b] − 2 · [d]) · [t]', { b: be, d: B.deducted(b), t: p.t }, (be - 2 * B.deducted(b)) * p.t, 'mm²', 'B4.3b')])
  }

  // ---- flanges of the rafter and the haunch ----
  const Ftf = f.Pf / Math.cos(ft.angle); const Fcf = f.C / Math.cos(fc.angle)
  const ftStep = axial(ft, f.Pf, `F_{${q}t}`); const fcStep = axial(fc, f.C, `F_{${q}c}`)
  ctx.check('flangeYield', 'beam', P.tensionYield({ Ag: ft.bf * ft.tf, Fy: r.Fy }, part(ft, 'kéo chảy dẻo', 'tensile yielding')), Ftf, [mc, pf, ftStep])
  const Ac = fc.bf * fc.tf
  ctx.check('flangeCompression', 'beam', limit(part(fc, 'nén chảy dẻo', 'compressive yielding'), r.Fy * Ac, 0.9, 'kN', 'J4.4', [step('P_{n}', 'F_{y}b_{f}t_{f}', '[Fy] · [b] · [t]', { Fy: r.Fy, b: fc.bf, t: fc.tf }, r.Fy * Ac, 'kN', 'Eq. J4-6')]), Fcf, [...comp, fcStep])
  const hw = L.D - L.tft - L.thv; const twMin = Math.min(r.tw, hn.tw); const kc = Math.min(0.76, Math.max(0.35, 4 / Math.sqrt(hw / twMin)))
  ctx.rule('flangeSlender', ['Cánh nén: b_{f}/(2t_{f}) ≤ 0,64√(k_{c}E/F_{y}), k_{c} = 4/√(h/t_{w})', 'Compression flange: b_{f}/(2t_{f}) ≤ 0.64√(k_{c}E/F_{y}), k_{c} = 4/√(h/t_{w})'], fc.bf / (2 * fc.tf), 0.64 * Math.sqrt(kc * E / r.Fy), 'max', 'Table B4.1a', '')

  // ---- flange welds ----
  // The outer fillet needs a plate projection of at least its leg; otherwise only the inner fillet, interrupted by the web, exists.
  const k60 = ctx.lrfd ? 0.6 : 0.4
  const freeOf = m => (m === top ? finite(p.ext) : finite(p.extb)); const outer = m => freeOf(m) >= wf
  if (fillet) {
    const lw = m => (outer(m) ? 2 : 1) * m.bf - (m === top ? r.tw : hn.tw) - 2 * ww
    const lwStep = m => step('l_{w}', outer(m) ? '2b_{f} − t_{w} − 2w_{w}' : ['b_{f} − t_{w} − 2w_{w}: chỉ có đường hàn phía trong, bản không nhô đủ chân hàn', 'b_{f} − t_{w} − 2w_{w}: inner fillet only, the plate does not project by the fillet leg'],
      '[n] · [b] − [t] − 2 · [w]', { n: outer(m) ? 2 : 1, b: m.bf, t: m === top ? r.tw : hn.tw, w: ww }, lw(m), 'mm', `${DG} 3.7.5`)
    if ([ft, fc].some(m => !outer(m))) ctx.note('Bản đầu xà nhô khỏi cánh ít hơn chân hàn nên cánh đó chỉ có một đường hàn góc phía trong; độ lệch tâm giữa cánh và đường hàn này không được kể trong kiểm tra. Nên dùng hàn đối đầu ngấu hoàn toàn hoặc cho bản nhô ra ít nhất bằng chân hàn.', 'The end plate projects past a flange by less than the fillet leg, so that flange has a single fillet on its inner face; the eccentricity between the flange and this weld is not included in the check. A complete penetration weld, or a projection of at least the fillet leg, is preferable.')
    const Tmin = k60 * r.Fy * ft.bf * ft.tf; const Tw = Math.max(Ftf, Tmin)
    ctx.check('flangeWeld', 'welds', W.fillet({ w: wf, L: lw(ft), Fexx: i.weld.Fexx, theta: 90 }, part(ft, 'kéo, hàn góc vào bản đầu xà', 'in tension, fillets to the end plate')), Tw, [mc, pf, ftStep,
      step(`R_{${q}}`, `max(F_{${q}t}; ${k60.toFixed(2)}F_{y}b_{f}t_{f})`, 'max([T] ; [k] · [Fy] · [b] · [t])', { T: Ftf, k: k60, Fy: r.Fy, b: ft.bf, t: ft.tf }, Tw, 'kN', `${DG} Eq. 3-38`), lwStep(ft)])
    ctx.check('flangeWeldC', 'welds', W.fillet({ w: wf, L: lw(fc), Fexx: i.weld.Fexx, theta: 90 }, part(fc, 'nén, hàn góc vào bản đầu xà (không kể tì ép)', 'in compression, fillets to the end plate (bearing not counted)')), Fcf, [...comp, fcStep, lwStep(fc)])
    W.filletRules(ctx, 'flangeWeld', ['Hàn cánh', 'Flange weld'], { w: wf, thinner: Math.min(r.tf, hn.tf, p.t) })
  } else ctx.note('Đường hàn đối đầu ngấu hoàn toàn ở cánh xà và cánh nách: cường độ bằng thép cơ bản (Table J2.5); cánh nghiêng so với bản đầu xà nên mối hàn là mối chữ T xiên theo AWS D1.1 (DG39 3.6).', 'Complete penetration welds of the rafter and haunch flanges: the strength is that of the base metal (Table J2.5); the flanges are inclined to the end plate, so the welds are skewed T-joints to AWS D1.1 (DG39 3.6).')

  // ---- web at the tension rows: yielding and welds, the governing row ----
  const inner = f.rows.filter(row => row.kind !== 'out')
  let web = null
  for (const row of inner) { const tw = row.z < L.dr ? r.tw : hn.tw; const l = tributary('l_{wt}', reach(L.rows, row.k, L.bounds), WEB_REACH, '150', `${DG} 3.7.5`); const s = 2 * row.T / (l.value * tw); if (!web || s > web.s) web = { row, tw, l, s } }
  if (web) {
    const Tw = 2 * web.row.T; const lead = [...forces, given('i', web.row.k + 1, '', '', ['hàng chi phối, đếm từ trên xuống', 'governing row, counted from the top']), given('h', web.row.h, 'mm', '', ['cánh tay đòn của hàng này', 'lever arm of this row']), tOf(web.row), step(`T_{${q}w}`, `2T_{${q}}`, '2 · [T]', { T: web.row.T }, Tw, 'kN', `${DG} 3.7.5`), web.l.step]
    const Ty = r.Fy * web.tw * web.l.value
    ctx.check('webYield', 'beam', P.tensionYield({ Ag: web.tw * web.l.value, Fy: r.Fy }, ['Bụng tại hàng bu lông kéo: chảy dẻo do kéo', 'Web at a tension row: tensile yielding']), Tw, lead)
    const Twd = Math.max(Tw, k60 * Ty)
    ctx.check('webWeldTension', 'welds', W.fillet({ w: ww, L: web.l.value, Fexx: i.weld.Fexx, theta: 90, lines: 2 }, ['Hàn bụng vào bản đầu xà tại hàng bu lông kéo', 'Web to end-plate welds at a tension row']), Twd, [...lead,
      step(`T_{${q}wd}`, `max(T_{${q}w}; ${k60.toFixed(2)}F_{y}t_{w}l_{wt})`, 'max([T] ; [k] · [Fy] · [t] · [l])', { T: Tw, k: k60, Fy: r.Fy, t: web.tw, l: web.l.value }, Twd, 'kN', `${DG} Eq. 3-41`)])
  }
  W.filletRules(ctx, 'webWeld', ['Hàn bụng', 'Web weld'], { w: ww, thinner: Math.min(twMin, p.t) })

  // ---- web welds in shear: between mid-depth and the compression flange, clear of the tension rows (DG39 3.7.2(10)) ----
  const half = L.D / 2; const tensionRows = f.rows.filter(row => (f.up ? row.z < half : row.z > half)).map(row => row.z)
  const inside = f.up ? L.D - L.thv : L.tft
  const from = f.up ? Math.max(half, ...tensionRows.map(z => z + WEB_REACH)) : Math.min(half, ...tensionRows.map(z => z - WEB_REACH))
  const crossed = L.mid && (L.dr - L.tft / 2 - from) * (L.dr - L.tft / 2 - inside) < 0 ? L.tft : 0
  const lwv = Math.abs(inside - from) - crossed
  const shearLabel = ['Hàn bụng vào bản đầu xà, chịu cắt', 'Web to end-plate welds in shear']
  if ((inside - from) * (f.up ? 1 : -1) > 0 && lwv > 0) {
    const lv = step('l_{wv}', ['từ giữa chiều cao hoặc 150 mm sau hàng kéo cuối đến mặt trong cánh nén, trừ cánh giữa', 'from mid-depth or 150 mm past the last tension row to the inside of the compression flange, less the middle flange'], '[a] − [m]', { a: Math.abs(inside - from), m: crossed }, lwv, 'mm', `${DG} 3.7.5`)
    ctx.check('webWeldShear', 'welds', W.fillet({ w: ww, L: lwv, Fexx: i.weld.Fexx, lines: 2 }, shearLabel), V, [lv])
    ctx.check('webShearYield', 'beam', P.shearYield({ Agv: lwv * twMin, Fy: r.Fy }, ['Bụng tại đường hàn chịu cắt: chảy dẻo do cắt', 'Web at the shear welds: shear yielding']), V, [lv])
    ctx.check('webShearRupture', 'beam', P.shearRupture({ Anv: lwv * twMin, Fu: r.Fu }, ['Bụng tại đường hàn chịu cắt: phá hoại do cắt', 'Web at the shear welds: shear rupture']), V, [lv])
  } else ctx.review('webWeldShear', 'welds', shearLabel, ['Vùng kéo của bụng chiếm hết nửa chiều cao phía cánh nén: không còn đường hàn bụng để chịu cắt theo DG39 3.7.5. Cần kiểm tra riêng.', 'The web tension region takes the whole half depth at the compression flange: no web weld is left for shear by DG39 3.7.5. Check separately.'])

  // ---- change of direction of the haunch flange at the end of the haunch ----
  // At the haunch end the section is the rafter alone: its flange force follows from the smaller depth d − t_f, with the moment
  // taken as at the column face (upper bound where the moment falls away from the knee). The larger of the two flange forces counts.
  const Fface = (f.up ? f.C : f.Pf) / Math.cos(L.beta); const Nh = f.up ? f.Nc : f.Nt
  const Fr = f.M / (r.d - r.tf) + Nh / 2; const Fh = Math.max(Fface, Fr / Math.cos(L.alpha)); const Rt = Fh * Math.sin(L.alpha)
  const lbH = hn.tf / Math.sin(L.alpha)
  const turn = [...(f.up ? comp : [mc, pf]), axial(low, f.up ? f.C : f.Pf, `F_{${q}1}`),
    step('α', ['β − θ: góc giữa cánh nách và bụng dưới xà', 'β − θ: angle between the haunch flange and the rafter soffit'], '[b] − [t]', { b: L.beta / RAD, t: L.th / RAD }, L.alpha / RAD, '°', ''),
    step(`F_{${q}r}`, ['M/(d − t_{f}) + N/2: lực cánh dưới xà tại cuối nách, với M tại mặt cột', 'M/(d − t_{f}) + N/2: rafter bottom flange force at the haunch end, with M of the column face'], '[M] / ([d] − [tf]) + [N] / 2', { M: f.M, d: r.d, tf: r.tf, N: Nh }, Fr, 'kN', ''),
    step(`F_{${q}h}`, `max(F_{${q}1}; F_{${q}r}/cosα)`, 'max([F] ; [Fr] / cos([a] · π / 180))', { F: Fface, Fr, a: L.alpha / RAD }, Fh, 'kN', ''),
    step(`R_{${q}}`, `F_{${q}h}·sinα`, '[F] · sin([a] · π / 180)', { F: Fh, a: L.alpha / RAD }, Rt, 'kN', 'J10'),
    step('l_{b}', 't_{hf}/sinα', '[t] / sin([a] · π / 180)', { t: hn.tf, a: L.alpha / RAD }, lbH, 'mm', 'J10.2')]
  const at = (state, vi, en) => ({ ...state, label: [`${vi}: ${state.label[0].toLowerCase()}`, `${en}: ${state.label[1].toLowerCase()}`] })
  const endH = ['Xà tại cuối nách', 'Rafter at the haunch end']
  const turnStates = f.up ? [['turnYield', P.webYielding(r, { lb: lbH })], ['turnCripple', P.webCrippling(r, { lb: lbH })]] : [['turnYield', P.webYielding(r, { lb: lbH })], ['turnFlange', P.flangeBending(r)]]
  if (hn.stiff) stiffened(ctx, 'turnStiff', 'beam', endH, r, { bs: hn.bs, ts: hn.ts, clip: 0, Fy: r.Fy }, { states: turnStates.map(s => s[1]), force: Rt, lead: turn, compression: f.up, width: hn.bf, lb: hn.tf })
  else for (const [id, state] of turnStates) ctx.check(id, 'beam', at(state, ...endH), Rt, turn)

  // ---- column: web at the flanges ----
  const lbOf = (m, free) => m.tv + p.t + (outer(m) ? 2 * wf + Math.min(p.t, free - wf) : wf + Math.min(p.t, free))
  const lbStep = (m, free) => (!outer(m) ? step('l_{b}', ['t_{f}/cos + w + t_{p} + min(t_{p}; e): không có đường hàn ngoài, bản nhô e < w', 't_{f}/cos + w + t_{p} + min(t_{p}; e): no outer fillet, plate projection e < w'], '[tf] + [w] + [tp] + min([tp] ; [e])', { tf: m.tv, w: wf, tp: p.t, e: free }, lbOf(m, free), 'mm', `${DG} Eq. 3-47`) : step('l_{b}', ['t_{f}/cos + 2w + t_{p} + min(t_{p}; e − w): phía ngoài cánh giới hạn bởi phần nhô e của bản', 't_{f}/cos + 2w + t_{p} + min(t_{p}; e − w): the spread outside the flange is limited by the plate projection e'], '[tf] + 2 · [w] + [tp] + min([tp] ; [e] − [w])', { tf: m.tv, w: wf, tp: p.t, e: free }, lbOf(m, free), 'mm', `${DG} Eq. 3-47`))
  const zOf = m => (m === top ? L.zt : L.zc)
  const endOf = m => c.top + zOf(m)
  const endStep = m => given('x', endOf(m), 'mm', 'J10.2', ['khoảng cách từ đỉnh cột đến lực', 'distance from the column top to the force'])
  const colPart = (state, vi, en) => ({ ...state, label: [`Cột: ${state.label[0].toLowerCase()} ${vi}`, `Column: ${state.label[1].toLowerCase()} ${en}`] })
  const yT = colPart(P.webYielding(c, { lb: lbOf(ft, freeOf(ft)), end: endOf(ft) }), 'tại cánh kéo', 'at the tension flange')
  const yC = colPart(P.webYielding(c, { lb: lbOf(fc, freeOf(fc)), end: endOf(fc) }), 'tại cánh nén', 'at the compression flange')
  const cr = colPart(P.webCrippling(c, { lb: lbOf(fc, freeOf(fc)), end: endOf(fc) }), 'tại cánh nén', 'at the compression flange')
  const leadT = [mc, pf, lbStep(ft, freeOf(ft)), endStep(ft)]; const leadC = [...comp, lbStep(fc, freeOf(fc)), endStep(fc)]
  if (c.stiff) {
    const st = { bs: c.bs, ts: c.ts, clip: c.clip, Fy: c.Fys }
    stiffened(ctx, 'stiffTension', 'column', ['Cột tại cánh kéo', 'Column at the tension flange'], c, st, { states: [yT], force: f.Pf, lead: leadT, compression: false, width: ft.bf, lb: ft.tf })
    stiffened(ctx, 'stiffCompression', 'column', ['Cột tại cánh nén', 'Column at the compression flange'], c, st, { states: [yC, cr], force: f.C, lead: leadC, compression: true, width: fc.bf, lb: fc.tf, end: endOf(fc) })
  } else {
    ctx.check('colYieldT', 'column', yT, f.Pf, leadT)
    ctx.check('colYieldC', 'column', yC, f.C, leadC)
    ctx.check('colCripple', 'column', cr, f.C, leadC)
  }

  // ---- column: knee panel zone ----
  const Vpz = Math.max(f.sumT, f.C)
  const vz = [...comp, step(`R_{${q}}`, `max(ΣT; C_{${q}})`, 'max([S] ; [C])', { S: f.sumT, C: f.C }, Vpz, 'kN', `${DG} 3.7.3`)]
  if (c.A > 0) {
    ctx.check('panelZone', 'column', P.panelZone(ctx, c, { P: Math.abs(load.Pc), Ag: c.A, td: c.td }), Vpz, vz)
    const hc = c.d - 2 * c.k
    if (hc / c.tw > 1.1 * Math.sqrt(5 * E / c.Fy)) ctx.check('panelBuckling', 'column', P.webShear({ d: c.d, tw: c.tw, h: hc, Fy: c.Fy }, ['Vùng bụng cột: mất ổn định do cắt, không kể trường kéo và bản ốp', 'Column panel zone: shear buckling, without tension field action or doubler']), Vpz, vz)
  } else ctx.review('panelZone', 'column', ['Vùng bụng cột chịu cắt (panel zone)', 'Column panel zone shear'], ['Cần nhập diện tích cột A_{g}.', 'Enter the column area A_{g}.'])

  // ---- detailing and limits of the method ----
  // Least spacing over all adjacent rows (also across a flange); largest pitch within each group.
  const groupPitch = [L.n > 1 ? L.pu : null, L.nl > 1 ? L.pl : null].filter(v => v !== null)
  if (gaps.length) ctx.rule('pitch', ['Khoảng cách nhỏ nhất giữa hai hàng bu lông liền kề, kể cả qua cánh xà', 'Least spacing of adjacent bolt rows, also across a flange'], pitchMin, 8 / 3 * b.d, 'min', 'J3.3')
  if (groupPitch.length) ctx.rule('pitchMax', ['Bước bu lông lớn nhất trong một nhóm', 'Largest pitch within a group'], Math.max(...groupPitch), Math.min(24 * Math.min(p.t, c.tf), 305), 'max', 'J3.5')
  const faces = L.bounds.slice(1, -1); const clear = Math.min(...L.rows.map(row => Math.min(...faces.map(z => Math.abs(z - row.z)))))
  ctx.rule('clearFlange', ['Tâm bu lông đến mặt cánh gần nhất ≥ w + d_{b} (vòng đệm không chạm đường hàn)', 'Bolt centre to the nearest flange face ≥ w + d_{b} (washer clear of the fillet)'], clear, wf + b.d, 'min', `${DG} 3.7.2(3)`)
  B.boltRules(ctx, b, { gauge: p.g, t: p.t, edges: { ps: [['Bản đầu xà, mép bên', 'End plate, side edge'], (p.b - p.g) / 2], pe: [['Bản đầu xà, mép trên và dưới', 'End plate, top and bottom edges'], edgeP] } })
  ctx.rule('edge-cs', ['Cánh cột, mép bên', 'Column flange, side edge'], (c.bf - p.g) / 2, B.minEdge(b.d), 'min', 'Table J3.4M')
  ctx.rule('edge-ce', ['Cánh cột, mép trên đến hàng bu lông đầu tiên', 'Column flange, top end to the first bolt row'], c.top + first, B.minEdge(b.d), 'min', 'Table J3.4M')
  ctx.rule('edgeMaxC', ['Cánh cột, khoảng cách đến mép gần nhất', 'Column flange, distance to the nearest edge'], Math.min((c.bf - p.g) / 2, c.top + first), Math.min(12 * c.tf, 150), 'max', 'J3.5')
  ctx.rule('gaugeFlange', ['Khoảng cách ngang g không lớn hơn bề rộng cánh xà và cánh nách', 'Gage g within the widths of the rafter and haunch flanges'], p.g, Math.min(r.bf, hn.bf), 'max', `${DG} 3.7.2`)
  ctx.rule('plateWidth', ['Bản đầu xà không hẹp hơn cánh xà và cánh nách', 'End plate at least as wide as the rafter and haunch flanges'], p.b, Math.max(r.bf, hn.bf), 'min', '')
  ctx.rule('axial', ['Mô men quy đổi của lực kéo dọc so với M: T·a/M', 'Moment equivalent of the axial tension over M: T·a/M'], f.M > 0 ? f.Nt * f.a / f.M : f.Nt > 0 ? 999 : 0, 0.5, 'max', `${DG} 3.7.2`, '')

  if (f.asked && !f.plastic && f.rows.length) ctx.note(`Đã chọn phân bố dẻo nhưng có tổ hợp không có hàng bu lông sát cánh kéo (trong phạm vi s = ½√(b_{e}g) của DG39 tính từ mặt cánh); mô hình lực bằng nhau của DG39 không áp dụng, nên tổ hợp đó được tính theo phân bố đàn hồi.`, 'The plastic distribution was chosen, but in a load case the bolt rows are not next to the tension flange (within s = ½√(b_{e}g) of DG39 from the flange faces); the equal-force model of DG39 does not apply there, so that case uses the elastic distribution.')
  // Without a row near the tension flange its force has to travel along the web to the first rows; no check above covers that path.
  if (f.Mc > 0 && f.near > WEB_REACH) ctx.review('tensionFlangeRow', 'plate', ['Đường truyền lực từ cánh kéo đến các hàng bu lông', 'Load path from the tension flange to the bolt rows'],
    ['Không có hàng bu lông nào trong phạm vi 150 mm tính từ cánh kéo: lực cánh kéo chỉ đến được bu lông qua bụng và bản đầu xà, ngoài phạm vi của mô hình này. Cần thêm hàng bu lông cạnh cánh kéo hoặc kiểm tra riêng.', 'No bolt row lies within 150 mm of the tension flange: its force reaches the bolts only through the web and the end plate, which this model does not cover. Add bolt rows at the tension flange or check separately.'])

  ctx.note(f.plastic
    ? 'Mô hình bu lông: bản đầu xà xoay quanh trục cánh nén; chỉ các hàng sát cánh kéo chịu kéo với lực bằng nhau (mô hình bản dày của DG39, Eq. 3-20, cho các cấu hình một hàng ngoài và một hàng trong, hoặc hai hàng trong). Các hàng khác chỉ tính chịu cắt. Lực bẩy được kiểm tra riêng bằng chữ T tương đương.'
    : 'Mô hình bu lông: bản đầu xà xoay quanh trục cánh nén, lực kéo các hàng tỉ lệ với khoảng cách đến trục đó (phân bố đàn hồi, thiên về an toàn cho hàng ngoài cùng). DG39 cho phép phân bố dẻo cho các cấu hình flush và extended của nó; với nhiều hàng như ở nách khung, phân bố đàn hồi được dùng.',
  f.plastic
    ? 'Bolt model: the end plate turns about the centreline of the compression flange; only the rows next to the tension flange carry tension, with equal forces (thick-plate model of DG39, Eq. 3-20, for one outside and one inside row, or two inside rows). The other rows are counted for shear only. Prying is checked separately on tee stubs.'
    : 'Bolt model: the end plate turns about the centreline of the compression flange and the row tensions are proportional to the distance from it (elastic distribution, conservative for the outermost row). DG39 allows a plastic distribution for its own flush and extended configurations; with the many rows of a haunched knee the elastic distribution is used.')
  ctx.note('Bản đầu xà và cánh cột: các bảng đường chảy dẻo của DG39 chỉ áp dụng cho cấu hình của DG39, nên mỗi hàng được kiểm tra như chữ T tương đương có lực bẩy (AISC Manual Part 9) với chiều dài tham gia mỗi phía không quá b; bề rộng bản ở phần nhô không lấy quá b_{e} = b_{f} + max(t_{p}; 25) (DG39 3.7.2(5)); tác dụng tăng cứng của cánh xà, sườn và bản nắp cột không được kể. Kết quả thiên về an toàn.', 'End plate and column flange: the yield-line tables of DG39 hold for its own configurations only, so each row is checked as a tee stub with prying (AISC Manual Part 9) with a tributary length of at most b on each side; the plate projection counts no wider than b_{e} = b_{f} + max(t_{p}; 25) (DG39 3.7.2(5)); the stiffening by the rafter flanges, stiffeners and a column cap plate is not counted. The result is conservative.')
  ctx.note('M, V, N là nội lực tại mặt cột, đã phân tích theo phương vuông góc (N) và song song (V) với bản đầu xà (DG39 3.6, Eq. 3-31 đến 3-33). M dương gây kéo ở cánh trên (phía ngoài góc khung). Lực kéo dọc đặt toàn bộ tại trục đã chọn, nên mô men tăng thêm T·a (DG39 3.5 chia T/2 cho mỗi cánh, Eq. 3-30; T tại trục xà bất lợi hơn khi có nách). Lực nén dọc cộng toàn bộ vào cánh nén và không được dùng để giảm lực kéo bu lông.', 'M, V and N are the forces at the column face, resolved normal (N) and parallel (V) to the end plate (DG39 3.6, Eq. 3-31 to 3-33). Positive M puts the top flange (outside of the knee) in tension. The whole axial tension acts at the chosen axis and adds the moment T·a (DG39 3.5 puts T/2 on each flange, Eq. 3-30; T on the rafter axis is more severe with a haunch). The whole axial compression is added to the compression flange and is not used to relieve the bolt tension.')
  ctx.note('Lực cắt chia đều cho mọi bu lông và bu lông chịu kéo được kiểm tra đồng thời với cắt (J3.7). Đường hàn bụng chịu cắt tính từ giữa chiều cao, hoặc từ 150 mm sau hàng bu lông cuối cùng nằm trong nửa chiều cao phía cánh kéo, đến mặt trong cánh nén (DG39 3.7.2(10)), và được kiểm tra với toàn bộ V; thành phần đứng C·tanβ của lực trong cánh nách nghiêng không được trừ đi. Khi V ngược chiều với thành phần này (tổ hợp đảo chiều), bụng chịu V + C·tanβ: cần kiểm tra riêng.', 'The shear is shared equally by all bolts and the tension bolts are checked for tension with shear (J3.7). The web welds in shear run from mid-depth, or from 150 mm past the last bolt row within the half depth on the tension side, to the inside of the compression flange (DG39 3.7.2(10)), and are checked for the whole of V; the vertical component C·tanβ of the inclined haunch flange force is not deducted. Where V acts against this component (reversed combinations) the web carries V + C·tanβ: check separately.')
  ctx.note('Tại cuối nách, cánh nách đổi hướng một góc α nên bụng xà nhận lực ngang F·sinα (J10.2, J10.3, J10.1). Lực trong cánh nách lấy giá trị lớn hơn của lực tại mặt cột và lực suy từ cánh dưới của xà tại cuối nách, M/(d − t_{f}) + N/2, với M tại mặt cột; đây là cận trên khi mô men giảm dần từ cột ra cuối nách. Nếu mô men tại cuối nách lớn hơn tại mặt cột thì cần kiểm tra riêng. Khi cánh dưới của xà chạy đến bản đầu xà, phần lực nó giữ lại không được trừ. Nếu không đạt, cần sườn bụng xà tại cuối nách. Đường hàn sườn, cánh nách và đường hàn cánh nách vào xà tại cuối nách không được thiết kế ở đây. Mất ổn định ngang của bụng (J10.4) không được kiểm tra: khi cánh dưới của xà chịu nén tại đây, cánh này cần được giằng ngang tại cuối nách, tương ứng với cánh trên.', 'At the end of the haunch the haunch flange turns through the angle α, so the rafter web receives the transverse force F·sinα (J10.2, J10.3, J10.1). The haunch flange force is the larger of that at the column face and that from the rafter bottom flange at the haunch end, M/(d − t_{f}) + N/2, with M of the column face; this is an upper bound where the moment falls from the column to the haunch end. If the moment at the haunch end exceeds that at the column face, check separately. Where the rafter bottom flange runs to the end plate, the part of the force it keeps is not deducted. If a check fails, stiffeners of the rafter web are needed at the haunch end. The stiffener welds, the haunch flange and its weld to the rafter at the haunch end are not designed here. Web sidesway buckling (J10.4) is not checked: where the rafter bottom flange is in compression here, it must be braced laterally at the haunch end, relative to the top flange.')
  ctx.note('Vùng bụng cột tính theo J10.6(a) (chảy dẻo do cắt) và G2.1 khi bụng mảnh; không kể trường kéo (thiên về an toàn; DG39 3.7.3 nêu điều kiện để trường kéo được neo tại các góc của vùng bụng). Nếu không đạt, dùng bản ốp bụng (nhập chiều dày) hoặc sườn chéo; sườn chéo, đường hàn của sườn và bản ốp không được thiết kế ở đây.', 'The column panel zone follows J10.6(a) (shear yielding) and G2.1 for a slender web; tension field action is not counted (conservative; DG39 3.7.3 gives the conditions under which a tension field is anchored at the corners of the panel). If the check fails, use a doubler plate (enter its thickness) or a diagonal stiffener; diagonal stiffeners and the welds of stiffeners and doublers are not designed here.')
  ctx.note('Không gồm: ổn định ngang của cánh nén nách xà và cánh trong cột (cần giằng cánh tại nút), kiểm tra cấu kiện xà, nách và cột, bụng cột mất ổn định do nén J10.5 (chỉ áp dụng khi có hai lực nén đối nhau), cánh dưới của xà trong phạm vi nách (bỏ qua, thiên về an toàn), mỏi và kháng chấn theo AISC 341/358.', 'Not covered: lateral stability of the haunch compression flange and the inner column flange (flange braces are needed at the knee), member checks of the rafter, haunch and column, column web compression buckling J10.5 (it applies to a pair of opposite compressive forces only), the rafter bottom flange within the haunch (neglected, conservative), fatigue, and seismic design to AISC 341/358.')
  return { D: L.D, alpha: L.alpha / RAD, beta: L.beta / RAD, rows: L.rows.length }
}

function figure(i, res, vi) {
  const f = F.canvas(760, 380); const { rafter: r, haunch: hn, column: c, plate: p } = i; const L = layout(i)
  const t = Math.tan(L.th); const xe = hn.L * Math.cos(L.th); const X = xe + Math.max(250, 0.25 * xe)
  const over = Math.max(120, 0.15 * L.D); const ctop = finite(c.top); const up = Math.max(ctop, -L.top) + X * t + 20
  const total = up + L.bottom + over
  const k = Math.min(fit(c.d + p.t + X, total, 430, 310), fit(p.b + 120, total, 170, 310))
  const oy = 30 + up * k
  const v = f.view(85, oy, k); const x0 = c.d + p.t
  // Elevation: column, end plate, rafter with haunch.
  v.rect(0, -ctop, c.d, ctop + L.bottom + over, F.LIGHT); v.rect(0, -ctop, c.tf, ctop + L.bottom + over); v.rect(c.d - c.tf, -ctop, c.tf, ctop + L.bottom + over)
  if (c.stiff) for (const z of [L.zt, L.zc]) v.rect(c.tf, z - finite(c.ts) / 2, c.d - 2 * c.tf, finite(c.ts), F.PLATE)
  v.rect(c.d, L.top, p.t, L.dp, F.PLATE)
  const P2 = (x, z) => [x0 + x, z - x * t]
  v.poly([P2(0, 0), P2(X, 0), P2(X, L.dr), P2(0, L.dr)], F.LIGHT)
  v.poly([P2(0, L.dr), P2(xe, L.dr), [x0, L.D]], F.LIGHT)
  v.poly([[x0, L.D - L.thv], [x0 + xe, L.dr - xe * t - L.thv], P2(xe, L.dr), [x0, L.D]])
  v.poly([P2(0, 0), P2(X, 0), P2(X, L.tft), P2(0, L.tft)])
  v.poly([P2(L.mid ? 0 : xe, L.dr - L.tft), P2(X, L.dr - L.tft), P2(X, L.dr), P2(L.mid ? 0 : xe, L.dr)])
  if (hn.stiff) v.line(...P2(xe, L.tft), ...P2(xe, L.dr - L.tft), F.INK, 2.5)
  for (const row of L.rows) v.line(c.d - c.tf - 9 / k, row.z, x0 + 9 / k, row.z, F.BOLT, 3)
  v.text(c.d / 2, L.bottom + over - 12 / k, vi ? 'Cột' : 'Column'); v.text(x0 + 0.75 * xe, L.dr / 2 - 0.75 * xe * t + 4 / k, vi ? 'Xà' : 'Rafter'); v.text(x0 + 0.3 * xe, L.dr + 0.35 * hn.dh - 0.3 * xe * t, vi ? 'Nách' : 'Haunch')
  v.dimV(-8 / k, 0, L.D, `D = ${show(L.D)}`, -1)
  v.dimH(L.bottom + 14 / k, x0, x0 + xe, `L_{h}cosθ = ${show(xe)}`)
  // d_h at the end-plate face, on the free side of the column web, with extension lines to the plate.
  const xd = c.d - c.tf - 16 / k
  for (const z of [L.dr, L.D]) v.line(xd, z, c.d, z, F.MUTED, 0.6)
  v.dimV(xd, L.dr, L.D, `d_{h} = ${show(hn.dh)}`, -1)
  // Face of the end plate, seen from the rafter.
  const ux = 640; const u = f.view(ux, oy, k)
  u.rect(-p.b / 2, L.top, p.b, L.dp, F.PLATE)
  u.rect(-r.bf / 2, 0, r.bf, L.tft); u.rect(-hn.bf / 2, L.D - L.thv, hn.bf, L.thv)
  if (L.mid) u.rect(-r.bf / 2, L.dr - L.tft, r.bf, L.tft)
  u.rect(-r.tw / 2, L.tft, r.tw, L.dr - L.tft - (L.mid ? L.tft : 0)); u.rect(-hn.tw / 2, L.dr, hn.tw, hn.dh - L.thv)
  for (const row of L.rows) for (const m of [-1, 1]) u.bolt(m * p.g / 2, row.z, i.bolt.d)
  u.dimH(L.top - 12 / k, -p.g / 2, p.g / 2, `g = ${show(p.g)}`, -1)
  u.dimH(L.bottom + 10 / k, -p.b / 2, p.b / 2, `b_{p} = ${show(p.b)}`)
  const firstUp = L.rows.find(row => row.kind === 'up')
  // Row dimensions, their labels kept at least 15 px apart.
  const marks = [...(L.out ? [[-p.pfo, 0, `p_{fo} = ${show(p.pfo)}`]] : []), [L.tft, firstUp.z, `p_{fi} = ${show(p.pfi)}`], ...(L.n > 1 ? [[firstUp.z, firstUp.z + L.pu, `p = ${show(L.pu)}`]] : []), ...(L.nl > 0 ? [[L.D - L.thv - p.pfc, L.D - L.thv, `p_{fc} = ${show(p.pfc)}`]] : [])]
  const xm = ux + p.b / 2 * k + 8; let ym = -Infinity
  marks.forEach(([a, b, label], n) => {
    u.tickLine(xm, oy + a * k, xm, oy + b * k, false)
    ym = Math.max(ym + 15, oy + (a + b) / 2 * k + (n ? 4 : -2)); f.text(xm + 6, ym, label, { 'text-anchor': 'start', fill: F.MUTED })
  })
  if (finite(p.ext) > 0) u.dimV(-p.b / 2 - 10 / k, L.top, 0, show(p.ext), -1)
  if (finite(p.extb) > 0) u.dimV(-p.b / 2 - 10 / k, L.D, L.bottom, show(p.extb), -1)
  u.dimV(-p.b / 2 - 40 / k, L.top, L.bottom, show(L.dp), -1)
  f.text(ux, 14, vi ? 'Mặt bản đầu xà' : 'End-plate face', { fill: F.MUTED })
  f.text(250, 372, `${vi ? 'Bản' : 'Plate'} ${show(p.b)} × ${show(L.dp)} × ${show(p.t)}; ${2 * L.rows.length} M${i.bolt.d} ${i.bolt.grade}; θ = ${show(finite(r.slope))}°, β = ${show(L.beta / RAD)}°`, { fill: F.MUTED })
  return f
}

export const haunchedKnee = {
  id: 'haunched_frame_joint', title: ['Nút khung có nách xà (liên kết xà với cột bằng bản đầu xà)', 'Haunched portal-frame knee joint (rafter to column, end plate)'],
  scope: ['Nút góc khung (đỉnh cột): xà có nách, hàn vào bản đầu xà thẳng đứng và bắt bu lông vào cánh cột, chịu M, V, N tại mặt cột. Gồm: lực kéo các hàng bu lông (phân bố đàn hồi hoặc dẻo), bu lông chịu kéo, cắt và lực bẩy, bản đầu xà và cánh cột theo chữ T tương đương, cánh kéo và cánh nén của xà và nách, đường hàn cánh và bụng, lực ngang tại cuối nách, bụng cột chảy dẻo và bẹp cục bộ có hoặc không có sườn, vùng bụng cột chịu cắt. Không gồm: bảng đường chảy dẻo của DG39, sườn chéo và đường hàn sườn, ổn định ngang của cánh nén, kiểm tra cấu kiện, mỏi, kháng chấn theo AISC 341/358.', 'Knee joint at the top of a column: rafter with a haunch, welded to a vertical end plate bolted to the column flange, under M, V and N at the column face. Covers the tension of the bolt rows (elastic or plastic distribution), bolts in tension, shear and prying, end plate and column flange as tee stubs, tension and compression flanges of the rafter and haunch, flange and web welds, the transverse force at the haunch end, column web local yielding and crippling with or without stiffeners, and the column panel zone. Not covered: the yield-line tables of DG39, diagonal stiffeners and stiffener welds, lateral stability of the compression flange, member checks, fatigue, seismic design to AISC 341/358.'],
  basis: ['AISC 360-10 J2, J3, J4, J10 và Table B4.1a; AISC Design Guide 39 (2023) mục 3.3 đến 3.7; lực bẩy theo AISC Manual Part 9.', 'AISC 360-10 J2, J3, J4, J10 and Table B4.1a; AISC Design Guide 39 (2023) Sections 3.3 to 3.7; prying to AISC Manual Part 9.'],
  sections, loads: [F.LOAD.M, F.LOAD.V, F.LOAD.N, ['Pc', ['Lực nén cột P_{c}', 'Column compression P_{c}'], 'kN']], cases: [{ M: 350, V: 90, N: -30, Pc: 100 }], geometryErrors, run, figure,
}

// ---- 3D model ----
const clean = v => (v === null || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)
/** 3D figure: column, end plate, rafter with haunch, bolts, welds and stiffeners from the entered dimensions (mm). */
export function model3d(input, vi) {
  const i = clean(input); const s = scene(); const { rafter: r, haunch: hn, column: c, plate: p } = i; const L = layout(i)
  const margin = Math.max(300, 0.4 * L.D); const zTop = L.D + margin; const Z = z => zTop - z
  const t = Math.tan(L.th); const tb = Math.tan(L.beta); const x0 = p.t; const xe = hn.L * Math.cos(L.th); const X = xe + Math.max(300, 0.3 * xe)
  column3d(s, c, 0, zTop + c.top)
  if (c.stiff && c.bs > 0 && c.ts > 0) for (const z of [L.zt, L.zc]) for (const m of [-1, 1]) s.box(-c.d + c.tf, m > 0 ? c.tw / 2 : -c.tw / 2 - c.bs, Z(z) - c.ts / 2, c.d - 2 * c.tf, c.bs, c.ts, F.PLATE)
  s.box(0, -p.b / 2, Z(L.bottom), p.t, p.b, L.dp, F.PLATE)
  // Rings are [z, x] pairs: the parts are prisms across the width.
  const at = (x, z) => [Z(z) + x * t, x0 + x]
  const xs = L.mid ? 0 : xe
  prism(s, 'y', [at(0, 0), at(X, 0), at(X, L.tft), at(0, L.tft)], -r.bf / 2, r.bf / 2, F.STEEL)
  prism(s, 'y', [at(xs, L.dr - L.tft), at(X, L.dr - L.tft), at(X, L.dr), at(xs, L.dr)], -r.bf / 2, r.bf / 2, F.STEEL)
  prism(s, 'y', [at(0, L.tft), at(X, L.tft), at(X, L.dr - L.tft), at(0, L.dr - L.tft)], -r.tw / 2, r.tw / 2, F.STEEL)
  // Haunch: the flange runs from the foot of the end plate to the rafter soffit; its upper face meets the soffit at xq.
  const xq = tb - t > 1e-9 ? Math.max(0, (hn.dh - L.thv) / (tb - t)) : 0
  if (xq > 0 && hn.tf > 0) {
    prism(s, 'y', [[Z(L.D), x0], [Z(L.dr) + xe * t, x0 + xe], [Z(L.dr) + xq * t, x0 + xq], [Z(L.D - L.thv), x0]], -hn.bf / 2, hn.bf / 2, F.STEEL)
    if (hn.tw > 0) prism(s, 'y', [[Z(L.dr), x0], [Z(L.dr) + xq * t, x0 + xq], [Z(L.D - L.thv), x0]], -hn.tw / 2, hn.tw / 2, F.STEEL)
  }
  if (hn.stiff && hn.bs > 0 && hn.ts > 0) for (const m of [-1, 1]) prism(s, 'y', [at(xe, L.tft), at(xe + hn.ts, L.tft), at(xe + hn.ts, L.dr - L.tft), at(xe, L.dr - L.tft)], m > 0 ? r.tw / 2 : -r.tw / 2 - hn.bs, m > 0 ? r.tw / 2 + hn.bs : -r.tw / 2, F.PLATE)
  for (const row of L.rows) for (const m of [-1, 1]) bolt3d(s, 'x', m * p.g / 2, Z(row.z), -c.tf, p.t, i.bolt.d)
  for (const z of [0, L.tft]) weld3d(s, [x0, -r.bf / 2, Z(z)], [x0, r.bf / 2, Z(z)])
  for (const z of [L.D - L.thv, L.D]) weld3d(s, [x0, -hn.bf / 2, Z(z)], [x0, hn.bf / 2, Z(z)])
  for (const y of [-r.tw / 2, r.tw / 2]) weld3d(s, [x0, y, Z(L.D - L.thv)], [x0, y, Z(L.tft)])
  s.dim([x0, -p.b / 2, Z(L.bottom)], [x0, -p.b / 2, Z(L.top)], [0, -90, 0], `${show(L.dp)}`)
  s.dim([x0, -p.g / 2, Z(L.top)], [x0, p.g / 2, Z(L.top)], [0, 0, 70], `g = ${show(p.g)}`)
  s.dim([x0, p.b / 2, Z(L.D)], [x0, p.b / 2, Z(0)], [0, 90, 0], `D = ${show(L.D)}`)
  s.dim([x0, -hn.bf / 2, Z(L.D)], [x0 + xe, -hn.bf / 2, Z(L.D)], [0, 0, -70], `L_{h}cosθ = ${show(xe)}`)
  s.legend.push(`${vi ? 'Xà' : 'Rafter'} ${section(r)}, θ = ${show(r.slope)}°`, `${vi ? 'Cột' : 'Column'} ${section(c)}`,
    `${vi ? 'Nách' : 'Haunch'} d_{h} = ${show(hn.dh)}, L_{h} = ${show(hn.L)}; ${vi ? 'cánh' : 'flange'} ${show(hn.bf)} × ${show(hn.tf)}, ${vi ? 'bụng' : 'web'} ${show(hn.tw)}`,
    `${vi ? 'Bản đầu xà' : 'End plate'} ${show(p.b)} × ${show(L.dp)} × ${show(p.t)}`, `${vi ? 'Bu lông' : 'Bolts'}: ${2 * L.rows.length} M${i.bolt.d} ${i.bolt.grade}, ${L.rows.length} ${vi ? 'hàng' : 'rows'}`,
    `${vi ? 'Hàn cánh' : 'Flange welds'}: ${i.flangeW.type === 'CJP' ? 'CJP' : `${vi ? 'góc' : 'fillets'} ${show(i.flangeW.w)}`}; ${vi ? 'hàn bụng' : 'web fillets'} ${show(i.webW.w)}`,
    ...(c.stiff ? [`${vi ? 'Sườn cột' : 'Column stiffeners'} 2 × 2 × ${show(c.bs)} × ${show(c.ts)}`] : []), ...(hn.stiff ? [`${vi ? 'Sườn bụng xà cuối nách' : 'Rafter stiffeners at the haunch end'} 2 × ${show(hn.bs)} × ${show(hn.ts)}`] : []))
  return [{ title: vi ? 'Mô hình 3D của liên kết, mm' : '3D model of the connection, mm', scene: s }]
}
