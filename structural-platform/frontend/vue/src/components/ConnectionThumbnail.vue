<script setup>
import SteelJointIcon from './SteelJointIcon.vue'
import { computed } from 'vue'

const metal = '#466c93'
const props = defineProps({
  connection: { type: Object, default: null },
  thumbnail: { type: String, default: '' },
  group: { type: String, default: '' },
  label: { type: String, default: '' },
})

const id = computed(() => {
  const connection = props.connection
  if (props.thumbnail) return props.thumbnail
  // The eccentric groups share registry thumbnails with other connections.
  if (['bolt_group', 'weld_group'].includes(connection?.id)) return connection.id
  return connection?.thumbnail || connection?.id || ''
})
const groupId = computed(() => props.connection?.group || props.group || (['base', 'anchorage'].includes(id.value) ? 'anchorage' : 'steel'))
const accessibleLabel = computed(() => props.label || props.connection?.name_en || props.connection?.name_vi || 'Connection illustration')
const isAnchorage = computed(() => groupId.value === 'anchorage')
const mode = computed(() => {
  if (['embedded_plate', 'anchor_channel'].includes(id.value)) return 'embedded'
  if (['headed_anchor', 'hooked_anchor', 'expansion_anchor', 'undercut_anchor', 'screw_anchor', 'adhesive_anchor'].includes(id.value)) return 'anchor'
  return 'base'
})
</script>

<template>
  <svg class="connection-thumbnail" viewBox="0 0 180 112" role="img" :aria-label="accessibleLabel" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <title>{{ accessibleLabel }}</title>
    <rect width="180" height="112" fill="white"/>
    <template v-if="isAnchorage">
      <g stroke="#385572" stroke-width="2.6" stroke-linejoin="round">
        <path d="M10 61H152L170 48H28Z" fill="#edf2f6"/>
        <path d="M10 61H152V103H10Z" fill="#d9e6f0"/>
        <path d="M152 61L170 48V90L152 103Z" fill="#8fa5bb"/>
        <path d="M18 73l4 3m7 17 4-4m89-14 3-3m11 22 5-3M77 84l3-3" stroke-width="3" opacity=".5"/>
      </g>
      <g v-if="mode === 'anchor'" stroke="#0d2949" stroke-width="3">
        <g v-for="x in [54,116]" :key="x" :transform="'translate('+x+' 0)'">
          <rect v-if="id === 'adhesive_anchor'" x="-11" y="55" width="22" height="41" rx="6" fill="#f4a52b" stroke="#ba6711"/>
          <path v-if="id === 'hooked_anchor'" :d="x===54 ? 'M0 16V91H21' : 'M0 16V81a11 11 0 0 1 -22 0v-6'" fill="none" stroke-width="9" stroke-linejoin="round"/>
          <rect v-else x="-5" y="11" width="10" height="79" rx="2" :fill="metal"/>
          <path d="M-5 15h10m-10 5h10" stroke="#93aac2"/>
          <path d="M-12 28L-7 24H7L12 28V37H-12Z" fill="#ffbf0b"/>
          <path d="M-16 37h32v6h-32Z" fill="#9ec4e6"/>
          <path v-if="id === 'headed_anchor'" d="M-16 84h32v8h-32ZM-8 92H8v5H-8Z" fill="#648cb2"/>
          <g v-else-if="id === 'expansion_anchor'">
            <path d="M-8 59H8L12 85H-12Z" fill="#789bb9"/>
            <path d="M0 70L10 94H-10Z" fill="#ffbf0b"/>
          </g>
          <path v-else-if="id === 'undercut_anchor'" d="M-5 75L-19 90V95H19V90L5 75Z" fill="#ffbf0b"/>
          <path v-else-if="id === 'screw_anchor'" d="M-10 56l20 5m-20 4 20 5m-20 4 20 5m-20 4 20 5" stroke-width="5"/>
          <path v-else-if="id === 'adhesive_anchor'" d="M-5 62l10 4m-10 5 10 4m-10 5 10 4" stroke="#afc7da"/>
        </g>
      </g>
      <g v-else-if="mode === 'embedded'" stroke="#0d2949" stroke-width="3">
        <path d="M49 54V89M117 54V89" stroke-width="8"/>
        <path d="M37 84H61V92H37ZM105 84H129V92H105Z" fill="#ffbf0b"/>
        <path d="M24 52H140L156 40H40Z" fill="#9ec4e6"/>
        <path d="M24 52H140V61H24Z" fill="#466c93"/>
        <path d="M140 52L156 40V49L140 61Z" fill="#112b45"/>
        <g v-if="id === 'anchor_channel'">
          <path d="M29 51V30H48M135 51V30H116" fill="none" stroke-width="7"/>
          <path d="M82 10V44M64 42H100" stroke="#ffbf0b" stroke-width="8"/>
        </g>
        <g v-else>
          <path d="M50 43V18H114V43Z" :fill="metal"/>
          <path d="M50 18L60 11H124L114 18Z" fill="#9ec4e6"/>
          <path d="M114 18L124 11V36L114 43Z" fill="#193955"/>
          <path d="M50 44H114" stroke="#ffbf0b" stroke-width="5"/>
        </g>
      </g>
      <g v-else stroke="#0d2949" stroke-width="3" stroke-linejoin="round">
        <path d="M21 51H145L161 40H37Z" fill="#9ec4e6"/>
        <path d="M21 51H145V60H21Z" fill="#466c93"/>
        <path d="M145 51L161 40V49L145 60Z" fill="#102942"/>
        <path d="M60 16L76 6H123L107 16Z" fill="#9ec4e6"/>
        <path d="M60 16H107V23H88V43H107V50H60V43H79V23H60Z" fill="#466c93"/>
        <path d="M107 16L123 6V13L107 23ZM88 23L104 13V36L88 43ZM107 43L123 33V40L107 50Z" :fill="metal"/>
        <path v-if="id === 'stiffened_base'" d="M41 50L78 23V50ZM128 50L90 23V50Z" fill="#9ec4e6"/>
        <path v-if="id === 'shear_lug'" d="M75 60H94V89H75ZM94 60H104V82L94 89Z" :fill="metal"/>
        <g v-for="x in (id === 'simple_base' ? [50,117] : [32,134])" :key="x" :transform="'translate('+x+' 0)'">
          <path :d="id === 'moment_base' ? 'M0 33V94M-10 94H10' : 'M0 33V84M-6 84H6'" stroke-width="6"/>
          <path d="M-8 40L-5 37H5L8 40V49H-8Z" fill="#ffbf0b"/>
        </g>
        <path v-if="id === 'moment_base'" d="M45 38V29H55V38ZM119 38V29H129V38Z" fill="#ffbf0b"/>
      </g>
    </template>

    <SteelJointIcon v-else :kind="id" />
  </svg>
</template>

<style scoped>
.connection-thumbnail { display: block; width: 100%; height: auto; overflow: hidden; border-radius: 8px; }
</style>
