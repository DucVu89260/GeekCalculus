/** A calculation of any module kept with an item: where it goes, what the lists show, and how its report is stored. */
import { documentsOf } from './documents.js'

export const VERDICTS = { PASS: ['Đạt', 'OK'], FAIL: ['Không đạt', 'Not OK'], REVIEW: ['Có mục cần kiểm tra thêm', 'Some items need a further check'] }
export const verdictOf = v => (v in VERDICTS ? v : 'REVIEW')
const hash = text => { let h = 5381; for (const c of text) h = (h * 33 + c.codePointAt(0)) % 4294967296; return h.toString(36) }
/** Place of a calculation: its module and its name. The same name stores a new revision. */
export function slotOf(module, name) {
  const key = name.trim().normalize('NFC').toLowerCase(); const words = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${`${module.split('/').pop()}-${words}`.slice(0, 64).replace(/-+$/, '')}-${hash(`${module} ${key}`)}`
}
/** `titles` names the module; `build` and `source` are those of its report; `basis` says what it was calculated from ({ sap: revision }). */
export function calcRecord({ name, titles, ratio, verdict, basis = {}, project, build, source }) {
  const state = verdictOf(verdict); const value = (locale, v) => v.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  const summary = locale => { const i = locale === 'vi' ? 0 : 1; return [[['Kết quả', 'Result'][i], VERDICTS[state][i]], ...(Number.isFinite(ratio) ? [[['Tỉ số lớn nhất', 'Largest ratio'][i], value(locale, ratio)]] : [])] }
  return { title: name.trim().slice(0, 200), meta: { titles: titles.map(t => `${name.trim()} · ${t}`), basis, verdict: state, ...(Number.isFinite(ratio) ? { ratio } : {}), summary: { vi: summary('vi'), en: summary('en') } }, payload: { project, report: documentsOf(build, source) } }
}
