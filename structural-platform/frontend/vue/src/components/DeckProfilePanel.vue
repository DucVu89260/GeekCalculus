<script setup>
import { computed } from 'vue'
import { deckProfileGeometry } from '../deckslab/deckProfileGeometry.js'
const props=defineProps({profile:{type:Object,required:true},locale:{type:String,default:'vi'}})
const emit=defineEmits(['update:profile'])
const fields=[
 ['name','Profile Name','text'],['pitchMm','sr — Rib spacing / Pitch (mm)'],
 ['topFlatMm','wt — Top flat width (mm)'],['bottomFlatMm','wb — Bottom flat width (mm)'],
 ['deckDepthMm','hr — Deck rib depth (mm)'],['designThicknessMm','t — Design steel thickness (mm)'],
 ['slabTotalDepthMm','tc — Overall slab depth (mm)'],
 ['steelDensityKgM3','Steel density (kg/m³)'],['concreteUnitWeightKnM3','Concrete unit weight (kN/m³)'],
 ['meshMiscPercent','Mesh + misc allowance (% MEDL)'],['steelModulusMpa','E steel (MPa)'],
]
const geo=computed(()=>{try{return {data:deckProfileGeometry(props.profile),error:null}}catch(e){return {data:null,error:e.message}}})
const dims=computed(()=>geo.value.data?.points || [])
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
const fmt=(v,n=3)=>Number.isFinite(v)?v.toFixed(n):'—'
function set(key,value,type){
 emit('update:profile',{...props.profile,[key]:type==='text'?value:(value===''?null:Number(value))})
}
</script>
<template>
<section class="profile-shell" aria-label="Deck profile geometry">
 <div class="profile-title"><h3>01 · {{locale==='vi'?'Hình học tôn Deck':'Deck geometry'}} / Sectional Properties</h3><small>PARAMETRIC · 1 PITCH × 3 VIEW</small></div>
 <div class="profile-grid">
  <div class="field-grid">
   <label v-for="[key,label,type] in fields" :key="key"><span>{{label}}</span>
    <input :type="type||'number'" :step="key==='meshMiscPercent'?'0.5':'any'" :value="profile[key]??''" @input="set(key,$event.target.value,type)" /></label>
  </div>
  <div class="profile-preview">
   <p class="preview-caption">{{profile.name||'DECK PROFILE'}} · {{locale==='vi'?'Mặt cắt ngang theo 3 bước sóng':'Transverse section across three pitches'}}</p>
   <svg v-if="geo.data" viewBox="0 0 700 255" role="img" :aria-label="'Cross-section of '+profile.name">
    <rect x="0" y="0" width="700" height="255" rx="8" fill="#f7fafc"/>
    <path :d="sketch.concrete" fill="#d5dee6" opacity=".85"/>
    <path :d="sketch.path" stroke="#1d5d83" stroke-width="3" fill="none" stroke-linejoin="round"/>
    <path d="M 40 205 H 660" stroke="#aebfce" stroke-dasharray="4 4"/>
    <line x1="40" y1="232" x2="247" y2="232" stroke="#385b78" stroke-width="1.2"/>
    <path d="M40 225V240 M247 225V240" stroke="#385b78"/>
    <text x="143" y="248" font-size="13" fill="#385b78" text-anchor="middle">sr = {{profile.pitchMm}} mm</text>
    <line x1="670" :y1="sketch.yp(profile.slabTotalDepthMm)" x2="670" y2="205" stroke="#385b78"/>
    <text x="663" y="110" font-size="12" fill="#385b78" text-anchor="end">tc={{profile.slabTotalDepthMm}}</text>
    <text x="44" y="22" font-size="12" fill="#486d89">CONCRETE</text>
    <text x="44" y="195" font-size="12" fill="#1d5d83">STEEL DECK · t={{profile.designThicknessMm}}</text>
   </svg>
   <p v-else class="invalid" role="alert">{{geo.error}}</p>
   <p class="profile-note">{{locale==='vi'?'Mặt cắt tôn giả thiết hình thang, góc sắc; không mô phỏng embossment, bán kính góc và chiều dày thực trên bản vẽ SVG.':'Idealized trapezoidal centerline. Embossments and corner radii not modeled.'}}</p>
   <div v-if="geo.data" class="properties">
    <h4>02 · Gross Sectional Properties / 1 m</h4>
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
    <p class="warning">GROSS ONLY · Effective cold-formed section, local buckling and composite design strengths remain REVIEW_REQUIRED.</p>
   </div>
  </div>
 </div>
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
</style>