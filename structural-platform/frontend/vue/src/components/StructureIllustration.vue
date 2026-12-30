<script setup>
import steel from './steel.webp'
import concrete from './rc.webp'

defineProps({ group: { type: String, required: true }, label: { type: String, required: true } })
</script>

<template>
  <img
    v-if="group === 'steel' || group === 'concrete'"
    class="structure-illustration structure-render"
    :src="group === 'steel' ? steel : concrete"
    :alt="label"
  />
  <svg v-else class="structure-illustration" viewBox="0 0 320 210" role="img" :aria-label="label">
    <rect width="320" height="210" rx="16" fill="#f4f6f8" />
    <path d="M28 178 170 202 297 161 157 135Z" fill="#e2e9ef" />
    <g fill="none" stroke="#dae2e9" stroke-width="1">
      <path d="M30 157 288 157M30 130 288 130M30 103 288 103M30 76 288 76M60 48V185M100 35V191M140 30V195M180 30V195M220 35V186M260 48V178" />
    </g>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M109 173V83L168 51 227 84V178M109 83 227 84M109 113 227 114M109 143 227 144M148 82V175M187 83V177" stroke="#6d8297" stroke-width="5" />
      <path d="M109 83 168 51 227 84" stroke="#365579" stroke-width="6" />
      <g stroke="#365579" stroke-width="3">
        <path d="M140 24V55m-6-8 6 8 6-8M176 17V47m-6-8 6 8 6-8M209 32V65m-6-8 6 8 6-8" />
        <path d="M35 108H88m-8-6 8 6-8 6M30 139H88m-8-6 8 6-8 6M246 122h40m-8-6 8 6-8 6" />
        <path d="m82 187 19-5 15 9 18-10 16 10 16-8 21 9" />
      </g>
      <path d="M33 83h34q15 0 15-10t-16-10M253 48h17q14 0 14 10t-13 10" stroke="#8ba1b6" stroke-width="2" />
      <circle cx="265" cy="156" r="13" fill="#e6edf5" stroke="#8ba1b6" stroke-width="2" />
      <path d="M265 146v20m-5-15 10 10m0-10-10 10" stroke="#365579" stroke-width="2" />
    </g>
  </svg>
</template>

<style scoped>
.structure-illustration { display: block; width: 100%; height: auto; border-radius: 16px; }
.structure-render { aspect-ratio: 320 / 210; object-fit: contain; background: #f4f6f8; }
</style>
