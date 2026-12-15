'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const targets=[
 'structural-platform/engineering/structural_engine/sap2000_v2/panel.html',
 'structural-platform/frontend/vue/public/sap2000-api/26.2.0/index.html',
 'docs/sap2000-api/26.2.0/index.html'
];
const shape=(h,b=200,tw=8)=>({h,bf_top:b,bf_bottom:b,tf_top:12,tf_bottom:12,tw});
for(const file of targets){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 const start=html.indexOf('function sapPickerSectionCategory('),end=html.indexOf('function sapPickerTranslate(',start);
 assert.ok(start>=0&&end>start,file+' must contain shared I/H section classifier');
 const scope={};vm.createContext(scope);vm.runInContext(html.slice(start,end),scope);
 const snapshot={sections:{
  p1:{section_type:{key:'i_wide_flange'},i_dimensions_mm:shape(400)},
  p2:{section_type:{key:'i_wide_flange'},i_dimensions_mm:shape(800)},
  npConst:{section_type:{key:'nonprismatic'},segments:[{start_section:'p1',end_section:'p1'}]},
  npTaper:{section_type:{key:'nonprismatic'},segments:[{start_section:'p1',end_section:'p2'}]},
  npComplex:{section_type:{key:'nonprismatic'},segments:[{start_section:'p1',end_section:'p3'}]},
  other:{section_type:{key:'channel'}}
 }};snapshot.sections.p3={section_type:{key:'i_wide_flange'},i_dimensions_mm:shape(800,220)};
 assert.equal(scope.sapPickerSectionCategory(snapshot.sections.p1,snapshot),'PRISMATIC_IH',file);
 assert.equal(scope.sapPickerSectionCategory(snapshot.sections.npConst,snapshot),'NONPRISMATIC_CONSTANT_IH',file);
 assert.equal(scope.sapPickerSectionCategory(snapshot.sections.npTaper,snapshot),'NONPRISMATIC_WEB_TAPERED_IH',file);
 assert.equal(scope.sapPickerSectionCategory(snapshot.sections.npComplex,snapshot),'NONPRISMATIC_COMPLEX_IH',file);
 assert.equal(scope.sapPickerSectionCategory(snapshot.sections.other,snapshot),null,file);
 const bad=structuredClone(snapshot);bad.sections.p3.i_dimensions_mm.bf_bottom=200;
 assert.equal(scope.sapPickerSectionCategory(bad.sections.npComplex,bad),null,'Asymmetric endpoint cannot enter Symmetric I/H');
 // This is only classification. Existing report engine must retain reference/blocker behavior.
 assert.match(html,/Nonprismatic chỉ có D\/C tham khảo tại station/);
 assert.match(html,/sapPickerFrameCategories\(\)/);
}
console.log('Nonprismatic I/H classifier: prismatic, constant NP, tapered NP, complex NP, unsupported — PASS across all panel copies.');
