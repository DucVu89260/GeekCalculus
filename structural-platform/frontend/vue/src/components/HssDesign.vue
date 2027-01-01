<script setup>
import { computed, ref, reactive, watch, onMounted, nextTick } from 'vue'
import MaterialSelect from './MaterialSelect.vue'
import MemberSap from './MemberSap.vue'
import { steelGroups } from '../../../../materials/library.mjs'
import { shapes } from './memberSap'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { openNames, openSettings } from './memberProfiles'
import { calculateOpen } from '../../../../standards/aisc360-10-open'
import { calculateHss, hssEquations } from '../../../../standards/aisc360-10-hss'
import SectionGeometrySketch from './SectionGeometrySketch.vue'

const props = defineProps({ profile: String, locale: String, initial: { type: Object, default: null } })
const tr = (en, vi) => (props.locale === 'vi' ? vi : en)
const round = props.profile === 'chs'
const open = Boolean(openNames[props.profile])
const settings = computed(() => (open ? openSettings(props.profile, tr) : null))
const name =
  { angle: 'V · Angle', circle: 'D · Circle' }[props.profile] ||
  (open ? openNames[props.profile] : round ? 'CHS' : 'RHS / SHS')
const form = reactive(
  open
    ? settings.value.initial
    : {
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
      },
)
// Opened from the SAP2000 workspace: the governing case is the starting input.
if (props.initial) Object.assign(form, props.initial)
const hollowFields = computed(() => [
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
const fields = computed(() =>
  open
    ? [
        ...settings.value.fields,
        ...hollowFields.value.filter(([k]) =>
          ['fy', 'fu', 'ae', 'n', 'mx', 'my', 'vx', 'vy', 'torque'].includes(k),
        ),
      ]
    : hollowFields.value,
)
const target = ref(),
  result = ref(null),
  error = ref(''),
  busy = ref(false),
  report = ref(false)
const project = ref(''),
  designer = ref('')
const source = ref(null)
const applied = ref({})
const edited = computed(() => Object.keys(applied.value).filter((k) => form[k] !== applied.value[k]))
function applySap({ values, source: origin }) {
  Object.assign(form, values)
  result.value = null
  error.value = ''
  source.value = origin
  applied.value = { ...form }
}
function manual() {
  if (source.value) {
    for (const key of Object.keys(source.value.axes)) form[key] = ''
    result.value = null
  }
  source.value = null
  applied.value = {}
}
const headings = computed(() => [
  tr('Design inputs', 'Thông số đầu vào'),
  tr('Section properties', 'Đặc trưng tiết diện'),
  tr('Design summary', 'Tổng hợp kết quả'),
  tr('Calculation details & member stability', 'Thuyết minh tính toán và ổn định cấu kiện'),
  tr('Notation and units', 'Tổng hợp ký hiệu và đơn vị'),
])
const geometryKeys = ['A', 't', 'b', 'h', 'rx', 'ry', 'bt', 'ht', 'lambda']
function tracePart(geometry) {
  return Object.fromEntries(
    Object.entries(result.value.trace).filter(
      ([k]) => (geometryKeys.includes(k) || /^(Ix|Iy|Sx|Sy|Zx|Zy|J|Cw) /.test(k)) === geometry,
    ),
  )
}
const groups = computed(() =>
  [
    [tr('Material', 'Vật liệu'), ['fy', 'fu', 'ae']],
    [
      tr('Section', 'Tiết diện'),
      fields.value
        .map((f) => f[0])
        .filter(
          (k) =>
            ![
              'fy',
              'fu',
              'ae',
              'klx',
              'kly',
              'klz',
              'lb',
              'length',
              'lv',
              'n',
              'mx',
              'my',
              'vx',
              'vy',
              'torque',
            ].includes(k),
        ),
    ],
    [tr('Lengths & restraints', 'Chiều dài và liên kết'), ['length', 'klx', 'kly', 'klz', 'lb', 'lv']],
    [tr('Internal forces', 'Nội lực'), ['n', 'mx', 'my', 'vx', 'vy', 'torque']],
  ].map(([title, keys]) => ({ title, items: fields.value.filter((f) => keys.includes(f[0])) })),
)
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
function takeSteel({ Fy, Fu }) {
  form.fy = Fy
  form.fu = Fu
}
async function calculate() {
  if (source.value && source.value.method !== form.method) {
    error.value = tr('Confirm a new force record for this method', 'Xác nhận lại nội lực cho phương pháp mới')
    return
  }
  const id = ++version
  busy.value = true
  error.value = ''
  result.value = null
  const input = { ...form }
  for (const key of ['ae', 'fu']) if (input[key] === '') delete input[key]
  try {
    const value = await (open ? calculateOpen(input) : calculateHss(input))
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
    ? (open ? result.value.equations : hssEquations(result.value)).map(([id, tex]) => [
        id,
        katex.renderToString(tex, { throwOnError: false, displayMode: true }),
      ])
    : [],
)
const hollowSymbols = computed(() => [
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
const symbols = computed(() =>
  open
    ? [
        ...hollowSymbols.value.filter(([k]) =>
          ['Ag', 'S / Z', 'r', 'Fe / Fcr', 'Q', 'Pr / Pc', 'Mr / Mc'].includes(k),
        ),
        ['J', 'mm⁴', tr('Torsion constant', 'Hằng số xoắn')],
        ...(props.profile === 'circle'
          ? []
          : [
              ['Cv', '—', tr('Shear coefficient', 'Hệ số cắt')],
              ['H', '—', tr('Flexural constant', 'Hằng số uốn')],
              ['Cw', 'mm⁶', tr('Warping constant', 'Hằng số vênh')],
            ]),
        ...fields.value.map(([, s, u, title]) => [s, u, title]),
      ]
    : hollowSymbols.value,
)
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
    new Blob(
      [
        JSON.stringify(
          { edition: 'ANSI/AISC 360-10', sap: source.value, edited: edited.value, ...result.value },
          null,
          2,
        ),
      ],
      {
        type: 'application/json',
      },
    ),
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
    <aside role="navigation" class="toc" v-if="!report">
      <button
        v-for="(title, i) in headings"
        :key="title"
        :disabled="i > 0 && !result"
        @click="target.querySelector('#member-' + i)?.scrollIntoView({ block: 'start' })"
      >
        0{{ i + 1 }}　{{ title }}
      </button>
    </aside>
    <div class="member-body">
      <h3 id="member-0">01　{{ headings[0] }}</h3>
      <MemberSap
        v-if="shapes[profile]"
        v-show="!report"
        :profile="profile"
        :locale="locale"
        :method="form.method"
        @apply="applySap"
        @manual="manual"
      />
      <p v-if="source" class="origin">
        <b>{{ tr('Applied station', 'Station đã áp dụng') }} · SAP2000 · {{ source.method }}</b>
        {{ source.model }} · PID {{ source.pid }} · {{ source.times.forces || '—' }} · {{ source.section }} ·
        {{ source.material }}<br />
        Frame {{ source.row.frame }} · {{ source.row.output_case }} · {{ source.row.step_type }}
        {{ source.row.step_num }} · x = {{ source.row.station_m.toFixed(3) }} m · {{ source.row.record_id }} ·
        {{ source.row.provenance.method }} <br />{{ tr('Original vector', 'Nội lực nguồn') }} (kN, kN·m) ·
        {{
          Object.entries(source.row.forces)
            .map(([k, v]) => k + ' = ' + v)
            .join(' · ')
        }}
        <span v-if="edited.length"> · {{ tr('Edited', 'Đã chỉnh') }} {{ edited.join(', ') }}</span>
      </p>
      <p class="note" v-if="open">
        {{
          tr(
            'Preliminary checks · Chapter C analysis, connection design and full torsion verification excluded.',
            'Kiểm tra sơ bộ · Chưa xét phân tích Chương C, thiết kế liên kết và kiểm tra xoắn đầy đủ.',
          )
        }}
        {{
          profile === 'circle'
            ? ''
            : tr(
                'Sharp corners, thin-wall properties. Positive Mx / My compress top / right.',
                'Góc vuông, đặc trưng thành mỏng. Mx / My dương nén phía trên / phải.',
              )
        }}
        {{ settings.note }}
      </p>
      <p class="note" v-else>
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
        <p>
          {{
            tr(
              'Use one load combination for the selected method. No conversion. Leave Ae blank if unknown.',
              'Nhập một tổ hợp đúng phương pháp đã chọn. Không tự quy đổi tải. Để trống Ae nếu chưa biết.',
            )
          }}
          E = 200 000 MPa. <span v-if="open">G = 77 200 MPa.</span>
        </p>
        <div class="fields">
          <label
            >{{ tr('Method', 'Phương pháp')
            }}<select v-model="form.method" name="method">
              <option>LRFD</option>
              <option>ASD</option>
            </select></label
          >
          <label v-for="o in settings?.options" :key="o.key"
            >{{ o.title }}
            <select v-model="form[o.key]" :name="o.key">
              <option v-for="[value, title] in o.choices" :key="String(value)" :value="value">
                {{ title }}
              </option>
            </select>
          </label>
          <label v-if="!open"
            >{{ tr('Fabrication', 'Chế tạo')
            }}<select v-model="form.fabrication" name="fabrication">
              <option>ERW</option>
              <option>SAW</option>
            </select></label
          >
        </div>
        <div v-for="g in groups" :key="g.title">
          <h4>{{ g.title }}</h4>
          <div class="fields">
            <label v-if="g.items.some(([key]) => key === 'fy')"
              ><span>{{ tr('Fill from steel grade', 'Lấy từ mác thép') }}</span>
              <MaterialSelect data-library="member" :groups="steelGroups" :locale="locale" :current="{ Fy: form.fy, Fu: form.fu }" @pick="takeSteel"
            /></label>
            <label v-for="[key, s, u, title] in g.items" :key="key"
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
          <h3>
            E = 200 000 MPa
            <span v-if="open">· G = 77 200 MPa</span>
          </h3>
          <p v-for="o in settings?.options" :key="o.key">
            {{ o.title }} · {{ o.choices.find(([v]) => v === form[o.key])?.[1] }}
          </p>
          <div class="grid">
            <div v-for="[key, s, u, title] in fields" :key="key">
              {{ title }}<strong>{{ s }} = {{ fmt(result.input[key]) }} {{ u }}</strong>
            </div>
          </div>
        </div>
        <h3 id="member-1">02　{{ headings[1] }}</h3>
        <div class="overview">
          <SectionGeometrySketch
            :profile-id="profile"
            :dimensions="result.geometry.dimensions"
            :locale="locale"
          />
          <div class="grid props">
            <template v-for="(v, k) in tracePart(true)" :key="k">
              <div v-if="v != null">
                {{ labels[k] || k }}<strong>{{ fmt(v) }}</strong>
              </div>
            </template>
          </div>
        </div>
        <p v-if="result.outside" class="note">E7-19 / F8 · D/t ≥ 0.45E/Fy</p>
        <p v-if="profile !== 'circle'">
          B4.1a · {{ tr('Compression', 'Nén') }} ·
          {{ result.slender ? classes('slender') : tr('Nonslender', 'Không mảnh') }}
        </p>
        <div v-for="a in open ? [] : [result.x, result.y]" :key="a.axis" class="axis">
          <b
            >M{{ a.axis }} · {{ round ? 'D/t' : tr('Flange', 'Cánh') }} {{ classes(a.flange) }}
            {{ a.web ? ' · ' + tr('Web', 'Bụng') + ' ' + classes(a.web) : '' }}</b
          >
          <div>
            S = {{ fmt(a.S) }} mm³　Z = {{ fmt(a.Z) }} mm³
            <span v-if="a.be">　be = {{ fmt(a.be) }} mm　Se = {{ fmt(a.Se) }} mm³</span>
          </div>
        </div>
        <h3 id="member-2">
          03　{{ headings[2] }} · {{ form.method }}
          <span v-if="!open">· {{ form.fabrication }}</span>
        </h3>
        <div class="overview">
          <div>
            <small>{{ result.status }} · {{ result.interaction?.clause || 'REVIEW_REQUIRED' }}</small>
            <strong data-hss-ratio>{{ pct(result.interaction?.ratio) }}</strong>
            <p>
              {{
                open && profile === 'angle'
                  ? tr('Single action', 'Nội lực đơn')
                  : open && profile !== 'circle'
                    ? tr('Upper bound, verify signed H2 stresses', 'Cận trên, cần kiểm tra dấu ứng suất H2')
                    : tr('Combined actions', 'Tương tác nội lực')
              }}
            </p>
          </div>
        </div>
        <p v-if="!open && form.torque !== 0">
          {{
            tr(
              'For Tr/Tc ≤ 20% use H1. For RHS torsion, h is the longer flat wall.',
              'Với Tr/Tc ≤ 20% dùng H1. Khi tính xoắn RHS, h là chiều dài phẳng của thành dài hơn.',
            )
          }}
        </p>
        <p v-if="!open && form.torque !== 0" class="note">
          H3 ·
          {{
            tr(
              'Above 20% torsional utilization, H3-6 requires single-axis bending and a single shear direction (resultant for CHS).',
              'Khi Tr/Tc > 20%, H3-6 chỉ tính cho uốn một trục và cắt một phương (hợp lực với CHS).',
            )
          }}
        </p>
        <p v-if="open && result.rows.some((r) => r.demand > 0 && r.ratio === null)" class="note">
          {{ tr('Checks unavailable for the applied loads', 'Chưa tính được các kiểm tra có tải') }} ·
          {{
            result.rows
              .filter((r) => r.demand > 0 && r.ratio === null)
              .map((r) => r.id + ' (' + r.clause + ')')
              .join(', ')
          }}
        </p>
        <p v-if="!result.interaction" class="note">
          {{ open ? 'H' : 'H1 / H3' }} ·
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
          }}　Pc ·
          {{ open ? tr('Compression', 'Chịu nén') : tr('Flexural buckling only', 'Chỉ xét mất ổn định uốn') }}
        </p>
        <h3 id="member-3">04　{{ headings[3] }}</h3>
        <p>
          <b>{{ tr('Lengths', 'Chiều dài') }} (mm)</b> ·
          <span v-for="[k, symbol] in groups[2].items" :key="k"
            >{{ symbol }} = {{ fmt(result.input[k]) }}　</span
          >
        </p>
        <div class="grid">
          <template v-for="(v, k) in tracePart(false)" :key="k"
            ><div v-if="v != null">
              {{
                profile === 'angle' && ['kx', 'ky'].includes(k)
                  ? k === 'kx'
                    ? 'KL/r'
                    : 'KL/r · E5'
                  : profile === 'circle' && k === 'mx'
                    ? 'Mr/Mc'
                    : labels[k] || k
              }}<strong>{{ fmt(v) }}</strong>
            </div></template
          >
        </div>
        <p v-if="!open && !round">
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
        <div class="grid">
          <div v-for="r in result.rows" :key="r.id">
            <b>{{ r.id }} · {{ r.clause }}</b>
            <template v-if="r.available > 0 && r.ratio != null">
              <p>
                {{ fmt(r.nominal) }} {{ form.method === 'LRFD' ? '×' : '÷' }} ({{ r.factor }}) ≈
                {{ fmt(r.available) }} {{ r.unit }}
              </p>
              D/C = {{ fmt(r.demand) }} / {{ fmt(r.available) }} ≈
              <strong>{{ fmt(r.ratio) }} · {{ r.status }}</strong>
            </template>
            <strong v-else>{{ r.status }}</strong>
          </div>
        </div>
        <h3 id="member-4">05　{{ headings[4] }}</h3>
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
    </div>
  </section>
</template>
<style scoped>
h3 {
  scroll-margin-top: 80px;
}
.member-body {
  min-width: 0;
}
@media screen and (min-width: 1150px) {
  .hss:not(.hss-print) {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 18px;
    max-width: 1420px;
  }
  .hss header {
    grid-column: 1/-1;
  }
  aside.toc {
    display: grid;
    position: sticky;
    top: 74px;
    align-self: start;
  }
  aside.toc button {
    text-align: left;
    line-height: 1.6;
    padding: 12px;
  }
  aside.toc button:hover {
    background: #cfe5f1;
    color: #0a4868;
  }
  .member-body h3:first-child {
    margin-top: 0;
  }
}

.toc {
  display:flex;flex-wrap:wrap;
  justify-content: flex-start;
  gap: 4px;
}
.toc button {
  font-size: 13px;
  background: #e8f1f6;
  color: #174667;
  border: 0;
}
.toc button:disabled {
  opacity: 0.55;
}
.origin {
  overflow-wrap: anywhere;
  padding: 12px;
  border-left: 3px solid #147587;
  background: #f0faf7;
}
.overview .props {
  flex: 1 1 320px;
  min-width: 0;
}
.overview .props strong {
  font-size: 16px;
}
h4 {
  margin: 16px 0 6px;
  color: #166370;
}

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
