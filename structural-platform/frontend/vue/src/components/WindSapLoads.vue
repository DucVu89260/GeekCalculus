<script setup>
import { computed, ref, watch } from 'vue'
import RichText from './RichText.vue'
import WindFigure3d from './WindFigure3d.vue'
import { MAX_BANDS, SAP_NONE, SAP_TABLES, TOTALS_NOTE, bandRange, bandTops, hasSapLoads, hasSampleNames, sapDefaults, sapLoads, sapPanels, sapShort, sapTable, sapText, sapZones, sharesCases } from '../../../../standards/wind/sap-loads.mjs'
import { translate } from '../../../../standards/wind/editions.mjs'
import { hasSapOptions } from '../../../../standards/wind/sap-options.mjs'
import { sapModels, sapTotals } from '../../../../standards/wind/sap-models.mjs'
import { formats, say as pick } from '../wind/report.js'
import { VIEW, render } from '../../../../standards/wind/scene.mjs'
import { figurePng, sapWorkbook } from '../wind/sap-excel.js'

/** Optional step of the calculators: area, joint or frame loads for SAP2000, as an Excel file or text to paste; the reason where a calculator has none. */
const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true }, calculator: { type: Object, required: true }, input: { type: Object, default: null }, result: { type: Object, default: null }, name: { type: String, default: '' }, number: { type: String, default: '' } })
const vi = computed(() => props.locale === 'vi'); const m = (a, b) => (vi.value ? a : b); const say = v => pick(v, vi.value); const edition = computed(() => props.input?.edition ?? '7-10'); const cite = text => translate(text, edition.value)
const id = props.calculator.id; const offered = hasSapLoads(id); const plane = id === 'solid-sign' || id === 'open-sign'
const range = computed(() => (props.input ? bandRange(id, props.input) : null)); const table = computed(() => sapTable(loads.value ?? {})); const TITLE = SAP_TABLES[{ 'chimney-tank': 'frame', 'trussed-tower': 'joint', 'rooftop-equipment': 'joint' }[id] ?? 'area'].name
const cell = v => (v === null ? '' : Array.isArray(v) ? v.map(t => show.value.n(t)).join(' / ') : show.value.n(v))
const loads = computed(() => (props.form.on && props.result ? sapLoads(id, props.input, props.result.geometry, props.form) : null))
const ready = computed(() => Boolean(loads.value?.rows))
const models = computed(() => (ready.value ? sapModels(id, props.input, props.result.geometry, loads.value, vi.value) : null))
const totals = computed(() => (ready.value ? sapTotals(id, props.input, props.result.geometry, loads.value) : []))
const zones = computed(() => (ready.value ? sapZones(loads.value) : null))
function rename(scheme) { props.form.scheme = scheme; props.form.main = scheme === 'sample' ? '' : sapDefaults(id).main }
const perTable = computed(() => (loads.value?.table ? 4 : 8)); const view = ref({}); const show = computed(() => formats(props.locale))
const groups = computed(() => (ready.value ? Array.from({ length: Math.ceil(loads.value.patterns.length / perTable.value) }, (_, k) => [perTable.value * k, perTable.value * (k + 1)]) : []))
const evenTop = k => bandTops({ bands: props.form.bands, tops: [] }, range.value?.[1] ?? 0, range.value?.[0] ?? 0)?.[k]?.toFixed(2)
const toNumber = value => (value === '' ? null : Number(value)); const message = ref('')
watch(() => [props.form, props.input], () => { message.value = '' }, { deep: true })
async function download() {
  const k = models.value[0]; const picture = await figurePng(render(k.scene, { ...VIEW, ...k.view }, k.size)).catch(() => undefined)
  const bytes = sapWorkbook(loads.value, { totals: totals.value, title: [say(props.calculator.title), `ASCE ${edition.value}`, props.name].filter(Boolean).join(' · '), vi: vi.value, picture })
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); link.download = `SAP2000-${props.form.main ? `${props.form.main}-` : ''}${(props.name || id).replace(/[\\/:*?"<>|]+/g, '-')}.xlsx`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  message.value = m('Đã tải tệp Excel. Dữ liệu dán bắt đầu từ dòng 9.', 'Excel file downloaded. The data to paste starts on line 9.')
}
async function copy() { try { await navigator.clipboard.writeText(sapText(loads.value)); message.value = m('Đã chép. Dán vào Excel hoặc bảng Interactive Database của SAP2000.', 'Copied. Paste into Excel or the SAP2000 Interactive Database.') } catch { message.value = m('Trình duyệt không cho chép.', 'The browser refused to copy.') } }
</script>

<template>
  <section class="panel sap" :class="{ off: !offered || !form.on }" data-sap-loads><h3>{{ number ? `${number} · ` : '' }}{{ offered ? m('Tải nhập SAP2000 (tùy chọn)', 'SAP2000 loads (optional)') : m('Tải nhập SAP2000', 'SAP2000 loads') }}</h3>
    <label v-if="offered" class="check"><input v-model="form.on" type="checkbox" data-sap-field="on">{{ m('Lập bảng', 'Tabulate') }} {{ TITLE }}</label>
    <p v-else class="hint" data-sap-none>{{ cite(say(SAP_NONE[id])) }}</p>
    <template v-if="offered && form.on">
      <div class="fields">
        <label v-if="hasSampleNames(id)">{{ m('Cách đặt tên tấm', 'Area names') }}<select :value="form.scheme" data-sap-field="scheme" @change="rename($event.target.value)"><option value="zone">{{ id === 'low-rise-envelope' ? m('Tiền tố + số vùng: L1, L1E1', 'Prefix + zone: L1, L1E1') : m('Tiền tố + số mặt: H1-1, H2', 'Prefix + face: H1-1, H2') }}</option><option value="sample">{{ id === 'low-rise-envelope' ? 'A, B, C, D, M1, M2, 1E1' : 'A1, B1, C1, D1, M1, M2' }}</option></select></label>
        <label>{{ !hasSampleNames(id) ? m('Tiền tố', 'Prefix') : form.scheme === 'sample' ? m('Tiền tố nhà chính (có thể trống)', 'Building prefix (may be empty)') : m('Tiền tố tên tấm nhà chính', 'Prefix of the building areas') }}<input v-model.trim="form.main" type="text" maxlength="8" data-sap-field="main"></label>
        <label v-if="input?.hasParapet">{{ m('Tiền tố parapet', 'Prefix of parapets') }}<input v-model.trim="form.parapet" type="text" maxlength="8" data-sap-field="parapet"></label>
        <label v-if="input?.overhang">{{ m('Tiền tố mái đua', 'Prefix of overhangs') }}<input v-model.trim="form.overhang" type="text" maxlength="8" data-sap-field="overhang"></label>
        <label v-if="id === 'low-rise-envelope'">{{ m('Dải mép E', 'Edge strips E') }}<select v-model="form.edges" data-sap-field="edges"><option value="both">{{ m('Ở cả hai góc, 8 trường hợp', 'At both corners, 8 patterns') }}</option><option value="each">{{ m('Lần lượt từng góc, 16 trường hợp', 'Each corner in turn, 16 patterns') }}</option><option value="none">{{ m('Mô hình không chia dải mép', 'Model without edge strips') }}</option></select></label>
        <label v-if="plane">{{ m('Hướng gió', 'Wind along') }}<select v-model="form.axis" data-sap-field="axis"><option value="Y">{{ m('Trục Y, tấm dọc trục X', 'Y, panel along X') }}</option><option value="X">{{ m('Trục X, tấm dọc trục Y', 'X, panel along Y') }}</option></select></label>
        <label v-if="id === 'arched-roof' || id === 'domed-roof'">{{ id === 'arched-roof' ? m('Số tấm phẳng trên vòm', 'Flat areas over the arch') : m('Số múi của vòm', 'Sectors of the dome') }}<select v-model="form.panels" data-sap-field="panels"><option v-for="n in sapPanels(id)" :key="n" :value="n">{{ n }}</option></select></label>
        <template v-if="range">
          <label>{{ table.name === SAP_TABLES.area.name ? m('Số dải tường đến mép mái', 'Wall bands up to the eave') : m('Số đoạn theo chiều cao', 'Segments over the height') }}<select v-model="form.bands" data-sap-field="bands"><option v-for="n in MAX_BANDS" :key="n" :value="n">{{ n }}</option></select></label>
          <label v-for="k in form.bands - 1" :key="k">{{ m(`Cao độ đỉnh đoạn ${k} (m)`, `Top of segment ${k} (m)`) }}<input :value="form.tops[k - 1]" type="number" step="any" :placeholder="evenTop(k - 1)" :data-sap-field="`top${k}`" @input="form.tops[k - 1] = toNumber($event.target.value)"></label></template>
        <label v-if="sharesCases(id)">{{ m('Tên tải dùng chung với', 'Patterns shared with') }}<select v-model="form.cases" data-sap-field="cases"><option value="first">{{ m('Nhà thấp tầng, 8 trường hợp', 'Low-rise building, 8 patterns') }}</option><option value="both">{{ m('Nhà mọi chiều cao, 16 trường hợp', 'Building of any height, 16 patterns') }}</option></select></label>
        <template v-if="hasSapOptions(id)">
          <label class="check"><input v-model="form.torsion" type="checkbox" data-sap-field="torsion">{{ id === 'low-rise-envelope' ? (edition === '7-22' ? m('Trường hợp xoắn 3 và 4, Hình 28.3-2', 'Torsional cases 3 and 4, Fig. 28.3-2') : cite(m('Trường hợp xoắn, Hình 28.4-1', 'Torsional cases, Fig. 28.4-1'))) : cite(m('Trường hợp 2 (xoắn), Hình 27.4-8', 'Case 2 (torsion), Fig. 27.4-8')) }}</label>
          <label v-if="id === 'directional-building'" class="check"><input v-model="form.both" type="checkbox" data-sap-field="both">{{ form.torsion ? m('Trường hợp 3 và 4 (gió hai hướng)', 'Cases 3 and 4 (both directions)') : m('Trường hợp 3 (gió hai hướng)', 'Case 3 (both directions)') }}</label>
          <label class="check"><input v-model="form.least" type="checkbox" data-sap-field="least">{{ cite(id === 'low-rise-envelope' ? m('Tải tối thiểu 28.4.4', 'Minimum load 28.4.4') : m('Tải tối thiểu 27.4.7', 'Minimum load 27.4.7')) }}</label></template>
      </div>
      <p v-if="!result" class="alert" role="alert">{{ m('Nhập đủ số liệu của phép tính trước.', 'Complete the input of the calculation first.') }}</p>
      <p v-else-if="loads.error" class="alert" role="alert">{{ say(loads.error) }}</p>
      <template v-else>
        <p class="line"><button type="button" class="primary" data-sap-excel @click="download">{{ m('Tải Excel (.xlsx)', 'Download Excel (.xlsx)') }}</button><button type="button" data-copy-sap @click="copy">{{ m('Chép bảng', 'Copy table') }}</button><span role="status">{{ message }}</span></p>
        <p v-if="form.scheme === 'sample' && !form.main && id === 'low-rise-envelope' && form.edges !== 'none'" class="hint">{{ m('Khi dán vào Excel, tên như 1E1 bị đổi thành số 10. Hãy dùng tệp Excel tải về, hoặc dán thẳng vào SAP2000.', 'Pasted into Excel, names like 1E1 become the number 10. Use the downloaded file, or paste straight into SAP2000.') }}</p>
        <WindFigure3d :models="models" :view="view" :locale="locale" />
        <h4 v-if="zones.rows.length">{{ m('Vùng gió ứng với từng tấm', 'Wind zone of each area') }}</h4>
        <div v-if="zones.rows.length" class="table-wrap"><table class="results" data-sap-zones><thead><tr><th>{{ m('Tấm', 'Area') }}</th><th v-for="h in zones.heads" :key="h">{{ h }}</th></tr></thead><tbody><tr v-for="r in zones.rows" :key="r.area"><td><strong>{{ r.area }}</strong></td><td v-for="(z, k) in r.zones" :key="k">{{ say(z) }}</td></tr></tbody></table></div>
        <h4>{{ m('Tải gió theo tên tải, kN/m²', 'Wind load by pattern, kN/m²').replace('kN/m²', table.unit) }}<template v-if="table.value !== 'p'">: <RichText :value="table.value" /></template></h4>
        <div v-for="[a, b] in groups" :key="a" class="table-wrap"><table class="results"><thead><tr><th>{{ say(table.object) }}</th><th>{{ m('Vị trí', 'Position') }}</th><th v-for="p in loads.patterns.slice(a, b)" :key="p">{{ p }}</th></tr></thead><tbody><tr v-for="r in loads.rows" :key="r.area"><td><strong>{{ r.area }}</strong></td><td>{{ say(r.name) }}</td><td v-for="(v, k) in r.values.slice(a, b)" :key="k" class="num">{{ cell(v) }}</td></tr></tbody></table></div>
        <h4>{{ m('Kiểm tra tổng lực, kN', 'Check of the total force, kN') }}</h4>
        <div class="table-wrap"><table class="results" data-sap-totals><thead><tr><th>{{ m('Tên tải', 'Pattern') }}</th><th class="num">ΣF<sub>X</sub></th><th class="num">ΣF<sub>Y</sub></th><th class="num">ΣF<sub>Z</sub></th><th v-if="totals[0].report !== null" class="num">{{ m('F thuyết minh', 'F of the report') }}</th></tr></thead><tbody><tr v-for="t in totals" :key="t.name"><td><strong>{{ t.name }}</strong></td><td v-for="(v, k) in t.F" :key="k" class="num">{{ show.n(v, 1) }}</td><td v-if="totals[0].report !== null" class="num">{{ t.report === null ? '' : `${sapShort(t) ? '< ' : ''}${show.n(t.report, 1)}` }}</td></tr></tbody></table></div>
        <p class="hint">{{ say(TOTALS_NOTE) }}</p>
        <ul class="hint"><li v-for="note in loads.notes" :key="note[1]"><RichText :value="say(note)" /></li></ul>
      </template>
    </template>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.fields{grid-template-columns:repeat(auto-fill,minmax(215px,1fr));margin-top:12px}.fields select,.fields input{width:100%}.table-wrap{margin-top:14px}td:first-child{white-space:nowrap}.fields .check{display:flex;flex-direction:row;align-items:center;gap:8px;align-self:end;min-height:38px}.fields .check input{width:auto}h4{margin:18px 0 0;color:#23395d;font-size:15px}.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
@media print{.off,.off *{display:none!important}}
</style>
