<script setup>
import {computed} from 'vue'
import ForceDiagram from './ForceDiagram.vue'
import {inspectEnvelopeAtX} from '../deckslab/loadPatternEnvelope.js'
const props=defineProps({envelope:{type:Object,required:true},locale:{type:String,default:'en'}})
const vi=computed(()=>props.locale==='vi')
const L=(a,b)=>vi.value?a:b
const diagram=computed(()=>{
  const supports=[0],max=[],min=[]
  props.envelope.spansM.forEach((length,i)=>{
    const start=supports[i],end=start+length
    const samples=new Set(Array.from({length:81},(_,j)=>j===80?end:start+length*j/80))
    const span=props.envelope.perSpan?.[i]
    for(const key of ['Mmax','Mmin','Vmax','Vmin']){
      const x=span?.[key]?.globalXM
      if(x>start && x<end)samples.add(x)
    }
    for(const x of [...samples].sort((a,b)=>a-b)){
      const v=inspectEnvelopeAtX(props.envelope,x,x===start?'right':'left')
      max.push({x,M:v.Mmax.M,V:v.Vmax.V})
      min.push({x,M:v.Mmin.M,V:v.Vmin.V})
    }
    supports.push(end)
  })
  return {supports,length:supports.at(-1),traces:[max,min]}
})
const pattern=entry=>entry
 ?`${entry.comboId||L('Trường hợp','Case')} · ${entry.activeSpans.map((on,i)=>on?'L'+(props.envelope.spanNames?.[i]??i+1):null).filter(Boolean).join(', ')||L('không','none')}`
 :'—'

function lookup(x){
  const atSupport=diagram.value.supports.slice(1,-1).includes(x)
  return (atSupport?['left','right']:['left']).flatMap(side=>{
    const row=inspectEnvelopeAtX(props.envelope,x,side)
    const label=atSupport?(side==='left'?L('Trái','Left'):L('Phải','Right'))+' · ':'L'+(props.envelope.spanNames?.[row.span-1]??row.span)+' · '
    return ['max','min'].map(key=>{
      const moment=row['M'+key],shear=row['V'+key]
      return {name:label+key,M:moment.M,V:shear.V,mp:pattern(moment),vp:pattern(shear)}
    })
  })
}
</script>
<template>
  <section class="envelope-plot">
        <div class="envelope-heading"><h4><template v-if="vi">Biểu đồ bao tổ hợp LRFD · M / V</template><template v-else>LRFD combination envelope · M / V</template></h4><small>{{envelope.caseCount}} <template v-if="vi">trường hợp tổ hợp và cách đặt tải</template><template v-else>factored combination-pattern variants · exact section lookup</template></small></div>
    <ForceDiagram v-bind="diagram" :support-names="envelope.supportNames" strip :locale="locale" :lookup="lookup">
      <template #default="{values}">
        <div class="governing">
          <div v-for="v in values" :key="v.name"><b>{{v.name}}</b> · M: {{v.mp}} · V: {{v.vp}}</div>
        </div>
      </template>
    </ForceDiagram>
    <p class="envelope-note">{{L(
      'M dương vẽ xuống. M và V có thể do các tổ hợp khác nhau chi phối. Chỉ bao các tổ hợp tải đứng đã liệt kê và cách đặt tải theo nhịp, không xét trình tự đổ bê tông.',
      'Positive M plots downward. M and V may be governed by different cases. Only the listed LRFD gravity patterns are included, not the full ASCE 7 set or pour sequence.'
    )}}</p>
  </section>
</template>
<style scoped>
.envelope-plot{border:1px solid #cddde8;border-radius:10px;padding:14px;margin-top:15px;background:#fff}
.envelope-heading{display:flex;justify-content:space-between;align-items:center;gap:9px;flex-wrap:wrap}
.envelope-heading h4{margin:0 0 9px;font-size:16px;color:#294d70}.envelope-heading small{color:#6a8295;font-size:12px}
.governing{flex-basis:100%;font-size:13px;line-height:1.6}
.envelope-note{font-size:12px;line-height:1.6;color:#667e91;margin:12px 0 0}
</style>
