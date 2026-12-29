<script setup>
import { computed } from 'vue'
import {deckText} from '../deckslab/deckI18n.js'
import DeckDecimalInput from './DeckDecimalInput.vue'
import { deckProfileGeometry,designBaseThicknessMm } from '../deckslab/deckProfileGeometry.js'
import { extendedDeckProperties } from '../deckslab/extendedDeckProperties.js'
import {deckDesignSectionInventory} from '../deckslab/deckDesignSectionInventory.js'
import {STUD_MATERIAL_OPTIONS,studFromMaterialCode} from '../deckslab/serviceMaterialPresets.js'
const props=defineProps({profile:{type:Object,required:true},locale:{type:String,default:'vi'}})
const emit=defineEmits(['update:profile'])
const t=key=>deckText(props.locale,key)
const fields=[
 ['name','Profile Name','text'],['pitchMm','sr — Rib spacing / Pitch (mm)'],
 ['topFlatMm','wt — Top flat width (mm)'],['bottomFlatMm','wb — Bottom flat width (mm)'],
 ['deckDepthMm','hr — Deck rib depth (mm)'],['nominalThicknessMm','tn — Nominal coated thickness (mm)'],
 ['coatingDeductionMm','tc — Coating thickness deduction, total (mm)'],
 ['slabTotalDepthMm','tc — Overall slab depth (mm)'],
 ['steelDensityKgM3','Steel density (kg/m³)'],['concreteUnitWeightKnM3','Concrete unit weight (kN/m³)'],
 ['meshMiscPercent','Mesh + misc allowance (% MEDL)'],['steelModulusMpa','E steel (MPa)'],
]
const viFields={
 name:'Tên profile',pitchMm:'sr — Bước sóng / Pitch (mm)',
 topFlatMm:'wt — Bề rộng cánh trên (mm)',bottomFlatMm:'wb — Bề rộng cánh dưới (mm)',
 deckDepthMm:'hr — Chiều cao sóng Deck (mm)',nominalThicknessMm:'tn — Chiều dày tôn danh nghĩa (mm)',
 coatingDeductionMm:'tc — Tổng chiều dày lớp phủ trừ đi (mm)',
 slabTotalDepthMm:'Chiều dày sàn tổng thể (mm)',steelDensityKgM3:'Khối lượng riêng thép (kg/m³)',
 concreteUnitWeightKnM3:'Trọng lượng riêng bê tông (kN/m³)',
 meshMiscPercent:'Lưới thép & phụ tải (% MEDL)',steelModulusMpa:'E steel / Mô đun đàn hồi (MPa)',
 steelFyMPa:'Fy — Giới hạn chảy thép (MPa)',steelPoissonRatio:'ν — Hệ số Poisson',
 insideRadiusMm:'R — Bán kính uốn trong (mm)',fastenerSpacingMm:'Bước liên kết (mm)',
 shearStudDiameterMm:'Đường kính Shear Stud (mm)',shearStudHeightMm:'Chiều cao Shear Stud (mm)',
 shearStudSpacingMm:'Bước Shear Stud (mm)'
}
const inputLabel=(key,label)=>props.locale==='vi'?(viFields[key]||label):label
const steelDetails=[
 ['steelFyMPa','Fy — Steel yield strength (MPa)'],
 ['steelPoissonRatio','ν — Poisson ratio'],
 ['insideRadiusMm','Inside bend radius R (mm)'],
 ['fastenerSpacingMm','Fastener spacing (mm)'],
]
const studDetails=[
 ['shearStudDiameterMm','Shear stud diameter (mm)'],
 ['shearStudHeightMm','Shear stud height (mm)'],
 ['shearStudSpacingMm','Shear stud spacing (mm)'],
]
const selectedStudMaterial=computed(()=>studFromMaterialCode(props.profile.shearStudMaterialCode))
const geo=computed(()=>{try{return {data:deckProfileGeometry(props.profile),error:null}}catch(e){return {data:null,error:e.message}}})
const dims=computed(()=>geo.value.data?.points || [])
const designThickness=computed(()=>{try{return designBaseThicknessMm(props.profile)}catch{return null}})
const extra=computed(()=>geo.value.data?extendedDeckProperties(geo.value.data,props.profile):null)
const designInventory=computed(()=>geo.value.data?deckDesignSectionInventory(geo.value.data,props.profile):null)
const sketch=computed(()=>{
 if(!geo.value.data)return {path:'',concrete:'',width:700,height:240}
 const {pitchMm:p,deckDepthMm:h,slabTotalDepthMm:H}=props.profile
 const xp=(x)=>40+x*620/(p*3), yp=(y)=>205-y*170/H
 const deckPoints=[]
 for(let repeat=0;repeat<3;repeat++){
   for(const [i,[x,y]] of dims.value.entries()){
    if(repeat&&i===0)continue
    deckPoints.push([xp(repeat*p+x),yp(y)])
   }
 }
 const path=deckPoints.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
 const concrete=`M ${xp(0)} ${yp(H)} L ${xp(3*p)} ${yp(H)} L ${deckPoints.at(-1)[0]} ${deckPoints.at(-1)[1]} ${deckPoints.slice().reverse().map(pt=>`L ${pt[0]} ${pt[1]}`).join(' ')} Z`
 return {path,concrete,width:700,height:240,xp,yp}
})
const fmt=(v)=>Number.isFinite(v)?v.toFixed(3):'—'
function set(key,value,type){
 const next={...props.profile,[key]:type==='text'?value:type==='checkbox'?Boolean(value):type==='raw-number'?value:(value===''?null:Math.round(Number(value)*1000)/1000)}
 if(key==='nominalThicknessMm'||key==='coatingDeductionMm') next.designThicknessMm=Number(next.nominalThicknessMm)-Number(next.coatingDeductionMm)
 emit('update:profile',next)
}
</script>
<template>
<section class="profile-shell" aria-label="Deck profile geometry">
 <div class="profile-title"><h3>01 · {{t('geometry')}}</h3><small>PARAMETRIC · 1 PITCH × 3 VIEW</small></div>
 <section class="profile-detail-sections">
    <div class="profile-subgroup">
      <h4>Steel Deck · {{locale==='vi'?'Vật liệu, bán kính uốn và liên kết':'Material, Bends & Support Fastening'}}</h4>
      <div class="field-grid">
        <label v-for="[key,title] in steelDetails" :key="key"><span>{{inputLabel(key,title)}}</span>
          <DeckDecimalInput :model-value="profile[key]" :field-label="inputLabel(key,title)"
            :required="key==='steelFyMPa'||key==='steelPoissonRatio'"
            :min="key==='steelFyMPa'||key==='steelPoissonRatio'||key==='fastenerSpacingMm'?0.000000001:0"
            :max="key==='steelPoissonRatio'?0.5:null"
            :placeholder="key==='insideRadiusMm'||key==='fastenerSpacingMm'?'From manufacturer':''"
            @update:model-value="set(key,$event,'raw-number')" /></label>
        <label class="profile-toggle"><input type="checkbox" :checked="profile.deckFastenedToSupport===true"
          @change="set('deckFastenedToSupport',$event.target.checked,'checkbox')" /> {{locale==='vi'?'Deck đã liên kết với gối':'Deck fastened to support'}}</label>
        <label class="profile-toggle"><input type="checkbox" :checked="profile.fasteningConnectionVerified===true"
          @change="set('fasteningConnectionVerified',$event.target.checked,'checkbox')" /> {{locale==='vi'?'Liên kết đã được xác minh':'Fastening / connection verified'}}</label>
      </div>
      <p class="profile-subnote">{{locale==='vi'?'Web crippling khi thi công dùng bán kính uốn thực tế và liên kết gối thực tế. Shear Stud không tự động chứng nhận liên kết Deck.':'Construction web crippling uses measured bend radius and actual support connection. Shear studs do not automatically qualify fastening.'}}</p>
    </div>
    <div class="profile-subgroup">
      <h4>Shear Studs · {{locale==='vi'?'Hình học đinh chống cắt':'Geometry'}}</h4>
      <div class="field-grid">
        <label v-for="[key,title] in studDetails" :key="key"><span>{{inputLabel(key,title)}}</span>
          <DeckDecimalInput :model-value="profile[key]" :field-label="inputLabel(key,title)"
            :min="0.000000001" placeholder="Not specified"
            @update:model-value="set(key,$event,'raw-number')" /></label>
      </div>
      <label class="stud-material-label">{{locale==='vi'?'Loại vật liệu / cấp cơ tính Shear Stud':'Stud material / mechanical property class'}}
        <select :value="profile.shearStudMaterialCode||'AWS_TYPE_B'"
          @change="set('shearStudMaterialCode',$event.target.value,'text')">
          <option v-for="m in STUD_MATERIAL_OPTIONS" :key="m.code" :value="m.code">{{m.name}}</option>
        </select>
      </label>
      <p class="profile-subnote">Reference Fy = {{selectedStudMaterial?.fyMPa??'—'}} MPa, Fu = {{selectedStudMaterial?.fuMPa??'—'}} MPa.
        <strong v-if="selectedStudMaterial?.application==='BOLT_STYLE_ONLY'">ISO bolt property classes are NOT AWS qualified headed shear studs. Do not use bolt-grade strength for composite connector design.</strong>
        <span v-else>Verify AWS Type B material certificate and stud-weld qualification.</span>
        Stud geometry/material do not automatically add resistance or dead load to the DeckSlab.</p>
    </div>
  </section>
 <div class="profile-grid">
  <div class="field-grid">
   <label v-for="[key,label,type] in fields" :key="key"><span>{{inputLabel(key,label)}}</span>
    <input v-if="type==='text'" type="text" :value="profile[key]??''"
      autocomplete="off" @change="set(key,$event.target.value,'text')" />
    <DeckDecimalInput v-else :model-value="profile[key]" :field-label="inputLabel(key,label)"
      :required="true" :min="key==='coatingDeductionMm'||key==='meshMiscPercent'?0:0.000000001"
      @update:model-value="set(key,$event,'raw-number')" /></label>
  </div>
  <div class="profile-preview">
   <p class="preview-caption">{{profile.name||'DECK PROFILE'}} · Transverse section across three pitches</p>
   <svg v-if="geo.data" viewBox="0 0 700 255" role="img" :aria-label="'Cross-section of '+profile.name">
    <rect x="0" y="0" width="700" height="255" rx="8" fill="#f7fafc"/>
    <path :d="sketch.concrete" fill="#d5dee6" opacity=".85"/>
    <path :d="sketch.path" stroke="#1d5d83" stroke-width="3" fill="none" stroke-linejoin="round"/>
    <path d="M 40 205 H 660" stroke="#aebfce" stroke-dasharray="4 4"/>
    <line x1="40" y1="232" x2="247" y2="232" stroke="#385b78" stroke-width="1.2"/>
    <path d="M40 225V240 M247 225V240" stroke="#385b78"/>
    <text x="143" y="248" font-size="13" fill="#385b78" text-anchor="middle">sr = {{fmt(Number(profile.pitchMm))}} mm</text>
    <line x1="670" :y1="sketch.yp(profile.slabTotalDepthMm)" x2="670" y2="205" stroke="#385b78"/>
    <text x="663" y="110" font-size="12" fill="#385b78" text-anchor="end">tc={{fmt(Number(profile.slabTotalDepthMm))}}</text>
    <text x="44" y="22" font-size="12" fill="#486d89">CONCRETE</text>
    <text x="44" y="195" font-size="12" fill="#1d5d83">STEEL DECK · t={{fmt(designThickness,3)}}</text>
   </svg>
   <p v-else class="invalid" role="alert">{{geo.error}}</p>
   <p class="profile-note">Idealized trapezoidal centerline; corner radii, embossments and lap seams excluded. H50W1000 pitch and 50 mm depth are nominal; top/bottom flats are provisional and must be measured from CAD.</p>
   <div class="design-thickness"><strong>Design base steel thickness: {{fmt(designThickness,3)}} mm</strong><span>t = nominal coated thickness − coating deduction = {{fmt(Number(profile.nominalThicknessMm))}} − {{fmt(Number(profile.coatingDeductionMm))}} mm</span></div>
   <p class="warning">Design base thickness = nominal coated thickness − total coating deduction. Verify coating thickness and measured steel base thickness against the actual manufacturer specification before final structural design.</p>
   <div v-if="geo.data" class="properties">
    <h4>02.1 · Gross Sectional Properties / 1 m</h4>
    <table><tbody>
     <tr><th>A<sub>s</sub></th><td>{{fmt(geo.data.gross.areaMm2M,1)}} mm²/m</td></tr>
     <tr><th>ȳ</th><td>{{fmt(geo.data.gross.centroidYmm)}} mm</td></tr>
     <tr><th>I<sub>xx,gross</sub></th><td>{{fmt(geo.data.gross.inertiaCm4M)}} cm⁴/m</td></tr>
     <tr><th>S<sub>top,gross</sub></th><td>{{fmt(geo.data.gross.sectionModulusTopMm3M,1)}} mm³/m</td></tr>
     <tr><th>S<sub>bot,gross</sub></th><td>{{fmt(geo.data.gross.sectionModulusBottomMm3M,1)}} mm³/m</td></tr>
     <tr><th>Developed length</th><td>{{fmt(geo.data.developedLengthMm)}} mm/rib</td></tr>
     <tr><th>Deck mass</th><td>{{fmt(geo.data.steel.massKgM2)}} kg/m²</td></tr>
     <tr><th>Deck self-weight</th><td>{{fmt(geo.data.steel.weightKnM2)}} kN/m²</td></tr>
     <tr><th>Concrete volume</th><td>{{fmt(geo.data.concrete.volumeM3M2,4)}} m³/m²</td></tr>
     <tr><th>Concrete wet weight</th><td>{{fmt(geo.data.concrete.wetWeightKnM2)}} kN/m²</td></tr>
    </tbody></table>
    <p class="warning">GROSS ONLY · Do not use gross S and I as an effective AISI/SDI capacity.</p>

   </div>
  </div>
 </div>
</section>
    <section v-if="extra" id="deckslab-properties" class="design-properties-panel">
      <h4>02.2 · {{locale==='vi'?'Đặc trưng tiết diện thiết kế Deck':'Deck Design Sectional Properties'}} / SDI &amp; AISI</h4>
      <table><tbody>
        <tr><th>Plastic neutral axis y<sub>PNA</sub></th><td>{{fmt(extra.steelFlexure.plasticNeutralAxisMm)}} mm</td></tr>
        <tr><th>Z<sub>x,gross</sub> — gross plastic modulus</th><td>{{fmt(extra.steelFlexure.plasticModulusGrossMm3M,1)}} mm³/m</td></tr>
        <tr><th>J<sub>gross</sub> — thin-wall torsion</th><td>{{fmt(extra.steelFlexure.torsionJThinwallMm4M,2)}} mm⁴/m</td></tr>
        <tr><th>r<sub>x,gross</sub></th><td>{{fmt(extra.pitchLocal.rxMm)}} mm</td></tr>
        <tr><th>I<sub>yy,gross</sub> — pitch-local axes</th><td>{{fmt(extra.pitchLocal.IyyMm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th>I<sub>xy,gross</sub> — pitch-local axes</th><td>{{fmt(extra.pitchLocal.IxyMm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th>I<sub>1,gross</sub> — pitch-local</th><td>{{fmt(extra.pitchLocal.I1Mm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th>I<sub>2,gross</sub> — pitch-local</th><td>{{fmt(extra.pitchLocal.I2Mm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th>Mean web flat width / t (geometric)</th><td>{{fmt(extra.steelFlexure.webFlatSlendernessApprox)}}</td></tr>
      </tbody></table>
      <h4 class="inventory-heading">02.2.1 · AISI S100 Material &amp; Effective Steel Section Screens — Construction</h4>
      <p class="inventory-description">Automatic EWM calculations use the currently entered deck geometry, design base thickness, Fy and E. Results are steel-only. They do not represent composite Service-stage cracked stiffness or a verified member strength.</p>
      <table class="engineering-inventory">
        <thead><tr><th>Parameter / AISI clause</th><th>Calculated value</th><th>Verification status</th></tr></thead>
        <tbody>
          <tr v-for="item in designInventory?.rows||[]" :key="item.id">
            <th scope="row"><strong>{{item.label}}</strong><small>{{item.reference}}</small></th>
            <td class="inventory-value">{{item.value===null?'—':fmt(item.value)}} <span v-if="item.value!==null">{{item.unit}}</span></td>
            <td><span class="inventory-status" :class="{'inventory-calculated':item.status==='CALCULATED_PLATE'||item.status==='PRELIMINARY_EWM'||item.status==='PRELIMINARY_G2'}">{{item.status}}</span><small class="inventory-explanation">{{item.detail}}</small></td>
          </tr>
        </tbody>
      </table>
      <p class="warning"><strong>{{designInventory?.status||'REVIEW_REQUIRED'}}.</strong> {{designInventory?.qualification}} {{designInventory?.scope}}</p>
      <p class="warning">Web crippling capacity depends on support bearing/fastening and design reactions (06.1), whereas composite shear bond requires the exact qualified profile and test evidence (06.2). Neither is inferred from Fy or a rectangular plate calculation.</p>
    </section>
</template>
<style scoped>
.profile-shell{padding:18px;border:1px solid #bacad9;border-radius:11px;background:#fff}
.profile-title{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px}.profile-title h3{margin:0;color:#203b58;font-size:18px}.profile-title small{color:#7791a8;font-size:10px}
.profile-grid{display:grid;grid-template-columns:minmax(230px,37%) minmax(0,1fr);gap:16px}
.field-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.field-grid label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:#526d83}
.field-grid input{box-sizing:border-box;width:100%;padding:9px;border:1px solid #b9cad7;border-radius:6px;background:#fbfdff;color:#223b55}
.profile-preview{min-width:0}.preview-caption{font-size:12px;color:#5e7990;margin:0 0 7px}.profile-preview svg{width:100%;border:1px solid #dde6ee;border-radius:8px;box-sizing:border-box}
.profile-note{color:#7b8794;font-size:11px;line-height:1.5}.properties{padding-top:12px}.properties h4{font-size:15px;margin:4px 0 9px}.properties table{width:100%;border-collapse:collapse;font-size:13px}.properties th,.properties td{border-bottom:1px solid #edf0f3;padding:7px 5px;text-align:left}.properties td{text-align:right;font-variant-numeric:tabular-nums}.properties th{font-weight:500}.warning{color:#9a702a;font-size:11px;line-height:1.6}.invalid{color:#af3434}
@media(max-width:1050px){.profile-grid{grid-template-columns:1fr}}@media(max-width:540px){.field-grid{grid-template-columns:1fr}.profile-title{align-items:flex-start;flex-direction:column}}
.design-thickness{margin:10px 0;padding:12px;background:#e8f2f8;border-radius:7px;color:#1f4c70;display:flex;flex-direction:column;gap:5px}.design-thickness span{font-size:12px}.pending{color:#9c6f20;font-weight:700;font-size:11px}.properties td{overflow-wrap:anywhere}

/* Section 02.2 is a separate full-width card, matching the 03 span-model hierarchy. */
.design-properties-panel{
  width:100%;box-sizing:border-box;padding:22px 24px;
  border:1px solid #bacad9;border-radius:11px;background:#fff;
  margin-top:16px;min-width:0;
}
.design-properties-panel h4{font-size:19px;line-height:1.4;margin:0 0 16px;color:#234766}
.design-properties-panel table{width:100%;border-collapse:collapse;table-layout:fixed}
.design-properties-panel th,.design-properties-panel td{
  padding:12px 14px;border-bottom:1px solid #e1e8ef;
  font-size:15px;line-height:1.5;vertical-align:middle;
}
.design-properties-panel th{text-align:left;font-weight:550;width:64%;overflow-wrap:anywhere}
.design-properties-panel td{text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.design-properties-panel .warning{font-size:13px;line-height:1.75;margin-top:16px}
.profile-shell .profile-title h3{font-size:19px}
.profile-shell .profile-title small{font-size:12px}
.field-grid label{font-size:14px;line-height:1.5}
.field-grid input{font-size:16px;min-height:44px}
.preview-caption{font-size:14px}
.profile-note,.design-thickness span{font-size:13px}
.design-thickness strong{font-size:16px}
.profile-shell .properties h4{font-size:18px}
.profile-shell .properties th,.profile-shell .properties td{font-size:15px;padding:11px 8px}
.profile-shell .warning,.profile-shell .invalid{font-size:13px;line-height:1.6}
@media(max-width:600px){
 .design-properties-panel{padding:16px 12px}
 .design-properties-panel th,.design-properties-panel td{font-size:13px;padding:10px 6px}
 .design-properties-panel th{width:60%}
}
.profile-detail-sections{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:18px}
.profile-subgroup{border:1px solid #d2e1ec;border-radius:9px;padding:14px;background:#f8fbfd}
.profile-subgroup h4{margin:0 0 13px;font-size:16px;color:#244b6b}
.profile-subgroup .field-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.profile-toggle{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-size:13px!important;line-height:1.5}
.profile-toggle input{width:18px;height:18px;flex:none}
.profile-subnote{font-size:12px;line-height:1.6;color:#647b90}
@media(max-width:850px){.profile-detail-sections{grid-template-columns:1fr}}
@media(max-width:510px){.profile-subgroup .field-grid{grid-template-columns:1fr}}

/* Readability: black text for all Deck profile/stud input labels, numeric values,
   placeholders and Section 02 property tables. Keep invalid input red. */
.profile-shell,
.design-properties-panel { color:#111111; }
.profile-shell .profile-title h3,
.profile-shell .profile-title small,
.profile-shell .profile-subgroup h4,
.profile-shell .field-grid label,
.profile-shell .field-grid label span,
.profile-shell .profile-toggle,
.profile-shell .profile-subnote,
.profile-shell .profile-note,
.profile-shell .preview-caption,
.profile-shell .properties h4,
.profile-shell .properties th,
.profile-shell .properties td,
.profile-shell .design-thickness,
.profile-shell .design-thickness strong,
.profile-shell .design-thickness span,
.profile-shell .warning,
.design-properties-panel h4,
.design-properties-panel th,
.design-properties-panel td,
.design-properties-panel .warning,
.design-properties-panel .pending {
 color:#111111;
}
.profile-shell .field-grid input:not([type="checkbox"]),
.profile-shell :deep(input[inputmode="decimal"]) {
 color:#111111;
 caret-color:#111111;
 -webkit-text-fill-color:#111111;
}
.profile-shell .field-grid input::placeholder,
.profile-shell :deep(input[inputmode="decimal"]::placeholder) {
 color:#333333;
 opacity:1;
}
.profile-shell :deep(input[aria-invalid="true"]) {
 color:#111111;
 border-color:#b43d3d;
}
.profile-shell :deep(.numeric-error),
.profile-shell .invalid { color:#b42318; }
.profile-subgroup .stud-material-label{display:flex;flex-direction:column;gap:7px;font-size:14px;color:#111}
.profile-subgroup .stud-material-label select{box-sizing:border-box;width:100%;min-height:44px;background:#fff;border:1px solid #afc5d5;border-radius:6px;color:#111;padding:8px 10px;font-size:14px}
.profile-subgroup .stud-material-label option{color:#111}
.inventory-heading{margin-top:22px!important}
.inventory-description{font-size:14px;color:#111;line-height:1.7}
.engineering-inventory th,.engineering-inventory td{vertical-align:top!important}
.engineering-inventory th:first-child{width:42%}
.engineering-inventory td:nth-child(2){width:24%;text-align:right;font-variant-numeric:tabular-nums}
.engineering-inventory td:nth-child(3){width:34%;text-align:left}
.engineering-inventory th small,.engineering-inventory .inventory-explanation{display:block;font-size:12px;font-weight:400;color:#3e4550;line-height:1.5;margin-top:5px}
.engineering-inventory .inventory-status{font-size:12px;font-weight:700;color:#855d18;overflow-wrap:anywhere}
.engineering-inventory .inventory-status.inventory-calculated{color:#1a644f}
@media(max-width:700px){.engineering-inventory th,.engineering-inventory td{font-size:12px!important;padding:8px 4px!important}}
</style>