/** What an item looked like when its SAP2000 model was read, so that a later change asks for a new read. */
import { shared } from './summary.js'

/** Newest revision of a slot; lists come newest first. */
export const latest = (records, kind, slot) => records.find(r => r.kind === kind && r.slot === slot) ?? null

/** Values of an item that its model is built from. Lists are kept as text. */
const BUILT = ['D', 'W', 'bays', 'bay', 'spans', 'he', 'roof', 'slopeBy', 'theta', 'percent', 'hr', 'hasParapet', 'hp', 'overhang', 'canopy', 'skylight', 'D_lines', 'D_b', 'MEDL_lines', 'MEDL_b', 'COL_lines', 'COL_b', 'COL1_lines', 'COL1_b', 'MELL_lines', 'MELL_b', 'LR_by', 'LR_q', 'LR_At', 'LR_b']
function digest(text) { let h = 5381; for (const c of text) h = (h * 33 + c.codePointAt(0)) % 4294967296; return `${text.length}:${h.toString(16)}` }
const lines = list => list.map(l => [l.name, l.zone, l.by, l.q, l.t, l.gamma].map(v => v ?? '').join('|')).join('\n')
/** Small values of an item that the model depends on, with the revision of its wind loads. */
export function modelBasis(project, item, records) {
  const s = shared(project, item); const wind = latest(records, 'wind', 'mwfrs')
  return { ...Object.fromEntries(BUILT.filter(k => item[k] !== undefined).map(k => [k, Array.isArray(item[k]) ? digest(lines(item[k])) : item[k]])), ...(s.V === null ? {} : { V: s.V }), ...(s.exposure ? { exposure: s.exposure } : {}), ...(s.method ? { method: s.method } : {}), ...(wind ? { wind: wind.revision } : {}) }
}
