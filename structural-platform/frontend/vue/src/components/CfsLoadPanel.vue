<script setup>
import { computed, ref } from 'vue'
import CfsFigure from './CfsFigure.vue'
import { CASES, UNIT_WEIGHT, bracePositions, buildSection, caseName, combinationName, grossProperties, hasLoadAcross, newLoad, toggleCase } from '../cfs/beam-form.js'
import { EDITIONS, asceCombinations, isPreset, unusedLoads } from '../cfs/load-combinations.js'
import { PURLIN_LIMITS, limitName, sourceName } from '../cfs/deflection-limits.js'
import { formGeometry, loadFigure, loadRows } from '../cfs/beam-figures.js'

const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true }, sections: { type: Array, required: true }, f: { type: Function, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const title = id => caseName(id, props.locale === 'vi')
/** Every load case with its loads; index is the place in form.loadItems. */
const groups = computed(() => CASES.map(id => ({ id, used: props.form.cases.includes(id), rows: props.form.loadItems.map((load, index) => ({ load, index })).filter(r => r.load.case === id) })))
const points = computed(() => props.form.loadItems.some(l => l.type === 'POINT'))
const unused = computed(() => unusedLoads(props.form))
const preset = computed(() => isPreset(props.form))
const total = computed(() => props.form.spans.reduce((a, b) => a + (Number(b) || 0), 0))
const types = computed(() => [['UNIFORM', m('Phân bố đều', 'Uniform')], ['LINEAR', m('Phân bố tuyến tính', 'Linear')], ['POINT', m('Tập trung', 'Point')]])
const number = event => (event.target.value === '' ? null : Number(event.target.value))

function toggle(id) {
  const n = props.form.loadItems.filter(l => l.case === id).length
  if (props.form.cases.includes(id) && n && !window.confirm(m(`Bỏ ${title(id)} sẽ xóa ${n} tải đã nhập. Tiếp tục?`, `Removing ${title(id)} deletes its ${n} loads. Continue?`))) return false
  toggleCase(props.form, id)
  return true
}
/** The checkbox keeps its state when the user declines. */
function check(id, event) { if (!toggle(id)) event.target.checked = true }
function add(id, type) {
  if (!props.form.cases.includes(id)) toggleCase(props.form, id)
  props.form.loadItems.push(newLoad(id, type === 'POINT' ? 1 : 0.5, { type, ...(type === 'POINT' && { x1: Number(props.form.spans[0]) / 2 }) }))
}
/** Builds the combinations of an edition; edited ones are replaced only after a question. */
function generate(code) {
  if (!preset.value && !window.confirm(m(`Thay toàn bộ tổ hợp hiện có bằng tổ hợp ASCE ${code}?`, `Replace all current combinations with those of ASCE ${code}?`))) return false
  props.form.combinationCode = code
  props.form.combinations = asceCombinations(props.form.cases, code)
  return true
}
/** The list keeps its value when the user declines. */
function chooseEdition(event) { if (!generate(event.target.value)) event.target.value = props.form.combinationCode }
function changeType(load, type) { load.type = type; if (type === 'POINT' && load.x1 === null) load.x1 = Number(props.form.spans[0]) / 2; if (type === 'LINEAR' && !Number.isFinite(load.w2)) load.w2 = load.w }
function duplicate(row) { props.form.loadItems.splice(row.index + 1, 0, { ...row.load }) }
function changeDirection(load, value) { load.angle = value === 'OTHER' ? 30 : Number(value) }

// ---- diagram ----
/** Load patterns that hold a load; D also when only self weight acts. */
const assigned = computed(() => props.form.cases.filter(id => props.form.loadItems.some(l => l.case === id) || (id === 'D' && props.form.selfWeight)))
const view = ref('ALL') // 'ALL', 'COMBINATION' or a load case
const shown = computed(() => (view.value === 'ALL' || view.value === 'COMBINATION' || assigned.value.includes(view.value) ? view.value : 'ALL'))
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
  const wanted = shown.value === 'COMBINATION'
    ? [{ name: c ? `${method === 'deflection' ? m('Độ võng', 'Deflection') : method}: ${combinationName(c)}` : '', factors }]
    : (shown.value === 'ALL' ? form.cases : [shown.value]).map(id => ({ name: title(id), factors: { [id]: 1 } }))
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
    <h4 id="cfs-patterns">Load Pattern</h4>
    <p class="hint">{{ m('Nhập tải cho từng Load Pattern bằng các nút bên phải tên. Để trống Từ và Đến là tác dụng trên toàn dầm; vị trí tính từ đầu trái dầm. Tải dương hướng xuống hoặc sang phải trên hình tiết diện; gió bốc nhập số âm.', 'Add loads to a load pattern with the buttons next to its name. Leave From and To empty to load the whole beam; positions are measured from the left end. Positive loads act down, or to the right in the section sketch; enter uplift as negative.') }}</p>
    <div class="table-wrap"><table class="loads"><thead><tr><th>{{ m('Dạng', 'Type') }}</th><th>{{ m('Hướng', 'Direction') }}</th><th>{{ m('Từ (mm)', 'From (mm)') }}</th><th>{{ m('Đến (mm)', 'To (mm)') }}</th><th>{{ m('Đầu', 'Start') }}</th><th>{{ m('Cuối', 'End') }}</th><th v-if="points">{{ m('Tựa N (mm)', 'Bearing N (mm)') }}</th><th></th></tr></thead>
      <tbody v-for="g in groups" :key="g.id">
        <tr class="case" :class="{ off: !g.used }"><th :colspan="points ? 8 : 7" scope="rowgroup"><div>
          <label><input type="checkbox" :checked="g.used" :disabled="g.id === 'D'" @change="check(g.id, $event)">{{ title(g.id) }}</label>
          <span class="add"><button v-for="[id, text] in types" :key="id" type="button" :aria-label="`${m('Thêm vào', 'Add to')} ${title(g.id)}: ${text}`" @click="add(g.id, id)">+ {{ text }}</button></span></div></th></tr>
        <tr v-if="g.id === 'D'" class="own"><td :colspan="points ? 8 : 7"><label class="check"><input v-model="form.selfWeight" type="checkbox">{{ m('Tự cộng trọng lượng bản thân', 'Add self weight') }}</label>
          <label v-if="form.selfWeight" class="check"><input v-model="form.selfWeightAcross" type="checkbox">{{ m('Trọng lượng bản thân tác dụng ngang bản bụng (dầm tường)', 'Self weight acts across the web (wall girts)') }}</label></td></tr>
          <tr v-for="(r, i) in g.rows" :key="r.index">
            <td><select :value="r.load.type" :aria-label="`${m('Dạng tải', 'Load type')} ${g.id} ${i + 1}`" @change="changeType(r.load, $event.target.value)"><option v-for="[id, text] in types" :key="id" :value="id">{{ text }}</option></select></td>
            <td><div class="direction"><select :value="[0, 90].includes(r.load.angle) ? r.load.angle : 'OTHER'" :aria-label="`${m('Hướng tải', 'Load direction')} ${g.id} ${i + 1}`" @change="changeDirection(r.load, $event.target.value)"><option :value="0">{{ m('Theo bản bụng ↓', 'Along the web ↓') }}</option><option :value="90">{{ m('Ngang bản bụng →', 'Across the web →') }}</option><option value="OTHER">{{ m('Góc khác (°)', 'Other angle (°)') }}</option></select><input v-if="![0, 90].includes(r.load.angle)" v-model.number="r.load.angle" type="number" step="any" :aria-label="`${m('Góc tải', 'Load angle')} ${g.id} ${i + 1}`"></div></td>
            <td><input :value="r.load.x1" type="number" min="0" step="any" :placeholder="r.load.type === 'POINT' ? '' : '0'" :aria-label="`${m('Tải', 'Load')} ${g.id} ${i + 1}, ${m('từ', 'from')}`" @input="r.load.x1 = number($event)"></td>
            <td><input v-if="r.load.type !== 'POINT'" :value="r.load.x2" type="number" min="0" step="any" :placeholder="f(total, 0)" :aria-label="`${m('Tải', 'Load')} ${g.id} ${i + 1}, ${m('đến', 'to')}`" @input="r.load.x2 = number($event)"></td>
            <td><input v-model.number="r.load.w" type="number" step="any" :aria-label="`${m('Tải', 'Load')} ${g.id} ${i + 1}, ${m('giá trị đầu', 'start value')}`"></td>
            <td><input v-if="r.load.type === 'LINEAR'" v-model.number="r.load.w2" type="number" step="any" :aria-label="`${m('Tải', 'Load')} ${g.id} ${i + 1}, ${m('giá trị cuối', 'end value')}`"><span v-else>{{ r.load.type === 'POINT' ? 'kN' : 'kN/m' }}</span></td>
            <td v-if="points"><input v-if="r.load.type === 'POINT'" :value="r.load.bearing" type="number" min="19" step="any" :placeholder="m('vào bụng', 'to web')" :aria-label="`${m('Tải', 'Load')} ${g.id} ${i + 1}, ${m('bề rộng tựa', 'bearing length')}`" @input="r.load.bearing = number($event)"></td>
            <td class="row-tools"><button type="button" :aria-label="m('Nhân đôi tải', 'Duplicate load')" :title="m('Nhân đôi', 'Duplicate')" @click="duplicate(r)">⧉</button><button type="button" class="remove" :aria-label="m('Xóa tải', 'Delete load')" @click="form.loadItems.splice(r.index, 1)">×</button></td></tr></tbody></table></div>
    <p v-if="points" class="hint">{{ m('Tựa N là chiều dài tải tập trung ép lên cánh, dùng để kiểm tra bẹp bụng (không kể có bắt vít). Để trống nếu tải truyền qua liên kết vào bản bụng.', 'Bearing N is the length over which the point load presses on the flange, used for web crippling (taken as not fastened). Leave it empty when the load is connected to the web.') }}</p>
    <div v-if="hasLoadAcross(form)" class="fields wide-fields"><label>{{ m('Gối theo phương ngang bản bụng', 'Lateral supports across the web') }}<select v-model="form.weakSupports"><option value="BRACES">{{ m('Gối chính và các điểm giằng (ty giằng phải truyền tải vào kết cấu)', 'Main supports and brace points (sag rods must carry the load to the structure)') }}</option><option value="SUPPORTS">{{ m('Chỉ gối chính', 'Main supports only') }}</option></select></label></div>

    <h4 id="cfs-load-diagram">{{ m('Sơ đồ tải trọng', 'Load diagram') }}</h4>
    <div class="line diagram"><select :value="assigned.includes(shown) ? shown : ''" :class="{ active: assigned.includes(shown) }" :aria-label="m('Sơ đồ của Load Pattern', 'Diagram of load pattern')" @change="view = $event.target.value"><option value="" disabled>{{ m('Chọn Load Pattern', 'Choose a load pattern') }}</option><option v-for="id in assigned" :key="id" :value="id">{{ title(id) }}</option></select>
      <div class="choices"><button v-for="[id, text] in [['ALL', m('Mọi Load Pattern', 'All load patterns')], ['COMBINATION', m('Theo tổ hợp', 'By combination')]]" :key="id" type="button" :class="{ active: shown === id }" :aria-pressed="shown === id" @click="view = id">{{ text }}</button></div>
      <label v-if="shown === 'COMBINATION'">{{ m('Tổ hợp', 'Combination') }}<select v-model.number="combination"><option v-for="(c, i) in form.combinations" :key="i" :value="i">{{ c.method === 'deflection' ? m('Độ võng', 'Deflection') : c.method }}: {{ combinationName(c) }}</option></select></label></div>
    <CfsFigure v-if="figure" :figure="figure" />

    <h4 id="cfs-combinations">{{ m('Tổ hợp tải trọng', 'Load combinations') }}</h4>
    <div class="line"><label class="short">{{ m('Tiêu chuẩn tổ hợp', 'Combination standard') }}<select :value="form.combinationCode" @change="chooseEdition"><option v-for="(_, code) in EDITIONS" :key="code" :value="code">ASCE {{ code }}</option></select></label>
      <button type="button" :disabled="preset" @click="generate(form.combinationCode)">{{ m('Tạo lại tổ hợp', 'Generate again') }}</button></div>
    <p class="hint">{{ preset ? m(`Đang dùng tổ hợp cơ bản ASCE ${form.combinationCode}: LRFD mục ${EDITIONS[form.combinationCode].clauses.LRFD}; ASD mục ${EDITIONS[form.combinationCode].clauses.ASD}. Tự cập nhật khi thêm Load Pattern.`, `Using the basic combinations of ASCE ${form.combinationCode}: LRFD section ${EDITIONS[form.combinationCode].clauses.LRFD}; ASD section ${EDITIONS[form.combinationCode].clauses.ASD}. They follow the load patterns.`) : m('Tổ hợp đã được sửa hoặc nhập từ tệp, nên không tự cập nhật.', 'The combinations were edited or imported, so they are not updated automatically.') }}</p>
    <p v-if="form.cases.includes('S') && form.combinationCode === '7-22'" class="hint">{{ m('ASCE 7-22: tuyết S phải là giá trị mức cường độ của 7-22, không dùng giá trị tuyết của 7-10 hoặc 7-16.', 'ASCE 7-22: S must be the strength-level snow load of 7-22, not a value from 7-10 or 7-16.') }}</p>
    <p v-for="u in unused" :key="u.case" class="alert" role="alert">{{ m(`${title(u.case)} đã nhập nhưng hệ số bằng 0 trong mọi tổ hợp ${u.methods.join(', ')}, nên chưa được tính.`, `${title(u.case)} is entered but has a zero factor in every ${u.methods.join(', ')} combination, so it is not used.`) }}</p>
    <div class="table-wrap"><table><thead><tr><th>{{ m('Nhóm', 'Group') }}</th><th v-for="k in form.cases" :key="k">{{ k }}</th><th></th></tr></thead><tbody><tr v-for="(c, i) in form.combinations" :key="i">
      <td><select v-model="c.method" :aria-label="m('Nhóm tổ hợp', 'Combination group')"><option>LRFD</option><option>ASD</option><option value="deflection">{{ m('Độ võng', 'Deflection') }}</option></select></td><td v-for="k in form.cases" :key="k"><input v-model.number="c[k]" type="number" step="any" :aria-label="`${combinationName(c)}, ${k}`"></td><td><button type="button" class="remove" :aria-label="m('Xóa tổ hợp', 'Delete combination')" @click="form.combinations.splice(i, 1)">×</button></td></tr></tbody></table></div>
    <button type="button" @click="form.combinations.push({ method: 'LRFD', ...Object.fromEntries(form.cases.map(k => [k, k === 'D' ? 1 : 0])) })">{{ m('Thêm tổ hợp', 'Add combination') }}</button>
    <p class="hint">{{ m('W và E ở mức cường độ; E xét cả hai chiều và phải gồm sẵn phần đứng 0,2·SDS·D cùng hệ số ρ nếu có; W theo dấu đã nhập. P không có trong ASCE 7, lấy hệ số như L. Hệ số L đi cùng gió, động đất hoặc tải mái là 1,0; sửa thành 0,5 nếu tiêu chuẩn cho phép.', 'W and E are strength-level; E acts either way and must already include the vertical part 0.2·SDS·D and the factor ρ where they apply; W keeps the sign entered. P is not in ASCE 7 and takes the factors of L. The factor of L next to wind, earthquake or roof loads is 1.0; change it to 0.5 where the standard permits.') }}</p>
    <div class="fields"><label>{{ m('Giới hạn võng L /', 'Deflection limit L /') }}<input v-model.number="form.deflectionLimit" type="number" min="1" step="any"></label></div>
    <details><summary>{{ m('Giới hạn võng thường dùng cho xà gồ mái', 'Usual deflection limits of roof purlins') }}</summary>
      <div class="table-wrap"><table class="limits"><thead><tr><th>{{ m('Mái', 'Roof') }}</th><th>{{ m('Riêng L, Lr, S hoặc W', 'L, Lr, S or W alone') }}</th><th>{{ m('Có kể tĩnh tải D', 'With dead load D') }}</th><th>{{ m('Nguồn', 'Source') }}</th></tr></thead><tbody>
        <tr v-for="r in PURLIN_LIMITS" :key="r.id"><td>{{ limitName(r.id, locale === 'vi') }}</td><td v-for="k in ['alone', 'total']" :key="k"><button v-if="r[k]" type="button" :class="{ active: form.deflectionLimit === r[k] }" :aria-label="`${m('Dùng', 'Use')} L/${r[k]}`" @click="form.deflectionLimit = r[k]">L/{{ r[k] }}</button><template v-else>—</template></td><td>{{ r.sources.map(s => sourceName(s, locale === 'vi')).join('; ') }}</td></tr></tbody></table></div>
      <ul class="hint"><li>{{ m('MBMA dẫn các giới hạn của IBC và AISC Design Guide 3; L/150 là mức thường dùng cho xà gồ đỡ mái tôn. Hãy đối chiếu bản MBMA của dự án.', 'MBMA refers to the limits of IBC and AISC Design Guide 3; L/150 is the usual value for purlins under metal roofing. Check the MBMA edition of the project.') }}</li>
        <li>{{ m('Bấm một giá trị để dùng. Một giới hạn áp dụng cho mọi tổ hợp độ võng ở trên; để kiểm tra riêng L, Lr, S hoặc W, đặt hệ số D bằng 0.', 'Click a value to use it. One limit applies to every deflection combination above; to check L, Lr, S or W alone, set the factor of D to 0.') }}</li>
        <li>{{ m('Gió khi tính võng: 0,42 lần gió mức cường độ (IBC, ghi chú f).', 'Wind for deflection: 0.42 times the strength-level wind (IBC, note f).') }}</li>
        <li>{{ m('Mái dốc ít: kiểm tra thêm thoát nước và đọng nước với D + 0,5S (AISC Design Guide 3); các giới hạn trên không bảo đảm điều này.', 'Low slopes: also check drainage and ponding with D + 0.5S (AISC Design Guide 3); the limits above do not ensure it.') }}</li></ul></details>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.loads .case th{padding:8px;background:#e6edf4;color:#23395d}.loads .case.off th{background:transparent}.case th>div{display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px}
.loads td input{min-width:84px}.loads .case input,.loads .own input{min-width:0}.case label{display:flex;min-width:190px;align-items:center;gap:9px;font-size:15px}.case.off label{color:var(--muted-ink);font-weight:400}.case input{width:auto;min-width:0;flex:none}.add{display:flex;flex-wrap:wrap;gap:6px}.add button{padding:5px 10px;font-size:14px}
.diagram{align-items:center}.diagram>select{width:auto;min-width:210px;flex:none}.diagram>select.active{border-color:#23395d;box-shadow:inset 0 0 0 1px #23395d;font-weight:700}
.limits button{padding:5px 12px}details{margin-top:10px}summary{cursor:pointer;font-size:15px}
.own .check{margin:3px 0}.own input{width:auto;min-width:0}
td select{min-width:172px}.direction{display:flex;gap:6px}.direction input{width:76px}.row-tools{white-space:nowrap}.row-tools button{margin-left:4px;padding:8px 11px}
</style>
