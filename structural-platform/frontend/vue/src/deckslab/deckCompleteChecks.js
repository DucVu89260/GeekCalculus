/**
 * One complete set of construction and service D/C values for the calculation
 * report. Resistances come from the existing AISI/SDI/ACI routines.
 * - `conditions`: assumptions about data that is not confirmed (K source, test
 *   records, steel elongation). They are listed and do not change the status.
 * - `basis`: assumptions of a complete calculation that belong on the drawings
 *   (specified f'c, fastening, bar continuity). Also listed only.
 * A minimum required by the standard and not met is NG. Outside the limits of a
 * SDI or AISI formula the strength follows from strength of materials
 * (mechanicsStrength.js), and the condition list names the assumption.
 *
 * Not in scope: see SCOPE_EXCLUSIONS.
 */
import {aisiDeckEffectivePair} from './aisiDeckEffectiveWidth.js'
import {aisiG2UnstiffenedWebShear} from './aisiDeckShear.js'
import {aisiDeckWebCrippling,webCripplingUpperBoundN,deckSupportReactionEnvelope} from './aisiDeckWebCrippling.js'
import {aisiConstructionInteraction,aisiMomentWebCripplingInteraction} from './aisiConstructionInteractions.js'
import {appendix2Geometry,classifyCompositePositiveSection,compositeNegativeSupportChecks,sdiOverReinforcedMoment} from './compositeServiceDesign.js'
import {sdiPrequalifiedPositiveMoment} from './sdiCompositeMoment.js'
import {aciSlabReinforcement,parseRebarDesignation} from './sdiServiceLimitStates.js'
import {compositeSlabStiffness,uniformDeflections,patternedDeflections} from './deckServiceStiffness.js'
import {sdiShearArea} from './sdiShearArea.js'
import {sdiEmbossmentFactor,minimumEmbossmentK,webFlatWidthMm} from './sdiEmbossmentFactor.js'
import {aisiDeckLimits} from './aisiDeckLimits.js'
import {topBarDevelopment} from './aciDevelopment.js'
import {DECK_PHI,SDI_FC_MIN_MPA,SDI_FY_MIN_MPA,sdiStrengthFc,sdiDeckDesignFy,sdiLambda} from './lrfdResistanceFactors.js'
import {defaultDesignFactors} from './designStageActions.js'
import {designDeckComboEnvelope} from './namedLoadCombos.js'
import {SHORE_REMOVAL_STRENGTH_RATIO} from './shoring.js'
import {sdiStudDiameter,studDetailing,studLayout,studMomentStrength} from './shearStud.js'
import {studFromMaterialCode} from './serviceMaterialPresets.js'
import {ATTACHMENT_SPACING_MAX_MM,coverItems} from './detailingWarnings.js'
import {solveDeckBeam} from './beamAnalysis.js'
import {concentratedActions,punchingStrength,toppingFlexure,weakAxisMoment} from './concentratedLoad.js'
import {RATIONAL_PHI,elasticCompositeMoment,interfaceShearStress,webStripStrength} from './mechanicsStrength.js'
import {constructionDefaultLoads} from './stageLoadCases.js'

const finite=x=>typeof x==='number'&&Number.isFinite(x)
const pos=x=>finite(x)&&x>0
const text=x=>String(x??'').trim()
export const SCOPE_EXCLUSIONS=Object.freeze(['LINE_LOADS','DIAPHRAGM','POUR_SEQUENCE','FIRE_VIBRATION'])
/** SDI C-2017 §2.4.A.5.a, deck used as a form: lesser of Ln/180 and 19 mm. */
export const CONSTRUCTION_DEFLECTION={ratio:180,maxMm:19}
export const SERVICE_DEFAULTS=Object.freeze({
 kMethod:'entered',embossmentType:1,embossmentHeightMm:null,embossmentL1Mm:null,embossmentL2Mm:null,embossmentS1Mm:null,embossmentS2Mm:null,
 deckElongation:'unconfirmed',tempBarDiameterMm:8,tempBarSpacingMm:200,tempBarDepthMm:null,shearAreaMm2M:null,shearAreaVerified:false,
 deflectionRatio:360,totalDeflectionRatio:240,creepXi:2,sustainedLivePercent:0,
 // ASCE 7-16 Table 4.3-1 (office floors, 2000 lb) on 2.5 ft x 2.5 ft, §4.4.
 concentratedKn:8.9,concentratedB2Mm:762,concentratedB3Mm:762,rigidToppingMm:0,
})
/** Deck length on an end support. Blank = half the flange: two sheets butted over one beam (engineering assumption). */
export const endBearing=(flangeMm,form={})=>pos(form.endBearingMm)?Math.min(form.endBearingMm,flangeMm):flangeMm/2
const row=(stage,id,key,unit,clause,extra={})=>({stage,id,key,unit,clause,demand:null,capacity:null,
 ratio:null,status:'REVIEW_REQUIRED',conditions:[],basis:[],reasonCode:null,data:null,...extra})
function finish(r,{demand,capacity,ratio=demand/capacity,...rest}){
 if(!finite(ratio)||ratio<0)return {...r,...rest,status:'REVIEW_REQUIRED'}
 const out={...r,...rest,demand,capacity,ratio}
 out.status=ratio>1?'NG':'OK'
 return out
}
/** The D/C is a valid strength ratio, but a code provision outside it is not met: never a plain OK. */
const provision=(r,reasonCode)=>({...r,reasonCode,status:r.status==='OK'?'PROVISION':r.status,...(r.status==='NG'?{reasonCode:reasonCode+'_NG'}:{})})
const stop=(r,status,reasonCode,extra={})=>({...r,...extra,status,reasonCode})
/** Outside a code limit: keep the D/C and state the reason and the assumption. */
const outside=(r,reasonCode,condition)=>({...r,reasonCode,conditions:[...new Set([...r.conditions,condition])],status:r.ratio>1?'NG':'OK'})
const at=g=>g?{span:g.span,xM:g.globalXM,comboId:g.comboId,caseId:g.caseId}:{}
const need=(...pairs)=>pairs.filter(([ok])=>!ok).map(([,code])=>code)

/** With shores (shoringModel) the spans are the deck segments between permanent supports and shores. */
export function constructionChecks({shoring=null,...input}){
 const r=deckChecks({...input,spansM:shoring?.segmentsM??input.spansM,widths:shoring?.supports.map(s=>s.widthMm)})
 if(!shoring)return r
 const names=x=>({...x,...(x.span?{spanName:shoring.spanNames[x.span-1]}:{}),...(x.support?{supportName:shoring.supportNames[x.support-1]}:{})})
 const D=input.dead.steel+input.dead.concrete+input.dead.reinforcement
 const slab=solveDeckBeam({spansM:shoring.segmentsM,loadsKnM:shoring.segmentsM.map(()=>D)}).reactionsKn
 const peak=input.envelope?.status==='ENVELOPE_ANALYSIS'?deckSupportReactionEnvelope(input.envelope).supports:null
 const shores=peak&&shoring.supports.map((s,i)=>({...s,RuKn:Math.max(0,peak[i].reactionKn),caseId:peak[i].caseId,slabKn:slab[i]})).filter(s=>s.shore)
 return {rows:r.rows.map(x=>({...names(x),basis:finite(x.ratio)?[...x.basis,'SHORE_DESIGN']:x.basis})),data:{...r.data,shores}}
}
function deckChecks({profile,geometry,spansM,supportWidthMm,widths,dead,envelope,form={}}){
 const S='construction',A='AISI S100-16 (2020) w/S3-22'
 const rows=[
  row(S,'C1','M_PLUS','kN·m/m',A+' F2.1, F3.1, App. 1 §1.1; Table B4.1-1'),row(S,'C2','M_MINUS','kN·m/m',A+' F2.1, F3.1, App. 1 §1.1; Table B4.1-1'),
  row(S,'C3','SHEAR','kN/m',A+' G2.1'),row(S,'C4','WEB_END','kN/m',A+' G5, Table G5-5'),
  row(S,'C5','WEB_INTERIOR','kN/m',A+' G5, Table G5-5'),row(S,'C6','M_V','—',A+' H2'),
  row(S,'C7','M_WEB','—',A+' H3'),row(S,'C8','DEFLECTION','mm','ANSI/SDI C-2017 §2.4.A.5.a'),
  row(S,'C9','FASTENER_SPACING','mm','ANSI/SDI C-2017 §3.1.B'),
 ]
 const all=(status,code)=>({rows:rows.map(r=>stop(r,status,code)),data:null})
 if(!geometry||envelope?.status!=='ENVELOPE_ANALYSIS')return all('INPUT_REQUIRED','NO_ANALYSIS')
 const g=envelope.governing,Fy=Number(profile.steelFyMPa),E=Number(profile.steelModulusMpa),nu=Number(profile.steelPoissonRatio)
 // AISI G2 and G5 define h as the flat portion of the web between the bends.
 const web=webFlatWidthMm(profile,geometry),t=geometry.designThicknessMm,pitch=Number(profile.pitchMm)
 const angle=geometry.webAngleDeg
 const limits=aisiDeckLimits(profile,geometry)
 // Outside Table B4.1-1: plate-buckling analysis with the phi of AISI §A1.2(c).
 const rational=phi=>limits.b4Ok?phi:Math.min(phi,RATIONAL_PHI)
 const mark=r=>limits.b4Ok||!finite(r.ratio)?r:outside(r,'B4_LIMITS','RATIONAL_DECK')
 const phiB=rational(DECK_PHI.aisiNonBoxFlexure)
 const eff=aisiDeckEffectivePair(geometry,profile,{FyMPa:Fy,EMPa:E,nu,phiB})
 const calculated=eff.status==='PRELIMINARY_EWM'
 const phiMp=pos(form.flexureAvailablePositive)?form.flexureAvailablePositive:calculated?eff.positive.phiMlocalKnMPerM:null
 const phiMn=pos(form.flexureAvailableNegative)?form.flexureAvailableNegative:calculated?eff.negative.phiMlocalKnMPerM:null
 const flex=(r,sectionResult,capacity,entered,action,demand)=>pos(capacity)
  ?mark(finish({...r,conditions:need([!pos(entered),'ENTERED_STRENGTH'])},{demand,capacity,...at(action),data:{Fy,limits,section:sectionResult,entered:pos(entered),phi:phiB}}))
  :stop(r,'REVIEW_REQUIRED','EWM_FAILED')
 rows[0]=flex(rows[0],eff.positive,phiMp,form.flexureAvailablePositive,g.Mmax,Math.max(0,g.Mmax.value))
 rows[1]=spansM.length===1?stop(rows[1],'NOT_APPLICABLE','SIMPLE_SPAN')
  :flex(rows[1],eff.negative,phiMn,form.flexureAvailableNegative,g.Mmin,Math.max(0,-g.Mmin.value))

 const g2=aisiG2UnstiffenedWebShear({webFlatMm:web,tMm:t,FyMPa:Fy,EMPa:E,nu,pitchMm:pitch,webAngleDeg:angle,aisib4Verified:true})
 if(pos(g2.nominalKnPerM)){g2.phi=rational(g2.phi);g2.availableKnPerM=g2.phi*g2.nominalKnPerM}
 const phiV=pos(form.shearAvailable)?form.shearAvailable:g2.availableKnPerM
 rows[2]=pos(phiV)?mark(finish({...rows[2],conditions:need([!pos(form.shearAvailable),'ENTERED_STRENGTH'])},{demand:Math.abs(g.Vabs.value),capacity:phiV,...at(g.Vabs),
  data:{...g2,Fy,webMm:web,tMm:t,entered:pos(form.shearAvailable)}})):stop(rows[2],'REVIEW_REQUIRED','SHEAR_INPUT')

 // Table G5-5: a multi-web deck fastened at more than 460 mm counts as unfastened.
 const fastened=profile.deckFastenedToSupport===true&&pos(profile.fastenerSpacingMm)&&profile.fastenerSpacingMm<=460
 const radius=profile.insideRadiusMm
 // A longer bearing is never weaker, so only the length within the table limits is counted.
 const width=i=>Number(widths?.[i]??supportWidthMm)
 const cripple=s=>{
  const flange=width(s.support-1),full=s.type==='END'?endBearing(flange,form):flange,used=Math.min(full,210*t,3*web),loadCase=s.type==='END'?'EOF':'IOF'
  let result=aisiDeckWebCrippling({tMm:t,FyMPa:Fy,webFlatMm:web,bearingMm:used,insideRadiusMm:radius,webAngleDeg:angle,pitchMm:pitch,
   loadCase,fastened,fastenerSpacingMm:profile.fastenerSpacingMm,connectionVerified:true})
  if(!pos(result.availableKnPerM)){
   // Outside Table G5-5: strip model of one web, phi not above that of the table.
   const strip=webStripStrength({tMm:t,FyMPa:Fy,EMPa:E,nu,webMm:geometry.webLengthMm,bearingMm:used,radiusMm:radius,webAngleDeg:angle}),phi=loadCase==='EOF'&&!fastened?.6:RATIONAL_PHI
   if(strip){
    const boundN=webCripplingUpperBoundN({tMm:t,FyMPa:Fy,webFlatMm:web,bearingMm:used,insideRadiusMm:radius,webAngleDeg:angle,loadCase,fastened})
    strip.stripN=strip.PnPerWebN;strip.boundN=boundN;if(boundN!==null)strip.PnPerWebN=Math.min(strip.stripN,boundN)
    const nominalKnPerM=strip.PnPerWebN*2/pitch;result={strip,loadCase,fastened,coefficientSet:{phi},PnPerWebN:strip.PnPerWebN,websPerM:2000/pitch,nominalKnPerM,availableKnPerM:phi*nominalKnPerM}}
  }else if(!limits.b4Ok){const phi=rational(result.coefficientSet.phi);result={...result,coefficientSet:{...result.coefficientSet,phi},availableKnPerM:phi*result.nominalKnPerM}}
  return {...s,bearingMm:used,bearingFullMm:full,result}
 }
 const supports=finite(radius)?deckSupportReactionEnvelope(envelope).supports.map(cripple):[]
 const connection=[fastened?'FASTENED':'UNFASTENED','SUPPORT_ATTACHMENT']
 for(const [index,type] of [[3,'END'],[4,'INTERIOR']]){
  const basis=type==='END'?[...connection,pos(form.endBearingMm)?'END_BEARING_ENTERED':'END_BEARING_HALF']:connection
  if(type==='INTERIOR'&&spansM.length===1){rows[index]=stop(rows[index],'NOT_APPLICABLE','SIMPLE_SPAN');continue}
  const list=supports.filter(s=>s.type===type)
  if(!list.length){rows[index]=stop(rows[index],'INPUT_REQUIRED','RADIUS');continue}
  const bad=list.find(s=>!pos(s.result.availableKnPerM))
  if(bad){rows[index]=stop(rows[index],'INPUT_REQUIRED','G5_LIMITS');continue}
  const dc=s=>s.reactionKn/s.result.availableKnPerM,w=list.reduce((a,b)=>dc(b)>dc(a)?b:a)
  rows[index]=finish({...rows[index],basis},{demand:Math.max(0,w.reactionKn),capacity:w.result.availableKnPerM,
   support:w.support,comboId:w.comboId,caseId:w.caseId,
   data:{...w.result,Fy,tMm:t,webMm:w.result.strip?geometry.webLengthMm:web,angle,bearingMm:w.bearingMm,bearingFullMm:w.bearingFullMm,radiusMm:radius}})
  rows[index]=w.result.strip?outside(rows[index],'G5_LIMITS','WEB_STRIP'):mark(rows[index])
 }

 const h2=aisiConstructionInteraction({envelope,momentPlusAvailable:phiMp,momentMinusAvailable:phiMn,shearAvailable:phiV,
  globalFlexureVerified:true,localFlexureVerified:true,distortionalVerified:true,shearVerified:true})
 if(h2.status==='SCREENING_ONLY'){
  const w=h2.governing,Ma=w.MKnM>=0?phiMp:phiMn
  const offset=spansM.slice(0,w.span-1).reduce((a,b)=>a+b,0)
  rows[5]=mark(finish({...rows[5],conditions:need([![form.flexureAvailablePositive,form.flexureAvailableNegative,form.shearAvailable].some(pos),'ENTERED_STRENGTH'])},{demand:w.ratio,capacity:1,
   span:w.span,xM:offset+w.xM,comboId:w.comboId,caseId:w.caseId,data:{M:Math.abs(w.MKnM),V:Math.abs(w.VKn),Ma,Va:phiV}}))
 }else rows[5]=stop(rows[5],'REVIEW_REQUIRED','COMPONENT_STRENGTH')

 const MnloKnM=calculated?Fy*eff.negative.effectiveSectionModulusMm3M/1e6:null
 // Project decision: Eq. H3-1 is always checked. The exception for webs at most
 // 254 mm apart at interior supports is not used.
 const h3=supports.length&&spansM.length>1?aisiMomentWebCripplingInteraction({envelope,nominalLocalMomentKnMPerM:MnloKnM,
  webResistanceBySupport:supports.map(s=>({PnPerWebN:s.result.PnPerWebN,phi:s.result.coefficientSet?.phi})),
  websPerM:2000/pitch,independentUnreinforcedWebsVerified:true,phiB}):null
 if(spansM.length===1)rows[6]=stop(rows[6],'NOT_APPLICABLE','SIMPLE_SPAN')
 else if(h3?.status==='SCREENING_ONLY'){
  const w=h3.governing
  rows[6]=mark(finish({...rows[6],basis:connection},
   {demand:w.ratio,capacity:1,support:w.support,comboId:w.comboId,caseId:w.caseId,
    data:{...w,Pn:supports[w.support-1].result.PnPerWebN/1000,phiW:supports[w.support-1].result.coefficientSet.phi,
     Mnlo:MnloKnM/(2000/pitch),phiB}}))
 }else rows[6]=stop(rows[6],'REVIEW_REQUIRED','COMPONENT_STRENGTH')

 if(calculated){
  const I=pos(form.deflectionInertiaMm4M)?form.deflectionInertiaMm4M:Math.min(eff.positive.inertiaMm4M,eff.negative.inertiaMm4M)
  const q=dead.steel+dead.concrete+dead.reinforcement,EI=E*I*1e-9
  const list=uniformDeflections(spansM,q,EI).map((mm,i)=>{
   const clearMm=Math.max(1,spansM[i]*1000-(width(i)+width(i+1))/2)
   const limit=Math.min(clearMm/CONSTRUCTION_DEFLECTION.ratio,CONSTRUCTION_DEFLECTION.maxMm)
   return {span:i+1,mm,limit,clearMm,ratio:mm/limit}
  })
  const w=list.reduce((a,b)=>b.ratio>a.ratio?b:a)
  rows[7]=finish({...rows[7]},{demand:w.mm,capacity:w.limit,span:w.span,
   data:{q,E,I,EI,clearMm:w.clearMm,entered:pos(form.deflectionInertiaMm4M)}})
 }else rows[7]=stop(rows[7],'REVIEW_REQUIRED','EWM_FAILED')
 rows[8]=pos(profile.fastenerSpacingMm)?finish(rows[8],{demand:profile.fastenerSpacingMm,capacity:ATTACHMENT_SPACING_MAX_MM,data:{s:profile.fastenerSpacingMm}}):stop(rows[8],'INPUT_REQUIRED','FASTENER_SPACING')
 // The widest support shows how much of its width the web crippling check counts.
 const widest=supports.reduce((a,b)=>!a||b.bearingFullMm>a.bearingFullMm?b:a,null)
 const bearing=widest&&{support:widest.support,end:widest.type==='END',bearingMm:widest.bearingMm,bearingFullMm:widest.bearingFullMm,tMm:t,webMm:web,radiusMm:radius}
 return {rows,data:{limits,effective:eff,g2,bearing,supports,phiMp,phiMn,phiV,angle,webMm:web,tMm:t}}
}

export function serviceChecks({profile,geometry,spansM,shored=false,dead,loads,envelope,factors,form:raw={},early=false}){
 const S='service',form={...SERVICE_DEFAULTS,...raw}
 const H=Number(profile?.slabTotalDepthMm),h=Number(profile?.deckDepthMm),pitch=Number(profile?.pitchMm)
 const fc=form.fcMPa,Fy=Number(profile?.steelFyMPa),tested=form.compositeMethod==='testedShearBond'
 const rows=[
  row(S,'S1','M_PLUS','kN·m/m',tested?'ANSI/SDI C-2017 App. 3, Eqs. A3-5a, A3-6a; §2.1.C.2':'ANSI/SDI C-2017 App. 2, Eqs. A2-8 to A2-16, A3-6a; §2.1.C.2'),
  row(S,'S2','BOND','kN/m',tested?'ANSI/SDI C-2017 App. 3, Eq. A3-1a':'ANSI/SDI C-2017 App. 2, Eq. A2-10; App. 3, Eqs. A3-1a, A3-2'),
  row(S,'S3','M_MINUS','kN·m/m','ANSI/SDI C-2017 §2.4.B.12; ACI 318-19 §22.2, §21.2.2, §7.3.3.1, §25.4.2'),
  row(S,'S4','SHEAR','kN/m','ANSI/SDI C-2017 §2.4.B.9, Eqs. 2.4.7b, 2.4.8b'),
  row(S,'S5','LIVE_DEFLECTION','mm','ANSI/SDI C-2017 §2.4.B.7.a, App. 5; ACI 318-19 Table 24.2.2'),
  row(S,'S6','TOTAL_DEFLECTION','mm','ANSI/SDI C-2017 §2.4.B.7.b, App. 5; ACI 318-19 Table 24.2.2'),
  row(S,'S7','TEMP_STEEL','mm²/m','ANSI/SDI C-2017 §2.4.B.15.a.1'),
  row(S,'S8','TOP_STEEL','—','ACI 318-19 §7.6.1.1, §7.7.2.2, §7.7.2.3, Table 24.3.2'),
  row(S,'S9','DETAIL','mm','ANSI/SDI C-2017 §2.4.B.6.a; ACI 318-19 Table 20.5.1.3.1'),
  row(S,'S11','STUD_MOMENT','kN·m/m','ANSI/SDI C-2017 App. 4, Eqs. A4-4 to A4-12a'),
  row(S,'S12','STUD_DETAIL','—','ANSI/SDI C-2017 §A4.1, §A4.3; AISC 360 §I3.2c, §I8'),
  row(S,'S13','CONCENTRATED','—','ANSI/SDI C-2017 §2.4.B.11.a, Eqs. 2.4.10 to 2.4.13; ASCE 7-16 §4.4'),
  row(S,'S14','WEAK_AXIS','—','ANSI/SDI C-2017 §2.4.B.11.b, Eqs. 2.4.14, 2.4.15b; ACI 318-19 §7.5, §7.6.1.1, §7.7.2.3'),
  row(S,'S15','PUNCHING','kN','ANSI/SDI C-2017 §2.4.B.10, Eq. 2.4.9b'),
 ]
 if(!geometry||envelope?.status!=='ENVELOPE_ANALYSIS')return {rows:rows.map(r=>stop(r,'INPUT_REQUIRED','NO_ANALYSIS')),data:null}
 if(!pos(fc))return {rows:rows.map(r=>stop(r,'INPUT_REQUIRED','FC')),data:null}
 const g=envelope.governing,fcBasis=['FC_SPECIFIED']
 const elongation=form.deckElongation,FyDesign=sdiDeckDesignFy(Fy,elongation)
 const steelConfirm=need([['atLeast10','below10'].includes(elongation),'DECK_ELONGATION'])
 // `early`: strength while the concrete still hardens, the limits apply to the specified f'c.
 const sdiConcrete=early||fc>=SDI_FC_MIN_MPA,sdiSteel=Fy>=SDI_FY_MIN_MPA,interior=spansM.length>1
 const classification=classifyCompositePositiveSection(geometry,profile,{fcMPa:fc,FyMPa:Fy,elongation,allowOutsideLimits:true})
 const steel=sdiPrequalifiedPositiveMoment(geometry,profile,{K:1,FyMPa:Fy,elongation,fcMPa:fc,EcMPa:form.EcMPa||undefined,
  qualifiedK:true,qualifiedProfile:true,allowOutsideLimits:true,sourceReference:'My only'})
 // S1: K x My (App. 2) or My with a separate tested bond check (App. 3).
 const emboss=!tested&&form.kMethod==='embossment'?sdiEmbossmentFactor(profile,geometry,form):null
 const given=tested?1:emboss?emboss.K:form.K
 // Without embossment data or a manufacturer K, the smallest K of Appendix 2 is used and the data is requested.
 const smallest=minimumEmbossmentK(profile,geometry),usable=pos(given)&&given<=1
 const minimumK=usable?null:smallest
 const K=usable?given:minimumK?.K
 // First limit of SDI C-2017 that is not met; the strength then follows from strength of materials.
 const limit=!sdiConcrete?'FC_BELOW_SDI':!sdiSteel?'FY_BELOW_SDI':H-h<50?'TOPPING'
  :!tested&&!appendix2Geometry(profile).ok?'APP2_LIMITS':emboss?.status==='OUTSIDE_LIMITS'?emboss.reasonCode:null
 const mech=limit?elasticCompositeMoment(geometry,profile,{fcMPa:sdiStrengthFc(fc),FyMPa:FyDesign,K:tested?1:Math.min(K??1,smallest?.K??1)}):null
 const over=!mech&&classification.classification==='OVER_REINFORCED'&&pos(K)
  ?sdiOverReinforcedMoment(geometry,profile,{fcMPa:fc,FyMPa:Fy,elongation,K,MyKnMPerM:steel.MyKnMPerM,allowOutsideLimits:true}):null
 // Inside the SDI limits the elastic stresses of the same section are checked too; the smaller strength counts.
 const elastic=!mech&&pos(K)?elasticCompositeMoment(geometry,profile,{fcMPa:sdiStrengthFc(fc),FyMPa:FyDesign,K}):null
 const sdiKnM=mech?null:over?over.availableKnMPerM:steel.phi*K*steel.MyKnMPerM
 // The demand is known even when the strength still waits for data.
 rows[0]={...rows[0],demand:Math.max(0,g.Mmax.value),...at(g.Mmax)}
 if(!pos(K)||!(mech||pos(steel.MyKnMPerM)))rows[0]=stop(rows[0],'INPUT_REQUIRED','K',{data:{...steel,K:null,Fy,FyDesign,elongation,H,classification}})
 else{
  const proof=tested?[]:minimumK?['K_MINIMUM']:emboss?need([!form.embossmentAssumed,'EMBOSSMENT_ASSUMED']):need([form.qualifiedK&&text(form.positiveSource),'K_CERT'],[form.qualifiedProfile,'PROFILE_MATCH'])
  rows[0]=finish({...rows[0],basis:[...fcBasis,...(emboss&&!minimumK&&!form.embossmentAssumed?['EMBOSSMENT_DRAWING']:[])],conditions:[...steelConfirm,...proof]},
   {demand:rows[0].demand,capacity:mech?mech.availableKnM:Math.min(sdiKnM,elastic?.availableKnM??Infinity),data:{...steel,mech,elastic,sdiKnM,
    interface:mech?{V:Math.abs(g.Vabs.value),tauMPa:interfaceShearStress(mech,Math.abs(g.Vabs.value),geometry,pitch)}:null,K,Fy,FyDesign,elongation,H,tested,classification,emboss,minimumK,over}})
  if(mech)rows[0]=outside(tested?rows[0]:outside(rows[0],limit,'BOND_STRESS'),limit,'MECHANICS_S1')
  else if(over?.status==='DECK_YIELDS')rows[0]=outside(rows[0],'OVER_REINFORCED_YIELDS','MECHANICS_S1')
 }
 // S2
 // With K the bond is part of Appendix 2. Its shear bond strength is written as the Vt that a uniformly
 // loaded slab reaches at K My (Eq. A3-2: V = 4M/L), and compared with the Appendix 3 factor 0.75.
 if(!tested){
  const s=rows[0].data,Mbond=s?.mech?s.mech.K*s.mech.steelKnM:pos(K)?K*steel.MyKnMPerM:null,L=spansM[(g.Mmax?.span??1)-1]
  if(!pos(Mbond)||!pos(L))rows[1]=stop(rows[1],'INPUT_REQUIRED','K')
  else{
   rows[1]=finish({...rows[1],basis:['BOND_FROM_K'],conditions:rows[0].conditions.filter(c=>c!=='MECHANICS_S1')},
    {demand:4*rows[0].demand/L,capacity:.75*4*Mbond/L,...at(g.Mmax),data:{fromK:true,Mu:rows[0].demand,Mbond,K:s?.mech?.K??K,L,Vt:4*Mbond/L,phi:.75}})
   if(limit)rows[1]=outside(rows[1],limit,'BOND_STRESS')
  }
 }
 else if(!pos(form.testedVtKnPerM))rows[1]=stop(rows[1],'INPUT_REQUIRED','VT')
 else rows[1]=finish({...rows[1],conditions:need([form.testedQualified&&text(form.testSource),'TEST_REPORT'],
   [form.testedGeometryMatch,'PROFILE_MATCH'],[form.testedMaterialMatch,'TEST_MATERIAL'],[form.testedSpanMatch,'TEST_SPAN'],[form.testedAnchorageMatch,'TEST_ANCHORAGE'])},
  {demand:Math.abs(g.Vabs.value),capacity:.75*form.testedVtKnPerM,...at(g.Vabs),data:{Vt:form.testedVtKnPerM,phi:.75}})
 // S3: each interior support.
 const keys=spansM.slice(1).map((_,i)=>String(i+2)),yes=Object.fromEntries(keys.map(k=>[k,true]))
 const designation=`D${form.topBarDiameterMm}A${form.topBarSpacingMm}`,bar=parseRebarDesignation(designation)
 const negatives=interior?compositeNegativeSupportChecks({envelope,profile,fcMPa:fc,rebarFyMPa:form.rebarFyMPa,topCoverMm:form.topCoverMm,
  designationBySupport:Object.fromEntries(keys.map(k=>[k,designation])),continuityBySupport:yes,anchorageBySupport:yes}).supports:[]
 if(!interior)rows[2]=stop(rows[2],'NOT_APPLICABLE','SIMPLE_SPAN')
 else if(bar.status!=='PARSED')rows[2]=stop(rows[2],'INPUT_REQUIRED','TOP_BAR')
 else if(negatives.some(n=>finite(n.details?.epsilonT)&&n.details.epsilonT<n.details.epsY+.003))
{
  const w=negatives.reduce((a,b)=>b.MuKnMPerM>a.MuKnMPerM?b:a),d=w.details
  rows[2]=provision(finish(rows[2],{demand:w.MuKnMPerM,capacity:d.reducedPhi*d.reducedNominalKnMPerM,support:w.support,comboId:w.comboId,caseId:w.caseId,
   data:{...d,phi:d.reducedPhi,designation,fyBar:form.rebarFyMPa}}),'NOT_TENSION_CONTROLLED')
 }
 else if(negatives.some(n=>!pos(n.phiMnKnMPerM)))rows[2]=stop(rows[2],'REVIEW_REQUIRED','NEGATIVE_SECTION')
 else{
  const w=negatives.reduce((a,b)=>b.ratio>a.ratio?b:a)
  const development=topBarDevelopment({diameterMm:bar.diameterMm,spacingMm:bar.spacingMm,coverMm:form.topCoverMm,fyMPa:form.rebarFyMPa,
   fcMPa:fc,lambda:sdiLambda(Number(profile.concreteUnitWeightKnM3)),depthMm:w.details.dMm})
  rows[2]=finish({...rows[2],basis:[...fcBasis,'BAR_CONTINUITY']},
   {demand:w.MuKnMPerM,capacity:w.phiMnKnMPerM,support:w.support,comboId:w.comboId,caseId:w.caseId,
    data:{...w.details,designation,fyBar:form.rebarFyMPa,fc,development}})
 }
 // S4: phi Vn = phi_v Vc + phi_s VD <= phi_v 0.332 sqrt(f'c) Ac; the limit has no lambda.
 const web=webFlatWidthMm(profile,geometry),angle=geometry.webAngleDeg
 const g2=aisiG2UnstiffenedWebShear({webFlatMm:web,tMm:geometry.designThicknessMm,FyMPa:FyDesign,EMPa:Number(profile.steelModulusMpa),
  nu:Number(profile.steelPoissonRatio),pitchMm:pitch,webAngleDeg:angle,aisib4Verified:true})
 if(!pos(g2.nominalKnPerM))rows[3]=stop(rows[3],'REVIEW_REQUIRED','SHEAR_INPUT')
 else{
  const autoAc=!pos(form.shearAreaMm2M),area=sdiShearArea(profile)
  const Ac=autoAc?area.AcMm2M:form.shearAreaMm2M
  const root=Math.sqrt(sdiStrengthFc(fc)),lambda=sdiLambda(Number(profile.concreteUnitWeightKnM3))
  const phiC=DECK_PHI.aciConcreteShear,phiS=.85,Vc=.166*lambda*root*Ac/1000,VD=g2.nominalKnPerM
  const sum=phiC*Vc+phiS*VD,cap=phiC*.332*root*Ac/1000
  rows[3]=finish({...rows[3],basis:fcBasis,conditions:[...steelConfirm,...need([autoAc||form.shearAreaVerified,'SHEAR_AREA'])]},
   {demand:Math.abs(g.Vabs.value),capacity:Math.min(sum,cap),...at(g.Vabs),
    data:{Ac,autoAc,area,H,h,wb:Number(profile.bottomFlatMm),FyDesign,pitch,lambda,fc:sdiStrengthFc(fc),phiC,phiS,Vc,VD,sum,cap}})
  if(!sdiConcrete||!sdiSteel)rows[3]=outside(rows[3],'SHEAR_BELOW_SDI','MECHANICS_S4')
 }
 // S5/S6: deflection on the composite section only.
 const stiffness=compositeSlabStiffness(geometry,profile,{fcMPa:fc})
 const EI=pos(form.verifiedEIknM2)?form.verifiedEIknM2:stiffness.EIknM2
 if(!pos(EI))for(const i of [4,5])rows[i]=stop(rows[i],'INPUT_REQUIRED','STIFFNESS_INPUT')
 else if(![form.deflectionRatio,form.totalDeflectionRatio].every(pos)||!finite(form.creepXi)||form.creepXi<0||
   !finite(form.sustainedLivePercent)||form.sustainedLivePercent<0||form.sustainedLivePercent>100)
  for(const i of [4,5])rows[i]=stop(rows[i],'INPUT_REQUIRED','DEFLECTION_INPUT')
 else{
  const slab=dead.steel+dead.concrete+dead.reinforcement,qSus=loads.col+loads.otherDead+(shored?slab:0),psi=form.sustainedLivePercent/100
  const live=patternedDeflections(spansM,loads.mell,EI),sustained=uniformDeflections(spansM,qSus,EI)
  const list=spansM.map((L,i)=>{
   const total=live[i]*(1+form.creepXi*psi)+sustained[i]*(1+form.creepXi)
   return {span:i+1,L,live:live[i],sustained:sustained[i],total,liveLimit:L*1000/form.deflectionRatio,totalLimit:L*1000/form.totalDeflectionRatio}
  })
  const data={stiffness,EI,entered:pos(form.verifiedEIknM2),qLive:loads.mell,qSus,psi,xi:form.creepXi,
   liveRatio:form.deflectionRatio,totalRatio:form.totalDeflectionRatio}
  const wl=list.reduce((a,b)=>b.live/b.liveLimit>a.live/a.liveLimit?b:a),wt=list.reduce((a,b)=>b.total/b.totalLimit>a.total/a.totalLimit?b:a)
  rows[4]=finish({...rows[4],basis:fcBasis},{demand:wl.live,capacity:wl.liveLimit,span:wl.span,data:{...data,...wl}})
  rows[5]=finish({...rows[5],basis:fcBasis},{demand:wt.total,capacity:wt.totalLimit,span:wt.span,data:{...data,...wt}})
 }
 // S7/S8/S9: reinforcement and detailing.
 const temp=aciSlabReinforcement({designation:`D${form.tempBarDiameterMm}A${form.tempBarSpacingMm}`,slabDepthMm:H,deckDepthMm:h,coverMm:form.topCoverMm||20})
 rows[6]=pos(temp.AsMm2M)&&pos(temp.requiredSdiTemperatureMm2M)
  ?finish(rows[6],{demand:temp.requiredSdiTemperatureMm2M,capacity:temp.AsMm2M,data:{designation:temp.normalized,topping:H-h,s:temp.spacingMm,sRecommended:Math.min(5*(H-h),450)}})
  :stop(rows[6],'INPUT_REQUIRED','TEMP_BAR')
 // Spacing is advice only: SDI §2.4.B.15 sets the area and excludes ACI §7.6.4, which leads to §24.4.3.3.
 if(rows[6].status==='OK'&&rows[6].data.s>rows[6].data.sRecommended)rows[6]={...rows[6],reasonCode:'TEMP_SPACING_ADVICE'}
 if(!interior)rows[7]=stop(rows[7],'NOT_APPLICABLE','SIMPLE_SPAN')
 else if(bar.status!=='PARSED')rows[7]=stop(rows[7],'INPUT_REQUIRED','TOP_BAR')
 else{
  // Table 24.3.2 crack control with fs = 2/3 fy (24.3.2.1).
  const fs=2/3*Number(form.rebarFyMPa),cc=Number(form.topCoverMm)||0
  const sCrack=pos(fs)?Math.min(380*280/fs-2.5*cc,300*280/fs):Infinity
  const AsMin=.0018*1000*H,sMax=Math.max(1,Math.min(3*H,450,sCrack)),area=AsMin/bar.AsMm2M,spacing=bar.spacingMm/sMax
  rows[7]=finish(rows[7],{demand:Math.max(area,spacing),capacity:1,data:{AsMin,As:bar.AsMm2M,sMax,sCrack,fs,cc,s:bar.spacingMm,H,designation,area,spacing}})
 }
 const room=coverItems({slabDepthMm:H,deckDepthMm:h,topCoverMm:form.topCoverMm,topBarMm:interior?form.topBarDiameterMm:0,tempBarMm:form.tempBarDiameterMm,tempBarDepthMm:form.tempBarDepthMm})
 const tight=room.reduce((a,b)=>b.ratio>a.ratio?b:a)
 rows[8]=!pos(form.topCoverMm)||!room.every(x=>finite(x.ratio))?stop(rows[8],'INPUT_REQUIRED','COVER')
  :finish(rows[8],{demand:tight.demand,capacity:tight.capacity,ratio:tight.ratio,data:{topping:H-h,items:room,governs:tight.id}})
 // S11, S12: headed studs on the supporting beams. S1 never counts them.
 const layout=studLayout(profile),material=studFromMaterialCode(profile.shearStudMaterialCode||'AWS_TYPE_B')
 if(!layout)for(const i of [9,10])rows[i]=stop(rows[i],'NOT_APPLICABLE','NO_STUDS')
 else{
  const Mno=rows[0].data?.mech?mech.K*mech.steelKnM:pos(K)?K*steel.MyKnMPerM:null,overReinforced=classification.classification==='OVER_REINFORCED'
  const m=studMomentStrength({geometry,profile,layout,fcMPa:sdiStrengthFc(fc),EcMPa:mech?.Ec??steel.Ec,FyMPa:FyDesign,FuMPa:material?.fuMPa,MnoKnM:Mno})
  if(!m)rows[9]=stop(rows[9],'INPUT_REQUIRED','K')
  else{
   // Over-reinforced: concrete governs and studs add nothing beyond full bond (Eq. A4-12a).
   const full=!overReinforced?null:mech?Math.min(mech.phiS*mech.steelKnM,mech.phiC*mech.concreteKnM)
    :sdiOverReinforcedMoment(geometry,profile,{fcMPa:fc,FyMPa:Fy,elongation,K:1,MyKnMPerM:steel.MyKnMPerM,allowOutsideLimits:true}).availableKnMPerM
   rows[9]=finish({...rows[9],basis:[...fcBasis,'STUD_LAYOUT'],conditions:[...rows[0].conditions.filter(c=>c!=='MECHANICS_S1'&&c!=='BOND_STRESS'),
     ...need([material.application==='HEADED_STUD_REFERENCE','STUD_MATERIAL'],[sdiStudDiameter(layout.d),'STUD_DIAMETER'])]},
    {demand:rows[0].demand,capacity:full??.85*m.MnKnM,...at(g.Mmax),data:{...m,layout,material,full,phi:.85,Fy:FyDesign,fc:sdiStrengthFc(fc),Ec:mech?.Ec??steel.Ec}})
   const concreteLimit=!sdiConcrete?'FC_BELOW_SDI':!sdiSteel?'FY_BELOW_SDI':H-h<50?'TOPPING':null
   if(concreteLimit)rows[9]=outside(rows[9],concreteLimit,'MECHANICS_S11')
  }
  const items=studDetailing(profile,layout),w=items.reduce((a,b)=>b.ratio>a.ratio?b:a)
  rows[10]=finish({...rows[10],basis:['STUD_LAYOUT'],reasonCode:items.some(x=>!(x.provided>0))?'STUD_NO_ROOM':null},{demand:w.ratio,capacity:1,data:{layout,items,governs:w.id}})
 }
 // S13 to S15: one concentrated live load in place of the uniform live load.
 const P=form.concentratedKn,b2Mm=form.concentratedB2Mm,b3Mm=form.concentratedB3Mm,toppingMm=form.rigidToppingMm??0,hcMm=H-h
 if(early||P===0||P===null)for(const i of [11,12,13])rows[i]=stop(rows[i],'NOT_APPLICABLE','NO_CONCENTRATED')
 else if(![P,b2Mm,b3Mm,hcMm].every(pos)||!finite(toppingMm)||toppingMm<0)for(const i of [11,12,13])rows[i]=stop(rows[i],'INPUT_REQUIRED','CONCENTRATED_INPUT')
 else{
  const k={...defaultDesignFactors.service,...factors?.service},PuKn=k.live*P,shape={b2Mm,toppingMm,hcMm,HMm:H}
  const qDead=k.dead*(dead.steel+dead.concrete+dead.reinforcement)+k.col*loads.col+k.otherDead*loads.otherDead
  const w=concentratedActions({spansM,qDeadKnM:qDead,PuKn,PKn:P,EIknM2:EI,...shape})
  const part=(id,action,capacity)=>({id,...action,capacity,ratio:action.value/capacity})
  const strength=i=>pos(rows[i].capacity)?rows[i].capacity:null
  const needed=[['S1',w.Mplus,0],...(interior?[['S3',w.Mminus,2]]:[]),['S4',w.V,3],...(tested?[['S2',w.V,1]]:[])]
  const load={P,PuKn,gammaL:k.live,b2Mm,b3Mm,toppingMm,hcMm,H,qDead,spansM}
  if(needed.some(([,,i])=>!strength(i))||!w.deflection||!pos(form.deflectionRatio))rows[11]=stop(rows[11],'INPUT_REQUIRED','CONCENTRATED_STRENGTH')
  else{
   const parts=[...needed.map(([id,a,i])=>part(id,a,strength(i))),part('S5',w.deflection,w.deflection.deflectedLMm/form.deflectionRatio)]
   const worst=parts.reduce((a,b)=>b.ratio>a.ratio?b:a)
   rows[11]=finish({...rows[11],basis:['CONCENTRATED_SINGLE'],conditions:[...new Set(needed.flatMap(([,,i])=>rows[i].conditions))]},
    {demand:worst.ratio,capacity:1,span:worst.span,xM:worst.xM,data:{...load,parts,governs:worst.id}})
  }
  // S14: only the distribution bars run across the ribs. Default level: directly under the top bars.
  const db=form.tempBarDiameterMm,auto=!pos(form.tempBarDepthMm)
  const dMm=auto?Math.min((Number(form.topCoverMm)||0)+(interior?Number(form.topBarDiameterMm)||0:0)+db/2,hcMm-db/2):form.tempBarDepthMm
  const flexure=dMm+db/2<=hcMm+1e-9?toppingFlexure({AsMm2M:temp.AsMm2M,fyMPa:form.rebarFyMPa,fcMPa:sdiStrengthFc(fc),dMm}):null
  if(!flexure)rows[12]=stop(rows[12],'INPUT_REQUIRED','WEAK_AXIS_INPUT')
  else{
   const m=weakAxisMoment({spansM,PuKn,b3Mm,...shape}),AsMin=.0018*1000*hcMm,sMax=Math.min(3*hcMm,450)
   const items={moment:m.MwaKnM/flexure.phiMnKnM,area:AsMin/temp.AsMm2M,spacing:temp.spacingMm/sMax}
   rows[12]=finish({...rows[12],basis:[...fcBasis,'DISTRIBUTION_LEVEL']},{demand:Math.max(...Object.values(items)),capacity:1,span:m.span,
    data:{...load,...m,...flexure,items,AsMin,sMax,auto,dMm,As:temp.AsMm2M,s:temp.spacingMm,designation:temp.normalized,fy:form.rebarFyMPa,fc:sdiStrengthFc(fc)}})
   if(!flexure.tensionControlled)rows[12]=provision(rows[12],'NOT_TENSION_CONTROLLED')
  }
  const punch=punchingStrength({b2Mm,b3Mm,hcMm,fcMPa:sdiStrengthFc(fc)})
  rows[13]=finish({...rows[13],basis:fcBasis},{demand:PuKn,capacity:punch.VprKn,data:{...load,...punch,fc:sdiStrengthFc(fc)}})
 }
 return {rows,data:{classification,negatives,stiffness,designation,g2}}
}

/**
 * Slab strength when the shores are removed: slab weight and the wet-concrete
 * live load on the permanent spans, concrete at 75% of f'c (SDI C-2017 §3.1.A).
 */
export function shoreRemovalCheck({profile,geometry,spansM,dead,loads,factors,form={}}){
 const r=row('service','S10','SHORE_REMOVAL','—',"ANSI/SDI C-2017 §3.1.A; §2.4.B; ACI 318-19 §22.2, §21.2.2, §26.11.2.1")
 if(!geometry||!pos(form.fcMPa))return stop(r,'INPUT_REQUIRED',geometry?'FC':'NO_ANALYSIS')
 const load={col:0,otherDead:0,mell:loads.construction.constructionLive,point:0,line:0},fcEarly=SHORE_REMOVAL_STRENGTH_RATIO*form.fcMPa
 const envelope=designDeckComboEnvelope({stage:'service',dead,loads:load,spansM,factors:factors.service})
 const checks=serviceChecks({profile,geometry,spansM,dead,loads:load,envelope,early:true,form:{...form,fcMPa:fcEarly,EcMPa:null,verifiedEIknM2:null}}).rows
 const needed=checks.filter(x=>['S1','S3','S4'].includes(x.id)&&x.status!=='NOT_APPLICABLE'),missing=needed.filter(x=>!finite(x.ratio))
 if(!needed.length||missing.length)return stop(r,'INPUT_REQUIRED',missing.length?'EARLY_INPUT':'NO_ANALYSIS',{data:{missing:missing.map(x=>x.id)}})
 const w=needed.reduce((a,b)=>b.ratio>a.ratio?b:a),s3=needed.find(x=>x.id==='S3')
 // ACI 318-19 §26.11.2.1(c) asks for strength at the actual concrete strength. Phi follows Table 21.2.2; §7.3.3.1 is checked in S3 with the specified f'c.
 const reduced=s3?.reasonCode?.startsWith('NOT_TENSION_CONTROLLED')?{epsilonT:s3.data.epsilonT,limit:s3.data.epsY+.003,phi:s3.data.phi}:null
 const out=finish({...r,basis:['SHORE_REMOVAL']},{demand:w.ratio,capacity:1,span:w.span,xM:w.xM,support:w.support,comboId:w.comboId,caseId:w.caseId,
  data:{fcEarly,slab:dead.steel+dead.concrete+dead.reinforcement,live:load.mell,reduced,parts:needed.map(({id,demand,capacity,ratio})=>({id,demand,capacity,ratio}))}})
 return reduced&&out.status==='OK'?{...out,reasonCode:'EARLY_REDUCED_PHI'}:out
}
export function deckCompleteChecks(input){
 const construction=constructionChecks({...input,envelope:input.envelopes?.construction,form:input.forms?.construction??{}})
 const service=serviceChecks({...input,shored:Boolean(input.shoring),loads:input.loads.service,envelope:input.envelopes?.service,form:input.forms?.service??{}})
 if(input.shoring)service.rows.splice(9,0,shoreRemovalCheck({...input,factors:input.factors??defaultDesignFactors,form:input.forms?.service}))
 if(input.profile.libraryId)for(const list of [construction.rows,service.rows])list[0]={...list[0],basis:[...list[0].basis,'PROFILE_DRAWING']}
 const rows=[...construction.rows,...service.rows]
 const governing=list=>list.filter(r=>finite(r.ratio)).reduce((a,b)=>!a||b.ratio>a.ratio?b:a,null)
 const summary=list=>{
  const active=list.filter(r=>r.status!=='NOT_APPLICABLE')
  const status=active.some(r=>r.status==='NG')?'NG'
   :active.some(r=>r.status==='INPUT_REQUIRED'||r.status==='REVIEW_REQUIRED')?'INCOMPLETE'
   :active.some(r=>r.status==='PROVISION')?'PROVISION'
   :active.length?'OK':'NOT_APPLICABLE'
  return {status,decidedBy:status==='OK'||status==='NOT_APPLICABLE'?[]:active.filter(r=>r.status===status||status==='INCOMPLETE'&&['INPUT_REQUIRED','REVIEW_REQUIRED'].includes(r.status)).map(r=>r.id),governing:governing(active),maxRatio:governing(active)?.ratio??null,
   checked:active.filter(r=>finite(r.ratio)).length,total:active.length,
   conditions:[...new Set(active.flatMap(r=>r.conditions))],basis:[...new Set(active.flatMap(r=>r.basis))]}
 }
 const warnings=[]
 const c=input.loads.construction
 if((c.constructionLive<constructionDefaultLoads.constructionLive-.005||c.prePourLive<constructionDefaultLoads.prePourLive-.01||c.point<constructionDefaultLoads.point-.005))warnings.push('CONSTRUCTION_LOAD_LOW')
 const low=k=>Object.entries(defaultDesignFactors[k]).some(([f,v])=>input.factors?.[k]&&input.factors[k][f]<v),lowStages=['construction','service'].filter(low)
 if(lowStages.length)warnings.push('FACTOR_LOW')
 if(input.forms?.service?.staleConfirmations?.length)warnings.push('CONFIRMATION_STALE')
 // A pass with load factors below the LRFD values is never labelled as a plain OK.
 const label=(s,applies)=>applies&&s.status==='OK'?{...s,status:'OK_LOW_FACTORS'}:s
 return {rows,construction:{...construction,summary:label(summary(construction.rows),lowStages.includes('construction'))},service:{...service,summary:label(summary(service.rows),lowStages.includes('service'))},
  overall:label(summary(rows),lowStages.length>0),warnings,exclusions:SCOPE_EXCLUSIONS}
}
