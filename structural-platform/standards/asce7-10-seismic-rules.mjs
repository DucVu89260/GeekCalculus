import tables from './asce7-10-seismic-v1.json' with { type: 'json' }

export { tables }
export function need(condition, message) { if (!condition) throw new Error(message) }
export const isNumeric = v => typeof v === 'number' ? Number.isFinite(v)
  : typeof v === 'string' && /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(v) && Number.isFinite(Number(v))
export function number(v, name, min = 0, positive = false) {
  need(isNumeric(v) && (positive ? Number(v) > min : Number(v) >= min), `${name}: finite ${positive ? '>' : '>='} ${min} required`)
  return Number(v)
}
