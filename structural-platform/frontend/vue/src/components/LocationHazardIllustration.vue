<script setup>
import { computed } from 'vue'
import wind from '../assets/qcvn02/wind.webp'
import seismic from '../assets/qcvn02/seismic.webp'

const props = defineProps({
  kind: { type: String, required: true, validator: value => ['wind', 'seismic'].includes(value) },
  locale: { type: String, required: true },
})
const labels = computed(() => props.locale === 'vi'
  ? { wind: 'Gió tác dụng lên công trình', seismic: 'Gia tốc nền tham chiếu aɡR', note: 'Hình minh họa', ground: 'Chuyển động nền' }
  : { wind: 'Wind acting on a structure', seismic: 'Reference ground acceleration aɡR', note: 'Schematic illustration', ground: 'Ground motion' })
</script>

<template>
  <figure class="hazard-illustration" :data-hazard="kind">
    <img :src="kind === 'wind' ? wind : seismic" :alt="labels[kind]" decoding="async" />
    <figcaption><strong>{{ labels[kind] }}</strong><span>{{ kind === 'seismic' ? labels.ground + ' · ' : '' }}{{ labels.note }}</span></figcaption>
  </figure>
</template>

<style scoped>
.hazard-illustration { margin:0 0 22px; padding:8px 12px 13px; border:1px solid #d3dde3; border-radius:10px; background:#fff; color:#23395d; }
.hazard-illustration img { display:block; width:100%; height:clamp(132px, 19vw, 220px); object-fit:contain; margin-bottom:8px; }
.hazard-illustration figcaption { display:flex; flex-direction:column; gap:4px; text-align:center; line-height:1.5; }
.hazard-illustration strong { font-size:15px; font-weight:600; }
.hazard-illustration span { font-size:12px; color:#53677b; }
</style>
