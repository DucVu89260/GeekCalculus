/**
 * Fields of a project and of its items. fields.json is the one description: the page draws its forms from it, and
 * the server (ProjectFields.php) and the browser demo check saved data against it. Blank values are left out.
 */
import spec from './fields.json' with { type: 'json' }

export const STATUSES = spec.statuses
export const TYPES = spec.types
export const projectSections = spec.project
export const itemSections = kind => spec.item[kind] ?? spec.item.rc
export const fieldsOf = sections => sections.flatMap(s => s.fields)
export const visible = (field, data) => Object.entries(field.show ?? {}).every(([key, values]) => values.includes(data[key]))

/** One line of a load: a pressure q, or a layer of thickness t in mm with unit weight gamma in kN/m³. */
export const LINE_KEYS = { name: 200, zone: 120, source: 300 }
export const newLine = () => ({ name: '', zone: '', by: 'q', q: null, t: null, gamma: null, source: '' })
const MAPS = /^https:\/\/(www\.google\.[a-z.]{2,6}\/maps|maps\.google\.[a-z.]{2,6}|maps\.app\.goo\.gl|goo\.gl\/maps)([/?#]|$)/
const blank = value => value === null || value === undefined || value === ''

function problem(field, value) {
  if (field.kind === 'check') return typeof value === 'boolean' ? null : 'type'
  if (field.kind === 'num') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'type'
    return value < (field.min ?? -Infinity) || value > (field.max ?? Infinity) || (field.integer && !Number.isInteger(value)) ? 'range' : null
  }
  if (field.kind === 'select') return field.options.some(o => o[0] === value) ? null : 'option'
  if (field.kind === 'lines') {
    if (!Array.isArray(value) || value.length > field.max) return 'lines'
    const number = v => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100000)
    return value.every(l => l && typeof l === 'object' && !Array.isArray(l) && Object.keys(l).every(k => k in LINE_KEYS || ['by', 'q', 't', 'gamma'].includes(k))
      && ['q', 't'].includes(l.by) && ['q', 't', 'gamma'].every(k => number(l[k] ?? null)) && Object.entries(LINE_KEYS).every(([k, max]) => typeof (l[k] ?? '') === 'string' && [...(l[k] ?? '')].length <= max)) ? null : 'lines'
  }
  if (typeof value !== 'string') return 'type'
  if ([...value].length > (field.max ?? 64)) return 'length'
  if (field.kind === 'map' && !MAPS.test(value)) return 'map'
  return ['material', 'wind_place', 'seismic_place'].includes(field.kind) && !/^[A-Za-z0-9_-]+$/.test(value) ? 'type' : null
}
/** { data, errors }: the given values without blanks, and { key: reason } for the refused ones. */
export function checkData(sections, input) {
  const known = new Map(fieldsOf(sections).map(f => [f.key, f])); const data = {}; const errors = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { data, errors: { data: 'type' } }
  for (const [key, value] of Object.entries(input)) {
    const field = known.get(key)
    if (!field) { errors[key] = 'unknown'; continue }
    if (blank(value)) continue
    const reason = problem(field, value); if (reason) errors[key] = reason; else data[key] = value
  }
  return { data, errors }
}
/** Changed values between two versions, as { key: [before, after] }. */
export function changesOf(before, after) {
  const changed = {}; const stable = v => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) if (stable(before[key] ?? null) !== stable(after[key] ?? null)) changed[key] = [before[key] ?? null, after[key] ?? null]
  return changed
}

/** Coordinates in a pasted Google Maps link or a "lat, lng" text. Short links hold none and return null. */
export function coordinatesOf(text) {
  const value = String(text ?? ''); let decoded = value; try { decoded = decodeURIComponent(value) } catch { /* the raw text is read */ }
  const N = '(-?\\d{1,3}(?:\\.\\d+)?)'
  // The pin (!3d!4d) is the place itself, the @ pair only the middle of the screen.
  for (const pattern of [`!3d${N}!4d${N}`, `[?&](?:q|query|ll|destination)=(?:loc:)?${N},\\s*\\+?${N}`, `@${N},${N}`, `^\\s*${N}\\s*[,;]\\s*${N}\\s*$`]) {
    const match = decoded.match(new RegExp(pattern)); if (!match) continue
    const lat = Number(match[1]); const lng = Number(match[2])
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }
  }
  return null
}
export const mapLink = (lat, lng) => `https://www.google.com/maps?q=${lat},${lng}`

/** Slope of the roof in degrees, percent and ridge height, from the one the user entered. Ridge height only for plain roofs. */
export function slopeOf(data) {
  const width = data.W / (data.roof === 'mono' ? 1 : 2); const plain = ['gable', 'mono'].includes(data.roof) && width > 0 && Number.isFinite(data.he) && (data.spans ?? 1) <= 1
  let tangent = null
  if (data.roof === 'flat') tangent = 0
  else if (data.slopeBy === 'angle' && Number.isFinite(data.theta)) tangent = Math.tan(data.theta * Math.PI / 180)
  else if (data.slopeBy === 'percent' && Number.isFinite(data.percent)) tangent = data.percent / 100
  else if (data.slopeBy === 'ridge' && plain && data.hr >= data.he) tangent = (data.hr - data.he) / width
  return tangent === null ? null : { theta: Math.atan(tangent) * 180 / Math.PI, percent: tangent * 100, ridge: plain ? data.he + tangent * width : null }
}
