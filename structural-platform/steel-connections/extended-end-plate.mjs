/**
 * Extended end-plate moment connections, beam to column flange: 4E, 4ES and 8ES.
 * Procedure of AISC Design Guide 4 (2nd ed.) with the plate prying model of Design Guide 16; general limit
 * states from AISC 360-10. LRFD and ASD. Units: mm, N, MPa. Scope, sources and open points: CLAUSES.md.
 *
 * Every calculated line carries a template of the numbers put into the formula, so that the report prints the
 * same calculation and a test can evaluate each printed line. Template syntax: [name] is a value from `vars`.
 */
export const E = 200000
export const TYPES = ['4E', '4ES', '8ES']
/** Fnt, Fnv: AISC 360-10M Table J3.2; pretension kN: Table J3.1M. ISO grades: 0.75 Fub, 0.450 Fub, 0.563 Fub and 0.70 Fub As. */
export const BOLT_GRADES = {
  A325M: { Fnt: 620, N: 372, X: 469, clause: 'Table J3.2', pretension: { 16: 91, 20: 142, 22: 176, 24: 205, 27: 267, 30: 326, 36: 475 } },
  A490M: { Fnt: 780, N: 469, X: 579, clause: 'Table J3.2', pretension: { 16: 114, 20: 179, 22: 221, 24: 257, 27: 334, 30: 408, 36: 595 } },
  '8.8': iso(800),
  '10.9': iso(1000),
}
function iso(Fub) {
  const area = { 16: 157, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 }
  return { Fnt: 0.75 * Fub, N: 0.45 * Fub, X: 0.563 * Fub, clause: 'Table J3.2', pretension: Object.fromEntries(Object.entries(area).map(([d, a]) => [d, Math.round(0.7 * Fub * a / 1000)])) }
}
export const BOLT_DIAMETERS = [16, 20, 22, 24, 27, 30, 36]
const MIN_EDGE = { 16: 22, 20: 26, 22: 28, 24: 30, 27: 34, 30: 38, 36: 46 } // Table J3.4M
export const holeDiameter = d => (d <= 22 ? d + 2 : d + 3) // Table J3.3M, standard holes
const minFillet = t => (t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : 8) // Table J2.4

const need = v => Number.isFinite(v) && v > 0

export function missingInput(p) {
  const out = []
  const take = (group, keys) => { for (const k of keys) if (!need(p[group]?.[k])) out.push(`${group}.${k}`) }
  take('beam', ['d', 'bf', 'tf', 'tw', 'Fy'])
  take('column', ['d', 'bf', 'tf', 'tw', 'k', 'Fy', 'Fu'])
  take('plate', ['bp', 'tp', 'Fy', 'Fu', 'g', 'pfi', 'pfo', 'de'])
  if (p.type === '8ES') take('plate', ['pb'])
  if (p.type !== '4E') take('stiffener', ['ts', 'L', 'Fy'])
  take('weld', p.weld?.flange === 'FILLET' ? ['Fexx', 'flangeLeg', 'webLeg'] : ['Fexx', 'webLeg'])
  if (p.column?.continuity) take('column', ['bs', 'ts', 'Fys'])
  if (!TYPES.includes(p.type)) out.push('type')
  if (!BOLT_GRADES[p.bolt?.grade] || !BOLT_DIAMETERS.includes(p.bolt?.d)) out.push('bolt')
  if (!['LRFD', 'ASD'].includes(p.method)) out.push('method')
  if (!p.cases?.length || p.cases.some(c => ![c.M, c.V, c.N].every(Number.isFinite))) out.push('cases')
  else if (p.cases.every(c => c.M === 0)) out.push('cases.M')
  if (!out.length) {
    if (p.beam.d <= 2 * p.beam.tf + p.plate.pfi) out.push('beam.d')
    if (p.column.d <= 2 * p.column.k) out.push('column.k')
    if (p.column.tf > p.column.k) out.push('column.k')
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

/** End-plate yield line parameter, mm. h outermost first. */
export function plateYieldLine({ type, bp, g, pfi, pfo, pb, de, h }) {
  const s = Math.sqrt(bp * g) / 2
  const pi = Math.min(pfi, s)
  if (type === '4E') return { s, pi, Y: bp / 2 * (h[1] * (1 / pi + 1 / s) + h[0] / pfo - 0.5) + 2 / g * h[1] * (pi + s) }
  if (type === '4ES') {
    const near = de <= s
    return { s, pi, near, Y: bp / 2 * (h[1] * (1 / pi + 1 / s) + h[0] * (1 / pfo + 1 / (near ? 2 * s : s))) + 2 / g * (h[1] * (pi + s) + h[0] * ((near ? de : s) + pfo)) }
  }
  const near = de <= s
  const e = near ? de : s
  return { s, pi, near, Y: bp / 2 * (h[0] / (near ? 2 * de : s) + h[1] / pfo + h[2] / pi + h[3] / s) + 2 / g * (h[0] * (e + pb / 4) + h[1] * (pfo + 0.75 * pb) + h[2] * (pi + pb / 4) + h[3] * (s + 0.75 * pb) + pb * pb) + g }
}

/** Column-flange yield line parameter, mm. */
export function columnYieldLine({ type, bcf, g, c, ts, pb, h, stiffened }) {
  const s = Math.sqrt(bcf * g) / 2
  const ps = stiffened ? Math.min((c - ts) / 2, s) : null
  let Y
  if (type !== '8ES') {
    Y = stiffened ? bcf / 2 * (h[1] * (1 / s + 1 / ps) + h[0] * (1 / s + 1 / ps)) + 2 / g * (h[1] * (s + ps) + h[0] * (s + ps))
      : bcf / 2 * (h[1] / s + h[0] / s) + 2 / g * (h[1] * (s + 0.75 * c) + h[0] * (s + c / 4) + c * c / 2) + g / 2
  } else {
    Y = stiffened ? bcf / 2 * (h[0] / s + h[1] / ps + h[2] / ps + h[3] / s) + 2 / g * (h[0] * (s + pb / 4) + h[1] * (ps + 0.75 * pb) + h[2] * (ps + pb / 4) + h[3] * (s + 0.75 * pb) + pb * pb) + g
      : bcf / 2 * (h[0] / s + h[3] / s) + 2 / g * (h[0] * (pb + c / 2 + s) + h[1] * (pb / 2 + c / 4) + h[2] * (pb / 2 + c / 2) + h[3] * s) + g / 2
  }
  return { s, ps, Y }
}

/** Largest prying force of one bolt, split-tee model of Design Guide 16. Lengths of the empirical constants in inches there. */
export function pryingForce({ bp, tp, Fyp, db, Fnt, pf, limit = Infinity }) {
  const w = bp / 2 - (db + 25.4 / 16)
  const a = Math.min(3.682 * (tp / db) ** 3 * 25.4 - 0.085 * 25.4, limit)
  const F = (tp ** 2 * Fyp * (0.85 * bp / 2 + 0.8 * w) + Math.PI * db ** 3 * Fnt / 8) / (4 * pf)
  const root = Fyp ** 2 - 3 * (F / (w * tp)) ** 2
  // A negative root means the plate section is fully used in shear; the model then gives no answer.
  return { w, a, F, Q: a > 0 && w > 0 && root >= 0 ? w * tp ** 2 / (4 * a) * Math.sqrt(root) : null }
}

export function checkConnection(input) {
  const missing = missingInput(input)
  if (missing.length) return { status: 'INPUT_REQUIRED', missing }
  const { type, beam, column, plate, bolt, weld, stiffener = {}, method, cases } = input
  const lrfd = method === 'LRFD'
  const grade = BOLT_GRADES[bolt.grade]
  const db = bolt.d
  const Fnv = bolt.threads === 'X' ? grade.X : grade.N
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
  const dh = holeDiameter(db)
  const outerExtension = plate.pfo + (type === '8ES' ? plate.pb : 0) + plate.de
  const bpe = Math.min(plate.bp, beam.bf + 25)

  const detail = []
  const rule = (id, value, limit, kind, clause) => detail.push({ id, value, limit, kind, clause, status: (kind === 'min' ? value >= limit - 1e-9 : value <= limit + 1e-9) ? 'PASS' : 'FAIL' })
  const clear = db <= 25.4 ? db + 13 : db + 19
  rule('pfi', plate.pfi, clear, 'min', 'DG16 §2.5.3')
  rule('pfo', plate.pfo, clear, 'min', 'DG16 §2.5.3')
  if (type === '8ES') rule('pb', plate.pb, 8 / 3 * db, 'min', 'J3.3')
  rule('g', plate.g, 8 / 3 * db, 'min', 'J3.3')
  rule('gFlange', plate.g, beam.bf, 'max', 'DG16 §2.5.3')
  rule('gColumn', plate.g, column.tw + 2 * (column.k - column.tf) + 2 * db, 'min', 'geometry')
  rule('c', c, 8 / 3 * db, 'min', 'J3.3')
  rule('de', plate.de, MIN_EDGE[db], 'min', 'Table J3.4M')
  rule('sidePlate', (plate.bp - plate.g) / 2, MIN_EDGE[db], 'min', 'Table J3.4M')
  rule('sideColumn', (column.bf - plate.g) / 2, MIN_EDGE[db], 'min', 'Table J3.4M')
  rule('deMax', Math.max(plate.de, (plate.bp - plate.g) / 2), Math.min(12 * plate.tp, 150), 'max', 'J3.5')
  rule('bp', plate.bp, beam.bf, 'min', 'DG16 §2.5.3')
  rule('webLeg', weld.webLeg, minFillet(Math.min(beam.tw, plate.tp)), 'min', 'Table J2.4')
  if (weld.flange === 'FILLET') rule('flangeLeg', weld.flangeLeg, minFillet(Math.min(beam.tf, plate.tp)), 'min', 'Table J2.4')
  if (type !== '4E') {
    rule('stiffenerLength', stiffener.L, outerExtension / Math.tan(Math.PI / 6), 'min', 'DG4')
    rule('stiffenerThickness', stiffener.ts, beam.tw * beam.Fy / stiffener.Fy, 'min', 'AISC 358 Eq. 6.8-9')
    rule('stiffenerSlenderness', outerExtension / stiffener.ts, 0.56 * Math.sqrt(E / stiffener.Fy), 'max', 'AISC 358 Eq. 6.8-10')
  }

  // ---- demands. N > 0 is tension. Relief from compression is not used on the tension side. ----
  const rows = cases.map((k, i) => {
    const M = Math.abs(k.M); const V = Math.abs(k.V); const T = Math.max(k.N, 0); const C = Math.max(-k.N, 0)
    return { id: k.name || String(i + 1), M, V, N: k.N, T, C, Meq: M + T * arm / 2, Fft: M / arm + T / 2, Ffc: M / arm + C / 2, separation: M / arm - T / 2, Vc: k.Vc ?? 0 }
  })
  const top = (key, list = rows) => list.reduce((a, b) => (b[key] > a[key] ? b : a))
  const eq = top('Meq'); const shear = top('V'); const ft = top('Fft'); const fc = top('Ffc')
  if (rows.some(r => r.separation < 0)) review('allTension', 'bolts', 'ALL_TENSION')
  const meq = step(lrfd ? 'M_{u,eq}' : 'M_{a,eq}', 'M + T(d − t_{f})/2', '[M] + [T] · ([d] − [tf]) / 2', { M: eq.M, T: eq.T, d: beam.d, tf: beam.tf }, eq.Meq, 'kN·m', 'DG4')
  const flangeForce = (r, axial, label) => step(label, `M/(d − t_{f}) + ${axial}/2`, '[M] / ([d] − [tf]) + [A] / 2', { M: r.M, A: r[axial], d: beam.d, tf: beam.tf }, r.M / arm + r[axial] / 2, 'kN', 'AISC 358 Eq. 6.8-6')

  // ---- bolts in tension ----
  const Pt = grade.Fnt * Ab
  const sumH = h.reduce((a, b) => a + b, 0)
  const Mnp = 2 * Pt * sumH
  const hVars = Object.fromEntries(h.map((v, i) => [`h${i}`, v]))
  const hSum = h.map((_, i) => `[h${i}]`).join(' + ')
  const hName = type === '8ES' ? ['h_{1}', 'h_{2}', 'h_{3}', 'h_{4}'] : ['h_{0}', 'h_{1}']
  const Pstep = step('P_{t}', 'F_{nt}·πd_{b}^{2}/4', '[Fnt] · π · [db]^{2} / 4', { Fnt: grade.Fnt, db }, Pt, 'kN', 'J3.6')
  const Mstep = step('M_{np}', `2P_{t}(${hName.join(' + ')})`, `2 · [Pt] · (${hSum})`, { Pt, ...hVars }, Mnp, 'kN·m', type === '8ES' ? 'AISC 358 Eq. 6.8-3' : 'AISC 358 Eq. 6.8-3')

  // ---- end plate ----
  const yl = plateYieldLine({ type, ...plate, bp: bpe, h })
  const Mpl = plate.Fy * plate.tp ** 2 * yl.Y
  const thick = eq.Meq <= available(Mpl, 0.9) / 1.11 * (1 + 1e-9)
  const pi = '[pfi]'
  const near = yl.near
  const yVars = { bp: bpe, g: plate.g, s: yl.s, pfi: yl.pi, pfo: plate.pfo, ...hVars, ...(type !== '4E' && { de: plate.de }), ...(type === '8ES' && { pb: plate.pb }) }
  const yFormula = {
    '4E': ['b_{p}/2·[h_{1}(1/p_{fi} + 1/s) + h_{0}/p_{fo} − 1/2] + 2/g·h_{1}(p_{fi} + s)', `[bp] / 2 · ([h1] · (1 / ${pi} + 1 / [s]) + [h0] / [pfo] − 0.5) + 2 / [g] · [h1] · (${pi} + [s])`, 'AISC 358 Table 6.2'],
    '4ES': near
      ? ['b_{p}/2·[h_{1}(1/p_{fi} + 1/s) + h_{0}(1/p_{fo} + 1/(2s))] + 2/g·[h_{1}(p_{fi} + s) + h_{0}(d_{e} + p_{fo})]', `[bp] / 2 · ([h1] · (1 / ${pi} + 1 / [s]) + [h0] · (1 / [pfo] + 1 / (2 · [s]))) + 2 / [g] · ([h1] · (${pi} + [s]) + [h0] · ([de] + [pfo]))`, 'AISC 358 Table 6.3']
      : ['b_{p}/2·[h_{1}(1/p_{fi} + 1/s) + h_{0}(1/s + 1/p_{fo})] + 2/g·[h_{1}(p_{fi} + s) + h_{0}(s + p_{fo})]', `[bp] / 2 · ([h1] · (1 / ${pi} + 1 / [s]) + [h0] · (1 / [s] + 1 / [pfo])) + 2 / [g] · ([h1] · (${pi} + [s]) + [h0] · ([s] + [pfo]))`, 'AISC 358 Table 6.3'],
    '8ES': (() => {
      const [e, en, first, firstN] = near ? ['d_{e}', '[de]', 'h_{1}/(2d_{e})', '[h0] / (2 · [de])'] : ['s', '[s]', 'h_{1}/s', '[h0] / [s]']
      return [`b_{p}/2·[${first} + h_{2}/p_{fo} + h_{3}/p_{fi} + h_{4}/s] + 2/g·[h_{1}(${e} + p_{b}/4) + h_{2}(p_{fo} + 3p_{b}/4) + h_{3}(p_{fi} + p_{b}/4) + h_{4}(s + 3p_{b}/4) + p_{b}^{2}] + g`,
        `[bp] / 2 · (${firstN} + [h1] / [pfo] + [h2] / ${pi} + [h3] / [s]) + 2 / [g] · ([h0] · (${en} + [pb] / 4) + [h1] · ([pfo] + 3 · [pb] / 4) + [h2] · (${pi} + [pb] / 4) + [h3] · ([s] + 3 · [pb] / 4) + [pb]^{2}) + [g]`, 'AISC 358 Table 6.4']
    })(),
  }[type]
  const sStep = step('s', '√(b_{p}g)/2', '√([bp] · [g]) / 2', { bp: bpe, g: plate.g }, yl.s, 'mm', yFormula[2])
  const yStep = step('Y_{p}', yFormula[0], yFormula[1], yVars, yl.Y, 'mm', yFormula[2])
  const mplStep = step('M_{pl}', 'F_{yp}t_{p}^{2}Y_{p}', '[Fy] · [tp]^{2} · [Y]', { Fy: plate.Fy, tp: plate.tp, Y: yl.Y }, Mpl, 'kN·m', 'AISC 358 Eq. 6.8-5')
  const required = (Fy, Y, M, symbol, clause) => (lrfd
    ? step(symbol, '√(1.11M_{u,eq}/(φF_{y}Y))', '√(1.11 · [M] / (0.9 · [Fy] · [Y]))', { M, Fy, Y }, Math.sqrt(1.11 * M / (0.9 * Fy * Y)), 'mm', clause)
    : step(symbol, '√(1.11ΩM_{a,eq}/(F_{y}Y))', '√(1.11 · 1.67 · [M] / ([Fy] · [Y]))', { M, Fy, Y }, Math.sqrt(1.11 * 1.67 * M / (Fy * Y)), 'mm', clause))
  const tpReq = required(plate.Fy, yl.Y, eq.Meq, 't_{p,req}', 'AISC 358 Eq. 6.8-5')
  const limitStep = (cap, clause) => step(lrfd ? 'φM_{pl}/1.11' : 'M_{pl}/(1.11Ω)', '', '[M] / 1.11', { M: cap }, cap / 1.11, 'kN·m', clause)

  let prying = null
  const allowPrying = input.plateModel === 'PRYING' && type !== '8ES'
  if (thick || !allowPrying) {
    add('boltTension', 'bolts', eq.Meq, available(Mnp, 0.75), 'kN·m', eq.id, [meq, Pstep, Mstep, design('M_{np}', Mnp, 0.75, 'kN·m', 'J3.6')], 'AISC 358 Eq. 6.8-3')
    const cap = available(Mpl, 0.9)
    add('plateBending', 'plate', eq.Meq, cap / 1.11, 'kN·m', eq.id, [sStep, yStep, mplStep, design('M_{pl}', Mpl, 0.9, 'kN·m', 'AISC 358 Eq. 6.8-5'), limitStep(cap, 'DG16 §2.5.1'), tpReq], 'AISC 358 Eq. 6.8-5')
  } else {
    const Tb = grade.pretension[db] * 1000
    const ai = pryingForce({ bp: bpe, tp: plate.tp, Fyp: plate.Fy, db, Fnt: grade.Fnt, pf: plate.pfi })
    const ao = pryingForce({ bp: bpe, tp: plate.tp, Fyp: plate.Fy, db, Fnt: grade.Fnt, pf: plate.pfo, limit: plate.de })
    prying = { Tb, inner: ai, outer: ao }
    const cap = available(Mpl, 0.9)
    add('plateYield', 'plate', eq.Meq, cap, 'kN·m', eq.id, [sStep, yStep, mplStep, design('M_{pl}', Mpl, 0.9, 'kN·m', 'DG16')], 'DG16')
    if (ai.Q === null || ao.Q === null) review('boltPrying', 'bolts', 'PRYING_MODEL')
    else {
      const rowsQ = [['P_{t} − Q_{o}', 'P_{t} − Q_{i}', Pt - ao.Q, Pt - ai.Q], ['P_{t} − Q_{o}', 'T_{b}', Pt - ao.Q, Tb], ['T_{b}', 'P_{t} − Q_{i}', Tb, Pt - ai.Q], ['T_{b}', 'T_{b}', Tb, Tb]].map(r => ({ r, M: 2 * r[2] * h[0] + 2 * r[3] * h[1] }))
      const best = rowsQ.reduce((a, b) => (b.M > a.M ? b : a))
      const Mq = Math.min(best.M, Mnp)
      const part = (q, tag, pf, limit) => [
        step('w′', 'b_{p}/2 − (d_{b} + 1.6)', '[bp] / 2 − ([db] + 1.5875)', { bp: bpe, db }, q.w, 'mm', 'DG16'),
        step(`a_{${tag}}`, tag === 'o' ? 'min(3.682(t_{p}/d_{b})^{3}·25.4 − 2.16; d_{e})' : '3.682(t_{p}/d_{b})^{3}·25.4 − 2.16', tag === 'o' ? 'min(3.682 · ([tp] / [db])^{3} · 25.4 − 2.159 ; [de])' : '3.682 · ([tp] / [db])^{3} · 25.4 − 2.159', { tp: plate.tp, db, ...(tag === 'o' && { de: limit }) }, q.a, 'mm', 'DG16'),
        step(`F′_{${tag}}`, `[t_{p}^{2}F_{yp}(0.85b_{p}/2 + 0.80w′) + πd_{b}^{3}F_{nt}/8]/(4p_{f${tag}})`, '([tp]^{2} · [Fy] · (0.85 · [bp] / 2 + 0.8 · [w]) + π · [db]^{3} · [Fnt] / 8) / (4 · [pf])', { tp: plate.tp, Fy: plate.Fy, bp: bpe, w: q.w, db, Fnt: grade.Fnt, pf }, q.F, 'kN', 'DG16'),
        step(`Q_{${tag}}`, `w′t_{p}^{2}/(4a_{${tag}})·√(F_{yp}^{2} − 3(F′_{${tag}}/(w′t_{p}))^{2})`, '[w] · [tp]^{2} / (4 · [a]) · √([Fy]^{2} − 3 · ([F] / ([w] · [tp]))^{2})', { w: q.w, tp: plate.tp, a: q.a, Fy: plate.Fy, F: q.F }, q.Q, 'kN', 'DG16')]
      add('boltPrying', 'bolts', eq.Meq, available(Mq, 0.75), 'kN·m', eq.id, [meq, Pstep, step('T_{b}', '', '[T]', { T: Tb }, Tb, 'kN', 'Table J3.1M'), ...part(ai, 'i', plate.pfi), ...part(ao, 'o', plate.pfo, plate.de),
        ...(best.M > Mnp ? [Mstep] : [step('M_{q}', `2(${best.r[0]})h_{0} + 2(${best.r[1]})h_{1}`, '2 · [Ro] · [h0] + 2 · [Ri] · [h1]', { Ro: best.r[2], Ri: best.r[3], ...hVars }, best.M, 'kN·m', 'DG16')]), design('M_{q}', Mq, 0.75, 'kN·m', 'DG16')], 'DG16')
    }
  }

  const ft2 = r => step(lrfd ? 'F_{fu}/2' : 'F_{fa}/2', '', '[F] / 2', { F: r.Fft }, r.Fft / 2, 'kN', 'AISC 358 Eq. 6.8-7')
  if (type === '4E') {
    const y = 0.6 * plate.Fy * bpe * plate.tp
    add('extensionYield', 'plate', ft.Fft / 2, available(y, 1), 'kN', ft.id, [flangeForce(ft, 'T', 'F_{f}'), ft2(ft), step('R_{n}', '0.6F_{yp}b_{p}t_{p}', '0.6 · [Fy] · [bp] · [tp]', { Fy: plate.Fy, bp: bpe, tp: plate.tp }, y, 'kN', 'Eq. J4-3'), design('R_{n}', y, 1, 'kN', 'J4.2')], 'AISC 358 Eq. 6.8-7, J4.2')
    const u = 0.6 * plate.Fu * (bpe - 2 * (db + 3)) * plate.tp
    add('extensionRupture', 'plate', ft.Fft / 2, available(u, 0.75), 'kN', ft.id, [ft2(ft), step('R_{n}', '0.6F_{up}[b_{p} − 2(d_{b} + 3)]t_{p}', '0.6 · [Fu] · ([bp] − 2 · ([db] + 3)) · [tp]', { Fu: plate.Fu, bp: bpe, db, tp: plate.tp }, u, 'kN', 'Eq. J4-4'), design('R_{n}', u, 0.75, 'kN', 'J4.2')], 'AISC 358 Eq. 6.8-8, J4.2')
  }

  // ---- bolts in shear: the bolts at the compression flange take all shear ----
  const nb = type === '8ES' ? 8 : 4
  const Rv = nb * Fnv * Ab
  add('boltShear', 'bolts', shear.V, available(Rv, 0.75), 'kN', shear.id, [step('R_{n}', 'n_{b}F_{nv}A_{b}', '[n] · [Fnv] · π · [db]^{2} / 4', { n: nb, Fnv, db }, Rv, 'kN', 'Eq. J3-1'), design('R_{n}', Rv, 0.75, 'kN', 'J3.6')], 'AISC 358 Eq. 6.8-11, J3.6')
  // Half of the rows bear towards a neighbour, the outermost row towards the plate edge (conservative).
  const rowsC = type === '8ES' ? [plate.de - dh / 2, plate.pb - dh, c - dh, plate.pb - dh] : [plate.de - dh / 2, c - dh]
  const bearing = (id, lcs, t, Fu) => {
    const each = lcs.map(l => Math.max(0, Math.min(1.2 * l * t * Fu, 2.4 * db * t * Fu)))
    const Rn = 2 * each.reduce((a, b) => a + b, 0)
    const steps = lcs.map((l, i) => step(`r_{n${i + 1}}`, 'min(1.2l_{c}tF_{u}; 2.4d_{b}tF_{u})', 'min(1.2 · [l] · [t] · [Fu] ; 2.4 · [db] · [t] · [Fu])', { l, t, Fu, db }, each[i], 'kN', 'Eq. J3-6a'))
    add(id, 'bolts', shear.V, available(Rn, 0.75), 'kN', shear.id, [...steps, step('R_{n}', '2Σr_{ni}', `2 · (${each.map((_, i) => `[r${i}]`).join(' + ')})`, Object.fromEntries(each.map((v, i) => [`r${i}`, v])), Rn, 'kN', 'J3.10'), design('R_{n}', Rn, 0.75, 'kN', 'J3.10')], 'J3.10')
  }
  if (Math.min(...rowsC) <= 0) review('bearingPlate', 'bolts', 'EDGE')
  else {
    bearing('bearingPlate', rowsC, plate.tp, plate.Fu)
    bearing('bearingColumn', rowsC.slice(1).concat(c - dh), column.tf, column.Fu)
  }

  // ---- welds ----
  const Fw = 0.6 * weld.Fexx
  const minimum = 0.6 * beam.Fy * beam.bf * beam.tf / (lrfd ? 1 : 1.5)
  if (weld.flange === 'FILLET') {
    const demand = Math.max(ft.Fft, minimum)
    const L = 2 * beam.bf - beam.tw
    const Rn = Fw * 1.5 * 0.707 * weld.flangeLeg * L
    add('flangeWeld', 'welds', demand, available(Rn, 0.75), 'kN', demand > ft.Fft ? null : ft.id, [flangeForce(ft, 'T', 'F_{f}'),
      lrfd ? step('F_{min}', '0.6F_{yb}b_{f}t_{f}', '0.6 · [Fy] · [bf] · [tf]', { Fy: beam.Fy, bf: beam.bf, tf: beam.tf }, minimum, 'kN', 'DG16 §2.5.3') : step('F_{min}', '0.6F_{yb}b_{f}t_{f}/1.5', '0.6 · [Fy] · [bf] · [tf] / 1.5', { Fy: beam.Fy, bf: beam.bf, tf: beam.tf }, minimum, 'kN', 'DG16 §2.5.3'),
      step('R_{n}', '0.6F_{EXX}·1.5·0.707w(2b_{f} − t_{w})', '0.6 · [Fexx] · 1.5 · 0.707 · [w] · (2 · [bf] − [tw])', { Fexx: weld.Fexx, w: weld.flangeLeg, bf: beam.bf, tw: beam.tw }, Rn, 'kN', 'Eq. J2-4, J2-5'), design('R_{n}', Rn, 0.75, 'kN', 'J2.4')], 'J2.4')
  }
  const webDemand = available(beam.Fy * beam.tw, 0.9)
  const webRn = 2 * Fw * 1.5 * 0.707 * weld.webLeg
  add('webWeldTension', 'welds', webDemand, available(webRn, 0.75), 'N/mm', null, [design('F_{yb}t_{w}', beam.Fy * beam.tw, 0.9, 'N/mm', 'DG16 §2.5.3'), step('r_{n}', '2·0.6F_{EXX}·1.5·0.707w', '2 · 0.6 · [Fexx] · 1.5 · 0.707 · [w]', { Fexx: weld.Fexx, w: weld.webLeg }, webRn, 'N/mm', 'Eq. J2-4, J2-5'), design('r_{n}', webRn, 0.75, 'N/mm', 'J2.4')], 'DG16 §2.5.3, J2.4')
  const innerDepth = plate.pfi + (type === '8ES' ? plate.pb : 0) + 2 * db
  const Lv = Math.min(beam.d / 2 - beam.tf, beam.d - 2 * beam.tf - innerDepth)
  if (Lv <= 0) review('webWeldShear', 'welds', 'SHALLOW')
  else {
    const lStep = step('L_{v}', `min(d/2 − t_{f}; d − 2t_{f} − p_{fi}${type === '8ES' ? ' − p_{b}' : ''} − 2d_{b})`, `min([d] / 2 − [tf] ; [d] − 2 · [tf] − [pfi]${type === '8ES' ? ' − [pb]' : ''} − 2 · [db])`, { d: beam.d, tf: beam.tf, pfi: plate.pfi, db, ...(type === '8ES' && { pb: plate.pb }) }, Lv, 'mm', 'DG16 §2.5.3')
    const Rn = 2 * Fw * 0.707 * weld.webLeg * Lv
    add('webWeldShear', 'welds', shear.V, available(Rn, 0.75), 'kN', shear.id, [lStep, step('R_{n}', '2·0.6F_{EXX}·0.707wL_{v}', '2 · 0.6 · [Fexx] · 0.707 · [w] · [L]', { Fexx: weld.Fexx, w: weld.webLeg, L: Lv }, Rn, 'kN', 'Eq. J2-4'), design('R_{n}', Rn, 0.75, 'kN', 'J2.4')], 'DG16 §2.5.3, J2.4')
    const Rw = 0.6 * beam.Fy * beam.tw * Lv
    add('webShear', 'welds', shear.V, available(Rw, 1), 'kN', shear.id, [step('R_{n}', '0.6F_{yb}t_{w}L_{v}', '0.6 · [Fy] · [tw] · [L]', { Fy: beam.Fy, tw: beam.tw, L: Lv }, Rw, 'kN', 'Eq. J4-3'), design('R_{n}', Rw, 1, 'kN', 'J4.2')], 'J4.2')
  }

  // ---- column ----
  const stiffened = !!column.continuity
  const cy = columnYieldLine({ type, bcf: column.bf, g: plate.g, c, ts: column.ts, pb: plate.pb, h, stiffened })
  const Mcf = column.Fy * column.tf ** 2 * cy.Y
  const cVars = { bcf: column.bf, g: plate.g, s: cy.s, ...hVars, ...(stiffened ? { ps: cy.ps } : { c }), ...(type === '8ES' && { pb: plate.pb }) }
  const table = type === '8ES' ? 'AISC 358 Table 6.6' : 'AISC 358 Table 6.5'
  const cFormula = type !== '8ES'
    ? (stiffened
      ? ['b_{cf}/2·(h_{0} + h_{1})(1/s + 1/p_{s}) + 2/g·(h_{0} + h_{1})(s + p_{s})', '[bcf] / 2 · ([h0] + [h1]) · (1 / [s] + 1 / [ps]) + 2 / [g] · ([h0] + [h1]) · ([s] + [ps])']
      : ['b_{cf}/2·(h_{1}/s + h_{0}/s) + 2/g·[h_{1}(s + 3c/4) + h_{0}(s + c/4) + c^{2}/2] + g/2', '[bcf] / 2 · ([h1] / [s] + [h0] / [s]) + 2 / [g] · ([h1] · ([s] + 3 · [c] / 4) + [h0] · ([s] + [c] / 4) + [c]^{2} / 2) + [g] / 2'])
    : (stiffened
      ? ['b_{cf}/2·[h_{1}/s + h_{2}/p_{s} + h_{3}/p_{s} + h_{4}/s] + 2/g·[h_{1}(s + p_{b}/4) + h_{2}(p_{s} + 3p_{b}/4) + h_{3}(p_{s} + p_{b}/4) + h_{4}(s + 3p_{b}/4) + p_{b}^{2}] + g', '[bcf] / 2 · ([h0] / [s] + [h1] / [ps] + [h2] / [ps] + [h3] / [s]) + 2 / [g] · ([h0] · ([s] + [pb] / 4) + [h1] · ([ps] + 3 · [pb] / 4) + [h2] · ([ps] + [pb] / 4) + [h3] · ([s] + 3 · [pb] / 4) + [pb]^{2}) + [g]']
      : ['b_{cf}/2·(h_{1}/s + h_{4}/s) + 2/g·[h_{1}(p_{b} + c/2 + s) + h_{2}(p_{b}/2 + c/4) + h_{3}(p_{b}/2 + c/2) + h_{4}s] + g/2', '[bcf] / 2 · ([h0] / [s] + [h3] / [s]) + 2 / [g] · ([h0] · ([pb] + [c] / 2 + [s]) + [h1] · ([pb] / 2 + [c] / 4) + [h2] · ([pb] / 2 + [c] / 2) + [h3] · [s]) + [g] / 2'])
  // Tables 3.4 and 3.5 assume a column flange that continues at least s beyond the outermost bolts.
  const above = need(column.top) || column.top === 0 ? column.top - (h[0] - (beam.d - beam.tf / 2)) : Infinity
  if (above < cy.s) review('columnFlange', 'column', 'COLUMN_TOP')
  else {
    const cap = available(Mcf, 0.9)
    add('columnFlange', 'column', eq.Meq, cap / 1.11, 'kN·m', eq.id, [step('s', '√(b_{cf}g)/2', '√([bcf] · [g]) / 2', { bcf: column.bf, g: plate.g }, cy.s, 'mm', table),
      stiffened ? step('p_{s}', 'min((p_{fo} + t_{f} + p_{fi} − t_{s})/2; s)', 'min(([pfo] + [tf] + [pfi] − [ts]) / 2 ; [s])', { pfo: plate.pfo, tf: beam.tf, pfi: plate.pfi, ts: column.ts, s: cy.s }, cy.ps, 'mm', table) : step('c', 'p_{fo} + t_{f} + p_{fi}', '[pfo] + [tf] + [pfi]', { pfo: plate.pfo, tf: beam.tf, pfi: plate.pfi }, c, 'mm', table),
      step('Y_{c}', cFormula[0], cFormula[1], cVars, cy.Y, 'mm', table), step('M_{cf}', 'F_{yc}t_{cf}^{2}Y_{c}', '[Fy] · [tcf]^{2} · [Y]', { Fy: column.Fy, tcf: column.tf, Y: cy.Y }, Mcf, 'kN·m', 'AISC 358 Eq. 6.8-13'), design('M_{cf}', Mcf, 0.9, 'kN·m', 'AISC 358 Eq. 6.8-13'),
      step(lrfd ? 'φM_{cf}/1.11' : 'M_{cf}/(1.11Ω)', '', '[M] / 1.11', { M: cap }, cap / 1.11, 'kN·m', 'DG16 §2.5.1'), required(column.Fy, cy.Y, eq.Meq, 't_{cf,req}', 'AISC 358 Eq. 6.8-13')], 'AISC 358 Eq. 6.8-13')
  }

  // Web under the flange forces. column.top is the distance from the column end to the outer face of the tension flange.
  const ff = fc.Ffc >= ft.Fft ? fc : ft
  const axial = fc.Ffc >= ft.Fft ? 'C' : 'T'
  const F = Math.max(fc.Ffc, ft.Fft)
  const end = need(column.top) || column.top === 0 ? column.top + beam.tf / 2 : Infinity
  const N = beam.tf + (weld.flange === 'FILLET' ? 2 * weld.flangeLeg : 0)
  const hc = column.d - 2 * column.k
  const Ct = end < column.d ? 0.5 : 1
  const wly = Ct * (6 * column.k + N + 2 * plate.tp) * column.Fy * column.tw
  const ratioN = N / column.d
  const tt = (column.tw / column.tf) ** 1.5
  const root = Math.sqrt(E * column.Fy * column.tf / column.tw)
  const atEnd = end < column.d / 2
  const wlc = atEnd ? (ratioN <= 0.2 ? 0.4 * column.tw ** 2 * (1 + 3 * ratioN * tt) * root : 0.4 * column.tw ** 2 * (1 + (4 * ratioN - 0.2) * tt) * root) : 0.8 * column.tw ** 2 * (1 + 3 * ratioN * tt) * root
  const webVars = { tw: column.tw, N, d: column.d, tf: column.tf, E, Fy: column.Fy }
  const wlcFormula = atEnd
    ? (ratioN <= 0.2 ? ['0.40t_{cw}^{2}[1 + 3(N/d_{c})(t_{cw}/t_{cf})^{1.5}]√(EF_{yc}t_{cf}/t_{cw})', '0.4 · [tw]^{2} · (1 + 3 · [N] / [d] · ([tw] / [tf])^{1.5}) · √([E] · [Fy] · [tf] / [tw])', 'Eq. J10-5a'] : ['0.40t_{cw}^{2}[1 + (4N/d_{c} − 0.2)(t_{cw}/t_{cf})^{1.5}]√(EF_{yc}t_{cf}/t_{cw})', '0.4 · [tw]^{2} · (1 + (4 · [N] / [d] − 0.2) · ([tw] / [tf])^{1.5}) · √([E] · [Fy] · [tf] / [tw])', 'Eq. J10-5b'])
    : ['0.80t_{cw}^{2}[1 + 3(N/d_{c})(t_{cw}/t_{cf})^{1.5}]√(EF_{yc}t_{cf}/t_{cw})', '0.8 · [tw]^{2} · (1 + 3 · [N] / [d] · ([tw] / [tf])^{1.5}) · √([E] · [Fy] · [tf] / [tw])', 'Eq. J10-4']
  const fStep = flangeForce(ff, axial, 'F_{f}')
  const nStep = weld.flange === 'FILLET' ? step('N', 't_{f} + 2w', '[tf] + 2 · [w]', { tf: beam.tf, w: weld.flangeLeg }, N, 'mm', 'DG4') : step('N', 't_{f}', '[tf]', { tf: beam.tf }, N, 'mm', 'DG4')
  const web = [
    ['webYielding', F, ff.id, wly, 1, [fStep, nStep, step('R_{n}', 'C_{t}(6k_{c} + N + 2t_{p})F_{yc}t_{cw}', '[Ct] · (6 · [k] + [N] + 2 · [tp]) · [Fy] · [tw]', { Ct, k: column.k, N, tp: plate.tp, Fy: column.Fy, tw: column.tw }, wly, 'kN', 'AISC 358 Eq. 6.8-16'), design('R_{n}', wly, 1, 'kN', 'J10.2')], 'AISC 358 Eq. 6.8-16, J10.2'],
    ['webCrippling', fc.Ffc, fc.id, wlc, 0.75, [flangeForce(fc, 'C', 'F_{fc}'), step('R_{n}', wlcFormula[0], wlcFormula[1], webVars, wlc, 'kN', wlcFormula[2]), design('R_{n}', wlc, 0.75, 'kN', 'J10.3')], 'J10.3'],
  ]
  if (column.bothSides) {
    const f = atEnd ? 12 : 24
    const wcb = f * column.tw ** 3 * Math.sqrt(E * column.Fy) / hc
    web.push(['webBuckling', fc.Ffc, fc.id, wcb, 0.9, [step('R_{n}', `${f}t_{cw}^{3}√(EF_{yc})/h`, '[f] · [tw]^{3} · √([E] · [Fy]) / [h]', { f, tw: column.tw, E, Fy: column.Fy, h: hc }, wcb, 'kN', 'Eq. J10-8'), design('R_{n}', wcb, 0.9, 'kN', 'J10.5')], 'J10.5'])
  }
  if (!stiffened) for (const [id, demand, k, Rn, phi, steps, clause] of web) add(id, 'column', demand, available(Rn, phi), 'kN', k, steps, clause)
  else {
    const { bs, ts, Fys } = column
    const weakest = web.reduce((a, b) => (available(b[3], b[4]) < available(a[3], a[4]) ? b : a))
    const Rmin = available(weakest[3], weakest[4])
    const clip = column.k - column.tf
    const Ast = 2 * (bs - clip) * ts
    const Pst = available(Fys * Ast, 0.9)
    add('continuityPlate', 'column', Math.max(0, F - Rmin), Pst, 'kN', ff.id, [fStep, ...weakest[5].slice(1), step('F_{cu}', 'max(F_{f} − R_{min}; 0)', 'max([F] − [R] ; 0)', { F, R: Rmin }, Math.max(0, F - Rmin), 'kN', 'DG4'),
      step('A_{st}', '2[b_{s} − (k_{c} − t_{cf})]t_{s}', '2 · ([bs] − ([k] − [tcf])) · [ts]', { bs, k: column.k, tcf: column.tf, ts }, Ast, 'mm²', 'J10.8'), step('P_{n}', 'F_{ys}A_{st}', '[Fy] · [A]', { Fy: Fys, A: Ast }, Fys * Ast, 'kN', 'J4.1'), design('P_{n}', Fys * Ast, 0.9, 'kN', 'J4.1')], 'DG4, J10.8')
    // J10.8: compression stiffeners act as a column with a strip of the web; KL/r ≤ 25 allows Fcr = Fy (J4.4).
    const strip = 25 * column.tw
    const I = ts * (2 * bs + column.tw) ** 3 / 12
    const r = Math.sqrt(I / (2 * bs * ts + strip * column.tw))
    rule('stiffenerColumn', 0.75 * hc / r, 25, 'max', 'J10.8, J4.4')
    rule('continuityWidth', bs + column.tw / 2, beam.bf / 3, 'min', 'J10.8(1)')
    rule('continuityFit', 2 * bs + column.tw, column.bf, 'max', 'geometry')
    rule('continuityThickness', ts, Math.max(beam.tf / 2, bs / 16), 'min', 'J10.8(2)')
    rule('continuitySlenderness', bs / ts, 0.56 * Math.sqrt(E / Fys), 'max', 'Table B4.1a')
  }

  // Panel zone: J10.6 without second-order panel deformation, not above the shear buckling strength of G2.1.
  const pz = rows.map(r => ({ ...r, Vp: Math.max(0, r.M / arm + (column.bothSides ? Math.abs(column.Mother || 0) / arm : 0) + Math.abs(r.N) / 2 - r.Vc) })).reduce((a, b) => (b.Vp > a.Vp ? b : a))
  const Pc = (lrfd ? 1 : 0.6) * column.Fy * (2 * column.bf * column.tf + (column.d - 2 * column.tf) * column.tw)
  const pr = Math.abs(column.P || 0) / Pc
  const reduction = pr <= 0.4 ? 1 : Math.max(0, 1.4 - pr)
  const slender = hc / column.tw
  const kvLimit = arm / hc > Math.min(3, (260 / slender) ** 2)
  const kv = kvLimit ? 5 : 5 + 5 / (arm / hc) ** 2
  const l1 = 1.1 * Math.sqrt(kv * E / column.Fy); const l2 = 1.37 * Math.sqrt(kv * E / column.Fy)
  const Cv = slender <= l1 ? 1 : slender <= l2 ? l1 / slender : 1.51 * E * kv / (slender ** 2 * column.Fy)
  const Rpz = 0.6 * column.Fy * column.d * column.tw * Math.min(reduction, Cv)
  add('panelZone', 'column', pz.Vp, available(Rpz, 0.9), 'kN', pz.id, [
    step('V_{pz}', `${column.bothSides ? '(M + M_{2})' : 'M'}/(d − t_{f}) + |N|/2 − V_{c}`, 'max(([M] + [M2]) / ([d] − [tf]) + [N] / 2 − [Vc] ; 0)', { M: pz.M, M2: column.bothSides ? Math.abs(column.Mother || 0) : 0, d: beam.d, tf: beam.tf, N: Math.abs(pz.N), Vc: pz.Vc }, pz.Vp, 'kN', 'J10.6'),
    step('P_{r}/P_{c}', '', '[P] / [Pc]', { P: Math.abs(column.P || 0), Pc }, pr, '', 'J10.6'),
    kvLimit ? step('k_{v}', '(d − t_{f})/h > min(3; [260/(h/t_{w})]^{2})', '[k]', { k: 5 }, 5, '', 'G2.1') : step('k_{v}', '5 + 5/((d − t_{f})/h)^{2}', '5 + 5 / (([d] − [tf]) / [h])^{2}', { d: beam.d, tf: beam.tf, h: hc }, kv, '', 'Eq. G2-6'),
    Cv === 1 ? step('C_{v}', 'h/t_{cw} ≤ 1.10√(k_{v}E/F_{yc})', '[C]', { C: 1 }, 1, '', 'Eq. G2-3') : slender <= l2 ? step('C_{v}', '1.10√(k_{v}E/F_{yc})/(h/t_{cw})', '1.1 · √([kv] · [E] / [Fy]) / ([h] / [tw])', { kv, E, Fy: column.Fy, h: hc, tw: column.tw }, Cv, '', 'Eq. G2-4') : step('C_{v}', '1.51Ek_{v}/((h/t_{cw})^{2}F_{yc})', '1.51 · [E] · [kv] / (([h] / [tw])^{2} · [Fy])', { kv, E, Fy: column.Fy, h: hc, tw: column.tw }, Cv, '', 'Eq. G2-5'),
    step('R_{n}', '0.60F_{yc}d_{c}t_{cw}·min(1.4 − P_{r}/P_{c}; 1; C_{v})', '0.6 · [Fy] · [d] · [tw] · min(1.4 − [pr] ; 1 ; [Cv])', { Fy: column.Fy, d: column.d, tw: column.tw, pr, Cv }, Rpz, 'kN', pr <= 0.4 ? 'Eq. J10-9, G2-1' : 'Eq. J10-10, G2-1'),
    design('R_{n}', Rpz, 0.9, 'kN', 'J10.6')], 'J10.6, G2.1')

  if (plate.bp > bpe) notes.push('EFFECTIVE_WIDTH')
  if (plate.pfi > yl.s) notes.push('PFI_LIMITED')
  if (input.plateModel === 'PRYING' && type === '8ES') notes.push('NO_PRYING_8ES')
  if (['8.8', '10.9'].includes(bolt.grade)) notes.push('ISO_BOLTS')
  const failed = checks.some(k => k.status === 'FAIL') || detail.some(k => k.status === 'FAIL')
  const open = checks.some(k => k.status === 'REVIEW')
  const governing = checks.filter(k => k.ratio !== null).reduce((a, b) => (b.ratio > a.ratio ? b : a))
  return { status: 'COMPUTED', verdict: failed ? 'FAIL' : open ? 'REVIEW' : 'PASS', method, type, checks, detail, demands: rows, governing, notes, geometry: { h, s: yl.s, c, dh, bpe, outerExtension, Y: yl.Y, Yc: cy.Y, plateLength: beam.d + 2 * outerExtension }, thick, prying }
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
