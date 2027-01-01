<script setup>
import { computed, ref } from 'vue'
import { materialByCode, steelGroups } from '../../../../materials/library.mjs'
import { CONCRETE } from '../../../../steel-connections/modules/anchor-products.mjs'
import { checkMaterial, concreteMaterial, fromLibrary, libraryName, steelMaterial } from '../../../../s2k/properties.mjs'

const props = defineProps({ locale: { type: String, required: true }, model: { type: Object, required: true } })
const emit = defineEmits(['update'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const steel = ref(''); const concrete = ref(''); const note = ref('')
const FIELDS = { Steel: ['E', 'density', 'Fy', 'Fu', 'Ry', 'Rt'], Concrete: ['E', 'density', 'Fc'] }
const HEAD = { E: 'E (MPa)', density: 'γ (kg/m³)', Fy: 'Fy (MPa)', Fu: 'Fu (MPa)', Ry: 'Ry', Rt: 'Rt', Fc: "f'c (MPa)" }
const kinds = computed(() => ['Steel', 'Concrete'].map(type => ({ type, rows: props.model.materials.map((x, i) => ({ x, i })).filter(r => r.x.type === type) })).filter(k => k.rows.length))
const concretes = computed(() => [['B', 'TCVN 5574:2018'], ['M', 'M (TCVN)'], ['CYLINDER', 'EN, ACI']].map(([rule, group]) => ({ group, items: CONCRETE.filter(c => c.rule === rule) })).filter(g => g.items.length))
function add(material) {
  const old = props.model.materials.find(x => x.name.toUpperCase() === material.name.toUpperCase()); if (old) { note.value = m(`Đã có ${old.name} trong danh sách.`, `${old.name} is already in the list.`); return }
  note.value = ''; emit('update', { ...props.model, materials: [...props.model.materials, material], sections: props.model.sections.map(s => (!s.material && material.type === 'Steel' ? { ...s, material: material.name } : s)) })
}
function addSteel() { const row = materialByCode(steel.value); steel.value = ''; if (row) add(fromLibrary(row)) }
function addConcrete() {
  const c = CONCRETE.find(x => x.key === concrete.value); concrete.value = ''; if (!c) return; const row = materialByCode(c.key) ?? materialByCode(`concrete_${c.key.toLowerCase().replace('.', '_')}`)
  const name = c.rule === 'CYLINDER' ? libraryName({ grade: row?.grade, name: c.en, code: c.key }) : c.key
  add(concreteMaterial(name, c.fc, row ? { E: row.properties.elastic_modulus, nu: row.properties.poisson_ratio ?? 0.2, alpha: row.properties.thermal_expansion ?? 1e-5, density: row.properties.density ?? 2400 } : {}))
}
const own = type => { const names = new Set(props.model.materials.map(x => x.name.toUpperCase())); let n = 1; while (names.has(`${type}-${n}`.toUpperCase())) n++; add(type === 'Steel' ? steelMaterial(`Steel-${n}`, 355, 470) : concreteMaterial(`Concrete-${n}`, 25)) }
function change(i, key, event) { const v = Number(event.target.value.trim().replace(',', '.')); emit('update', { ...props.model, materials: props.model.materials.map((x, k) => (k === i ? { ...x, [key]: event.target.value.trim() && Number.isFinite(v) ? v : null } : x)) }) }
function rename(i, event) { const old = props.model.materials[i].name; const name = event.target.value.trim(); if (!name || props.model.materials.some((x, k) => k !== i && x.name.toUpperCase() === name.toUpperCase())) { event.target.value = old; note.value = m('Tên vật liệu phải khác nhau.', 'Material names must differ.'); return } note.value = ''; emit('update', { ...props.model, materials: props.model.materials.map((x, k) => (k === i ? { ...x, name, grade: x.grade === old ? name : x.grade } : x)), sections: props.model.sections.map(s => (s.material === old ? { ...s, material: name } : s)) }) }
function remove(i) { const { name } = props.model.materials[i]; const used = props.model.sections.filter(s => s.material === name).length; if (used && !window.confirm(m(`${used} tiết diện đang dùng ${name}. Vẫn xóa?`, `${used} sections use ${name}. Delete it anyway?`))) return; emit('update', { ...props.model, materials: props.model.materials.filter((_, k) => k !== i) }) }
</script>

<template>
  <section class="panel">
    <h3>{{ m('Vật liệu', 'Materials') }}</h3>
    <div class="line"><label>{{ m('Thêm thép từ thư viện', 'Add steel from the library') }}<select v-model="steel" data-material-steel @change="addSteel"><option value="">{{ m('Chọn mác thép', 'Choose a grade') }}</option><optgroup v-for="g in steelGroups" :key="g.group" :label="g.group"><option v-for="s in g.items" :key="s.code" :value="s.code">{{ m(s.name, s.en) }}: {{ s.Fy }}/{{ s.Fu }}</option></optgroup></select></label>
      <label>{{ m('Thêm bê tông từ thư viện', 'Add concrete from the library') }}<select v-model="concrete" data-material-concrete @change="addConcrete"><option value="">{{ m('Chọn cấp bê tông', 'Choose a class') }}</option><optgroup v-for="g in concretes" :key="g.group" :label="g.group"><option v-for="c in g.items" :key="c.key" :value="c.key">{{ m(c.name, c.en) }}: f'c {{ c.fc }}</option></optgroup></select></label>
      <button type="button" @click="own('Steel')">{{ m('Tự nhập thép', 'Own steel') }}</button><button type="button" @click="own('Concrete')">{{ m('Tự nhập bê tông', 'Own concrete') }}</button></div>
    <p v-if="note" class="alert" role="status">{{ note }}</p>
    <div v-for="k in kinds" :key="k.type" class="table-wrap"><table :data-material-table="k.type"><thead><tr><th>{{ k.type === 'Steel' ? m('Thép', 'Steel') : m('Bê tông', 'Concrete') }}</th><th v-for="f in FIELDS[k.type]" :key="f">{{ HEAD[f] }}</th><th></th></tr></thead>
      <tbody><tr v-for="{ x, i } in k.rows" :key="i"><td><input class="name" :value="x.name" :aria-label="m('Tên vật liệu', 'Material name')" :aria-invalid="checkMaterial(x).includes('name')" @change="rename(i, $event)"></td><td v-for="f in FIELDS[k.type]" :key="f"><input inputmode="decimal" :value="x[f]" :aria-label="`${x.name}: ${HEAD[f]}`" :aria-invalid="checkMaterial(x).includes(f)" @change="change(i, f, $event)"></td><td><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${x.name}`" @click="remove(i)">×</button></td></tr></tbody></table></div>
    <p v-if="!model.materials.length" class="hint">{{ m('Chưa có vật liệu.', 'No materials yet.') }}</p>
    <ul class="hint"><li>{{ m('Ry, Rt chỉ dùng cho khớp dẻo trong SAP2000 (EffFy = Ry·Fy). Mặc định 1,1 theo SAP2000.', 'Ry and Rt serve the hinges of SAP2000 only (EffFy = Ry·Fy). The default 1.1 is that of SAP2000.') }}</li><li>{{ m("f'c của cấp B, mác M là quy đổi gần đúng từ mẫu lập phương, như trong module liên kết.", "f'c of classes B and grades M is converted approximately from the cube strength, as in the connection modules.") }}</li><li>{{ m("E của B, M không có trong thư viện (như B27,5) lấy theo ACI 318: 4700√f'c. Có thể sửa trực tiếp trong bảng.", "Classes missing from the library (such as B27.5) take E from ACI 318: 4700√f'c. It can be changed in the table.") }}</li></ul>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>td{padding:4px 8px}td .name{min-width:150px}input[aria-invalid=true]{border-color:#b3261e}</style>
