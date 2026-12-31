<script setup>
import {computed} from 'vue'
import ForceDiagram from './ForceDiagram.vue'
import {sampleBeamDiagrams,sectionAtGlobalX} from '../deckslab/beamDiagramMath.js'
import {spanSegments,segmentZeroShear,segmentMoment} from '../deckslab/beamSpanSegments.js'
const props=defineProps({analysis:{type:Object,required:true},locale:{type:String,default:'vi'},spanNames:{type:Array,default:null},supportNames:{type:Array,default:null}})
const diagram=computed(()=>{
  const {spans,totalLengthM}=sampleBeamDiagrams(props.analysis,72)
  const supports=[0],loads=[],points=[]
  for(const [i,{points:samples}] of spans.entries()){
    const span=props.analysis.spans[i],start=supports[i]
    const rows=samples.map(p=>({x:p.xM,M:p.MKnM,V:p.VKn}))
    for(const part of spanSegments(span)){
      const t=segmentZeroShear(part)
      if(t!==null)rows.push({x:start+t,M:segmentMoment(part,t),V:0})
    }
    points.push(...rows.sort((a,b)=>a.x-b.x))
    if(span.pointLoad)loads.push({x:start+span.pointLoad.aM,P:span.pointLoad.PKn})
    supports.push(start+span.lengthM)
  }
  return {length:totalLengthM,supports,loads,traces:[points]}
})
function lookup(x){
  const a=sectionAtGlobalX(props.analysis,x,'left')
  const matches=diagram.value.traces[0].filter(p=>Math.abs(p.x-x)<1e-10)
  const sides=matches.filter((p,i)=>!i||Math.abs(p.V-matches[i-1].V)>1e-9)
  if(sides.length>1)return sides.map((p,i)=>({...p,name:i===0?(vi.value?'Trái':'Left'):i===sides.length-1?(vi.value?'Phải':'Right'):(vi.value?'Trung gian':'Intermediate')}))
  return [{M:a.MKnM,V:a.VKn,name:'L'+(props.spanNames?.[a.spanNumber-1]??a.spanNumber)+' · x = '+a.localXM.toFixed(3)+' m'}]
}
const vi=computed(()=>props.locale==='vi')
</script>
<template>
  <section class="beam-plot">
    <div class="plot-heading">
      <h4>{{vi?'Biểu đồ nội lực M – V':'Moment & shear diagrams'}}</h4>
      <small>{{vi?'Dải 1 m · M dương vẽ xuống':'1 m strip · Positive M downward'}}</small>
    </div>
    <ForceDiagram v-bind="diagram" :support-names="supportNames" strip :locale="locale" :lookup="lookup" />
  </section>
</template>
<style scoped>
.beam-plot{border:1px solid #d0dce7;border-radius:10px;background:white;padding:14px;margin-top:16px}
.plot-heading{display:flex;justify-content:space-between;gap:9px;align-items:center;flex-wrap:wrap}
.plot-heading h4{font-size:16px;color:#274d70;margin:2px 0 12px}
.plot-heading small{font-size:11px;color:#7590a7}
</style>
