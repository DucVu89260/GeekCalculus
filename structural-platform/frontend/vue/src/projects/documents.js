/** Printed documents kept with a result: the report blocks of a calculator in both languages, so that it prints the same later. */
const plain = value => JSON.parse(JSON.stringify(value))

/** { vi, en } from a report builder of CfsBeamReport.vue and its source. */
export const documentsOf = (build, source) => Object.fromEntries(['vi', 'en'].map(locale => { const r = build({ ...source, place: source.place, locale, title: '', author: '', date: '' }); return [locale, r ? plain({ title: r.title, method: r.method, blocks: r.blocks }) : null] }))

const TAGS = new Set(['g', 'path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text', 'tspan'])
const KINDS = new Set(['heading', 'text', 'table', 'figure', 'calc'])
const list = value => (Array.isArray(value) ? value : [])
const text = value => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')
const size = value => (Number.isFinite(value) ? value : 100)
const ratio = value => (Number.isFinite(value) ? { ratio: value } : {})
const cell = value => (value && typeof value === 'object' ? { ...ratio(value.ratio), value: text(value.value), note: text(value.note) } : text(value))
const attributes = value => Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).filter(([k, v]) => /^[a-zA-Z][a-zA-Z0-9-]*$/.test(k) && !/^(on|href|xlink|style$|inner|outer|textContent)/i.test(k) && ['string', 'number'].includes(typeof v) && !/url\(|javascript:/i.test(String(v))))

/** A stored document may come from a file of someone else: only the line kinds and drawing tags of the reports pass. A block may bring its own number, '' for none, and be the title of a chapter. */
export function safeDocument(value) {
  if (!value || typeof value !== 'object') return null
  const line = l => {
    if (l.kind === 'table') return { kind: 'table', head: list(l.head).map(text), rows: list(l.rows).map(r => list(r).map(cell)) }
    if (l.kind === 'figure') return { kind: 'figure', title: text(l.title), width: size(l.width), height: size(l.height), shapes: list(l.shapes).filter(s => Array.isArray(s) && TAGS.has(s[0])).map(([tag, a, content]) => [tag, attributes(a), ...(content === undefined || content === null ? [] : [text(content)])]) }
    if (l.kind === 'calc') return { kind: 'calc', label: text(l.label), formula: text(l.formula), numbers: text(l.numbers), value: text(l.value), clause: text(l.clause), ...ratio(l.ratio) }
    return { kind: l.kind, value: text(l.value), ...ratio(l.ratio) }
  }
  return { title: text(value.title), method: text(value.method), blocks: list(value.blocks).map(b => ({ heading: text(b?.heading), ...(typeof b?.number === 'string' && /^[\d.]{0,12}$/.test(b.number) ? { number: b.number } : {}), ...(b?.chapter === true ? { chapter: true } : {}), lines: list(b?.lines).filter(l => KINDS.has(l?.kind)).map(line) })) }
}
