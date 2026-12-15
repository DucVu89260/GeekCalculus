// Component selector / AISC I/H integration guard.
// Run: node structural-platform/tests/sap2000-component-picker.test.cjs
'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const files=[
 'structural-platform/engineering/structural_engine/sap2000_v2/panel.html',
 'structural-platform/frontend/vue/public/sap2000-api/26.2.0/index.html',
 'docs/sap2000-api/26.2.0/index.html',
];
const componentIds=['symmetric_i','crane_beam','asymmetric_i','channel','angle','tee','double_angle','circle','chs','shs_rhs'];
for(const file of files){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 for(const id of componentIds)assert.ok(html.includes('data-sap-component="'+id+'"'),file+' missing '+id);
 for(const id of ['sap-component-picker','sap-picker-section-stage','sap-picker-standard-stage','sap-picker-prerequisite','sap-picker-close','design-dashboard-run'])assert.ok(html.includes('id="'+id+'"'),file+' missing '+id);
 assert.equal((html.match(/<button[^>]*data-sap-standard="AISC360-10"/g)||[]).length,1,file+' duplicate AISC 360-10 standard button');
 assert.match(html,/id="sap-picker-component-grid"[^>]*>/);
 assert.match(html,/\$\('design-dashboard-run'\)\.onclick=\(\)=>openSapComponentPicker\('full'\)/);
 assert.match(html,/\$\('design-members'\)\.onclick=\(\)=>\{activateWorkspace\('design'\);openSapComponentPicker\('full'\)\}/);
 assert.ok(html.includes("openReview(sapPickerRequestedMode)"),file+' must handoff to reviewed existing engine');
 assert.ok(html.includes("prepareDesignJob({snapshot:v2Snapshot,dataset"),file+' must preserve SAP handoff');
 assert.ok(html.includes("calculateReport(reportJob,dataset"),file+' must preserve shared Component report');
 assert.ok(html.includes("frame.src='./steel_component/hi-doubly-symmetric-aisc360-10.html"),file+' must preserve shared Component detail');
 assert.ok(html.includes("schema_version:'sap-steel-handoff-1'")||html.includes("prepareDesignJob"),file+' must preserve typed handoff');
 assert.ok(html.includes('function renderDesignDashboard(results=null,job=null)'),file+' must preserve results');
 assert.ok(html.includes("if(!hasSource)"),file+' must gate missing model data');
 assert.ok(html.includes('function sapPickerCompatibleFrames()'),file+' must filter by geometry');
 assert.ok(html.includes('Math.abs(d.bf_top-d.bf_bottom)<1e-6'),file+' must validate symmetric flanges');
 assert.ok(html.includes('activeComponentFrameScope'),file+' must scope job to selected Component family');
 assert.ok(html.includes('frames:sapPickerEligibleFrames'),file+' must pass eligible frames to existing handoff');
}
console.log('SAP2000 Component picker source checks passed on all three HTML targets.');
