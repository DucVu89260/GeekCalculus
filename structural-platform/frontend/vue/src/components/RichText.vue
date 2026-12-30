<script setup>
import { computed } from 'vue'
import { markup } from '../cfs/beam-report.js'

/** Text with _{sub} and ^{super} marks. */
const props = defineProps({ value: { type: String, default: '' } })
const parts = computed(() => markup(props.value))
</script>
<template><span><component :is="p.style || 'span'" v-for="(p, i) in parts" :key="i">{{ p.text }}</component></span></template>
