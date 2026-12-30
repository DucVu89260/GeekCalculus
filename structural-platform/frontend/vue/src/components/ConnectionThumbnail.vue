<script setup>
import { computed, useId } from 'vue'

const uid = useId()
const metal = 'url(#' + uid + '-metal)'
const props = defineProps({
  connection: { type: Object, default: null },
  thumbnail: { type: String, default: '' },
  group: { type: String, default: '' },
  label: { type: String, default: '' },
})

const id = computed(() => props.thumbnail || props.connection?.thumbnail || props.connection?.id || '')
const groupId = computed(() => props.connection?.group || props.group || (['base', 'anchorage'].includes(id.value) ? 'anchorage' : 'steel'))
const accessibleLabel = computed(() => props.label || props.connection?.name_en || props.connection?.name_vi || 'Connection illustration')
const isAnchorage = computed(() => groupId.value === 'anchorage')
const mode = computed(() => {
  const value = id.value
  if (value === 'base' || ['simple_base', 'moment_base', 'stiffened_base', 'shear_lug'].includes(value)) return 'base'
  if (value === 'moment') return 'moment'
  if (value === 'shear' || value === 'simple') return 'shear'
  if (isAnchorage.value) {
    if (['embedded_plate', 'anchor_channel'].includes(value)) return 'embedded'
    if (['headed_anchor', 'hooked_anchor', 'expansion_anchor', 'undercut_anchor', 'screw_anchor', 'adhesive_anchor'].includes(value)) return 'anchor'
    return 'anchorage'
  }
  if (value === 'brace_gusset' || value === 'hss_slotted_gusset' || value === 'clevis_pin' || value === 'truss_node' || value === 'cross_brace' || value.includes('brace') || value.includes('truss') || value.includes('clevis')) return 'brace'
  if (value.includes('splice')) return 'splice'
  if (value.startsWith('hss_')) return 'hss'
  if (['purlin_girt_cleat', 'support_bracket', 'facade_attachment', 'hanger_connection', 'crane_rail_attachment'].includes(value)) return 'secondary'
  if (value === 'rbs' || value === 'wuf_w' || value === 'double_tee_moment' || value === 'slotted_web' || value === 'special_moment_system' || value.includes('moment') || props.connection?.family === 'moment' || props.connection?.family === 'seismic') return 'moment'
  if (props.connection?.family === 'simple_shear' || value.includes('shear') || value.includes('seat')) return 'shear'
  return 'steel'
})
const isWelded = computed(() => /welded|wuf|direct_welded|haunched/.test(id.value))
const isBolted = computed(() => !isWelded.value && /bolted|anchor|shear|plate|splice|hss|cleat|seat|bracket|base|gusset|flange_angle_moment/.test(id.value))
</script>

<template>
  <svg class="connection-thumbnail" viewBox="0 0 180 112" role="img" :aria-label="accessibleLabel" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <title>{{ accessibleLabel }}</title>
    <rect x="1" y="1" width="178" height="110" rx="10" fill="#f3f6fa" stroke="#d4dce2" />

    <defs>
      <linearGradient :id="uid+'-metal'">
        <stop stop-color="#142f4c"/><stop offset=".32" stop-color="#6187ad"/>
        <stop offset=".53" stop-color="#2c5178"/><stop offset="1" stop-color="#122842"/>
      </linearGradient>
      <linearGradient :id="uid+'-stone'" x2=".25" y2="1">
        <stop stop-color="#e2e9ef"/><stop offset="1" stop-color="#a8bbca"/>
      </linearGradient>
    </defs>
    <template v-if="isAnchorage">
      <g stroke="#829ab0" stroke-linejoin="round">
        <path d="M10 61H152L170 48H28Z" fill="#edf2f6"/>
        <path d="M10 61H152V103H10Z" :fill="'url(#'+uid+'-stone)'"/>
        <path d="M152 61L170 48V90L152 103Z" fill="#8fa5bb"/>
        <path d="M18 73l4 3m7 17 4-4m89-14 3-3m11 22 5-3M77 84l3-3" stroke-width="3" opacity=".5"/>
      </g>
      <g v-if="mode === 'anchor'" stroke="#173657" stroke-width="1.6">
        <g v-for="x in [54,116]" :key="x" :transform="'translate('+x+' 0)'">
          <rect v-if="id === 'adhesive_anchor'" x="-11" y="55" width="22" height="41" rx="6" fill="#f4a52b" stroke="#ba6711"/>
          <path v-if="id === 'hooked_anchor'" :d="x===54 ? 'M0 16V91H21' : 'M0 16V81a11 11 0 0 1 -22 0v-6'" fill="none" stroke-width="9" stroke-linejoin="round"/>
          <rect v-else x="-5" y="11" width="10" height="79" rx="2" :fill="metal"/>
          <path d="M-5 14h10m-10 5h10m-10 5h10" stroke="#93aac2"/>
          <path d="M-12 26h24v11h-24Z" :fill="metal"/>
          <path d="M-16 37h32v5h-32Z" fill="#ffc03d"/>
          <path v-if="id === 'headed_anchor'" d="M-16 84h32v8h-32ZM-8 92H8v5H-8Z" fill="#234365"/>
          <g v-else-if="id === 'expansion_anchor'">
            <path d="M-8 59H8L12 85H-12Z" fill="#789bb9"/>
            <path d="M0 70L10 94H-10Z" fill="#f8b434"/>
          </g>
          <path v-else-if="id === 'undercut_anchor'" d="M-5 75L-19 90V95H19V90L5 75Z" fill="#345b81"/>
          <path v-else-if="id === 'screw_anchor'" d="M-10 56l20 5m-20 4 20 5m-20 4 20 5m-20 4 20 5" stroke-width="5"/>
          <path v-else-if="id === 'adhesive_anchor'" d="M-5 62l10 4m-10 5 10 4m-10 5 10 4" stroke="#afc7da"/>
        </g>
      </g>
      <g v-else-if="mode === 'embedded'" stroke="#173657" stroke-width="2">
        <path d="M49 54V89M117 54V89M37 89H61M105 89H129" stroke-width="8"/>
        <path d="M24 52H140L156 40H40Z" fill="#7296b5"/>
        <path d="M24 52H140V61H24Z" fill="#213e61"/>
        <path d="M140 52L156 40V49L140 61Z" fill="#112b45"/>
        <g v-if="id === 'anchor_channel'">
          <path d="M29 51V30H48M135 51V30H116" fill="none" stroke-width="7"/>
          <path d="M82 10V44M64 42H100" stroke="#e49c1d" stroke-width="8"/>
        </g>
        <path v-else d="M50 43V18H114V43Z" :fill="metal"/>
      </g>
      <g v-else stroke="#142f4c" stroke-width="1.5" stroke-linejoin="round">
        <path d="M21 51H145L161 40H37Z" fill="#7397b6"/>
        <path d="M21 51H145V60H21Z" fill="#223e60"/>
        <path d="M145 51L161 40V49L145 60Z" fill="#102942"/>
        <path d="M60 16L76 6H123L107 16Z" fill="#a1b9cf"/>
        <path d="M60 16H107V23H88V43H107V50H60V43H79V23H60Z" fill="#294c71"/>
        <path d="M107 16L123 6V13L107 23ZM88 23L104 13V36L88 43ZM107 43L123 33V40L107 50Z" :fill="metal"/>
        <path v-if="id === 'stiffened_base'" d="M41 50L78 23V50ZM128 50L90 23V50Z" fill="#7197b8"/>
        <path v-if="id === 'shear_lug'" d="M75 60H94V89H75Z" :fill="metal"/>
        <g v-for="x in (id === 'simple_base' ? [50,117] : [32,134])" :key="x" :transform="'translate('+x+' 0)'">
          <path :d="id === 'moment_base' ? 'M0 33V94M-10 94H10' : 'M0 33V84M-6 84H6'" stroke-width="6"/>
          <path d="M-7 39H7V47H-7ZM-10 47H10V50H-10Z" fill="#ffbd32"/>
        </g>
        <path v-if="id === 'moment_base'" d="M45 38V29H55V38ZM119 38V29H129V38Z" fill="#ffbd32"/>
      </g>
    </template>

    <template v-else-if="mode === 'brace'">
      <path d="M15 87 87 48 163 87" fill="none" stroke="#527796" stroke-width="12" stroke-linecap="square" />
      <path d="m67 59 22-19 24 20-25 19z" fill="#d9e0e5" stroke="#365d7e" stroke-width="2" />
      <path d="m78 54 20 17m-24-1 19-17" stroke="#365d7e" stroke-width="2" />
      <circle cx="87" cy="59" r="3.5" fill="#ffc341" /><circle cx="77" cy="67" r="3.5" fill="#ffc341" /><circle cx="98" cy="67" r="3.5" fill="#ffc341" />
      <path v-if="id === 'clevis_pin'" d="M22 82v12m-5-6h10m116-8v12m-5-6h10" stroke="#294966" stroke-width="3" />
      <path v-if="id === 'cross_brace'" d="M16 27 163 95M16 95 163 27" stroke="#426489" stroke-width="6" opacity=".9" />
      <path v-if="id === 'truss_node'" d="M87 48V15M67 59 43 22m45 37 42-36" stroke="#527796" stroke-width="7" />
    </template>

    <template v-else-if="mode === 'hss'">
      <g fill="#426489" stroke="#294966" stroke-width="2">
        <rect x="74" y="14" width="32" height="84" rx="3" />
        <rect v-if="!id.includes('_k_n')" x="16" y="39" width="60" height="27" rx="3" />
        <rect v-if="id.includes('_x')" x="104" y="39" width="60" height="27" rx="3" />
      </g>
      <g fill="#f2f4f5" stroke="#456a86" stroke-width="1.2">
        <rect x="80" y="21" width="20" height="70" rx="2" />
        <rect v-if="!id.includes('_k_n')" x="21" y="45" width="49" height="15" rx="2" />
        <rect v-if="id.includes('_x')" x="110" y="45" width="49" height="15" rx="2" />
      </g>
      <g v-if="id.includes('_k_n')" fill="#426489" stroke="#294966" stroke-width="2" stroke-linejoin="round">
        <path d="M14 21 79 41v13L14 35z" />
        <path d="M14 77 79 58v13L14 91z" />
        <path d="m23 27 47 15m-47 41 47-14" fill="none" stroke="#e4e9ed" stroke-width="3" />
      </g>
      <path v-if="id.includes('plate') || id.includes('bolted')" d="M69 34h42v38H69z" fill="none" stroke="#ffc341" stroke-width="4" />
      <path v-if="id.includes('through')" d="M86 15v83" stroke="#ffc341" stroke-width="4" />
      <circle v-if="id.includes('bolted')" cx="90" cy="41" r="3" fill="#ffc341" /><circle v-if="id.includes('bolted')" cx="90" cy="65" r="3" fill="#ffc341" />
    </template>

    <template v-else-if="mode === 'splice'">
      <path v-if="id.includes('column')" d="M68 10h44v8H94v76h18v8H68v-8h18V18H68z" fill="#527796" stroke="#294966" stroke-width="1.5" />
      <template v-else>
        <path d="M13 41h154v11H13zM13 64h154v11H13z" fill="#527796" stroke="#294966" stroke-width="1.5" />
        <path d="M13 50h154v16H13z" fill="#426489" stroke="#294966" stroke-width="1.5" />
      </template>
      <rect v-if="!id.includes('column')" x="75" y="31" width="30" height="57" rx="1" fill="#d9e0e5" stroke="#365d7e" stroke-width="2" />
      <rect v-if="id.includes('column')" x="62" y="47" width="56" height="25" fill="#d9e0e5" stroke="#365d7e" stroke-width="2" />
      <g v-if="isBolted" fill="#ffc341" stroke="#8b6a2d" stroke-width="1">
        <circle v-for="x in [81, 99]" :key="`splice-x-${x}`" :cx="x" cy="42" r="3" />
        <circle v-for="x in [81, 99]" :key="`splice-y-${x}`" :cx="x" cy="78" r="3" />
      </g>
      <path v-if="isWelded" d="M70 35l5 4-5 4 5 4m25-12 5 4-5 4 5 4" fill="none" stroke="#c27e50" stroke-width="2" />
    </template>

    <template v-else>
      <path d="M67 11h46v8H94v78h19v8H67v-8h19V19H67z" fill="#527796" stroke="#294966" stroke-width="1.5" />
      <path d="M15 40h57v11H15zM15 61h57v11H15z" fill="#527796" stroke="#294966" stroke-width="1.5" />

      <g v-if="mode === 'moment'">
        <template v-if="id === 'extended_end_plate' || id === 'flush_end_plate'">
          <rect x="66" :y="id === 'extended_end_plate' ? 30 : 39" width="9" :height="id === 'extended_end_plate' ? 52 : 34" rx="1" fill="#426489" stroke="#294966" stroke-width="1.5" />
          <circle v-if="isBolted" v-for="y in (id === 'extended_end_plate' ? [35, 45, 55, 66, 77] : [44, 52, 60, 68])" :key="`endplate-bolt-a-${y}`" cx="78" :cy="y" r="2.4" fill="#ffc341" />
          <circle v-if="isBolted" v-for="y in (id === 'extended_end_plate' ? [35, 45, 55, 66, 77] : [44, 52, 60, 68])" :key="`endplate-bolt-b-${y}`" cx="104" :cy="y" r="2.4" fill="#ffc341" />
        </template>
        <template v-else-if="id.includes('flange_plate')">
          <rect x="62" y="33" width="42" height="8" rx="1" fill="#426489" stroke="#294966" stroke-width="1.5" />
          <rect x="62" y="71" width="42" height="8" rx="1" fill="#426489" stroke="#294966" stroke-width="1.5" />
          <circle v-if="isBolted" v-for="x in [73, 91]" :key="`flange-bolt-top-${x}`" :cx="x" cy="37" r="2.4" fill="#ffc341" />
          <circle v-if="isBolted" v-for="x in [73, 91]" :key="`flange-bolt-bottom-${x}`" :cx="x" cy="75" r="2.4" fill="#ffc341" />
          <path v-if="isWelded" d="M66 42l4 4-4 4m0 10 4 4-4 4" fill="none" stroke="#c27e50" stroke-width="2" />
        </template>
        <template v-else>
          <path v-if="isWelded" d="M66 40l5 4-5 4m0 15 5 4-5 4m22-31 5 4-5 4" fill="none" stroke="#c27e50" stroke-width="2" />
          <circle v-if="isBolted" cx="72" cy="45" r="2.4" fill="#ffc341" />
          <circle v-if="isBolted" cx="72" cy="66" r="2.4" fill="#ffc341" />
        </template>
        <path v-if="id === 'rbs'" d="M20 39q14 7 0 14m0 8q14 7 0 14" fill="none" stroke="#f2f4f5" stroke-width="2" />
        <path v-if="id === 'special_moment_system'" d="M62 29h40v54H62z" fill="none" stroke="#ffc341" stroke-width="2" stroke-dasharray="4 3" />
      </g>

      <g v-else-if="mode === 'shear'">
        <rect x="66" y="44" width="8" height="25" rx="1" fill="#426489" stroke="#294966" stroke-width="1.5" />
        <circle v-if="isBolted" v-for="y in [49, 57, 65]" :key="`shear-bolt-${y}`" cx="69.5" :cy="y" r="2.2" fill="#ffc341" />
        <path v-if="id.includes('seat')" d="M70 72h18v7H70zM70 78v-8" fill="#426489" stroke="#294966" stroke-width="1.5" />
        <path v-if="id === 'stiffened_seat'" d="m71 72 12-12v12" fill="#d6a54a" stroke="#8b6a2d" stroke-width="1.3" />
        <path v-if="isWelded" d="m74 46 4 4-4 4m0 7 4 4-4 4" fill="none" stroke="#c27e50" stroke-width="1.8" />
        <path v-if="id === 'double_angle_shear'" d="M61 44v25m5-25v25" stroke="#c27e50" stroke-width="2" />
      </g>

      <g v-else-if="mode === 'secondary'">
        <path d="M72 31h73v10H72z" fill="#527796" stroke="#294966" stroke-width="1.5" />
        <path d="M82 41v29h-8V41m8 29h21v-7H82" fill="#426489" stroke="#294966" stroke-width="1.5" />
        <circle v-if="isBolted" cx="86" cy="47" r="2.5" fill="#ffc341" /><circle v-if="isBolted" cx="86" cy="58" r="2.5" fill="#ffc341" />
        <path v-if="id === 'facade_attachment'" d="M108 28v43h38V28" fill="none" stroke="#426489" stroke-width="4" />
        <path v-if="id === 'crane_rail_attachment'" d="M79 25h67v5H79zm12 5v7m17-7v7m17-7v7" fill="#d6a54a" stroke="#8b6a2d" stroke-width="1.5" />
      </g>

      <g v-else>
        <rect x="66" y="44" width="9" height="25" rx="1" fill="#426489" stroke="#294966" stroke-width="1.5" />
        <circle v-if="isBolted" v-for="y in [49, 57, 65]" :key="`generic-bolt-${y}`" cx="70.5" :cy="y" r="2.2" fill="#ffc341" />
      </g>
    </template>
  </svg>
</template>

<style scoped>
.connection-thumbnail { display: block; width: 100%; height: auto; overflow: hidden; border-radius: 8px; }
</style>
