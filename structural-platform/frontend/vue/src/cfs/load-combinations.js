/**
 * ASCE 7 editions with strength-level wind. `clauses` are the sections of the basic combinations. Snow became a
 * strength-level load in 7-22: smaller factors, listed as companion and leading load of LRFD, with E of LRFD, leading
 * and with E of ASD, and for deflection (IBC 2024 Table 1604.3 allows 0.7S). Sources: the 7-10 standard, 2.3.2, 2.4.1
 * and 12.4.2.3; ICC "Demystifying Loads" EC-85122 part 1, slides 62 and 63, for 7-22. Without S or E the editions agree.
 */
export const EDITIONS = {
  '7-10': { clauses: { LRFD: '2.3.2', ASD: '2.4.1' }, snow: { companion: 0.5, lead: 1.6, withE: 0.2, asd: 1, asdWithE: 0.75, service: 1 } },
  '7-16': { clauses: { LRFD: '2.3.1, 2.3.6', ASD: '2.4.1, 2.4.5' }, snow: { companion: 0.5, lead: 1.6, withE: 0.2, asd: 1, asdWithE: 0.75, service: 1 } },
  '7-22': { clauses: { LRFD: '2.3.1, 2.3.6', ASD: '2.4.1, 2.4.5' }, snow: { companion: 0.3, lead: 1, withE: 0.15, asd: 0.7, asdWithE: 0.1, service: 0.7 } },
}
export const DEFAULT_EDITION = '7-16'
/**
 * Basic combinations of an edition for the load cases in use (LRFD, ASD) and service combinations for deflection. The
 * roof live load and snow alternate. Product load P is a collateral load and takes the factor of D; the combinations in
 * which D counteracts W or E are listed again without P, because it may not be there. W and E are
 * strength-level; E acts either way, W with the sign entered. E is entered with its vertical part and redundancy factor.
 * The live load factor next to roof loads, W and E in LRFD stays 1.0; the permitted 0.5 is left to the user.
 */
export function asceCombinations(cases, edition = DEFAULT_EDITION) {
  const { snow } = EDITIONS[edition]
  const has = k => cases.includes(k)
  const live = ['L'].filter(has)
  const roof = ['Lr', 'S'].filter(has)
  const out = []
  const seen = new Set()
  const add = (method, factors) => {
    const c = { method, ...Object.fromEntries(cases.map(k => [k, factors[k] ?? (k === 'P' ? factors.D : 0)])) }
    const key = JSON.stringify(c)
    if (!seen.has(key)) { seen.add(key); out.push(c) }
  }
  const L = v => Object.fromEntries(live.map(k => [k, v]))
  const addLight = (method, factors) => { add(method, factors); if (has('P')) add(method, { ...factors, P: 0 }) }
  /** Once per roof load, or once without any; v for Lr, s for S. */
  const eachRoof = (v, s, fn) => (roof.length ? roof.map(k => ({ [k]: k === 'S' ? Math.round(s * 1000) / 1000 : v })) : [{}]).forEach(fn)
  const wind = has('W')
  const quake = has('E') ? [1, -1] : []

  add('LRFD', { D: 1.4 })
  if (live.length || roof.length) eachRoof(0.5, snow.companion, r => add('LRFD', { D: 1.2, ...L(1.6), ...r }))
  if (roof.length) eachRoof(1.6, snow.lead, r => { if (live.length || !wind) add('LRFD', { D: 1.2, ...r, ...L(1) }); if (wind) add('LRFD', { D: 1.2, ...r, W: 0.5 }) })
  if (wind) { eachRoof(0.5, snow.companion, r => add('LRFD', { D: 1.2, W: 1, ...L(1), ...r })); addLight('LRFD', { D: 0.9, W: 1 }) }
  for (const s of quake) { add('LRFD', { D: 1.2, E: s, ...L(1), S: snow.withE }); addLight('LRFD', { D: 0.9, E: s }) }

  add('ASD', { D: 1 })
  if (live.length) add('ASD', { D: 1, ...L(1) })
  if (roof.length) eachRoof(1, snow.asd, r => add('ASD', { D: 1, ...r }))
  if (live.length && roof.length) eachRoof(0.75, 0.75 * snow.asd, r => add('ASD', { D: 1, ...L(0.75), ...r }))
  if (wind) {
    add('ASD', { D: 1, W: 0.6 })
    if (live.length || roof.length) eachRoof(0.75, 0.75 * snow.asd, r => add('ASD', { D: 1, ...L(0.75), W: 0.45, ...r }))
    addLight('ASD', { D: 0.6, W: 0.6 })
  }
  for (const s of quake) {
    add('ASD', { D: 1, E: 0.7 * s })
    if (live.length || has('S')) add('ASD', { D: 1, E: 0.525 * s, ...L(0.75), S: snow.asdWithE })
    // Only 7-10, 12.4.2.3, puts the roof live load in this set.
    if (edition === '7-10' && has('Lr')) add('ASD', { D: 1, E: 0.525 * s, ...L(0.75), Lr: 0.75 })
    addLight('ASD', { D: 0.6, E: 0.7 * s })
  }

  if (live.length) add('deflection', { D: 1, ...L(1) })
  for (const k of roof) add('deflection', { D: 1, [k]: k === 'S' ? snow.service : 1 })
  if (wind) add('deflection', { D: 1, W: 0.42 })
  if (!live.length && !roof.length && !wind) add('deflection', { D: 1 })
  return out
}
export const isPreset = form => JSON.stringify(form.combinations) === JSON.stringify(asceCombinations(form.cases, form.combinationCode))

/** Loads that some design method never uses: [{case, methods}], for cases that hold loads. */
export function unusedLoads(form) {
  return form.cases.filter(k => form.loadItems.some(l => l.case === k)).map(k => ({
    case: k,
    methods: ['LRFD', 'ASD'].filter(m => { const rows = form.combinations.filter(c => c.method === m); return rows.length && !rows.some(c => Number(c[k])) }),
  })).filter(r => r.methods.length)
}
