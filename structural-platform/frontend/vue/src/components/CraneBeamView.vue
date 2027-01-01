<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { checkCraneWheelWeb } from '../../../../standards/aisc360-10-crane-wheel-web.mjs'
import MaterialSelect from './MaterialSelect.vue'
import { steelGroups } from '../../../../materials/library.mjs'
import { SECTION_PROFILES, buildSectionCalculationRequest } from '../sectional-properties/catalog.js'
import { calculateSectionProperties } from '../sectional-properties/demo-calculator.ts'
import { checkAiscNightSchoolCraneExample } from '../steel-design/crane-runway-night-school-benchmark.mjs'

const props = defineProps({ locale: { type: String, required: true } })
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
let stabilityPanel, disposed = false
onMounted(async () => {
  try {
    const url = new URL(import.meta.env.BASE_URL + 'nonprismatic-member-panel.mjs', window.location.origin).href
    const { mountElasticMemberPanel, isEqualFlangeGeometry } = await import(/* @vite-ignore */ url)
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
  } catch (err) {
    if (elasticHost.value) elasticHost.value.textContent = 'INPUT_REQUIRED · Member stability module unavailable: ' + err.message
  }
})
onUnmounted(() => { disposed = true; stabilityPanel?.dispose() })

watch(method, () => { action.value.wlmax_kn = '' })
const actionLabels = { fy: 'Web Fy (MPa)', e: 'E (MPa)', g: 'G (MPa)', mx_knm: 'Mx (kN·m)', my_knm: 'My (kN·m)', vy_kn: 'Vy (kN)', vx_kn: 'Vx (kN)', wlmax_kn: 'Design wheel force for selected method (kN)', bearing_mm: 'Bearing length N (mm)', k_mm: 'Distance k to web toe (mm)', end_distance_mm: 'Distance to nearest member end (mm)' }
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
const items = [
  ['AISC 360-10 B4.1b', 'Element classification'],
  ['AISC 360-10 E7', 'Axial compression'],
  ['AISC 360-10 F4', 'Major-axis bending / LTB'],
  ['AISC 360-10 F6', 'Minor-axis bending'],
  ['AISC 360-10 G2 / G7', 'Shear'],
  ['AISC 360-10 H1', 'Interaction'],
  ['AISC 360-10 J10.4–J10.5', 'Web sidesway and compression (pending)'],
  ['Excel', 'Section fatigue and stiffeners (verification pending)'],
]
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
    <header><div><small>Steel Design / Component / Crane Beam</small><h3>Crane Beam · AISC 360-10 · {{ method }}</h3>
      <p>{{ locale === 'vi' ? 'Tiết diện I/H đối xứng / bất đối xứng · Dùng chung Section Properties' : 'Symmetric / asymmetric I/H · Shared Section Properties engine' }}</p></div></header>
    <div id="crane-geometry" class="crane-panel"><h4>I/H · Section geometry</h4>
      <div class="crane-drawings">
        <figure><svg viewBox="0 0 360 260" role="img" aria-label="Asymmetric I/H section with dimension annotations">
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
        </svg><figcaption>01 · Asymmetric I/H cross-section · Section Properties input</figcaption></figure>
      </div><p class="drawing-note">Section geometry schematic, not to scale. Geometric properties are obtained from the shared Section Properties engine.</p>
    </div>
    <div id="crane-bearing" class="crane-panel"><h4>02 · Wheel bearing · J10.2 / J10.3</h4>
      <figure class="bearing-figure"><svg viewBox="0 0 360 260" role="img" aria-label="Wheel bearing and web local yielding detail">
        <rect x="62" y="99" width="236" height="18" fill="#c7e0ed" stroke="#285474" stroke-width="2"/>
        <rect x="172" y="117" width="15" height="118" fill="#c7e0ed" stroke="#285474" stroke-width="2"/>
        <path d="M133 84h95v15h-95z" fill="#c1bfc1" stroke="#586979"/>
        <path d="M181 20V77" stroke="#ad653b" stroke-width="3"/><path d="M174 69l7 11 7-11" fill="none" stroke="#ad653b" stroke-width="2"/>
        <path d="M139 70H223" stroke="#597c92"/><path d="M139 66v8M223 66v8" stroke="#597c92"/>
        <g fill="#345670" text-anchor="middle" font-size="13"><text x="181" y="12">WLmax</text><text x="181" y="61">N</text><text x="265" y="133">t<tspan baseline-shift="sub" font-size="9">f</tspan></text><text x="206" y="192">t<tspan baseline-shift="sub" font-size="9">w</tspan></text><text x="165" y="252">Web local yielding · AISC J10.2</text></g>
      </svg><figcaption>Concentrated force acting through the rail/bearing onto the top flange. Only the local resistance is calculated here; WLmax must be supplied by the user or a future Crane Loading module.</figcaption></figure>
    </div>
    <div id="crane-inputs" class="crane-panel"><h4>01 · Input Data — I/H</h4>
      <form @submit.prevent="calculate"><div class="dimensions">
        <label v-for="key in profile.dimensions" :key="key"><span>{{ key.replaceAll('_',' ') }} (mm)</span>
          <input v-model.number="dimensions[key]" :name="`dimension-${key}`" type="number" step="any" min="0.001" required /></label>
      </div><p>{{ equalFlanges ? 'Equal flanges · symmetric I/H' : 'Independent flanges · asymmetric I/H' }}</p>
      <button v-if="!equalFlanges" type="button" @click="makeEqualFlanges">{{ locale === 'vi' ? 'Sao chép kích thước cánh trên xuống cánh dưới' : 'Make both flanges equal to the top flange' }}</button>
      <h4>Material properties & section design actions</h4>
      <label>Design method / Phương pháp <select v-model="method" aria-label="Design method"><option>ASD</option><option>LRFD</option></select></label>
      <p>Enter the already-combined wheel demand for this method; changing method clears the wheel force. No automatic impact or load-factor conversion.</p><div class="dimensions"><label><span>{{ locale === 'vi' ? 'Lấy Fy từ mác thép' : 'Fill Fy from steel grade' }}</span><MaterialSelect data-library="crane" :groups="steelGroups" :locale="locale" :current="{ Fy: action.fy }" @pick="action.fy = $event.Fy" /></label><label v-for="(label,key) in actionLabels" :key="key"><span>{{ label }}</span><input v-model.number="action[key]" :name="`action-${key}`" type="number" step="any" min="0" /></label></div><label><input v-model="concentric" type="checkbox" /> Confirm isolated wheel load normal to the top flange, centred over the web (no overlapping bearing zones).</label><button type="submit" :disabled="loading">{{ loading ? 'Calculating…' : 'Calculate section properties' }}</button></form>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
    </div>
    <div id="crane-properties" class="crane-panel"><h4>02 · Calculation Results</h4>
      <p v-if="!result">Enter dimensions and calculate to view results.</p>
      <template v-else><p>Source: Section Properties shared numerical core · Geometry hash: {{ result.geometry_hash }}</p>
        <table><tbody>
          <tr><th>Area A (mm²)</th><td>{{ result.properties.geometric.area.toFixed(3) }}</td></tr>
          <tr><th>Ix (mm⁴)</th><td>{{ result.properties.elastic.ix.toFixed(3) }}</td></tr>
          <tr><th>Iy (mm⁴)</th><td>{{ result.properties.elastic.iy.toFixed(3) }}</td></tr>
          <tr><th>Sx+ (mm³)</th><td>{{ result.properties.elastic.sx_positive.toFixed(3) }}</td></tr>
          <tr><th>Sx− (mm³)</th><td>{{ result.properties.elastic.sx_negative.toFixed(3) }}</td></tr>
          <tr><th>rx (mm)</th><td>{{ result.properties.elastic.rx.toFixed(3) }}</td></tr>
          <tr><th>ry (mm)</th><td>{{ result.properties.elastic.ry.toFixed(3) }}</td></tr>
        </tbody></table>
      </template>
    </div>
    <div id="crane-checks" class="crane-panel"><h4>03 · Local wheel-load resistance — {{ method }}</h4>
      <p>Indicative section ratios only (asymmetric B4.1b classification is not verified). J10.2 / J10.3 use your design wheel force, bearing length and nearest end distance. Moving-wheel analysis remains separate.</p>
      <table v-if="preliminary"><tbody>
        <tr><th>Indicative flange ratio top / bottom</th><td>{{ preliminary.flangeTop.toFixed(3) }} / {{ preliminary.flangeBottom.toFixed(3) }}</td></tr>
        <tr><th>Indicative clear web ratio</th><td>{{ preliminary.webRatio.toFixed(3) }}</td></tr>
      </tbody></table>
      <p v-if="wheel.result"><strong>{{ method }} · Wheel demand = {{ wheel.result.demand_kN.toFixed(3) }} kN</strong> · Governing: {{ wheel.result.governing }}</p>
      <table v-if="wheel.result"><thead><tr><th>Limit state / Equation</th><th>Rn (kN)</th><th>Available (kN)</th><th>D/C</th></tr></thead><tbody>
        <tr v-for="[label,check] in [['Web local yielding',wheel.result.local_yielding],['Web local crippling',wheel.result.local_crippling]]" :key="label">
          <th>{{ label }} · {{ check.equation }}</th><td>{{ check.nominal_kN.toFixed(3) }}</td><td>{{ check.available_kN.toFixed(3) }}</td><td>{{ check.ratio.toFixed(3) }} · {{ check.status }}</td>
        </tr>
      </tbody></table>
      <p v-else role="status">{{ wheel.error }}</p>
      <p><strong>PRELIMINARY · REVIEW_REQUIRED</strong> — local checks only; rail load path, details, J10.4/J10.5, stiffeners, member strength and fatigue remain unverified.</p>
    </div>
    <div id="crane-stability" class="crane-panel">
      <p>{{ locale === 'vi' ? 'Tính ổn định đàn hồi cho tiết diện I/H hai cánh bằng nhau; tải bánh xe đặt cao hơn tâm cắt phải khai báo trong mẫu tải tham chiếu. Không tự lấy WLmax hoặc Mx envelope làm mẫu tải.' : 'Elastic member stability for equal-flange I/H. Declare rail/wheel load heights relative to the shear centre in the reference load pattern. WLmax and Mx envelopes are not automatically used as reference loads.' }}</p>
      <p>{{ locale === 'vi' ? 'Tính đặc trưng tiết diện trước, sau đó sao chép tiết diện vào solver. Dầm cánh không bằng nhau hoặc chiều cao biến đổi: cần mô hình ổn định riêng.' : 'Calculate section properties first, then copy the current section into the solver. Unequal flanges or varying-depth runway girders require a separate stability model.' }}</p>
      <div ref="elasticHost"><p>Loading member stability workspace…</p></div>
    </div>
    <div id="crane-verification" class="crane-panel"><h4>04 · Remaining nominal member &amp; fatigue checks — NOT VERIFIED</h4>
      <p>Excel ASD_Q345_CR1_5T_L27_B10.xlsm — pending formula migration and benchmark verification. No design PASS is inferred from geometry results.</p>
      <table><tbody><tr v-for="item in items" :key="item[0]"><th>{{ item[0] }} · {{ item[1] }}</th><td>NOT VERIFIED</td></tr></tbody></table>
    </div>
    <div class="crane-panel crane-benchmark" id="crane-night-school"><h4>05 · AISC Night School 40 (2026) — Published Verification Benchmarks</h4>
      <p>Source: Session 4 · Design of Crane Runway Structures (10 Mar 2026), Session 6 · Fatigue, Inspection and Maintenance (24 Mar 2026).</p>
      <p><strong>NOT your design:</strong> W36×441 + 2L6×6×3/4, L = 40 ft, CMAA Class E, 1,000,000 cycles. The checks below use the published fixed source data — NOT the section/forces input above.</p>
      <button type="button" @click="showNightSchoolBenchmark = !showNightSchoolBenchmark">{{ showNightSchoolBenchmark ? 'Hide reference calculations' : 'Show Session 4 / Session 6 source benchmarks' }}</button>
      <div v-if="showNightSchoolBenchmark">
        <table><thead><tr><th>Published example calculation</th><th>Computed</th><th>Handout reference</th></tr></thead><tbody>
          <tr><td>S4 · Impact per wheel</td><td>{{ formatBenchmark(benchmarkStrength.impact_per_wheel_kip) }} kip</td><td>15.5 kip · p.11</td></tr>
          <tr><td>S4 · J10.2 nominal web yielding</td><td>{{ formatBenchmark(benchmarkStrength.web_yielding_nominal_kip, 1) }} kip</td><td>1,969 kip · p.42</td></tr>
          <tr><td>S4 · Major LTB LRFD</td><td>{{ formatBenchmark(benchmarkStrength.ltb_lrfd_kipft, 1) }} kip·ft</td><td>5,923 kip·ft · p.33</td></tr>
          <tr><td>S4 · Major LTB ASD</td><td>{{ formatBenchmark(benchmarkStrength.ltb_asd_kipft, 1) }} kip·ft</td><td>3,941 kip·ft · p.33</td></tr>
          <tr><td>S6 · Bottom flange cyclic stress (D excluded)</td><td>{{ formatBenchmark(benchmarkFatigue.cyclic_bottom_stress_ksi) }} ksi</td><td>14.4 ksi · p.41</td></tr>
          <tr><td>S6 · Bottom flange fatigue allowable A</td><td>{{ formatBenchmark(benchmarkFatigue.bottom_allowable_ksi) }} ksi</td><td>29.3 ksi · p.42</td></tr>
          <tr><td>S6 · Weld throat cyclic stress</td><td>{{ formatBenchmark(benchmarkFatigue.weld_reversing_range_ksi) }} ksi</td><td>5.13 ksi · p.53–54</td></tr>
          <tr><td>S6 · Weld fatigue allowable</td><td>{{ formatBenchmark(benchmarkFatigue.weld_allowable_ksi) }} ksi</td><td>10.7 ksi · p.54</td></tr>
          <tr><td>S6 · Example 2 Miner damage</td><td>{{ formatBenchmark(100 * benchmarkFatigue.miner_example2.damage, 1) }}%</td><td>34.4% · p.62</td></tr>
        </tbody></table>
        <p><strong>REVIEW_REQUIRED · PUBLISHED EXAMPLE ONLY.</strong> The source example is not a general member-design PASS. It does not verify the currently entered crane beam or the independent SAP2000 forces.</p>
      </div>
    </div>
    <div id="crane-details" class="crane-panel"><h4>06 · Calculation Details & Excel Traceability</h4>
      <template v-if="wheel.result">
        <p><strong>J10.2:</strong> Rn = Fyw × tw × (5k + lb) for end distance &gt; d; otherwise Rn = Fyw × tw × (2.5k + lb). φ = 1.00, Ω = 1.50.</p>
        <p><strong>J10.3:</strong> selected {{ wheel.result.local_crippling.equation }}; lb/d = {{ wheel.result.lb_over_d.toFixed(4) }}. φ = 0.75, Ω = 2.00. Governing local check: {{ wheel.result.governing }}.</p>
        <p>Source: AISC 360-10, printed pp. 16.1-134–135. No stiffener resistance credited. {{ method === 'ASD' ? 'Available = Rn/Ω' : 'Available = φRn' }}.</p>
      </template>
      <p v-if="result">Section Properties formula manifest: {{ result.formula_report.manifest_hash }} · {{ result.formula_report.properties.length }} property records</p>
      <p v-else>Section Properties calculations will be available after running geometry.</p>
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

.crane-beam{margin-top:18px;color:#243d55}.crane-beam>header{padding:18px 20px;background:#edf3f7;border-radius:12px}.crane-beam h3{margin:7px 0;font-size:23px}.crane-beam p{line-height:1.5}.crane-panel{padding:18px 20px;background:var(--workspace-bg);border:1px solid var(--surface-border);border-radius:12px;margin-top:14px}.crane-panel h4{margin:0 0 14px;font-size:18px}.dimensions{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.dimensions label{display:grid;gap:6px;text-transform:capitalize}.dimensions input{padding:9px;border:1px solid #aebdcc;border-radius:6px;width:100%;box-sizing:border-box}.crane-panel button{margin-top:16px;padding:11px 18px;border:0;border-radius:6px;background:#294c70;color:white;cursor:pointer}.crane-panel button:disabled{opacity:.6}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:10px;text-align:left;border-bottom:1px solid #d8e1e8}th{font-weight:600}.error{color:#a21e1e;overflow-wrap:anywhere}
.bearing-figure{margin:0;max-width:570px;background:#fcfbf7;border:1px solid #d8e2e9;border-radius:10px;padding:14px}.bearing-figure svg{display:block;width:100%;height:260px}.bearing-figure figcaption{font-size:13px;color:#46637a;line-height:1.5}.crane-drawings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.crane-drawings figure{margin:0;padding:12px;background:#fcfbf7;border:1px solid #d8e2e9;border-radius:10px}.crane-drawings svg{display:block;width:100%;height:220px}.crane-drawings figcaption{font-size:13px;line-height:1.5;color:#46637a}.drawing-note{font-size:12px;color:#796b54}@media(max-width:850px){.crane-drawings{grid-template-columns:1fr}}
</style>