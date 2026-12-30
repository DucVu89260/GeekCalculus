/**
 * Shared frame of the steel connection calculators. Units: N, mm, MPa.
 *
 * A limit state is { label: [vi, en], Rn, phi, unit, clause, steps }. A step is one printed line
 * { label, formula, template, vars, value, unit, clause }; the template holds the numbers of the formula,
 * [name] being a value of `vars`, so that the report prints and a test evaluates the same calculation.
 */
export const E = 200000
export const G = 77200
/** Editions the engine knows. The interface offers only those in `EXPOSED`; see CLAUSES-ENGINE.md. */
export const EDITIONS = ['360-10', '360-16', '360-22']
export const EXPOSED = ['360-10']
const OMEGA = { 1: 1.5, 0.95: 1.58, 0.9: 1.67, 0.85: 1.76, 0.8: 1.88, 0.75: 2, 0.7: 2.14, 0.65: 2.31, 0.6: 2.5 }

export const step = (label, formula, template, vars, value, unit = '', clause = '') => ({ label, formula, template, vars, value, unit, clause })
export const limit = (label, Rn, phi, unit, clause, steps) => ({ label, Rn, phi, unit, clause, steps })
export const given = (label, value, unit = '', clause = '', formula = '') => step(label, formula, '[v]', { v: value }, value, unit, clause)

export function context({ method = 'LRFD', edition = '360-10' } = {}) {
  if (!['LRFD', 'ASD'].includes(method)) throw new Error(`Unknown method ${method}`)
  if (!EDITIONS.includes(edition)) throw new Error(`Unknown edition ${edition}`)
  const lrfd = method === 'LRFD'
  const checks = []
  const detail = []
  const notes = []
  const omega = phi => { if (!OMEGA[phi]) throw new Error(`No safety factor for φ = ${phi}`); return OMEGA[phi] }
  const available = (Rn, phi) => (lrfd ? phi * Rn : Rn / omega(phi))
  const design = (Rn, phi, unit, clause, symbol = 'R_{n}') => (lrfd
    ? step(`φ${symbol}`, '', '[f] · [R]', { f: phi, R: Rn }, phi * Rn, unit, clause)
    : step(`${symbol}/Ω`, '', '[R] / [f]', { f: omega(phi), R: Rn }, Rn / omega(phi), unit, clause))
  const push = c => { const same = checks.filter(k => k.id === c.id).length; checks.push(same ? { ...c, id: `${c.id}-${same + 1}` } : c) }
  /** Adds a check of a limit state. `lead` are lines printed before it, usually those of the demand. */
  const check = (id, group, state, demand, lead = [], label = state.label) => {
    const capacity = available(state.Rn, state.phi)
    const ratio = demand <= 0 ? 0 : capacity > 0 ? demand / capacity : Infinity
    push({ id, group, label, demand: Math.max(0, demand), capacity, unit: state.unit, ratio, status: ratio <= 1 + 1e-9 ? 'PASS' : 'FAIL', clause: state.clause, steps: [...lead, ...state.steps, design(state.Rn, state.phi, state.unit, state.clause)] })
    return ratio
  }
  /** Interaction check: the last step holds the utilisation itself. */
  const interaction = (id, group, label, ratio, steps, clause) => push({ id, group, label, demand: ratio, capacity: 1, unit: '', ratio, status: ratio <= 1 + 1e-9 ? 'PASS' : 'FAIL', clause, steps })
  /** A limit state the method does not cover for this geometry. The engineer has to check it. */
  const review = (id, group, label, reason) => push({ id, group, label, ratio: null, status: 'REVIEW', reason, steps: [] })
  const rule = (id, label, value, bound, kind, clause, unit = 'mm') => detail.push({ id, label, value, limit: bound, kind, clause, unit, status: (kind === 'min' ? value >= bound - 1e-6 : value <= bound + 1e-6) ? 'PASS' : 'FAIL' })
  const note = (vi, en) => { if (!notes.some(n => n[1] === en)) notes.push([vi, en]) }
  return { method, edition, lrfd, checks, detail, notes, omega, available, design, check, interaction, review, rule, note }
}

/** Runs a calculator for every load case and keeps, for each check, the case with the largest ratio. */
export function envelope(calculator, input) {
  const missing = calculator.missing?.(input) ?? []
  if (missing.length) return { status: 'INPUT_REQUIRED', missing }
  if (!input.cases?.length) return { status: 'INPUT_REQUIRED', missing: ['cases'] }
  const kept = new Map()
  const detail = new Map()
  const notes = []
  const demands = []
  let geometry = {}
  for (const [i, load] of input.cases.entries()) {
    const id = String(load.name || i + 1)
    const ctx = context(input)
    geometry = { ...geometry, ...calculator.run(ctx, input, load) }
    demands.push({ ...load, id })
    for (const c of ctx.checks) {
      const old = kept.get(c.id)
      const worse = !old || (c.status === 'REVIEW' ? old.status !== 'FAIL' : old.status === 'REVIEW' ? c.status === 'FAIL' : c.ratio > old.ratio)
      if (worse) kept.set(c.id, { ...c, case: id })
    }
    for (const d of ctx.detail) if (!detail.has(d.id) || detail.get(d.id).status === 'PASS') detail.set(d.id, d)
    for (const n of ctx.notes) if (!notes.some(k => k[1] === n[1])) notes.push(n)
  }
  const checks = [...kept.values()]
  const rules = [...detail.values()]
  const rated = checks.filter(k => k.ratio !== null)
  if (!rated.length) return { status: 'INPUT_REQUIRED', missing: ['cases'] }
  const failed = [...checks, ...rules].some(k => k.status === 'FAIL')
  const open = checks.some(k => k.status === 'REVIEW')
  return { status: 'COMPUTED', verdict: failed ? 'FAIL' : open ? 'REVIEW' : 'PASS', method: input.method, edition: input.edition ?? '360-10', checks, detail: rules, demands, governing: rated.reduce((a, b) => (b.ratio > a.ratio ? b : a)), notes, geometry }
}

/** Names of the listed fields that are not positive numbers. Paths are "group.key". */
export function notPositive(input, paths) {
  return paths.filter(p => { const v = p.split('.').reduce((o, k) => o?.[k], input); return !(Number.isFinite(v) && v > 0) })
}

/** Evaluates a printed template. Used by the tests, so that no printed line can differ from the value. */
export function evaluate({ template, vars }) {
  const js = template.replace(/\[(\w+)\]/g, (_, k) => { if (!Number.isFinite(vars[k])) throw new Error(`${k} missing in ${template}`); return `(${vars[k]})` })
    .replace(/\^\{([^}]*)\}/g, '**($1)').replace(/√\(/g, 'Math.sqrt(').replace(/\b(min|max|sin|cos|tan|exp)\(/g, 'Math.$1(').replace(/π/g, 'Math.PI').replace(/·/g, '*').replace(/−/g, '-').replace(/;/g, ',')
  return Function(`return ${js}`)()
}
