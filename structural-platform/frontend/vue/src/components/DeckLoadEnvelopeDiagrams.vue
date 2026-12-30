<script setup>
import {computed,ref,watch} from 'vue'
import {inspectEnvelopeAtX} from '../deckslab/loadPatternEnvelope.js'
const props=defineProps({envelope:{type:Object,required:true},locale:{type:String,default:'en'}})
const canvas=ref(null),station=ref(null),side=ref('left')
watch(()=>props.envelope,()=>{station.value=null;side.value='left'})
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const W=880,left=54,right=824
const total=computed(()=>props.envelope.spansM.reduce((a,b)=>a+b,0))
const xPixel=x=>left+(right-left)*x/total.value
const supportStations=computed(()=>{
 let x=0;return [0,...props.envelope.spansM.map(L=>(x+=L))]
})
const plots=computed(()=>{
 let offset=0
 return props.envelope.spansM.map((L,i)=>{
  const stations=Array.from({length:81},(_,j)=>{
   const x=offset+L*j/80
   const v=inspectEnvelopeAtX(props.envelope,x,j===0?'right':'left')
   return {x,mmx:v.Mmax.M,mmn:v.Mmin.M,vmx:v.Vmax.V,vmn:v.Vmin.V}
  })
  offset+=L
  return {index:i+1,stations}
 })
})
const maxM=computed(()=>Math.max(1e-8,...plots.value.flatMap(p=>p.stations.flatMap(s=>[Math.abs(s.mmx),Math.abs(s.mmn)]))))
const maxV=computed(()=>Math.max(1e-8,...plots.value.flatMap(p=>p.stations.flatMap(s=>[Math.abs(s.vmx),Math.abs(s.vmn)]))))
const mY=v=>160+65*v/maxM.value // sagging-positive drawn below
const vY=v=>325-58*v/maxV.value
const path=(points,key,conv)=>points.map((p,j)=>`${j?'L':'M'}${xPixel(p.x).toFixed(2)},${conv(p[key]).toFixed(2)}`).join(' ')
const fill=(points,key,conv,baseline)=>path(points,key,conv)+
 ` L${xPixel(points.at(-1).x).toFixed(2)},${baseline} L${xPixel(points[0].x).toFixed(2)},${baseline} Z`
const here=computed(()=>station.value===null?null:inspectEnvelopeAtX(props.envelope,station.value,side.value))
const fmt=v=>Number.isFinite(v)?v.toFixed(3):'—'
function move(event){
 const rect=canvas.value?.getBoundingClientRect()
 if(!rect)return
 const pixel=(event.clientX-rect.left)*W/rect.width
 station.value=Math.max(0,Math.min(total.value,(pixel-left)/(right-left)*total.value))
}
function keyboard(event){
 const delta=total.value/180
 if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
  station.value=Math.max(0,Math.min(total.value,(station.value??0)+(event.key==='ArrowRight'?delta:-delta)))
  event.preventDefault()
 }
}
const pattern=entry=>entry
 ?`${entry.comboId||L('Trường hợp','Case')} · ${entry.activeSpans.map((on,i)=>on?'L'+(i+1):null).filter(Boolean).join(', ')||L('không','none')}`
 :'—'
</script>
<template>
  <section class="envelope-plot">
    <div class="envelope-heading"><h4><template v-if="vi">Biểu đồ bao tổ hợp LRFD · M / V</template><template v-else>LRFD combination envelope · M / V</template></h4><small>{{envelope.caseCount}} <template v-if="vi">trường hợp tổ hợp và cách đặt tải</template><template v-else>factored combination-pattern variants · exact section lookup</template></small></div>
    <svg ref="canvas" viewBox="0 0 880 396" role="img" tabindex="0" :aria-label="L('Biểu đồ bao mô men và lực cắt, di chuyển con trỏ để đọc giá trị','Envelope moment and shear diagrams, move pointer to read maximum and minimum')"
      @pointermove="move" @pointerdown="move" @pointerleave="event=>{if(event.pointerType!=='touch')station=null}" @keydown="keyboard">
      <rect width="880" height="396" rx="8" fill="#f7fafc"/>
      <text x="54" y="20" font-size="13" fill="#355c78"><template v-if="vi">SƠ ĐỒ NHỊP</template><template v-else>SPAN PATTERNS</template></text>
      <line x1="54" y1="42" x2="824" y2="42" stroke="#315c80" stroke-width="3.5"/>
      <g v-for="(x,i) in supportStations" :key="'support-'+i">
        <path :d="`M${xPixel(x)} 46 l-9 14 h18 Z`" stroke="#426b88" fill="#abc3d6"/>
        <line :x1="xPixel(x)" :x2="xPixel(x)" y1="74" y2="372" stroke="#d4e0e9" stroke-dasharray="3 5"/>
      </g>
      <text x="54" y="90" font-size="13" font-weight="600" fill="#275f87"><template v-if="vi">Bao M (kN·m/m)</template><template v-else>M envelope (kN·m/m)</template></text>
      <line x1="54" x2="824" y1="160" y2="160" stroke="#93aabf"/>
      <template v-for="segment in plots" :key="'m'+segment.index">
        <path :d="fill(segment.stations,'mmx',mY,160)" fill="#1f79ab" fill-opacity=".12"/>
        <path :d="fill(segment.stations,'mmn',mY,160)" fill="#9a6284" fill-opacity=".14"/>
        <path :d="path(segment.stations,'mmx',mY)" stroke="#1677ac" stroke-width="2.4" fill="none"/>
        <path :d="path(segment.stations,'mmn',mY)" stroke="#9b5686" stroke-width="2.4" fill="none"/>
      </template>
      <text x="54" y="255" font-size="13" font-weight="600" fill="#9b6327"><template v-if="vi">Bao V (kN/m)</template><template v-else>V envelope (kN/m)</template></text>
      <line x1="54" x2="824" y1="325" y2="325" stroke="#93aabf"/>
      <template v-for="segment in plots" :key="'v'+segment.index">
        <path :d="fill(segment.stations,'vmx',vY,325)" fill="#bd772b" fill-opacity=".13"/>
        <path :d="fill(segment.stations,'vmn',vY,325)" fill="#6c8274" fill-opacity=".13"/>
        <path :d="path(segment.stations,'vmx',vY)" stroke="#bd772b" stroke-width="2.4" fill="none"/>
        <path :d="path(segment.stations,'vmn',vY)" stroke="#688a76" stroke-width="2.4" fill="none"/>
      </template>
      <line v-if="here" :x1="xPixel(here.globalXM)" :x2="xPixel(here.globalXM)" y1="26" y2="380"
        stroke="#5a688a" stroke-dasharray="4 4" stroke-width="1.3"/>
    </svg>
    <div class="envelope-readout" aria-live="polite">
      <template v-if="here">
        <strong>L{{here.span}} · X = {{fmt(here.globalXM)}} m · x = {{fmt(here.localXM)}} m</strong>
        <span>M+ {{L('trên','upper')}} = {{fmt(here.Mmax.M)}} · {{L('Cách đặt tải','Pattern')}}: {{pattern(here.Mmax)}}</span>
        <span>M− {{L('dưới','lower')}} = {{fmt(here.Mmin.M)}} · {{L('Cách đặt tải','Pattern')}}: {{pattern(here.Mmin)}}</span>
        <span>V+ {{L('trên','upper')}} = {{fmt(here.Vmax.V)}} · {{L('Cách đặt tải','Pattern')}}: {{pattern(here.Vmax)}}</span>
        <span>V− {{L('dưới','lower')}} = {{fmt(here.Vmin.V)}} · {{L('Cách đặt tải','Pattern')}}: {{pattern(here.Vmin)}}</span>
      </template>
      <span v-else><template v-if="vi">Rê chuột, chạm hoặc dùng phím ← / → để đọc M và V.</template><template v-else>Hover, touch, or use keyboard ← / → to inspect exact M and V envelope at any station.</template></span>
    </div>
    <p class="envelope-note"><template v-if="vi">Xanh/tím: M lớn nhất/nhỏ nhất, M dương vẽ xuống dưới. Cam/lục: V lớn nhất/nhỏ nhất. V có bước nhảy tại gối. Biểu đồ gồm các tổ hợp tải đứng đã liệt kê, tải đặt bất lợi theo nhịp, không xét trình tự đổ bê tông.</template><template v-else>Blue/purple: M max/min (positive bending drawn downward). Amber/green: V max/min. Shear jumps at intermediate supports; use the left/right side selector in the critical case diagram for support-side values. Envelope covers the listed LRFD gravity templates with ON/OFF span loads. Not the full ASCE 7 combination set or chronological SDI concrete placement.</template></p>
  </section>
</template>
<style scoped>
.envelope-plot{border:1px solid #cddde8;border-radius:10px;padding:14px;margin-top:15px;background:#fff}
.envelope-heading{display:flex;justify-content:space-between;align-items:center;gap:9px;flex-wrap:wrap}
.envelope-heading h4{margin:0 0 9px;font-size:16px;color:#294d70}.envelope-heading small{color:#6a8295;font-size:12px}
.envelope-plot svg{width:100%;display:block;touch-action:pan-y;cursor:crosshair;outline-offset:3px}
.envelope-readout{padding:11px;display:flex;gap:10px;flex-wrap:wrap;background:#eef5fa;border-radius:7px;font-size:12px;color:#385b77}
.envelope-readout strong,.envelope-readout span{flex:1 1 150px}
.envelope-note{font-size:12px;line-height:1.6;color:#667e91;margin:12px 0 0}
</style>