/**
 * Extended end-plate moment connections, beam to column flange: 4E, 4ES and 8ES.
 * Procedure of AISC Design Guide 39 (2023), Chapters 3 to 5 and Appendix A; general limit states from AISC 360-10.
 * LRFD and ASD. Units: mm, N, MPa. Scope, sources and open points: CLAUSES.md.
 *
 * Every calculated line carries a template of the numbers put into the formula, so that the report prints the
 * same calculation and a test can evaluate each printed line. Template syntax: [name] is a value from `vars`.
 */
export const E = 200000
export const TYPES = ['4E', '4ES', '8ES']
/** AISC 360-10M. Fnt, Fnv: Table J3.2; pretension kN: Table J3.1M. ISO grades: 0.75 Fub, 0.450 Fub, 0.563 Fub and 0.70 Fub As. */
export const BOLT_GRADES = {
  A325M: { Fnt: 620, N: 372, X: 457, clause: 'Table J3.2', pretension: { 16: 91, 20: 142, 22: 176, 24: 205, 27: 267, 30: 326, 36: 475 } },
  A490M: { Fnt: 780, N: 457, X: 579, clause: 'Table J3.2', pretension: { 16: 114, 20: 179, 22: 221, 24: 257, 27: 334, 30: 408, 36: 595 } },
  '8.8': iso(800),
  '10.9': iso(1000),
}
/**
 * What differs between the editions of AISC 360 in these checks. Only 360-10 is offered in the interface.
 * 360-16 was read from the standard; 360-22 repeats it with the clause numbers that Design Guide 39 cites, and has
 * to be compared with the standard itself before it is offered.
 */
const later = { bolts: { A325M: { X: 469 }, A490M: { N: 469 } }, kv: 5.34, elasticCv: true, Cv: ['Eq. G2-3', 'Eq. G2-4', 'Eq. G2-4'], kvPlain: 'G2.1(b)', kvEq: 'Eq. G2-5', bearingEq: 'Eq. J3-6a, J3-6c', bearing: 'J3.10', bolt: 'J3.6' }
export const EDITIONS = {
  '360-10': { bolts: {}, kv: 5, elasticCv: false, Cv: ['Eq. G2-3', 'Eq. G2-4', 'Eq. G2-5'], kvPlain: 'G2.1(b)', kvEq: 'Eq. G2-6', bearingEq: 'Eq. J3-6a', bearing: 'J3.10', bolt: 'J3.6' },
  '360-16': later,
  '360-22': { ...later, bearing: 'J3.11', bolt: 'J3.7' },
}
/** Part of the full pretension kept by snug-tight A325 bolts, DG39 Table 3-3 (5/8, 3/4, 7/8 and 1 in). */
const SNUG = { 16: 0.75, 20: 0.5, 22: 0.375, 24: 0.25 }
function iso(Fub) {
  const area = { 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 }
  return { Fnt: 0.75 * Fub, N: 0.45 * Fub, X: 0.563 * Fub, clause: 'Table J3.2', pretension: Object.fromEntries(Object.entries(area).map(([d, a]) => [d, Math.round(0.7 * Fub * a / 1000)])) }
}
export const BOLT_DIAMETERS = [16, 20, 22, 24, 27, 30, 36]
const MIN_EDGE = { 16: 22, 20: 26, 22: 28, 24: 30, 27: 34, 30: 38, 36: 46 } // Table J3.4M
export const holeDiameter = d => (d <= 22 ? d + 2 : d + 3) // Table J3.3M, standard holes
const minFillet = t => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : 8) // Table J2.4

const need = v => Number.isFinite(v) && v > 0

const clipOf = c => (need(c.clip) ? c.clip : c.k - c.tf)

export function missingInput(p) {
  const out = []
  const take = (group, keys) => { for (const k of keys) if (!need(p[group]?.[k])) out.push(`${group}.${k}`) }
  take('beam', ['d', 'bf', 'tf', 'tw', 'Fy', 'Fu'])
  take('column', ['d', 'bf', 'tf', 'tw', 'k', 'Fy', 'Fu'])
  take('plate', ['bp', 'tp', 'Fy', 'Fu', 'g', 'pfi', 'pfo', 'de'])
  if (p.type === '8ES') take('plate', ['pb'])
  if (p.type !== '4E') { take('stiffener', ['ts', 'L', 'Fy']); take('weld', ['stiffenerLeg']) }
  take('weld', p.weld?.flange === 'FILLET' ? ['Fexx', 'flangeLeg', 'webLeg'] : ['Fexx', 'webLeg'])
  if (p.column?.continuity) { take('column', ['bs', 'ts', 'Fys']); take('weld', ['contLeg', 'contWebLeg']) }
  if (!TYPES.includes(p.type)) out.push('type')
  if (!p.bolt?.data && (!BOLT_GRADES[p.bolt?.grade] || !BOLT_DIAMETERS.includes(p.bolt?.d))) out.push('bolt')
  if (!['LRFD', 'ASD'].includes(p.method)) out.push('method')
  if (!p.cases?.length || p.cases.some(c => ![c.M, c.V, c.N].every(Number.isFinite))) out.push('cases')
  else if (p.cases.every(c => c.M === 0)) out.push('cases.M')
  if (!out.length) {
    if (p.beam.d <= 2 * p.beam.tf + p.plate.pfi) out.push('beam.d')
    if (p.column.d <= 2 * p.column.k) out.push('column.k')
    if (p.column.tf > p.column.k) out.push('column.k')
    if (p.column.continuity && p.column.bs <= clipOf(p.column)) out.push('column.bs')
  }
  return out
}

/** Distances from the centre of the compression flange to the bolt rows, outermost first. */
export function boltRows(p) {
  const { d, tf } = p.beam
  const { pfi, pfo, pb } = p.plate
  const outer = d - tf / 2 + pfo
  const inner = d - 1.5 * tf - pfi
  return p.type === '8ES' ? [outer + pb, outer, inner, inner - pb] : [outer, inner]
}

/** End-plate yield line parameter of DG39 Tables 5-10, 5-11 and 5-16, mm. h outermost first. */
export function plateYieldLine({ type, bp, g, pfi, pfo, pb, de, h }) {
  const s = Math.sqrt(bp * g) / 2
  const pi = Math.min(pfi, s)
  if (type === '4E') return { s, pi, po: pfo, Y: bp / 2 * (h[0] / pfo + h[1] * (1 / pi + 1 / s) - 0.5) + 2 / g * h[1] * (pi + s) }
  const po = Math.min(pfo, s)
  // The tables hold for de < s. Beyond that a fold at s above the outer bolts is compared with it and the lower one is used.
  const near = bp / (4 * de) + 2 * de / g <= bp / (2 * s) + 2 * s / g
  const e = near ? de : s
  const edge = h[0] / (near ? 2 * de : s)
  if (type === '4ES') return { s, pi, po, near, Y: bp / 2 * (h[0] / po + edge + h[1] * (1 / pi + 1 / s)) + 2 / g * (h[0] * (po + e) + h[1] * (pi + s)) }
  return { s, pi, po, near, Y: bp / 2 * (edge + h[1] / po + h[2] / pi + h[3] / s) + 2 / g * (h[0] * (e + 0.75 * pb) + h[1] * (po + pb / 4) + h[2] * (pi + 0.75 * pb) + h[3] * (s + pb / 4)) + g }
}

/**
 * Column-flange yield line parameter of DG39 Tables A-2 (four bolts) and A-5 (eight bolts), mm, with its formula and
 * template. pso, psi: bolts to the face of the stiffener. dce: outer bolts to the column end, when the column ends there.
 */
export function columnYieldLine({ type, bcf, g, c, pb, h, stiffened, pso, psi, dce = Infinity }) {
  const s = Math.sqrt(bcf * g) / 2
  const po = stiffened ? Math.min(pso, s) : null
  const pi = stiffened ? Math.min(psi, s) : null
  const [h1, h2, h3, h4] = h
  const eight = type === '8ES'
  const table = eight ? 'DG39 Table A-5' : 'DG39 Table A-2'
  const half = bcf / 2; const q = 2 / g; const C = eight ? 2 * pb + c : c; const last = eight ? h4 : h2
  const [hl, H] = eight ? ['h_{4}', '[h4]'] : ['h_{2}', '[h2]']
  const [cName, cT] = eight ? ['(2p_{b} + c)', '(2 · [pb] + [c])'] : ['c', '[c]']
  const list = []
  if (!stiffened) {
    list.push(eight
      ? { Y: half * (h1 / s + h4 / s) + q * (h1 * (pb + c / 2 + s) + h2 * (pb / 2 + c / 4) + h3 * (pb / 2 + c / 2) + h4 * s) + g / 2, clause: `${table}(a)`,
        formula: 'b_{cf}/2·(h_{1}/s + h_{4}/s) + 2/g·[h_{1}(p_{b} + c/2 + s) + h_{2}(p_{b}/2 + c/4) + h_{3}(p_{b}/2 + c/2) + h_{4}s] + g/2',
        template: '[bcf] / 2 · ([h1] / [s] + [h4] / [s]) + 2 / [g] · ([h1] · ([pb] + [c] / 2 + [s]) + [h2] · ([pb] / 2 + [c] / 4) + [h3] · ([pb] / 2 + [c] / 2) + [h4] · [s]) + [g] / 2' }
      : { Y: half * (h1 / s + h2 / s) + q * (h1 * (s + 0.75 * c) + h2 * (s + c / 4)) + g / 2, clause: `${table}(a)`,
        formula: 'b_{cf}/2·(h_{1}/s + h_{2}/s) + 2/g·[h_{1}(s + 3c/4) + h_{2}(s + c/4)] + g/2',
        template: '[bcf] / 2 · ([h1] / [s] + [h2] / [s]) + 2 / [g] · ([h1] · ([s] + 3 · [c] / 4) + [h2] · ([s] + [c] / 4)) + [g] / 2' })
    if (Number.isFinite(dce)) list.push({ Y: half * (last / s - 0.5) + q * (h1 * (dce + 0.75 * C) + last * (s + C / 4)) + 0.75 * g, clause: `${table}(d)`,
      formula: `b_{cf}/2·(${hl}/s − 1/2) + 2/g·[h_{1}(d_{e,c} + 3${cName}/4) + ${hl}(s + ${cName}/4)] + 3g/4`,
      template: `[bcf] / 2 · (${H} / [s] − 0.5) + 2 / [g] · ([h1] · ([dce] + 3 · ${cT} / 4) + ${H} · ([s] + ${cT} / 4)) + 3 · [g] / 4` })
  } else if (!eight) {
    list.push({ Y: half * (h1 * (1 / s + 1 / po) + h2 * (1 / pi + 1 / s)) + q * (h1 * (s + po) + h2 * (pi + s)), clause: `${table}(c)`,
      formula: 'b_{cf}/2·[h_{1}(1/s + 1/p_{so}) + h_{2}(1/p_{si} + 1/s)] + 2/g·[h_{1}(s + p_{so}) + h_{2}(p_{si} + s)]',
      template: '[bcf] / 2 · ([h1] · (1 / [s] + 1 / [pso]) + [h2] · (1 / [psi] + 1 / [s])) + 2 / [g] · ([h1] · ([s] + [pso]) + [h2] · ([psi] + [s]))' })
    if (Number.isFinite(dce)) list.push({ Y: half * (h1 / po + h2 * (1 / pi + 1 / s) - 0.5) + q * (h1 * (dce + po) + h2 * (s + pi)) + g / 4, clause: `${table}(f)`,
      formula: 'b_{cf}/2·[h_{1}/p_{so} + h_{2}(1/p_{si} + 1/s) − 1/2] + 2/g·[h_{1}(d_{e,c} + p_{so}) + h_{2}(s + p_{si})] + g/4',
      template: '[bcf] / 2 · ([h1] / [pso] + [h2] · (1 / [psi] + 1 / [s]) − 0.5) + 2 / [g] · ([h1] · ([dce] + [pso]) + [h2] · ([s] + [psi])) + [g] / 4' })
  } else {
    const inner = h2 * (pb / 4 + po) + h3 * (0.75 * pb + pi) + h4 * (s + pb / 4)
    list.push({ Y: half * (h1 / s + h2 / po + h3 / pi + h4 / s) + q * (h1 * (0.75 * pb + s) + inner) + g, clause: `${table}(c)`,
      formula: 'b_{cf}/2·[h_{1}/s + h_{2}/p_{so} + h_{3}/p_{si} + h_{4}/s] + 2/g·[h_{1}(3p_{b}/4 + s) + h_{2}(p_{b}/4 + p_{so}) + h_{3}(3p_{b}/4 + p_{si}) + h_{4}(s + p_{b}/4)] + g',
      template: '[bcf] / 2 · ([h1] / [s] + [h2] / [pso] + [h3] / [psi] + [h4] / [s]) + 2 / [g] · ([h1] · (3 · [pb] / 4 + [s]) + [h2] · ([pb] / 4 + [pso]) + [h3] · (3 · [pb] / 4 + [psi]) + [h4] · ([s] + [pb] / 4)) + [g]' })
    if (Number.isFinite(dce)) list.push({ Y: half * (h2 / po + h3 / pi + h4 / s - 0.5) + q * (h1 * (0.75 * pb + dce) + inner) + 1.25 * g, clause: `${table}(g)`,
      formula: 'b_{cf}/2·[h_{2}/p_{so} + h_{3}/p_{si} + h_{4}/s − 1/2] + 2/g·[h_{1}(3p_{b}/4 + d_{e,c}) + h_{2}(p_{b}/4 + p_{so}) + h_{3}(3p_{b}/4 + p_{si}) + h_{4}(s + p_{b}/4)] + 5g/4',
      template: '[bcf] / 2 · ([h2] / [pso] + [h3] / [psi] + [h4] / [s] − 0.5) + 2 / [g] · ([h1] · (3 · [pb] / 4 + [dce]) + [h2] · ([pb] / 4 + [pso]) + [h3] · (3 · [pb] / 4 + [psi]) + [h4] · ([s] + [pb] / 4)) + 5 · [g] / 4' })
  }
  const least = list.reduce((a, b) => (b.Y < a.Y ? b : a))
  const vars = { bcf, g, s, c, ...Object.fromEntries(h.map((v, i) => [`h${i + 1}`, v])), ...(stiffened && { pso: po, psi: pi }), ...(eight && { pb }), ...(Number.isFinite(dce) && { dce }) }
  return { s, pso: po, psi: pi, ...least, vars, atEnd: /\([dfg]\)$/.test(least.clause) }
}

/** Largest prying force of one bolt, DG39 Eq. 3-23, 3-24 and 3-26. The empirical constants of `a` are inches. */
export function pryingForce({ w, b, tp, Fyp, db, dh, Fnt, limit = Infinity }) {
  const net = w - dh
  const a = Math.min(25.4 * (3.62 * (tp / db) ** 3 - 0.085), limit)
  const F = (tp ** 2 * Fyp / 4 * (0.85 * w + 0.8 * net) + Math.PI * db ** 3 * Fnt / 32) / b
  const root = Fyp ** 2 - 3 * (F / (net * tp)) ** 2
  // A negative root means that shear governs at this bolt and the plate is not adequate (DG39 Section 5.1.2).
  return { w, net, b, a, limit, F, Q: a > 0 && net > 0 && root >= 0 ? net * tp ** 2 / (4 * a) * Math.sqrt(root) : null }
}

/**
 * `edition` is '360-10' unless given; the interface offers no other. `bolt.data` = { Fnt, Fnv, dh, Tb, edge } replaces the
 * metric bolt tables, for the inch bolts of the published examples.
 */
export function checkConnection(input) {
  const missing = missingInput(input)
  if (missing.length) return { status: 'INPUT_REQUIRED', missing }
  const { type, beam, column, plate, bolt, weld, stiffener = {}, method, cases } = input
  const lrfd = method === 'LRFD'
  const eight = type === '8ES'
  const code = EDITIONS[input.edition ?? '360-10']
  const grade = { ...BOLT_GRADES[bolt.grade], ...code.bolts[bolt.grade] }
  const db = bolt.d
  const Fnt = bolt.data?.Fnt ?? grade.Fnt
  const Fnv = bolt.data?.Fnv ?? (bolt.threads === 'X' ? grade.X : grade.N)
  const dh = bolt.data?.dh ?? holeDiameter(db)
  const minEdge = bolt.data?.edge ?? MIN_EDGE[db]
  const snug = bolt.tightening === 'SNUG'
  const checks = []
  const notes = []
  const OMEGA = { 0.9: 1.67, 0.75: 2, 1: 1.5 }
  const available = (Rn, phi) => (lrfd ? phi * Rn : Rn / OMEGA[phi])

  const step = (label, formula, template, vars, value, unit = '', clause = '') => ({ label, formula, template, vars, value, unit, clause })
  const design = (symbol, Rn, phi, unit, clause) => (lrfd
    ? step(`φ${symbol}`, '', `[f] · [R]`, { f: phi, R: Rn }, phi * Rn, unit, clause)
    : step(`${symbol} / Ω`, '', `[R] / [f]`, { f: OMEGA[phi], R: Rn }, Rn / OMEGA[phi], unit, clause))
  const add = (id, group, demand, capacity, unit, caseId, steps, clause) => {
    const ratio = capacity > 0 ? demand / capacity : Infinity
    checks.push({ id, group, demand, capacity, unit, ratio, status: ratio <= 1 + 1e-9 ? 'PASS' : 'FAIL', case: caseId, steps, clause })
  }
  const review = (id, group, reason) => checks.push({ id, group, ratio: null, status: 'REVIEW', reason, steps: [] })

  // ---- geometry ----
  const h = boltRows(input)
  const arm = beam.d - beam.tf
  const c = plate.pfo + beam.tf + plate.pfi
  const Ab = Math.PI * db ** 2 / 4
  const outerExtension = plate.pfo + (eight ? plate.pb : 0) + plate.de
  const bpe = Math.min(plate.bp, beam.bf + Math.max(plate.tp, 25))
  const clip = column.continuity ? clipOf(column) : 0
  const hc = column.d - 2 * column.k

  const detail = []
  const rule = (id, value, limit, kind, clause) => detail.push({ id, value, limit, kind, clause, status: (kind === 'min' ? value >= limit - 1e-9 : value <= limit + 1e-9) ? 'PASS' : 'FAIL' })
  const clear = db <= 25.4 ? db + 13 : db + 19
  rule('pfi', plate.pfi, clear, 'min', 'DG39 §4.2.2')
  rule('pfo', plate.pfo, clear, 'min', 'DG39 §4.2.2')
  if (eight) rule('pb', plate.pb, 8 / 3 * db, 'min', 'J3.3')
  rule('g', plate.g, 8 / 3 * db, 'min', 'J3.3')
  rule('gFlange', plate.g, beam.bf, 'max', 'DG39 Eq. 4-1')
  rule('gColumn', plate.g, column.tw + 2 * (column.k - column.tf) + 2 * db, 'min', 'geometry')
  rule('c', c, 8 / 3 * db, 'min', 'J3.3')
  rule('de', plate.de, minEdge, 'min', 'Table J3.4M')
  rule('sidePlate', (plate.bp - plate.g) / 2, minEdge, 'min', 'Table J3.4M')
  rule('sideColumn', (column.bf - plate.g) / 2, minEdge, 'min', 'Table J3.4M')
  rule('deMax', Math.max(plate.de, (plate.bp - plate.g) / 2), Math.min(12 * plate.tp, 150), 'max', 'J3.5')
  rule('webLeg', weld.webLeg, minFillet(Math.min(beam.tw, plate.tp)), 'min', 'Table J2.4')
  if (weld.flange === 'FILLET') rule('flangeLeg', weld.flangeLeg, minFillet(Math.min(beam.tf, plate.tp)), 'min', 'Table J2.4')
  if (type !== '4E') {
    rule('stiffenerLength', stiffener.L, outerExtension / Math.tan(Math.PI / 6), 'min', 'DG39 Eq. 4-4')
    rule('stiffenerThickness', stiffener.ts, beam.tw * beam.Fy / stiffener.Fy, 'min', 'DG39 Eq. 3-36')
    rule('stiffenerSlenderness', outerExtension / stiffener.ts, 0.56 * Math.sqrt(E / stiffener.Fy), 'max', 'DG39 Eq. 3-37')
    rule('stiffenerLeg', weld.stiffenerLeg, minFillet(Math.min(stiffener.ts, beam.tf, plate.tp)), 'min', 'Table J2.4')
  }

  // ---- demands. N > 0 is tension. Relief from compression is not used on the tension side. ----
  const rows = cases.map((k, i) => {
    const M = Math.abs(k.M); const V = Math.abs(k.V); const T = Math.max(k.N, 0); const C = Math.max(-k.N, 0)
    return { id: k.name || String(i + 1), M, V, N: k.N, T, C, Meq: M + T * arm / 2, Fft: M / arm + T / 2, Ffc: M / arm + C / 2, Vc: k.Vc ?? 0 }
  })
  const top = (key, list = rows) => list.reduce((a, b) => (b[key] > a[key] ? b : a))
  const eq = top('Meq'); const shear = top('V'); const ft = top('Fft'); const fc = top('Ffc')
  if (rows.some(r => r.T * arm / 2 > r.M / 2)) review('largeAxial', 'bolts', 'LARGE_AXIAL')
  const meq = step(lrfd ? 'M_{u,eq}' : 'M_{a,eq}', 'M + T(d − t_{f})/2', '[M] + [T] · ([d] − [tf]) / 2', { M: eq.M, T: eq.T, d: beam.d, tf: beam.tf }, eq.Meq, 'kN·m', 'DG39 Eq. 3-30')
  const flangeForce = (r, axial, label) => step(label, `M/(d − t_{f}) + ${axial}/2`, '[M] / ([d] − [tf]) + [A] / 2', { M: r.M, A: r[axial], d: beam.d, tf: beam.tf }, r.M / arm + r[axial] / 2, 'kN', 'DG39 Eq. 3-38')

  // ---- bolts in tension ----
  const Pt = Fnt * Ab
  const sumH = h.reduce((a, b) => a + b, 0)
  const Mnp = 2 * Pt * sumH
  const hVars = Object.fromEntries(h.map((v, i) => [`h${i + 1}`, v]))
  const Pstep = step('P_{t}', 'F_{nt}·πd_{b}^{2}/4', '[Fnt] · π · [db]^{2} / 4', { Fnt, db }, Pt, 'kN', code.bolt)
  const Mstep = step('M_{np}', `2P_{t}(${h.map((_, i) => `h_{${i + 1}}`).join(' + ')})`, `2 · [Pt] · (${h.map((_, i) => `[h${i + 1}]`).join(' + ')})`, { Pt, ...hVars }, Mnp, 'kN·m', 'DG39 Eq. 3-20')

  // ---- end plate ----
  const yl = plateYieldLine({ type, ...plate, bp: bpe, h })
  const Mpl = plate.Fy * plate.tp ** 2 * yl.Y
  const thick = eq.Meq <= available(Mpl, 0.9) / 1.1 * (1 + 1e-9)
  const near = yl.near
  const plateTable = { '4E': 'DG39 Table 5-10', '4ES': 'DG39 Table 5-11', '8ES': 'DG39 Table 5-16' }[type]
  const yVars = { bp: bpe, g: plate.g, s: yl.s, pfi: yl.pi, pfo: yl.po, ...hVars, ...(type !== '4E' && { de: plate.de }), ...(eight && { pb: plate.pb }) }
  const [e, eN, edge, edgeN] = near ? ['d_{e}', '[de]', '1/(2d_{e})', '1 / (2 · [de])'] : ['s', '[s]', '1/s', '1 / [s]']
  const yFormula = {
    '4E': ['b_{p}/2·[h_{1}/p_{fo} + h_{2}(1/p_{fi} + 1/s) − 1/2] + 2/g·h_{2}(p_{fi} + s)', '[bp] / 2 · ([h1] / [pfo] + [h2] · (1 / [pfi] + 1 / [s]) − 0.5) + 2 / [g] · [h2] · ([pfi] + [s])'],
    '4ES': [`b_{p}/2·[h_{1}(1/p_{fo} + ${edge}) + h_{2}(1/p_{fi} + 1/s)] + 2/g·[h_{1}(p_{fo} + ${e}) + h_{2}(p_{fi} + s)]`, `[bp] / 2 · ([h1] · (1 / [pfo] + ${edgeN}) + [h2] · (1 / [pfi] + 1 / [s])) + 2 / [g] · ([h1] · ([pfo] + ${eN}) + [h2] · ([pfi] + [s]))`],
    '8ES': [`b_{p}/2·[h_{1}·${edge} + h_{2}/p_{fo} + h_{3}/p_{fi} + h_{4}/s] + 2/g·[h_{1}(${e} + 3p_{b}/4) + h_{2}(p_{fo} + p_{b}/4) + h_{3}(p_{fi} + 3p_{b}/4) + h_{4}(s + p_{b}/4)] + g`,
      `[bp] / 2 · ([h1] · ${edgeN} + [h2] / [pfo] + [h3] / [pfi] + [h4] / [s]) + 2 / [g] · ([h1] · (${eN} + 3 · [pb] / 4) + [h2] · ([pfo] + [pb] / 4) + [h3] · ([pfi] + 3 · [pb] / 4) + [h4] · ([s] + [pb] / 4)) + [g]`],
  }[type]
  const sStep = step('s', '√(b_{p}g)/2', '√([bp] · [g]) / 2', { bp: bpe, g: plate.g }, yl.s, 'mm', plateTable)
  const yStep = step('Y_{p}', yFormula[0], yFormula[1], yVars, yl.Y, 'mm', plateTable)
  const mplStep = step('M_{pl}', 'F_{yp}t_{p}^{2}Y_{p}', '[Fy] · [tp]^{2} · [Y]', { Fy: plate.Fy, tp: plate.tp, Y: yl.Y }, Mpl, 'kN·m', plateTable)
  /** Least thickness; `n` is the margin of 1.10 against prying, 1 for the thin plate. */
  const required = (n, Fy, Y, M, symbol, clause) => {
    const [name, T] = n === 1 ? ['', ''] : ['1.10', '1.1 · ']
    return lrfd ? step(symbol, `√(${name}M_{u,eq}/(φF_{y}Y))`, `√(${T}[M] / (0.9 · [Fy] · [Y]))`, { M, Fy, Y }, Math.sqrt(n * M / (0.9 * Fy * Y)), 'mm', clause)
      : step(symbol, `√(${name}ΩM_{a,eq}/(F_{y}Y))`, `√(${T}1.67 · [M] / ([Fy] · [Y]))`, { M, Fy, Y }, Math.sqrt(n * 1.67 * M / (Fy * Y)), 'mm', clause)
  }
  const limitStep = (symbol, cap, clause) => step(lrfd ? `φ${symbol}/1.10` : `${symbol}/(1.10Ω)`, '', '[M] / 1.1', { M: cap }, cap / 1.1, 'kN·m', clause)

  const snugOk = bolt.grade === 'A325M' && SNUG[db]
  if (snug && (bolt.grade !== 'A325M' || (input.plateModel === 'PRYING' && !thick && !snugOk && !bolt.data))) review('snugTight', 'bolts', 'SNUG')
  let prying = null
  if (thick || input.plateModel !== 'PRYING') {
    add('boltTension', 'bolts', eq.Meq, available(Mnp, 0.75), 'kN·m', eq.id, [meq, Pstep, Mstep, design('M_{np}', Mnp, 0.75, 'kN·m', 'DG39 Eq. 5-3')], 'DG39 Eq. 5-3')
    const cap = available(Mpl, 0.9)
    add('plateBending', 'plate', eq.Meq, cap / 1.1, 'kN·m', eq.id, [sStep, yStep, mplStep, design('M_{pl}', Mpl, 0.9, 'kN·m', plateTable), limitStep('M_{pl}', cap, 'DG39 Eq. 5-4'), required(1.1, plate.Fy, yl.Y, eq.Meq, 't_{p,req}', 'DG39 Eq. 5-4')], 'DG39 Eq. 5-4')
  } else {
    const part = snug ? SNUG[db] ?? 1 : 1
    const Tb = bolt.data?.Tb ?? grade.pretension[db] * 1000 * part
    const common = { tp: plate.tp, Fyp: plate.Fy, db, dh, Fnt }
    const side = (bpe - plate.g) / 2
    const lever = (plate.g - beam.tw) / 2
    const flangeBolt = (pf, name, limit) => ({ ...pryingForce({ ...common, w: bpe / 2, b: pf, limit }), wText: ['b_{p}/2', '[bp] / 2', { bp: bpe }], bText: [`p_{f${name}}`, '[pf]', { pf }], limitText: 'd_{e}' })
    const webBolt = (end, text) => ({ ...pryingForce({ ...common, w: end + plate.pb / 2, b: lever, limit: side }), wText: [`${text} + p_{b}/2`, '[x] + [pb] / 2', { x: end, pb: plate.pb }], bText: ['(g − t_{w})/2', '([g] − [tw]) / 2', { g: plate.g, tw: beam.tw }], limitText: '(b_{p} − g)/2' })
    // Bolts next to the flange pry about the flange, the others about the web or the stiffener (DG39 Fig. 5-1).
    const positions = eight ? [webBolt(near ? plate.de : yl.s, near ? 'd_{e}' : 's'), flangeBolt(plate.pfo, 'o'), flangeBolt(plate.pfi, 'i'), webBolt(yl.s, 's')]
      : [flangeBolt(plate.pfo, 'o', plate.de), flangeBolt(plate.pfi, 'i')]
    positions.forEach(q => { q.Pq = q.Q === null ? null : Math.max(Pt - q.Q, Tb) })
    prying = { Tb, positions }
    const cap = available(Mpl, 0.9)
    add('plateYield', 'plate', eq.Meq, cap, 'kN·m', eq.id, [sStep, yStep, mplStep, design('M_{pl}', Mpl, 0.9, 'kN·m', plateTable), required(1, plate.Fy, yl.Y, eq.Meq, 't_{p,req}', 'DG39 Eq. 5-5')], 'DG39 Eq. 5-5')
    if (positions.some(q => q.Q === null)) review('boltPrying', 'bolts', 'PRYING_MODEL')
    else {
      const Mq = 2 * positions.reduce((sum, q, i) => sum + q.Pq * h[i], 0)
      const lines = positions.flatMap((q, i) => {
        const n = i + 1
        const capped = Number.isFinite(q.limit)
        return [step(`w_{${n}}`, q.wText[0], q.wText[1], q.wText[2], q.w, 'mm', 'DG39 §5.1.2'), step(`w′_{${n}}`, `w_{${n}} − d_{h}`, '[w] − [dh]', { w: q.w, dh }, q.net, 'mm', 'DG39 Eq. 5-7'),
          step(`b_{${n}}`, q.bText[0], q.bText[1], q.bText[2], q.b, 'mm', 'DG39 §5.1.2'),
          step(`a_{${n}}`, capped ? `min(25.4[3.62(t_{p}/d_{b})^{3} − 0.085]; ${q.limitText})` : '25.4[3.62(t_{p}/d_{b})^{3} − 0.085]', capped ? 'min(25.4 · (3.62 · ([tp] / [db])^{3} − 0.085) ; [lim])' : '25.4 · (3.62 · ([tp] / [db])^{3} − 0.085)', { tp: plate.tp, db, ...(capped && { lim: q.limit }) }, q.a, 'mm', 'DG39 Eq. 3-24'),
          step(`F′_{${n}}`, `[t_{p}^{2}F_{yp}/4·(0.85w_{${n}} + 0.8w′_{${n}}) + πd_{b}^{3}F_{nt}/32]/b_{${n}}`, '([tp]^{2} · [Fy] / 4 · (0.85 · [w] + 0.8 · [net]) + π · [db]^{3} · [Fnt] / 32) / [b]', { tp: plate.tp, Fy: plate.Fy, w: q.w, net: q.net, db, Fnt, b: q.b }, q.F, 'kN', 'DG39 Eq. 3-26'),
          step(`Q_{max,${n}}`, `w′_{${n}}t_{p}^{2}/(4a_{${n}})·√(F_{yp}^{2} − 3(F′_{${n}}/(w′_{${n}}t_{p}))^{2})`, '[net] · [tp]^{2} / (4 · [a]) · √([Fy]^{2} − 3 · ([F] / ([net] · [tp]))^{2})', { net: q.net, tp: plate.tp, a: q.a, Fy: plate.Fy, F: q.F }, q.Q, 'kN', 'DG39 Eq. 3-23'),
          step(`P_{q${n}}`, `max(P_{t} − Q_{max,${n}}; T_{b})`, 'max([Pt] − [Q] ; [Tb])', { Pt, Q: q.Q, Tb }, q.Pq, 'kN', 'DG39 Eq. 3-27')]
      })
      add('boltPrying', 'bolts', eq.Meq, available(Mq, 0.75), 'kN·m', eq.id, [meq, Pstep, part === 1 ? step('T_{b}', '', '[T]', { T: Tb }, Tb, 'kN', 'Table J3.1M') : step('T_{b}', `${part}T_{b,J3.1}`, '[k] · [T]', { k: part, T: Tb / part }, Tb, 'kN', 'DG39 Table 3-3'), ...lines,
        step('M_{q}', '2ΣP_{qi}h_{i}', `2 · (${positions.map((_, i) => `[P${i + 1}] · [h${i + 1}]`).join(' + ')})`, { ...hVars, ...Object.fromEntries(positions.map((q, i) => [`P${i + 1}`, q.Pq])) }, Mq, 'kN·m', 'DG39 Eq. 3-28'), design('M_{q}', Mq, 0.75, 'kN·m', 'DG39 Eq. 5-6')], 'DG39 Eq. 5-6')
    }
  }

  const ft2 = r => step(lrfd ? 'F_{fu}/2' : 'F_{fa}/2', '', '[F] / 2', { F: r.Fft }, r.Fft / 2, 'kN', 'DG39 §5.1.3')
  if (type === '4E') {
    const y = 0.6 * plate.Fy * bpe * plate.tp
    add('extensionYield', 'plate', ft.Fft / 2, available(y, 1), 'kN', ft.id, [flangeForce(ft, 'T', 'F_{f}'), ft2(ft), step('R_{n}', '0.6F_{yp}b_{p}t_{p}', '0.6 · [Fy] · [bp] · [tp]', { Fy: plate.Fy, bp: bpe, tp: plate.tp }, y, 'kN', 'Eq. J4-3'), design('R_{n}', y, 1, 'kN', 'J4.2')], 'DG39 §5.1.3, J4.2')
    const u = 0.6 * plate.Fu * (bpe - 2 * (dh + 2)) * plate.tp
    add('extensionRupture', 'plate', ft.Fft / 2, available(u, 0.75), 'kN', ft.id, [ft2(ft), step('R_{n}', '0.6F_{up}[b_{p} − 2(d_{h} + 2)]t_{p}', '0.6 · [Fu] · ([bp] − 2 · ([dh] + 2)) · [tp]', { Fu: plate.Fu, bp: bpe, dh, tp: plate.tp }, u, 'kN', 'Eq. J4-4, B4.3b'), design('R_{n}', u, 0.75, 'kN', 'J4.2')], 'DG39 §5.1.3, J4.2')
  }

  // ---- bolts in shear: the bolts at the compression flange take all shear ----
  const nb = eight ? 8 : 4
  const Rv = nb * Fnv * Ab
  add('boltShear', 'bolts', shear.V, available(Rv, 0.75), 'kN', shear.id, [step('R_{n}', 'n_{b}F_{nv}A_{b}', '[n] · [Fnv] · π · [db]^{2} / 4', { n: nb, Fnv, db }, Rv, 'kN', 'Eq. J3-1'), design('R_{n}', Rv, 0.75, 'kN', code.bolt)], `DG39 §5.1.3, ${code.bolt}`)
  // Each row bears towards its neighbour, the outermost row towards the plate edge (conservative). A bolt transfers
  // no more than its own shear strength.
  const rowsC = eight ? [plate.de - dh / 2, plate.pb - dh, c - dh, plate.pb - dh] : [plate.de - dh / 2, c - dh]
  const bearing = (id, lcs, t, Fu) => {
    const one = Fnv * Ab
    const each = lcs.map(l => Math.max(0, Math.min(1.2 * l * t * Fu, 2.4 * db * t * Fu, one)))
    const Rn = 2 * each.reduce((a, b) => a + b, 0)
    const steps = lcs.map((l, i) => step(`r_{n${i + 1}}`, 'min(1.2l_{c}tF_{u}; 2.4d_{b}tF_{u}; F_{nv}A_{b})', 'min(1.2 · [l] · [t] · [Fu] ; 2.4 · [db] · [t] · [Fu] ; [one])', { l, t, Fu, db, one }, each[i], 'kN', code.bearingEq))
    add(id, 'bolts', shear.V, available(Rn, 0.75), 'kN', shear.id, [...steps, step('R_{n}', '2Σr_{ni}', `2 · (${each.map((_, i) => `[r${i}]`).join(' + ')})`, Object.fromEntries(each.map((v, i) => [`r${i}`, v])), Rn, 'kN', code.bearing), design('R_{n}', Rn, 0.75, 'kN', code.bearing)], `DG39 §5.1.3, ${code.bearing}`)
  }
  if (Math.min(...rowsC) <= 0) review('bearingPlate', 'bolts', 'EDGE')
  else {
    bearing('bearingPlate', rowsC, plate.tp, plate.Fu)
    bearing('bearingColumn', rowsC.slice(1).concat(c - dh), column.tf, column.Fu)
  }

  // ---- welds ----
  const Fw = 0.6 * weld.Fexx
  const least = lrfd ? 0.6 : 0.4 // share of the yield strength that a tension weld has to carry at least
  if (weld.flange === 'FILLET') {
    const minimum = least * beam.Fy * beam.bf * beam.tf
    const demand = Math.max(ft.Fft, minimum)
    const L = 2 * beam.bf - beam.tw
    const Rn = Fw * 1.5 * 0.707 * weld.flangeLeg * L
    add('flangeWeld', 'welds', demand, available(Rn, 0.75), 'kN', demand > ft.Fft ? null : ft.id, [flangeForce(ft, 'T', 'F_{f}'),
      step('F_{min}', `${least}F_{yb}b_{f}t_{f}`, `${least} · [Fy] · [bf] · [tf]`, { Fy: beam.Fy, bf: beam.bf, tf: beam.tf }, minimum, 'kN', 'DG39 Eq. 3-38'),
      step('R_{n}', '0.6F_{EXX}·1.5·0.707w(2b_{f} − t_{w})', '0.6 · [Fexx] · 1.5 · 0.707 · [w] · (2 · [bf] − [tw])', { Fexx: weld.Fexx, w: weld.flangeLeg, bf: beam.bf, tw: beam.tw }, Rn, 'kN', 'Eq. J2-4, J2-5'), design('R_{n}', Rn, 0.75, 'kN', 'J2.4')], 'DG39 Eq. 3-38, J2.4')
  }
  if (type !== '4E') {
    // The welds develop the stiffener: shear yielding along the flange, tension yielding along the plate.
    const one = (id, k, formula, factor, name) => {
      const demand = k * stiffener.Fy * stiffener.ts
      const Rn = 2 * Fw * factor * 0.707 * weld.stiffenerLeg
      add(id, 'welds', demand, available(Rn, 0.75), 'N/mm', null, [step('r_{req}', `${formula}F_{ys}t_{s}`, '[k] · [Fy] · [ts]', { k, Fy: stiffener.Fy, ts: stiffener.ts }, demand, 'N/mm', 'DG39 §3.7.5'),
        step('r_{n}', `2·0.6F_{EXX}${name}·0.707w`, `2 · 0.6 · [Fexx]${factor === 1 ? '' : ' · 1.5'} · 0.707 · [w]`, { Fexx: weld.Fexx, w: weld.stiffenerLeg }, Rn, 'N/mm', 'Eq. J2-4, J2-5'), design('r_{n}', Rn, 0.75, 'N/mm', 'J2.4')], 'DG39 §3.7.5, J2.4')
    }
    one('stiffenerFlangeWeld', least, `${least}`, 1, '')
    one('stiffenerPlateWeld', lrfd ? 1 : 1 / 1.5, lrfd ? '' : '1/1.5·', 1.5, '·1.5')
  }
  const lwt = plate.pfi + (eight ? plate.pb : 0) + 152.4
  const pbName = eight ? ' + p_{b}' : ''
  const lwtStep = step('l_{wt}', `p_{fi}${pbName} + 152.4`, `[pfi]${eight ? ' + [pb]' : ''} + 152.4`, { pfi: plate.pfi, ...(eight && { pb: plate.pb }) }, lwt, 'mm', 'DG39 §3.7.2')
  const Trw = ft.Fft / 2 // half of the tension bolts are next to the web
  const Tyw = beam.Fy * beam.tw * lwt
  const trStep = step('T_{rw}', 'F_{f}/2', '[F] / 2', { F: ft.Fft }, Trw, 'kN', 'DG39 Eq. 3-39, 3-40')
  const tyStep = step('T_{yw}', 'F_{yb}t_{w}l_{wt}', '[Fy] · [tw] · [l]', { Fy: beam.Fy, tw: beam.tw, l: lwt }, Tyw, 'kN', 'Eq. J4-1')
  add('webTension', 'welds', Trw, available(Tyw, 0.9), 'kN', ft.id, [trStep, lwtStep, tyStep, design('T_{yw}', Tyw, 0.9, 'kN', 'J4.1')], 'DG39 §3.7.5, J4.1')
  const webDemand = Math.max(Trw, least * Tyw)
  const webRn = 2 * Fw * 1.5 * 0.707 * weld.webLeg * lwt
  add('webWeldTension', 'welds', webDemand, available(webRn, 0.75), 'kN', webDemand > Trw ? null : ft.id, [step('T_{rwd}', `max(T_{rw}; ${least}T_{yw})`, `max([T] ; ${least} · [Ty])`, { T: Trw, Ty: Tyw }, webDemand, 'kN', 'DG39 Eq. 3-41'), step('R_{n}', '2·0.6F_{EXX}·1.5·0.707w·l_{wt}', '2 · 0.6 · [Fexx] · 1.5 · 0.707 · [w] · [l]', { Fexx: weld.Fexx, w: weld.webLeg, l: lwt }, webRn, 'kN', 'Eq. J2-4, J2-5'), design('R_{n}', webRn, 0.75, 'kN', 'J2.4')], 'DG39 Eq. 3-41, J2.4')
  const Lv = Math.min(beam.d / 2 - beam.tf, beam.d - 2 * beam.tf - lwt)
  if (Lv <= 0) review('webWeldShear', 'welds', 'SHALLOW')
  else {
    const lStep = step('l_{wv}', 'min(d/2 − t_{f}; d − 2t_{f} − l_{wt})', 'min([d] / 2 − [tf] ; [d] − 2 · [tf] − [l])', { d: beam.d, tf: beam.tf, l: lwt }, Lv, 'mm', 'DG39 §3.7.2')
    const Rn = 2 * Fw * 0.707 * weld.webLeg * Lv
    add('webWeldShear', 'welds', shear.V, available(Rn, 0.75), 'kN', shear.id, [lStep, step('R_{n}', '2·0.6F_{EXX}·0.707w·l_{wv}', '2 · 0.6 · [Fexx] · 0.707 · [w] · [L]', { Fexx: weld.Fexx, w: weld.webLeg, L: Lv }, Rn, 'kN', 'Eq. J2-4'), design('R_{n}', Rn, 0.75, 'kN', 'J2.4')], 'DG39 §3.7.2, J2.4')
    const Rw = 0.6 * beam.Fy * beam.tw * Lv
    add('webShear', 'welds', shear.V, available(Rw, 1), 'kN', shear.id, [step('R_{n}', '0.6F_{yb}t_{w}l_{wv}', '0.6 · [Fy] · [tw] · [L]', { Fy: beam.Fy, tw: beam.tw, L: Lv }, Rw, 'kN', 'Eq. J4-3'), design('R_{n}', Rw, 1, 'kN', 'J4.2')], 'J4.2')
    const Ru = 0.6 * beam.Fu * beam.tw * Lv
    add('webShearRupture', 'welds', shear.V, available(Ru, 0.75), 'kN', shear.id, [step('R_{n}', '0.6F_{ub}t_{w}l_{wv}', '0.6 · [Fu] · [tw] · [L]', { Fu: beam.Fu, tw: beam.tw, L: Lv }, Ru, 'kN', 'Eq. J4-4'), design('R_{n}', Ru, 0.75, 'kN', 'J4.2')], 'J4.2')
  }

  // ---- column ----
  // column.top is the distance from the column end to the outer face of the tension flange.
  const stiffened = !!column.continuity
  const ends = need(column.top) || column.top === 0
  const dce = ends ? column.top - (h[0] - (beam.d - beam.tf / 2)) : Infinity
  const bce = stiffened ? Math.min(column.bf, 2 * column.bs + column.tw + Math.max(column.tf, 25)) : column.bf
  const gap = stiffened ? (beam.tf - column.ts) / 2 : 0
  const flangeOf = on => {
    const y = columnYieldLine({ type, bcf: on ? bce : column.bf, g: plate.g, c, pb: plate.pb, h, stiffened: on, pso: plate.pfo + gap, psi: plate.pfi + gap, dce })
    const M = column.Fy * column.tf ** 2 * y.Y
    return { ...y, M, steps: [step('s', '√(b_{cf}g)/2', '√([bcf] · [g]) / 2', { bcf: y.vars.bcf, g: plate.g }, y.s, 'mm', y.clause),
      step('c', 'p_{fo} + t_{f} + p_{fi}', '[pfo] + [tf] + [pfi]', { pfo: plate.pfo, tf: beam.tf, pfi: plate.pfi }, c, 'mm', y.clause),
      step('Y_{c}', y.formula, y.template, y.vars, y.Y, 'mm', y.clause), step('M_{cf}', 'F_{yc}t_{cf}^{2}Y_{c}', '[Fy] · [tcf]^{2} · [Y]', { Fy: column.Fy, tcf: column.tf, Y: y.Y }, M, 'kN·m', 'DG39 Eq. 3-43')] }
  }
  const onColumn = dce > 0
  const cf = onColumn ? flangeOf(stiffened) : null
  if (ends) rule('columnEnd', dce, minEdge, 'min', 'Table J3.4M')
  if (!onColumn) review('columnFlange', 'column', 'COLUMN_TOP')
  else {
    const cap = available(cf.M, 0.9)
    const width = stiffened && [step('b_{cf,eff}', 'min(b_{cf}; 2b_{s} + t_{cw} + max(t_{cf}; 25))', 'min([bcf] ; 2 · [bs] + [tcw] + max([tcf] ; 25))', { bcf: column.bf, bs: column.bs, tcw: column.tw, tcf: column.tf }, bce, 'mm', 'DG39 Eq. 4-3'),
      step('p_{so}', 'min(p_{fo} + (t_{f} − t_{s})/2; s)', 'min([p] + ([tf] − [ts]) / 2 ; [s])', { p: plate.pfo, tf: beam.tf, ts: column.ts, s: cf.s }, cf.pso, 'mm', cf.clause), step('p_{si}', 'min(p_{fi} + (t_{f} − t_{s})/2; s)', 'min([p] + ([tf] − [ts]) / 2 ; [s])', { p: plate.pfi, tf: beam.tf, ts: column.ts, s: cf.s }, cf.psi, 'mm', cf.clause)]
    add('columnFlange', 'column', eq.Meq, cap / 1.1, 'kN·m', eq.id, [...(width ? [width[0], cf.steps[0], width[1], width[2], ...cf.steps.slice(1)] : cf.steps), design('M_{cf}', cf.M, 0.9, 'kN·m', 'J10.1'),
      limitStep('M_{cf}', cap, 'DG39 Eq. 3-19'), required(1.1, column.Fy, cf.Y, eq.Meq, 't_{cf,req}', 'DG39 Eq. 3-43')], 'DG39 Eq. 3-42, 3-43')
  }

  const ff = fc.Ffc >= ft.Fft ? fc : ft
  const axial = fc.Ffc >= ft.Fft ? 'C' : 'T'
  const F = Math.max(fc.Ffc, ft.Fft)
  const end = ends ? column.top + beam.tf / 2 : Infinity
  const wLeg = weld.flange === 'FILLET' ? weld.flangeLeg : 0
  const lb = beam.tf + 2 * wLeg + 2 * plate.tp
  const Ct = end < column.d ? 0.5 : 1
  const wly = (6 * Ct * column.k + lb) * column.Fy * column.tw
  const ratioN = lb / column.d
  const tt = (column.tw / column.tf) ** 1.5
  const root = Math.sqrt(E * column.Fy * column.tf / column.tw)
  const atEnd = end < column.d / 2
  const wlc = atEnd ? (ratioN <= 0.2 ? 0.4 * column.tw ** 2 * (1 + 3 * ratioN * tt) * root : 0.4 * column.tw ** 2 * (1 + (4 * ratioN - 0.2) * tt) * root) : 0.8 * column.tw ** 2 * (1 + 3 * ratioN * tt) * root
  const webVars = { tw: column.tw, lb, d: column.d, tf: column.tf, E, Fy: column.Fy }
  const wlcFormula = atEnd
    ? (ratioN <= 0.2 ? ['0.40t_{cw}^{2}[1 + 3(l_{b}/d_{c})(t_{cw}/t_{cf})^{1.5}]√(EF_{yc}t_{cf}/t_{cw})', '0.4 · [tw]^{2} · (1 + 3 · [lb] / [d] · ([tw] / [tf])^{1.5}) · √([E] · [Fy] · [tf] / [tw])', 'Eq. J10-5a'] : ['0.40t_{cw}^{2}[1 + (4l_{b}/d_{c} − 0.2)(t_{cw}/t_{cf})^{1.5}]√(EF_{yc}t_{cf}/t_{cw})', '0.4 · [tw]^{2} · (1 + (4 · [lb] / [d] − 0.2) · ([tw] / [tf])^{1.5}) · √([E] · [Fy] · [tf] / [tw])', 'Eq. J10-5b'])
    : ['0.80t_{cw}^{2}[1 + 3(l_{b}/d_{c})(t_{cw}/t_{cf})^{1.5}]√(EF_{yc}t_{cf}/t_{cw})', '0.8 · [tw]^{2} · (1 + 3 · [lb] / [d] · ([tw] / [tf])^{1.5}) · √([E] · [Fy] · [tf] / [tw])', 'Eq. J10-4']
  const fStep = flangeForce(ff, axial, 'F_{f}')
  const lbStep = wLeg ? step('l_{b}', 't_{f} + 2w + 2t_{p}', '[tf] + 2 · [w] + 2 · [tp]', { tf: beam.tf, w: wLeg, tp: plate.tp }, lb, 'mm', 'DG39 Eq. 3-47') : step('l_{b}', 't_{f} + 2t_{p}', '[tf] + 2 · [tp]', { tf: beam.tf, tp: plate.tp }, lb, 'mm', 'DG39 Eq. 3-47')
  const web = [
    { id: 'webYielding', demand: F, case: ff.id, Rn: wly, phi: 1, steps: [fStep, lbStep, step('R_{n}', '(6C_{t}k_{c} + l_{b})F_{yc}t_{cw}', '(6 · [Ct] · [k] + [lb]) · [Fy] · [tw]', { Ct, k: column.k, lb, Fy: column.Fy, tw: column.tw }, wly, 'kN', 'DG39 Eq. 3-46'), design('R_{n}', wly, 1, 'kN', 'J10.2')], clause: 'DG39 Eq. 3-46, J10.2' },
    { id: 'webCrippling', demand: fc.Ffc, case: fc.id, Rn: wlc, phi: 0.75, steps: [flangeForce(fc, 'C', 'F_{fc}'), lbStep, step('R_{n}', wlcFormula[0], wlcFormula[1], webVars, wlc, 'kN', wlcFormula[2]), design('R_{n}', wlc, 0.75, 'kN', 'J10.3')], clause: 'J10.3' },
  ]
  if (column.bothSides) {
    const f = atEnd ? 12 : 24
    const wcb = f * column.tw ** 3 * Math.sqrt(E * column.Fy) / hc
    web.push({ id: 'webBuckling', demand: fc.Ffc, case: fc.id, Rn: wcb, phi: 0.9, steps: [flangeForce(fc, 'C', 'F_{fc}'), step('R_{n}', `${f}t_{cw}^{3}√(EF_{yc})/h`, '[f] · [tw]^{3} · √([E] · [Fy]) / [h]', { f, tw: column.tw, E, Fy: column.Fy, h: hc }, wcb, 'kN', 'Eq. J10-8'), design('R_{n}', wcb, 0.9, 'kN', 'J10.5')], clause: 'J10.5' })
  }
  if (!stiffened) for (const k of web) add(k.id, 'column', k.demand, available(k.Rn, k.phi), 'kN', k.case, k.steps, k.clause)
  else {
    // The plates carry what the column without plates cannot, at the tension flange (bending of the column flange, web
    // yielding) and at the compression flange (web yielding, crippling, buckling).
    const { bs, ts, Fys } = column
    const bare = onColumn && flangeOf(false)
    const flange = bare && { Rn: bare.M / arm, phi: 0.9, steps: [flangeForce(ft, 'T', 'F_{f}'), ...bare.steps, step('R_{n}', 'M_{cf}/(d − t_{f})', '[M] / ([d] − [tf])', { M: bare.M, d: beam.d, tf: beam.tf }, bare.M / arm, 'kN', 'DG39 Eq. 3-42'), design('R_{n}', bare.M / arm, 0.9, 'kN', 'J10.1')] }
    const sides = [{ F: ft.Fft, id: ft.id, step: flangeForce(ft, 'T', 'F_{f}'), list: [flange, web[0]].filter(Boolean) }, { F: fc.Ffc, id: fc.id, step: flangeForce(fc, 'C', 'F_{fc}'), list: web }].map(x => {
      const w = x.list.reduce((a, b) => (available(b.Rn, b.phi) < available(a.Rn, a.phi) ? b : a))
      const R = available(w.Rn, w.phi)
      return { ...x, w, R, P: Math.max(0, x.F - R) }
    })
    const g = sides[1].P > sides[0].P ? sides[1] : sides[0]
    const fcu = step('F_{cu}', 'max(F_{f} − R_{min}; 0)', 'max([F] − [R] ; 0)', { F: g.F, R: g.R }, g.P, 'kN', 'DG39 Eq. 3-48')
    const Ast = 2 * (bs - clip) * ts
    add('continuityPlate', 'column', g.P, available(Fys * Ast, 0.9), 'kN', g.id, [g.step, ...g.w.steps.slice(1), fcu,
      step('A_{st}', '2(b_{s} − clip)t_{s}', '2 · ([bs] − [clip]) · [ts]', { bs, clip, ts }, Ast, 'mm²', 'J10.8'), step('P_{n}', 'F_{ys}A_{st}', '[Fy] · [A]', { Fy: Fys, A: Ast }, Fys * Ast, 'kN', 'Eq. J4-1, J4-6'), design('P_{n}', Fys * Ast, 0.9, 'kN', 'J4.1, J4.4')], 'DG39 Eq. 3-48, J10.8')
    const wf = 4 * Fw * 1.5 * 0.707 * weld.contLeg * (bs - clip)
    add('continuityFlangeWeld', 'column', g.P, available(wf, 0.75), 'kN', g.id, [step('R_{n}', '4·0.6F_{EXX}·1.5·0.707w(b_{s} − clip)', '4 · 0.6 · [Fexx] · 1.5 · 0.707 · [w] · ([bs] − [clip])', { Fexx: weld.Fexx, w: weld.contLeg, bs, clip }, wf, 'kN', 'Eq. J2-4, J2-5'), design('R_{n}', wf, 0.75, 'kN', 'J2.4')], 'J10.8, J2.4')
    const full = column.d - 2 * column.tf
    const partial = need(column.Ls) && column.Ls < full
    const Lw = partial ? column.Ls - clip : full - 2 * clip
    if (Lw <= 0) review('continuityWebWeld', 'column', 'SHORT_STIFFENER')
    else {
      const lw = partial ? step('l_{w}', 'L_{s} − clip', '[L] − [clip]', { L: column.Ls, clip }, Lw, 'mm', 'J10.8') : step('l_{w}', 'd_{c} − 2t_{cf} − 2clip', '[d] − 2 · [tf] − 2 · [clip]', { d: column.d, tf: column.tf, clip }, Lw, 'mm', 'J10.8')
      const ww = 4 * Fw * 0.707 * weld.contWebLeg * Lw
      add('continuityWebWeld', 'column', g.P, available(ww, 0.75), 'kN', g.id, [lw, step('R_{n}', '4·0.6F_{EXX}·0.707w·l_{w}', '4 · 0.6 · [Fexx] · 0.707 · [w] · [L]', { Fexx: weld.Fexx, w: weld.contWebLeg, L: Lw }, ww, 'kN', 'Eq. J2-4'), design('R_{n}', ww, 0.75, 'kN', 'J2.4')], 'J10.8, J2.4')
      const sy = 2 * 0.6 * Fys * ts * Lw
      add('continuityShear', 'column', g.P, available(sy, 1), 'kN', g.id, [step('R_{n}', '2·0.6F_{ys}t_{s}l_{w}', '2 · 0.6 · [Fy] · [ts] · [L]', { Fy: Fys, ts, L: Lw }, sy, 'kN', 'Eq. J4-3'), design('R_{n}', sy, 1, 'kN', 'J4.2')], 'J4.2')
      const wr = 2 * 0.6 * column.Fu * column.tw * Lw
      add('columnWebRupture', 'column', g.P, available(wr, 0.75), 'kN', g.id, [step('R_{n}', '2·0.6F_{uc}t_{cw}l_{w}', '2 · 0.6 · [Fu] · [tw] · [L]', { Fu: column.Fu, tw: column.tw, L: Lw }, wr, 'kN', 'Eq. J4-4'), design('R_{n}', wr, 0.75, 'kN', 'J4.2')], 'J4.2')
    }
    // J10.8: compression stiffeners act as a column with a strip of the web; KL/r ≤ 25 allows Fcr = Fy (J4.4).
    const strip = 25 * column.tw
    const I = ts * (2 * bs + column.tw) ** 3 / 12
    const r = Math.sqrt(I / (2 * bs * ts + strip * column.tw))
    const kc = Math.min(0.76, Math.max(0.35, 4 / Math.sqrt(hc / column.tw)))
    rule('stiffenerColumn', 0.75 * hc / r, 25, 'max', 'J10.8, J4.4')
    rule('continuityWidth', bs + column.tw / 2, beam.bf / 3, 'min', 'J10.8(1)')
    rule('continuityFit', 2 * bs + column.tw, column.bf, 'max', 'geometry')
    rule('continuityThickness', ts, Math.max(beam.tf / 2, bs / 16), 'min', 'J10.8(2)')
    rule('continuitySlenderness', bs / ts, 0.64 * Math.sqrt(kc * E / Fys), 'max', 'Table B4.1a')
    if (partial) rule('continuityLength', column.Ls, column.d / 2 - column.tf, 'min', 'J10.8')
    rule('contLeg', weld.contLeg, minFillet(Math.min(ts, column.tf)), 'min', 'Table J2.4')
    rule('contWebLeg', weld.contWebLeg, minFillet(Math.min(ts, column.tw)), 'min', 'Table J2.4')
  }

  // Panel zone: J10.6 without the effect of panel deformation on stability, not above the web shear buckling strength.
  // The tension field that DG39 allows at knees with full-depth plates is not used.
  const pz = rows.map(r => ({ ...r, Vp: Math.max(0, r.M / arm + (column.bothSides ? Math.abs(column.Mother || 0) / arm : 0) + Math.abs(r.N) / 2 - r.Vc) })).reduce((a, b) => (b.Vp > a.Vp ? b : a))
  const tdp = need(column.tdp) ? column.tdp : 0
  const Pc = (lrfd ? 1 : 0.6) * column.Fy * (2 * column.bf * column.tf + (column.d - 2 * column.tf) * column.tw)
  const pr = Math.abs(column.P || 0) / Pc
  const reduction = pr <= 0.4 ? 1 : Math.max(0, 1.4 - pr)
  const thin = tdp ? Math.min(tdp, column.tw) : column.tw
  const slender = hc / thin
  const plain = !stiffened || arm / hc > (code.elasticCv ? 3 : Math.min(3, (260 / slender) ** 2))
  const kv = plain ? code.kv : 5 + 5 / (arm / hc) ** 2
  const l1 = 1.1 * Math.sqrt(kv * E / column.Fy); const l2 = 1.37 * Math.sqrt(kv * E / column.Fy)
  const elastic = !code.elasticCv && slender > l2
  const Cv = slender <= l1 ? 1 : elastic ? 1.51 * E * kv / (slender ** 2 * column.Fy) : l1 / slender
  const Rpz = 0.6 * column.Fy * column.d * (column.tw + tdp) * Math.min(reduction, Cv)
  const cvVars = { kv, E, Fy: column.Fy, h: hc, tw: thin }
  add('panelZone', 'column', pz.Vp, available(Rpz, 0.9), 'kN', pz.id, [
    step('V_{pz}', `${column.bothSides ? '(M + M_{2})' : 'M'}/(d − t_{f}) + |N|/2 − V_{c}`, 'max(([M] + [M2]) / ([d] − [tf]) + [N] / 2 − [Vc] ; 0)', { M: pz.M, M2: column.bothSides ? Math.abs(column.Mother || 0) : 0, d: beam.d, tf: beam.tf, N: Math.abs(pz.N), Vc: pz.Vc }, pz.Vp, 'kN', 'DG39 Eq. 3-34'),
    step('P_{r}/P_{c}', '', '[P] / [Pc]', { P: Math.abs(column.P || 0), Pc }, pr, '', 'J10.6'),
    plain ? step('k_{v}', '', '[k]', { k: code.kv }, code.kv, '', code.kvPlain) : step('k_{v}', '5 + 5/((d − t_{f})/h)^{2}', '5 + 5 / (([d] − [tf]) / [h])^{2}', { d: beam.d, tf: beam.tf, h: hc }, kv, '', code.kvEq),
    Cv === 1 ? step('C_{v}', 'h/t ≤ 1.10√(k_{v}E/F_{yc})', '[C]', { C: 1 }, 1, '', code.Cv[0]) : elastic ? step('C_{v}', '1.51Ek_{v}/((h/t)^{2}F_{yc})', '1.51 · [E] · [kv] / (([h] / [tw])^{2} · [Fy])', cvVars, Cv, '', code.Cv[2]) : step('C_{v}', '1.10√(k_{v}E/F_{yc})/(h/t)', '1.1 · √([kv] · [E] / [Fy]) / ([h] / [tw])', cvVars, Cv, '', code.Cv[1]),
    step('R_{n}', `0.60F_{yc}d_{c}${tdp ? '(t_{cw} + t_{dp})' : 't_{cw}'}·min(1.4 − P_{r}/P_{c}; 1; C_{v})`, `0.6 · [Fy] · [d] · ${tdp ? '([tw] + [tdp])' : '[tw]'} · min(1.4 − [pr] ; 1 ; [Cv])`, { Fy: column.Fy, d: column.d, tw: column.tw, ...(tdp && { tdp }), pr, Cv }, Rpz, 'kN', pr <= 0.4 ? 'Eq. J10-9, G2-1' : 'Eq. J10-10, G2-1'),
    design('R_{n}', Rpz, 0.9, 'kN', 'J10.6')], 'DG39 Eq. 3-34, J10.6, G2.1')

  // ---- notes ----
  const inch = v => v / 25.4
  const outside = (v, lo, hi) => inch(v) < 0.9 * lo - 1e-9 || inch(v) > 1.1 * hi + 1e-9
  if (outside(plate.pfi, 1, 2.5) || outside(plate.pfo, 1, 2.5) || outside(outerExtension, 2.5, 7.5) || outside(plate.g, 2.75, 7) || outside(beam.d, 15.75, 72) || outside(plate.bp, 5, 10.25) || outside(beam.tf, 0.375, 1)) notes.push('TEST_RANGE')
  if (Math.max(plate.Fy, beam.Fy, column.Fy) > 380) notes.push('HIGH_STRENGTH')
  if (plate.bp > bpe) notes.push('EFFECTIVE_WIDTH')
  if (plate.bp < beam.bf) notes.push('NARROW_PLATE')
  if (plate.pfi > yl.s || (type !== '4E' && plate.pfo > yl.s)) notes.push('PF_LIMITED')
  if (type !== '4E' && plate.de >= yl.s) notes.push('LARGE_DE')
  if (['8.8', '10.9'].includes(bolt.grade)) notes.push('ISO_BOLTS')
  if (tdp) notes.push('DOUBLER')
  const failed = checks.some(k => k.status === 'FAIL') || detail.some(k => k.status === 'FAIL')
  const open = checks.some(k => k.status === 'REVIEW')
  const governing = checks.filter(k => k.ratio !== null).reduce((a, b) => (b.ratio > a.ratio ? b : a))
  return { status: 'COMPUTED', verdict: failed ? 'FAIL' : open ? 'REVIEW' : 'PASS', method, type, checks, detail, demands: rows, governing, notes, geometry: { h, s: yl.s, c, dh, bpe, outerExtension, Y: yl.Y, Yc: cf?.Y ?? null, plateLength: beam.d + 2 * outerExtension }, thick, prying }
}

const up5 = v => Math.ceil(v / 5 - 1e-9) * 5
export const PLATES = [12, 14, 16, 18, 20, 22, 25, 28, 30, 32, 36, 40, 45, 50, 55, 60]
/**
 * Smallest bolt and then thinnest plate whose bolt, plate and detailing checks pass, with row distances at their
 * minimum. Keeps the type, grades, gage, widths, welds and column; column checks are left to the engineer.
 */
export function proposeBoltsAndPlate(input) {
  for (const d of BOLT_DIAMETERS.filter(v => v >= 20)) {
    const clear = up5(d <= 25.4 ? d + 13 : d + 19)
    for (const tp of PLATES) {
      const plate = { ...input.plate, tp, pfi: clear, pfo: clear, de: up5(Math.max(1.5 * d, MIN_EDGE[d])), ...(input.type === '8ES' && { pb: up5(3 * d) }) }
      const stiffener = input.type === '4E' ? input.stiffener : { ...input.stiffener, L: 0 }
      if (input.type !== '4E') {
        const ext = plate.pfo + (input.type === '8ES' ? plate.pb : 0) + plate.de
        stiffener.L = up5(ext * Math.sqrt(3))
        const least = Math.max(input.beam.tw * input.beam.Fy / stiffener.Fy, ext / (0.56 * Math.sqrt(E / stiffener.Fy)))
        stiffener.ts = [6, 8, 10, ...PLATES].find(t => t >= least) ?? stiffener.ts
      }
      const trial = { ...input, bolt: { ...input.bolt, d }, plate, stiffener }
      const r = checkConnection(trial)
      if (r.status !== 'COMPUTED') return null
      const own = r.checks.filter(k => (k.group === 'bolts' || k.group === 'plate') && k.id !== 'bearingColumn')
      const sizing = r.detail.filter(k => ['pfi', 'pfo', 'pb', 'g', 'c', 'de', 'sidePlate', 'deMax', 'stiffenerLength', 'stiffenerThickness', 'stiffenerSlenderness'].includes(k.id))
      if ([...own, ...sizing].every(k => k.status === 'PASS')) return { bolt: trial.bolt, plate, stiffener }
    }
  }
  return null
}
