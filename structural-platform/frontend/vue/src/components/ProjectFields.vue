<script setup>
import { materialsOf } from '../../../../materials/library.mjs'
import { visible } from '../../../../standards/project/fields.mjs'

/** The fields of one section of standards/project/fields.json. Line tables and places have their own parts. */
const props = defineProps({ locale: { type: String, required: true }, fields: { type: Array, required: true }, data: { type: Object, required: true }, errors: { type: Object, default: () => ({}) }, placeholders: { type: Object, default: () => ({}) } })
const m = (a, b) => (props.locale === 'vi' ? a : b)
const say = pair => pair[props.locale === 'vi' ? 0 : 1]
const set = (key, value) => { if (value === '' || value === null || value === undefined) delete props.data[key]; else props.data[key] = value }
const unit = u => (u === 'year' ? m('năm', 'years') : u)
const REASONS = { type: ['Giá trị không hợp lệ', 'Invalid value'], range: ['Ngoài khoảng cho phép', 'Out of range'], option: ['Hãy chọn trong danh sách', 'Choose from the list'], length: ['Quá dài', 'Too long'], map: ['Phải là link Google Maps', 'Must be a Google Maps link'], lines: ['Có dòng không hợp lệ', 'A line is invalid'], unknown: ['Trường không còn dùng', 'No longer used'] }
const reason = key => REASONS[props.errors[key]] && say(REASONS[props.errors[key]])
const gone = f => props.data[f.key] && !materialsOf(f.category).some(r => r.code === props.data[f.key])
</script>

<template>
  <div class="fields"><template v-for="f in fields" :key="f.key"><label v-if="f.kind !== 'check' && visible(f, data)" :class="{ long: ['long', 'map'].includes(f.kind) }"><span>{{ say(f.label) }}<template v-if="f.unit"> ({{ unit(f.unit) }})</template></span>
    <select v-if="f.kind === 'select'" :value="data[f.key] ?? ''" :data-field="f.key" @change="set(f.key, $event.target.value)"><option value="">{{ placeholders[f.key] ?? m('Chưa chọn', 'Not chosen') }}</option><option v-for="o in f.options" :key="o[0]" :value="o[0]">{{ m(o[1], o[2]) }}</option></select>
    <select v-else-if="f.kind === 'material'" :value="data[f.key] ?? ''" :data-field="f.key" @change="set(f.key, $event.target.value)"><option value="">{{ m('Chưa chọn', 'Not chosen') }}</option><option v-if="gone(f)" :value="data[f.key]">{{ data[f.key] }} ({{ m('không còn dùng được trong DB vật liệu', 'no longer offered by the material library') }})</option><option v-for="r in materialsOf(f.category)" :key="r.code" :value="r.code">{{ m(r.name_vi, r.name_en) }}</option></select>
    <textarea v-else-if="f.kind === 'long'" :value="data[f.key] ?? ''" :data-field="f.key" :maxlength="f.max" rows="2" @input="set(f.key, $event.target.value)"></textarea>
    <input v-else-if="f.kind === 'num'" :value="data[f.key] ?? ''" type="number" step="any" :min="f.min" :max="f.max" :data-field="f.key" :aria-invalid="Boolean(errors[f.key])" @input="set(f.key, $event.target.value === '' ? null : Number($event.target.value))">
    <input v-else :value="data[f.key] ?? ''" type="text" :maxlength="f.max" :data-field="f.key" :aria-invalid="Boolean(errors[f.key])" @input="set(f.key, $event.target.value)">
    <em v-if="reason(f.key)" role="alert">{{ reason(f.key) }}</em></label></template></div>
  <template v-for="f in fields" :key="f.key"><label v-if="f.kind === 'check' && visible(f, data)" class="check"><input type="checkbox" :checked="data[f.key] === true" :data-field="f.key" @change="set(f.key, $event.target.checked || null)">{{ say(f.label) }}</label></template>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.fields{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}.fields input,.fields select,.fields textarea{width:100%;min-width:0;font:inherit;font-size:15px}.fields textarea{padding:8px 10px;resize:vertical}.long{grid-column:1/-1}em{color:#b3261e;font-style:normal;font-size:13px}[aria-invalid=true]{border-color:#b3261e!important}
</style>
