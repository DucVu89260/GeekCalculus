<script setup>
import {computed} from 'vue'
import {deckText} from '../deckslab/deckI18n.js'
const props=defineProps({
 locale:{type:String,default:'en'},diameter:{type:Number,default:10},
 spacing:{type:Number,default:200},cover:{type:Number,default:25},
 depth:{type:Number,default:160},ribDepth:{type:Number,default:50}
})
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const t=key=>deckText(props.locale,key)
const barLabel=computed(()=>`D${props.diameter}A${props.spacing}`)
const topY=computed(()=>Math.max(55,Math.min(95,55+Math.max(0,props.cover)*.5)))
const deckY=computed(()=>Math.max(166,215-Math.min(65,props.ribDepth*.75)))
const coverLabel=computed(()=>Number(props.cover).toFixed(3))
</script>
<template>
 <figure class="rebar-preview">
  <figcaption><strong>{{t('upper')}}</strong><span>{{barLabel}} · {{L('Lớp bảo vệ trên','Top cover')}} {{coverLabel}} mm</span></figcaption>
  <svg viewBox="0 0 600 340" role="img" :aria-label="L('Mặt cắt sàn với thép lớp trên ','Slab section with main top rebar ')+barLabel">
   <defs>
    <linearGradient id="slabShade" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#e9edef"/><stop offset="1" stop-color="#bac8d2"/>
    </linearGradient>
   </defs>
   <!-- Ribbed deck cross-section: independent illustration, not design geometry -->
   <path :d="`M 38 44 H 562 V ${deckY} H 516 V ${deckY+40} H 462 V ${deckY} H 408 V ${deckY+40} H 354 V ${deckY} H 300 V ${deckY+40} H 246 V ${deckY} H 192 V ${deckY+40} H 138 V ${deckY} H 38 Z`"
     fill="url(#slabShade)" stroke="#92a7b4" stroke-width="1.5"/>
   <path :d="`M 38 ${deckY} H 138 V ${deckY+40} H 192 V ${deckY} H 246 V ${deckY+40} H 300 V ${deckY} H 354 V ${deckY+40} H 408 V ${deckY} H 462 V ${deckY+40} H 516 V ${deckY} H 562`"
     fill="none" stroke="#285f84" stroke-width="5" stroke-linejoin="round"/>
   <!-- Upper main bars run in the deck's load-carrying direction; red only -->
   <g fill="#c3282e" stroke="#92232b" stroke-width="1.5">
    <circle v-for="x in [86,165,244,323,402,481]" :key="x" :cx="x" :cy="topY" :r="Math.min(9,Math.max(4,diameter*.56))" />
   </g>
   <!-- Distribution steel is shown in neutral gray and NOT designed by the controls -->
   <path :d="`M 56 ${topY+19} H 542`" fill="none" stroke="#425360" stroke-width="5"/>
   <path d="M 320 42 V 16 H 486" stroke="#ab2b30" fill="none" stroke-width="1.5"/>
   <text x="322" y="12" fill="#a1252b" font-size="14" font-weight="700">{{L('THÉP LỚP TRÊN','MAIN TOP REBAR')}} · {{barLabel}}</text>
   <path :d="`M 486 ${topY+19} V ${topY+35} H 548`" stroke="#334b58" fill="none" stroke-width="1.4"/>
   <text x="395" :y="topY+49" fill="#334b58" font-size="13"><template v-if="vi">Thép phân bố</template><template v-else>Distribution steel</template></text>
   <text x="40" y="306" fill="#244966" font-size="14" font-weight="700"><template v-if="vi">TÔN DECK</template><template v-else>STEEL DECK</template></text>
   <text x="405" y="306" fill="#38556a" font-size="13"><template v-if="vi">SÀN BÊ TÔNG</template><template v-else>CONCRETE SLAB</template></text>
   <path d="M 132 288 L 146 248" fill="none" stroke="#244966" stroke-width="1.4"/>
   <path d="M 474 288 L 461 186" fill="none" stroke="#38556a" stroke-width="1.4"/>
   <path d="M 570 44 V 215" stroke="#668296" stroke-width="1.4" stroke-dasharray="4 4"/>
   <text x="559" y="33" text-anchor="end" font-size="12" fill="#30495b">h = {{Number(depth).toFixed(3)}} mm</text>
  </svg>
  <p>{{t('topNotice')}}</p>
  <small><template v-if="vi">Hình minh họa. Bố trí và neo thép theo bản vẽ dự án.</template><template v-else>Illustration only · Actual rebar anchorage/placement must follow project drawings.</template></small>
 </figure>
</template>
<style scoped>
.rebar-preview{margin:0;padding:17px;border:1px solid #cfdee8;border-radius:10px;background:#f8fbfd;min-width:0}
.rebar-preview figcaption{display:flex;flex-direction:column;gap:6px;color:#142e45;font-size:16px}
.rebar-preview figcaption span{font-weight:700;color:#a5282e;font-size:15px}
.rebar-preview svg{width:100%;height:auto;max-height:360px}
.rebar-preview p{font-size:13px;line-height:1.65;color:#304f65}
.rebar-preview small{font-size:11px;color:#677e8e}
</style>
