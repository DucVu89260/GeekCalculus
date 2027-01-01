/** One report of an item: its data and gravity loads, then the stored documents of its calculations, chapter by chapter. Nothing is calculated again. */
import { itemSections, projectSections, visible } from '../../../../standards/project/fields.mjs'
import { materialsOf } from '../../../../materials/library.mjs'
import { placeOf } from '../wind/vietnam-places.js'
import { VERDICTS } from './calc-record.js'
import { safeDocument } from './documents.js'
import { buildLoadReport, numbers, seismicOf, shared } from './summary.js'

/** Shown value of a field, or '' when it holds none. */
export function fieldText(field, value, locale) {
  const vi = locale === 'vi'; if (value === undefined || value === null || value === '') return ''
  if (field.kind === 'num') return `${numbers(locale)(value)}${field.unit ? ` ${field.unit === 'year' ? (vi ? 'năm' : 'years') : field.unit}` : ''}`
  if (field.kind === 'check') return value ? (vi ? 'Có' : 'Yes') : vi ? 'Không' : 'No'
  if (field.kind === 'select') { const o = field.options.find(k => k[0] === value); return o ? o[vi ? 1 : 2] : String(value) }
  if (field.kind === 'material') { const r = materialsOf(field.category).find(k => k.code === value); return r ? (vi ? r.name_vi : r.name_en) ?? value : value }
  if (field.kind === 'wind_place') { const p = placeOf(value); return p ? [p.location, p.province].filter(Boolean).join(', ') : value }
  if (field.kind === 'seismic_place') { const p = seismicOf(value); return p ? [p.location, p.province].filter(Boolean).join(', ') : value }
  return field.kind === 'lines' ? '' : String(value)
}
const HIDDEN = new Set(['old_code', 'new_code', 'map_url'])
function dataBlocks(project, item, locale) {
  const m = (a, b) => (locale === 'vi' ? a : b); const say = pair => pair[locale === 'vi' ? 0 : 1]; const n = numbers(locale)
  const rows = (sections, data) => sections.filter(s => !s.load).map(s => ({ heading: say(s.title), lines: [{ kind: 'table', head: [m('Thông tin', 'Information'), m('Giá trị', 'Value')], rows: s.fields.filter(f => !HIDDEN.has(f.key) && visible(f, data)).map(f => [say(f.label), fieldText(f, data[f.key], locale)]).filter(r => r[1] !== '') }] })).filter(b => b.lines[0].rows.length)
  const used = shared(project.data, item.data); const g = v => (v ? `${n(v.value_g)} g` : '')
  const common = [[m('Vận tốc gió cơ bản V', 'Basic wind speed V'), used.V === null ? '' : `${n(used.V)} m/s (${used.label}, ${used.years} ${m('năm', 'years')})`], [m('Cấp rủi ro', 'Risk Category'), used.risk], [m('Dạng địa hình', 'Exposure'), used.exposure], [m('Phương pháp thiết kế', 'Design method'), used.method], [m('Gia tốc phổ S_{s}', 'Spectral acceleration S_{s}'), g(used.seismic?.ss)], [m('Gia tốc phổ S_{1}', 'Spectral acceleration S_{1}'), g(used.seismic?.s1)]].filter(r => r[1])
  return [...rows(projectSections, project.data), ...rows(itemSections(item.kind), item.data), ...(common.length ? [{ heading: m('Thông số tính toán của hạng mục', 'Design values of the item'), lines: [{ kind: 'table', head: [m('Thông số', 'Value'), ''], rows: common.map(r => r.map(String)) }] }] : [])]
}

/** Parts that hold the same document (one cladding calculation for roof and wall) become one chapter. */
export function joinParts(parts) {
  const out = []
  for (const p of parts) { const same = out.find(o => o.key === p.key && JSON.stringify(o.document) === JSON.stringify(p.document)); if (same) { same.titles = same.titles.map((t, i) => `${t}; ${p.titles[i]}`); same.revisions.push(p.revision) } else out.push({ ...p, revisions: [p.revision] }) }
  return out
}
/**
 * parts: [{ key, titles: [vi, en], revision, ratio, verdict, changed: [[vi, en]], document: { vi, en } }], in the order of the chapters; `key` is the module.
 */
export function buildItemReport({ project, item, parts, locale = 'vi', title = '', author = '', date = '' }) {
  const vi = locale === 'vi'; const k = vi ? 0 : 1; const m = (a, b) => (vi ? a : b); const n = v => v.toLocaleString(vi ? 'vi-VN' : 'en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  const name = o => (vi ? o.name : o.data.name_en || o.name)
  const chapters = [{ title: m('Số liệu dự án và hạng mục', 'Project and item data'), blocks: dataBlocks(project, item, locale) }]
  if (item.kind === 'steel') { const loads = buildLoadReport({ project, item, locale }); chapters.push({ title: loads.title, blocks: loads.blocks.slice(1) }) }
  for (const p of joinParts(parts)) { const d = safeDocument(p.document[locale] ?? p.document.vi); if (d) chapters.push({ title: p.titles[k], part: p, blocks: d.blocks }) }
  const text = value => ({ kind: 'text', value })
  const state = p => [p.verdict ? VERDICTS[p.verdict]?.[k] : '', p.changed.length ? m('số liệu đã đổi, cần tính lại', 'data changed, calculate again') : ''].filter(Boolean).join('; ') || m('Đã tính', 'Calculated')
  const blocks = [{ heading: m('Nội dung và kết quả', 'Contents and results'), number: '', lines: [
    { kind: 'table', head: [m('Chương', 'Chapter'), m('Nội dung', 'Content'), m('Bản', 'Revision'), m('Tỉ số lớn nhất', 'Largest ratio'), m('Kết quả', 'Result')], rows: chapters.map((c, i) => [String(i + 1), c.title, c.part ? [...new Set(c.part.revisions)].join(', ') : '—', Number.isFinite(c.part?.ratio) ? { ratio: c.part.ratio, value: n(c.part.ratio) } : '—', c.part ? state(c.part) : '—']) },
    ...chapters.filter(c => c.part?.changed.length).map(c => text(m(`${c.title}: khác với số liệu hiện tại của hạng mục ở ${c.part.changed.map(x => x[0]).join('; ')}.`, `${c.title}: differs from the present data of the item in ${c.part.changed.map(x => x[1]).join('; ')}.`))),
    text(m('Các chương lấy nguyên từ bài tính đã lưu của từng module.', 'The chapters are the stored calculations of each module, unchanged.'))] }]
  chapters.forEach((c, i) => { blocks.push({ heading: c.title, number: String(i + 1), chapter: true, lines: [] }, ...c.blocks.map((b, j) => ({ heading: b.heading, number: `${i + 1}.${j + 1}`, lines: b.lines }))) })
  return { title: title || `${m('Thuyết minh tính toán', 'Calculation report')}: ${name(project)} · ${name(item)}`, author, date, method: shared(project.data, item.data).method ?? 'ASCE 7, AISC 360-10', blocks }
}
