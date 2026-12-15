<script setup>
import { computed, ref, reactive, watch, onMounted, nextTick } from 'vue'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { calculateHss, hssEquations } from '../../../../standards/aisc360-10-hss'
import SectionGeometrySketch from './SectionGeometrySketch.vue'

const props = defineProps({ profile: String, locale: String })
const tr = (en, vi) => (props.locale === 'vi' ? vi : en)
const round = props.profile === 'chs'
const name = round ? 'CHS' : 'RHS / SHS'
const form = reactive({
  profile: props.profile,
  method: 'LRFD',
  fabrication: 'ERW',
  ...(round ? { diameter: 219.1, lv: 2000, length: 4000 } : { width: 200, height: 300 }),
  tn: 10,
  fy: 345,
  fu: 450,
  ae: '',
  klx: 4000,
  kly: 4000,
  n: -300,
  mx: 20,
  my: 10,
  vx: 12,
  vy: 30,
  torque: 0,
})
const fields = computed(() => [
  ...(round
    ? [['diameter', 'D', 'mm', tr('Outside diameter', 'Đường kính ngoài')]]
    : [
        ['width', 'B', 'mm', tr('Width', 'Bề rộng')],
        ['height', 'H', 'mm', tr('Depth', 'Chiều cao')],
      ]),
  ['tn', 't_nom', 'mm', tr('Nominal thickness', 'Chiều dày danh nghĩa')],
  ['fy', 'Fy', 'MPa', tr('Yield strength', 'Giới hạn chảy')],
  ['fu', 'Fu', 'MPa', tr('Tensile strength', 'Giới hạn bền kéo')],
  ['ae', 'Ae', 'mm²', tr('Effective net area · D3', 'Diện tích thực hữu hiệu · D3')],
  ...['x', 'y'].map((a) => ['kl' + a, 'KL' + a, 'mm', tr('Effective length', 'Chiều dài tính toán')]),
  ...(round
    ? [
        ['length', 'L', 'mm', tr('Member length', 'Chiều dài cấu kiện')],
        ['lv', 'Lv', 'mm', tr('Max to zero shear', 'Từ lực cắt lớn nhất đến điểm lực cắt bằng 0')],
      ]
    : []),
  ['n', 'N', 'kN', tr('Axial force (+ tension)', 'Lực dọc (+ kéo)')],
  ...['x', 'y'].map((a) => ['m' + a, 'M' + a, 'kN·m', tr('Bending moment', 'Mô men uốn')]),
  ...['x', 'y'].map((a) => ['v' + a, 'V' + a, 'kN', tr('Shear force', 'Lực cắt')]),
  ['torque', 'T', 'kN·m', tr('Torque', 'Mô men xoắn')],
])
const target = ref(),
  result = ref(null),
  error = ref(''),
  busy = ref(false),
  report = ref(false)
const project = ref(''),
  designer = ref('')
let version = 0
watch(
  form,
  () => {
    version++
    result.value = null
    error.value = ''
    busy.value = false
    report.value = false
  },
  { flush: 'sync' },
)
async function calculate() {
  const id = ++version
  busy.value = true
  error.value = ''
  result.value = null
  const input = { ...form }
  for (const key of ['ae', 'fu']) if (input[key] === '') delete input[key]
  try {
    const value = await calculateHss(input)
    if (id === version) result.value = value
  } catch (e) {
    if (id === version) error.value = e.message
  } finally {
    if (id === version) busy.value = false
  }
}
onMounted(() => {
  calculate()
  target.value.scrollIntoView({ block: 'start' })
})
const fmt = (n) =>
  n == null ? '—' : Number(n.toPrecision(7)).toLocaleString('en-US', { maximumSignificantDigits: 7 })
const pct = (n) => (n == null ? '—' : (100 * n).toFixed(2) + '%')
const math = computed(() =>
  result.value
    ? hssEquations(result.value).map(([id, tex]) => [
        id,
        katex.renderToString(tex, { throwOnError: false, displayMode: true }),
      ])
    : [],
)
const symbols = computed(() => [
  ['Ag', 'mm²', tr('Gross area', 'Diện tích nguyên')],
  ['t', 'mm', tr('Design wall thickness', 'Chiều dày thiết kế')],
  ...(form.torque !== 0
    ? [
        ['C', 'mm³', tr('Torsional constant, H3.1', 'Hằng số xoắn theo H3.1')],
        ['Fcr,T', 'MPa', tr('Critical torsional stress', 'Ứng suất xoắn tới hạn')],
      ]
    : []),
  ['S / Z', 'mm³', tr('Elastic / plastic section modulus', 'Mô đun chống uốn đàn hồi / dẻo')],
  ['r', 'mm', tr('Radius of gyration', 'Bán kính quán tính')],
  ['Fe / Fcr', 'MPa', tr('Elastic / critical buckling stress', 'Ứng suất mất ổn định đàn hồi / tới hạn')],
  ['Q', '—', tr('Slender element reduction', 'Hệ số giảm do bản mảnh')],
  ['Pr / Pc', '—', tr('Axial demand / available strength', 'Tỷ số lực dọc yêu cầu / sức kháng')],
  ['Mr / Mc', '—', tr('Moment demand / available strength', 'Tỷ số mô men yêu cầu / sức kháng')],
  ...(round
    ? [['Fa / Fb', 'MPa', tr('Shear buckling stresses', 'Ứng suất mất ổn định cắt')]]
    : [
        ['b / h', 'mm', tr('Flat wall widths', 'Bề rộng phẳng thành ống')],
        ['Cv', '—', tr('Shear coefficient', 'Hệ số cắt')],
        ['be / Se', 'mm / mm³', tr('Effective flange width / modulus', 'Bề rộng cánh / mô đun hữu hiệu')],
      ]),
])
const labels = {
  bt: 'b/t',
  ht: 'h/t',
  C: 'C (mm³)',
  Ft: 'Fcr,T (MPa)',
  A: 'Ag (mm²)',
  t: 't (mm)',
  b: 'b (mm)',
  h: 'h (mm)',
  lambda: 'D/t',
  rx: 'rx (mm)',
  ry: 'ry (mm)',
  kx: 'KLx/rx',
  ky: 'KLy/ry',
  Fe: 'Fe (MPa)',
  Fcr: 'Fcr (MPa)',
  FvA: 'Fa (MPa)',
  FvB: 'Fb (MPa)',
  Fv: 'Fv (MPa)',
  p: 'Pr/Pc',
  mx: 'Mrx/Mcx',
  my: 'Mry/Mcy',
}
const classes = (v) =>
  props.locale === 'vi' ? { compact: 'Đặc chắc', noncompact: 'Không đặc chắc', slender: 'Mảnh' }[v] : v
async function toggleReport() {
  report.value = !report.value
  await nextTick()
  target.value.scrollIntoView()
}
const print = () => window.print()
function download() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ edition: 'ANSI/AISC 360-10', ...result.value }, null, 2)], {
      type: 'application/json',
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = props.profile + '-360-10.json'
  a.click()
  URL.revokeObjectURL(url)
}
</script>
<template>
  <section ref="target" class="hss" :class="{ 'hss-print': report }">
    <header>
      <div>
        <small>GeekCalculus　/　Steel Design</small>
        <h2>{{ name }} · AISC 360-10</h2>
      </div>
      <nav>
        <button v-if="result" @click="download">JSON ↓</button>
        <button v-if="result" @click="toggleReport">
          {{ report ? tr('Back', 'Quay lại') : tr('Report', 'Báo cáo') }}
        </button>
        <button v-if="report" @click="print">{{ tr('Print / Save PDF', 'In / Lưu PDF') }}</button>
      </nav>
    </header>
    <p class="note">
      {{
        tr(
          'Review required · Uniform unfilled walls. External Chapter C analysis and E4 verification required. Connections excluded.',
          'Cần thẩm tra · Ống rỗng thành đều. Cần phân tích Chương C và kiểm tra E4 riêng. Chưa xét liên kết.',
        )
      }}
      {{
        round
          ? tr('Use Lv for the resultant shear.', 'Nhập Lv ứng với lực cắt tổng hợp.')
          : tr(
              'Estimated sharp-corner properties. Unknown radii, flat widths B−3t and H−3t. Verify against manufacturer data.',
              'Đặc trưng gần đúng theo góc vuông. Khi chưa biết bán kính, lấy bề rộng phẳng B−3t và H−3t. Cần đối chiếu catalogue.',
            )
      }}
    </p>
    <form v-if="!report" @submit.prevent="calculate">
      <h3>01　{{ tr('Input parameters', 'Thông số đầu vào') }}</h3>
      <p>
        {{
          tr(
            'Use one load combination for the selected method. No conversion. Leave Ae blank if unknown.',
            'Nhập một tổ hợp đúng phương pháp đã chọn. Không tự quy đổi tải. Để trống Ae nếu chưa biết.',
          )
        }}
        E = 200 000 MPa.
      </p>
      <div class="fields">
        <label
          >{{ tr('Method', 'Phương pháp')
          }}<select v-model="form.method" name="method">
            <option>LRFD</option>
            <option>ASD</option>
          </select></label
        >
        <label
          >{{ tr('Fabrication', 'Chế tạo')
          }}<select v-model="form.fabrication" name="fabrication">
            <option>ERW</option>
            <option>SAW</option>
          </select></label
        >
        <label v-for="[key, s, u, title] in fields" :key="key"
          ><span
            >{{ title }} · <b>{{ s }}</b> ({{ u }})</span
          >
          <input
            v-model.number="form[key]"
            :name="key"
            type="number"
            step="any"
            :required="!['ae', 'fu'].includes(key)"
        /></label>
      </div>
      <footer>
        <span role="alert">{{
          error ||
          (!result && !busy ? tr('Calculate to refresh results', 'Bấm tính để cập nhật kết quả') : '')
        }}</span>
        <button type="submit" :disabled="busy">{{ tr('Calculate', 'Tính toán') }}</button>
      </footer>
    </form>
    <template v-if="result">
      <div v-if="report">
        <div class="fields">
          <label>{{ tr('Project', 'Dự án') }}<input v-model="project" /></label
          ><label>{{ tr('Designer', 'Thiết kế') }}<input v-model="designer" /></label>
        </div>
        <h3>01　{{ tr('Design inputs', 'Dữ liệu thiết kế') }} · E = 200 000 MPa</h3>
        <div class="grid">
          <div v-for="[key, s, u, title] in fields" :key="key">
            {{ title }}<strong>{{ s }} = {{ fmt(result.input[key]) }} {{ u }}</strong>
          </div>
        </div>
      </div>
      <h3>
        02　{{ tr('Calculation results', 'Kết quả tính toán') }} · {{ form.method }} · {{ form.fabrication }}
      </h3>
      <div class="overview">
        <SectionGeometrySketch
          :profile-id="profile"
          :dimensions="result.geometry.dimensions"
          :locale="locale"
        />
        <div>
          <small>{{ result.status }} · {{ result.interaction?.clause || 'H1 / H3 · REVIEW_REQUIRED' }}</small>
          <strong data-hss-ratio>{{ pct(result.interaction?.ratio) }}</strong>
          <p>{{ tr('Combined actions', 'Tương tác nội lực') }}</p>
        </div>
      </div>
      <p v-if="form.torque !== 0">
        {{
          tr(
            'For Tr/Tc ≤ 20% use H1. For RHS torsion, h is the longer flat wall.',
            'Với Tr/Tc ≤ 20% dùng H1. Khi tính xoắn RHS, h là chiều dài phẳng của thành dài hơn.',
          )
        }}
      </p>
      <p v-if="form.torque !== 0" class="note">
        H3 ·
        {{
          tr(
            'Above 20% torsional utilization, H3-6 requires single-axis bending and a single shear direction (resultant for CHS).',
            'Khi Tr/Tc > 20%, H3-6 chỉ tính cho uốn một trục và cắt một phương (hợp lực với CHS).',
          )
        }}
      </p>
      <p v-if="!result.interaction" class="note">
        H1 / H3 ·
        {{
          tr(
            'Interaction unavailable. Check scope and required inputs.',
            'Chưa tính được tương tác. Xem phạm vi và dữ liệu cần bổ sung.',
          )
        }}
      </p>
      <p v-if="Math.max(result.trace.kx, result.trace.ky) > 200" class="note">E2 · KL/r &gt; 200</p>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>{{ tr('Check', 'Kiểm tra') }}</th>
              <th>AISC</th>
              <th>{{ tr('Demand', 'Yêu cầu') }}</th>
              <th>{{ tr('Nominal', 'Danh định') }}</th>
              <th>φ / Ω</th>
              <th>{{ tr('Available', 'Khả dụng') }}</th>
              <th>D/C</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in result.rows" :key="r.id" :class="{ failed: r.status === 'FAIL' }">
              <td>{{ r.id }} · {{ r.unit }}</td>
              <td>{{ r.clause }}</td>
              <td>{{ fmt(r.demand) }}</td>
              <td>{{ fmt(r.nominal) }}</td>
              <td>{{ r.factor }}</td>
              <td>{{ fmt(r.available) }}</td>
              <td>{{ r.ratio === null ? r.status : pct(r.ratio) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Pt · {{ tr('Gross yielding', 'Chảy tiết diện nguyên') }}　Pu ·
        {{
          tr(
            'Rupture requires Fu and D3 effective net area Ae',
            'Kéo đứt cần Fu và diện tích thực hữu hiệu Ae theo D3',
          )
        }}　Pc · {{ tr('Flexural buckling only', 'Chỉ xét mất ổn định uốn') }}
      </p>
      <h3>03　{{ tr('Section and calculation details', 'Tiết diện và thuyết minh tính toán') }}</h3>
      <p v-if="result.outside" class="note">E7-19 / F8 · D/t ≥ 0.45E/Fy</p>
      <p>
        B4.1a · {{ tr('Compression', 'Nén') }} ·
        {{ result.slender ? classes('slender') : tr('Nonslender', 'Không mảnh') }}
      </p>
      <div v-for="a in [result.x, result.y]" :key="a.axis" class="axis">
        <b
          >M{{ a.axis }} · {{ round ? 'D/t' : tr('Flange', 'Cánh') }} {{ classes(a.flange) }}
          {{ a.web ? ' · ' + tr('Web', 'Bụng') + ' ' + classes(a.web) : '' }}</b
        >
        <div>
          S = {{ fmt(a.S) }} mm³　Z = {{ fmt(a.Z) }} mm³
          <span v-if="a.be">　be = {{ fmt(a.be) }} mm　Se = {{ fmt(a.Se) }} mm³</span>
        </div>
      </div>
      <div class="grid">
        <template v-for="(v, k) in result.trace" :key="k"
          ><div v-if="v != null">
            {{ labels[k] || k }}<strong>{{ fmt(v) }}</strong>
          </div></template
        >
      </div>
      <p v-if="!round">
        {{
          tr(
            'For My, swap b and h. For Vx use b, for Vy use h.',
            'Với My, hoán đổi b và h. Với Vx dùng b, với Vy dùng h.',
          )
        }}
      </p>
      <div class="equation" v-for="[id, html] in math" :key="id">
        <b>{{ id }}</b>
        <div v-html="html"></div>
      </div>
      <h3>04　{{ tr('Notation and units', 'Tổng hợp ký hiệu và đơn vị') }}</h3>
      <table>
        <tbody>
          <tr v-for="[s, u, title] in symbols" :key="s">
            <td>{{ s }}</td>
            <td>{{ title }}</td>
            <td>{{ u }}</td>
          </tr>
        </tbody>
      </table>
    </template>
  </section>
</template>
<style scoped>
.hss {
  background: white;
  color: #19364e;
  padding: clamp(12px, 3vw, 32px);
  margin: 20px auto;
  max-width: 1040px;
  min-width: 0;
  border: 1px solid #c8d5dc;
  border-radius: 12px;
  scroll-margin-top: 70px;
  font: 14px/1.5 system-ui;
}
header,
footer,
nav,
.axis,
.overview {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
}
h2,
h3,
p {
  margin: 6px 0 12px;
}
h3 {
  margin-top: 22px;
  padding: 10px;
  background: #edf4f8;
  border-left: 3px solid #23818a;
}
small,
footer span {
  color: #995217;
  font-weight: bold;
}
.note {
  background: #fff4df;
  padding: 12px;
  color: #774716;
}
.fields,
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(205px, 100%), 1fr));
  gap: 12px;
  margin: 14px 0;
}
label {
  display: flex;
  flex-direction: column;
  justify-content: end;
  font-size: 13px;
  gap: 5px;
}
input,
select,
button {
  font: inherit;
  border: 1px solid #b8cad6;
  border-radius: 6px;
  background: white;
  color: inherit;
  padding: 9px;
  min-width: 0;
}
button {
  cursor: pointer;
  background: #15425e;
  color: white;
  font-weight: bold;
}
button:hover {
  background: #146d77;
}
.grid {
  gap: 1px;
  background: #dbe4eb;
  border: 1px solid #dbe4eb;
  grid-template-columns: repeat(auto-fit, minmax(min(148px, 100%), 1fr));
}
.grid div {
  padding: 8px;
  background: white;
  font-size: 12px;
}
.grid strong {
  display: block;
  color: #9a3223;
  font-size: 14px;
}
.overview {
  justify-content: space-evenly;
}
.overview > * {
  max-width: min(100%, 350px);
}
.overview strong {
  display: block;
  font-size: 32px;
}
.scroll {
  overflow: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
td,
th {
  padding: 8px;
  border: 1px solid #d6e0e8;
  text-align: left;
}
th {
  background: #f1f6fa;
}
.failed {
  color: #af2018;
  font-weight: bold;
}
.equation,
.axis {
  border-bottom: 1px solid #dee6ed;
  padding: 7px 0;
  break-inside: avoid;
}
.equation {
  display: grid;
  grid-template-columns: 85px minmax(0, 1fr);
  align-items: center;
}
.equation > div {
  overflow: auto;
}
.equation :deep(.katex-display) {
  margin: 6px 0;
}
.equation :deep(.katex-display > .katex) {
  text-align: left;
}
@media print {
  :global(body:has(.hss-print) *:not(:has(.hss-print)):not(.hss-print):not(.hss-print *)) {
    display: none !important;
  }
  :global(body:has(.hss-print) *:has(.hss-print)) {
    display: block !important;
    overflow: visible !important;
    height: auto !important;
    max-height: none !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  nav {
    display: none;
  }
  .hss {
    border: none;
    padding: 0;
    margin: 0;
    font:
      11pt Georgia,
      serif;
  }
  header {
    border: 2px solid #214f95;
    padding: 10px;
  }
  tr,
  .overview,
  .grid div,
  .note {
    break-inside: avoid;
  }
  h3 {
    break-after: avoid;
  }
  td,
  th {
    padding: 4px;
    font-size: 9pt;
    overflow-wrap: anywhere;
  }
  .equation > div,
  .scroll {
    overflow: visible;
  }
  .equation {
    font-size: 10pt;
  }
}
</style>
