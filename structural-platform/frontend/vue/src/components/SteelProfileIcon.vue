<script setup>
import { computed, useId } from 'vue'
import deck from './deck-slab.webp'
import crane from './crane-runway.webp'

const props = defineProps({ kind: { type: String, required: true } })
const uid = useId()
const render = computed(() => ({ deckslab: deck, crane_beam: crane })[props.kind])
// Front faces are schematic, deliberately thickened for menu sizes.
const tee = [[-30,-35],[30,-35],[30,-26],[4,-26],[4,35],[-4,35],[-4,-26],[-30,-26]]
const angle = [[-26,-34],[-17,-34],[-17,25],[26,25],[26,34],[-26,34]]
function girder(b) {
  return [...tee.slice(0,4),[4,26],[b,26],[b,35],[-b,35],[-b,26],[-4,26],...tee.slice(-2)]
}
const profiles = {
  symmetric_i: [girder(30)],
  asymmetric_i: [girder(19)],
  tee: [tee],
  angle: [angle],
  channel: [[[-21,-35],[21,-35],[21,-27],[-13,-27],[-13,27],[21,27],[21,35],[-21,35]]],
  double_angle: [-1,1].map(sign => {
    const ring = [[3,-31],[10,-31],[10,24],[34,24],[34,31],[3,31]].map(([x,y]) => [x*sign,y])
    return sign === 1 ? ring : ring.reverse()
  }),
  shs_rhs: [[[-24,-34],[24,-34],[24,34],[-24,34]], [[-17,-27],[-17,27],[17,27],[17,-27]]],
}
const contours = computed(() => profiles[props.kind] ?? [])
const face = computed(() => contours.value.map(ring => 'M' + ring.join('L') + 'Z').join(''))
const sides = computed(() => contours.value.flatMap(ring => ring.map(([x,y],i) => {
  const [a,b] = ring[(i+1)%ring.length]
  return {
    points: [[x,y],[a,b],[a+24,b-17],[x+24,y-17]].join(' '),
    visible: a > x || b > y, horizontal: y === b, depth: (y+b)*100 - (x+a),
  }
})).filter(side => side.visible).sort((a,b) => b.depth-a.depth))
</script>

<template>
  <img v-if="render" :src="render" alt="" />
  <svg v-else viewBox="0 0 112 112" aria-hidden="true">
    <defs>
      <linearGradient :id="uid+'-metal'" x2="0" y2="1">
        <stop stop-color="#24486f"/><stop offset=".24" stop-color="#527da1"/>
        <stop offset=".55" stop-color="#213e61"/><stop offset="1" stop-color="#10263e"/>
      </linearGradient>
      <linearGradient :id="uid+'-cut'" x2=".7" y2="1">
        <stop stop-color="#f2f9ff"/><stop offset=".48" stop-color="#9fb8cf"/><stop offset="1" stop-color="#698aa9"/>
      </linearGradient>
    </defs>
    <ellipse cx="58" cy="96" rx="39" ry="5" fill="#163655" opacity=".1"/>
    <g transform="translate(44 64)" stroke="#173755" stroke-width="1.3" stroke-linejoin="round">
      <template v-if="contours.length">
        <polygon v-for="(side,i) in sides" :key="i" :points="side.points"
          :fill="side.horizontal ? '#6489ac' : 'url(#'+uid+'-metal)'" />
        <path :d="face" fill-rule="evenodd" :fill="'url(#'+uid+'-cut)'"/>
      </template>
      <template v-else>
        <path d="M-18-25 L6-42 A31 31 0 0 1 42 8 L18 25Z" :fill="'url(#'+uid+'-metal)'"/>
        <circle r="31" :fill="'url(#'+uid+'-cut)'"/>
        <g v-if="kind==='chs'">
          <clipPath :id="uid+'-bore'"><circle r="24"/></clipPath>
          <circle r="24" :fill="'url(#'+uid+'-metal)'"/>
          <circle cx="24" cy="-17" r="24" fill="#f3f6fa" :clip-path="'url(#'+uid+'-bore)'"/>
        </g>
      </template>
    </g>
  </svg>
</template>

<style scoped>
img, svg { display: block; width: 100%; aspect-ratio: 1; object-fit: contain; border-radius: inherit; }
</style>
