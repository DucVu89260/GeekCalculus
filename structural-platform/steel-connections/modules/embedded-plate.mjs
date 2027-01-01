/**
 * Embedded (cast-in) steel plate with welded headed studs under an attachment welded to its face.
 * Studs in concrete: ACI 318-19 Chapter 17 (SI form, strength level) with the engine of anchors.mjs.
 * Plate and attachment weld: AISC 360-10 F11, J2 and J4. Units: N, mm, MPa.
 *
 * Axes: x along V, y across, z out of the concrete. The plate face is flush with the concrete surface.
 * M_t = M + V(e + t_p) is the moment at the back of the plate, where the studs take the shear; with M_t > 0 the
 * plate presses on the concrete at its +x side and the rows on the -x side are pulled.
 *
 * Bearing is counted only where the plate can deliver it: within a distance c of the outline of the attachment,
 * c being the cantilever that the plate carries under the design bearing stress (f c^2/2 = available F11 strength
 * per unit width). The bearing length L_e and width B_e of the equilibrium follow from c, so that flexure of the
 * plate at the bearing side is satisfied by the choice of the bearing area and never left out.
 * At the tension side the plate bends about a face of the attachment; the width is the 45 degree spread from the
 * stud that lands on that face (DG1 Section 4.3.2, step 4).
 */
import { given, limit, step } from '../engine/core.mjs'
import * as A from '../engine/anchors.mjs'
import * as W from '../engine/welds.mjs'
import * as P from '../engine/plates.mjs'
import { scene } from '../../standards/wind/scene.mjs'
import * as F from './base.mjs'
import { anchorShear, factorField, groupTension, ratioOf, strengthLevel } from './bases.mjs'
const { num, zero, pick, tick, show, fit } = F

export const STUD_DIAMETERS = [13, 16, 19, 22, 25]
/** Usual head of a welded headed stud: [d_h, t_h] in mm, rounded from the inch sizes of stud catalogues. Editable in the form. */
export const STUD_HEADS = { 13: [25, 7], 16: [32, 7], 19: [32, 10], 22: [35, 10], 25: [41, 13] }
const BEARING_PHI = 0.65
const sum = list => list.reduce((a, b) => a + b, 0)
const comma = (text, vi) => (vi ? text.replace(/(\d)\.(\d)/g, '$1,$2') : text)

/** A hidden field can be empty: it counts as 0 so that no figure holds an invalid number. */
const clean = v => (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) ? 0 : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, clean(w)])) : v)
/** Layout shared by the calculation and the figures. */
function layout(i) {
  const nx = Math.max(1, Math.round(Number(i.nx) || 1)); const ny = Math.max(1, Math.round(Number(i.ny) || 1))
  const sx = nx > 1 && Number.isFinite(i.sx) ? i.sx : 0; const sy = ny > 1 && Number.isFinite(i.sy) ? i.sy : 0
  const xs = Array.from({ length: nx }, (_, q) => (q - (nx - 1) / 2) * sx); const ys = Array.from({ length: ny }, (_, q) => (q - (ny - 1) / 2) * sy)
  const box = i.attach?.kind === 'BOX'; const ax = (i.attach?.a ?? 0) / 2; const by = (box ? i.attach?.b ?? 0 : i.attach?.t ?? 0) / 2
  return { nx, ny, sx, sy, xs, ys, box, ax, by, hx: (nx - 1) * sx / 2, hy: (ny - 1) * sy / 2 }
}
/** Weld lines of the attachment in the plane of the plate: two lines along x for a plate, the outline for a box. */
const weldLines = ({ box, ax, by }) => (box ? [[-ax, -by, ax, -by], [ax, -by, ax, by], [ax, by, -ax, by], [-ax, by, -ax, -by]] : [[-ax, -by, ax, -by], [-ax, by, ax, by]])

/**
 * Tension of the stud rows at strength level. us = positions of the rows measured towards the compression edge,
 * h = half length L_e/2 and B = width B_e of the bearing area, q = design bearing strength per unit length (N/mm).
 * With model STUDS the rows in compression are returned in `c` (positive numbers).
 * Kinds: LOW (bearing only), FREE (no contact, elastic about the centroid), HIGH (bearing block at the edge), NONE (no equilibrium).
 */
export function studTension({ Nu, Mu, us, ny, h, B, fc, model }) {
  const q = BEARING_PHI * 0.85 * fc * B
  const n = us.length * ny; const I = ny * sum(us.map(u => u * u)); const L = 2 * h; const far = Math.max(...us.map(u => -u))
  const elastic = () => us.map(u => Nu / n - (I ? Mu * u / I : 0))
  const centroid = t => step('r_{t,max}', 'N_{u}/n + M_{u}x_{max}/Σx^{2}', '[N] / [n] + [M] · [x] / [I]', { N: Nu, n, M: I ? Mu : 0, x: far, I: I || 1 }, Math.max(...t), 'kN')
  if (model === 'STUDS') { const t = elastic(); return { kind: 'FREE', t: t.map(v => Math.max(0, v)), c: t.map(v => Math.max(0, -v)), Y: 0, fp: 0, steps: [centroid(t)] } }
  if (Nu < 0) {
    const C = -Nu; const small = Mu / C <= h - C / (2 * q)
    if (small || C >= q * L) {
      const e = Math.min(Mu / C, h * 0.999); const Y = L - 2 * e; const fp = C / (B * Y)
      return { kind: 'LOW', t: us.map(() => 0), Y, fp, steps: [step('e', 'M_{u}/|N_{u}|', 'min([M] / [C] ; 0.999 · [h])', { M: Mu, C, h }, e, 'mm', 'DG1 Eq. 4-39'), step('Y', 'L_{e} − 2e', '[L] − 2 · [e]', { L, e }, Y, 'mm', 'DG1 Eq. 4-42'), step('f_{p}', '|N_{u}|/(B_{e}Y)', '[C] / ([B] · [Y])', { C, B, Y }, fp, 'MPa', 'DG1 Eq. 4-44')] }
    }
  }
  if (Nu > 0 && (Mu === 0 || I > 0)) { const t = elastic(); if (Math.min(...t) >= 0) return { kind: 'FREE', t, Y: 0, fp: 0, steps: [centroid(t)] } }
  // Bearing block of length Y at the design bearing strength; stud tension proportional to the distance g from the end of the block.
  const D = h + far
  const at = Y => {
    const g = us.map(u => Math.max(0, h - Y - u)); const S = ny * sum(g.map(v => v * (v + Y / 2))); const G = ny * sum(g)
    const drive = Mu + Nu * (h - Y / 2); const k = S > 0 ? Math.max(0, drive) / S : 0
    return { Y, g, S, G, k, T: k * G, F: S > 0 ? k * G - Nu - q * Y : Infinity }
  }
  const parts = 2000; let low = at(0); let hit = low.F <= 0 ? low : null; let use = Infinity; let best = 0
  for (let p = 1; p < parts; p++) {
    const now = at(D * p / parts); const need = (now.T - Nu) / (q * now.Y)
    if (need < use) { use = need; best = now.Y }
    if (!hit && now.F <= 0) { let a = low.Y; let b = now.Y; for (let it = 0; it < 80; it++) { const c = (a + b) / 2; if (at(c).F > 0) a = c; else b = c } hit = at(b) }
    low = now
  }
  use = Math.max(0, use)
  const ratio = given(['Tỉ số', 'Ratio'], use, '', '', ['min[(ΣT − N_{u})/(q_{max}Y)] trên mọi Y: điều kiện riêng của mô đun, cùng ý nghĩa với DG1 Eq. 4-59 (một hàng neo) nhưng cho nhiều hàng đinh', 'min[(ΣT − N_{u})/(q_{max}Y)] over every Y: the condition of this module, with the meaning of DG1 Eq. 4-59 (one rod row) but for several stud rows'])
  const lead = [step('q_{max}', "0.65·0.85f'_{c}B_{e}", '0.65 · 0.85 · [fc] · [B]', { fc, B }, q, 'N/mm', 'Eq. J8-1'), given('Y_{0}', best, 'mm', '', ['chiều dài ép mặt cho tỉ số nhỏ nhất', 'bearing length of the least ratio'])]
  if (!hit || use > 1 + 1e-9) return { kind: 'NONE', t: us.map(() => 0), Y: 0, fp: 0, use: Math.max(use, 1 + 1e-6), steps: lead, ratio }
  const { Y, g, S, G, k } = hit; const t = g.map(v => k * v); const T = k * G; const C = T - Nu; const gmax = Math.max(...g); const fp = Y > 0 ? C / (B * Y) : 0
  const steps = [given('Y', Y, 'mm', '', ['chiều dài ép mặt, từ cân bằng lực với f_{p} = f_{p,max}', 'bearing length, from force equilibrium with f_{p} = f_{p,max}']),
    given('Σg·d', S, 'mm²', '', ['n_{y}Σg_{j}(g_{j} + Y/2); g_{j} = L_{e}/2 − Y − x_{j} > 0', 'n_{y}Σg_{j}(g_{j} + Y/2); g_{j} = L_{e}/2 − Y − x_{j} > 0']),
    step('κ', '[M_{u} + N_{u}(L_{e}/2 − Y/2)]/Σg·d', 'max(0 ; [M] + [N] · ([h] − [Y] / 2)) / [S]', { M: Mu, N: Nu, h, Y, S }, k, 'N/mm', ''),
    step('r_{t,max}', 'κ·g_{max}', '[k] · [g]', { k, g: gmax }, k * gmax, 'kN'),
    step('T', 'κ·n_{y}Σg_{j}', '[k] · [G]', { k, G }, T, 'kN'),
    step('C', 'T − N_{u}', '[T] − [N]', { T, N: Nu }, C, 'kN'),
    ...(Y > 0 ? [step('f_{p}', "C/(B_{e}Y) = 0.65·0.85f'_{c}", '[C] / ([B] · [Y])', { C, B, Y }, fp, 'MPa', '')] : [])]
  return { kind: 'HIGH', t, Y, fp, use, steps, lead, ratio, best }
}

/**
 * Bearing area that the plate can deliver. c = cantilever carried by the plate under the design bearing stress:
 * f_{p,max}c^2/2 = available flexural strength per unit width (F11.1). Bearing is counted within c of the outline
 * of the attachment and inside the plate. A box wider inside than 2c leaves a strip that does not bear.
 * k brings the strength-level bearing stress of the concrete side back to the level of the method (ASD).
 */
function bearingArea(ctx, i, lay, k) {
  const { plate: p, attach: at, conc } = i; const { box, ax, by } = lay
  const mp = p.Fy * p.t ** 2 / 4; const ma = ctx.available(mp, 0.9); const f = BEARING_PHI * 0.85 * conc.fc / k; const c = Math.sqrt(2 * ma / f)
  const hc = ax + Math.min(c, Math.max(0, p.L / 2 - ax)); const Be = Math.min(p.B, 2 * by + 2 * c) - (box ? Math.max(0, 2 * by - 2 * at.t - 2 * c) : 0)
  const steps = [step('m_{p}', 'F_{y}t_{p}^{2}/4', '[Fy] · [t]^{2} / 4', { Fy: p.Fy, t: p.t }, mp, 'N·mm/mm', 'Eq. F11-1'), ctx.design(mp, 0.9, 'N·mm/mm', 'F11.1', 'm_{p}'),
    step(k === 1 ? 'f_{p,max}' : 'f_{p,max}/k', k === 1 ? "0.65·0.85f'_{c}" : "0.65·0.85f'_{c}/k", '0.65 · 0.85 · [fc] / [k]', { fc: conc.fc, k }, f, 'MPa', 'Eq. J8-1'),
    step('c', [ctx.lrfd ? '√(2φm_{p}/f_{p,max}), phần bản mã vươn ra mà bản chịu được' : '√(2(m_{p}/Ω)/(f_{p,max}/k)), phần bản mã vươn ra mà bản chịu được', ctx.lrfd ? '√(2φm_{p}/f_{p,max}), cantilever that the plate can carry' : '√(2(m_{p}/Ω)/(f_{p,max}/k)), cantilever that the plate can carry'], '√(2 · [m] / [f])', { m: ma, f }, c, 'mm', ''),
    step('L_{e}', 'a + 2·min(c; L_{p}/2 − a/2)', '[a] + 2 · min([c] ; [L] / 2 − [a] / 2)', { a: 2 * ax, c, L: p.L }, 2 * hc, 'mm', ''),
    box ? step('B_{e}', 'min(B_{p}; b + 2c) − max(0; b − 2t_{a} − 2c)', 'min([B] ; [b] + 2 · [c]) − max(0 ; [b] − 2 · [t] − 2 · [c])', { B: p.B, b: 2 * by, c, t: at.t }, Be, 'mm', '') : step('B_{e}', 'min(B_{p}; t_{a} + 2c)', 'min([B] ; [t] + 2 · [c])', { B: p.B, t: 2 * by, c }, Be, 'mm', '')]
  return { c, hc, Be, steps }
}

/**
 * Plate flexure at the studs, pulled or (model STUDS) pushed. The plate bends about a face of the attachment (a side of its outline); the
 * width is the part of the 45° spread from the stud that lands on that face, inside the plate and within half the
 * stud spacing along the face (DG1 4.3.2, step 4). Each stud uses the face that carries it best. Studs whose widths
 * overlap on a face are also checked together on the union of their widths. `lost` = studs whose spread reaches no face.
 */
function studBending(lay, i, forces) {
  const { xs, ys, nx, ny, sx, sy, box, ax, by } = lay; const hx = i.plate.L / 2; const hy = i.plate.B / 2; const wall = box ? i.attach.t : 0
  const faces = new Map(); const lost = []; let worst = null
  const reach = (t, lever, pos, half, plate, s) => {
    if (!(lever > 1e-6)) return null
    const a1 = Math.min(s / 2, pos + plate, pos + half); const a2 = Math.min(s / 2, plate - pos, half - pos); const be = Math.max(0, Math.min(lever, a1) + Math.min(lever, a2))
    return { t, lever, a1, a2, be, lo: pos - Math.min(lever, a1), hi: pos + Math.min(lever, a2), u: be > 1e-6 ? t * lever / be : Infinity }
  }
  for (const [q, x] of xs.entries()) for (const y of ys) {
    const t = forces[q]; if (!(t > 1e-9)) continue
    const dx = Math.abs(x) - ax; const dy = Math.abs(y) - by; const inside = dx <= 1e-9 && dy <= 1e-9
    if (inside && (!box || Math.min(-dx, -dy) <= wall + 1e-9)) continue // directly behind the attachment or a wall of the box
    const options = []
    for (const sg of [-1, 1]) {
      const along = reach(t, inside ? by - sg * y : sg * y - by, x, ax, hx, nx > 1 ? sx : Infinity); if (along) options.push({ ...along, face: `${inside}x${sg}` })
      const across = reach(t, inside ? ax - sg * x : sg * x - ax, y, by, hy, ny > 1 ? sy : Infinity); if (across) options.push({ ...across, face: `${inside}y${sg}` })
    }
    const best = options.filter(o => o.be > 1e-6).sort((a, b) => a.u - b.u || a.lever - b.lever)[0]
    if (!best) { lost.push([x, y]); continue }
    faces.set(best.face, [...(faces.get(best.face) ?? []), best])
    if (!worst || best.u > worst.u) worst = { ...best, M: t * best.lever, count: 1 }
  }
  // Studs whose widths overlap on one face load the same piece of plate: their moments are added on the union of the widths.
  for (const list of faces.values()) {
    let group = null; const close = () => { if (group && group.count > 1 && group.M / group.be > worst.u * (1 + 1e-9)) worst = { ...group, u: group.M / group.be } }
    for (const o of [...list].sort((a, b) => a.lo - b.lo)) {
      if (group && o.lo < group.end - 1e-9) { group.M += o.t * o.lever; group.be += Math.max(0, o.hi - group.end); group.end = Math.max(group.end, o.hi); group.count++; group.t = Math.max(group.t, o.t) } else { close(); group = { M: o.t * o.lever, be: o.be, end: o.hi, count: 1, t: o.t } }
    }
    close()
  }
  return { worst, lost }
}

function run(ctx, raw, load) {
  const i = raw; const { stud, plate: p, attach: at, conc } = i; const lay = layout(i); const { nx, ny, sx, sy, xs, box, ax } = lay; const n = nx * ny; const g = 'anchor'
  const d = Number(stud.d); const futa = Math.min(stud.futa, 1.9 * stud.fya, 860); const r = { d, Ase: Math.PI * d ** 2 / 4, futa, Abrg: Math.PI / 4 * (stud.dh ** 2 - d ** 2) }
  const hef = stud.l - stud.th + p.t; const e = Number.isFinite(i.e) ? i.e : 0; const arm = e + p.t
  const { aci, k, join } = strengthLevel(ctx, i.factor)
  const Mt = load.M + load.V * arm; const side = Mt >= 0 ? 1 : -1; const Mu = k * Math.abs(Mt); const Nu = k * load.N; const us = xs.map(x => side * x)
  const fc = conc.fc; const fixed = { hef, fc: Math.min(fc, A.CAST_FC), cracked: conc.cracked } // 17.3.1: limit for the anchor checks only
  const head = [step('h_{ef}', 'l_{s} − t_{h} + t_{p}', '[l] − [h] + [t]', { l: stud.l, h: stud.th, t: p.t }, hef, 'mm', ''),
    step('M_{t}', 'M + V(e + t_{p})', '[M] + [V] · ([e] + [t])', { M: load.M, V: load.V, e, t: p.t }, Mt, 'kN·m', ''),
    step('N_{u}', k === 1 ? 'N' : 'k·N', '[k] · [N]', { k, N: load.N }, Nu, 'kN'), step('M_{u}', k === 1 ? '|M_{t}|' : 'k·|M_{t}|', '[k] · [M]', { k, M: Math.abs(Mt) }, Mu, 'kN·m')]
  const model = i.model; const area = bearingArea(ctx, i, lay, k)
  if (model === 'STUDS' && Mu > 0 && nx < 2) { ctx.review('moment', g, ['Đinh neo chịu mô men', 'Studs in bending'], ['Mô hình đàn hồi quanh trọng tâm cần ít nhất hai hàng đinh theo phương x. Hãy chọn mô hình bản cứng ép mặt lên bê tông; các kiểm tra còn lại chưa kể mô men này.', 'The elastic model about the centroid needs at least two stud rows along x. Choose the rigid plate bearing on the concrete; the other checks leave this moment out.']) }
  const z = studTension({ Nu, Mu: model === 'STUDS' && nx < 2 ? 0 : Mu, us, ny, h: area.hc, B: area.Be, fc, model })
  const contact = z.kind !== 'FREE'; const lead = [...head, ...(contact ? area.steps : []), ...z.steps]
  // Bearing of the plate on the concrete, over the area that the plate can deliver
  if (z.kind === 'NONE') aci.interaction('equilibrium', 'base', ['Vùng ép mặt của bản mã không đủ để cân bằng mô men', 'Bearing area of the embedded plate too small for moment equilibrium'], z.use, [...head, ...area.steps, ...z.steps, z.ratio], 'DG1 4.3.7')
  if (z.kind === 'HIGH') aci.interaction('equilibrium', 'base', ['Cân bằng mô men với ứng suất ép mặt lớn nhất', 'Moment equilibrium at the maximum bearing stress'], z.use, [...head, ...area.steps, ...z.lead, z.ratio], 'DG1 4.3.7')
  if (z.kind === 'LOW') aci.check('bearing', 'base', limit(['Ép mặt bê tông sau bản mã, trên vùng ép mặt hữu hiệu', 'Concrete bearing behind the plate, on the effective bearing area'], 0.85 * fc, BEARING_PHI, 'MPa', 'J8', [step('f_{p,n}', "0.85f'_{c}", '0.85 · [fc]', { fc }, 0.85 * fc, 'MPa', 'Eq. J8-1')]), z.fp, lead)

  // Studs in tension. Edge a is beyond the pulled rows, edge b beyond the compression side.
  const [cT, cC] = side > 0 ? [i.cx2, i.cx1] : [i.cx1, i.cx2]; const y = { a: i.cy1, n: ny, s: sy, b: i.cy2 }
  const pulled = z.t.map((t, q) => ({ t, u: us[q], x: xs[q] })).filter(k => k.t > 1e-9); let nRatio = 0
  if (pulled.length) {
    const m = pulled.length; const T = ny * sum(pulled.map(k => k.t)); const top = Math.max(...pulled.map(k => k.t)); const mean = sum(pulled.map(k => k.u)) / m
    const eN = Math.abs(ny * sum(pulled.map(k => k.t * k.u)) / T - mean); const x = { a: cT, n: m, s: sx, b: cC + (nx - m) * sx }
    const all = [...lead, given('T_{u}', T, 'kN', '', ['tổng lực kéo của các đinh chịu kéo', 'total tension of the pulled studs']), given('r_{u}', top, 'kN', '', ['lực kéo lớn nhất của một đinh', 'largest tension of one stud'])]
    aci.check('studTension', g, A.steelTension(r, ['Thân đinh chịu kéo, một đinh', 'Stud steel in tension, one stud'], stud.ductile === false ? 0.65 : 0.75), top, [...all, step('A_{se,N}', 'πd_{a}^{2}/4', 'π · [d]^{2} / 4', { d }, r.Ase, 'mm²', 'ACI 318-19 17.6.1.2'),
      step('f_{uta}', 'min(f_{uta}; 1.9f_{ya}; 860)', 'min([f] ; 1.9 · [y] ; 860)', { f: stud.futa, y: stud.fya }, futa, 'MPa', 'ACI 318-19 17.6.1.2')])
    groupTension(aci, 'breakout', { x, y, T, Tmax: top, e: eN, critical: 3 * hef, lead: [...all, given("e'_{N}", eN, 'mm', 'ACI 318-19 17.6.2.3', ['từ hợp lực kéo đến trọng tâm các đinh chịu kéo', 'tension resultant to the centroid of the pulled studs'])] }, (p, q, ec) => A.breakoutTension({ x: p, y: q, ...fixed, e: ec }))
    const po = A.pullout({ r, fc: fixed.fc, cracked: conc.cracked }, ['Kéo tuột mũ đinh, một đinh', 'Pullout of the stud head, one stud'])
    aci.check('pullout', g, { ...po, steps: [step('A_{brg}', 'π(d_{h}^{2} − d_{a}^{2})/4', 'π · ([D]^{2} − [d]^{2}) / 4', { D: stud.dh, d }, r.Abrg, 'mm²', ''), ...po.steps.slice(1)] }, top, all)
    const cx = Math.min(x.a, x.b); const cy = Math.min(y.a, y.b)
    const b1 = A.blowout({ r, fc: fixed.fc, hef, ca1: cx, n: ny, s: sy, ca2: cy }, ['Bê tông vỡ mặt bên cạnh mũ đinh, mép vuông góc x', 'Side-face blowout, edge across x']); if (b1) aci.check('blowout', g, b1, b1.one ? top : Math.min(T, ny * top), all)
    const b2 = A.blowout({ r, fc: fixed.fc, hef, ca1: cy, n: m, s: sx, ca2: cx }, ['Bê tông vỡ mặt bên cạnh mũ đinh, mép bên', 'Side-face blowout, side edge']); if (b2) aci.check('blowoutSide', g, b2, b2.one ? top : Math.min(T, sum(pulled.map(k => k.t))), all)
    nRatio = Math.max(...['studTension', 'breakout', 'pullout', 'blowout', 'blowoutSide'].map(id => ratioOf(aci, id)))
  }
  // Studs in shear: welded to a common plate, so the row farthest from the edge carries the whole shear in breakout.
  const V = Math.abs(load.V); const Vu = k * V; let vRatio = 0
  if (V > 0) {
    const [cF, cB] = load.V > 0 ? [i.cx1, i.cx2] : [i.cx2, i.cx1]; const leadV = [given('V', V, 'kN'), ...(k === 1 ? [] : [step('V_{u}', 'k·V', '[k] · [V]', { k, V }, Vu, 'kN')])]
    const steel = limit(['Thân đinh hàn chịu cắt, một đinh', 'Welded stud steel in shear, one stud'], r.Ase * futa, stud.ductile === false ? 0.6 : 0.65, 'kN', 'ACI 318-19 17.7.1', [step('f_{uta}', 'min(f_{uta}; 1.9f_{ya}; 860)', 'min([f] ; 1.9 · [y] ; 860)', { f: stud.futa, y: stud.fya }, futa, 'MPa', 'ACI 318-19 17.7.1.2'), step('V_{sa}', 'A_{se,V}f_{uta}', '[A] · [f]', { A: r.Ase, f: futa }, r.Ase * futa, 'kN', 'ACI 318-19 Eq. 17.7.1.2a')])
    vRatio = anchorShear(aci, { r, x: { a: cF, n: nx, s: sx, b: cB }, y, hef, conc: { ...conc, fc: fixed.fc }, V: Vu, lead: leadV, steel, welded: true })()
  }
  A.anchorInteraction(aci, g, nRatio, vRatio); join()

  // Model STUDS: the rows in compression. The steel is checked at the level of the method; the concrete is left to the engineer.
  const pushed = Math.max(0, ...(z.c ?? [])) / k
  if (pushed > 1e-9) {
    ctx.check('studCompression', g, limit(['Thân đinh chịu nén, một đinh', 'Stud shank in compression, one stud'], stud.fya * r.Ase, 0.9, 'kN', 'J4.4', [step('P_{n}', 'f_{ya}A_{se}', '[f] · [A]', { f: stud.fya, A: r.Ase }, stud.fya * r.Ase, 'kN', 'Eq. J4-6')]), pushed, [...head, ...z.steps,
      step('r_{c}', k === 1 ? '|N/n − M_{t}x_{max}/Σx^{2}|' : '|N_{u}/n − M_{u}x_{max}/Σx^{2}|/k', '[r] / [k]', { r: pushed * k, k }, pushed, 'kN', '')])
    ctx.review('studBearing', g, ['Bê tông dưới mũ các đinh chịu nén', 'Concrete under the heads of the studs in compression'], ['Mô hình đàn hồi quanh trọng tâm giao lực nén cho các đinh. ACI 318-19 Chương 17 không có kiểm tra cho neo chịu nén: ép mặt dưới mũ đinh và chọc thủng phần bê tông còn lại sau mũ đinh (h_{a} − t_{p} − l_{s}) phải được kiểm tra riêng, hoặc chọn mô hình bản cứng ép mặt lên bê tông.', 'The elastic model about the centroid puts compression into the studs. ACI 318-19 Chapter 17 has no check for anchors in compression: bearing under the stud heads and punching of the concrete left behind the heads (h_{a} − t_{p} − l_{s}) have to be checked separately, or the rigid plate bearing on the concrete chosen.'])
  }

  // Plate, at the level of the method (ASD forces are not raised).
  // Studs in compression (model STUDS) bend the plate about the same faces, in the other direction.
  for (const [id, forces, kv, ke] of [['plateTension', z.t, 'kéo', 'tension'], ['plateCompression', z.c ?? [], 'nén', 'compression']]) {
    if (!forces.some(t => t > 1e-9)) continue
    const { worst, lost } = studBending(lay, i, forces.map(t => t / k)); const en = ke === 'tension' ? 'pulled' : 'pushed'
    const force = v => (k === 1 ? given('r_{t}', v, 'kN', '', [`lực ${kv} của đinh đang xét`, `${ke} of the stud considered`]) : step('r_{t}', 'r_{u}/k', '[r] / [k]', { r: v * k, k }, v, 'kN'))
    if (worst) ctx.check(id, 'plate', P.plateFlexure({ t: worst.be, d: p.t, Fy: p.Fy }, [`Bản mã chịu uốn giữa đinh chịu ${kv} và chi tiết hàn`, `Plate flexure between a ${en} stud and the attachment`]), worst.M, worst.count > 1
      ? [force(worst.t), given('ΣM_{pl}', worst.M, 'kN·m', 'DG1 4.3.2', [`tổng r_{t}·m của ${worst.count} đinh uốn quanh cùng một mặt của chi tiết hàn`, `sum of r_{t}·m of the ${worst.count} studs bending about the same face of the attachment`]), given('b_{e}', worst.be, 'mm', 'DG1 4.3.2', ['hợp các bề rộng phân bố 45° của các đinh đó trên mặt chi tiết hàn', 'union of the 45° widths of those studs on the face of the attachment'])]
      : [force(worst.t), given('m', worst.lever, 'mm', 'DG1 4.3.2', ['từ tâm đinh đến mặt chi tiết hàn mà bản mã uốn quanh', 'stud centre to the face of the attachment about which the plate bends']),
        given('a_{1}', worst.a1, 'mm', '', ['về một phía dọc theo mặt đó: nhỏ nhất của khoảng đến đầu mặt chi tiết hàn, đến mép bản mã và s/2', 'to one side along that face: least of the distance to the end of the face, to the plate edge and s/2']), given('a_{2}', worst.a2, 'mm', '', ['về phía kia', 'to the other side']),
        step('b_{e}', 'max(0; min(m; a_{1}) + min(m; a_{2}))', 'max(0 ; min([m] ; [a]) + min([m] ; [b]))', { m: worst.lever, a: worst.a1, b: worst.a2 }, worst.be, 'mm', 'DG1 4.3.2'),
        step('M_{pl}', 'r_{t}·m', '[r] · [m]', { r: worst.t, m: worst.lever }, worst.M, 'kN·m', 'DG1 4.3.2')])
    else if (!lost.length) ctx.note(`Các đinh chịu ${kv} nằm ngay sau chi tiết hàn: lực ${kv} truyền thẳng, không kiểm tra uốn bản mã phía ${kv}.`, `The ${en} studs lie directly behind the attachment: the ${ke} passes straight through and plate flexure at the ${ke} side is not checked.`)
    if (lost.length) ctx.review(id === 'plateTension' ? 'plateReach' : 'plateReachCompression', 'plate', ['Bản mã chịu uốn tại đinh nằm ngoài phạm vi 45° của chi tiết hàn', 'Plate flexure at studs outside the 45° reach of the attachment'], [`Có ${lost.length} đinh chịu ${kv} mà phân bố 45° từ tâm đinh không chạm mặt nào của chi tiết hàn (đinh nằm chéo ngoài góc hoặc ngoài đầu chi tiết). Cách tính theo bề rộng 45° của DG1 mục 4.3.2 không dùng được: cần phân tích đường chảy dẻo, hoặc kéo dài chi tiết hàn, hoặc dời đinh.`, `${lost.length} ${en} stud(s) have a 45° spread that reaches no face of the attachment (stud diagonally beyond a corner or beyond the end). The 45° width of DG1 Section 4.3.2 does not apply: a yield line analysis is needed, or a longer attachment, or other stud positions.`])
  }
  // Weld of the attachment: elastic method, moment at the plate face.
  const Mw = load.M + load.V * e; const w = W.elasticWeld(weldLines(lay), { Px: load.V, Pz: load.N, My: Mw }); const sides = box ? 1 : 2
  const weldLead = [step('M_{w}', 'M + V·e', '[M] + [V] · [e]', { M: load.M, V: load.V, e }, Mw, 'kN·m', ''), given('I_{y}', w.group.Iy, 'mm³', 'AISC Manual Part 8', ['của nhóm đường hàn, chiều dày đơn vị', 'of the weld lines, unit thickness']),
    step('f_{x}', 'V/L_{w}', '[V] / [L]', { V: load.V, L: w.group.L }, w.fx, 'N/mm'), step('f_{z}', 'N/L_{w} + M_{w}c/I_{y}', '[N] / [L] + [M] · [c] / [I]', { N: load.N, L: w.group.L, M: Mw, c: w.x - w.group.x, I: w.group.Iy }, w.fz, 'N/mm'), ...W.elasticSteps(w)]
  ctx.check('weld', 'welds', W.filletUnit({ w: at.w, Fexx: i.weld.Fexx }, ['Hàn góc chi tiết vào bản mã, phương pháp đàn hồi', 'Attachment to plate fillets, elastic method']), w.f, weldLead)
  ctx.check('weldBase', 'welds', W.weldBase({ t: at.t, Fu: at.Fu, L: 1 }, ['Thép chi tiết cạnh đường hàn: phá hoại do cắt, trên đơn vị chiều dài', 'Attachment at the weld: shear rupture, per unit length']), sides * w.f, [step('r', 'n_{w}·f_{r}', '[n] · [f]', { n: sides, f: w.f }, sides * w.f, 'N/mm')])
  W.filletRules(ctx, 'weld', ['Hàn chi tiết', 'Attachment weld'], { w: at.w, thinner: Math.min(at.t, p.t), length: 2 * ax })

  // Detailing
  if (nx > 1 || ny > 1) ctx.rule('spacing', ['Khoảng cách đinh ≥ 4d_{a}', 'Stud spacing ≥ 4d_{a}'], Math.min(nx > 1 ? sx : Infinity, ny > 1 ? sy : Infinity), 4 * d, 'min', 'ACI 318-19 17.9.2')
  ctx.rule('studWeld', ['Đường kính đinh ≤ 2,5t_{p}', 'Stud diameter ≤ 2.5t_{p}'], d, 2.5 * p.t, 'max', 'I8.1')
  ctx.rule('embed', ['Bản mã và đinh nằm trong chiều dày cấu kiện: t_{p} + l_{s} ≤ h_{a}', 'Plate and stud within the member thickness: t_{p} + l_{s} ≤ h_{a}'], p.t + stud.l, conc.h, 'max', '')
  ctx.rule('fcMin', ["f'_{c} ≥ 17 MPa", "f'_{c} ≥ 17 MPa"], fc, 17, 'min', 'ACI 318-19 19.2.1.1', 'MPa')
  if (futa < stud.futa) ctx.note(comma(`f_{uta} dùng trong tính toán giảm còn ${Math.round(futa)} MPa: không quá 1.9f_{ya} và 860 MPa (ACI 318-19 17.6.1.2, 17.7.1.2).`, true), `f_{uta} in the calculation is reduced to ${Math.round(futa)} MPa: not above 1.9f_{ya} and 860 MPa (ACI 318-19 17.6.1.2, 17.7.1.2).`)
  if (fc > A.CAST_FC) ctx.note("f'_{c} lấy bằng 68,9 MPa (10 000 psi) trong các kiểm tra neo (ACI 318-19 17.3.1).", "f'_{c} is taken as 68.9 MPa (10 000 psi) in the anchor checks (ACI 318-19 17.3.1).")
  if (model !== 'STUDS' && pulled.length && contact) ctx.note('ACI 318-19 17.2.1 yêu cầu phân tích đàn hồi khi bê tông khống chế. Khối ép mặt đều của DG1 là cách lý tưởng hóa khác và có thể cho lực kéo đinh thấp hơn (khoảng 7 % ở số liệu mặc định); độ cứng của bản mã do người thiết kế xác nhận.', 'ACI 318-19 17.2.1 asks for elastic analysis where concrete governs. The uniform bearing block of DG1 is a different idealisation and can give a lower stud tension (about 7 % for the default data); the designer confirms the stiffness of the plate.')
  if (model === 'STUDS') ctx.note(comma('Mô hình đàn hồi quanh trọng tâm nhóm đinh: các hàng đinh phía nén chịu nén, bản mã không tì lên bê tông. Thân đinh chịu nén được kiểm tra theo AISC 360-10 J4.4 với f_{ya}A_{se} (đinh nằm trong bê tông nên không mất ổn định); bê tông dưới mũ đinh chịu nén không có trong ACI 318-19 Chương 17 và được nêu là mục cần xem xét.', true), 'Elastic model about the centroid of the studs: the rows at the compression side carry compression and the plate does not bear on the concrete. The stud shank in compression is checked with f_{ya}A_{se} after AISC 360-10 J4.4 (the stud is held by the concrete, so it does not buckle); the concrete under the heads of the studs in compression is outside ACI 318-19 Chapter 17 and is raised as an item for review.')
  else {
    ctx.note(comma('Mô hình bản cứng: phần nén tì lên bê tông ở phía nén của vùng ép mặt hữu hiệu với ứng suất đều 0.65·0.85f\'_{c} trên chiều dài Y (cách của DG1 mục 4.3.7 và 4.3.8, mở rộng cho nhiều hàng đinh); lực kéo của đinh tỉ lệ với khoảng cách đến cuối vùng ép mặt. Khi mọi hàng đinh đều chịu kéo thì bản không tì lên bê tông và lực phân bố đàn hồi quanh trọng tâm nhóm đinh. Không kể tăng cường độ ép mặt do √(A_{2}/A_{1}).', true), 'Rigid plate model: compression bears on the concrete at the compression side of the effective bearing area with a uniform stress of 0.65·0.85f\'_{c} over a length Y (the method of DG1 Sections 4.3.7 and 4.3.8, extended to several stud rows); stud tension is proportional to the distance from the end of the bearing block. When every row is in tension the plate does not bear and the forces are elastic about the centroid of the studs. The bearing increase √(A_{2}/A_{1}) is not used.')
    ctx.note('Vùng ép mặt hữu hiệu: chỉ kể ép mặt trong phạm vi c quanh đường bao chi tiết hàn (chiều dài L_{e}, bề rộng B_{e}), với c là phần vươn mà bản mã chịu được dưới ứng suất ép mặt tính toán, f_{p,max}c^{2}/2 = cường độ uốn khả dụng của bản trên đơn vị bề rộng (AISC 360-10 F11.1, mô men theo dạng DG1 Eq. 4-47). Nhờ vậy bản mã phía ép mặt thỏa điều kiện uốn theo cả hai phương mà không cần kiểm tra riêng; với cùng mô men M_{t}, bản mỏng hơn cho vùng ép mặt nhỏ hơn và lực kéo đinh lớn hơn. Vùng ép mặt lấy theo hình chữ nhật quanh chi tiết hàn, kể cả phần vươn c ngoài đầu chi tiết; với hộp có lòng rộng hơn 2c, dải giữa không được kể. Đây là cách tính từ nguyên lý cơ bản, không phải công thức của DG1.', 'Effective bearing area: bearing is counted only within a distance c of the outline of the attachment (length L_{e}, width B_{e}), c being the cantilever that the plate carries under the design bearing stress, f_{p,max}c^{2}/2 = available flexural strength of the plate per unit width (AISC 360-10 F11.1, moment in the form of DG1 Eq. 4-47). Plate flexure at the bearing side is therefore satisfied in both directions without a separate check; for the same moment M_{t} a thinner plate gives a smaller bearing area and larger stud tension. The area is the rectangle around the attachment, the reach c beyond its ends included; in a box wider inside than 2c the middle strip is left out. This is a first-principles rule, not a formula of DG1.')
  }
  ctx.note('Bản mã phía kéo: bản uốn quanh một mặt của chi tiết hàn; bề rộng hữu hiệu là phần phân bố 45° từ tâm đinh rơi trên mặt đó, trong phạm vi bản mã và nửa khoảng cách đinh (DG1 mục 4.3.2, bước 4). Phần phân bố vượt ra ngoài đầu mặt chi tiết hàn không được kể. Đinh chịu nén (mô hình đàn hồi) được kiểm tra cùng cách. Mỗi đinh dùng mặt chịu tốt nhất; các đinh chung một mặt còn được kiểm tra chung. Đây là cách tính thiên về an toàn; phân tích đường chảy dẻo có thể cho kết quả cao hơn.', 'Plate at the tension side: the plate bends about a face of the attachment; the effective width is the part of the 45° spread from the stud centre that lands on that face, inside the plate and within half the stud spacing (DG1 Section 4.3.2, step 4). Spread that falls beyond the end of the face is not counted. Studs in compression (elastic model) are checked in the same way. Each stud uses the face that carries it best; studs sharing a face are also checked together. The rule is conservative; a yield line analysis may show more.')
  ctx.note('Đinh hàn vào bản chung: khi tính bê tông vỡ do cắt, hàng đinh xa mép chịu toàn bộ lực cắt (ACI 318-19 17.7.2.1.4, R17.7.2.1); dãy đinh xa mép bên cũng tính như vậy theo cùng lập luận. Thép của mọi đinh chỉ cùng chịu cắt khi khoảng cách nhỏ hơn 0,6c_{a1,1}, nếu không thì một hàng chịu toàn bộ (17.7.1.1). Cường độ cắt cơ sở V_{b} lấy như neo thường, không dùng mức tăng cho đinh hàn liên tục vào bản thép (ACI 318-19 17.7.2.2.2), thiên về an toàn. Lực cắt do mặt đầu bản mã tì lên bê tông và ma sát không được kể.', 'Studs welded to a common plate: in shear breakout the row farthest from the edge carries the whole shear (ACI 318-19 17.7.2.1.4, R17.7.2.1), and so does the line farthest from a side edge, by the same reasoning. The steel of every stud shares the shear only where the spacing is below 0.6c_{a1,1}; otherwise one row takes it (17.7.1.1). The basic strength V_{b} is that of ordinary anchors; the increase for studs continuously welded to a steel attachment (ACI 318-19 17.7.2.2.2) is not used, on the safe side. Shear carried by the plate edge bearing on the concrete and by friction is ignored.')
  ctx.note(comma(`${stud.ductile === false ? 'Thép đinh coi là không dẻo (φ = 0.65 kéo, 0.60 cắt)' : 'Thép đinh coi là dẻo (φ = 0.75 kéo, 0.65 cắt): chứng chỉ phải cho độ giãn dài ít nhất 14 % và độ thắt tiết diện ít nhất 30 % (ACI 318-19 2.3)'}, f_{uta} dùng trong tính toán không quá 1.9f_{ya} và 860 MPa (ACI 318-19 17.6.1.2); bê tông thường (λ_{a} = 1), hệ số φ = 0.70 khi không có cốt thép bổ sung. Mối hàn đinh vào bản mã phải phát huy hết cường độ thân đinh (hàn hồ quang đinh theo AWS D1.1). Mặt bản mã phẳng với mặt bê tông.`, true), `${stud.ductile === false ? 'Stud steel is taken as not ductile (φ = 0.65 in tension, 0.60 in shear)' : 'Stud steel is taken as ductile (φ = 0.75 in tension, 0.65 in shear): the certificate must show an elongation of at least 14 % and a reduction of area of at least 30 % (ACI 318-19 2.3)'}, with f_{uta} in the calculation not above 1.9f_{ya} and 860 MPa (ACI 318-19 17.6.1.2); normalweight concrete (λ_{a} = 1), φ = 0.70 without supplementary reinforcement. The stud weld must develop the shank (arc stud welding to AWS D1.1). The plate face is flush with the concrete surface.`)
  ctx.note('Chưa kiểm tra: động đất (ACI 318-19 17.10), tải mỏi chu kỳ lớn và va đập (17.1.4), hình dạng mũ đinh (phải được chứng minh đạt 1,4N_{p} trong bê tông không nứt, 17.1.2), neo hoặc bản mã khác ở gần hơn 3h_{ef} khi kéo hoặc 3c_{a1} khi cắt (17.2.1.1), cốt thép neo, chẻ tách bê tông và lớp bê tông bảo vệ, bản thân chi tiết hàn vào bản mã, lực cắt theo phương y, mô men quanh x và xoắn, phân tích đường chảy dẻo của bản mã (thay bằng vùng ép mặt hữu hiệu và bề rộng 45° nêu trên), phần bản mã bên trong hộp.', 'Not checked: seismic design (ACI 318-19 17.10), high-cycle fatigue and impact (17.1.4), the stud head geometry (to be shown to reach 1.4N_{p} in uncracked concrete, 17.1.2), other anchors or plates closer than 3h_{ef} in tension or 3c_{a1} in shear (17.2.1.1), anchor reinforcement, concrete splitting and cover, the attachment itself, shear along y, moment about x and torsion, yield line analysis of the plate (replaced by the effective bearing area and the 45° width above), the plate inside a box attachment.')
  return { Y: z.Y, kind: z.kind, side, hef, hc: area.hc, Be: area.Be, c: area.c }
}

function geometryErrors(raw) {
  const i = clean(raw); const { nx, ny, sx, sy, box } = layout(i); const { plate: p, stud, attach: at } = i; const out = []
  const ex = (p.L - (nx - 1) * sx) / 2; const ey = (p.B - (ny - 1) * sy) / 2
  if (ex < stud.dh / 2) out.push(nx > 1 ? 'sx' : 'plate.L')
  if (ey < stud.dh / 2) out.push(ny > 1 ? 'sy' : 'plate.B')
  if (stud.dh <= Number(stud.d)) out.push('stud.dh')
  if (stud.l <= stud.th) out.push('stud.l')
  if (at.a > p.L) out.push('attach.a')
  if (box && at.b > p.B) out.push('attach.b')
  if (box ? 2 * at.t > Math.min(at.a, at.b) : at.t > p.B) out.push('attach.t')
  // The plate lies inside the concrete face.
  for (const [key, edge] of [['cx1', ex], ['cx2', ex], ['cy1', ey], ['cy2', ey]]) if (i[key] < edge) out.push(key)
  return out
}

function figure(raw, result, vi) {
  const i = clean(raw); const f = F.canvas(760, 390); const lay = layout(i); const { nx, ny, sx, sy, xs, ys, box, ax, by, hx, hy } = lay; const { plate: p, stud, attach: at, conc } = i; const d = Number(stud.d) || 0
  // Plan: x to the right, c_y1 at the top. Far concrete edges are cut at one plate size beyond the plate.
  const cap = Math.max(p.L, p.B, 1); const reach = (c, half, own) => Math.min(c + half, own / 2 + cap)
  const X = [-reach(i.cx2, hx, p.L), reach(i.cx1, hx, p.L)]; const Y = [-reach(i.cy1, hy, p.B), reach(i.cy2, hy, p.B)]
  const cutAny = X[1] < i.cx1 + hx - 1e-6 || -X[0] < i.cx2 + hx - 1e-6 || -Y[0] < i.cy1 + hy - 1e-6 || Y[1] < i.cy2 + hy - 1e-6
  const k = fit(Math.max(X[1] - X[0], 1), Math.max(Y[1] - Y[0], 1), 330, 255); const v = f.view(40 - X[0] * k, 45 - Y[0] * k, k)
  v.rect(X[0], Y[0], X[1] - X[0], Y[1] - Y[0], F.CONCRETE); v.rect(-p.L / 2, -p.B / 2, p.L, p.B, F.PLATE)
  if (box) { v.rect(-ax, -by, 2 * ax, 2 * by, F.STEEL); v.rect(-ax + at.t, -by + at.t, Math.max(2 * ax - 2 * at.t, 0), Math.max(2 * by - 2 * at.t, 0), F.PLATE) } else v.rect(-ax, -by, 2 * ax, 2 * by, F.STEEL)
  for (const [a, b, c, e] of weldLines(lay)) v.line(a, b, c, e, F.WELD, 2)
  for (const x of xs) for (const y of ys) { v.circle(x, y, stud.dh / 2, F.LIGHT); v.bolt(x, y, d) }
  v.dimH(-p.B / 2 - 14 / k, -p.L / 2, p.L / 2, `Lp = ${show(p.L)}`, -1); v.dimV(-p.L / 2 - 10 / k, -p.B / 2, p.B / 2, `Bp = ${show(p.B)}`, -1)
  if (nx > 1) v.dimH(p.B / 2 + 8 / k, xs[0], xs[1], `sx = ${show(sx)}`)
  if (ny > 1) v.dimV(p.L / 2 + 8 / k, ys[0], ys[1], `sy = ${show(sy)}`)
  v.dimH(Y[1] + 8 / k, hx, X[1], `cx1 = ${show(i.cx1)}`); v.dimH(Y[1] + 8 / k, X[0], -hx, `cx2 = ${show(i.cx2)}`)
  v.text(X[1], Y[0] - 6 / k, `cy1 = ${show(i.cy1)}, cy2 = ${show(i.cy2)}`, { 'text-anchor': 'end', fill: F.MUTED })
  f.text(205, 372, vi ? `Mặt bằng, V dương hướng sang phải${cutAny ? ' (mép bê tông xa được cắt bớt)' : ''}` : `Plan, positive V acts to the right${cutAny ? ' (far concrete edges cut)' : ''}`)
  // Section along x: concrete below, attachment above.
  const e = i.e; const up = Math.max(1.5 * e, 0.4 * p.L, 60); const depth = Math.max(Math.min(conc.h, Math.max(1.6 * (stud.l + p.t), 200)), p.t + 1); const wide = Math.min(X[1] - X[0], 1.7 * p.L); const half = wide / 2
  const K = fit(wide, up + depth, 260, 285); const s = f.view(600, 42 + up * K, K); const hef = stud.l - stud.th + p.t
  s.rect(-half, 0, wide, depth, F.CONCRETE); s.rect(-p.L / 2, 0, p.L, p.t, F.PLATE); s.rect(-ax, -up, 2 * ax, up, F.STEEL)
  for (const x of xs) { s.rect(x - d / 2, p.t, d, Math.max(stud.l - stud.th, 0), F.BOLT); s.rect(x - stud.dh / 2, p.t + Math.max(stud.l - stud.th, 0), stud.dh, stud.th, F.BOLT) }
  if (box) { for (const m of [-1, 1]) s.line(m * ax, 0, m * (ax + at.w), 0, F.WELD, 3) } else s.line(-ax, 0, ax, 0, F.WELD, 3)
  if (e > 0) { s.line(-ax - 40 / K, -e, ax + 12 / K, -e, '#1d4ed8', 2); s.poly([[ax + 12 / K, -e], [ax + 2 / K, -e - 4 / K], [ax + 2 / K, -e + 4 / K]], '#1d4ed8'); s.text(-ax - 48 / K, -e + 4 / K, 'V', { fill: '#1d4ed8' }); s.dimV(ax + 22 / K, -e, 0, `e = ${show(e)}`) }
  s.dimV(-half - 6 / K, 0, Math.min(hef, depth), `hef = ${show(hef)}`, -1)
  if (result?.geometry?.Y > 0) { const sd = result.geometry.side ?? 1; const hc = Math.min(Number.isFinite(result.geometry.hc) ? result.geometry.hc : p.L / 2, p.L / 2); const Yb = Math.min(result.geometry.Y, 2 * hc); s.rect(sd > 0 ? hc - Yb : -hc, p.t, Yb, 4 / K, '#d9a441') }
  f.text(590, 352, `${nx} × ${ny} ${vi ? 'đinh' : nx * ny === 1 ? 'stud' : 'studs'} d = ${show(d)}, ls = ${show(stud.l)}; ${vi ? 'bản' : 'plate'} ${show(p.L)} × ${show(p.B)} × ${show(p.t)}`)
  f.text(590, 372, vi ? `Mặt cắt dọc x, ha = ${show(conc.h)}${depth < conc.h ? ' (cắt bớt)' : ''}` : `Section along x, ha = ${show(conc.h)}${depth < conc.h ? ' (cut)' : ''}`)
  return f
}

// ---- 3D model: x along V, y across, z out of the concrete; the plate face is at z = 0 ----
const LOAD_BLUE = '#1d4ed8'
const ring = (x, y, D, n = 8) => Array.from({ length: n }, (_, k) => [x + D / 2 * Math.cos(2 * Math.PI * (k + 0.5) / n), y + D / 2 * Math.sin(2 * Math.PI * (k + 0.5) / n)])
/** Upright prism of the outline between z0 and z1. */
function upright(s, outline, z0, z1, fill) {
  const m = outline.length; s.face(outline.map(([x, y]) => [x, y, z0]), fill, { edge: false }); s.face(outline.map(([x, y]) => [x, y, z1]), fill, { edge: false })
  outline.forEach(([x, y], k) => { const [a, b] = outline[(k + 1) % m]; s.face([[x, y, z0], [a, b, z0], [a, b, z1], [x, y, z1]], fill, { edge: false }) })
}
export function model3d(input, vi) {
  const i = clean(input); const s = scene(); const lay = layout(i); const { nx, ny, sx, sy, xs, ys, box, ax, by, hx, hy } = lay; const { plate: p, stud, attach: at, conc } = i; const d = Number(stud.d) || 0
  const X = [-hx - i.cx2, hx + i.cx1]; const Y = [-hy - i.cy2, hy + i.cy1]; const deep = p.t + stud.l; const depth = Math.max(Math.min(conc.h, Math.max(deep + 120, 300)), 1); const hef = stud.l - stud.th + p.t
  const up = Math.max(1.6 * i.e, 0.5 * p.L, 120)
  // Concrete first, then the plate, the studs and the attachment.
  s.box(X[0], Y[0], -depth, X[1] - X[0], Y[1] - Y[0], depth, F.CONCRETE, { opacity: 0.5 })
  s.box(-p.L / 2, -p.B / 2, -p.t, p.L, p.B, p.t, F.PLATE)
  for (const x of xs) for (const y of ys) {
    const end = -Math.min(deep, depth); upright(s, ring(x, y, d), end + stud.th, -p.t, F.BOLT); upright(s, ring(x, y, stud.dh), end, end + stud.th, F.BOLT)
    s.line([x, y, end], [x, y, -p.t], { color: F.BOLT, w: 2 })
  }
  if (box) { const t = Math.min(at.t, ax, by); for (const m of [-1, 1]) { s.box(m > 0 ? ax - t : -ax, -by, 0, t, 2 * by, up, F.STEEL); s.box(-ax + t, m > 0 ? by - t : -by, 0, Math.max(2 * ax - 2 * t, 0), t, up, F.STEEL) } } else s.box(-ax, -by, 0, 2 * ax, 2 * by, up, F.STEEL)
  for (const [a, b, c, e] of weldLines(lay)) s.line([a, b, 0], [c, e, 0], { color: F.WELD, w: 3.2 })
  // Shear V at the height e above the plate face.
  const tip = [ax + Math.max(0.35 * p.L, 90), 0, i.e]; const len = Math.max(0.45 * p.L, 110); const back = 0.2 * len
  s.line([tip[0] - len, 0, i.e], tip, { color: LOAD_BLUE, w: 3 }); for (const m of [-1, 1]) s.line(tip, [tip[0] - back, 0, i.e + m * 0.45 * back], { color: LOAD_BLUE, w: 3 })
  s.dim([-p.L / 2, -p.B / 2, 0], [p.L / 2, -p.B / 2, 0], [0, -70, 0], `L_{p} = ${show(p.L)}`)
  s.dim([p.L / 2, -p.B / 2, 0], [p.L / 2, p.B / 2, 0], [70, 0, 0], `B_{p} = ${show(p.B)}`)
  if (nx > 1) s.dim([xs[nx - 2], Y[0], 0], [xs[nx - 1], Y[0], 0], [0, -60, 0], `s_{x} = ${show(sx)}`)
  if (ny > 1) s.dim([X[1], ys[0], 0], [X[1], ys[1], 0], [60, 0, 0], `s_{y} = ${show(sy)}`)
  s.dim([hx, Y[0], 0], [X[1], Y[0], 0], [0, -140, 0], `c_{x1} = ${show(i.cx1)}`)
  s.dim([X[1], Y[0], -Math.min(hef, depth)], [X[1], Y[0], 0], [50, -50, 0], `h_{ef} = ${show(hef)}`)
  if (i.e > 0) s.dim([-ax, -by, 0], [-ax, -by, i.e], [-60, -40, 0], `e = ${show(i.e)}`)
  s.legend.push(`${vi ? 'Bản mã chôn sẵn' : 'Embedded plate'} ${show(p.L)} × ${show(p.B)} × ${show(p.t)}`,
    `${nx * ny} ${vi ? 'đinh hàn có mũ' : nx * ny === 1 ? 'welded headed stud' : 'welded headed studs'} d_{a} = ${show(d)}, l_{s} = ${show(stud.l)}, d_{h} = ${show(stud.dh)}`,
    `${vi ? 'Chi tiết hàn' : 'Attachment'} ${box ? `${show(at.a)} × ${show(at.b)} × ${show(at.t)}` : `${show(at.a)} × ${show(at.t)}`}, ${vi ? 'hàn góc' : 'fillet'} ${show(at.w)}`,
    `${vi ? 'Mép' : 'Edges'}: c_{x2} = ${show(i.cx2)}, c_{y1} = ${show(i.cy1)}, c_{y2} = ${show(i.cy2)}`,
    `${vi ? 'Bê tông dày' : 'Concrete thickness'} h_{a} = ${show(conc.h)}${depth < conc.h ? (vi ? ' (hình cắt bớt)' : ' (cut in the figure)') : ''}`, vi ? 'Mũi tên xanh: V' : 'Blue arrow: V')
  return [{ title: vi ? 'Mô hình 3D của bản mã chôn sẵn, mm' : '3D model of the embedded plate, mm', scene: s, view: { az: -55, el: 22 } }]
}

export const embeddedPlate = {
  id: 'embedded_plate', title: ['Bản mã chôn sẵn có đinh hàn', 'Embedded plate with welded studs'],
  scope: ['Bản thép chôn sẵn trong bê tông, neo bằng các đinh có mũ hàn vào mặt sau, chịu lực của chi tiết hàn vào mặt ngoài: kéo N, cắt V theo phương x đặt cách mặt bản một đoạn e và mô men M quanh trục y. Gồm đinh neo trong bê tông, vùng ép mặt mà bản mã truyền được, bản mã chịu uốn phía kéo và đường hàn góc của chi tiết. Không gồm lực cắt theo y, uốn hai phương, xoắn, động đất, cốt thép neo.', 'Steel plate cast into concrete and anchored by headed studs welded to its back, loaded by an attachment welded to its face: tension N, shear V along x at a height e above the plate face and moment M about the y axis. Covers the studs in the concrete, the bearing area that the plate can deliver, flexure of the plate at the tension side and the fillet welds of the attachment. Shear along y, biaxial bending, torsion, seismic design and anchor reinforcement are not covered.'],
  basis: ['ACI 318-19 Chương 17 (dạng SI) cho đinh neo có mũ đúc sẵn, ở mức cường độ, hệ số φ khi không có cốt thép bổ sung; AISC 360-10 F11, J2, J4, J8 và I8.1 cho bản mã và đường hàn; phân bố ép mặt và bề rộng 45° của bản mã theo cách của AISC Design Guide 1, ấn bản 3 (ký hiệu DG1).', 'ACI 318-19 Chapter 17 (SI form) for cast-in headed studs, at strength level, φ factors without supplementary reinforcement; AISC 360-10 F11, J2, J4, J8 and I8.1 for the plate and the welds; bearing distribution and the 45° width of the plate after AISC Design Guide 1, 3rd edition (cited as DG1).'],
  sections: [
    { title: ['Đinh neo có mũ', 'Headed studs'], fields: [
      pick('stud.d', 'Đường kính thân đinh d_{a}', 'Shank diameter d_{a}', 19, STUD_DIAMETERS.map(v => [v, `${v} mm`, `${v} mm`]), { fill: v => (STUD_HEADS[v] ? { 'stud.dh': STUD_HEADS[v][0], 'stud.th': STUD_HEADS[v][1] } : null) }),
      num('stud.l', 'Chiều dài đinh sau khi hàn, kể cả mũ l_{s}', 'Stud length after welding, head included l_{s}', 150), num('stud.dh', 'Đường kính mũ d_{h}', 'Head diameter d_{h}', 32), num('stud.th', 'Chiều dày mũ t_{h}', 'Head thickness t_{h}', 10),
      num('stud.futa', 'f_{uta} (MPa), AWS D1.1 Type B: 450', 'f_{uta} (MPa), AWS D1.1 Type B: 450', 450), num('stud.fya', 'f_{ya} (MPa), AWS D1.1 Type B: 350', 'f_{ya} (MPa), AWS D1.1 Type B: 350', 350), F.tick('stud.ductile', 'Thép đinh dẻo (giãn dài ≥ 14 %, thắt tiết diện ≥ 30 %)', 'Ductile stud steel (elongation ≥ 14 %, reduction of area ≥ 30 %)', true),
      num('nx', 'Số hàng đinh theo phương x (phương V)', 'Stud rows along x (direction of V)', 2, { integer: true, min: 1, max: 6 }), num('sx', 'Khoảng cách hàng theo x s_{x}', 'Row spacing along x s_{x}', 200, { show: f => f.nx > 1 }),
      num('ny', 'Số đinh mỗi hàng theo y', 'Studs per row along y', 2, { integer: true, min: 1, max: 6 }), num('sy', 'Khoảng cách đinh theo y s_{y}', 'Stud spacing along y s_{y}', 150, { show: f => f.ny > 1 }),
      pick('model', 'Phân bố lực kéo khi có mô men', 'Tension distribution under moment', 'BEARING', [['BEARING', 'Bản cứng, phần nén tì lên bê tông trong vùng ép mặt hữu hiệu', 'Rigid plate, compression bearing on the concrete within the effective bearing area'], ['STUDS', 'Đàn hồi quanh trọng tâm nhóm đinh, hàng đinh chịu nén', 'Elastic about the centroid of the studs, stud rows in compression']]), factorField] },
    { title: ['Bản mã chôn sẵn', 'Embedded plate'], fields: [num('plate.L', 'Chiều dài L_{p} (theo x)', 'Length L_{p} (along x)', 300), num('plate.B', 'Bề rộng B_{p} (theo y)', 'Width B_{p} (along y)', 250), num('plate.t', 'Dày t_{p}', 'Thickness t_{p}', 20), num('plate.Fy', 'F_{y} (MPa)', 'F_{y} (MPa)', 250)] },
    { title: ['Chi tiết hàn vào bản mã', 'Attachment'], fields: [
      pick('attach.kind', 'Dạng chi tiết', 'Attachment shape', 'PLATE', [['PLATE', 'Bản thép đứng dọc x, hàn góc hai phía', 'Plate standing along x, fillets on both sides'], ['BOX', 'Hộp chữ nhật, hàn góc quanh chu vi', 'Rectangular box, fillet all around']]),
      num('attach.a', 'Chiều dài theo x a', 'Length along x a', 240), num('attach.b', 'Bề rộng theo y b', 'Width along y b', 150, { show: f => f.attach.kind === 'BOX' }), num('attach.t', 'Chiều dày bản hoặc thành hộp t_{a}', 'Plate or wall thickness t_{a}', 12), num('attach.Fu', 'F_{u} của chi tiết (MPa)', 'F_{u} of the attachment (MPa)', 400),
      F.weldField('attach.w', 'Chân hàn góc w', 'Fillet leg w', 8), F.fexx(), zero('e', 'Khoảng cách từ V đến mặt bản mã e', 'Height of V above the plate face e', 75)] },
    { title: ['Bê tông', 'Concrete'], fields: [num('conc.fc', "f'_{c} (MPa)", "f'_{c} (MPa)", 30), num('cx1', 'Mép phía +x (chiều V dương): hàng đinh ngoài đến mép c_{x1}', 'Edge at +x (ahead of positive V): outer row to edge c_{x1}', 400), num('cx2', 'Mép phía −x: hàng đinh ngoài đến mép c_{x2}', 'Edge at −x: outer row to edge c_{x2}', 400), num('cy1', 'Mép bên 1 c_{y1}', 'Side edge 1 c_{y1}', 500), num('cy2', 'Mép bên 2 c_{y2}', 'Side edge 2 c_{y2}', 500),
      num('conc.h', 'Chiều dày cấu kiện h_{a}', 'Member thickness h_{a}', 500), tick('conc.cracked', 'Bê tông có nứt ở tải trọng sử dụng', 'Concrete cracked at service load', true)] }],
  loads: [F.LOAD.N, F.LOAD.V, ['M', ['Mô men M quanh y (+ cùng chiều V·e)', 'Moment M about y (+ in the sense of V·e)'], 'kN·m']],
  cases: [{ N: 20, V: 36, M: 2 }],
  geometryErrors, run, figure,
}
