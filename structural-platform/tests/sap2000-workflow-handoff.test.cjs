'use strict';
/** Regression guard for SAP2000 Model → Internal Forces → Steel Design transfer.
 * Run: node structural-platform/tests/sap2000-workflow-handoff.test.cjs
 * This verifies the integration invariants without requiring Windows or SAP2000.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const variants=[
 'structural-platform/engineering/structural_engine/sap2000_v2/panel.html',
 'structural-platform/frontend/vue/public/sap2000-api/26.2.0/index.html',
 'docs/sap2000-api/26.2.0/index.html'
];
const requiredIds=[
 'workflow-model-state','workflow-model-continue',
 'workflow-force-state','workflow-force-prepare','workflow-force-design',
 'workflow-design-state','workflow-design-prepare',
 'sap-picker-prepare','sap-picker-choose-cases'
];
for(const file of variants){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 for(const id of requiredIds)assert.ok(html.includes('id="'+id+'"'),file+' missing '+id);
 const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(m=>!m[1].includes('src='));
 assert.equal(scripts.length,2,file+' must preserve classic transport and module design scripts');
 for(const m of scripts){
  let source=m[2];
  if(m[1].includes('type="module"'))source=source.replace(/^\s*import [^\n]*\n/gm,'');
  new vm.Script(source,{filename:file});
 }
 assert.ok(html.includes("window.noteSapWorkflowExtraction?.(output_cases,dataset)"),file+' must record exact manually extracted combos');
 assert.ok(html.includes('workflowExportSignature!==workflowSignature()'),file+' must reject selected-combo mismatch');
 assert.ok(html.includes("const picked=await api('/selection')"),file+' must read current selected frames');
 assert.ok(html.includes("const snapshot=await api('/snapshot'"),file+' must read design profiles');
 assert.ok(html.includes("const forces=await api('/frame-forces'"),file+' must read the actual chosen cases');
 assert.ok(html.includes("const positions=await api('/position-samples'"),file+' must read station samples');
 assert.ok(html.includes('const secondPick=await api(\'/selection\')'),file+' must detect changed SAP selection');
 assert.ok(html.includes('clearResults();v2Snapshot=snapshot;dataset=forces;positionData=positions'),file+' must commit inputs atomically');
 assert.ok(html.includes("const hasSource=workflowSourcesCurrent()"),file+' must gate the Component picker');
 assert.ok(html.includes('sapPickerEligibleFrames=sapPickerCompatibleFrames()'),file+' must preserve compatible I/H filter');
 assert.ok(html.includes("openReview(sapPickerRequestedMode,{frames:sapPickerEligibleFrames})"),file+' must pass frames to design core');
 assert.ok(html.includes("window.activateWorkspace=activateWorkspace"),file+' must keep navigation');
}
console.log('SAP2000 1 → 2 → 3 handoff guards passed for all 3 HTML variants.');
