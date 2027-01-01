<script setup>
import { computed, ref } from 'vue'
// Fills input fields from an item of the library and keeps showing it while the fields hold its values (`current`, by property).
// Once a value is edited the select reads "own input". `code` is the stored choice; without it the choice lives in this component.
const props = defineProps({ groups: { type: Array, required: true }, locale: { type: String, required: true }, current: { type: Object, required: true }, code: { type: String, default: undefined } })
const emit = defineEmits(['pick'])
const picked = ref('')
const find = code => props.groups.flatMap(g => g.items).find(i => i.code === code) ?? null
const shown = computed(() => { const item = find(props.code ?? picked.value); return item && Object.entries(props.current).every(([k, v]) => item[k] === undefined || item[k] === v) ? item.code : '' })
function choose(event) { picked.value = event.target.value; const item = find(picked.value); if (item || props.code !== undefined) emit('pick', item) }
</script>

<template>
  <select :value="shown" @change="choose"><option value="">{{ locale === 'vi' ? 'Tự nhập số liệu' : 'Own input' }}</option><optgroup v-for="g in groups" :key="g.group" :label="g.group"><option v-for="i in g.items" :key="i.code" :value="i.code">{{ locale === 'vi' ? i.name : i.en }}</option></optgroup></select>
</template>
