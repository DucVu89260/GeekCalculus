/**
 * Vietnamese material selection for PRELIMINARY US-code DeckSlab calculations.
 * TCVN class B uses cube characteristic classification; ACI f'c is a
 * specified cylinder strength. 0.8 is an engineering APPROXIMATION only,
 * not automatic code equivalence. Qualified f'c requires project/test data.
 */
import {cubeClasses,isoClasses,live,materialByCode,rebars} from '../../../../materials/library.mjs'
import {ofClass} from '../../../../steel-connections/modules/anchor-products.mjs'

// Grades come from the material library. B22.5 is listed here as well, so that existing projects keep it: its library row is under review.
export const CONCRETE_TCVN_OPTIONS=live(()=>[...new Set([...cubeClasses.map(x=>x.cube),22.5])].filter(cube=>cube>=20).sort((a,b)=>a-b)
 .map(cube=>Object.freeze({code:`B${cube}`,cubeMpa:cube,approxCylinderMPa:ofClass(cube)})))
// Deformed bars up to f_y = 500 MPa: higher grades need the further limits of ACI 318-19 20.2.2.4 and Table 25.4.2.5.
export const REBAR_TCVN_OPTIONS=live(()=>rebars.filter(x=>!x.grade.endsWith('-T')&&x.fy<=500)
 .map(x=>Object.freeze({code:x.design==='VN'?x.grade.replace(/-V$/,''):x.grade,fyMPa:x.fy})))
const STUD_CLASSES=['4.6','5.6','5.8','8.8']
export const STUD_MATERIAL_OPTIONS=live(()=>{
 const stud=materialByCode('stud_aws_type_b')?.properties
 return [
  ...(stud?[{code:'AWS_TYPE_B',name:`AWS D1.1 Type B headed stud (Fy ≥${stud.yield_strength}, Fu ≥${stud.ultimate_strength} MPa)`,fyMPa:stud.yield_strength,fuMPa:stud.ultimate_strength,application:'HEADED_STUD_REFERENCE'}]:[]),
  ...isoClasses.filter(x=>STUD_CLASSES.includes(x.key)).map(x=>({code:x.key,name:`${x.key} — ISO bolt-style class (not qualified headed stud)`,fyMPa:x.fy,fuMPa:x.fu,application:'BOLT_STYLE_ONLY'}))
 ].map(x=>Object.freeze(x))
})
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
