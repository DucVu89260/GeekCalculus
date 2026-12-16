'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const mm=25.4,inchToM=.0254;
const check=(actual,expected,tol,label)=>assert.ok(Math.abs(actual-expected)<tol,label+': '+actual+' vs '+expected);
const geometry=(clearDepthIn)=>({
 h:(clearDepthIn+.5)*mm,bf_top:6*mm,bf_bottom:6*mm,tf_top:.25*mm,tf_bottom:.25*mm,tw:.125*mm
});
function exampleMember(){
 const length=90*inchToM;
 return {
  frame:'DG25-Example-5.3',section:'DG25-H12-H19_5',section_type:{key:'nonprismatic'},
  length:{value:length,unit:'m'},
  nonprismatic_assignment:{status:'ok',data:{sVarTotalLength:0,sVarRelStartLoc:0}},
  material_overwrite:{status:'ok',data:{PropName:'None'}},
  material_name:'DG25-Fy55',
  component_sections:[
   {name:'H12',section_type:{key:'i_wide_flange'},geometry:{unit:'mm',value:geometry(12)},material_name:'DG25-Fy55'},
   {name:'H19_5',section_type:{key:'i_wide_flange'},geometry:{unit:'mm',value:geometry(19.5)},material_name:'DG25-Fy55'}
  ],
  nonprismatic_segments:[{length_type:2,length,start_section:'H12',end_section:'H19_5'}]
 };
}
function sxIndependent(d){ // direct plate-sum Ixx about doubly symmetric x axis, independent of geometry core
 const tw=d.tw/mm,b=d.bf_top/mm,tf=d.tf_top/mm,overall=d.h/mm,clear=overall-2*tf;
 const ix=2*(b*tf**3/12+b*tf*((overall-tf)/2)**2)+tw*clear**3/12;
 return ix/(overall/2);
}
test('DG25 Example 5.3 lower web taper: SAP geometry mapping and station properties',async()=>{
 const {stationReferenceMember}=await import('../frontend/vue/public/sap-steel-report.mjs');
 const member=exampleMember(),before=JSON.stringify(member),L=member.length.value;
 const small=stationReferenceMember(member,{station_m:0});
 const mid=stationReferenceMember(member,{station_m:L/2});
 const large=stationReferenceMember(member,{station_m:L});
 for(const record of [small,mid,large]){
  assert.equal(record.reference.status,'REVIEW_REQUIRED');
  assert.equal(record.reference.scope,'PRISMATIC_REFERENCE_AT_STATION');
 }
 check((small.member.geometry.value.h-2*member.component_sections[0].geometry.value.tf_top)/mm,12,1e-10,'DG25 clear web small in');
 check((mid.member.geometry.value.h-2*member.component_sections[0].geometry.value.tf_top)/mm,15.75,1e-10,'DG25 clear web mid in');
 check((large.member.geometry.value.h-2*member.component_sections[0].geometry.value.tf_top)/mm,19.5,1e-10,'DG25 clear web deep in');
 // The 1st-edition printed table rounds mid web depth to 15.8 in,
 // middle Sx to 28.7 in^3 and deep Sx to 37.0 in^3.
 check(sxIndependent(mid.member.geometry.value),28.7,.12,'DG25 Table 5-2 mid Sx in^3');
 check(sxIndependent(large.member.geometry.value),37.0,.10,'DG25 Table 5-2 deep Sx in^3');
 check(mid.reference.fraction,.5,1e-12,'station span fraction');
 assert.equal(JSON.stringify(member),before,'source SAP section data remains immutable');
 console.log('DG25 station geometry: h_web=12.00/15.75/19.50 in; Sx_mid='+sxIndependent(mid.member.geometry.value).toFixed(3)+
  ', Sx_deep='+sxIndependent(large.member.geometry.value).toFixed(3)+' in^3');
});
test('DG25 reference rejects unverified material and taper outside current station adapter',async()=>{
 const {stationReferenceMember}=await import('../frontend/vue/public/sap-steel-report.mjs');
 const base=exampleMember(),L=base.length.value;
 const badMaterial=structuredClone(base);
 badMaterial.component_sections[1].material_name='DIFFERENT';
 assert.throws(()=>stationReferenceMember(badMaterial,{station_m:L/2}),/material/);
 const varyingFlange=structuredClone(base);
 varyingFlange.component_sections[1].geometry.value.bf_top=7*mm;
 varyingFlange.component_sections[1].geometry.value.bf_bottom=7*mm;
 assert.throws(()=>stationReferenceMember(varyingFlange,{station_m:L/2}),/varying flange\/web/);
});
