<script setup>
import RatioRing from './RatioRing.vue'
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { reasonText } from '../cfs/reasons.js'
import { applyArrangement, buildSection, defaultSearch, enteredState, grossProperties, searchArguments, sectionFamilies, sectionTypes, uncheckedItems, uncheckedText, overhangLengths } from '../cfs/beam-form.js'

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
let before = null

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
  before = enteredState(props.form)
  worker.postMessage(searchArguments(props.form, props.sections, props.method, options))
}
/** Stopping keeps the best arrangement found so far. */
function halt() {
  const best = progress.value?.best
  stop()
  result.value = best ? { status: 'COMPUTED', selected: best, options: [best], stopped: true } : null
}
function use(option) { applyArrangement(props.form, option, props.sections, before); emit('applied') }

/** What searchBeam in cold-formed/optimise.mjs does, for the options in view. Keep in step with it. */
const principle = computed(() => {
  const search = lapped.value && !options.keepLaps
  return [
    m('Chia thư viện thành từng loại cùng dạng, chiều cao và bề rộng cánh, chỉ khác chiều dày. Trong một phương án, mọi nhịp dùng cùng một loại; chiều dày có thể khác nhau. Loại nhẹ được thử trước.', 'The library is split into shapes: same type, depth and flange widths, differing only in thickness. All spans of an arrangement use one shape; their thicknesses may differ. Light shapes are tried first.'),
    m(`Với mỗi loại, bắt đầu từ chiều dày nhỏ nhất${search ? ' và lần lượt với đoạn nối ngắn nhất, trung bình, dài nhất' : ''}. Nếu không đạt, tăng một cấp chiều dày ở nhịp có tỉ số lớn nhất rồi tính lại, đến khi mọi kiểm tra đều đạt. Nhịp đó đã dày nhất thì tăng các nhịp còn lại. Vẫn không đạt thì thử một chiều dày cho cả dầm, lần lượt từng cấp.`, `For each shape, start from the smallest thickness${search ? ', with the shortest, middle and longest laps in turn' : ''}. If it fails, the span with the largest ratio goes up one thickness and the beam is calculated again, until every check passes. When that span is already at the thickest, the others go up. If it still fails, each thickness is tried for the whole beam.`),
    m(`Khi đã đạt, thử bớt thép: giảm chiều dày từng nhịp, đổi chiều dày giữa hai nhịp cạnh nhau${search ? ', rút ngắn đoạn nối (bước 50 mm), hoặc giảm chiều dày kèm kéo dài đoạn nối' : ''}. Chỉ giữ thay đổi vừa nhẹ hơn vừa đạt mọi kiểm tra. Dừng khi không còn thay đổi nào như vậy.`, `Once it passes, steel is removed: a thinner section in a span, thickness traded between neighbouring spans${search ? ', shorter laps (50 mm steps), or a thinner section with longer laps' : ''}. A change is kept only if it is lighter and passes every check. The search stops when no such change is left.`),
    m(`Mỗi lần thử đều tính lại nội lực cả dầm, vì chiều dày${lapped.value ? ' và đoạn nối' : ''} làm thay đổi độ cứng và sự phân phối mô men, rồi kiểm tra theo AISI S100 với mọi tổ hợp ${props.method} và độ võng.`, `Every trial analyses the whole beam again, since thickness${lapped.value ? ' and laps change' : ' changes'} the stiffness and the moment distribution, then checks it to AISI S100 for all ${props.method} combinations and deflection.`),
    m('Bảng kết quả liệt kê phương án nhẹ nhất tìm được của từng loại, xếp theo khối lượng. Loại đang thử nặng hơn phương án tốt nhất từ 15 % trở lên thì được bỏ qua.', 'The result table lists the lightest arrangement found for each shape, by mass. A shape is dropped once its trial is 15 % or more heavier than the best arrangement.'),
    m(`Phương án đang nhập ở mục 04 cũng luôn được kiểm tra, kể cả khi tiết diện chưa lưu vào thư viện hoặc nằm ngoài các loại đã chọn; nó có trong bảng khi đạt và nhẹ hơn các phương án tìm được.${search ? ' Nếu không có phương án nào đạt với đoạn nối trong giới hạn ở trên, đoạn nối đang nhập được thử với mọi loại.' : ''}`, `The arrangement entered in part 04 is always checked too, even when its section is not saved to the library or is outside the chosen shapes; it is listed when it passes and is lighter than what was found.${search ? ' If nothing passes with laps within the limits above, the entered laps are tried with every shape.' : ''}`),
  ]
})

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
    <details class="principle" open><summary>{{ m('Note: nguyên lý tối ưu', 'Note: how the optimiser works') }}</summary>
      <p><strong>{{ m('Khối lượng = Σ A × 7850 kg/m³ × (chiều dài nhịp + đoạn nối + công xôn)', 'Mass = Σ A × 7850 kg/m³ × (span length + laps + overhang)') }}</strong></p>
      <ol><li v-for="(step, i) in principle" :key="i">{{ step }}</li></ol>
      <p>{{ m('Giới hạn: đây là cách tìm từng bước, không thử hết mọi tổ hợp chiều dày của các nhịp, nên không bảo đảm nhẹ nhất tuyệt đối. Khối lượng chưa gồm bu lông, bản đỡ, hệ giằng và hao hụt khi cắt.', 'Limits: this is a step-by-step search that does not try every combination of span thicknesses, so the absolute minimum is not guaranteed. The mass leaves out bolts, cleats, bracing and cutting waste.') }}</p></details>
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
      <p v-if="result.status !== 'COMPUTED'" class="alert">{{ result.status === 'NO_SOLUTION' ? m('Không có phương án nào trong thư viện đạt mọi kiểm tra.', 'No library arrangement passes every check.') : m('Chưa tìm được.', 'The search did not finish.') }} <small v-if="result.reason && !result.reason.startsWith('no arrangement')">{{ reasonText(result.reason, locale === 'vi') }}</small>
        <template v-if="result.closest"><br>{{ result.closest.source === 'ENTERED' ? m('Gần đạt nhất là phương án đang nhập:', 'Closest is the entered arrangement:') : m('Gần đạt nhất:', 'Closest:') }} <template v-for="(g, i) in sectionsOf(result.closest)" :key="g.value">{{ i ? '; ' : '' }}{{ m('nhịp', 'span') }} {{ g.at }} {{ g.value }}</template><template v-if="lapped">; {{ m('nối mỗi bên (mm)', 'lap each side (mm)') }} <template v-for="(g, i) in lapsOf(result.closest)" :key="g.value">{{ i ? '; ' : '' }}{{ m('gối', 'support') }} {{ g.at }}: {{ g.value }}</template></template>. {{ m('Tỉ số lớn nhất', 'Largest ratio') }} <RatioRing :ratio="result.closest.maxRatio" :text="f(result.closest.maxRatio, 3)" /> ({{ checkNames[result.closest.governing.check] }}).</template></p>
      <template v-else>
        <div class="table-wrap"><table><thead><tr><th>{{ m('Tiết diện theo nhịp', 'Sections by span') }}</th><th v-if="lapped">{{ m('Nối mỗi bên (mm)', 'Lap each side (mm)') }}</th><th>{{ m('Khối lượng (kg)', 'Mass (kg)') }}</th><th>{{ m('Tỉ số lớn nhất', 'Largest ratio') }}</th><th></th></tr></thead><tbody>
          <tr v-for="(o, i) in result.options" :key="o.family" :class="{ best: i === 0 }"><td><div v-for="g in sectionsOf(o)" :key="g.value">{{ m('Nhịp', 'Span') }} {{ g.at }}: <strong>{{ g.value }}</strong></div><small v-if="o.source === 'ENTERED'">{{ m('Phương án đang nhập', 'Entered arrangement') }}</small><small v-if="o.source === 'ENTERED_LAPS'">{{ m('Dùng đoạn nối đang nhập, ngoài giới hạn ở trên', 'With the entered laps, outside the limits above') }}</small></td>
            <td v-if="lapped"><div v-for="g in lapsOf(o)" :key="g.value">{{ m('Gối', 'Support') }} {{ g.at }}: {{ g.value }}</div></td><td>{{ f(mass(o), 1) }}</td><td><RatioRing :ratio="o.maxRatio" :text="f(o.maxRatio, 3)" /><small>{{ checkNames[o.governing.check] }}</small></td><td><button type="button" :class="{ primary: i === 0 }" @click="use(o)">{{ m('Dùng', 'Use') }}</button></td></tr></tbody></table></div>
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
.principle{margin:12px 0;padding:10px 14px;border-left:3px solid #35608f;background:var(--workspace-bg);font-size:15px;line-height:1.6}.principle summary{font-weight:700}.principle p{margin:8px 0 0}.principle ol{margin:8px 0 0;padding-left:22px}.principle li+li{margin-top:4px}
.unchecked{margin:12px 0 0;padding:10px 14px;border-left:3px solid #b0673a;font-size:15px;line-height:1.6}.unchecked ul{margin:4px 0 0;padding-left:20px}
</style>
