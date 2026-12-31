<script setup>
import {computed} from 'vue'
const props=defineProps({spans:{type:Array,default:()=>[]},supportNames:{type:Array,default:null},locale:{type:String,default:'en'}})
const lengths=computed(()=>props.spans.map(s=>Number(s.L)||0))
const sum=computed(()=>lengths.value.reduce((a,b)=>a+b,0)||1)
const width=computed(()=>Math.max(900,180+props.spans.length*240))
const xOf=(fraction)=>80+fraction*(width.value-160)
const supportXs=computed(()=>{
 let cumulative=0
 const a=[xOf(0)]
 for(const l of lengths.value){cumulative+=l;a.push(xOf(cumulative/sum.value))}
 return a
})
const segments=computed(()=>lengths.value.map((L,i)=>({
 n:props.spans[i].name??i+1,x1:supportXs.value[i],x2:supportXs.value[i+1],
 midpoint:(supportXs.value[i]+supportXs.value[i+1])/2,L
})))
</script>
<template>
 <div class="beam-strip">
  <svg :viewBox="`0 0 ${width} 125`" role="img"
    :aria-label="locale==='vi'?'Sơ đồ tôn liên tục '+spans.length+' nhịp':'Continuous steel deck schematic with '+spans.length+' spans'">
   <line v-if="supportXs.length>1" :x1="supportXs[0]" y1="51"
     :x2="supportXs[supportXs.length-1]" y2="51" stroke="#285c81" stroke-width="6" stroke-linecap="round"/>
   <g v-for="(x,i) in supportXs" :key="i">
    <path :d="`M ${x} 61 L ${x-13} 81 L ${x+13} 81 Z`"
      fill="#d7e6f0" stroke="#416986" stroke-width="1.6"/>
    <line :x1="x-18" y1="84" :x2="x+18" y2="84" stroke="#416986" stroke-width="2"/>
    <text :x="x" y="106" text-anchor="middle" font-size="14" font-weight="700" fill="#315571">{{supportNames?.[i]??'S'+(i+1)}}</text>
   </g>
   <g v-for="s in segments" :key="s.n">
    <text :x="s.midpoint" y="23" text-anchor="middle" font-size="16" fill="#254b68" font-weight="600">
      L{{s.n}} = {{s.L.toFixed(3)}} m
    </text>
    <line :x1="s.midpoint" y1="35" :x2="s.midpoint" y2="71"
      stroke="#708a9e" stroke-dasharray="4 4"/>
    <circle :cx="s.midpoint" cy="51" r="4" fill="#ce9644"/>
    <text :x="s.midpoint" y="116" text-anchor="middle" font-size="11" fill="#668095">
      {{locale==='vi'?'Giữa nhịp':'Midspan'}}
    </text>
   </g>
  </svg>
 </div>
</template>
<style scoped>
.beam-strip{overflow-x:auto;background:#f4f9fc;padding:10px 5px;border:1px solid #d6e3ed;border-radius:8px;margin:14px 0}
.beam-strip svg{display:block;width:100%;height:auto;min-width:900px;max-height:150px}
</style>
