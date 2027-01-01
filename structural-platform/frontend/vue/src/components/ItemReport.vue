<script setup>
import { computed, ref, shallowRef } from 'vue'
import CfsBeamReport from './CfsBeamReport.vue'
import { addRecord, readRecord } from '../projects/records.js'
import { documentsOf, safeDocument } from '../projects/documents.js'
import { buildItemReport } from '../projects/item-report.js'

/** One report for the whole item, from the stored calculations; an issued revision is kept as it was printed. */
const props = defineProps({ locale: { type: String, required: true }, project: { type: Object, required: true }, item: { type: Object, required: true }, records: { type: Array, required: true }, parts: { type: Array, required: true }, dirty: Boolean })
const emit = defineEmits(['records'])
const m = (a, b) => (props.locale === 'vi' ? a : b); const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const left = ref({}); const busy = ref(false); const problem = ref(''); const message = ref(''); const shown = shallowRef(null)
const used = computed(() => props.parts.filter(p => !left.value[p.slot])); const old = computed(() => used.value.filter(p => p.changed.length))
const issued = computed(() => props.records.filter(r => r.kind === 'report'))
const day = v => new Date(/Z|[+-]\d\d:\d\d$/.test(v) ? v : `${v.replace(' ', 'T')}Z`).toLocaleString(props.locale === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })
async function run(work) { if (busy.value) return; busy.value = true; problem.value = ''; message.value = ''; try { await work() } catch (error) { problem.value = error?.status === 413 ? m('Thuyết minh quá lớn để lưu. Hãy bỏ bớt phần.', 'The report is too large to store. Leave out some parts.') : error?.status === 507 ? m('Bộ nhớ trình duyệt đã đầy.', 'The browser storage is full.') : m('Máy chủ chưa phản hồi. Thử lại sau.', 'The server did not answer. Try again.') } finally { busy.value = false } }
async function documents() {
  const parts = []; for (const p of used.value) { const { payload } = await readRecord(props.project.id, props.item.id, p.record.id); if (payload.report) parts.push({ key: p.record.module, titles: p.titles, revision: p.record.revision, ratio: p.record.meta.ratio, verdict: p.record.meta.verdict, changed: p.changed, document: payload.report }) }
  return documentsOf(buildItemReport, { project: props.project, item: props.item, parts })
}
const open = stored => { shown.value = stored }
const preview = () => run(async () => open(await documents()))
const issue = () => { if (old.value.length && !window.confirm(m(`${old.value.length} phần cần tính lại vì số liệu hạng mục đã đổi. Vẫn phát hành?`, `${old.value.length} parts need a new calculation because the item changed. Issue anyway?`))) return; run(async () => {
  const report = await documents(); const titles = [report.vi.title, report.en.title].map(t => t.slice(0, 300))
  emit('records', await addRecord(props.project.id, props.item.id, { kind: 'report', slot: 'main', module: 'projects/report', title: `${props.project.name} · ${props.item.name}`.slice(0, 200), meta: { titles, parts: used.value.map(p => [say(p.titles), p.record.revision]).slice(0, 100), old: old.value.length }, payload: { report } }))
  message.value = m('Đã phát hành. Bản này được giữ nguyên.', 'Issued. This revision is kept as it is.'); open(report)
}) }
const print = record => run(async () => { const { payload } = await readRecord(props.project.id, props.item.id, record.id); open(payload.report) })
const build = ({ stored, locale, title, author, date }) => { const d = safeDocument(stored[locale] ?? stored.vi); return d && { ...d, title: title || d.title, author, date } }
</script>

<template>
  <section class="panel" data-item-report><h3>{{ m('Thuyết minh chung của hạng mục', 'Report of the item') }}</h3>
    <p class="hint">{{ m('Gồm số liệu dự án, tải trọng đứng và các bài tính đã lưu bên trên, một tập tiếng Việt hoặc tiếng Anh. Bản đã phát hành được giữ nguyên khi số liệu đổi.', 'Holds the project data, the gravity loads and the calculations stored above, as one document in Vietnamese or English. An issued revision stays as it is when the data change.') }}</p>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p><p v-if="message" class="hint" role="status">{{ message }}</p>
    <ul v-if="parts.length" class="parts"><li v-for="p in parts" :key="p.slot"><label class="check"><input type="checkbox" :checked="!left[p.slot]" :data-part="p.slot" @change="left = { ...left, [p.slot]: !$event.target.checked }">{{ say(p.titles) }} · {{ m('bản', 'revision') }} {{ p.record.revision }}</label><span v-if="p.changed.length" class="old">{{ m('cần tính lại', 'calculate again') }}</span></li></ul>
    <p v-else class="hint">{{ m('Chưa có bài tính nào được lưu. Thuyết minh chỉ có số liệu và tải trọng đứng.', 'No calculation is stored yet. The report holds the data and the gravity loads only.') }}</p>
    <div class="line"><button type="button" :disabled="busy || dirty" data-report-preview @click="preview">{{ m('Xem trước', 'Preview') }}</button><button type="button" class="primary" :disabled="busy || dirty" data-report-issue @click="issue">{{ m('Phát hành', 'Issue') }}</button></div>
    <ul v-if="issued.length" class="parts" data-issued><li v-for="r in issued" :key="r.id"><button type="button" :disabled="busy" @click="print(r)">{{ m('Bản phát hành', 'Issued revision') }} {{ r.revision }}</button><span>{{ day(r.created_at) }}<template v-if="r.user_name"> · {{ r.user_name }}</template> · {{ r.meta.parts?.length ?? 0 }} {{ m('bài tính', 'calculations') }}</span></li></ul>
    <CfsBeamReport v-if="shown" :source="{ stored: shown }" :build="build" :locale="locale" :by="project.data.prepared_by" @close="shown = null" />
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.parts{margin:8px 0;padding:0;list-style:none;font-size:15px}.parts li{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:4px 0;overflow-wrap:anywhere}.parts .check{display:flex;flex-direction:row;align-items:flex-start;gap:8px;margin:0;color:inherit}.parts input{width:auto;min-width:0;margin-top:4px}.old{color:#7a3414;font-size:14px}
</style>
