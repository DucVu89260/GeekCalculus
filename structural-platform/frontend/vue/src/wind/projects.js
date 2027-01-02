/** Saved projects of the wind calculators. Only fields the calculator declares are taken from a file. */
import { defaults, fieldsOf, forEdition } from '../../../../standards/wind/core.mjs'
import { hasSapLoads, sapForm } from '../../../../standards/wind/sap-loads.mjs'
import { vietnamForm } from '../../../../standards/wind/vietnam-basis.mjs'

const FORMAT = 'geekcalculus-wind'
const key = user => `geekcalculus-wind:${user?.id ?? 'local'}`
export const makeProject = ({ calculator, name, form, vietnam, sap, savedAt }) => JSON.parse(JSON.stringify({ format: FORMAT, version: 1, calculator: calculator.id, name: name.trim(), savedAt, form, vietnam, sap }))
const readAll = (storage, user) => { try { const rows = JSON.parse(storage.getItem(key(user)) ?? '[]'); return Array.isArray(rows) ? rows.filter(r => typeof r?.name === 'string' && r.form) : [] } catch { return [] } }
export const readProjects = (storage, user, calculator) => readAll(storage, user).filter(r => r.calculator === calculator.id)
export function writeProjects(storage, user, calculator, rows) { storage.setItem(key(user), JSON.stringify([...readAll(storage, user).filter(r => r.calculator !== calculator.id), ...rows])) }
export function openProject(calculator, project) {
  if (project?.format !== FORMAT || project.version !== 1 || project.calculator !== calculator.id || typeof project.name !== 'string' || !project.form) return null
  const of = forEdition(calculator, project.form.edition); const form = defaults(of)
  for (const f of fieldsOf(of)) {
    const v = project.form[f.key]
    if (f.kind === 'num' ? Number.isFinite(v) || v === null : f.kind === 'check' ? typeof v === 'boolean' : f.options.some(o => o[0] === v)) form[f.key] = v
  }
  return { name: project.name.slice(0, 120), form, vietnam: vietnamForm(project.vietnam), ...(hasSapLoads(calculator.id) && { sap: sapForm(calculator.id, project.sap) }) }
}
export function parseProject(calculator, text) { try { return openProject(calculator, JSON.parse(text)) } catch { return null } }
