<script setup>
import { computed } from 'vue'
import { ringOf } from '../connections/ratio-ring.js'

/** Ratio of required to available strength: the number (when given) and a ring filled clockwise from the top. */
const props = defineProps({ ratio: { type: Number, required: true }, text: { type: String, default: '' } })
const ring = computed(() => ringOf(props.ratio))
</script>
<template><span class="ratio" :class="{ over: ring.over }"><strong v-if="text">{{ text }}</strong><svg viewBox="0 0 36 36" aria-hidden="true" :data-ring="ring.percent"><circle cx="18" cy="18" r="15" fill="none" stroke="#dfe7ee" stroke-width="5.5" /><circle v-if="ring.percent" cx="18" cy="18" r="15" fill="none" :stroke="ring.over ? '#d62b3f' : '#2a7ac0'" stroke-width="5.5" pathLength="100" :stroke-dasharray="ring.percent < 100 ? `${ring.percent} 100` : null" transform="rotate(-90 18 18)" /></svg></span></template>

<style scoped>
.ratio{display:inline-flex;align-items:center;gap:.45em;white-space:nowrap;vertical-align:middle;font-variant-numeric:tabular-nums}.ratio svg{flex:none;width:1.7em;height:1.7em}.ratio.over strong{color:#b3261e}
</style>
