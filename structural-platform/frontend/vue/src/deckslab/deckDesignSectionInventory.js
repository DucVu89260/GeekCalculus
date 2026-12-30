/**
 * Section 02.2: reproducible material/section-oriented engineering screens.
 *
 * Construction-only EWM (AISI S100-16 (2020), Appendix 1) is deliberately
 * distinct from composite SERVICE stiffness under SDI/ACI.
 * Local EWM stresses use steel Fy as a SCREENING stress, not final F_n from
 * global/distortional buckling (AISI S100 Chapter F). No overall design PASS.
 */
import {aisiDeckEffectivePair,aisiEffectiveWidth} from './aisiDeckEffectiveWidth.js'
import {aisiG2UnstiffenedWebShear} from './aisiDeckShear.js'
import {aisiDeckWebCrippling} from './aisiDeckWebCrippling.js'

const number=x=>typeof x==='number'&&Number.isFinite(x);
const pos=x=>number(x)&&x>0;
export function deckDesignSectionInventory(geometry,profile,{supportWidthMm=null}={}){
 if(!geometry||!profile||!pos(geometry.designThicknessMm))return {status:'INVALID_GEOMETRY',rows:[]}
 const t=geometry.designThicknessMm,fy=Number(profile.steelFyMPa),
   E=Number(profile.steelModulusMpa),nu=Number(profile.steelPoissonRatio),
   p=Number(profile.pitchMm),wt=Number(profile.topFlatMm),wb=Number(profile.bottomFlatMm);
 if(![fy,E,p,wt,wb].every(pos)||!number(nu)||nu<0||nu>=.5)
  return {status:'INVALID_MATERIAL',rows:[]};
 const ew=aisiDeckEffectivePair(geometry,profile,{FyMPa:fy,EMPa:E,nu});
 const topPlate=aisiEffectiveWidth({widthMm:wt,tMm:t,fMPa:fy,EMPa:E,nu,k:4})
 const bottomPlate=aisiEffectiveWidth({widthMm:wb,tMm:t,fMPa:fy,EMPa:E,nu,k:4})
 const webFlatMm=geometry.segments?.[1]?.length
 const webAngleDeg=180/Math.PI*Math.atan2(Number(profile.deckDepthMm),(p-wt-wb)/2)
 const shear=aisiG2UnstiffenedWebShear({webFlatMm,tMm:t,FyMPa:fy,EMPa:E,nu,pitchMm:p,webAngleDeg,aisib4Verified:false})
 const ewmOk=ew.status==='PRELIMINARY_EWM';
 // G5 requires actual bearing, one/two-flange loading and fastening.
 // Only present an optional nonbinding EOF sample when a bearing is supplied.
 const sample=pos(supportWidthMm)?aisiDeckWebCrippling({
  tMm:t,FyMPa:fy,webFlatMm,bearingMm:supportWidthMm,
  insideRadiusMm:Number(profile.insideRadiusMm),
  webAngleDeg,pitchMm:p,loadCase:'EOF',
  fastened:profile.deckFastenedToSupport===true,
  fastenerSpacingMm:Number(profile.fastenerSpacingMm),
  connectionVerified:profile.fasteningConnectionVerified===true
 }):null
 const mk=(id,label,value,unit,status,detail,reference)=>({id,label,value:number(value)?value:null,unit,status,detail,reference});
 const hasG2=shear.status==='REVIEW_REQUIRED'||shear.status==='QUALIFIED_G2_SCREEN';
 const base='AISI S100-16 (2020), Appendix 1';
 const rows=[
  mk('iPlus','Ieff,+ — Construction EWM positive bending',ewmOk?ew.positive.inertiaMm4M/1e4:null,'cm⁴/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'EWM centroid/second moment of the idealized bent-sheet cross-section at Fy. Not service composite Icr, nor verified global F2/F4.',base+' §1.1–1.1.2'),
  mk('iMinus','Ieff,− — Construction EWM negative bending',ewmOk?ew.negative.inertiaMm4M/1e4:null,'cm⁴/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'Negative-bending EWM; no combined cracked concrete stiffness.',base+' §1.1–1.1.2'),
  mk('sPlus','Seff,+ — Construction EWM',ewmOk?ew.positive.effectiveSectionModulusMm3M:null,'mm³/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'Controlling smaller effective compression/tension modulus, before F2/F4 reductions.',base+' §1.1–1.1.2; F3'),
  mk('sMinus','Seff,− — Construction EWM',ewmOk?ew.negative.effectiveSectionModulusMm3M:null,'mm³/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'Controlling effective modulus in hogging curvature; local-width only.',base+' §1.1–1.1.2; F3'),
  mk('fcrTop','Top flange local plate Fcrℓ',topPlate.FcrMPa,'MPa','CALCULATED_PLATE',
    'Elastic local buckling stress for a two-edge-stiffened isolated plate at k=4; not a final member instability strength.',base+' Eqs 1.1-1 to 1.1-4'),
  mk('lambdaTop','Top flange λℓ',topPlate.lambda,'—','CALCULATED_PLATE',
    'Plate local slenderness at screening stress f=Fy.',base+' Eq 1.1-3'),
  mk('rhoTop','Top flange local reduction ρ',topPlate.rho,'—','CALCULATED_PLATE',
    'Reduction factor in the uniform-compression plate check.',base+' Eq 1.1-2'),
  mk('bTop','Top flange effective width be',topPlate.effectiveWidthMm,'mm','CALCULATED_PLATE',
    'Effective full-width top plate for uniform compression; actual corner radii and embossments excluded.',base+' Eq 1.1-1'),
  mk('fcrBottom','Bottom flange local plate Fcrℓ',bottomPlate.FcrMPa,'MPa','CALCULATED_PLATE',
    'Bottom plate uniform compression k=4 test only.',base+' Eq 1.1-4'),
  mk('lambdaBottom','Bottom flange λℓ',bottomPlate.lambda,'—','CALCULATED_PLATE',
    'Bottom local plate slenderness, f=Fy.',base+' Eq 1.1-3'),
  mk('rhoBottom','Bottom flange local reduction ρ',bottomPlate.rho,'—','CALCULATED_PLATE',
    'Bottom flange local width reduction.',base+' Eq 1.1-2'),
  mk('bBottom','Bottom flange effective width be',bottomPlate.effectiveWidthMm,'mm','CALCULATED_PLATE',
    'Effective bottom flat plate at Fy.',base+' Eq 1.1-1'),
  mk('distortional','Distortional buckling strength',null,'—','MODEL_REQUIRED',
    'Needs F4 distortion mode/elastic buckling load and longitudinal restraint. Width-based local buckling alone does not determine distortional strength.','AISI S100 Chapter F4'),
  mk('vnG2','Nominal bare-deck web shear Vn (G2)',hasG2?shear.nominalKnPerM:null,'kN/m',hasG2?'PRELIMINARY_G2':'REVIEW_REQUIRED',
    'Nominal vertical web shear, Vn·sinθ per inclined web. φVn is NOT a qualified resistance until B4 applicability and shear load path verified in Section 06.1.','AISI S100 G2/B4'),
  mk('phiVnG2','Qualified bare-deck φVn (G2)',null,'kN/m','QUALIFICATION_REQUIRED',
    'AISI B4 applicability confirmation is performed separately in Section 06.1. Never automatically multiply G2 Vn into a design approval.','AISI S100 G2/B4'),
  mk('webCrippling','G5 web crippling strength (support-dependent)',sample?.status==='GEOMETRIC_G5_SCREEN'?sample.availableKnPerM:null,'kN/m',
    sample?.status==='GEOMETRIC_G5_SCREEN'?'ILLUSTRATIVE_EOF_ONLY':'SUPPORT_INPUT_REQUIRED',
    'Actual G5 needs support bearing N, end/interior and one/two-flange condition, fastening and reaction. Optional EOF sample is NOT controlling capacity; verify in Section 06.1.','AISI S100 §G5 Eq G5-1, Table G5-5'),
  mk('bond','Deck-to-concrete composite shear bond',null,'—','TEST_QUALIFICATION_REQUIRED',
    'Steel Fy and ideal trapezoidal geometry cannot determine shear bond. Requires profile-specific SDI T-CD tests/approved K qualification; see Section 06.2.','ANSI/SDI C-2017, Appendices 2 and 3')
 ];
 return {status:ewmOk?'CALCULATED_SCREENS':'REVIEW_REQUIRED',rows,
  effective:ew,plate:{top:topPlate,bottom:bottomPlate},shear,webCripplingSample:sample,
  qualification:'Numeric rows are preliminary geometrical/material screens, not design PASS or manufacturer certification.',
  scope:'AISI Construction-stage steel-only. SDI Service composite stiffness and K/shear bond must be independently qualified.'};
}
