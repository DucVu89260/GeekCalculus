<script setup>
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { CASES, buildSection, calculate, combinationName, defaultForm, defaultSection, findLightest, gradeValues, grossProperties, positionsValid, readLibrary, resizeSpans, resolveMaterial, saveSection, suggestedName, writeLibrary } from '../cfs/beam-form.js'

const props = defineProps({ locale: { type: String, required: true }, user: { type: Object, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const form = reactive(defaultForm())
const library = ref(readLibrary(localStorage, props.user))
const name = ref('')
const message = ref('')
const method = ref('ASD')
const result = shallowRef(null)
const search = shallowRef(null)
const chosen = ref(0)

const section = computed(() => buildSection({ ...form.section }))
const properties = computed(() => section.value.status === 'COMPUTED' ? grossProperties(section.value) : null)
const material = computed(() => resolveMaterial(form.material))
const lowRatio = computed(() => form.material.Fu / form.material.Fy < 1.08 - 1e-9)
const outline = computed(() => {
  if (section.value.status !== 'COMPUTED') return ''
  const H = section.value.bounds.height
  return section.value.elements.map((e, i) => `${i ? '' : `M${e.x1} ${H - e.y1}`}${e.kind === 'arc' ? `A${e.radius} ${e.radius} 0 0 ${e.sweepDeg > 0 ? 0 : 1} ${e.x2} ${H - e.y2}` : `L${e.x2} ${H - e.y2}`}`).join('')
})
const viewBox = computed(() => { const b = section.value.bounds; return b ? `-8 -8 ${b.width + 16} ${b.height + 16}` : '0 0 1 1' })
const dimensions = computed(() => form.section.type === 'BOX'
  ? [['depth', m('Chiều cao', 'Depth')], ['width', m('Chiều rộng', 'Width')], ['thickness', m('Chiều dày', 'Thickness')], ['insideRadius', m('Bán kính trong', 'Inside radius')]]
  : [['depth', m('Chiều cao', 'Depth')], ['flangeTop', m('Cánh trên', 'Top flange')], ['flangeBottom', m('Cánh dưới', 'Bottom flange')], ['lipTop', m('Mép trên', 'Top lip')], ['lipBottom', m('Mép dưới', 'Bottom lip')], ['thickness', m('Chiều dày', 'Thickness')], ['insideRadius', m('Bán kính trong', 'Inside radius')], ['lipAngleDeg', m('Góc mép (°)', 'Lip angle (°)')]])
const schemes = computed(() => [['SIMPLE', m('Dầm đơn giản', 'Simple beam')], ['CONTINUOUS', m('Liên tục, không nối chồng', 'Continuous, no laps')], ['CONTINUOUS_LAPPED', m('Liên tục, có nối chồng', 'Continuous with laps')]])

// Any edit makes earlier results stale, so they are removed rather than left on screen.
watch(form, () => { result.value = null; search.value = null }, { deep: true })
watch(library, () => { search.value = null })

function changeType(type) { form.section = defaultSection(type) }
function changeGrade(grade) { form.material = { grade, ...gradeValues(grade), ductilityTests: false } }
function changeScheme(scheme) { form.scheme = scheme; resizeSpans(form, form.spans.length) }
function store() {
  const label = name.value.trim() || suggestedName(form.section)
  const rows = saveSection(library.value, label, form.section)
  if (!rows) { message.value = m('Tiết diện chưa hợp lệ nên chưa lưu.', 'The section is not valid, so it was not saved.'); return }
  persist(rows, m(`Đã lưu ${label}.`, `Saved ${label}.`)); name.value = ''
}
function persist(rows, text) {
  try { writeLibrary(localStorage, props.user, rows); library.value = rows; message.value = text } catch { message.value = m('Trình duyệt không cho lưu dữ liệu.', 'The browser refused to store the data.') }
}
function load(row) { form.section = { ...row.section }; message.value = m(`Đang dùng ${row.name}.`, `Using ${row.name}.`) }
function remove(row) { if (window.confirm(m(`Xóa ${row.name} khỏi thư viện?`, `Delete ${row.name} from the library?`))) persist(library.value.filter(r => r !== row), m(`Đã xóa ${row.name}.`, `Deleted ${row.name}.`)) }
function run() { chosen.value = 0; result.value = calculate(form) }
function optimise() { search.value = findLightest(form, library.value, method.value) }
function apply() {
  const s = search.value.selected
  form.section = { ...library.value.find(r => r.name === s.id).section }
  if (s.laps.length) form.laps = s.laps.map(({ left, right }) => ({ left: Math.round(left), right: Math.round(right) }))
}

const group = computed(() => result.value?.status === 'COMPUTED' ? result.value[method.value] : null)
const checkNames = computed(() => ({ flexure: m('Uốn', 'Flexure'), shear: m('Cắt', 'Shear'), bendingShear: m('Uốn và cắt', 'Bending and shear'), webCrippling: m('Bẹp bụng tại gối', 'Web crippling'), bendingCrippling: m('Uốn và bẹp bụng', 'Bending and web crippling'), deflection: m('Độ võng', 'Deflection') }))
const verdicts = computed(() => ({ PASS: m('Đạt', 'Pass'), FAIL: m('Không đạt', 'Fail'), INCOMPLETE: m('Chưa đủ kiểm tra', 'Incomplete') }))
const states = computed(() => ({ global: m('mất ổn định tổng thể', 'global buckling'), local: m('mất ổn định cục bộ', 'local buckling'), distortional: m('mất ổn định méo', 'distortional buckling'), uplift: m('hệ số R', 'R factor') }))
const rows = computed(() => {
  if (!group.value) return []
  const list = Object.values(group.value.governing ?? {})
  const d = result.value.deflection.worst
  return d ? [...list, d] : list
})
const problems = computed(() => {
  if (!result.value) return []
  const length = form.spans.reduce((a, b) => a + Number(b), 0)
  if (![form.topBrace, form.bottomBrace].every(b => positionsValid(b, length))) return [m(`Vị trí giằng phải là các số từ 0 đến ${length} mm, cách nhau bằng dấu phẩy.`, `Brace positions must be numbers from 0 to ${length} mm, separated by commas.`)]
  if (result.value.status !== 'COMPUTED') return [result.value.reason]
  const out = []
  for (const g of [group.value, result.value.deflection]) { if (g.status !== 'COMPUTED') out.push(g.reason); else for (const c of g.notComputed) out.push(`${checkNames.value[c.check]}: ${c.reason}`) }
  return out
})
const verdict = computed(() => {
  if (!result.value) return null
  const list = [group.value?.verdict, result.value.deflection?.verdict]
  return list.includes('FAIL') ? 'FAIL' : list.every(v => v === 'PASS') ? 'PASS' : 'INCOMPLETE'
})
const f = (v, digits = 2) => Number.isFinite(v) ? v.toLocaleString(props.locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : '—'
const amount = (check, v) => {
  if (v === undefined) return '—'
  if (check === 'deflection') return `${f(v, 1)} mm`
  if (check === 'flexure') return `${f(Math.abs(v) / 1e6)} kN·m`
  if (typeof v === 'object') return `${f(Math.abs(v.M) / 1e6)} kN·m; ${f(Math.abs(v.V ?? v.P) / 1e3)} kN`
  return `${f(Math.abs(v) / 1e3)} kN`
}
const place = c => c.check === 'deflection' ? `${m('nhịp', 'span')} ${c.zone + 1}` : c.support !== undefined ? `${m('gối', 'support')} ${c.support + 1}` : `x = ${f(c.x / 1000)} m`

const runs = computed(() => result.value?.status === 'COMPUTED' && result.value.analysis[method.value].status === 'COMPUTED' ? result.value.analysis[method.value].combinations : [])
const diagram = computed(() => {
  const c = runs.value[chosen.value]
  if (!c) return null
  const { length, supports, laps } = result.value.analysis.geometry
  const x = v => 30 + 740 * v / length
  const line = (key, y0, h, flip) => {
    const values = c.stations.flatMap(s => [[s.x, s.left[key]], [s.x, s.right[key]]])
    const peak = Math.max(...values.map(v => Math.abs(v[1])), 1e-9)
    return { path: `M${x(0)} ${y0}` + values.map(([a, v]) => `L${x(a).toFixed(1)} ${(y0 + flip * h * v / peak).toFixed(1)}`).join('') + `L${x(length)} ${y0}Z`, max: Math.max(...values.map(v => v[1])), min: Math.min(...values.map(v => v[1])) }
  }
  // Moment drawn on the tension side; shear positive up.
  return { M: line('M', 75, 48, 1), V: line('V', 205, 48, -1), supports: supports.map(x), laps: laps.map(l => [x(supports[l.support] - l.left), x(supports[l.support] + l.right)]) }
})
</script>

<template>
  <div class="cfs-beam">
    <p class="scope">{{ m('AISI S100-16 kèm S1-18 (Hoa Kỳ). Uốn quanh trục vuông góc bản bụng; chưa có lực dọc, uốn xiên, xoắn và lỗ khoét. Đang phát triển: kỹ sư cần tự kiểm tra kết quả trước khi dùng.', 'AISI S100-16 with S1-18 (US). Bending about the axis perpendicular to the web; axial force, biaxial bending, torsion and holes are not covered. In development: an engineer must verify results before use.') }}</p>

    <section class="panel"><h3>1. {{ m('Tiết diện', 'Section') }}</h3>
      <div class="section-layout">
        <div>
          <div class="choices"><button v-for="type in ['C', 'Z', 'BOX']" :key="type" type="button" :class="{ active: form.section.type === type }" :aria-pressed="form.section.type === type" @click="changeType(type)">{{ type }}</button></div>
          <div class="fields"><label v-for="[key, label] in dimensions" :key="key">{{ label }}<input v-model.number="form.section[key]" type="number" step="any" min="0"></label></div>
          <p class="hint">{{ m('Kích thước ngoài, mm.', 'Out-to-out dimensions, mm.') }}</p>
          <p v-if="section.status !== 'COMPUTED'" class="alert" role="alert">{{ section.reason }}</p>
        </div>
        <figure><svg v-if="outline" :viewBox="viewBox" role="img" :aria-label="m('Hình tiết diện', 'Section outline')"><path :d="outline" fill="none" stroke="#355e86" :stroke-width="form.section.thickness" /></svg></figure>
        <dl v-if="properties" class="properties">
          <div><dt>A</dt><dd>{{ f(properties.A, 1) }} mm²</dd></div><div><dt>Ix</dt><dd>{{ f(properties.Ix / 1e4) }} cm⁴</dd></div><div><dt>Iy</dt><dd>{{ f(properties.Iy / 1e4) }} cm⁴</dd></div>
          <div><dt>J</dt><dd>{{ f(properties.J, 1) }} mm⁴</dd></div><div v-if="form.section.type !== 'BOX'"><dt>Cw</dt><dd>{{ f(properties.Cw / 1e6, 1) }} cm⁶</dd></div><div><dt>{{ m('Khối lượng', 'Mass') }}</dt><dd>{{ f(properties.A * 7.85e-3) }} kg/m</dd></div>
        </dl>
      </div>
      <h4>{{ m('Thư viện của tôi', 'My library') }}</h4>
      <div class="save-row"><label>{{ m('Tên tiết diện', 'Section name') }}<input v-model="name" type="text" :placeholder="suggestedName(form.section)" maxlength="60"></label><button type="button" @click="store">{{ m('Lưu vào thư viện', 'Save to library') }}</button></div>
      <p class="hint" role="status">{{ message || m('Lưu trên trình duyệt này, theo tài khoản.', 'Stored in this browser, per account.') }}</p>
      <ul v-if="library.length" class="library"><li v-for="row in library" :key="row.name"><button type="button" @click="load(row)">{{ row.name }}</button><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${row.name}`" @click="remove(row)">×</button></li></ul>
    </section>

    <section class="panel"><h3>2. {{ m('Vật liệu', 'Material') }}</h3>
      <div class="fields"><label>{{ m('Mác thép', 'Grade') }}<select :value="form.material.grade" @change="changeGrade($event.target.value)"><option>G350</option><option>G450</option></select></label>
        <label>Fy (MPa)<input v-model.number="form.material.Fy" type="number" min="0" step="any"></label><label>Fu (MPa)<input v-model.number="form.material.Fu" type="number" min="0" step="any"></label></div>
      <template v-if="lowRatio"><label class="check"><input v-model="form.material.ductilityTests" type="checkbox">{{ m('Có thí nghiệm độ dẻo theo A3.2.1; chỉ dùng cho xà gồ và dầm tường', 'Ductility tests to A3.2.1 are available; purlins and girts only') }}</label></template>
      <p class="hint">{{ material.status === 'COMPUTED' ? m(`Tính với Fy = ${f(material.Fy, 0)} MPa, Fu = ${f(material.Fu, 0)} MPa (${material.clause}).`, `Design values Fy = ${f(material.Fy, 0)} MPa, Fu = ${f(material.Fu, 0)} MPa (${material.clause}).`) : material.reason }}
        <template v-if="form.material.grade === 'G350'">{{ m('Fu của G350 chưa đối chiếu với AS 1397, hãy theo chứng chỉ thép.', 'G350 Fu is not yet verified against AS 1397; use the mill certificate.') }}</template></p>
    </section>

    <section class="panel"><h3>3. {{ m('Sơ đồ tính', 'Beam scheme') }}</h3>
      <div class="choices"><button v-for="[code, label] in schemes" :key="code" type="button" :class="{ active: form.scheme === code }" :aria-pressed="form.scheme === code" @click="changeScheme(code)">{{ label }}</button></div>
      <div class="fields"><label v-if="form.scheme !== 'SIMPLE'">{{ m('Số nhịp', 'Number of spans') }}<input type="number" min="2" max="10" :value="form.spans.length" @change="resizeSpans(form, Number($event.target.value))"></label>
        <label v-for="(_, i) in form.spans" :key="i">{{ m('Nhịp', 'Span') }} {{ i + 1 }} (mm)<input v-model.number="form.spans[i]" type="number" min="1" step="any"></label></div>
      <div v-if="form.scheme === 'CONTINUOUS_LAPPED'" class="fields"><template v-for="(lap, i) in form.laps" :key="i"><label>{{ m('Nối trái gối', 'Lap left of support') }} {{ i + 2 }} (mm)<input v-model.number="lap.left" type="number" min="0" step="any"></label><label>{{ m('Nối phải gối', 'Lap right of support') }} {{ i + 2 }} (mm)<input v-model.number="lap.right" type="number" min="0" step="any"></label></template></div>
      <h4>{{ m('Giằng và gối', 'Bracing and supports') }}</h4>
      <div class="fields"><template v-for="[key, label] in [['topBrace', m('Giằng cánh trên', 'Top flange bracing')], ['bottomBrace', m('Giằng cánh dưới', 'Bottom flange bracing')]]" :key="key">
        <label>{{ label }}<select v-model="form[key].mode"><option value="CONTINUOUS">{{ m('Liên tục', 'Continuous') }}</option><option value="SPACING">{{ m('Theo khoảng cách', 'At a spacing') }}</option><option value="POSITIONS">{{ m('Tại các vị trí', 'At given positions') }}</option><option value="SUPPORTS">{{ m('Chỉ tại gối', 'At supports only') }}</option></select></label>
        <label v-if="form[key].mode === 'SPACING'">{{ m('Khoảng cách (mm)', 'Spacing (mm)') }}<input v-model.number="form[key].spacing" type="number" min="1" step="any"></label>
        <label v-if="form[key].mode === 'POSITIONS'" style="grid-column: span 2">{{ m('Cách đầu trái dầm (mm)', 'From the left beam end (mm)') }}<input v-model="form[key].positions" type="text" placeholder="2000, 4000, 8000"></label></template>
        <label>{{ m('Liên kết tại gối', 'Support detail') }}<select v-model="form.support.webBolted"><option :value="false">{{ m('Cánh tựa lên gối', 'Flange bears on support') }}</option><option :value="true">{{ m('Bu lông bản bụng vào bản mã', 'Web bolted to a cleat') }}</option></select></label>
        <template v-if="!form.support.webBolted"><label>{{ m('Bề rộng gối N (mm)', 'Bearing length N (mm)') }}<input v-model.number="form.support.bearingLength" type="number" min="19" step="any"></label></template></div>
      <label v-if="!form.support.webBolted" class="check"><input v-model="form.support.fastened" type="checkbox">{{ m('Cánh được bắt vào gối', 'Flange fastened to the support') }}</label>
      <label v-if="form.section.type === 'BOX' && !form.support.webBolted" class="check"><input v-model="form.boxAsSingleWebs" type="checkbox">{{ m('Chấp nhận tính bẹp bụng hộp như hai bụng C đơn, hệ số A1.2(c); AISI không có bảng cho hộp', 'Accept box webs as two single C webs with A1.2(c) factors; AISI has no table for boxes') }}</label>
      <label v-if="form.section.type === 'Z' && form.scheme === 'CONTINUOUS_LAPPED' && !form.support.webBolted" class="check"><input v-model="form.nestedZConfirmed" type="checkbox">{{ m('Đoạn nối Z đủ bu lông và tiếp xúc theo H3-3', 'Nested Z laps meet the H3-3 bolting and contact conditions') }}</label>
      <label v-if="form.scheme === 'CONTINUOUS_LAPPED'" class="check"><input v-model="form.lapsBraced" type="checkbox">{{ m('Coi đoạn nối chồng là được giằng; CFS không coi như vậy', 'Treat laps as braced; CFS does not') }}</label>
      <label class="check"><input v-model="form.inflectionPointAsBrace" type="checkbox">{{ m('Coi điểm uốn là điểm giằng (AISI không quy định)', 'Treat inflection points as braces (not addressed by AISI)') }}</label>
      <label class="check"><input v-model="form.cbAuto" type="checkbox">{{ m('Tính Cb theo biểu đồ mô men; nếu không chọn, Cb = 1', 'Compute Cb from the moment diagram; otherwise Cb = 1') }}</label>
    </section>

    <section class="panel"><h3>4. {{ m('Tải trọng và tổ hợp', 'Loads and combinations') }}</h3>
      <div class="fields"><label v-for="[key, label] in [['D', m('Tĩnh tải D', 'Dead load D')], ['L', m('Hoạt tải mái L', 'Roof live load L')], ['W', m('Gió W, âm là bốc', 'Wind W, negative is uplift')]]" :key="key">{{ label }} (kN/m)<input v-model.number="form.loads[key]" type="number" step="any"></label></div>
      <label class="check"><input v-model="form.selfWeight" type="checkbox">{{ m('Tự cộng trọng lượng bản thân vào D', 'Add self weight to D') }}</label>
      <div class="table-wrap"><table><thead><tr><th>{{ m('Nhóm', 'Group') }}</th><th v-for="k in CASES" :key="k">{{ k }}</th><th></th></tr></thead><tbody><tr v-for="(c, i) in form.combinations" :key="i">
        <td><select v-model="c.method" :aria-label="m('Nhóm tổ hợp', 'Combination group')"><option>LRFD</option><option>ASD</option><option value="deflection">{{ m('Độ võng', 'Deflection') }}</option></select></td><td v-for="k in CASES" :key="k"><input v-model.number="c[k]" type="number" step="any" :aria-label="`${combinationName(c)}, ${k}`"></td><td><button type="button" class="remove" :aria-label="m('Xóa tổ hợp', 'Delete combination')" @click="form.combinations.splice(i, 1)">×</button></td></tr></tbody></table></div>
      <button type="button" @click="form.combinations.push({ method: 'LRFD', D: 1, L: 0, W: 0 })">{{ m('Thêm tổ hợp', 'Add combination') }}</button>
      <p class="hint">{{ m('Tổ hợp có sẵn chỉ là giá trị khởi đầu, W ở mức cường độ. Hãy sửa theo tiêu chuẩn tải trọng của dự án.', 'The preset combinations are a starting set with strength-level W. Edit them to the project loading code.') }}</p>
      <div class="fields"><label>{{ m('Giới hạn võng L /', 'Deflection limit L /') }}<input v-model.number="form.deflectionLimit" type="number" min="1" step="any"></label></div>
    </section>

    <section class="panel"><h3>5. {{ m('Kết quả', 'Results') }}</h3>
      <div class="actions"><div class="choices"><button v-for="k in ['ASD', 'LRFD']" :key="k" type="button" :class="{ active: method === k }" :aria-pressed="method === k" @click="method = k; chosen = 0; search = null">{{ k }}</button></div>
        <button type="button" class="primary" @click="run">{{ m('Tính toán', 'Calculate') }}</button><button type="button" :disabled="!library.length" @click="optimise">{{ m('Tìm tiết diện nhẹ nhất trong thư viện', 'Find the lightest library section') }}</button></div>
      <div v-if="search" class="search" role="status">
        <template v-if="search.status === 'COMPUTED'"><p><strong>{{ search.selected.id }}</strong><template v-if="search.selected.lapRatio"> · {{ m('nối mỗi bên', 'lap each side') }} {{ f(search.selected.lapRatio * 100, 1) }}% {{ m('nhịp', 'of span') }}</template> · {{ f(search.selected.weight / 9.81, 1) }} kg · {{ method }}</p><button type="button" @click="apply">{{ m('Dùng phương án này', 'Use this option') }}</button></template>
        <p v-else>{{ search.status === 'NO_SOLUTION' ? m('Không có tiết diện nào trong thư viện đạt mọi kiểm tra.', 'No library section passes every check.') : search.reason }}</p>
      </div>
      <template v-if="result">
        <p v-if="verdict" class="verdict" :class="verdict.toLowerCase()" role="status">{{ method }}: {{ verdicts[verdict] }}</p>
        <ul v-if="problems.length" class="alert"><li v-for="p in problems" :key="p">{{ p }}</li></ul>
        <div v-if="rows.length" class="table-wrap"><table class="results"><thead><tr><th>{{ m('Kiểm tra', 'Check') }}</th><th>{{ m('Vị trí', 'Location') }}</th><th>{{ m('Tổ hợp', 'Combination') }}</th><th>{{ m('Yêu cầu', 'Required') }}</th><th>{{ m('Khả năng', 'Available') }}</th><th>{{ m('Tỉ số', 'Ratio') }}</th><th>{{ m('Điều khoản', 'Clause') }}</th></tr></thead>
          <tbody><tr v-for="c in rows" :key="c.check" :class="{ over: c.ratio > 1 }"><td>{{ checkNames[c.check] }}<small v-if="c.governing">{{ states[c.governing] }}</small></td><td>{{ place(c) }}</td><td>{{ c.combination }}</td><td>{{ amount(c.check, c.demand) }}</td><td>{{ amount(c.check, c.capacity) }}</td><td><strong>{{ f(c.ratio, 3) }}</strong></td><td>{{ c.clause }}</td></tr></tbody></table></div>
        <template v-if="diagram"><label class="run">{{ m('Biểu đồ nội lực của tổ hợp', 'Diagrams for combination') }}<select v-model.number="chosen"><option v-for="(c, i) in runs" :key="c.id" :value="i">{{ c.id }}</option></select></label>
          <svg class="diagram" viewBox="0 0 800 270" role="img" :aria-label="m('Biểu đồ mô men và lực cắt', 'Moment and shear diagrams')">
            <rect v-for="(l, i) in diagram.laps" :key="`l${i}`" :x="l[0]" y="20" :width="l[1] - l[0]" height="240" fill="#80a4bd" opacity=".18" />
            <g v-for="(d, k) in { M: diagram.M, V: diagram.V }" :key="k"><path :d="d.path" :fill="k === 'M' ? '#355e86' : '#b0673a'" fill-opacity=".25" :stroke="k === 'M' ? '#355e86' : '#b0673a'" stroke-width="1.5" /><text x="30" :y="k === 'M' ? 14 : 146">{{ k }}: {{ f(d.min / (k === 'M' ? 1e6 : 1e3)) }} … {{ f(d.max / (k === 'M' ? 1e6 : 1e3)) }} {{ k === 'M' ? 'kN·m' : 'kN' }}</text></g>
            <path v-for="(x, i) in diagram.supports" :key="`s${i}`" :d="`M${x} 205l-6 10h12z M${x} 75l-6 10h12z`" fill="#23395d" /></svg></template>
        <ul v-if="group?.notes?.length" class="hint"><li v-for="n in group.notes" :key="n">{{ n }}</li></ul>
      </template>
      <p v-else class="hint">{{ m('Bấm Tính toán để xem kết quả. Sửa số liệu sẽ xóa kết quả cũ.', 'Press Calculate to see results. Editing an input clears the previous results.') }}</p>
    </section>
  </div>
</template>

<style scoped>
.cfs-beam{display:grid;gap:16px;margin-top:16px;color:#23395d}.panel{padding:18px;border:1px solid var(--surface-border);border-radius:10px;background:var(--workspace-bg);min-width:0}
.panel h3{margin:0 0 14px;font-size:19px}.panel h4{margin:18px 0 10px;font-size:16px}.scope{margin:0;padding:12px 14px;border-left:3px solid #b0673a;background:var(--workspace-bg);font-size:15px;line-height:1.6}
.section-layout{display:grid;grid-template-columns:minmax(0,1fr) 170px 190px;gap:20px}.section-layout figure{margin:0}.section-layout figure svg{width:100%;height:200px}
.properties{margin:0;font-size:15px}.properties div{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--surface-border)}.properties dt{color:var(--muted-ink)}.properties dd{margin:0;font-variant-numeric:tabular-nums}
.fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin:12px 0}.fields label,.save-row label,.run{display:flex;flex-direction:column;justify-content:flex-end;gap:5px;font-size:14px;color:var(--muted-ink)}
.fields input,.fields select,.save-row input,.run select,td input,td select{padding:8px 10px;font-size:15px}.check{display:flex;align-items:flex-start;gap:9px;margin:9px 0;font-size:15px;line-height:1.5}.check input{width:auto;margin-top:4px;flex:none}
.hint{margin:8px 0;color:var(--muted-ink);font-size:14px;line-height:1.6}ul.hint{padding-left:18px}.alert{margin:10px 0;padding:10px 14px 10px 28px;border:1px solid #d9a48a;border-radius:7px;background:#fbefe8;color:#7a3414;font-size:15px;line-height:1.6}p.alert{padding-left:14px}
.choices{display:flex;flex-wrap:wrap;gap:6px}button{padding:8px 14px;border:1px solid #9cb0c6;border-radius:7px;background:var(--field-bg);color:#23395d;font-size:15px;cursor:pointer}button.active,button.primary{background:#23395d;color:#fff}button:disabled{opacity:.5;cursor:not-allowed}button:focus-visible{outline:3px solid #8bb6df;outline-offset:2px}
.save-row{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px}.save-row label{flex:1 1 200px;max-width:320px}.library{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0;padding:0;list-style:none}.library li{display:flex}.library li button:first-child{border-radius:7px 0 0 7px}.library .remove{border-left:0;border-radius:0 7px 7px 0}.remove{padding:8px 11px}
.table-wrap{overflow-x:auto;margin:12px 0}table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:7px 8px;border-bottom:1px solid var(--surface-border);text-align:left;vertical-align:middle}th{color:var(--muted-ink)}td input{min-width:70px}td select{min-width:100px}.results td{font-variant-numeric:tabular-nums}.results small{display:block;color:var(--muted-ink)}.over strong{color:#b3261e}
.actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.search{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:12px;padding:8px 14px;border:1px solid var(--surface-border);border-radius:7px}.search p{margin:0}
.verdict{display:inline-block;margin:16px 0 4px;padding:7px 14px;border-radius:7px;font-weight:700}.verdict.pass{background:#dcefe2;color:#1d5b34}.verdict.fail{background:#f8dcd9;color:#8f1d16}.verdict.incomplete{background:#f6ead0;color:#6b4b07}
.run{max-width:360px;margin-top:14px}.diagram{width:100%;margin-top:8px;font-size:12px}.diagram text{fill:#23395d}
@media(max-width:900px){.section-layout{grid-template-columns:1fr 1fr}.section-layout>div:first-child{grid-column:1/-1}}@media(max-width:600px){.panel{padding:14px 12px}}
</style>
