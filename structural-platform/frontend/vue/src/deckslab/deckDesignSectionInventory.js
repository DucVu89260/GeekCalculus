/**
 * Section 02.2: reproducible material/section-oriented engineering screens.
 *
 * Construction-only EWM (AISI S100-16 (2020), Appendix 1) is deliberately
 * distinct from composite SERVICE stiffness under SDI/ACI.
 * Local EWM stresses use Fn = Fy, because the deck sheet does not buckle
 * laterally (F2.1) and has no edge-stiffened flanges (F4 does not apply).
 */
import {webFlatWidthMm} from './sdiEmbossmentFactor.js'
import {aisiDeckEffectivePair,deckFlangeWidths} from './aisiDeckEffectiveWidth.js'
import {aisiG2UnstiffenedWebShear} from './aisiDeckShear.js'
import {aisiDeckLimits} from './aisiDeckLimits.js'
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
 const [topPlate]=deckFlangeWidths(geometry,'top',{FyMPa:fy,EMPa:E,nu})
 // The valley inside the sheet; the unstiffened side lap is included in Ieff and Seff.
 const [bottomPlate]=deckFlangeWidths(geometry,'bottom',{FyMPa:fy,EMPa:E,nu})
 const {webAngleDeg}=geometry,webFlatMm=webFlatWidthMm(profile,geometry)
 const plateNote=(plate,text)=>plate.stiffened?'With one longitudinal stiffener: k is the smaller of R·kd and kloc, and be counts the stiffener area.':text
 const plateRef=plate=>plate.stiffened?base+' §1.4.1.1':null
 const shear=aisiG2UnstiffenedWebShear({webFlatMm,tMm:t,FyMPa:fy,EMPa:E,nu,pitchMm:p,webAngleDeg,aisib4Verified:aisiDeckLimits(profile,geometry).b4Ok})
 const ewmOk=ew.status==='PRELIMINARY_EWM';
 // G5 requires actual bearing, one/two-flange loading and fastening.
 // Only present an optional nonbinding EOF sample when a bearing is supplied.
 const sample=pos(supportWidthMm)?aisiDeckWebCrippling({
  tMm:t,FyMPa:fy,webFlatMm,bearingMm:supportWidthMm,
  insideRadiusMm:Number(profile.insideRadiusMm),
  webAngleDeg,pitchMm:p,loadCase:'EOF',
  fastened:profile.deckFastenedToSupport===true&&Number(profile.fastenerSpacingMm)<=460,
  fastenerSpacingMm:Number(profile.fastenerSpacingMm),connectionVerified:true
 }):null
 const mk=(id,label,value,unit,status,detail,reference)=>({id,label,value:number(value)?value:null,unit,status,detail,reference});
 const hasG2=shear.status==='REVIEW_REQUIRED'||shear.status==='QUALIFIED_G2_SCREEN';
 const base='AISI S100-16 (2020), Appendix 1';
 const rows=[
  mk('iPlus','Ieff,+ — Construction EWM positive bending',ewmOk?ew.positive.inertiaMm4M/1e4:null,'cm⁴/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'Effective second moment of the deck at Fy. Not the composite Icr.',base+' §1.1–1.1.2'),
  mk('iMinus','Ieff,− — Construction EWM negative bending',ewmOk?ew.negative.inertiaMm4M/1e4:null,'cm⁴/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'Negative-bending EWM; no combined cracked concrete stiffness.',base+' §1.1–1.1.2'),
  mk('sPlus','Seff,+ — Construction EWM',ewmOk?ew.positive.effectiveSectionModulusMm3M:null,'mm³/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'Smaller of the compression and tension moduli.',base+' §1.1–1.1.2; F3'),
  mk('sMinus','Seff,− — Construction EWM',ewmOk?ew.negative.effectiveSectionModulusMm3M:null,'mm³/m',ewmOk?'PRELIMINARY_EWM':'REVIEW_REQUIRED',
    'Governing modulus in negative bending.',base+' §1.1–1.1.2; F3'),
  mk('fcrTop','Top flange local plate Fcrℓ',topPlate.FcrMPa,'MPa','CALCULATED_PLATE',
    plateNote(topPlate,'Elastic local buckling stress for a two-edge-stiffened isolated plate at k=4; not a final member instability strength.'),plateRef(topPlate)??base+' Eqs 1.1-1 to 1.1-4'),
  mk('lambdaTop','Top flange λℓ',topPlate.lambda,'—','CALCULATED_PLATE',
    plateNote(topPlate,'Plate local slenderness at screening stress f=Fy.'),plateRef(topPlate)??base+' Eq 1.1-3'),
  mk('rhoTop','Top flange local reduction ρ',topPlate.rho,'—','CALCULATED_PLATE',
    plateNote(topPlate,'Reduction factor in the uniform-compression plate check.'),plateRef(topPlate)??base+' Eq 1.1-2'),
  mk('bTop','Top flange effective width be',topPlate.effectiveWidthMm,'mm','CALCULATED_PLATE',
    plateNote(topPlate,'Effective full-width top plate for uniform compression; actual corner radii and embossments excluded.'),plateRef(topPlate)??base+' Eq 1.1-1'),
  mk('fcrBottom','Bottom flange local plate Fcrℓ',bottomPlate.FcrMPa,'MPa','CALCULATED_PLATE',
    plateNote(bottomPlate,'Bottom plate uniform compression k=4 test only.'),plateRef(bottomPlate)??base+' Eq 1.1-4'),
  mk('lambdaBottom','Bottom flange λℓ',bottomPlate.lambda,'—','CALCULATED_PLATE',
    plateNote(bottomPlate,'Bottom local plate slenderness, f=Fy.'),plateRef(bottomPlate)??base+' Eq 1.1-3'),
  mk('rhoBottom','Bottom flange local reduction ρ',bottomPlate.rho,'—','CALCULATED_PLATE',
    plateNote(bottomPlate,'Bottom flange local width reduction.'),plateRef(bottomPlate)??base+' Eq 1.1-2'),
  mk('bBottom','Bottom flange effective width be',bottomPlate.effectiveWidthMm,'mm','CALCULATED_PLATE',
    plateNote(bottomPlate,'Effective bottom flat plate at Fy.'),plateRef(bottomPlate)??base+' Eq 1.1-1'),
  mk('distortional','Distortional buckling strength',null,'—','NOT_APPLICABLE',
    'Each deck flange has a web on both sides and no edge stiffener, so F4 does not apply.','AISI S100 Chapter F4'),
  mk('vnG2','Nominal bare-deck web shear Vn (G2)',hasG2?shear.nominalKnPerM:null,'kN/m',hasG2?'PRELIMINARY_G2':'REVIEW_REQUIRED',
    'Vertical component Vn·sinθ of the inclined webs.','AISI S100 G2/B4'),
  mk('phiVnG2','Bare-deck φVn (G2)',shear.availableKnPerM,'kN/m',pos(shear.availableKnPerM)?'CALCULATED':'B4_LIMITS',
    'φv = 0.90, within the limits of Table B4.1-1.','AISI S100 G2/B4'),
  mk('webCrippling','G5 web crippling strength (support-dependent)',sample?.status==='GEOMETRIC_G5_SCREEN'?sample.availableKnPerM:null,'kN/m',
    sample?.status==='GEOMETRIC_G5_SCREEN'?'ILLUSTRATIVE_EOF_ONLY':'IN_SECTION_061',
    'Depends on the bearing width, support type, fastening and reaction. Calculated in Section 06.1.','AISI S100 §G5 Eq G5-1, Table G5-5'),
  mk('bond','Deck-to-concrete composite shear bond',null,'—','IN_SECTION_062',
    'Included through the embossment factor K or the tested Vt in Section 06.2.','ANSI/SDI C-2017, Appendices 2 and 3')
 ];
 return {status:ewmOk?'CALCULATED_SCREENS':'REVIEW_REQUIRED',rows,
  effective:ew,plate:{top:topPlate,bottom:bottomPlate},shear,webCripplingSample:sample,
  qualification:'Values follow from the entered geometry and materials.',
  scope:'They apply to the bare deck in construction. The composite slab is calculated in Section 06.2.'};
}
