/**
 * SDI-style positive flexural TRIAL, deliberately outside qualified design
 * if concrete f'c < 21 MPa or K / embossment is unverified.
 *
 * Numeric preview uses actual assumed f'c (never clamps it up to 21).
 * No PASS, no verified phiMn, and no entry into an overall code-qualified D/C.
 * This calculation assumes full composite action and uses SDI Appendix 5's
 * topping-only cracked section; if neutral axis enters ribs, it is unavailable.
 */
import {crackedSteelTransformedSlabSection} from './crackedCompositeSection.js'
import {classifyCompositePositiveSection} from './compositeServiceDesign.js'
import {DECK_PHI,sdiStrengthFc,sdiDeckDesignFy,sdiConcreteModulus,SDI_FC_MIN_MPA} from './lrfdResistanceFactors.js'

const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
export function trialPositiveFlexure({
 geometry,profile,fcMPa,FyMPa,elongation,K,demandKnMPerM,
 confirmedConcrete=false,qualifiedK=false,qualifiedProfile=false,
 sourceReference=''
}={}){
 const unavailable=(reason,extra={})=>({
  status:'INPUT_REQUIRED',trialRatio:null,trialPhiMnKnMPerM:null,
  codeQualified:false,reason,...extra
 })
 if(!geometry||!profile||![fcMPa,FyMPa,K].every(positive)||K>1)
  return unavailable('Enter geometry, concrete f_c, steel Fy and an explicit trial K in (0,1].')
 const classification=classifyCompositePositiveSection(geometry,profile,{fcMPa,FyMPa,elongation})
 if(classification.status!=='CALCULATED')
  return unavailable(classification.reason||'Composite geometry classification unavailable.',{classification})
 if(classification.classification!=='UNDER_REINFORCED')
  return unavailable('Over-reinforced deck: under-reinforced KMy preview is not valid.',{classification})
 const Es=Number(profile.steelModulusMpa??203000)
 const Ec=sdiConcreteModulus(sdiStrengthFc(fcMPa),Number(profile.concreteUnitWeightKnM3))
 const H=Number(profile.slabTotalDepthMm),hDeck=Number(profile.deckDepthMm)
 const cover=H-hDeck,d=H-geometry.gross.centroidYmm
 if(![Es,Ec,cover,d].every(positive))
  return unavailable('Steel, concrete modulus or slab geometry invalid.',{classification})
 let section
 try{
  section=crackedSteelTransformedSlabSection({
   steelAreaPerWidth:geometry.gross.areaMm2M,
   fullSteelInertiaPerWidth:geometry.gross.inertiaMm4M,
   stripWidth:1000,deckCentroidDepth:d,concreteCover:cover,
   steelModulus:Es,concreteModulus:Ec
  })
 }catch(err){return unavailable(err.message,{classification})}
 if(section.status!=='COMPUTED')
  return unavailable(section.reason||'Compression neutral axis enters steel deck ribs; use rib-aware composite analysis.',{classification})
 const y=H-section.neutralAxisFromTop
 if(!positive(y))return unavailable('Invalid distance from steel deck bottom to neutral axis.',{classification})
 const My=sdiDeckDesignFy(FyMPa,elongation)*section.crackedInertiaTransformedToSteel/y/1e6
 const trialPhiMnKnMPerM=DECK_PHI.sdiPrequalifiedCompositeFlexure*K*My
 const demand=Number(demandKnMPerM)
 const trialRatio=positive(trialPhiMnKnMPerM)&&Number.isFinite(demand)&&demand>=0
  ?demand/trialPhiMnKnMPerM:null
 const concreteWithinSDI=fcMPa>=SDI_FC_MIN_MPA
 const allQualified=concreteWithinSDI&&confirmedConcrete&&qualifiedK&&qualifiedProfile&&
  Boolean(String(sourceReference).trim())
 return {
  status:allQualified?'QUALIFIED_INPUTS_TRIAL_CROSSCHECK':'TRIAL_ONLY_OUTSIDE_OR_UNVERIFIED_SCOPE',
  codeQualified:allQualified,
  concreteWithinSDI,confirmedConcrete,
  fcMPa,K,FyMPa,EcMPa:Ec,MyKnMPerM:My,trialPhiMnKnMPerM,
  demandKnMPerM:Number.isFinite(demand)?demand:null,trialRatio,
  yccMm:section.neutralAxisFromTop,IcrMm4PerM:section.crackedInertiaTransformedToSteel,
  classification,reason:!concreteWithinSDI
   ?'Concrete below ANSI/SDI C-2017 §2.1.D.2 minimum 21 MPa: numerical D/C is NON-CODE trial only, NOT PASS.'
   :!allQualified
    ?'Concrete/K/profile certification incomplete: trial D/C is not a code-qualified result.'
    :'Inputs verified for mathematical cross-check; full deck design still requires other limit-state checks.',
  note:'Do not replace f_c with 21 MPa, assume an unqualified K is conservative, or apply trial capacity to final code D/C.'
 }
}
