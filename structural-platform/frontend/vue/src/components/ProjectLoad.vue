<script setup>
import { computed } from 'vue'
import ProjectFields from './ProjectFields.vue'
import ReportLines from './ReportLines.vue'
import { newLine } from '../../../../standards/project/fields.mjs'
import { LOAD_CASES, loadCase, patternCode } from '../../../../standards/project/loads.mjs'
import { caseLines, numbers, reasonsOf } from '../projects/summary.js'

/** One gravity load case of an item, with its own components, zones and total. */
const props = defineProps({ locale: { type: String, required: true }, section: { type: Object, required: true }, data: { type: Object, required: true }, errors: { type: Object, default: () => ({}) } })
const m = (a, b) => (props.locale === 'vi' ? a : b); const n = computed(() => numbers(props.locale))
const definition = LOAD_CASES.find(c => c.code === props.section.load)
const key = `${definition.key}_lines`; const hasLines = props.section.fields.some(f => f.key === key)
const plain = computed(() => props.section.fields.filter(f => f.key !== key))
const lines = computed(() => props.data[key] ?? [])
const result = computed(() => loadCase(definition, props.data))
const worked = computed(() => (result.value.asce ? caseLines(result.value, props.locale) : []))
const add = () => { props.data[key] = [...lines.value, newLine()] }
const remove = i => { const rest = lines.value.filter((_, k) => k !== i); if (rest.length) props.data[key] = rest; else delete props.data[key] }
const number = v => (v === '' ? null : Number(v))
const value = l => (l.by === 't' ? (Number.isFinite(l.t) && Number.isFinite(l.gamma) ? l.t / 1000 * l.gamma : null) : l.q)
</script>

<template>
  <div v-if="hasLines && lines.length" class="table-wrap"><table :data-load="section.load"><thead><tr><th>{{ m('Khu vực', 'Zone') }}</th><th>{{ m('Thành phần', 'Component') }}</th><th>{{ m('Cách nhập', 'Given by') }}</th><th>{{ m('Giá trị', 'Value') }}</th><th>q (kN/m²)</th><th>{{ m('Căn cứ', 'Source') }}</th><th></th></tr></thead>
    <tbody><tr v-for="(l, i) in lines" :key="i"><td><input v-model="l.zone" type="text" maxlength="120" :aria-label="m('Khu vực', 'Zone')"></td><td><input v-model="l.name" class="wide" type="text" maxlength="200" :aria-label="m('Thành phần', 'Component')"></td>
      <td><select v-model="l.by" :aria-label="m('Cách nhập', 'Given by')"><option value="q">kN/m²</option><option value="t">{{ m('Chiều dày', 'Thickness') }}</option></select></td>
      <td><input v-if="l.by === 'q'" :value="l.q" type="number" step="any" min="0" aria-label="q (kN/m²)" @input="l.q = number($event.target.value)"><span v-else class="pair"><input :value="l.t" type="number" step="any" min="0" placeholder="mm" :aria-label="m('Chiều dày (mm)', 'Thickness (mm)')" @input="l.t = number($event.target.value)">×<input :value="l.gamma" type="number" step="any" min="0" placeholder="kN/m³" :aria-label="m('Trọng lượng riêng (kN/m³)', 'Unit weight (kN/m³)')" @input="l.gamma = number($event.target.value)"></span></td>
      <td>{{ n(value(l)) }}</td><td><input v-model="l.source" type="text" maxlength="300" :aria-label="m('Căn cứ', 'Source')"></td><td><button type="button" class="remove" :aria-label="m('Xóa dòng', 'Delete line')" @click="remove(i)">×</button></td></tr></tbody></table></div>
  <button v-if="hasLines" type="button" :data-add-line="section.load" :disabled="lines.length >= 40" @click="add">+ {{ m('Thêm thành phần', 'Add component') }}</button>
  <p v-if="errors[key]" class="alert" role="alert">{{ m('Có dòng không hợp lệ.', 'A line is invalid.') }}</p>
  <ProjectFields :locale="locale" :fields="plain" :data="data" :errors="errors" />
  <p v-if="result.status === 'INPUT_REQUIRED'" class="alert" role="alert">{{ m('Chưa tính được', 'Not calculated') }}: {{ reasonsOf(result, locale) }}.</p>
  <ReportLines v-if="worked.length" :lines="worked" />
  <p v-if="result.zones.length" class="answer" :data-load-result="section.load"><span v-for="(z, i) in result.zones" :key="z.name"><template v-if="result.code === 'COL' && result.zones.length > 1">{{ patternCode(result, i) }} · </template><template v-if="z.name">{{ z.name }}: </template><strong>{{ n(z.q) }} kN/m²</strong><template v-if="z.w !== null"> → {{ n(z.w) }} kN/m</template></span><span class="muted">ASCE 7: {{ result.type }} · SAP2000: {{ result.sap }}</span></p>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.pair{display:flex;align-items:center;gap:6px}.answer{display:flex;flex-wrap:wrap;gap:8px 28px;margin:12px 0;padding:12px 14px;border-radius:8px;background:var(--soft-bg);font-size:15px}.answer strong{font-size:17px}.muted{color:var(--muted-ink)}
:deep(.cfs-report-calc){display:grid;grid-template-columns:60px minmax(0,1fr) 130px 150px;gap:10px;padding:5px 0;border-bottom:1px dotted #d5dce4;font-size:15px}:deep(.cfs-report-calc small){display:block;color:var(--muted-ink)}:deep(.cfs-report-calc .value){font-weight:600}:deep(.cfs-report-calc .clause){color:var(--muted-ink);font-size:13px}
@media(max-width:700px){:deep(.cfs-report-calc){grid-template-columns:50px minmax(0,1fr)}}
</style>
