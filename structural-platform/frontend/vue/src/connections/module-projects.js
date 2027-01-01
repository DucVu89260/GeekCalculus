/** Saved projects of the connection modules. Only fields the calculator declares are taken from a file. */
import { defaults, fieldsOf, read, write } from '../../../../steel-connections/modules/base.mjs'
import { pickersOf } from '../../../../steel-connections/modules/library.mjs'

const FORMAT = 'geekcalculus-connection'
const key = user => `geekcalculus-connections:${user?.id ?? 'local'}`
export const newCase = (calculator, name) => ({ name, ...Object.fromEntries(calculator.loads.map(([k]) => [k, 0])) })
export const makeProject = ({ calculator, name, form, savedAt }) => JSON.parse(JSON.stringify({ format: FORMAT, version: 1, connection: calculator.id, name: name.trim(), savedAt, form }))
const readAll = (storage, user) => { try { const rows = JSON.parse(storage.getItem(key(user)) ?? '[]'); return Array.isArray(rows) ? rows.filter(r => typeof r?.name === 'string' && r.form) : [] } catch { return [] } }
export const readProjects = (storage, user, calculator) => readAll(storage, user).filter(r => r.connection === calculator.id)
export function writeProjects(storage, user, calculator, rows) { storage.setItem(key(user), JSON.stringify([...readAll(storage, user).filter(r => r.connection !== calculator.id), ...rows])) }
export function openProject(calculator, project) {
  if (project?.format !== FORMAT || project.version !== 1 || project.connection !== calculator.id || typeof project.name !== 'string' || !project.form) return null
  // No library fill here: a file without a valid library choice opens as manual input with the plain field defaults.
  // A grade that is no longer in the material library is kept: the page then reports it as missing instead of changing it.
  const form = defaults(calculator, false); const given = calculator.upgrade?.(project.form) ?? project.form // names of fields in older files
  if (['LRFD', 'ASD'].includes(given.method)) form.method = given.method
  for (const f of fieldsOf(calculator)) {
    // `absent`: the value on the safe side for an input that older files do not have.
    const v = read(given, f.key) ?? (f.kind === 'num' ? read(given, f.key) : f.absent)
    if (f.kind === 'select' && read(given, f.key) === null && calculator.upgrade) { write(form, f.key, null); continue } // the older file has no valid choice: the page asks for one
    if (f.kind === 'num' ? Number.isFinite(v) || v === null : f.kind === 'check' ? typeof v === 'boolean' : f.options.some(o => o[0] === v) || (f.library && typeof v === 'string' && v.length <= 64)) write(form, f.key, v)
  }
  // Names of the chosen shapes and grades. They show only while the values still agree with the library.
  form.library = Object.fromEntries(pickersOf(calculator).map(p => [p.id, given.library?.[p.id]]).filter(([, v]) => typeof v === 'string' && v.length <= 80))
  if (Array.isArray(given.cases) && given.cases.length) form.cases = given.cases.slice(0, 200).filter(c => c && typeof c === 'object').map((c, i) => ({ name: String(c.name ?? i + 1).slice(0, 60), ...Object.fromEntries(calculator.loads.map(([k]) => [k, Number.isFinite(c[k]) ? c[k] : 0])) }))
  return { name: project.name.slice(0, 120), form }
}
export function parseProject(calculator, text) { try { return openProject(calculator, JSON.parse(text)) } catch { return null } }
