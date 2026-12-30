<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { checkCraneWheelWeb } from '../../../../standards/aisc360-10-crane-wheel-web.mjs'
import { SECTION_PROFILES, buildSectionCalculationRequest } from '../sectional-properties/catalog.js'
import { calculateSectionProperties } from '../sectional-properties/demo-calculator.ts'
import { checkAiscNightSchoolCraneExample } from '../steel-design/crane-runway-night-school-benchmark.mjs'

const props = defineProps({ locale: { type: String, required: true } })
const L = (vi, en) => (props.locale === 'vi' ? vi : en)
const profile = SECTION_PROFILES.find(p => p.id === 'asymmetric_i')
const dimensions = ref({ ...profile.default_dimensions })
const action = ref({ fy: 345, e: 200000, g: 77200, mx_knm: 200, my_knm: 15, vy_kn: 95, vx_kn: 20, wlmax_kn: '', bearing_mm: 100, k_mm: 16, end_distance_mm: '' })
const method = ref('ASD')
const concentric = ref(false)
const elasticHost = ref(null)
const equalFlanges = computed(() => {
  const d = dimensions.value
  return d.top_flange_width === d.bottom_flange_width && d.top_flange_thickness === d.bottom_flange_thickness
})
function makeEqualFlanges() {
  dimensions.value.bottom_flange_width = dimensions.value.top_flange_width
  dimensions.value.bottom_flange_thickness = dimensions.value.top_flange_thickness
}
let stabilityPanel, localizer, localizeStability = () => {}, disposed = false
onMounted(async () => {
  try {
    const url = new URL(import.meta.env.BASE_URL + 'nonprismatic-member-panel.mjs', window.location.origin).href
    const { mountElasticMemberPanel, isEqualFlangeGeometry, localizeMemberPanel } = await import(/* @vite-ignore */ url)
    if (disposed || !elasticHost.value) return
    stabilityPanel = mountElasticMemberPanel(elasticHost.value, {
      crane: true,
      isEligible: () => !!result.value && isEqualFlangeGeometry(result.value.normalized_input.geometry.dimensions),
      getGeometry: () => {
        const d = result.value?.normalized_input.geometry.dimensions
        if (!d) throw Error('Calculate the current section properties first.')
        return { h_mm: d.depth, bf_mm: d.top_flange_width, tf_mm: d.top_flange_thickness, tw_mm: d.web_thickness }
      },
      getMaterial: () => ({ e_mpa: action.value.e, g_mpa: action.value.g }),
      getMethod: () => method.value,
    })
    localizeStability = () => { if (elasticHost.value) localizeMemberPanel(elasticHost.value, props.locale) }
    localizer = new MutationObserver(localizeStability)
    localizer.observe(elasticHost.value, { childList: true, subtree: true })
    localizeStability()
  } catch (err) {
    if (elasticHost.value) elasticHost.value.textContent = L('INPUT_REQUIRED · Không tải được phần tính ổn định cấu kiện: ', 'INPUT_REQUIRED · Member stability module unavailable: ') + err.message
  }
})
onUnmounted(() => { disposed = true; localizer?.disconnect(); stabilityPanel?.dispose() })

watch(() => props.locale, () => nextTick(() => localizeStability()))
watch(method, () => { action.value.wlmax_kn = '' })
const dimensionLabels = {
  depth: ['Chiều cao tổng H', 'Overall depth H'], top_flange_width: ['Bề rộng cánh trên bt', 'Top flange width bt'], bottom_flange_width: ['Bề rộng cánh dưới bb', 'Bottom flange width bb'],
  web_thickness: ['Chiều dày bụng tw', 'Web thickness tw'], top_flange_thickness: ['Chiều dày cánh trên tt', 'Top flange thickness tt'], bottom_flange_thickness: ['Chiều dày cánh dưới tb', 'Bottom flange thickness tb'],
}
const dimensionLabel = key => dimensionLabels[key] ? L(...dimensionLabels[key]) : key.replaceAll('_', ' ')
const wheelMessages = {
  'Select ASD or LRFD': 'Chọn ASD hoặc LRFD', 'Calculate section properties first.': 'Hãy tính đặc trưng tiết diện trước.',
  'Confirm isolated concentric single wheel load normal to the top flange; other load paths are not verified': 'Hãy xác nhận tải một bánh xe riêng lẻ, đúng tâm, vuông góc cánh trên; các cách truyền tải khác chưa được kiểm chứng.',
  'Enter nonnegative distance to nearest physical member end (mm)': 'Nhập khoảng cách đến đầu dầm gần nhất, không âm (mm).',
  'Check loaded flange thickness and k detail': 'Kiểm tra lại chiều dày cánh chịu tải và khoảng cách k.', 'Invalid numerical capacity': 'Sức kháng tính được không hợp lệ.',
  'Invalid Asymmetric I/H dimensions.': 'Kích thước I/H không hợp lệ.', 'Invalid physical I/H dimensions': 'Kích thước I/H không phù hợp thực tế.', 'Unexpected geometry type': 'Loại hình học không phù hợp.', 'Geometry changed; calculate again.': 'Hình học đã thay đổi; hãy tính lại.',
}
const inputNames = { demand_kN: 'Lực bánh xe', k_mm: 'Khoảng cách k', bearing_mm: 'Chiều dài ép tựa', fyw_mpa: 'Fy bản bụng', e_mpa: 'E', d_mm: 'Chiều cao', tw_mm: 'Chiều dày bụng', tf_mm: 'Chiều dày cánh' }
const message = text => {
  if (props.locale !== 'vi') return text
  const positive = text.match(/^(\w+) must be positive and finite$/)
  return positive ? `${inputNames[positive[1]] ?? positive[1]} phải là số dương.` : wheelMessages[text] ?? text
}
const statusText = status => L({ WITHIN_SCOPED_RESISTANCE: 'Trong giới hạn sức kháng', EXCEEDS_SCOPED_RESISTANCE: 'Vượt sức kháng' }[status] ?? status, { WITHIN_SCOPED_RESISTANCE: 'Within resistance', EXCEEDS_SCOPED_RESISTANCE: 'Exceeds resistance' }[status] ?? status)
const actionLabels = computed(() => ({ fy: L('Fy bản bụng (MPa)', 'Web Fy (MPa)'), e: 'E (MPa)', g: 'G (MPa)', mx_knm: 'Mx (kN·m)', my_knm: 'My (kN·m)', vy_kn: 'Vy (kN)', vx_kn: 'Vx (kN)', wlmax_kn: L('Lực bánh xe theo phương pháp đã chọn (kN)', 'Design wheel force for selected method (kN)'), bearing_mm: L('Chiều dài ép tựa N (mm)', 'Bearing length N (mm)'), k_mm: L('Khoảng cách k đến chân bản bụng (mm)', 'Distance k to web toe (mm)'), end_distance_mm: L('Khoảng cách đến đầu dầm gần nhất (mm)', 'Distance to nearest member end (mm)') }))
const loading = ref(false)
const error = ref('')
const result = ref(null)
watch([result, method, () => action.value.e, () => action.value.g], () => {
  stabilityPanel?.invalidate()
  stabilityPanel?.refreshEligibility()
})
watch(dimensions, () => { result.value = null }, { deep: true })
const preliminary = computed(() => {
  if (!result.value) return null
  const a = action.value
  const d = result.value.normalized_input.geometry.dimensions
  const clearWeb = d.depth - d.top_flange_thickness - d.bottom_flange_thickness
  if (clearWeb <= 0 || Object.values(a).some(x => !Number.isFinite(Number(x)) || Number(x) < 0) || a.fy <= 0 || a.e <= 0) return null
  const flangeTop = d.top_flange_width / (2 * d.top_flange_thickness)
  const flangeBottom = d.bottom_flange_width / (2 * d.bottom_flange_thickness)
  const webRatio = clearWeb / d.web_thickness
  return {
    flangeTop, flangeBottom, webRatio,
  }
})
const wheel = computed(() => {
 if (!result.value) return { result: null, error: 'Calculate section properties first.' }
 try {
  const a=action.value, d=result.value.normalized_input.geometry.dimensions
  return { result: checkCraneWheelWeb({method:method.value,d_mm:d.depth,tw_mm:d.web_thickness,tf_mm:d.top_flange_thickness,
   k_mm:a.k_mm,bearing_mm:a.bearing_mm,end_distance_mm:a.end_distance_mm,fyw_mpa:a.fy,e_mpa:a.e,
   demand_kN:a.wlmax_kn,concentric_single_wheel:concentric.value}), error:'' }
 } catch(err) { return {result:null,error:err.message} }
})
const nightSchoolBenchmark = checkAiscNightSchoolCraneExample()
const showNightSchoolBenchmark = ref(false)
const benchmarkStrength = computed(() => nightSchoolBenchmark.strength)
const benchmarkFatigue = computed(() => nightSchoolBenchmark.fatigue)
const formatBenchmark = (v,decimal=2) => Number(v).toFixed(decimal)
const items = computed(() => [
  ['AISC 360-10 B4.1b', L('Phân loại bản tiết diện', 'Element classification')],
  ['AISC 360-10 E7', L('Nén dọc trục', 'Axial compression')],
  ['AISC 360-10 F4', L('Uốn quanh trục mạnh / LTB', 'Major-axis bending / LTB')],
  ['AISC 360-10 F6', L('Uốn quanh trục yếu', 'Minor-axis bending')],
  ['AISC 360-10 G2 / G7', L('Cắt', 'Shear')],
  ['AISC 360-10 H1', L('Tương tác', 'Interaction')],
  ['AISC 360-10 J10.4–J10.5', L('Oằn ngang và nén bản bụng (chưa thực hiện)', 'Web sidesway and compression (pending)')],
  ['Excel', L('Mỏi tiết diện và sườn tăng cứng (chưa kiểm chứng)', 'Section fatigue and stiffeners (verification pending)')],
])
async function calculate() {
  error.value = ''
  result.value = null
  const dimensionSnapshot = JSON.stringify(dimensions.value)
  const request = buildSectionCalculationRequest(profile, dimensions.value)
  if (!request) { error.value = 'Invalid Asymmetric I/H dimensions.'; return }
  loading.value = true
  try {
    const computed = await calculateSectionProperties(request)
    if (computed.geometry_type !== 'i_section') throw new Error('Unexpected geometry type')
    const g = computed.normalized_input.geometry.dimensions
    if (g.depth <= g.top_flange_thickness + g.bottom_flange_thickness || g.web_thickness > Math.min(g.top_flange_width, g.bottom_flange_width)) throw new Error('Invalid physical I/H dimensions')
    if (JSON.stringify(dimensions.value) !== dimensionSnapshot) throw new Error('Geometry changed; calculate again.')
    result.value = computed
  } catch (err) { error.value = err.message || String(err) }
  finally { loading.value = false }
}
</script>

<template>
  <section class="crane-beam">
    <header><div><small>{{ L('Thiết kế thép / Cấu kiện / Dầm cầu trục', 'Steel design / Component / Crane beam') }}</small><h3>{{ L('Dầm cầu trục', 'Crane beam') }} · AISC 360-10 · {{ method }}</h3>
      <p>{{ locale === 'vi' ? 'Tiết diện I/H đối xứng / bất đối xứng · Dùng chung bộ tính đặc trưng tiết diện' : 'Symmetric / asymmetric I/H · Shared section-property calculator' }}</p></div></header>
    <div id="crane-geometry" class="crane-panel"><h4>01 · {{ L('Hình học tiết diện I/H', 'I/H section geometry') }}</h4>
      <div class="crane-drawings">
        <figure><svg viewBox="0 0 360 260" role="img" :aria-label="L('Tiết diện I/H bất đối xứng có ghi kích thước', 'Asymmetric I/H section with dimension annotations')">
          <defs><marker id="cb-arrow" markerWidth="7" markerHeight="7" refX="4" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="none" stroke="#4e708a"/></marker></defs>
          <path d="M86 35 H260 V57 H187 V210 H286 V235 H65 V210 H165 V57 H86 Z" fill="#d1e4ed" stroke="#244f72" stroke-width="2"/>
          <g stroke="#4e708a" stroke-width="1.3" fill="none" marker-start="url(#cb-arrow)" marker-end="url(#cb-arrow)">
            <path d="M86 20H260"/><path d="M65 249H286"/><path d="M315 35V235"/>
          </g><g font-size="13" fill="#294a65" text-anchor="middle">
            <text x="173" y="14">b<tspan baseline-shift="sub" font-size="9">t</tspan></text><text x="173" y="244">b<tspan baseline-shift="sub" font-size="9">b</tspan></text>
            <text x="330" y="135">H</text><text x="221" y="105">t<tspan baseline-shift="sub" font-size="9">w</tspan></text>
            <text x="278" y="50">t<tspan baseline-shift="sub" font-size="9">t</tspan></text>
            <text x="297" y="223">t<tspan baseline-shift="sub" font-size="9">b</tspan></text>
          </g><path d="M187 109H214M260 47H275M286 222H296" stroke="#4e708a" stroke-width="1"/>
        </svg><figcaption>{{ L('Mặt cắt I/H bất đối xứng · Kích thước đầu vào', 'Asymmetric I/H cross-section · Input dimensions') }}</figcaption></figure>
      </div><p class="drawing-note">{{ L('Sơ đồ hình học, không theo tỷ lệ. Đặc trưng hình học lấy từ bộ tính đặc trưng tiết diện dùng chung.', 'Section geometry schematic, not to scale. Geometric properties are obtained from the shared section-property calculator.') }}</p>
    </div>
    <div id="crane-bearing" class="crane-panel"><h4>02 · {{ L('Ép tựa bánh xe', 'Wheel bearing') }} · J10.2 / J10.3</h4>
      <figure class="bearing-figure"><svg viewBox="0 0 360 260" role="img" :aria-label="L('Chi tiết ép tựa bánh xe và chảy cục bộ bản bụng', 'Wheel bearing and web local yielding detail')">
        <rect x="62" y="99" width="236" height="18" fill="#c7e0ed" stroke="#285474" stroke-width="2"/>
        <rect x="172" y="117" width="15" height="118" fill="#c7e0ed" stroke="#285474" stroke-width="2"/>
        <path d="M133 84h95v15h-95z" fill="#c1bfc1" stroke="#586979"/>
        <path d="M181 20V77" stroke="#ad653b" stroke-width="3"/><path d="M174 69l7 11 7-11" fill="none" stroke="#ad653b" stroke-width="2"/>
        <path d="M139 70H223" stroke="#597c92"/><path d="M139 66v8M223 66v8" stroke="#597c92"/>
        <g fill="#345670" text-anchor="middle" font-size="13"><text x="181" y="12">WLmax</text><text x="181" y="61">N</text><text x="265" y="133">t<tspan baseline-shift="sub" font-size="9">f</tspan></text><text x="206" y="192">t<tspan baseline-shift="sub" font-size="9">w</tspan></text><text x="165" y="252">{{ L('Chảy cục bộ bản bụng', 'Web local yielding') }} · AISC J10.2</text></g>
      </svg><figcaption>{{ L('Lực tập trung truyền qua ray/bản đệm xuống cánh trên. Phần này chỉ tính sức kháng cục bộ; người dùng phải nhập WLmax.', 'Concentrated force acting through the rail/bearing onto the top flange. Only the local resistance is calculated here; the user must supply WLmax.') }}</figcaption></figure>
    </div>
    <div id="crane-inputs" class="crane-panel"><h4>03 · {{ L('Thông số đầu vào', 'Input data') }} — I/H</h4>
      <form @submit.prevent="calculate"><div class="dimensions">
        <label v-for="key in profile.dimensions" :key="key"><span>{{ dimensionLabel(key) }} (mm)</span>
          <input v-model.number="dimensions[key]" :name="`dimension-${key}`" type="number" step="any" min="0.001" required /></label>
      </div><p>{{ equalFlanges ? L('Hai cánh bằng nhau · I/H đối xứng', 'Equal flanges · symmetric I/H') : L('Hai cánh độc lập · I/H bất đối xứng', 'Independent flanges · asymmetric I/H') }}</p>
      <button v-if="!equalFlanges" type="button" @click="makeEqualFlanges">{{ locale === 'vi' ? 'Sao chép kích thước cánh trên xuống cánh dưới' : 'Make both flanges equal to the top flange' }}</button>
      <h4>{{ L('Vật liệu và nội lực thiết kế', 'Material properties and design actions') }}</h4>
      <label>{{ L('Phương pháp thiết kế', 'Design method') }} <select v-model="method" :aria-label="L('Phương pháp thiết kế', 'Design method')"><option>ASD</option><option>LRFD</option></select></label>
      <p>{{ L('Nhập lực bánh xe đã tổ hợp theo đúng phương pháp; đổi phương pháp sẽ xóa lực này. Không tự thêm hệ số động hoặc quy đổi hệ số tải.', 'Enter the already-combined wheel demand for this method; changing method clears the wheel force. No automatic impact or load-factor conversion.') }}</p><div class="dimensions"><label v-for="(label,key) in actionLabels" :key="key"><span>{{ label }}</span><input v-model.number="action[key]" :name="`action-${key}`" type="number" step="any" min="0" /></label></div><label><input v-model="concentric" type="checkbox" /> {{ L('Xác nhận tải bánh xe riêng lẻ, vuông góc cánh trên, đúng tâm bản bụng (vùng ép tựa không chồng nhau).', 'Confirm isolated wheel load normal to the top flange, centred over the web (no overlapping bearing zones).') }}</label><button type="submit" :disabled="loading">{{ loading ? L('Đang tính…', 'Calculating…') : L('Tính đặc trưng tiết diện', 'Calculate section properties') }}</button></form>
      <p v-if="error" role="alert" class="error">{{ message(error) }}</p>
    </div>
    <div id="crane-properties" class="crane-panel"><h4>04 · {{ L('Đặc trưng tiết diện', 'Section properties') }}</h4>
      <p v-if="!result">{{ L('Nhập kích thước rồi tính để xem kết quả.', 'Enter dimensions and calculate to view results.') }}</p>
      <template v-else><p>{{ L('Nguồn: bộ tính đặc trưng tiết diện dùng chung · Mã hình học:', 'Source: shared section-property calculator · Geometry hash:') }} {{ result.geometry_hash }}</p>
        <table><tbody>
          <tr><th>{{ L('Diện tích A (mm²)', 'Area A (mm²)') }}</th><td>{{ result.properties.geometric.area.toFixed(3) }}</td></tr>
          <tr><th>Ix (mm⁴)</th><td>{{ result.properties.elastic.ix.toFixed(3) }}</td></tr>
          <tr><th>Iy (mm⁴)</th><td>{{ result.properties.elastic.iy.toFixed(3) }}</td></tr>
          <tr><th>Sx+ (mm³)</th><td>{{ result.properties.elastic.sx_positive.toFixed(3) }}</td></tr>
          <tr><th>Sx− (mm³)</th><td>{{ result.properties.elastic.sx_negative.toFixed(3) }}</td></tr>
          <tr><th>rx (mm)</th><td>{{ result.properties.elastic.rx.toFixed(3) }}</td></tr>
          <tr><th>ry (mm)</th><td>{{ result.properties.elastic.ry.toFixed(3) }}</td></tr>
        </tbody></table>
      </template>
    </div>
    <div id="crane-checks" class="crane-panel"><h4>05 · {{ L('Sức kháng cục bộ do tải bánh xe', 'Local wheel-load resistance') }} — {{ method }}</h4>
      <p>{{ L('Tỷ số bề rộng/chiều dày chỉ để tham khảo (chưa phân loại B4.1b cho tiết diện bất đối xứng). J10.2 / J10.3 dùng lực bánh xe, chiều dài ép tựa và khoảng cách đầu dầm đã nhập. Phân tích bánh xe di động cần thực hiện riêng.', 'Indicative section ratios only (asymmetric B4.1b classification is not verified). J10.2 / J10.3 use your design wheel force, bearing length and nearest end distance. Moving-wheel analysis remains separate.') }}</p>
      <table v-if="preliminary"><tbody>
        <tr><th>{{ L('Độ mảnh cánh trên / dưới (tham khảo)', 'Indicative flange ratio top / bottom') }}</th><td>{{ preliminary.flangeTop.toFixed(3) }} / {{ preliminary.flangeBottom.toFixed(3) }}</td></tr>
        <tr><th>{{ L('Độ mảnh bản bụng (tham khảo)', 'Indicative clear web ratio') }}</th><td>{{ preliminary.webRatio.toFixed(3) }}</td></tr>
      </tbody></table>
      <p v-if="wheel.result"><strong>{{ method }} · {{ L('Lực bánh xe', 'Wheel demand') }} = {{ wheel.result.demand_kN.toFixed(3) }} kN</strong> · {{ L('Chi phối', 'Governing') }}: {{ wheel.result.governing }}</p>
      <table v-if="wheel.result"><thead><tr><th>{{ L('Trạng thái giới hạn / Công thức', 'Limit state / Equation') }}</th><th>Rn (kN)</th><th>{{ L('Sức kháng khả dụng (kN)', 'Available (kN)') }}</th><th>D/C</th></tr></thead><tbody>
        <tr v-for="[label,check] in [[L('Chảy cục bộ bản bụng','Web local yielding'),wheel.result.local_yielding],[L('Bẹp bụng','Web local crippling'),wheel.result.local_crippling]]" :key="label">
          <th>{{ label }} · {{ check.equation }}</th><td>{{ check.nominal_kN.toFixed(3) }}</td><td>{{ check.available_kN.toFixed(3) }}</td><td>{{ check.ratio.toFixed(3) }} · {{ statusText(check.status) }}</td>
        </tr>
      </tbody></table>
      <p v-else role="status">{{ message(wheel.error) }}</p>
      <p><strong>{{ L('SƠ BỘ · CẦN THẨM TRA', 'PRELIMINARY · REVIEW REQUIRED') }}</strong> — {{ L('chỉ kiểm tra cục bộ; đường truyền tải của ray, cấu tạo chi tiết, J10.4/J10.5, sườn tăng cứng, sức kháng cấu kiện và mỏi chưa được kiểm chứng.', 'local checks only; rail load path, details, J10.4/J10.5, stiffeners, member strength and fatigue remain unverified.') }}</p>
    </div>
    <div id="crane-stability" class="crane-panel"><h4>06 · {{ L('Ổn định cấu kiện · đàn hồi', 'Member stability · elastic') }}</h4>
      <p>{{ locale === 'vi' ? 'Tính ổn định đàn hồi cho tiết diện I/H hai cánh bằng nhau; tải bánh xe đặt cao hơn tâm cắt phải khai báo trong mẫu tải tham chiếu. Không tự lấy WLmax hoặc giá trị bao Mx làm mẫu tải.' : 'Elastic member stability for equal-flange I/H. Declare rail/wheel load heights relative to the shear centre in the reference load pattern. WLmax and Mx envelopes are not automatically used as reference loads.' }}</p>
      <p>{{ locale === 'vi' ? 'Tính đặc trưng tiết diện trước, sau đó sao chép tiết diện vào bộ giải. Dầm có hai cánh không bằng nhau hoặc chiều cao biến đổi: cần mô hình ổn định riêng.' : 'Calculate section properties first, then copy the current section into the solver. Unequal flanges or varying-depth runway girders require a separate stability model.' }}</p>
      <div ref="elasticHost"><p>{{ L('Đang tải phần tính ổn định…', 'Loading member stability workspace…') }}</p></div>
    </div>
    <div id="crane-verification" class="crane-panel"><h4>07 · {{ L('Các kiểm tra còn lại về sức kháng cấu kiện và mỏi — CHƯA KIỂM CHỨNG', 'Remaining nominal member and fatigue checks — NOT VERIFIED') }}</h4>
      <p>Excel ASD_Q345_CR1_5T_L27_B10.xlsm — {{ L('chưa chuyển công thức và chưa kiểm chứng. Không kết luận đạt thiết kế từ kết quả hình học.', 'pending formula migration and benchmark verification. No design PASS is inferred from geometry results.') }}</p>
      <table><tbody><tr v-for="item in items" :key="item[0]"><th>{{ item[0] }} · {{ item[1] }}</th><td>{{ L('CHƯA KIỂM CHỨNG', 'NOT VERIFIED') }}</td></tr></tbody></table>
    </div>
    <div class="crane-panel crane-benchmark" id="crane-night-school"><h4>08 · AISC Night School 40 (2026) — {{ L('Ví dụ kiểm chứng đã công bố', 'Published verification benchmarks') }}</h4>
      <p>{{ L('Nguồn', 'Source') }}: Session 4 · Design of Crane Runway Structures (10 Mar 2026), Session 6 · Fatigue, Inspection and Maintenance (24 Mar 2026).</p>
      <p><strong>{{ L('KHÔNG phải thiết kế của bạn:', 'NOT your design:') }}</strong> W36×441 + 2L6×6×3/4, L = 40 ft, CMAA Class E, 1,000,000 {{ L('chu kỳ. Các phép tính dưới đây dùng số liệu cố định của tài liệu, KHÔNG dùng tiết diện và lực nhập ở trên.', 'cycles. The checks below use the published fixed source data — NOT the section/forces input above.') }}</p>
      <button type="button" @click="showNightSchoolBenchmark = !showNightSchoolBenchmark">{{ showNightSchoolBenchmark ? L('Ẩn phép tính tham chiếu', 'Hide reference calculations') : L('Hiện ví dụ kiểm chứng Session 4 / Session 6', 'Show Session 4 / Session 6 source benchmarks') }}</button>
      <div v-if="showNightSchoolBenchmark">
        <table><thead><tr><th>{{ L('Phép tính trong ví dụ', 'Published example calculation') }}</th><th>{{ L('Kết quả tính', 'Computed') }}</th><th>{{ L('Giá trị trong tài liệu', 'Handout reference') }}</th></tr></thead><tbody>
          <tr><td>S4 · {{ L('Lực động mỗi bánh xe', 'Impact per wheel') }}</td><td>{{ formatBenchmark(benchmarkStrength.impact_per_wheel_kip) }} kip</td><td>15.5 kip · p.11</td></tr>
          <tr><td>S4 · {{ L('J10.2 chảy cục bộ bản bụng, danh nghĩa', 'J10.2 nominal web yielding') }}</td><td>{{ formatBenchmark(benchmarkStrength.web_yielding_nominal_kip, 1) }} kip</td><td>1,969 kip · p.42</td></tr>
          <tr><td>S4 · {{ L('LTB trục mạnh', 'Major-axis LTB') }} · LRFD</td><td>{{ formatBenchmark(benchmarkStrength.ltb_lrfd_kipft, 1) }} kip·ft</td><td>5,923 kip·ft · p.33</td></tr>
          <tr><td>S4 · {{ L('LTB trục mạnh', 'Major-axis LTB') }} · ASD</td><td>{{ formatBenchmark(benchmarkStrength.ltb_asd_kipft, 1) }} kip·ft</td><td>3,941 kip·ft · p.33</td></tr>
          <tr><td>S6 · {{ L('Biên độ ứng suất cánh dưới (không kể tĩnh tải)', 'Bottom flange cyclic stress (dead load excluded)') }}</td><td>{{ formatBenchmark(benchmarkFatigue.cyclic_bottom_stress_ksi) }} ksi</td><td>14.4 ksi · p.41</td></tr>
          <tr><td>S6 · {{ L('Biên độ mỏi cho phép cánh dưới, loại A', 'Bottom flange fatigue allowable, category A') }}</td><td>{{ formatBenchmark(benchmarkFatigue.bottom_allowable_ksi) }} ksi</td><td>29.3 ksi · p.42</td></tr>
          <tr><td>S6 · {{ L('Biên độ ứng suất tại chiều cao tính toán đường hàn', 'Weld throat cyclic stress') }}</td><td>{{ formatBenchmark(benchmarkFatigue.weld_reversing_range_ksi) }} ksi</td><td>5.13 ksi · p.53–54</td></tr>
          <tr><td>S6 · {{ L('Biên độ mỏi cho phép của đường hàn', 'Weld fatigue allowable') }}</td><td>{{ formatBenchmark(benchmarkFatigue.weld_allowable_ksi) }} ksi</td><td>10.7 ksi · p.54</td></tr>
          <tr><td>S6 · {{ L('Ví dụ 2: tổn thương tích lũy Miner', 'Example 2 Miner damage') }}</td><td>{{ formatBenchmark(100 * benchmarkFatigue.miner_example2.damage, 1) }}%</td><td>34.4% · p.62</td></tr>
        </tbody></table>
        <p><strong>{{ L('CẦN THẨM TRA · CHỈ LÀ VÍ DỤ ĐÃ CÔNG BỐ.', 'REVIEW REQUIRED · PUBLISHED EXAMPLE ONLY.') }}</strong> {{ L('Ví dụ này không phải kết luận đạt cho cấu kiện nói chung và không kiểm chứng dầm cầu trục đang nhập hoặc nội lực SAP2000.', 'The source example is not a general member-design PASS. It does not verify the currently entered crane beam or the independent SAP2000 forces.') }}</p>
      </div>
    </div>
    <div id="crane-details" class="crane-panel"><h4>09 · {{ L('Chi tiết tính toán và đối chiếu Excel', 'Calculation details and Excel traceability') }}</h4>
      <template v-if="wheel.result">
        <p><strong>J10.2:</strong> Rn = Fyw × tw × (5k + lb) {{ L('khi khoảng cách đến đầu dầm', 'for end distance') }} &gt; d; {{ L('ngược lại', 'otherwise') }} Rn = Fyw × tw × (2.5k + lb). φ = 1.00, Ω = 1.50.</p>
        <p><strong>J10.3:</strong> {{ L('dùng', 'selected') }} {{ wheel.result.local_crippling.equation }}; lb/d = {{ wheel.result.lb_over_d.toFixed(4) }}. φ = 0.75, Ω = 2.00. {{ L('Kiểm tra cục bộ chi phối', 'Governing local check') }}: {{ wheel.result.governing }}.</p>
        <p>{{ L('Nguồn: AISC 360-10, trang in 16.1-134–135. Không kể sức kháng của sườn tăng cứng. Sức kháng khả dụng', 'Source: AISC 360-10, printed pp. 16.1-134–135. No stiffener resistance credited. Available') }} = {{ method === 'ASD' ? 'Rn/Ω' : 'φRn' }}.</p>
      </template>
      <p v-if="result">{{ L('Mã bộ công thức đặc trưng tiết diện', 'Section-property formula manifest') }}: {{ result.formula_report.manifest_hash }} · {{ result.formula_report.properties.length }} {{ L('đặc trưng', 'property records') }}</p>
      <p v-else>{{ L('Phép tính đặc trưng tiết diện sẽ hiện sau khi tính.', 'Section-property calculations will be available after running the geometry.') }}</p>
    </div>
  </section>
</template>
<style scoped>
.crane-beam{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.crane-beam>header,#crane-checks,#crane-stability,#crane-verification,#crane-details,#crane-night-school{grid-column:1/-1}
.crane-beam .crane-panel{min-width:0;margin-top:0;scroll-margin-top:86px}
.crane-beam .crane-drawings{grid-template-columns:minmax(0,1fr)}
.crane-beam .dimensions{grid-template-columns:repeat(2,minmax(0,1fr))}
.crane-beam table{table-layout:fixed}.crane-beam th,.crane-beam td,.crane-beam p{overflow-wrap:anywhere}
@media(max-width:900px){.crane-beam{grid-template-columns:minmax(0,1fr)}}
@media(max-width:420px){.crane-beam .dimensions{grid-template-columns:minmax(0,1fr)}}

.crane-beam{margin-top:18px;color:#243d55}.crane-beam>header{padding:18px 20px;background:#edf3f7;border-radius:12px}.crane-beam h3{margin:7px 0;font-size:23px}.crane-beam p{line-height:1.5}.crane-panel{padding:18px 20px;background:var(--workspace-bg);border:1px solid var(--surface-border);border-radius:12px;margin-top:14px}.crane-panel h4{margin:0 0 14px;font-size:18px}.dimensions{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.dimensions label{display:grid;gap:6px}.dimensions input{padding:9px;border:1px solid #aebdcc;border-radius:6px;width:100%;box-sizing:border-box}.crane-panel button{margin-top:16px;padding:11px 18px;border:0;border-radius:6px;background:#294c70;color:white;cursor:pointer}.crane-panel button:disabled{opacity:.6}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:10px;text-align:left;border-bottom:1px solid #d8e1e8}th{font-weight:600}.error{color:#a21e1e;overflow-wrap:anywhere}
.bearing-figure{margin:0;max-width:570px;background:#fcfbf7;border:1px solid #d8e2e9;border-radius:10px;padding:14px}.bearing-figure svg{display:block;width:100%;height:260px}.bearing-figure figcaption{font-size:13px;color:#46637a;line-height:1.5}.crane-drawings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.crane-drawings figure{margin:0;padding:12px;background:#fcfbf7;border:1px solid #d8e2e9;border-radius:10px}.crane-drawings svg{display:block;width:100%;height:220px}.crane-drawings figcaption{font-size:13px;line-height:1.5;color:#46637a}.drawing-note{font-size:12px;color:#796b54}@media(max-width:850px){.crane-drawings{grid-template-columns:1fr}}
</style>