<script setup>
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import CfsBeamReport from './CfsBeamReport.vue'
import WindFigure3d from './WindFigure3d.vue'
import WindSapLoads from './WindSapLoads.vue'
import WindVietnamBasis from './WindVietnamBasis.vue'
import ItemBar from './ItemBar.vue'
import RichText from './RichText.vue'
import { CALCULATORS, SAP_NONE, compute, fieldsOf, forEdition, hasSapLoads, switchEdition, toInput, visible } from '../../../../standards/wind/index.mjs'
import { buildWindReport, checkTable, figureOf, formats, modelsOf, parameterTable, say as pick } from '../wind/report.js'
import { makeProject, openProject, parseProject, readProjects, writeProjects } from '../wind/projects.js'
import { initialForm, initialSap, initialVietnam, keepForm, keepSap, keepVietnam } from '../wind/site-data.js'
import { placeOf } from '../wind/vietnam-places.js'
import { moduleHref } from '../modules.js'
import { documentsOf } from '../projects/documents.js'
import { SLOTS, basisOf, differences, slotsOf, windInput } from '../projects/wind-input.js'

/** One page for every calculator of standards/wind: inputs, results and report follow the calculator's description. */
const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, default: null }, calculator: { type: String, required: true } })
const base = CALCULATORS[props.calculator]
const vi = computed(() => props.locale === 'vi')
const m = (a, b) => (vi.value ? a : b)
const say = value => pick(value, vi.value)
const form = reactive(initialForm(props.user, base)); const calculator = computed(() => forEdition(base, form.edition))
const projectName = ref(''); const message = ref(''); const problem = ref(''); const showReport = ref(false)
watch(form, () => keepForm(props.user, base, form), { deep: true })
const vietnam = reactive(initialVietnam(props.user))
let typed = { V: form.V, exposure: form.exposure }
watch(vietnam, () => keepVietnam(props.user, vietnam), { deep: true })
watch(() => vietnam.on, on => { if (on) typed = { V: form.V, exposure: form.exposure }; else if (form.V === null) Object.assign(form, typed) }, { flush: 'sync' })
const sapOffered = hasSapLoads(base.id); const sapShown = sapOffered || Object.hasOwn(SAP_NONE, base.id); const sap = reactive(initialSap(props.user, base.id))
watch(sap, () => keepSap(props.user, base.id, sap), { deep: true })
/** The wind speed of section 02 follows the edition of the pressures, and the other way round where this calculator has that edition. */
function setEdition(edition) { if (!base.editions.includes(edition)) return; Object.assign(form, switchEdition(base, form, edition)); vietnam.edition = edition }
if (!vietnam.on && base.editions.length > 1) vietnam.edition = form.edition
const locked = key => vietnam.on && (key === 'V' || key === 'exposure')

const result = computed(() => compute(calculator.value, form))
const done = computed(() => result.value.status === 'COMPUTED')
const show = computed(() => formats(props.locale))
const figure = computed(() => (done.value ? figureOf(calculator.value, form, result.value, props.locale) : null))
const models = shallowRef(null)
watch([result, () => props.locale], () => { if (done.value) models.value = modelsOf(calculator.value, form, result.value, props.locale) }, { immediate: true })
const blocks = computed(() => (done.value ? result.value.blocks.map(b => ({ title: say(b.title), tables: b.items.filter(k => k.kind === 'table').map(show.value.table), lines: b.items.filter(k => k.kind !== 'table').map(k => (k.kind === 'text' ? { text: say(k.text) } : show.value.line(k))) })) : []))
const summary = computed(() => (done.value ? [['wm-parameters', m('Thông số tính được', 'Derived parameters'), parameterTable(result.value, props.locale)], ['wm-checks', m('Kiểm tra điều kiện áp dụng', 'Conditions of use'), checkTable(result.value, props.locale)]].filter(k => k[2]) : []))
const missing = key => result.value.status === 'INPUT_REQUIRED' && result.value.missing.includes(key)
const missingText = computed(() => fieldsOf(calculator.value).filter(f => missing(f.key)).map(f => say(f.label)).join('; '))
const number = value => (value === '' ? null : Number(value))
const plain = text => text.replace(/[_^]\{([^}]*)\}/g, '$1')

const projects = ref(readProjects(localStorage, props.user, base))
function store(rows, text) { try { writeProjects(localStorage, props.user, base, rows); projects.value = rows; message.value = text; problem.value = '' } catch { problem.value = m('Trình duyệt không cho lưu dữ liệu. Hãy tải tệp về máy.', 'The browser refused to store the data. Download the file instead.') } }
const current = () => makeProject({ calculator: base, name: projectName.value, form, vietnam, ...(sapOffered && { sap }), savedAt: new Date().toISOString() })
function save() {
  const p = current()
  if (!p.name) { problem.value = m('Hãy nhập tên dự án.', 'Enter a project name.'); return }
  if (projects.value.some(r => r.name === p.name) && !window.confirm(m(`Ghi đè ${p.name}?`, `Replace ${p.name}?`))) return
  store([p, ...projects.value.filter(r => r.name !== p.name)], m(`Đã lưu ${p.name}.`, `Saved ${p.name}.`))
}
function use(p) {
  if (!p) { problem.value = m('Không đọc được dự án này, hoặc tệp thuộc module gió khác.', 'This project cannot be read, or it belongs to another wind module.'); return }
  Object.assign(form, p.form); Object.assign(vietnam, p.vietnam); if (p.sap) Object.assign(sap, p.sap); projectName.value = p.name; problem.value = ''; message.value = m(`Đã mở ${p.name}.`, `Opened ${p.name}.`)
}
function remove(row) { if (window.confirm(m(`Xóa ${row.name}?`, `Delete ${row.name}?`))) store(projects.value.filter(r => r !== row), m(`Đã xóa ${row.name}.`, `Deleted ${row.name}.`)) }
function download() {
  const p = current(); const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' }))
  link.download = `${(p.name || base.id).replace(/[\\/:*?"<>|]+/g, '-')}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
async function pickFile(event) { const [file] = event.target.files; event.target.value = ''; if (file) use(file.size > 2e6 ? null : parseProject(base, await file.text())) }

/** Sections with at least one visible field. */
const sections = computed(() => calculator.value.sections.filter(s => s.fields.some(f => visible(f, form))))
const index = i => String(i + 1).padStart(2, '0')
const outline = computed(() => [['wm-project', m('Dự án', 'Project')], ['wm-vietnam', m('Quy đổi gió QCVN 02:2022', 'QCVN 02:2022 wind')], ...sections.value.map((s, i) => [`wm-s${i}`, say(s.title)]), ...summary.value.map(([id, title]) => [id, title]), ['wm-results', m('Kết quả chính', 'Main results')], ...blocks.value.map((b, i) => [`wm-b${i}`, b.title]), ...(sapShown ? [['wm-sap', m('Tải nhập SAP2000', 'SAP2000 loads')]] : [])])
const goTo = id => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
const view = reactive({})
const report = { calculator: base, form, view, vietnam, sap, get place() { return placeOf(vietnam.place) } }

// Work for a project item: its values fill the form, and the result is stored with it.
const context = shallowRef(null)
const given = computed(() => (context.value ? windInput(calculator.value, context.value.project.data, context.value.item.data) : null))
const slots = computed(() => { const own = slotsOf(context.value?.item.data ?? {}); return own.filter(k => (k === 'mwfrs') === (calculator.value.group !== 'cladding')).map(k => [k, SLOTS[k]]) })
const labelOf = key => { const f = fieldsOf(calculator.value).find(k => k.key === key); return f ? plain(say(f.label)) : key }
const NEEDED = { V: ['vận tốc gió (chọn khu vực gió ở dự án)', 'the wind speed (choose the wind area of the project)'], W: ['chiều rộng nhà', 'the width'], D: ['chiều dài nhà', 'the length'], slope: ['độ dốc mái', 'the roof slope'], he: ['chiều cao mép mái', 'the eave height'], exposure: ['dạng địa hình', 'the exposure'] }
const unset = computed(() => (given.value?.missing ?? []).map(k => (NEEDED[k] ? say(NEEDED[k]) : labelOf(k))))
const unlike = computed(() => (given.value ? differences(basisOf(given.value.form, form), given.value.form).map(d => ({ ...d, label: labelOf(d.key) })) : []))
function applyItem() { if (!given.value) return; Object.assign(vietnam, given.value.vietnam); setEdition(vietnam.edition); Object.assign(form, given.value.form) }
function openRecord(record) { const p = openProject(base, record.payload.project); if (p) use(p); else problem.value = m('Không đọc được bản đã lưu.', 'The stored result cannot be read.') }
function snapshot() {
  const summary = locale => { const f = formats(locale); return result.value.main.slice(0, 8).map(k => [plain(f.words(k.label)), f.value(k.value, k.unit)]) }
  return { title: say(calculator.value.title).replace(/[_^]\{([^}]*)\}/g, '$1').slice(0, 200), meta: { titles: calculator.value.title.map(plain), basis: basisOf(given.value.form, form), summary: { vi: summary('vi'), en: summary('en') } }, payload: { project: current(), report: documentsOf(buildWindReport, report) } }
}
</script>

<template>
  <section class="wm-page" :data-wind-module="calculator.id">
    <aside class="outline" :aria-label="m('Mục lục tính toán', 'Calculation outline')">
      <h3><RichText :value="say(calculator.title)" /></h3>
      <nav><button v-for="([id, label], i) in outline" :key="id" type="button" @click="goTo(id)"><span class="index">{{ index(i) }}</span><RichText :value="label" /></button></nav>
      <button type="button" class="primary" :disabled="!done" @click="showReport = true">{{ m('Thuyết minh, PDF', 'Report, PDF') }}</button>
      <a :href="moduleHref('loads/wind')">← {{ m('Loại công trình', 'Building types') }}</a>
    </aside>

    <div class="content">
      <h2 class="title"><RichText :value="say(calculator.title)" /></h2>
      <div class="editions" role="group" :aria-label="m('Phiên bản tiêu chuẩn', 'Edition of the standard')"><button v-for="e in base.editions" :key="e" type="button" :aria-pressed="form.edition === e" :data-edition="e" @click="setEdition(e)">ASCE {{ e }}</button><span v-if="base.editions.length === 1" class="hint">{{ m('Phương pháp này hiện chỉ có theo ASCE 7-10.', 'This method is available for ASCE 7-10 only.') }}</span></div>
      <p class="scope">{{ say(calculator.scope) }}<br>{{ say(calculator.basis) }}</p>
      <p v-if="problem" class="alert" role="alert">{{ problem }}</p><p v-if="message" class="hint" role="status">{{ message }}</p>

      <ItemBar :locale="locale" kind="wind" :module="`loads/wind/${calculator.id}`" :slots="slots" :ready="done" :snapshot="snapshot" :differences="unlike" :missing="unset" @context="context = $event" @apply="applyItem" @open="openRecord" />
      <section id="wm-project" class="panel"><h3>01 · {{ m('Dự án', 'Project') }}</h3>
        <div class="line"><label>{{ m('Tên dự án', 'Project name') }}<input v-model="projectName" type="text" maxlength="120"></label>
          <button type="button" @click="save">{{ m('Lưu', 'Save') }}</button><button type="button" @click="download">{{ m('Tải tệp về máy', 'Download file') }}</button>
          <label class="file">{{ m('Mở tệp dự án', 'Open project file') }}<input type="file" accept=".json,application/json" @change="pickFile"></label></div>
        <ul v-if="projects.length" class="saved"><li v-for="row in projects" :key="row.name"><button type="button" @click="use(openProject(base, row))">{{ row.name }}</button><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${row.name}`" @click="remove(row)">×</button></li></ul>
        <p class="hint">{{ m('Lưu trên trình duyệt này, theo tài khoản.', 'Stored in this browser, per account.') }}</p></section>

      <WindVietnamBasis id="wm-vietnam" :locale="locale" :form="vietnam" number="02" :edition="form.edition" @apply="Object.assign(form, $event)" @edition="setEdition" />

      <section v-for="(s, i) in sections" :id="`wm-s${i}`" :key="i" class="panel"><h3>{{ index(i + 2) }} · {{ say(s.title) }}</h3>
        <div class="fields"><template v-for="f in s.fields" :key="f.key"><label v-if="f.kind !== 'check' && visible(f, form)" :class="{ wide: f.kind === 'select' }"><RichText :value="say(f.label)" />
          <select v-if="f.kind === 'select'" v-model="form[f.key]" :disabled="locked(f.key)" :data-field="f.key" :aria-invalid="missing(f.key)"><option v-for="o in f.options" :key="o[0]" :value="o[0]">{{ plain(m(o[1], o[2])) }}</option></select>
          <input v-else :value="form[f.key]" type="number" step="any" :disabled="locked(f.key)" :data-field="f.key" :aria-invalid="missing(f.key)" @input="form[f.key] = number($event.target.value)"></label></template></div>
        <p v-if="s.fields.some(f => f.key === 'V')" class="hint"><template v-if="vietnam.on">{{ m('V và dạng địa hình lấy từ mục 02. Bỏ chọn ở đó để nhập tay.', 'V and the exposure come from section 02. Clear it there to type them.') }}</template><a v-else :href="moduleHref('loads/wind/speed-conversion')">{{ m('Quy đổi V từ QCVN 02:2022 hoặc cơ sở khác', 'Convert V from QCVN 02:2022 or another basis') }} →</a></p>
        <template v-for="f in s.fields" :key="f.key"><label v-if="f.kind === 'check' && visible(f, form)" class="check"><input v-model="form[f.key]" type="checkbox" :data-field="f.key"><RichText :value="say(f.label)" /></label></template>
        <WindFigure3d v-if="i === 0 && models" class="model" :models="models" :view="view" :locale="locale" :stale="!done" /></section>

      <section v-if="figure" class="panel"><figure><svg :viewBox="`0 0 ${figure.width} ${figure.height}`" role="img" :aria-label="plain(figure.title)"><component :is="tag" v-for="([tag, attributes, content], k) in figure.shapes" :key="k" v-bind="attributes">{{ content }}</component></svg><figcaption><RichText :value="figure.title" /></figcaption></figure></section>

      <section v-for="([id, title, t], i) in summary" :id="id" :key="id" class="panel"><h3>{{ index(sections.length + 2 + i) }} · {{ title }}</h3>
        <div class="table-wrap"><table class="results"><thead><tr><th v-for="h in t.head" :key="h">{{ h }}</th></tr></thead><tbody><tr v-for="(row, q) in t.rows" :key="q"><td v-for="(c, z) in row" :key="z"><RichText :value="c" /></td></tr></tbody></table></div></section>

      <section id="wm-results" class="panel"><h3>{{ index(sections.length + summary.length + 2) }} · {{ m('Kết quả chính', 'Main results') }}</h3>
        <p v-if="result.status === 'INPUT_REQUIRED'" class="alert" role="alert">{{ m('Còn thiếu hoặc sai số liệu', 'Missing or invalid input') }}: <RichText :value="missingText" />.</p>
        <p v-else-if="!done" class="alert" role="alert">{{ m('Chưa tính được', 'Not calculated') }}: <RichText :value="say(result.reason)" /></p>
        <template v-else>
          <dl class="main"><div v-for="(k, i) in result.main" :key="i"><dt><RichText :value="show.words(k.label)" /></dt><dd>{{ show.value(k.value, k.unit) }}</dd></div></dl>
          <ul class="hint"><li v-for="note in result.notes" :key="note[1]"><RichText :value="say(note)" /></li></ul>
          <button type="button" class="primary" @click="showReport = true">{{ m('Thuyết minh, PDF', 'Report, PDF') }}</button>
        </template></section>

      <section v-for="(b, i) in blocks" :id="`wm-b${i}`" :key="i" class="panel"><h3>{{ index(sections.length + summary.length + 3 + i) }} · <RichText :value="b.title" /></h3>
        <div v-for="(t, k) in b.tables" :key="k" class="table-wrap"><h4><RichText :value="t.title" /><small v-if="t.clause"> · {{ t.clause }}</small></h4><table class="results"><thead><tr><th v-for="(h, q) in t.head" :key="q"><RichText :value="h" /></th></tr></thead><tbody><tr v-for="(row, q) in t.rows" :key="q"><td v-for="(c, z) in row" :key="z"><RichText :value="c" /></td></tr></tbody></table></div>
        <details v-if="b.lines.length" :open="!b.tables.length"><summary>{{ m('Công thức và thế số', 'Formulas and numbers') }}</summary><div v-for="(s, k) in b.lines" :key="k" class="step" :class="{ plain: s.text }"><RichText v-if="s.text" :value="s.text" /><template v-else><RichText :value="s.label" /><span><RichText :value="s.formula" /><small><RichText :value="s.numbers" /></small></span><RichText :value="s.value" /><RichText :value="s.clause" /></template></div></details></section>

      <WindSapLoads v-if="sapShown" id="wm-sap" :locale="locale" :form="sap" :calculator="calculator" :input="toInput(calculator, form)" :result="done ? result : null" :name="projectName" :number="index(sections.length + summary.length + 3 + blocks.length)" />
    </div>
    <CfsBeamReport v-if="showReport && done" :source="report" :build="buildWindReport" :locale="locale" :name="projectName" @close="showReport = false" />
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.wm-page{display:grid;grid-template-columns:250px minmax(0,1fr);gap:20px;align-items:start;margin-top:16px;color:#23395d}.content{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}.content>p{margin:0}.title{margin:0;font-size:21px}
.outline{position:sticky;top:20px;max-height:calc(100vh - 40px);overflow-y:auto;padding:14px 10px;border:1px solid var(--surface-border);border-radius:10px;background:var(--navigation-bg)}.outline h3{margin:0 0 10px;padding:0 8px;font-size:16px}
.outline nav button{display:flex;gap:8px;width:100%;padding:7px 8px;border:0;background:transparent;font-size:15px;line-height:1.4;text-align:left}.outline nav button:hover{background:#dfe9f2}.index{flex:0 0 24px;font-weight:700;font-variant-numeric:tabular-nums}.outline>.primary{width:100%;margin-top:10px}.outline a{display:block;margin-top:12px;padding:0 8px;color:#355e86;font-size:14px}
.editions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.editions button[aria-pressed=true]{background:#23395d;color:#fff;border-color:#23395d}.scope{padding:12px 14px;border-left:3px solid #b0673a;background:var(--workspace-bg);font-size:15px;line-height:1.6}.file input{font-size:14px}.saved{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;padding:0;list-style:none}.saved li{display:flex;gap:3px}input[aria-invalid=true],select[aria-invalid=true]{border-color:#b3261e!important}
@media(min-width:601px){.fields .wide{grid-column:span 2}}.model{margin-top:14px;padding-top:14px;border-top:1px solid var(--surface-border)}figure{margin:0}figure svg{display:block;width:100%;height:auto}figcaption{color:var(--muted-ink);font-size:13px;text-align:center}.panel{scroll-margin-top:16px}
.main{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin:0 0 12px}.main div{padding:10px 12px;border-radius:8px;background:var(--soft-bg)}.main dt{font-size:14px;line-height:1.4}.main dd{margin:4px 0 0;font-size:19px;font-weight:700;font-variant-numeric:tabular-nums}
.table-wrap h4{margin:12px 0 6px;font-size:15px}.table-wrap small{color:var(--muted-ink);font-weight:400}.results td{font-variant-numeric:tabular-nums}details{margin-top:12px}summary{padding:6px 0;font-weight:600;cursor:pointer}
.step{display:grid;grid-template-columns:150px minmax(0,1fr) 120px 150px;gap:10px;padding:6px 0;border-bottom:1px dotted #c6d0db;overflow-wrap:anywhere}.step.plain{grid-template-columns:minmax(0,1fr)}.step small{display:block;color:var(--muted-ink)}.step>span:nth-child(3){font-weight:600}.step:not(.plain)>span:last-child{color:var(--muted-ink);font-size:13px}
@media(max-width:1030px){.wm-page{grid-template-columns:minmax(0,1fr)}.outline{position:static;max-height:none}.outline nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.step{grid-template-columns:110px minmax(0,1fr)}}
</style>
