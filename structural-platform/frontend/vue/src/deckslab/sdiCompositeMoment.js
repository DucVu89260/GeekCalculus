import {DECK_PHI,sdiStrengthFc,sdiDeckDesignFy,sdiConcreteModulus} from './lrfdResistanceFactors.js'
import {crackedSteelTransformedSlabSection} from './crackedCompositeSection.js'

/**
 * ANSI/SDI C-2017 Appendix 2, prequalified positive flexure:
 * My = Fy Icr/(h-ycc) (Eq A2-9), nominal Mno = K My,
 * Fy limited by §2.1.C.2, LRFD phi_s = 0.85 (Eq A2-16), only when profile-specific embossment K is qualified.
 * This is NOT a general composite shear-bond design.
 *
 * The cracked neutral axis is limited to the topping thickness (Eq. A5-1).
 */
export function sdiPrequalifiedPositiveMoment(geometry,profile,input={}){
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
 if(!geometry||!profile||!input.qualifiedK||!input.qualifiedProfile ||
    !String(input.sourceReference||'').trim()||
    ![input.K,input.FyMPa,input.fcMPa].every(valid))
  return {status:'REVIEW_REQUIRED',reason:'Prequalified section requires verified profile embossment K, Fy, concrete fc and manufacturer/SDI evidence.'};
 if(input.K>1)return {status:'INVALID_INPUT',reason:'SDI C-2017 A2-10 K ≤ 1.'};
 if(input.fcMPa<21&&!input.allowOutsideLimits)return {status:'NOT_APPLICABLE',reason:'Minimum specified concrete strength 21 MPa per SDI C-2017.'};
 const Es=Number(profile.steelModulusMpa??203000);
 const fcDesign=sdiStrengthFc(input.fcMPa);
 const Ec=Number(input.EcMPa??sdiConcreteModulus(fcDesign,Number(profile.concreteUnitWeightKnM3)));
 const H=Number(profile.slabTotalDepthMm),hDeck=Number(profile.deckDepthMm);
 const ycSteel=geometry.gross.centroidYmm;
 const d=H-ycSteel;
 const cover=H-hDeck;
 const cr=crackedSteelTransformedSlabSection({
  steelAreaPerWidth:geometry.gross.areaMm2M,
  fullSteelInertiaPerWidth:geometry.gross.inertiaMm4M,
  stripWidth:1000,deckCentroidDepth:d,concreteCover:cover,
  steelModulus:Es,concreteModulus:Ec,
 });
 if(cr.status!=='COMPUTED')return {status:'NOT_APPLICABLE',reason:cr.reason||'Topping-only cracked-section model unavailable.'};
 const steelDistance=H-cr.neutralAxisFromTop;
 if(!valid(steelDistance))return {status:'INVALID_INPUT'};
 const FyDesign=sdiDeckDesignFy(input.FyMPa,input.elongation);
 const MyNmmPerM=FyDesign*cr.crackedInertiaTransformedToSteel/steelDistance;
 const phi=DECK_PHI.sdiPrequalifiedCompositeFlexure;
 const nominalKnMPerM=input.K*MyNmmPerM/1e6;
 return {status:'QUALIFIED_PREQUALIFIED_SECTION',method:'ANSI/SDI C-2017 Appendix 2',
  K:input.K,crackedNeutralAxisFromTopMm:cr.neutralAxisFromTop,limitedToTopping:cr.limitedToTopping,
  IcrMm4M:cr.crackedInertiaTransformedToSteel,Es,Ec,fcDesignMPa:fcDesign,FyDesignMPa:FyDesign,modularRatio:cr.modularRatio,steelDistanceMm:steelDistance,
  MyKnMPerM:MyNmmPerM/1e6,nominalKnMPerM,phi,
  availableKnMPerM:phi*nominalKnMPerM,
  sourceReference:input.sourceReference,
  warning:'Only the Appendix 2 prequalified positive-moment method with verified K; one-way/punching shear, deck-concrete anchorage, deflections and other SDI limit states remain separate.'};
}
/**
 * ACI 318 rectangular Whitney compression stress 0.85fc applied to
 * actual ribbed concrete width at the BOTTOM compression surface.
 * Negative moment: upper reinforcing bars in tension, concrete at bottom.
 * Rib width grows linearly from bottom-flat wb at the slab soffit to
 * (pitch - wt) just below the deck crest; the topping above the crest is
 * full width. The top flat of the deck is never counted as concrete.
 * This is geometrical, not a
 * fully qualified ACI concrete design: shear/development/minimum reinforcement
 * must be checked separately. Refuse non-tension-controlled sections.
 */
export function sdiNegativeMomentTopRebar(profile,input={}){
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
 if(!profile||!input.continuityVerified||!input.developmentVerified||
   ![input.fcMPa,input.rebarFyMPa,input.barDiameterMm,input.barSpacingMm,input.topCoverMm]
      .every(valid))
  return {status:'REVIEW_REQUIRED',reason:'Require fc, rebar Fy, diameter, spacing, top cover, continuity and development/anchorage verification.'};
 const h=Number(profile.deckDepthMm),H=Number(profile.slabTotalDepthMm),p=Number(profile.pitchMm);
 const wb=Number(profile.bottomFlatMm),wt=Number(profile.topFlatMm);
 if(![h,H,p,wb,wt].every(valid)||H<=h||wt+wb>=p)
   return {status:'INVALID_INPUT'};
 const d=H-input.topCoverMm-input.barDiameterMm/2;
 if(d<=0||d>=H)return {status:'INVALID_INPUT',reason:'Top reinforcing depth outside slab section.'};
 const As=Math.PI*input.barDiameterMm**2/4*1000/input.barSpacingMm;
 const T=As*input.rebarFyMPa;
 const widthBottom=1000*wb/p;
 const widthRibTop=1000*(p-wt)/p;
 const gradient=(widthRibTop-widthBottom)/h;
 // concrete compression block geometry b(y): reduced width in ribs until h,
 // then full deck strip above the crest.
 const intArea=a=>{
  const z=Math.min(a,h);
  return widthBottom*z+gradient*z*z/2 + Math.max(0,a-h)*1000;
 };
 const intFirst=a=>{
  const z=Math.min(a,h);
  return widthBottom*z*z/2+gradient*z*z*z/3 +
   (a>h?1000*(a*a-h*h)/2:0);
 };
 const target=T/(.85*input.fcMPa);
 if(target>=intArea(H))return {status:'NOT_APPLICABLE',reason:'Compression concrete block exceeds entire slab section.'};
 let lo=0,hi=H;
 for(let i=0;i<85;i++){const mid=(lo+hi)/2;if(intArea(mid)<target)lo=mid;else hi=mid;}
 const a=(lo+hi)/2,yc=intFirst(a)/intArea(a);
 const fc=input.fcMPa;
 // ACI 318 beta1 in MPa form, 0.85 to 0.65.
 const beta1=Math.max(.65,.85-.05*Math.max(0,fc-28)/7);
 const c=a/beta1,epsilonT=.003*(d-c)/c;
 const epsY=input.rebarFyMPa/(input.rebarEMPa??200000);
 if(epsilonT<epsY+.003)
  return {status:'REVIEW_REQUIRED',reason:'Not tension-controlled (epsilon_t < epsilon_y + 0.003); variable phi and ductility design required.',
   AsMm2M:As,dMm:d,aMm:a,cMm:c,compressionCentroidYfromBottomMm:yc,epsilonT,epsY,
   // ACI 318-19 Table 21.2.2 (ties). Strength for information, the section itself is not permitted.
   reducedPhi:Math.min(.9,.65+.25*Math.max(0,epsilonT-epsY)/.003),reducedNominalKnMPerM:T*(d-yc)/1e6};
 const Mn=T*(d-yc)/1e6;
 if(!valid(Mn))return {status:'INVALID_INPUT',reason:'Compression resultant/lever arm not positive.'};
 return {status:'TENSION_CONTROLLED_FLEXURE',method:'ACI 318 Whitney stress block on rib-aware strip',
  AsMm2M:As,dMm:d,aMm:a,cMm:c,compressionCentroidYfromBottomMm:yc,
  epsilonT,epsY,phi:DECK_PHI.aciTensionControlledFlexure,nominalKnMPerM:Mn,availableKnMPerM:DECK_PHI.aciTensionControlledFlexure*Mn,
  warning:'Flexural preliminary capacity ONLY; qualified continuity, reinforcement anchorage, minimum/maximum steel, rib geometry, slab shear and cracking not automatically verified.'};
}
