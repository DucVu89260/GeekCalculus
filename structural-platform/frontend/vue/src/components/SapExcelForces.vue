<script setup>
import { computed, reactive, ref, watch } from 'vue'
import RichText from './RichText.vue'
import { ROLES, roleText } from '../sap/roles.js'
import { shiftPicker } from '../sap/shift-pick.js'
import { buildCases, usualEnds, usualRole } from '../sap/member-forces.js'
import { ENVELOPE_NOTE, book, pickedOf } from '../sap/force-state.js'
import ForceCombos from './ForceCombos.vue'
import ForceFiles from './ForceFiles.vue'

/** Takes the forces of one or more frames at a chosen position from a SAP2000 Excel export. */
const props = defineProps({ calculator: { type: Object, required: true }, form: { type: Object, default: null }, method: { type: String, required: true }, locale: { type: String, required: true } })
const emit = defineEmits(['use'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const say = pair => m(pair[0], pair[1])
const role = ref(usualRole(props.calculator.id)); const search = ref(''); const frames = ref([]); const ends = reactive({ ...usualEnds(role.value, props.calculator.id), custom: '' })
const SHOWN = 300

const ofRole = r => (book.value?.frames ?? []).filter(f => f.role === r)
const roles = computed(() => ROLES.map(r => ({ id: r, count: ofRole(r).length })))
/** Without the section table every frame is "other": the user's own choice of type then decides the position only. */
const typed = computed(() => roles.value.some(r => r.id !== 'other' && r.count > 0))
const listed = computed(() => { const words = search.value.trim().toUpperCase().split(/[\s,;]+/).filter(Boolean); const all = typed.value ? ofRole(role.value) : book.value?.frames ?? []; return words.length ? all.filter(f => words.some(w => f.frame.toUpperCase() === w || f.section.toUpperCase().startsWith(w))) : all })
const shown = computed(() => listed.value.slice(0, SHOWN))
const picked = computed(() => pickedOf(props.method))
const chosen = computed(() => (book.value?.frames ?? []).filter(f => frames.value.includes(f.frame)))
const result = computed(() => (chosen.value.length && picked.value.length ? buildCases(props.calculator, chosen.value, ends, picked.value) : null))
const number = v => new Intl.NumberFormat(props.locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 2 }).format(Math.round(v * 100) / 100 || 0)
const metres = v => new Intl.NumberFormat(props.locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 3 }).format(v)
const KEYS = [['P', 'kN'], ['V2', 'kN'], ['V3', 'kN'], ['T', 'kN·m'], ['M2', 'kN·m'], ['M3', 'kN·m']]

const endText = computed(() => {
  const upright = ['column', 'parapet'].includes(role.value)
  const at = { column: [['chân cột', 'column base'], ['đỉnh cột', 'column top']], parapet: [['chân', 'base'], ['đỉnh', 'top']], rafter: [['phía đỉnh mái', 'ridge side'], ['phía mép mái', 'eave side']], canopy: [['vào cột', 'at the column'], ['đầu ngoài', 'outer end']] }[role.value]
  const text = (i, name) => { const list = chosen.value.map(f => (i ? f.last : f.first)); const x = list.length ? (Math.max(...list) - Math.min(...list) < 1e-3 ? ` = ${metres(list[0])} m` : ` ${metres(Math.min(...list))}–${metres(Math.max(...list))} m`) : ''; return `${name}${at ? `, ${say(at[i])}` : ''} · Station${x}` }
  return [text(0, upright ? 'Position 0 / End I' : 'End I / End-offset I'), text(1, 'End J / End-offset J')]
})
const notes = computed(() => {
  const out = []; const list = chosen.value; const names = l => l.slice(0, 8).map(f => f.frame).join(', ') + (l.length > 8 ? '…' : '')
  const reversed = list.filter(f => f.direction === 'REVERSED'); if (reversed.length) out.push(m(`Thanh ${names(reversed)} vẽ ngược chiều quy ước: End I và End J bị đổi chỗ. Hãy chọn lại vị trí.`, `Frame ${names(reversed)} is drawn against the convention: End I and End J are swapped. Choose the position again.`))
  const shape = list.filter(f => f.direction === 'SHAPE'); if (shape.length) out.push(m(`Thanh ${names(shape)} có phương không giống loại cấu kiện đã nhận. Hãy kiểm tra.`, `The direction of frame ${names(shape)} does not look like its member type. Check it.`))
  const level = list.filter(f => f.direction === 'LEVEL'); if (level.length) out.push(m(`Không xác định được chiều vẽ của thanh ${names(level)}. Hãy kiểm tra End I nằm ở đâu.`, `The drawing direction of frame ${names(level)} cannot be told. Check where End I is.`))
  if (result.value?.rows.some(r => r.envelope)) out.push(say(ENVELOPE_NOTE))
  if (list.some(f => f.direction === 'UNKNOWN')) out.push(m('Tệp không có đủ bảng Connectivity - Frame và Joint Coordinates, nên chưa kiểm tra được chiều vẽ từ I đến J.', 'The file lacks the Connectivity - Frame and Joint Coordinates tables, so the direction from I to J was not checked.'))
  const lifted = list.filter(f => f.first > 1e-4); if (ends.start && ['column', 'parapet'].includes(role.value) && lifted.length) out.push(m(`Thanh ${names(lifted)} không có Station = 0 vì có offset ở End I. Đang lấy Station đầu tiên.`, `Frame ${names(lifted)} has no Station = 0 because of its offset at End I. The first station is used.`))
  const offset = list.filter(f => f.offsetJ > 1e-3); if (ends.end && offset.length) out.push(m(`Thanh ${names(offset)} có offset ở End J: SAP2000 chỉ xuất nội lực đến mép offset, không xuất tại nút.`, `Frame ${names(offset)} has an offset at End J: SAP2000 exports forces up to its face, not at the joint.`))
  if (result.value?.left.length) out.push(m('Module này không nhận các thành phần sau, hãy kiểm tra riêng nếu đáng kể: ', 'This calculator does not take these components, check them separately if they matter: ') + result.value.left.map(k => `${k.key} = ${number(k.value)} ${k.unit}`).join('; ') + '.')
  if (result.value?.missing.length) out.push(m('Excel không có nội lực tại các vị trí sau (tổ hợp bao không nội suy được giữa hai Station): ', 'The Excel file has no forces at these positions (an envelope cannot be interpolated between stations): ') + result.value.missing.slice(0, 8).join('; ') + '.')
  if (result.value?.rows.some(r => r.interpolated)) out.push(m('Vị trí tùy chọn được nội suy giữa hai Station liền kề của cùng phần tử.', 'The custom position is interpolated between two neighbouring stations of one element.'))
  return out
})
const applied = ref(false)
watch(result, () => { applied.value = false })
watch(role, r => { frames.value = only(); Object.assign(ends, usualEnds(r, props.calculator.id)) })
// A single frame needs no tick.
function only() { const list = typed.value ? ofRole(role.value) : book.value?.frames ?? []; return list.length === 1 ? [list[0].frame] : [] }
function start() { search.value = ''; if (typed.value && !ofRole(role.value).length) { role.value = roles.value.find(r => r.count)?.id ?? 'other'; Object.assign(ends, usualEnds(role.value, props.calculator.id)) } frames.value = only() }
if (book.value) start()

watch(book, () => { frames.value = []; if (book.value) start() })
const pickFrame = shiftPicker(); let shift = false
const toggle = (list, names, on) => (on ? [...new Set([...list, ...names])] : list.filter(n => !names.includes(n)))
function tickFrame(event, frame) { frames.value = toggle(frames.value, pickFrame(shown.value.map(f => f.frame), frame, shift), event.target.checked) }
const allFrames = on => { frames.value = toggle(frames.value, listed.value.map(f => f.frame), on) }
function use() {
  const r = result.value; if (!r?.cases.length) return
  emit('use', { cases: r.cases, text: m(`Đã lấy ${r.cases.length} tổ hợp nội lực từ ${book.value.filename}, thanh ${chosen.value.slice(0, 8).map(f => f.frame).join(', ')}${chosen.value.length > 8 ? '…' : ''}.`, `Took ${r.cases.length} force cases from ${book.value.filename}, frame ${chosen.value.slice(0, 8).map(f => f.frame).join(', ')}${chosen.value.length > 8 ? '…' : ''}.`) })
  applied.value = true
}
</script>

<template>
  <div id="cm-excel" class="excel" data-sap-excel>
    <div class="box">
      <ForceFiles :locale="locale" />
      <template v-if="book">
        <h4>{{ m('Cấu kiện', 'Members') }}</h4>
        <p v-if="!typed" class="hint">{{ m('Không nhận được loại cấu kiện theo tên tiết diện hoặc tên tệp. Hãy chọn loại để đặt vị trí mặc định, rồi chọn thanh theo số hiệu.', 'The member types could not be told from the section or file names. Choose the type to set the usual position, then choose frames by number.') }}</p>
        <div class="line"><label class="short">{{ m('Loại cấu kiện', 'Member type') }}<select v-model="role" data-excel-role><option v-for="r in roles" :key="r.id" :value="r.id" :disabled="typed && !r.count">{{ say(roleText[r.id]) }}{{ typed ? ` (${r.count})` : '' }}</option></select></label>
          <label>{{ m('Tìm số hiệu thanh hoặc tên tiết diện', 'Find frame number or section name') }}<input v-model="search" type="text" data-excel-search></label>
          <button type="button" data-excel-all @click="allFrames(true)">{{ m('Chọn tất cả', 'Select all') }} ({{ listed.length }})</button><button type="button" :disabled="!frames.length" @click="frames = []">{{ m('Bỏ chọn', 'Clear') }}</button></div>
        <div class="list" data-excel-frames><label v-for="f in shown" :key="f.frame" @click.capture="shift = $event.shiftKey"><input type="checkbox" :checked="frames.includes(f.frame)" :data-excel-frame="f.frame" @change="tickFrame($event, f.frame)"><span>{{ f.frame }}<small v-if="f.section"> · {{ f.section }}</small></span></label></div>
        <p v-if="listed.length > SHOWN" class="hint">{{ m(`Đang hiện ${SHOWN} trong ${listed.length} thanh. Hãy tìm để thu hẹp.`, `Showing ${SHOWN} of ${listed.length} frames. Search to narrow the list.`) }}</p>

        <h4>{{ m('Vị trí lấy nội lực', 'Position of the forces') }}</h4>
        <label class="check"><input v-model="ends.start" type="checkbox" data-excel-start>{{ endText[0] }}</label>
        <label class="check"><input v-model="ends.end" type="checkbox" data-excel-end>{{ endText[1] }}</label>
        <div class="line"><label>{{ m('Vị trí khác, tính từ End I (ví dụ 0.5L; 3.2)', 'Other positions from End I (e.g. 0.5L; 3.2)') }}<input v-model="ends.custom" type="text" data-excel-custom :aria-invalid="result?.error === 'CUSTOM'"></label></div>
        <p v-if="result?.error === 'CUSTOM'" class="alert">{{ m('Vị trí tùy chọn không đọc được hoặc nằm ngoài thanh.', 'The custom position cannot be read or lies outside the frame.') }}</p>

        <ForceCombos :method="method" :locale="locale" />

        <ul v-if="notes.length" class="alert" data-excel-notes><li v-for="n in notes" :key="n">{{ n }}</li></ul>
        <template v-if="result?.cases.length">
          <div class="table-wrap preview"><table><thead><tr><th>{{ m('Thanh', 'Frame') }}</th><th>{{ m('Vị trí', 'Position') }}</th><th>{{ m('Tổ hợp', 'Combination') }}</th><th v-for="[k, u] in KEYS" :key="k">{{ k }} ({{ u }})</th></tr></thead>
            <tbody><tr v-for="(r, i) in result.rows" :key="i"><td>{{ r.frame }}</td><td>{{ r.where }} · {{ metres(r.station) }} m</td><td>{{ r.combo }}<small v-if="r.envelope"> [{{ m('bao', 'env.') }} {{ r.envelope }}]</small></td><td v-for="[k] in KEYS" :key="k">{{ number(r.forces[k]) }}</td></tr></tbody></table></div>
          <p v-if="result.rows.length < result.total" class="hint">{{ m(`Giữ ${result.rows.length} trong ${result.total} dòng: bỏ các dòng trùng, và khi quá 200 dòng thì giữ các giá trị cực trị cùng các dòng lớn nhất.`, `${result.rows.length} of ${result.total} rows are kept: repeated rows are dropped, and beyond 200 rows the extremes and the largest rows stay.`) }}</p>
          <p class="hint"><RichText :value="m('N = P (dương là kéo), V = V2, M = M3, giữ dấu của SAP2000. Kích thước tiết diện và vật liệu vẫn chọn trong module.', 'N = P (tension positive), V = V2, M = M3, with the signs of SAP2000. Section sizes and materials are still chosen in the calculator.')" /></p>
        </template>
        <p v-else class="hint">{{ m('Chọn ít nhất một thanh, một vị trí và một tổ hợp.', 'Choose at least one frame, one position and one combination.') }}</p>
        <button type="button" class="primary" :disabled="!result?.cases.length" data-excel-use @click="use">{{ m('Đưa vào module', 'Use in this calculator') }}<template v-if="result?.cases.length"> ({{ result.cases.length }})</template></button>
        <span v-if="applied" class="hint name" role="status">{{ m('Đã thay bảng nội lực bên dưới.', 'The force table below was replaced.') }}</span>
      </template>
    </div>
  </div>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.excel{margin:12px 0}.box{padding:4px 16px 16px;border:1px solid var(--surface-border);border-radius:8px;background:var(--soft-bg)}.name{margin-left:10px}.box ul.alert{padding-left:28px}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 12px;max-height:210px;overflow-y:auto;padding:8px 10px;border:1px solid var(--surface-border);border-radius:7px;background:var(--workspace-bg)}.list.wide{grid-template-columns:repeat(auto-fill,minmax(310px,1fr))}
.list label{display:flex;align-items:flex-start;gap:7px;padding:3px 0;font-size:14px;overflow-wrap:anywhere;user-select:none}.list input{width:auto;margin-top:3px;flex:none}.list .off{opacity:.55}small{color:var(--muted-ink)}
.preview{max-height:300px;overflow-y:auto}.preview td{font-variant-numeric:tabular-nums;white-space:nowrap}.preview th{position:sticky;top:0;background:var(--soft-bg);white-space:nowrap}
@media print{.excel{display:none}}
</style>
