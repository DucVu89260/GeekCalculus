/** Shared values an item takes from its project, with the item's own values in front, and the report of its gravity loads. */
import seismicData from '../../../../standards/qcvn02-2022-locations.json' with { type: 'json' }
import { slopeOf } from '../../../../standards/project/fields.mjs'
import { loadCases, patternCode } from '../../../../standards/project/loads.mjs'
import { EXPOSURE_OF, vietnamBasis, vietnamDefaults } from '../../../../standards/wind/vietnam-basis.mjs'
import { placeOf } from '../wind/vietnam-places.js'

const WIND = ['place', 'life', 'edition', 'risk', 'method', 'factor', 'terrain']
/** The wind form of WindVietnamBasis.vue from the project's wind_* values, and back. Switched off, it leaves no value behind. */
export const windForm = data => ({ ...vietnamDefaults(), ...Object.fromEntries(WIND.filter(k => data[`wind_${k}`] !== undefined).map(k => [k, data[`wind_${k}`]])), on: WIND.some(k => data[`wind_${k}`] !== undefined) })
export const windValues = form => Object.fromEntries(WIND.map(k => [`wind_${k}`, form.on && form[k] !== '' && form[k] !== null ? form[k] : undefined]))

const seismicRows = new Map(seismicData.seismic.map(r => [r.id, { ...r, province: seismicData.provinces.find(p => p.id === r.province_id)?.name }]))
export const seismicOf = id => seismicRows.get(id) ?? null
export const seismicIn = provinceId => [...seismicRows.values()].filter(r => r.province_id === provinceId)

/** V, exposure and design method of an item. `own` lists the ones that differ from the project. */
export function shared(project, item = {}) {
  const form = windForm(project); const risk = item.risk ?? project.wind_risk ?? null
  const wind = form.on ? vietnamBasis({ ...form, risk: risk ?? form.risk }, placeOf(form.place)) : null
  const projectExposure = form.on ? EXPOSURE_OF[form.terrain] : null
  const exposure = item.exposure ?? projectExposure; const method = item.method ?? project.method ?? null
  const own = [...(item.risk && item.risk !== project.wind_risk ? ['risk'] : []), ...(item.exposure && item.exposure !== projectExposure ? ['exposure'] : []), ...(item.method && item.method !== project.method ? ['method'] : [])]
  return { V: wind?.status === 'COMPUTED' ? wind.V : null, years: wind?.years ?? null, label: wind?.label ?? '', risk, exposure, method, seismic: seismicOf(project.seismic_place), own }
}

export const CASE_NAMES = { D: ['Trọng lượng bản thân', 'Self-weight'], RDL: ['Tĩnh tải cấu tạo mái', 'Roof dead load'], MEDL: ['Tĩnh tải sàn deck', 'Deck floor dead load'], COL: ['Tải treo cơ điện, trần', 'Collateral load (services, ceiling)'], 'COL-S': ['Tải treo pin mặt trời', 'Solar panel load'], MELL: ['Hoạt tải sàn', 'Floor live load'], LR: ['Hoạt tải sửa chữa mái', 'Roof live load'] }
const REASONS = { lines: ['một thành phần chưa có giá trị', 'a component has no value'], LR_q: ['chưa nhập hoạt tải mái', 'the roof live load is missing'], LR_At: ['chưa nhập diện tích chịu tải', 'the tributary area is missing'], slope: ['chưa có độ dốc mái ở phần Kích thước và mái', 'the roof slope is missing under Size and roof'], roof: ['mái vòm chưa áp dụng được cách này, hãy nhập giá trị', 'curved roofs are not covered, enter the value'] }
export const reasonsOf = (result, locale) => (result.missing ?? []).map(k => REASONS[k][locale === 'vi' ? 0 : 1]).join('; ')

export const numbers = locale => { const f = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 3 }); return v => (Number.isFinite(v) ? f.format(v) : '—') }

/** Lines of the worked calculation of one case, for the page and the report. */
export function caseLines(result, locale) {
  const m = (a, b) => (locale === 'vi' ? a : b); const n = numbers(locale); const lines = []
  const calc = (label, formula, values, value, clause = '') => lines.push({ kind: 'calc', label, formula, numbers: values, value, clause })
  if (result.selfWeight) lines.push({ kind: 'text', value: m('Trọng lượng bản thân kết cấu do SAP2000 tự tính (Self Weight Multiplier = 1 cho D, 0 cho các trường hợp khác), không cộng vào bảng này.', 'SAP2000 calculates the self-weight of the frame (Self Weight Multiplier = 1 for D, 0 for the other cases). It is not in this table.') })
  if (result.lines.length) lines.push({ kind: 'table', head: [m('Khu vực', 'Zone'), m('Thành phần', 'Component'), m('Cách tính', 'Calculation'), m('q (kN/m²)', 'q (kN/m²)'), m('Căn cứ', 'Source')], rows: result.lines.map(l => [l.zone || '—', l.name || '—', l.by === 't' ? `${n(l.t)} mm × ${n(l.gamma)} kN/m³` : m('Nhập trực tiếp', 'Entered'), n(l.value), l.source || '—']) })
  if (result.status !== 'COMPUTED') return lines
  if (result.asce) {
    const a = result.asce; const clause = 'ASCE 7-10, 4.8.2'
    calc('R_{1}', a.R1 === 1 ? m('A_{t} ≤ 18.58 m²', 'A_{t} ≤ 18.58 m²') : a.R1 === 0.6 ? 'A_{t} ≥ 55.74 m²' : '1.2 − 0.011A_{t}', `A_{t} = ${n(a.At)} m²`, n(a.R1), clause)
    calc('F', m('0.12 × độ dốc (%)', '0.12 × slope (%)'), `0.12 × ${n(a.percent)}`, n(a.F), clause)
    calc('R_{2}', a.R2 === 1 ? 'F ≤ 4' : a.R2 === 0.6 ? 'F ≥ 12' : '1.2 − 0.05F', `F = ${n(a.F)}`, n(a.R2), clause)
    calc('L_{r}', m('L_{o}R_{1}R_{2}, không nhỏ hơn 0.58 và không lớn hơn 0.96', 'L_{o}R_{1}R_{2}, not less than 0.58 nor more than 0.96'), `${n(a.Lo)} × ${n(a.R1)} × ${n(a.R2)} = ${n(a.raw)}`, `${n(a.q)} kN/m²`, 'ASCE 7-10, (4.8-1)')
  }
  for (const z of result.zones) {
    const at = z.name ? ` (${z.name})` : ''
    if (!result.asce) calc('q', result.lines.length ? `Σq${at}` : m('Giá trị nhập', 'Entered value'), '', `${n(z.q)} kN/m²`)
    if (z.w !== null) calc('w', `q × b${at}`, `${n(z.q)} × ${n(result.width)}`, `${n(z.w)} kN/m`)
  }
  return lines
}

export const loadNotes = locale => [
  ['D, RDL và tải theo mái tác dụng theo diện tích mái dốc; LR tác dụng trên hình chiếu bằng.', 'D, RDL and the roof layers act on the sloped roof area; LR acts on the horizontal projection.'],
  ['RDL, COL và COL-S xếp vào tĩnh tải. Trong tổ hợp gió bốc (0.9D hoặc 0.6D), phần có thể chưa lắp hoặc bị tháo không được tính là có lợi.', 'RDL, COL and COL-S count as dead load. In uplift combinations (0.9D or 0.6D), a part that may be absent must not be counted as favourable.'],
  ['Hoạt tải sàn MELL chưa giảm theo diện tích chịu tải.', 'The floor live load MELL is not reduced for the tributary area.'],
].map(k => k[locale === 'vi' ? 0 : 1])

/** Report of the gravity loads for CfsBeamReport.vue. */
export function buildLoadReport({ project, item, locale = 'vi', title = '', author = '', date = '' }) {
  const vi = locale === 'vi'; const m = (a, b) => (vi ? a : b); const n = numbers(locale)
  const results = loadCases(item.data); const text = value => ({ kind: 'text', value }); const slope = slopeOf(item.data)
  const place = [project.data.old_commune, project.data.old_district, project.data.old_province].filter(Boolean).join(', '); const now = [project.data.new_commune, project.data.new_province].filter(Boolean).join(', ')
  const facts = [[m('Dự án', 'Project'), vi ? project.name : project.data.name_en || project.name], [m('Hạng mục', 'Item'), vi ? item.name : item.data.name_en || item.name], [m('Địa danh cũ', 'Old place name'), place], [m('Địa danh mới', 'New place name'), now], [m('Kích thước nhà', 'Building size'), item.data.D && item.data.W ? `${n(item.data.D)} × ${n(item.data.W)} m` : ''], [m('Độ dốc mái', 'Roof slope'), slope ? `${n(slope.percent)} % (${n(slope.theta)}°)` : '']].filter(r => r[1])
  const blocks = [
    { heading: m('Hạng mục', 'Item'), lines: [{ kind: 'table', head: [m('Thông tin', 'Information'), m('Giá trị', 'Value')], rows: facts }] },
    { heading: m('Tổng hợp tải trọng', 'Summary of loads'), lines: [{ kind: 'table', head: [m('Ký hiệu', 'Case'), m('Nội dung', 'Description'), m('Khu vực', 'Zone'), 'q (kN/m²)', 'w (kN/m)', 'ASCE 7', 'SAP2000'], rows: results.flatMap(r => { const name = CASE_NAMES[r.code][vi ? 0 : 1]; const none = r.status === 'EMPTY' ? m('không có', 'none') : r.status === 'INPUT_REQUIRED' ? m('chưa đủ số liệu', 'incomplete') : m('SAP2000 tự tính', 'by SAP2000'); return r.zones.length ? r.zones.map((z, i) => [patternCode(r, i), name, z.name || '—', n(z.q), n(z.w), r.type, r.sap]) : [[r.code, name, '—', none, '—', r.type, r.sap]] }) }, ...loadNotes(locale).map(text)] },
    ...results.filter(r => r.status !== 'EMPTY').map(r => ({ heading: `${r.code}: ${CASE_NAMES[r.code][vi ? 0 : 1]}`, lines: [...caseLines(r, locale), ...(r.code === 'LR' && item.data.LR_by === 'value' && item.data.LR_source ? [text(`${m('Căn cứ', 'Source')}: ${item.data.LR_source}`)] : []), ...(r.status === 'INPUT_REQUIRED' ? [text(`${m('Chưa đủ số liệu', 'Incomplete')}: ${reasonsOf(r, locale)}.`)] : [])] })),
  ]
  return { title: title || m('Thuyết minh tải trọng đứng', 'Gravity load calculation'), author, date, method: 'ASCE/SEI 7-10', blocks }
}
