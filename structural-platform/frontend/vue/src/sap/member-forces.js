/** Load cases of a connection calculator whose forces come from one member end. Input: frames of a force book. */
import { parsePositions, rowsAt } from './design.js'
import { limitCases } from './fit.js'
import { FORCE_KEYS, isEnvelope } from './force-book.js'

/** Calculators whose forces all come from one member end. */
export const takesOneFrame = calculator => calculator.loads.every(([k]) => ['N', 'V', 'M'].includes(k))
const AT_BASE = new Set(['simple_base', 'moment_base', 'stiffened_base', 'shear_lug', 'headed_anchor', 'hooked_anchor', 'expansion_anchor', 'undercut_anchor', 'screw_anchor', 'adhesive_anchor'])
/** Ends by the project's drawing convention: column and parapet upward, rafter from the ridge down, canopy from the column outward. */
export function usualEnds(role, id) { const upright = role === 'column' || role === 'parapet'; return upright && !AT_BASE.has(id) ? { start: false, end: true } : { start: true, end: false } }
export const usualRole = id => (AT_BASE.has(id) || ['bolted_column_splice', 'welded_column_splice'].includes(id) ? 'column' : id === 'embedded_plate' ? 'canopy' : ['brace_gusset', 'hss_slotted_gusset', 'clevis_pin', 'hss_splice'].includes(id) ? 'other' : 'rafter')

export const SOURCE = { N: 'P', V: 'V2', M: 'M3' }
export const itemOf = f => {
  const cases = f.rows.map((r, i) => ({ record_id: `${f.frame}:${i}`, frame: f.frame, case_kind: 'combination', output_case: r.case, step_type: r.step, step_num: r.num, element: r.element, station: r.station, element_station: r.elem, station_m: r.station, concurrency: isEnvelope(r) ? 'envelope' : 'concurrent', forces: r.forces }))
  return { frame: f.frame, length_m: f.L ?? f.last, ends: { faces: null }, cases, rows: cases }
}
/** Positions of one frame: [name, station]. The first and last stations of SAP2000 are the faces of the end offsets. */
export function marksOf(frame, ends) {
  const custom = parsePositions(ends.custom, frame.L ?? frame.last); if (custom === null) return null
  return [...(ends.start ? [['start', frame.first]] : []), ...(ends.end ? [['end', frame.last]] : []), ...custom.map(x => ['custom', x])]
}
/**
 * Max and Min rows of an envelope give a range for each component, not simultaneous values. Every real vector lies inside the
 * box of these ranges, so its corners are taken: N at both ends with the larger |V| and |M|. The embedded plate adds V·e to M
 * with their signs, so all corners are kept there.
 */
function envelopeCorners(rows, loads, signed) {
  const range = Object.fromEntries(FORCE_KEYS.map(k => [k, [Math.min(...rows.map(r => r.forces[k])), Math.max(...rows.map(r => r.forces[k]))]]))
  const larger = ([a, b]) => (Math.abs(a) > Math.abs(b) ? a : b); const worst = Object.fromEntries(FORCE_KEYS.map(k => [k, larger(range[k])]))
  const free = loads.filter(k => k === 'N' || signed); let out = [{ forces: worst, label: '' }]
  for (const k of free) { const [a, b] = range[SOURCE[k]]; if (a !== b) out = out.flatMap(o => [[a, 'min'], [b, 'max']].map(([v, t]) => ({ forces: { ...o.forces, [SOURCE[k]]: v }, label: `${o.label}${o.label ? ' ' : ''}${k}${t}` }))) }
  return out.map(o => ({ ...o, label: o.label || 'max' }))
}
/** The name of a case says that it comes from an envelope, so the page and the report can say it too. */
export const envelopeTail = label => ` [Env ${label}]`
export const round = v => Number(v.toFixed(4)) || 0
/**
 * Load cases for one calculator. Forces keep the signs of SAP2000. At End J a positive V2 pushes the member downwards on its
 * support, at End I a negative one does; the embedded plate adds V·e to M, so its V is turned at End J.
 */
export function buildCases(calculator, frames, ends, names) {
  const loads = calculator.loads.map(l => l[0]); const signed = calculator.id === 'embedded_plate'; const picked = new Set(names); const out = []; const missing = []; const peak = Object.fromEntries(FORCE_KEYS.map(k => [k, 0]))
  for (const f of frames) {
    const marks = marksOf(f, ends); if (marks === null) return { error: 'CUSTOM', cases: [], rows: [], missing: [], left: [] }
    const unique = marks.filter((k, i) => marks.findIndex(o => Math.abs(o[1] - k[1]) <= 1e-6) === i)
    const item = itemOf({ ...f, rows: f.rows.filter(r => picked.has(r.case)) }); if (!item.rows.length) continue
    const add = (r, combo, forces, more = {}) => {
      for (const k of FORCE_KEYS) peak[k] = Math.max(peak[k], Math.abs(forces[k]))
      const turned = signed && (r.mark === 'end' || (r.mark === 'custom' && r.station_m > (f.L ?? f.last) / 2))
      const where = { start: 'I', end: 'J' }[r.mark] ?? `${Number(r.station_m.toFixed(2))}m`; const tail = more.envelope ? envelopeTail(more.envelope) : ''
      out.push({ frame: f.frame, where, station: r.station_m, combo, forces, interpolated: String(r.record_id).startsWith('approx-'), envelope: null, ...more,
        name: `${f.frame} ${where} · ${combo}`.slice(0, 60 - tail.length) + tail, ...Object.fromEntries(loads.map(k => [k, round(forces[SOURCE[k]] * (k === 'V' && turned ? -1 : 1))])) })
    }
    const envelopes = new Map(); const have = new Set(); const combos = [...new Set(item.rows.map(r => r.output_case))]; const spot = (x, name) => `${x.toFixed(6)}|${name}`
    for (const r of rowsAt(item, unique)) {
      if (r.concurrency === 'missing') continue
      const mark = unique.find(k => Math.abs(k[1] - r.station_m) <= 1e-6); if (mark) have.add(spot(mark[1], r.output_case))
      if (r.concurrency === 'concurrent') { add(r, [r.output_case, r.step_type, r.step_num].filter(Boolean).join(' '), r.forces); continue }
      const id = `${r.mark}|${r.station_m.toFixed(6)}|${r.output_case}`; if (!envelopes.has(id)) envelopes.set(id, []); envelopes.get(id).push(r)
    }
    // Nothing is left out in silence: every combination without forces at a position is named.
    for (const [, x] of unique) { const none = combos.filter(name => !have.has(spot(x, name))); if (none.length) missing.push(`${f.frame} (${Number(x.toFixed(3))} m)${none.length < combos.length ? `: ${none.slice(0, 3).join(', ')}${none.length > 3 ? ` +${none.length - 3}` : ''}` : ''}`) }
    for (const rows of envelopes.values()) for (const c of envelopeCorners(rows, loads, signed)) add(rows[0], rows[0].output_case, c.forces, { envelope: c.label })
  }
  const kept = out.length ? limitCases(out, loads) : []
  const used = new Set(loads.map(k => SOURCE[k])); const left = FORCE_KEYS.filter(k => !used.has(k) && peak[k] > 0.5).map(k => ({ key: k, value: peak[k], unit: k === 'T' || k.startsWith('M') ? 'kN·m' : 'kN' }))
  return { error: null, rows: kept, total: out.length, cases: kept.map(r => ({ name: r.name, ...Object.fromEntries(loads.map(k => [k, r[k]])) })), missing, left }
}
