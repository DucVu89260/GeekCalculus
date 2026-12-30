<script setup>
import { computed, reactive, watch } from 'vue'
import { PRESSURE_EDITIONS, RISK_CATEGORIES, EXPOSURE_CATEGORIES, windPressureProfile } from '../../../../standards/asce7-wind-pressure.mjs'

const props = defineProps({ locale: { type: String, default: 'vi' }, converted: { type: Object, default: null } })
const t = (vi, en) => props.locale === 'en' ? en : vi
const form = reactive({ linked: true, edition: 'ASCE7-10', risk: 'II', v: 55.6, exposure: 'C', height: 12, step: 3, kzt: 1, kd: 0.85, ground: 0, lowRise: false })
const linked = computed(() => form.linked && Boolean(props.converted))
// Manual entry starts from the last linked values. A 7-05 speed fits every category, so its category stays editable.
const risks = computed(() => linked.value && props.converted.risks ? props.converted.risks : RISK_CATEGORIES)
watch(() => [props.converted, form.linked], () => {
  if (!linked.value) return
  form.edition = props.converted.edition; form.v = Number(props.converted.v_mps.toPrecision(10))
  if (!risks.value.includes(form.risk)) form.risk = risks.value[0]
}, { immediate: true, deep: true })
const edition = computed(() => PRESSURE_EDITIONS[form.edition])
const result = computed(() => {
  try {
    return windPressureProfile({ edition: form.edition, v_mps: form.v, exposure: form.exposure, risk_category: form.risk, height_m: form.height, step_m: form.step,
      kzt: form.kzt, kd: form.kd, ground_elevation_m: edition.value.ke ? form.ground : 0, low_rise: form.lowRise })
  } catch { return null }
})
const f = (n, digits = 3) => n.toFixed(digits)
const warningText = computed(() => ({
  VELOCITY_PRESSURE_ONLY: t('q là áp lực vận tốc, chưa nhân G, Cp, GCp hay GCpi. Đây chưa phải áp lực lên bề mặt công trình.', 'q is the velocity pressure, before G, Cp, GCp or GCpi. It is not a surface pressure.'),
  VIETNAM_NON_HURRICANE: t('Giả định: công trình không thuộc vùng bão (hurricane region) của ASCE 7.', 'Assumption: the site is not in an ASCE 7 hurricane-prone region.'),
  KD_IN_PRESSURE_EQUATION: t('ASCE 7-22 đưa Kd vào công thức áp lực p. Dùng cột q khi công thức sau đã có Kd; không nhân Kd hai lần.', 'ASCE 7-22 applies Kd in the pressure equation p. Use the q column when a later equation includes Kd; do not apply Kd twice.'),
  SERVICE_LEVEL_WIND: t('Gió ASCE 7-05 ứng với chu kỳ 50 năm: tổ hợp LRFD dùng 1.6W, ASD dùng 1.0W.', 'ASCE 7-05 wind is a 50-year load: LRFD combinations use 1.6W and ASD uses 1.0W.'),
  EDITION_SECONDARY_SOURCE: t('Hệ số của phiên bản này lấy từ nguồn thứ cấp, chưa đối chiếu bản gốc.', 'The constants of this edition come from secondary sources and were not checked in the original.'),
}))
</script>

<template>
  <section class="profile" :aria-label="t('Áp lực gió theo chiều cao', 'Wind pressure over height')">
    <header><span class="eyebrow">{{ edition.label }} · Eq. {{ edition.clause }} · {{ edition.kz_clause }}</span><h2>{{ t('Áp lực gió cơ bản theo chiều cao', 'Velocity pressure over height') }}</h2></header>
    <label class="check"><input v-model="form.linked" name="pressure-linked" type="checkbox" :disabled="!converted" /><span>{{ converted ? t('Dùng vận tốc quy đổi ở trên', 'Use the converted speed above') + ': ' + converted.label : t('Chọn phía "Sang" là ASCE 7-05, 7-10, 7-16 hoặc 7-22 để dùng vận tốc quy đổi', 'Set "To" to ASCE 7-05, 7-10, 7-16 or 7-22 to use the converted speed') }}</span></label>
    <div class="grid">
      <label><span>{{ t('Tiêu chuẩn', 'Standard') }}</span><select v-model="form.edition" name="pressure-edition" :disabled="linked"><option v-for="(item, id) in PRESSURE_EDITIONS" :key="id" :value="id">{{ item.label }}</option></select></label>
      <label><span>{{ t('Cấp rủi ro', 'Risk category') }}</span><select v-model="form.risk" name="pressure-risk"><option v-for="item in risks" :key="item">{{ item }}</option></select></label>
      <label><span>V (m/s) · {{ edition.return_years[form.risk] }} {{ t('năm, gió giật 3 s', 'years, 3-s gust') }}</span><input v-model.number="form.v" name="pressure-speed" type="number" min="0" step="any" :disabled="linked" /></label>
      <label><span>{{ t('Dạng địa hình (Exposure Category)', 'Exposure Category') }}</span><select v-model="form.exposure" name="pressure-exposure"><option v-for="item in EXPOSURE_CATEGORIES" :key="item">{{ item }}</option></select></label>
      <label><span>{{ t('Chiều cao công trình (m)', 'Building height (m)') }}</span><input v-model.number="form.height" name="pressure-height" type="number" min="0" step="any" /></label>
      <label><span>{{ t('Bước chiều cao (m)', 'Height step (m)') }}</span><input v-model.number="form.step" name="pressure-step" type="number" min="0" step="any" /></label>
      <label><span>Kzt</span><input v-model.number="form.kzt" name="pressure-kzt" type="number" min="1" step="any" /></label>
      <label><span>Kd</span><input v-model.number="form.kd" name="pressure-kd" type="number" min="0" max="1" step="any" /></label>
      <label v-if="edition.ke"><span>{{ t('Cao độ nền so với mực biển (m)', 'Ground elevation above sea level (m)') }}</span><input v-model.number="form.ground" name="pressure-ground" type="number" min="0" step="any" /></label>
    </div>
    <label class="check"><input v-model="form.lowRise" name="pressure-low-rise" type="checkbox" /><span>{{ t('Nhà thấp tầng theo phương pháp đường bao (h ≤ 18 m; Exposure B dùng Kz ≥ 0,70)', 'Low-rise building by the Envelope Procedure (h ≤ 60 ft (18 m); Exposure B uses Kz ≥ 0.70)') }}</span></label>
    <p v-if="!result" class="note" role="alert">{{ t('Kiểm tra số liệu: V, chiều cao và bước > 0; Kzt ≥ 1; 0 < Kd ≤ 1; nhà thấp tầng h ≤ 18 m; chiều cao trong phạm vi bảng Kz.', 'Check the input: V, height and step > 0; Kzt ≥ 1; 0 < Kd ≤ 1; low-rise h ≤ 60 ft (18 m); height within the Kz table.') }}</p>
    <template v-else>
      <p class="equation">{{ result.expression }} [N/m²]<template v-if="edition.ke"> · Ke = {{ f(result.factors.ke) }}</template><template v-if="edition.importance"> · I = {{ result.factors.importance }}</template></p>
      <div class="scroll"><table data-result="pressure-profile">
        <thead><tr><th>z (m)</th><th>Kz</th><th>q (kN/m²)</th><th>q (daN/m²)</th><th v-if="!edition.kd_in_q">Kd·q (kN/m²)</th></tr></thead>
        <tbody><tr v-for="row in result.rows" :key="row.z_m"><td>{{ f(row.z_m, 2) }}</td><td>{{ f(row.kz) }}</td><td>{{ f(row.q_kpa) }}</td><td>{{ f(row.q_kpa * 100, 1) }}</td><td v-if="!edition.kd_in_q">{{ f(row.q_kd_kpa) }}</td></tr></tbody>
      </table></div>
      <div class="note"><strong>{{ t('Cần kỹ sư kiểm tra', 'Engineer review required') }}</strong><ul><li v-for="code in result.warnings" :key="code">{{ warningText[code] }}</li><li>{{ t('Exposure B, C, D của ASCE không trùng tên với dạng địa hình A, B, C của QCVN.', 'ASCE Exposure B, C, D do not correspond by letter to QCVN terrain types A, B, C.') }}</li></ul></div>
    </template>
  </section>
</template>

<style scoped>
.profile{border-top:1px solid #ccd9e6;margin-top:24px;padding-top:20px}
.eyebrow{font-size:12px;letter-spacing:.06em;color:#607b91}h2{font-size:21px;margin:8px 0 14px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:15px;margin:14px 0;align-items:end}
label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:650;color:#526b84;min-width:0}.check{flex-direction:row;align-items:center}.check input{width:auto}
input,select{border:1px solid #bdccdd;border-radius:7px;background:#fff;color:#24415d;padding:10px;font:inherit;width:100%;box-sizing:border-box}input:disabled,select:disabled{background:#eef3f7;color:#526b84}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:#fff}th,td{border:1px solid #d9e3ec;padding:9px;text-align:right;font-size:13px}
.equation{font-family:Cambria,serif;overflow-wrap:anywhere}.note{margin-top:14px;background:#fff8e9;border:1px solid #ebd8ae;padding:13px;border-radius:7px;color:#805c24;font-size:13px;line-height:1.65}.note ul{margin:6px 0 0;padding-left:20px}
input:focus-visible,select:focus-visible{outline:2px solid #4e91bc;outline-offset:2px}
</style>
