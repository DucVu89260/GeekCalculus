/**
 * Rules that change between ASCE 7-10, 7-16 and 7-22, and the numbers of their clauses.
 * The calculators are written with the clause numbers of ASCE 7-10. Everything they print for a later edition goes through `translate`, which renumbers
 * clauses, figures, equations, tables and notes, and in 7-22 writes K_{d} beside q, where that edition keeps it. Text that already belongs to the later edition is marked with `own`.
 */
const FT = 0.3048
const TERRAIN_10 = {
  B: { alpha: 7, zg: 1200 * FT, b: 0.45, a: 1 / 4, c: 0.3, l: 97.54, e: 1 / 3, zmin: 9.14 },
  C: { alpha: 9.5, zg: 900 * FT, b: 0.65, a: 1 / 6.5, c: 0.2, l: 152.4, e: 1 / 5, zmin: 4.57 },
  D: { alpha: 11.5, zg: 700 * FT, b: 0.8, a: 1 / 9, c: 0.15, l: 198.12, e: 1 / 8, zmin: 2.13 },
}
/** ASCE 7-22 Table 26.11-1, metric columns. */
const TERRAIN_22 = {
  B: { alpha: 7.5, zg: 1000, b: 0.47, a: 1 / 4.5, c: 0.3, l: 97.54, e: 1 / 3, zmin: 9.14 },
  C: { alpha: 9.8, zg: 750, b: 0.66, a: 1 / 6.4, c: 0.2, l: 152.4, e: 1 / 5, zmin: 4.57 },
  D: { alpha: 11.5, zg: 590, b: 0.78, a: 1 / 8, c: 0.15, l: 198.12, e: 1 / 8, zmin: 2.13 },
}
/**
 * k: factor of K_{z}. ground: K_{e} enters q. apart: K_{d} is outside q. wide: exception for the edge width a of large flat buildings.
 * floor: where Exposure B takes K_{z} at 30 ft at least, in Chapter 28 only or also in Chapter 30.
 */
export const EDITIONS = Object.freeze({
  '7-10': { label: 'ASCE/SEI 7-10', k: 2.01, terrain: TERRAIN_10, ground: false, apart: false, wide: false, floor: [28, 30] },
  '7-16': { label: 'ASCE/SEI 7-16', k: 2.01, terrain: TERRAIN_10, ground: true, apart: false, wide: true, floor: [28] },
  '7-22': { label: 'ASCE/SEI 7-22', k: 2.41, terrain: TERRAIN_22, ground: true, apart: true, wide: true, floor: [28] },
})
export const rulesOf = i => EDITIONS[i?.edition ?? '7-10'] ?? EDITIONS['7-10']
export const isLater = i => (i?.edition ?? '7-10') !== '7-10'

const OWN = '\uE000'; const Q = '\uE001'
const TOKEN = /\uE000?C?(?<![\d.,])\d\d\.\d+(?:\.\d+)*(?:-\d+[A-Za-z]?)?(?!\d)/g
/** Marks the clause numbers of a text as those of the later edition. */
export const own = text => (Array.isArray(text) ? text.map(own) : text.replace(TOKEN, t => (t[0] === OWN ? t : OWN + t)))
/** The letter q of the velocity pressure itself, without K_{d} in ASCE 7-22. */
export const pureQ = Q

// [ASCE 7-10, 7-16, 7-22]. A kind before the number limits a row to figures or equations.
const same = ['26.2', '26.5.1', '26.6-1', '26.7', '26.8.1', '26.8-1', '29.1.2', '29.1.4', '30.2.2', '31.4.3']
const rows = [
  ...same.map(t => [t, t, t]),
  ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15a', '15b', '16'].map(k => [`26.9-${k}`, `26.11-${k}`, `26.11-${k}`]),
  ...['', '.1', '.2', '.2.1', '.4', '.5'].map(k => [`26.9${k}`, `26.11${k}`, `26.11${k}`]),
  ['26.10.4', '26.12.4', '26.12.1'], ['26.11-1', '26.13-1', '26.13-1'],
  ['27.3-1', '26.10-1', '26.10-1'], ['28.3-1', '26.10-1', '26.10-1'], ['29.3-1', '26.10-1', '26.10-1'], ['30.3-1', '26.10-1', '26.10-1'],
  ...['1', '2', '3', '4', '5', '6', '7', '8'].map(k => [`F27.4-${k}`, `27.3-${k}`, `27.3-${k}`]),
  ['E27.4-1', '27.3-1', '27.3-1'], ['E27.4-2', '27.3-1', '27.3-1'], ['E27.4-3', '27.3-2', '27.3-2'], ['E27.4-4', '27.3-3', '27.3-3'], ['E27.4-5', '27.3-4', '27.3-4'],
  ['27.4.1', '27.3.1', '27.3.1'], ['27.4.3', '27.3.2', '27.3.2'], ['27.4.4', '27.3.3', '27.3.3'], ['27.4.5', '27.3.4', '27.3.4'], ['27.4.6', '27.3.5', '27.3.5'], ['27.4.7', '27.1.5', '27.1.5'],
  ...['.1', '.2', '.3'].map(k => [`27.6${k}`, `27.5${k}`, null]), ...['1', '2', '3'].map(k => [`27.6-${k}`, `27.5-${k}`, null]), ['27.5.2', '27.4.2', null], ['27.5.4', '27.4.4', null],
  ['28.4-1', '28.3-1', '28.3-1'], ['28.4-2', '28.3-2', '28.3-2'], ['28.4.2', '28.3.2', '28.3.4'], ['28.4.3', '28.3.3', '28.3.5'], ['28.4.4', '28.3.4', '28.3.6'], ['C28.4-2', 'C28.3-2', 'C28.3-3'],
  ['28.6-1', '28.5-1', null], ['28.6.2', '28.5.2', null], ['28.6.3', '28.5.3', null], ['28.6.4', '28.5.4', null],
  ['29.4-1', '29.3-1', '29.3-1'], ['29.4.1', '29.3.1', '29.3.1'], ['29.4.2', '29.3.2', '29.3.2'], ['29.5', '29.4', '29.4'], ['29.5.1', '29.4.1', '29.4.1'], ...['1', '2', '3'].map(k => [`29.5-${k}`, `29.4-${k}`, `29.4-${k}`]), ['29.8', '29.7', '29.7'],
  ['30.4', '30.3', '30.3'], ...['1', '2', '3', '4', '5A', '5B', '6', '7'].map(k => [`30.4-${k}`, `30.3-${k}`, `30.3-${k}`]), ['30.4-2A', '30.3-2A', '30.3-2A'],
  ['30.6', '30.5', '30.4'], ['30.6.2', '30.5.2', '30.4.2'], ['30.6-1', '30.5-1', '30.4-1'], ...['1', '2', '3'].map(k => [`30.8-${k}`, `30.7-${k}`, `30.5-${k}`]),
  ['30.9-1', '30.8-1', '30.6-1'], ['30.10', '30.9', '30.7'], ['30.10-1', '30.9-1', '30.7-1'], ['30.11', '30.10', '30.8'],
]
const MAP = { '7-16': new Map(rows.map(r => [r[0], r[1]])), '7-22': new Map(rows.map(r => [r[0], r[2]])) }
/** Notes of a figure that moved: '7-10 token note N' to [7-16, 7-22]; a number, or the clause that now holds the rule. */
const NOTES = {
  '27.4-1 8': [6, 5], '27.4-1 9': [7, 6], '28.4-1 5': [5, '28.3-2'], '28.4-1 6': [6, '28.3.3'], '28.4-1 8': [8, '28.3.2.1'],
  '29.4-1 2': [2, 1], '29.4-1 3': [3, 2], '29.4-1 4': [4, 3],
}
const KEEP = new Set(['27.4-2 1', '27.4-3 3', '27.4-3 4', 'C28.4-2 1', '28.6-1 7', '29.5-3 3', '29.5-3 4', '30.4-1 5', '30.4-2A 5', '30.6-1 7'])
/** Clause numbers that `translate` could not place, for the tests. */
export const unplaced = new Set()

const UNIT = /^\s*(?:m\b|m²|°|%|kPa|kN|mph|psf)/
const KIND = /(Figs?\.|Figure|Hình)|(Eqs?\.|Equation|Công thức)|(Table|Bảng)/g
const PARTS = { '7-22': { 3: 2, 5: 3, 6: 4 } }
function clauses(text, edition) {
  const col = edition === '7-16' ? 0 : 1; const map = MAP[edition]
  return text.replace(/(\uE000?C?(?<![\d.,])\d\d\.\d+(?:\.\d+)*(?:-\d+[A-Za-z]?)?)(?!\d)(, (?:chú thích|note) (\d+))?/g, (all, token, tail = '', note, at) => {
    if (token[0] === OWN) return token.slice(1) + tail
    if (!/^C?(?:2[6-9]|3[01])\./.test(token) || (!token.includes('-') && UNIT.test(text.slice(at + token.length)))) return all
    const before = [...text.slice(0, at).matchAll(KIND)].at(-1); const figure = Boolean(before?.[1])
    const to = map.get(token) ?? map.get(`${figure ? 'F' : 'E'}${token}`)
    if (!to) { unplaced.add(`${edition} ${token}`); return all }
    if (!note) return to
    const moved = NOTES[`${token} ${note}`]?.[col]
    if (typeof moved === 'string') return moved.includes('-') ? moved : `\uE002${moved}`
    if (moved === undefined && !KEEP.has(`${token} ${note}`)) unplaced.add(`${edition} ${token} note ${note}`)
    return to + tail.replace(note, String(moved ?? note))
  }).replace(/(?:Hình|Fig\.) \uE002/g, '').replaceAll('\uE002', '')
}
const label = (text, edition) => text.replace(/ASCE(\/SEI)? 7-10/g, (_, sei = '') => `ASCE${sei} ${edition}`)
function parts(text, edition) {
  const to = PARTS[edition]; if (!to) return text
  return text.replace(/(Chương 2[78]) Phần 1/g, '$1').replace(/(Chapter 2[78]) Part 1/g, '$1').replace(/Phần 1 của Chương 27/g, 'Chương 27').replace(/Part 1 of Chapter 27/g, 'Chapter 27').replace(/(Phần|Part) ([1-6])\b/g, (_, w, n) => `${w} ${to[n] ?? n}`).replace(/Parts 1 and 6/g, 'Parts 1 and 4').replace(/Parts 3 and 6/g, 'Parts 2 and 4')
}
/** q, q_{h}, q_{z}, q_{p} … become qK_{d}; words with the letter q stay. */
const directed = text => text.replace(/(?<![A-Za-zÀ-ỹ{_])q(_\{[a-z]+\})?(?![a-zà-ỹ_])/g, '$&K_{d}').replaceAll('(K_{d})', '')
function words(text, edition) {
  let t = parts(label(clauses(text, edition), edition), edition)
  if (EDITIONS[edition].apart) t = directed(t)
  return t.replaceAll(Q, 'q')
}
const SKIP = new Set(['template', 'vars', 'unit', 'kind', 'type', 'key', 'area', 'value', 'on'])
/** Copy of a printed value with the numbers of `edition`. */
export function translate(value, edition) {
  if (edition === '7-10' || !edition) return value
  if (typeof value === 'string') return words(value, edition)
  if (Array.isArray(value)) return value.map(v => translate(v, edition))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SKIP.has(k) ? v : translate(v, edition)]))
  return value
}

/** Defaults and options that differ from ASCE 7-10. Table 26.6-1 gives K_{d} = 1 for circular domes, round and octagonal chimneys. */
const KD = { 'domed-roof': 1 }
const ELEVATION = { key: 'ground', label: ['Cao độ nền so với mực nước biển (m)', 'Ground elevation above sea level (m)'], value: 0, kind: 'num', rule: 'zero', max: 6000 }
function fieldFor(field, id, edition) {
  const f = { ...field, label: translate(field.label, edition) }
  if (f.key === 'Kd' && KD[id]) f.value = KD[id]
  if (f.options) f.options = f.options.map(o => translate(o.slice(1), edition)).map((o, k) => [field.options[k][0], ...o])
  if (f.key === 'enclosure') f.options = [f.options[0], ['partly', 'Hở một phần, GC_{pi} = ±0,18', 'Partially open, GC_{pi} = ±0.18'], ...f.options.slice(1)]
  if (id === 'chimney-tank' && f.key === 'section') f.options = f.options.flatMap(o => (o[0] === 'polygon' ? [['polygon', 'Lục giác', 'Hexagonal'], ['octagon', 'Bát giác', 'Octagonal']] : [o]))
  if (id === 'site-parameters' && f.key === 'floor') f.options = [['main', 'Chung', 'General'], ['low', 'Nhà thấp tầng (Chương 28), K_{h} ≥ 0,70 với Exposure B', 'Low-rise buildings (Chapter 28), K_{h} ≥ 0.70 in Exposure B']]
  return f
}
const made = new Map()
/** The calculator as it reads in an edition: same input and run, renumbered texts, the fields the edition adds. ASCE 7-10 returns the original. */
export function forEdition(calculator, edition) {
  const base = calculator.base ?? calculator
  if (!edition || edition === '7-10' || !base.editions.includes(edition)) return base
  const key = `${base.id} ${edition}`; if (made.has(key)) return made.get(key)
  const t = v => translate(v, edition); const text = base.texts?.[edition] ?? {}
  const out = { ...base, base, edition, ref: t(text.ref ?? base.ref), title: t(text.title ?? base.title), scope: t(text.scope ?? base.scope), basis: t(text.basis ?? base.basis),
    sections: base.sections.map(s => ({ title: t(s.title), fields: s.fields.flatMap(f => (f.key === 'exposure' ? [fieldFor(f, base.id, edition), ELEVATION] : [fieldFor(f, base.id, edition)])) })),
    figure: (...args) => { const f = base.figure(...args); f.title = t(f.title); return f } }
  made.set(key, out); return out
}
