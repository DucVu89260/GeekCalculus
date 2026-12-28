import {DECK_PHI} from './lrfdResistanceFactors.js'
/**
 * Construction: geometric strength CANDIDATES, never LRFD demands.
 * Positive/negative local bending resistance from AISI local EWM only.
 * Full member strength needs global, local, distortional and lateral
 * support verification before using a resistance in H2/H3.
 */
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
export function constructionResistanceCandidates(profile,section,shearG2){
 const Fy=Number(profile?.steelFyMPa);
 const pos=section?.positive?.effectiveSectionModulusMm3M;
 const neg=section?.negative?.effectiveSectionModulusMm3M;
 const hasEwm=section?.status==='PRELIMINARY_EWM'&&[Fy,pos,neg].every(positive);
 const nominalPlusKnMPerM=hasEwm?Fy*pos/1e6:null;
 const nominalMinusKnMPerM=hasEwm?Fy*neg/1e6:null;
 const phi=DECK_PHI.aisiNonBoxFlexure;
 return {
  status:hasEwm?'PRELIMINARY_LOCAL_ONLY':'REVIEW_REQUIRED',
  nominalPlusKnMPerM,nominalMinusKnMPerM,
  localPhiPlusKnMPerM:hasEwm?phi*nominalPlusKnMPerM:null,
  localPhiMinusKnMPerM:hasEwm?phi*nominalMinusKnMPerM:null,
  qualifiedG2ShearKnPerM:shearG2?.status==='QUALIFIED_G2_SCREEN'?shearG2.availableKnPerM:null,
  warning:'F3 effective section geometry is preliminary. These are local-only bending candidates, not complete AISI F2/F3/F4 design resistances.'
 }
}
/**
 * At internal negative-moment support the bottom steel-deck flange is in
 * compression (conventional steel-deck orientation). The ideal profile uses
 * two adjacent web intersections separated by bottomFlatMm at this face.
 * This is a derived geometric candidate; actual profile orientation, web
 * restraint and connection still require verification for the H3 exception.
 */
export function deckWebSpacingAtHoggingSupport(profile){
 const p=Number(profile?.pitchMm),bottom=Number(profile?.bottomFlatMm),top=Number(profile?.topFlatMm);
 if(![p,bottom,top].every(positive)||bottom+top>=p)
  return {status:'INVALID_GEOMETRY',spacingMm:null};
 return {status:'GEOMETRIC_ESTIMATE',spacingMm:bottom,
  alternateTopFlangeMm:top,
  below254Mm:bottom<=254,
  requiresConfirmation:true,
  note:'Bottom compression flange web intersection spacing only. Check actual flange orientation and connections before enabling the H3 interior exception.'};
}
