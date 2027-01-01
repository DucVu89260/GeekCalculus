<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import CfsBeamReport from './CfsBeamReport.vue'
import ProjectFields from './ProjectFields.vue'
import ProjectLoad from './ProjectLoad.vue'
import ProjectSite from './ProjectSite.vue'
import { STATUSES, changesOf, itemSections, projectSections, slopeOf } from '../../../../standards/project/fields.mjs'
import { buildLoadReport, loadNotes, numbers, shared } from '../projects/summary.js'

/** Form of a project, or of one of its items. Edits stay in `drafts` until saved, also when another page is opened. */
const props = defineProps({ locale: { type: String, required: true }, project: { type: Object, required: true }, item: { type: Object, default: null }, drafts: { type: Map, required: true }, saving: Boolean, errors: { type: Object, default: () => ({}) } })
const emit = defineEmits(['save'])
const m = (a, b) => (props.locale === 'vi' ? a : b); const say = pair => pair[props.locale === 'vi' ? 0 : 1]; const n = computed(() => numbers(props.locale))
const row = computed(() => props.item ?? props.project); const id = computed(() => `${props.project.id}/${props.item?.id ?? ''}`)
const fresh = () => JSON.parse(JSON.stringify({ name: row.value.name, status: row.value.status, data: row.value.data }))
const kept = props.drafts.get(id.value)
const draft = reactive(kept?.version === row.value.version ? kept.draft : fresh())
const changed = computed(() => changesOf({ $name: row.value.name, $status: row.value.status, ...row.value.data }, { $name: draft.name, $status: draft.status, ...draft.data }))
const dirty = computed(() => Object.keys(changed.value).length > 0)
watch([draft, dirty], () => { if (dirty.value) props.drafts.set(id.value, { version: row.value.version, draft: JSON.parse(JSON.stringify(draft)) }); else props.drafts.delete(id.value) }, { deep: true })
const save = () => emit('save', { version: row.value.version, name: draft.name, status: draft.status, data: draft.data })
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
      <button type="button" class="primary" data-project-save :disabled="saving || !dirty || !draft.name.trim()" @click="save">{{ saving ? m('Đang lưu…', 'Saving…') : dirty ? m('Lưu', 'Save') : m('Đã lưu', 'Saved') }}</button>
      <button v-if="hasLoads" type="button" data-load-report @click="showReport = true">{{ m('Thuyết minh tải trọng, PDF', 'Load report, PDF') }}</button></aside>
    <div class="content">
      <div class="panel line head"><label>{{ item ? m('Tên hạng mục', 'Item name') : m('Tên dự án', 'Project name') }}<input v-model="draft.name" type="text" maxlength="160" data-field="name"></label>
        <label class="short">{{ m('Trạng thái', 'Status') }}<select v-model="draft.status" data-field="status"><option v-for="s in STATUSES" :key="s[0]" :value="s[0]">{{ m(s[1], s[2]) }}</option></select></label>
        <p v-if="dirty" class="hint" role="status">{{ m('Có thay đổi chưa lưu.', 'There are unsaved changes.') }}</p></div>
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
.content{display:flex;flex-direction:column;gap:16px;min-width:0}.head{margin:0}.head label{max-width:560px}.head .hint{margin:0 0 8px;color:#7a3414}
dl{display:flex;flex-wrap:wrap;gap:12px 32px;margin:0}dt{color:var(--muted-ink);font-size:14px}dd{margin:2px 0 0;font-size:17px;font-weight:650}dd small{display:block;font-size:13px;font-weight:400;color:var(--muted-ink)}dd .own{color:#7a3414}
@media(max-width:900px){.pe-page{grid-template-columns:minmax(0,1fr)}.outline{position:static;max-height:none}.outline nav{display:none}}
</style>
