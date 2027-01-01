/** Report of the SAP2000 read kept with a project item: model, combinations, members and end connections, and the worked check of the governing member of each section. */
import { buildAiscReport, num } from '../../public/hi-aisc-report.mjs'
import { CALCULATORS } from '../../../../steel-connections/modules/index.mjs'
import { nameOf } from '../connections/catalog.js'
import { buildReport as endPlateReport } from '../connections/end-plate-report.js'
import { buildModuleReport } from '../connections/module-report.js'
import { factorText } from './combos.js'
import { linear } from './linear-math.js'
import { ROLES, roleText } from './roles.js'
import { CHECKS, STATUS, reasonText } from './words.js'

const MOST = 12 // worked checks in one report
/** Notes of the page end with what to press next; the report keeps the fact. */
const withoutAdvice = t => t.replace(/\. (Hãy điền|Enter it) .*$/s, '')
const ratioOf = r => r.governing?.ratio ?? -1
/** Governing I/H member of every type and section, the largest ratio first. */
export const workedMembers = members => [...Map.groupBy(members.filter(k => k.result.detail?.kind === 'i'), k => `${k.role}|${k.section}`).values()].map(list => list.reduce((a, b) => (ratioOf(b.result) > ratioOf(a.result) ? b : a))).sort((a, b) => ratioOf(b.result) - ratioOf(a.result))

/** The connection with the largest ratio for every calculator, member type and section. */
export const workedLinks = (links, members) => { const at = new Map(members.map(k => [k.frame, k])); return [...Map.groupBy(links.filter(k => k.result.status === 'COMPUTED'), k => `${k.id}|${at.get(k.frame)?.role}|${at.get(k.frame)?.section}`).values()].map(list => list.reduce((a, b) => ((b.result.ratio ?? 0) > (a.result.ratio ?? 0) ? b : a))) }

/** Rows of the I/H report as lines of the shared report. `input` needs { method }, `geometry` is the canonical section. */
export function workedLines({ input, result, geometry, lang }) {
  const r = buildAiscReport({ input, result, section: geometry, lang }); const lines = []
  for (const k of r.inputs) lines.push({ kind: 'table', head: k.cells.map(c => c[0]), rows: [k.cells.map(c => String(c[1]))] })
  for (const s of r.sections) {
    lines.push({ kind: 'heading', value: s.title })
    for (const row of s.rows ?? []) {
      if (row.kind === 'text') lines.push({ kind: 'text', value: row.text })
      else if (row.kind === 'check') lines.push({ kind: 'text', value: `${linear(row.tex)}: ${row.text}${row.clause && row.clause !== '—' ? ` (${row.clause})` : ''}` })
      else { lines.push({ kind: 'calc', label: row.name, formula: linear(row.tex), numbers: row.sub ? `= ${linear(row.sub)}` : '', value: row.kind === 'dc' ? row.value.toFixed(3) : `${linear(num(row.value))}${row.unit ? ` ${row.unit}` : ''}`, clause: row.clause === '—' ? '' : row.clause ?? '', ...(row.kind === 'dc' ? { ratio: row.value } : {}) }); if (row.note) lines.push({ kind: 'text', value: row.note }) }
    }
  }
  return lines
}

/**
 * source: { model, readAt, method, code, wind, combos: [combination], members: [{ frame, role, section, length_m, result }], links: [link], geometry: Map frame -> section properties }.
 */
export function buildSapReport({ model, readAt, method, code, wind, combos, members, links, geometry, locale = 'vi', title = '', author = '', date = '' }) {
  const vi = locale === 'vi'; const m = (a, b) => (vi ? a : b); const say = v => (Array.isArray(v) ? v[vi ? 0 : 1] : v ?? ''); const blocks = []
  const n = (v, k = 2) => (Number.isFinite(v) ? v.toLocaleString(vi ? 'vi-VN' : 'en-US', { maximumFractionDigits: k, minimumFractionDigits: k }) : '—')
  const text = value => ({ kind: 'text', value }); const table = (head, rows) => ({ kind: 'table', head, rows }); const add = (heading, ...lines) => blocks.push({ heading, lines: lines.flat().filter(Boolean) })
  const cell = r => (Number.isFinite(r) && r >= 0 ? { ratio: r, value: n(r, 3) } : '—'); const check = g => `${say(CHECKS[g.check]) || g.check}${g.clause ? `, ${g.clause}` : ''}`
  add(m('Mô hình SAP2000', 'SAP2000 model'),
    table([m('Model', 'Model'), m('Thời điểm đọc', 'Read at'), m('Cấu kiện', 'Members'), m('Phương pháp', 'Method'), m('Hệ số tổ hợp', 'Combination factors')], [[model, readAt ? new Date(readAt).toLocaleString(vi ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }) : '—', String(members.length), method, `ASCE ${code}`]]),
    text(m('Nội lực do SAP2000 phân tích, đọc qua API. Kiểm tra bền theo ANSI/AISC 360-10, K = 1 theo phương pháp phân tích trực tiếp (C3). Thuyết minh này không kiểm tra mô hình.', 'The forces come from the SAP2000 analysis and were read through its API. Strength checks follow ANSI/AISC 360-10 with K = 1 by the Direct Analysis Method (C3). This report does not verify the model.')),
    wind && text(m(`Tải gió trong model ứng với chu kỳ lặp ${wind} năm.`, `The wind loads of the model have a return period of ${wind} years.`)))
  add(m('Tổ hợp tải trọng', 'Load combinations'), table([m('Tổ hợp', 'Combination'), m('Hệ số', 'Factors')], combos.map(c => [c.name, factorText(c) || '—'])))
  const done = [...members].sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || ratioOf(b.result) - ratioOf(a.result))
  add(m('Kết quả kiểm tra cấu kiện', 'Member checks'),
    table([m('Thanh', 'Frame'), m('Loại', 'Type'), m('Tiết diện', 'Section'), 'L (m)', m('Kiểm tra chi phối', 'Governing check'), 'D/C', m('Kết quả', 'Result')],
      done.map(({ frame, role, section, length_m, result: r }) => [frame, say(roleText[role]), section, n(length_m), r.governing ? check(r.governing) : '—', cell(r.governing?.ratio), say(STATUS[r.status])])),
    table([m('Thanh', 'Frame'), m('Tổ hợp nguy hiểm', 'Governing combination'), 'x (m)', 'P (kN)', 'V2 (kN)', 'V3 (kN)', 'M2 (kN·m)', 'M3 (kN·m)'],
      done.filter(k => k.result.governing).map(({ frame, result: { governing: g } }) => [frame, g.row.output_case, n(g.row.station_m), ...['P', 'V2', 'V3', 'M2', 'M3'].map(k => n(g.row.forces[k], 1))])),
    text(m('P dương là kéo. Trục và dấu theo SAP2000.', 'Positive P is tension. Axes and signs are those of SAP2000.')),
    [...Map.groupBy(done.flatMap(({ frame, result: r }) => [r.reason, ...r.notes, ...r.blockedReasons.map(k => reasonText(k.text, vi))].filter(Boolean).map(t => [frame, withoutAdvice(say(t))])), k => k[1])].map(([note, list]) => text(`${m('Thanh', 'Frame')} ${[...new Set(list.map(k => k[0]))].join(', ')}: ${note}.`)))
  if (links.length) add(m('Liên kết hai đầu', 'End connections'), table([m('Vị trí', 'Position'), m('Liên kết', 'Connection'), 'D/C', m('Kiểm tra chi phối', 'Governing check'), m('Kết quả', 'Result')], links.map(k => [`${k.frame}-${k.end}`, say(nameOf(k.id)), cell(k.result.ratio), [say(k.result.check), k.result.clause].filter(Boolean).join(', ') || '—', k.result.status === 'COMPUTED' ? say(STATUS[k.result.verdict] ?? k.result.verdict) : say(STATUS.INPUT)])))
  const worked = workedMembers(members)
  for (const k of worked.slice(0, MOST)) { const { packet: { input }, result } = k.result.detail; const g = k.result.governing
    add(`${m('Thanh', 'Frame')} ${k.frame} · ${say(roleText[k.role])} · ${k.section}`, text(m(`Thanh có tỉ số lớn nhất của tiết diện này, tổ hợp ${g.row.output_case}, x = ${n(g.row.station_m)} m.`, `Largest ratio of this section, combination ${g.row.output_case}, x = ${n(g.row.station_m)} m.`)), workedLines({ input: { ...input, method }, result, geometry: geometry.get(k.frame), lang: locale })) }
  const joints = workedLinks(links, members)
  for (const k of joints.slice(0, MOST)) { const d = CALCULATORS[k.id] ? buildModuleReport({ calculator: CALCULATORS[k.id], form: k.form, locale }) : endPlateReport({ form: k.form, locale }); if (d) add(`${m('Liên kết', 'Connection')} ${k.frame}-${k.end} · ${say(nameOf(k.id))}`, d.blocks.flatMap(b => [{ kind: 'heading', value: b.heading }, ...b.lines])) }
  const other = members.filter(k => k.result.detail && k.result.detail.kind !== 'i')
  if (worked.length > MOST || joints.length > MOST || other.length) add(m('Phạm vi diễn giải', 'Extent of the worked checks'), worked.length > MOST && text(m(`Diễn giải ${MOST} tiết diện có tỉ số lớn nhất; các tiết diện còn lại xem bảng kết quả.`, `The ${MOST} sections with the largest ratios are worked out; see the table for the others.`)), joints.length > MOST && text(m(`Diễn giải ${MOST} loại liên kết đầu tiên; các loại còn lại xem bảng liên kết.`, `The first ${MOST} kinds of connection are worked out; see the table for the others.`)), other.length > 0 && text(m(`Các thanh ${other.map(k => k.frame).join(', ')} không phải I/H: diễn giải xem trong module SAP2000 Design.`, `Frames ${other.map(k => k.frame).join(', ')} are not I/H sections: see the SAP2000 Design page for their worked checks.`)))
  return { title: title || `${m('Cấu kiện thép theo SAP2000', 'Steel members from SAP2000')}: ${model}`, author, date, method, blocks }
}
