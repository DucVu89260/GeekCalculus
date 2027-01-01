<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import ItemBar from './ItemBar.vue'
import SapMemberDetail from './SapMemberDetail.vue'
import { sap2000DesignHref } from '../modules.js'
import { knowsPairing, newCode, waitForToken } from '../sap/pairing.js'
import { FAMILIES, parsePositions } from '../sap/design.js'
import { ROLES, directionText, roleText } from '../sap/roles.js'
import { CODES, WIND_PERIODS, factorText, hasWind } from '../sap/combos.js'
import { buildSapReport } from '../sap/item-report.js'
import { compactRead, expandRead } from '../sap/item-read.js'
import { shiftPicker } from '../sap/shift-pick.js'
import { documentsOf } from '../projects/documents.js'
import { modelBasis } from '../projects/item-basis.js'
import { SAP_MODULE, SAP_SLOTS } from '../projects/item-sap.js'
import { CHECKS, DIRECTIONS, MARKS, STATUS, reasonText } from '../sap/words.js'
import { classify, chooseMethod, collectLinks, comboMethod, confirmCombo, frames, inputKey, itemOf, openFile, openWorking, pickAll, pickFromSap, pickRecognised, readModel, reportable, reportSource, run, scan, setRole, setToken, setWind, shapeOf, showReport, state, upToDate, why, working, workingFile } from '../sap/workspace.js'

const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, required: true } })
const vi = computed(() => props.locale === 'vi'); const m = (a, b) => (vi.value ? a : b); const say = v => (Array.isArray(v) ? v[vi.value ? 0 : 1] : v ?? '')
const n = (v, k = 2) => (Number.isFinite(v) ? v.toLocaleString(vi.value ? 'vi-VN' : 'en-US', { maximumFractionDigits: k, minimumFractionDigits: k }) : '—')
const role = ref('all'); const query = ref(''); const open = ref(''); const filter = ref('all'); const typed = ref(''); const file = ref(null)
const list = computed(() => (void state.listVersion, state.inventory ? frames() : []))
const counts = computed(() => Object.fromEntries(ROLES.map(r => [r, list.value.filter(f => f.role === r).length])))
const shown = computed(() => { const q = query.value.trim().toLowerCase(); return list.value.filter(f => (!state.onlyChosen || state.chosen[f.frame]) && (role.value === 'all' || f.role === role.value) && (!q || `${f.frame} ${f.section}`.toLowerCase().includes(q))) })
const LIMIT = 300 // table rows drawn at once; the filter reaches the rest
const chosen = computed(() => list.value.filter(f => state.chosen[f.frame]).length)
const wrong = computed(() => list.value.filter(f => f.role !== 'other' && f.direction !== 'OK'))
const allShown = computed(() => shown.value.length > 0 && shown.value.every(f => state.chosen[f.frame]))
function mark(on) { const next = { ...state.chosen }; for (const f of shown.value) if (on) next[f.frame] = true; else delete next[f.frame]; state.chosen = next }
const POINTS = ['start', 'offsetI', 'middle', 'offsetJ', 'end']
const framePick = shiftPicker(); const comboPick = shiftPicker(); const pointPick = Object.fromEntries([...POINTS, 'all'].map(k => [k, shiftPicker()]))
function toggle(frame, event) { const on = event.target.checked; const next = { ...state.chosen }; for (const k of framePick(shown.value.slice(0, LIMIT).map(f => f.frame), frame, event.shiftKey)) if (on) next[k] = true; else delete next[k]; state.chosen = next }
function toggleCombo(name, event) { for (const k of comboPick(combos.value.filter(c => !c.why).map(c => c.item.name), name, event.shiftKey)) state.picked[k] = event.target.checked }
function togglePoint(r, k, event) { for (const key of pointPick[k](usedRoles.value, r, event.shiftKey)) state.positions[key][k] = event.target.checked }
const familyText = f => { const s = shapeOf(f); return s.family ? say(FAMILIES[s.family].label) : m('chưa hỗ trợ', 'not supported') }
const wrapped = f => ['nonprismatic', 8].includes(state.inventory.sections[f.section]?.type) || state.inventory.sections[f.section]?.components?.length > 0
const combos = computed(() => state.combos?.data.map(c => ({ item: c, why: why(c), method: comboMethod(c) })) ?? [])
const picked = computed(() => combos.value.filter(c => !c.why && state.picked[c.item.name]).length)
const noSection = computed(() => state.inventory?.skipped?.filter(f => f.reason === 'no_section').length ?? 0)
const unreadable = computed(() => Object.entries(state.inventory?.sections ?? {}).filter(([, s]) => s.error).map(([name]) => name))
const windy = computed(() => combos.value.some(c => hasWind(c.item)))
const usedRoles = computed(() => ROLES.filter(r => list.value.some(f => f.role === r && state.chosen[f.frame])))
const badCustom = r => parsePositions(state.positions[r].custom, 1e6) === null
const stale = computed(() => state.runKey && inputKey() !== state.runKey)
const results = computed(() => list.value.filter(f => state.results[f.frame]).map(f => ({ f, r: state.results[f.frame] })).filter(({ f, r }) => filter.value === 'all' || (ROLES.includes(filter.value) ? f.role === filter.value : r.status === filter.value)).sort((a, b) => (b.r.governing?.ratio ?? -1) - (a.r.governing?.ratio ?? -1)))
const tally = computed(() => { const all = Object.values(state.results); return ['PASS', 'FAIL', 'REVIEW', 'INPUT', 'UNSUPPORTED'].map(s => [s, all.filter(r => r.status === s).length]).filter(([, k]) => k) })
const linkText = (frame, end) => { const l = state.links[`${frame}:${end}`]; return l ? (l.result.status === 'COMPUTED' ? n(l.result.ratio, 2) : '?') : '—' }
const linkTone = (frame, end) => { const l = state.links[`${frame}:${end}`]; return l ? (l.result.status === 'COMPUTED' ? l.result.verdict.toLowerCase() : 'review') : '' }
const stage = computed(() => ({ scan: m('Đang tìm SAP2000…', 'Looking for SAP2000…'), model: m('Đang đọc model…', 'Reading the model…'), selection: m('Đang đọc lựa chọn trong SAP2000…', 'Reading the SAP2000 selection…'), file: m('Đang mở file…', 'Opening the file…'), run: { snapshot: m('Đang đọc tiết diện…', 'Reading the sections…'), forces: m('Đang đọc nội lực…', 'Reading the forces…'), design: m('Đang tính…', 'Calculating…') }[state.stage] })[state.busy] ?? '')
/** Name of the governing station, so that the face of an end offset is not taken for the joint. */
function pointName(frame, x) {
  const i = itemOf(frame); if (!i || !Number.isFinite(x)) return ''; const f = i.ends.faces; const at = v => Math.abs(x - v) <= 2e-4
  return f?.i > 0 && at(f.i) ? say(MARKS.offsetI) : f?.j > 0 && at(f.end) ? say(MARKS.offsetJ) : at(0) ? say(MARKS.start) : at(i.length_m) ? say(MARKS.end) : ''
}
const reporting = ref({ frame: '', turn: 0 }); const reportError = ref('')
const withReport = computed(() => reportable(results.value.map(x => x.f.frame)))
async function reportOf(names) { reportError.value = ''; try { await showReport(names, props.locale) } catch (error) { reportError.value = error.message } }
/** I/H opens the document at once; another section type opens its calculator from the member's own panel. */
function openReport(frame) { if (reportable([frame]).length) reportOf(frame); else { open.value = frame; reporting.value = { frame, turn: reporting.value.turn + 1 } } }
async function calculate(fresh) { await run({ fresh }); if (!state.error) { await nextTick(); document.getElementById('sap-results')?.scrollIntoView({ block: 'start' }) } }
async function useCode() { if (typed.value.trim()) setToken(typed.value); await scan(); if (!state.error && state.instances.length === 1) await readModel() }
/** The launcher starts outside the browser; this page stays open and takes the connection when it is ready. */
const waiting = ref(false); const late = ref(false); const code = ref(newCode()); let stopWaiting = () => {}
const launchHref = computed(() => sap2000DesignHref(props.locale, (void waiting.value, void state.model, knowsPairing()) ? code.value : ''))
function launch() {
  stopWaiting(); waiting.value = true; late.value = false; state.error = null
  const paired = knowsPairing() ? code.value : ''
  stopWaiting = waitForToken({ code: paired, onToken: async token => { waiting.value = false; code.value = newCode(); setToken(token); await useCode() }, onTimeout: () => { waiting.value = false; late.value = true } })
}
function cancelLaunch() { stopWaiting(); waiting.value = false; code.value = newCode() }
onBeforeUnmount(() => stopWaiting())
/** The member type and name filters are cleared so that every taken frame is visible. */
async function takeSelection(add) { await pickFromSap(add); if (!state.error) { role.value = 'all'; query.value = '' } }
function save(name, content, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
const stem = () => (state.model?.filename ?? 'model').replace(/\.sdb$/i, '')
function csv() {
  // Inputs of the governing case, so that a difference from SAP2000 can be traced from the file alone.
  const inputs = (frame, r) => { const i = itemOf(frame); const cb = r.governing?.cb; const s = r.detail?.packet?.input.section; const L = k => i?.lengths[k].value.toFixed(3)
    return [L('Lx'), L('Ly'), cb ? cb.lb.toFixed(3) : L('Lb'), L('Lz'), cb?.value.toFixed(3), ...['h_mm', 'bf_mm', 'tw_mm', 'tf_mm'].map(k => s?.[k]?.toFixed(1)), i?.job.material.value?.Fy_MPa, r.sap?.combo, r.sap?.station?.toFixed(3), [...r.notes.map(say), cb?.reason && reasonText(say(cb.reason), vi.value)].filter(Boolean).join('; ')] }
  // A leading quote keeps a name taken from the model from being read as a spreadsheet formula.
  const cell = v => { const t = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(t) && !Number.isFinite(Number(t)) ? `'${t}` : t).replaceAll('"', '""')}"` }
  const head = ['Frame', m('Loại', 'Type'), m('Tiết diện', 'Section'), 'L (m)', m('Tổ hợp', 'Combination'), 'x (m)', 'P (kN)', 'V2 (kN)', 'V3 (kN)', 'T (kN·m)', 'M2 (kN·m)', 'M3 (kN·m)', m('Kiểm tra', 'Check'), m('Điều khoản', 'Clause'), 'D/C', 'D/C SAP2000', m('Kết quả', 'Result'), m('Liên kết I', 'Connection I'), 'D/C I', m('Liên kết J', 'Connection J'), 'D/C J', 'Lx (m)', 'Ly (m)', 'Lb (m)', 'Lz (m)', 'Cb', 'h (mm)', 'bf (mm)', 'tw (mm)', 'tf (mm)', 'Fy (MPa)', m('Tổ hợp SAP2000', 'SAP2000 combination'), 'x SAP2000 (m)', m('Ghi chú', 'Notes')]
  const rows = list.value.filter(f => state.results[f.frame]).map(f => { const r = state.results[f.frame]; const g = r.governing; const links = ['I', 'J'].flatMap(e => { const l = state.links[`${f.frame}:${e}`]; return [l?.id, l?.result.ratio?.toFixed(3)] }); return [f.frame, say(roleText[f.role]), f.section, f.length_m.toFixed(3), g?.row.output_case, g?.row.station_m.toFixed(3), ...['P', 'V2', 'V3', 'T', 'M2', 'M3'].map(k => g?.row.forces[k]?.toFixed(2)), g && (say(CHECKS[g.check]) || g.check), g?.clause, g?.ratio?.toFixed(3), r.sap?.ratio.toFixed(3), say(STATUS[r.status]), ...links, ...inputs(f.frame, r)] })
  save(`${stem()}-design.csv`, '\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv')
}
async function load(event) { const f = event.target.files[0]; event.target.value = ''; if (f) await openFile(await f.text()) }
// Work for a project item: the read, the choices and the results are stored with it.
const context = shallowRef(null); const ready = computed(() => upToDate() && Object.keys(state.results).length > 0)
/** The data on the page belong to another item until the user says that both share the model. */
const foreign = computed(() => Boolean(context.value && state.model && state.item && state.item.id !== context.value.item.id))
const claim = basis => { state.item = { id: context.value.item.id, basis } }
async function openRecord(record) { const file = expandRead(record.payload); await openWorking(() => file); if (!state.error) claim(record.meta.basis) }
async function snapshot() {
  // A stored read opened again still shows the item as it was when SAP2000 was read.
  const now = modelBasis(context.value.project.data, context.value.item.data, context.value.records); const basis = (state.offline && state.item?.basis) || now
  const source = await reportSource(); const worst = Math.max(...source.members.map(k => k.result.governing?.ratio ?? 0)); const failed = source.members.filter(k => k.result.status === 'FAIL').length; const linkWorst = Math.max(0, ...source.links.map(k => k.result.ratio ?? 0))
  const summary = locale => { const t = (a, b) => (locale === 'vi' ? a : b); const f = v => v.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }); return [[t('Cấu kiện', 'Members'), String(source.members.length)], [t('Tổ hợp', 'Combinations'), `${source.combos.length} ${source.method}`], [t('D/C lớn nhất, cấu kiện', 'Largest D/C, members'), f(worst)], [t('Cấu kiện không đạt', 'Members not OK'), String(failed)], ...(source.links.length ? [[t('D/C lớn nhất, liên kết', 'Largest D/C, connections'), f(linkWorst)]] : [])] }
  const record = { title: source.model.slice(0, 200), meta: { titles: [source.model, source.model], ratio: Math.max(worst, linkWorst), verdict: failed || source.links.some(k => k.result.verdict === 'FAIL') ? 'FAIL' : [...source.members.map(k => k.result.status), ...source.links.map(k => k.result.verdict)].every(v => v === 'PASS') ? 'PASS' : 'REVIEW', basis, readAt: source.readAt, summary: { vi: summary('vi'), en: summary('en') } }, payload: { ...compactRead(working()), report: documentsOf(buildSapReport, source) } }
  claim(basis); return record
}
onMounted(() => { collectLinks(props.user); if (state.token && !state.model && !state.busy) useCode() })
</script>

<template>
  <section class="sap-design" data-sap-design>
    <header><h2>{{ m('Thiết kế cấu kiện từ SAP2000', 'Member design from SAP2000') }}</h2><p class="hint">{{ m('Chọn cấu kiện trong model, tính theo tổ hợp nguy hiểm nhất, rồi gán liên kết hai đầu. Kiểm tra bền theo AISC 360-10.', 'Pick members in the model, check them for the most dangerous combination, then assign the end connections. Strength checks follow AISC 360-10.') }}</p></header>
    <ItemBar :locale="locale" kind="sap" :module="SAP_MODULE" :slots="SAP_SLOTS" :ready="ready && !foreign && !state.busy" :keep="!!state.model" :snapshot="snapshot" @context="context = $event" @open="openRecord" />
    <p v-if="foreign" class="alert" data-foreign>{{ m('Model đang mở trên trang là của hạng mục khác.', 'The model on this page belongs to another item.') }} <button type="button" @click="claim(null)">{{ m('Dùng chung cho hạng mục này', 'Use it for this item too') }}</button></p>
    <p v-else-if="context && state.model && !ready" class="hint">{{ m('Tính cấu kiện trước khi lưu vào hạng mục. Chỉ lưu các thanh và tổ hợp đã chọn.', 'Calculate the members before storing. Only the chosen frames and combinations are stored.') }}</p>
    <p v-if="state.error" class="alert" role="alert" data-error>{{ say(state.error) }} <a v-if="state.error[2] === 'OLD_KIT'" :href="'./sap2000-api/26.2.0/API_IF_SAP26.2.0_V2.zip'" download>{{ m('Tải bộ kết nối mới', 'Download the new connector') }}</a></p>
    <p v-if="state.notice" class="notice" role="status">{{ say(state.notice) }}</p>

    <section class="panel"><h3>1. {{ m('Kết nối model', 'Connect to the model') }}</h3>
      <p v-if="state.model" data-model><strong>{{ state.model.filename }}</strong> · {{ list.length }} {{ m('thanh', 'frames') }} · {{ state.combos.data.length }} {{ m('tổ hợp', 'combinations') }}<template v-if="state.offline"> · {{ m('mở từ file, không cần SAP2000', 'opened from a file, SAP2000 not needed') }}</template></p>
      <p v-if="state.model && noSection" class="hint" data-skipped>{{ m(`Bỏ qua ${noSection} thanh không gán tiết diện (None).`, `${noSection} frames without a section (None) are left out.`) }}</p>
      <p v-if="state.model && unreadable.length" class="alert" data-unreadable>{{ m('Bỏ qua các thanh có tiết diện SAP2000 không đọc được', 'Frames left out because SAP2000 could not read their section') }}: {{ unreadable.join(', ') }}</p>
      <ol v-if="!state.model" class="hint"><li>{{ m('Mở SAP2000 v26.2.0 và model đã chạy phân tích.', 'Open SAP2000 v26.2.0 with an analysed model.') }}</li><li>{{ m('Bấm "Mở kết nối SAP2000". Windows hỏi quyền Administrator: chọn Yes. Trang này tự đọc model khi đã kết nối.', 'Press "Open SAP2000 connection". Windows asks for Administrator permission: choose Yes. This page reads the model once connected.') }}</li><li>{{ m('Lần đầu trên máy này:', 'First time on this PC:') }} <a href="./sap2000-api/26.2.0/API_IF_SAP26.2.0_V2.zip" download>{{ m('tải bộ kết nối', 'download the connector') }}</a>, {{ m('giải nén vào C:\\geek_calculus\\SAP2000-API và chạy install-web-launcher.cmd. Nếu đã cài bản cũ, tải lại và giải nén đè lên.', 'extract it to C:\\geek_calculus\\SAP2000-API and run install-web-launcher.cmd. If an older version is installed, download it again and extract over it.') }}</li></ol>
      <div class="line"><a class="button" :class="{ primary: !state.token }" :href="launchHref" data-action="launch" @click="launch">{{ m('Mở kết nối SAP2000', 'Open SAP2000 connection') }}</a>
        <label v-if="state.instances.length > 1">SAP2000<select v-model="state.pid"><option v-for="i in state.instances" :key="i.pid" :value="i.pid">{{ i.filename ?? i.model }} (PID {{ i.pid }})</option></select></label>
        <button v-if="state.token" type="button" :class="{ primary: !state.model }" :disabled="!!state.busy" data-action="read" @click="state.instances.length ? readModel() : useCode()">{{ state.model ? m('Đọc lại model', 'Read the model again') : m('Đọc model', 'Read the model') }}</button>
        <button type="button" :disabled="!!state.busy" @click="file.click()">{{ m('Mở file làm việc', 'Open a working file') }}</button><input ref="file" type="file" accept=".json,application/json" hidden data-open-file @change="load">
        <button v-if="state.model" type="button" data-action="save" @click="save(`${stem()}-geekcalculus.json`, workingFile(), 'application/json')">{{ m('Lưu file làm việc', 'Save a working file') }}</button></div>
      <p v-if="waiting" class="notice" role="status" data-waiting>{{ m('Đang chờ SAP2000 kết nối. Giữ trang này mở; lần đầu có thể mất vài phút.', 'Waiting for the SAP2000 connection. Keep this page open; the first time can take a few minutes.') }} <button type="button" @click="cancelLaunch">{{ m('Hủy', 'Cancel') }}</button></p>
      <p v-if="late" class="alert" role="alert">{{ m('Chưa nhận được kết nối. Xem cửa sổ connector có báo lỗi không rồi bấm lại.', 'No connection arrived. Check the connector window for an error and press again.') }}</p>
      <details v-if="!state.token"><summary>{{ m('Nhập mã kết nối bằng tay', 'Enter the connection code by hand') }}</summary><div class="line"><label>{{ m('Mã kết nối', 'Connection code') }}<input v-model="typed" type="password" autocomplete="off"></label><button type="button" :disabled="!typed.trim() || !!state.busy" @click="useCode">{{ m('Kết nối', 'Connect') }}</button></div></details>
    </section>

    <template v-if="state.model">
      <section class="panel"><h3>2. {{ m('Chọn cấu kiện', 'Pick members') }}</h3>
        <div class="fields"><label v-for="r in ROLES.slice(0, 4)" :key="r">{{ say(roleText[r]) }}: {{ m('tiền tố', 'prefix') }}<input v-model="state.prefixes[r]" type="text" maxlength="40" :data-prefix="r" @change="classify"><small>{{ m('Trục', 'Axis') }} {{ say(directionText[r]) }}</small></label></div>
        <div class="line from-sap"><button v-if="!state.offline" type="button" class="primary" :disabled="!!state.busy" data-action="pick-sap" @click="takeSelection(false)">{{ m('Lấy thanh đang chọn trong SAP2000', 'Take the frames selected in SAP2000') }}</button><button v-if="!state.offline" type="button" :disabled="!!state.busy" data-action="add-sap" @click="takeSelection(true)">{{ m('Thêm vào lựa chọn', 'Add to the choice') }}</button><button type="button" data-action="pick-recognised" @click="pickRecognised">{{ m('Chọn mọi cấu kiện đã nhận loại', 'Pick all recognised members') }}</button></div>
        <p v-if="!state.offline" class="hint">{{ m('Quét chọn thanh trong cửa sổ SAP2000, rồi bấm nút này. Không cần đọc lại model.', 'Select frames in the SAP2000 window, then press this button. The model need not be read again.') }}</p>
        <div class="choices" role="group" :aria-label="m('Loại cấu kiện', 'Member type')"><button type="button" :class="{ active: role === 'all' }" :aria-pressed="role === 'all'" @click="role = 'all'">{{ m('Tất cả', 'All') }} {{ list.length }}</button><button v-for="r in ROLES" :key="r" type="button" :class="{ active: role === r }" :aria-pressed="role === r" :data-role="r" @click="role = r">{{ say(roleText[r]) }} {{ counts[r] }}</button></div>
        <div class="line"><label>{{ m('Lọc theo tên thanh hoặc tiết diện', 'Filter by frame or section name') }}<input v-model="query" type="search"></label><label class="check only"><input v-model="state.onlyChosen" type="checkbox" data-only-chosen>{{ m('Chỉ hiện thanh đã chọn', 'Show picked frames only') }}</label><strong class="count" data-chosen>{{ m('Đã chọn', 'Picked') }} {{ chosen }}</strong></div>
        <p v-if="wrong.length" class="alert" data-direction>{{ m('Trục địa phương cần xem lại', 'Local axes to review') }}: {{ wrong.slice(0, 12).map(f => f.frame).join(', ') }}{{ wrong.length > 12 ? '…' : '' }}. {{ m('Đầu I và J của các thanh này không theo quy ước, nên đầu/cuối và liên kết sẽ đổi chỗ.', 'Ends I and J of these frames do not follow the convention, so start/end and the connections are swapped.') }}</p>
        <p class="hint">{{ m('Giữ Shift rồi bấm ô thứ hai để tick hoặc bỏ tick cả dãy dòng ở giữa. Dùng được ở mọi bảng có ô tick.', 'Hold Shift and click a second box to tick or untick all rows in between. This works in every table with tick boxes.') }}</p>
        <div class="table-wrap tall"><table><thead><tr><th><input type="checkbox" :checked="allShown" :aria-label="m('Chọn tất cả thanh đang hiện', 'Pick all shown frames')" @change="mark($event.target.checked)"></th><th>{{ m('Thanh', 'Frame') }}</th><th>{{ m('Loại', 'Type') }}</th><th>{{ m('Tiết diện', 'Section') }}</th><th>{{ m('Module tính', 'Calculator') }}</th><th>L (m)</th><th>{{ m('Chiều trục', 'Axis direction') }}</th></tr></thead>
          <tbody><tr v-for="f in shown.slice(0, LIMIT)" :key="f.frame"><td><input type="checkbox" :checked="!!state.chosen[f.frame]" :aria-label="`${m('Chọn', 'Pick')} ${f.frame}`" @mousedown.shift.prevent @click="toggle(f.frame, $event)"></td><td>{{ f.frame }}</td><td><select :value="f.role" :aria-label="`${m('Loại', 'Type')} ${f.frame}`" @change="setRole(f.frame, $event.target.value)"><option v-for="r in ROLES" :key="r" :value="r">{{ say(roleText[r]) }}</option></select></td>
            <td>{{ f.section }}<small v-if="wrapped(f)">non-prismatic</small></td><td>{{ familyText(f) }}</td><td class="num">{{ n(f.length_m) }}</td><td :class="{ warn: f.role !== 'other' && f.direction !== 'OK' }">{{ f.role === 'other' ? '—' : say(DIRECTIONS[f.direction]) }}</td></tr></tbody></table></div>
        <p v-if="shown.length > LIMIT" class="hint">{{ m(`Đang hiện ${LIMIT} trong ${shown.length} thanh; dùng ô lọc để thu hẹp.`, `Showing ${LIMIT} of ${shown.length} frames; use the filter to narrow the list.`) }}</p>
      </section>

      <section class="panel"><h3>3. {{ m('Tổ hợp tải trọng', 'Load combinations') }}</h3>
        <div class="line"><div class="choices" role="group" :aria-label="m('Phương pháp', 'Method')"><button v-for="k in ['LRFD', 'ASD']" :key="k" type="button" :class="{ active: state.method === k }" :aria-pressed="state.method === k" :data-method="k" @click="state.method = k; chooseMethod()">{{ k }}</button></div>
          <label class="short">{{ m('Bộ tiêu chuẩn của file', 'Code pair of this file') }}<select v-model="state.code" data-code @change="pickAll"><option v-for="c in CODES" :key="c.id" :value="c.id">{{ c.asce }} / {{ c.aisc }}</option></select></label>
          <label v-if="windy" class="short">{{ m('Chu kỳ lặp của gió (năm)', 'Wind return period (years)') }}<select :value="state.wind" data-wind @change="setWind($event.target.value)"><option value="">{{ m('Chưa xác nhận', 'Not confirmed') }}</option><option v-for="w in WIND_PERIODS" :key="w">{{ w }}</option></select></label>
          <strong class="count" data-picked>{{ m('Dùng', 'Using') }} {{ picked }}/{{ combos.length }}</strong></div>
        <p v-if="windy && !state.wind" class="alert" data-wind-alert>{{ m('Tổ hợp có gió chưa được dùng: hãy xác nhận chu kỳ lặp của tải gió đã nhập trong model.', 'Wind combinations are not used yet: confirm the return period of the wind loads entered in the model.') }}</p>
        <p v-if="state.code !== '7-10'" class="alert">{{ m('Tổ hợp được nhận theo', 'Combinations are read as') }} ASCE {{ state.code }}, {{ m('nhưng cấu kiện và liên kết vẫn kiểm tra theo AISC 360-10. Phần 360-16/22 chưa mở.', 'but members and connections are still checked to AISC 360-10. AISC 360-16/22 is not available yet.') }}</p>
        <div class="table-wrap tall"><table><thead><tr><th></th><th>{{ m('Tổ hợp', 'Combination') }}</th><th>{{ m('Hệ số', 'Factors') }}</th><th>{{ m('Phương pháp', 'Method') }}</th><th>{{ m('Ghi chú', 'Note') }}</th></tr></thead>
          <tbody><tr v-for="c in combos" :key="c.item.name" :class="{ off: c.why }"><td><input type="checkbox" :disabled="!!c.why" :checked="!c.why && !!state.picked[c.item.name]" :aria-label="c.item.name" @mousedown.shift.prevent @click="toggleCombo(c.item.name, $event)"></td><td>{{ c.item.name }}</td><td>{{ factorText(c.item) || '—' }}</td>
            <td><select v-if="!c.item.envelope" :value="c.method ?? ''" :aria-label="`${m('Phương pháp', 'Method')} ${c.item.name}`" @change="confirmCombo(c.item, $event.target.value)"><option value="" disabled>{{ m('Xác nhận…', 'Confirm…') }}</option><option>LRFD</option><option>ASD</option><option value="SERVICE">{{ m('Sử dụng', 'Service') }}</option></select><span v-else>{{ m('Bao', 'Envelope') }}</span></td><td>{{ say(c.why) }}</td></tr></tbody></table></div>
      </section>

      <section class="panel"><h3>4. {{ m('Vị trí nội lực và chiều dài tính toán', 'Force positions and design lengths') }}</h3>
        <div class="table-wrap"><table class="set"><thead><tr><th>{{ m('Loại', 'Type') }}</th><th v-for="k in POINTS" :key="k">{{ say(MARKS[k]) }}</th><th>{{ m('Tùy chọn', 'Custom') }}</th><th>{{ m('Mọi station', 'All stations') }}</th><th>Lx (m)</th><th>Ly (m)</th><th>Lb (m)</th></tr></thead>
          <tbody><tr v-for="r in usedRoles" :key="r" :data-set="r"><td>{{ say(roleText[r]) }}</td><td v-for="k in POINTS" :key="k"><input type="checkbox" :checked="!!state.positions[r][k]" :aria-label="`${say(roleText[r])} ${say(MARKS[k])}`" :data-point="k" @mousedown.shift.prevent @click="togglePoint(r, k, $event)"></td><td><input v-model="state.positions[r].custom" class="wide" type="text" placeholder="0.25L; 3.2" :aria-invalid="badCustom(r)" data-custom></td><td><input type="checkbox" :checked="!!state.positions[r].all" :aria-label="`${say(roleText[r])} ${m('Mọi station', 'All stations')}`" data-all @mousedown.shift.prevent @click="togglePoint(r, 'all', $event)"></td><td v-for="k in ['Lx', 'Ly', 'Lb']" :key="k"><input v-model="state.lengths[r][k]" type="number" min="0" step="any" :placeholder="m('tự động', 'auto')" :data-length="k"></td></tr></tbody></table></div>
        <p class="hint" data-point-hint>{{ m('End-offset I, J là mặt liên kết theo End Length Offset trong SAP2000. "Đầu (I)" và "Cuối (J)" lấy tại nút ở chân cột; ở các đầu khác có end-offset thì lấy tại mặt liên kết.', 'End-offset I, J are the support faces given by the End Length Offsets in SAP2000. "Start (I)" and "End (J)" are taken at the joint for a column base, and at the face for any other end with an offset.') }}</p>
        <p class="hint">{{ m('Vị trí tính từ đầu I: "0.25L" là một phần chiều dài, "3.2" là mét. Bật "Mọi station" để không bỏ sót tiết diện nguy hiểm giữa các điểm đã chọn.', 'Positions are measured from End I: "0.25L" is a fraction of the length, "3.2" is in metres. Keep "All stations" on so that no critical section between the chosen points is missed.') }} {{ m('Để trống Lx, Ly, Lb thì lấy theo Unbraced Length Ratio (Major, Minor, LTB) đã điền trong SAP2000. Thanh chưa điền sẽ có cảnh báo.', 'Empty Lx, Ly, Lb use the Unbraced Length Ratios (Major, Minor, LTB) entered in SAP2000. Frames without them get a warning.') }}</p>
        <label class="short">{{ m('Chiều dài nhân với ratio của SAP2000', 'Length multiplied by the SAP2000 ratios') }}<select v-model="state.settings.lengthBase" data-length-base><option value="frame">{{ m('Cả thanh, từ nút I đến nút J', 'Whole frame, joint I to joint J') }}</option><option value="clear">{{ m('Chiều dài thông thủy giữa hai end-offset', 'Clear length between the end offsets') }}</option></select></label>
        <label class="short">{{ m('Cb của I/H', 'Cb for I/H') }}<select v-model="state.settings.cb" data-cb-mode><option value="F11">{{ m('F1-1 theo biểu đồ M3 của SAP2000', 'F1-1 from the SAP2000 M3 diagram') }}</option><option value="CONSERVATIVE">Cb = 1</option></select></label>
        <details><summary>{{ m('Tùy chọn cho thép hộp, thép góc và chữ T', 'Options for boxes, angles and tees') }}</summary><div class="fields">
          <label>{{ m('Chế tạo thép hộp, ống', 'HSS fabrication') }}<select v-model="state.settings.fabrication"><option value="ERW">ERW</option><option value="SAW">SAW</option></select></label>
          <label>{{ m('Liên kết hai thép góc', 'Double angle connectors') }}<select v-model="state.settings.connector"><option value="welded">{{ m('Hàn hoặc bu lông siết căng', 'Welded or pretensioned') }}</option><option value="snug">{{ m('Bu lông siết chặt vừa', 'Snug-tight bolts') }}</option></select></label>
          <label>{{ m('Khoảng cách điểm nối a (mm)', 'Connector spacing a (mm)') }}<input v-model.number="state.settings.spacing" type="number" min="1"></label></div></details>
        <div class="line"><button type="button" class="primary big" :disabled="!!state.busy || !chosen || !picked || usedRoles.some(badCustom)" data-action="run" @click="calculate(false)">{{ m(`Tính ${chosen} cấu kiện`, `Calculate ${chosen} members`) }}</button><button v-if="state.runKey && !state.offline" type="button" :disabled="!!state.busy" @click="calculate(true)">{{ m('Đọc lại nội lực rồi tính', 'Read the forces again and calculate') }}</button></div>
      </section>

      <section v-if="state.runKey" id="sap-results" class="panel"><h3>5. {{ m('Kết quả và liên kết', 'Results and connections') }} · {{ state.method }}</h3>
        <p v-if="stale" class="alert" role="status" data-stale>{{ m('Lựa chọn đã đổi sau lần tính này. Bấm Tính để cập nhật.', 'The choices changed after this calculation. Press Calculate to update.') }}</p>
        <div class="line"><div class="choices"><button type="button" :class="{ active: filter === 'all' }" @click="filter = 'all'">{{ m('Tất cả', 'All') }}</button><button v-for="[s, k] in tally" :key="s" type="button" :class="{ active: filter === s }" :data-tally="s" @click="filter = s">{{ say(STATUS[s]) }} {{ k }}</button></div><button type="button" data-action="csv" @click="csv">{{ m('Xuất CSV', 'Export CSV') }}</button><button v-if="withReport.length" type="button" class="primary" data-action="report-all" @click="reportOf(withReport)">{{ m(`Thuyết minh ${withReport.length} thanh I/H`, `Report of ${withReport.length} I/H members`) }}</button></div>
        <p v-if="reportError" class="alert" role="alert">{{ reportError }}</p>
        <div class="table-wrap"><table class="results"><thead><tr><th>{{ m('Thanh', 'Frame') }}</th><th>{{ m('Loại', 'Type') }}</th><th>{{ m('Tiết diện', 'Section') }}</th><th>D/C</th><th>D/C SAP2000</th><th>{{ m('Kết quả', 'Result') }}</th><th>{{ m('Tổ hợp nguy hiểm', 'Governing combination') }}</th><th>x (m)</th><th>{{ m('Kiểm tra', 'Check') }}</th><th>{{ m('LK', 'Conn.') }} I</th><th>{{ m('LK', 'Conn.') }} J</th><th>{{ m('Thuyết minh', 'Report') }}</th></tr></thead>
          <tbody><template v-for="{ f, r } in results.slice(0, LIMIT)" :key="f.frame"><tr :data-result="f.frame" :class="{ opened: open === f.frame }"><td><button type="button" class="open" :aria-expanded="open === f.frame" @click="open = open === f.frame ? '' : f.frame; reporting.frame = ''">{{ f.frame }}</button></td><td>{{ say(roleText[f.role]) }}</td><td>{{ f.section }}</td><td class="num"><strong>{{ n(r.governing?.ratio, 3) }}</strong></td><td class="num">{{ n(r.sap?.ratio, 3) }}</td><td><span class="tag" :class="r.status.toLowerCase()">{{ say(STATUS[r.status]) }}</span></td><td>{{ r.governing?.row.output_case ?? '—' }}</td><td class="num">{{ n(r.governing?.row.station_m) }}<small v-if="r.governing">{{ pointName(f.frame, r.governing.row.station_m) }}</small></td><td>{{ r.governing ? say(CHECKS[r.governing.check]) || r.governing.check : reasonText(say(r.reason), vi) }}</td><td v-for="e in ['I', 'J']" :key="e"><span class="tag" :class="linkTone(f.frame, e)">{{ linkText(f.frame, e) }}</span></td><td><button v-if="r.detail" type="button" class="see" :data-report="f.frame" @click="openReport(f.frame)">{{ m('Xem', 'View') }}</button><template v-else>—</template></td></tr>
            <tr v-if="open === f.frame" class="more"><td colspan="12"><SapMemberDetail :frame="f.frame" :report="reporting.frame === f.frame ? reporting.turn : 0" :locale="locale" :user="user" /></td></tr></template></tbody></table></div>
        <p class="hint">{{ m('Bấm “Xem” để mở thuyết minh của từng thanh, hoặc nút Thuyết minh để xem và in gộp các thanh I/H đang hiện. Bấm tên thanh để xem nội lực, chiều dài và chọn liên kết tại đầu I, J. K = 1 (Direct Analysis Method). I/H tính bằng chính module I/H Symmetric.', 'Press “View” for the report of one member, or the Report button to read and print all I/H members shown in one document. Press a frame name for its forces and lengths, and to choose the connections at ends I and J. K = 1 (Direct Analysis Method). I/H members use the I/H Symmetric calculator itself.') }}</p>
      </section>
    </template>
    <div v-if="state.busy" class="busy" role="status"><span>{{ stage }}</span><progress :value="state.progress || null" max="1" /></div>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.sap-design{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:16px;color:#23395d}header h2{margin:0;font-size:22px}header .hint{margin-bottom:0}
.notice{margin:0;padding:10px 14px;border-radius:7px;background:#e4edf6;font-size:15px}.sap-design>.alert{margin:0}.sap-design>.alert,.notice{position:sticky;top:8px;z-index:5}
.button{display:inline-block;padding:8px 14px;border:1px solid #9cb0c6;border-radius:7px;background:var(--field-bg);color:#23395d;font-size:15px;text-decoration:none}.button.primary{background:#23395d;color:#fff}.button:focus-visible{outline:3px solid #8bb6df;outline-offset:2px}
.big{padding:11px 22px;font-size:16px}.line .only{flex:0 0 auto;flex-direction:row;align-items:center;margin:0;padding:9px 0}.only input{margin:0;width:18px;height:18px}.from-sap{margin-bottom:0}.count{padding:9px 0;background:none;font-size:15px}small{display:block;color:var(--muted-ink);font-size:12px}td{color:#23395d}
.tall{max-height:380px;overflow:auto;border:1px solid var(--surface-border);border-radius:7px}.tall thead th{position:sticky;top:0;z-index:1;background:var(--navigation-bg)}
td input[type=checkbox],th input[type=checkbox]{width:18px;min-width:0;height:18px}.fields{align-items:start}.set td input[type=number]{width:104px;min-width:0}.wide{min-width:130px!important}input[aria-invalid=true]{border-color:#b3261e!important}
.num{text-align:right;font-variant-numeric:tabular-nums}.warn{color:#9a4a12;font-weight:600}tr.off td{color:var(--muted-ink)}details{margin-top:8px;font-size:15px}summary{cursor:pointer;color:#355e86}
.open,.see{padding:5px 11px}.opened>td{background:#e4edf6}.more>td{padding:0 8px;background:var(--workspace-bg)}
.tag{padding:3px 9px;border-radius:6px;white-space:nowrap;font-variant-numeric:tabular-nums}.tag.pass{background:#dcefe2;color:#1d5b34}.tag.fail{background:#f8dcd9;color:#8f1d16}.tag.review,.tag.input{background:#f6ead0;color:#6b4b07}.tag.unsupported{background:#e6e9ee;color:#46536a}
.busy{position:fixed;right:20px;bottom:20px;z-index:40;display:flex;align-items:center;gap:12px;padding:12px 18px;border-radius:9px;background:#23395d;color:#fff;font-size:15px}.busy progress{width:140px}
</style>
