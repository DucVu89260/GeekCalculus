<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import CfsBeamReport from './CfsBeamReport.vue'
import ProjectFields from './ProjectFields.vue'
import ProjectLoad from './ProjectLoad.vue'
import ProjectSite from './ProjectSite.vue'
import { STATUSES, changesOf, itemSections, projectSections, slopeOf } from '../../../../standards/project/fields.mjs'
import { buildLoadReport, loadNotes, numbers, shared } from '../projects/summary.js'

/**
 * Form of a project, or of one of its items. Every edit is stored by itself a moment later; `save(target, body)` answers with
 * the stored row, or null. An edit that is not stored yet stays in `drafts`, also when another page is opened.
 */
const props = defineProps({ locale: { type: String, required: true }, project: { type: Object, required: true }, item: { type: Object, default: null }, drafts: { type: Map, required: true }, save: { type: Function, required: true }, errors: { type: Object, default: () => ({}) } })
const m = (a, b) => (props.locale === 'vi' ? a : b); const say = pair => pair[props.locale === 'vi' ? 0 : 1]; const n = computed(() => numbers(props.locale))
const row = computed(() => props.item ?? props.project)
const fresh = () => JSON.parse(JSON.stringify({ name: row.value.name, status: row.value.status, data: row.value.data }))
const kept = props.drafts.get(`${props.project.id}/${props.item?.id ?? ''}`)
const draft = reactive(kept?.version === row.value.version ? kept.draft : fresh())
const target = { project: props.project.id, item: props.item?.id ?? null }; const key = `${target.project}/${target.item ?? ''}`
// What the server last accepted from this form, and the version that save made. The form is never rewritten while typing.
const stored = ref(fresh()); let version = row.value.version
const flat = d => ({ $name: d.name, $status: d.status, ...d.data }); const snapshot = () => JSON.parse(JSON.stringify(draft))
const changed = computed(() => changesOf(flat(stored.value), flat(draft)))
const dirty = computed(() => Object.keys(changed.value).length > 0)
const keep = () => { if (dirty.value) props.drafts.set(key, { version, draft: snapshot() }); else props.drafts.delete(key) }
const WAIT = 700; const saving = ref(false); const failed = ref(false); let timer = 0
const later = () => { clearTimeout(timer); timer = setTimeout(flush, WAIT) }
async function flush() {
  clearTimeout(timer); if (saving.value || !dirty.value || !draft.name.trim()) return
  const sent = snapshot(); saving.value = true
  const row = await props.save(target, { version, ...sent }); saving.value = false; failed.value = !row
  if (!row) return
  version = row.version; stored.value = sent; keep(); if (dirty.value) await flush()
}
watch(draft, () => { failed.value = false; keep(); later() }, { deep: true })
onMounted(() => { if (dirty.value) later() }); onBeforeUnmount(() => { clearTimeout(timer); if (props.drafts.has(key)) flush() })
const warn = event => { if (props.drafts.size) event.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', warn)); onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))

const sections = computed(() => (props.item ? itemSections(props.item.kind) : projectSections))
const own = computed(() => (props.item ? shared(props.project.data, draft.data) : null))
const placeholders = computed(() => { if (!props.item) return {}; const base = shared(props.project.data); const from = v => (v ? `${m('Theo dự án', 'From the project')}: ${v}` : m('Theo dự án', 'From the project')); return { risk: from(base.risk), exposure: from(base.exposure), method: from(base.method) } })
const slope = computed(() => slopeOf(draft.data))
const isLoad = s => Boolean(s.load); const hasLoads = computed(() => sections.value.some(isLoad))
const fieldErrors = computed(() => Object.fromEntries(Object.entries(props.errors).map(([k, v]) => [k.replace(/^data\./, ''), Array.isArray(v) ? v[0] : v])))
const showReport = ref(false)
const source = computed(() => ({ project: props.project, item: { name: draft.name, data: draft.data } }))
const index = i => String(i + 1).padStart(2, '0')
const goTo = key => document.getElementById(`pe-${key}`)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
</script>

<template>
  <section class="pe-page" :data-project-editor="item ? 'item' : 'project'">
    <aside class="outline"><nav><button v-for="(s, i) in sections" :key="s.id" type="button" @click="goTo(s.id)"><span class="index">{{ index(i) }}</span>{{ say(s.title) }}</button></nav>
      <button type="button" class="primary" data-project-save :disabled="saving || !dirty || !draft.name.trim()" @click="flush">{{ saving ? m('Đang lưu…', 'Saving…') : failed ? m('Lưu lại', 'Save again') : dirty ? m('Lưu ngay', 'Save now') : m('Đã lưu', 'Saved') }}</button>
      <p class="state" :class="{ bad: failed || !draft.name.trim() }" role="status" data-save-state>{{ !draft.name.trim() ? m('Tên đang trống nên chưa lưu.', 'Not saved: the name is empty.') : failed ? m('Chưa lưu được, xem thông báo ở đầu trang.', 'Not saved, see the message at the top.') : m('Tự lưu khi bạn sửa.', 'Edits are saved automatically.') }}</p>
      <button v-if="hasLoads" type="button" data-load-report @click="showReport = true">{{ m('Thuyết minh tải trọng, PDF', 'Load report, PDF') }}</button></aside>
    <div class="content" @change="failed || flush()">
      <div class="panel line head"><label>{{ item ? m('Tên hạng mục', 'Item name') : m('Tên dự án', 'Project name') }}<input v-model="draft.name" type="text" maxlength="160" data-field="name"></label>
        <label class="short">{{ m('Trạng thái', 'Status') }}<select v-model="draft.status" data-field="status"><option v-for="s in STATUSES" :key="s[0]" :value="s[0]">{{ m(s[1], s[2]) }}</option></select></label></div>
      <section v-if="own && item.kind === 'steel'" class="panel" data-shared><h3>{{ m('Thông số dùng chung từ dự án', 'Shared values from the project') }}</h3>
        <dl><div><dt>{{ m('Vận tốc gió V', 'Wind speed V') }}</dt><dd>{{ own.V === null ? m('chưa có', 'not set') : `${n(own.V)} m/s` }}<small v-if="own.V !== null">{{ own.label }}, {{ own.years }} {{ m('năm', 'years') }}</small></dd></div>
          <div v-for="([key, label, v]) in [['risk', m('Cấp rủi ro', 'Risk Category'), own.risk], ['exposure', 'Exposure', own.exposure], ['method', m('Phương pháp', 'Method'), own.method]]" :key="key"><dt>{{ label }}</dt><dd>{{ v ?? m('chưa có', 'not set') }}<small v-if="own.own.includes(key)" class="own">{{ m('khác dự án', 'differs from the project') }}</small></dd></div>
          <div><dt>S<sub>s</sub>, S<sub>1</sub></dt><dd>{{ own.seismic ? `${n(own.seismic.ss?.value_g)} g, ${n(own.seismic.s1?.value_g)} g` : m('chưa có', 'not set') }}</dd></div></dl></section>
      <section v-for="(s, i) in sections" :id="`pe-${s.id}`" :key="s.id" class="panel"><h3>{{ index(i) }} · {{ say(s.title) }}</h3><p v-if="s.hint" class="hint">{{ say(s.hint) }}</p>
        <ProjectLoad v-if="s.load" :locale="locale" :section="s" :data="draft.data" :errors="fieldErrors" />
        <ProjectSite v-else-if="['site', 'wind', 'seismic'].includes(s.id) && !item" :locale="locale" :section="s" :data="draft.data" :errors="fieldErrors" />
        <ProjectFields v-else :locale="locale" :fields="s.fields" :data="draft.data" :errors="fieldErrors" :placeholders="placeholders" />
        <p v-if="s.id === 'geometry' && slope" class="hint" data-slope>{{ m('Độ dốc', 'Slope') }}: {{ n(slope.theta) }}° = {{ n(slope.percent) }} %<template v-if="slope.ridge !== null"> · {{ m('đỉnh mái', 'ridge') }} {{ n(slope.ridge) }} m</template></p></section>
      <ul v-if="hasLoads" class="hint"><li v-for="note in loadNotes(locale)" :key="note">{{ note }}</li></ul>
      <slot :dirty="dirty" />
    </div>
    <CfsBeamReport v-if="showReport" :source="source" :build="buildLoadReport" :locale="locale" :name="`${project.name} · ${draft.name}`" @close="showReport = false" />
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.pe-page{display:grid;grid-template-columns:250px minmax(0,1fr);gap:20px;align-items:start}.outline{position:sticky;top:16px;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 32px);overflow:auto;padding:14px;border:1px solid var(--surface-border);border-radius:10px;background:var(--workspace-bg)}
.outline nav{display:flex;flex-direction:column}.outline nav button{display:flex;gap:10px;padding:7px 6px;border:0;background:none;text-align:left;font-size:14px;line-height:1.4}.outline nav button:hover{background:var(--soft-bg)}.index{color:var(--muted-ink);font-variant-numeric:tabular-nums}
.content{display:flex;flex-direction:column;gap:16px;min-width:0}.head{margin:0}.head label{max-width:560px}.state{margin:0;font-size:13px;color:var(--muted-ink)}.state.bad{color:#b3261e}
dl{display:flex;flex-wrap:wrap;gap:12px 32px;margin:0}dt{color:var(--muted-ink);font-size:14px}dd{margin:2px 0 0;font-size:17px;font-weight:650}dd small{display:block;font-size:13px;font-weight:400;color:var(--muted-ink)}dd .own{color:#7a3414}
@media(max-width:900px){.pe-page{grid-template-columns:minmax(0,1fr)}.outline{position:static;max-height:none}.outline nav{display:none}}
</style>
