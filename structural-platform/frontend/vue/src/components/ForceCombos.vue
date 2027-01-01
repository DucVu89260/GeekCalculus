<script setup>
import { computed, ref } from 'vue'
import { book, pick, pickedOf, usable } from '../sap/force-state.js'
import { shiftPicker } from '../sap/shift-pick.js'

/** Ticks load combinations. Single combinations come first; envelopes stay apart, as a stopgap. */
const props = defineProps({ method: { type: String, required: true }, locale: { type: String, required: true } })
const m = (vi, en) => (props.locale === 'vi' ? vi : en)
const search = ref('')
const combos = computed(() => { const words = search.value.trim().toUpperCase().split(/\s+/).filter(Boolean); return (book.value?.combos ?? []).filter(c => words.every(w => c.name.toUpperCase().includes(w))) })
const picked = computed(() => pickedOf(props.method))
const hasSingle = computed(() => (book.value?.combos ?? []).some(c => usable(c) && !c.envelope))
const groups = computed(() => [
  { id: 'single', title: m('Tổ hợp đơn lẻ (nên dùng)', 'Single combinations (recommended)'), list: combos.value.filter(c => !c.envelope && usable(c)) },
  { id: 'envelope', title: m('Tổ hợp bao Max/Min (tạm dùng)', 'Envelope Max/Min (stopgap)'), list: combos.value.filter(c => c.envelope && usable(c)) },
  { id: 'case', title: m('Trường hợp tải, chưa nhân hệ số', 'Load cases, not factored'), list: combos.value.filter(c => !usable(c)) },
].filter(g => g.list.length))
const toggle = (names, on) => pick(props.method, on ? [...new Set([...picked.value, ...names])] : picked.value.filter(n => !names.includes(n)))
const range = shiftPicker(); let shift = false
// Shift ticks a range of the same group, so a range never takes an envelope by accident.
const tick = (event, group, name) => { const names = range(group.list.map(c => c.name), name, shift); toggle(names, event.target.checked) }
</script>

<template>
  <h4>{{ m(`Tổ hợp ${method}`, `${method} combinations`) }} ({{ picked.length }})</h4>
  <p class="hint">{{ m(`Chỉ tích các tổ hợp ${method}: tệp Excel không cho biết tổ hợp là LRFD hay ASD. Giữ Shift để tích một dải.`, `Tick ${method} combinations only: the Excel file does not say whether a combination is LRFD or ASD. Hold Shift to tick a range.`) }}</p>
  <p v-if="!hasSingle" class="alert">{{ m('Tệp không có tổ hợp đơn lẻ nào. Nên xuất lại từ SAP2000 với các tổ hợp đơn lẻ; tổ hợp bao chỉ nên tạm dùng.', 'The file has no single combination. Export it again from SAP2000 with the single combinations; an envelope is a stopgap only.') }}</p>
  <div class="line"><label>{{ m('Lọc tên tổ hợp', 'Filter combination names') }}<input v-model="search" type="text" data-excel-combo-search></label><button type="button" :disabled="!picked.length" data-excel-no-combos @click="pick(method, [])">{{ m('Bỏ chọn', 'Clear') }}</button></div>
  <section v-for="g in groups" :key="g.id" :data-excel-group="g.id">
    <div class="head"><strong>{{ g.title }}</strong><button v-if="g.id !== 'case'" type="button" :data-excel-all-combos="g.id" @click="toggle(g.list.map(c => c.name), true)">{{ m('Chọn tất cả', 'Select all') }} ({{ g.list.length }})</button></div>
    <div class="list"><label v-for="c in g.list" :key="c.name" :class="{ off: g.id === 'case' }" @click.capture="shift = $event.shiftKey"><input type="checkbox" :disabled="g.id === 'case'" :checked="picked.includes(c.name)" :data-excel-combo="c.name" @change="tick($event, g, c.name)"><span>{{ c.name }}</span></label></div>
  </section>
</template>

<style scoped src="../cfs/panel.css"></style>
<style scoped>
.head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:12px 0 6px;font-size:15px}.head button{padding:5px 11px;font-size:14px}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:2px 12px;max-height:210px;overflow-y:auto;padding:8px 10px;border:1px solid var(--surface-border);border-radius:7px;background:var(--workspace-bg)}
.list label{display:flex;align-items:flex-start;gap:7px;padding:3px 0;font-size:14px;overflow-wrap:anywhere;user-select:none}.list input{width:auto;margin-top:3px;flex:none}.list .off{opacity:.55}
@media(max-width:600px){.list{grid-template-columns:1fr}}
</style>
