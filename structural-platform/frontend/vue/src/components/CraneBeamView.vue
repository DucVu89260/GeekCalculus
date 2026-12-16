<script setup>
import { computed, ref } from 'vue'
import { SECTION_PROFILES, buildSectionCalculationRequest } from '../sectional-properties/catalog.js'
import { calculateSectionProperties } from '../sectional-properties/demo-calculator.ts'
import { webLocalYieldingJ102 } from './crane-j10.mjs'

const props = defineProps({ locale: { type: String, required: true } })
const profile = SECTION_PROFILES.find(p => p.id === 'asymmetric_i')
const dimensions = ref({ ...profile.default_dimensions })
const designMethod = ref('ASD')
const action = ref({ fy: 345, e: 200000, mx_knm: 200, my_knm: 15, vy_kn: 95, vx_kn: 20, wlmax_kn: 150, bearing_mm: 100, k_mm: 16, end_distance_mm: 3000 })
const checkGroups = [
  { id: 'crane-inputs', number: '01', title: 'Material, Section & Actions' },
  { id: 'crane-properties', number: '02', title: 'Section Properties' },
  { id: 'crane-checks', number: '03', title: 'Local Buckling & J10.2' },
  { id: 'crane-verification', number: '04', title: 'Member / Wheel Checks' },
  { id: 'crane-details', number: '05', title: 'Calculation Details' },
]
const actionLabels = { fy: 'Fy (MPa)', e: 'E (MPa)', mx_knm: 'Mx (kN·m)', my_knm: 'My (kN·m)', vy_kn: 'Vy (kN)', vx_kn: 'Vx (kN)', wlmax_kn: 'WLmax · wheel load max for one side (kN)', bearing_mm: 'Bearing length lb (mm)', k_mm: 'Outer flange face to fillet toe, k (mm)', end_distance_mm: 'Wheel-load distance from beam end (mm)' }
const loading = ref(false)
const error = ref('')
const result = ref(null)
const preliminary = computed(() => {
  if (!result.value) return null
  const a = action.value
  const d = result.value.normalized_input.geometry.dimensions
  const clearWeb = d.depth - d.top_flange_thickness - d.bottom_flange_thickness
  if (clearWeb <= 0 || Object.values(a).some(x => !Number.isFinite(Number(x)) || Number(x) < 0) || a.fy <= 0 || a.e <= 0 || a.bearing_mm <= 0 || a.k_mm < d.top_flange_thickness || (a.end_distance_mm <= d.depth && a.bearing_mm < a.k_mm) || a.wlmax_kn <= 0) return null
  // Flange outstands measured from the web face. The classification is a screening
  // metric only: F4/F5 depend on hc/hp and the applicable compression flange.
  const flangeTop = (d.top_flange_width - d.web_thickness) / (2 * d.top_flange_thickness)
  const flangeBottom = (d.bottom_flange_width - d.web_thickness) / (2 * d.bottom_flange_thickness)
  const webRatio = clearWeb / d.web_thickness
  const lpFlange = .38 * Math.sqrt(a.e / a.fy), lrFlange = Math.sqrt(a.e / a.fy)
  const lpWeb = 3.76 * Math.sqrt(a.e / a.fy), lrWeb = 5.7 * Math.sqrt(a.e / a.fy)
  // AISC 360-10 J10.2: force position and design method are explicit.
  // Fy is assumed equal to web yield stress Fyw; inspect actual web material.
  const j10 = webLocalYieldingJ102({
    fywMpa: a.fy, twMm: d.web_thickness, kMm: a.k_mm,
    bearingMm: a.bearing_mm, depthMm: d.depth,
    endDistanceMm: a.end_distance_mm, requiredKn: a.wlmax_kn,
    method: designMethod.value,
  })
  const j10Equation = j10.equation
  const j10NominalKn = j10.nominalKn
  const j10AvailableKn = j10.availableKn
  const j10Ratio = j10.utilization
  const classification = (lambda, lp, lr) => lambda <= lp ? 'Compact' : lambda <= lr ? 'Noncompact' : 'Slender'
  return {
    flangeTop, flangeBottom, webRatio, lpFlange, lrFlange, lpWeb, lrWeb,
    classTop: classification(flangeTop, lpFlange, lrFlange),
    classBottom: classification(flangeBottom, lpFlange, lrFlange),
    classWeb: classification(webRatio, lpWeb, lrWeb),
    j10NominalKn, j10AvailableKn, j10Ratio, j10Equation,
  }
})
const items = [
  ['AISC 360-10 B4.1b', 'Element classification'],
  ['AISC 360-10 E7', 'Axial compression'],
  ['AISC 360-10 F4', 'Major-axis bending / LTB'],
  ['AISC 360-10 F6', 'Minor-axis bending'],
  ['AISC 360-10 G2 / G7', 'Shear'],
  ['AISC 360-10 H1', 'Interaction'],
  ['AISC 360-10 F4', 'Major-axis bending: CFY, LTB, CFLB, tension flange yielding (pending)'],
  ['AISC 360-10 F6', 'Top flange minor-axis yielding and local buckling (pending)'],
  ['AISC 360-10 H1', 'Biaxial flange stress / combined force interaction (pending)'],
  ['AISC 360-10 J10.1', 'Flange local bending (pending)'],
  ['AISC 360-10 J10.3', 'Web local crippling (pending)'],
  ['AISC 360-10 J10.4', 'Web sidesway buckling (pending)'],
  ['AISC 360-10 J10.5', 'Web compression buckling (pending)'],
  ['AISC 360-10 J10.6–J10.9', 'Panel-zone and transverse stiffener / doubler checks (scope dependent)'],
  ['AISC 360-10 Appendix 3', 'Fatigue: service-range, cycles, detail category (pending)'],
  ['Serviceability', 'Crane runway vertical/lateral deflections (project criteria required)'],
]
function scrollToGroup(id) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
async function calculate() {
  error.value = ''
  result.value = null
  const request = buildSectionCalculationRequest(profile, dimensions.value)
  if (!request) { error.value = 'Invalid Asymmetric I/H dimensions.'; return }
  loading.value = true
  try {
    const computed = await calculateSectionProperties(request)
    if (computed.geometry_type !== 'i_section') throw new Error('Unexpected geometry type')
    const g = computed.normalized_input.geometry.dimensions
    if (g.depth <= g.top_flange_thickness + g.bottom_flange_thickness || g.web_thickness > Math.min(g.top_flange_width, g.bottom_flange_width)) throw new Error('Invalid physical I/H dimensions')
    result.value = computed
  } catch (err) { error.value = err.message || String(err) }
  finally { loading.value = false }
}
</script>

<template>
  <section class="crane-beam">
    <header class="crane-intro"><div><small>Steel Design / Component / Crane Beam</small><h3>Crane Beam · AISC 360-10 {{ designMethod }}</h3>
      <p>{{ locale === 'vi' ? 'Tiết diện I/H bất đối xứng · Dùng chung Section Properties' : 'Asymmetric I/H · Shared Section Properties engine' }}</p></div></header>
    <nav class="crane-notebook-nav" aria-label="Crane Beam calculation sections">
      <button v-for="group in checkGroups" :key="group.id" type="button" @click="scrollToGroup(group.id)"><b>{{ group.number }}</b> {{ group.title }}</button>
    </nav>
    <div id="crane-geometry" class="crane-panel"><h4>Asymmetric I/H · Section geometry</h4>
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
    <div id="crane-bearing" class="crane-panel"><h4>02 · Wheel bearing · Web local yielding J10.2</h4>
      <figure class="bearing-figure"><svg viewBox="0 0 360 260" role="img" aria-label="Wheel bearing and web local yielding detail">
        <rect x="62" y="99" width="236" height="18" fill="#c7e0ed" stroke="#285474" stroke-width="2"/>
        <rect x="172" y="117" width="15" height="118" fill="#c7e0ed" stroke="#285474" stroke-width="2"/>
        <path d="M133 84h95v15h-95z" fill="#c1bfc1" stroke="#586979"/>
        <path d="M181 20V77" stroke="#ad653b" stroke-width="3"/><path d="M174 69l7 11 7-11" fill="none" stroke="#ad653b" stroke-width="2"/>
        <path d="M139 70H223" stroke="#597c92"/><path d="M139 66v8M223 66v8" stroke="#597c92"/>
        <g fill="#345670" text-anchor="middle" font-size="13"><text x="181" y="12">WLmax</text><text x="181" y="61">N</text><text x="265" y="133">t<tspan baseline-shift="sub" font-size="9">f</tspan></text><text x="206" y="192">t<tspan baseline-shift="sub" font-size="9">w</tspan></text><text x="165" y="252">Web local yielding · AISC J10.2</text></g>
      </svg><figcaption>Concentrated force acting through the rail/bearing onto the top flange. Only the local resistance is calculated here; WLmax must be supplied by the user or a future Crane Loading module.</figcaption></figure>
    </div>
    <div id="crane-inputs" class="crane-panel"><h4>01 · Input Data — Asymmetric I/H</h4>
      <p class="review-banner">Same notebook pattern as Symmetric I/H: input → properties → checks → detailed calculations. Wheel loading, global stability and fatigue remain distinct crane-beam limit states.</p>
      <form @submit.prevent="calculate">
      <div class="dimensions">
        <label><span>Design method</span><select v-model="designMethod" name="design-method"><option value="ASD">ASD</option><option value="LRFD">LRFD</option></select></label>
        <label><span>J10.2 branch</span><output>{{ Number(action.end_distance_mm) > Number(dimensions.depth) ? 'End distance &gt; d · J10-2' : 'End distance ≤ d · J10-3' }}</output></label>
      </div>
      <p class="review-banner">Input WLmax must already be an ASD-required or LRFD-required design force consistent with the selected method. Do not automatically factor wheel loads here. End reactions require lb ≥ k.</p>
      <div class="dimensions">
        <label v-for="key in profile.dimensions" :key="key"><span>{{ key.replaceAll('_',' ') }} (mm)</span>
          <input v-model.number="dimensions[key]" :name="`dimension-${key}`" type="number" step="any" min="0.001" required /></label>
      </div><h4>Material properties & section design actions</h4><div class="dimensions"><label v-for="(label,key) in actionLabels" :key="key"><span>{{ label }}</span><input v-model.number="action[key]" :name="`action-${key}`" type="number" step="any" min="0" required /></label></div><button type="submit" :disabled="loading">{{ loading ? 'Calculating…' : 'Calculate section properties' }}</button></form>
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
    <div id="crane-checks" class="crane-panel"><h4>03 · Excel ASD Calculation Nodes (preliminary)</h4>
      <p>Screening section classification and one scoped J10.2 web yielding check using user-provided WLmax. Neither the member design nor the complete crane runway is verified. SAP2000 load combinations and wheel positioning require independent review.</p>
      <table v-if="preliminary"><tbody>
        <tr><th>B4.1b flange top / bottom</th><td>{{ preliminary.flangeTop.toFixed(3) }} / {{ preliminary.flangeBottom.toFixed(3) }} — {{ preliminary.classTop }} / {{ preliminary.classBottom }}</td></tr>
        <tr><th>B4.1b web slenderness</th><td>{{ preliminary.webRatio.toFixed(3) }} — {{ preliminary.classWeb }}</td></tr>
        <tr><th>J10.2 nominal Rn (kN)</th><td>{{ preliminary.j10NominalKn.toFixed(3) }}</td></tr>
        <tr><th>J10.2 {{ designMethod }} available strength (kN)</th><td>{{ preliminary.j10AvailableKn.toFixed(3) }} · {{ designMethod === 'LRFD' ? 'φ = 1.00' : 'Ω = 1.50' }} · {{ preliminary.j10Equation }}</td></tr>
        <tr><th>J10.2 demand / available</th><td>{{ preliminary.j10Ratio.toFixed(3) }} · PRELIMINARY — end-distance, k and load path require verification</td></tr>
      </tbody></table>
      <p v-else>Calculate with valid geometry and actions to display Excel-based preliminary checks.</p>
    </div>
    <div id="crane-verification" class="crane-panel"><h4>04 · Remaining Design Checks — NOT VERIFIED</h4>
      <p>Crane runway checks are not interchangeable with ordinary symmetric I/H design. Verify wheel-load paths, unbraced flange, minor-axis bending, concentrated force, fatigue and serviceability. Excel ASD_Q345_CR1_5T_L27_B10.xlsm benchmark migration remains pending. No design PASS is inferred from geometry or the isolated J10.2 result.</p>
      <table><tbody><tr v-for="item in items" :key="item[0]"><th>{{ item[0] }} · {{ item[1] }}</th><td>NOT VERIFIED</td></tr></tbody></table>
    </div>
    <div id="crane-details" class="crane-panel"><h4>05 · Calculation Details & Excel Traceability</h4>
      <template v-if="preliminary"><p><strong>J10.2, Eq. {{ preliminary.j10Equation }}:</strong> Rn = Fyw × tw × ({{ preliminary.j10Equation === 'J10-2' ? '5' : '2.5' }}k + lb). {{ designMethod === 'LRFD' ? 'φ=1.00, φRn=Rn' : 'Ω=1.50, Ra=Rn/Ω' }}. Demand/available={{ preliminary.j10Ratio.toFixed(3) }}. End-region branch must be used for distance ≤ d. k is outer flange face to web toe of fillet; Fyw is assumed Fy. Verify contact path, bearing length, web steel grade and other J10 checks.</p><p class="review-banner">Flange/web classifications below are screening only. AISC Table B4.1b and F4/F5 may require hc, hp, flange-specific limits and the compression flange. Do not use the screening classification to assert member PASS.</p><p><strong>Flange compactness:</strong> λp=0.38√(E/Fy)={{ preliminary.lpFlange.toFixed(3) }}; λr=√(E/Fy)={{ preliminary.lrFlange.toFixed(3) }}.</p>
      <p><strong>Web compactness:</strong> λp=3.76√(E/Fy)={{ preliminary.lpWeb.toFixed(3) }}; λr=5.7√(E/Fy)={{ preliminary.lrWeb.toFixed(3) }}. Confirm h/hc applicability.</p>
</template>
      <p v-if="result">Section Properties formula manifest: {{ result.formula_report.manifest_hash }} · {{ result.formula_report.properties.length }} property records</p>
      <p v-else>Section Properties calculations will be available after running geometry.</p>
    </div>
  </section>
</template>
<style scoped>
.crane-beam{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.crane-beam>header,#crane-checks,#crane-verification,#crane-details{grid-column:1/-1}
.crane-beam .crane-panel{min-width:0;margin-top:0;scroll-margin-top:86px}
.crane-beam .crane-drawings{grid-template-columns:minmax(0,1fr)}
.crane-beam .dimensions{grid-template-columns:repeat(2,minmax(0,1fr))}
.crane-beam table{table-layout:fixed}.crane-beam th,.crane-beam td,.crane-beam p{overflow-wrap:anywhere}
@media(max-width:900px){.crane-beam{grid-template-columns:minmax(0,1fr)}}
@media(max-width:420px){.crane-beam .dimensions{grid-template-columns:minmax(0,1fr)}}

.crane-beam{margin-top:18px;color:#243d55}.crane-beam>header{padding:18px 20px;background:#edf3f7;border-radius:12px}.crane-beam h3{margin:7px 0;font-size:23px}.crane-beam p{line-height:1.5}.crane-panel{padding:18px 20px;background:var(--workspace-bg);border:1px solid var(--surface-border);border-radius:12px;margin-top:14px}.crane-panel h4{margin:0 0 14px;font-size:18px}.dimensions{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.dimensions label{display:grid;gap:6px;text-transform:capitalize}.dimensions input{padding:9px;border:1px solid #aebdcc;border-radius:6px;width:100%;box-sizing:border-box}.crane-panel button{margin-top:16px;padding:11px 18px;border:0;border-radius:6px;background:#294c70;color:white;cursor:pointer}.crane-panel button:disabled{opacity:.6}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:10px;text-align:left;border-bottom:1px solid #d8e1e8}th{font-weight:600}.error{color:#a21e1e;overflow-wrap:anywhere}
.bearing-figure{margin:0;max-width:570px;background:#fcfbf7;border:1px solid #d8e2e9;border-radius:10px;padding:14px}.bearing-figure svg{display:block;width:100%;height:260px}.bearing-figure figcaption{font-size:13px;color:#46637a;line-height:1.5}.crane-drawings{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.crane-drawings figure{margin:0;padding:12px;background:#fcfbf7;border:1px solid #d8e2e9;border-radius:10px}.crane-drawings svg{display:block;width:100%;height:220px}.crane-drawings figcaption{font-size:13px;line-height:1.5;color:#46637a}.drawing-note{font-size:12px;color:#796b54}@media(max-width:850px){.crane-drawings{grid-template-columns:1fr}}

/* Aligned with the Symmetric I/H notebook hierarchy: sticky index, neutral cards, distinct review status. */
.crane-beam .crane-notebook-nav{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:7px;background:#f8fafb;border:1px solid #dce3e8;border-radius:11px;padding:10px}
.crane-beam .crane-notebook-nav button{display:flex;gap:8px;align-items:center;text-decoration:none;color:#385973;font-weight:700;padding:9px 12px;border-radius:8px;background:white;border:1px solid #dce3e8;font-size:14px}
.crane-beam .crane-notebook-nav button:hover,.crane-beam .crane-notebook-nav button:focus-visible{background:#ddf1f2;color:#0f6674}
.crane-beam .crane-notebook-nav b{color:#067d85}
.crane-beam .crane-intro{border:1px solid #dce3e8;background:#fff}
.crane-beam .crane-panel{background:#fff;border-color:#dce3e8;box-shadow:0 2px 14px #1b304007}
.crane-beam .crane-panel h4{color:#152e49}
.crane-beam .review-banner{padding:10px 13px;background:#fff6e7;color:#79531a;border:1px solid #ebd6b0;border-radius:8px;font-size:14px}
.crane-beam .dimensions select{width:100%;min-width:0;padding:9px;border-radius:7px;background:#fbfcfd;border:1px solid #aebdcc;color:#23395d}
</style>
