<script setup>
import loading from './loading.webp'
import steel from './steel.webp'
import concrete from './rc.webp'

defineProps({ group: { type: String, required: true }, label: { type: String, required: true } })
const illustrations = { loads: loading, steel, concrete }
</script>

<template>
  <img class="structure-illustration" :src="illustrations[group] ?? loading" :alt="label" />
</template>

<style scoped>
.structure-illustration {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 320 / 210;
  object-fit: contain;
  background: #f4f6f8;
  border-radius: 16px;
}
</style>
