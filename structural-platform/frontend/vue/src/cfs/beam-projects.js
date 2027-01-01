/**
 * Saved beams: the whole form, the design method and the library sections it uses. Kept in this browser per account,
 * and as a .json file that can be moved to another computer. Opening checks every field, because files can be edited.
 */
import { DEFAULT_EDITION, EDITIONS } from './load-combinations.js'
import { CASES, LOAD_TYPES, buildSection, defaultForm, defaultSection, evenPositions, newLoad, resizeSpans } from './beam-form.js'
import { addSection } from './cfs-import.js'

const FORMAT = 'geekcalculus-cfs-beam'
const key = user => `geekcalculus-cfs-beams:${user?.id ?? 'local'}`
const copy = value => JSON.parse(JSON.stringify(value))

export function readProjects(storage, user) {
  try {
    const rows = JSON.parse(storage.getItem(key(user)) ?? '[]')
    return Array.isArray(rows) ? rows.filter(r => typeof r?.name === 'string' && r.form) : []
  } catch { return [] }
}
export function writeProjects(storage, user, rows) { storage.setItem(key(user), JSON.stringify(rows)) }

export function makeProject({ name, form, library, method, savedAt }) {
  const used = new Set(form.spanSections.filter(Boolean))
  return copy({ format: FORMAT, version: 2, name: name.trim(), savedAt, method, form, sections: library.filter(r => used.has(r.name)) })
}
/** Adds or replaces by name, newest first. */
export const saveProject = (rows, project) => [project, ...rows.filter(r => r.name !== project.name)]

const number = (v, fallback) => (Number.isFinite(v) ? v : fallback)
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback)
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max).filter(x => x && typeof x === 'object') : [])
const section = s => {
  const out = defaultSection(oneOf(s?.type, ['C', 'Z', 'BOX'], 'Z'))
  for (const k of Object.keys(out)) if (k !== 'type') out[k] = number(s?.[k], out[k])
  return out
}
const place = v => (v === null || v === undefined || v === '' ? null : number(v, NaN))
const loadItem = l => ({ case: l.case, type: oneOf(l.type, LOAD_TYPES, 'UNIFORM'), angle: number(l.angle, null), w: number(l.w, null), w2: number(l.w2, null), x1: place(l.x1), x2: place(l.x2), bearing: l.bearing === undefined ? 50 : place(l.bearing) })
/** Version 1 kept full-length loads, segment loads and loads across the web in three lists. */
const oldLoads = f => [
  ...CASES.filter(k => Number.isFinite(f.loads?.[k]) && f.loads[k] !== 0).map(k => newLoad(k, f.loads[k])),
  ...[[f.segmentLoads, 0], [f.weakAxisLoads, 90]].flatMap(([rows, angle]) => list(rows, 200).map(l => newLoad(l.case, l.w, { angle, x1: l.x1, x2: l.x2 }))),
]

/** Turns a stored or loaded project into {name, method, form, library}, or null when it is not one of ours. */
export function openProject(raw, library) {
  if (raw?.format !== FORMAT || ![1, 2].includes(raw.version) || !raw.form || !Array.isArray(raw.form.spans) || !raw.form.spans.length) return null
  const f = raw.form
  const form = defaultForm()
  form.section = section(f.section)
  form.material = { grade: /^[\w .-]{1,40}$/.test(f.material?.grade ?? '') ? f.material.grade : 'G350', Fy: number(f.material?.Fy, null), Fu: number(f.material?.Fu, null), ductilityTests: f.material?.ductilityTests === true }
  form.scheme = oneOf(f.scheme, ['SIMPLE', 'CONTINUOUS', 'CONTINUOUS_LAPPED'], form.scheme)
  resizeSpans(form, f.spans.length)
  form.spans = form.spans.map((_, i) => number(f.spans[i], null))
  for (const k of ['left', 'right']) form.overhangs[k] = { length: f.overhangs?.[k] ? number(f.overhangs[k].length, null) : 0, braces: String(f.overhangs?.[k]?.braces ?? '').slice(0, 500) }
  form.laps = form.laps.map((_, i) => ({ left: number(f.laps?.[i]?.left, 0), right: number(f.laps?.[i]?.right, 0) }))
  form.braces = form.spans.map((_, i) => ({ count: number(f.braces?.[i]?.count, 0), positions: String(f.braces?.[i]?.positions ?? '').slice(0, 500) }))
  const spaced = oneOf(f.braceMode, ['EVEN', 'MANUAL'], form.braces.some(b => b.positions.trim()) ? 'MANUAL' : 'EVEN')
  // Version 1 mixed both ways: spans without own positions were spaced evenly.
  if (spaced === 'MANUAL' && !f.braceMode) form.braces.forEach((b, i) => { if (!b.positions.trim()) b.positions = evenPositions(b.count, form.spans[i]).join(', ') })
  form.braceMode = spaced
  for (const k of ['topBrace', 'bottomBrace']) form[k] = oneOf(f[k], ['CONTINUOUS', 'POINTS', 'SUPPORTS'], 'SUPPORTS')
  form.support = { webBolted: f.support?.webBolted === true, bearingLength: number(f.support?.bearingLength, null), fastened: f.support?.fastened === true }
  for (const k of ['lapsBraced', 'inflectionPointAsBrace', 'cbAuto', 'nestedZConfirmed', 'boxAsSingleWebs', 'selfWeight', 'selfWeightAcross']) form[k] = f[k] === true
  form.weakSupports = oneOf(f.weakSupports, ['BRACES', 'SUPPORTS'], 'BRACES')
  form.cases = CASES.filter(k => k === 'D' || (Array.isArray(f.cases) && f.cases.includes(k)))
  form.loadItems = (Array.isArray(f.loadItems) ? list(f.loadItems, 300) : oldLoads(f)).filter(l => form.cases.includes(l.case)).map(loadItem)
  form.combinations = list(f.combinations, 300).filter(c => ['LRFD', 'ASD', 'deflection'].includes(c.method)).map(c => ({ method: c.method, ...Object.fromEntries(form.cases.map(k => [k, number(c[k], 0)])) }))
  form.combinationCode = oneOf(f.combinationCode, Object.keys(EDITIONS), DEFAULT_EDITION)
  form.deflectionLimit = number(f.deflectionLimit, null)
  // A different section under the same name in the library is kept; the project's own one gets a new name.
  let rows = library
  const names = new Map()
  for (const s of list(raw.sections, 60)) {
    const own = section(s.section)
    if (typeof s.name !== 'string' || buildSection(own).status !== 'COMPUTED') continue
    const added = addSection(rows, s.name.slice(0, 60), own)
    rows = added.rows; names.set(s.name, added.name)
  }
  // An unknown section keeps its name, so the page asks for it instead of using another one.
  form.spanSections = form.spans.map((_, i) => { const name = typeof f.spanSections?.[i] === 'string' ? f.spanSections[i] : ''; return names.get(name) ?? name })
  return { name: String(raw.name ?? '').slice(0, 120), method: oneOf(raw.method, ['LRFD', 'ASD'], 'ASD'), form, library: rows }
}
export function parseProject(text, library) {
  try { return openProject(JSON.parse(text), library) } catch { return null }
}
