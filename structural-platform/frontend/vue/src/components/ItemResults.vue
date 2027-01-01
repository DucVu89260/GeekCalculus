<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import CfsBeamReport from './CfsBeamReport.vue'
import { CALCULATORS } from '../../../../standards/wind/index.mjs'
import { moduleHref } from '../modules.js'
import { safeDocument } from '../projects/documents.js'
import { latest, listRecords, readRecord, removeRecord, setActiveItem } from '../projects/records.js'
import { SLOTS, calculatorsFor, differences, slotsOf, windInput } from '../projects/wind-input.js'

/** Results stored with one item. Works from the saved item, because the calculators read the saved one. */
const props = defineProps({ locale: { type: String, required: true }, project: { type: Object, required: true }, item: { type: Object, required: true }, dirty: Boolean })
const m = (a, b) => (props.locale === 'vi' ? a : b); const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const plain = text => text.replace(/[_^]\{([^}]*)\}/g, '$1')
const records = shallowRef([]); const problem = ref(''); const busy = ref(false); const printed = shallowRef(null); const picked = ref({})
async function run(work) { if (busy.value) return; busy.value = true; problem.value = ''; try { await work() } catch { problem.value = m('Máy chủ chưa phản hồi. Thử lại sau.', 'The server did not answer. Try again.') } finally { busy.value = false } }
watch(() => props.item.id, () => run(async () => { records.value = await listRecords(props.project.id, props.item.id) }), { immediate: true })

const day = v => new Date(/Z|[+-]\d\d:\d\d$/.test(v) ? v : `${v.replace(' ', 'T')}Z`).toLocaleString(props.locale === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })
const titleOf = r => plain(r.meta.titles?.[props.locale === 'vi' ? 0 : 1] ?? r.title)
const summaryOf = r => (Array.isArray(r.meta.summary?.[props.locale]) ? r.meta.summary[props.locale] : []).filter(Array.isArray)
/** Names of the values that changed in the item since the result was stored. */
function stale(record) {
  const calculator = CALCULATORS[record.module.replace('loads/wind/', '')]; if (!calculator) return []
  const fields = calculator.sections.flatMap(s => s.fields)
  return differences(record.meta.basis, windInput(calculator, props.project.data, props.item.data).form).map(d => { const f = fields.find(k => k.key === d.key); return f ? plain(say(f.label)) : d.key })
}
const wind = computed(() => slotsOf(props.item.data).map(slot => {
  const record = latest(records.value, 'wind', slot); const choices = calculatorsFor(props.item.data, slot)
  const used = record?.module.replace('loads/wind/', '')
  return { slot, record, changed: record ? stale(record) : [], choices: used && CALCULATORS[used] && !choices.includes(used) ? [used, ...choices] : choices, used, revisions: records.value.filter(r => r.kind === 'wind' && r.slot === slot).length }
}))
const choiceOf = row => picked.value[row.slot] ?? row.used ?? row.choices[0]
function calculate(row) { setActiveItem({ project: props.project.id, item: props.item.id, slot: row.slot }); window.location.hash = moduleHref(`loads/wind/${choiceOf(row)}`).split('#')[1] }
const print = record => run(async () => { const found = await readRecord(props.project.id, props.item.id, record.id); printed.value = found.payload.report; if (!safeDocument(printed.value?.vi)) { printed.value = null; problem.value = m('Bản này không có thuyết minh.', 'This revision holds no report.') } })
const remove = record => { if (window.confirm(m(`Xóa bản ${record.revision} của ${titleOf(record)}?`, `Delete revision ${record.revision} of ${titleOf(record)}?`))) run(async () => { records.value = await removeRecord(props.project.id, props.item.id, record.id) }) }
const build = ({ stored, locale, title, author, date }) => { const d = safeDocument(stored[locale] ?? stored.vi); return d && { ...d, title: title || d.title, author, date } }
</script>

<template>
  <section class="panel" data-item-wind><h3>{{ m('Tải gió của hạng mục', 'Wind loads of the item') }}</h3>
    <p class="hint">{{ m('Mỗi hạng mục có một phương án gió. Module gió lấy vận tốc, địa hình và kích thước từ hạng mục; lưu lại thì thành bản mới, bản cũ vẫn còn.', 'An item has one wind scheme. The wind calculators take the speed, the exposure and the sizes from the item. Storing again makes a new revision and keeps the old one.') }}</p>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p><p v-if="dirty" class="alert" role="status">{{ m('Hãy lưu hạng mục trước, vì module tính lấy số liệu đã lưu.', 'Save the item first: the calculators read the saved values.') }}</p>
    <div v-for="row in wind" :key="row.slot" class="result" :data-wind-slot="row.slot">
      <div class="title"><h4>{{ say(SLOTS[row.slot]) }}</h4><span class="state" :class="row.record ? (row.changed.length ? 'old' : 'done') : ''">{{ row.record ? (row.changed.length ? m('Cần tính lại', 'Calculate again') : m('Đã tính', 'Calculated')) : m('Chưa tính', 'Not calculated') }}</span></div>
      <template v-if="row.record"><p class="hint">{{ titleOf(row.record) }} · {{ m('bản', 'revision') }} {{ row.record.revision }} · {{ day(row.record.created_at) }}<template v-if="row.record.user_name"> · {{ row.record.user_name }}</template></p>
        <p v-if="row.changed.length" class="changed">{{ m('Khác với hạng mục', 'Different from the item') }}: {{ row.changed.join('; ') }}.</p>
        <dl><div v-for="(k, i) in summaryOf(row.record)" :key="i"><dt>{{ k[0] }}</dt><dd>{{ k[1] }}</dd></div></dl></template>
      <div class="line"><label>{{ m('Cách tính', 'Method') }}<select :value="choiceOf(row)" :data-wind-method="row.slot" @change="picked = { ...picked, [row.slot]: $event.target.value }"><option v-for="id in row.choices" :key="id" :value="id">{{ plain(say(CALCULATORS[id].title)) }}</option></select></label>
        <button type="button" class="primary" :disabled="dirty" :data-wind-open="row.slot" @click="calculate(row)">{{ row.record ? m('Mở để tính lại', 'Open to calculate again') : m('Tính', 'Calculate') }}</button>
        <template v-if="row.record"><button type="button" :disabled="busy" :data-record-print="row.slot" @click="print(row.record)">{{ m('Thuyết minh, PDF', 'Report, PDF') }}</button><button type="button" class="remove" :disabled="busy" :aria-label="m('Xóa bản này', 'Delete this revision')" @click="remove(row.record)">×</button></template></div>
    </div>
    <CfsBeamReport v-if="printed" :source="{ stored: printed }" :build="build" :locale="locale" @close="printed = null" />
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.result{padding:12px 0;border-top:1px solid var(--surface-border)}.title{display:flex;align-items:center;gap:12px}.title h4{margin:0}.state{padding:2px 10px;border:1px solid #c7d3e0;border-radius:20px;font-size:13px}.state.done{border-color:#8fc0a5;color:#1f6b45}.state.old{border-color:#d9a48a;color:#7a3414}.changed{margin:6px 0;color:#7a3414;font-size:14px}
dl{display:flex;flex-wrap:wrap;gap:8px 28px;margin:8px 0}dt{color:var(--muted-ink);font-size:13px}dd{margin:0;font-weight:650;font-size:15px}.line label{max-width:460px}
</style>
