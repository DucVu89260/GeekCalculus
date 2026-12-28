import {DECK_PHI} from './lrfdResistanceFactors.js'
/**
 * AISI S100-16 (2020), G2.1, G2.3, unperforated flat unreinforced webs.
 * Nominal per web is based on its developed flat height h and steel thickness t.
 * LRFD phi=0.95 only for B4-qualified profile; otherwise fail closed.
 */
const pos=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
export function aisiG2UnstiffenedWebShear({webFlatMm,tMm,FyMPa,EMPa=203000,
 nu=.3,pitchMm,websPerPitch=2,hasWebHoles=false,aisib4Verified=false}={}){
 if(![webFlatMm,tMm,FyMPa,EMPa,pitchMm,websPerPitch].every(pos)||!Number.isFinite(nu)||nu<0||nu>=.5)
  return {status:'INVALID_INPUT'};
 if(hasWebHoles)return {status:'NOT_APPLICABLE',reason:'Unstiffened web G2.1 without holes only.'};
 const kv=5.34,Aw=webFlatMm*tMm,Vy=.6*Aw*FyMPa;
 const Fcr=Math.PI**2*EMPa*kv/(12*(1-nu*nu)*(webFlatMm/tMm)**2);
 const Vcr=Aw*Fcr,lambdaV=Math.sqrt(Vy/Vcr);
 const Vn=lambdaV<=.815?Vy:lambdaV<=1.227?.815*Math.sqrt(Vcr*Vy):Vcr;
 const websPerM=websPerPitch*1000/pitchMm;
 const nominalKnPerM=Vn*websPerM/1000;
 return {status:aisib4Verified?'QUALIFIED_G2_SCREEN':'REVIEW_REQUIRED',
  VyPerWebN:Vy,VcrPerWebN:Vcr,lambdaV,kv,
  nominalKnPerM,availableKnPerM:aisib4Verified ? DECK_PHI.aisiShearUnstiffened*nominalKnPerM : null,
  phi:aisib4Verified ? DECK_PHI.aisiShearUnstiffened : null,
  warning:aisib4Verified?'G2 numerical check only. Confirm actual longitudinal shear distribution, material, transverse support and profile.':'Confirm AISI B4 profile qualification before adopting phi_v=0.95.',
  clauses:['AISI S100-16 G2.1','G2.3','B4']};
}
