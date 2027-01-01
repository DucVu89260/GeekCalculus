<script setup>
import { computed, reactive, ref, watch } from 'vue'
import RichText from './RichText.vue'
import { loadsOf } from '../connections/module-report.js'
import { ENVELOPE_NOTE, book, pickedOf } from '../sap/force-state.js'
import { buildJointCases, endAtColumn, jointMembers, keepJointCases, stationOf, usualEnd } from '../sap/joint-forces.js'
import { ROLES, roleText } from '../sap/roles.js'
import ForceCombos from './ForceCombos.vue'
import ForceFiles from './ForceFiles.vue'

/** Forces of every beam and of the column of one joint from a SAP2000 export, each member at its own position. */
const props = defineProps({ calculator: { type: Object, required: true }, form: { type: Object, required: true }, method: { type: String, required: true }, locale: { type: String, required: true } })
const emit = defineEmits(['use'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const say = pair => m(pair[0], pair[1])
const tag = props.locale === 'vi' ? 'vi-VN' : 'en-US'
const number = v => new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(Math.round(v * 100) / 100 || 0)
const metres = v => new Intl.NumberFormat(tag, { maximumFractionDigits: 3 }).format(v)
const applied = ref(false); const SHOWN = 100
const picks = reactive(Object.fromEntries(['right', 'left', 'front', 'back', 'column'].map(id => [id, { frame: '', at: 'end', custom: '' }])))

const frames = computed(() => book.value?.frames ?? [])
const frameOf = id => frames.value.find(f => f.frame === picks[id].frame)
const members = computed(() => jointMembers(props.form))
const joined = (f, id) => (id === 'column' ? null : endAtColumn(f, frameOf('column'), picks.column.at))
/** Frames that meet the column at the chosen joint come first, then the others by member type. */
const choices = computed(() => Object.fromEntries(members.value.map(({ id }) => {
  const near = frames.value.filter(f => joined(f, id)); const rest = frames.value.filter(f => !near.includes(f)); const order = id === 'column' ? ROLES : ['rafter', 'canopy', 'other', 'parapet', 'column']
  return [id, [{ label: m('Gặp cột tại nút', 'Meets the column at the joint'), list: near }, ...order.map(r => ({ label: say(roleText[r]), list: rest.filter(f => f.role === r) }))].filter(g => g.list.length)]
})))
function choose(id, name) {
  const p = picks[id]; p.frame = name; const f = frameOf(id); if (!f) return
  p.at = joined(f, id) ?? usualEnd(f.role)
  // A new column moves the joint: beams that meet it there take the end at the joint.
  if (id === 'column') follow()
}
function follow() { for (const { id } of members.value) { const end = id !== 'column' && frameOf(id) && picks[id].at !== 'custom' ? joined(frameOf(id), id) : null; if (end) picks[id].at = end } }
/** The only column, rafter or canopy of the files needs no choice. */
function start() {
  for (const p of Object.values(picks)) if (!frames.value.some(f => f.frame === p.frame)) p.frame = ''
  const only = role => { const list = frames.value.filter(f => f.role === role); return list.length === 1 ? list[0].frame : '' }
  if (!picks.column.frame && only('column')) choose('column', only('column'))
  const has = id => members.value.some(k => k.id === id)
  if (has('right') && !picks.right.frame && only('rafter')) choose('right', only('rafter'))
  if (has('left') && !picks.left.frame && only('canopy')) choose('left', only('canopy'))
}
watch(book, start, { immediate: true })

const types = computed(() => Object.fromEntries(['right', 'left', 'front', 'back'].map(id => [id, { type: props.form[id]?.type }])))
const names = computed(() => pickedOf(props.method))
const result = computed(() => (book.value && names.value.length ? buildJointCases(props.calculator, types.value, picks, frames.value, names.value) : null))
watch(result, () => { applied.value = false })
const loads = computed(() => loadsOf(props.calculator, types.value))
const nameOf = id => say(members.value.find(k => k.id === id)?.name ?? ['', ''])
const station = id => { const f = frameOf(id); const x = f ? stationOf(f, picks[id]) : null; return x === null ? '' : `Station = ${metres(x)} m` }
const wanting = computed(() => members.value.filter(k => k.id !== 'column' && !frameOf(k.id)).map(k => nameOf(k.id)))
const notes = computed(() => {
  const out = []; const r = result.value; const chosen = members.value.map(k => ({ id: k.id, f: frameOf(k.id) })).filter(k => k.f)
  if (r?.envelope) out.push(say(ENVELOPE_NOTE))
  if (r?.missing.length) out.push(m('Bỏ các tổ hợp không có đủ nội lực ở mọi thanh: ', 'Combinations without forces in every member are left out: ') + r.missing.slice(0, 6).map(k => `${k.combo} (${k.members.map(nameOf).join(', ')})`).join('; ') + (r.missing.length > 6 ? `; +${r.missing.length - 6}` : '') + '.')
  const same = chosen.filter((k, i) => chosen.findIndex(o => o.f === k.f && picks[o.id].at === picks[k.id].at && picks[o.id].custom === picks[k.id].custom) !== i); if (same.length) out.push(m(`Một thanh ở cùng vị trí đang được dùng cho nhiều phía: ${same.map(k => k.f.frame).join(', ')}. Hãy kiểm tra.`, `One frame at the same position is used on several sides: ${same.map(k => k.f.frame).join(', ')}. Check this.`))
  const column = frameOf('column')
  if (column?.joints && picks.column.at !== 'custom') { const off = chosen.filter(k => k.id !== 'column' && k.f.joints && picks[k.id].at !== joined(k.f, k.id)); if (off.length) out.push(m(`Theo bảng Connectivity, đầu đã chọn của thanh ${off.map(k => k.f.frame).join(', ')} không nằm tại nút đã chọn của cột. Hãy kiểm tra.`, `By the Connectivity table the chosen end of frame ${off.map(k => k.f.frame).join(', ')} is not at the chosen joint of the column. Check this.`)) }
  const unknown = chosen.filter(k => !k.f.joints); if (unknown.length) out.push(m('Tệp không có bảng Connectivity - Frame, nên chưa kiểm tra được các thanh có gặp nhau tại nút hay không.', 'Without the Connectivity - Frame table it was not checked that the members meet at the joint.'))
  if (!column) out.push(m('Chưa chọn cột: P và V_{c} bằng 0. Lực dọc lớn làm giảm khả năng chịu cắt của bụng cột, nên hãy chọn cột hoặc nhập P sau.', 'No column chosen: P and V_{c} are 0. A large axial force lowers the shear strength of the column web, so choose the column or enter P afterwards.'))
  if (r?.left.length) out.push(m('Trang này không nhận các thành phần sau, hãy kiểm tra riêng nếu đáng kể: ', 'This page does not take these components, check them separately if they matter: ') + r.left.map(k => `${nameOf(k.member)} ${k.key} = ${number(k.value)} ${k.unit}`).join('; ') + '.')
  if (r?.interpolated) out.push(m('Vị trí tùy chọn được nội suy giữa hai Station liền kề của cùng phần tử.', 'The custom position is interpolated between two neighbouring stations of one element.'))
  return out
})
const kept = ref(null)
function use() {
  const r = result.value; if (!r?.rows.length) return
  const { cases, all } = keepJointCases(props.calculator, props.form, r.rows); kept.value = all ? null : cases.length
  const list = members.value.filter(k => frameOf(k.id)).map(k => `${nameOf(k.id).toLowerCase()} ${picks[k.id].frame}`).join(', ')
  emit('use', { cases, text: m(`Đã lấy ${cases.length} trường hợp nội lực từ ${book.value.filename}: ${list}.`, `Took ${cases.length} force cases from ${book.value.filename}: ${list}.`) })
  applied.value = true
}
</script>

<template>
  <div id="cm-excel" class="excel" data-sap-joint>
    <div class="box">
      <ForceFiles :locale="locale" />
      <template v-if="book">
        <h4>{{ m('Thanh và vị trí tại nút', 'Members and positions at the joint') }}</h4>
        <div class="table-wrap"><table class="members"><thead><tr><th>{{ m('Cấu kiện của nút', 'Part of the joint') }}</th><th>{{ m('Thanh SAP2000', 'SAP2000 frame') }}</th><th>{{ m('Vị trí lấy nội lực', 'Position of the forces') }}</th><th></th></tr></thead>
          <tbody><tr v-for="k in members" :key="k.id" :data-joint-member="k.id"><td>{{ say(k.name) }}</td>
            <td><select :value="picks[k.id].frame" :aria-label="`${say(k.name)}: ${m('thanh SAP2000', 'SAP2000 frame')}`" data-joint-frame @change="choose(k.id, $event.target.value)"><option value="">{{ m('— chọn thanh —', '— choose a frame —') }}</option><optgroup v-for="g in choices[k.id]" :key="g.label" :label="g.label"><option v-for="f in g.list" :key="f.frame" :value="f.frame">{{ f.frame }}{{ f.section ? ` · ${f.section}` : '' }}</option></optgroup></select></td>
            <td><select v-model="picks[k.id].at" :aria-label="`${say(k.name)}: ${m('vị trí', 'position')}`" data-joint-at @change="k.id === 'column' && follow()"><option value="start">End I / End-offset I</option><option value="end">End J / End-offset J</option><option value="custom">{{ m('Vị trí khác', 'Other position') }}</option></select></td>
            <td><input v-if="picks[k.id].at === 'custom'" v-model="picks[k.id].custom" type="text" placeholder="0.5L; 3.2" :aria-label="`${say(k.name)}: ${m('vị trí tính từ End I', 'position from End I')}`" :aria-invalid="Boolean(frameOf(k.id)) && !station(k.id)" data-joint-custom> <span class="station">{{ station(k.id) }}</span></td></tr></tbody></table></div>
        <p class="hint">{{ m('Mặc định theo quy ước vẽ: cột lấy đỉnh (End J), kèo lấy đầu về phía mép mái (End J), canopy lấy đầu vào cột (End I). Kèo ở phía trong của cột giữa thường gặp cột tại End I.', 'Defaults follow the drawing convention: the top of the column (End J), the eave side of the rafter (End J), the column side of a canopy (End I). A rafter that starts at an interior column meets it at End I.') }}</p>

        <ForceCombos :method="method" :locale="locale" />

        <ul v-if="notes.length" class="alert" data-excel-notes><li v-for="n in notes" :key="n"><RichText :value="n" /></li></ul>
        <template v-if="result?.rows.length">
          <div class="table-wrap preview"><table><thead><tr><th>{{ m('Tổ hợp', 'Combination') }}</th><th v-for="[k, label, unit] in loads" :key="k" :title="say(label).replace(/[{}]/g, '')"><RichText :value="k === 'Pc' ? 'P' : k.replace(/^(.)(.)$/, '$1_{$2}')" /> ({{ unit }})</th></tr></thead>
            <tbody><tr v-for="(r, i) in result.rows.slice(0, SHOWN)" :key="i"><td>{{ r.combo }}{{ r.tail }}</td><td v-for="[k] in loads" :key="k">{{ number(r[k]) }}</td></tr></tbody></table></div>
          <p v-if="result.rows.length > SHOWN" class="hint">{{ m(`Đang hiện ${SHOWN} trong ${result.rows.length} dòng.`, `Showing ${SHOWN} of ${result.rows.length} rows.`) }}</p>
          <p class="hint"><RichText :value="m('Nội lực các thanh trong một dòng cùng tổ hợp. M = −M3 vì SAP2000 lấy M3 dương khi cánh dưới chịu kéo, còn trang này lấy dương khi cánh trên chịu kéo; N = P, V = V2. Các dầm phải có trục 2 hướng lên và dầm vào cánh cột nằm trong mặt phẳng trục mạnh của cột. Mỗi tổ hợp được tính cả khi có V_{c} và khi V_{c} = 0, vì ở nút góc lực cắt cột đã nằm trong N của kèo và không được trừ lần nữa.', 'The members of one row have the same combination. M = −M3, because M3 of SAP2000 is positive with the bottom flange in tension and this page takes the top flange in tension as positive; N = P, V = V2. The local axis 2 of the beams must point upward, and the beams on the column flange must lie in the strong plane of the column. Every combination is calculated with V_{c} and with V_{c} = 0, because in a knee joint the column shear is already in N of the rafter and must not be deducted again.')" /></p>
        </template>
        <p v-else class="hint">{{ wanting.length ? m(`Còn phải chọn thanh cho: ${wanting.join(', ')}. Phía không có dầm thì đặt liên kết là "Không có dầm".`, `Choose a frame for: ${wanting.join(', ')}. Set the connection to "No beam" on a side without one.`) : result?.unread.length ? m('Vị trí tùy chọn không đọc được hoặc nằm ngoài thanh. Mỗi thanh chỉ lấy một vị trí.', 'The custom position cannot be read or lies outside the frame. Each member takes one position.') : m('Chọn ít nhất một tổ hợp.', 'Choose at least one combination.') }}</p>
        <button type="button" class="primary" :disabled="!result?.rows.length" data-excel-use @click="use">{{ m('Đưa vào trang tính', 'Use on this page') }}</button>
        <span v-if="applied" class="hint name" role="status">{{ m('Đã thay bảng nội lực bên dưới.', 'The force table below was replaced.') }}</span>
        <p v-if="applied && kept" class="hint" data-joint-kept>{{ m(`Bảng giữ ${kept} trong ${result.rows.length} dòng: các dòng chi phối với kích thước hiện tại và các dòng lớn nhất theo từng tác động. Sau khi đổi nhiều kích thước, hãy bấm lại nút này.`, `The table keeps ${kept} of ${result.rows.length} rows: those that govern with the present sizes and the largest of each effect. Press the button again after large changes of the sizes.`) }}</p>
      </template>
    </div>
  </div>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.excel{margin:12px 0}.box{padding:4px 16px 16px;border:1px solid var(--surface-border);border-radius:8px;background:var(--soft-bg)}.name{margin-left:10px}.box ul.alert{padding-left:28px}
.members select{min-width:170px;max-width:280px}.members input{width:110px}.station{color:var(--muted-ink);font-size:14px;white-space:nowrap}
.preview{max-height:300px;overflow-y:auto}.preview td{font-variant-numeric:tabular-nums;white-space:nowrap}.preview th{position:sticky;top:0;background:var(--soft-bg);white-space:nowrap}
@media print{.excel{display:none}}
</style>
