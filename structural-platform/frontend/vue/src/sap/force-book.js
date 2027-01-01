/** Frame forces of a SAP2000 model as plain data, whatever they were read from. Nothing here knows about Excel, files or the page. */
import { DEFAULT_PREFIXES, classifyFrames } from './roles.js'

export const FORCE_KEYS = ['P', 'V2', 'V3', 'T', 'M2', 'M3']
const isCombination = r => /^comb/i.test(r.type)
export const isEnvelope = r => /^(max|min)$/i.test(r.step.trim())
/** Member type said by the file name, for a file without the section table: "…_COL_…", "…_RAFTER_…", "…_CANOPY_…". */
export function roleOfFile(name) {
  const words = new Set(String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/))
  const found = Object.entries({ column: ['col', 'cols', 'column', 'columns', 'cot'], rafter: ['rafter', 'rafters', 'keo'], parapet: ['parapet', 'parapets'], canopy: ['canopy', 'canopies'] }).filter(([, list]) => list.some(w => words.has(w)))
  return found.length === 1 ? found[0][0] : null
}
/**
 * Frames with their type, stations and forces; nothing is filtered yet. Every source (Excel, or the SAP2000 read of a project item) gives the same input:
 * forces: [{ frame, case, type, step, num, element, station, elem, forces: { P, V2, V3, T, M2, M3 } }] in kN, kN·m and m, where type is the CaseType of SAP2000
 *   ('Combination' or a load case type, '' when unknown), step is 'Max', 'Min' or another step name, and elem is the station within the analysis element;
 * sections: Map frame -> section name; connectivity: Map frame -> { i, j, L }; joints: Map joint -> [x, y, z]. The three maps may be empty. `manual` holds member types set by hand.
 */
export function buildBook(filename, { forces, sections, connectivity, joints }, prefixes = DEFAULT_PREFIXES, manual = {}) {
  const rows = Map.groupBy(forces, r => r.frame); const origin = [0, 0, 0]
  const points = Object.fromEntries([...joints].map(([id, xyz]) => [id, { xyz }]))
  // Without coordinates the direction stays unknown; the whole model in the tables still helps to find what a canopy is fixed to.
  const names = new Set([...rows.keys(), ...connectivity.keys()])
  const given = sections.size ? null : roleOfFile(filename)
  const listed = classifyFrames({ points, frames: [...names].map(frame => ({ frame, section: sections.get(frame) ?? '', point_i: connectivity.get(frame)?.i, point_j: connectivity.get(frame)?.j })) }, prefixes, given ? Object.fromEntries([...rows.keys()].map(f => [f, given])) : manual)
  const frames = listed.filter(f => rows.has(f.frame)).map(f => {
    const own = rows.get(f.frame); let first = Infinity; let last = -Infinity; for (const r of own) { first = Math.min(first, r.station); last = Math.max(last, r.station) }
    const link = connectivity.get(f.frame); const known = link && joints.has(link.i) && joints.has(link.j); const span = known ? Math.hypot(...joints.get(link.i).map((v, k) => v - joints.get(link.j)[k])) : NaN
    const L = [link?.L, span].find(v => v > 0) ?? null
    return { frame: f.frame, section: f.section, role: f.role, direction: known ? f.direction : 'UNKNOWN', a: known ? f.a : origin, L, first, last, offsetJ: L === null ? null : Math.max(0, L - last), joints: link ? [link.i, link.j] : null, rows: own }
  }).sort((a, b) => a.frame.localeCompare(b.frame, 'en', { numeric: true }))
  const combos = [...Map.groupBy(forces, r => r.case)].map(([name, own]) => ({ name, combination: own[0].type === '' ? null : isCombination(own[0]), envelope: own.some(isEnvelope) }))
  return { filename, frames, combos, count: forces.length }
}
/** Several files read as one. A frame that comes again takes its newer forces. */
export function joinBooks(books) {
  const frames = new Map(books.flatMap(b => b.frames.map(f => [f.frame, f]))); const combos = new Map()
  for (const c of books.flatMap(b => b.combos)) { const old = combos.get(c.name); combos.set(c.name, old ? { ...old, envelope: old.envelope || c.envelope } : c) }
  return { filename: books.map(b => b.filename).join(', '), frames: [...frames.values()].sort((a, b) => a.frame.localeCompare(b.frame, 'en', { numeric: true })), combos: [...combos.values()], count: [...frames.values()].reduce((n, f) => n + f.rows.length, 0) }
}
