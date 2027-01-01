/**
 * Joint of several beams and one I column: up to two beams on the column flanges (moment or shear connection) and two on the column web (shear connection).
 * Each connection runs in its own calculator with the shared column; the column itself is checked once, under the forces that act together in a combination.
 * Form keys: <side>.type, <side>.drop, <side>.beam.*, and <side>.<connection id>.* for the other fields of that connection's calculator.
 */
import { context, given, step } from '../engine/core.mjs'
import * as P from '../engine/plates.mjs'
import * as F from './base.mjs'
import { boltedFlangePlate, columnExtra, directWelded, weldedFlangePlate } from './moment.mjs'
import { doubleAngle, shearEndPlate, shearTab, singleAngle } from './shear.mjs'
const { any, pick, show, fit } = F

const MOMENT = [boltedFlangePlate, weldedFlangePlate, directWelded]; const SHEAR = [shearTab, shearEndPlate, doubleAngle, singleAngle]
export const KINDS = Object.fromEntries([...MOMENT, ...SHEAR].map(c => [c.id, c]))
const isMoment = type => MOMENT.some(c => c.id === type)
/** M > 0: the top flange is in tension. `dir` is the direction in which tension of the beam pulls the column. */
export const SIDES = [
  { id: 'right', key: 'R', name: ['Dầm phải', 'Right beam'], flange: true, dir: 1, type: 'bolted_flange_plate', beam: { d: 500, bf: 200, tf: 16, tw: 10 } },
  { id: 'left', key: 'L', name: ['Dầm trái', 'Left beam'], flange: true, dir: -1, type: 'bolted_flange_plate', beam: { d: 500, bf: 200, tf: 16, tw: 10 } },
  { id: 'front', key: 'F', name: ['Dầm trước', 'Front beam'], flange: false, type: 'shear_tab', beam: {} },
  { id: 'back', key: 'B', name: ['Dầm sau', 'Back beam'], flange: false, type: 'NONE', beam: {} },
]
const MEMBER = new Set(['d', 'bf', 'tf', 'tw', 'Fy', 'Fu'].map(k => `beam.${k}`))
const SHARED = key => key.startsWith('column.') || key.startsWith('support.')
export const active = (form, side) => Boolean(KINDS[form[side.id]?.type])
/** Input of one connection as its own calculator knows it. Works for form values too, for the visibility of fields. */
export function part(i, side, type = i[side.id].type) {
  const own = i[side.id][type] ?? {}
  return { method: i.method, edition: i.edition, ...own, beam: { ...i[side.id].beam, ...own.beam }, column: i.column }
}
const keyOf = (side, type, key) => (SHARED(key) ? key : MEMBER.has(key) ? `${side.id}.${key}` : `${side.id}.${type}.${key}`)
/** First letter in lower case; symbols and letter shapes such as "C-shaped" stay. */
const low = t => (/^\p{Lu}(?!\p{Ll})/u.test(t) && !/^\p{Lu} /u.test(t) ? t : t[0].toLowerCase() + t.slice(1))
const title = (side, t) => [`${side.name[0]}: ${low(t[0])}`, `${side.name[1]}: ${low(t[1])}`]
function sectionsOf(side) {
  const on = form => active(form, side); const kinds = side.flange ? [...MOMENT, ...SHEAR] : SHEAR
  const head = { title: side.name, fields: [
    pick(`${side.id}.type`, side.flange ? 'Liên kết vào cánh cột' : 'Liên kết vào bụng cột', side.flange ? 'Connection to the column flange' : 'Connection to the column web', side.type, [['NONE', 'Không có dầm', 'No beam'], ...kinds.map(c => [c.id, c.title[0], c.title[1]])]),
    any(`${side.id}.drop`, 'Mặt trên dầm thấp hơn mốc', 'Top of beam below the datum', 0, { show: on }), ...F.beamFields(side.beam, false, `${side.id}.beam`).map(f => ({ ...f, show: on }))] }
  return [head, ...kinds.flatMap(c => c.sections.map(s => ({
    title: title(side, s.title),
    fields: s.fields.filter(f => !SHARED(f.key) && !MEMBER.has(f.key)).map(f => ({ ...f, key: keyOf(side, c.id, f.key), show: form => form[side.id]?.type === c.id && (!f.show || f.show(part(form, side))) })),
  })).filter(s => s.fields.length))]
}

/** Forces that the flanges of a moment-connected beam put on the column. y is measured downward from the datum, F is positive in tension of the beam. */
function flangeForces(side, i, load, { lb, width, arm }) {
  const M = load[`M${side.key}`]; const N = load[`N${side.key}`]; const beam = i[side.id].beam; const y0 = i[side.id].drop + (beam.d - arm) / 2
  return [['top', 1], ['bottom', -1]].map(([at, s]) => ({ side, at, y: s > 0 ? y0 : y0 + arm, M: s * M, N, arm, lb, width, F: s * M / arm + N / 2 }))
}
const KN = ['kN', 'J10']
/** Demand of one flange in tension (sign 1) or compression (sign −1). A relieving axial force is not used. */
function demand(f, sign) {
  const m = sign * f.M / f.arm; const n = sign * f.N / 2
  const used = m >= 0 ? Math.max(0, n) : n; const value = Math.max(0, m + used); const op = used < 0 ? '−' : '+'
  return { value, step: step('P_{f}', m >= 0 ? `M/a ${op} N/2` : 'N/2 − M/a', m >= 0 ? `[M] / [a] ${op} [N] / 2` : `max(0 ; ${n < 0 ? '−' : ''}[N] / 2 − [M] / [a])`, { M: Math.abs(f.M), a: f.arm, N: 2 * Math.abs(used) }, value, ...KN) }
}
const LEVEL = 50 // mm: forces of opposite beams within this distance act at one level; Design Guide 13, 5.1, takes stiffeners up to 2 in off centre
/** Groups of flange forces at one level, from the top down. */
function levelsOf(forces) {
  const out = []
  for (const f of [...forces].sort((a, b) => a.y - b.y)) { const last = out.at(-1); if (last && f.y - last[0].y <= LEVEL && !last.some(g => g.side === f.side)) last.push(f); else out.push([f]) }
  return out
}
const AT = { top: ['cánh trên', 'top flange'], bottom: ['cánh dưới', 'bottom flange'], tab: ['bản bụng đơn', 'single plate'] }
const named = (f, s) => ({ ...s, label: [`Cột tại ${AT[f.at][0]} ${f.side.name[0].toLowerCase()}: ${low(s.label[0])}`, `Column at the ${AT[f.at][1]} of the ${f.side.name[1].toLowerCase()}: ${low(s.label[1])}`] })

function columnChecks(ctx, i, load, forces) {
  const c = i.column; const levels = levelsOf(forces); const first = levels[0][0].y
  const avail = s => ctx.available(s.Rn, s.phi); const endOf = f => (c.end > 0 ? c.end + f.y - first : Infinity)
  const pairOf = f => levels.find(k => k.includes(f)).find(k => k.side !== f.side)
  /** Pairs of opposite compression flanges, each with its smaller force. The web between them works over about its depth, so flanges up to d_c/2 apart count. */
  const squeezed = f => forces.filter(g => g.side !== f.side && Math.abs(g.y - f.y) <= c.d / 2).map(g => {
    const p = demand(f, -1); const q = demand(g, -1); const d = q.value < p.value ? q : p
    return ['colBuckle', P.webBuckling(c, { end: Math.min(endOf(f), endOf(g)) }), { ...d, step: { ...d.step, label: ['P_{f} nhỏ hơn trong hai cánh nén đối diện', 'P_{f}, the smaller of the two opposite compression flanges'] } }]
  }).filter(k => k[2].value > 0)
  /** Limit states of the column at one flange with the force each has to resist. */
  const statesOf = f => {
    const end = endOf(f); const t = demand(f, 1); const p = demand(f, -1); const out = { tension: [], compression: [] }
    if (f.width >= 0.15 * c.bf) out.tension.push(['colFlange', P.flangeBending(c, { end }), t])
    out.tension.push(['colYield', P.webYielding(c, { lb: f.lb, end }), t])
    out.compression.push(['colYield', P.webYielding(c, { lb: f.lb, end }), p], ['colCripple', P.webCrippling(c, { lb: f.lb, end }), p], ...squeezed(f))
    return { f, end, t, p, ...out }
  }
  const all = forces.map(statesOf)
  for (const side of SIDES.filter(s => forces.some(f => f.side === s))) {
    const mine = all.filter(s => s.f.side === side); const worst = (list, ratio) => list.reduce((a, b) => (ratio(b) > ratio(a) ? b : a))
    if (!c.stiff) {
      for (const id of ['colFlange', 'colYield', 'colCripple', ...(side.id === 'right' ? ['colBuckle'] : [])]) {
        const list = mine.flatMap(s => [...s.tension, ...s.compression].filter(k => k[0] === id).map(([, state, d]) => ({ f: s.f, state, d }))); if (!list.length) continue
        const w = worst(list, k => k.d.value / avail(k.state)); ctx.check(`${side.id}.${id}`, 'column', named(w.f, w.state), w.d.value, [w.d.step])
      }
      continue
    }
    for (const mode of ['tension', 'compression']) {
      // The plates take what the weakest limit state of the unstiffened column leaves. The flange with the largest ratio governs; with nothing left, the one nearest to needing plates.
      const w = worst(mine.map(m => {
        const row = worst(m[mode].map(([, state, d]) => ({ state, d, a: avail(state), need: Math.max(0, d.value - avail(state)) })), k => k.need || (k.d.value / k.a - 1)); const other = pairOf(m.f); const gap = other ? Math.abs(other.y - m.f.y) : 0; const e = gap > 1 ? gap : 0; const net = 2 * (c.bs - c.clip) * c.ts * (1 - 0.35 * e / 50.8)
        return { f: m.f, ...row, e, net, rank: row.need > 0 ? row.need / Math.max(net, 1e-9) : row.d.value / row.a - 1 }
      }), k => k.rank); const { e, net } = w
      const state = P.tensionYield({ Ag: Math.max(0, net), Fy: c.Fys }, mode === 'tension' ? ['Sườn ngang chịu kéo', 'Continuity plates in tension'] : ['Sườn ngang chịu nén', 'Continuity plates in compression'])
      ctx.check(`${side.id}.stiff-${mode}`, 'column', named(w.f, state), w.need, [w.d.step, given('R_{c}', w.a, 'kN', w.state.clause, [`khả năng nhỏ nhất của cột khi không có sườn: ${w.state.label[0].toLowerCase()}`, `least column strength without stiffeners: ${w.state.label[1].toLowerCase()}`]), step('F_{s}', 'P_{f} − R_{c}', 'max(0 ; [P] − [R])', { P: w.d.value, R: w.a }, w.need, 'kN', 'J10.8'),
        e > 0 ? step('A_{s}', '2(b_{s} − c)t_{s}(1 − 0.35e/50.8)', 'max(0 ; 2 · ([b] − [c]) · [t] · (1 − 0.35 · [e] / 50.8))', { b: c.bs, c: c.clip, t: c.ts, e }, Math.max(0, net), 'mm²', 'AISC Design Guide 13, 5.1') : step('A_{s}', '2(b_{s} − c)t_{s}', 'max(0 ; 2 · ([b] − [c]) · [t])', { b: c.bs, c: c.clip, t: c.ts }, Math.max(0, net), 'mm²', 'J10.8')])
      if (e > 0) ctx.note('Cánh hai dầm đối diện lệch cao độ không quá 50 mm: dùng chung một cặp sườn ngang, cường độ sườn giảm tuyến tính còn 65 % khi lệch 50,8 mm (AISC Design Guide 13, mục 5.1).', 'The flanges of the opposite beams are at most 50 mm apart in level: they share one pair of continuity plates, whose strength falls linearly to 65% at 50.8 mm (AISC Design Guide 13, Section 5.1).')
    }
    // Stiffeners with a strip of web as a column, J10.8; the strip is narrower near the end of the column.
    const h = c.d - 2 * c.k
    const s = worst(mine.map(m => { const A = 2 * c.bs * c.ts + (m.end < c.d / 2 ? 12 : 25) * c.tw ** 2; const r = Math.sqrt(c.ts * (2 * c.bs + c.tw) ** 3 / 12 / A); const state = P.compression({ t: r * Math.sqrt(12), width: A / (r * Math.sqrt(12)), L: h, K: 0.75, Fy: Math.min(c.Fy, c.Fys) }, ['Tiết diện sườn và dải bụng chịu nén', 'Stiffeners with web strip in compression']); return { ...m, A, r, state } }), k => k.p.value / avail(k.state))
    ctx.check(`${side.id}.stiffColumn`, 'column', named(s.f, s.state), s.p.value, [s.p.step, given('A', s.A, 'mm²', 'J10.8'), given('r', s.r, 'mm', 'J10.8')])
    const { width, lb } = mine[0].f
    ctx.rule(`${side.id}.stiffWidth`, title(side, ['Sườn: b_{s} + t_{cw}/2 ≥ b/3', 'Stiffener: b_{s} + t_{cw}/2 ≥ b/3']), c.bs + c.tw / 2, width / 3, 'min', 'J10.8(1)'); ctx.rule(`${side.id}.stiffThick`, title(side, ['Sườn: t_{s} ≥ t/2 và b_{s}/16', 'Stiffener: t_{s} ≥ t/2 and b_{s}/16']), c.ts, Math.max(lb / 2, c.bs / 16), 'min', 'J10.8(2)')
  }
  if (c.stiff) {
    // What the plates carry from both flanges and do not balance passes along their edges into the web.
    // A relieving axial force is not used where it helps, but the two sides may only cancel with forces that are really there: both values are tried.
    const left = (list, P0) => Math.max(0, ...list.map(([, state, d]) => Math.min(d.value, P0) - avail(state)))
    const options = f => { const s = all.find(k => k.f === f); const t = left(s.tension, Infinity); const p = left(s.compression, Infinity); const real = f.F >= 0 ? left(s.tension, f.F) : -left(s.compression, -f.F); return [real, ...(t > 0 ? [t] : []), ...(p > 0 ? [-p] : [])].map(v => v * f.side.dir) }
    const sums = levels.flatMap(g => g.map(options).reduce((rows, list) => rows.flatMap(row => list.map(v => [...row, v])), [[]])).map(parts => ({ parts, sum: Math.abs(parts.reduce((a, b) => a + b, 0)) })); const w = sums.reduce((a, b) => (b.sum > a.sum ? b : a))
    const L = c.d - 2 * c.tf - 2 * c.clip; const [a, b = 0] = w.parts; const vars = { a: Math.abs(a), b: Math.abs(b) }; const opposite = a * b < 0
    ctx.check('stiffShear', 'column', P.shearYield({ Agv: 2 * L * c.ts, Fy: c.Fys }, ['Sườn ngang: cắt dọc mép hàn vào bụng cột', 'Continuity plates: shear along the edges at the column web']), w.sum, [step('ΣF_{s}', opposite ? 'max(F_{s}) − min(F_{s})' : 'F_{s,1} + F_{s,2}', opposite ? 'max([a] ; [b]) − min([a] ; [b])' : '[a] + [b]', vars, w.sum, 'kN', 'AISC Design Guide 13, 4.3'), step('A_{gv}', '2(d_{c} − 2t_{cf} − 2c)t_{s}', '2 · ([d] − 2 · [tf] − 2 · [c]) · [t]', { d: c.d, tf: c.tf, c: c.clip, t: c.ts }, 2 * L * c.ts, 'mm²', 'J4.2')])
    ctx.rule('stiffFit', ['Sườn nằm trong cánh cột', 'Stiffeners within the column flange'], 2 * c.bs + c.tw, c.bf, 'max', 'J10.8')
  }
}
/**
 * Shear of the column web between the levels of the beam forces. The sum is taken from above and from below, because a net axial force of the beams
 * can leave through the column on either side. V_c acts against the net moment of the beams, as equilibrium of the joint requires.
 */
function panelZones(ctx, i, load, forces) {
  const c = i.column; const label = ['Vùng bụng cột chịu cắt (panel zone)', 'Column panel zone shear']; const levels = levelsOf(forces); if (levels.length < 2) return
  if (!(c.A > 0)) { ctx.review('panelZone', 'column', label, ['Cần nhập diện tích cột A_{g}.', 'Enter the column area A_{g}.']); return }
  if (levels.some(g => g.at(-1).y - g[0].y > 1)) ctx.note('Lực của hai dầm đối diện lệch cao độ không quá 50 mm được coi là cùng cao độ khi tính lực cắt vùng bụng cột, vì mỗi lực đã lan ra dải bụng l_{b} + 5k_{c}.', 'Forces of opposite beams at most 50 mm apart in level are taken at one level for the shear of the column web, because each of them spreads over a strip l_{b} + 5k_{c} of the web.')
  const sum = list => list.reduce((s, f) => s + f.side.dir * f.F, 0); // Moment of all forces about the highest and the lowest level; it changes linearly between them.
  const about = y => forces.reduce((s, f) => s + f.side.dir * f.F * (y - f.y), 0); const ends = [about(levels[0][0].y), about(levels.at(-1).at(-1).y)]; const net = ends[0] * ends[1] > 0 ? ends[0] : 0; const Vc = Math.abs(load.Vc)
  for (const k of levels.slice(0, -1).keys()) {
    // `turn` makes the sum positive; `against` is +1 where V_c relieves it. Without a clear net moment it adds.
    const cuts = [[levels.slice(0, k + 1).flat(), 1], [levels.slice(k + 1).flat(), -1]].map(([list, way]) => { const S = way * sum(list); const turn = S < 0 ? -1 : 1; const against = net * turn > 0 ? 1 : -1; return { list, turn: turn * way, against, S: Math.abs(S), V: Math.abs(Math.abs(S) - against * Vc), way } })
    const z = cuts[1].V > cuts[0].V * (1 + 1e-9) ? cuts[1] : cuts[0]; const vars = {}; let template = ''; let text = ''
    const add = (minus, value, name, more) => { const sign = minus ? '− ' : template ? '+ ' : ''; template += `${template ? ' ' : ''}${sign}${value}`; text += `${text ? ' ' : ''}${sign}${name}`; Object.assign(vars, more) }
    z.list.forEach((f, n) => {
      const K = f.side.key; const way = z.turn * f.side.dir
      if (f.at === 'tab') { add(way * f.N < 0, `[N${n}]`, `N_{${K}}`, { [`N${n}`]: Math.abs(f.N) }); return }
      add(way * f.M < 0, `[M${n}] / [a${n}]`, `M_{${K}}/a_{${K}}`, { [`M${n}`]: Math.abs(f.M), [`a${n}`]: f.arm }); if (f.N) add(way * f.N < 0, `[N${n}] / 2`, `N_{${K}}/2`, { [`N${n}`]: Math.abs(f.N) })
    })
    const state = P.panelZone(ctx, c, { P: Math.abs(load.Pc), Ag: c.A, td: c.td }); const place = f => [`${AT[f.at][0]} ${f.side.name[0].toLowerCase()}`, `${AT[f.at][1]} of the ${f.side.name[1].toLowerCase()}`]; const a = place(levels[k][0]); const b = place(levels[k + 1][0])
    ctx.check(`panelZone${k || ''}`, 'column', { ...state, label: levels.length > 2 ? [`${label[0]}, từ ${a[0]} đến ${b[0]}`, `${label[1]}, from the ${a[1]} to the ${b[1]}`] : label }, z.V, [step(z.way > 0 ? ['ΣP_{f}, các lực phía trên', 'ΣP_{f}, forces above'] : ['ΣP_{f}, các lực phía dưới', 'ΣP_{f}, forces below'], text, template, vars, z.S, 'kN', 'J10.6'),
      z.against > 0 ? step('V_{pz}', '|ΣP_{f} − V_{c}|', 'max([S] − [V] ; [V] − [S])', { S: z.S, V: Vc }, z.V, 'kN', 'J10.6') : step('V_{pz}', 'ΣP_{f} + V_{c}', '[S] + [V]', { S: z.S, V: Vc }, z.V, 'kN', 'J10.6')])
  }
  if (Vc) ctx.note('Lực cắt cột V_{c} được lấy ngược chiều tổng mô men của các dầm tại nút, kể cả ngẫu lực do lực dọc dầm (điều kiện cân bằng nút): V_{c} làm giảm lực cắt ở vùng có lực cánh cùng chiều tổng mô men và làm tăng ở vùng ngược chiều. Khi tổng mô men bằng 0 hoặc không rõ chiều, V_{c} được cộng vào.', 'The column shear V_{c} acts against the net moment of the beams at the joint, including the couple of their axial forces, as its equilibrium requires: it relieves a region whose flange forces follow the net moment and adds in a region where they oppose it. With no net moment, or an unclear direction, V_{c} is added.')
  if (forces.some(f => f.N)) ctx.note('Lực dọc dầm: lực cắt vùng bụng cột được tính từ phía trên và từ phía dưới nút, lấy giá trị lớn hơn, vì lực dọc không cân bằng có thể truyền vào đoạn cột trên hoặc dưới nút.', 'Axial forces of the beams: the shear of the column web is found from above and from below the joint and the larger value is used, because an unbalanced axial force can pass into the column above or below the joint.')
  if (levels.length > 2) ctx.note('Lực của các dầm không cùng cao độ: vùng bụng cột được chia theo cao độ lực và kiểm tra từng vùng (AISC Design Guide 13, mục 5.1).', 'The beam forces are at different levels: the column web is divided at these levels and each region is checked (AISC Design Guide 13, Section 5.1).')
}

/** Width of a connection on the column, and the distance from the column to the end of the beam. */
const SIZE = {
  bolted_flange_plate: p => [p.plate.b, 0], welded_flange_plate: p => [p.plate.b, 0], direct_welded_moment: p => [p.beam.bf, 0], shear_end_plate: p => [p.plate.b, p.plate.t],
  shear_tab: p => [2 * p.weld.w + p.plate.t, p.plate.a - p.beam.leh], double_angle_shear: p => [2 * p.angle.b2 + p.beam.tw, p.angle.gap], single_angle_shear: p => [p.angle.b2 + p.beam.tw / 2, p.angle.gap],
}
/** Thickness of the column part behind a connection. Two connections on the same point of the web share it in proportion to their forces. */
function supportOf(i, load, side) {
  const c = i.column; if (side.flange) return { t: c.tf, full: c.tf, share: 1 }
  const V = Math.abs(load[`V${side.key}`]); const other = SIDES.find(s => !s.flange && s !== side); const W = active(i, other) ? Math.abs(load[`V${other.key}`]) : 0
  const share = V > 0 ? V / (V + W) : 1; return { t: c.tw * share, full: c.tw, share }
}

const load = (side, k, vi, en, unit) => [`${k}${side.key}`, [`${side.name[0]}: ${vi}`, `${side.name[1]}: ${en}`], unit, form => active(form, side)]
const loads = [...SIDES.filter(s => s.flange).flatMap(s => [load(s, 'M', 'M (+: cánh trên chịu kéo)', 'M (+: tension at the top flange)', 'kN·m'), load(s, 'V', 'V', 'V', 'kN'), load(s, 'N', 'N (+: kéo)', 'N (+: tension)', 'kN')]), ...SIDES.filter(s => !s.flange).map(s => load(s, 'V', 'V', 'V', 'kN')), ['Pc', ['Lực dọc cột P', 'Column axial P'], 'kN'], ['Vc', ['Lực cắt cột V_{c}', 'Column shear V_{c}'], 'kN']]

export const beamColumnJoint = {
  id: 'beam_column_joint', title: ['Nút dầm – cột: tính gộp mô men và lực cắt', 'Beam-to-column joint: moment and shear together'],
  scope: ['Một nút gồm một cột chữ I và tối đa bốn dầm: hai dầm vào cánh cột (liên kết mô men hoặc chịu cắt), hai dầm vào bụng cột (liên kết chịu cắt). Nội lực của các dầm trong một dòng tổ hợp tác dụng đồng thời. Mỗi liên kết được kiểm tra đầy đủ như ở trang riêng; cột được kiểm tra một lần với lực của tất cả các dầm. Không gồm: kháng chấn theo AISC 341/358, mỏi, mô men theo trục yếu cột, hàn của sườn ngang và bản ốp bụng, cường độ tổng thể của dầm và cột.', 'One joint of an I column and up to four beams: two on the column flanges (moment or shear connections) and two on the column web (shear connections). The beam forces in one row of the table act at the same time. Each connection gets all the checks of its own page; the column is checked once under the forces of all beams. Not covered: seismic design to AISC 341/358, fatigue, moments about the weak axis of the column, welds of continuity and doubler plates, overall strength of the beams and the column.'],
  basis: ['AISC 360-10 J10 cho cột, J2, J3, J4, F13.1, H4 cho liên kết; AISC Design Guide 13 cho dầm khác chiều cao hoặc lệch cao độ; quy trình AISC Manual ấn bản 14, Part 10 và 12.', 'AISC 360-10 J10 for the column, J2, J3, J4, F13.1 and H4 for the connections; AISC Design Guide 13 for beams of different depth or level; procedures of the AISC Manual, 14th edition, Parts 10 and 12.'],
  sections: [{ title: ['Cột', 'Column'], fields: [...F.columnFields(), ...columnExtra.filter(f => f.key !== 'column.both')] }, ...SIDES.flatMap(sectionsOf)],
  loads, cases: [{ MR: 220, VR: 150, ML: 180, VL: 130, VF: 90, Pc: 900 }, { MR: 200, VR: 130, ML: -90, VL: 40, VF: 70, Pc: 800, Vc: 60 }],
  geometryErrors(i) {
    const sides = SIDES.filter(s => active(i, s)); if (!sides.length) return ['right.type']
    const out = i.column.d <= 2 * i.column.k || i.column.k < i.column.tf ? ['column.k'] : []
    for (const s of sides) { const c = KINDS[i[s.id].type]; out.push(...(c.geometryErrors?.(part(i, s)) ?? []).map(k => keyOf(s, c.id, k))) }
    return [...new Set(out)]
  },
  run(ctx, i, load) {
    const forces = []; const tabs = []; const c = i.column
    for (const side of SIDES.filter(s => active(i, s))) {
      const { type } = i[side.id]; const own = context(i); const support = supportOf(i, load, side); const p = { ...part(i, side), support: { ...support, Fy: c.Fy, Fu: c.Fu }, deliver: d => forces.push(...flangeForces(side, i, load, d)) }
      const get = k => load[`${k}${side.key}`] ?? 0; const N = type === 'shear_tab' || isMoment(type) ? get('N') : 0
      KINDS[type].run(own, p, { M: isMoment(type) ? get('M') : 0, V: get('V'), N })
      for (const k of own.checks) ctx.checks.push({ ...k, id: `${side.id}.${k.id}`, group: `${side.id}.${k.group}`, label: title(side, k.label) })
      for (const d of own.detail) ctx.detail.push({ ...d, id: `${side.id}.${d.id}`, label: title(side, d.label) })
      own.notes.forEach(n => ctx.note(...n))
      if (get('M') !== 0 && !isMoment(type)) ctx.review(`${side.id}.moment`, `${side.id}.support`, title(side, ['Mô men ở liên kết chịu cắt', 'Moment at a shear connection']), ['Liên kết đã chọn không truyền mô men. Hãy chọn liên kết mô men hoặc nhập M = 0.', 'The chosen connection does not pass a moment. Choose a moment connection or enter M = 0.'])
      if (get('N') !== N) ctx.review(`${side.id}.axial`, `${side.id}.support`, title(side, ['Lực dọc ở liên kết chịu cắt', 'Axial force at a shear connection']), ['Phép tính của liên kết đã chọn không gồm lực dọc. Hãy chọn bản bụng đơn hoặc kiểm tra riêng.', 'The calculation of the chosen connection does not include axial force. Choose a single plate or check it separately.'])
      // Listed for every combination once one of them has an axial force, so that a region keeps its name.
      if (side.flange && type === 'shear_tab' && i.cases.some(k => k[`N${side.key}`])) tabs.push({ side, at: 'tab', y: i[side.id].drop + p.beam.top + (p.rows - 1) * p.pitch / 2, F: N, N, M: 0 })
      const [width, reach] = SIZE[type](p)
      if (side.flange) ctx.rule(`${side.id}.fit`, title(side, ['Liên kết nằm trong bề rộng cánh cột', 'Connection within the width of the column flange']), width, c.bf, 'max', '')
      else {
        ctx.rule(`${side.id}.fit`, title(side, ['Liên kết nằm trên phần bụng phẳng của cột, d_{c} − 2k_{c}', 'Connection on the flat part of the column web, d_{c} − 2k_{c}']), width, c.d - 2 * c.k, 'max', '')
        const tip = (c.bf - c.tw) / 2; const b = p.beam; const coped = b.dct > 0 && b.dcb > 0 && reach + b.c >= tip
        if (reach < tip && !coped) ctx.rule(`${side.id}.enter`, title(side, ['Cánh dầm lọt giữa hai cánh cột (hoặc khoét cả hai cánh dầm)', 'Beam flanges pass between the column flanges (or cope both)']), b.bf, c.d - 2 * c.tf, 'max', '')
        if (support.share < 1) ctx.note('Hai liên kết ở hai phía bụng cột: bề dày bụng cột chịu ép mặt và chịu cắt ở chân đường hàn được chia theo tỉ lệ lực cắt hai dầm, như khi bu lông hoặc đường hàn hai phía trùng vị trí.', 'Connections on both faces of the column web: the web thickness in bearing and in shear at the welds is shared in proportion to the two beam shears, as for bolts or welds at the same place on both faces.')
        if (c.td > 0) ctx.review('doubler', 'column', ['Dầm liên kết vào bụng cột qua bản ốp', 'Beam connected to the web through the doubler plate'], ['Phép tính lấy bề dày bụng cột, không kể bản ốp. Đường truyền lực qua bản ốp và đường hàn của nó phải kiểm tra riêng (AISC Design Guide 13, mục 5.5).', 'The calculation uses the column web without the doubler. The load path through the doubler plate and its welds needs a separate check (AISC Design Guide 13, Section 5.5).'])
        if (c.stiff) ctx.note('Cột có sườn ngang và có dầm vào bụng: cần kiểm tra va chạm giữa sườn với dầm và bu lông trên bản vẽ chế tạo.', 'The column has continuity plates and beams on its web: check on the shop drawings that the plates clear the beams and bolts.')
      }
    }
    if (forces.length) columnChecks(ctx, i, load, forces)
    if (forces.length + tabs.length) panelZones(ctx, i, load, [...forces, ...tabs])
    if (SIDES.some(s => active(i, s) && !isMoment(i[s.id].type))) ctx.note('Phản lực của liên kết chịu cắt đặt lệch tâm so với trục cột. Mô men lệch tâm đó phải được kể khi thiết kế cột.', 'Reactions of shear connections act off the column axis. That eccentric moment belongs in the design of the column.')
    return {}
  },
  figure: jointFigure,
}

/** Elevation of the strong axis at the left, plan at the right. */
function jointFigure(i, r, vi) {
  const f = F.canvas(900, 430); const c = i.column; const on = SIDES.filter(s => active(i, s)); const top = Math.min(0, ...on.map(s => i[s.id].drop)) - 120; const low = Math.max(...on.map(s => i[s.id].drop + i[s.id].beam.d)) + 120
  const reach = 450; const k = fit(c.d + 2 * reach, low - top, 500, 350); const v = f.view(280, 40 - top * k, k); const X = c.d / 2
  v.rect(-X, top, c.d, low - top, F.LIGHT); v.rect(-X, top, c.tf, low - top); v.rect(X - c.tf, top, c.tf, low - top)
  for (const s of on) {
    const b = i[s.id].beam; const y = i[s.id].drop; const p = part(i, s); const { type } = i[s.id]
    if (!s.flange) {
      // The back beam is behind the column web: dashed, and only where it differs from the front beam.
      const front = s.id === 'front'; const same = !front && active(i, SIDES[2]) && i.front.drop === y && ['d', 'bf', 'tf', 'tw'].every(q => i.front.beam[q] === b[q]); const look = front ? {} : { 'stroke-dasharray': '4 3', fill: 'none' }
      if (!same) { v.rect(-b.bf / 2, y, b.bf, b.tf, F.STEEL, look); v.rect(-b.bf / 2, y + b.d - b.tf, b.bf, b.tf, F.STEEL, look); v.rect(-b.tw / 2, y + b.tf, b.tw, b.d - 2 * b.tf, F.STEEL, look) }
      v.text(0, front ? y + b.d + 15 / k : y - 6 / k, same ? (vi ? 'và dầm sau' : 'and back beam') : vi ? s.name[0] : s.name[1], { 'font-size': 12 }); continue
    }
    const box = (x, yy, w, h, fill) => v.rect(s.dir > 0 ? X + x : -X - x - w, yy, w, h, fill); const at = x => s.dir * (X + x); const gap = isMoment(type) ? 10 : Math.max(8, SIZE[type](p)[1])
    if (isMoment(type) && c.stiff) for (const yy of [y, y + b.d - b.tf]) v.rect(-X + c.tf, yy, c.d - 2 * c.tf, c.ts, F.PLATE)
    box(gap, y, reach - gap, b.d, F.LIGHT); box(gap, y, reach - gap, b.tf); box(gap, y + b.d - b.tf, reach - gap, b.tf)
    if (isMoment(type)) {
      const w = p.web; const y0 = y + (b.d - w.L) / 2; box(0, y0, w.a + w.leh, w.L, F.PLATE); for (let q = 0; q < w.rows; q++) v.bolt(at(w.a), y0 + (w.L - (w.rows - 1) * w.pitch) / 2 + q * w.pitch, p.bolt.d)
      if (type === 'direct_welded_moment') for (const yy of [y, y + b.d - b.tf]) v.line(at(4), yy - 2, at(4), yy + b.tf + 2, F.WELD, 4)
      else { const q = p.plate; const len = Math.min(reach, type === 'bolted_flange_plate' ? q.first + (q.rows - 1) * q.pitch + q.end : q.free + q.Lw); for (const yy of [y - q.t, y + b.d]) box(0, yy, len, q.t, F.PLATE); if (type === 'bolted_flange_plate') for (let n = 0; n < q.rows; n++) for (const yy of [y - q.t, y + b.d - b.tf]) v.line(at(q.first + n * q.pitch), yy - 5, at(q.first + n * q.pitch), yy + q.t + b.tf + 5, F.BOLT, 2.5) }
    } else {
      const g = p.plate ?? p.angle; const yt = y + p.beam.top - (g.L - (p.rows - 1) * p.pitch) / 2
      const width = type === 'shear_tab' ? g.a + (p.columns - 1) * (p.columns > 1 ? p.gauge : 0) + g.leh : type === 'shear_end_plate' ? Math.max(g.t, 8) : g.b1
      box(0, yt, width, g.L, F.PLATE)
      for (let q = 0; q < p.rows; q++) { const yy = y + p.beam.top + q * p.pitch; if (type === 'shear_tab') for (let n = 0; n < p.columns; n++) v.bolt(at(g.a + n * (p.columns > 1 ? p.gauge : 0)), yy, p.bolt.d); else if (type === 'shear_end_plate') v.line(at(-c.tf - 8), yy, at(g.t + 10), yy, F.BOLT, 2.5); else if (p.atBeam === 'BOLT') v.bolt(at(g.g1), yy, p.bolt.d) }
    }
    v.text(at(reach * 0.72), y + b.d / 2 + 5 / k, `${vi ? s.name[0] : s.name[1]}`); v.text(at(reach * 0.72), y + b.d / 2 + 22 / k, `${show(b.d)} × ${show(b.bf)} × ${show(b.tf)} × ${show(b.tw)}`, { fill: F.MUTED, 'font-size': 12 })
  }
  f.text(280, 24, vi ? 'Mặt đứng, trục mạnh của cột' : 'Elevation, strong axis of the column'); f.text(730, 24, vi ? 'Mặt bằng' : 'Plan')
  const half = Math.max(c.d, c.bf) / 2 + 220; const q = 125 / half; const w = f.view(730, 205, q)
  for (const s of on) { const b = i[s.id].beam; const a = s.flange ? c.d / 2 + 6 : c.tw / 2 + Math.max(6, SIZE[i[s.id].type](part(i, s))[1]); const L = half - a; if (s.flange) { w.rect(s.dir > 0 ? a : -half, -b.bf / 2, L, b.bf, F.LIGHT); w.rect(s.dir > 0 ? a : -half, -b.tw / 2, L, b.tw) } else { const y = s.id === 'front' ? a : -half; w.rect(-b.bf / 2, y, b.bf, L, F.LIGHT); w.rect(-b.tw / 2, y, b.tw, L) } }
  for (const x of [-c.d / 2, c.d / 2 - c.tf]) w.rect(x, -c.bf / 2, c.tf, c.bf, F.PLATE)
  w.rect(-c.d / 2 + c.tf, -c.tw / 2, c.d - 2 * c.tf, c.tw, F.PLATE)
  for (const s of on) { const [x, y, a] = { right: [half, -12 / q, 'end'], left: [-half, -12 / q, 'start'], front: [i[s.id].beam.bf / 2 + 6 / q, half - 4 / q, 'start'], back: [i[s.id].beam.bf / 2 + 6 / q, -half + 12 / q, 'start'] }[s.id]; const t = vi ? s.name[0] : s.name[1]; w.text(x, y, t, { 'text-anchor': a, 'font-size': 12 }) }
  f.text(730, 372, `${vi ? 'Cột' : 'Column'} ${show(c.d)} × ${show(c.bf)} × ${show(c.tf)} × ${show(c.tw)}`)
  return f
}
