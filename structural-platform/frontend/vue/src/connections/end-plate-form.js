/** Form of the extended end-plate page (mm, MPa, kN, kN·m), its conversion to the core (N, mm) and saved projects. */
import { BOLT_DIAMETERS, BOLT_GRADES, TYPES, checkConnection, proposeBoltsAndPlate } from '../../../../steel-connections/extended-end-plate.mjs'

export { BOLT_DIAMETERS, BOLT_GRADES, TYPES }
export const newCase = name => ({ name, M: 0, V: 0, N: 0, Vc: 0 })
export const defaultForm = () => ({
  method: 'LRFD', type: '4E', plateModel: 'THICK',
  beam: { d: 600, bf: 200, tf: 12, tw: 8, Fy: 345, Fu: 450 },
  column: { d: 500, bf: 250, tf: 20, tw: 12, k: 28, Fy: 345, Fu: 450, top: null, continuity: false, bs: 110, ts: 12, Fys: 345, clip: null, Ls: null, tdp: null, P: 0, bothSides: false, Mother: 0 },
  plate: { bp: 220, tp: 22, Fy: 345, Fu: 450, g: 120, pfi: 40, pfo: 40, de: 40, pb: 75 },
  bolt: { d: 24, grade: '10.9', threads: 'N', tightening: 'PRETENSIONED' },
  stiffener: { ts: 10, L: 270, Fy: 345 },
  weld: { Fexx: 482, flange: 'FILLET', flangeLeg: 10, webLeg: 6, stiffenerLeg: 8, contLeg: 8, contWebLeg: 6 },
  cases: [{ name: '1', M: 350, V: 180, N: 0, Vc: 0 }],
})

/** Chosen library items by part; a choice shows only while the values agree with it. The default input is ASTM A572 Gr.50 and E70XX. */
export const usualLibrary = () => ({ beam: 'astm_a572_50', column: 'astm_a572_50', plate: 'astm_a572_50', weld: 'aws_e70xx' })

const num = v => (v === '' || v === null || v === undefined ? NaN : Number(v))
export function toInput(form) {
  const numbers = (o, scale = {}) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? v : num(v) * (scale[k] ?? 1)]))
  const top = form.column.top
  return {
    method: form.method, type: form.type, plateModel: form.plateModel,
    beam: numbers(form.beam), plate: numbers(form.plate), stiffener: numbers(form.stiffener),
    column: { ...numbers(form.column, { P: 1e3, Mother: 1e6 }), top: top === null || top === '' ? null : num(top) },
    bolt: { ...form.bolt, d: Number(form.bolt.d) },
    weld: { ...numbers(form.weld), flange: form.weld.flange },
    cases: form.cases.map((c, i) => ({ name: String(c.name || i + 1), M: num(c.M) * 1e6, V: num(c.V) * 1e3, N: num(c.N) * 1e3, Vc: num(c.Vc) * 1e3 || 0 })),
  }
}
export const calculate = form => checkConnection(toInput(form))
/** Applies the proposed bolt, plate and stiffener to a copy of the form; null when no listed size works. */
export function propose(form) {
  const p = proposeBoltsAndPlate(toInput(form))
  if (!p) return null
  return { ...form, bolt: p.bolt, plate: p.plate, stiffener: form.type === '4E' ? form.stiffener : p.stiffener }
}

// ---- saved projects ----
const FORMAT = 'geekcalculus-end-plate'
const key = user => `geekcalculus-end-plates:${user?.id ?? 'local'}`
export const makeProject = ({ name, form, savedAt }) => JSON.parse(JSON.stringify({ format: FORMAT, version: 1, name: name.trim(), savedAt, form }))
export function readProjects(storage, user) {
  try { const rows = JSON.parse(storage.getItem(key(user)) ?? '[]'); return Array.isArray(rows) ? rows.filter(r => typeof r?.name === 'string' && r.form) : [] } catch { return [] }
}
export function writeProjects(storage, user, rows) { storage.setItem(key(user), JSON.stringify(rows)) }

const CHOICES = { method: ['LRFD', 'ASD'], type: TYPES, plateModel: ['THICK', 'PRYING'], threads: ['N', 'X'], tightening: ['PRETENSIONED', 'SNUG'], flange: ['FILLET', 'CJP'] }
/** Files can be edited by hand, so only known fields with the expected kind of value are taken over. */
function merge(base, given) {
  const out = {}
  for (const [k, v] of Object.entries(base)) {
    const g = given?.[k]
    if (v && typeof v === 'object') out[k] = merge(v, g)
    else if (CHOICES[k]) out[k] = CHOICES[k].includes(g) ? g : v
    // A bolt grade that is no longer in the library is kept and reported as missing input.
    else if (k === 'grade') out[k] = typeof g === 'string' && g.length <= 64 ? g : v
    else if (typeof v === 'boolean') out[k] = typeof g === 'boolean' ? g : v
    else out[k] = Number.isFinite(g) || g === null ? g : v
  }
  return out
}
export function openProject(project) {
  if (project?.format !== FORMAT || project.version !== 1 || typeof project.name !== 'string' || !project.form) return null
  const { cases, ...base } = defaultForm()
  const rows = Array.isArray(project.form.cases) ? project.form.cases.slice(0, 200).filter(c => c && typeof c === 'object') : cases
  const form = { ...merge(base, project.form), cases: rows.map((c, i) => ({ ...merge(newCase(''), { ...c, name: 0 }), name: String(c.name ?? i + 1).slice(0, 60) })) }
  if (!BOLT_DIAMETERS.includes(form.bolt.d)) form.bolt.d = 24
  form.library = Object.fromEntries(Object.keys(usualLibrary()).map(k => { const v = project.form.library?.[k]; return [k, typeof v === 'string' && v.length <= 64 ? v : ''] }))
  return { name: project.name.slice(0, 120), form }
}
export function parseProject(text) { try { return openProject(JSON.parse(text)) } catch { return null } }
