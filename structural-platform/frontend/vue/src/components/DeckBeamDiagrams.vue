<script setup>
import {computed,ref,watch} from 'vue'
import { sampleBeamDiagrams,sectionAtGlobalX } from '../deckslab/beamDiagramMath.js'
const props=defineProps({analysis:{type:Object,required:true},locale:{type:String,default:'vi'}})
const svgRef=ref(null), cursorX=ref(null), side=ref('left')
const diagram=computed(()=>sampleBeamDiagrams(props.analysis,72))
watch(()=>props.analysis,()=>{cursorX.value=null;side.value='left'})
const pad=52, plotWidth=802
const xSvg=x=>pad+x/diagram.value.totalLengthM*plotWidth
// Vietnamese structural drawing convention: sagging-positive moments drawn below zero line.
const momentY=value=>200+61*value/diagram.value.maxMomentAbs
const shearY=value=>395-61*value/diagram.value.maxShearAbs
const momentPath=points=>points.map((p,i)=>`${i?'L':'M'}${xSvg(p.xM).toFixed(2)},${momentY(p.MKnM).toFixed(2)}`).join(' ')
const shearPath=points=>points.map((p,i)=>`${i?'L':'M'}${xSvg(p.xM).toFixed(2)},${shearY(p.VKn).toFixed(2)}`).join(' ')
const contourPath=(points,ordinate,baseline)=>`${ordinate===momentY?momentPath(points):shearPath(points)} L${xSvg(points.at(-1).xM).toFixed(2)},${baseline} L${xSvg(points[0].xM).toFixed(2)},${baseline} Z`
const positions=computed(()=>{
 const r=[0];for(const s of props.analysis.spans)r.push(r.at(-1)+s.lengthM);return r
})
const active=computed(()=>cursorX.value===null?null:sectionAtGlobalX(props.analysis,cursorX.value,side.value))
function pointerMove(event){
 const element=svgRef.value
 if(!element)return
 const rect=element.getBoundingClientRect()
 const vx=(event.clientX-rect.left)/rect.width*900
 const xM=Math.max(0,Math.min(diagram.value.totalLengthM,(vx-pad)/plotWidth*diagram.value.totalLengthM))
 cursorX.value=xM
}
function leave(event){if(event.pointerType!=='touch') cursorX.value=null}
function chooseSide(value){side.value=value}
function keyboardMove(e){
 const total=diagram.value.totalLengthM
 const step=Math.max(.001,total/200)
 const v=cursorX.value??0
 if(e.key==='ArrowRight'){cursorX.value=Math.min(total,v+step);e.preventDefault()}
 if(e.key==='ArrowLeft'){cursorX.value=Math.max(0,v-step);e.preventDefault()}
 if(e.key==='Home'){cursorX.value=0;e.preventDefault()}
 if(e.key==='End'){cursorX.value=total;e.preventDefault()}
}
const hasPoint=computed(()=>props.analysis.spans.some(s=>s.pointLoad))
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const fmt=value=>Number.isFinite(value)?Number(value).toFixed(3):'—'
</script>
<template>
  <section class="beam-plot">
    <div class="plot-heading"><h4>{{locale==='vi'?'Biểu đồ nội lực M – V':'Moment & shear diagrams'}}</h4>
      <small>{{locale==='vi'?'Rê chuột, chạm hoặc dùng phím ← →':'Hover, touch or use ← →'}} · {{L('dải 1 m','1 m strip')}}</small>
    </div>
    <svg ref="svgRef" viewBox="0 0 900 492" role="img" tabindex="0"
      :aria-label="locale==='vi'?'Sơ đồ nhịp, biểu đồ moment và lực cắt theo vị trí':'Span diagram with moment and shear values at cursor'"
      @pointermove="pointerMove" @pointerdown="pointerMove" @pointerleave="leave" @keydown="keyboardMove">
      <rect width="900" height="492" rx="8" fill="#f8fbfd"/>
      <text x="52" y="24" font-size="13" fill="#55738b"><template v-if="vi">SƠ ĐỒ NHỊP</template><template v-else>BEAM / SPANS</template></text>
      <line x1="52" x2="854" y1="62" y2="62" stroke="#2e577b" stroke-width="4" stroke-linecap="round"/>
      <g v-for="(x,i) in positions" :key="'support-'+i">
        <path :d="`M${xSvg(x)},67 l-10,16 h20 Z`" fill="#aec0d0" stroke="#496e88" stroke-width="1.2"/>
        <line :x1="xSvg(x)-12" y1="88" :x2="xSvg(x)+12" y2="88" stroke="#506d86"/>
        <line :x1="xSvg(x)" y1="102" :x2="xSvg(x)" y2="456"
          stroke="#a5b8c9" stroke-width=".8" stroke-dasharray="3 5"/>
        <text :x="xSvg(x)" y="472" font-size="11" fill="#71899f" text-anchor="middle">{{fmt(x)}} m</text>
      </g>
      <template v-for="(span,i) in analysis.spans" :key="'point-'+i">
        <g v-if="span.pointLoad" fill="#b3362b" stroke="#b3362b">
          <path :d="`M${xSvg(positions[i]+span.pointLoad.aM)} 60 l-5,-9 h10 Z`"/>
          <line :x1="xSvg(positions[i]+span.pointLoad.aM)" :x2="xSvg(positions[i]+span.pointLoad.aM)" y1="32" y2="52" stroke-width="2"/>
          <text :x="xSvg(positions[i]+span.pointLoad.aM)+(i===analysis.spans.length-1?-9:9)" y="46" font-size="12" stroke="none" :text-anchor="i===analysis.spans.length-1?'end':'start'">P = {{fmt(span.pointLoad.PKn)}} kN</text>
        </g>
      </template>
      <text v-for="(span,i) in analysis.spans" :key="'span-'+i"
        :x="xSvg((positions[i]+positions[i+1])/2)" :y="hasPoint?82:45"
        font-size="12" fill="#3b6281" text-anchor="middle">L{{i+1}} = {{fmt(span.lengthM)}} m</text>
      <text x="52" y="126" font-size="14" fill="#2b628b" font-weight="700">M (kN·m/m)</text>
      <line x1="52" x2="854" y1="200" y2="200" stroke="#8ca5b9" stroke-width="1.2"/>
      <text x="48" y="195" font-size="10" text-anchor="end" fill="#738b9e">0</text>
      <path v-for="span in diagram.spans" :key="'mf'+span.index" :d="contourPath(span.points,momentY,200)" fill="#17659b" fill-opacity=".18" stroke="none"/>
      <path v-for="span in diagram.spans" :key="'m'+span.index" :d="momentPath(span.points)"
        stroke="#17659b" stroke-width="2.8" stroke-linejoin="round" fill="none"/>
      <text x="52" y="325" font-size="14" fill="#b36b27" font-weight="700">V (kN/m)</text>
      <line x1="52" x2="854" y1="395" y2="395" stroke="#8ca5b9" stroke-width="1.2"/>
      <text x="48" y="391" font-size="10" text-anchor="end" fill="#738b9e">0</text>
      <path v-for="span in diagram.spans" :key="'vf'+span.index" :d="contourPath(span.points,shearY,395)" fill="#c17a31" fill-opacity=".19" stroke="none"/>
      <path v-for="span in diagram.spans" :key="'v'+span.index" :d="shearPath(span.points)"
        stroke="#c17a31" stroke-width="2.8" stroke-linejoin="round" fill="none"/>
      <template v-if="active">
        <line :x1="xSvg(active.globalXM)" :x2="xSvg(active.globalXM)"
          y1="29" y2="452" stroke="#7d4f96" stroke-width="1.5" stroke-dasharray="5 4"/>
        <circle :cx="xSvg(active.globalXM)" :cy="momentY(active.MKnM)" r="5"
          fill="#17659b" stroke="#fff" stroke-width="2"/>
        <circle :cx="xSvg(active.globalXM)" :cy="shearY(active.VKn)" r="5"
          fill="#c17a31" stroke="#fff" stroke-width="2"/>
      </template>
    </svg>
    <div class="readout" aria-live="polite">
      <template v-if="active">
        <span><b>{{L('Nhịp','Span')}} {{active.spanNumber}}</b> · x = {{fmt(active.localXM)}} m · X = {{fmt(active.globalXM)}} m</span>
        <span><b>M = {{fmt(active.MKnM)}}</b> kN·m/m</span>
        <span><b>V = {{fmt(active.VKn)}}</b> kN/m</span>
        <span><b>N = 0.000</b> kN/m</span>
      </template>
      <span v-else>{{locale==='vi'?'Đưa con trỏ vào sơ đồ để đọc M(x), V(x).':'Move pointer over chart to read M(x), V(x).'}}</span>
    </div>
    <div v-if="active?.shearOther!==null && active?.shearOther!==undefined" class="support-detail">
      <span>{{locale==='vi'?'Tại gối: V có bước nhảy phản lực. Chọn phía đọc:':'At support, shear jumps by the reaction. Select side:'}}</span>
      <div class="side-buttons"><button type="button" :class="{active:side==='left'}" @click="chooseSide('left')">{{L('Trái','Left')}}</button>
        <button type="button" :class="{active:side==='right'}" @click="chooseSide('right')">{{L('Phải','Right')}}</button></div>
      <span>V {{active.otherSide==='left'?L('trái','left'):active.otherSide==='right'?L('phải','right'):active.otherSide}} = {{fmt(active.shearOther)}} kN/m</span>
    </div>
    <p class="plot-note">{{locale==='vi'?'Moment dương vẽ xuống dưới trục theo quy ước trình bày phổ biến ở Việt Nam (không đổi dấu giá trị). Diện tích M–V được tô; nội lực tính theo phương trình giải tích. M liên tục tại gối; V nhảy tại gối.':'Sagging moment is plotted below the baseline (display only; algebraic signs unchanged). M/V contours are filled; exact per-span equations are used and shear jumps at supports.'}}</p>
  </section>
</template>
<style scoped>
.beam-plot{border:1px solid #d0dce7;border-radius:10px;background:white;padding:14px;margin-top:16px}
.plot-heading{display:flex;justify-content:space-between;gap:9px;align-items:center;flex-wrap:wrap}
.plot-heading h4{font-size:16px;color:#274d70;margin:2px 0 12px}
.plot-heading small{font-size:11px;color:#7590a7}
.beam-plot svg{width:100%;display:block;touch-action:pan-y;outline-offset:4px;cursor:crosshair}
.beam-plot svg:focus-visible{outline:2px solid #397aab}
.readout{display:flex;gap:12px;align-items:center;flex-wrap:wrap;background:#eef4f9;border-radius:7px;padding:12px;color:#2e506b;font-size:12px;min-height:23px}
.support-detail{display:flex;gap:11px;align-items:center;flex-wrap:wrap;font-size:12px;color:#45627c;padding:10px 2px}
.side-buttons{display:flex;gap:5px}.side-buttons button{border:1px solid #a2b7c8;background:#fff;color:#2d5778;padding:5px 10px;border-radius:5px;cursor:pointer}
.side-buttons button.active{background:#254f70;color:#fff}
.plot-note{font-size:11px;color:#637b91;line-height:1.7;margin:12px 0 0}
</style>