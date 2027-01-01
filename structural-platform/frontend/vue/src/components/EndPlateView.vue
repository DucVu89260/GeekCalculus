<script setup>
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import CfsBeamReport from './CfsBeamReport.vue'
import ConnectionHeading from './ConnectionHeading.vue'
import ItemBar from './ItemBar.vue'
import RatioRing from './RatioRing.vue'
import MaterialSelect from './MaterialSelect.vue'
import { BOLT_DIAMETERS, BOLT_GRADES, calculate, defaultForm, makeProject, newCase, openProject, parseProject, propose, readProjects, usualLibrary, writeProjects } from '../connections/end-plate-form.js'
import { CHECK_TEXT, DETAIL_TEXT, GROUP_TEXT, NOTE_TEXT, REASON_TEXT, SCOPE_TEXT, buildReport, connectionFigure, formats } from '../connections/end-plate-report.js'
import { electrodeGroups, steelGroups } from '../../../../materials/library.mjs'
import { nameOf } from '../connections/catalog.js'
import { markup } from '../cfs/beam-report.js'
import { moduleHref } from '../modules.js'
import { calcRecord } from '../projects/calc-record.js'
import { latest } from '../projects/records.js'
import { WORKSPACE, takeOpen } from '../sap/handoff.js'

const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const say = pair => pair?.[props.locale === 'vi' ? 0 : 1] ?? ''
const form = reactive({ ...defaultForm(), library: usualLibrary() })
const projectName = ref('')
const message = ref('')
const problem = ref('')
const showReport = ref(false)
const opened = ref('')

const result = computed(() => calculate(form))
const done = computed(() => result.value.status === 'COMPUTED')
const show = computed(() => formats(props.locale))
const figure = computed(() => (done.value ? connectionFigure({ form, result: result.value, locale: props.locale }) : null))
const groups = computed(() => (done.value ? Object.keys(GROUP_TEXT).map(id => ({ id, checks: result.value.checks.filter(k => k.group === id) })) : []))
const badDetail = computed(() => (done.value ? result.value.detail.filter(d => d.status === 'FAIL') : []))
const missing = key => !done.value && result.value.missing.includes(key)
const verdict = computed(() => ({ PASS: m('Đạt', 'OK'), FAIL: m('Không đạt', 'Not OK'), REVIEW: m('Chưa đủ, có mục cần kiểm tra riêng', 'Incomplete, some items need a separate check') })[result.value.verdict])
const state = s => ({ PASS: m('đạt', 'OK'), FAIL: m('không đạt', 'not OK'), REVIEW: m('kiểm tra riêng', 'check separately') })[s]

const beamFields = computed(() => [['d', m('Chiều cao d', 'Depth d')], ['bf', m('Rộng cánh b_{f}', 'Flange width b_{f}')], ['tf', m('Dày cánh t_{f}', 'Flange thickness t_{f}')], ['tw', m('Dày bụng t_{w}', 'Web thickness t_{w}')], ['Fy', 'F_{y} (MPa)'], ['Fu', 'F_{u} (MPa)']])
const columnFields = computed(() => [['d', m('Chiều cao d_{c}', 'Depth d_{c}')], ['bf', m('Rộng cánh b_{cf}', 'Flange width b_{cf}')], ['tf', m('Dày cánh t_{cf}', 'Flange thickness t_{cf}')], ['tw', m('Dày bụng t_{cw}', 'Web thickness t_{cw}')], ['k', m('k_{c} = t_{cf} + góc bo hoặc hàn', 'k_{c} = t_{cf} + fillet or weld')], ['Fy', 'F_{y} (MPa)'], ['Fu', 'F_{u} (MPa)']])
const plateFields = computed(() => [['bp', m('Rộng b_{p}', 'Width b_{p}')], ['tp', m('Dày t_{p}', 'Thickness t_{p}')], ['g', m('Khoảng cách ngang g', 'Gage g')], ['pfi', m('p_{fi}: mặt trong cánh đến bu lông', 'p_{fi}: inner flange face to bolts')], ['pfo', m('p_{fo}: mặt ngoài cánh đến bu lông', 'p_{fo}: outer flange face to bolts')], ['de', m('d_{e}: bu lông ngoài đến mép', 'd_{e}: outer bolts to edge')], ...(form.type === '8ES' ? [['pb', m('p_{b}: bước bu lông', 'p_{b}: bolt pitch')]] : []), ['Fy', 'F_{y} (MPa)'], ['Fu', 'F_{u} (MPa)']])
const types = computed(() => [['4E', m('4E · 4 bu lông kéo, không sườn', '4E · 4 tension bolts, unstiffened')], ['4ES', m('4ES · 4 bu lông kéo, có sườn', '4ES · 4 tension bolts, stiffened')], ['8ES', m('8ES · 8 bu lông kéo, có sườn', '8ES · 8 tension bolts, stiffened')]])

// The choice stays in the form, and so in the saved project.
function takeSteel(part, steel) { form.library[part] = steel?.code ?? ''; if (steel) Object.assign(form[part], { Fy: steel.Fy, Fu: steel.Fu }) }
function takeElectrode(weld) { form.library.weld = weld?.code ?? ''; if (weld) form.weld.Fexx = weld.Fexx }

function suggest() {
  const next = propose(form)
  if (!next) { problem.value = m('Không có cỡ bu lông và bản mã nào trong danh sách đạt. Hãy đổi kiểu liên kết, chiều cao dầm hoặc cấp bu lông.', 'No listed bolt and plate size works. Change the connection type, beam depth or bolt grade.'); return }
  Object.assign(form, next); problem.value = ''
  message.value = m(`Đã áp dụng M${next.bolt.d}, bản mã dày ${next.plate.tp} mm. Kiểm tra lại phần cột và đường hàn.`, `Applied M${next.bolt.d} and a ${next.plate.tp} mm plate. Review the column and the welds.`)
}

// ---- projects ----
const projects = ref(readProjects(localStorage, props.user))
function store(rows, text) { try { writeProjects(localStorage, props.user, rows); projects.value = rows; message.value = text; problem.value = '' } catch { problem.value = m('Trình duyệt không cho lưu dữ liệu. Hãy tải tệp về máy.', 'The browser refused to store the data. Download the file instead.') } }
const current = () => makeProject({ name: projectName.value, form, savedAt: new Date().toISOString() })
function save() {
  const p = current()
  if (!p.name) { problem.value = m('Hãy nhập tên dự án.', 'Enter a project name.'); return }
  if (projects.value.some(r => r.name === p.name) && !window.confirm(m(`Ghi đè ${p.name}?`, `Replace ${p.name}?`))) return
  store([p, ...projects.value.filter(r => r.name !== p.name)], m(`Đã lưu ${p.name}.`, `Saved ${p.name}.`))
}
function use(p) {
  if (!p) { problem.value = m('Không đọc được dự án này.', 'This project cannot be read.'); return }
  Object.assign(form, p.form); projectName.value = p.name; problem.value = ''; message.value = m(`Đã mở ${p.name}.`, `Opened ${p.name}.`)
}
const asked = takeOpen(); const fromSap = projects.value.find(r => r.name === asked); if (fromSap) use(openProject(fromSap))
function remove(row) { if (window.confirm(m(`Xóa ${row.name}?`, `Delete ${row.name}?`))) store(projects.value.filter(r => r !== row), m(`Đã xóa ${row.name}.`, `Deleted ${row.name}.`)) }
function download() {
  const p = current(); const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' }))
  link.download = `${(p.name || 'end-plate').replace(/[\\/:*?"<>|]+/g, '-')}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
// Work for a project item: the calculation is stored under its name, with the SAP2000 read its forces come from.
const context = shallowRef(null); let sapRead = null
function openRecord(record) { const p = openProject(record.payload.project); use(p); if (p) sapRead = record.meta.basis?.sap ?? null }
function snapshot() {
  const sap = sapRead ?? (fromSap ? latest(context.value.records, 'sap', 'model')?.revision : null)
  return calcRecord({ name: projectName.value, titles: nameOf('extended_end_plate'), ratio: result.value.governing.ratio, verdict: result.value.verdict, basis: sap ? { sap } : {}, project: current(), build: buildReport, source: { form } })
}
async function pickFile(event) { const [file] = event.target.files; event.target.value = ''; if (file) use(file.size > 2e6 ? null : parseProject(await file.text())) }

watch(() => form.type, type => { if (type !== '4E' && form.stiffener.L < 1) form.stiffener.L = 200 })
const outline = computed(() => [['ep-project', m('Dự án', 'Project')], ['ep-type', m('Kiểu và phương pháp', 'Type and method')], ['ep-members', m('Dầm và cột', 'Beam and column')], ['ep-plate', m('Bản mã, bu lông, hàn', 'Plate, bolts, welds')], ['ep-loads', m('Nội lực', 'Forces')], ['ep-results', m('Kết quả', 'Results')]])
const goTo = id => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
const rich = value => markup(value)
const report = { form, method: 'LRFD' }
</script>

<template>
  <section class="ep-page">
    <aside class="outline" :aria-label="m('Mục lục thiết kế', 'Design outline')">
      <h3>{{ say(nameOf('extended_end_plate')) }}</h3>
      <nav><button v-for="([id, label], i) in outline" :key="id" type="button" @click="goTo(id)"><span class="index">0{{ i + 1 }}</span><span>{{ label }}</span></button></nav>
      <p v-if="done" class="verdict" :class="result.verdict.toLowerCase()">{{ verdict }}<small>{{ m('Tỉ số lớn nhất', 'Largest ratio') }} <RatioRing :ratio="result.governing.ratio" :text="show.n(result.governing.ratio, 3)" /></small></p>
      <button type="button" class="primary" :disabled="!done" @click="showReport = true">{{ m('Thuyết minh, PDF', 'Report, PDF') }}</button>
      <a v-if="fromSap" :href="moduleHref(WORKSPACE)" data-back-sap>← {{ m('Cửa sổ SAP2000 (lưu trước khi quay lại)', 'SAP2000 workspace (save first)') }}</a>
      <a :href="moduleHref('steel')">← {{ m('Thiết kế thép', 'Steel design') }}</a>
    </aside>

    <div class="content">
      <ConnectionHeading connection="extended_end_plate" :locale="locale" />
      <p class="scope">{{ say(SCOPE_TEXT) }} {{ m('Theo AISC Design Guide 39 (2023) và AISC 360-10.', 'After AISC Design Guide 39 (2023) and AISC 360-10.') }}</p>
      <ItemBar :locale="locale" kind="calc" module="steel/end-plate" :name="projectName" :ready="done" :snapshot="snapshot" @context="context = $event" @open="openRecord" />
      <p v-if="problem" class="alert" role="alert">{{ problem }}</p><p v-if="message" class="hint" role="status">{{ message }}</p>

      <section id="ep-project" class="panel"><h3>01 · {{ m('Dự án', 'Project') }}</h3>
        <div class="line"><label>{{ m('Tên dự án, nút liên kết', 'Project and joint') }}<input v-model="projectName" type="text" maxlength="120"></label><button type="button" @click="save">{{ m('Lưu', 'Save') }}</button><button type="button" @click="download">{{ m('Tải tệp về máy', 'Download file') }}</button>
          <label class="file">{{ m('Mở tệp dự án', 'Open project file') }}<input type="file" accept=".json,application/json" @change="pickFile"></label></div>
        <ul v-if="projects.length" class="saved"><li v-for="row in projects" :key="row.name"><button type="button" @click="use(openProject(row))">{{ row.name }}</button><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${row.name}`" @click="remove(row)">×</button></li></ul>
        <p class="hint">{{ m('Lưu trên trình duyệt này, theo tài khoản.', 'Stored in this browser, per account.') }}</p></section>

      <section id="ep-type" class="panel"><h3>02 · {{ m('Kiểu và phương pháp', 'Type and method') }}</h3>
        <div class="choices" role="group" :aria-label="m('Kiểu liên kết', 'Connection type')"><button v-for="[code, label] in types" :key="code" type="button" :class="{ active: form.type === code }" :aria-pressed="form.type === code" @click="form.type = code">{{ label }}</button></div>
        <div class="fields">
          <label>{{ m('Phương pháp', 'Method') }}<select v-model="form.method"><option>LRFD</option><option>ASD</option></select></label>
          <label class="wide">{{ m('Mô hình bản mã', 'End-plate model') }}<select v-model="form.plateModel"><option value="THICK">{{ m('Bản dày, bu lông không có lực bẩy', 'Thick plate, bolts without prying') }}</option><option value="PRYING">{{ m('Cho phép bản mỏng, bu lông có lực bẩy', 'Thin plate allowed, bolts with prying') }}</option></select></label>
        </div></section>

      <section id="ep-members" class="panel"><h3>03 · {{ m('Dầm và cột', 'Beam and column') }} (mm)</h3>
        <h4>{{ m('Dầm', 'Beam') }}</h4>
        <div class="fields"><label>{{ m('Mác thép', 'Steel grade') }}<MaterialSelect data-library="beam" :groups="steelGroups" :locale="locale" :current="{ Fy: form.beam.Fy, Fu: form.beam.Fu }" :code="form.library.beam" @pick="takeSteel('beam', $event)" /></label><label v-for="[k, label] in beamFields" :key="k"><span><component :is="p.style || 'span'" v-for="(p, i) in rich(label)" :key="i">{{ p.text }}</component></span><input v-model.number="form.beam[k]" type="number" min="0" step="any" :aria-invalid="missing(`beam.${k}`)"></label></div>
        <h4>{{ m('Cột', 'Column') }}</h4>
        <div class="fields"><label>{{ m('Mác thép', 'Steel grade') }}<MaterialSelect data-library="column" :groups="steelGroups" :locale="locale" :current="{ Fy: form.column.Fy, Fu: form.column.Fu }" :code="form.library.column" @pick="takeSteel('column', $event)" /></label><label v-for="[k, label] in columnFields" :key="k"><span><component :is="p.style || 'span'" v-for="(p, i) in rich(label)" :key="i">{{ p.text }}</component></span><input v-model.number="form.column[k]" type="number" min="0" step="any" :aria-invalid="missing(`column.${k}`)"></label>
          <label>{{ m('Đỉnh cột cao hơn mép cánh kéo (trống: cột liên tục)', 'Column end beyond the tension flange (empty: continuous)') }}<input v-model.number="form.column.top" type="number" min="0" step="any"></label>
          <label><span>P<sub>r</sub> {{ m('của cột (kN)', 'of the column (kN)') }}</span><input v-model.number="form.column.P" type="number" step="any"></label>
          <label>{{ m('Dày bản ốp bụng cột (trống: không có)', 'Web doubler plate thickness (empty: none)') }}<input v-model.number="form.column.tdp" type="number" min="0" step="any"></label></div>
        <label class="check"><input v-model="form.column.continuity" type="checkbox">{{ m('Cột có sườn ngang tại hai cánh dầm', 'Column has continuity plates at both beam flanges') }}</label>
        <div v-if="form.column.continuity" class="fields"><label v-for="[k, label] in [['bs', 'b_{s}'], ['ts', 't_{s}'], ['Fys', 'F_{ys} (MPa)']]" :key="k"><span><component :is="p.style || 'span'" v-for="(p, i) in rich(label)" :key="i">{{ p.text }}</component></span><input v-model.number="form.column[k]" type="number" min="0" step="any" :aria-invalid="missing(`column.${k}`)"></label>
          <label>{{ m('Cắt góc sườn (trống: k_c − t_cf)', 'Corner clip (empty: k_c − t_cf)') }}<input v-model.number="form.column.clip" type="number" min="0" step="any"></label>
          <label>{{ m('Chiều dài sườn (trống: hết bụng cột)', 'Plate length (empty: full depth)') }}<input v-model.number="form.column.Ls" type="number" min="0" step="any"></label>
          <label>{{ m('Chân hàn vào cánh cột', 'Weld leg to column flange') }}<input v-model.number="form.weld.contLeg" type="number" min="0" step="any" :aria-invalid="missing('weld.contLeg')"></label>
          <label>{{ m('Chân hàn vào bụng cột', 'Weld leg to column web') }}<input v-model.number="form.weld.contWebLeg" type="number" min="0" step="any" :aria-invalid="missing('weld.contWebLeg')"></label></div>
        <label class="check"><input v-model="form.column.bothSides" type="checkbox">{{ m('Có dầm ở cả hai phía của cột', 'Beams on both sides of the column') }}</label>
        <div v-if="form.column.bothSides" class="fields"><label>{{ m('Mô men dầm phía đối diện, cộng dồn (kN·m)', 'Moment of the other beam, added (kN·m)') }}<input v-model.number="form.column.Mother" type="number" min="0" step="any"></label></div></section>

      <section id="ep-plate" class="panel"><h3>04 · {{ m('Bản mã, bu lông, đường hàn', 'End plate, bolts, welds') }} (mm)</h3>
        <div class="fields"><label>{{ m('Mác thép', 'Steel grade') }}<MaterialSelect data-library="plate" :groups="steelGroups" :locale="locale" :current="{ Fy: form.plate.Fy, Fu: form.plate.Fu }" :code="form.library.plate" @pick="takeSteel('plate', $event)" /></label><label v-for="[k, label] in plateFields" :key="k"><span><component :is="p.style || 'span'" v-for="(p, i) in rich(label)" :key="i">{{ p.text }}</component></span><input v-model.number="form.plate[k]" type="number" min="0" step="any" :aria-invalid="missing(`plate.${k}`)"></label></div>
        <template v-if="form.type !== '4E'"><h4>{{ m('Sườn bản mã', 'End-plate stiffener') }}</h4><div class="fields"><label v-for="[k, label] in [['ts', 't_{s}'], ['L', 'L_{st}'], ['Fy', 'F_{ys} (MPa)']]" :key="k"><span><component :is="p.style || 'span'" v-for="(p, i) in rich(label)" :key="i">{{ p.text }}</component></span><input v-model.number="form.stiffener[k]" type="number" min="0" step="any" :aria-invalid="missing(`stiffener.${k}`)"></label><label>{{ m('Chân hàn sườn, hai phía', 'Stiffener weld leg, both sides') }}<input v-model.number="form.weld.stiffenerLeg" type="number" min="0" step="any" :aria-invalid="missing('weld.stiffenerLeg')"></label></div></template>
        <h4>{{ m('Bu lông', 'Bolts') }}</h4>
        <div class="fields"><label>{{ m('Đường kính', 'Diameter') }}<select v-model.number="form.bolt.d"><option v-for="d in BOLT_DIAMETERS" :key="d" :value="d">M{{ d }}</option></select></label><label>{{ m('Cấp', 'Grade') }}<select v-model="form.bolt.grade"><option v-for="(_, g) in BOLT_GRADES" :key="g" :value="g">{{ g }}</option></select></label>
          <label>{{ m('Ren trong mặt cắt', 'Threads in the shear plane') }}<select v-model="form.bolt.threads"><option value="N">{{ m('Có (N)', 'Yes (N)') }}</option><option value="X">{{ m('Không (X)', 'No (X)') }}</option></select></label>
          <label>{{ m('Cách xiết', 'Tightening') }}<select v-model="form.bolt.tightening"><option value="PRETENSIONED">{{ m('Đủ lực căng trước', 'Pretensioned') }}</option><option value="SNUG">{{ m('Vừa chặt (chỉ A325)', 'Snug-tight (A325 only)') }}</option></select></label></div>
        <h4>{{ m('Đường hàn dầm vào bản mã', 'Beam to end-plate welds') }}</h4>
        <div class="fields"><label>{{ m('Loại que hàn', 'Electrode') }}<MaterialSelect data-library="weld" :groups="electrodeGroups" :locale="locale" :current="{ Fexx: form.weld.Fexx }" :code="form.library.weld" @pick="takeElectrode" /></label><label><span>F<sub>EXX</sub> (MPa)</span><input v-model.number="form.weld.Fexx" type="number" min="0" step="any"></label><label>{{ m('Hàn cánh', 'Flange weld') }}<select v-model="form.weld.flange"><option value="FILLET">{{ m('Hàn góc hai phía', 'Fillets on both sides') }}</option><option value="CJP">{{ m('Đối đầu ngấu hoàn toàn', 'Complete penetration') }}</option></select></label>
          <label v-if="form.weld.flange === 'FILLET'">{{ m('Chân hàn cánh', 'Flange leg') }}<input v-model.number="form.weld.flangeLeg" type="number" min="0" step="any"></label><label>{{ m('Chân hàn bụng, hai phía', 'Web leg, both sides') }}<input v-model.number="form.weld.webLeg" type="number" min="0" step="any"></label></div>
        <button type="button" class="primary" :disabled="!done" @click="suggest">{{ m('Đề xuất bu lông và bản mã', 'Suggest bolts and plate') }}</button>
        <p class="hint">{{ m('Chọn bu lông nhỏ nhất rồi bản mã mỏng nhất đạt yêu cầu, đặt lại các khoảng cách và sườn bản mã. Giữ nguyên g, bề rộng và cấp vật liệu.', 'Takes the smallest bolt and then the thinnest plate that work, and resets the distances and the end-plate stiffener. Gage, width and grades are kept.') }}</p>
        <figure v-if="figure"><svg :viewBox="`0 0 ${figure.width} ${figure.height}`" role="img" :aria-label="figure.title"><component :is="tag" v-for="([tag, attributes, content], k) in figure.shapes" :key="k" v-bind="attributes">{{ content }}</component></svg><figcaption>{{ figure.title }}</figcaption></figure></section>

      <section id="ep-loads" class="panel"><h3>05 · {{ m('Nội lực tại mặt cột', 'Forces at the column face') }}</h3>
        <p class="hint">{{ form.method === 'LRFD' ? m('Nhập nội lực của các tổ hợp LRFD.', 'Enter forces of LRFD combinations.') : m('Nhập nội lực của các tổ hợp ASD.', 'Enter forces of ASD combinations.') }} {{ m('N dương là kéo. V của cột được trừ khỏi lực cắt vùng bụng cột; để 0 là thiên về an toàn.', 'Positive N is tension. The column shear is deducted from the panel zone shear; 0 is conservative.') }}</p>
        <div class="table-wrap"><table><thead><tr><th>{{ m('Tổ hợp', 'Combination') }}</th><th>M (kN·m)</th><th>V (kN)</th><th>N (kN)</th><th>{{ m('V cột (kN)', 'Column V (kN)') }}</th><th></th></tr></thead>
          <tbody><tr v-for="(row, i) in form.cases" :key="i"><td><input v-model="row.name" type="text" maxlength="60" :aria-label="m('Tên tổ hợp', 'Combination name')"></td><td v-for="k in ['M', 'V', 'N', 'Vc']" :key="k"><input v-model.number="row[k]" type="number" step="any" :aria-label="`${k} ${row.name}`"></td><td><button type="button" class="remove" :disabled="form.cases.length < 2" :aria-label="`${m('Xóa tổ hợp', 'Delete combination')} ${row.name}`" @click="form.cases.splice(i, 1)">×</button></td></tr></tbody></table></div>
        <button type="button" @click="form.cases.push(newCase(String(form.cases.length + 1)))">+ {{ m('Thêm tổ hợp', 'Add combination') }}</button></section>

      <section id="ep-results" class="panel"><h3>06 · {{ m('Kết quả', 'Results') }}</h3>
        <p v-if="!done" class="alert" role="alert">{{ m('Còn thiếu hoặc sai số liệu', 'Missing or invalid input') }}: {{ result.missing.join(', ') }}.</p>
        <template v-else>
          <p class="verdict" :class="result.verdict.toLowerCase()" role="status">{{ verdict }}</p>
          <p v-if="badDetail.length" class="alert">{{ m('Cấu tạo không đạt', 'Detailing not met') }}: <template v-for="(d, i) in badDetail" :key="d.id">{{ i ? '; ' : '' }}<component :is="p.style || 'span'" v-for="(p, j) in rich(say(DETAIL_TEXT[d.id]))" :key="j">{{ p.text }}</component> ({{ show.n(d.value, 1) }} {{ d.kind === 'min' ? '<' : '>' }} {{ show.n(d.limit, 1) }})</template>.</p>
          <div class="table-wrap"><table class="results"><thead><tr><th>{{ m('Kiểm tra', 'Check') }}</th><th>{{ m('Tổ hợp', 'Combination') }}</th><th>{{ m('Yêu cầu', 'Required') }}</th><th>{{ m('Khả năng', 'Available') }}</th><th>{{ m('Tỉ số', 'Ratio') }}</th><th></th></tr></thead>
            <tbody v-for="group in groups" :key="group.id"><tr class="group"><th colspan="6">{{ say(GROUP_TEXT[group.id]) }}</th></tr>
              <template v-for="k in group.checks" :key="k.id"><tr :class="k.status.toLowerCase()"><td>{{ say(CHECK_TEXT[k.id]) }}<small>{{ k.clause }}</small></td><td>{{ k.case ?? '—' }}</td>
                <template v-if="k.ratio !== null"><td>{{ show.value(k.demand, k.unit) }}</td><td>{{ show.value(k.capacity, k.unit) }}</td><td><RatioRing :ratio="k.ratio" :text="show.n(k.ratio, 3)" /> {{ state(k.status) }}</td><td><button type="button" :aria-expanded="opened === k.id" @click="opened = opened === k.id ? '' : k.id">{{ m('Công thức', 'Formulas') }}</button></td></template>
                <td v-else colspan="4"><component :is="p.style || 'span'" v-for="(p, j) in rich(say(REASON_TEXT[k.reason]))" :key="j">{{ p.text }}</component></td></tr>
                <tr v-if="opened === k.id && k.ratio !== null" class="steps"><td colspan="6"><div v-for="(s, j) in k.steps.map(show.line)" :key="j" class="step"><span v-for="key in ['label', 'formula', 'value', 'clause']" :key="key"><component :is="p.style || 'span'" v-for="(p, q) in rich(s[key])" :key="q">{{ p.text }}</component><small v-if="key === 'formula'"><component :is="p.style || 'span'" v-for="(p, q) in rich(s.numbers)" :key="q">{{ p.text }}</component></small></span></div></td></tr></template></tbody></table></div>
          <ul v-if="result.notes.length" class="hint"><li v-for="note in result.notes" :key="note"><component :is="p.style || 'span'" v-for="(p, j) in rich(say(NOTE_TEXT[note]))" :key="j">{{ p.text }}</component></li></ul>
          <button type="button" class="primary" @click="showReport = true">{{ m('Thuyết minh, PDF', 'Report, PDF') }}</button>
        </template></section>
    </div>
    <CfsBeamReport v-if="showReport && done" :source="report" :build="buildReport" :locale="locale" :name="projectName" @close="showReport = false" />
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.ep-page{display:grid;grid-template-columns:240px minmax(0,1fr);gap:20px;align-items:start;margin-top:16px;color:#23395d}.content{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0}.content>p{margin:0}
.outline{position:sticky;top:20px;max-height:calc(100vh - 40px);overflow-y:auto;padding:14px 10px;border:1px solid var(--surface-border);border-radius:10px;background:var(--navigation-bg)}.outline h3{margin:0 0 10px;padding:0 8px;font-size:16px}
.outline nav button{display:flex;gap:8px;width:100%;padding:8px;border:0;background:transparent;font-size:15px;line-height:1.4;text-align:left}.outline nav button:hover{background:#dfe9f2}.index{flex:0 0 24px;font-weight:700;font-variant-numeric:tabular-nums}.outline>.primary{width:100%;margin-top:10px}.outline a{display:block;margin-top:12px;padding:0 8px;color:#355e86;font-size:14px}
.scope{padding:12px 14px;border-left:3px solid #b0673a;background:var(--workspace-bg);font-size:15px;line-height:1.6}.fields .wide{grid-column:span 2}.file input{font-size:14px}
.saved{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;padding:0;list-style:none}.saved li{display:flex;gap:3px}input[aria-invalid=true]{border-color:#b3261e!important}
figure{margin:18px 0 0}figure svg{display:block;width:100%;height:auto}figcaption{color:var(--muted-ink);font-size:13px;text-align:center}
.verdict{display:inline-block;margin:12px 0 4px;padding:7px 14px;border-radius:7px;font-size:15px;font-weight:700}.verdict small{display:block;font-weight:400}.verdict.pass{background:#dcefe2;color:#1d5b34}.verdict.fail{background:#f8dcd9;color:#8f1d16}.verdict.review{background:#f6ead0;color:#6b4b07}
.results td{font-variant-numeric:tabular-nums}.results td button{padding:5px 9px;font-size:13px}.results small{display:block;color:var(--muted-ink)}.results tr.fail strong{color:#b3261e}.results .group th{padding-top:14px;color:#355e86;font-size:15px}
.steps td{background:var(--soft-bg)}.step{display:grid;grid-template-columns:110px minmax(0,1fr) 130px 150px;gap:10px;padding:5px 0;border-bottom:1px dotted #c6d0db}.step>span:nth-child(3){font-weight:600}.step>span:last-child{color:var(--muted-ink);font-size:13px}
@media(max-width:1030px){.ep-page{grid-template-columns:minmax(0,1fr)}.outline{position:static;max-height:none}.outline nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.fields .wide{grid-column:auto}.step{grid-template-columns:80px minmax(0,1fr)}}
</style>
