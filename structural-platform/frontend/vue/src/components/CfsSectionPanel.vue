<script setup>
import { computed, ref } from 'vue'
import { buildSection, defaultSection, grossProperties, saveSection, sectionTypes, suggestedName } from '../cfs/beam-form.js'
import { reasonText } from '../cfs/reasons.js'
import { ownSections, validAssumptions } from '../cfs/standard-sections.js'

const props = defineProps({ locale: { type: String, required: true }, form: { type: Object, required: true }, sections: { type: Array, required: true }, assumed: { type: Object, required: true }, message: { type: String, default: '' }, f: { type: Function, required: true } })
const emit = defineEmits(['store', 'assume', 'say'])
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const name = ref('')
const own = computed(() => ownSections(props.sections))
const types = computed(() => sectionTypes(props.form.scheme))
const type = computed(() => props.form.section.type)

const section = computed(() => buildSection({ ...props.form.section }))
const properties = computed(() => section.value.status === 'COMPUTED' ? grossProperties(section.value) : null)
const outline = computed(() => {
  if (section.value.status !== 'COMPUTED') return ''
  const H = section.value.bounds.height
  return section.value.elements.map((e, i) => `${i ? '' : `M${e.x1} ${H - e.y1}`}${e.kind === 'arc' ? `A${e.radius} ${e.radius} 0 0 ${e.sweepDeg > 0 ? 0 : 1} ${e.x2} ${H - e.y2}` : `L${e.x2} ${H - e.y2}`}`).join('')
})
const viewBox = computed(() => { const b = section.value.bounds; return b ? `-8 -8 ${b.width + 16} ${b.height + 16}` : '0 0 1 1' })
const dimensions = computed(() => type.value === 'BOX'
  ? [['depth', m('Chiều cao', 'Depth')], ['width', m('Chiều rộng', 'Width')], ['thickness', m('Chiều dày', 'Thickness')], ['insideRadius', m('Bán kính uốn trong', 'Inside bend radius')]]
  : [['depth', m('Chiều cao', 'Depth')], ['flangeTop', m('Cánh trên', 'Top flange')], ['flangeBottom', m('Cánh dưới', 'Bottom flange')], ['lipTop', m('Mép trên', 'Top lip')], ['lipBottom', m('Mép dưới', 'Bottom lip')], ['thickness', m('Chiều dày', 'Thickness')], ['insideRadius', m('Bán kính uốn trong', 'Inside bend radius')], ['lipAngleDeg', m('Góc mép (°)', 'Lip angle (°)')]])

const ready = computed(() => props.sections.filter(r => r.builtIn && r.section.type === type.value))
const families = computed(() => [...new Set(ready.value.map(r => r.family))])
const same = (a, b) => Object.keys(b).every(k => a[k] === b[k])
const active = computed(() => ready.value.find(r => same(props.form.section, r.section)) ?? null)
const lastFamily = ref('')
const family = computed(() => active.value?.family ?? (families.value.includes(lastFamily.value) ? lastFamily.value : ''))
const thicknesses = computed(() => ready.value.filter(r => r.family === family.value))
function use(row) { props.form.section = { ...row.section }; emit('say', m(`Đang dùng ${row.name}.`, `Using ${row.name}.`)) }
function chooseFamily(id) {
  lastFamily.value = id
  const rows = ready.value.filter(r => r.family === id)
  use(rows.find(r => r.section.thickness === props.form.section.thickness) ?? rows[0])
}
function changeType(value) { const first = props.sections.find(r => r.builtIn && r.section.type === value); props.form.section = first ? { ...first.section } : defaultSection(value) }

function store() {
  const label = name.value.trim() || suggestedName(props.form.section)
  if (props.sections.some(r => r.builtIn && r.name === label)) { emit('say', m(`${label} là tên trong thư viện có sẵn; hãy đặt tên khác.`, `${label} is a ready-made section; choose another name.`)); return }
  const rows = saveSection(own.value, label, props.form.section)
  if (!rows) { emit('say', m('Tiết diện chưa hợp lệ nên chưa lưu.', 'The section is not valid, so it was not saved.')); return }
  emit('store', rows, m(`Đã lưu ${label}.`, `Saved ${label}.`)); name.value = ''
}
function remove(row) { if (window.confirm(m(`Xóa ${row.name} khỏi thư viện?`, `Delete ${row.name} from the library?`))) emit('store', own.value.filter(r => r.name !== row.name), m(`Đã xóa ${row.name}.`, `Deleted ${row.name}.`)) }

const draft = ref({ ...props.assumed })
const labels = computed(() => [['lipC', m('Mép C (mm)', 'C lip (mm)')], ['lipZ', m('Mép Z (mm)', 'Z lip (mm)')], ['lipAngleZ', m('Góc mép Z (°)', 'Z lip angle (°)')], ['insideRadius', m('Bán kính uốn trong C, Z, hộp (mm)', 'Inside bend radius, C, Z and box (mm)')]])
function assume() {
  if (!validAssumptions(draft.value)) { emit('say', m('Kích thước giả định nằm ngoài khoảng cho phép.', 'The assumed dimensions are out of range.')); return }
  emit('assume', { ...draft.value })
}
</script>

<template>
  <section id="cfs-section" class="panel"><h3>02 · {{ m('Tiết diện', 'Section') }}</h3>
    <div class="choices"><button v-for="t in types" :key="t" type="button" :class="{ active: type === t }" :aria-pressed="type === t" @click="changeType(t)">{{ t === 'BOX' ? m('Hộp', 'Box') : t }}</button></div>
    <p v-if="!types.includes(type)" class="alert" role="alert">{{ m('Sơ đồ có nối chồng chỉ dùng xà gồ Z. Bấm Z để đổi tiết diện, hoặc đổi sơ đồ ở mục 04.', 'The lapped scheme uses Z sections only. Click Z to change the section, or change the scheme in part 04.') }}</p>
    <p v-else-if="types.length === 1" class="hint">{{ m('Sơ đồ có nối chồng chỉ dùng xà gồ Z. Muốn dùng C hoặc hộp, đổi sơ đồ ở mục 04.', 'The lapped scheme uses Z sections only. For C or box, change the scheme in part 04.') }}</p>
    <h4 id="cfs-library">{{ m('Thư viện có sẵn', 'Ready-made library') }}</h4>
    <p class="group-label">{{ type === 'BOX' ? m('Rộng × cao (mm)', 'Width × depth (mm)') : type === 'Z' ? m('Cao × cánh trên × cánh dưới (mm)', 'Depth × top flange × bottom flange (mm)') : m('Cao × cánh (mm)', 'Depth × flange (mm)') }}</p>
    <div class="choices"><button v-for="id in families" :key="id" type="button" :class="{ active: family === id }" :aria-pressed="family === id" @click="chooseFamily(id)">{{ id }}</button></div>
    <template v-if="family"><p class="group-label">{{ m('Chiều dày (mm)', 'Thickness (mm)') }}</p>
      <div class="choices"><button v-for="r in thicknesses" :key="r.name" type="button" :class="{ active: active?.name === r.name }" :aria-pressed="active?.name === r.name" @click="use(r)">{{ f(r.section.thickness, 1) }}</button></div></template>
    <details><summary>{{ m(`Kích thước mặc định: mép ${assumed.lipC}/${assumed.lipZ} mm, góc mép Z ${assumed.lipAngleZ}°, bán kính uốn trong ${assumed.insideRadius} mm`, `Default dimensions: lips ${assumed.lipC}/${assumed.lipZ} mm, Z lip angle ${assumed.lipAngleZ}°, inside bend radius ${assumed.insideRadius} mm`) }}</summary>
      <p class="hint">{{ m('Danh mục chỉ cho chiều cao, cánh và chiều dày. Hãy sửa các giá trị dưới đây theo nhà sản xuất; thay đổi áp dụng cho cả thư viện có sẵn.', 'The list only gives depth, flanges and thickness. Change these values to match the manufacturer; they apply to the whole ready-made library.') }}</p>
      <div class="fields"><label v-for="[key, label] in labels" :key="key">{{ label }}<input v-model.number="draft[key]" type="number" min="0" step="any"></label></div>
      <button type="button" @click="assume">{{ m('Áp dụng cho thư viện', 'Apply to the library') }}</button></details>

    <h4 id="cfs-dimensions">{{ m('Kích thước tiết diện đang chọn', 'Dimensions of the chosen section') }}</h4>
    <div class="section-layout">
      <div>
        <div class="fields"><label v-for="[key, label] in dimensions" :key="key">{{ label }}<input v-model.number="form.section[key]" type="number" step="any" min="0"></label></div>
        <p class="hint">{{ m('Kích thước ngoài, mm. Muốn dùng bán kính uốn khác cho một nhịp, sửa ở đây, lưu vào thư viện rồi chọn tên đó cho nhịp.', 'Out-to-out dimensions, mm. To use another bend radius in one span, change it here, save the section to the library and pick that name for the span.') }}</p>
        <p v-if="section.status !== 'COMPUTED'" class="alert" role="alert">{{ reasonText(section.reason, locale === 'vi') }}</p>
      </div>
      <figure><svg v-if="outline" :viewBox="viewBox" role="img" :aria-label="m('Hình tiết diện', 'Section outline')"><path :d="outline" fill="none" stroke="#355e86" :stroke-width="form.section.thickness" /></svg></figure>
      <dl v-if="properties" class="properties">
        <div><dt>A</dt><dd>{{ f(properties.A, 1) }} mm²</dd></div><div><dt>Ix</dt><dd>{{ f(properties.Ix / 1e4) }} cm⁴</dd></div><div><dt>Iy</dt><dd>{{ f(properties.Iy / 1e4) }} cm⁴</dd></div>
        <div><dt>J</dt><dd>{{ f(properties.J, 1) }} mm⁴</dd></div><div v-if="type !== 'BOX'"><dt>Cw</dt><dd>{{ f(properties.Cw / 1e6, 1) }} cm⁶</dd></div><div><dt>{{ m('Khối lượng', 'Mass') }}</dt><dd>{{ f(properties.A * 7.85e-3) }} kg/m</dd></div>
      </dl>
    </div>
    <h4>{{ m('Thư viện của tôi', 'My library') }}</h4>
    <div class="line"><label>{{ m('Tên tiết diện', 'Section name') }}<input v-model="name" type="text" :placeholder="suggestedName(form.section)" maxlength="60"></label><button type="button" @click="store">{{ m('Lưu vào thư viện', 'Save to library') }}</button></div>
    <p class="hint" role="status">{{ message || m('Lưu trên trình duyệt này, theo tài khoản.', 'Stored in this browser, per account.') }}</p>
    <ul v-if="own.length" class="library"><li v-for="row in own" :key="row.name"><button type="button" :disabled="!types.includes(row.section.type)" @click="use(row)">{{ row.name }}</button><button type="button" class="remove" :aria-label="`${m('Xóa', 'Delete')} ${row.name}`" @click="remove(row)">×</button></li></ul>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.group-label{margin:12px 0 6px;color:var(--muted-ink);font-size:14px}details{margin-top:14px;font-size:15px}summary{cursor:pointer;line-height:1.6}
.section-layout{display:grid;grid-template-columns:minmax(0,1fr) 150px 180px;gap:20px}.section-layout figure{margin:0}.section-layout figure svg{width:100%;height:200px}
.properties{margin:0;font-size:15px}.properties div{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--surface-border)}.properties dt{color:var(--muted-ink)}.properties dd{margin:0;font-variant-numeric:tabular-nums}
.library{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 0;padding:0;list-style:none}.library li{display:flex}.library li button:first-child{border-radius:7px 0 0 7px}.library .remove{border-left:0;border-radius:0 7px 7px 0}
@media(max-width:1200px){.section-layout{grid-template-columns:1fr 1fr}.section-layout>div:first-child{grid-column:1/-1}}
</style>
