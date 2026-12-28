/**
 * Vietnamese material selection for PRELIMINARY US-code DeckSlab calculations.
 * TCVN class B uses cube characteristic classification; ACI f'c is a
 * specified cylinder strength. 0.8 is an engineering APPROXIMATION only,
 * not automatic code equivalence. Qualified f'c requires project/test data.
 */
export const CONCRETE_TCVN_OPTIONS=Object.freeze([
 {code:'B20',cubeMpa:20,approxCylinderMPa:16},
 {code:'B22.5',cubeMpa:22.5,approxCylinderMPa:18},
 {code:'B30',cubeMpa:30,approxCylinderMPa:24},
 {code:'B35',cubeMpa:35,approxCylinderMPa:28},
 {code:'B40',cubeMpa:40,approxCylinderMPa:32},
].map(x=>Object.freeze(x)))
export const REBAR_TCVN_OPTIONS=Object.freeze([
 {code:'CB300',fyMPa:300},
 {code:'CB400',fyMPa:400},
 {code:'CB500',fyMPa:500},
].map(x=>Object.freeze(x)))
export const STUD_MATERIAL_OPTIONS=Object.freeze([
 {code:'AWS_TYPE_B',name:'AWS D1.1 Type B headed stud (Fy ≥350, Fu ≥450 MPa)',fyMPa:350,fuMPa:450,application:'HEADED_STUD_REFERENCE'},
 {code:'4.6',name:'4.6 — ISO bolt-style class (not qualified headed stud)',fyMPa:240,fuMPa:400,application:'BOLT_STYLE_ONLY'},
 {code:'5.6',name:'5.6 — ISO bolt-style class (not qualified headed stud)',fyMPa:300,fuMPa:500,application:'BOLT_STYLE_ONLY'},
 {code:'5.8',name:'5.8 — ISO bolt-style class (not qualified headed stud)',fyMPa:400,fuMPa:500,application:'BOLT_STYLE_ONLY'},
 {code:'8.8',name:'8.8 — ISO bolt-style class (not qualified headed stud)',fyMPa:640,fuMPa:800,application:'BOLT_STYLE_ONLY'}
].map(x=>Object.freeze(x)))
const finitePositive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0
export function concreteFromTcvn(code,{confirmedFcMPa=null}={}){
 const record=CONCRETE_TCVN_OPTIONS.find(x=>x.code===code)
 if(!record)return {status:'INVALID_CLASS'}
 if(confirmedFcMPa!==null&&!finitePositive(confirmedFcMPa))return {status:'INVALID_CONFIRMED_STRENGTH'}
 const fcMPa=confirmedFcMPa??record.approxCylinderMPa
 return {...record,fcMPa,source:confirmedFcMPa===null?'APPROX_0.8_CUBE':'PROJECT_CONFIRMED',
   status:fcMPa<21?'BELOW_SDI_21_MPA_MINIMUM':confirmedFcMPa===null?'ESTIMATED_REVIEW_REQUIRED':'CONFIRMED_INPUT',
   note:'TCVN cube class B does not automatically equal ACI 318 cylinder f_c. Project-specific conversion and concrete qualification required before approval.'}
}
export const rebarFromTcvn=code=>REBAR_TCVN_OPTIONS.find(x=>x.code===code)||null
export const studFromMaterialCode=code=>STUD_MATERIAL_OPTIONS.find(x=>x.code===code)||null
export const mainTopRebar=({diameterMm,spacingMm,grade='CB400'}={})=>{
 const material=rebarFromTcvn(grade)
 if(!material||!finitePositive(diameterMm)||!finitePositive(spacingMm))
  return {status:'INVALID_INPUT'}
 return {status:'CALCULATED_INPUT',diameterMm,spacingMm,grade,
  fyMPa:material.fyMPa,designation:`D${diameterMm}A${spacingMm}`,
  AsMm2M:Math.PI*diameterMm*diameterMm*250/spacingMm}
}
