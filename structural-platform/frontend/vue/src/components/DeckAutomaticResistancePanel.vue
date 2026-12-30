<script setup>
import {computed,reactive,watch} from 'vue'
import {aisiDeckEffectivePair} from '../deckslab/aisiDeckEffectiveWidth.js'
import {aisiDeckWebCrippling,deckSupportReactionEnvelope} from '../deckslab/aisiDeckWebCrippling.js'
import {aisiG2UnstiffenedWebShear} from '../deckslab/aisiDeckShear.js'
import {sdiPrequalifiedPositiveMoment,sdiNegativeMomentTopRebar} from '../deckslab/sdiCompositeMoment.js'
import {aisiConstructionInteraction,aisiMomentWebCripplingInteraction} from '../deckslab/aisiConstructionInteractions.js'
import {parseRebarDesignation,aciSlabReinforcement,sdiServiceShearBond,aciOneWayShear,aciPunchingShear,deckElasticDeflection} from '../deckslab/sdiServiceLimitStates.js'
import {solveDeckBeam} from '../deckslab/beamAnalysis.js'
import {constructionResistanceCandidates,deckWebSpacingAtHoggingSupport} from '../deckslab/constructionResistanceCandidates.js'
import {DECK_PHI,sdiDeckDesignFy,sdiLambda} from '../deckslab/lrfdResistanceFactors.js'
import DeckDecimalInput from './DeckDecimalInput.vue'
import DeckRebarIllustration from './DeckRebarIllustration.vue'
import {deckStatus,deckMessage} from '../deckslab/deckMessages.js'
import {SERVICE_DEFAULTS} from '../deckslab/deckCompleteChecks.js'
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
 nominalServiceLoadKnM2:{type:Number,default:0},
 locale:{type:String,default:'en'},
})
const emit=defineEmits(['report-update'])
const t=key=>deckText(props.locale,key)
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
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
 tensionSteelAtShearSectionVerified:false,
 effectiveDepthMm:null,verifiedEIknM2:null,deflectionRatio:360,
 punchingVuKn:null,punchingPerimeterMm:null,punchingBeta:1,punchingAlphaS:40,
 punchingPerimeterVerified:false,punchingLocationVerified:false,
 flexureAvailablePositive:null,flexureAvailableNegative:null,shearAvailable:null,
 independentUnreinforcedWebsVerified:false,
 interiorCompressionFlangeBraced:false,
 globalFlexureVerified:false,localFlexureVerified:false,distortionalVerified:false,shearVerified:false,
 aisiB4Verified:false,
 // Inputs of the complete D/C table and calculation report (Section 07).
 ...SERVICE_DEFAULTS,deflectionInertiaMm4M:null,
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
const positive=computed(()=>props.geometry?sdiPrequalifiedPositiveMoment(props.geometry,props.profile,{
 K:form.K,qualifiedK:form.qualifiedK,qualifiedProfile:form.qualifiedProfile,
 FyMPa:steelFy.value,elongation:form.deckElongation,fcMPa:form.fcMPa,EcMPa:form.EcMPa||undefined,
 sourceReference:form.positiveSource
}):{status:'REVIEW_REQUIRED'})
const concreteSelection=computed(()=>concreteFromTcvn(form.concreteClass,{confirmedFcMPa:form.confirmedCylinderFcMPa}))
const topRebar=computed(()=>mainTopRebar({diameterMm:form.topBarDiameterMm,spacingMm:form.topBarSpacingMm,grade:form.rebarGrade}))
const mainDesignation=computed(()=>topRebar.value.designation||'')
function updateConcreteGrade(code){form.concreteClass=code;form.confirmedCylinderFcMPa=null;form.fcMPa=concreteFromTcvn(code).fcMPa}
function updateConfirmedFc(value){form.confirmedCylinderFcMPa=value;form.fcMPa=concreteFromTcvn(form.concreteClass,{confirmedFcMPa:value}).fcMPa}
const mainBar=computed(()=>parseRebarDesignation(mainDesignation.value))
const rebarCheck=computed(()=>aciSlabReinforcement({designation:mainDesignation.value,
 slabDepthMm:Number(props.profile.slabTotalDepthMm),deckDepthMm:Number(props.profile.deckDepthMm),coverMm:form.topCoverMm,
 barFyMPa:topRebar.value.fyMPa}))
const negative=computed(()=>sdiNegativeMomentTopRebar(props.profile,{
 fcMPa:form.fcMPa,rebarFyMPa:topRebar.value.fyMPa,
 barDiameterMm:mainBar.value.status==='PARSED'?mainBar.value.diameterMm:null,
 barSpacingMm:mainBar.value.status==='PARSED'?mainBar.value.spacingMm:null,
 topCoverMm:form.topCoverMm,continuityVerified:form.continuityVerified,
 developmentVerified:form.developmentVerified
}))
const g=computed(()=>props.envelope.governing||{})
const ratios=computed(()=>({
 positive:positive.value.availableKnMPerM>0?Math.max(0,g.value.Mmax?.value||0)/positive.value.availableKnMPerM:null,
 negative:negative.value.availableKnMPerM>0?Math.max(0,-(g.value.Mmin?.value||0))/negative.value.availableKnMPerM:null,
}))
const shearG2=computed(()=>construction.value&&props.geometry?aisiG2UnstiffenedWebShear({
 webFlatMm:props.geometry.segments[1].length,tMm:props.geometry.designThicknessMm,
 FyMPa:steelFy.value,EMPa:Number(props.profile.steelModulusMpa)||203000,
 nu:steelNu.value,pitchMm:Number(props.profile.pitchMm),webAngleDeg:webAngle.value,
 aisib4Verified:form.aisiB4Verified
}):{status:'REVIEW_REQUIRED'})
const strengthCandidates=computed(()=>constructionResistanceCandidates(props.profile,section.value,shearG2.value))
const qualifiedLocalMoment=computed(()=>form.localFlexureVerified?strengthCandidates.value.nominalMinusKnMPerM:null)
const interaction=computed(()=>construction.value?aisiConstructionInteraction({
 envelope:props.envelope,
 momentPlusAvailable:form.flexureAvailablePositive,
 momentMinusAvailable:form.flexureAvailableNegative,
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
 lightweightLambda:sdiLambda(Number(props.profile.concreteUnitWeightKnM3)),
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
 lightweightLambda:sdiLambda(Number(props.profile.concreteUnitWeightKnM3))
}))
const serviceDeflection=computed(()=>{
 if(construction.value||!Number.isFinite(props.nominalServiceLoadKnM2)||
    props.nominalServiceLoadKnM2<0)return {status:'REVIEW_REQUIRED'};
 const a=solveDeckBeam({spansM:props.spansM,
  loadsKnM:props.spansM.map(()=>props.nominalServiceLoadKnM2)})
 return deckElasticDeflection({analysis:a,EIknM2:form.verifiedEIknM2,allowableRatio:form.deflectionRatio})
})
const interiorSupportIds=computed(()=>Array.from({length:Math.max(0,props.spansM.length-1)},(_,i)=>String(i+2)))
const serviceDesign=computed(()=>construction.value?null:compositeServiceFlexureSummary({
 envelope:props.envelope,geometry:props.geometry,profile:props.profile,
 method:form.compositeMethod,
 input:{
  fcMPa:form.fcMPa,FyMPa:steelFy.value,elongation:form.deckElongation,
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
 FyMPa:steelFy.value,elongation:form.deckElongation,K:form.K,
 demandKnMPerM:props.envelope?.governing?.Mmax?.value,
 confirmedConcrete:form.confirmedCylinderFcMPa!==null,
 qualifiedK:form.qualifiedK,qualifiedProfile:form.qualifiedProfile,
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
  const qualified=form.globalFlexureVerified&&form.localFlexureVerified&&form.distortionalVerified
  return {flexureQualified:qualified,phiMplus:form.flexureAvailablePositive,
   phiMminus:form.flexureAvailableNegative,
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
   punching:punching.value,deflection:serviceDeflection.value,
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
watch(()=>({...report.value,form:{...form,rebarFyMPa:topRebar.value.fyMPa}}),value=>emit('report-update',props.stage,value),{immediate:true,deep:true})
const fmt=x=>typeof x==='number'&&Number.isFinite(x)?x.toFixed(3):'—'
function num(key,value){form[key]=value===''?null:Number(value)}
</script>
<template>
 <section class="auto-strength">
  <h4>06.{{construction?'1':'2'}} · {{construction?L('Sức kháng của tôn theo AISI khi thi công','AISI Resistance of the Deck, Construction Stage'):L('Sức kháng sàn liên hợp theo SDI và ACI khi sử dụng','SDI/ACI Resistance of the Composite Slab, Service Stage')}}</h4>
  <p class="intro"><strong><template v-if="vi">Hệ số sức kháng φ theo LRFD:</template><template v-else>LRFD resistance factors (φ), not load factors:</template></strong>{{' '}}
  <template v-if="construction"><template v-if="vi">AISI, uốn φb =</template><template v-else>AISI bending φb =</template> {{DECK_PHI.aisiNonBoxFlexure.toFixed(3)}}<template v-if="vi">, cắt G2 φv =</template><template v-else>, G2 shear φv =</template> {{DECK_PHI.aisiShearUnstiffened.toFixed(3)}}<template v-if="vi">; bẹp bụng G5 dùng φ theo từng trường hợp của Bảng G5-5.</template><template v-else> (qualified scope); G5 web crippling uses case-specific φ from Table G5-5.</template></template>
    <template v-else><template v-if="vi">SDI, uốn dương φs =</template><template v-else>SDI prequalified positive flexure φs =</template> {{DECK_PHI.sdiPrequalifiedCompositeFlexure.toFixed(3)}}<template v-if="vi">; ACI, uốn khống chế kéo φ =</template><template v-else>; ACI tension-controlled flexure φ =</template> {{DECK_PHI.aciTensionControlledFlexure.toFixed(3)}}<template v-if="vi">; ACI, cắt φ =</template><template v-else>; ACI shear/punching φ =</template> {{DECK_PHI.aciConcreteShear.toFixed(3)}}.</template>
  </p>
  <p class="intro"><template v-if="vi">Tính từ hình học và vật liệu đã nhập. Các ô xác nhận ghi nhận hồ sơ kỹ sư đã kiểm tra, phần chưa xác nhận được liệt kê trong mục 07.</template><template v-else>Automatic calculations use actual geometric and material inputs. Computed results are preliminary engineering checks until profile details, applicable code limit states, laboratory qualification and bearing/reinforcement conditions are confirmed.</template></p>
  <section v-if="!construction" id="deckslab-service-materials" class="service-material-card">
    <h5>06.2.0 · {{t('mat')}} &amp; {{t('upper')}}</h5>
    <div class="service-material-layout">
      <div class="service-material-fields">
    <h6>A · {{t('mat')}}</h6>
    <div class="inputs">
      <label><template v-if="vi">Cấp độ bền bê tông TCVN</template><template v-else>TCVN concrete strength class</template>
        <select :value="form.concreteClass" @change="updateConcreteGrade($event.target.value)">
          <option v-for="c in CONCRETE_TCVN_OPTIONS" :key="c.code" :value="c.code">{{c.code}} · {{L('mẫu lập phương','cube')}} {{fmt(c.cubeMpa)}} MPa</option>
        </select>
      </label>
      <label><template v-if="vi">f'<sub>c</sub> mẫu trụ theo ACI, quy đổi (MPa)</template><template v-else>Estimated ACI cylinder f'<sub>c</sub> (MPa)</template>
        <input type="text" readonly :value="fmt(form.fcMPa)" :aria-label="L('Cường độ mẫu trụ f\'c','Estimated or confirmed ACI cylinder concrete strength')"/>
      </label>
      <label><template v-if="vi">f'<sub>c</sub> mẫu trụ đã xác nhận (MPa), nếu có</template><template v-else>Project-verified cylinder f'<sub>c</sub> (MPa), optional</template>
        <DeckDecimalInput :model-value="form.confirmedCylinderFcMPa" :field-label="L('Cường độ mẫu trụ đã xác nhận','Project confirmed cylinder strength')"
          :min="1e-9" @update:model-value="updateConfirmedFc" :placeholder="L('Chưa xác nhận','Unconfirmed')" />
      </label>
    </div>
    <h6>B · {{t('rebars')}}</h6>
    <div class="inputs">
      <label><template v-if="vi">Mác thép lớp trên</template><template v-else>Main upper rebar grade</template>
        <select v-model="form.rebarGrade">
          <option v-for="r in REBAR_TCVN_OPTIONS" :key="r.code" :value="r.code">{{r.code}} — Fy {{r.fyMPa}} MPa</option>
        </select>
      </label>
      <label><template v-if="vi">Đường kính thép lớp trên D (mm)</template><template v-else>Main top rebar diameter D (mm)</template>
        <DeckDecimalInput :model-value="form.topBarDiameterMm" :field-label="L('Đường kính thép lớp trên','Main top steel diameter mm')"
          :min="1e-9" :required="true" @update:model-value="form.topBarDiameterMm=$event" />
      </label>
      <label><template v-if="vi">Bước thép lớp trên (mm)</template><template v-else>Main top rebar spacing (mm)</template>
        <DeckDecimalInput :model-value="form.topBarSpacingMm" :field-label="L('Bước thép lớp trên','Main top steel spacing mm')"
          :min="1e-9" :required="true" @update:model-value="form.topBarSpacingMm=$event" />
      </label>
      <label><template v-if="vi">Lớp bê tông bảo vệ trên (mm)</template><template v-else>Top concrete cover (mm)</template>
        <DeckDecimalInput :model-value="form.topCoverMm" :field-label="L('Lớp bảo vệ trên','Top concrete cover mm')"
          :min="0" :required="true" @update:model-value="form.topCoverMm=$event" />
      </label>
      <div class="resistance-readout">
        <small><template v-if="vi">Thép lớp trên chịu mô men âm</template><template v-else>Main top reinforcement (negative bending)</template></small>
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
    <p class="caution"><template v-if="vi">Cấp B theo mẫu lập phương. f'<sub>c</sub> = 0.8 × B chỉ là quy đổi gần đúng, <strong>cần xác nhận bằng hồ sơ dự án</strong>.</template><template v-else>Concrete B class denotes a cube-based TCVN classification. f'<sub>c</sub> = 0.8 × B is a preliminary approximation, <strong>not an automatically certified ACI cylinder strength</strong>.</template> {{deckStatus(locale,concreteSelection.status)}}. <template v-if="vi">B20 và B22.5 thấp hơn mức tối thiểu 21 MPa của SDI C-2017, chỉ có thể tính thử.</template><template v-else>B20/B22.5 are below the SDI C-2017 21 MPa minimum; an isolated non-code trial calculation is available below, never a final PASS.</template></p>
    <p class="intro"><template v-if="vi">Đây là thép lớp trên theo phương nhịp, chịu mô men âm tại gối giữa. Thép phân bố nhập ở mục cốt thép tối thiểu.</template><template v-else>Only the primary top layer in the deck span direction is entered here for negative moments over internal supports. Transverse distribution, shrinkage/temperature steel, bottom supplemental steel, cover, development and detailing need separate verification.</template></p>
  </section>
  <DeckQualifiedKReferenceTable v-if="!construction" :locale="locale" :current-profile="profile"
    :selected-reference-id="form.selectedReferenceId" @select-k-reference="useKReference" />
  <div class="inputs">
    <div class="profile-source"><strong><template v-if="vi">Số liệu tôn từ mục 01</template><template v-else>Steel Deck data from Section 01</template></strong> · Fy = {{fmt(steelFy)}} MPa · ν = {{fmt(steelNu)}}.
      <span v-if="construction"> R = {{fmt(profile.insideRadiusMm)}} mm · {{L('bước liên kết','fastener spacing')}} = {{fmt(profile.fastenerSpacingMm)}} mm · {{L('có liên kết','fastened')}} = {{profile.deckFastenedToSupport?L('Có','Yes'):L('Không','No')}} · {{L('đã xác nhận','verified')}} = {{profile.fasteningConnectionVerified?L('Có','Yes'):L('Không','No')}}.</span>
      <span> {{' '}}<template v-if="vi">Sửa các giá trị này ở phần Tôn deck phía trên.</template><template v-else>Change these values in Steel Deck above.</template></span>
    </div>
    <template v-if="!construction">
      <label class="wide">{{L('Độ giãn dài của thép tôn trên 50 mm','Deck steel elongation over 50 mm')}}
        <select v-model="form.deckElongation">
          <option value="unconfirmed">{{L('Chưa có chứng chỉ, tạm tính như ≥ 10%','No certificate yet, calculated as ≥ 10%')}}</option>
          <option value="atLeast10">{{L('≥ 10%: Fy tính toán = min(345, Fy)','≥ 10%: design Fy = min(345, Fy)')}}</option>
          <option value="below10">{{L('< 10%: Fy tính toán = min(345, 0.75Fy)','< 10%: design Fy = min(345, 0.75Fy)')}}</option>
        </select>
        <small>{{L('SDI C-2017 §2.1.C.2. Fy tính toán của sàn liên hợp','SDI C-2017 §2.1.C.2. Design Fy of the composite slab')}} = {{fmt(sdiDeckDesignFy(steelFy,form.deckElongation))}} MPa</small>
      </label>
      <label>{{L('Hệ số gân dập K (≤ 1)','Embossment factor K (≤ 1)')}}
        <DeckDecimalInput :model-value="form.K" field-label="K" :min="1e-9" :max="1.000000001" @update:model-value="form.K=$event" />
      </label>
      <label class="check"><input type="checkbox" v-model="form.qualifiedK"/> {{L('K có chứng nhận độc lập','K factor independently qualified')}}</label>
      <label class="check"><input type="checkbox" v-model="form.qualifiedProfile"/> {{L('Đã đối chiếu đúng loại tôn và gân dập','Exact embossment/profile verified')}}</label>
      <label class="wide">{{L('Hồ sơ nguồn K','Manufacturer / approved K source')}}<input type="text" v-model="form.positiveSource" :placeholder="L('Nhà sản xuất, mã tôn, chiều dày, số báo cáo','Manufacturer, exact profile, thickness, approval/test report')"/></label>
      <div class="wide k-guidance"><strong>{{L('Cách nhập K','How to enter K correctly')}}</strong><p v-if="vi">Chỉ dùng K từ hồ sơ nhà sản xuất hoặc SDI cho <strong>đúng gân dập, loại tôn và chiều dày thép nền</strong>. Ghi nhà sản xuất, mã tôn, số báo cáo và phiên bản. Có thể nhập K để tính D/C trước, nhưng chỉ đánh dấu xác nhận khi đã có hồ sơ. Không mặc định K = 1.000, không suy K từ Fy, chiều dày hoặc chiều cao sóng.</p><p v-else>Use K only from manufacturer/SDI qualification for the <strong>same deck embossment, profile and base-steel thickness</strong>. Record manufacturer, exact model, report and revision. K may be entered to calculate a D/C, but tick the verification boxes only when the evidence has been checked. Do not assume K=1.000 or copy K from an unrelated deck.</p></div>
    </template>
  </div>
  <template v-if="construction">
    <h5><template v-if="vi">Tiết diện hữu hiệu của tôn — AISI S100 Phụ lục 1</template><template v-else>Automatic local effective section — AISI S100 Appendix 1</template></h5>
    <table><thead><tr><template v-if="vi"><th>Đặc trưng</th><th>Uốn dương</th><th>Uốn âm</th></template><template v-else><th>Property</th><th>Positive bending</th><th>Negative bending</th></template></tr></thead>
    <tbody><tr><td><template v-if="vi">S hữu hiệu (mm³/m)</template><template v-else>Effective S (mm³/m)</template></td><td>{{fmt(section.positive?.effectiveSectionModulusMm3M)}}</td><td>{{fmt(section.negative?.effectiveSectionModulusMm3M)}}</td></tr>
      <tr><td><template v-if="vi">I hữu hiệu (mm⁴/m)</template><template v-else>Effective I (mm⁴/m)</template></td><td>{{fmt(section.positive?.inertiaMm4M)}}</td><td>{{fmt(section.negative?.inertiaMm4M)}}</td></tr>
      <tr><td><template v-if="vi">φM theo ổn định cục bộ (kN·m/m)</template><template v-else>Local-only φM (kN·m/m)</template></td><td>{{fmt(section.positive?.phiMlocalKnMPerM)}}</td><td>{{fmt(section.negative?.phiMlocalKnMPerM)}}</td></tr>
    </tbody></table>
    <p class="caution"><strong>{{deckStatus(locale,section.status)}}</strong> · <template v-if="vi">Chỉ xét mất ổn định cục bộ, chưa xét biến dạng, tổng thể, góc uốn và gân dập.</template><template v-else>Local effective width excludes full distortional/global/LTB strength, actual bent radii and profile-specific embossments. It cannot replace certified AISI flexural strengths automatically.</template></p>
    <div class="inputs">
      <label>{{L('I để tính võng khi thi công (mm⁴/m), để trống = tự tính','I for construction deflection (mm⁴/m), blank = automatic')}}<DeckDecimalInput :model-value="form.deflectionInertiaMm4M" :field-label="L('I để tính võng khi thi công (mm⁴/m), để trống = tự tính','I for construction deflection (mm⁴/m), blank = automatic')" :min="1e-9" @update:model-value="form.deflectionInertiaMm4M=$event" /></label>
    </div>
    <h5><template v-if="vi">Bẹp bụng tại gối — AISI S100 G5, Bảng G5-5</template><template v-else>Support web crippling — AISI S100 G5 / Table G5-5</template></h5>
    <p class="intro"><template v-if="vi">Dùng phản lực gối lớn nhất của các tổ hợp thi công.</template><template v-else>Uses reaction envelope from all implemented Construction combinations (not shear |V|).</template> {{L('Bề rộng gối lấy từ mục 03','Bearing width from Section 03')}}: {{fmt(bearingWidthMm)}} mm. {{L('Gối biên dùng EOF, gối giữa dùng IOF.','End supports use EOF, interior supports use IOF.')}}</p>
    <table><thead><tr><template v-if="vi"><th>Gối</th><th>R<sub>u</sub> (kN/m)</th><th>φP<sub>n</sub> (kN/m)</th><th>D/C</th><th>Trạng thái</th></template><template v-else><th>Support</th><th>R<sub>u</sub> (kN/m)</th><th>φP<sub>n</sub> (kN/m)</th><th>D/C</th><th>Method status</th></template></tr></thead>
      <tbody><tr v-for="support in crippling.supports||[]" :key="support.support">
        <td>S{{support.support}} · {{deckStatus(locale,support.type)}}</td><td>{{fmt(support.reactionKn)}}</td><td>{{fmt(support.result.availableKnPerM)}}</td><td>{{fmt(support.ratio)}}</td><td>{{deckStatus(locale,support.result.status)}}</td>
      </tr></tbody></table>
    <p v-if="crippling.status!=='COMPUTED'" class="caution">{{deckMessage(locale,crippling.reason)}}</p>
    <h5><template v-if="vi">AISI G2 · Cắt bụng tôn không gia cường</template><template v-else>AISI G2 · Unstiffened web shear buckling</template></h5>
    <label class="check"><input type="checkbox" v-model="form.aisiB4Verified"/> <template v-if="vi">Xác nhận tôn không khoét lỗ, nằm trong giới hạn AISI B4 để dùng φv = 0.90</template><template v-else>Verify AISI B4 applicability for this exact unperforated deck profile and φv=0.90</template></label>
    <table><tbody><tr><td><template v-if="vi">Độ mảnh khi cắt λv</template><template v-else>Shear slenderness λv</template></td><td>{{fmt(shearG2.lambdaV)}}</td></tr>
      <tr><td>G2 φVn (kN/m)</td><td>{{fmt(shearG2.availableKnPerM)}}</td></tr>
      <tr><td><template v-if="vi">|Vu|/φVn theo G2</template><template v-else>G2 demand |Vu|/φVn</template></td><td>{{fmt(shearG2.availableKnPerM>0?Math.abs(g.Vabs?.value||0)/shearG2.availableKnPerM:null)}}</td></tr>
      <tr><template v-if="vi"><td>Trạng thái</td></template><template v-else><td>Qualification</td></template><td>{{deckStatus(locale,shearG2.status)}}</td></tr></tbody></table>
    <h5><template v-if="vi">AISI H2 · Uốn và cắt đồng thời</template><template v-else>AISI H2 · Concurrent bending and shear, global stability gate</template></h5>
    <p class="intro"><template v-if="vi">Bảng này chỉ hiện kết quả khi đã nhập và xác nhận sức kháng F2/F3/F4/G2. D/C tính từ sức kháng tự động xem ở mục 07.</template><template v-else>Local F3 estimates and AISI G2 shear are computed above. H2 stays REVIEW_REQUIRED until full-member F2/F3/F4/G2 strengths are qualified.</template></p>
    <div class="inputs">
      <div class="resistance-readout"><small><template v-if="vi">φM+ theo ổn định cục bộ (kN·m/m)</template><template v-else>Local-only φM+ candidate (kN·m/m)</template></small><strong>{{fmt(strengthCandidates.localPhiPlusKnMPerM)}}</strong></div>
      <div class="resistance-readout"><small><template v-if="vi">φM− theo ổn định cục bộ (kN·m/m)</template><template v-else>Local-only φM− candidate (kN·m/m)</template></small><strong>{{fmt(strengthCandidates.localPhiMinusKnMPerM)}}</strong></div>
      <div class="resistance-readout"><small><template v-if="vi">φV theo G2 (kN/m)</template><template v-else>AISI G2 qualified φV candidate (kN/m)</template></small><strong>{{fmt(strengthCandidates.qualifiedG2ShearKnPerM)}}</strong></div>
      <details class="verified-resistance-details">
        <summary><template v-if="vi">Nâng cao · Sức kháng LRFD đã xác nhận</template><template v-else>Advanced · Verified full-member LRFD strengths for H2</template></summary>
        <p class="caution"><template v-if="vi">Đây là <strong>sức kháng</strong> xác định riêng theo F2/F3/F4, không phải nội lực Mu/Vu. Giá trị nhập vào thay cho giá trị tự động ở mục 07.</template><template v-else>These are <strong>capacities</strong> established independently for F2/F3/F4, NOT Mu/Vu demands from the section 05 envelope.</template></p>
        <div class="inputs">
          <label><template v-if="vi">φMn+ đã xác nhận (kN·m/m)</template><template v-else>Qualified φMn+ (kN·m/m)</template><DeckDecimalInput :model-value="form.flexureAvailablePositive" field-label="flexureAvailablePositive" :min="1e-9" @update:model-value="form.flexureAvailablePositive=$event" /></label>
          <label><template v-if="vi">φMn− đã xác nhận (kN·m/m)</template><template v-else>Qualified φMn− (kN·m/m)</template><DeckDecimalInput :model-value="form.flexureAvailableNegative" field-label="flexureAvailableNegative" :min="1e-9" @update:model-value="form.flexureAvailableNegative=$event" /></label>
          <label><template v-if="vi">φVn đã xác nhận (kN/m)</template><template v-else>Qualified φVn override (kN/m)</template><DeckDecimalInput :model-value="form.shearAvailable" field-label="shearAvailable" :min="1e-9" @update:model-value="form.shearAvailable=$event" /></label>
        </div>
      </details>
      <label class="check"><input type="checkbox" v-model="form.localFlexureVerified"/> <template v-if="vi">Đã xác nhận uốn, ổn định cục bộ (F3)</template><template v-else>AISI F3 local flexure verified</template></label>
      <label class="check"><input type="checkbox" v-model="form.globalFlexureVerified"/> <template v-if="vi">Đã xác nhận ổn định tổng thể (F2)</template><template v-else>AISI F2 global/LTB verified</template></label>
      <label class="check"><input type="checkbox" v-model="form.distortionalVerified"/> <template v-if="vi">Đã xác nhận ổn định biến dạng (F4)</template><template v-else>AISI F4 distortional verified</template></label>
      <label class="check"><input type="checkbox" v-model="form.shearVerified"/> <template v-if="vi">Đã xác nhận sức kháng cắt (G2)</template><template v-else>AISI G2 shear verified</template></label>
    </div>
    <table><tbody><tr><td><template v-if="vi">Tương tác H2 khống chế</template><template v-else>Governing H2 interaction</template></td><td>{{fmt(interaction?.governing?.ratio)}}</td></tr>
    <tr><td><template v-if="vi">Tổ hợp / nhịp / x khống chế</template><template v-else>Governing combo / span / x</template></td><td>{{interaction?.governing?.comboId||'—'}} · {{interaction?.governing?.span||'—'}} / {{fmt(interaction?.governing?.xM)}} m</td></tr>
    <tr><td><template v-if="vi">Trạng thái H2</template><template v-else>AISI H2 status</template></td><td>{{deckStatus(locale,interaction?.status||'REVIEW_REQUIRED')}}</td></tr>
    <tr><td><template v-if="vi">H3, uốn và bẹp bụng</template><template v-else>AISI H3 moment + web crippling</template></td><td>{{deckStatus(locale,webMomentInteraction?.status||'REVIEW_REQUIRED')}} · {{webMomentInteraction?.reason?deckMessage(locale,webMomentInteraction.reason):fmt(webMomentInteraction?.governing?.ratio)}}</td></tr></tbody></table>
    <h5><template v-if="vi">AISI H3 · Tương tác uốn và bẹp bụng tại gối</template><template v-else>AISI H3 · Support bending–web crippling interaction</template></h5>
    <div class="inputs">
      <div class="resistance-readout"><small><template v-if="vi">M<sub>nlo</sub> danh nghĩa (kN·m/m) · F3</template><template v-else>Nominal local M<sub>nlo</sub> (kN·m/m) · F3 EWM</template></small>
        <strong>{{fmt(strengthCandidates.nominalMinusKnMPerM)}}</strong>
        <span><template v-if="vi">Tự tính Fy × Seff,−.</template><template v-else>Automatic Fy × Seff,−. Only available for H3 after F3 strength verification.</template></span>
      </div>
      <div class="resistance-readout"><small><template v-if="vi">Khoảng cách bụng ở cánh nén (mm)</template><template v-else>Adjacent compression-flange web spacing (mm)</template></small>
        <strong>{{fmt(webSpacing.spacingMm)}}</strong>
        <span><template v-if="vi">Lấy từ bề rộng cánh dưới wb.</template><template v-else>Derived from bottom flat width wb. Verify deck orientation and restraints for H3 exception.</template></span>
      </div>
      <label class="check"><input type="checkbox" v-model="form.independentUnreinforcedWebsVerified"/> <template v-if="vi">Đã xác nhận bụng đơn không gia cường và liên kết</template><template v-else>Individual unreinforced webs and connections verified</template></label>
      <label class="check"><input type="checkbox" v-model="form.interiorCompressionFlangeBraced"/> <template v-if="vi">Đã xác nhận cánh nén tại gối giữa được giữ (miễn trừ H3)</template><template v-else>Interior negative-moment compression flange restraint verified (H3 exception)</template></label>
    </div>
    <table><thead><tr><template v-if="vi"><th>Gối</th><th>Tổ hợp khống chế</th><th>Tỷ số H3</th><th>Miễn trừ</th></template><template v-else><th>Support</th><th>Governing combo</th><th>H3 ratio</th><th>Exception</th></template></tr></thead>
      <tbody><tr v-for="r in webMomentInteraction?.results||[]" :key="r.support">
      <td>S{{r.support}}</td><td>{{r.comboId}}</td><td>{{fmt(r.ratio)}}</td><td>{{r.exemptFromH3?L('Được miễn ở gối giữa','Verified interior exception'):L('Phải kiểm tra tương tác','Interaction required')}}</td>
      </tr></tbody></table>
    <p class="caution"><template v-if="vi">Miễn trừ ở gối giữa chỉ áp dụng khi đã xác nhận. Đã gồm tải tập trung thi công (C-POINT), P đặt sát mép gối vẫn tính theo trường hợp một cánh.</template><template v-else>AISI H3-1 applies to the verified independent-web idealization. The deck interior-support exception is NOT automatic. The concentrated construction load (C-POINT) is included; P just beside a support is still treated as one-flange loading.</template></p>
  </template>
  <template v-else>
    <h5><template v-if="vi">06.2.1 · Uốn dương liên hợp và liên kết trượt — SDI C-2017</template><template v-else>06.2.1 · Composite Positive Flexure &amp; Longitudinal Shear Bond — SDI C-2017</template></h5>
    <p class="intro"><template v-if="vi">Chọn một phương pháp: Phụ lục 2 (K·M<sub>y</sub>) hoặc Phụ lục 3 (thí nghiệm liên kết trượt). Không cộng hai sức kháng.</template><template v-else>Select exactly one qualified method. Appendix 2 K·M<sub>y</sub> and Appendix 3 tested shear bond are alternative methods; their strengths are never added together.</template></p>
    <div class="inputs">
      <label class="wide"><template v-if="vi">Phương pháp tính uốn dương</template><template v-else>Composite positive bending method</template>
        <select v-model="form.compositeMethod">
          <option value="prequalified"><template v-if="vi">Phụ lục 2 · K × My</template><template v-else>Appendix 2 · Prequalified K × My</template></option>
          <option value="testedShearBond"><template v-if="vi">Phụ lục 3 · Vt thí nghiệm + My</template><template v-else>Appendix 3 · Tested shear bond Vt + My</template></option>
        </select>
      </label>
    </div>
    <div v-if="form.compositeMethod==='testedShearBond'" class="inputs">
      <label><template v-if="vi">V<sub>t</sub> danh nghĩa từ thí nghiệm (kN/m)</template><template v-else>Tested nominal V<sub>t</sub> (kN/m)</template><DeckDecimalInput :model-value="form.testedVtKnPerM" field-label="testedVtKnPerM" :min="1e-9" @update:model-value="form.testedVtKnPerM=$event" /></label>
      <label class="wide"><template v-if="vi">Báo cáo thí nghiệm SDI T-CD</template><template v-else>SDI T-CD test report, profile and specimen reference</template><input type="text" v-model="form.testSource" :placeholder="L('Phòng thí nghiệm, số báo cáo, loại tôn, nhịp thí nghiệm','Lab/report number, profile, thickness, tested spans')"/></label>
      <label class="check"><input type="checkbox" v-model="form.testedQualified"/> <template v-if="vi">Đã xác nhận kết quả thí nghiệm T-CD</template><template v-else>Full-scale T-CD resistance independently qualified</template></label>
      <label class="check"><input type="checkbox" v-model="form.testedGeometryMatch"/> <template v-if="vi">Gân dập, loại tôn và chiều dày trùng thí nghiệm</template><template v-else>Deck embossment/profile and base thickness match test</template></label>
      <label class="check"><input type="checkbox" v-model="form.testedMaterialMatch"/> <template v-if="vi">Vật liệu và bê tông trùng thí nghiệm</template><template v-else>Material and concrete match test qualification</template></label>
      <label class="check"><input type="checkbox" v-model="form.testedSpanMatch"/> <template v-if="vi">Nhịp cắt, cách đặt tải và gối trùng thí nghiệm</template><template v-else>Shear span, loading pattern and continuous support conditions match</template></label>
      <label class="check"><input type="checkbox" v-model="form.testedAnchorageMatch"/> <template v-if="vi">Neo đầu và cấu tạo gối trùng thí nghiệm</template><template v-else>End anchorage and support detailing match test</template></label>
    </div>
    <table>
      <tbody>
        <tr><td><template v-if="vi">Phân loại tiết diện · A2/A3</template><template v-else>Section classification · A2/A3</template></td><td>{{deckStatus(locale,serviceDesign.positiveStrength?.classification?.classification||'REVIEW_REQUIRED')}}</td></tr>
        <tr><td><template v-if="vi">Mô men dương M<sub>u,+</sub></template><template v-else>Positive bending M<sub>u,+</sub></template> (kN·m/m)</td><td>{{fmt(serviceDesign.comparisons?.[0]?.demand)}}</td></tr>
        <tr><td><template v-if="vi">Sức kháng φM<sub>n,+</sub></template><template v-else>Available φM<sub>n,+</sub></template> (kN·m/m)</td><td>{{fmt(serviceDesign.positiveStrength?.phiMomentKnMPerM)}}</td></tr>
        <tr><td><template v-if="vi">D/C uốn dương</template><template v-else>Positive bending D/C</template></td><td>{{fmt(serviceDesign.comparisons?.[0]?.ratio)}} · {{deckStatus(locale,serviceDesign.comparisons?.[0]?.status||'REVIEW_REQUIRED')}}</td></tr>
        <template v-if="form.compositeMethod==='testedShearBond'">
          <tr><td><template v-if="vi">Liên kết trượt φV<sub>t</sub></template><template v-else>Tested shear bond φV<sub>t</sub></template> (kN/m)</td><td>{{fmt(serviceDesign.positiveStrength?.bond?.availableKnPerM)}}</td></tr>
          <tr><td><template v-if="vi">D/C liên kết trượt</template><template v-else>Shear bond D/C (factored shear envelope)</template></td><td>{{fmt(serviceDesign.comparisons?.[1]?.ratio)}} · {{deckStatus(locale,serviceDesign.comparisons?.[1]?.status||'REVIEW_REQUIRED')}}</td></tr>
        </template>
      </tbody>
    </table>
    <p class="caution">{{deckStatus(locale,serviceDesign.positiveStrength?.status==='RESISTANCE_AVAILABLE'?'CALCULATED':'REVIEW_REQUIRED')}} · {{deckMessage(locale,serviceDesign.positiveStrength?.reason||serviceDesign.positiveStrength?.details?.warning)}}</p>
    <section class="low-strength-trial">
      <h5>{{L('06.2.1T · Tính thử uốn dương (B20 / B22.5)','06.2.1T · Positive Flexure Trial (B20 / B22.5)')}}</h5>
      <p class="intro"><template v-if="vi">Tính thử với f'<sub>c</sub> đã nhập (kể cả 16 hoặc 18 MPa) và K đã nhập. Không thay cho yêu cầu f'c ≥ 21 MPa của SDI C-2017 §2.1.D.2.</template><template v-else>Independent numerical preview using entered f'<sub>c</sub> (including 16 or 18 MPa), selected K and original LRFD M<sub>u,+</sub>. This NEVER changes concrete to 21 MPa and NEVER bypasses ANSI/SDI C-2017 §2.1.D.2. K must be entered explicitly; an unverified K is not an approved strength.</template></p>
      <table><tbody>
        <tr><td><template v-if="vi">f'<sub>c</sub> tính thử (MPa)</template><template v-else>Concrete trial f'<sub>c</sub> (MPa)</template></td><td>{{fmt(positiveTrial?.fcMPa)}}</td></tr>
        <tr><td><template v-if="vi">K tính thử</template><template v-else>Trial K (entered, not necessarily qualified)</template></td><td>{{fmt(positiveTrial?.K)}}</td></tr>
        <tr><td><template v-if="vi">Mô men dương tính toán M<sub>u,+</sub> (kN·m/m)</template><template v-else>Factored positive moment M<sub>u,+</sub> (kN·m/m)</template></td><td>{{fmt(positiveTrial?.demandKnMPerM)}}</td></tr>
        <tr><td><template v-if="vi">φK M<sub>y</sub> tính thử (kN·m/m)</template><template v-else>Trial φK M<sub>y</sub> (kN·m/m)</template></td><td>{{fmt(positiveTrial?.trialPhiMnKnMPerM)}}</td></tr>
        <tr><td><strong><template v-if="vi">D/C tính thử, ngoài tiêu chuẩn</template><template v-else>Trial D/C — NON-CODE PREVIEW</template></strong></td><td><strong>{{fmt(positiveTrial?.trialRatio)}}</strong> · {{deckStatus(locale,positiveTrial?.status||'INPUT_REQUIRED')}}</td></tr>
      </tbody></table>
      <p class="caution">{{deckMessage(locale,positiveTrial?.reason)}} <template v-if="vi">Giá trị này không đưa vào bảng D/C mục 07.</template><template v-else>The value is excluded from certified Strength D/C, Final Summary PASS and qualified position D/C map.</template></p>
    </section>
    <h5><template v-if="vi">06.2.2 · Mô men âm — Thép lớp trên tại từng gối giữa</template><template v-else>06.2.2 · Negative Moment — Top Reinforcement at Each Interior Support</template></h5>
    <p class="intro"><template v-if="vi">Mô men âm khống chế được tìm riêng cho từng gối. Cần xác nhận thép liên tục và đủ neo.</template><template v-else>Governing negative moments are found separately for every support from all service LRFD patterns. No reinforcement continuity or anchorage is assumed.</template></p>
    <p v-if="interiorSupportIds.length" class="intro"><template v-if="vi">Một loại thép lớp trên</template><template v-else>Single upper reinforcing schedule</template> <strong>{{mainDesignation}}</strong> <template v-if="vi">dùng cho mọi gối giữa.</template><template v-else>applies to all internal supports; verify continuity and development separately at each support.</template></p>
    <div v-if="!interiorSupportIds.length" class="intro"><template v-if="vi">Sàn một nhịp, không có gối giữa.</template><template v-else>Simple-span deck: no interior negative support to design.</template></div>
    <div v-for="key in interiorSupportIds" :key="'support-'+key" class="support-design-card">
      <h5>{{L('Gối giữa','Interior support')}} S{{key}} · {{L('uốn âm khống chế','governing hogging')}}</h5>
      <div class="inputs">
        <div class="resistance-readout"><small><template v-if="vi">Thép lớp trên từ mục 06.2.0</template><template v-else>Top reinforcement from 06.2.0</template></small><strong>{{mainDesignation}} · Fy = {{fmt(topRebar.fyMPa)}} MPa</strong></div>
        <label class="check"><input type="checkbox" v-model="form.supportContinuity[key]"/> <template v-if="vi">Thép chạy liên tục qua gối</template><template v-else>Reinforcement passes across support with required continuity</template></label>
        <label class="check"><input type="checkbox" v-model="form.supportAnchorage[key]"/> <template v-if="vi">Đã kiểm tra chiều dài neo</template><template v-else>Anchorage/development independently verified</template></label>
      </div>
      <div v-for="r in (serviceDesign.negatives?.supports||[]).filter(v=>String(v.support)===key)" :key="'result-'+key">
        <table><tbody>
        <tr><td><template v-if="vi">Tổ hợp LRFD khống chế</template><template v-else>Governing LRFD combination</template></td><td>{{r.comboId}} · {{r.caseId}}</td></tr>
        <tr><td><template v-if="vi">M<sub>u</sub> âm (kN·m/m)</template><template v-else>Negative M<sub>u</sub> (kN·m/m)</template></td><td>{{fmt(r.MuKnMPerM)}}</td></tr>
        <tr><td><template v-if="vi">Thép lớp trên A<sub>s</sub> (mm²/m)</template><template v-else>Top reinforcement A<sub>s</sub> (mm²/m)</template></td><td>{{fmt(r.AsMm2M)}}</td></tr>
        <tr><td><template v-if="vi">Sức kháng φM<sub>n,-</sub> (kN·m/m)</template><template v-else>Available φM<sub>n,-</sub> (kN·m/m)</template></td><td>{{fmt(r.phiMnKnMPerM)}}</td></tr>
        <tr><td><template v-if="vi">D/C mô men âm</template><template v-else>Negative moment D/C</template></td><td>{{fmt(r.ratio)}} · {{deckStatus(locale,r.status)}}</td></tr>
        </tbody></table>
        <p v-if="r.status==='REVIEW_REQUIRED'" class="caution">{{deckMessage(locale,r.reason)}}</p>
      </div>
    </div>
    <h5><template v-if="vi">06.2.3 · Tóm tắt uốn và liên kết trượt</template><template v-else>06.2.3 · Flexural / Shear-Bond Subset Summary</template></h5>
    <table><thead><tr><template v-if="vi"><th>Kiểm tra</th><th>D/C</th><th>Trạng thái</th></template><template v-else><th>Limit state</th><th>D/C</th><th>Status</th></template></tr></thead>
      <tbody><tr v-for="r in serviceDesign.comparisons||[]" :key="r.id"><td>{{deckStatus(locale,r.id)}}</td><td>{{fmt(r.ratio)}}</td><td>{{deckStatus(locale,r.status)}}</td></tr></tbody></table>
    <p class="intro"><strong><template v-if="vi">D/C khống chế của nhóm này:</template><template v-else>Governing screened D/C:</template></strong> {{fmt(serviceDesign.governing?.ratio)}} · {{serviceDesign.governing?deckStatus(locale,serviceDesign.governing.id):'—'}} · {{deckStatus(locale,serviceDesign.status)}}</p>
    <p class="caution"><template v-if="vi">Chưa phải kết luận thiết kế. Cắt, độ võng và cốt thép tối thiểu kiểm tra ở các phần sau và mục 07.</template><template v-else>Not a final design PASS. Service shear, punching where applicable, deflection, ACI reinforcement detailing and full load-pattern/code qualification remain separate checks.</template></p>
    <h5><template v-if="vi">Cốt thép tối thiểu — SDI C-2017 và ACI 318-19</template><template v-else>ACI 318 · Main reinforcement and minimum slab steel</template></h5>
    <table><tbody><tr><td><template v-if="vi">Thép lớp trên</template><template v-else>Main steel designation</template></td><td>{{mainBar.normalized||mainDesignation}} · {{deckStatus(locale,mainBar.status)}}</td></tr>
    <tr><td><template v-if="vi">As bố trí (mm²/m)</template><template v-else>As provided (mm²/m)</template></td><td>{{fmt(mainBar.AsMm2M)}}</td></tr>
    <tr><td><template v-if="vi">As,min theo ACI 0.0018Ag (mm²/m)</template><template v-else>Temperature/shrinkage As,min (mm²/m)</template></td><td>{{fmt(rebarCheck.requiredShrinkageMm2M)}}</td></tr>
    <tr><td>SDI C-2017 §2.4.B.15.a.1 As,min (mm²/m)</td><td>{{fmt(rebarCheck.requiredSdiTemperatureMm2M)}} · {{rebarCheck.providedAtLeastSdiMinimum===null?'—':rebarCheck.providedAtLeastSdiMinimum?L('Đạt','Within minimum'):L('Cần xem xét','Review')}}</td></tr>
    <tr><td><template v-if="vi">Diện tích tối thiểu / bước thép</template><template v-else>Shrinkage minimum / spacing (preliminary)</template></td><td>{{rebarCheck.providedAtLeastShrinkageMinimum?L('Đạt','Within minimum'):L('Cần xem xét','Review')}} / {{rebarCheck.spacingWithinShrinkageLimit?L('Đạt','Within limit'):L('Cần xem xét','Review')}}</td></tr></tbody></table>
    <div class="inputs">
      <label>{{L('Đường kính thép phân bố D (mm)','Distribution bar diameter D (mm)')}}<DeckDecimalInput :model-value="form.tempBarDiameterMm" :field-label="L('Đường kính thép phân bố D (mm)','Distribution bar diameter D (mm)')" :min="1e-9" :required="true" @update:model-value="form.tempBarDiameterMm=$event" /></label>
      <label>{{L('Bước thép phân bố (mm)','Distribution bar spacing (mm)')}}<DeckDecimalInput :model-value="form.tempBarSpacingMm" :field-label="L('Bước thép phân bố (mm)','Distribution bar spacing (mm)')" :min="1e-9" :required="true" @update:model-value="form.tempBarSpacingMm=$event" /></label>
    </div>
    <h5>{{L('SDI C-2017 §2.4.B.9 · Cắt một phương của sàn liên hợp','SDI C-2017 §2.4.B.9 · Composite slab one-way shear')}}</h5>
    <p class="intro">{{L('Để trống Ac thì mục 07 tự tính theo Hình 2-1 của SDI C-2017.','Leave Ac blank and Section 07 calculates it from SDI C-2017 Figure 2-1.')}}</p>
    <div class="inputs">
      <label>{{L('Diện tích chịu cắt Ac (mm²/m)','Shear area Ac (mm²/m)')}}<DeckDecimalInput :model-value="form.shearAreaMm2M" :field-label="L('Diện tích chịu cắt Ac (mm²/m)','Shear area Ac (mm²/m)')" :min="1e-9" @update:model-value="form.shearAreaMm2M=$event" /></label>
      <label class="check"><input type="checkbox" v-model="form.shearAreaVerified"/> {{L('Ac tự nhập đã đối chiếu với Hình 2-1 của SDI C-2017','Entered Ac checked against SDI C-2017 Figure 2-1')}}</label>
    </div>
    <h5><template v-if="vi">ACI 318 · Cắt một phương, chỉ kể bê tông (tham khảo)</template><template v-else>ACI 318 · One-way shear</template></h5>
    <div class="inputs">
      <label><template v-if="vi">Chiều cao làm việc d (mm)</template><template v-else>Effective d (mm)</template><DeckDecimalInput :model-value="form.effectiveDepthMm" field-label="effectiveDepthMm" :min="1e-9" @update:model-value="form.effectiveDepthMm=$event" /></label>
      <label><template v-if="vi">Bề rộng bê tông chịu cắt (mm)</template><template v-else>Verified concrete shear width (mm)</template><DeckDecimalInput :model-value="form.solidConcreteShearWidthMm" field-label="solidConcreteShearWidthMm" :min="1e-9" :required="true" @update:model-value="form.solidConcreteShearWidthMm=$event" /></label>
      <label class="check"><input type="checkbox" v-model="form.solidConcreteWidthVerified"/> <template v-if="vi">Đã xác nhận bề rộng và chiều cao chịu cắt quy đổi</template><template v-else>Rib-equivalent shear width and depth verified</template></label>
      <label class="check"><input type="checkbox" v-model="form.tensionSteelAtShearSectionVerified"/> <template v-if="vi">Thép lớp trên là thép chịu kéo tại tiết diện cắt khống chế</template><template v-else>The specified main top bars are tension reinforcement at the governing shear section (not assumed for all spans)</template></label>
    </div>
    <table><tbody><tr><td>φVc (kN/m)</td><td>{{fmt(serviceShear.availableKnPerM)}}</td></tr>
      <tr><td>Vu (kN/m)</td><td>{{fmt(serviceShear.demandKnPerM)}}</td></tr>
      <tr><td>D/C</td><td>{{fmt(serviceShear.ratio)}} · {{deckStatus(locale,serviceShear.status)}}</td></tr></tbody></table>
    <h5><template v-if="vi">ACI 318 · Chọc thủng (tùy chọn, ngoài phạm vi thuyết minh)</template><template v-else>ACI 318 · Punching shear (service localized action only)</template></h5>
    <p class="intro"><template v-if="vi">Chỉ dùng khi có tải tập trung. Cần lực, chu vi tới hạn tại d/2 và vị trí tải.</template><template v-else>Independent service punching inputs. No punching capacity or D/C is returned unless actual local action, d/2 perimeter and location are verified.</template></p>
    <div class="inputs">
      <label><template v-if="vi">Lực tập trung tính toán V (kN)</template><template v-else>Factored local V (kN)</template><DeckDecimalInput :model-value="form.punchingVuKn" field-label="punchingVuKn" :min="0" @update:model-value="form.punchingVuKn=$event" /></label>
      <label><template v-if="vi">Chu vi tới hạn b₀ (mm)</template><template v-else>Critical b₀ perimeter (mm)</template><DeckDecimalInput :model-value="form.punchingPerimeterMm" field-label="punchingPerimeterMm" :min="1e-9" @update:model-value="form.punchingPerimeterMm=$event" /></label>
      <label><template v-if="vi">Tỷ số cạnh diện truyền tải β</template><template v-else>Load-face aspect ratio β</template><DeckDecimalInput :model-value="form.punchingBeta" field-label="punchingBeta" :min="1" :required="true" @update:model-value="form.punchingBeta=$event" /></label>
      <label>ACI αs<DeckDecimalInput :model-value="form.punchingAlphaS" field-label="punchingAlphaS" :min="1e-9" :required="true" @update:model-value="form.punchingAlphaS=$event" /></label>
      <label class="check"><input type="checkbox" v-model="form.punchingLocationVerified"/> <template v-if="vi">Đã xác nhận diện truyền tải và vị trí</template><template v-else>Load footprint and location verified</template></label>
      <label class="check"><input type="checkbox" v-model="form.punchingPerimeterVerified"/> <template v-if="vi">Đã xác nhận chu vi tới hạn có xét sóng</template><template v-else>Ribbed critical perimeter verified</template></label>
    </div>
    <p class="intro">{{L('Chọc thủng','Punching')}} φVc = {{fmt(punching.availableKn)}} kN · D/C = {{fmt(punching.ratio)}} · {{deckStatus(locale,punching.status)}}</p>
    <h5><template v-if="vi">Độ võng khi sử dụng</template><template v-else>Service elastic deflection · Nominal full-span loading</template></h5>
    <div class="inputs">
      <label><template v-if="vi">EI do kỹ sư nhập (kN·m²), để trống = tự tính</template><template v-else>Verified E·I (kN·m²)</template><DeckDecimalInput :model-value="form.verifiedEIknM2" field-label="verifiedEIknM2" :min="1e-9" @update:model-value="form.verifiedEIknM2=$event" /></label>
      <label><template v-if="vi">Giới hạn võng do hoạt tải L / ...</template><template v-else>Deflection limit L / ...</template><DeckDecimalInput :model-value="form.deflectionRatio" field-label="deflectionRatio" :min="1" :required="true" @update:model-value="form.deflectionRatio=$event" /></label>
      <label>{{L('Giới hạn võng tổng L / ...','Total deflection limit L / ...')}}<DeckDecimalInput :model-value="form.totalDeflectionRatio" :field-label="L('Giới hạn võng tổng L / ...','Total deflection limit L / ...')" :min="1" :required="true" @update:model-value="form.totalDeflectionRatio=$event" /></label>
      <label>{{L('Hệ số dài hạn ξ (SDI §2.4.B.7.b: 1.0, 1.2, 1.4 hoặc 2.0)','Time factor ξ (SDI §2.4.B.7.b: 1.0, 1.2, 1.4 or 2.0)')}}<DeckDecimalInput :model-value="form.creepXi" :field-label="L('Hệ số dài hạn ξ','Time factor ξ')" :min="0" :required="true" @update:model-value="form.creepXi=$event" /></label>
      <label>{{L('Phần hoạt tải tác dụng dài hạn (%)','Sustained share of live load (%)')}}<DeckDecimalInput :model-value="form.sustainedLivePercent" :field-label="L('Phần hoạt tải tác dụng dài hạn (%)','Sustained share of live load (%)')" :min="0" :required="true" @update:model-value="form.sustainedLivePercent=$event" /></label>
    </div>
    <p class="intro">{{L('Độ võng khống chế','Governing deflection')}} Δ = {{fmt(serviceDeflection.governing?.peakMm)}} mm · Δ/{{L('giới hạn','allowable')}} = {{fmt(serviceDeflection.governing?.ratio)}} · {{serviceDeflection.status}}</p>
    <p class="caution"><template v-if="vi">Dòng trên chỉ hiện khi nhập EI. Mục 07 tự tính EI trung bình của tiết diện nứt và không nứt, hoạt tải bất lợi và từ biến.</template><template v-else>Elastic all-loaded nominal loads only; cracked-section stiffness, shrinkage, creep, variable stiffness, load staging and long-term displacement require independent verification.</template></p>
  </template>
  <p class="caution"><template v-if="vi"><strong>Kết quả tổng hợp ở mục 07.</strong> Chưa tính trình tự đổ bê tông và chọc thủng.</template><template v-else><strong>Final code compliance: REVIEW_REQUIRED.</strong> Construction chronology, support stability, code-qualified web crippling H3 interaction, composite bond qualification, effective concrete shear width, punching footprint and long-term serviceability must still be checked.</template></p>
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