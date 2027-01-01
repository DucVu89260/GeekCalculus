<script setup>
import { computed, ref, watch } from 'vue'
import { EDITIONS, GROUPS, LIMIT, METHODS, checkSettings, factorText, generate, nameCombos } from '../../../../s2k/combos.mjs'
import { symbolOf } from '../../../../s2k/patterns.mjs'
import { validName } from '../../../../s2k/properties.mjs'
import { applyTemplate, makeTemplate, newCombo, setFactor } from '../s2k/model.js'

const props = defineProps({ locale: { type: String, required: true }, model: { type: Object, required: true }, result: { type: Object, default: null } })
const emit = defineEmits(['update', 'make'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en); const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const settings = computed(() => props.model.settings); const has = s => props.model.patterns.some(p => symbolOf(p) === s)
const set = values => emit('update', { ...props.model, settings: { ...settings.value, ...values } })
const number = event => { const t = event.target.value.trim().replace(',', '.'); const v = Number(t); return t !== '' && Number.isFinite(v) && v >= 0 ? v : null }
/** Several fields cannot be empty; the old value then returns. */
function need(key, event) { const v = number(event); if (v === null) { event.target.value = settings.value[key]; return } set({ [key]: v }) }
const problems = computed(() => checkSettings(props.model.patterns, settings.value))
const WHY = { SDS: ['Nhập S_DS để tạo tổ hợp động đất, hoặc bỏ tổ hợp động đất.', 'Enter S_DS for the earthquake combinations, or leave them out.'], RHO: ['ρ phải lớn hơn 0.', 'ρ must be above 0.'], OMEGA: ['Nhập Ω₀ để tạo tổ hợp có hệ số vượt cường độ.', 'Enter Ω₀ for the overstrength combinations.'], NO_DEAD: ['Chưa có load pattern tĩnh tải.', 'There is no dead load pattern.'], NO_METHOD: ['Chọn LRFD hoặc ASD.', 'Choose LRFD or ASD.'] }
const expected = computed(() => { const r = generate(props.model.patterns, settings.value); return r.truncated ? `> ${LIMIT}` : r.problems.length ? '' : r.combos.length })
function method(key, on) { const methods = METHODS.filter(k => (k === key ? on : settings.value.methods.includes(k))); const { output } = props.model; emit('update', { ...props.model, settings: { ...settings.value, methods }, output: output.design && !methods.includes(output.design) && methods.length ? { ...output, design: methods[0] } : output }) }

// ---- table ----
const group = ref('ALL'); const search = ref(''); const page = ref(0); const SIZE = 50; const chosen = ref(''); const problem = ref(''); const note = ref('')
const groups = computed(() => { const n = new Map(); for (const c of props.model.combos) n.set(c.group, (n.get(c.group) ?? 0) + 1); return [...n].map(([key, size]) => ({ key, size, text: GROUPS[key] ? say(GROUPS[key]) : key })) })
const shown = computed(() => { const q = search.value.trim().toUpperCase(); return props.model.combos.filter(c => (group.value === 'ALL' || c.group === group.value) && (!q || c.name.toUpperCase().includes(q) || c.clause.toUpperCase().includes(q))) })
const pages = computed(() => Math.max(1, Math.ceil(shown.value.length / SIZE))); const rows = computed(() => shown.value.slice(page.value * SIZE, (page.value + 1) * SIZE).map(c => ({ c, f: new Map(c.terms.map(t => [t.loadCaseName, factorText(t.factor)])) })))
/** Without the columns that are empty on this page, two long names are easier to tell apart. */
const compact = ref(false); const columns = computed(() => (compact.value ? props.model.patterns.filter(p => rows.value.some(r => r.f.has(p.name))) : props.model.patterns))
watch([group, search], () => { page.value = 0 }); watch(pages, n => { if (page.value >= n) page.value = n - 1 }); watch(groups, list => { if (group.value !== 'ALL' && !list.some(g => g.key === group.value)) group.value = 'ALL' })
const parse = text => { const t = String(text).trim().replace(',', '.'); if (t === '') return 0; const v = Number(t); return Number.isFinite(v) ? v : null }
function factor(c, name, event) { const v = parse(event.target.value); problem.value = ''; if (v === null) { event.target.value = factorText(c.terms.find(t => t.loadCaseName === name)?.factor ?? '') === '0' ? '' : factorText(c.terms.find(t => t.loadCaseName === name)?.factor ?? 0); problem.value = m('Hệ số phải là số.', 'A factor must be a number.'); return } emit('update', setFactor(props.model, c.id, name, v)) }
/** A block copied from Excel, from this cell on. */
function paste(row, col, event) {
  const text = event.clipboardData?.getData('text/plain') ?? ''; if (!/[\t\n]/.test(text)) return; event.preventDefault(); let next = props.model; let bad = 0
  text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').forEach((line, i) => line.split('\t').forEach((cell, j) => { const c = rows.value[row + i]?.c; const p = columns.value[col + j]; if (!c || !p) return; const v = parse(cell); if (v === null) { bad++; return } next = setFactor(next, c.id, p.name, v) }))
  emit('update', next); problem.value = bad ? m(`${bad} ô không phải số nên bị bỏ qua.`, `${bad} cells are not numbers and were skipped.`) : ''
}
function rename(c, event) {
  const name = event.target.value.trim(); problem.value = ''; if (name === c.name) return
  if (!validName(name)) problem.value = m('Tên chỉ dùng chữ không dấu, số và ký hiệu thường.', 'Names take plain letters, digits and signs only.'); else if (props.model.combos.some(o => o.id !== c.id && o.name === name)) problem.value = m('Tên tổ hợp đã có.', 'This name is in use.')
  if (problem.value) { event.target.value = c.name; return }
  emit('update', { ...props.model, combos: props.model.combos.map(o => (o.id === c.id ? { ...o, name, auto: false } : o)) })
}
function add() { const names = new Set(props.model.combos.map(c => c.name)); let n = 1; while (names.has(`COMBO-${n}`)) n++; const source = props.model.combos.find(c => c.id === chosen.value); const made = newCombo(source?.terms ?? [], { name: `COMBO-${n}`, method: source?.method ?? '' }); emit('update', { ...props.model, combos: [...props.model.combos, made] }); group.value = 'CUSTOM'; search.value = ''; chosen.value = made.id }
const remove = ids => emit('update', { ...props.model, combos: props.model.combos.filter(c => !ids.has(c.id)) })
function removeShown() { if (window.confirm(m(`Xóa ${shown.value.length} tổ hợp đang hiện?`, `Delete the ${shown.value.length} combinations shown?`))) remove(new Set(shown.value.map(c => c.id))) }
/** Names change at once; the combinations stay. */
function naming(event) { const value = event.target.value; const fresh = props.model.made; const list = props.model.combos; const manual = list.filter(c => !c.auto); const auto = nameCombos([...manual, ...list.filter(c => c.auto)], props.model.patterns.map(p => p.name), value).slice(manual.length); let k = 0; const next = { ...settings.value, naming: value }; let made = fresh; try { const old = JSON.parse(fresh); if (JSON.stringify(old[1]) === JSON.stringify(settings.value)) made = JSON.stringify([old[0], next]) } catch { /* never made */ } emit('update', { ...props.model, settings: next, made, combos: list.map(c => (c.auto ? auto[k++] : c)) }) }

// ---- saved sets ----
const template = ref('')
function keep() { const name = window.prompt(m(`Tên bộ mẫu (${shown.value.length} tổ hợp đang hiện):`, `Name of the set (${shown.value.length} combinations shown):`), '')?.trim(); if (!name) return; const t = makeTemplate(props.model, name, shown.value); emit('update', { ...props.model, templates: [...props.model.templates, t] }); template.value = t.id }
function use() { const t = props.model.templates.find(x => x.id === template.value); if (!t) return; const r = applyTemplate(props.model, t); emit('update', r.model); note.value = m(`Đã thêm ${r.added} tổ hợp, bỏ qua ${r.skipped} tổ hợp đã có.`, `${r.added} combinations added, ${r.skipped} skipped because they exist.`) }
function drop() { const t = props.model.templates.find(x => x.id === template.value); if (t && window.confirm(m(`Xóa bộ mẫu ${t.name}?`, `Delete the set ${t.name}?`))) { emit('update', { ...props.model, templates: props.model.templates.filter(x => x.id !== t.id) }); template.value = '' } }
</script>

<template>
  <section class="panel">
    <h3>{{ m('Tạo tổ hợp theo ASCE 7', 'Combinations of ASCE 7') }}</h3>
    <div class="fields">
      <label>{{ m('Tiêu chuẩn', 'Standard') }}<select :value="settings.edition" data-set="edition" @change="set({ edition: $event.target.value })"><option v-for="e in EDITIONS" :key="e" :value="e">ASCE {{ e }}</option></select></label>
      <label>{{ m('Tên tổ hợp', 'Names') }}<select :value="settings.naming" data-set="naming" @change="naming"><option value="formula">{{ m('Theo công thức', 'By formula') }}</option><option value="code">{{ m('Mã số: LRFD-001', 'Number: LRFD-001') }}</option></select></label>
      <label v-if="has('L')">{{ m('Hệ số L trong tổ hợp LRFD 3, 4, 5', 'Factor of L in LRFD 3, 4 and 5') }}<select :value="settings.floorLive" data-set="floorLive" @change="set({ floorLive: Number($event.target.value) })"><option :value="1">1,0</option><option :value="0.5">{{ m('0,5 (sàn ≤ 4,79 kN/m², không phải gara, nơi tụ tập đông người)', '0.5 (floor ≤ 4.79 kN/m², not garages or public assembly)') }}</option></select></label>
      <label v-if="has('W')">{{ m('COL, COL-S khi gió bốc (0.9D, 0.6D)', 'COL, COL-S in wind uplift (0.9D, 0.6D)') }}<select :value="settings.hangingUplift" data-set="hangingUplift" @change="set({ hangingUplift: $event.target.value })"><option value="both">{{ m('Xét cả có và không có', 'With and without') }}</option><option value="without">{{ m('Bỏ tải treo', 'Left out') }}</option><option value="with">{{ m('Luôn có tải treo', 'Always present') }}</option></select></label>
    </div>
    <div class="choices wide"><label v-for="k in METHODS" :key="k" class="check"><input type="checkbox" :checked="settings.methods.includes(k)" :data-method="k" @change="method(k, $event.target.checked)">{{ k === 'LRFD' ? m('LRFD (độ bền)', 'LRFD (strength)') : m('ASD (ứng suất cho phép)', 'ASD (allowable stress)') }}</label>
      <label class="check"><input type="checkbox" :checked="settings.absent" data-set="absent" @change="set({ absent: $event.target.checked })">{{ m('Thêm trường hợp không có hoạt tải đi kèm', 'Also without the companion live loads') }}</label></div>
    <template v-if="has('C')"><h4>{{ m('Cầu trục', 'Cranes') }}</h4><div class="fields">
      <label>{{ m('Số cầu trục cùng lúc', 'Cranes at the same time') }}<select :value="settings.maxCranes" data-set="maxCranes" @change="set({ maxCranes: Number($event.target.value) })"><option :value="1">1</option><option :value="2">{{ m('1 và 2', '1 and 2') }}</option></select></label>
      <label v-if="settings.maxCranes > 1">{{ m('Phần lực hãm khi có 2 cầu trục', 'Share of the brake force, two cranes') }}<input inputmode="decimal" :value="settings.twoCraneLateral" data-set="twoCraneLateral" @change="need('twoCraneLateral', $event)"></label>
      <label>{{ m('CRH và CRLG', 'CRH and CRLG') }}<select :value="settings.craneForces" data-set="craneForces" @change="set({ craneForces: $event.target.value })"><option value="alternate">{{ m('Không đồng thời', 'Not together') }}</option><option value="together">{{ m('Đồng thời', 'Together') }}</option></select></label>
      <label v-if="has('E')">{{ m('Cầu trục khi có động đất', 'Cranes in an earthquake') }}<select :value="settings.craneSeismic" data-set="craneSeismic" @change="set({ craneSeismic: $event.target.value })"><option value="vertical">{{ m('Chỉ CRV', 'CRV only') }}</option><option value="full">{{ m('CRV và lực hãm', 'CRV and brake forces') }}</option><option value="none">{{ m('Không xét', 'None') }}</option></select></label></div>
      <div class="choices wide"><label class="check"><input type="checkbox" :checked="settings.craneWind" data-set="craneWind" @change="set({ craneWind: $event.target.checked })">{{ m('Cầu trục cùng với gió', 'Cranes with wind') }}</label><label class="check"><input type="checkbox" :checked="settings.craneRoof" data-set="craneRoof" @change="set({ craneRoof: $event.target.checked })">{{ m('Cầu trục cùng với 1.6LR (ASD: 0.75LR)', 'Cranes with 1.6LR (ASD: 0.75LR)') }}</label></div></template>
    <template v-if="has('E')"><h4>{{ m('Động đất', 'Earthquake') }}</h4><div class="choices wide"><label class="check"><input type="checkbox" :checked="settings.seismic" data-set="seismic" @change="set({ seismic: $event.target.checked })">{{ m('Tạo tổ hợp động đất', 'Make earthquake combinations') }}</label><template v-if="settings.seismic"><label class="check"><input type="checkbox" :checked="settings.orthogonal" data-set="orthogonal" @change="set({ orthogonal: $event.target.checked })">{{ m('100% phương này + 30% phương kia', '100% in one direction + 30% in the other') }}</label><label class="check"><input type="checkbox" :checked="settings.overstrength" data-set="overstrength" @change="set({ overstrength: $event.target.checked })">{{ m('Thêm tổ hợp có Ω₀', 'Add combinations with Ω₀') }}</label></template></div>
      <div v-if="settings.seismic" class="fields"><label>S_DS (g)<input inputmode="decimal" :value="settings.SDS" data-set="SDS" @change="set({ SDS: number($event) })"></label><label>ρ<input inputmode="decimal" :value="settings.rho" data-set="rho" @change="need('rho', $event)"></label><label v-if="settings.overstrength">Ω₀<input inputmode="decimal" :value="settings.omega0" data-set="omega0" @change="set({ omega0: number($event) })"></label></div></template>
    <p v-for="code in problems" :key="code" class="alert" :data-combo-problem="code">{{ say(WHY[code]) }}</p>
    <p v-if="result?.truncated" class="alert">{{ m(`Quá ${LIMIT} tổ hợp nên chưa tạo. Giảm số cầu trục, số phần LR hoặc bỏ bớt lựa chọn.`, `More than ${LIMIT} combinations, so none were made. Use fewer cranes, LR parts or choices.`) }}</p>
    <p class="line"><button type="button" class="primary" :disabled="problems.length > 0" data-combo-make @click="emit('make')">{{ m('Tạo tổ hợp', 'Make combinations') }}</button><span v-if="expected !== ''" class="expected" data-combo-expected>{{ m(`Theo lựa chọn này: ${expected} tổ hợp`, `These choices give ${expected} combinations`) }}</span></p>
    <ul class="hint"><li>{{ m('Gió, động đất là tải ở mức độ bền theo ASCE 7-10 trở đi. Tổ hợp tự tạo hoặc đã sửa được giữ lại khi tạo lại.', 'Wind and earthquake are strength-level loads, as in ASCE 7-10 and later. Manual and edited combinations stay when they are made again.') }}</li><li v-if="settings.edition !== '7-10'">{{ m('Hệ số của 7-16 và 7-22 lấy từ tài liệu thứ cấp, chưa đối chiếu bản gốc tiêu chuẩn.', 'The factors of 7-16 and 7-22 come from secondary sources and were not checked against the standards.') }}</li><li v-if="has('C')">{{ m('Cầu trục được tính như hoạt tải L. Cách ghép nhiều cầu trục không có trong ASCE 7, hãy chọn theo công trình.', 'Cranes count as live load L. ASCE 7 does not say how several cranes combine; choose for your building.') }}</li></ul>
  </section>
  <section class="panel">
    <h3>{{ m('Bảng tổ hợp', 'Combinations') }}</h3>
    <div class="line"><label>{{ m('Nhóm', 'Group') }}<select v-model="group" data-combo-group><option value="ALL">{{ m('Tất cả', 'All') }} ({{ model.combos.length }})</option><option v-for="g in groups" :key="g.key" :value="g.key">{{ g.text }} ({{ g.size }})</option></select></label><label>{{ m('Tìm theo tên hoặc điều khoản', 'Search name or clause') }}<input v-model="search" type="search" data-combo-search></label>
      <button type="button" data-combo-add @click="add">{{ chosen ? m('Nhân bản dòng chọn', 'Copy the chosen row') : m('Thêm tổ hợp', 'Add a combination') }}</button><button type="button" :disabled="!shown.length" @click="removeShown">{{ m('Xóa các dòng đang hiện', 'Delete the rows shown') }}</button></div>
    <label class="check"><input v-model="compact" type="checkbox" data-combo-compact>{{ m('Ẩn các cột không có hệ số', 'Hide the columns without factors') }}</label>
    <p v-if="problem" class="alert" role="alert">{{ problem }}</p>
    <div class="table-wrap matrix"><table data-combo-table><thead><tr><th class="first">{{ m('Tên', 'Name') }}</th><th>{{ m('Điều khoản', 'Clause') }}</th><th v-for="p in columns" :key="p.name" class="col">{{ p.name }}</th><th></th></tr></thead>
      <tbody><tr v-for="({ c, f }, i) in rows" :key="c.id" :class="{ chosen: chosen === c.id }" @click="chosen = chosen === c.id && $event.target.tagName !== 'INPUT' ? '' : c.id"><td class="first"><input :value="c.name" :title="c.name" :aria-label="m('Tên tổ hợp', 'Name of the combination')" @change="rename(c, $event)"></td><td class="clause">{{ c.clause ? `${c.method} ${c.clause}` : m('Tạo tay', 'Manual') }}<small v-if="c.clause && !c.auto">{{ m('đã sửa', 'edited') }}</small></td>
        <td v-for="(p, j) in columns" :key="p.name" class="col"><input :value="f.get(p.name) ?? ''" inputmode="decimal" :aria-label="`${c.name}: ${p.name}`" @change="factor(c, p.name, $event)" @paste="paste(i, j, $event)"></td><td><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${c.name}`" @click.stop="remove(new Set([c.id]))">×</button></td></tr></tbody></table></div>
    <p v-if="!shown.length" class="hint">{{ m('Không có tổ hợp nào.', 'No combinations.') }}</p>
    <div class="line"><button type="button" :disabled="page === 0" @click="page--">‹</button><span class="expected">{{ m('Trang', 'Page') }} {{ page + 1 }}/{{ pages }}</span><button type="button" :disabled="page >= pages - 1" @click="page++">›</button>
      <label>{{ m('Bộ mẫu đã lưu', 'Saved sets') }}<select v-model="template"><option value="">{{ m('Chọn bộ mẫu', 'Choose a set') }}</option><option v-for="t in model.templates" :key="t.id" :value="t.id">{{ t.name }} ({{ t.combinations?.length ?? 0 }})</option></select></label><button type="button" :disabled="!template" @click="use">{{ m('Nạp', 'Add') }}</button><button type="button" :disabled="!template" @click="drop">{{ m('Xóa bộ mẫu', 'Delete set') }}</button><button type="button" :disabled="!shown.length" @click="keep">{{ m('Lưu các dòng đang hiện thành bộ mẫu', 'Save the rows shown as a set') }}</button></div>
    <p v-if="note" class="hint" role="status">{{ note }}</p>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.fields{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}.choices.wide{gap:0 22px}.expected{padding:9px 0;font-size:15px;font-variant-numeric:tabular-nums}
.matrix{max-height:560px;overflow:auto;border:1px solid var(--surface-border);border-radius:7px}.matrix table{width:auto;min-width:100%}.matrix th,.matrix td{padding:2px 4px;white-space:nowrap}.matrix thead th{position:sticky;top:0;z-index:2;padding:8px 6px;background:var(--navigation-bg,#eef3f8)}
.matrix .first{position:sticky;left:0;z-index:1;background:var(--workspace-bg,#fff)}.matrix thead .first{z-index:3;background:var(--navigation-bg,#eef3f8)}.first input{width:300px}.col{text-align:center}.col input{width:58px;min-width:0;padding:6px 4px;text-align:center;font-variant-numeric:tabular-nums}.clause{color:var(--muted-ink);font-size:13px}.clause small{display:block;color:#9a4a12}
tr.chosen td,tr.chosen .first{background:#e4edf6}.matrix .remove{padding:3px 9px}@media(max-width:700px){.first input{width:170px}}
</style>
