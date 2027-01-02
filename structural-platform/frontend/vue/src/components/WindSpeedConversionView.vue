<script setup>
import { computed, defineAsyncComponent, reactive, ref } from 'vue'
import { WIND_SPEED_BASES, SPEED_UNITS, FASTEST_MILE, convertWindSpeed } from '../../../../standards/asce7-10-wind-speed.mjs'
import { moduleHref } from '../modules.js'
import { shareSpeed } from '../wind/site-data.js'
import WindPressureProfile from './WindPressureProfile.vue'

const props = defineProps({ locale: { type: String, default: 'vi' }, user: { type: Object, default: null } })
const t = (vi, en) => props.locale === 'en' ? en : vi
const MANUAL = 'manual'
// The location table is large, so it loads only when a QCVN speed is the source.
const WindSpeedLocationPicker = defineAsyncComponent(() => import('./WindSpeedLocationPicker.vue'))
const LOCATION_BASES = ['qcvn02-v3s50', 'qcvn02-v10m50']
function pickLocation(speed) { form.speed = speed; form.unit = 'm/s' }
const form = reactive({ speed: 44, unit: 'm/s',
  from: { id: 'qcvn02-v3s50', gust: 3, years: 50 }, to: { id: 'asce7-10-ii', gust: 3, years: 700 } })
const preset = side => WIND_SPEED_BASES.find(item => item.id === form[side].id)
const basis = side => preset(side) ?? { gust_s: form[side].gust, return_years: form[side].years }
function select(side, id) {
  const chosen = WIND_SPEED_BASES.find(item => item.id === id)
  // Keep the displayed fastest-mile duration when switching to manual entry.
  if (!chosen && preset(side)?.gust_s === FASTEST_MILE && ok.value) form[side].gust = Number(result.value.trace[side].gust_s.toPrecision(10))
  form[side].id = id
  if (chosen) { form[side].years = chosen.return_years; if (chosen.gust_s !== FASTEST_MILE) form[side].gust = chosen.gust_s }
}
// Remounting the picker keeps it from replacing the swapped speed.
const pickerKey = ref(0)
function swap() { pickerKey.value++;
  const speed = result.value.speed
  ;[form.from, form.to] = [{ ...form.to }, { ...form.from }]
  if (Number.isFinite(speed)) form.speed = Number(speed.toPrecision(10))
}
const result = computed(() => {
  try { return convertWindSpeed({ speed: form.speed, unit: form.unit, from: basis('from'), to: basis('to') }) }
  catch { return { status: 'INPUT_REQUIRED' } }
})
const ok = computed(() => result.value.status === 'CALCULATED')
// ASCE 7-05, 7-10, 7-16 and 7-22 targets feed the pressure profile below.
const convertedBasis = computed(() => {
  const match = /^asce7-(05|10|16|22)(?:-(i|ii|iii|iv|iii-iv))?$/.exec(form.to.id)
  if (!match || !ok.value) return null
  return { edition: `ASCE7-${match[1]}`, risks: match[2] ? match[2].toUpperCase().split('-') : null, v_mps: result.value.speed * SPEED_UNITS[result.value.unit], label: preset('to').label }
})
const shared = ref(null)
const canShare = computed(() => ['ASCE7-10', 'ASCE7-16', 'ASCE7-22'].includes(convertedBasis.value?.edition)); const target = computed(() => convertedBasis.value?.edition?.replace('ASCE', 'ASCE '))
function share() { shared.value = convertedBasis.value.v_mps; shareSpeed(props.user, shared.value, convertedBasis.value.edition.slice(4)) }
const fmt = (n, digits = 3) => Number.isFinite(n) ? n.toFixed(digits) : '—'
const sides = computed(() => [['from', t('Từ', 'From')], ['to', t('Sang', 'To')]])
const sourceText = side => {
  const p = preset(side)
  if (!p) return t('Giá trị người dùng nhập', 'User-entered values')
  if (p.source.status === 'SECONDARY_SOURCE') return t('Theo nguồn thứ cấp: ', 'From a secondary source: ') + p.source.document
  return `${p.source.document} · ${t('trang', 'p.')} ${p.source.page} (PDF ${p.source.pdf_page})`
}
const warningText = computed(() => ({
  NON_HURRICANE_RECURRENCE: t('Công thức C26.5-2 lập cho vùng không có bão của Hoa Kỳ. Không dùng cho hurricane region của ASCE 7.', 'Eq. C26.5-2 was derived for non-hurricane regions of the United States. Do not use it for ASCE 7 hurricane-prone regions.'),
  RETURN_PERIOD_OUTSIDE_ASCE710_MAPS: t('Có chu kỳ lặp nằm ngoài khoảng 10–1700 năm.', 'A return period is outside 10–1700 years.'),
  OPEN_TERRAIN_GUST_CURVE: t('Đường cong Durst chỉ dùng cho gió trên địa hình trống trải (Exposure C).', 'The Durst curve applies only to wind over open terrain (Exposure C).'),
  TERRAIN_NOT_CONVERTED: t('Địa hình chuẩn hai phía khác nhau hoặc chưa rõ. Kết quả chưa quy đổi địa hình.', 'The reference terrains differ or are not stated. No terrain conversion is applied.'),
  QCVN_FACTORS_SECONDARY_SOURCE: t('Hệ số K(T) của QCVN lấy theo tài liệu trích dẫn lại, chưa đối chiếu Bảng 5.2 và 5.3 trong bản gốc.', 'The QCVN K(T) factors come from documents that cite them; Tables 5.2 and 5.3 have not been checked in the original.'),
}))
</script>

<template>
  <section class="speed" :aria-label="t('Quy đổi vận tốc gió', 'Wind speed conversion')">
    <header><span class="eyebrow">ASCE 7-10 · C26.5</span><h2>{{ t('Quy đổi vận tốc gió', 'Wind speed conversion') }}</h2>
      <p>{{ t('Đổi vận tốc gió giữa các thời gian lấy trung bình (gust) và chu kỳ lặp.', 'Convert a wind speed between averaging times (gust) and return periods.') }}</p></header>
    <div class="top">
      <label><span>{{ t('Vận tốc gió', 'Wind speed') }}</span><input v-model.number="form.speed" name="speed" type="number" min="0" step="any" /></label>
      <label><span>{{ t('Đơn vị', 'Unit') }}</span><select v-model="form.unit" name="unit"><option v-for="(_, unit) in SPEED_UNITS" :key="unit">{{ unit }}</option></select></label>
      <button type="button" :disabled="!ok" @click="swap">⇄ {{ t('Đổi chiều', 'Swap') }}</button>
    </div>
    <div class="sides">
      <fieldset v-for="[side, title] in sides" :key="side"><legend>{{ title }}</legend>
        <label><span>{{ t('Cơ sở vận tốc', 'Speed basis') }}</span>
          <select :name="`${side}-basis`" :value="form[side].id" @change="select(side, $event.target.value)">
            <option v-for="item in WIND_SPEED_BASES" :key="item.id" :value="item.id">{{ item.label }}</option>
            <option :value="MANUAL">{{ t('Nhập tay', 'Manual entry') }}</option>
          </select></label>
        <WindSpeedLocationPicker :key="pickerKey" v-if="side === 'from' && LOCATION_BASES.includes(form.from.id)" :locale="locale" :basis-id="form.from.id" :entered-mps="Number(form.speed) * SPEED_UNITS[form.unit]" @pick="pickLocation" />
        <div class="pair">
          <label><span>{{ t('Thời gian gust (s)', 'Gust duration (s)') }}</span>
            <input v-if="preset(side)?.gust_s === FASTEST_MILE" :value="ok ? fmt(result.trace[side].gust_s, 1) : '3600/V'" disabled />
            <input v-else v-model.number="form[side].gust" :name="`${side}-gust`" type="number" min="1" max="3600" step="any" :disabled="form[side].id !== MANUAL" /></label>
          <label><span>{{ t('Chu kỳ lặp (năm)', 'Return period (years)') }}</span><input v-model.number="form[side].years" :name="`${side}-years`" type="number" min="1" step="any" :disabled="form[side].id !== MANUAL" /></label>
        </div>
        <small>{{ sourceText(side) }}<template v-if="preset(side)?.source.url"> · <a :href="preset(side).source.url" target="_blank" rel="noopener noreferrer">{{ t('mở nguồn', 'open source') }}</a></template></small>
      </fieldset>
    </div>
    <p v-if="!ok" class="note" role="alert">{{ t('Kiểm tra số liệu: vận tốc > 0, gust từ 1 đến 3600 s, chu kỳ lặp > 1 năm.', 'Check the input: speed > 0, gust from 1 to 3600 s, return period > 1 year.') }}</p>
    <template v-else>
      <div class="answer" role="status"><span>{{ t('Vận tốc quy đổi', 'Converted speed') }}</span><strong data-result="speed">{{ fmt(result.speed, 2) }} {{ result.unit }}</strong>
        <template v-if="canShare"><button type="button" data-share-speed @click="share">{{ t(`Dùng V này cho các module gió ${target}`, `Use this V in the ${target} wind modules`) }}</button><span v-if="shared === convertedBasis.v_mps">{{ t('Đã ghi V =', 'Stored V =') }} {{ fmt(shared, 2) }} m/s. <a :href="moduleHref('loads/wind')">{{ t('Chọn loại công trình', 'Choose a building type') }} →</a></span></template></div>
      <div class="scroll"><table>
        <thead><tr><th>{{ t('Hệ số', 'Factor') }}</th><th>{{ t('Từ', 'From') }}</th><th>{{ t('Sang', 'To') }}</th><th>{{ t('Tỷ số', 'Ratio') }}</th></tr></thead>
        <tbody>
          <tr><td>G(t) · {{ t('Hình', 'Fig.') }} C26.5-1</td><td>{{ fmt(result.trace.from.gust_ratio) }}</td><td>{{ fmt(result.trace.to.gust_ratio) }}</td><td data-result="gust">{{ fmt(result.trace.gust_factor, 4) }}</td></tr>
          <tr><td>{{ result.trace.recurrence_model === 'QCVN02' ? t('K(T) · QCVN 02:2022, Bảng 5.2 và 5.3', 'K(T) · QCVN 02:2022, Tables 5.2 and 5.3') : 'R(T) = 0.36 + 0.1 ln(12T) · C26.5-2' }}</td><td>{{ fmt(result.trace.from.recurrence_ratio) }}</td><td>{{ fmt(result.trace.to.recurrence_ratio) }}</td><td data-result="recurrence">{{ fmt(result.trace.recurrence_factor, 4) }}</td></tr>
        </tbody></table></div>
      <p class="equation">V₂ = {{ form.speed }} × {{ fmt(result.trace.gust_factor, 4) }} × {{ fmt(result.trace.recurrence_factor, 4) }} = {{ fmt(result.speed, 2) }} {{ result.unit }}</p>
      <div class="note"><strong>{{ t('Cần kỹ sư kiểm tra', 'Engineer review required') }}</strong><ul><li v-if="result.assumptions.includes('VIETNAM_NON_HURRICANE')" data-assumption="non-hurricane">{{ t('Giả định: Việt Nam không thuộc hurricane region như Hoa Kỳ, nên đổi chu kỳ lặp theo C26.5-2.', 'Assumption: Vietnam is not a hurricane-prone region as defined for the United States, so C26.5-2 is used to change the return period.') }}</li><li v-for="code in result.warnings" :key="code">{{ warningText[code] }}</li><li>{{ t('G(t) đọc từ hình in, sai số đọc khoảng ±0,005.', 'G(t) is read from the printed figure, to about ±0.005.') }}</li></ul></div>
    </template>
    <WindPressureProfile :locale="locale" :converted="convertedBasis" />
  </section>
</template>

<style scoped>
.speed{border:1px solid #ccd9e6;background:#f6f9fc;border-radius:12px;padding:22px;color:#253e58}
.eyebrow{font-size:12px;letter-spacing:.12em;color:#607b91}h2{font-size:24px;margin:8px 0}header p{margin:0;color:#60768b;line-height:1.6}
.top,.sides,.pair{display:grid;gap:15px}.top{grid-template-columns:2fr 1fr auto;align-items:end;margin:20px 0}.sides{grid-template-columns:repeat(2,minmax(0,1fr))}.pair{grid-template-columns:repeat(2,minmax(0,1fr));margin:14px 0}
fieldset{background:#fff;border:1px solid #d3deea;border-radius:9px;padding:16px;min-width:0}legend{font-weight:700;padding:0 6px}
label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:650;color:#526b84;min-width:0}
input,select{border:1px solid #bdccdd;border-radius:7px;background:#fff;color:#24415d;padding:10px;font:inherit;width:100%;box-sizing:border-box}input:disabled{background:#eef3f7;color:#526b84}
button{border:1px solid #23395d;border-radius:7px;background:#23395d;color:#fff;padding:11px 16px;font:inherit;cursor:pointer}button:disabled{opacity:.5;cursor:default}
small{color:#60768b;font-size:12px}.answer{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:#fff;border:1px solid #d3deea;border-radius:9px;padding:16px;margin:16px 0}.answer strong{font-size:28px;color:#213e60}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;background:#fff}th,td{border:1px solid #d9e3ec;padding:9px;text-align:right;font-size:13px}th:first-child,td:first-child{text-align:left}
.equation{font-family:Cambria,serif;overflow-wrap:anywhere}.note{background:#fff8e9;border:1px solid #ebd8ae;padding:13px;border-radius:7px;color:#805c24;font-size:13px;line-height:1.65}.note ul{margin:6px 0 0;padding-left:20px}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #4e91bc;outline-offset:2px}
@media(max-width:700px){.sides,.top{grid-template-columns:1fr}.speed{padding:14px}}
</style>
