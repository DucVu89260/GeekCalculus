<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { activeItem, addRecord, latest, listRecords, readProject, readRecord, setActiveItem } from '../projects/records.js'
import { slotOf } from '../projects/calc-record.js'
import { projectHref } from '../modules.js'

/**
 * Bar of a calculator that works for a project item: it reads the item, opens the newest result of this calculator and stores a new one.
 * With `name` instead, the result goes to the place of that name, and every calculation of this module is offered.
 * `keep` leaves the page as it is: the stored result is then opened by its button only.
 * `slots` are [key, [vi, en]] places a result can go to. `snapshot()` returns { title, meta, payload } or a promise of it, or null when nothing is calculated.
 */
const props = defineProps({ locale: { type: String, required: true }, kind: { type: String, required: true }, module: { type: String, required: true }, slots: { type: Array, default: () => [] }, name: { type: String, default: null }, ready: Boolean, snapshot: { type: Function, required: true }, differences: { type: Array, default: () => [] }, missing: { type: Array, default: () => [] }, keep: Boolean })
const emit = defineEmits(['context', 'open', 'apply'])
const m = (a, b) => (props.locale === 'vi' ? a : b); const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const project = shallowRef(null); const records = shallowRef([]); const problem = ref(''); const message = ref(''); const busy = ref(false)
const item = computed(() => project.value?.items.find(i => String(i.id) === String(activeItem.value?.item)) ?? null)
const named = computed(() => props.name !== null)
const first = () => { const wanted = activeItem.value?.slot; return props.slots.some(s => s[0] === wanted) ? [wanted] : props.slots.slice(0, 1).map(s => s[0]) }
const chosen = ref(first())
const places = computed(() => (named.value ? (props.name.trim() ? [slotOf(props.module, props.name)] : []) : chosen.value))
const stored = computed(() => (named.value ? [...new Set(records.value.filter(r => r.kind === props.kind && r.module === props.module).map(r => r.slot))].map(slot => latest(records.value, props.kind, slot)) : props.slots.map(s => latest(records.value, props.kind, s[0]))).filter(r => r?.module === props.module))

const tell = error => { problem.value = error?.status === 404 ? m('Không tìm thấy hạng mục này. Có thể đã bị xóa.', 'This item was not found. It may have been deleted.') : error?.status === 413 ? m('Kết quả quá lớn để lưu.', 'The result is too large to store.') : error?.status === 507 ? m('Bộ nhớ trình duyệt đã đầy.', 'The browser storage is full.') : m('Máy chủ chưa phản hồi. Thử lại sau.', 'The server did not answer. Try again.') }
async function run(work) { if (busy.value) return; busy.value = true; problem.value = ''; message.value = ''; try { await work() } catch (error) { tell(error) } finally { busy.value = false } }
async function open(record) { const { project: p, item: i } = activeItem.value; const found = await readRecord(p, i, record.id); emit('open', found); message.value = m(`Đã mở bản ${found.revision}.`, `Opened revision ${found.revision}.`) }
watch(() => [activeItem.value?.project, activeItem.value?.item], () => {
  project.value = null; records.value = []
  if (!activeItem.value) { emit('context', null); return }
  const { project: p, item: i } = activeItem.value
  run(async () => {
    const [found, list] = await Promise.all([readProject(p), listRecords(p, i)]); if (activeItem.value?.item !== i) return
    project.value = found; records.value = list; if (!item.value) throw Object.assign(Error(), { status: 404 })
    chosen.value = first(); emit('context', { project: found, item: item.value, records: list })
    const mine = named.value ? stored.value.find(r => r.slot === activeItem.value.slot) : stored.value.find(r => chosen.value.includes(r.slot)) ?? stored.value[0]; if (props.keep) return
    if (mine) await open(mine); else emit('apply')
  })
}, { immediate: true })
const save = () => run(async () => {
  const record = await props.snapshot(); if (!record) return
  const { project: p, item: i } = activeItem.value
  for (const slot of places.value) records.value = await addRecord(p, i, { kind: props.kind, slot, module: props.module, ...record })
  emit('context', { project: project.value, item: item.value, records: records.value })
  message.value = m('Đã lưu vào hạng mục.', 'Stored with the item.')
})
const show = v => (v === null ? '—' : typeof v === 'boolean' ? m(v ? 'có' : 'không', v ? 'yes' : 'no') : typeof v === 'number' ? v.toLocaleString(props.locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 3 }) : v)
</script>

<template>
  <section v-if="activeItem" class="panel item-bar" data-item-bar>
    <div class="line"><p>{{ m('Tính cho hạng mục', 'Calculating for item') }} <a :href="projectHref(activeItem.project, activeItem.item)">{{ item ? `${project.name} · ${item.name}` : '…' }}</a></p>
      <fieldset v-if="slots.length > 1"><legend>{{ m('Lưu cho', 'Store as') }}</legend><label v-for="s in slots" :key="s[0]" class="check"><input v-model="chosen" type="checkbox" :value="s[0]" :data-slot="s[0]">{{ say(s[1]) }}</label></fieldset>
      <button type="button" class="primary" data-item-save :disabled="busy || !ready || !item || !places.length" @click="save">{{ m('Lưu vào hạng mục', 'Store with the item') }}</button>
      <button v-for="r in stored" :key="r.id" type="button" :disabled="busy" data-item-open @click="run(() => open(r))">{{ m('Mở bản', 'Open revision') }} {{ r.revision }}<template v-if="named"> · {{ r.title }}</template><template v-else-if="slots.length > 1"> · {{ say(slots.find(s => s[0] === r.slot)[1]) }}</template></button>
      <button type="button" data-item-leave @click="setActiveItem(null)">{{ m('Thôi tính cho hạng mục này', 'Stop working for this item') }}</button></div>
    <p v-if="named && !places.length" class="hint" data-item-name>{{ m('Nhập tên cấu kiện hoặc nút ở phần Dự án để lưu vào hạng mục.', 'Enter the name of the member or joint under Project to store it with the item.') }}</p>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p><p v-if="message" class="hint" role="status">{{ message }}</p>
    <div v-if="item && differences.length" class="alert" data-item-differences>{{ m('Khác số liệu hiện tại của hạng mục', 'Different from the present values of the item') }}: <span v-for="(d, k) in differences" :key="d.key">{{ k ? '; ' : '' }}{{ d.label ?? d.key }} {{ show(d.saved) }} → {{ show(d.now) }}</span>. <button type="button" data-item-apply @click="emit('apply')">{{ m('Lấy theo hạng mục', 'Take the item values') }}</button></div>
    <p v-if="item && missing.length" class="hint" data-item-missing>{{ m('Hạng mục chưa có', 'The item does not have') }}: {{ missing.join(', ') }}. {{ m('Giá trị đang hiện của các mục này là của module, hãy kiểm tra.', 'The values shown for these are those of the calculator; check them.') }}</p>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.item-bar{margin-bottom:16px;border-color:#9cb0c6}.line{align-items:center;margin:0}.line p{margin:0;flex:1 1 260px;font-size:15px}a{color:#12679a;font-weight:600}fieldset{display:flex;gap:4px 14px;flex-wrap:wrap;margin:0;padding:0;border:0}legend{float:left;margin-right:4px;font-size:14px;color:var(--muted-ink)}.line .check{display:flex;flex:0 0 auto;flex-direction:row;align-items:center;margin:0;color:inherit}.check input{margin:0}.alert button{margin-left:6px;padding:4px 10px}
</style>
