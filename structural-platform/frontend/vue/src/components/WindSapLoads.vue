<script setup>
import { computed, ref, watch } from 'vue'
import RichText from './RichText.vue'
import WindFigure3d from './WindFigure3d.vue'
import { MAX_BANDS, SAP_TABLE, bandTops, hasSampleNames, sapDefaults, sapLoads, sapRows, sapText, sapZones } from '../../../../standards/wind/sap-loads.mjs'
import { sapModels } from '../../../../standards/wind/models.mjs'
import { formats, say as pick } from '../wind/report.js'
import { VIEW, render } from '../../../../standards/wind/scene.mjs'
import { figurePng, sapWorkbook } from '../wind/sap-excel.js'

/** Optional step of the calculators with surface pressures: area loads for SAP2000, as an Excel file or text to paste. */
const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true }, calculator: { type: Object, required: true }, input: { type: Object, default: null }, result: { type: Object, default: null }, name: { type: String, default: '' }, number: { type: String, default: '' } })
const vi = computed(() => props.locale === 'vi'); const m = (a, b) => (vi.value ? a : b); const say = v => pick(v, vi.value)
const id = props.calculator.id; const open = id === 'free-roof'
const loads = computed(() => (props.form.on && props.result ? sapLoads(id, props.input, props.result.geometry, props.form) : null))
const ready = computed(() => Boolean(loads.value?.rows))
const models = computed(() => (ready.value ? sapModels(id, props.input, props.result.geometry, loads.value, vi.value) : null))
const zones = computed(() => (ready.value ? sapZones(loads.value) : null))
function rename(scheme) { props.form.scheme = scheme; props.form.main = scheme === 'sample' ? '' : sapDefaults(id).main }
const view = ref({}); const show = computed(() => formats(props.locale))
const groups = computed(() => (ready.value ? Array.from({ length: Math.ceil(loads.value.patterns.length / 8) }, (_, k) => [8 * k, 8 * k + 8]) : []))
const evenTop = k => bandTops({ bands: props.form.bands, tops: [] }, props.input?.he ?? 0)?.[k]?.toFixed(2)
const toNumber = value => (value === '' ? null : Number(value)); const message = ref('')
watch(() => [props.form, props.input], () => { message.value = '' }, { deep: true })
async function download() {
  const k = models.value[0]; const picture = await figurePng(render(k.scene, { ...VIEW, ...k.view }, k.size)).catch(() => undefined)
  const bytes = sapWorkbook(loads.value, props.form, { title: [say(props.calculator.title), 'ASCE 7-10', props.name].filter(Boolean).join(' · '), vi: vi.value, picture })
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); link.download = `SAP2000-${props.form.main ? `${props.form.main}-` : ''}${(props.name || id).replace(/[\\/:*?"<>|]+/g, '-')}.xlsx`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  message.value = m('Đã tải tệp Excel. Dữ liệu dán bắt đầu từ dòng 9.', 'Excel file downloaded. The data to paste starts on line 9.')
}
async function copy() { try { await navigator.clipboard.writeText(sapText(sapRows(loads.value, props.form))); message.value = m('Đã chép. Dán vào Excel hoặc bảng Interactive Database của SAP2000.', 'Copied. Paste into Excel or the SAP2000 Interactive Database.') } catch { message.value = m('Trình duyệt không cho chép.', 'The browser refused to copy.') } }
</script>

<template>
  <section class="panel sap" :class="{ off: !form.on }" data-sap-loads><h3>{{ number ? `${number} · ` : '' }}{{ m('Tải nhập SAP2000 (tùy chọn)', 'SAP2000 loads (optional)') }}</h3>
    <label class="check"><input v-model="form.on" type="checkbox" data-sap-field="on">{{ m('Lập bảng', 'Tabulate') }} {{ SAP_TABLE }}</label>
    <template v-if="form.on">
      <div class="fields">
        <label v-if="hasSampleNames(id)">{{ m('Cách đặt tên tấm', 'Area names') }}<select :value="form.scheme" data-sap-field="scheme" @change="rename($event.target.value)"><option value="zone">{{ id === 'low-rise-envelope' ? m('Tiền tố + số vùng: L1, L1E1', 'Prefix + zone: L1, L1E1') : m('Tiền tố + số mặt: H1-1, H2', 'Prefix + face: H1-1, H2') }}</option><option value="sample">{{ id === 'low-rise-envelope' ? 'A, B, C, D, M1, M2, 1E1' : 'A1, B1, C1, D1, M1, M2' }}</option></select></label>
        <label>{{ open ? m('Tiền tố tên tấm canopy', 'Prefix of the canopy areas') : form.scheme === 'sample' ? m('Tiền tố nhà chính (có thể trống)', 'Building prefix (may be empty)') : m('Tiền tố tên tấm nhà chính', 'Prefix of the building areas') }}<input v-model.trim="form.main" type="text" maxlength="8" data-sap-field="main"></label>
        <label v-if="input?.hasParapet">{{ m('Tiền tố parapet', 'Prefix of parapets') }}<input v-model.trim="form.parapet" type="text" maxlength="8" data-sap-field="parapet"></label>
        <label v-if="input?.overhang">{{ m('Tiền tố mái đua', 'Prefix of overhangs') }}<input v-model.trim="form.overhang" type="text" maxlength="8" data-sap-field="overhang"></label>
        <label v-if="id === 'low-rise-envelope'">{{ m('Dải mép E', 'Edge strips E') }}<select v-model="form.edges" data-sap-field="edges"><option value="both">{{ m('Ở cả hai góc, 8 trường hợp', 'At both corners, 8 patterns') }}</option><option value="each">{{ m('Lần lượt từng góc, 16 trường hợp', 'Each corner in turn, 16 patterns') }}</option><option value="none">{{ m('Mô hình không chia dải mép', 'Model without edge strips') }}</option></select></label>
        <template v-if="id === 'directional-building'"><label><RichText :value="m('Trường hợp C_{p} mái', 'Roof C_{p} values')" /><select v-model="form.cases" data-sap-field="cases"><option value="first">{{ m('Hút lớn nhất, 8 trường hợp', 'Largest suction, 8 patterns') }}</option><option value="both">{{ m('Cả hai giá trị, 16 trường hợp', 'Both values, 16 patterns') }}</option></select></label>
          <label>{{ m('Số dải tường đến mép mái', 'Wall bands up to the eave') }}<select v-model="form.bands" data-sap-field="bands"><option v-for="n in MAX_BANDS" :key="n" :value="n">{{ n }}</option></select></label>
          <label v-for="k in form.bands - 1" :key="k">{{ m(`Cao độ đỉnh dải ${k} (m)`, `Top of band ${k} (m)`) }}<input :value="form.tops[k - 1]" type="number" step="any" :placeholder="evenTop(k - 1)" :data-sap-field="`top${k}`" @input="form.tops[k - 1] = toNumber($event.target.value)"></label></template>
        <label>{{ m('Tĩnh tải mái D (kN/m²)', 'Roof dead load D (kN/m²)') }}<input :value="form.D" type="number" step="any" min="0" data-sap-field="D" @input="form.D = toNumber($event.target.value)"></label>
        <label>{{ m('Hoạt tải mái Lr (kN/m²)', 'Roof live load Lr (kN/m²)') }}<input :value="form.Lr" type="number" step="any" min="0" data-sap-field="Lr" @input="form.Lr = toNumber($event.target.value)"></label>
      </div>
      <p v-if="!(form.D > 0) || !(form.Lr > 0)" class="hint">{{ m('Để trống D hoặc Lr thì bảng không có dòng đó. Nếu dán thay toàn bộ bảng trong SAP2000, tải D, Lr đã gán bằng cách này sẽ mất.', 'Leave D or Lr empty to omit its rows. Replacing the whole table in SAP2000 then removes D and Lr loads assigned this way.') }}</p>
      <p v-if="!result" class="alert" role="alert">{{ m('Nhập đủ số liệu của phép tính trước.', 'Complete the input of the calculation first.') }}</p>
      <p v-else-if="loads.error" class="alert" role="alert">{{ say(loads.error) }}</p>
      <template v-else>
        <p class="line"><button type="button" class="primary" data-sap-excel @click="download">{{ m('Tải Excel (.xlsx)', 'Download Excel (.xlsx)') }}</button><button type="button" data-copy-sap @click="copy">{{ m('Chép bảng', 'Copy table') }}</button><span role="status">{{ message }}</span></p>
        <p v-if="form.scheme === 'sample' && !form.main && id === 'low-rise-envelope' && form.edges !== 'none'" class="hint">{{ m('Khi dán vào Excel, tên như 1E1 bị đổi thành số 10. Hãy dùng tệp Excel tải về, hoặc dán thẳng vào SAP2000.', 'Pasted into Excel, names like 1E1 become the number 10. Use the downloaded file, or paste straight into SAP2000.') }}</p>
        <WindFigure3d :models="models" :view="view" :locale="locale" />
        <h4>{{ m('Vùng gió ứng với từng tấm', 'Wind zone of each area') }}</h4>
        <div class="table-wrap"><table class="results" data-sap-zones><thead><tr><th>{{ m('Tấm', 'Area') }}</th><th v-for="h in zones.heads" :key="h">{{ h }}</th></tr></thead><tbody><tr v-for="r in zones.rows" :key="r.area"><td><strong>{{ r.area }}</strong></td><td v-for="(z, k) in r.zones" :key="k">{{ say(z) }}</td></tr></tbody></table></div>
        <h4>{{ m('Tải gió theo tên tải, kN/m²', 'Wind load by pattern, kN/m²') }}</h4>
        <div v-for="[a, b] in groups" :key="a" class="table-wrap"><table class="results"><thead><tr><th>{{ m('Tấm', 'Area') }}</th><th>{{ m('Vị trí', 'Position') }}</th><th v-for="p in loads.patterns.slice(a, b)" :key="p">{{ p }}</th></tr></thead><tbody><tr v-for="r in loads.rows" :key="r.area"><td><strong>{{ r.area }}</strong></td><td>{{ say(r.name) }}</td><td v-for="(v, k) in r.values.slice(a, b)" :key="k" class="num">{{ v === null ? '' : show.n(v) }}</td></tr></tbody></table></div>
        <ul class="hint"><li v-for="note in loads.notes" :key="note[1]"><RichText :value="say(note)" /></li></ul>
      </template>
    </template>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.fields{grid-template-columns:repeat(auto-fill,minmax(215px,1fr));margin-top:12px}.fields select,.fields input{width:100%}.table-wrap{margin-top:14px}h4{margin:18px 0 0;color:#23395d;font-size:15px}.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
@media print{.off,.off *{display:none!important}}
</style>
