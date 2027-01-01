/**
 * Load cases of the beam-to-column joint: several members of a force book, each with its own position, joined by load combination.
 * The forces of one case act together, so a combination is used only when every chosen member has it.
 */
import { compute } from '../../../../steel-connections/modules/base.mjs'
import { KINDS, SIDES, active } from '../../../../steel-connections/modules/joint.mjs'
import { parsePositions, rowsAt } from './design.js'
import { FORCE_KEYS, isEnvelope } from './force-book.js'
import { envelopeTail, itemOf } from './member-forces.js'

export const MOST = 200
/** 0.01 kN is fine enough for the forces of a joint, and the noise of a released end becomes 0. */
const round = v => Number(v.toFixed(2)) || 0
/** Members of the joint as it is set on the page: the beams that are switched on, then the column. */
export const jointMembers = form => [
  ...SIDES.filter(s => active(form, s)).map(s => ({ id: s.id, key: s.key, name: s.name, flange: s.flange, moment: KINDS[form[s.id].type].loads.some(l => l[0] === 'M') })),
  { id: 'column', name: ['Cột', 'Column'] },
]
/** End at the joint by the drawing convention: top of a column, eave side of a rafter, the column side of a canopy. */
export const usualEnd = role => (role === 'canopy' ? 'start' : 'end')
/** End of `frame` at the joint where the chosen end of the column is, when the tables name the joints. */
export function endAtColumn(frame, column, at) {
  if (!frame?.joints || !column?.joints || !['start', 'end'].includes(at)) return null
  const k = frame.joints.indexOf(column.joints[at === 'start' ? 0 : 1]); return k < 0 || frame.frame === column.frame ? null : ['start', 'end'][k]
}
/** Station of a position: an end-offset face, or one value from joint I ("2.5" or "0.5L"). Null when it cannot be read. */
export function stationOf(frame, { at, custom }) {
  if (at !== 'custom') return at === 'start' ? frame.first : frame.last
  const list = parsePositions(custom, frame.L ?? frame.last); return list?.length === 1 ? list[0] : null
}
/** Combination → step → range of each component. One value gives a range of zero width; Max and Min rows, or two different rows at one station, give a real one. */
function rangesAt(frame, station, names) {
  const item = itemOf({ ...frame, rows: frame.rows.filter(r => names.has(r.case)) }); const out = new Map(); if (!item.rows.length) return out
  for (const r of rowsAt(item, [['at', station]])) {
    if (r.concurrency === 'missing') continue
    const envelope = isEnvelope({ step: r.step_type ?? '' }); const step = envelope ? 'Env' : [r.step_type, r.step_num].filter(Boolean).join(' ')
    const steps = out.get(r.output_case) ?? out.set(r.output_case, new Map()).get(r.output_case); const old = steps.get(step)
    if (old) { old.envelope ||= envelope; for (const k of FORCE_KEYS) old.range[k] = [Math.min(old.range[k][0], r.forces[k]), Math.max(old.range[k][1], r.forces[k])] }
    else steps.set(step, { envelope, interpolated: String(r.record_id).startsWith('approx-'), range: Object.fromEntries(FORCE_KEYS.map(k => [k, [r.forces[k], r.forces[k]]])) })
  }
  return out
}
const larger = ([a, b]) => (Math.abs(a) > Math.abs(b) ? a : b)
/**
 * picks: { right: { frame, at: 'start' | 'end' | 'custom', custom }, …, column }. Every beam needs a frame; the column may be left out.
 * M of the joint is positive with the top flange in tension, M3 of SAP2000 with the bottom flange in tension (local axis 2 upward), so M = −M3 at both ends.
 * With ranges, M and N take both ends (beams on the two sides may add or relieve), V and P the larger size.
 * The joint lets V_c relieve the web of the column. In a knee joint V_c is the same force as the axial force of the rafter and relieves nothing more, and the
 * force table does not tell which case this is; so each case comes with V_c and with V_c = 0.
 */
export function buildJointCases(calculator, form, picks, frames, names) {
  const byName = new Map(frames.map(f => [f.frame, f])); const picked = new Set(names); const empty = { rows: [], missing: [], left: [], wanting: [], unread: [], interpolated: false, envelope: false }
  const members = jointMembers(form).map(m => ({ ...m, pick: picks[m.id], frame: byName.get(picks[m.id]?.frame) }))
  const wanting = members.filter(m => !m.frame && m.id !== 'column').map(m => m.id); const used = members.filter(m => m.frame)
  for (const m of used) m.station = stationOf(m.frame, m.pick)
  const unread = used.filter(m => m.station === null).map(m => m.id); if (wanting.length || unread.length || used.every(m => m.id === 'column')) return { ...empty, wanting, unread }
  for (const m of used) m.cases = rangesAt(m.frame, m.station, picked)
  const keys = calculator.loads.map(l => l[0]); const panel = members.some(m => m.flange && (m.moment || KINDS[form[m.id].type].loads.some(l => l[0] === 'N')))
  const rows = []; const missing = []; const peak = new Map(); let interpolated = false
  for (const combo of names) {
    const without = used.filter(m => !m.cases.has(combo)); if (without.length) { missing.push({ combo, members: without.map(m => m.id) }); continue }
    const steps = used.map(m => m.cases.get(combo)); const all = new Set(steps.flatMap(s => [...s.keys()]))
    for (const step of all) {
      const lacking = used.filter((_, i) => !steps[i].has(step)); if (lacking.length) { missing.push({ combo: `${combo} ${step}`.trim(), members: lacking.map(m => m.id) }); continue }
      let out = [{ label: [], loads: Object.fromEntries(keys.map(k => [k, 0])) }]; let envelope = false
      const both = (k, [a, b]) => { if (b - a <= 1e-3 * Math.max(1, Math.abs(a), Math.abs(b))) { const v = round(larger([a, b])); for (const o of out) o.loads[k] = v; return } out = out.flatMap(o => [[a, 'min'], [b, 'max']].map(([v, t]) => ({ label: [...o.label, k + t], loads: { ...o.loads, [k]: round(v) } }))) }
      const one = (k, r) => { const v = round(larger(r)); for (const o of out) o.loads[k] = v }
      used.forEach((m, i) => {
        const s = steps[i].get(step); const r = s.range; envelope ||= s.envelope; interpolated ||= s.interpolated
        if (m.id === 'column') one('Pc', r.P)
        else { one(`V${m.key}`, r.V2); if (m.flange) { const M = [-r.M3[1], -r.M3[0]]; if (m.moment) both(`M${m.key}`, M); else one(`M${m.key}`, M); both(`N${m.key}`, r.P) } }
        const taken = m.id === 'column' ? ['P', 'V2', 'M3'] : m.flange ? ['P', 'V2', 'M3'] : ['V2']
        for (const k of FORCE_KEYS) if (!taken.includes(k)) { const v = Math.abs(larger(r[k])); const id = `${m.id}|${k}`; if (v > (peak.get(id) ?? 0.5)) peak.set(id, v) }
      })
      const column = used.findIndex(m => m.id === 'column'); const Vc = column < 0 ? 0 : round(Math.abs(larger(steps[column].get(step).range.V2)))
      if (Vc) out = out.flatMap(o => [{ ...o, loads: { ...o.loads, Vc } }, ...(panel ? [{ label: [...o.label, 'Vc=0'], loads: o.loads }] : [])])
      for (const o of out) { const tail = envelope ? envelopeTail(o.label.join(' ') || 'max') : o.label.length ? ` [${o.label.join(' ')}]` : ''; rows.push({ combo: [combo, step === 'Env' ? '' : step].filter(Boolean).join(' '), envelope, tail, ...o.loads }) }
    }
  }
  const left = [...peak].map(([id, value]) => { const [member, key] = id.split('|'); return { member, key, value, unit: key === 'T' || key.startsWith('M') ? 'kN·m' : 'kN' } })
  const unique = [...new Map(rows.map(r => [keys.map(k => r[k]).join('|'), r])).values()]
  return { ...empty, rows: unique, missing, left, interpolated, envelope: unique.some(r => r.envelope) }
}

/** Measures whose largest values keep every case that can govern, whatever the sizes: flange forces of each beam, of both beams together, with V, N, P and V_c. */
function measures(rows) {
  const top = k => Math.max(1e-9, ...rows.map(r => Math.abs(r[k]))); const size = Object.fromEntries(['VR', 'VL', 'VF', 'VB', 'NR', 'NL', 'MR', 'ML', 'Pc', 'Vc'].map(k => [k, top(k)])); const out = []
  for (const k of Object.keys(size)) out.push(r => r[k], r => -r[k])
  out.push(r => Math.abs(r.VF) + Math.abs(r.VB))
  const ARMS = [0.2, 0.4, 0.8, 1.6]; const flange = (r, K, a, s, t) => (s * r[`M${K}`]) / a + (t * r[`N${K}`]) / 2
  for (const s of [1, -1]) for (const K of ['R', 'L']) {
    for (const w of [0.3, 1, 3]) out.push(r => Math.abs(r[`N${K}`]) / size[`N${K}`] + (w * Math.abs(r[`V${K}`])) / size[`V${K}`], r => (s * r[`M${K}`]) / size[`M${K}`] + (w * Math.abs(r[`V${K}`])) / size[`V${K}`])
    for (const a of ARMS) for (const t of [1, -1]) out.push(r => flange(r, K, a, s, t))
  }
  for (const s of [1, -1]) for (const a of ARMS) for (const b of ARMS) {
    for (const t of [1, -1]) out.push(r => Math.min(flange(r, 'R', a, s, t), flange(r, 'L', b, s, t)))
    for (const t of [1, -1]) {
      const net = r => flange(r, 'R', a, s, s * t) - flange(r, 'L', b, s, s * t)
      for (const v of [0, 1, -1]) out.push(r => net(r) + v * Math.abs(r.Vc), r => (net(r) + v * Math.abs(r.Vc)) * (1 + Math.abs(r.Pc) / size.Pc))
    }
  }
  return out
}
/**
 * The calculators keep 200 cases at most. First the cases that govern a check with the sizes on the page, then the largest of every measure, then the largest overall.
 * `all` tells that nothing was dropped.
 */
export function keepJointCases(calculator, form, rows, most = MOST) {
  let kept = rows
  if (rows.length > most) {
    const result = compute(calculator, { ...form, cases: rows.map((r, i) => ({ ...r, name: String(i) })) })
    const first = result.status === 'COMPUTED' ? result.checks.map(k => rows[Number(k.case)]) : []
    const extreme = measures(rows).map(f => { let best = rows[0]; let value = -Infinity; for (const r of rows) { const v = f(r); if (v > value) { best = r; value = v } } return best })
    const keys = calculator.loads.map(l => l[0]); const size = Object.fromEntries(keys.map(k => [k, Math.max(1e-9, ...rows.map(r => Math.abs(r[k])))])); const weight = r => keys.reduce((s, k) => s + Math.abs(r[k]) / size[k], 0)
    const chosen = new Set([...new Set([...first, ...extreme, ...rows.toSorted((a, b) => weight(b) - weight(a))])].slice(0, most)); kept = rows.filter(r => chosen.has(r))
  }
  const keys = calculator.loads.map(l => l[0])
  return { all: kept.length === rows.length, cases: kept.map(r => ({ name: r.combo.slice(0, 60 - r.tail.length) + r.tail, ...Object.fromEntries(keys.map(k => [k, r[k]])) })) }
}
