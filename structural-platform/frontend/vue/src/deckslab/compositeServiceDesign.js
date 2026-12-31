/**
 * Service LRFD flexure and longitudinal bond, ANSI/SDI C-2017 Appendix 2/3,
 * ACI 318 negative moment top reinforcement.
 *
 * Only named, qualified profile-specific resistance data can unlock an
 * engineering numerical D/C. Prequalified (A2) and tested shear-bond (A3)
 * are ALTERNATIVE pathways; NEVER add their resistance values.
 */
import {sdiPrequalifiedPositiveMoment,sdiNegativeMomentTopRebar} from './sdiCompositeMoment.js'
import {sdiStrengthFc,sdiBeta1,sdiDeckDesignFy} from './lrfdResistanceFactors.js'
import {parseRebarDesignation} from './sdiServiceLimitStates.js'

const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const review=(reason,extra={})=>({status:'REVIEW_REQUIRED',reason,...extra});
/** A2-5/6 and A3-3/4 distinguish under- vs over-reinforced composite deck. */
export function classifyCompositePositiveSection(geometry,profile,{fcMPa,FyMPa,elongation,allowOutsideLimits=false}={}){
 const As=geometry?.gross?.areaMm2M,d=Number(profile?.slabTotalDepthMm)-geometry?.gross?.centroidYmm,
  h=Number(profile?.slabTotalDepthMm),dd=Number(profile?.deckDepthMm),
  Es=Number(profile?.steelModulusMpa??203000);
 if(![As,d,h,dd,fcMPa,FyMPa,Es].every(positive)||(h-dd<50&&!allowOutsideLimits))
  return review('Require verified steel/concrete geometry and ≥50 mm concrete topping above flute crest.');
 const FyDesign=sdiDeckDesignFy(FyMPa,elongation);
 const b=1000,fcDesign=sdiStrengthFc(fcMPa),bet=sdiBeta1(fcDesign);
 const ratio=As*FyDesign/(.85*fcDesign*d*b*bet);
 const balanced=.003*(h-dd)/( (FyDesign/Es+.003)*d );
 return {status:'CALCULATED',compressionRatio:ratio,balancedRatio:balanced,
  classification:ratio<balanced?'UNDER_REINFORCED':'OVER_REINFORCED',
  dMm:d,beta1:bet,fcDesignMPa:fcDesign,toppingMm:h-dd,
  clauses:['ANSI/SDI C-2017 A2-5/A2-6','A3-3/A3-4']};
}
/**
 * Over-reinforced positive moment, Eqs. A3-6a to A3-9 (repeated in A2.2.2):
 * phi_c f'c b beta1 c (d - beta1 c/2) <= phi_s K My. The equation holds only while
 * no part of the deck yields, so the bottom fibre strain is checked as well.
 */
export function sdiOverReinforcedMoment(geometry,profile,{fcMPa,FyMPa,elongation,K=1,MyKnMPerM,allowOutsideLimits=false}={}){
 const c0=classifyCompositePositiveSection(geometry,profile,{fcMPa,FyMPa,elongation,allowOutsideLimits});
 if(c0.status!=='CALCULATED'||!positive(MyKnMPerM)||!positive(K))return review('Section data required.');
 const Es=Number(profile.steelModulusMpa??203000),d=c0.dMm,fc=c0.fcDesignMPa,b1=c0.beta1,ecu=.003,b=1000;
 const rho=geometry.gross.areaMm2M/(b*d),m=Es*ecu/(fc*b1),h=Number(profile.slabTotalDepthMm);
 const c=d*(Math.sqrt(rho*m+(rho*m/2)**2)-rho*m/2),bottomStrain=ecu*(h-c)/c;
 const yieldStrain=sdiDeckDesignFy(FyMPa,elongation)/Es,phiC=.65,phiS=.85;
 const concreteKnMPerM=fc*b*b1*c*(d-b1*c/2)/1e6,limitKnMPerM=phiS*K*MyKnMPerM;
 // Deck partly yielded: same stress block and strains, steel stress capped at the design yield stress.
 // As in Eq. A3-6a the steel force acts at the deck centroid; its own bending is left out, which is on the safe side.
 const fyd=yieldStrain*Es,per=1000/Number(profile.pitchMm),yielded=bottomStrain>yieldStrain;
 const steel=x=>{let T=0;
  for(const s of geometry.segments)for(let i=0;i<60;i++){
   const y=s.y1+(s.y2-s.y1)*(i+.5)/60,z=h-y,F=s.area*per/60*Math.max(-fyd,Math.min(fyd,Es*ecu*(z-x)/x));T+=F;
  }return T};
 let lo=1,hi=h;if(yielded)for(let i=0;i<60;i++){const x=(lo+hi)/2;fc*b*b1*x<steel(x)?lo=x:hi=x}
 const cy=yielded?(lo+hi)/2:null;
 const yieldedKnMPerM=yielded?fc*b*b1*cy*(d-b1*cy/2)/1e6:null;
 if(yielded)return {status:'DECK_YIELDS',rho,m,cMm:c,bottomStrain,yieldStrain,phiC,phiS,concreteKnMPerM:yieldedKnMPerM,cYieldedMm:cy,
  limitKnMPerM,availableKnMPerM:Math.min(phiC*yieldedKnMPerM,limitKnMPerM)};
 return {status:'CALCULATED',rho,m,cMm:c,bottomStrain,yieldStrain,phiC,phiS,
  concreteKnMPerM,limitKnMPerM,availableKnMPerM:Math.min(phiC*concreteKnMPerM,limitKnMPerM)};
}
/** Appendix 2 §A2.1.2: web 55° to 90° from horizontal, deck depth up to 3 in. */
export function appendix2Geometry(profile){
 const offset=(Number(profile?.pitchMm)-Number(profile?.topFlatMm)-Number(profile?.bottomFlatMm))/2,h=Number(profile?.deckDepthMm);
 const webAngleDeg=Math.atan2(h,offset)*180/Math.PI;
 return {webAngleDeg,ok:h<=76.2&&webAngleDeg>=55&&webAngleDeg<=90};
}
/** SDI A3-1a Vr=0.75Vt, tested Vt from T-CD.
 * Beam span is NOT silently used as a universal transferable test shear span.
 */
export function qualifiedSdiShearBond({
 testedVtKnPerM,sourceReference,qualified=false,
 matchingGeometry=false,matchingMaterial=false,
 matchingShearSpan=false,matchingAnchorage=false
}={}){
 const checks={qualified,matchingGeometry,matchingMaterial,matchingShearSpan,matchingAnchorage};
 if(!positive(testedVtKnPerM)||!String(sourceReference||'').trim()||
    !Object.values(checks).every(Boolean))
  return review('Require T-CD tested Vt (nominal), report/source, and matching profile, material, shear span/loading arrangement and anchorage.',{checks});
 const phi=.75;
 return {status:'QUALIFIED_TEST_INPUT',testedVtKnPerM,phi,
  availableKnPerM:phi*testedVtKnPerM,sourceReference,
  equation:'ANSI/SDI C-2017 Appendix 3 Eq A3-1a',
  warning:'A3-2 w_r=2V_r/L applies to its supported uniformly loaded design model; continuous spans need verified appropriate shear span and force distribution.'};
}
export function compositePositiveStrength({geometry,profile,method='prequalified',input={}}={}){
 const classification=classifyCompositePositiveSection(geometry,profile,{
  fcMPa:input.fcMPa,FyMPa:input.FyMPa,elongation:input.elongation
 });
 if(classification.status!=='CALCULATED')return review(classification.reason,{classification});
 if(classification.classification!=='UNDER_REINFORCED')
  return review('Over-reinforced section: A2/A3 concrete-controlled flexure requires separate calculation; do not use the under-reinforced KMy or My formula.',{classification});
 if(method==='prequalified'){
  if(!appendix2Geometry(profile).ok)return review('Outside SDI C-2017 Appendix 2 limits: web angle 55 to 90 degrees and deck depth up to 76 mm.',{classification});
  const r=sdiPrequalifiedPositiveMoment(geometry,profile,{
   K:input.K,FyMPa:input.FyMPa,elongation:input.elongation,fcMPa:input.fcMPa,
   EcMPa:input.EcMPa,qualifiedK:input.qualifiedK,
   qualifiedProfile:input.qualifiedProfile,sourceReference:input.sourceReference
  });
  if(r.status!=='QUALIFIED_PREQUALIFIED_SECTION')return review(r.reason||'SDI Appendix 2 qualification missing',{classification});
  return {status:'RESISTANCE_AVAILABLE',method,classification,
   phiMomentKnMPerM:r.availableKnMPerM,nominalKnMPerM:r.nominalKnMPerM,
   sourceReference:input.sourceReference,phi:r.phi,details:r};
 }
 if(method==='testedShearBond'){
  const bond=qualifiedSdiShearBond(input);
  if(bond.status!=='QUALIFIED_TEST_INPUT')return review(bond.reason,{classification,bond});
  // SDI A3-5a: under-reinforced positive moment = .85 My.
  // Use same cracked-section algebra with K=1 ONLY to calculate My.
  const r=sdiPrequalifiedPositiveMoment(geometry,profile,{
   K:1,FyMPa:input.FyMPa,elongation:input.elongation,fcMPa:input.fcMPa,EcMPa:input.EcMPa,
   qualifiedK:true,qualifiedProfile:true,
   sourceReference:input.sourceReference
  });
  if(r.status!=='QUALIFIED_PREQUALIFIED_SECTION')return review(r.reason,{classification,bond});
  return {status:'RESISTANCE_AVAILABLE',method,classification,bond,
   phiMomentKnMPerM:.85*r.MyKnMPerM,nominalKnMPerM:r.MyKnMPerM,
   phi:.85,sourceReference:input.sourceReference,
   warning:'SDI A3-5a flexure PLUS A3-1a tested shear bond are mandatory independent checks. They are not additive.'};
 }
 return review('Choose SDI Appendix 2 prequalified K or Appendix 3 tested shear bond method.',{classification});
}
const supportMoments=envelope=>{
 const n=envelope.spansM.length;
 return Array.from({length:n-1},(_,index)=>{
  const support=index+1;
  const candidates=envelope.cases.map(c=>{
   const s=c.solution.spans[support-1];
   return {momentKnM:s.MendKnM,comboId:c.comboId,caseId:c.caseId,
    support:support+1,globalXM:envelope.spansM.slice(0,support).reduce((a,b)=>a+b,0)}
  });
  return candidates.reduce((a,b)=>b.momentKnM<a.momentKnM?b:a);
 });
};
/** Support-by-support top rebar D10A200 etc; explicit input covers each
 * continuous interior support; cannot reuse general temperature mesh.
 */
export function compositeNegativeSupportChecks({envelope,profile,fcMPa,rebarFyMPa,
  topCoverMm,designationBySupport={},continuityBySupport={},anchorageBySupport={}}={}){
 if(envelope?.status!=='ENVELOPE_ANALYSIS'||envelope.stage!=='service')return review('Require service LRFD case envelope.');
 const moments=supportMoments(envelope);
 const supports=moments.map((m,i)=>{
  const key=String(i+2),designation=designationBySupport[key];
  const parsed=parseRebarDesignation(designation);
  if(parsed.status!=='PARSED')return {support:i+2,...m,status:'REVIEW_REQUIRED',reason:'Specify top reinforcement D10A200 for this internal support.'};
  const verified=continuityBySupport[key]===true&&anchorageBySupport[key]===true;
  const r=sdiNegativeMomentTopRebar(profile,{
   fcMPa,rebarFyMPa,barDiameterMm:parsed.diameterMm,
   barSpacingMm:parsed.spacingMm,topCoverMm,
   continuityVerified:verified,developmentVerified:verified
  });
  return {support:i+2,...m,designation,AsMm2M:parsed.AsMm2M,
   status:r.status==='TENSION_CONTROLLED_FLEXURE'?'SECTION_SCREEN':'REVIEW_REQUIRED',
   phiMnKnMPerM:r.availableKnMPerM??null,
   MuKnMPerM:Math.max(0,-m.momentKnM),
   ratio:positive(r.availableKnMPerM)?Math.max(0,-m.momentKnM)/r.availableKnMPerM:null,
   reason:r.reason||r.warning,
   details:r};
 });
 return {status:'SUPPORT_CHECKS',supports,
  governing:supports.filter(x=>finite(x.ratio)).reduce((a,b)=>!a||b.ratio>a.ratio?b:a,null),
  allSupportsChecked:supports.every(x=>x.status==='SECTION_SCREEN'),
  warning:'ACI negative region detailing, minimum/maximum reinforcement, cover, development and cracking require independent verification; a checkbox does not automatically design anchorage.'};
}
export function compositeServiceFlexureSummary({envelope,geometry,profile,method,input,
  designationBySupport,continuityBySupport,anchorageBySupport,topCoverMm,rebarFyMPa}={}){
 if(envelope?.status!=='ENVELOPE_ANALYSIS'||envelope.stage!=='service')return review('Require service LRFD envelope.');
 const positiveStrength=compositePositiveStrength({geometry,profile,method,input});
 const g=envelope.governing;
 const positiveDemand=Math.max(0,g.Mmax?.value??NaN);
 const positiveRatio=positiveStrength.status==='RESISTANCE_AVAILABLE'&&finite(positiveDemand)
  ?positiveDemand/positiveStrength.phiMomentKnMPerM:null;
 const bond=positiveStrength.method==='testedShearBond'?positiveStrength.bond:null;
 const shearDemand=Math.abs(g.Vabs?.value??NaN);
 const bondRatio=bond&&finite(shearDemand)?shearDemand/bond.availableKnPerM:null;
 const negatives=compositeNegativeSupportChecks({envelope,profile,fcMPa:input?.fcMPa,
  rebarFyMPa,topCoverMm,designationBySupport,continuityBySupport,anchorageBySupport});
 const comparisons=[
  {id:'POSITIVE_FLEXURE',demand:positiveDemand,available:positiveStrength.phiMomentKnMPerM??null,
   ratio:positiveRatio,status:finite(positiveRatio)?'SCREENING_ONLY':'REVIEW_REQUIRED'},
  {id:'SHEAR_BOND',demand:shearDemand,available:bond?.availableKnPerM??null,
   ratio:bondRatio,status:method==='testedShearBond'?(finite(bondRatio)?'SCREENING_ONLY':'REVIEW_REQUIRED'):'NOT_APPLICABLE_ALTERNATE_PREQUALIFIED'},
  ...((negatives.supports||[]).map(n=>({id:'NEGATIVE_S'+n.support,
   demand:n.MuKnMPerM,available:n.phiMnKnMPerM,ratio:n.ratio,status:n.status,
   comboId:n.comboId})))
 ];
 const numeric=comparisons.filter(x=>finite(x.ratio));
 return {status:comparisons.some(x=>x.status==='REVIEW_REQUIRED')?'REVIEW_REQUIRED':'STRENGTH_SUBSET_SCREENED',
  method,positiveStrength,negatives,comparisons,
  governing:numeric.reduce((a,b)=>!a||b.ratio>a.ratio?b:a,null),
  canApproveFinalDeckDesign:false,
  warnings:['Strength subset only: one-way shear, punching where applicable, deflection, detailing and full code-combination verification are separate.',
   'For tested shear bond, verify bond demand distribution and tested shear span applicability; global Vmax alone is a preliminary conservative screen, not a universal bond design.']};
}
