/**
 * Shared frame of the wind calculators. Units: m, m/s, kPa (kN/m²), kN, kN·m, Hz, degrees.
 *
 * A calculator is { id, group, ref, shape, title, scope, basis, editions, sections: [{ title, fields }], run(ctx, input), figure(input, result, vi) }.
 * Optional `derive(input)` fills values that follow from other fields, such as θ from the ridge height.
 * `run` writes printed blocks through `ctx`: ctx.block() opens a heading, ctx.calc() prints a line and returns its value,
 * ctx.table() prints a table, ctx.main() names a principal result. Texts are [vi, en]; table cells may also be numbers.
 */
import { EDITIONS, forEdition, translate } from './editions.mjs'
import { evaluate } from './expression.mjs'

export { EDITIONS, forEdition }
/** Editions offered on the pages. */
export const EXPOSED = ['7-10', '7-16', '7-22']

export const FT = 0.3048
export const PSF = 0.04788026
export const FT2 = FT * FT

export class OutsideScope extends Error { constructor(vi, en) { super(en); this.text = [vi, en] } }
/** Stops the calculation when the standard gives no rule for the input. */
export function require(ok, vi, en) { if (!ok) throw new OutsideScope(vi, en) }

export function context(input) {
  const blocks = []; const notes = []; const main = []; const checks = []
  const push = item => { if (!blocks.length) throw new Error('Open a block first'); blocks.at(-1).items.push(item) }
  const ctx = {
    edition: input.edition ?? '7-10', blocks, notes, main, checks,
    /** Condition of use: stops with the given reason when it fails, otherwise is listed with its value. `op` is ≤, <, ≥ or >. */
    limit: (label, value, op, bound, unit, clause, vi, en) => { const e = 1e-9; require({ '≤': value <= bound + e, '<': value < bound, '≥': value >= bound - e, '>': value > bound }[op], vi, en); checks.push({ label, value, op, bound, unit, clause }) },
    block: (vi, en) => { blocks.push({ title: [vi, en], items: [] }) },
    /** Prints label = formula = substituted numbers = value, and returns the value. */
    calc: (label, formula, template, vars, unit = '', clause = '') => {
      const value = evaluate(template, vars)
      if (!Number.isFinite(value)) throw new Error(`${label} is not finite`)
      push({ kind: 'calc', label, formula, template, vars, value, unit, clause })
      return value
    },
    given: (label, value, unit = '', clause = '', formula = '') => { push({ kind: 'calc', label, formula, template: '[v]', vars: { v: value }, value, unit, clause }); return value },
    text: (vi, en) => push({ kind: 'text', text: [vi, en] }),
    table: (title, head, rows, clause = '', digits = {}) => { if (rows.length) push({ kind: 'table', title, head, rows, clause, digits }) },
    note: (vi, en) => { if (!notes.some(n => n[1] === en)) notes.push([vi, en]) },
    result: (label, value, unit = '') => main.push({ label, value, unit }),
  }
  return ctx
}

// ---- tables of the standard ----
/** Linear interpolation; constant beyond both ends. */
export function linear(points, x) {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i += 1) if (x <= points[i][0]) { const [a, u] = points[i - 1]; const [b, v] = points[i]; return x === b ? v : u + (v - u) * (x - a) / (b - a) }
  return points.at(-1)[1]
}
/** Two-way linear interpolation in rows[i][j] at (ys[i], xs[j]). */
export const bilinear = (ys, xs, rows, y, x) => linear(ys.map((v, i) => [v, linear(xs.map((u, j) => [u, rows[i][j]]), x)]), y)
/** Straight line on a logarithmic area scale, the scale of the GCp figures. Areas in ft². */
export const logArea = (points, area) => linear(points.map(([a, v]) => [Math.log10(a), v]), Math.log10(area))

// ---- fields ----
export const num = (key, vi, en, value, more = {}) => ({ key, label: [vi, en], value, kind: 'num', rule: 'pos', ...more })
export const zero = (key, vi, en, value = 0, more = {}) => num(key, vi, en, value, { rule: 'zero', ...more })
export const any = (key, vi, en, value = 0, more = {}) => num(key, vi, en, value, { rule: 'any', ...more })
export const pick = (key, vi, en, value, options, more = {}) => ({ key, label: [vi, en], value, kind: 'select', options, ...more })
export const tick = (key, vi, en, value = false, more = {}) => ({ key, label: [vi, en], value, kind: 'check', ...more })

export const fieldsOf = calculator => calculator.sections.flatMap(s => s.fields)
export const visible = (field, form) => !field.show || field.show(form)
export const defaults = calculator => ({ edition: calculator.edition ?? '7-10', ...Object.fromEntries(fieldsOf(calculator).map(f => [f.key, f.value])) })
/** The same input under another edition: new fields and values still at their default take the default of that edition, choices it does not have go back to it. */
export function switchEdition(base, form, edition) {
  if (!base.editions.includes(edition)) return form
  const to = forEdition(base, edition); const old = defaults(forEdition(base, form.edition)); const next = defaults(to); const out = { ...form, edition }
  for (const f of fieldsOf(to)) { const v = form[f.key]; if (v === undefined || v === old[f.key] || (f.kind === 'select' && !f.options.some(o => o[0] === v))) out[f.key] = next[f.key] }
  return out
}
export function toInput(base, form) {
  const calculator = forEdition(base, form.edition)
  const input = { edition: form.edition ?? '7-10' }
  for (const f of fieldsOf(calculator)) { const v = form[f.key] === undefined && f.key === 'ground' ? f.value : form[f.key]; input[f.key] = f.kind === 'num' ? (v === '' || v === null || v === undefined ? NaN : Number(v)) : v }
  calculator.derive?.(input)
  return input
}
export function missingFields(calculator, input) {
  return fieldsOf(calculator).filter(f => {
    if (!visible(f, input)) return false
    const v = input[f.key]
    if (f.kind === 'num') return !(Number.isFinite(v) && (f.rule === 'any' || (f.rule === 'zero' ? v >= 0 : v > 0)) && v >= (f.min ?? -Infinity) && v <= (f.max ?? Infinity))
    return f.kind === 'select' && !f.options.some(o => o[0] === v)
  }).map(f => f.key)
}
/** Returns INPUT_REQUIRED, OUTSIDE_SCOPE or COMPUTED. */
export function compute(base, form) {
  const calculator = forEdition(base, form.edition)
  const input = toInput(calculator, form)
  if (!calculator.editions.includes(input.edition)) return { status: 'OUTSIDE_SCOPE', reason: ['Phiên bản tiêu chuẩn này chưa có.', 'This edition is not available.'] }
  const missing = missingFields(calculator, input)
  if (missing.length) return { status: 'INPUT_REQUIRED', missing }
  const ctx = context(input)
  try {
    const geometry = calculator.run(ctx, input) ?? {}
    const t = value => translate(value, input.edition)
    return { status: 'COMPUTED', edition: input.edition, blocks: t(ctx.blocks.filter(b => b.items.length)), notes: t(ctx.notes), main: t(ctx.main.map(k => k.label)).map((label, k) => ({ ...ctx.main[k], label })), checks: t(ctx.checks), geometry }
  } catch (error) {
    if (error instanceof OutsideScope) return { status: 'OUTSIDE_SCOPE', reason: translate(error.text, input.edition) }
    throw error
  }
}
