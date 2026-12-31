/**
 * Basic combinations of ASCE 7-16 for the load cases in use: 2.3.1 and 2.3.6 (LRFD), 2.4.1 and 2.4.5 (ASD), and
 * service combinations for deflection. The roof live load and snow alternate. Product load P is not in ASCE 7 and takes
 * the factors of L. W and E are strength-level; E acts either way, W with the sign entered.
 * The live load factor of 2.3.1 combinations 3 and 4 stays 1.0; the permitted 0.5 is left to the user.
 */
export function asceCombinations(cases) {
  const has = k => cases.includes(k)
  const live = ['L', 'P'].filter(has)
  const roof = ['Lr', 'S'].filter(has)
  const out = []
  const seen = new Set()
  const add = (method, factors) => {
    const c = { method, ...Object.fromEntries(cases.map(k => [k, factors[k] ?? 0])) }
    const key = JSON.stringify(c)
    if (!seen.has(key)) { seen.add(key); out.push(c) }
  }
  const L = v => Object.fromEntries(live.map(k => [k, v]))
  /** Once per roof load, or once without any. */
  const eachRoof = (v, fn) => (roof.length ? roof.map(k => ({ [k]: v })) : [{}]).forEach(fn)
  const wind = has('W')
  const quake = has('E') ? [1, -1] : []

  add('LRFD', { D: 1.4 })
  if (live.length || roof.length) eachRoof(0.5, r => add('LRFD', { D: 1.2, ...L(1.6), ...r }))
  if (roof.length) eachRoof(1.6, r => { if (live.length || !wind) add('LRFD', { D: 1.2, ...r, ...L(1) }); if (wind) add('LRFD', { D: 1.2, ...r, W: 0.5 }) })
  if (wind) { eachRoof(0.5, r => add('LRFD', { D: 1.2, W: 1, ...L(1), ...r })); add('LRFD', { D: 0.9, W: 1 }) }
  for (const s of quake) { add('LRFD', { D: 1.2, E: s, ...L(1), S: 0.2 }); add('LRFD', { D: 0.9, E: s }) }

  add('ASD', { D: 1 })
  if (live.length) add('ASD', { D: 1, ...L(1) })
  if (roof.length) eachRoof(1, r => add('ASD', { D: 1, ...r }))
  if (live.length && roof.length) eachRoof(0.75, r => add('ASD', { D: 1, ...L(0.75), ...r }))
  if (wind) {
    add('ASD', { D: 1, W: 0.6 })
    if (live.length || roof.length) eachRoof(0.75, r => add('ASD', { D: 1, ...L(0.75), W: 0.45, ...r }))
    add('ASD', { D: 0.6, W: 0.6 })
  }
  for (const s of quake) {
    add('ASD', { D: 1, E: 0.7 * s })
    if (live.length || has('S')) add('ASD', { D: 1, E: 0.525 * s, ...L(0.75), S: 0.75 })
    add('ASD', { D: 0.6, E: 0.7 * s })
  }

  if (live.length) add('deflection', { D: 1, ...L(1) })
  for (const k of roof) add('deflection', { D: 1, [k]: 1 })
  if (wind) add('deflection', { D: 1, W: 0.42 })
  if (!live.length && !roof.length && !wind) add('deflection', { D: 1 })
  return out
}
export const isPreset = form => JSON.stringify(form.combinations) === JSON.stringify(asceCombinations(form.cases))

/** Loads that some design method never uses: [{case, methods}], for cases that hold loads. */
export function unusedLoads(form) {
  return form.cases.filter(k => form.loadItems.some(l => l.case === k)).map(k => ({
    case: k,
    methods: ['LRFD', 'ASD'].filter(m => { const rows = form.combinations.filter(c => c.method === m); return rows.length && !rows.some(c => Number(c[k])) }),
  })).filter(r => r.methods.length)
}
