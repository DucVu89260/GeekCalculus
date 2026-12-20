<script setup>
import { computed, reactive, ref } from 'vue'
import { calculateDeckSlab } from '../deckslab/calculateDeckSlab.js'
import { deckProfileDefaults, deckProfileGeometry } from '../deckslab/deckProfileGeometry.js'
import DeckProfilePanel from './DeckProfilePanel.vue'
const props = defineProps({ locale: { type:String, default:'vi' } })
const method = ref('LRFD')
const profile = ref({ ...deckProfileDefaults })
const spanModel = ref('single')
const spans = ref([2.5,2.5,2.5])
const spanCount = computed(() => spanModel.value === 'single' ? 1 : spanModel.value === 'two' ? 2 : 3)
const grossGeometry = computed(() => { try {return deckProfileGeometry(profile.value)} catch {return null} })
const medl = computed(() => grossGeometry.value ? (grossGeometry.value.concrete.wetWeightKnM2 + grossGeometry.value.steel.weightKnM2)*(1+Number(profile.value.meshMiscPercent || 0)/100) : null)
const stage = ref('construction')
const inputs = reactive({
  spanM:2.5,totalDepthMm:130,deckDepthMm:50,concreteUnitWeight:24,concreteVolumeFactor:0.88,
  deckWeight:0.12,constructionLive:1.0,pointConstruction:2.2,
  superimposedDead:1,serviceLive:3,
  deckModulusMpa:203000,deckInertiaCm4:null,
  deckMomentCapacity:null,deckShearCapacity:null,
  slabMomentCapacity:null,slabShearCapacity:null,
  slabEffectiveModulusMpa:null,slabEffectiveInertiaCm4:null,serviceLiveDeflectionRatio:360,
})
const config = [
 {group:'construction',fields:[['constructionLive','Construction live uniform (kN/m²)'],['pointConstruction','Construction point load (kN) · optional SDI alternative'],['deckModulusMpa','E deck (MPa)'],['deckInertiaCm4','I deck effective for deflection (cm⁴/m)'],['deckMomentCapacity','Deck design/allowable moment (kN·m/m)'],['deckShearCapacity','Deck design/allowable shear (kN/m)']]},
 {group:'service',fields:[['superimposedDead','COL — Suspended load (kN/m²)'],['serviceLive','MELL — Floor live load (kN/m²)'],['slabMomentCapacity','Slab design/allowable moment (kN·m/m)'],['slabShearCapacity','Slab design/allowable shear (kN/m)'],['slabEffectiveModulusMpa','Effective modulus for service (MPa)'],['slabEffectiveInertiaCm4','Effective cracked I (cm⁴/m)'],['serviceLiveDeflectionRatio','Live deflection ratio L/n']]},
]
const words = {
 vi:{title:'DeckSlab — Sàn trên tôn định hình',subtitle:'Sàn deck độc lập · Không xét liên hợp với dầm thép · Không kết nối SAP2000',
 geometry:'01 · Hình học và vật liệu',construction:'02 · Giai đoạn thi công',service:'03 · Giai đoạn sử dụng',
 note:'Thiết kế sơ bộ. Sức kháng và độ cứng phải lấy từ profile/nhà sản xuất hoặc tính toán được thẩm tra. Bỏ trống sẽ hiển thị REVIEW_REQUIRED, không tự kết luận đạt.',
 method:'Phương pháp tính',loads:'Tải trọng và nội lực',checks:'Kiểm tra sức kháng',deflection:'Kiểm tra độ võng',narrative:'04 · Thuyết minh & công thức',assumptions:'05 · Giả thiết và phạm vi',
 uniform:'Tải phân bố',point:'Tải tập trung',moment:'Moment yêu cầu',shear:'Lực cắt yêu cầu',ratio:'D/C',missing:'Chưa đủ số liệu',summary:'Tổng hợp',
 serviceLimit:'Giới hạn độ võng hoạt tải',stageConstruction:'Thi công',stageService:'Sử dụng',
 },
 en:{title:'DeckSlab — Profiled steel floor deck',subtitle:'Standalone slab/deck check · No composite beam action · No SAP2000 connection',
 geometry:'01 · Geometry & materials',construction:'02 · Construction stage',service:'03 · Service stage',
 note:'Preliminary checks. Obtain resistance and stiffness from verified deck/manufacturer data. Missing capacity is REVIEW_REQUIRED, never assumed safe.',
 method:'Design method',loads:'Loads and actions',checks:'Resistance checks',deflection:'Deflection',narrative:'04 · Calculation notebook',assumptions:'05 · Assumptions and exclusions',
 uniform:'Uniform loading',point:'Concentrated loading',moment:'Required moment',shear:'Required shear',ratio:'D/C',missing:'Additional data required',summary:'Summary',
 serviceLimit:'Live-load deflection limit',stageConstruction:'Construction',stageService:'Service',
 }}
const t = key => words[props.locale]?.[key] || words.en[key] || key
const result = computed(()=>{
 try {
   if (!grossGeometry.value) throw new Error('Deck profile geometry is invalid.')
   if (spanModel.value !== 'single') throw new Error('Multi-span model is specification preview only. Continuous-beam solver has not been verified; numerical checks are disabled.')
   if (!Number.isFinite(Number(profile.value.meshMiscPercent)) || Number(profile.value.meshMiscPercent)<0 || Number(profile.value.meshMiscPercent)>50) throw new Error('Mesh/misc allowance must be 0–50%.')
   const g=grossGeometry.value
   const baseDead=g.steel.weightKnM2+g.concrete.wetWeightKnM2
   const misc=baseDead*Number(profile.value.meshMiscPercent)/100
   return {value:calculateDeckSlab({...inputs,method:method.value,
      spanM:Number(spans.value[0]),
      totalDepthMm:Number(profile.value.slabTotalDepthMm),deckDepthMm:Number(profile.value.deckDepthMm),
      concreteUnitWeight:Number(profile.value.concreteUnitWeightKnM3),
      concreteVolumeFactor:g.concrete.volumeFactor,
      deckWeight:g.steel.weightKnM2,
      additionalDead:misc
   }),error:null}
 }
 catch(e){ return {value:null,error:e.message} }
})
const fmt = (v, digits=3) => v===null||v===undefined||!Number.isFinite(v)?'—':Number(v).toFixed(digits)
const status = check => check?.status||'REVIEW_REQUIRED'
const setSpan = (i, value) => { const copy=[...spans.value]; copy[i]=value===''?null:Number(value); spans.value=copy }
const rows = computed(()=>{
 const r=result.value.value
 if(!r)return []
 const current=stage.value==='construction'?r.construction:r.service
 return [
 ['M',current.bending,'kN·m/m'],
 ['V',current.shear,'kN/m'],
 [ 'Δ',stage.value==='construction'?current.deflection:current.liveDeflection,'mm'],
 ]
})
const current = computed(()=>result.value.value?.[stage.value])
</script>
<template>
<section class="deck-slab">
 <header class="deck-header"><div><small>Steel Design / Component / DeckSlab</small><h2>{{t('title')}}</h2><p>{{t('subtitle')}}</p></div><strong class="status">REVIEW REQUIRED</strong></header>
 <p class="deck-warning">{{t('note')}}</p>
 <DeckProfilePanel :profile="profile" :locale="locale" @update:profile="profile=$event" />
 <section class="deck-panel span-panel"><h3>03 · {{locale==='vi'?'Sơ đồ tính':'Analysis model'}} / Span configuration</h3>
  <div class="span-controls"><label>Model<select v-model="spanModel"><option value="single">Single span · Simply supported</option><option value="two">2 continuous spans · Preview</option><option value="three">3 continuous spans · Preview</option></select></label><label v-for="i in spanCount" :key="i">L{{i}} (m)<input type="number" min="0.1" step="any" :value="spans[i-1]" @input="setSpan(i-1,$event.target.value)" /></label></div>
  <svg class="span-sketch" viewBox="0 0 620 115" role="img" aria-label="Deck span schematic"><path d="M25 53H595" stroke="#294f70" stroke-width="6"/><template v-for="i in spanCount+1" :key="i"><path :d="'M '+(25+(i-1)*570/spanCount)+' 59 l -10 16 h20 Z'" fill="#9db4c7" stroke="#294f70"/></template><text v-for="i in spanCount" :key="'txt'+i" :x="25+(i-.5)*570/spanCount" y="95" text-anchor="middle" fill="#4b6c84" font-size="14">{{spans[i-1]}} m</text></svg>
  <p v-if="spanModel!=='single'" class="review-warning">REVIEW_REQUIRED · {{locale==='vi'?'Sơ đồ nhịp liên tục mới là preview. Chưa xuất nội lực hay D/C để tránh dùng hệ số dầm đơn giản sai sơ đồ.':'Multi-span is a preview; moment, shear and D/C are disabled until a verified continuous solver is available.'}}</p>
 </section>
 <section class="deck-panel load-panel"><h3>04 · Loads / Tải trọng</h3><div class="deck-metrics"><div><small>MEDL · Deck + wet concrete + mesh/misc</small><strong>{{fmt(medl)}} kN/m²</strong></div><div><small>COL · Suspended</small><strong>{{fmt(Number(inputs.superimposedDead))}} kN/m²</strong></div><div><small>MELL · Live</small><strong>{{fmt(Number(inputs.serviceLive))}} kN/m²</strong></div></div><p class="source">CONCEN · Point / line loading: future phase. Construction point load is maintained as a separate provisional alternative. MEDL auto-updates from profile geometry.</p></section>
 <div class="deck-toolbar"><label>{{t('method')}} <select v-model="method"><option>LRFD</option><option>ASD</option></select></label>
 <div class="deck-stage"><button type="button" :class="{active:stage==='construction'}" @click="stage='construction'">{{t('stageConstruction')}}</button><button type="button" :class="{active:stage==='service'}" @click="stage='service'">{{t('stageService')}}</button></div></div>
 <div class="deck-main">
 <div class="deck-inputs">
  <section v-for="group in config" :key="group.group" class="deck-panel" :class="{muted:group.group!=='geometry'&&stage!==group.group}">
    <h3>{{t(group.group)}}</h3>
    <div class="deck-fields"><label v-for="[key,label] in group.fields" :key="key"><span>{{label}}</span><input v-model.number="inputs[key]" type="number" step="any" :placeholder="['deckMomentCapacity','deckShearCapacity','slabMomentCapacity','slabShearCapacity','deckInertiaCm4','slabEffectiveInertiaCm4','slabEffectiveModulusMpa'].includes(key)?t('missing'):''" /></label></div>
  </section>
 </div>
 <div class="deck-results">
  <section class="deck-panel summary"><h3>{{t('summary')}} · {{t('stage'+(stage==='construction'?'Construction':'Service'))}}</h3>
   <p v-if="result.error" role="alert">{{result.error}}</p>
   <template v-else-if="current">
     <div class="deck-metrics"><div><small>q (kN/m²)</small><strong>{{fmt(stage==='construction'?current.uniform.q:current.q)}}</strong></div><div><small>M (kN·m/m)</small><strong>{{fmt(stage==='construction'?current.requiredMoment:current.M)}}</strong></div><div><small>V (kN/m)</small><strong>{{fmt(stage==='construction'?current.requiredShear:current.V)}}</strong></div></div>
     <table><thead><tr><th>{{t('checks')}}</th><th>Demand</th><th>Capacity</th><th>{{t('ratio')}}</th><th>Status</th></tr></thead>
     <tbody><tr v-for="[name,check,unit] in rows" :key="name"><th>{{name}} <small>{{unit}}</small></th><td>{{fmt(check.demand)}}</td><td>{{fmt(check.capacity)}}</td><td>{{fmt(check.ratio)}}</td><td><b :class="status(check)==='FAIL'?'fail':status(check)==='PASS'?'pass':'review'">{{status(check)}}</b></td></tr></tbody></table>
     <p class="summary-status">Overall · {{result.value.overall}}</p>
   </template>
  </section>
  <section v-if="current" class="deck-panel notebook"><h3>{{t('narrative')}}</h3>
   <template v-if="stage==='construction'"><p>Concrete dead load: γ × H × volume factor = <b>{{fmt(current.concreteWeight)}} kN/m²</b>.</p>
    <p>Uniform construction case: M = qL²/8; V = qL/2.</p><p>Concentrated construction alternative: M = q<sub>D</sub>L²/8 + PL/4; V = q<sub>D</sub>L/2 + P/2.</p>
    <p>Form-deck dead-load deflection: Δ = 5wL⁴/(384EI) = <b>{{fmt(current.deflectionMm)}} mm</b>; limit = min(L/180, 19 mm) = <b>{{fmt(current.deflectionLimitMm)}} mm</b>.</p>
    <p>Point-load and uniformly distributed construction live load are <strong>independent alternatives</strong>, not added simultaneously.</p>
   </template>
   <template v-else><p>Service dead load D = <b>{{fmt(current.dead)}} kN/m²</b>; L = <b>{{fmt(current.live)}} kN/m²</b>.</p>
    <p>Design load = {{method==='LRFD'?'1.2D + 1.6L':'D + L'}} = <b>{{fmt(current.q)}} kN/m²</b>.</p>
    <p>M = qL²/8; V = qL/2. Only verified composite deck-slab capacities are acceptable.</p>
    <p>Live-load deflection Δ<sub>L</sub> = <b>{{fmt(current.liveDeflectionMm)}} mm</b>; L/n = <b>{{fmt(current.liveDeflectionLimitMm)}} mm</b> (user-specified limit).</p>
    <p>Short-term total deflection = {{fmt(current.shortTermDeflectionMm)}} mm; creep, cracking and construction history require separate review.</p>
   </template>
  </section>
  <section class="deck-panel"><h3>{{t('assumptions')}}</h3><ul><li v-for="item in result.value?.assumptions||[]" :key="item">{{item}}</li></ul>
   <p class="source">References: ANSI/SDI SD-2022 + Supplement 1 (2026); ANSI/SDI AISI S100-2024; ANSI/SDI T-CD-2022; ACI 318 (reinforcement/RC option); ASCE 7 (loads). Verify governing adopted editions.</p>
  </section>
 </div>
 </div>
</section>
</template>
<style scoped>
.deck-slab{color:#233b55}.deck-header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin:14px 0}.deck-header small{color:#70869b}.deck-header h2{font-size:26px;margin:8px 0}.deck-header p{color:#687d90}.status{font-size:11px;white-space:nowrap;color:#906120;background:#fff4dc;border:1px solid #e9cd93;border-radius:20px;padding:8px 10px}.deck-warning{padding:12px 14px;border-left:3px solid #d39938;background:#fff9ee;color:#725c40;line-height:1.6}.deck-toolbar{display:flex;justify-content:space-between;flex-wrap:wrap;align-items:center;gap:12px;margin:20px 0}.deck-toolbar label{display:flex;align-items:center;gap:12px}.deck-toolbar select{border:1px solid #a7bbcd;border-radius:6px;padding:9px;color:#294765;background:#fff}.deck-stage{display:flex;gap:5px;padding:4px;border-radius:8px;background:#e5ebf0}.deck-stage button{padding:10px 16px;border:0;border-radius:6px;background:transparent;color:#395976;cursor:pointer}.deck-stage button.active{background:#23395d;color:white}.deck-main{display:grid;grid-template-columns:minmax(340px,43%) minmax(0,1fr);gap:18px}.deck-inputs,.deck-results{display:flex;flex-direction:column;gap:15px}.deck-panel{border:1px solid #cbd6e2;background:#fff;border-radius:10px;padding:16px}.deck-panel h3{font-size:17px;margin:0 0 15px}.deck-panel.muted{opacity:.75}.deck-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.deck-fields label{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:12px;color:#506980}.deck-fields input{min-width:0;width:100%;box-sizing:border-box;padding:9px;border:1px solid #b9c9d7;border-radius:6px;background:#f9fbfc;color:#23395d;font-size:14px}.deck-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}.deck-metrics>div{background:#edf3f8;border-radius:7px;padding:12px}.deck-metrics small,.deck-metrics strong{display:block}.deck-metrics small{font-size:11px;color:#587087}.deck-metrics strong{font-size:20px;padding-top:8px}.deck-results table{width:100%;margin-top:18px;border-collapse:collapse;font-size:12px}.deck-results td,.deck-results th{padding:9px 5px;border-bottom:1px solid #d4dfe8;text-align:right}.deck-results th:first-child{text-align:left}.deck-results th small{display:block;font-weight:400}.deck-results td b{font-size:10px}.pass{color:#167347}.fail{color:#b33434}.review{color:#9c712e}.notebook{background:repeating-linear-gradient(#fff,#fff 30px,#eaf0f5 31px);line-height:1.95}.notebook p{margin:0 0 15px}.deck-panel ul{padding-left:20px;font-size:13px;line-height:1.8}.source{font-size:12px;color:#657e95}.summary-status{color:#7d632e;font-weight:700}@media(max-width:1100px){.deck-main{grid-template-columns:1fr}}@media(max-width:600px){.deck-fields{grid-template-columns:1fr}.deck-metrics{grid-template-columns:1fr}.status{white-space:normal}}
 .span-panel,.load-panel{margin-top:15px}.span-controls{display:flex;gap:12px;flex-wrap:wrap}.span-controls label{display:flex;flex-direction:column;gap:6px;color:#56738a;font-size:12px}.span-controls input,.span-controls select{padding:9px;border:1px solid #b9cad7;border-radius:6px;background:#fff;color:#24435b}.span-sketch{width:100%;height:115px;max-width:640px;display:block;margin:12px 0}.review-warning{font-size:13px;color:#a47423;line-height:1.6}
</style>