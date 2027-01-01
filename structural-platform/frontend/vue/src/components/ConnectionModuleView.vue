<script setup>
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import CfsBeamReport from './CfsBeamReport.vue'
import ItemBar from './ItemBar.vue'
import MaterialSelect from './MaterialSelect.vue'
import RichText from './RichText.vue'
import WindFigure3d from './WindFigure3d.vue'
import { CALCULATORS } from '../../../../steel-connections/modules/index.mjs'
import { compute, defaults, fieldsOf, read, write } from '../../../../steel-connections/modules/base.mjs'
import { autosize, sizable } from '../../../../steel-connections/modules/autosize.mjs'
import { applies, bandProblem, choose as fillFrom, pickersIn, ryProblem, usualChoices } from '../../../../steel-connections/modules/library.mjs'
import { draw } from '../../../../steel-connections/modules/models3d.mjs'
import { DETAILS_TITLE, ENVELOPE_CASES, buildModuleReport, detailsOf, envelopeCases, figureOf, formats, groupText, groupsOf, loadsOf, modelsOf, say as pick, visible } from '../connections/module-report.js'
import { makeProject, newCase, openProject, parseProject, readProjects, writeProjects } from '../connections/module-projects.js'
import { moduleHref } from '../modules.js'
import ConnectionHeading from './ConnectionHeading.vue'
import RatioRing from './RatioRing.vue'
import ReportLines from './ReportLines.vue'
import { CONNECTION_TYPES, nameOf } from '../connections/catalog.js'
import { saveMenu } from '../connections/menu-state.js'
import { WORKSPACE, takeOpen } from '../sap/handoff.js'
import { calcRecord } from '../projects/calc-record.js'
import { itemBook } from '../projects/item-sap.js'
import { latest } from '../projects/records.js'
import { takesOneFrame } from '../sap/member-forces.js'
import SapExcelForces from './SapExcelForces.vue'
import SapJointForces from './SapJointForces.vue'

/** One page for every calculator of steel-connections/modules: inputs, results and report follow the calculator's description. */
const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, required: true }, connection: { type: String, required: true } })
const calculator = CALCULATORS[props.connection]
// Going back, by the link or the browser, returns to the connection list and this connection's group.
saveMenu({ tab: 'connection', group: CONNECTION_TYPES.find(c => c.id === calculator.id)?.group })
const vi = computed(() => props.locale === 'vi')
const m = (a, b) => (vi.value ? a : b)
const say = value => pick(value, vi.value)
const initial = defaults(calculator); const form = reactive({ ...initial, library: usualChoices(calculator, initial) })
const projectName = ref(''); const message = ref(''); const problem = ref(''); const showReport = ref(false); const opened = ref('')

const result = computed(() => compute(calculator, form))
const done = computed(() => result.value.status === 'COMPUTED')
const show = computed(() => formats(props.locale))
const figure = computed(() => { try { return done.value ? figureOf(calculator, form, result.value, props.locale) : null } catch { return null } })
// The 3D model keeps the last valid input while a field is being edited; its view is shared with the report.
const models = shallowRef(null); const view = reactive({}); const figureMode = ref('2d')
let lastValid = null // copy of the last valid input, so a change of language redraws the model even while a field is empty
watch([result, () => props.locale], () => { if (done.value) lastValid = JSON.parse(JSON.stringify(form)); if (lastValid) try { models.value = modelsOf(calculator, lastValid, props.locale) } catch { models.value = null } }, { immediate: true })
const groups = computed(() => (done.value ? groupsOf(result.value).map(id => ({ id, checks: result.value.checks.filter(k => k.group === id) })) : []))
const details = computed(() => { try { return done.value ? detailsOf(calculator, form, result.value, props.locale) : null } catch { return null } })
const badDetail = computed(() => (done.value ? result.value.detail.filter(d => d.status === 'FAIL') : []))
const missing = key => !done.value && result.value.missing.includes(key)
const names = Object.fromEntries(calculator.sections.flatMap(s => s.fields.map(f => [f.key, [`${s.title[0]}, ${f.label[0]}`, `${s.title[1]}, ${f.label[1]}`]])))
const missingText = computed(() => (done.value ? [] : result.value.missing.map(k => (k === 'cases' ? m('nội lực', 'forces') : say(names[k]) || k))))
const verdict = computed(() => ({ PASS: m('Đạt', 'OK'), FAIL: m('Không đạt', 'Not OK'), REVIEW: m('Chưa đủ, có mục cần kiểm tra riêng', 'Incomplete, some items need a separate check') })[result.value.verdict])
const state = s => ({ PASS: m('đạt', 'OK'), FAIL: m('không đạt', 'not OK'), REVIEW: m('kiểm tra riêng', 'check separately') })[s]
const number = value => (value === '' ? null : Number(value))
const chosen = (field, raw) => field.options.find(o => String(o[0]) === raw)[0]
// A choice from a library also fills the fields it governs; they stay editable.
function choose(field, raw) { const v = chosen(field, raw); write(form, field.key, v); for (const [k, x] of Object.entries(field.fill?.(v) ?? {})) write(form, k, x) }

// ---- library and automatic sizing ----
const proposal = ref(null)
const canSize = sizable(calculator).length > 0
const libraryOf = calculator.sections.map(s => pickersIn(s, calculator))
// A choice stays in the form, and so in the saved project and the report, until one of its values is edited.
const pickers = i => libraryOf[i].filter(p => applies(p, form))
const currentOf = p => Object.fromEntries(Object.entries(p.targets).map(([property, k]) => [property, read(form, k)]))
const bands = i => pickers(i).map(p => ({ p, ...bandProblem(form, p) })).filter(b => b.item)
const unlisted = i => pickers(i).map(p => ({ p, item: ryProblem(form, p) })).filter(r => r.item)
const size = () => { proposal.value = autosize(calculator, JSON.parse(JSON.stringify(form))) }
const cell = (key, v) => { const f = fieldsOf(calculator).find(k => k.key === key); const o = f.options?.find(k => k[0] === v); return o ? o[vi.value ? 1 : 2] : show.value.free(v) }
function applySize() { for (const c of proposal.value.changes) write(form, c.key, c.to); proposal.value = null; message.value = m('Đã áp dụng kích thước đề xuất.', 'The proposed sizes were applied.') }
watch([form, () => props.locale], () => { proposal.value = null }, { deep: true })

// ---- projects ----
const projects = ref(readProjects(localStorage, props.user, calculator))
function store(rows, text) { try { writeProjects(localStorage, props.user, calculator, rows); projects.value = rows; message.value = text; problem.value = '' } catch { problem.value = m('Trình duyệt không cho lưu dữ liệu. Hãy tải tệp về máy.', 'The browser refused to store the data. Download the file instead.') } }
const current = () => makeProject({ calculator, name: projectName.value, form, savedAt: new Date().toISOString() })
function save() {
  const p = current()
  if (!p.name) { problem.value = m('Hãy nhập tên dự án.', 'Enter a project name.'); return }
  if (projects.value.some(r => r.name === p.name) && !window.confirm(m(`Ghi đè ${p.name}?`, `Replace ${p.name}?`))) return
  store([p, ...projects.value.filter(r => r.name !== p.name)], m(`Đã lưu ${p.name}.`, `Saved ${p.name}.`))
}
function use(p) {
  if (!p) { problem.value = m('Không đọc được dự án này, hoặc tệp thuộc loại liên kết khác.', 'This project cannot be read, or it belongs to another connection type.'); return }
  Object.assign(form, p.form); projectName.value = p.name; problem.value = ''; message.value = m(`Đã mở ${p.name}.`, `Opened ${p.name}.`)
}
const asked = takeOpen(); const fromSap = projects.value.find(r => r.name === asked); if (fromSap) use(openProject(calculator, fromSap))
function remove(row) { if (window.confirm(m(`Xóa ${row.name}?`, `Delete ${row.name}?`))) store(projects.value.filter(r => r !== row), m(`Đã xóa ${row.name}.`, `Deleted ${row.name}.`)) }
function download() {
  const p = current(); const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' }))
  link.download = `${(p.name || calculator.id).replace(/[\\/:*?"<>|]+/g, '-')}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
async function pickFile(event) { const [file] = event.target.files; event.target.value = ''; if (file) use(file.size > 2e6 ? null : parseProject(calculator, await file.text())) }

// Sections with a visible field; a joint shows the sections of the chosen connections only.
const parts = computed(() => calculator.sections.map((s, i) => ({ s, i })).filter(({ s }) => s.fields.some(f => visible(f, form))))
const index = i => String(i + 1).padStart(2, '0')
const outline = computed(() => [['cm-project', m('Dự án', 'Project')], ...parts.value.map(({ s, i }) => [`cm-s${i}`, say(s.title)]), ['cm-loads', m('Nội lực', 'Forces')], ['cm-results', m('Kết quả', 'Results')], ...(details.value ? [['cm-details', m('Cốt thép quanh neo', 'Bars around anchors')]] : [])])
const goTo = id => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
const report = { calculator, form, view, method: 'LRFD' }
// The import of SAP2000 forces: one member end, or every member of a joint.
const excelPanel = takesOneFrame(calculator) ? SapExcelForces : calculator.id === 'beam_column_joint' ? SapJointForces : null; const excelOpen = ref(Boolean(itemBook.value)); watch(itemBook, found => { if (found) excelOpen.value = true })
// Forces from a SAP2000 Excel export replace the rows of the table; they stay editable.
function useForces({ cases, text }) { form.cases = cases; sapRead.value = itemBook.value?.revision ?? null; message.value = text; problem.value = '' }
// Work for a project item: the calculation is stored under its name, with the SAP2000 read its forces come from.
const context = shallowRef(null); const sapRead = ref(null)
function openRecord(record) { const p = openProject(calculator, record.payload.project); use(p); if (p) sapRead.value = record.meta.basis?.sap ?? null }
function snapshot() {
  const sap = sapRead.value ?? (fromSap ? latest(context.value.records, 'sap', 'model')?.revision : null)
  return calcRecord({ name: projectName.value, titles: nameOf(calculator.id), ratio: result.value.governing.ratio, verdict: result.value.verdict, basis: sap ? { sap } : {}, project: current(), build: buildModuleReport, source: { ...report, method: form.method } })
}
const hasChecks = fields => fields.some(f => f.kind === 'check' && visible(f, form))
</script>

<template>
  <section class="cm-page" :data-connection-module="calculator.id">
    <aside class="outline" :aria-label="m('Mục lục thiết kế', 'Design outline')">
      <h3>{{ say(nameOf(calculator.id)) }}</h3>
      <nav><button v-for="([id, label], i) in outline" :key="id" type="button" @click="goTo(id)"><span class="index">{{ index(i) }}</span><RichText :value="label" /></button></nav>
      <p v-if="done" class="verdict" :class="result.verdict.toLowerCase()">{{ verdict }}<small>{{ m('Tỉ số lớn nhất', 'Largest ratio') }} <RatioRing :ratio="result.governing.ratio" :text="show.n(result.governing.ratio, 3)" /></small></p>
      <button type="button" class="primary" :disabled="!done" @click="showReport = true">{{ m('Thuyết minh, PDF', 'Report, PDF') }}</button>
      <a v-if="fromSap" :href="moduleHref(WORKSPACE)" data-back-sap>← {{ m('Cửa sổ SAP2000 (lưu trước khi quay lại)', 'SAP2000 workspace (save first)') }}</a>
      <a :href="moduleHref('steel')">← {{ m('Danh sách liên kết', 'Connection list') }}</a>
    </aside>

    <div class="content">
      <ConnectionHeading :connection="calculator.id" :locale="locale" />
      <p class="scope"><RichText :value="say(calculator.scope)" /><br><RichText :value="say(calculator.basis)" /></p>
      <ItemBar :locale="locale" kind="calc" :module="`steel/connection/${calculator.id.replaceAll('_', '-')}`" :name="projectName" :ready="done" :snapshot="snapshot" @context="context = $event" @open="openRecord" />
      <p v-if="problem" class="alert" role="alert">{{ problem }}</p><p v-if="message" class="hint" role="status">{{ message }}</p>

      <section id="cm-project" class="panel"><h3>01 · {{ m('Dự án', 'Project') }}</h3>
        <div class="line"><label>{{ m('Tên dự án, nút liên kết', 'Project and joint') }}<input v-model="projectName" type="text" maxlength="120"></label>
          <label>{{ m('Phương pháp', 'Method') }}<select v-model="form.method" data-field="method"><option>LRFD</option><option>ASD</option></select></label>
          <button type="button" @click="save">{{ m('Lưu', 'Save') }}</button><button type="button" @click="download">{{ m('Tải tệp về máy', 'Download file') }}</button>
          <label class="file">{{ m('Mở tệp dự án', 'Open project file') }}<input type="file" accept=".json,application/json" @change="pickFile"></label></div>
        <ul v-if="projects.length" class="saved"><li v-for="row in projects" :key="row.name"><button type="button" @click="use(openProject(calculator, row))">{{ row.name }}</button><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${row.name}`" @click="remove(row)">×</button></li></ul>
        <p class="hint">{{ m('Lưu trên trình duyệt này, theo tài khoản.', 'Stored in this browser, per account.') }}</p></section>

      <div class="inputs"><section v-for="({ s, i }, place) in parts" :id="`cm-s${i}`" :key="i" class="panel"><h3>{{ index(place + 1) }} · {{ say(s.title) }} (mm)</h3>
        <div v-if="pickers(i).length" class="line library">
          <label v-for="p in pickers(i)" :key="p.id">{{ say(p.label) }}<MaterialSelect :data-library="p.id" :groups="p.groups" :locale="locale" :code="form.library?.[p.id] ?? ''" :current="currentOf(p)" @pick="fillFrom(calculator, form, p, $event?.code ?? '')" /></label></div>
        <p v-for="b in bands(i)" :key="`${b.p.id}.band`" class="hint band" role="status">{{ m(`Chiều dày ${show.n(b.t, 1)} mm nằm ngoài dải của ${b.item.name}, Fy và Fu có thể sai.`, `A thickness of ${show.n(b.t, 1)} mm is outside the band of ${b.item.en}; Fy and Fu may be wrong.`) }} <button v-if="b.better" type="button" :data-band="b.p.id" @click="fillFrom(calculator, form, b.p, b.better.code)">{{ m(`Dùng ${b.better.name}`, `Use ${b.better.en}`) }}</button></p>
        <p v-for="r in unlisted(i)" :key="`${r.p.id}.ry`" class="hint band" role="status"><RichText :value="m(`AISC 341-16 không cho R_{y} của ${r.item.name}. Hãy tự xác định R_{y} đang nhập.`, `AISC 341-16 gives no R_{y} for ${r.item.en}. Confirm the entered R_{y} yourself.`)" /></p>
        <div class="fields"><template v-for="f in s.fields" :key="f.key"><label v-if="f.kind !== 'check' && visible(f, form)"><RichText :value="say(f.label)" />
          <select v-if="f.kind === 'select'" :value="String(read(form, f.key))" :data-field="f.key" :aria-invalid="missing(f.key)" @change="choose(f, $event.target.value)"><option v-for="o in f.options" :key="o[0]" :value="String(o[0])">{{ m(o[1], o[2]) }}</option></select>
          <input v-else :value="read(form, f.key)" type="number" step="any" :min="f.rule === 'any' ? undefined : 0" :data-field="f.key" :aria-invalid="missing(f.key)" @input="write(form, f.key, number($event.target.value))"></label></template></div>
        <template v-if="hasChecks(s.fields)"><template v-for="f in s.fields" :key="f.key"><label v-if="f.kind === 'check' && visible(f, form)" class="check"><input type="checkbox" :checked="read(form, f.key)" :data-field="f.key" @change="write(form, f.key, $event.target.checked)"><RichText :value="say(f.label)" /></label></template></template></section></div>

      <section v-if="figure || models" class="panel drawing">
        <div v-if="models" class="modes" role="group" :aria-label="m('Kiểu hình vẽ', 'Drawing mode')"><button v-for="k in ['2d', '3d']" :key="k" type="button" :data-figure="k" :aria-pressed="figureMode === k" @click="figureMode = k">{{ k.toUpperCase() }}</button></div>
        <WindFigure3d v-if="models && figureMode === '3d'" :models="models" :view="view" :locale="locale" :stale="!done" :draw="draw" />
        <figure v-else-if="figure"><svg :viewBox="`0 0 ${figure.width} ${figure.height}`" role="img" :aria-label="figure.title"><component :is="tag" v-for="([tag, attributes, content], k) in figure.shapes" :key="k" v-bind="attributes">{{ content }}</component></svg><figcaption>{{ figure.title }}</figcaption></figure></section>

      <section id="cm-loads" class="panel"><div class="heading"><h3>{{ index(parts.length + 1) }} · {{ m('Nội lực', 'Forces') }}</h3>
        <button v-if="excelPanel" type="button" :aria-expanded="excelOpen" aria-controls="cm-excel" data-excel-open @click="excelOpen = !excelOpen">{{ m('Nạp nội lực từ SAP2000', 'Import SAP2000 forces') }} {{ excelOpen ? '▴' : '▾' }}</button></div>
        <p class="hint">{{ m(`Nhập nội lực của các tổ hợp ${form.method}. Lực dọc dương là kéo.`, `Enter forces of ${form.method} combinations. Positive axial force is tension.`) }}</p>
        <component :is="excelPanel" v-if="excelPanel" v-show="excelOpen" :calculator="calculator" :method="form.method" :form="form" :locale="locale" @use="useForces" />
        <div class="table-wrap"><table :class="{ many: loadsOf(calculator, form).length > 5 }"><thead><tr><th>{{ m('Tổ hợp', 'Combination') }}</th><th v-for="[k, label, unit] in loadsOf(calculator, form)" :key="k"><RichText :value="say(label)" /> ({{ unit }})</th><th></th></tr></thead>
          <tbody><tr v-for="(row, i) in form.cases" :key="i"><td><input v-model="row.name" class="case" :title="row.name" type="text" maxlength="60" :aria-label="m('Tên tổ hợp', 'Combination name')"></td><td v-for="[k] in loadsOf(calculator, form)" :key="k"><input v-model.number="row[k]" type="number" step="any" :data-load="k" :aria-label="`${k} ${row.name}`"></td><td><button type="button" class="remove" :disabled="form.cases.length < 2" :aria-label="`${m('Xóa tổ hợp', 'Delete combination')} ${row.name}`" @click="form.cases.splice(i, 1)">×</button></td></tr></tbody></table></div>
        <button type="button" @click="form.cases.push(newCase(calculator, String(form.cases.length + 1)))">+ {{ m('Thêm tổ hợp', 'Add combination') }}</button></section>

      <section id="cm-results" class="panel"><h3>{{ index(parts.length + 2) }} · {{ m('Kết quả', 'Results') }}</h3>
        <p v-if="!done" class="alert" role="alert">{{ m('Còn thiếu hoặc sai số liệu', 'Missing or invalid input') }}: <RichText :value="missingText.join('; ')" />.</p>
        <template v-else>
          <p class="verdict" :class="result.verdict.toLowerCase()" role="status">{{ verdict }}</p>
          <p v-if="envelopeCases(form.cases)" class="alert" data-envelope-note>{{ say(ENVELOPE_CASES) }}</p>
          <p v-if="badDetail.length" class="alert">{{ m('Cấu tạo không đạt', 'Detailing not met') }}: <template v-for="(d, i) in badDetail" :key="d.id">{{ i ? '; ' : '' }}<RichText :value="say(d.label)" /> ({{ show.n(d.value, d.unit ? 1 : Number.isInteger(d.value) ? 0 : 3) }} {{ d.kind === 'min' ? '<' : '>' }} {{ show.n(d.limit, d.unit ? 1 : Number.isInteger(d.limit) ? 0 : 3) }})</template>.</p>
          <div class="table-wrap"><table class="results"><thead><tr><th>{{ m('Kiểm tra', 'Check') }}</th><th>{{ m('Tổ hợp', 'Combination') }}</th><th>{{ m('Yêu cầu', 'Required') }}</th><th>{{ m('Khả năng', 'Available') }}</th><th>{{ m('Tỉ số', 'Ratio') }}</th><th></th></tr></thead>
            <tbody v-for="group in groups" :key="group.id"><tr class="group"><th colspan="6">{{ say(groupText(group.id)) }}</th></tr>
              <template v-for="k in group.checks" :key="k.id"><tr :class="k.status.toLowerCase()" :data-check="k.id"><td><RichText :value="say(k.label)" /><small>{{ say(k.clause) }}</small></td><td>{{ k.case ?? '—' }}</td>
                <template v-if="k.ratio !== null"><td>{{ show.value(k.demand, k.unit) }}</td><td>{{ show.value(k.capacity, k.unit) }}</td><td><RatioRing :ratio="k.ratio" :text="show.n(k.ratio, 3)" /> {{ state(k.status) }}</td><td><button type="button" :aria-expanded="opened === k.id" @click="opened = opened === k.id ? '' : k.id">{{ m('Công thức', 'Formulas') }}</button></td></template>
                <td v-else colspan="4"><RichText :value="say(k.reason)" /></td></tr>
                <tr v-if="opened === k.id && k.ratio !== null" class="steps"><td colspan="6"><div v-for="(s, j) in k.steps.map(show.line)" :key="j" class="step"><RichText :value="s.label" /><span><RichText :value="s.formula" /><small><RichText :value="s.numbers" /></small></span><RichText :value="s.value" /><RichText :value="s.clause" /></div></td></tr></template></tbody></table></div>
          <ul v-if="result.notes.length" class="hint"><li v-for="note in result.notes" :key="note[1]"><RichText :value="say(note)" /></li></ul>
          <div v-if="canSize" class="sizing"><button type="button" data-action="autosize" @click="size">{{ m('Tự chọn kích thước', 'Size automatically') }}</button><span class="hint">{{ m('Đề xuất chiều dày, bu lông, số hàng và chân hàn nhẹ hơn mà vẫn đạt. Không đổi cấu kiện, mác thép và nội lực.', 'Proposes smaller thicknesses, bolts, rows and weld legs that still pass. Members, grades and forces stay the same.') }}</span>
            <div v-if="proposal" class="proposal" role="status">
              <p v-if="proposal.status === 'FOUND'">{{ proposal.changes.length ? m('Phương án đạt:', 'Passing design:') : m('Kích thước hiện tại đã gọn, không cần đổi.', 'The present sizes are already lean; nothing to change.') }}</p>
              <p v-else>{{ m('Không tìm được phương án đạt nếu chỉ đổi các kích thước này. Hãy đổi cấu kiện, cấu tạo hoặc mác vật liệu.', 'No passing design was found by changing these sizes alone. Change the members, the layout or the material grades.') }}<template v-if="proposal.changes.length"> {{ m('Phương án gần nhất:', 'Closest design:') }}</template></p>
              <ul v-if="proposal.changes.length"><li v-for="c in proposal.changes" :key="c.key"><RichText :value="say(names[c.key])" />: {{ cell(c.key, c.from) }} → <strong>{{ cell(c.key, c.to) }}</strong></li></ul>
              <button v-if="proposal.changes.length" type="button" class="primary" data-action="apply-size" @click="applySize">{{ m('Áp dụng', 'Apply') }}</button></div></div>
          <button type="button" class="primary" @click="showReport = true">{{ m('Thuyết minh, PDF', 'Report, PDF') }}</button>
        </template></section>

      <section v-if="details" id="cm-details" class="panel details"><h3>{{ index(parts.length + 3) }} · {{ say(DETAILS_TITLE) }}</h3><ReportLines :lines="details" /></section>
    </div>
    <CfsBeamReport v-if="showReport && done" :source="report" :build="buildModuleReport" :locale="locale" :name="projectName" @close="showReport = false" />
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.cm-page{display:grid;grid-template-columns:240px minmax(0,1fr);gap:20px;align-items:start;margin-top:16px;color:#23395d}.content{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}.content>p{margin:0}
.outline{position:sticky;top:20px;max-height:calc(100vh - 40px);overflow-y:auto;padding:14px 10px;border:1px solid var(--surface-border);border-radius:10px;background:var(--navigation-bg)}.outline h3{margin:0 0 10px;padding:0 8px;font-size:16px}
.outline nav button{display:flex;gap:8px;width:100%;padding:8px;border:0;background:transparent;font-size:15px;line-height:1.4;text-align:left}.outline nav button:hover{background:#dfe9f2}.index{flex:0 0 24px;font-weight:700;font-variant-numeric:tabular-nums}.outline>.primary{width:100%;margin-top:10px}.outline a{display:block;margin-top:12px;padding:0 8px;color:#355e86;font-size:14px}
.scope{padding:12px 14px;border-left:3px solid #b0673a;background:var(--workspace-bg);font-size:15px;line-height:1.6}.file input{font-size:14px}
.saved{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;padding:0;list-style:none}.saved li{display:flex;gap:3px}input[aria-invalid=true],select[aria-invalid=true]{border-color:#b3261e!important}
.library{margin-bottom:12px;padding-bottom:12px;border-bottom:1px dashed #c6d0db}.band{margin:0 0 12px;padding:8px 12px;border-radius:7px;background:#f6ead0;color:#6b4b07}.band button{margin-left:6px;padding:4px 10px}.sizing{margin:14px 0}.sizing>.hint{margin-left:10px}.proposal{margin-top:10px;padding:10px 14px;border-radius:8px;background:var(--soft-bg)}.proposal p{margin:0 0 6px}.proposal ul{margin:0 0 10px}
td .case{min-width:min(400px,50vw)}.many td .case{min-width:140px}.many th{font-size:13px;vertical-align:bottom}.many th,.many td{padding-left:4px;padding-right:4px}.many td [type=number]{appearance:textfield}.many td [type=number]::-webkit-inner-spin-button{appearance:none;margin:0}.many td input{min-width:70px;padding-left:6px;padding-right:3px;font-size:14px}.heading{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;margin-bottom:14px}.heading h3{margin:0}figure{margin:0}figure svg{display:block;width:100%;height:auto}figcaption{color:var(--muted-ink);font-size:13px;text-align:center}
.modes{display:flex;gap:4px;margin-bottom:8px}.modes button{padding:6px 16px}.modes button[aria-pressed=true]{background:#23395d;color:#fff}
/* Inputs: one column per part, each quantity on its own row with the value at the right. */
.inputs{columns:340px;column-gap:16px}.inputs .panel{break-inside:avoid;margin:0 0 16px}.inputs .panel:last-child{margin-bottom:0}.inputs .panel h3{font-size:17px}
.inputs .fields{grid-template-columns:minmax(0,1fr);gap:6px;margin:8px 0}.inputs .fields label{flex-direction:row;align-items:center;justify-content:space-between;gap:10px;line-height:1.35}
.inputs .fields input,.inputs .fields select{flex:none;width:124px;padding:6px 8px}.inputs .fields select{width:168px}.inputs .library label{max-width:none}
@media print{.modes{display:none}}
.verdict{display:inline-block;margin:12px 0 4px;padding:7px 14px;border-radius:7px;font-size:15px;font-weight:700}.verdict small{display:block;font-weight:400}.verdict.pass{background:#dcefe2;color:#1d5b34}.verdict.fail{background:#f8dcd9;color:#8f1d16}.verdict.review{background:#f6ead0;color:#6b4b07}
.results td{font-variant-numeric:tabular-nums}.results td button{padding:5px 9px;font-size:13px}.results small{display:block;color:var(--muted-ink)}.results tr.fail strong{color:#b3261e}.results .group th{padding-top:14px;color:#355e86;font-size:15px}
.steps td{background:var(--soft-bg)}.step{display:grid;grid-template-columns:110px minmax(0,1fr) 130px 150px;gap:10px;padding:5px 0;border-bottom:1px dotted #c6d0db}.step>span:nth-child(3){font-weight:600}.step>span:last-child{color:var(--muted-ink);font-size:13px}
.details :deep(h3){margin:20px 0 6px;font-size:16px;color:#355e86}.details>h3{margin:0 0 10px;font-size:inherit;color:inherit}.details :deep(p){margin:8px 0}.details :deep(.cfs-report-scroll){overflow-x:auto}.details :deep(table){width:100%;margin:10px 0;border-collapse:collapse;font-size:14px}.details :deep(th),.details :deep(td){padding:6px 8px;border:1px solid #c6d0db;text-align:left;vertical-align:top;font-variant-numeric:tabular-nums}.details :deep(th){background:var(--soft-bg)}.details :deep(figure){max-width:860px;margin:14px auto}.details :deep(figcaption){color:var(--muted-ink);font-size:13px;text-align:center}.details :deep(.cfs-report-calc){grid-template-columns:120px minmax(0,1fr) 130px 170px}.details :deep(sub),.details :deep(sup){font-size:.72em;line-height:0}
@media(max-width:1030px){.cm-page{grid-template-columns:minmax(0,1fr)}.outline{position:static;max-height:none}.outline nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.details :deep(.cfs-report-calc){grid-template-columns:80px minmax(0,1fr)}}@media(max-width:600px){.step{grid-template-columns:80px minmax(0,1fr)}}
</style>
