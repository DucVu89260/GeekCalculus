/**
 * Temporary Git-backed material library. ENGINERING REFERENCE ONLY.
 * Never treat this catalog as authenticated material DB or mill certificate.
 * Imported by the standalone engine and also copied to the static browser demo.
 */
import snapshot from '../data/materials.reference.aisc36010.json';
const valid=record=>{
 const m=record?.material??{},g=record?.member?.g_mpa,nu=record?.poisson_ratio;
 return record?.source_kind==='GIT_REFERENCE'&&record.review_required===true&&record.category==='steel'&&
  /^[a-f0-9]{64}$/.test(record.material_checksum??'')&&
  [m.fy_mpa,m.fu_mpa,m.e_mpa,g,nu].every(x=>typeof x==='number'&&Number.isFinite(x))&&
  m.fy_mpa>0&&m.fu_mpa>=m.fy_mpa&&m.e_mpa>0&&g>0&&nu>-1&&nu<.5&&
  Math.abs(g-m.e_mpa/(2*(1+nu)))<=1e-9*Math.max(1,g);
};
export function listGitReferenceMaterials(){
 if(snapshot.edition!=='AISC360-10'||snapshot.catalog_type!=='ENGINEERING_REFERENCE_ONLY'||
    !Array.isArray(snapshot.data)||snapshot.data.some(x=>!valid(x)))
  throw new Error('Git AISC360-10 material snapshot is invalid');
 return structuredClone(snapshot.data);
}
export function applyGitReferenceMaterial(input,materialCode){
 if(typeof materialCode!=='string'||!materialCode.trim())throw new TypeError('Material code required');
 const record=listGitReferenceMaterials().find(row=>row.code===materialCode);
 if(!record)throw new RangeError('Git material not found: '+materialCode);
 return {...input,
  material:{...record.material},
  member:{...(input?.member??{}),g_mpa:record.member.g_mpa},
  material_reference:{material_id:record.material_id,code:record.code,
    source_kind:'GIT_REFERENCE',checksum:record.material_checksum,
    updated_at:null,source:record.source,review_required:true,
    reference_only:true,edition:snapshot.edition},
 };
}
