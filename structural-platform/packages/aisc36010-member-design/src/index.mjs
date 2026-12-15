/**
 * GeekCalculus · ANSI/AISC 360-10 Member Design (release candidate).
 *
 * Pure member calculation entry point. No DOM, HTTP, SAP2000 COM, Excel or
 * Laravel dependency. The build bundles the SINGLE source of truth:
 * - section-properties/ (geometric core)
 * - standards/aisc360-10-*.mjs (normative member strength)
 * - standards/aisc360-10-resistance.ts (phi/Omega factors)
 */
import { calculateHISectionProperties } from '../../../frontend/vue/src/steel-design/hi-section-properties.ts';
import { calculateIH36010, classifyI, cbF11, FORMULAS, REFERENCE } from '../../../standards/aisc360-10-verified-hi.mjs';
import { availableStrength, getFactor, allFactors } from '../../../standards/aisc360-10-resistance.ts';
export { renderIHMemberReport, reportModel } from '../../../standards/aisc360-10-ih-report.mjs';
import { listGitReferenceMaterials } from './materials.mjs';
export { listGitReferenceMaterials, applyGitReferenceMaterial } from './materials.mjs';

export { classifyI, cbF11, FORMULAS, REFERENCE, availableStrength, getFactor, allFactors };

export const PACKAGE_CONTRACT=Object.freeze({
 name:'@geekcalculus/aisc36010-member-design',
 contract:'gc-aisc36010-symmetric-ih-1',
 edition:'ANSI/AISC 360-10 (2010)',
 geometry:'SHARP_CORNER_BUILT_UP_WELDED_SYMMETRIC_I',
 input_units:{length:'mm',stress:'MPa',force:'kN',moment:'kN.m'},
 force_axes:'local x strong: Mx; local y weak: My; N>0 tension, N<0 compression',
 analysis:'External Direct Analysis only; SAP2000 structural analysis NEVER certified by this package',
 released:false,
});

/**
 * Adapter for Laravel GET /api/v1/member-design/materials/:id.
 * This does not make DB calls. Laravel remains the trusted resolver of record ID;
 * a future SAP bridge calls the authenticated backend before this function.
 */
export function applyDbMaterial(input,record){
 if(!record||record.source_kind!=='MATERIAL_LIBRARY_DB'||record.category!=='steel'||
  !Number.isInteger(record.material_id)||record.material_id<=0 ||
  typeof record.material_checksum!=='string'||!/^[a-f0-9]{64}$/.test(record.material_checksum))
  throw new TypeError('Expected a resolved steel material DTO from the authenticated Material Library API.');
 const m=record.material??{},g=record.member?.g_mpa;
 if(![m.fy_mpa,m.fu_mpa,m.e_mpa,g,record.poisson_ratio].every(x=>typeof x==='number'&&Number.isFinite(x)) ||
    m.fy_mpa<=0||m.fu_mpa<m.fy_mpa||m.e_mpa<=0||g<=0||
    Math.abs(g-m.e_mpa/(2*(1+record.poisson_ratio)))>1e-9*Math.max(1,g))
  throw new RangeError('DB material DTO contains inconsistent Fy/Fu/E/G/Poisson properties.');
 return {...input,material:{fy_mpa:m.fy_mpa,fu_mpa:m.fu_mpa,e_mpa:m.e_mpa},
  member:{...(input?.member||{}),g_mpa:g},
  material_reference:{material_id:record.material_id,code:record.code,
   source_kind:record.source_kind,checksum:record.material_checksum,
   updated_at:record.material_updated_at,source:record.source,
   review_required:record.review_required===true},
 };
}

const isFiniteNumber=v=>typeof v==='number'&&Number.isFinite(v);
const pos=v=>isFiniteNumber(v)&&v>0;
const requirePositive=(issues,obj,field,group)=>{if(!pos(obj?.[field]))issues.push({path:group+'.'+field,code:'MISSING_OR_INVALID_POSITIVE',severity:'BLOCKER'});};
const requireFinite=(issues,obj,field,group)=>{if(!isFiniteNumber(obj?.[field]))issues.push({path:group+'.'+field,code:'MISSING_OR_INVALID_NUMBER',severity:'BLOCKER'});};

export function auditMemberInput(input) {
 const blockers=[],limitations=[],notes=[];
 const externalDirectAnalysisChecklist=[
  'second_order_global_confirmed',
  'member_p_delta_confirmed',
  'imperfections_confirmed',
  'reduced_stiffness_confirmed',
  'all_loads_confirmed',
  'bracing_confirmed',
 ];
 const analysis_missing=externalDirectAnalysisChecklist.filter(k=>input?.analysis?.[k]!==true);
 if(input?.method==='ASD'&&input?.analysis?.asd_scaling_confirmed!==true)
  analysis_missing.push('asd_scaling_confirmed');
 if(input?.analysis?.forces_method!==input?.method)
  analysis_missing.push('forces_method_matches_design_method');
 if(typeof input?.analysis?.evidence!=='string'||input.analysis.evidence.trim().length<10)
  analysis_missing.push('analysis_evidence');

 if(!input||typeof input!=='object'||Array.isArray(input))
  return {status:'INPUT_REQUIRED',blockers:[{path:'input',code:'OBJECT_REQUIRED',severity:'BLOCKER'}],limitations:[],notes:[]};
 if(!['LRFD','ASD'].includes(input.method))blockers.push({path:'method',code:'DESIGN_METHOD_REQUIRED',severity:'BLOCKER'});
 const source=input.material_reference;
 if(source?.source_kind==='GIT_REFERENCE'){
  const record=listGitReferenceMaterials().find(r=>r.code===source.code);
  if(!record||record.material_checksum!==source.checksum||
      !['fy_mpa','fu_mpa','e_mpa'].every(k=>input.material?.[k]===record.material[k])||
      input.member?.g_mpa!==record.member.g_mpa){
    blockers.push({path:'material_reference',code:'GIT_REFERENCE_TAMPER_OR_INPUT_MISMATCH',
      severity:'BLOCKER',reason:'Grade code/checksum/Fy/Fu/E/G differs from the Git reference source.'});
  }
  limitations.push({path:'material_reference',code:'GIT_REFERENCE_GRADE_ONLY',
   explanation:'This material is stored in Git for development. It is not a production DB grade or verified mill certificate.'});
 }else if(source?.source_kind!=='MATERIAL_LIBRARY_DB'||!source?.checksum){
  notes.push({path:'material_reference',code:'MANUAL_MATERIAL_PREVIEW_ONLY',
   explanation:'Select a Git reference material for development or resolve an authenticated Material Library grade for production.'});
 }else if(source.review_required===true){
  limitations.push({path:'material_reference',code:'DB_MATERIAL_SOURCE_REVIEW_REQUIRED',
   explanation:'Illustrative or unverified DB material source must be checked against material certificates.'});
 }
 const {section,material,member,forces}=input;
 for(const key of ['h_mm','bf_mm','tw_mm','tf_mm'])requirePositive(blockers,section,key,'section');
 if(pos(section?.h_mm)&&pos(section?.tf_mm)&&section.h_mm<=2*section.tf_mm)
  blockers.push({path:'section.h_mm',code:'DEPTH_NOT_GREATER_THAN_DOUBLE_FLANGE',severity:'BLOCKER'});
 if(pos(section?.bf_mm)&&pos(section?.tw_mm)&&section.bf_mm<section.tw_mm)
  blockers.push({path:'section.bf_mm',code:'WEB_THICKER_THAN_FLANGE_WIDTH',severity:'BLOCKER'});
 if(section?.fabrication!=='BUILT_UP')blockers.push({path:'section.fabrication',code:'ONLY_SHARP_CORNER_BUILT_UP_SUPPORTED',severity:'BLOCKER'});
 if(!['WELDED','CONTINUOUS_WELDED_PLATES'].includes(section?.web_attachment))
  blockers.push({path:'section.web_attachment',code:'WELDED_WEB_ATTACHMENT_REQUIRED',severity:'BLOCKER'});
 for(const key of ['fy_mpa','e_mpa','fu_mpa'])requirePositive(blockers,material,key,'material');
 if(pos(material?.fy_mpa)&&pos(material?.fu_mpa)&&material.fu_mpa<material.fy_mpa)
  blockers.push({path:'material.fu_mpa',code:'FU_BELOW_FY',severity:'BLOCKER'});
 if(material?.e_mpa!==200000)limitations.push({path:'material.e_mpa',code:'AISC_STEEL_NOMINAL_E_REQUIRED_200000'});
 for(const key of ['lx_mm','ly_mm','lz_mm','lb_mm','g_mpa','kx','ky','kz'])
  requirePositive(blockers,member,key,'member');
 if(member?.g_mpa!==77200)limitations.push({path:'member.g_mpa',code:'AISC_STEEL_NOMINAL_G_REQUIRED_77200'});
 if(['kx','ky','kz'].some(k=>member?.[k]!==1)) limitations.push({path:'member',code:'DIRECT_ANALYSIS_K_UNITY_NOT_CONFIRMED'});
 const forceKeys=['axial_kN','moment_x_kNm','moment_y_kNm','shear_x_kN','shear_y_kN','torsion_kNm'];
 for(const key of forceKeys)requireFinite(blockers,forces,key,'forces');
 if(forces?.torsion_kNm!==0)limitations.push({path:'forces.torsion_kNm',code:'NONZERO_TORSION_REQUIRES_H3'});
 if(input.assessment?.scope!=='GROSS_MEMBER')
  limitations.push({path:'assessment.scope',code:'CONNECTION_AWARE_NET_SECTION_CHECKS_REQUIRE_FULL_INPUT_SET'});
 if(input.analysis?.method!=='DIRECT')
  limitations.push({path:'analysis.method',code:'EXTERNAL_DIRECT_ANALYSIS_BASIS_NOT_DECLARED'});
 if(input.moment_diagram?.mode==='CONSERVATIVE')
  notes.push({path:'moment_diagram',code:'CB_EQUALS_1_EXPLICIT_CHOICE'});
 else if(input.moment_diagram?.mode==='QUARTER_POINTS'){
  const d=input.moment_diagram;
  for(const name of ['mmax','ma','mb','mc'])requireFinite(blockers,d,name,'moment_diagram');
  for(const key of ['ends_braced','same_case','segment_maximum_confirmed'])
   if(d?.[key]!==true)limitations.push({path:'moment_diagram.'+key,code:'F1_1_PROVENANCE_NOT_CONFIRMED'});
 } else blockers.push({path:'moment_diagram.mode',code:'EXPLICIT_CB_BASIS_REQUIRED',severity:'BLOCKER'});
 if(input.compliance?.other_limit_states_confirmed===true)
  notes.push({path:'compliance',code:'USER_DECLARATIONS_DO_NOT_VERIFY_SAP_MODEL'});
 if(blockers.length)return {status:'INPUT_REQUIRED',blockers,limitations,notes,analysis_missing};
 return {status:limitations.length?'REVIEW_REQUIRED':'READY_FOR_MEMBER_STRENGTH',blockers,limitations,notes,analysis_missing};
}

/**
 * Single public entry point, suitable for later SAP2000 adaptor.
 * Never trust caller-supplied Ag/I/J/Cw: recompute canonical section values
 * using the same Section Properties package the Vue frontend uses.
 */
export async function designSymmetricIH(input) {
 const audit=auditMemberInput(input);
 const basis={package:PACKAGE_CONTRACT,review:audit,verified_model:false};
 if(audit.blockers.length)return {
  ...basis,status:'INPUT_REQUIRED',section_properties:null,member_strength:null,
  acceptance:{status:'INPUT_REQUIRED',reason:'Required member input is missing/invalid; no resistance calculated.'}
 };
 let geometry;
 try {
  geometry=await calculateHISectionProperties({
   h_mm:input.section.h_mm,bf_mm:input.section.bf_mm,
   tw_mm:input.section.tw_mm,tf_mm:input.section.tf_mm,
  });
 }catch(error){
  return {...basis,status:'INPUT_REQUIRED',section_properties:null,member_strength:null,
   acceptance:{status:'INPUT_REQUIRED',
    reason:'Canonical Section Properties rejected the supplied section geometry: '+String(error?.message||error)}};
 }
 const factorLibrary={availableStrength,getFactor};
 let member;
 try {
  member=calculateIH36010({
   ...input,geometry_hash:geometry.geometry_hash,
  },geometry.canonical,factorLibrary);
 }catch(error){
  return {
   ...basis,status:'REVIEW_REQUIRED',
   section_properties:{canonical:geometry.canonical,geometry_hash:geometry.geometry_hash,solver_version:geometry.solver_version},
   member_strength:null,
   acceptance:{status:'REVIEW_REQUIRED',reason:'Calculation branch rejected input: '+String(error?.message||error)},
  };
 }
 const localStatus=member?.member_compliance?.status??'REVIEW_REQUIRED';
 const unsupported=audit.limitations.length>0;
 return {
  ...basis,status:localStatus==='FAIL'?'FAIL':unsupported?'REVIEW_REQUIRED':localStatus,
  section_properties:{canonical:geometry.canonical,geometry_hash:geometry.geometry_hash,solver_version:geometry.solver_version},
  member_strength:member,
  acceptance:{
   status:'REVIEW_REQUIRED',
   member_check_status:localStatus,
   structural_model_status:'NOT_VERIFIED',
   model_validation_required:true,
   reason:'Local member resistance is NOT verification of SAP2000 second-order analysis, combinations, restraint assumptions, model design stations or overall structural adequacy.',
  },
 };
}

/**
 * Future SAP2000 API handoff contract: check the concurrent forces at EVERY
 * (frame, combination, step, station) individually. Never create a synthetic
 * Pmax+Mxmax+Mymax vector by combining different stations/combos.
 *
 * Geometry and grade are common across this batch. Cb remains explicitly
 * supplied per case/segment, or CONSERVATIVE Cb=1 when selected.
 */
export async function designSymmetricIHBatch({memberInput,cases}={}){
 const error=(message)=>({status:'INPUT_REQUIRED',reason:message,cases:[],
   acceptance:{status:'INPUT_REQUIRED',structural_model_status:'NOT_VERIFIED'}});
 if(!memberInput||typeof memberInput!=='object')return error('Common memberInput object required');
 if(!Array.isArray(cases)||cases.length===0||cases.length>1000)
  return error('Cases array must contain 1–1000 simultaneous member station/combination snapshots');
 const seen=new Set(),results=[];
 const requiredForces=['axial_kN','moment_x_kNm','moment_y_kNm','shear_x_kN','shear_y_kN','torsion_kNm'];
 for(const item of cases){
  const combo=item?.combination,station=item?.station_mm,frame=item?.frame_id;
  if(typeof combo!=='string'||!combo.trim()||typeof frame!=='string'||!frame.trim()||
      !Number.isFinite(station)||station<0||!item?.forces||
      requiredForces.some(k=>typeof item.forces[k]!=='number'||!Number.isFinite(item.forces[k])))
   return error('Each case needs frame_id, combination, station_mm and all six simultaneous signed forces');
  const key=JSON.stringify([frame,combo,station,item.step_type??'',item.step_num??0]);
  if(seen.has(key))return error('Duplicate frame/combination/station/step key: '+key);
  seen.add(key);
  const input={...memberInput,forces:structuredClone(item.forces),
   moment_diagram:item.moment_diagram??memberInput.moment_diagram};
  const calculation=await designSymmetricIH(input);
  results.push({source:{frame_id:frame,combination:combo,station_mm:station,
       step_type:item.step_type??null,step_num:item.step_num??null,
       provenance_verified:false},result:calculation});
 }
 const valid=results.filter(x=>Number.isFinite(x.result.member_strength?.member_compliance?.utilization));
 const sorted=valid.toSorted((a,b)=>b.result.member_strength.member_compliance.utilization-
    a.result.member_strength.member_compliance.utilization);
 const worst=sorted[0]??null;
 const statuses=results.map(x=>x.result.status);
 return {
  package:PACKAGE_CONTRACT,
  status:statuses.includes('FAIL')?'FAIL':
    statuses.every(x=>x==='PASS')?'NUMERICAL_MEMBER_CHECK_PASS':'REVIEW_REQUIRED',
  evaluated_cases:results.length,
  checked_simultaneous_vectors:true,
  governing:worst?{...worst.source,utilization:worst.result.member_strength.member_compliance.utilization,
    member_status:worst.result.member_strength.member_compliance.status}:null,
  cases:results,
  acceptance:{status:'REVIEW_REQUIRED',structural_model_status:'NOT_VERIFIED',
   note:'External SAP analysis, all design stations, and model combination coverage are not verified; results only reflect supplied simultaneous vectors.'},
 };
}
