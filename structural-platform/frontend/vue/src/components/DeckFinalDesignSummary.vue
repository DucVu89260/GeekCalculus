<script setup>
import {computed,ref} from 'vue'
import {deckPositionDcMap,buildDeckStageSummary} from '../deckslab/deckDesignReport.js'
import {deckText,deckCheckLabel} from '../deckslab/deckI18n.js'
import {deckStatus,deckMessage,deckGuidance} from '../deckslab/deckMessages.js'
import {completeCheckLabel,completeStatusLabel,completeReason,completeCondition,completeWarning} from '../deckslab/deckReportText.js'
import {locationText} from '../deckslab/deckCalculationReport.js'
import DeckCalculationReport from './DeckCalculationReport.vue'
import DeckPositionBeamStrip from './DeckPositionBeamStrip.vue'
import {deckReadinessDiagnostics} from '../deckslab/deckReadinessDiagnostics.js'
const props=defineProps({
 locale:{type:String,default:'en'},
 results:{type:Object,required:true},
 reports:{type:Object,default:()=>({})},
 calculation:{type:Object,default:null},
 calculationInput:{type:Object,default:null}
})
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
const stage=ref('construction')
const t=k=>deckText(props.locale,k)
const data=computed(()=>{
 const obj={}
 for(const key of ['construction','service']){
  const envelope=props.results[key]?.envelope
  obj[key]=buildDeckStageSummary(key,envelope,props.reports[key]||{})
 }
 return obj
})
const tone=s=>s==='NG'?'fail':s==='OK'?'pass':s==='OK_CONDITIONAL'?'near':'unknown'
const active=computed(()=>data.value[stage.value])
const readiness=computed(()=>deckReadinessDiagnostics(stage.value,active.value.rows,props.reports[stage.value]||{}))
const map=computed(()=>deckPositionDcMap(props.results[stage.value]?.envelope,props.reports[stage.value]||{}))
const fmt=v=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(3):'—'
const color=r=>r===null?'unknown':r>1?'fail':r>0.9?'near':'screen'
const dcLabel=r=>r===null?'—':fmt(r)
const group=(span,kind)=>span.points.map(point=>point[kind])
</script>
<template>
<section id="deckslab-final-design" class="final-design">
  <div class="final-head">
    <div><h3>07 · {{t('summary')}}</h3><p><template v-if="vi">Độ bền theo LRFD · Biến dạng dùng tải tiêu chuẩn · Dải 1 m</template><template v-else>LRFD Strength · Unfactored Serviceability · 1 m strip</template></p></div>
    <strong class="overall-tag">{{calculation?completeStatusLabel(locale,calculation.overall.status):t('notReady')}}</strong>
  </div>
  <div class="overview-grid">
    <div v-for="key in ['construction','service']" :key="key" class="overview-tile">
      <small>{{t(key)}} · Max D/C</small>
      <strong>{{fmt(calculation?.[key].summary.maxRatio)}}</strong>
      <span>{{calculation?.[key].summary.governing?.id||'—'}} · {{calculation?completeStatusLabel(locale,calculation[key].summary.status):t('notReady')}}</span>
    </div>
    <div class="overview-tile">
      <small>{{L('Tổng thể','Overall')}} · Max D/C</small>
      <strong>{{fmt(calculation?.overall.maxRatio)}}</strong>
      <span>{{calculation?.overall.governing?.id||'—'}} · {{calculation?completeStatusLabel(locale,calculation.overall.status):t('notReady')}}</span>
    </div>
  </div>
  <p class="caution">{{t('unresolved')}}</p>
  <template v-if="calculation">
    <p v-for="w in calculation.warnings" :key="w" class="caution"><strong>{{completeWarning(locale,w)}}</strong></p>
    <section v-for="key in ['construction','service']" :key="'dc-'+key">
      <h4>{{key==='construction'?'07.1':'07.2'}} · {{t(key)}} · D/C</h4>
      <div class="summary-scroll"><table class="summary-table"><thead><tr>
        <th>{{L('Mục','No.')}}</th><th>{{t('check')}}</th><th>{{t('demand')}}</th><th>{{t('resistance')}}</th><th>{{L('Đơn vị','Unit')}}</th><th>D/C</th><th>{{t('location')}}</th><th>{{t('combo')}}</th><th>{{t('status')}}</th>
      </tr></thead><tbody><tr v-for="r in calculation[key].rows" :key="r.id">
        <td>{{r.id}}</td><td>{{completeCheckLabel(locale,r.id)}}<small class="clause">{{r.clause}}</small></td>
        <td>{{fmt(r.demand)}}</td><td>{{fmt(r.capacity)}}</td><td>{{r.unit}}</td>
        <td class="dc-value" :class="tone(r.status)">{{fmt(r.ratio)}}</td>
        <td>{{locationText(r,locale)}}</td><td>{{r.caseId||'—'}}</td>
        <td>{{completeStatusLabel(locale,r.status)}}<small v-if="r.reasonCode" class="clause">{{completeReason(locale,r.reasonCode)}}</small></td>
      </tr></tbody></table></div>
    </section>
    <details v-if="calculation.overall.conditions.length" class="input-readiness" open>
      <summary>{{L('Điều kiện cần xác nhận','Confirmations needed')}} ({{calculation.overall.conditions.length}})</summary>
      <ul><li v-for="c in calculation.overall.conditions" :key="c">{{completeCondition(locale,c)}}</li></ul>
    </details>
  </template>
  <div class="stage-selector">
    <button v-for="key in ['construction','service']" :key="key" type="button"
      :class="{active:stage===key}" :aria-pressed="stage===key" @click="stage=key">
      {{t(key)}}
    </button>
  </div>
  <div class="input-readiness" aria-live="polite">
    <strong>{{locale==='vi'?'Tình trạng dữ liệu thiết kế':'Design input readiness'}} · {{t(stage)}}</strong>
    <div class="readiness-stats">
      <span>{{L('Có nội lực','Demand')}}: {{readiness.demandCount}} / {{readiness.items.length}}</span>
      <span>{{L('Đã có D/C với số liệu xác nhận','D/C from confirmed inputs')}}: {{readiness.numericCount}}</span>
      <span>{{L('Còn thiếu','Outstanding')}}: {{readiness.missingCount}}</span>
    </div>
    <details>
      <summary>{{locale==='vi'?'Hiển thị từng điều kiện còn thiếu dữ liệu / xác minh':'Show missing input / verification for every design check'}}</summary>
      <table class="readiness-table">
        <thead><tr><th>{{L('Mục','No.')}}</th><th>{{t('check')}}</th><th>{{t('demand')}}</th><th>D/C</th><th>{{locale==='vi'?'Bước cần thực hiện':'Required action / evidence'}}</th></tr></thead>
        <tbody>
          <tr v-for="item in readiness.items" :key="item.id">
            <td>{{item.id}}</td><td>{{deckCheckLabel(locale,item.check)}}</td>
            <td>{{item.hasDemand?'✓':'—'}}</td>
            <td>{{item.hasDC?'✓':'—'}}</td>
            <td>{{deckGuidance(locale,item.id,item.action)}}</td>
          </tr>
        </tbody>
      </table>
      <p class="caution">{{deckMessage(locale,readiness.warning)}}</p>
    </details>
  </div>
  <section id="deckslab-position-map" class="position-map">
    <div class="map-head"><h4>07.3 · {{t('posMap')}}</h4>
      <span><template v-if="vi">Trái / Giữa / Phải · 1–6 nhịp · LRFD</template><template v-else>Left / Mid / Right · 1–6 spans · LRFD</template></span>
    </div>
    <p>{{L('Bản đồ chỉ hiện D/C khi sức kháng đã được xác nhận ở mục 06, còn lại hiện dấu —.','The map shows D/C only for strengths confirmed in Section 06, otherwise —.')}}</p>
    <DeckPositionBeamStrip v-if="map.spans.length" :spans="map.spans" :locale="locale"/>
    <div v-if="map.spans.length" class="position-scroll">
      <table class="position-table">
        <thead>
          <tr><th rowspan="2">{{t('check')}}</th><th v-for="span in map.spans" :key="span.span" colspan="3">L{{span.span}} = {{fmt(span.L)}} m</th></tr>
          <tr><template v-for="span in map.spans" :key="span.span">
            <th>{{L('Trái','Left')}}</th><th>{{L('Giữa','Mid')}}</th><th>{{L('Phải','Right')}}</th>
          </template></tr>
        </thead>
        <tbody>
          <tr v-for="kind in ['minus','plus','shear']" :key="kind">
            <th>{{kind==='minus'?L('UỐN M−','FLEXURE M−'):kind==='plus'?L('UỐN M+','FLEXURE M+'):L('CẮT V','SHEAR V')}}</th>
            <template v-for="span in map.spans" :key="span.span">
              <td v-for="cell in group(span,kind)" :key="cell.at" :class="['position-value',color(cell.ratio)]">
                <span class="ratio">{{dcLabel(cell.ratio)}}</span>
                <span class="location">L{{span.span}} {{cell.at==='LEFT'?L('trái','left'):cell.at==='MID'?L('giữa','mid'):L('phải','right')}}</span>
                <span class="cell-tooltip" tabindex="0" :aria-label="L('Chi tiết ','Details ')+cell.location">
                  <span>{{t('demand')}}: {{fmt(cell.demand)}} {{kind==='shear'?'kN/m':'kN·m/m'}}</span>
                  <span>{{t('resistance')}}: {{fmt(cell.resistance)}}</span>
                  <span>D/C: {{dcLabel(cell.ratio)}}</span>
                  <span>{{t('combo')}}: {{cell.comboId}}</span>
                  <span>{{L('Cách đặt tải','Pattern')}}: {{cell.caseId}}</span>
                  <span><template v-if="vi">X toàn cục:</template><template v-else>Global x:</template> {{fmt(cell.globalXM)}} m</span>
                  <span>{{deckStatus(locale,cell.status)}}</span>
                </span>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="map-note">{{deckMessage(locale,map.caution)}}</p>
  </section>
  <DeckCalculationReport v-if="calculation" :locale="locale" :calculation="calculation" :input="calculationInput"/>
</section>
</template>
<style scoped>
.clause{display:block;font-size:11px;line-height:1.5;color:#5c7285}.dc-value.pass{color:#1c6b36}.input-readiness ul{margin:8px 0 0;padding-left:20px;font-size:13px;line-height:1.7}
.final-design{padding:20px;border:1px solid #cad8e5;background:#fff;border-radius:11px;color:#182d41;scroll-margin-top:24px}
.final-head,.map-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}
.final-head h3{font-size:22px;color:#173a59;margin:0}.final-head p{font-size:13px;color:#49657a}
.overall-tag{font-size:12px;color:#926324;padding:8px 12px;border:1px solid #ddc398;border-radius:16px}
.overview-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0}
.overview-tile{border-radius:9px;border:1px solid #d4e1e9;background:#edf4f9;padding:15px;display:flex;flex-direction:column;gap:6px}
.overview-tile small{color:#344b5b;font-size:13px}.overview-tile strong{font-size:28px;font-variant-numeric:tabular-nums}.overview-tile span{font-size:12px;color:#627889}
.caution{font-size:13px;line-height:1.7;color:#8b601f}
.stage-selector{display:flex;gap:8px;margin:17px 0;flex-wrap:wrap}
.stage-selector button{background:#f0f5f9;color:#224461;border:1px solid #b5cedf;padding:10px 15px;border-radius:7px;cursor:pointer}
.stage-selector button.active{background:#244568;color:white}
h4{font-size:18px;color:#173a59}
.summary-scroll,.position-scroll{overflow-x:auto}
.summary-table,.position-table{border-collapse:collapse;width:100%;font-size:13px}
.summary-table{min-width:1000px}
.summary-table th,.summary-table td,.position-table th,.position-table td{border:1px solid #d9e2e9;padding:10px;text-align:left}
.summary-table th,.position-table th{background:#eaf2f8;color:#183b59}
.summary-table .dc-value{font-weight:750}
.screen{color:#217052}.near{color:#996a14}.fail{color:#b42318}.unknown{color:#6c7a89}
.position-map{margin:23px 0 0}.position-map p{font-size:13px;line-height:1.65}
.position-table{table-layout:fixed;min-width:900px}
.position-table th:first-child{width:155px}
.position-table th{text-align:center}.position-value{position:relative;text-align:center!important;min-width:96px}
.position-value .ratio{font-size:17px;font-weight:750;display:block}
.position-value .location{display:block;font-size:10px;color:#657989;margin-top:4px}
.position-value.screen{background:#edf7f2}.position-value.near{background:#fff6df}.position-value.fail{background:#fff0ee}
.cell-tooltip{display:none;position:absolute;z-index:10;left:0;bottom:calc(100% + 3px);width:240px;background:#163751;color:#fff;border-radius:8px;padding:11px;box-shadow:0 6px 18px #102b4050;text-align:left;font-size:12px;line-height:1.6}
.cell-tooltip span{display:block}.position-value:hover .cell-tooltip,.position-value:focus-within .cell-tooltip{display:block}
.position-value{cursor:help}.map-note{color:#7b5e2f}
@media(max-width:850px){.overview-grid{grid-template-columns:1fr}.final-design{padding:14px}}
.input-readiness{margin:16px 0;padding:15px;border:1px solid #cddce8;border-radius:9px;background:#f6fafe;color:#233c50}
.input-readiness>strong{font-size:16px}
.readiness-stats{display:flex;gap:10px;flex-wrap:wrap;margin:13px 0}
.readiness-stats span{font-size:13px;border:1px solid #cbddea;border-radius:6px;padding:7px 10px;background:#fff}
.input-readiness details{background:#fff;border:1px solid #d2e0ec;border-radius:8px;padding:12px}
.input-readiness summary{cursor:pointer;font-weight:650;font-size:14px}
.readiness-table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px}
.readiness-table th,.readiness-table td{padding:9px;border-bottom:1px solid #e2eaf1;vertical-align:top;text-align:left}
.readiness-table td:last-child{min-width:260px;line-height:1.6}
@media(max-width:850px){.input-readiness details{overflow-x:auto}.readiness-table{min-width:730px}}
</style>
