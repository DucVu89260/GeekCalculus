<script setup>
// Fills input fields from a grade of the material library. It goes back to the empty choice, because the filled values stay editable.
defineProps({ groups: { type: Array, required: true }, locale: { type: String, required: true } })
const emit = defineEmits(['pick'])
function choose(event, groups) {
  const item = groups.flatMap(g => g.items).find(i => i.code === event.target.value)
  event.target.value = ''
  if (item) emit('pick', item)
}
</script>

<template>
  <select @change="choose($event, groups)"><option value="">—</option><optgroup v-for="g in groups" :key="g.group" :label="g.group"><option v-for="i in g.items" :key="i.code" :value="i.code">{{ locale === 'vi' ? i.name : i.en }}</option></optgroup></select>
</template>
