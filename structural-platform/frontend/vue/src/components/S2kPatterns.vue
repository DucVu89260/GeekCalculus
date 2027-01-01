<script setup>
import { computed, ref } from 'vue'
import { SAP_TYPES, SYMBOLS, buildPatterns, describePattern, pattern } from '../../../../s2k/patterns.mjs'
import { hasSelfWeightTwice } from '../../../../s2k/writer.mjs'
import { validName } from '../../../../s2k/properties.mjs'
import { loadPatterns } from '../../../../standards/project/loads.mjs'
import { activeItem, readProject } from '../projects/records.js'
import { itemPatterns, renamePattern, replacePatterns } from '../s2k/model.js'

const props = defineProps({ locale: { type: String, required: true }, model: { type: Object, required: true } })
const emit = defineEmits(['update'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en); const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const problem = ref(''); const busy = ref(false)
const SYMBOL_TEXT = { D: ['D tĩnh tải', 'D dead'], L: ['L hoạt tải sàn', 'L live'], Lr: ['Lr hoạt tải mái', 'Lr roof live'], S: ['S tuyết', 'S snow'], R: ['R mưa', 'R rain'], W: ['W gió', 'W wind'], E: ['E động đất', 'E earthquake'], C: ['Cầu trục', 'Crane'], none: ['Không tổ hợp', 'Not combined'] }
const FLAGS = [['RDL', 'RDL: tĩnh tải cấu tạo mái', 'RDL: roof dead load'], ['MEDL', 'MEDL: tĩnh tải sàn', 'MEDL: floor dead load'], ['MELL', 'MELL: hoạt tải sàn', 'MELL: floor live load'], ['COLS', 'COL-S: tải treo pin mặt trời', 'COL-S: hanging solar panels'], ['windX', 'WX: gió phương X', 'WX: wind along X'], ['windY', 'WY: gió phương Y', 'WY: wind along Y'], ['quake', 'EQX±, EQY±: động đất', 'EQX±, EQY±: earthquake'], ['longitudinal', 'CRLG: lực hãm dọc cầu trục', 'CRLG: longitudinal crane force']]
const PARTS = [0, 1, 2, 3, 4, 5, 6]
/** The list of the choices; patterns the user added or changed stay. */
function choose(key, value) {
  problem.value = ''
  const setup = { ...props.model.setup, [key]: value }; const before = new Set(buildPatterns(props.model.setup).map(p => p.name)); const now = new Map(props.model.patterns.map(p => [p.name, p]))
  const made = buildPatterns(setup); const names = new Set(made.map(p => p.name)); const own = props.model.patterns.filter(p => !before.has(p.name) && !names.has(p.name))
  emit('update', { ...replacePatterns(props.model, [...made.map(p => now.get(p.name) ?? p), ...own]), setup })
}
const change = (i, values) => emit('update', { ...props.model, patterns: props.model.patterns.map((p, k) => (k === i ? { ...p, ...values } : p)) })
function rename(i, event) {
  const old = props.model.patterns[i].name; const name = event.target.value.trim(); problem.value = ''; if (name === old) { event.target.value = old; return }
  if (!validName(name)) problem.value = m('Tên chỉ dùng chữ không dấu, số và ký hiệu thường.', 'Names take plain letters, digits and signs only.')
  else if (props.model.patterns.some((p, k) => k !== i && p.name.toUpperCase() === name.toUpperCase())) problem.value = m(`Đã có load pattern ${name}.`, `There is already a load pattern ${name}.`)
  if (problem.value) { event.target.value = old; return }
  emit('update', renamePattern(props.model, old, name))
}
function remove(i) { const { name } = props.model.patterns[i]; const used = props.model.combos.filter(c => c.terms.some(t => t.loadCaseName === name)).length; if (used && !window.confirm(m(`Xóa ${name}? Hệ số của tải này sẽ bị bỏ khỏi ${used} tổ hợp.`, `Delete ${name}? Its factor leaves ${used} combinations.`))) return; emit('update', replacePatterns(props.model, props.model.patterns.filter((_, k) => k !== i))) }
function add() { const names = new Set(props.model.patterns.map(p => p.name.toUpperCase())); let n = 1; while (names.has(`LOAD-${n}`)) n++; emit('update', { ...props.model, patterns: [...props.model.patterns, pattern(`LOAD-${n}`, 'none')] }) }
function weight(i, event) { const v = Number(event.target.value.replace(',', '.')); if (event.target.value.trim() === '' || !Number.isFinite(v) || Math.abs(v) > 10) { event.target.value = props.model.patterns[i].selfWtMult; return } change(i, { selfWtMult: v }) }
const twice = computed(() => hasSelfWeightTwice(props.model.patterns)); const noWeight = computed(() => !props.model.patterns.some(p => p.selfWtMult > 0))
async function fromItem() {
  if (busy.value) return; busy.value = true; problem.value = ''
  try {
    const project = await readProject(activeItem.value.project); const item = project.items.find(i => String(i.id) === String(activeItem.value.item)); const rows = item ? loadPatterns(item.data) : []
    if (!rows.length) { problem.value = m('Hạng mục chưa nhập tải đứng nào.', 'The item has no gravity load yet.'); return }
    emit('update', itemPatterns(props.model, rows))
  } catch { problem.value = m('Không đọc được hạng mục. Thử lại sau.', 'The item could not be read. Try again.') } finally { busy.value = false }
}
</script>

<template>
  <section class="panel">
    <h3>{{ m('Chọn tải của công trình', 'Loads of the building') }}</h3>
    <div class="fields">
      <label>{{ m('COL: tải treo, số phần', 'COL: hanging loads, parts') }}<select :value="model.setup.COL" data-setup="COL" @change="choose('COL', Number($event.target.value))"><option v-for="n in PARTS" :key="n" :value="n">{{ n === 0 ? m('Không có', 'None') : n === 1 ? 'COL' : `COL-1 … COL-${n}` }}</option></select></label>
      <label>{{ m('LR: hoạt tải mái, số phần', 'LR: roof live load, parts') }}<select :value="model.setup.LR" data-setup="LR" @change="choose('LR', Number($event.target.value))"><option v-for="n in PARTS" :key="n" :value="n">{{ n === 0 ? m('Không có', 'None') : n === 1 ? 'LR' : `LR-1 … LR-${n}` }}</option></select></label>
      <label>{{ m('Gió: số trường hợp mỗi chiều', 'Wind: cases per direction') }}<select :value="model.setup.wind" data-setup="wind" @change="choose('wind', Number($event.target.value))"><option :value="1">1</option><option :value="2">{{ m('2 (nhà thấp tầng, ±GCpi)', '2 (low-rise, ±GCpi)') }}</option><option :value="4">{{ m('4 (mọi chiều cao, 2 Cp × ±GCpi)', '4 (all heights, 2 Cp × ±GCpi)') }}</option></select></label>
      <label>{{ m('Số cầu trục', 'Number of cranes') }}<select :value="model.setup.cranes" data-setup="cranes" @change="choose('cranes', Number($event.target.value))"><option v-for="n in PARTS" :key="n" :value="n">{{ n === 0 ? m('Không có', 'None') : Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i)).join(', ') }}</option></select></label>
    </div>
    <div class="flags"><label v-for="[key, vi, en] in FLAGS" :key="key" class="check"><input type="checkbox" :checked="model.setup[key]" :data-setup="key" @change="choose(key, $event.target.checked)">{{ m(vi, en) }}</label></div>
    <p v-if="activeItem" class="line"><button type="button" :disabled="busy" data-s2k-item @click="fromItem">{{ m('Lấy tải đứng từ hạng mục đang chọn', 'Take the gravity loads of the chosen item') }}</button></p>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
  </section>
  <section class="panel">
    <h3>{{ m('Danh sách load pattern', 'Load patterns') }}</h3>
    <p v-if="twice" class="alert">{{ m('Có hơn một pattern nhân trọng lượng bản thân, tải này sẽ bị tính nhiều lần.', 'More than one pattern multiplies the self weight, so it would count several times.') }}</p>
    <p v-if="noWeight" class="alert">{{ m('Chưa pattern nào có hệ số trọng lượng bản thân.', 'No pattern carries the self weight.') }}</p>
    <div class="table-wrap"><table data-pattern-table><thead><tr><th>{{ m('Tên', 'Name') }}</th><th>{{ m('Ý nghĩa', 'Meaning') }}</th><th>{{ m('Loại trong SAP2000', 'SAP2000 type') }}</th><th>{{ m('Ký hiệu ASCE 7', 'ASCE 7 load') }}</th><th>{{ m('Hệ số TLBT', 'Self weight') }}</th><th></th></tr></thead>
      <tbody><tr v-for="(p, i) in model.patterns" :key="p.name"><td><input class="name" :value="p.name" :aria-label="m('Tên load pattern', 'Name of the load pattern')" @change="rename(i, $event)"></td><td class="meaning">{{ say(describePattern(p.name)) }}</td>
        <td><select :value="p.csiPatternType" :aria-label="`${p.name}: SAP2000`" @change="change(i, { csiPatternType: $event.target.value })"><option v-for="(text, key) in SAP_TYPES" :key="key" :value="key">{{ text }}</option></select></td>
        <td><select :value="p.symbol" :aria-label="`${p.name}: ASCE 7`" @change="change(i, { symbol: $event.target.value })"><option v-for="s in SYMBOLS" :key="s" :value="s">{{ say(SYMBOL_TEXT[s]) }}</option></select></td>
        <td><input class="short" inputmode="decimal" :value="p.selfWtMult" :aria-label="`${p.name}: ${m('hệ số trọng lượng bản thân', 'self weight multiplier')}`" @change="weight(i, $event)"></td><td><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${p.name}`" @click="remove(i)">×</button></td></tr></tbody></table></div>
    <button type="button" data-pattern-add @click="add">{{ m('Thêm load pattern', 'Add a load pattern') }}</button>
    <ul class="hint"><li>{{ m('Ký hiệu ASCE 7 quyết định pattern vào tổ hợp nào. Mỗi pattern gió, động đất là một trường hợp riêng.', 'The ASCE 7 load decides which combinations a pattern enters. Each wind or earthquake pattern is a case of its own.') }}</li><li>{{ m('COL-1, COL-2 cộng đồng thời. LR-1, LR-2 xét từng phần và xét cùng lúc.', 'COL-1 and COL-2 act together. LR-1 and LR-2 are taken one by one and together.') }}</li><li>{{ m('SAP2000 không có loại tải cầu trục, nên CRV, CRH, CRLG dùng loại Live.', 'SAP2000 has no crane type, so CRV, CRH and CRLG use Live.') }}</li></ul>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.fields{grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}.flags{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:0 16px}.flags .check{margin:6px 0}td .name{min-width:120px}td .short{width:80px;min-width:0}.meaning{color:var(--muted-ink);min-width:170px}table .remove{padding:5px 10px}td{padding:4px 8px}
</style>
