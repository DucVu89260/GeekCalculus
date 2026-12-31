<script setup>
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { reasonText } from '../cfs/reasons.js'
import { applyArrangement, buildSection, defaultSearch, grossProperties, searchArguments, sectionFamilies, sectionTypes, uncheckedItems, uncheckedText, overhangLengths } from '../cfs/beam-form.js'

const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true }, sections: { type: Array, required: true }, method: { type: String, required: true }, problem: { type: String, default: '' }, checkNames: { type: Object, required: true }, f: { type: Function, required: true } })
const emit = defineEmits(['applied'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const types = computed(() => sectionTypes(props.form.scheme))
const wantedType = () => (types.value.includes(props.form.section.type) ? props.form.section.type : types.value[0])
const options = reactive({ ...defaultSearch(), type: wantedType() })
const progress = shallowRef(null)
const result = shallowRef(null)
const running = ref(false)
let worker = null

const lapped = computed(() => props.form.scheme === 'CONTINUOUS_LAPPED')
const families = computed(() => sectionFamilies(props.sections, options.type))
watch([() => props.form.section.type, types], () => { options.type = wantedType() })
watch(() => options.type, () => { options.families = [] })
function stop() { worker?.terminate(); worker = null; running.value = false }
onBeforeUnmount(stop)
/** A result belongs to the loads it was found for. Choosing an option changes only sections and laps, so it stays. */
const basis = computed(() => { const { section, spanSections, laps, ...rest } = props.form; return JSON.stringify([rest, props.method, options, options.keepLaps ? laps : null]) })
watch([basis, () => props.sections], () => { stop(); result.value = null; progress.value = null })

function start() {
  stop(); result.value = null; progress.value = null
  running.value = true
  worker = new Worker(new URL('../cfs/optimise.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    if (data.kind === 'progress') { progress.value = data; return }
    result.value = data.kind === 'done' ? data.result : { status: 'ERROR', reason: data.reason }
    stop()
  }
  worker.onerror = event => { result.value = { status: 'ERROR', reason: event.message || 'worker' }; stop() }
  worker.postMessage(searchArguments(props.form, props.sections, props.method, options))
}
/** Stopping keeps the best arrangement found so far. */
function halt() {
  const best = progress.value?.best
  stop()
  result.value = best ? { status: 'COMPUTED', selected: best, options: [best], stopped: true } : null
}
function use(option) { applyArrangement(props.form, option, props.sections); emit('applied') }

const ranges = list => { const out = []; for (const i of list) { const last = out.at(-1); if (last && last[1] === i - 1) last[1] = i; else out.push([i, i]) } return out.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}–${b + 1}`)).join(', ') }
const grouped = (values, offset = 0) => [...new Set(values)].map(v => ({ value: v, at: ranges(values.flatMap((x, i) => (x === v ? [i + offset] : []))) }))
const sectionsOf = o => grouped(o.sections)
const lapsOf = o => grouped(o.laps.map(l => (l.left === l.right ? props.f(l.left, 0) : `${props.f(l.left, 0)} + ${props.f(l.right, 0)}`)), 1)
const currentWeight = computed(() => {
  let sum = 0
  for (const [i, L] of props.form.spans.entries()) {
    const name = props.form.spanSections[i]
    const s = buildSection({ ...(name ? props.sections.find(r => r.name === name)?.section : props.form.section) })
    if (s.status !== 'COMPUTED') return null
    sum += grossProperties(s).A * 7.85e-6 * (Number(L) + (i === 0 ? overhangLengths(props.form).left : 0) + (i === props.form.spans.length - 1 ? overhangLengths(props.form).right : 0) + (lapped.value ? (Number(props.form.laps[i - 1]?.left) || 0) + (Number(props.form.laps[i]?.right) || 0) : 0))
  }
  return sum
})
const mass = o => o.weight / 7.7e-5 * 7.85e-6
const toggleFamily = id => { options.families = options.families.includes(id) ? options.families.filter(k => k !== id) : [...options.families, id] }
</script>

<template>
  <section id="cfs-optimise" class="panel"><h3>06 · {{ m('Tối ưu tiết diện và nối chồng', 'Optimise sections and laps') }}</h3>
    <p class="hint">{{ m(`Tiêu chí: khối lượng thép nhỏ nhất, kể cả phần nối chồng, với tải trọng, tổ hợp ${method}, giằng và giới hạn võng đang nhập. Mỗi phương án đưa ra đều đạt mọi kiểm tra ở mục 07.`, `Criterion: least steel mass, laps included, for the entered loads, ${method} combinations, bracing and deflection limit. Every arrangement offered passes all checks of part 07.`) }}</p>
    <div class="fields options">
      <label>{{ m('Loại tiết diện', 'Section type') }}<select v-model="options.type"><option v-for="t in types" :key="t" :value="t">{{ t === 'BOX' ? m('Hộp', 'Box') : t }}</option></select></label>
      <label v-if="form.spans.length > 1">{{ m('Tiết diện các nhịp', 'Sections of the spans') }}<select v-model="options.grouping"><option value="ENDS">{{ m('Nhịp biên và nhịp giữa', 'End spans and inner spans') }}</option><option value="EACH">{{ m('Mỗi nhịp một tiết diện (lâu hơn)', 'One per span (slower)') }}</option><option value="ALL">{{ m('Cả dầm một tiết diện', 'One for the whole beam') }}</option></select></label>
      <label v-if="lapped">{{ m('Đoạn nối chồng', 'Laps') }}<select v-model="options.keepLaps"><option :value="false">{{ m('Tự tìm chiều dài', 'Find the lengths') }}</option><option :value="true">{{ m('Giữ giá trị ở mục 04', 'Keep the values of part 04') }}</option></select></label>
      <template v-if="lapped && !options.keepLaps"><label>{{ m('Nối mỗi bên tối thiểu (mm)', 'Smallest lap each side (mm)') }}<input v-model.number="options.minLap" type="number" min="0" step="50" :placeholder="m('1,5 × chiều cao', '1.5 × depth')"></label>
        <label>{{ m('Nối mỗi bên tối đa (% nhịp)', 'Largest lap each side (% of span)') }}<input v-model.number="options.maxLapPercent" type="number" min="1" max="30" step="any"></label></template>
    </div>
    <label v-if="lapped && !options.keepLaps" class="check"><input v-model="options.sameSides" type="checkbox">{{ m('Đoạn nối trái và phải của mỗi gối bằng nhau', 'Equal laps left and right of each support') }}</label>
    <details><summary>{{ options.families.length ? m(`Chỉ tìm trong ${options.families.length} loại đã chọn`, `Searching ${options.families.length} chosen shapes only`) : m(`Tìm trong cả ${families.length} loại của thư viện; bấm để giới hạn`, `Searching all ${families.length} library shapes; click to restrict`) }}</summary>
      <div class="choices shapes"><button v-for="s in families" :key="s.id" type="button" :class="{ active: options.families.includes(s.id) }" :aria-pressed="options.families.includes(s.id)" @click="toggleFamily(s.id)">{{ s.id }}</button></div></details>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
    <div class="line"><button type="button" class="primary" :disabled="running || !!problem || !families.length" @click="start">{{ m('Bắt đầu tối ưu', 'Start optimising') }}</button><button v-if="running" type="button" @click="halt">{{ m('Dừng, giữ phương án tốt nhất', 'Stop and keep the best') }}</button></div>
    <p v-if="running" role="status">{{ progress ? m(`Đang thử loại ${progress.family}/${progress.families}, đã tính ${progress.runs} phương án`, `Trying shape ${progress.family} of ${progress.families}, ${progress.runs} arrangements checked`) : m('Đang chuẩn bị', 'Preparing') }}<template v-if="progress?.best"> · {{ m('tốt nhất', 'best') }} {{ f(mass(progress.best), 1) }} kg</template></p>
    <template v-if="result">
      <p v-if="result.status !== 'COMPUTED'" class="alert">{{ result.status === 'NO_SOLUTION' ? m('Không có phương án nào trong thư viện đạt mọi kiểm tra.', 'No library arrangement passes every check.') : m('Chưa tìm được.', 'The search did not finish.') }} <small v-if="result.reason">{{ reasonText(result.reason, locale === 'vi') }}</small></p>
      <template v-else>
        <div class="table-wrap"><table><thead><tr><th>{{ m('Tiết diện theo nhịp', 'Sections by span') }}</th><th v-if="lapped">{{ m('Nối mỗi bên (mm)', 'Lap each side (mm)') }}</th><th>{{ m('Khối lượng (kg)', 'Mass (kg)') }}</th><th>{{ m('Tỉ số lớn nhất', 'Largest ratio') }}</th><th></th></tr></thead><tbody>
          <tr v-for="(o, i) in result.options" :key="o.family" :class="{ best: i === 0 }"><td><div v-for="g in sectionsOf(o)" :key="g.value">{{ m('Nhịp', 'Span') }} {{ g.at }}: <strong>{{ g.value }}</strong></div></td>
            <td v-if="lapped"><div v-for="g in lapsOf(o)" :key="g.value">{{ m('Gối', 'Support') }} {{ g.at }}: {{ g.value }}</div></td><td>{{ f(mass(o), 1) }}</td><td>{{ f(o.maxRatio, 3) }}<small>{{ checkNames[o.governing.check] }}</small></td><td><button type="button" :class="{ primary: i === 0 }" @click="use(o)">{{ m('Dùng', 'Use') }}</button></td></tr></tbody></table></div>
        <p v-if="lapped" class="hint">{{ m('Bấm Dùng để đưa tiết diện và đoạn nối vào mục 04. Sau đó có thể sửa tay đoạn nối ở mục 04 rồi bấm Tính toán, hoặc chọn “Giữ giá trị ở mục 04” ở trên để tìm lại tiết diện nhẹ nhất với đoạn nối đã sửa.', 'Use puts the sections and laps into part 04. You can then edit the laps there and calculate again, or choose “Keep the values of part 04” above to find the lightest sections for the edited laps.') }}</p>
        <p class="hint"><template v-if="currentWeight">{{ m('Phương án đang nhập nặng', 'The entered arrangement weighs') }} {{ f(currentWeight, 1) }} kg. </template>{{ result.stopped ? m('Đã dừng sớm nên có thể còn phương án nhẹ hơn.', 'Stopped early, so a lighter arrangement may exist.') : m('Đây là phương án nhẹ nhất tìm được bằng cách giảm dần chiều dày và đoạn nối (bước 50 mm); không phải chứng minh là tối ưu tuyệt đối. Loại nặng hơn hẳn được bỏ qua sớm.', 'These are the lightest arrangements found by reducing thickness and laps step by step (50 mm steps); this is not a proof of the absolute optimum. Clearly heavier shapes are dropped early.') }}</p>
        <div class="unchecked"><strong>{{ m('Phương án chưa xét:', 'Not considered:') }}</strong><ul><li v-for="id in uncheckedItems(form.selfWeightAcross || form.loadItems.some(l => l.angle % 180) ? { weakAnalysis: true } : null, form)" :key="id">{{ uncheckedText(id, locale === 'vi') }}</li></ul></div>
      </template>
    </template>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.options{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}.shapes{margin-top:10px}summary{cursor:pointer;font-size:15px}td small{display:block;color:var(--muted-ink)}.best{background:#eaf3ee}
.unchecked{margin:12px 0 0;padding:10px 14px;border-left:3px solid #b0673a;font-size:15px;line-height:1.6}.unchecked ul{margin:4px 0 0;padding-left:20px}
</style>
