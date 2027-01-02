/**
 * Load combinations of ASCE 7-10, 7-16 and 7-22, strength design (LRFD) and allowable stress design (ASD).
 *
 * ASCE 7-10: 2.3.2, 2.4.1, 12.4.2.3, 12.4.3.2, and ASCE 7-22: 2.3.1, 2.3.6, 2.4.1, 2.4.5, 12.4.2, 12.4.3 (printed pp. 7 to 9,
 * 121, 122), read in the originals; 7-22 changes the snow factors. ASCE 7-16 has the factors of 7-10 under the clauses of
 * 7-22; its original was not read.
 * Crane loads are live loads (4.9). H, F, T, ice, flood and tornado loads are not generated.
 * ASCE 7-10 prints 0.10 S_DS in ASD combination 6 of 12.4.2.3 and 0.105 in 12.4.3.2; 0.105 = 0.75 x 0.14 is used.
 */
import { craneOf, isHanging, quakeOf, symbolOf } from './patterns.mjs'

export const EDITIONS = ['7-10', '7-16', '7-22']
export const METHODS = ['LRFD', 'ASD']
export const GROUPS = Object.freeze({ GRAVITY: ['Tải đứng', 'Gravity'], WIND: ['Gió', 'Wind'], CRANE: ['Cầu trục', 'Crane'], CRANE_WIND: ['Cầu trục + gió', 'Crane + wind'], SEISMIC: ['Động đất', 'Earthquake'], OVERSTRENGTH: ['Động đất có Ω₀', 'Earthquake with Ω₀'], ENVELOPE: ['Tổ hợp bao', 'Envelope'], CUSTOM: ['Tạo tay', 'Manual'] })
export const DEFAULT_SETTINGS = Object.freeze({
  edition: '7-10', methods: ['LRFD'],
  naming: 'formula', // or 'code': LRFD-001
  floorLive: 1, // companion factor of L in LRFD combinations 3, 4 and 5; 0.5 where the exception applies
  absent: false, // also combine without the companion live loads
  hangingUplift: 'both', // COL and COL-S in 0.9D + W and 0.6D + 0.6W: 'with', 'without' or 'both'
  maxCranes: 2, twoCraneLateral: 0.5, // share of the lateral or longitudinal force of each of two cranes
  craneForces: 'alternate', // CRH or CRLG; 'together': both
  craneRoof: true, craneWind: true, craneSeismic: 'vertical', // 'none', 'vertical' or 'full'
  seismic: true, SDS: null, rho: 1, overstrength: false, omega0: null, orthogonal: false,
  envelope: false,
})
export const LIMIT = 15000
const round = v => Number(v.toFixed(5))
const scale = (set, f) => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, v * f]))
const merge = (...sets) => { const out = {}; for (const s of sets) for (const [k, v] of Object.entries(s)) out[k] = (out[k] ?? 0) + v; return out }
const sum = names => Object.fromEntries(names.map(n => [n, 1]))

/** Snow factors [LRFD 2 and 4, LRFD 3, LRFD seismic, ASD principal and companion, ASD seismic (total)]. */
const SNOW = { '7-10': { u2: 0.5, u3: 1.6, ue: 0.2, a: 1, ae: 0.75 }, '7-16': { u2: 0.5, u3: 1.6, ue: 0.2, a: 1, ae: 0.75 }, '7-22': { u2: 0.3, u3: 1, ue: 0.15, a: 0.7, ae: 0.1 } }
const CLAUSES = {
  '7-10': { u1: '2.3.2-1', u2: '2.3.2-2', u3: '2.3.2-3', u4: '2.3.2-4', u6: '2.3.2-6', ue: '12.4.2.3-5', ue7: '12.4.2.3-7', uo: '12.4.3.2-5', uo7: '12.4.3.2-7', a1: '2.4.1-1', a2: '2.4.1-2', a3: '2.4.1-3', a4: '2.4.1-4', a5: '2.4.1-5', a6: '2.4.1-6a', a7: '2.4.1-7', ae5: '12.4.2.3-5 (ASD)', ae6: '12.4.2.3-6 (ASD)', ae8: '12.4.2.3-8 (ASD)', ao5: '12.4.3.2-5 (ASD)', ao6: '12.4.3.2-6 (ASD)', ao8: '12.4.3.2-8 (ASD)' },
  '7-16': { u1: '2.3.1-1', u2: '2.3.1-2', u3: '2.3.1-3', u4: '2.3.1-4', u6: '2.3.1-5', ue: '2.3.6-6', ue7: '2.3.6-7', uo: '2.3.6-6 (Ω₀)', uo7: '2.3.6-7 (Ω₀)', a1: '2.4.1-1', a2: '2.4.1-2', a3: '2.4.1-3', a4: '2.4.1-4', a5: '2.4.1-5', a6: '2.4.1-6', a7: '2.4.1-7', ae5: '2.4.5-8', ae6: '2.4.5-9', ae8: '2.4.5-10', ao5: '2.4.5-8 (Ω₀)', ao6: '2.4.5-9 (Ω₀)', ao8: '2.4.5-10 (Ω₀)' },
}
// ASCE 7-22 numbers the basic combinations 1a to 7a; 1b and so on are those with flood and ice.
CLAUSES['7-22'] = Object.fromEntries(Object.entries(CLAUSES['7-16']).map(([k, v]) => [k, /^2\.[34]\.1-/.test(v) ? `${v}a` : v]))

/** Roof live load: an undivided pattern acts alone; each part acts alone and, when nothing stands for the full load, all parts act together. */
export function roofLiveStates(names) {
  const parts = names.filter(n => /-\d+$/.test(n)); const whole = names.filter(n => !/-\d+$/.test(n))
  return [...whole.map(n => sum([n])), ...(parts.length > 1 && !whole.length ? [sum(parts)] : []), ...parts.map(n => sum([n]))]
}
/** Crane states: every crane alone, then every pair. `lateral`: false keeps the vertical loads only. */
export function craneStates(names, { maxCranes, twoCraneLateral, craneForces }, lateral = true) {
  const cranes = new Map(); const loose = []
  for (const n of names) { const c = craneOf(n); if (!c) { loose.push(n); continue } const e = cranes.get(c.crane) ?? { V: [], H: [], LG: [] }; e[c.part].push(n); cranes.set(c.crane, e) }
  const forces = kind => c => (kind === 'HLG' ? c.H.flatMap(h => c.LG.map(g => [h, g])) : c[kind].map(n => [n]))
  const list = [...cranes.values()].filter(c => c.V.length)
  const kindsOf = group => { if (!lateral) return [null]; const has = k => group.some(c => c[k].length); const all = has('H') && has('LG') && craneForces === 'together' ? ['HLG'] : ['H', 'LG'].filter(has); return all.length ? all : [null] }
  const one = (c, kind, share) => { const lat = kind ? forces(kind)(c) : []; return c.V.flatMap(v => (lat.length ? lat : [[]]).map(l => merge({ [v]: 1 }, scale(sum(l), share)))) }
  const singles = list.flatMap(c => kindsOf([c]).flatMap(k => one(c, k, 1)))
  const pairs = maxCranes < 2 ? [] : list.flatMap((a, i) => list.slice(i + 1).flatMap(b => kindsOf([a, b]).flatMap(k => one(a, k, twoCraneLateral).flatMap(x => one(b, k, twoCraneLateral).map(y => merge(x, y))))))
  return [...singles, ...pairs, ...loose.map(n => sum([n]))]
}
export function quakeStates(names, orthogonal) {
  const alone = names.map(n => sum([n])); if (!orthogonal) return alone
  const axis = a => names.filter(n => quakeOf(n)?.axis === a); const x = axis('X'); const y = axis('Y')
  if (!x.length || !y.length) return alone
  const cross = (p, q) => p.flatMap(a => q.map(b => ({ [a]: 1, [b]: 0.3 })))
  return [...cross(x, y), ...cross(y, x), ...names.filter(n => !quakeOf(n)).map(n => sum([n]))]
}

export const factorText = v => String(Number(Number(v).toFixed(8)))
/** 1.2D+1.2COL+0.5LR, in the order of the patterns. */
export function formulaOf(terms, order) {
  const m = new Map(terms.map(t => [t.loadCaseName, Number(t.factor)])); let s = ''
  for (const n of order) { const v = m.get(n); if (!v || !Number.isFinite(v)) continue; s += (v < 0 ? '-' : s ? '+' : '') + factorText(Math.abs(v)) + n }
  return s
}
export const signature = terms => terms.filter(t => Number(t.factor) !== 0).map(t => `${t.loadCaseName}=${factorText(t.factor)}`).sort().join('|')

const positive = v => Number.isFinite(v) && v > 0
/** Problems of the settings against the patterns, as codes: SDS, OMEGA, RHO, NO_DEAD, NO_METHOD. */
export function checkSettings(patterns, settings) {
  const s = { ...DEFAULT_SETTINGS, ...settings }; const quake = s.seismic && patterns.some(p => symbolOf(p) === 'E'); const out = []
  if (!s.methods.length) out.push('NO_METHOD')
  if (!patterns.some(p => symbolOf(p) === 'D')) out.push('NO_DEAD')
  if (quake && !(Number.isFinite(s.SDS) && s.SDS >= 0)) out.push('SDS')
  if (quake && !positive(s.rho)) out.push('RHO')
  if (quake && s.overstrength && !positive(s.omega0)) out.push('OMEGA')
  return out
}

/** Every combination as a generator of { method, clause, group, set }, before duplicates are removed. */
function* instances(patterns, s) {
  const by = k => patterns.filter(p => symbolOf(p) === k).map(p => p.name); const c = CLAUSES[s.edition]; const snow = SNOW[s.edition]
  const dead = sum(by('D')); const firm = sum(by('D').filter(n => !isHanging(n))); const hangs = by('D').some(isHanging)
  const uplift = !hangs || s.hangingUplift === 'with' ? [dead] : s.hangingUplift === 'without' ? [firm] : [dead, firm]
  const floor = by('L').length ? [sum(by('L')), ...(s.absent ? [{}] : [])] : [{}]
  const roofs = [...roofLiveStates(by('Lr')).map(set => ({ kind: 'Lr', set })), ...by('S').map(n => ({ kind: 'S', set: sum([n]) })), ...by('R').map(n => ({ kind: 'R', set: sum([n]) }))]
  const companions = roofs.length ? [...roofs, ...(s.absent ? [{ kind: 'Lr', set: {} }] : [])] : [{ kind: 'Lr', set: {} }]
  const snows = by('S').length ? [...by('S').map(n => sum([n])), ...(s.absent ? [{}] : [])] : [{}]
  const winds = by('W').map(n => sum([n])); const quakes = s.seismic ? quakeStates(by('E'), s.orthogonal) : []
  const cranes = craneStates(by('C'), s); const quakeCranes = s.craneSeismic === 'none' ? [] : craneStates(by('C'), s, s.craneSeismic === 'full')
  const none = [{}]; const roofCranes = s.craneRoof ? [...none, ...cranes] : none; const windCranes = s.craneWind ? [...none, ...cranes] : none; const eqCranes = [...none, ...quakeCranes]
  const isCrane = set => Object.keys(set).length > 0
  const roof = (r, lr, sn) => scale(r.set, r.kind === 'S' ? sn : lr)

  if (s.methods.includes('LRFD')) {
    const of = (clause, group, ...sets) => ({ method: 'LRFD', clause, group, set: merge(...sets) })
    yield of(c.u1, 'GRAVITY', scale(dead, 1.4))
    for (const L of floor) for (const r of companions) for (const k of [...none, ...cranes]) yield of(c.u2, isCrane(k) ? 'CRANE' : 'GRAVITY', scale(dead, 1.2), scale(L, 1.6), roof(r, 0.5, snow.u2), scale(k, 1.6))
    for (const r of roofs) {
      for (const L of floor) for (const k of roofCranes) yield of(c.u3, isCrane(k) ? 'CRANE' : 'GRAVITY', scale(dead, 1.2), roof(r, 1.6, snow.u3), scale(L, s.floorLive), k)
      for (const w of winds) yield of(c.u3, 'WIND', scale(dead, 1.2), roof(r, 1.6, snow.u3), scale(w, 0.5))
    }
    for (const w of winds) {
      for (const L of floor) for (const r of companions) for (const k of windCranes) yield of(c.u4, isCrane(k) ? 'CRANE_WIND' : 'WIND', scale(dead, 1.2), w, scale(L, s.floorLive), roof(r, 0.5, snow.u2), k)
      for (const d of uplift) yield of(c.u6, 'WIND', scale(d, 0.9), w)
    }
    for (const [factor, a, b, group] of [[s.rho, c.ue, c.ue7, 'SEISMIC'], ...(s.overstrength ? [[s.omega0, c.uo, c.uo7, 'OVERSTRENGTH']] : [])]) for (const e of quakes) {
      for (const L of floor) for (const sn of snows) for (const k of eqCranes) yield of(a, group, scale(dead, 1.2 + 0.2 * s.SDS), scale(e, factor), scale(L, s.floorLive), scale(sn, snow.ue), k)
      yield of(b, group, scale(dead, 0.9 - 0.2 * s.SDS), scale(e, factor))
    }
  }
  if (s.methods.includes('ASD')) {
    const of = (clause, group, ...sets) => ({ method: 'ASD', clause, group, set: merge(...sets) })
    yield of(c.a1, 'GRAVITY', dead)
    for (const L of floor) for (const k of [...none, ...cranes]) yield of(c.a2, isCrane(k) ? 'CRANE' : 'GRAVITY', dead, L, k)
    for (const r of roofs) yield of(c.a3, 'GRAVITY', dead, roof(r, 1, snow.a))
    for (const L of floor) for (const r of companions) for (const k of roofCranes) if (isCrane(k) || isCrane(L)) yield of(c.a4, isCrane(k) ? 'CRANE' : 'GRAVITY', dead, scale(L, 0.75), roof(r, 0.75, 0.75 * snow.a), scale(k, 0.75))
    for (const w of winds) {
      yield of(c.a5, 'WIND', dead, scale(w, 0.6))
      for (const L of floor) for (const r of companions) for (const k of windCranes) if (isCrane(L) || isCrane(r.set) || isCrane(k)) yield of(c.a6, isCrane(k) ? 'CRANE_WIND' : 'WIND', dead, scale(L, 0.75), scale(w, 0.45), roof(r, 0.75, 0.75 * snow.a), scale(k, 0.75))
      for (const d of uplift) yield of(c.a7, 'WIND', scale(d, 0.6), scale(w, 0.6))
    }
    // 12.4.2.3-6 of ASCE 7-10 takes L_r, S or R with the earthquake; 2.4.5-9 of the later editions takes S only.
    const beside = s.edition === '7-10' ? companions.map(r => scale(r.set, 0.75)) : snows.map(x => scale(x, snow.ae))
    for (const [factor, a, b, d, group] of [[s.rho, c.ae5, c.ae6, c.ae8, 'SEISMIC'], ...(s.overstrength ? [[s.omega0, c.ao5, c.ao6, c.ao8, 'OVERSTRENGTH']] : [])]) for (const e of quakes) {
      yield of(a, group, scale(dead, 1 + 0.14 * s.SDS), scale(e, 0.7 * factor))
      for (const L of floor) for (const r of beside) for (const k of eqCranes) if (isCrane(L) || isCrane(r) || isCrane(k)) yield of(b, group, scale(dead, 1 + 0.105 * s.SDS), scale(e, 0.525 * factor), scale(L, 0.75), r, scale(k, 0.75))
      yield of(d, group, scale(dead, 0.6 - 0.14 * s.SDS), scale(e, 0.7 * factor))
    }
  }
}

/**
 * { combos, counts, problems, truncated }. A combination is { id, name, type, csiType, group, method, clause, auto, terms }.
 * `truncated` when the count passes LIMIT: nothing is then returned, so that no set is silently incomplete.
 */
export function generate(patterns, settings = {}) {
  const s = { ...DEFAULT_SETTINGS, ...settings }; const problems = checkSettings(patterns, s)
  if (problems.length) return { combos: [], counts: {}, problems, truncated: false }
  const order = patterns.map(p => p.name); const at = new Map(order.map((n, i) => [n, i])); const seen = new Set(); const combos = []; const counts = {}; const number = {}
  for (const { method, clause, group, set } of instances(patterns, s)) {
    const terms = Object.entries(set).map(([loadCaseName, f]) => ({ loadCaseName, factor: round(f) })).filter(t => t.factor !== 0).sort((a, b) => at.get(a.loadCaseName) - at.get(b.loadCaseName))
    const key = `${signature(terms)}`; if (!terms.length || seen.has(`${method}|${key}`)) continue
    seen.add(`${method}|${key}`); counts[group] = (counts[group] ?? 0) + 1; number[method] = (number[method] ?? 0) + 1
    if (combos.length >= LIMIT) return { combos: [], counts: {}, problems, truncated: true }
    combos.push({ id: `${method}-${String(number[method]).padStart(4, '0')}`, name: '', type: 'LinearAdditive', csiType: 0, group, method, clause, auto: true, terms })
  }
  return { combos: nameCombos(combos, order, s.naming), counts, problems, truncated: false }
}
/** Names of the generated combinations: the formula, or LRFD-001. A formula that two methods share keeps the method as a prefix. */
export function nameCombos(combos, order, naming) {
  const width = Math.max(3, String(combos.length).length); const number = {}; const used = new Set()
  return combos.map(c => {
    if (!c.auto) { used.add(c.name); return c }
    number[c.method] = (number[c.method] ?? 0) + 1
    let name = naming === 'code' ? `${c.method}-${String(number[c.method]).padStart(width, '0')}` : formulaOf(c.terms, order)
    if (used.has(name)) name = `${c.method}:${name}`
    used.add(name); return { ...c, name }
  })
}
