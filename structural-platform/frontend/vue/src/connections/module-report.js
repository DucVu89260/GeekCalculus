/** VI/EN calculation report of the connection modules, built from the calculator's own description. Lines have the shape used by CfsBeamReport.vue. */
import { concreteNotes } from '../../../../steel-connections/modules/anchor-products.mjs'
import { compute, read, toInput } from '../../../../steel-connections/modules/base.mjs'
import { applies, chosenItem, pickersIn } from '../../../../steel-connections/modules/library.mjs'
import { MODELS, draw } from '../../../../steel-connections/modules/models3d.mjs'
import { SIDES } from '../../../../steel-connections/modules/joint.mjs'
import { formats as baseFormats } from './end-plate-report.js'

export const GROUP_TEXT = {
  bolts: ['Bu lông', 'Bolts'], welds: ['Đường hàn', 'Welds'], plate: ['Bản mã', 'Plate'], angle: ['Thép góc', 'Angles'], seat: ['Gối đỡ', 'Seat'], flange: ['Bản cánh và cánh cấu kiện', 'Flange connection'], web: ['Bụng và bản bụng', 'Web connection'],
  beam: ['Dầm', 'Beam'], column: ['Cột', 'Column'], support: ['Cấu kiện đỡ', 'Supporting member'], base: ['Bản đế và bê tông', 'Base plate and concrete'], pedestal: ['Bệ móng bê tông', 'Concrete pedestal'], anchor: ['Bu lông neo', 'Anchor rods'], shear: ['Truyền lực cắt', 'Shear transfer'], gusset: ['Bản mã (gusset)', 'Gusset plate'], brace: ['Thanh giằng', 'Brace'],
  chord: ['Thanh cánh HSS', 'HSS chord'], branch: ['Thanh nhánh', 'Branch'], pin: ['Chốt', 'Pin'],
}
/** Heading of a group of checks; in a joint of several beams the group is "<beam>.<group>". */
export const groupText = id => { const [side, rest] = id.split('.'); const beam = rest && SIDES.find(s => s.id === side)?.name; const own = GROUP_TEXT[rest ?? side] ?? [rest ?? side, rest ?? side]; return beam ? own.map((t, i) => `${beam[i]} · ${t}`) : own }
/** Load columns in use: a joint hides the forces of a beam that is not there. */
/** Cases taken from a SAP2000 envelope carry "[Env …]" in their name, which is saved with the project. */
export const envelopeCases = cases => cases.some(c => /\[Env [^\]]*\]$/.test(String(c.name)))
export const ENVELOPE_CASES = ['Kết quả dùng nội lực từ tổ hợp bao (Max/Min) của SAP2000, các dòng có [Env …]: giá trị biên được ghép theo hướng bất lợi, không phải nội lực xảy ra đồng thời. Chỉ nên tạm dùng; cách chuẩn là các tổ hợp đơn lẻ.', 'The results use forces of SAP2000 envelope combinations (Max/Min), the rows with [Env …]: their limits are paired in the unfavourable sense and do not act together. This is a stopgap; the proper basis is the single combinations.']
export const loadsOf = (calculator, form) => calculator.loads.filter(([, , , shown]) => !shown || shown(form))
export const say = (value, vi) => (Array.isArray(value) ? value[vi ? 0 : 1] : value) ?? ''
const plain = t => t.length === 3 && t === '[v]'
/** Formats of the shared report, with texts that may differ between the languages. */
export function formats(locale) {
  const base = baseFormats(locale); const vi = locale === 'vi'
  const line = s => {
    const out = base.line({ ...s, label: say(s.label, vi), formula: say(s.formula, vi) })
    if (plain(s.template)) out.numbers = ''
    return { ...out, clause: say(s.clause, vi) }
  }
  return { ...base, line }
}
/** Documents that a report can cite, found from the clauses it prints. */
const DOCUMENTS = [
  [/341/, 'ANSI/AISC 341-16, Seismic Provisions for Structural Steel Buildings'], [/358/, 'ANSI/AISC 358-16, Prequalified Connections for Special and Intermediate Steel Moment Frames for Seismic Applications'],
  [/ACI 318/, 'ACI 318-19, Building Code Requirements for Structural Concrete, and Commentary (ACI 318R-19)'], [/S100/, 'AISI S100-16, North American Specification for the Design of Cold-Formed Steel Structural Members'],
  [/Manual/, 'AISC Steel Construction Manual, 14th edition'], [/DG ?1\b|Design Guide 1\b/, 'AISC Design Guide 1, Base Plate and Anchor Rod Design'], [/DG ?4\b|Design Guide 4\b/, 'AISC Design Guide 4, Extended End-Plate Moment Connections'],
  [/ACI 355\.2/, 'ACI 355.2, Qualification of Post-Installed Mechanical Anchors in Concrete'], [/ESR-4266/, 'ICC-ES ESR-4266, Hilti Kwik Bolt TZ2 Carbon and Stainless Steel Anchors in Cracked and Uncracked Concrete'], [/ESR-1545/, 'ICC-ES ESR-1545, Hilti HSL-3 Carbon and Stainless Steel Heavy Duty Expansion Anchors'],
  [/ETA-11\/0374/, 'ETA-11/0374, Hilti stud anchor HSA, mechanical fastener for use in uncracked concrete (EN 1992-4)'], [/TCVN 5574/, 'TCVN 5574:2018, Design of concrete and reinforced concrete structures'],
  [/DG ?29|Design Guide 29/, 'AISC Design Guide 29, Vertical Bracing Connections'], [/DG ?39|Design Guide 39/, 'AISC Design Guide 39, End-Plate Moment Connections'], [/DG ?24|Design Guide 24/, 'AISC Design Guide 24, Hollow Structural Section Connections'],
  [/DG ?7\b|Design Guide 7\b/, 'AISC Design Guide 7, 2nd edition, Industrial Buildings: Roofs to Anchor Rods'], [/DG ?8\b|Design Guide 8\b/, 'AISC Design Guide 8, Partially Restrained Composite Connections'], [/DG ?13\b|Design Guide 13\b/, 'AISC Design Guide 13, Stiffening of Wide-Flange Columns at Moment Connections'],
  [/DG ?16\b|Design Guide 16\b/, 'AISC Design Guide 16, Flush and Extended Multiple-Row Moment End-Plate Connections'], [/DG ?22\b|Design Guide 22\b/, 'AISC Design Guide 22, Facade Attachments to Steel-Framed Buildings'],
  [/ACI 355\.4/, 'ACI 355.4, Qualification of Post-Installed Adhesive Anchors in Concrete'], [/ESR-3814/, 'ICC-ES ESR-3814, Hilti HIT-RE 500 V3 Adhesive Anchors'], [/ESR-4868/, 'ICC-ES ESR-4868, Hilti HIT-HY 200 V3 Adhesive Anchors'], [/AWS D1\.1/, 'AWS D1.1, Structural Welding Code: Steel'],
  [/Timoshenko/, 'Timoshenko, S. and Woinowsky-Krieger, S., Theory of Plates and Shells, 2nd edition'], [/Kishi/, 'Kishi, N., Chen, W.F., Goto, Y. and Matsuoka, K.G. (1993), Design Aid of Semi-rigid Connections for Frame Analysis, AISC Engineering Journal'],
  [/Ricker/, 'Ricker, D.T. (1982), Tips for Avoiding Crane Runway Problems, AISC Engineering Journal'], [/Picard/, 'Picard, A. and Beaulieu, D. (1987), Design of Diagonal Cross-Bracings, AISC Engineering Journal'],
]
/** Symbols explained at the end of a report when its formulas use them. */
const SYMBOLS = [
  ['A_{b}', 'diện tích thân bu lông', 'nominal bolt area'], ['A_{g}', 'diện tích nguyên', 'gross area'], ['A_{n}', 'diện tích thực', 'net area'], ['A_{e}', 'diện tích thực hữu hiệu', 'effective net area'], ['A_{gv}', 'diện tích nguyên chịu cắt', 'gross area in shear'], ['A_{nv}', 'diện tích thực chịu cắt', 'net area in shear'], ['A_{nt}', 'diện tích thực chịu kéo', 'net area in tension'], ['A_{w}', 'diện tích bụng hoặc diện tích hữu hiệu của đường hàn', 'web area, or effective weld area'],
  ['C', 'hệ số nhóm bu lông hoặc đường hàn lệch tâm', 'coefficient of an eccentric bolt or weld group'], ['F_{EXX}', 'cường độ kim loại hàn', 'weld metal strength'], ['F_{cr}', 'ứng suất tới hạn', 'critical stress'], ['F_{nt}', 'cường độ kéo danh nghĩa của bu lông', 'nominal tensile stress of the bolt'], ['F_{nv}', 'cường độ cắt danh nghĩa của bu lông', 'nominal shear stress of the bolt'],
  ['F_{u}', 'cường độ kéo đứt', 'tensile strength'], ['F_{y}', 'giới hạn chảy', 'yield stress'], ['R_{n}', 'khả năng danh nghĩa', 'nominal strength'], ['R_{y}', 'tỉ số giới hạn chảy kỳ vọng', 'ratio of expected to specified yield stress'], ['T_{b}', 'lực căng trước của bu lông', 'bolt pretension'], ['U', 'hệ số trễ cắt', 'shear lag factor'], ['U_{bs}', 'hệ số phân bố ứng suất kéo khi phá hoại khối', 'block shear reduction coefficient'],
  ['c_{top}', 'bê tông phủ trên chân L của thanh', 'concrete above the top leg of the bar'], ['c_{out}', 'khoảng cách từ mặt bên bệ đến mặt ngoài chỗ uốn của chân L', 'side face of the pedestal to the outside of the bend of a top leg'], ['l_{dh,L}', 'chiều dài neo có móc của chân L', 'hooked development length of a top leg'], ['l_{d,L}', 'chiều dài neo thẳng của chân L', 'straight development length of a top leg'], ['L_{L}', 'chiều dài một chân L', 'length of one top leg'], ['W_{U}', 'chiều dài chữ U của hai chân L, phủ bì', 'length of the U of two top legs, out to out'], ['F_{L}', 'khả năng danh nghĩa của một chân L', 'nominal strength of one top leg'], ['F_{tie}', 'khả năng danh nghĩa của một nhánh đai', 'nominal strength of one tie leg'], ['η_{V}', 'tỉ số chịu cắt của chân L', 'ratio of the top legs in shear'], ['ψ_{t}', 'hệ số vị trí đổ bê tông', 'casting position factor'],
  ['K_{tr}', 'chỉ số cốt thép ngang', 'transverse reinforcement index'], ['c_{b}', 'khoảng cách từ tim thanh đến mép bê tông hoặc nửa bước thanh', 'bar centre to concrete surface, or half the bar spacing'], ['e_{max}', 'khoảng cách lớn nhất từ neo đến nhánh đai được tính', 'largest distance from an anchor to a tie leg that counts'], ['ψ_{s}', 'hệ số đường kính thanh', 'bar size factor'], ['ψ_{g}', 'hệ số mác thép', 'reinforcement grade factor'], ['ψ_{r}', 'hệ số cốt thép ôm móc', 'confining reinforcement factor of hooks'], ['ψ_{o}', 'hệ số vị trí móc', 'location factor of hooks'], ['ψ_{c}', 'hệ số cường độ bê tông của móc', 'concrete strength factor of hooks'],
  ['d_{b}', 'đường kính bu lông', 'bolt diameter'], ['d_{tie}', 'đường kính đai', 'tie diameter'], ['d_{t}', 'khoảng cách từ mép chịu nén đến lớp thép chịu kéo ngoài cùng', 'depth of the extreme tension bars'], ['f_{yt}', 'giới hạn chảy của thép đai', 'yield strength of the ties'], ['l_{2}', 'đoạn nhánh đai phía trong mặt vỡ', 'tie length on the inner side of the breakout surface'], ['l_{1}', 'đoạn nhánh đai từ mặt vỡ ra mép bê tông', 'tie length from the breakout surface towards the edge'], ['e_{s}', 'khoảng cách từ lực cắt đến trọng tâm các đai được tính', 'distance from the shear to the centre of the ties counted'], ['T_{r}', 'lực kéo trong đai do lực cắt', 'tie force due to the shear'], ['A_{vf}', 'diện tích thép chịu cắt ma sát', 'shear-friction reinforcement'], ['P_{o}', 'sức chịu nén đúng tâm danh nghĩa', 'nominal axial strength at zero eccentricity'], ['β_{1}', 'hệ số chiều cao khối ứng suất', 'stress block factor'], ['ε_{t}', 'biến dạng của lớp thép chịu kéo ngoài cùng', 'strain of the extreme tension bars'], ['C_{c}', 'lực nén của bê tông', 'concrete compression'], ['d_{bar}', 'đường kính thép dọc', 'longitudinal bar diameter'], ['l_{d}', 'chiều dài neo cốt thép thẳng', 'development length of a straight bar'], ['l_{dh}', 'chiều dài neo cốt thép có móc', 'development length of a hooked bar'], ['l_{top}', 'đoạn thép dọc phía trên mặt vỡ', 'bar length above the breakout surface'], ['l_{bot}', 'đoạn thép dọc phía dưới mặt vỡ', 'bar length below the breakout surface'], ['l_{f}', 'đoạn thép dọc neo trong móng', 'bar length in the footing'], ['c_{c}', 'lớp bê tông bảo vệ', 'concrete cover'], ['n_{s}', 'số thép dọc hoặc nhánh đai được tính cho cả nhóm neo', 'bars or tie legs counted for the whole anchor group'], ['n_{a}', 'số neo', 'number of anchors'], ['n_{i}', 'số thép dọc hoặc nhánh đai trong tầm của nhóm con bất lợi nhất', 'bars or tie legs within reach of the worst part of the group'], ['a_{i}', 'số neo của nhóm con đó', 'anchors of that part'], ['b_{x}', 'cạnh bệ móng theo phương lực cắt', 'pedestal side along the shear'], ['b_{y}', 'cạnh bệ móng vuông góc lực cắt', 'pedestal side across the shear'], ['ε_{sh}', 'biến dạng co ngót bị cản', 'restrained shrinkage strain'], ['l_{c}', 'khoảng cách tĩnh từ mép lỗ', 'clear distance from the hole edge'], ['l_{b}', 'chiều dài truyền lực', 'bearing length'], ['f\'_{c}', 'cường độ nén của bê tông', 'concrete compressive strength'], ['h_{ef}', 'chiều sâu neo hữu hiệu', 'effective embedment depth'], ['φ', 'hệ số sức kháng (LRFD)', 'resistance factor (LRFD)'], ['Ω', 'hệ số an toàn (ASD)', 'safety factor (ASD)'],
]
const usesSymbol = (text, symbol) => { const i = text.split(symbol); return i.slice(1).some((rest, k) => !/^[A-Za-z_{']/.test(rest) && !/[A-Za-z_{]$/.test(i[k])) }
export const groupsOf = result => [...new Set(result.checks.map(k => k.group))]
/** Figure text is plain: a subscript written as _{…} is printed without its marks. */
const flat = shape => (shape[0] === 'text' ? [shape[0], shape[1], String(shape[2]).replace(/_\{([^}]*)\}/g, '$1')] : shape)
export const figureOf = (calculator, form, result, locale) => {
  const f = calculator.figure(toInput(calculator, form), result, locale === 'vi')
  return { kind: 'figure', title: locale === 'vi' ? 'Cấu tạo liên kết, mm' : 'Connection layout, mm', width: f.width, height: f.height, shapes: f.shapes.map(flat) }
}
export const DETAILS_TITLE = ['Cốt thép quanh bu lông neo: cách tính từng thanh', 'Reinforcement around the anchors: how each bar counts']
/** Worked explanation that goes with the checks (reinforcement around anchors), as lines of the report; null where there is none. */
export function detailsOf(calculator, form, result, locale) {
  const { n, line } = formats(locale); const lines = calculator.details?.(toInput(calculator, form), result, { vi: locale === 'vi', n })
  return lines ? lines.map(k => (k.kind === 'step' ? { ...line(k.step), ...(!k.step.unit && Number.isInteger(k.step.value) && { value: String(k.step.value) }) } : k.kind === 'figure' ? { ...k, shapes: k.shapes.map(flat) } : k)) : null
}
/** 3D models of a calculator that has them, else null. */
export const modelsOf = (calculator, form, locale) => (MODELS[calculator.id] ? MODELS[calculator.id](toInput(calculator, form), locale === 'vi') : null)
/** 3D figures of the report, in the view chosen on the page. */
export const modelFigures = (calculator, form, locale, view = {}) => (modelsOf(calculator, form, locale) ?? []).map(k => ({ kind: 'figure', title: k.title, ...draw(k.scene, { ...k.view, ...view }) }))
/** Shown value of an input field. */
export function fieldValue(field, form, { free }, vi) {
  const v = read(form, field.key)
  if (field.kind === 'check') return vi ? (v ? 'có' : 'không') : v ? 'yes' : 'no'
  if (field.kind === 'select') { const o = field.options.find(k => k[0] === v); return o ? o[vi ? 1 : 2] : String(v) }
  return free(Number(v))
}
/** Library items that the input of a section still stands for; a value edited by hand drops its item. */
const chosenIn = (section, form) => pickersIn(section).filter(p => applies(p, form)).map(p => ({ p, item: chosenItem(form, p) })).filter(r => r.item)
/** How f'_c follows from a chosen class B or grade M. */
function conversionNotes(calculator, form) { const list = []; for (const s of calculator.sections) for (const { item } of chosenIn(s, form)) if (item.converted) concreteNotes({ note: (...k) => list.push(k) }, { conc: { class: item.key, fc: item.fc } }); return list }
export const visible = (field, form) => !field.show || field.show(form)

export function buildModuleReport({ calculator, form, view = {}, locale = 'vi', title = '', author = '', date = '' }) {
  const result = compute(calculator, form)
  if (result.status !== 'COMPUTED') return null
  const vi = locale === 'vi'; const m = (a, b) => (vi ? a : b); const f = formats(locale); const { n, value, line } = f
  const text = v => ({ kind: 'text', value: v }); const table = (head, rows) => ({ kind: 'table', head, rows })
  const blocks = []; const add = (heading, ...lines) => blocks.push({ heading, lines: lines.flat().filter(Boolean) })
  const state = s => ({ PASS: m('đạt', 'OK'), FAIL: m('KHÔNG ĐẠT', 'NOT OK'), REVIEW: m('cần kiểm tra riêng', 'to be checked separately') })[s]
  const g = result.governing
  add(m('Kết luận', 'Summary'),
    { ratio: g.ratio, ...text(`${m('Kết quả', 'Result')}: ${state(result.verdict)}. ${m('Kiểm tra chi phối', 'Governing check')}: ${say(g.label, vi)}, ${m('tỉ số', 'ratio')} ${n(g.ratio, 3)}.`) },
    table([m('Cấu kiện', 'Part'), m('Kiểm tra', 'Check'), m('Tổ hợp', 'Combination'), m('Yêu cầu', 'Required'), m('Khả năng', 'Available'), m('Tỉ số', 'Ratio'), m('Điều khoản', 'Clause')],
      groupsOf(result).flatMap(group => result.checks.filter(k => k.group === group).map((k, i) => [i ? '' : say(groupText(group), vi), say(k.label, vi), k.case ?? '—', k.ratio === null ? '—' : value(k.demand, k.unit), k.ratio === null ? '—' : value(k.capacity, k.unit), k.ratio === null ? state(k.status) : { ratio: k.ratio, value: n(k.ratio, 3), note: state(k.status) }, say(k.clause, vi) || '—']))),
    result.detail.some(d => d.status === 'FAIL') && text(`${m('Cấu tạo không đạt', 'Detailing not met')}: ${result.detail.filter(d => d.status === 'FAIL').map(d => say(d.label, vi)).join('; ')}.`))
  add(m('Cơ sở tính toán', 'Basis'), text(`${say(calculator.basis, vi)} ${m('Phương pháp', 'Method')}: ${form.method}.`), text(say(calculator.scope, vi)),
    text(m('Khi thế số, lực tính bằng N, chiều dài mm, ứng suất MPa; kết quả ghi kN và kN·m.', 'In the substituted numbers forces are in N, lengths in mm and stresses in MPa; results are given in kN and kN·m.')), result.notes.map(k => text(say(k, vi))))
  add(m('Số liệu đầu vào', 'Input'), figureOf(calculator, form, result, locale), modelFigures(calculator, form, locale, view), text(m('Kích thước mm, ứng suất MPa.', 'Dimensions in mm, stresses in MPa.')),
    table([m('Phần', 'Part'), m('Đại lượng', 'Quantity'), m('Giá trị', 'Value')], calculator.sections.filter(s => s.fields.some(k => visible(k, form))).flatMap(s => [...chosenIn(s, form).map(({ p, item }) => [say(p.label, vi), vi ? item.name : item.en]), ...s.fields.filter(k => visible(k, form)).map(k => [say(k.label, vi), fieldValue(k, form, f, vi)])].map((row, i) => [i ? '' : say(s.title, vi), ...row]))), conversionNotes(calculator, form).map(k => text(say(k, vi))))
  add(m('Nội lực tính toán', 'Required strengths'), text(m(`Tổ hợp ${form.method}. Lực dọc dương là kéo.`, `${form.method} combinations. Positive axial force is tension.`)),
    envelopeCases(form.cases) && text(say(ENVELOPE_CASES, vi)),
    table([m('Tổ hợp', 'Combination'), ...loadsOf(calculator, form).map(([, label, unit]) => `${say(label, vi)} (${unit})`)], result.demands.map(r => [r.id, ...loadsOf(calculator, form).map(([k, , unit]) => n(r[k] / (unit === 'kN·m' ? 1e6 : unit === 'kN' ? 1e3 : 1)))])))
  if (result.detail.length) add(m('Cấu tạo', 'Detailing'), table([m('Yêu cầu', 'Requirement'), m('Giá trị', 'Value'), m('Giới hạn', 'Limit'), m('Kết quả', 'Result'), m('Điều khoản', 'Clause')], result.detail.map(d => [say(d.label, vi), n(d.value, d.unit ? 1 : Number.isInteger(d.value) ? 0 : 3), `${d.kind === 'min' ? '≥' : '≤'} ${n(d.limit, d.unit ? 1 : Number.isInteger(d.limit) ? 0 : 3)}`, state(d.status), d.clause ? say(d.clause, vi) : m('hình học', 'geometry')])))
  const details = detailsOf(calculator, form, result, locale); if (details) add(say(DETAILS_TITLE, vi), details)
  for (const group of groupsOf(result)) add(say(groupText(group), vi), result.checks.filter(k => k.group === group).flatMap(k => [
    { kind: 'heading', value: `${say(k.label, vi)}${k.case ? ` · ${m('tổ hợp', 'combination')} ${k.case}` : ''}` },
    ...(k.ratio === null ? [text(say(k.reason, vi))] : [...k.steps.map(line), { kind: 'calc', ratio: k.ratio, label: m('Tỉ số', 'Ratio'), formula: m('yêu cầu / khả năng', 'required / available'), numbers: k.unit ? `= ${value(k.demand, k.unit)} / ${value(k.capacity, k.unit)}` : '', value: `${n(k.ratio, 3)} → ${state(k.status)}`, clause: say(k.clause, vi) }])]))
  const steps = result.checks.flatMap(k => k.steps ?? []); const formulas = [...steps.map(k => `${say(k.label, vi)} ${say(k.formula, vi)}`), ...(details ?? []).filter(k => k.kind === 'calc').map(k => `${k.label} ${k.formula}`)].join(' ; '); const phi = steps.some(k => /^φ/.test(say(k.label, vi))); const all = formulas
  // Strength-level checks to ACI 318 print φR_n in ASD too; Ω is listed only where a check uses it.
  const listed = all + (form.method === 'LRFD' || phi ? ' φ ' : '') + (form.method !== 'LRFD' && (!phi || /Ω/.test(all)) ? ' Ω ' : '')
  const symbols = SYMBOLS.filter(([symbol]) => usesSymbol(listed, symbol))
  if (symbols.length) add(m('Ký hiệu', 'Notation'), table([m('Ký hiệu', 'Symbol'), m('Ý nghĩa', 'Meaning')], symbols.map(([symbol, a, b]) => [symbol, m(a, b)])))
  const clauses = [say(calculator.basis, false), ...[...result.checks, ...result.detail, ...steps].map(k => say(k.clause, false)), ...result.notes.map(k => say(k, false))].join(' ; ')
  add(m('Tài liệu viện dẫn', 'References'), ...['ANSI/AISC 360-10, Specification for Structural Steel Buildings', ...DOCUMENTS.filter(([pattern]) => pattern.test(clauses)).map(([, name]) => name)].map((name, i) => text(`[${i + 1}] ${name}`)))
  return { title: title || `${m('Thuyết minh', 'Calculation report')}: ${say(calculator.title, vi)}`, author, date, method: form.method, blocks }
}
