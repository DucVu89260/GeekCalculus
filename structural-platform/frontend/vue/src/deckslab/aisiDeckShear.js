import {DECK_PHI} from './lrfdResistanceFactors.js'
/**
 * AISI S100-16 (2020) w/S3-22, G2.1, G2.3, unperforated flat unreinforced webs.
 * Same supplement as the G5-5 web-crippling table used by this module.
 * Eq. G2.1-1/-2: Vn = Vy for lambda_v <= 0.587, otherwise
 *   Vn = [1 - 0.25 (Vcr/Vy)^0.65] (Vcr/Vy)^0.65 Vy.
 * h is measured along the plane of the web (Eq. G2.1-5), so each web resists
 * shear in its own inclined plane. The vertical deck shear Vu is therefore
 * compared with Vn*sin(theta), theta = web angle from the bearing plane.
 * LRFD phi=0.90 only for B4-qualified profile; otherwise fail closed.
 */
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
export function aisiG2UnstiffenedWebShear({webFlatMm,tMm,FyMPa,EMPa=203000,
 nu=.3,pitchMm,webAngleDeg,websPerPitch=2,hasWebHoles=false,aisib4Verified=false}={}){
 if(![webFlatMm,tMm,FyMPa,EMPa,pitchMm,webAngleDeg,websPerPitch].every(pos)||webAngleDeg>90||!Number.isFinite(nu)||nu<0||nu>=.5)
  return {status:'INVALID_INPUT'};
 if(hasWebHoles)return {status:'NOT_APPLICABLE',reason:'Unstiffened web G2.1 without holes only.'};
 const kv=5.34,Aw=webFlatMm*tMm,Vy=.6*Aw*FyMPa;
 const Fcr=Math.PI**2*EMPa*kv/(12*(1-nu*nu)*(webFlatMm/tMm)**2);
 const Vcr=Aw*Fcr,lambdaV=Math.sqrt(Vy/Vcr);
 const buckling=(Vcr/Vy)**.65;
 const Vn=lambdaV<=.587?Vy:(1-.25*buckling)*buckling*Vy;
 const verticalPerWebN=Vn*Math.sin(webAngleDeg*Math.PI/180);
 const websPerM=websPerPitch*1000/pitchMm;
 const nominalKnPerM=verticalPerWebN*websPerM/1000;
 return {status:aisib4Verified?'QUALIFIED_G2_SCREEN':'REVIEW_REQUIRED',
  VyPerWebN:Vy,VcrPerWebN:Vcr,VnPerWebN:Vn,verticalPerWebN,webAngleDeg,lambdaV,kv,
  nominalKnPerM,availableKnPerM:aisib4Verified ? DECK_PHI.aisiShearUnstiffened*nominalKnPerM : null,
  phi:aisib4Verified ? DECK_PHI.aisiShearUnstiffened : null,
  warning:aisib4Verified?'G2 numerical check only. Confirm actual longitudinal shear distribution, material, transverse support and profile.':'Confirm AISI B4 profile qualification before adopting phi_v=0.90.',
  clauses:['AISI S100-16 (2020) w/S3-22 G2.1','G2.3','B4']};
}
