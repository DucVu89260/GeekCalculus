/** Display and VI/EN report of the wind calculators. Report lines have the shape used by CfsBeamReport.vue. */
import { TOTALS_NOTE, hasSapLoads, sapLoads, sapShort, sapTable, sapZones } from '../../../../standards/wind/sap-loads.mjs'
import { vietnamBasis } from '../../../../standards/wind/vietnam-basis.mjs'
import { sapModels, sapTotals } from '../../../../standards/wind/sap-models.mjs'
import { MODELS } from '../../../../standards/wind/models.mjs'
import { VIEW, render } from '../../../../standards/wind/scene.mjs'
import { translate } from '../../../../standards/wind/editions.mjs'
import { EDITIONS, compute, forEdition, toInput, visible } from '../../../../standards/wind/core.mjs'

/** Decimal comma in Vietnamese; clause numbers such as 27.4-1 and 27.4.7 keep their points. */
const commas = text => text.replace(/(?<![\d.])(\d+)\.(\d+)(?![\d.]|-\d)/g, '$1,$2')
export const say = (value, vi) => (Array.isArray(value) ? value[vi ? 0 : 1] : value) ?? ''
const clauseVi = text => text.replaceAll('Table ', 'Bảng ').replaceAll('Fig. ', 'Hình ').replaceAll('Figs. ', 'Hình ').replaceAll('Eq. ', 'Công thức ')

export function formats(locale) {
  const vi = locale === 'vi'
  const local = t => (vi ? t.replace('.', ',') : t).replace('-', '−')
  const n = (v, digits = 2) => { const t = v.toFixed(digits); return local(Number(t) === 0 ? t.replace('-', '') : t) }
  /** Enough digits to repeat the calculation by hand, without trailing zeros. */
  const free = v => local(String(Number(v.toPrecision(Math.abs(v) >= 1000 ? 6 : 4))))
  const value = (v, unit) => `${n(v, unit === '' ? 3 : unit === '°' ? 1 : Math.abs(v) >= 100 ? 1 : ['kPa', 'Hz'].includes(unit) ? 3 : 2)}${unit ? ` ${unit}` : ''}`
  const words = v => { const t = say(v, vi); return vi ? commas(t) : t }
  const clause = v => { const t = say(v, vi); return vi ? clauseVi(t) : t }
  const cell = (v, digits = 3) => (v === null || v === undefined ? '' : typeof v === 'number' ? n(v, digits) : Array.isArray(v) && v.length !== 2 ? v.map(k => (typeof k === 'number' ? n(k, 2) : k)).join('') : words(v))
  const line = s => {
    const text = vi ? commas(s.template) : s.template
    const numbers = s.template === '[v]' ? '' : `= ${text.replace(/\[(\w+)\]/g, (_, k) => (s.vars[k] < 0 ? `(${free(s.vars[k])})` : free(s.vars[k])))}`
    return { kind: 'calc', label: words(s.label), formula: words(s.formula), numbers, value: value(s.value, s.unit), clause: clause(s.clause) }
  }
  const table = t => ({ kind: 'table', title: words(t.title), clause: clause(t.clause), head: t.head.map(words), rows: t.rows.map(row => row.map((v, k) => cell(v, t.digits[k]))) })
  return { n, free, value, words, clause, line, table }
}
export const figureOf = (calculator, form, result, locale) => { const f = calculator.figure(toInput(calculator, form), result, locale === 'vi'); return { kind: 'figure', ...f, title: locale === 'vi' ? clauseVi(f.title) : f.title } }
export const modelsOf = (calculator, form, result, locale) => MODELS[calculator.id](toInput(calculator, form), result.geometry, locale === 'vi')
/** 3D figures of the report, in the view chosen on the page. */
export const modelFigures = (calculator, form, result, locale, view = {}) => modelsOf(calculator, form, result, locale).map(k => ({ kind: 'figure', ...render(k.scene, { ...VIEW, ...k.view, ...view }), title: k.title }))
export function fieldValue(field, form, { free }, vi) {
  const v = form[field.key]
  if (field.kind === 'check') return vi ? (v ? 'có' : 'không') : v ? 'yes' : 'no'
  if (field.kind === 'select') { const o = field.options.find(k => k[0] === v); return o ? o[vi ? 1 : 2] : String(v) }
  return free(Number(v))
}

/** Symbols explained at the end of a report when its lines use them. */
const SYMBOLS = [
  ['A_{f}', 'diện tích cản gió', 'area facing the wind'], ['A_{s}', 'diện tích bao của biển, tường', 'gross area of the sign or wall'], ['A_{r}', 'hình chiếu bằng của thiết bị', 'plan area of the equipment'], ['A_{w}', 'diện tích đón gió của tường', 'wall area facing the wind'], ['B', 'bề ngang vuông góc hướng gió', 'width normal to the wind'], ['C_{f}', 'hệ số lực', 'force coefficient'], ['C_{N}', 'hệ số áp lực thực của mái tự do', 'net pressure coefficient of a free roof'], ['C_{p}', 'hệ số áp lực ngoài', 'external pressure coefficient'],
  ['EAF', 'hệ số điều chỉnh dạng địa hình', 'exposure adjustment factor'], ['G', 'hệ số giật, công trình cứng', 'gust-effect factor, rigid structure'], ['G_{f}', 'hệ số giật, công trình mềm', 'gust-effect factor, flexible structure'], ['GC_{p}', 'hệ số áp lực ngoài đã gồm giật, bao che', 'external pressure coefficient with gust, cladding'], ['GC_{pf}', 'hệ số áp lực ngoài đã gồm giật, phương pháp đường bao', 'external pressure coefficient with gust, envelope procedure'], ['GC_{pi}', 'hệ số áp lực trong', 'internal pressure coefficient'], ['GC_{r}', 'hệ số lực của thiết bị trên mái', 'force coefficient of rooftop equipment'],
  ['K_{d}', 'hệ số hướng gió', 'wind directionality factor'], ['K_{e}', 'hệ số cao độ mặt đất', 'ground elevation factor'], ['K_{h}', 'hệ số áp lực vận tốc tại h', 'velocity pressure exposure coefficient at h'], ['K_{z}', 'hệ số áp lực vận tốc tại z', 'velocity pressure exposure coefficient at z'], ['K_{zt}', 'hệ số địa hình', 'topographic factor'], ['L', 'chiều sâu dọc hướng gió', 'depth along the wind'], ['Q', 'thành phần nền', 'background response'], ['R', 'thành phần cộng hưởng', 'resonant response'], ['RF', 'hệ số giảm theo diện tích gió hữu hiệu', 'reduction factor for the effective wind area'], ['V', 'vận tốc gió cơ bản, gió giật 3 giây', 'basic wind speed, 3-second gust'],
  ['a', 'bề rộng vùng mép', 'width of the edge zone'], ['h', 'chiều cao trung bình của mái hoặc chiều cao kết cấu', 'mean roof height or height of the structure'], ['n_{1}', 'tần số riêng thấp nhất', 'fundamental natural frequency'], ['p', 'áp lực thiết kế', 'design pressure'], ['q_{h}', 'áp lực vận tốc tại h', 'velocity pressure at h'], ['q_{z}', 'áp lực vận tốc tại z', 'velocity pressure at z'], ['q_{p}', 'áp lực vận tốc tại đỉnh parapet', 'velocity pressure at the top of the parapet'],
  ['z_{e}', 'cao độ mặt đất so với mực nước biển', 'ground elevation above sea level'], ['z_{g}, α', 'thông số địa hình, Bảng 26.9-1', 'terrain constants, Table 26.9-1'], ['ε', 'tỉ lệ diện tích đặc', 'solidity ratio'], ['θ', 'góc dốc mái', 'roof angle'], ['λ', 'hệ số chiều cao và dạng địa hình', 'height and exposure adjustment factor'], ['β', 'tỉ số cản', 'damping ratio'],
]
/** K_{d} written after q in ASCE 7-22 does not hide the symbol q. */
const apart = text => text.replace(/(?<![A-Za-zÀ-ỹ{_])(q(?:_\{[a-z]+\})?)K_\{d\}/g, '$1 K_{d}')
const uses = (text, symbol) => { const i = text.split(symbol); return i.slice(1).some((rest, k) => !/^[A-Za-zÀ-ỹ_{']/.test(rest) && !/[A-Za-zÀ-ỹ_{]$/.test(i[k])) }

/** Derived values worth reading before the detailed calculation, in reading order. */
const PARAMETERS = ['θ', 'h', 'a', 'L/B', 'h/L', 'K_{zt}', 'K_{e}', 'K_{h}', 'q_{h}', 'q_{p}', 'G', 'G_{f}', 'GC_{pi}', 'q_{i}GC_{pi}', 'λ', 'EAF']
const MEANING = { 'L/B': ['tỉ số cạnh mặt bằng', 'plan aspect ratio'], 'h/L': ['tỉ số chiều cao trên chiều sâu', 'height to depth ratio'], 'q_{i}GC_{pi}': ['áp lực trong', 'internal pressure'] }
export function parameterTable(result, locale) {
  const vi = locale === 'vi'; const f = formats(locale); const m = (a, b) => (vi ? a : b); const rows = []
  for (const symbol of PARAMETERS) {
    const found = []
    for (const b of result.blocks) for (const k of b.items) if (k.kind === 'calc' && [symbol, translate(symbol, result.edition)].includes(say(k.label, false)) && !found.some(x => x.k.value === k.value)) found.push({ k, title: say(b.title, vi) })
    const meaning = MEANING[symbol] ?? SYMBOLS.find(s => s[0] === symbol)?.slice(1)
    for (const { k, title } of found) rows.push([say(k.label, false), `${say(meaning, vi)}${found.length > 1 ? ` (${title})` : ''}`, `${say(k.formula, false).startsWith('±') ? '±' : ''}${f.value(k.value, k.unit)}`, f.clause(k.clause)])
  }
  return rows.length ? { head: [m('Ký hiệu', 'Symbol'), m('Ý nghĩa', 'Meaning'), m('Giá trị', 'Value'), m('Điều khoản', 'Clause')], rows } : null
}
export function checkTable(result, locale) {
  const vi = locale === 'vi'; const f = formats(locale); const m = (a, b) => (vi ? a : b)
  return result.checks.length ? { head: [m('Điều kiện', 'Condition'), m('Giá trị', 'Value'), m('Giới hạn', 'Limit'), m('Điều khoản', 'Clause'), m('Kết luận', 'Result')], rows: result.checks.map(k => [f.words(k.label), f.value(k.value, k.unit), `${k.op} ${f.value(k.bound, k.unit)}`, f.clause(k.clause), m('Đạt', 'OK')]) } : null
}

/** Lines of the QCVN 02:2022 step, or nothing when it is not used. */
export function vietnamLines(basis, locale) {
  if (basis?.status !== 'COMPUTED') return []
  const vi = locale === 'vi'; const m = (a, b) => (vi ? a : b); const f = formats(locale); const p = basis.place; const text = value => ({ kind: 'text', value })
  return [{ kind: 'table', head: [m('Đại lượng', 'Quantity'), m('Giá trị', 'Value')], rows: [[m('Địa điểm (tên năm 2022)', 'Place (2022 names)'), `${p.location}, ${p.province}`], [m('Vùng gió', 'Wind zone'), p.zone], [m('Nguồn', 'Source'), m(`QCVN 02:2022/BXD, Bảng 5.1, trang ${p.source.printed_page}`, `QCVN 02:2022/BXD, Table 5.1, page ${p.source.printed_page}`)], [m('Chu kỳ lặp, cấp rủi ro', 'Return period, Risk Category'), `${basis.years} ${m('năm', 'years')}, ${basis.risk} (${basis.label})`], [m('Dạng địa hình', 'Terrain'), `${basis.terrain} (TCVN 2737:2023) = Exposure ${basis.exposure} (ASCE 7)`], [m('V dùng để tính', 'V used'), f.value(basis.V, 'm/s')]] }, ...basis.items.map(f.line), ...basis.notes.map(k => text(say(k, vi)))]
}

const totalTable = (totals, f, m) => ({ kind: 'table', head: [m('Tên tải', 'Pattern'), 'ΣF_{X}', 'ΣF_{Y}', 'ΣF_{Z}', ...(totals[0].report === null ? [] : [m('F thuyết minh', 'F of the report')])], rows: totals.map(t => [t.name.replace('-', '−'), ...t.F.map(v => f.n(v, 1)), ...(totals[0].report === null ? [] : [t.report === null ? '' : `${sapShort(t) ? '< ' : ''}${f.n(t.report, 1)}`])]) })
/** Area names, loads and notes of the SAP2000 step, or nothing when it is not used. */
export function sapLines(calculator, form, result, sap, locale) {
  if (!sap?.on || !hasSapLoads(calculator.id)) return []
  const vi = locale === 'vi'; const m = (a, b) => (vi ? a : b); const f = formats(locale); const input = toInput(calculator, form); const loads = sapLoads(calculator.id, input, result.geometry, sap); if (loads.error) return []; const zones = sapZones(loads); const area = r => r.area.replaceAll('-', '\u2011') /* names stay on one line */; const table = sapTable(loads); const per = loads.table ? 4 : 8; const cell = v => (v === null ? '' : Array.isArray(v) ? v.map(t => f.n(t)).join(' / ') : f.n(v))
  return [{ kind: 'text', value: m(`Bảng ${table.name}, ${table.unit}${table.value === 'p' ? '' : `: ${table.value}`}.`, `Table ${table.name}, ${table.unit}${table.value === 'p' ? '' : `: ${table.value}`}.`) }, ...loads.notes.map(k => ({ kind: 'text', value: say(k, vi) })),
    ...sapModels(calculator.id, input, result.geometry, loads, vi).slice(0, 1).map(k => ({ kind: 'figure', ...render(k.scene, { ...VIEW, ...k.view }, k.size), title: k.title })),
    ...(zones.rows.length ? [{ kind: 'text', value: m('Vùng gió của từng tấm theo hướng gió:', 'Wind zone of each area by wind direction:') }, { kind: 'table', head: [m('Tấm', 'Area'), ...zones.heads], rows: zones.rows.map(r => [area(r), ...r.zones.map(z => say(z, vi))]) }] : []),
    ...Array.from({ length: Math.ceil(loads.patterns.length / per) }, (_, k) => ({ kind: 'table', head: [say(table.object, vi), m('Vị trí', 'Position'), ...loads.patterns.slice(per * k, per * k + per).map(p => p.replace('-', '−'))], rows: loads.rows.map(r => [area(r), say(r.name, vi), ...r.values.slice(per * k, per * k + per).map(cell)]) })),
    { kind: 'heading', value: m('Kiểm tra tổng lực (kN)', 'Check of the total force (kN)') }, totalTable(sapTotals(calculator.id, input, result.geometry, loads), f, m), { kind: 'text', value: say(TOTALS_NOTE, vi) }]
}

export function buildWindReport({ calculator: base, form, view, vietnam = null, place = null, sap = null, locale = 'vi', title = '', author = '', date = '' }) {
  const calculator = forEdition(base, form.edition); const result = compute(calculator, form)
  if (result.status !== 'COMPUTED') return null
  const vi = locale === 'vi'; const m = (a, b) => (vi ? a : b); const f = formats(locale)
  const text = value => ({ kind: 'text', value }); const table = (head, rows) => ({ kind: 'table', head, rows })
  const blocks = []; const add = (heading, ...lines) => blocks.push({ heading, lines: lines.flat().filter(Boolean) })
  const edition = EDITIONS[result.edition].label; const basis = vietnam ? vietnamBasis(vietnam, place, result.edition) : null
  add(m('Kết quả chính', 'Main results'), table([m('Đại lượng', 'Quantity'), m('Giá trị', 'Value')], result.main.map(k => [f.words(k.label), f.value(k.value, k.unit)])))
  add(m('Cơ sở tính toán', 'Basis'), text(say(calculator.basis, vi)), text(say(calculator.scope, vi)), text(m('Đơn vị: m, m/s, kPa (kN/m²), kN, kN·m. Góc tính bằng độ.', 'Units: m, m/s, kPa (kN/m²), kN, kN·m. Angles in degrees.')), result.notes.map(k => text(say(k, vi))))
  if (basis?.status === 'COMPUTED') add(m(`Quy đổi vận tốc gió QCVN 02:2022 sang ${basis.label}`, `Wind speed from QCVN 02:2022 to ${basis.label}`), vietnamLines(basis, locale))
  add(m('Số liệu đầu vào', 'Input'), modelFigures(calculator, form, result, locale, view), table([m('Phần', 'Part'), m('Đại lượng', 'Quantity'), m('Giá trị', 'Value')], calculator.sections.flatMap(s => s.fields.filter(k => visible(k, form)).map((k, i) => [i ? '' : say(s.title, vi), say(k.label, vi), fieldValue(k, form, f, vi)]))))
  const parameters = parameterTable(result, locale); if (parameters) add(m('Thông số tính được', 'Derived parameters'), table(parameters.head, parameters.rows))
  const checks = checkTable(result, locale); if (checks) add(m('Kiểm tra điều kiện áp dụng', 'Conditions of use'), table(checks.head, checks.rows))
  add(m('Sơ đồ áp lực', 'Pressure diagram'), figureOf(calculator, form, result, locale))
  for (const b of result.blocks) add(say(b.title, vi), b.items.flatMap(k => { if (k.kind === 'text') return [text(say(k.text, vi))]; if (k.kind === 'calc') return [f.line(k)]; const t = f.table(k); return [{ kind: 'heading', value: `${t.title}${t.clause ? ` (${t.clause})` : ''}` }, t] }))
  const areas = sapLines(calculator, form, result, sap, locale); if (areas.length) add(m('Tải nhập SAP2000', 'SAP2000 loads'), areas)
  const printed = result.blocks.flatMap(b => b.items).map(k => (k.kind === 'calc' ? `${say(k.label, false)} ; ${say(k.formula, false)}` : k.kind === 'table' ? k.head.map(h => say(h, false)).join(' ; ') + ' ; ' + say(k.title, false) : '')).join(' ; ')
  const symbols = SYMBOLS.filter(([symbol]) => symbol.split(', ').some(k => uses(apart(printed), k))).map(s => translate(s, result.edition))
  add(m('Ký hiệu', 'Notation'), table([m('Ký hiệu', 'Symbol'), m('Ý nghĩa', 'Meaning')], symbols.map(([symbol, a, b]) => (symbol === 'A_{r}' && calculator.id !== 'rooftop-equipment' ? [symbol, m('hình chiếu của mái lên mặt phẳng đứng vuông góc hướng gió', 'roof area projected on a vertical plane normal to the wind')] : [symbol, m(a, b)]))))
  add(m('Tài liệu viện dẫn', 'References'), text(`[1] ${edition}, ${result.edition === '7-10' ? 'Minimum Design Loads' : 'Minimum Design Loads and Associated Criteria'} for Buildings and Other Structures, American Society of Civil Engineers.`), basis?.status === 'COMPUTED' && text(m('[2] QCVN 02:2022/BXD, Số liệu điều kiện tự nhiên dùng trong xây dựng.', '[2] QCVN 02:2022/BXD, National technical regulation on natural physical and climatic data for construction.')), basis?.status === 'COMPUTED' && text(m('[3] TCVN 2737:2023, Tải trọng và tác động.', '[3] TCVN 2737:2023, Loads and actions.')))
  return { title: title || `${m('Thuyết minh tải gió', 'Wind load calculation')}: ${say(calculator.title, vi).replace(/[_^]\{([^}]*)\}/g, '$1')}`, author, date, method: edition, blocks }
}
