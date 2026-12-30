<script setup>
import { computed, ref } from 'vue'
import CfsFigure from './CfsFigure.vue'
import { CASES, UNIT_WEIGHT, bracePositions, buildSection, caseName, combinationName, grossProperties, hasLoadAcross, newLoad, toggleCase } from '../cfs/beam-form.js'
import { formGeometry, loadFigure, loadRows } from '../cfs/beam-figures.js'

const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true }, sections: { type: Array, required: true }, f: { type: Function, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const title = id => caseName(id, props.locale === 'vi')
const chosen = ref('D')
const current = computed(() => (props.form.cases.includes(chosen.value) ? chosen.value : 'D'))
const rows = computed(() => props.form.loadItems.map((load, index) => ({ load, index })).filter(r => r.load.case === current.value))
const points = computed(() => rows.value.some(r => r.load.type === 'POINT'))
const total = computed(() => props.form.spans.reduce((a, b) => a + (Number(b) || 0), 0))
const types = computed(() => [['UNIFORM', m('Phân bố đều', 'Uniform')], ['LINEAR', m('Phân bố tuyến tính', 'Linear')], ['POINT', m('Tập trung', 'Point')]])
const number = event => (event.target.value === '' ? null : Number(event.target.value))

function toggle(id) { toggleCase(props.form, id); chosen.value = props.form.cases.includes(id) ? id : 'D' }
function add(type) { props.form.loadItems.push(newLoad(current.value, type === 'POINT' ? 1 : 0.5, { type, ...(type === 'POINT' && { x1: Number(props.form.spans[0]) / 2 }) })) }
function changeType(load, type) { load.type = type; if (type === 'POINT' && load.x1 === null) load.x1 = Number(props.form.spans[0]) / 2; if (type === 'LINEAR' && !Number.isFinite(load.w2)) load.w2 = load.w }
function duplicate(row) { props.form.loadItems.splice(row.index + 1, 0, { ...row.load }) }
function changeDirection(load, value) { load.angle = value === 'OTHER' ? 30 : Number(value) }

// ---- diagram ----
const view = ref('CASE')
const combination = ref(0)
const own = computed(() => props.form.spans.map((_, i) => {
  const wanted = props.form.spanSections[i]
  const section = buildSection({ ...(wanted ? props.sections.find(r => r.name === wanted)?.section : props.form.section) })
  return section.status === 'COMPUTED' ? grossProperties(section).A * UNIT_WEIGHT : 0
}))
const figure = computed(() => {
  const { form } = props
  const geometry = formGeometry(form)
  if (!geometry) return null
  const c = form.combinations[combination.value]
  const { method, ...factors } = c ?? {}
  const wanted = view.value === 'COMBINATION'
    ? [{ name: c ? `${method === 'deflection' ? m('Độ võng', 'Deflection') : method}: ${combinationName(c)}` : '', factors }]
    : (view.value === 'ALL' ? form.cases : [current.value]).map(id => ({ name: title(id), factors: { [id]: 1 } }))
  const directions = hasLoadAcross(form) ? ['WEB', 'ACROSS'] : ['WEB']
  let list = wanted.flatMap(w => directions.map(direction => ({ ...loadRows({ form, factors: w.factors, direction, own: own.value }), direction, name: w.name + (direction === 'ACROSS' ? `, ${m('ngang bản bụng', 'across the web')}` : '') })))
  // Empty rows only take space, except when nothing at all is drawn.
  const filled = list.filter(r => r.parts.length || r.points.length)
  list = filled.length ? filled : list.slice(0, 1)
  const braces = [form.topBrace, form.bottomBrace].includes('POINTS') ? bracePositions(form).filter(Number.isFinite) : []
  return loadFigure({ geometry, rows: list.map(r => ({ ...r, empty: m('chưa có tải', 'no load') })), braces, dimensions: true, n: (v, d) => props.f(v, d), title: m('Tải phân bố kN/m, tải tập trung kN, chiều dài mm. Mũi tên chỉ chiều tác dụng; D gồm trọng lượng bản thân nếu có chọn.', 'Line loads in kN/m, point loads in kN, lengths in mm. Arrows show the direction of action; D includes self weight when selected.') })
})
</script>

<template>
  <section id="cfs-loads" class="panel"><h3>05 · {{ m('Tải trọng', 'Loads') }}</h3>
    <h4 id="cfs-patterns">{{ m('Trường hợp tải trọng', 'Load patterns') }}</h4>
    <div class="patterns">
      <ul class="cases" :aria-label="m('Các trường hợp tải trọng', 'Load patterns')"><li v-for="id in CASES" :key="id" :class="{ active: current === id, off: !form.cases.includes(id) }">
        <input type="checkbox" :checked="form.cases.includes(id)" :disabled="id === 'D'" :aria-label="`${m('Dùng', 'Use')} ${title(id)}`" @change="toggle(id)">
        <button type="button" :disabled="!form.cases.includes(id)" :aria-pressed="current === id" @click="chosen = id">{{ title(id) }}<small v-if="form.loadItems.some(l => l.case === id)">{{ form.loadItems.filter(l => l.case === id).length }}</small></button></li></ul>
      <div class="loads">
        <p class="now"><strong>{{ title(current) }}</strong></p>
        <template v-if="current === 'D'"><label class="check"><input v-model="form.selfWeight" type="checkbox">{{ m('Tự cộng trọng lượng bản thân', 'Add self weight') }}</label>
          <label v-if="form.selfWeight" class="check"><input v-model="form.selfWeightAcross" type="checkbox">{{ m('Trọng lượng bản thân tác dụng ngang bản bụng (dầm tường)', 'Self weight acts across the web (wall girts)') }}</label></template>
        <div v-if="rows.length" class="table-wrap"><table><thead><tr><th>{{ m('Dạng', 'Type') }}</th><th>{{ m('Hướng', 'Direction') }}</th><th>{{ m('Từ (mm)', 'From (mm)') }}</th><th>{{ m('Đến (mm)', 'To (mm)') }}</th><th>{{ m('Đầu', 'Start') }}</th><th>{{ m('Cuối', 'End') }}</th><th v-if="points">{{ m('Tựa N (mm)', 'Bearing N (mm)') }}</th><th></th></tr></thead><tbody>
          <tr v-for="(r, i) in rows" :key="r.index">
            <td><select :value="r.load.type" :aria-label="`${m('Dạng tải', 'Load type')} ${i + 1}`" @change="changeType(r.load, $event.target.value)"><option v-for="[id, text] in types" :key="id" :value="id">{{ text }}</option></select></td>
            <td><div class="direction"><select :value="[0, 90].includes(r.load.angle) ? r.load.angle : 'OTHER'" :aria-label="`${m('Hướng tải', 'Load direction')} ${i + 1}`" @change="changeDirection(r.load, $event.target.value)"><option :value="0">{{ m('Theo bản bụng ↓', 'Along the web ↓') }}</option><option :value="90">{{ m('Ngang bản bụng →', 'Across the web →') }}</option><option value="OTHER">{{ m('Góc khác (°)', 'Other angle (°)') }}</option></select><input v-if="![0, 90].includes(r.load.angle)" v-model.number="r.load.angle" type="number" step="any" :aria-label="`${m('Góc tải', 'Load angle')} ${i + 1}`"></div></td>
            <td><input :value="r.load.x1" type="number" min="0" step="any" :placeholder="r.load.type === 'POINT' ? '' : '0'" :aria-label="`${m('Tải', 'Load')} ${i + 1}, ${m('từ', 'from')}`" @input="r.load.x1 = number($event)"></td>
            <td><input v-if="r.load.type !== 'POINT'" :value="r.load.x2" type="number" min="0" step="any" :placeholder="f(total, 0)" :aria-label="`${m('Tải', 'Load')} ${i + 1}, ${m('đến', 'to')}`" @input="r.load.x2 = number($event)"></td>
            <td><input v-model.number="r.load.w" type="number" step="any" :aria-label="`${m('Tải', 'Load')} ${i + 1}, ${m('giá trị đầu', 'start value')}`"></td>
            <td><input v-if="r.load.type === 'LINEAR'" v-model.number="r.load.w2" type="number" step="any" :aria-label="`${m('Tải', 'Load')} ${i + 1}, ${m('giá trị cuối', 'end value')}`"><span v-else>{{ r.load.type === 'POINT' ? 'kN' : 'kN/m' }}</span></td>
            <td v-if="points"><input v-if="r.load.type === 'POINT'" :value="r.load.bearing" type="number" min="19" step="any" :placeholder="m('vào bụng', 'to web')" :aria-label="`${m('Tải', 'Load')} ${i + 1}, ${m('bề rộng tựa', 'bearing length')}`" @input="r.load.bearing = number($event)"></td>
            <td class="row-tools"><button type="button" :aria-label="m('Nhân đôi tải', 'Duplicate load')" :title="m('Nhân đôi', 'Duplicate')" @click="duplicate(r)">⧉</button><button type="button" class="remove" :aria-label="m('Xóa tải', 'Delete load')" @click="form.loadItems.splice(r.index, 1)">×</button></td></tr></tbody></table></div>
        <p v-else class="hint">{{ m('Chưa có tải trong trường hợp này.', 'This load pattern has no loads yet.') }}</p>
        <div class="choices"><button v-for="[id, text] in types" :key="id" type="button" @click="add(id)">+ {{ text }}</button></div>
        <p v-if="points" class="hint">{{ m('Tựa N là chiều dài tải tập trung ép lên cánh, dùng để kiểm tra bẹp bụng (không kể có bắt vít). Để trống nếu tải truyền qua liên kết vào bản bụng.', 'Bearing N is the length over which the point load presses on the flange, used for web crippling (taken as not fastened). Leave it empty when the load is connected to the web.') }}</p>
        <p class="hint">{{ m('Để trống Từ và Đến là tác dụng trên toàn dầm. Vị trí tính từ đầu trái dầm. Tải dương hướng xuống hoặc sang phải trên hình tiết diện; gió bốc nhập số âm.', 'Leave From and To empty to load the whole beam. Positions are measured from the left end. Positive loads act down, or to the right in the section sketch; enter uplift as negative.') }}</p>
      </div>
    </div>
    <div v-if="hasLoadAcross(form)" class="fields wide-fields"><label>{{ m('Gối theo phương ngang bản bụng', 'Lateral supports across the web') }}<select v-model="form.weakSupports"><option value="BRACES">{{ m('Gối chính và các điểm giằng (ty giằng phải truyền tải vào kết cấu)', 'Main supports and brace points (sag rods must carry the load to the structure)') }}</option><option value="SUPPORTS">{{ m('Chỉ gối chính', 'Main supports only') }}</option></select></label></div>

    <h4 id="cfs-load-diagram">{{ m('Sơ đồ tải trọng', 'Load diagram') }}</h4>
    <div class="line"><div class="choices"><button v-for="[id, text] in [['CASE', title(current)], ['ALL', m('Mọi trường hợp', 'All load patterns')], ['COMBINATION', m('Theo tổ hợp', 'By combination')]]" :key="id" type="button" :class="{ active: view === id }" :aria-pressed="view === id" @click="view = id">{{ text }}</button></div>
      <label v-if="view === 'COMBINATION'">{{ m('Tổ hợp', 'Combination') }}<select v-model.number="combination"><option v-for="(c, i) in form.combinations" :key="i" :value="i">{{ c.method === 'deflection' ? m('Độ võng', 'Deflection') : c.method }}: {{ combinationName(c) }}</option></select></label></div>
    <CfsFigure v-if="figure" :figure="figure" />

    <h4 id="cfs-combinations">{{ m('Tổ hợp tải trọng', 'Load combinations') }}</h4>
    <div class="table-wrap"><table><thead><tr><th>{{ m('Nhóm', 'Group') }}</th><th v-for="k in form.cases" :key="k">{{ k }}</th><th></th></tr></thead><tbody><tr v-for="(c, i) in form.combinations" :key="i">
      <td><select v-model="c.method" :aria-label="m('Nhóm tổ hợp', 'Combination group')"><option>LRFD</option><option>ASD</option><option value="deflection">{{ m('Độ võng', 'Deflection') }}</option></select></td><td v-for="k in form.cases" :key="k"><input v-model.number="c[k]" type="number" step="any" :aria-label="`${combinationName(c)}, ${k}`"></td><td><button type="button" class="remove" :aria-label="m('Xóa tổ hợp', 'Delete combination')" @click="form.combinations.splice(i, 1)">×</button></td></tr></tbody></table></div>
    <button type="button" @click="form.combinations.push({ method: 'LRFD', ...Object.fromEntries(form.cases.map(k => [k, k === 'D' ? 1 : 0])) })">{{ m('Thêm tổ hợp', 'Add combination') }}</button>
    <p class="hint">{{ m('Tổ hợp có sẵn chỉ là giá trị khởi đầu, W ở mức cường độ. Hãy sửa theo tiêu chuẩn tải trọng của dự án.', 'The preset combinations are a starting set with strength-level W. Edit them to the project loading code.') }}</p>
    <div class="fields"><label>{{ m('Giới hạn võng L /', 'Deflection limit L /') }}<input v-model.number="form.deflectionLimit" type="number" min="1" step="any"></label></div>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.cases{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 14px;padding:6px;border:1px solid var(--surface-border);border-radius:8px;list-style:none}
.cases li{display:flex;align-items:center;gap:4px;padding:2px 4px 2px 8px;border-radius:6px}.cases li.active{background:#dfe9f2}.cases li.off{opacity:.6}.cases input{width:auto;flex:none}
.cases button{display:flex;flex:1;justify-content:space-between;gap:8px;padding:8px 4px;border:0!important;background:transparent;text-align:left;white-space:nowrap}.cases small{color:var(--muted-ink);font-size:13px}.now{margin:4px 0 8px;font-size:16px}
td select{min-width:172px}.direction{display:flex;gap:6px}.direction input{width:76px}.row-tools{white-space:nowrap}.row-tools button{margin-left:4px;padding:8px 11px}
</style>
