<script setup>
import {computed,reactive,watch} from 'vue'
import {aisiDeckEffectivePair} from '../deckslab/aisiDeckEffectiveWidth.js'
import {aisiDeckWebCrippling,deckSupportReactionEnvelope} from '../deckslab/aisiDeckWebCrippling.js'
import {aisiG2UnstiffenedWebShear} from '../deckslab/aisiDeckShear.js'
import {aisiConstructionInteraction,aisiMomentWebCripplingInteraction} from '../deckslab/aisiConstructionInteractions.js'
import {parseRebarDesignation,aciSlabReinforcement,sdiServiceShearBond,aciOneWayShear,aciPunchingShear} from '../deckslab/sdiServiceLimitStates.js'
import {memberBending,slabStiffness,wetSag,serviceSag} from '../deckslab/deckStageChecks.js'
import {constructionResistanceCandidates,deckWebSpacingAtHoggingSupport} from '../deckslab/constructionResistanceCandidates.js'
import {DECK_PHI} from '../deckslab/lrfdResistanceFactors.js'
import DeckDecimalInput from './DeckDecimalInput.vue'
import DeckRebarIllustration from './DeckRebarIllustration.vue'
import {deckText} from '../deckslab/deckI18n.js'
import DeckQualifiedKReferenceTable from './DeckQualifiedKReferenceTable.vue'
import {compositeServiceFlexureSummary} from '../deckslab/compositeServiceDesign.js'
import {trialPositiveFlexure} from '../deckslab/sdiLowStrengthTrial.js'
import {CONCRETE_TCVN_OPTIONS,REBAR_TCVN_OPTIONS,concreteFromTcvn,mainTopRebar} from '../deckslab/serviceMaterialPresets.js'
const props=defineProps({
 stage:{type:String,required:true},geometry:{type:Object,default:null},
 profile:{type:Object,required:true},envelope:{type:Object,required:true},
 bearingWidthMm:{type:Number,default:150},
 spansM:{type:Array,default:()=>[2.5]},
 steelLoad:Number,wetLoad:Number,liveLoad:Number,
 nominalServiceLoadKnM2:{type:Number,default:0},
 locale:{type:String,default:'en'},
})
const emit=defineEmits(['report-update'])
const t=key=>deckText(props.locale,key)
const form=reactive({
 // All deck material / fastening inputs are now owned by Section 01.
 concreteClass:'B30',fcMPa:24,confirmedCylinderFcMPa:null,EcMPa:null,K:null,selectedReferenceId:'',qualifiedK:false,qualifiedProfile:false,
 positiveSource:'',topCoverMm:25,continuityVerified:false,
 developmentVerified:false,
 rebarGrade:'CB400',topBarDiameterMm:10,topBarSpacingMm:200,
 compositeMethod:'prequalified',
 supportContinuity:{},supportAnchorage:{},
 testedVtKnPerM:null,testSource:'',testedQualified:false,
 testedGeometryMatch:false,testedMaterialMatch:false,
 testedSpanMatch:false,testedAnchorageMatch:false,
 shearBondCapacity:null,shearBondSource:'',shearBondQualified:false,
 solidConcreteShearWidthMm:1000,solidConcreteWidthVerified:false,
 tensionSteelAtShearSectionVerified:false,lightweightLambda:1,
 effectiveDepthMm:null,verifiedEIknM2:null,deflectionRatio:240,
 punchingVuKn:null,punchingPerimeterMm:null,punchingBeta:1,punchingAlphaS:40,
 punchingPerimeterVerified:false,punchingLocationVerified:false,
 manualMember:false,memberSource:'',plus:{braced:false,f4Exempt:false,Fcre:null,Mcrd:null},
 minus:{braced:false,f4Exempt:false,Fcre:null,Mcrd:null},
 liveLimit:360,longLimit:240,sustained:0,xi:2,eiChoice:'cracked',
 flexureAvailablePositive:null,flexureAvailableNegative:null,shearAvailable:null,
 independentUnreinforcedWebsVerified:false,
 interiorCompressionFlangeBraced:false,
 globalFlexureVerified:false,localFlexureVerified:false,distortionalVerified:false,shearVerified:false,
 aisiB4Verified:false,
})
const construction=computed(()=>props.stage==='construction')
const steelFy=computed(()=>Number(props.profile.steelFyMPa))
const steelNu=computed(()=>Number(props.profile.steelPoissonRatio))
const webSpacing=computed(()=>deckWebSpacingAtHoggingSupport(props.profile))
const section=computed(()=>props.geometry?aisiDeckEffectivePair(props.geometry,props.profile,{
 FyMPa:steelFy.value,EMPa:Number(props.profile.steelModulusMpa)||203000,nu:steelNu.value
}):{status:'REVIEW_REQUIRED'})
const reactions=computed(()=>deckSupportReactionEnvelope(props.envelope))
const webAngle=computed(()=>Math.atan2(Number(props.profile.deckDepthMm),
 (Number(props.profile.pitchMm)-Number(props.profile.topFlatMm)-Number(props.profile.bottomFlatMm))/2)*180/Math.PI)
const crippling=computed(()=>{
 if(!construction.value||!props.geometry||props.profile.insideRadiusMm===null||props.profile.insideRadiusMm===undefined)return {status:'REVIEW_REQUIRED',reason:'Provide inside corner radius measured from the actual deck profile.'}
 const loads=reactions.value.supports||[]
 return {status:'COMPUTED',supports:loads.map(s=>{
  const result=aisiDeckWebCrippling({
   tMm:props.geometry.designThicknessMm,FyMPa:steelFy.value,
   webFlatMm:props.geometry.segments[1].length,
   bearingMm:props.bearingWidthMm,insideRadiusMm:Number(props.profile.insideRadiusMm),
   webAngleDeg:webAngle.value,pitchMm:props.profile.pitchMm,
   loadCase:s.type==='END'?'EOF':'IOF',
   fastened:props.profile.deckFastenedToSupport===true,fastenerSpacingMm:props.profile.fastenerSpacingMm,
   connectionVerified:props.profile.fasteningConnectionVerified===true
  })
  return {...s,result,ratio:result.status==='GEOMETRIC_G5_SCREEN'?
    Math.max(0,s.reactionKn)/result.availableKnPerM:null}
 })};
})
const concreteSelection=computed(()=>concreteFromTcvn(form.concreteClass,{confirmedFcMPa:form.confirmedCylinderFcMPa}))
const topRebar=computed(()=>mainTopRebar({diameterMm:form.topBarDiameterMm,spacingMm:form.topBarSpacingMm,grade:form.rebarGrade}))
const mainDesignation=computed(()=>topRebar.value.designation||'')
function updateConcreteGrade(code){form.concreteClass=code;form.confirmedCylinderFcMPa=null;form.fcMPa=concreteFromTcvn(code).fcMPa}
function updateConfirmedFc(value){form.confirmedCylinderFcMPa=value;form.fcMPa=concreteFromTcvn(form.concreteClass,{confirmedFcMPa:value}).fcMPa}
const mainBar=computed(()=>parseRebarDesignation(mainDesignation.value))
const rebarCheck=computed(()=>aciSlabReinforcement({designation:mainDesignation.value,
 slabDepthMm:Number(props.profile.slabTotalDepthMm),coverMm:form.topCoverMm,
 barFyMPa:topRebar.value.fyMPa}))
const g=computed(()=>props.envelope.governing||{})
const shearG2=computed(()=>construction.value&&props.geometry?aisiG2UnstiffenedWebShear({
 webFlatMm:props.geometry.segments[1].length,tMm:props.geometry.designThicknessMm,
 FyMPa:steelFy.value,EMPa:Number(props.profile.steelModulusMpa)||203000,
 nu:steelNu.value,pitchMm:Number(props.profile.pitchMm),
 aisib4Verified:form.aisiB4Verified
}):{status:'REVIEW_REQUIRED'})
const strengthCandidates=computed(()=>constructionResistanceCandidates(props.profile,section.value,shearG2.value))
const qualifiedLocalMoment=computed(()=>form.localFlexureVerified?strengthCandidates.value.nominalMinusKnMPerM:null)
watch(()=>JSON.stringify([props.spansM,props.profile,form.topBarDiameterMm,form.topBarSpacingMm,form.topCoverMm,form.rebarGrade]),()=>{
 form.supportContinuity={}
 form.supportAnchorage={}
},{flush:'sync'})
const member=computed(()=>{
 const plus=memberBending(props.geometry,props.profile,'positive',form.plus)
 const minus=memberBending(props.geometry,props.profile,'negative',form.minus)
 const phiMplus=form.manualMember?form.flexureAvailablePositive:plus.available
 const phiMminus=form.manualMember?form.flexureAvailableNegative:minus.available
 const ready=form.globalFlexureVerified&&form.localFlexureVerified&&form.distortionalVerified&&
  !!form.memberSource.trim()&&[phiMplus,phiMminus].every(v=>Number.isFinite(v)&&v>0)
 return {plus,minus,ready,phiMplus:ready?phiMplus:null,phiMminus:ready?phiMminus:null}
})
watch(()=>JSON.stringify([props.profile,props.spansM,props.bearingWidthMm,form.plus,form.minus,
 form.manualMember,form.memberSource,form.flexureAvailablePositive,form.flexureAvailableNegative]),()=>{
 form.globalFlexureVerified=form.localFlexureVerified=form.distortionalVerified=false
 form.shearVerified=form.aisiB4Verified=false
},{flush:'sync'})
watch(()=>JSON.stringify([props.profile,props.spansM,props.bearingWidthMm,form.concreteClass,
 form.confirmedCylinderFcMPa,form.EcMPa,form.K,form.positiveSource,form.compositeMethod,form.testSource,form.testedVtKnPerM]),()=>{
 form.qualifiedProfile=form.qualifiedK=form.testedQualified=false
 form.testedGeometryMatch=form.testedMaterialMatch=form.testedSpanMatch=form.testedAnchorageMatch=false
},{flush:'sync'})
const interaction=computed(()=>construction.value?aisiConstructionInteraction({
 envelope:props.envelope,
 momentPlusAvailable:member.value.phiMplus,
 momentMinusAvailable:member.value.phiMminus,
 shearAvailable:form.shearAvailable||shearG2.value.availableKnPerM,
 globalFlexureVerified:form.globalFlexureVerified,localFlexureVerified:form.localFlexureVerified,
 distortionalVerified:form.distortionalVerified,shearVerified:form.shearVerified
}):null)
const webMomentInteraction=computed(()=>construction.value?aisiMomentWebCripplingInteraction({
 envelope:props.envelope,
 webResistanceBySupport:crippling.value.supports?.map(x=>({
  PnPerWebN:x.result?.PnPerWebN,phi:x.result?.coefficientSet?.phi
 })),
 nominalLocalMomentKnMPerM:qualifiedLocalMoment.value,
 websPerM:2*1000/Number(props.profile.pitchMm),
 independentUnreinforcedWebsVerified:form.independentUnreinforcedWebsVerified,
 interiorCompressionFlangeBraced:form.interiorCompressionFlangeBraced,
 adjacentWebSpacingMm:webSpacing.value.spacingMm
}):null)
const depth=computed(()=>form.effectiveDepthMm||Number(props.profile.slabTotalDepthMm)-form.topCoverMm-(mainBar.value.diameterMm||10)/2)
const serviceShear=computed(()=>construction.value?null:aciOneWayShear({
 fcMPa:form.fcMPa,depthMm:depth.value,AsMm2M:mainBar.value.AsMm2M,
 sectionWidthMm:form.solidConcreteShearWidthMm,
 lightweightLambda:form.lightweightLambda,
 solidConcreteWidthVerified:form.solidConcreteWidthVerified && form.tensionSteelAtShearSectionVerified,
 VuKnPerM:Math.abs(g.value.Vabs?.value||0)
}))
const bond=computed(()=>construction.value?null:sdiServiceShearBond({
 source:form.shearBondSource,qualified:form.shearBondQualified,
 qualifiedCapacityKnPerM:form.shearBondCapacity,
 VuKnPerM:Math.abs(g.value.Vabs?.value||0)
}))
const punching=computed(()=>construction.value?null:aciPunchingShear({
 fcMPa:form.fcMPa,depthMm:depth.value,perimeterMm:form.punchingPerimeterMm,
 vuKn:form.punchingVuKn,beta:form.punchingBeta,alphaS:form.punchingAlphaS,
 criticalPerimeterVerified:form.punchingPerimeterVerified,
 loadLocationVerified:form.punchingLocationVerified,
 lightweightLambda:form.lightweightLambda
}))
const stiffness=computed(()=>slabStiffness(props.geometry,props.profile,form.fcMPa,form.EcMPa??undefined))
const sag=computed(()=>{
 const spans=props.spansM
 if(construction.value){
  const I=Math.min(section.value.positive?.inertiaMm4M,section.value.negative?.inertiaMm4M)
  return wetSag({spans,EI:I*Number(props.profile.steelModulusMpa)/1e9,bearing:props.bearingWidthMm,
   fixed:props.steelLoad,wetLoad:props.wetLoad,gamma:Number(props.profile.concreteUnitWeightKnM3)})
 }
 const EI=form.eiChoice==='manual'?form.verifiedEIknM2:
  form.eiChoice==='mean'?stiffness.value.meanEI:stiffness.value.crackedEI
 return serviceSag({spans,EI,dead:props.nominalServiceLoadKnM2-props.liveLoad,live:props.liveLoad,
  liveLimit:form.liveLimit,totalLimit:form.deflectionRatio,longLimit:form.longLimit,
  sustained:form.sustained,xi:form.xi})
})
const interiorSupportIds=computed(()=>Array.from({length:Math.max(0,props.spansM.length-1)},(_,i)=>String(i+2)))
const serviceDesign=computed(()=>construction.value?null:compositeServiceFlexureSummary({
 envelope:props.envelope,geometry:props.geometry,profile:props.profile,
 method:form.compositeMethod,
 input:{
  confirmedConcrete:form.confirmedCylinderFcMPa>0&&form.confirmedCylinderFcMPa===form.fcMPa,
  fcMPa:form.fcMPa,FyMPa:steelFy.value,
  EcMPa:form.EcMPa||undefined,K:form.K,
  qualifiedK:form.qualifiedK,qualifiedProfile:form.qualifiedProfile,
  sourceReference:form.compositeMethod==='prequalified'?form.positiveSource:form.testSource,
  testedVtKnPerM:form.testedVtKnPerM,
  qualified:form.testedQualified,matchingGeometry:form.testedGeometryMatch,
  matchingMaterial:form.testedMaterialMatch,
  matchingShearSpan:form.testedSpanMatch,
  matchingAnchorage:form.testedAnchorageMatch
 },
 designationBySupport:Object.fromEntries(interiorSupportIds.value.map(key=>[key,mainDesignation.value])),
 continuityBySupport:form.supportContinuity,
 anchorageBySupport:form.supportAnchorage,
 topCoverMm:form.topCoverMm,rebarFyMPa:topRebar.value.fyMPa
}))
const positiveTrial=computed(()=>construction.value?null:trialPositiveFlexure({
 geometry:props.geometry,profile:props.profile,fcMPa:form.fcMPa,
 FyMPa:steelFy.value,K:form.K,
 demandKnMPerM:props.envelope?.governing?.Mmax?.value,
 confirmedConcrete:form.confirmedCylinderFcMPa!==null,
 qualifiedK:serviceDesign.value?.positiveStrength?.method==='prequalified',qualifiedProfile:form.qualifiedProfile,
 sourceReference:form.positiveSource
}))
function useKReference(row){
 // Published K is NOT proof that today's H50W1000 or edited profile has
 // the identical embossments and flange/web details. Reset verification.
 form.K=row.K
 form.selectedReferenceId=row.id
 form.qualifiedK=false
 form.qualifiedProfile=false
 form.positiveSource=`${row.manufacturer} ${row.name}; ${row.sourceSection}; ${row.source} (historical reference only)`
 form.compositeMethod='prequalified'
}
// The single upper reinforcement schedule applies to every internal support.
 // Each support still has independent continuity and anchorage confirmation.
const report=computed(()=>{
 if(construction.value){
  const shearAvailable=form.shearAvailable||shearG2.value.availableKnPerM
  const m=member.value
  return {flexureQualified:m.ready,phiMplus:m.phiMplus,phiMminus:m.phiMminus,
   member:form.manualMember?null:m,sag:sag.value,sagNote:'Minimum EWM I at Fy. Review pour sequence and temporary support.',
   shearQualified:form.shearVerified && (form.shearAvailable>0 || shearG2.value.status==='QUALIFIED_G2_SCREEN'),
   phiV:shearAvailable,crippling:crippling.value,h2:interaction.value,h3:webMomentInteraction.value,
   reviewInputs:{steelFyMPa:steelFy.value,aisiB4Verified:form.aisiB4Verified,
    globalFlexureVerified:form.globalFlexureVerified,localFlexureVerified:form.localFlexureVerified,
    distortionalVerified:form.distortionalVerified,shearVerified:form.shearVerified,
    fasteningVerified:props.profile.fasteningConnectionVerified===true,
    effectivePositive:section.value?.positive?.phiMlocalKnMPerM??null,
    effectiveNegative:section.value?.negative?.phiMlocalKnMPerM??null}}

 }
 const design=serviceDesign.value;
 const negativeBySupport=Object.fromEntries((design?.negatives?.supports||[])
   .filter(x=>x.status==='SECTION_SCREEN'&&Number.isFinite(x.phiMnKnMPerM)&&x.phiMnKnMPerM>0)
   .map(x=>[String(x.support),x.phiMnKnMPerM]));
 return {composite:design,positiveTrial:positiveTrial.value,oneWay:serviceShear.value,
   punching:punching.value,sag:sag.value,sagNote:form.eiChoice+' EI · composite action and load history require verification',
   phiMplus:design?.positiveStrength?.phiMomentKnMPerM??null,
   phiMminus:null,phiV:serviceShear.value?.availableKnPerM??null,
   positiveQualified:design?.positiveStrength?.status==='RESISTANCE_AVAILABLE',
   negativeQualified:Object.keys(negativeBySupport).length>0,negativeBySupport,
   flexureQualified:false,shearQualified:serviceShear.value?.status==='GEOMETRY_VERIFIED_SCREEN',
   toppingMm:Number(props.profile.slabTotalDepthMm)-Number(props.profile.deckDepthMm),
   toppingVerified:Number(props.profile.slabTotalDepthMm)-Number(props.profile.deckDepthMm)>=50,
   reviewInputs:{K:form.K,profileQualified:form.qualifiedProfile,KQualified:form.qualifiedK,
    KSource:form.positiveSource,concreteClass:form.concreteClass,
    cylinderVerified:form.confirmedCylinderFcMPa!==null,
    rebarDesignation:mainDesignation.value,topRebarFyMPa:topRebar.value.fyMPa,
    supportContinuity:Object.values(form.supportContinuity).filter(Boolean).length,
    supportAnchorage:Object.values(form.supportAnchorage).filter(Boolean).length,
    expectedInteriorSupports:interiorSupportIds.value.length,
    effectiveEIProvided:Number.isFinite(form.verifiedEIknM2)&&form.verifiedEIknM2>0}}

})
watch(report,value=>emit('report-update',props.stage,value),{immediate:true,deep:true})
const fmt=x=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(3):'—'
function num(key,value){form[key]=value===''?null:Number(value)}
</script>
<template>
 <section class="auto-strength">
  <h4>06.{{construction?'1':'2'}} · Automatic {{construction?'AISI Construction':'SDI Composite Service'}} Resistance Calculations</h4>
  <p class="intro"><strong>LRFD resistance factors (φ), not load factors:</strong>
  <template v-if="construction">AISI bending φb = {{DECK_PHI.aisiNonBoxFlexure.toFixed(3)}}, G2 shear φv = {{DECK_PHI.aisiShearUnstiffened.toFixed(3)}} (qualified scope); G5 web crippling uses case-specific φ from Table G5-5.</template>
    <template v-else>SDI prequalified positive flexure φs = {{DECK_PHI.sdiPrequalifiedCompositeFlexure.toFixed(3)}}; ACI tension-controlled flexure φ = {{DECK_PHI.aciTensionControlledFlexure.toFixed(3)}}; ACI shear/punching φ = {{DECK_PHI.aciConcreteShear.toFixed(3)}}.</template>
  </p>
  <p class="intro">Automatic calculations use actual geometric and material inputs. Computed results are preliminary engineering checks until profile details, applicable code limit states, laboratory qualification and bearing/reinforcement conditions are confirmed.</p>
  <section v-if="!construction" id="deckslab-service-materials" class="service-material-card">
    <h5>06.2.0 · {{t('mat')}} &amp; {{t('upper')}}</h5>
    <div class="service-material-layout">
      <div class="service-material-fields">
    <h6>A · {{t('mat')}}</h6>
    <div class="inputs">
      <label>TCVN concrete strength class
        <select :value="form.concreteClass" @change="updateConcreteGrade($event.target.value)">
          <option v-for="c in CONCRETE_TCVN_OPTIONS" :key="c.code" :value="c.code">{{c.code}} · cube {{fmt(c.cubeMpa)}} MPa</option>
        </select>
      </label>
      <label>Estimated ACI cylinder f'<sub>c</sub> (MPa)
        <input type="text" readonly :value="fmt(form.fcMPa)" aria-label="Estimated or confirmed ACI cylinder concrete strength"/>
      </label>
      <label>Project-verified cylinder f'<sub>c</sub> (MPa), optional
        <DeckDecimalInput :model-value="form.confirmedCylinderFcMPa" field-label="Project confirmed cylinder strength"
          :min="1e-9" @update:model-value="updateConfirmedFc" placeholder="Unconfirmed" />
      </label>
    </div>
    <h6>B · {{t('rebars')}}</h6>
    <div class="inputs">
      <label>Main upper rebar grade
        <select v-model="form.rebarGrade">
          <option v-for="r in REBAR_TCVN_OPTIONS" :key="r.code" :value="r.code">{{r.code}} — Fy {{r.fyMPa}} MPa</option>
        </select>
      </label>
      <label>Main top rebar diameter D (mm)
        <DeckDecimalInput :model-value="form.topBarDiameterMm" field-label="Main top steel diameter mm"
          :min="1e-9" :required="true" @update:model-value="form.topBarDiameterMm=$event" />
      </label>
      <label>Main top rebar spacing (mm)
        <DeckDecimalInput :model-value="form.topBarSpacingMm" field-label="Main top steel spacing mm"
          :min="1e-9" :required="true" @update:model-value="form.topBarSpacingMm=$event" />
      </label>
      <label>Top concrete cover (mm)
        <DeckDecimalInput :model-value="form.topCoverMm" field-label="Top concrete cover mm"
          :min="0" :required="true" @update:model-value="form.topCoverMm=$event" />
      </label>
      <div class="resistance-readout">
        <small>Main top reinforcement (negative bending)</small>
        <strong>{{mainDesignation||'—'}} · A<sub>s</sub> = {{fmt(topRebar.AsMm2M)}} mm²/m</strong>
      </div>
    </div>
      </div>
      <DeckRebarIllustration :locale="locale" :diameter="form.topBarDiameterMm"
        :spacing="form.topBarSpacingMm" :cover="form.topCoverMm"
        :depth="Number(profile.slabTotalDepthMm)" :rib-depth="Number(profile.deckDepthMm)" />
    </div>
    <p class="service-rebar-scope">{{t('topNotice')}}</p>
    <details class="cylinder-explanation">
      <summary>{{t('useConfirmed')}}</summary>
      <p>{{t('confirmedNote')}}</p>
    </details>
    <p class="caution">Concrete B class denotes a cube-based TCVN classification. f'<sub>c</sub> = 0.8 × B is a preliminary approximation, <strong>not an automatically certified ACI cylinder strength</strong>. {{concreteSelection.status}}. B20/B22.5 are below the SDI C-2017 21 MPa minimum; an isolated non-code trial calculation is available below, never a final PASS.</p>
    <p class="intro">Only the primary top layer in the deck span direction is entered here for negative moments over internal supports. Transverse distribution, shrinkage/temperature steel, bottom supplemental steel, cover, development and detailing need separate verification.</p>
  </section>
  <DeckQualifiedKReferenceTable v-if="!construction" :current-profile="profile"
    :selected-reference-id="form.selectedReferenceId" @select-k-reference="useKReference" />
  <div class="inputs">
    <div class="profile-source"><strong>Steel Deck data from Section 01</strong> · Fy = {{fmt(steelFy)}} MPa · ν = {{fmt(steelNu)}}.
      <span v-if="construction"> R = {{fmt(profile.insideRadiusMm)}} mm · fastener spacing = {{fmt(profile.fastenerSpacingMm)}} mm · fastened = {{profile.deckFastenedToSupport?'Yes':'No'}} · verified = {{profile.fasteningConnectionVerified?'Yes':'No'}}.</span>
      <span> Change these values in Steel Deck above.</span>
    </div>
    <template v-if="!construction">
      <label>Qualified embossment factor K (≤1) / Hệ số gân dập K
        <DeckDecimalInput :model-value="form.K" field-label="K" :min="1e-9" :max="1.000000001" @update:model-value="form.K=$event" />
      </label>
      <label class="check"><input type="checkbox" v-model="form.qualifiedK"/> K factor independently qualified / K có chứng nhận độc lập</label>
      <label class="check"><input type="checkbox" v-model="form.qualifiedProfile"/> Exact embossment/profile verified / Đã đối chiếu đúng profile và gân dập</label>
      <label class="wide">Manufacturer / approved K source / Hồ sơ nguồn K<input type="text" v-model="form.positiveSource" placeholder="Manufacturer, exact profile, thickness, approval/test report"/></label>
      <div class="wide k-guidance"><strong>How to enter K correctly / Cách nhập K đúng</strong><p>Use K only from manufacturer/SDI qualification for the <strong>same deck embossment, profile and base-steel thickness</strong>. Record manufacturer, exact model, report, revision and applicable material range. Check both verification boxes only after independently checking evidence. Without evidence, leave them unchecked; the resistance remains REVIEW_REQUIRED. Do not assume K=1.000 or copy K from an unrelated deck.</p><p><strong>Thử nghiệm:</strong> Có thể nhập giá trị K để lưu và đối chiếu, nhưng không đánh dấu Verified khi chưa có báo cáo. Không tự suy K từ Fy=350 MPa, chiều dày 1.15 mm hoặc chiều cao sóng 50 mm.</p></div>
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
    <h5>AISI G2 · Unstiffened web shear buckling</h5>
    <label class="check"><input type="checkbox" v-model="form.aisiB4Verified"/> Verify AISI B4 applicability for this exact unperforated deck profile and φv=0.95</label>
    <table><tbody><tr><td>Shear slenderness λv</td><td>{{fmt(shearG2.lambdaV)}}</td></tr>
      <tr><td>G2 φVn (kN/m)</td><td>{{fmt(shearG2.availableKnPerM)}}</td></tr>
      <tr><td>G2 demand |Vu|/φVn</td><td>{{fmt(shearG2.availableKnPerM>0?Math.abs(g.Vabs?.value||0)/shearG2.availableKnPerM:null)}}</td></tr>
      <tr><td>Qualification</td><td>{{shearG2.status}}</td></tr></tbody></table>
    <h5>F2 / F3 / F4 · Member flexure / Sức kháng uốn</h5>
    <label class="check"><input type="checkbox" v-model="form.manualMember"/> Use independently verified manual strengths below</label>
    <div v-if="!form.manualMember" class="inputs">
      <div v-for="sign in ['plus','minus']" :key="sign">
       <strong>{{sign==='plus'?'M+':'M−'}} · 1 m strip</strong>
       <label class="check"><input type="checkbox" v-model="form[sign].braced"/> Continuous restraint verified (Fn = Fy)</label>
       <label v-if="!form[sign].braced">Fcre (MPa)<DeckDecimalInput :model-value="form[sign].Fcre" field-label="Fcre" :min="1e-9" @update:model-value="form[sign].Fcre=$event"/></label>
       <label class="check"><input type="checkbox" v-model="form[sign].f4Exempt"/> F4 exclusion documented</label>
       <label v-if="!form[sign].f4Exempt">Mcrd (kN·m/m)<DeckDecimalInput :model-value="form[sign].Mcrd" field-label="Mcrd" :min="1e-9" @update:model-value="form[sign].Mcrd=$event"/></label>
       <p>Mn F2 / F3 / F4 (kN·m/m) · {{fmt(member[sign].F2)}} / {{fmt(member[sign].F3)}} / {{fmt(member[sign].F4)}}</p>
       <strong>φMn = {{fmt(member[sign].available)}} · {{member[sign].mode||member[sign].reason}}</strong>
      </div>
    </div>
    <label>Restraint and buckling evidence / Hồ sơ kiểm chứng<input type="text" v-model="form.memberSource"/></label>
    <h5>C09–C10 · Wet placement / Võng thi công</h5>
    <p>EI = {{fmt(sag.C09?.EI)}} kN·m² · min(Ieff+, Ieff−) at Fy · min(clear L/180, 19 mm)</p>
    <p>Wet Δ = {{fmt(sag.C09?.governing?.peakMm)}} mm · Level pour Δ = {{fmt(sag.C10?.governing?.peakMm)}} mm · additional concrete = {{fmt(sag.C10?.extra)}} kN/m²</p>
    <p class="caution">All spans loaded with deck and wet concrete. Peak depth applied uniformly for ponding sensitivity only. Check actual pouring sequence and shoring. {{sag.C10?.reason}}</p>
    <h5>AISI H2 · Concurrent bending and shear, global stability gate</h5>
    <p class="intro">Local F3 estimates and AISI G2 shear are computed above. H2 stays REVIEW_REQUIRED until full-member F2/F3/F4/G2 strengths are qualified.</p>
    <div class="inputs">
      <div class="resistance-readout"><small>Local-only φM+ candidate (kN·m/m)</small><strong>{{fmt(strengthCandidates.localPhiPlusKnMPerM)}}</strong></div>
      <div class="resistance-readout"><small>Local-only φM− candidate (kN·m/m)</small><strong>{{fmt(strengthCandidates.localPhiMinusKnMPerM)}}</strong></div>
      <div class="resistance-readout"><small>AISI G2 qualified φV candidate (kN/m)</small><strong>{{fmt(strengthCandidates.qualifiedG2ShearKnPerM)}}</strong></div>
      <details class="verified-resistance-details">
        <summary>Advanced · Verified full-member LRFD strengths for H2</summary>
        <p class="caution">These are <strong>capacities</strong> established independently for F2/F3/F4, NOT Mu/Vu demands from the section 05 envelope.</p>
        <div class="inputs">
          <label v-if="form.manualMember">Qualified φMn+ (kN·m/m)<DeckDecimalInput :model-value="form.flexureAvailablePositive" field-label="flexureAvailablePositive" :min="1e-9" @update:model-value="form.flexureAvailablePositive=$event" /></label>
          <label v-if="form.manualMember">Qualified φMn− (kN·m/m)<DeckDecimalInput :model-value="form.flexureAvailableNegative" field-label="flexureAvailableNegative" :min="1e-9" @update:model-value="form.flexureAvailableNegative=$event" /></label>
          <label>Qualified φVn override (kN/m)<DeckDecimalInput :model-value="form.shearAvailable" field-label="shearAvailable" :min="1e-9" @update:model-value="form.shearAvailable=$event" /></label>
        </div>
      </details>
      <label class="check"><input type="checkbox" v-model="form.localFlexureVerified"/> AISI F3 local flexure verified</label>
      <label class="check"><input type="checkbox" v-model="form.globalFlexureVerified"/> AISI F2 global/LTB verified</label>
      <label class="check"><input type="checkbox" v-model="form.distortionalVerified"/> AISI F4 distortional verified</label>
      <label class="check"><input type="checkbox" v-model="form.shearVerified"/> AISI G2 shear verified</label>
    </div>
    <table><tbody><tr><td>Governing H2 interaction</td><td>{{fmt(interaction?.governing?.ratio)}}</td></tr>
    <tr><td>Governing combo / span / x</td><td>{{interaction?.governing?.comboId||'—'}} · {{interaction?.governing?.span||'—'}} / {{fmt(interaction?.governing?.xM)}} m</td></tr>
    <tr><td>AISI H2 status</td><td>{{interaction?.status}}</td></tr>
    <tr><td>AISI H3 moment + web crippling</td><td>{{webMomentInteraction?.status}} · {{webMomentInteraction?.reason||fmt(webMomentInteraction?.governing?.ratio)}}</td></tr></tbody></table>
    <h5>AISI H3 · Support bending–web crippling interaction</h5>
    <div class="inputs">
      <div class="resistance-readout"><small>Nominal local M<sub>nlo</sub> (kN·m/m) · F3 EWM</small>
        <strong>{{fmt(strengthCandidates.nominalMinusKnMPerM)}}</strong>
        <span>Automatic Fy × Seff,−. Only available for H3 after F3 strength verification.</span>
      </div>
      <div class="resistance-readout"><small>Adjacent compression-flange web spacing (mm)</small>
        <strong>{{fmt(webSpacing.spacingMm)}}</strong>
        <span>Derived from bottom flat width wb. Verify deck orientation and restraints for H3 exception.</span>
      </div>
      <label class="check"><input type="checkbox" v-model="form.independentUnreinforcedWebsVerified"/> Individual unreinforced webs and connections verified</label>
      <label class="check"><input type="checkbox" v-model="form.interiorCompressionFlangeBraced"/> Interior negative-moment compression flange restraint verified (H3 exception)</label>
    </div>
    <table><thead><tr><th>Support</th><th>Governing combo</th><th>H3 ratio</th><th>Exception</th></tr></thead>
      <tbody><tr v-for="r in webMomentInteraction?.results||[]" :key="r.support">
      <td>S{{r.support}}</td><td>{{r.comboId}}</td><td>{{fmt(r.ratio)}}</td><td>{{r.exemptFromH3?'Verified interior exception':'Interaction required'}}</td>
      </tr></tbody></table>
    <p class="caution">AISI H3-1 applies to the verified independent-web idealization. The deck interior-support exception is NOT automatic. Construction concentrated loading remains deferred.</p>
  </template>
  <template v-else>
    <h5>06.2.1 · Composite Positive Flexure &amp; Longitudinal Shear Bond — SDI C-2017</h5>
    <p class="intro">Select exactly one qualified method. Appendix 2 K·M<sub>y</sub> and Appendix 3 tested shear bond are alternative methods; their strengths are never added together.</p>
    <div class="inputs">
      <label class="wide">Composite positive bending method
        <select v-model="form.compositeMethod">
          <option value="prequalified">Appendix 2 · Prequalified K × My</option>
          <option value="testedShearBond">Appendix 3 · Tested shear bond Vt + My</option>
        </select>
      </label>
    </div>
    <div v-if="form.compositeMethod==='testedShearBond'" class="inputs">
      <label>Tested nominal V<sub>t</sub> (kN/m)<DeckDecimalInput :model-value="form.testedVtKnPerM" field-label="testedVtKnPerM" :min="1e-9" @update:model-value="form.testedVtKnPerM=$event" /></label>
      <label class="wide">SDI T-CD test report, profile and specimen reference<input type="text" v-model="form.testSource" placeholder="Lab/report number, profile, thickness, tested spans"/></label>
      <label class="check"><input type="checkbox" v-model="form.testedQualified"/> Full-scale T-CD resistance independently qualified</label>
      <label class="check"><input type="checkbox" v-model="form.testedGeometryMatch"/> Deck embossment/profile and base thickness match test</label>
      <label class="check"><input type="checkbox" v-model="form.testedMaterialMatch"/> Material and concrete match test qualification</label>
      <label class="check"><input type="checkbox" v-model="form.testedSpanMatch"/> Shear span, loading pattern and continuous support conditions match</label>
      <label class="check"><input type="checkbox" v-model="form.testedAnchorageMatch"/> End anchorage and support detailing match test</label>
    </div>
    <table>
      <tbody>
        <tr><td>Section classification · A2/A3</td><td>{{serviceDesign.positiveStrength?.classification?.classification||'—'}} · {{serviceDesign.positiveStrength?.classification?.status||'—'}}</td></tr>
        <tr><td>Positive bending M<sub>u,+</sub> (kN·m/m)</td><td>{{fmt(serviceDesign.comparisons?.[0]?.demand)}}</td></tr>
        <tr><td>Available φM<sub>n,+</sub> (kN·m/m)</td><td>{{fmt(serviceDesign.positiveStrength?.phiMomentKnMPerM)}}</td></tr>
        <tr><td>Positive bending D/C</td><td>{{fmt(serviceDesign.comparisons?.[0]?.ratio)}} · {{serviceDesign.comparisons?.[0]?.status||'REVIEW_REQUIRED'}}</td></tr>
        <template v-if="form.compositeMethod==='testedShearBond'">
          <tr><td>Tested shear bond φV<sub>t</sub> (kN/m)</td><td>{{fmt(serviceDesign.positiveStrength?.bond?.availableKnPerM)}}</td></tr>
          <tr><td>Shear bond D/C (factored shear envelope)</td><td>{{fmt(serviceDesign.comparisons?.[1]?.ratio)}} · {{serviceDesign.comparisons?.[1]?.status||'REVIEW_REQUIRED'}}</td></tr>
        </template>
      </tbody>
    </table>
    <p class="caution">{{serviceDesign.positiveStrength?.status||'REVIEW_REQUIRED'}} · {{serviceDesign.positiveStrength?.reason||serviceDesign.positiveStrength?.warning||'Profile-specific qualification required.'}}</p>
    <section class="low-strength-trial">
      <h5>06.2.1T · Positive Flexure Trial / Tính thử Moment dương (B20 / B22.5)</h5>
      <p class="intro">Independent numerical preview using entered f'<sub>c</sub> (including 16 or 18 MPa), selected K and original LRFD M<sub>u,+</sub>. This NEVER changes concrete to 21 MPa and NEVER bypasses ANSI/SDI C-2017 §2.1.D.2. K must be entered explicitly; an unverified K is not an approved strength.</p>
      <table><tbody>
        <tr><td>Concrete trial f'<sub>c</sub> (MPa)</td><td>{{fmt(positiveTrial?.fcMPa)}}</td></tr>
        <tr><td>Trial K (entered, not necessarily qualified)</td><td>{{fmt(positiveTrial?.K)}}</td></tr>
        <tr><td>Factored positive moment M<sub>u,+</sub> (kN·m/m)</td><td>{{fmt(positiveTrial?.demandKnMPerM)}}</td></tr>
        <tr><td>Trial φK M<sub>y</sub> (kN·m/m)</td><td>{{fmt(positiveTrial?.trialPhiMnKnMPerM)}}</td></tr>
        <tr><td><strong>Trial D/C — NON-CODE PREVIEW</strong></td><td><strong>{{fmt(positiveTrial?.trialRatio)}}</strong> · {{positiveTrial?.status||'INPUT_REQUIRED'}}</td></tr>
      </tbody></table>
      <p class="caution">{{positiveTrial?.reason}} The value is excluded from certified Strength D/C, Final Summary PASS and qualified position D/C map.</p>
    </section>
    <h5>06.2.2 · Negative Moment — Top Reinforcement at Each Interior Support</h5>
    <p class="intro">Governing negative moments are found separately for every support from all service LRFD patterns. No reinforcement continuity or anchorage is assumed.</p>
    <p v-if="interiorSupportIds.length" class="intro">Single upper reinforcing schedule <strong>{{mainDesignation}}</strong> applies to all internal supports; verify continuity and development separately at each support.</p>
    <div v-if="!interiorSupportIds.length" class="intro">Simple-span deck: no interior negative support to design.</div>
    <div v-for="key in interiorSupportIds" :key="'support-'+key" class="support-design-card">
      <h5>Interior Support S{{key}} · LRFD governing hogging</h5>
      <div class="inputs">
        <div class="resistance-readout"><small>Top reinforcement from 06.2.0</small><strong>{{mainDesignation}} · Fy = {{fmt(topRebar.fyMPa)}} MPa</strong></div>
        <label class="check"><input type="checkbox" v-model="form.supportContinuity[key]"/> Reinforcement passes across support with required continuity</label>
        <label class="check"><input type="checkbox" v-model="form.supportAnchorage[key]"/> Anchorage/development independently verified</label>
      </div>
      <div v-for="r in (serviceDesign.negatives?.supports||[]).filter(v=>String(v.support)===key)" :key="'result-'+key">
        <table><tbody>
        <tr><td>Governing LRFD combination</td><td>{{r.comboId}} · {{r.caseId}}</td></tr>
        <tr><td>Negative M<sub>u</sub> (kN·m/m)</td><td>{{fmt(r.MuKnMPerM)}}</td></tr>
        <tr><td>Top reinforcement A<sub>s</sub> (mm²/m)</td><td>{{fmt(r.AsMm2M)}}</td></tr>
        <tr><td>Available φM<sub>n,-</sub> (kN·m/m)</td><td>{{fmt(r.phiMnKnMPerM)}}</td></tr>
        <tr><td>Negative moment D/C</td><td>{{fmt(r.ratio)}} · {{r.status}}</td></tr>
        </tbody></table>
        <p v-if="r.status==='REVIEW_REQUIRED'" class="caution">{{r.reason}}</p>
      </div>
    </div>
    <h5>06.2.3 · Flexural / Shear-Bond Subset Summary</h5>
    <table><thead><tr><th>Limit state</th><th>D/C</th><th>Status</th></tr></thead>
      <tbody><tr v-for="r in serviceDesign.comparisons||[]" :key="r.id"><td>{{r.id}}</td><td>{{fmt(r.ratio)}}</td><td>{{r.status}}</td></tr></tbody></table>
    <p class="intro"><strong>Governing screened D/C:</strong> {{fmt(serviceDesign.governing?.ratio)}} · {{serviceDesign.governing?.id||'—'}} · {{serviceDesign.status}}</p>
    <p class="caution">Not a final design PASS. Service shear, punching where applicable, deflection, ACI reinforcement detailing and full load-pattern/code qualification remain separate checks.</p>
    <h5>ACI 318 · Main reinforcement and minimum slab steel</h5>
    <table><tbody><tr><td>Main steel designation</td><td>{{mainBar.normalized||mainDesignation}} · {{mainBar.status}}</td></tr>
    <tr><td>As provided (mm²/m)</td><td>{{fmt(mainBar.AsMm2M)}}</td></tr>
    <tr><td>Temperature/shrinkage As,min (mm²/m)</td><td>{{fmt(rebarCheck.requiredShrinkageMm2M)}}</td></tr>
    <tr><td>Shrinkage minimum / spacing (preliminary)</td><td>{{rebarCheck.providedAtLeastShrinkageMinimum?'Within minimum':'Review'}} / {{rebarCheck.spacingWithinShrinkageLimit?'Within limit':'Review'}}</td></tr></tbody></table>
    <h5>ACI 318 · One-way shear</h5>
    <div class="inputs">
      <label>Effective d (mm)<DeckDecimalInput :model-value="form.effectiveDepthMm" field-label="effectiveDepthMm" :min="1e-9" @update:model-value="form.effectiveDepthMm=$event" /></label>
      <label>Verified concrete shear width (mm)<DeckDecimalInput :model-value="form.solidConcreteShearWidthMm" field-label="solidConcreteShearWidthMm" :min="1e-9" :required="true" @update:model-value="form.solidConcreteShearWidthMm=$event" /></label>
      <label class="check"><input type="checkbox" v-model="form.solidConcreteWidthVerified"/> Rib-equivalent shear width and depth verified</label>
      <label class="check"><input type="checkbox" v-model="form.tensionSteelAtShearSectionVerified"/> The specified main top bars are tension reinforcement at the governing shear section (not assumed for all spans)</label>
    </div>
    <table><tbody><tr><td>φVc (kN/m)</td><td>{{fmt(serviceShear.availableKnPerM)}}</td></tr>
      <tr><td>Vu (kN/m)</td><td>{{fmt(serviceShear.demandKnPerM)}}</td></tr>
      <tr><td>D/C</td><td>{{fmt(serviceShear.ratio)}} · {{serviceShear.status}}</td></tr></tbody></table>
    <h5>ACI 318 · Punching shear (service localized action only)</h5>
    <p class="intro">Independent service punching inputs. Construction concentrated loading remains deferred. No punching capacity or D/C is returned unless actual local action, d/2 perimeter and location are verified.</p>
    <div class="inputs">
      <label>Factored local V (kN)<DeckDecimalInput :model-value="form.punchingVuKn" field-label="punchingVuKn" :min="0" @update:model-value="form.punchingVuKn=$event" /></label>
      <label>Critical b₀ perimeter (mm)<DeckDecimalInput :model-value="form.punchingPerimeterMm" field-label="punchingPerimeterMm" :min="1e-9" @update:model-value="form.punchingPerimeterMm=$event" /></label>
      <label>Load-face aspect ratio β<DeckDecimalInput :model-value="form.punchingBeta" field-label="punchingBeta" :min="1" :required="true" @update:model-value="form.punchingBeta=$event" /></label>
      <label>ACI αs<DeckDecimalInput :model-value="form.punchingAlphaS" field-label="punchingAlphaS" :min="1e-9" :required="true" @update:model-value="form.punchingAlphaS=$event" /></label>
      <label class="check"><input type="checkbox" v-model="form.punchingLocationVerified"/> Load footprint and location verified</label>
      <label class="check"><input type="checkbox" v-model="form.punchingPerimeterVerified"/> Ribbed critical perimeter verified</label>
    </div>
    <p class="intro">Punching φVc = {{fmt(punching.availableKn)}} kN · D/C = {{fmt(punching.ratio)}} · {{punching.status}}</p>
    <h5>S06–S08 · Service deflection / Võng sử dụng</h5>
    <p>Icr = {{fmt(stiffness.Icr)}} · Iu = {{fmt(stiffness.Iu)}} mm⁴/m · EI = {{fmt(sag.S07?.EI)}} kN·m²</p>
    <div class="inputs">
      <label>Stiffness<select v-model="form.eiChoice"><option value="cracked">Cracked</option><option value="mean">Mean of cracked and uncracked</option><option value="manual">Verified EI</option></select></label>
      <label v-if="form.eiChoice==='manual'">Verified EI (kN·m²)<DeckDecimalInput :model-value="form.verifiedEIknM2" field-label="verifiedEIknM2" :min="1e-9" @update:model-value="form.verifiedEIknM2=$event"/></label>
      <label v-for="[key,label] in [['liveLimit','Live L/'],['deflectionRatio','Immediate total L/'],['longLimit','Long-term total L/'],['sustained','Sustained MELL fraction (0–1)'],['xi','Duration ξ (0–2)']]" :key="key">{{label}}
       <DeckDecimalInput :model-value="form[key]" :field-label="key" :min="0" @update:model-value="form[key]=$event"/>
      </label>
    </div>
    <p v-for="id in ['S06','S07','S08']" :key="id">{{id}} · Δ = {{fmt(sag[id]?.governing?.peakMm)}} mm · D/C = {{fmt(sag[id]?.governing?.ratio)}} · {{sag[id]?.governing?.caseId||'REVIEW_REQUIRED'}}</p>
    <p class="caution">Project limits. All occupancy patterns, constant EI, topping only. Long-term total adds ξ × sustained deflection with no compression steel credit. Full nominal dead load applied to composite EI as a screen. Verify composite action, load history and support cracking separately.</p>
  </template>
  <p class="caution"><strong>Final code compliance: REVIEW_REQUIRED.</strong> The full SDI construction concentrated-load case, construction chronology, support stability, code-qualified web crippling H3 interaction, composite bond qualification, effective concrete shear width, punching footprint and long-term serviceability must still be checked.</p>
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
.profile-source{grid-column:1/-1;font-size:13px;line-height:1.65;padding:12px;background:#eaf3fa;color:#315b7c;border-radius:7px}
.resistance-readout{display:flex;flex-direction:column;gap:5px;border:1px solid #dae7f0;background:#eef5fa;border-radius:7px;padding:11px;min-width:0}
.resistance-readout small{font-size:12px;color:#51738c}
.resistance-readout strong{font-size:19px;font-variant-numeric:tabular-nums;color:#244968}
.resistance-readout span{font-size:11px;line-height:1.5;color:#698194}
.verified-resistance-details{grid-column:1/-1;border:1px solid #d6e5ee;border-radius:8px;padding:10px;background:white}
.verified-resistance-details summary{cursor:pointer;font-weight:650;font-size:13px;color:#315a75}
.support-design-card{border:1px solid #d5e3ee;border-radius:8px;padding:13px;margin:12px 0;background:#f9fcff}
.support-design-card h5{margin-top:0}
.copy-rebar-btn{padding:9px 13px;border:1px solid #abc3d6;color:#214768;background:#ecf4fa;border-radius:7px;font-size:13px;cursor:pointer}
.auto-strength select{width:100%;min-height:40px;border:1px solid #aec7d8;border-radius:6px;background:white;color:#244866;padding:8px;font-size:14px}
.service-material-card{border:1px solid #bfd5e5;border-radius:9px;padding:16px;background:#f4f9fc;margin:16px 0}
.service-material-card h5{margin:0 0 12px;font-size:16px;color:#111}
.service-material-card .inputs label,.service-material-card .inputs select,.service-material-card .inputs input{color:#111}
.service-material-card .inputs input[readonly]{background:#e9eff3;cursor:default}
.service-material-card .resistance-readout strong{font-size:16px;color:#111}
.service-material-layout{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(300px,1fr);gap:17px;align-items:start}
.service-material-fields{min-width:0}
.service-material-fields h6{font-size:15px;color:#1b374b;margin:12px 0 9px;border-bottom:1px solid #d5e2eb;padding-bottom:6px}
.service-material-fields .inputs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.service-material-fields label{min-width:0;font-size:13px;line-height:1.5}
.service-material-fields .resistance-readout{grid-column:1/-1}
.cylinder-explanation{margin:14px 0;padding:11px 13px;border-radius:8px;border:1px solid #c7d9e8;background:white}
.cylinder-explanation summary{font-weight:700;font-size:13px;cursor:pointer;color:#234e71}
.cylinder-explanation p{font-size:13px;line-height:1.7;color:#2e4c61}
@media(max-width:950px){.service-material-layout{grid-template-columns:1fr}}
@media(max-width:540px){.service-material-fields .inputs{grid-template-columns:1fr}}
.k-guidance{border:1px solid #cfdee9;background:#f0f6fa;border-radius:8px;padding:12px 14px;color:#213e53;font-size:13px;line-height:1.65}
.k-guidance p{margin:7px 0}
.low-strength-trial{border:1px solid #deca95;background:#fffbf1;border-radius:9px;padding:14px;margin:20px 0;color:#1f3040}
.low-strength-trial h5{color:#57401f}
.low-strength-trial table{width:100%}
.low-strength-trial .caution{font-weight:600;color:#875715}
</style>
