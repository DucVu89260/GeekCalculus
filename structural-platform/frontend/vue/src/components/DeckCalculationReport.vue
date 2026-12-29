<script setup>
import {computed,reactive,ref} from 'vue'
import katex from 'katex'
import {buildDeckReport,deckReportHtml} from '../deckslab/deckCalculationReport.js'
const props=defineProps({locale:{type:String,default:'en'},calculation:{type:Object,required:true},input:{type:Object,required:true}})
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const open=ref(false),frame=ref(null)
const now=new Date(),pad=n=>String(n).padStart(2,'0')
const meta=reactive({project:'',item:'',designer:'',checker:'',date:`${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()}`})
const fields=computed(()=>[['project',L('Dự án','Project')],['item',L('Hạng mục','Item')],['designer',L('Người tính','Prepared by')],['checker',L('Người kiểm tra','Checked by')],['date',L('Ngày','Date')]])
// MathML keeps the printed page self-contained: no external fonts or CSS.
const math=tex=>katex.renderToString(tex,{output:'mathml',displayMode:true,throwOnError:false})
const html=computed(()=>open.value?deckReportHtml(buildDeckReport(props.input,props.calculation,{locale:props.locale,meta}),math):'')
function print(){frame.value?.contentWindow?.focus();frame.value?.contentWindow?.print()}
function download(){
 const url=URL.createObjectURL(new Blob([html.value],{type:'text/html;charset=utf-8'})),a=document.createElement('a')
 a.href=url;a.download=props.locale==='vi'?'thuyet-minh-san-deck.html':'deck-slab-calculation-report.html';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),1000)
}
</script>
<template>
<section id="deckslab-report" class="calculation-report">
  <div class="report-head">
    <h4>07.4 · {{L('Thuyết minh tính toán','Calculation report')}}</h4>
    <div class="report-actions">
      <button type="button" :aria-expanded="open" @click="open=!open">{{open?L('Đóng','Close'):L('Xem thuyết minh','View report')}}</button>
      <button v-if="open" type="button" class="primary" @click="print">{{L('In hoặc lưu PDF','Print or save PDF')}}</button>
      <button v-if="open" type="button" @click="download">{{L('Tải HTML','Download HTML')}}</button>
    </div>
  </div>
  <template v-if="open">
    <div class="report-fields">
      <label v-for="[key,label] in fields" :key="key">{{label}}<input v-model="meta[key]" type="text"/></label>
    </div>
    <iframe ref="frame" :srcdoc="html" :title="L('Thuyết minh tính toán','Calculation report')"></iframe>
  </template>
</section>
</template>
<style scoped>
.calculation-report{border:1px solid #bcd0df;border-radius:9px;padding:15px;margin:18px 0;background:#f7fafc}
.report-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.report-head h4{margin:0;font-size:18px;color:#173a59}
.report-actions{display:flex;gap:8px;flex-wrap:wrap}.report-actions button{min-height:40px;padding:8px 14px;border:1px solid #9fbdd2;border-radius:7px;background:#fff;color:#1f486a;font-size:14px;cursor:pointer}
.report-actions .primary{background:#23486b;border-color:#23486b;color:#fff}
.report-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0}.report-fields label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#334f65}
.report-fields input{min-height:38px;padding:7px 9px;border:1px solid #aec7d8;border-radius:6px;font-size:14px;color:#111;background:#fff;box-sizing:border-box;width:100%}
iframe{width:100%;height:75vh;min-height:480px;border:1px solid #c3d1dc;background:#fff}
</style>
