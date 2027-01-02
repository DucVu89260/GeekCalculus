<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import LocationCombobox from './LocationCombobox.vue'
import RichText from './RichText.vue'
import { LIFE_FACTOR, RETURN_YEARS, vietnamBasis } from '../../../../standards/wind/vietnam-basis.mjs'
import { placeOf, placesOf, provinces } from '../wind/vietnam-places.js'
import { formats, say as pick } from '../wind/report.js'

/** Optional first step of every wind calculation: V and exposure of ASCE 7 from QCVN 02:2022. The page applies what `apply` sends. */
const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true }, number: { type: String, default: '' }, edition: { type: String, default: undefined } })
const emit = defineEmits(['apply', 'edition'])
const vi = computed(() => props.locale === 'vi')
const m = (a, b) => (vi.value ? a : b)
const provinceId = ref(placeOf(props.form.place)?.province_id ?? '')
watch(() => props.form.place, id => { const p = placeOf(id); if (p) provinceId.value = p.province_id; else if (id) props.form.place = '' }, { immediate: true })
const places = computed(() => placesOf(provinceId.value))
function changeProvince(id) { if (id === provinceId.value) return; provinceId.value = id; props.form.place = places.value.length === 1 ? places.value[0].id : '' }
const place = computed(() => placeOf(props.form.place))
const result = computed(() => vietnamBasis(props.form, place.value, props.edition))
const done = computed(() => result.value.status === 'COMPUTED')
const show = computed(() => formats(props.locale))
const lines = computed(() => (done.value ? result.value.items.map(show.value.line) : []))
const apply = r => { if (r.status !== 'OFF') emit('apply', r.status === 'COMPUTED' ? { V: r.V, exposure: r.exposure } : { V: null }) }
// First send after mounting: a change during the page's own first render would not be drawn.
watch(result, apply); onMounted(() => apply(result.value))
const n = v => show.value.n(v)
</script>

<template>
  <section class="panel vietnam" :class="{ off: !form.on }" data-vietnam-basis><h3>{{ number ? `${number} · ` : '' }}{{ m('Quy đổi gió QCVN 02:2022 sang ASCE 7 (tùy chọn)', 'QCVN 02:2022 wind to ASCE 7 (optional)') }}</h3>
    <label class="check"><input v-model="form.on" type="checkbox" data-vn-field="on">{{ m('Lấy V và dạng địa hình từ địa điểm tại Việt Nam', 'Take V and the exposure from a place in Vietnam') }}</label>
    <template v-if="form.on">
      <div class="place"><LocationCombobox id="wind-vn-province" :model-value="provinceId" :options="provinces" :label="m('Tỉnh, thành phố (tên năm 2022)', 'Province or city (2022 names)')" :placeholder="m('Chọn hoặc gõ tên tỉnh', 'Choose or type a province')" :empty-message="m('Không tìm thấy.', 'Not found.')" @update:model-value="changeProvince" />
        <label>{{ m('Khu vực theo Bảng 5.1', 'Area in Table 5.1') }}<select v-model="form.place" data-vn-field="place" :disabled="!provinceId" :aria-invalid="!place"><option value="">{{ m('Chọn khu vực', 'Choose an area') }}</option><option v-for="p in places" :key="p.id" :value="p.id">{{ p.location }}</option></select></label></div>
      <p v-if="place" class="hint" data-vn-place><strong>{{ place.location }}, {{ place.province }}</strong><br>{{ m('Vùng gió', 'Wind zone') }} {{ place.zone }} · W<sub>0</sub> = {{ place.w0_daN_m2 }} daN/m² ({{ m('3 s, 20 năm', '3 s, 20 years') }}) · V<sub>3s,50</sub> = {{ place.v3s_50_m_s }} m/s · {{ m('Bảng 5.1, trang', 'Table 5.1, page') }} {{ place.source.printed_page }}</p>
      <div class="fields">
        <label>{{ m('Tiêu chuẩn đích', 'Target standard') }}<select v-model="form.edition" data-vn-field="edition" @change="emit('edition', form.edition)"><option v-for="(_, e) in RETURN_YEARS" :key="e" :value="e">ASCE {{ e }}</option></select></label>
        <label>{{ m('Cấp rủi ro (Bảng 1.5-1)', 'Risk Category (Table 1.5-1)') }}<select v-model="form.risk" data-vn-field="risk"><option v-for="(years, r) in RETURN_YEARS[form.edition]" :key="r" :value="r">{{ r }} · {{ years }} {{ m('năm', 'years') }}</option></select></label>
        <label>{{ m('Thời gian sử dụng (năm)', 'Service life (years)') }}<select v-model="form.life" data-vn-field="life"><option v-for="(k, y) in LIFE_FACTOR" :key="y" :value="Number(y)">{{ y }} · k = {{ n(k) }}</option></select></label>
        <label>{{ m('Dạng địa hình TCVN 2737:2023', 'Terrain, TCVN 2737:2023') }}<select v-model="form.terrain" data-vn-field="terrain"><option value="A">{{ m('A, trống trải', 'A, open') }}</option><option value="B">{{ m('B, tương đối trống trải', 'B, fairly open') }}</option><option value="C">{{ m('C, bị che chắn mạnh', 'C, heavily sheltered') }}</option></select></label>
        <label>{{ m('Cách quy đổi', 'Conversion') }}<select v-model="form.method" data-vn-field="method"><option value="w0">{{ m('Từ W₀, công thức C26.5-2', 'From W₀, Eq. C26.5-2') }}</option><option value="v50">{{ m('Từ V₃ₛ,₅₀, công thức C26.5-2', 'From V₃ₛ,₅₀, Eq. C26.5-2') }}</option><option value="factor">{{ m('Từ W₀, nhập hệ số', 'From W₀, entered factor') }}</option></select></label>
        <label v-if="form.method === 'factor'"><span>{{ m('Hệ số V', 'Factor V') }}<sub>T</sub> / V<sub>3s,20</sub></span><input :value="form.factor" type="number" step="any" data-vn-field="factor" @input="form.factor = $event.target.value === '' ? null : Number($event.target.value)"></label>
      </div>
      <p v-if="!done" class="alert" role="alert">{{ result.missing.includes('place') ? m('Hãy chọn tỉnh và khu vực. Chưa có V nên chưa tính được tải gió.', 'Choose a province and an area. There is no V yet, so the wind load is not calculated.') : m('Hãy nhập hệ số lớn hơn 0.', 'Enter a factor greater than 0.') }}</p>
      <template v-else>
        <p class="answer" data-vn-result><span>V = <strong>{{ n(result.V) }} m/s</strong> = {{ n(result.kmh) }} km/h</span><span>Exposure <strong>{{ result.exposure }}</strong></span><span>{{ m('Chu kỳ lặp', 'Return period') }} <strong>{{ result.years }} {{ m('năm', 'years') }}</strong></span></p>
        <details open><summary>{{ m('Công thức và thế số', 'Formulas and numbers') }}</summary><div v-for="(s, k) in lines" :key="k" class="step"><RichText :value="s.label" /><span><RichText :value="s.formula" /><small><RichText :value="s.numbers" /></small></span><span>{{ s.value }}</span><span>{{ s.clause }}</span></div></details>
        <ul class="hint"><li v-for="note in result.notes" :key="note[1]"><RichText :value="pick(note, vi)" /></li></ul>
      </template>
    </template>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.vietnam{margin-bottom:16px}.place{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:12px;align-items:end;margin:12px 0}.place>label{display:flex;flex-direction:column;gap:9px;font-size:15px;font-weight:650;min-width:0}.place select{width:100%;padding:12px;font-size:15px;text-overflow:ellipsis}select[aria-invalid=true]{border-color:#b3261e!important}
.fields{grid-template-columns:repeat(auto-fill,minmax(215px,1fr))}.fields select,.fields input{width:100%}
.answer{display:flex;flex-wrap:wrap;gap:8px 28px;margin:12px 0;padding:12px 14px;border-radius:8px;background:var(--soft-bg);font-size:15px}.answer strong{font-size:18px;font-variant-numeric:tabular-nums}
summary{padding:6px 0;font-weight:600;cursor:pointer}.place :deep(label){font-size:15px;font-weight:650}.step{font-size:15px;display:grid;grid-template-columns:110px minmax(0,1fr) 120px 190px;gap:10px;padding:6px 0;border-bottom:1px dotted #c6d0db;overflow-wrap:anywhere}.step small{display:block;color:var(--muted-ink)}.step>span:nth-child(3){font-weight:600}.step>span:last-child{color:var(--muted-ink);font-size:13px}
@media(max-width:700px){.place{grid-template-columns:minmax(0,1fr)}.step{grid-template-columns:80px minmax(0,1fr);gap:2px 10px}.step>span:nth-child(n+3){grid-column:2}}@media print{.off,.off *{display:none!important}}
</style>
