import {DECK_PHI} from './lrfdResistanceFactors.js'
/**
 * DeckSlab strength-check groundwork, based on verified manufacturer-specific
 * resistance data. Demand MUST be factored per 1-m strip from combo envelope.
 *
 * AISI S100 / FDDM2 bare steel deck:
 * LRFD available flexural moment = phi_b Fy S_eff for the qualified profile;
 * positive / negative compression faces use their own effective S.
 * This is applicable only when the profile/material manufacturer's design
 * properties and governing buckling limit states authorize this calculation.
 *
 * SDI C-2017 composite service: positive bending is governed by qualified
 * deck-to-concrete bond / prequalified K, and negative flexure requires top
 * reinforcement/continuity. Accept *verified available resistance* inputs
 * only; gross geometry is not a composite strength model.
 */
export const STRENGTH_LIMITS=Object.freeze({
  construction:['M_PLUS','M_MINUS','V','WEB_CRIPPLING','DEFLECTION','PONDING','POINT_LOAD'],
  service:['M_PLUS','M_MINUS','V','SHEAR_BOND','DEFLECTION','PUNCHING','TOP_REBAR'],
});
const finitePositive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
const validSource=(s)=>typeof s==='string'&&s.trim().length>=5
export function qualifiedBareDeckFlexure(properties){
  const p=properties||{}
  if(!p.confirmed||!validSource(p.sourceReference)||
    ![p.FyMPa,p.effectiveSPositiveMm3PerM,p.effectiveSNegativeMm3PerM].every(finitePositive))
    return {status:'REVIEW_REQUIRED',reason:'Provide qualified manufacturer effective Sp/Sn (mm³/m), steel Fy (MPa), source and engineer confirmation.'}
  if(p.phiB!==undefined && (!(typeof p.phiB==='number'&&Number.isFinite(p.phiB))||p.phiB<=0||p.phiB>1))
    return {status:'INVALID_INPUT',reason:'Resistance factor must be within (0,1].'}
  const phiB=p.phiB??DECK_PHI.aisiNonBoxFlexure
  return {status:'QUALIFIED_INPUT',
    positiveMomentKnMPerM:phiB*p.FyMPa*p.effectiveSPositiveMm3PerM/1e6,
    negativeMomentKnMPerM:phiB*p.FyMPa*p.effectiveSNegativeMm3PerM/1e6,
    sourceReference:p.sourceReference,phiB,
    warning:'Section modulus must be code-qualified effective design modulus for the governing cold-formed steel limit states, not gross S.'}
}
function assess(demand,available,metadata={}){
  if(!finitePositive(available))return {status:'REVIEW_REQUIRED',demand,available:null,ratio:null,...metadata}
  const ratio=demand/available
  return {status:'SCREENING_ONLY',demand,available,ratio,numericalWithinLimit:ratio<=1,...metadata}
}
export function checkDeckStageStrength({stage,envelope,bareSteel,serviceResistances}){
  if(!['construction','service'].includes(stage)||envelope?.status!=='ENVELOPE_ANALYSIS' || envelope.stage!==stage)
    return {status:'NOT_AVAILABLE',reason:'Require a valid Construction/Service factored combo envelope.'}
  const g=envelope.governing
  const plus=Math.max(0,g.Mmax.value),minus=Math.max(0,-g.Mmin.value)
  const shear=Math.abs(g.Vabs.value)
  const source=stage==='construction'?bareSteel?.sourceReference:serviceResistances?.sourceReference
  const bare=stage==='construction'?qualifiedBareDeckFlexure(bareSteel):null
  const qualifiedService=stage==='service'&&serviceResistances?.confirmed&&validSource(source)
  const capacities=stage==='construction'
    ?{M_PLUS:bare?.status==='QUALIFIED_INPUT'?bare.positiveMomentKnMPerM:null,
      M_MINUS:bare?.status==='QUALIFIED_INPUT'?bare.negativeMomentKnMPerM:null,
      V:bareSteel?.shearResistanceQualified?bareSteel.shearAvailableKnPerM:null}
    :{M_PLUS:qualifiedService?serviceResistances.positiveMomentKnMPerM:null,
      M_MINUS:qualifiedService&&serviceResistances.negativeMomentRebarVerified?serviceResistances.negativeMomentKnMPerM:null,
      V:qualifiedService?serviceResistances.shearKnPerM:null}
  const demands={M_PLUS:plus,M_MINUS:minus,V:shear}
  const governing={M_PLUS:g.Mmax,M_MINUS:g.Mmin,V:g.Vabs}
  const core=['M_PLUS','M_MINUS','V'].map(key=>({
    key,...assess(demands[key],capacities[key],{
      governing:governing[key],sourceReference:source||null,
      ...(key==='M_MINUS'&&stage==='service'?{requiresTopReinforcement:true}:{})
    })
  }))
  const pending=STRENGTH_LIMITS[stage].filter(k=>!['M_PLUS','M_MINUS','V'].includes(k))
    .map(key=>({key,status:key==='POINT_LOAD'&&envelope.combinations?.some(c=>c.pointLoad?.designKn>0)?'INCLUDED':'REVIEW_REQUIRED',reason:{
      WEB_CRIPPLING:'AISI support reaction check requires bearing length, web flat dimensions, edge/interior condition and material.',
      DEFLECTION:'Serviceability check requires stage-specific effective inertia, applicable unfactored loads and code limits.',
      PONDING:'Wet concrete ponding requires shoring/deflected deck load interaction and construction sequence.',
      POINT_LOAD:'Analyzed as combination C-POINT and included in the M+, M− and V demands above when P_CONST is greater than zero.',
      SHEAR_BOND:'Deck-concrete longitudinal shear transfer needs profile qualification/test K or bond method data.',
      PUNCHING:'Punched/concentrated service loading requires load location/footprint and transverse distribution.',
      TOP_REBAR:'Continuous service moment requires verified negative-moment top reinforcement, anchorage and ACI 318 check.'
    }[key]}))
  const reviewed=core.filter(c=>c.status==='SCREENING_ONLY')
  return {status:reviewed.length?'PARTIAL_STRENGTH_SCREEN':'REVIEW_REQUIRED',
    stage,checks:[...core,...pending],
    strongestReviewedRatio:reviewed.length?Math.max(...reviewed.map(c=>c.ratio)):null,
    sourceReference:source||null,
    canApproveDesign:false,
    warning:'Partial numeric screening only; unverified SDI/AISI limit states, code combos and load placement prevent a final D/C approval.'}
}
