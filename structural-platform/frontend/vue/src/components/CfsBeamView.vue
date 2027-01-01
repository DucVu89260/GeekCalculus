<script setup>
import RatioRing from './RatioRing.vue'
import ForceDiagram from './ForceDiagram.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { calculate, defaultForm, gradeNames, gradeValues, bracePositions, evenPositions, formProblem, MAX_BRACES, readLibrary, resizeSpans, resolveMaterial, sectionTypes, setBraceMode, setScheme, spanBraces, overhangLengths, uncheckedItems, uncheckedText, writeLibrary, zoneName } from '../cfs/beam-form.js'
import { envelopeTraces } from '../cfs/beam-figures.js'
import { designAt, worstByCombination } from '../cfs/design-at.js'
import { reasonText } from '../cfs/reasons.js'
import { allSections, ownSections, readAssumptions, writeAssumptions } from '../cfs/standard-sections.js'
import CfsBeamImport from './CfsBeamImport.vue'
import CfsBeamProjects from './CfsBeamProjects.vue'
import CfsBeamReport from './CfsBeamReport.vue'
import CfsLoadPanel from './CfsLoadPanel.vue'
import CfsOptimisePanel from './CfsOptimisePanel.vue'
import CfsSectionPanel from './CfsSectionPanel.vue'
import ItemBar from './ItemBar.vue'
import { makeProject, openProject } from '../cfs/beam-projects.js'
import { buildReport } from '../cfs/beam-report.js'
import { calcRecord } from '../projects/calc-record.js'

const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const form = reactive(defaultForm())
const library = ref(readLibrary(localStorage, props.user)) // the user's own sections
const assumed = ref(readAssumptions(localStorage, props.user))
const sections = computed(() => allSections(library.value, assumed.value))
const projectName = ref('')
const message = ref('')
const method = ref('ASD')
const result = shallowRef(null)
const chosen = ref(0)
const showReport = ref(false)

const material = computed(() => resolveMaterial(form.material))
const lowRatio = computed(() => form.material.Fu / form.material.Fy < 1.08 - 1e-9)
const schemes = computed(() => [['SIMPLE', m('Dầm đơn giản', 'Simple beam')], ['CONTINUOUS', m('Liên tục, không nối chồng', 'Continuous, no laps')], ['CONTINUOUS_LAPPED', m('Liên tục, có nối chồng', 'Continuous with laps')]])

// Any edit makes earlier results stale, so they are removed rather than left on screen.
watch(form, () => { result.value = null }, { deep: true })
watch(sections, () => { result.value = null })

function changeGrade(grade) { form.material = { grade, ...gradeValues(grade), ductilityTests: false } }
const sectionReplaced = ref(false)
function changeScheme(scheme) {
  sectionReplaced.value = setScheme(form, scheme, sections.value)
  if (wanted.value && !offered.value.some(r => r.name === wanted.value)) wanted.value = ''
}
/** Library sections that the chosen scheme can use. */
const offered = computed(() => sections.value.filter(r => sectionTypes(form.scheme).includes(r.section.type)))
function persist(rows, text) {
  try { writeLibrary(localStorage, props.user, rows); library.value = rows; message.value = text } catch { message.value = m('Trình duyệt không cho lưu dữ liệu.', 'The browser refused to store the data.') }
}
function assume(value) {
  assumed.value = value
  try { writeAssumptions(localStorage, props.user, value); message.value = m('Đã cập nhật thư viện có sẵn.', 'The ready-made library was updated.') } catch { message.value = m('Đã áp dụng cho phiên này; trình duyệt không cho lưu.', 'Applied for this session; the browser refused to store it.') }
}
function run() { picked.value = null; result.value = inputProblem.value ? { status: 'INPUT_REQUIRED' } : calculate(form, sections.value); showWorst() }
// Edits clear results in a watcher, so calculate after it has run.
async function runApplied() { await nextTick(); run(); goTo('cfs-results') }

function applyImport(imported) {
  if (imported.library !== sections.value) persist(ownSections(imported.library), '')
  if (imported.form) { Object.assign(form, imported.form); sectionReplaced.value = false; method.value = imported.method }
}

const inputProblem = computed(() => {
  const p = formProblem(form, sections.value)
  if (!p) return ''
  const n = (p.span ?? p.row) + 1
  return {
    braces: m(`Nhịp ${n}: số điểm giằng phải từ 0 đến ${MAX_BRACES}, vị trí phải nằm trong nhịp (mm).`, `Span ${n}: use 0 to ${MAX_BRACES} brace points, with positions inside the span (mm).`),
    section: m(`Nhịp ${n}: tiết diện đã chọn không còn trong thư viện.`, `Span ${n}: the chosen section is no longer in the library.`),
    overhang: m(`${zoneName(p.side === 'left' ? 'overhangLeft' : 'overhangRight', true)}: chiều dài phải từ 0 trở lên (mm).`, `${zoneName(p.side === 'left' ? 'overhangLeft' : 'overhangRight', false)}: the length must be 0 or more (mm).`),
    overhangBraces: m(`${zoneName(p.side === 'left' ? 'overhangLeft' : 'overhangRight', true)}: tối đa ${MAX_BRACES} điểm giằng, vị trí tính từ gối biên và không vượt chiều dài đoạn (mm).`, `${zoneName(p.side === 'left' ? 'overhangLeft' : 'overhangRight', false)}: use up to ${MAX_BRACES} brace points, measured from the end support and within the length (mm).`),
    lapType: m(`Nhịp ${n}: sơ đồ có nối chồng chỉ dùng xà gồ Z; hãy chọn lại tiết diện.`, `Span ${n}: the lapped scheme uses Z sections only; choose another section.`),
    lapSections: m(`Nhịp ${n - 1} và ${n}: hai tiết diện nối chồng phải cùng chiều cao.`, `Spans ${n - 1} and ${n}: lapped sections must have the same depth.`),
    load: m(`Load Pattern ${p.case}: có tải thiếu giá trị, hoặc vị trí không nằm trong dầm (tính từ gối 1, từ < đến).`, `Load pattern ${p.case}: a load lacks a value or its position is outside the beam (measured from support 1, from < to).`),
    factor: m(`Tổ hợp dòng ${n}: có hệ số đang trống; nhập 0 nếu không dùng.`, `Combination ${n}: a factor is empty; enter 0 if it is not used.`),
  }[p.code]
})
const spanCount = ref(2)
function braceAllSpans() { form.braces = form.spans.map(() => ({ count: spanCount.value, positions: '' })) }
const wanted = ref('')
function assignSection(where) { form.spanSections = form.spans.map((_, i) => { const end = i === 0 || i === form.spans.length - 1; return where === 'ALL' || (where === 'ENDS') === end ? wanted.value : form.spanSections[i] }) }
const sectionGroups = computed(() => [
  [m('Thư viện của tôi', 'My library'), offered.value.filter(r => !r.builtIn)],
  ...sectionTypes(form.scheme).map(type => [type === 'BOX' ? m('Hộp', 'Box') : type, offered.value.filter(r => r.builtIn && r.section.type === type)]),
].filter(([, rows]) => rows.length))
function lapAllSupports() { form.laps = form.laps.map(() => ({ ...form.laps[0] })) }
const layout = computed(() => {
  const over = overhangLengths(form)
  const total = over.left + form.spans.reduce((a, b) => a + Number(b), 0) + over.right
  if (!(total > 0)) return null
  const x = v => 30 + 940 * v / total
  const at = form.spans.reduce((list, L) => [...list, list.at(-1) + Number(L)], [over.left])
  return {
    supports: at.map(x),
    overhangs: [['left', 0, at[0]], ['right', at.at(-1), total]].filter(([side]) => over[side] > 0).map(([side, a, b]) => ({ side, x1: x(a), x2: x(b) })),
    spans: form.spans.map((_, i) => ({ x1: x(at[i]), x2: x(at[i + 1]), label: form.spanSections[i] || m('đang chọn ở mục 02', 'as chosen in 02') })),
    laps: form.scheme === 'CONTINUOUS_LAPPED' ? form.laps.map((l, i) => ({ x1: x(at[i + 1] - (Number(l.left) || 0)), x2: x(at[i + 1] + (Number(l.right) || 0)) })) : [],
    braces: [form.topBrace, form.bottomBrace].includes('POINTS') ? bracePositions(form).filter(Number.isFinite).map(x) : [],
  }
})
const focusField = id => document.getElementById(id)?.focus()

// ---- fixed outline ----
const outline = computed(() => [
  { id: 'cfs-project', number: '01', label: m('Dự án', 'Project'), children: [['cfs-saved', m('Lưu và mở dự án', 'Save and open')], ['cfs-import', m('Nhập tệp CFS', 'Import CFS files')]] },
  { id: 'cfs-section', number: '02', label: m('Tiết diện', 'Section'), children: [['cfs-library', m('Thư viện có sẵn', 'Ready-made library')], ['cfs-dimensions', m('Kích thước', 'Dimensions')]] },
  { id: 'cfs-material', number: '03', label: m('Vật liệu', 'Material') },
  { id: 'cfs-scheme', number: '04', label: m('Sơ đồ tính', 'Beam scheme'), children: [['cfs-spans', m('Nhịp và tiết diện', 'Spans and sections')], ['cfs-overhangs', m('Đoạn công xôn (Overhang)', 'Overhangs')], ...(form.scheme === 'CONTINUOUS_LAPPED' ? [['cfs-laps', m('Đoạn nối chồng', 'Laps')]] : []), ['cfs-braces', m('Điểm giằng ngoài mặt phẳng', 'Out-of-plane braces')], ['cfs-supports', m('Giằng cánh và gối', 'Flange bracing, supports')]] },
  { id: 'cfs-loads', number: '05', label: m('Tải trọng', 'Loads'), children: [['cfs-patterns', 'Load Pattern'], ['cfs-load-diagram', m('Sơ đồ tải trọng', 'Load diagram')], ['cfs-combinations', m('Tổ hợp', 'Combinations')]] },
  { id: 'cfs-optimise', number: '06', label: m('Tối ưu', 'Optimise') },
  { id: 'cfs-results', number: '07', label: m('Kết quả và thuyết minh', 'Results and report') },
])
const here = ref('cfs-project')
const goTo = id => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
function track() {
  const passed = outline.value.filter(o => (document.getElementById(o.id)?.getBoundingClientRect().top ?? Infinity) < 160)
  here.value = passed.at(-1)?.id ?? 'cfs-project'
}
onMounted(() => window.addEventListener('scroll', track, { passive: true, capture: true }))
onBeforeUnmount(() => window.removeEventListener('scroll', track, { capture: true }))

const group = computed(() => result.value?.status === 'COMPUTED' ? result.value[method.value] : null)
const checkNames = computed(() => ({ flexure: m('Uốn', 'Flexure'), shear: m('Cắt', 'Shear'), bendingShear: m('Uốn và cắt', 'Bending and shear'), webCrippling: m('Bẹp bụng', 'Web crippling'), bendingCrippling: m('Uốn và bẹp bụng', 'Bending and web crippling'), deflection: m('Độ võng', 'Deflection'), flexureY: m('Uốn quanh trục yếu', 'Weak-axis flexure'), shearY: m('Cắt theo phương cánh', 'Shear along the flanges'), bendingShearY: m('Uốn và cắt, trục yếu', 'Bending and shear, weak axis'), biaxial: m('Uốn hai phương', 'Biaxial bending') }))
const verdicts = computed(() => ({ PASS: m('Đạt', 'Pass'), FAIL: m('Không đạt', 'Fail'), INCOMPLETE: m('Chưa đủ kiểm tra', 'Incomplete') }))
const states = computed(() => ({ global: m('mất ổn định tổng thể', 'global buckling'), local: m('mất ổn định cục bộ', 'local buckling'), distortional: m('mất ổn định méo', 'distortional buckling'), uplift: m('hệ số R', 'R factor') }))
const rows = computed(() => {
  if (!group.value) return []
  const list = Object.values(group.value.governing ?? {})
  const d = result.value.deflection.worst
  return d ? [...list, d] : list
})
const problems = computed(() => {
  if (!result.value) return []
  if (inputProblem.value) return [inputProblem.value]
  if (result.value.status !== 'COMPUTED') return [reasonText(result.value.reason, props.locale === 'vi')]
  const out = []
  for (const g of [group.value, result.value.deflection]) { if (g.status !== 'COMPUTED') out.push(reasonText(g.reason, props.locale === 'vi')); else for (const c of g.notComputed) out.push(`${checkNames.value[c.check]}: ${reasonText(c.reason, props.locale === 'vi')}`) }
  return out
})
const verdict = computed(() => {
  if (!result.value) return null
  const list = [group.value?.verdict, result.value.deflection?.verdict]
  return list.includes('FAIL') ? 'FAIL' : list.every(v => v === 'PASS') ? 'PASS' : 'INCOMPLETE'
})
const f = (v, digits = 2) => Number.isFinite(v) ? v.toLocaleString(props.locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : '—'
const amount = (check, v) => {
  if (v === undefined) return '—'
  if (check === 'deflection') return `${f(v, 1)} mm`
  if (v.Mx !== undefined) return `${f(Math.abs(v.Mx) / 1e6)}; ${f(Math.abs(v.My) / 1e6, 3)} kN·m`
  if (check === 'flexureY') return `${f(Math.abs(v) / 1e6, 3)} kN·m`
  if (check === 'flexure') return `${f(Math.abs(v) / 1e6)} kN·m`
  if (typeof v === 'object') return `${f(Math.abs(v.M) / 1e6)} kN·m; ${f(Math.abs(v.V ?? v.P) / 1e3)} kN`
  return `${f(Math.abs(v) / 1e3)} kN`
}
/** Places are shown from support 1, as in the load table. */
const origin = computed(() => result.value?.analysis?.geometry.supports[0] ?? 0)
const place = c => c.check === 'deflection' ? zoneName(c.zone, props.locale === 'vi') : c.support !== undefined ? `${m('gối', 'support')} ${c.support + 1}` : `x = ${f((c.x - origin.value) / 1000)} m`

const runs = computed(() => result.value?.status === 'COMPUTED' && result.value.analysis[method.value].status === 'COMPUTED' ? result.value.analysis[method.value].combinations : [])
/** `chosen` is a combination, or this value for the envelope of all of them. */
const ENVELOPE = -1
/** Envelope values at x for the read-out; at a jump both sides count. */
function envelopeAt(traces, x) {
  const value = (points, key, pick) => {
    const near = points.filter(p => Math.abs(p.x - x) < 1e-9)
    if (near.length) return pick(...near.map(p => p[key]))
    const i = points.findIndex(p => p.x > x)
    if (i < 1) return points.at(i ? -1 : 0)[key]
    const [a, b] = [points[i - 1], points[i]]
    return a[key] + (b[key] - a[key]) * (x - a.x) / (b.x - a.x)
  }
  return traces.map((points, i) => ({ name: i ? 'Min' : 'Max', M: value(points, 'M', i ? Math.min : Math.max), V: value(points, 'V', i ? Math.min : Math.max) }))
}
const diagram = computed(() => {
  if (chosen.value === ENVELOPE && runs.value.length) {
    const traces = envelopeTraces(runs.value).map(points => points.map(p => ({ x: p.x / 1000, M: p.M / 1e6, V: p.V / 1000 })))
    return { ...frame.value, traces, lookup: x => envelopeAt(traces, x) }
  }
  const c = runs.value[chosen.value]
  if (!c) return null
  const points = []
  for (const { x, left, right } of c.stations) {
    const point = side => ({ x: x / 1000, M: side.M / 1e6, V: side.V / 1000 })
    points.push(point(left))
    if (left.M !== right.M || left.V !== right.V) points.push(point(right))
  }
  if (!points.length) return null
  return { ...frame.value, traces: [points] }
})
/** What every diagram shares. */
const frame = computed(() => {
  const { length, supports, laps } = result.value.analysis.geometry
  return {
    length: length / 1000, origin: supports[0] / 1000, supportNames: supports.map((_, i) => String(i + 1)), supports: supports.map(x => x / 1000),
    laps: laps.map(l => [(supports[l.support] - l.left) / 1000, (supports[l.support] + l.right) / 1000]),
  }
})

// ---- most critical places and the design at a chosen one ----
const worst = computed(() => worstByCombination(group.value))
const critical = computed(() => {
  const c = chosen.value === ENVELOPE ? group.value?.worst : worst.value[runs.value[chosen.value]?.id]
  return c && { ...c, metres: c.x / 1000 }
})
const mostCritical = computed(() => rows.value.reduce((a, c) => (!a || c.ratio > a.ratio ? c : a), null))
// Work for a project item: the calculation is stored under its name.
async function openRecord(record) { const p = openProject(record.payload.project, sections.value); if (!p) { message.value = m('Không đọc được bản đã lưu.', 'The stored result cannot be read.'); return } projectName.value = p.name; applyImport(p); await nextTick(); run() }
const snapshot = () => calcRecord({ name: projectName.value, titles: ['Dầm, xà gồ thành mỏng CFS', 'Cold-formed beam or purlin'], ratio: mostCritical.value?.ratio, verdict: verdict.value, project: makeProject({ name: projectName.value, form, library: sections.value, method: method.value, savedAt: new Date().toISOString() }), build: buildReport, source: { form, library: sections.value, result: result.value, method: method.value } })
/** Opens the diagrams at the combination that holds the largest strength ratio. */
function showWorst() { picked.value = null; chosen.value = Math.max(0, runs.value.findIndex(c => c.id === group.value?.worst?.combination)) }
const picked = shallowRef(null)
const panel = ref(null)
function inspect(x) {
  picked.value = designAt({ form, library: sections.value, method: method.value, index: chosen.value, x: x * 1000 })
  nextTick(() => panel.value?.scrollIntoView({ block: 'nearest' }))
}
watch([chosen, method, result], () => { picked.value = null })
const toTheRight = computed(() => picked.value && picked.value.x < result.value.analysis.geometry.length / 2)
const detail = c => [states.value[c.governing], c.member !== undefined && form.spans.length > 1 && `${m('thanh nhịp', 'member of span')} ${c.member + 1}`, c.loadCase, c.Lb > 0 && `Lb = ${f(c.Lb, 0)} mm${c.K ? ` (K = ${c.K})` : ''}`, c.Lb > 0 && c.Cb && `Cb = ${f(c.Cb)}`].filter(Boolean).join('; ')
</script>

<template>
  <div class="cfs-page">
    <aside class="outline" :aria-label="m('Mục lục thiết kế', 'Design outline')">
      <h3>{{ m('Thiết kế dầm CFS', 'CFS beam design') }}</h3>
      <nav><div v-for="o in outline" :key="o.id" class="branch"><button type="button" :class="{ current: here === o.id }" :aria-current="here === o.id ? 'true' : undefined" @click="goTo(o.id)"><span class="index">{{ o.number }}</span><span>{{ o.label }}</span></button>
        <button v-for="[id, label] in o.children ?? []" :key="id" type="button" class="leaf" @click="goTo(id)">{{ label }}</button></div></nav>
      <p v-if="verdict" class="verdict" :class="verdict.toLowerCase()">{{ method }}: {{ verdicts[verdict] }}</p>
      <button type="button" class="primary" @click="runApplied">{{ m('Tính toán', 'Calculate') }}</button>
      <small>AISI S100-16 · S1-18 · LRFD/ASD</small>
    </aside>
  <div class="cfs-beam">
    <p class="scope">{{ m('AISI S100-16 kèm S1-18 (Hoa Kỳ). Uốn trong mặt phẳng bản bụng; tải ngang bản bụng được tính uốn hai phương; chưa kiểm tra độ võng ngang bản bụng, lực dọc, xoắn và lỗ khoét. Đang phát triển: kỹ sư cần tự kiểm tra kết quả trước khi dùng.', 'AISI S100-16 with S1-18 (US). Bending in the plane of the web; loads across the web are checked as biaxial bending; deflection across the web, axial force, torsion and holes are not checked. In development: an engineer must verify results before use.') }}</p>

    <ItemBar :locale="locale" kind="calc" module="steel/cfs/beam" :name="projectName" :ready="result?.status === 'COMPUTED' && Boolean(mostCritical)" :snapshot="snapshot" @open="openRecord" />
    <div id="cfs-project" class="target"><div id="cfs-saved" class="target"><CfsBeamProjects v-model:name="projectName" :locale="locale" :user="user" :form="form" :library="sections" :method="method" @opened="applyImport" /></div></div>
    <div id="cfs-import" class="target"><CfsBeamImport :locale="locale" :library="sections" @imported="applyImport" /></div>

    <CfsSectionPanel :key="JSON.stringify(assumed)" :locale="locale" :form="form" :sections="sections" :assumed="assumed" :message="message" :f="f" @store="persist" @assume="assume" @say="message = $event" />

    <section id="cfs-material" class="panel"><h3>03 · {{ m('Vật liệu', 'Material') }}</h3>
      <div class="fields"><label>{{ m('Mác thép', 'Grade') }}<select :value="form.material.grade" @change="changeGrade($event.target.value)"><option v-for="g in new Set([...gradeNames(), form.material.grade])" :key="g">{{ g }}</option></select></label>
        <label>Fy (MPa)<input v-model.number="form.material.Fy" type="number" min="0" step="any"></label><label>Fu (MPa)<input v-model.number="form.material.Fu" type="number" min="0" step="any"></label></div>
      <div v-if="lowRatio" class="fields wide-fields"><label>{{ m('Cách lấy Fy, Fu cho dự án này (Fu/Fy dưới 1,08)', 'Fy and Fu for this project (Fu/Fy below 1.08)') }}<select v-model="form.material.ductilityTests"><option :value="false">{{ m('90 % Fy và Fu, A3.1.2', '90 % of Fy and Fu, A3.1.2') }}</option><option :value="true">{{ m('Đủ Fy và Fu, có thí nghiệm độ dẻo A3.2.1 (chỉ xà gồ, dầm tường)', 'Full Fy and Fu with A3.2.1 ductility tests (purlins and girts only)') }}</option></select></label></div>
      <p class="hint">{{ material.status === 'COMPUTED' ? m(`Tính với Fy = ${f(material.Fy, 0)} MPa, Fu = ${f(material.Fu, 0)} MPa (${material.clause}).`, `Design values Fy = ${f(material.Fy, 0)} MPa, Fu = ${f(material.Fu, 0)} MPa (${material.clause}).`) : reasonText(material.reason, locale === 'vi') }}
        {{ m('Giá trị danh nghĩa; hãy sửa theo chứng chỉ thép nếu khác.', 'Nominal values; change them if the mill certificate differs.') }}</p>
    </section>

    <section id="cfs-scheme" class="panel"><h3>04 · {{ m('Sơ đồ tính', 'Beam scheme') }}</h3>
      <div class="choices"><button v-for="[code, label] in schemes" :key="code" type="button" :class="{ active: form.scheme === code }" :aria-pressed="form.scheme === code" @click="changeScheme(code)">{{ label }}</button></div>
      <p v-if="form.scheme === 'CONTINUOUS_LAPPED'" class="hint" role="status">{{ m('Sơ đồ có nối chồng chỉ dùng xà gồ Z.', 'The lapped scheme uses Z sections only.') }}<template v-if="sectionReplaced">{{ ' ' }}{{ m('Tiết diện C hoặc hộp đã được thay bằng Z ở mục 02; hãy kiểm tra lại.', 'C or box sections were replaced by the Z section of part 02; please check it.') }}</template></p>
      <div class="fields"><label v-if="form.scheme !== 'SIMPLE'">{{ m('Số nhịp', 'Number of spans') }}<input type="number" min="2" max="15" :value="form.spans.length" @change="resizeSpans(form, Number($event.target.value))"></label></div>
      <svg v-if="layout" class="layout" viewBox="0 0 1000 110" role="img" :aria-label="m('Sơ đồ dầm: gối, đoạn nối và điểm giằng', 'Beam layout: supports, laps and brace points')">
        <g v-for="(s, i) in layout.spans" :key="`p${i}`" class="pick" @click="focusField(`cfs-brace-${i}`)"><rect :x="s.x1" y="28" :width="s.x2 - s.x1" height="52" fill="transparent" /><path :d="`M${s.x1} 54H${s.x2}`" stroke="#355e86" stroke-width="7" /><text :x="(s.x1 + s.x2) / 2" y="20" text-anchor="middle">{{ i + 1 }}<title>{{ s.label }}</title></text></g>
        <g v-for="o in layout.overhangs" :key="o.side" class="pick" @click="focusField(`cfs-overhang-${o.side}`)"><rect :x="o.x1" y="28" :width="o.x2 - o.x1" height="52" fill="transparent" /><path :d="`M${o.x1} 54H${o.x2}`" stroke="#7f9dba" stroke-width="7" /></g>
        <rect v-for="(l, i) in layout.laps" :key="`l${i}`" class="pick" :x="l.x1" y="44" :width="Math.max(4, l.x2 - l.x1)" height="20" fill="#dea23b" fill-opacity=".65" @click="focusField(`cfs-lap-${i}`)" />
        <g v-for="(x, i) in layout.braces" :key="`b${i}`"><path :d="`M${x} 38V70`" stroke="#14816f" stroke-dasharray="3 3" /><circle :cx="x" cy="38" r="4" fill="#14816f" /></g>
        <g v-for="(x, i) in layout.supports" :key="`s${i}`"><path :d="`M${x} 66l-8 14h16z`" fill="#23395d" /><text :x="x" y="98" text-anchor="middle">{{ i + 1 }}</text></g>
      </svg>
      <p class="hint">{{ m('Vàng: đoạn nối. Xanh lá: điểm giằng ngoài mặt phẳng. Xanh nhạt: đoạn công xôn. Bấm vào nhịp, đoạn nối hoặc công xôn để tới ô nhập.', 'Yellow: laps. Green: out-of-plane brace points. Light blue: overhangs. Click a span, a lap or an overhang to reach its input.') }}</p>
      <h4 id="cfs-spans">{{ m('Nhịp và tiết diện', 'Spans and sections') }}</h4>
      <div class="table-wrap"><table><thead><tr><th>{{ m('Nhịp', 'Span') }}</th><th>{{ m('Chiều dài (mm)', 'Length (mm)') }}</th><th>{{ m('Tiết diện', 'Section') }}</th></tr></thead>
        <tbody><tr v-for="(_, i) in form.spans" :key="i"><td>{{ i + 1 }}</td>
          <td><input v-model.number="form.spans[i]" type="number" min="1" step="any" :aria-label="`${m('Chiều dài nhịp', 'Length of span')} ${i + 1}`"></td>
          <td><select v-model="form.spanSections[i]" :aria-label="`${m('Tiết diện nhịp', 'Section of span')} ${i + 1}`"><option value="">{{ m('Tiết diện đang chọn ở mục 02', 'As chosen in 02') }}</option><option v-if="form.spanSections[i] && !offered.some(r => r.name === form.spanSections[i])" :value="form.spanSections[i]">{{ form.spanSections[i] }} ({{ sections.some(r => r.name === form.spanSections[i]) ? m('không dùng cho nối chồng', 'not for laps') : m('không còn', 'missing') }})</option><optgroup v-for="[label, rows] in sectionGroups" :key="label" :label="label"><option v-for="r in rows" :key="r.name" :value="r.name">{{ r.name }}</option></optgroup></select></td></tr></tbody></table></div>
      <div v-if="form.spans.length > 1" class="line"><label>{{ m('Gán nhanh tiết diện', 'Assign a section') }}<select v-model="wanted"><option value="">{{ m('Tiết diện đang chọn ở mục 02', 'As chosen in 02') }}</option><optgroup v-for="[label, rows] in sectionGroups" :key="label" :label="label"><option v-for="r in rows" :key="r.name" :value="r.name">{{ r.name }}</option></optgroup></select></label>
        <button type="button" @click="assignSection('ALL')">{{ m('Mọi nhịp', 'Every span') }}</button><template v-if="form.spans.length > 2"><button type="button" @click="assignSection('ENDS')">{{ m('Nhịp biên', 'End spans') }}</button><button type="button" @click="assignSection('INNER')">{{ m('Nhịp giữa', 'Inner spans') }}</button></template></div>
      <h4 id="cfs-overhangs">{{ m('Đoạn công xôn (Overhang)', 'Overhangs') }}</h4>
      <div class="table-wrap"><table><thead><tr><th>{{ m('Đầu dầm', 'End') }}</th><th>{{ m('Chiều dài (mm)', 'Length (mm)') }}</th><th>{{ m('Điểm giằng, cách gối biên (mm)', 'Brace points from the end support (mm)') }}</th></tr></thead>
        <tbody><tr v-for="[side, label] in [['left', m('Trái', 'Left')], ['right', m('Phải', 'Right')]]" :key="side"><td>{{ label }}</td>
          <td><input :id="`cfs-overhang-${side}`" v-model.number="form.overhangs[side].length" type="number" min="0" step="any" :aria-label="`${m('Chiều dài công xôn', 'Overhang length')} ${label}`"></td>
          <td><input v-model="form.overhangs[side].braces" type="text" class="wide" :disabled="!(form.overhangs[side].length > 0)" :placeholder="m('không có điểm giằng', 'no brace points')" :aria-label="`${m('Điểm giằng công xôn', 'Overhang brace points')} ${label}`"></td></tr></tbody></table></div>
      <p class="hint">{{ m('0 là không có công xôn. Dùng tiết diện của nhịp biên; tải phủ toàn dầm tự kéo ra hết đoạn này. Đầu tự do không giằng được tính K = 2; nếu có giằng tại đầu mút, nhập vị trí bằng chiều dài đoạn.', '0 means no overhang. It takes the section of the end span, and full-length loads extend over it. An unbraced free end is taken with K = 2; if the end is braced, enter a position equal to the length.') }}</p>
      <template v-if="form.scheme === 'CONTINUOUS_LAPPED'"><h4 id="cfs-laps">{{ m('Đoạn nối chồng', 'Laps') }}</h4>
        <div class="table-wrap"><table><thead><tr><th>{{ m('Gối', 'Support') }}</th><th>{{ m('Nối trái (mm)', 'Lap left (mm)') }}</th><th>{{ m('Nối phải (mm)', 'Lap right (mm)') }}</th><th>{{ m('Tổng (mm)', 'Total (mm)') }}</th></tr></thead>
          <tbody><tr v-for="(lap, i) in form.laps" :key="i"><td>{{ i + 2 }}</td><td><input :id="`cfs-lap-${i}`" v-model.number="lap.left" type="number" min="0" step="any" :aria-label="`${m('Nối trái gối', 'Lap left of support')} ${i + 2}`"></td><td><input v-model.number="lap.right" type="number" min="0" step="any" :aria-label="`${m('Nối phải gối', 'Lap right of support')} ${i + 2}`"></td><td>{{ f((Number(lap.left) || 0) + (Number(lap.right) || 0), 0) }}</td></tr></tbody></table></div>
        <button v-if="form.laps.length > 1" type="button" @click="lapAllSupports">{{ m('Dùng giá trị dòng đầu cho mọi gối', 'Use the first row at every support') }}</button></template>
      <h4 id="cfs-braces">{{ m('Điểm giằng ngoài mặt phẳng', 'Out-of-plane brace points') }}</h4>
      <div class="choices"><button v-for="[id, label] in [['EVEN', m('Chia đều theo mỗi nhịp', 'Even in every span')], ['MANUAL', m('Nhập tay vị trí', 'Enter positions')]]" :key="id" type="button" :class="{ active: form.braceMode === id }" :aria-pressed="form.braceMode === id" @click="setBraceMode(form, id)">{{ label }}</button></div>
      <div class="table-wrap"><table><thead><tr><th>{{ m('Nhịp', 'Span') }}</th><th>{{ m('Số điểm giằng', 'Brace points') }}</th><th>{{ m('Cách gối trái của nhịp (mm)', 'From the left support of the span (mm)') }}</th></tr></thead>
        <tbody><tr v-for="(_, i) in form.spans" :key="i"><td>{{ i + 1 }}</td>
          <td><input v-if="form.braceMode === 'EVEN'" :id="`cfs-brace-${i}`" :value="form.braces[i].count" type="number" min="0" :max="MAX_BRACES" step="1" :aria-label="`${m('Số điểm giằng nhịp', 'Brace points in span')} ${i + 1}`" @input="form.braces[i].count = $event.target.value === '' ? null : Number($event.target.value)"><template v-else>{{ spanBraces(form.braces[i], form.spans[i], 'MANUAL').length }}</template></td>
          <td><input v-if="form.braceMode === 'MANUAL'" :id="`cfs-brace-${i}`" v-model="form.braces[i].positions" type="text" class="wide" :placeholder="m('không có điểm giằng', 'no brace points')" :aria-label="`${m('Vị trí giằng nhịp', 'Brace positions in span')} ${i + 1}`"><template v-else>{{ evenPositions(form.braces[i].count, form.spans[i]).map(v => f(v, 0)).join('; ') || '—' }}</template></td></tr></tbody></table></div>
      <div v-if="form.braceMode === 'EVEN'" class="line"><label class="short">{{ m('Số điểm giằng mỗi nhịp', 'Brace points in every span') }}<input v-model.number="spanCount" type="number" min="0" :max="MAX_BRACES" step="1"></label><button type="button" @click="braceAllSpans">{{ m('Áp dụng cho mọi nhịp', 'Apply to every span') }}</button></div>
      <p v-else class="hint">{{ m('Các vị trí cách nhau bằng dấu phẩy hoặc dấu cách.', 'Separate positions with commas or spaces.') }}</p>
      <h4 id="cfs-supports">{{ m('Giằng cánh và gối', 'Flange bracing and supports') }}</h4>
      <div class="fields"><label v-for="[key, label] in [['topBrace', m('Giằng cánh trên', 'Top flange bracing')], ['bottomBrace', m('Giằng cánh dưới', 'Bottom flange bracing')]]" :key="key">{{ label }}<select v-model="form[key]"><option value="CONTINUOUS">{{ m('Liên tục (tôn)', 'Continuous (sheeting)') }}</option><option value="POINTS">{{ m('Tại các điểm giằng', 'At the brace points') }}</option><option value="SUPPORTS">{{ m('Chỉ tại gối', 'At supports only') }}</option></select></label>
        <label>{{ m('Liên kết tại gối', 'Support detail') }}<select v-model="form.support.webBolted"><option :value="false">{{ m('Cánh tựa lên gối', 'Flange bears on support') }}</option><option :value="true">{{ m('Bu lông bản bụng vào bản mã', 'Web bolted to a cleat') }}</option></select></label>
        <template v-if="!form.support.webBolted"><label>{{ m('Bề rộng gối N (mm)', 'Bearing length N (mm)') }}<input v-model.number="form.support.bearingLength" type="number" min="19" step="any"></label></template></div>
      <label v-if="!form.support.webBolted" class="check"><input v-model="form.support.fastened" type="checkbox">{{ m('Cánh được bắt vào gối', 'Flange fastened to the support') }}</label>
      <label v-if="form.section.type === 'BOX' && (!form.support.webBolted || form.loadItems.some(l => l.type === 'POINT' && l.bearing > 0))" class="check"><input v-model="form.boxAsSingleWebs" type="checkbox">{{ m('Chấp nhận tính bẹp bụng hộp như hai bụng C đơn, hệ số A1.2(c); AISI không có bảng cho hộp', 'Accept box webs as two single C webs with A1.2(c) factors; AISI has no table for boxes') }}</label>
      <label v-if="form.section.type === 'Z' && form.scheme === 'CONTINUOUS_LAPPED' && !form.support.webBolted" class="check"><input v-model="form.nestedZConfirmed" type="checkbox">{{ m('Đoạn nối Z đủ bu lông và tiếp xúc theo H3-3', 'Nested Z laps meet the H3-3 bolting and contact conditions') }}</label>
      <label v-if="form.scheme === 'CONTINUOUS_LAPPED'" class="check"><input v-model="form.lapsBraced" type="checkbox">{{ m('Coi đoạn nối chồng là được giằng; CFS không coi như vậy', 'Treat laps as braced; CFS does not') }}</label>
      <label class="check"><input v-model="form.inflectionPointAsBrace" type="checkbox">{{ m('Coi điểm uốn là điểm giằng (AISI không quy định)', 'Treat inflection points as braces (not addressed by AISI)') }}</label>
      <label class="check"><input v-model="form.cbAuto" type="checkbox">{{ m('Tính Cb theo biểu đồ mô men; nếu không chọn, Cb = 1', 'Compute Cb from the moment diagram; otherwise Cb = 1') }}</label>
    </section>

    <CfsLoadPanel :locale="locale" :form="form" :sections="sections" :f="f" />

    <CfsOptimisePanel :locale="locale" :form="form" :sections="sections" :method="method" :problem="inputProblem" :check-names="checkNames" :f="f" @applied="runApplied" />

    <section id="cfs-results" class="panel"><h3>07 · {{ m('Kết quả và thuyết minh', 'Results and report') }}</h3>
      <div class="actions"><div class="choices"><button v-for="k in ['ASD', 'LRFD']" :key="k" type="button" :class="{ active: method === k }" :aria-pressed="method === k" @click="method = k; showWorst()">{{ k }}</button></div>
        <button type="button" class="primary" @click="run">{{ m('Tính toán', 'Calculate') }}</button></div>
      <template v-if="result">
        <p v-if="verdict" class="verdict" :class="verdict.toLowerCase()" role="status">{{ method }}: {{ verdicts[verdict] }}</p>
        <div v-if="group?.status === 'COMPUTED'" class="unchecked"><strong>{{ m('Kết quả trên chưa bao gồm:', 'The result above does not cover:') }}</strong><ul><li v-for="id in uncheckedItems(result, form)" :key="id">{{ uncheckedText(id, locale === 'vi') }}</li></ul></div>
        <p v-if="group?.status === 'COMPUTED'"><button type="button" @click="showReport = true">{{ m('Xem thuyết minh và lưu PDF', 'Open the report and save as PDF') }}</button></p>
        <CfsBeamReport v-if="showReport" :source="{ form, library: sections, result, method }" :name="projectName" :locale="locale" @close="showReport = false" />
        <ul v-if="problems.length" class="alert"><li v-for="p in problems" :key="p">{{ p }}</li></ul>
        <p v-if="mostCritical" class="critical"><strong>{{ m('Vị trí nguy hiểm nhất', 'Most critical location') }}: {{ place(mostCritical) }}</strong> · {{ checkNames[mostCritical.check] }} · {{ mostCritical.combination }} · {{ m('tỉ số', 'ratio') }} <RatioRing :ratio="mostCritical.ratio" :text="f(mostCritical.ratio, 3)" /></p>
        <div v-if="rows.length" class="table-wrap"><table class="results"><thead><tr><th>{{ m('Kiểm tra', 'Check') }}</th><th>{{ m('Vị trí', 'Location') }}</th><th>{{ m('Tổ hợp', 'Combination') }}</th><th>{{ m('Yêu cầu', 'Required') }}</th><th>{{ m('Khả năng', 'Available') }}</th><th>{{ m('Tỉ số', 'Ratio') }}</th><th>{{ m('Điều khoản', 'Clause') }}</th></tr></thead>
          <tbody><tr v-for="c in rows" :key="c.check" :class="{ over: c.ratio > 1 }"><td>{{ checkNames[c.check] }}<small v-if="states[c.governing]">{{ states[c.governing] }}</small></td><td>{{ place(c) }}</td><td>{{ c.combination }}</td><td>{{ amount(c.check, c.demand) }}</td><td>{{ amount(c.check, c.capacity) }}</td><td><RatioRing :ratio="c.ratio" :text="f(c.ratio, 3)" /></td><td>{{ c.check === 'deflection' ? m('theo dự án', 'project limit') : m(c.clause.replace('Table', 'Bảng'), c.clause) }}</td></tr></tbody></table></div>
        <template v-if="diagram"><label class="run">{{ m('Biểu đồ nội lực của tổ hợp', 'Diagrams for combination') }}<select v-model.number="chosen"><option :value="ENVELOPE">{{ m('Envelope: bao của mọi tổ hợp', 'Envelope of all combinations') }}</option><option v-for="(c, i) in runs" :key="c.id" :value="i">{{ c.id }}{{ worst[c.id] ? ` · ${m('tỉ số', 'ratio')} ${f(worst[c.id].ratio, 3)}` : '' }}</option></select></label>
          <p v-if="critical" class="line here"><span>{{ chosen === ENVELOPE ? m('Nguy hiểm nhất của mọi tổ hợp', 'Most critical of all combinations') : m('Nguy hiểm nhất của tổ hợp này', 'Most critical in this combination') }}: <strong>{{ place(critical) }}</strong>, <template v-if="chosen === ENVELOPE">{{ critical.combination }}, </template>{{ checkNames[critical.check] }}, {{ m('tỉ số', 'ratio') }} <RatioRing :ratio="critical.ratio" :text="f(critical.ratio, 3)" /></span> <button type="button" @click="inspect(critical.metres)">{{ m('Xem design tại đây', 'Show the design here') }}</button></p>
          <p class="hint">{{ m('Click chuột phải trên biểu đồ (hoặc nhấn giữ, hoặc Enter) để xem kết quả design tại vị trí đó.', 'Right-click the diagram (or press and hold, or Enter) for the design results at that place.') }}</p>
          <div class="chart"><ForceDiagram v-bind="diagram" :locale="locale" inspect :critical="critical && { x: critical.metres, label: `${m('Nguy hiểm nhất', 'Most critical')} ${f(critical.ratio, 3)}` }" :pinned="picked ? picked.x / 1000 : null" @inspect="inspect" />
            <div v-if="picked" ref="panel" class="picked" :class="{ right: toTheRight }" role="dialog" :aria-label="m('Kết quả design tại vị trí đã chọn', 'Design results at the chosen place')" @keydown.esc="picked = null">
              <header><strong>{{ picked.support === null ? '' : `${m('Gối', 'Support')} ${picked.support + 1}, ` }}x = {{ f((picked.x - origin) / 1000, 3) }} m</strong><button type="button" class="remove" :aria-label="m('Đóng', 'Close')" @click="picked = null">×</button></header>
              <p>{{ method }} {{ picked.combination ?? m('Envelope: kiểm tra bất lợi nhất trong mọi tổ hợp', 'Envelope: worst of all combinations for each check') }}</p>
              <p v-for="[key, unit, scale] in picked.envelope ? [['M', 'kN·m', 1e6], ['V', 'kN', 1e3]] : []" :key="key"><span v-for="k in ['max', 'min']" :key="k" class="extreme">{{ key }} {{ k }} = {{ f(picked.envelope[key][k].value / scale, 3) }} {{ unit }} <small>({{ picked.envelope[key][k].combination }})</small></span></p>
              <p v-for="(q, i) in picked.envelope ? [] : picked.forces" :key="i">{{ picked.forces.length > 1 ? (q.side === 'left' ? m('Bên trái: ', 'Left: ') : m('Bên phải: ', 'Right: ')) : '' }}M = {{ f(q.M / 1e6, 3) }} kN·m; V = {{ f(q.V / 1e3, 3) }} kN</p>
              <p v-if="picked.lapped" class="hint">{{ m('Trong đoạn nối, từng thanh được kiểm tra với phần nội lực của nó.', 'In a lap each member is checked with its share of the forces.') }}</p>
              <table class="results"><thead><tr><th>{{ m('Kiểm tra', 'Check') }}</th><th>{{ m('Yêu cầu', 'Required') }}</th><th>{{ m('Khả năng', 'Available') }}</th><th>{{ m('Tỉ số', 'Ratio') }}</th></tr></thead>
                <tbody><tr v-for="c in picked.checks" :key="c.check" :class="{ over: c.ratio > 1 }"><td>{{ checkNames[c.check] }}<small v-if="picked.envelope">{{ c.combination }}</small><small>{{ detail(c) }}</small></td><td>{{ amount(c.check, c.demand) }}</td><td>{{ amount(c.check, c.capacity) }}</td><td><RatioRing :ratio="c.ratio" :text="f(c.ratio, 3)" /></td></tr></tbody></table>
              <p v-for="c in picked.notComputed" :key="c.reason" class="alert">{{ checkNames[c.check] }}: {{ reasonText(c.reason, locale === 'vi') }}</p>
            </div></div>
          <small>{{ m('M dương vẽ xuống. Nội suy tuyến tính giữa các điểm tính.', 'Positive M plots downward. Values between analysis stations are linearly interpolated.') }}</small></template>
        <ul v-if="group?.notes?.length" class="hint"><li v-for="n in group.notes" :key="n">{{ reasonText(n, locale === 'vi') }}</li></ul>
      </template>
      <p v-else class="hint">{{ m('Bấm Tính toán để xem kết quả. Sửa số liệu sẽ xóa kết quả cũ.', 'Press Calculate to see results. Editing an input clears the previous results.') }}</p>
    </section>
  </div>
  </div>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.cfs-page{display:grid;grid-template-columns:240px minmax(0,1fr);gap:20px;align-items:start;margin-top:16px;color:#23395d}.cfs-beam{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}.target{min-width:0;scroll-margin-top:20px}
.outline{position:sticky;top:20px;max-height:calc(100vh - 40px);overflow-y:auto;padding:14px 10px;border:1px solid var(--surface-border);border-radius:10px;background:var(--navigation-bg)}.outline h3{margin:0 0 10px;padding:0 8px;font-size:16px}
.outline nav button{display:flex;gap:8px;width:100%;padding:8px;border:0!important;background:transparent;font-size:15px;line-height:1.4;text-align:left}.outline nav button:hover{background:#dfe9f2}.outline nav button.current{background:#23395d;color:#fff}.index{flex:0 0 24px;font-weight:700;font-variant-numeric:tabular-nums}
.outline nav .leaf{width:calc(100% - 19px);margin-left:19px;padding:5px 8px 5px 13px;border-left:1px solid #b9c5d3!important;border-radius:0 6px 6px 0;color:var(--muted-ink);font-size:14px}.outline>.primary{width:100%;margin-top:10px}.outline small{display:block;margin-top:10px;padding:0 8px;color:var(--muted-ink);font-size:13px}.outline .verdict{margin:10px 0 0;font-size:15px}
.scope{margin:0;padding:12px 14px;border-left:3px solid #b0673a;background:var(--workspace-bg);font-size:15px;line-height:1.6}
.layout{width:100%;margin-top:10px;font-size:14px}.layout text{fill:#23395d}.pick{cursor:pointer}.results td{font-variant-numeric:tabular-nums}.results small{display:block;color:var(--muted-ink)}.over strong{color:#b3261e}
.actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.verdict{display:inline-block;margin:16px 0 4px;padding:7px 14px;border-radius:7px;font-weight:700}.verdict.pass{background:#dcefe2;color:#1d5b34}.verdict.fail{background:#f8dcd9;color:#8f1d16}.verdict.incomplete{background:#f6ead0;color:#6b4b07}
.unchecked{margin:12px 0;padding:10px 14px;border-left:3px solid #b0673a;font-size:15px;line-height:1.6}.unchecked ul{margin:4px 0 0;padding-left:20px}
.run{max-width:460px;margin-top:14px}.extreme{display:block}.here{align-items:center;font-size:15px}.critical{margin:12px 0;padding:10px 14px;border-left:3px solid #b3261e;background:var(--workspace-bg);font-size:15px;line-height:1.6}
.chart{position:relative}.picked{position:absolute;z-index:2;top:48px;left:12px;width:min(560px,calc(50% + 20px));max-height:calc(100% - 60px);overflow:auto;padding:12px 14px;border:1px solid #14816f;border-radius:10px;background:#fff;box-shadow:0 8px 24px rgb(35 57 93 / 22%);font-size:14px}.picked.right{left:auto;right:12px}.picked header{display:flex;justify-content:space-between;align-items:center;font-size:16px}.picked p{margin:4px 0}.picked table{width:100%;min-width:0;margin-top:8px}.picked :is(td,th){padding:5px 6px;font-size:14px}
@media(max-width:900px){.picked{position:static;width:auto;max-height:none;margin-top:10px}}
@media(max-width:1030px){.cfs-page{grid-template-columns:minmax(0,1fr)}.outline{position:static;max-height:none}.outline .leaf{display:none}.outline nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.outline nav{grid-template-columns:minmax(0,1fr)}}
</style>
