<script setup>
import {computed,reactive} from 'vue'
import {aisiDeckEffectivePair} from '../deckslab/aisiDeckEffectiveWidth.js'
import {aisiDeckWebCrippling,deckSupportReactionEnvelope} from '../deckslab/aisiDeckWebCrippling.js'
import {sdiPrequalifiedPositiveMoment,sdiNegativeMomentTopRebar} from '../deckslab/sdiCompositeMoment.js'
const props=defineProps({
 stage:{type:String,required:true},geometry:{type:Object,default:null},
 profile:{type:Object,required:true},envelope:{type:Object,required:true},
 bearingWidthMm:{type:Number,default:150},
})
const form=reactive({
 FyMPa:275,nu:.3,insideRadiusMm:null,fastened:false,fastenerSpacingMm:null,
 connectionVerified:false,
 fcMPa:30,EcMPa:null,K:null,qualifiedK:false,qualifiedProfile:false,
 positiveSource:'',rebarFyMPa:420,barDiameterMm:10,
 barSpacingMm:200,topCoverMm:25,continuityVerified:false,
 developmentVerified:false,
})
const construction=computed(()=>props.stage==='construction')
const section=computed(()=>props.geometry?aisiDeckEffectivePair(props.geometry,props.profile,{
 FyMPa:form.FyMPa,EMPa:Number(props.profile.steelModulusMpa)||203000,nu:form.nu
}):{status:'REVIEW_REQUIRED'})
const reactions=computed(()=>deckSupportReactionEnvelope(props.envelope))
const webAngle=computed(()=>Math.atan2(Number(props.profile.deckDepthMm),
 (Number(props.profile.pitchMm)-Number(props.profile.topFlatMm)-Number(props.profile.bottomFlatMm))/2)*180/Math.PI)
const crippling=computed(()=>{
 if(!construction.value||!props.geometry||form.insideRadiusMm===null)return {status:'REVIEW_REQUIRED',reason:'Provide inside corner radius measured from the actual deck profile.'}
 const loads=reactions.value.supports||[]
 return {status:'COMPUTED',supports:loads.map(s=>{
  const result=aisiDeckWebCrippling({
   tMm:props.geometry.designThicknessMm,FyMPa:form.FyMPa,
   webFlatMm:props.geometry.segments[1].length,
   bearingMm:props.bearingWidthMm,insideRadiusMm:form.insideRadiusMm,
   webAngleDeg:webAngle.value,pitchMm:props.profile.pitchMm,
   loadCase:s.type==='END'?'EOF':'IOF',
   fastened:form.fastened,fastenerSpacingMm:form.fastenerSpacingMm,
   connectionVerified:form.connectionVerified
  })
  return {...s,result,ratio:result.status==='GEOMETRIC_G5_SCREEN'?
    Math.max(0,s.reactionKn)/result.availableKnPerM:null}
 })};
})
const positive=computed(()=>props.geometry?sdiPrequalifiedPositiveMoment(props.geometry,props.profile,{
 K:form.K,qualifiedK:form.qualifiedK,qualifiedProfile:form.qualifiedProfile,
 FyMPa:form.FyMPa,fcMPa:form.fcMPa,EcMPa:form.EcMPa||undefined,
 sourceReference:form.positiveSource
}):{status:'REVIEW_REQUIRED'})
const negative=computed(()=>sdiNegativeMomentTopRebar(props.profile,{
 fcMPa:form.fcMPa,rebarFyMPa:form.rebarFyMPa,
 barDiameterMm:form.barDiameterMm,barSpacingMm:form.barSpacingMm,
 topCoverMm:form.topCoverMm,continuityVerified:form.continuityVerified,
 developmentVerified:form.developmentVerified
}))
const g=computed(()=>props.envelope.governing||{})
const ratios=computed(()=>({
 positive:positive.value.availableKnMPerM>0?Math.max(0,g.value.Mmax?.value||0)/positive.value.availableKnMPerM:null,
 negative:negative.value.availableKnMPerM>0?Math.max(0,-(g.value.Mmin?.value||0))/negative.value.availableKnMPerM:null,
}))
const fmt=x=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(3):'—'
function num(key,value){form[key]=value===''?null:Number(value)}
</script>
<template>
 <section class="auto-strength">
  <h4>06.{{construction?'1':'2'}} · Automatic {{construction?'AISI Construction':'SDI Composite Service'}} Resistance Calculations</h4>
  <p class="intro">Automatic calculations use actual geometric and material inputs. Computed results are preliminary engineering checks until profile details, applicable code limit states, laboratory qualification and bearing/reinforcement conditions are confirmed.</p>
  <div class="inputs">
    <label>Deck steel F<sub>y</sub> (MPa)<input type="number" min="0" :value="form.FyMPa" @input="num('FyMPa',$event.target.value)"/></label>
    <template v-if="construction">
      <label>Poisson ratio ν<input type="number" min="0" max="0.49" step=".01" :value="form.nu" @input="num('nu',$event.target.value)"/></label>
      <label>Inside bend radius R (mm)<input type="number" min="0" step=".01" :value="form.insideRadiusMm??''" placeholder="Measured from profile" @input="num('insideRadiusMm',$event.target.value)"/></label>
      <label>Fastener spacing (mm)<input type="number" min="0" :value="form.fastenerSpacingMm??''" @input="num('fastenerSpacingMm',$event.target.value)"/></label>
      <label class="check"><input type="checkbox" v-model="form.fastened"/> Deck fastened to support</label>
      <label class="check"><input type="checkbox" v-model="form.connectionVerified"/> Fastening/connection verified</label>
    </template>
    <template v-else>
      <label>Concrete f'<sub>c</sub> (MPa)<input type="number" min="21" :value="form.fcMPa" @input="num('fcMPa',$event.target.value)"/></label>
      <label>Qualified embossment factor K (≤1)<input type="number" min="0" max="1" step=".001" :value="form.K??''" placeholder="From manufacturer SDI report" @input="num('K',$event.target.value)"/></label>
      <label class="check"><input type="checkbox" v-model="form.qualifiedK"/> K factor independently qualified</label>
      <label class="check"><input type="checkbox" v-model="form.qualifiedProfile"/> Exact embossment/profile verified</label>
      <label class="wide">Manufacturer / approved K source<input type="text" v-model="form.positiveSource" placeholder="Manufacturer, profile, edition, prequalification report"/></label>
      <label>Top rebar F<sub>y</sub> (MPa)<input type="number" min="0" :value="form.rebarFyMPa" @input="num('rebarFyMPa',$event.target.value)"/></label>
      <label>Bar diameter (mm)<input type="number" min="0" :value="form.barDiameterMm" @input="num('barDiameterMm',$event.target.value)"/></label>
      <label>Bar spacing (mm)<input type="number" min="0" :value="form.barSpacingMm" @input="num('barSpacingMm',$event.target.value)"/></label>
      <label>Top cover (mm)<input type="number" min="0" :value="form.topCoverMm" @input="num('topCoverMm',$event.target.value)"/></label>
      <label class="check"><input type="checkbox" v-model="form.continuityVerified"/> Negative-moment continuity and reinforcement path verified</label>
      <label class="check"><input type="checkbox" v-model="form.developmentVerified"/> Top reinforcement development/anchorage verified</label>
    </template>
  </div>
  <template v-if="construction">
    <h5>Automatic local effective section — AISI S100 Appendix 1</h5>
    <table><thead><tr><th>Property</th><th>Positive bending</th><th>Negative bending</th></tr></thead>
    <tbody><tr><td>Effective S (mm³/m)</td><td>{{fmt(section.positive?.effectiveSectionModulusMm3M)}}</td><td>{{fmt(section.negative?.effectiveSectionModulusMm3M)}}</td></tr>
      <tr><td>Effective I (mm⁴/m)</td><td>{{fmt(section.positive?.inertiaMm4M)}}</td><td>{{fmt(section.negative?.inertiaMm4M)}}</td></tr>
      <tr><td>Local-only φM (kN·m/m)</td><td>{{fmt(section.positive?.phiMlocalKnMPerM)}}</td><td>{{fmt(section.negative?.phiMlocalKnMPerM)}}</td></tr>
    </tbody></table>
    <p class="caution"><strong>{{section.status}}</strong> · Local effective width excludes full distortional/global/LTB strength, actual bent radii and profile-specific embossments. It cannot replace certified AISI flexural strengths automatically.</p>
    <h5>Support web crippling — AISI S100 G5 / Table G5-5</h5>
    <p class="intro">Uses reaction envelope from all implemented Construction combinations (not shear |V|). Bearing width is imported from 03 ({{fmt(bearingWidthMm)}} mm); end/inner supports use EOF/IOF, and the actual fastening condition controls the coefficients.</p>
    <table><thead><tr><th>Support</th><th>R<sub>u</sub> (kN/m)</th><th>φP<sub>n</sub> (kN/m)</th><th>D/C</th><th>Method status</th></tr></thead>
      <tbody><tr v-for="support in crippling.supports||[]" :key="support.support">
        <td>S{{support.support}} · {{support.type}}</td><td>{{fmt(support.reactionKn)}}</td><td>{{fmt(support.result.availableKnPerM)}}</td><td>{{fmt(support.ratio)}}</td><td>{{support.result.status}}</td>
      </tr></tbody></table>
    <p v-if="crippling.status!=='COMPUTED'" class="caution">{{crippling.reason}}</p>
  </template>
  <template v-else>
    <h5>Positive moment — SDI C-2017 Appendix 2 · K M<sub>y</sub></h5>
    <table><tbody>
      <tr><td>Cracked I<sub>cr</sub> (mm⁴/m)</td><td>{{fmt(positive.IcrMm4M)}}</td></tr>
      <tr><td>Cracked NA from top (mm)</td><td>{{fmt(positive.crackedNeutralAxisFromTopMm)}}</td></tr>
      <tr><td>φM<sub>n,+</sub> (kN·m/m)</td><td>{{fmt(positive.availableKnMPerM)}}</td></tr>
      <tr><td>Design M<sub>u,+</sub> / φM<sub>n,+</sub></td><td>{{fmt(ratios.positive)}}</td></tr>
    </tbody></table>
    <p class="caution">{{positive.status}} · {{positive.reason||positive.warning}}</p>
    <h5>Negative moment — ACI 318 · Rib-aware top reinforcing</h5>
    <table><tbody>
      <tr><td>A<sub>s</sub> (mm²/m)</td><td>{{fmt(negative.AsMm2M)}}</td></tr>
      <tr><td>Compression block a (mm)</td><td>{{fmt(negative.aMm)}}</td></tr>
      <tr><td>φM<sub>n,−</sub> (kN·m/m)</td><td>{{fmt(negative.availableKnMPerM)}}</td></tr>
      <tr><td>Design |M<sub>u,−</sub>| / φM<sub>n,−</sub></td><td>{{fmt(ratios.negative)}}</td></tr>
    </tbody></table>
    <p class="caution">{{negative.status}} · {{negative.reason||negative.warning}}</p>
  </template>
  <p class="caution"><strong>Final code compliance: REVIEW_REQUIRED.</strong> The full SDI construction concentrated-load case, construction chronology, support crippling/flexure interaction, composite longitudinal shear-bond, one-way shear, punching and service deflection must still be checked.</p>
 </section>
</template>
<style scoped>
.auto-strength{margin:18px 0;padding:17px;border:1px solid #b3d0df;border-radius:10px;background:#f8fbfd}
.auto-strength h4{font-size:18px;color:#1e4867;margin:0 0 10px}
.auto-strength h5{font-size:15px;margin:18px 0 10px;color:#315c7d}
.intro{font-size:13px;color:#526d80;line-height:1.65}
.inputs{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:15px 0}
.inputs label{display:flex;flex-direction:column;gap:5px;color:#45647b;font-size:13px}
.inputs input:not([type=checkbox]){width:100%;box-sizing:border-box;min-height:39px;padding:8px;border:1px solid #aec7d8;border-radius:6px;background:white;font-size:15px}
.inputs label.check{flex-direction:row;align-items:center;line-height:1.5}.inputs .wide{grid-column:1/-1}
.auto-strength table{width:100%;border-collapse:collapse;font-size:13px}
.auto-strength td,.auto-strength th{padding:10px 8px;border-bottom:1px solid #dae5ed;text-align:right}
.auto-strength td:first-child,.auto-strength th:first-child{text-align:left}
.caution{font-size:12px;color:#875f27;line-height:1.6;margin:10px 0}
</style>