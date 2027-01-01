<script setup>
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { SHAPES, checkSection, parseSections, section, sectionName } from '../../../../s2k/properties.mjs'
import { shapeGroups } from '../../../../steel-connections/modules/library.mjs'
import { calculateSectionProperties } from '../sectional-properties/demo-calculator.ts'
import { buildSectionCalculationRequest } from '../sectional-properties/catalog.js'
import { resizeSection } from '../s2k/model.js'

const props = defineProps({ locale: { type: String, required: true }, model: { type: Object, required: true } })
const emit = defineEmits(['update'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en); const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const LABEL = { h: 'h', b: 'b', tw: 'tw', tf: 'tf', t: 't', D: 'D', gap: 'gap' }
const steels = computed(() => props.model.materials.filter(x => x.type === 'Steel')); const shape = ref('I'); const material = ref(steels.value[0]?.name ?? ''); const rolled = ref(''); const note = ref(''); const text = ref(''); const rejected = ref([])
const typed = reactive({ h: 400, b: 200, tw: 8, tf: 12, t: 6, D: 168.3, gap: 10 })
watch(shape, s => Object.assign(typed, { I: { h: 400, b: 200, tw: 8, tf: 12 }, RHS: { h: 200, b: 100, t: 6 }, CHS: { D: 168.3, t: 6 }, ROD: { D: 20 }, L: { h: 75, b: 75, t: 6 }, '2L': { h: 75, b: 75, t: 6, gap: 10 } }[s]))
watch(steels, list => { if (!list.some(x => x.name === material.value)) material.value = list[0]?.name ?? '' })
const draft = computed(() => section(shape.value, SHAPES[shape.value].dims.map(k => (typeof typed[k] === 'number' ? typed[k] : NaN)), material.value)); const wrong = computed(() => checkSection(draft.value))
/** Adds what is new; a section of the same name is skipped. */
function add(list) { const names = new Set(props.model.sections.map(s => s.name.toUpperCase())); const fresh = []; let same = 0; for (const s of list) { const key = s.name.toUpperCase(); if (names.has(key)) { same++; continue } names.add(key); fresh.push(s) } if (fresh.length) emit('update', { ...props.model, sections: [...props.model.sections, ...fresh] }); note.value = m(`Đã thêm ${fresh.length} tiết diện${same ? `, bỏ qua ${same} tên đã có` : ''}.`, `${fresh.length} sections added${same ? `, ${same} skipped because the name exists` : ''}.`) }
function addRolled() { const s = shapeGroups.flatMap(g => g.items).find(x => x.code === rolled.value); rolled.value = ''; if (s) add([section('I', [s.d, s.bf, s.tw, s.tf], material.value, `H${[s.d, s.bf, s.tw, s.tf].join('x')}`)]) }
function addText() { const r = parseSections(text.value, steels.value, material.value); rejected.value = r.rejected; add(r.sections); text.value = r.rejected.map(x => x.text).join('\n') }
const edit = (i, f) => emit('update', { ...props.model, sections: props.model.sections.map((s, k) => (k === i ? f(s) : s)) })
const resize = (i, k, event) => { const v = Number(event.target.value.trim().replace(',', '.')); edit(i, s => resizeSection({ ...s, dims: { ...s.dims, [k]: event.target.value.trim() && Number.isFinite(v) ? v : null } })) }
const rename = (i, event) => edit(i, s => { const name = event.target.value.trim(); return name ? { ...s, name, auto: false } : { ...s, name: sectionName(s.shape, s.dims), auto: true } })
const remove = i => emit('update', { ...props.model, sections: props.model.sections.filter((_, k) => k !== i) })

// Area and inertia from the shared section engine, for the eye only; the file carries the dimensions.
const values = shallowRef(new Map()); const keyOf = s => `${s.shape}:${SHAPES[s.shape].dims.map(k => s.dims[k]).join('x')}`
const PROFILE = { I: d => ['symmetric_i', { depth: d.h, width: d.b, web_thickness: d.tw, flange_thickness: d.tf }], RHS: d => ['shs_rhs', { width: d.b, height: d.h, thickness: d.t }], CHS: d => ['chs', { diameter: d.D, thickness: d.t }], ROD: d => ['circle', { diameter: d.D }], L: d => ['angle', { depth: d.h, width: d.b, thickness: d.t }], '2L': d => ['double_angle', { depth: d.h, width: d.b, thickness: d.t, distance: d.gap }] }
watch(() => props.model.sections, async list => {
  for (const s of list) {
    const key = keyOf(s); if (values.value.has(key) || checkSection(s).some(k => k !== 'name')) continue
    values.value = new Map(values.value).set(key, null)
    try { const { geometric, elastic } = (await calculateSectionProperties(buildSectionCalculationRequest(...PROFILE[s.shape](s.dims), { include_plastic: false, include_advanced: false }))).properties; values.value = new Map(values.value).set(key, { A: geometric.area, Ix: elastic.ix, Iy: elastic.iy }) } catch { /* the columns stay empty */ }
  }
}, { immediate: true })
const show = (v, digits) => (Number.isFinite(v) ? v.toLocaleString(props.locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: digits }) : '')
const weightOf = s => { const v = values.value.get(keyOf(s)); const d = props.model.materials.find(x => x.name === s.material)?.density; return v && d ? v.A * d * 1e-6 : NaN }
const SHOWN = 100; const page = ref(0); const pages = computed(() => Math.max(1, Math.ceil(props.model.sections.length / SHOWN))); watch(pages, n => { if (page.value >= n) page.value = n - 1 })
const rows = computed(() => props.model.sections.slice(page.value * SHOWN, (page.value + 1) * SHOWN).map((s, k) => ({ s, i: page.value * SHOWN + k, v: values.value.get(keyOf(s)), bad: checkSection(s, props.model.materials) })))
</script>

<template>
  <section class="panel">
    <h3>{{ m('Thêm tiết diện lăng trụ', 'Add prismatic sections') }}</h3>
    <p v-if="!steels.length" class="alert">{{ m('Thêm vật liệu thép trước ở phần Vật liệu.', 'Add a steel in Materials first.') }}</p>
    <div class="fields"><label>{{ m('Hình dạng', 'Shape') }}<select v-model="shape" data-section-shape><option v-for="(x, key) in SHAPES" :key="key" :value="key">{{ say(x.text) }}</option></select></label>
      <label v-for="k in SHAPES[shape].dims" :key="k">{{ k === 'gap' ? m('Khe hở (mm)', 'Gap (mm)') : `${LABEL[k]} (mm)` }}<input v-model.number="typed[k]" type="number" min="0" step="any" :aria-invalid="wrong.includes(k)" :data-section-dim="k"></label>
      <label>{{ m('Vật liệu', 'Material') }}<select v-model="material" data-section-material><option v-for="x in steels" :key="x.name" :value="x.name">{{ x.name }}</option></select></label>
      <button type="button" class="primary" :disabled="wrong.length > 0 || !material" data-section-add @click="add([draft])">{{ wrong.length ? m('Kích thước chưa hợp lệ', 'Dimensions not valid') : `${m('Thêm', 'Add')} ${draft.name}` }}</button></div>
    <div class="line"><label>{{ m('Chọn từ thư viện thép hình H', 'Choose from the H section library') }}<select v-model="rolled" :disabled="!material" data-section-library @change="addRolled"><option value="">{{ m('Chọn tiết diện', 'Choose a section') }}</option><optgroup v-for="g in shapeGroups" :key="g.group" :label="g.group"><option v-for="x in g.items" :key="x.code" :value="x.code">{{ m(x.name, x.en ?? x.name) }}</option></optgroup></select></label></div>
    <label class="paste">{{ m('Dán danh sách từ Excel, mỗi dòng một tiết diện', 'Paste a list from Excel, one section per line') }}<textarea v-model="text" rows="4" spellcheck="false" placeholder="H400x200x8x13&#10;RHS200x100x6&#10;CHS168.3x6&#10;D20&#10;L75x75x6&#10;2L75x75x6x10" data-section-text></textarea></label>
    <button type="button" :disabled="!text.trim() || !material" data-section-paste @click="addText">{{ m('Thêm danh sách', 'Add the list') }}</button>
    <p v-if="note" class="hint" role="status">{{ note }}</p><p v-if="rejected.length" class="alert">{{ m(`${rejected.length} dòng không đọc được, còn lại trong ô trên.`, `${rejected.length} lines could not be read and stay in the box.`) }}</p>
    <ul class="hint"><li>{{ m('Có thể đặt tên riêng ở cột trước và vật liệu ở cột sau ký hiệu tiết diện.', 'An own name may stand in the cell before the designation and a material in the cell after it.') }}</li><li>{{ m('H: cao × rộng × bụng × cánh. RHS: cao × rộng × dày. Hộp và thép góc đều cạnh có thể ghi một kích thước.', 'H: depth × width × web × flange. RHS: depth × width × wall. Square tubes and equal angles may give one size.') }}</li></ul>
  </section>
  <section class="panel">
    <h3>{{ m('Danh sách tiết diện', 'Sections') }}</h3>
    <p v-if="!model.sections.length" class="hint">{{ m('Chưa có tiết diện.', 'No sections yet.') }}</p>
    <div v-else class="table-wrap"><table data-section-table><thead><tr><th>{{ m('Tên', 'Name') }}</th><th>{{ m('Hình dạng', 'Shape') }}</th><th>{{ m('Kích thước (mm)', 'Dimensions (mm)') }}</th><th>{{ m('Vật liệu', 'Material') }}</th><th>A (cm²)</th><th>Ix (cm⁴)</th><th>Iy (cm⁴)</th><th>kg/m</th><th></th></tr></thead>
      <tbody><tr v-for="{ s, i, v, bad } in rows" :key="i"><td><input class="name" :value="s.name" :aria-label="m('Tên tiết diện', 'Section name')" :aria-invalid="bad.includes('name')" @change="rename(i, $event)"></td><td>{{ say(SHAPES[s.shape].text) }}</td>
        <td class="dims"><label v-for="k in SHAPES[s.shape].dims" :key="k">{{ LABEL[k] }}<input inputmode="decimal" :value="s.dims[k]" :aria-invalid="bad.includes(k)" @change="resize(i, k, $event)"></label></td>
        <td><select :value="s.material" :aria-label="`${s.name}: ${m('vật liệu', 'material')}`" :aria-invalid="bad.includes('material')" @change="edit(i, x => ({ ...x, material: $event.target.value }))"><option v-if="!steels.some(x => x.name === s.material)" :value="s.material">{{ s.material || m('Chưa chọn', 'Not chosen') }}</option><option v-for="x in steels" :key="x.name" :value="x.name">{{ x.name }}</option></select></td>
        <td class="num">{{ show(v?.A / 100, 2) }}</td><td class="num">{{ show(v?.Ix / 1e4, 1) }}</td><td class="num">{{ show(v?.Iy / 1e4, 1) }}</td><td class="num">{{ show(weightOf(s), 2) }}</td><td><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${s.name}`" @click="remove(i)">×</button></td></tr></tbody></table></div>
    <div v-if="pages > 1" class="line"><button type="button" :disabled="page === 0" @click="page--">‹</button><span>{{ page + 1 }}/{{ pages }}</span><button type="button" :disabled="page >= pages - 1" @click="page++">›</button></div>
    <p class="hint">{{ m('A, I và khối lượng tính theo kích thước góc vuông, không kể bán kính bo. Tệp .s2k chỉ ghi kích thước, SAP2000 tự tính đặc trưng.', 'A, I and weight follow the sharp-cornered dimensions, without fillets. The .s2k file carries dimensions only; SAP2000 works out the properties.') }}</p>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.paste{display:grid;gap:5px;max-width:620px;margin:12px 0 8px;font-size:14px;color:var(--muted-ink)}.paste textarea{width:100%;padding:10px;font:15px/1.5 ui-monospace,Consolas,monospace}
td{padding:4px 8px}td .name{min-width:160px}.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.dims{white-space:nowrap}.dims label{display:inline-flex;align-items:center;gap:4px;margin-right:8px;color:var(--muted-ink)}.dims input{width:66px;min-width:0;padding:6px}input[aria-invalid=true],select[aria-invalid=true]{border-color:#b3261e}
</style>
