/**
 * State of the s2k generator and its file. The file keeps the fields of the earlier Combo generator (loadCases, combinations,
 * comboTemplates, seismicParameters), so files and server copies of that version open here; materials, sections and settings are new.
 */
import { buildPatterns, DEFAULT_SETUP, normalisePattern, symbolOf } from '../../../../s2k/patterns.mjs'
import { DEFAULT_SETTINGS, EDITIONS, formulaOf, generate, nameCombos, signature } from '../../../../s2k/combos.mjs'
import { SHAPES, sectionName, steelMaterial } from '../../../../s2k/properties.mjs'
import { VERSION } from '../../../../s2k/writer.mjs'

export const SCHEMA = '2.0.0'
export const DEFAULT_EXPORT = Object.freeze({ version: VERSION, design: 'LRFD', envelope: false, fileName: 'GeekCalculus' })
const clone = v => JSON.parse(JSON.stringify(v))
export const newCombo = (terms = [], rest = {}) => ({ name: '', type: 'LinearAdditive', csiType: 0, group: 'CUSTOM', method: '', clause: '', auto: false, ...rest, id: `C${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, terms: clone(terms) })
/** What the generated combinations depend on. */
export const basisKey = model => JSON.stringify([model.patterns.map(p => [p.name, symbolOf(p)]), model.settings])

export function newModel() {
  const model = { patterns: buildPatterns(), combos: [], materials: [], sections: [], templates: [], seismicParameters: [], setup: { ...DEFAULT_SETUP }, settings: { ...clone(DEFAULT_SETTINGS) }, output: { ...DEFAULT_EXPORT }, made: '' }
  return regenerate(model).model
}
export const startMaterials = steels => { const row = steels.find(s => s.code === 'gb_q355b_t16'); return [steelMaterial('Q355B-t16', row?.Fy ?? 355, row?.Fu ?? 470, { library: 'gb_q355b_t16' })] }

/** New generated combinations; manual and edited ones stay, and a generated copy of one of them is left out. */
export function regenerate(model) {
  const result = generate(model.patterns, model.settings); if (result.problems.length || result.truncated) return { model, result }
  const manual = model.combos.filter(c => !c.auto); const kept = new Set(manual.map(c => `${c.method || ''}|${signature(c.terms)}`)); const any = new Set(manual.filter(c => !c.method).map(c => signature(c.terms)))
  const made = result.combos.filter(c => !kept.has(`${c.method}|${signature(c.terms)}`) && !any.has(signature(c.terms)))
  // Manual names come first, so that a generated name gives way.
  const named = nameCombos([...manual, ...made], model.patterns.map(p => p.name), model.settings.naming)
  return { model: { ...model, combos: [...named.slice(manual.length), ...named.slice(0, manual.length)], made: basisKey(model) }, result }
}
const freeName = (name, used) => { let n = name; for (let i = 2; used.has(n); i++) n = `${name} (${i})`; return n }
/** A combination with one factor changed. Its name follows when it was the formula; it then counts as manual. */
export function setFactor(model, id, patternName, factor) {
  const order = model.patterns.map(p => p.name)
  return { ...model, combos: model.combos.map(c => {
    if (c.id !== id) return c
    const was = formulaOf(c.terms, order); const terms = c.terms.filter(t => t.loadCaseName !== patternName); if (factor) terms.push({ loadCaseName: patternName, factor })
    terms.sort((a, b) => order.indexOf(a.loadCaseName) - order.indexOf(b.loadCaseName))
    const used = new Set(model.combos.filter(o => o.id !== id).map(o => o.name)); const formula = !c.name || c.name === was || c.name === `${c.method}:${was}`
    return { ...c, terms, auto: false, name: formula ? freeName(formulaOf(terms, order), used) : c.name }
  }) }
}
export function renamePattern(model, from, to) {
  const order = model.patterns.map(p => p.name); const patterns = model.patterns.map(p => (p.name === from ? { ...p, name: to, loadCaseName: p.loadCaseName === from ? to : p.loadCaseName } : p)); const next = patterns.map(p => p.name)
  const combos = model.combos.map(c => { if (!c.terms.some(t => t.loadCaseName === from)) return c; const was = formulaOf(c.terms, order); const terms = c.terms.map(t => (t.loadCaseName === from ? { ...t, loadCaseName: to } : t)); return { ...c, terms, name: c.name.endsWith(was) ? c.name.slice(0, c.name.length - was.length) + formulaOf(terms, next) : c.name } })
  return { ...model, patterns, combos }
}
/** Replaces the patterns; factors of patterns that are gone leave the combinations, and a combination left empty is removed. */
export function replacePatterns(model, patterns) {
  const old = model.patterns.map(p => p.name); const next = patterns.map(p => p.name); const known = new Set(next)
  const combos = model.combos.flatMap(c => { if (c.terms.every(t => known.has(t.loadCaseName))) return [c]; const terms = c.terms.filter(t => known.has(t.loadCaseName)); if (!terms.length) return []; return [{ ...c, terms, name: c.name.endsWith(formulaOf(c.terms, old)) ? formulaOf(terms, next) : c.name }] })
  const seen = new Map(); const unique = combos.filter(c => { const key = `${c.method}|${signature(c.terms)}`; if (seen.has(key)) return false; seen.set(key, true); return true }); const used = new Set()
  return { ...model, patterns, combos: unique.map(c => { const name = freeName(c.name, used); used.add(name); return name === c.name ? c : { ...c, name } }) }
}
export const resizeSection = s => (s.auto ? { ...s, name: sectionName(s.shape, s.dims) } : s)

/** File and server copy. */
export const toPayload = model => ({
  schemaVersion: SCHEMA, loadCases: clone(model.patterns), combinations: clone(model.combos), comboTemplates: clone(model.templates), seismicParameters: clone(model.seismicParameters),
  materials: clone(model.materials), sections: clone(model.sections), settings: { setup: clone(model.setup), combos: clone(model.settings), output: clone(model.output), made: model.made },
})
const fail = code => { throw new Error(code) }
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
/** Only the values whose kind matches the default; a number may be missing where the default is missing. */
const known = (defaults, value) => Object.fromEntries(Object.entries(defaults).map(([k, d]) => { const v = value?.[k]; const fits = d === null ? v === null || Number.isFinite(v) : Array.isArray(d) ? Array.isArray(v) : typeof v === typeof d && (typeof d !== 'number' || Number.isFinite(v)); return [k, fits ? clone(v) : clone(d)] }))
/** Opens a file of this version or of the Combo generator; throws PATTERNS, COMBOS, NAMES or TERMS. */
export function fromPayload(payload) {
  if (!isObject(payload) || !Array.isArray(payload.loadCases) || !payload.loadCases.length) fail('PATTERNS')
  if (!Array.isArray(payload.combinations)) fail('COMBOS')
  if (!payload.loadCases.every(p => isObject(p) && typeof p.name === 'string' && p.name.trim())) fail('PATTERNS')
  const patterns = payload.loadCases.map(normalisePattern); const names = new Set(patterns.map(p => p.name)); if (names.size !== patterns.length) fail('NAMES')
  const combos = payload.combinations.map(c => { if (!isObject(c) || !Array.isArray(c.terms) || c.terms.some(t => !names.has(t?.loadCaseName) || !Number.isFinite(Number(t.factor)) || t.factor === null)) fail('TERMS'); return { ...newCombo(), ...clone(c), name: String(c.name ?? ''), method: c.method ?? '', clause: c.clause ?? '', auto: c.auto === true, id: c.id || newCombo().id, terms: c.terms.map(t => ({ loadCaseName: t.loadCaseName, factor: Number(t.factor) })) } })
  const ids = new Set(); for (const c of combos) { if (ids.has(c.id)) c.id = newCombo().id; ids.add(c.id) }
  const s = isObject(payload.settings) ? payload.settings : {}; const settings = known(DEFAULT_SETTINGS, s.combos); if (!EDITIONS.includes(settings.edition)) settings.edition = DEFAULT_SETTINGS.edition
  // The seismic factors of the Combo generator.
  if (!s.combos) for (const p of Array.isArray(payload.seismicParameters) ? payload.seismicParameters : []) { const v = Number(p?.value); if (!Number.isFinite(v)) continue; if (p.id === 'sds') settings.SDS = v; if (p.id === 'rho') settings.rho = v; if (p.id === 'omega0') settings.omega0 = v }
  const sections = (Array.isArray(payload.sections) ? payload.sections : []).filter(x => isObject(x) && SHAPES[x.shape] && isObject(x.dims)).map(x => ({ ...clone(x), name: String(x.name ?? ''), material: x.material ?? '' }))
  const materials = (Array.isArray(payload.materials) ? payload.materials : []).filter(x => isObject(x) && typeof x.name === 'string').map(clone)
  return { patterns, combos, materials, sections, templates: Array.isArray(payload.comboTemplates) ? clone(payload.comboTemplates) : [], seismicParameters: Array.isArray(payload.seismicParameters) ? clone(payload.seismicParameters) : [], setup: known(DEFAULT_SETUP, s.setup), settings, output: known(DEFAULT_EXPORT, s.output), made: typeof s.made === 'string' ? s.made : '' }
}

/** Saved sets of combinations, as in the Combo generator: { id, name, createdAt, loadCases, combinations }. */
export function makeTemplate(model, name, combos) {
  const used = new Set(combos.flatMap(c => c.terms.map(t => t.loadCaseName)))
  return { id: `TPL_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, name, createdAt: new Date().toISOString(), loadCases: clone(model.patterns.filter(p => used.has(p.name))), combinations: clone(combos.map(({ name: n, type, csiType, group, terms }) => ({ name: n, type, csiType, group, terms }))) }
}
/** { model, added, skipped }: patterns that are missing are added, and combinations that exist already are skipped. */
export function applyTemplate(model, template) {
  const have = new Set(model.patterns.map(p => p.name)); const patterns = [...model.patterns, ...(template.loadCases ?? []).filter(p => !have.has(p.name)).map(normalisePattern)]; const known = new Set(patterns.map(p => p.name))
  const seen = new Set(model.combos.map(c => signature(c.terms))); const used = new Set(model.combos.map(c => c.name)); const combos = []; let skipped = 0
  for (const c of template.combinations ?? []) { const key = signature(c.terms ?? []); if (!key || seen.has(key) || c.terms.some(t => !known.has(t.loadCaseName))) { skipped++; continue } seen.add(key); const name = freeName(c.name || formulaOf(c.terms, patterns.map(p => p.name)), used); used.add(name); combos.push(newCombo(c.terms, { name, type: c.type ?? 'LinearAdditive', csiType: c.csiType ?? 0 })) }
  return { model: { ...model, patterns, combos: [...model.combos, ...combos] }, added: combos.length, skipped }
}
/** Patterns of a project item (loadPatterns of standards/project/loads.mjs), put before the wind, earthquake and crane ones. */
export function itemPatterns(model, rows) {
  const type = { DEAD: 'Dead', 'SUPER DEAD': 'SuperDead', LIVE: 'Live', 'ROOF LIVE': 'Rooflive' }; const list = rows.map(r => ({ name: r.code, csiPatternType: type[r.sap] ?? 'Other', loadCaseName: r.code, selfWtMult: r.selfWeight, symbol: r.type }))
  // Without D the model would have no self weight.
  if (!list.some(p => p.name === 'D')) list.unshift(buildPatterns()[0])
  list.find(p => p.name === 'D').selfWtMult = 1
  const names = new Set(list.map(p => p.name))
  return replacePatterns(model, [...list, ...model.patterns.filter(p => ['W', 'E', 'C', 'S', 'R'].includes(symbolOf(p)) && !names.has(p.name))])
}

// ---- storage of this browser ----
const KEY = user => `geekcalculus-s2k-${user ?? 'local'}`
const OLD_TEMPLATES = user => `geekcalculus.combo-generator.templates.v2.${user ?? 'local'}`
export function readLocal(user) {
  let model = null
  try { const text = localStorage.getItem(KEY(user)); if (text) model = fromPayload(JSON.parse(text)) } catch { /* a broken copy is replaced */ }
  const first = !model; model ??= newModel()
  try { const old = JSON.parse(localStorage.getItem(OLD_TEMPLATES(user)) || '[]'); const ids = new Set(model.templates.map(t => t.id)); if (first && Array.isArray(old)) model.templates.push(...old.filter(t => t?.id && !ids.has(t.id))) } catch { /* no templates */ }
  return { model, first }
}
export function writeLocal(user, model) { try { localStorage.setItem(KEY(user), JSON.stringify(toPayload(model))); return true } catch { return false } }
