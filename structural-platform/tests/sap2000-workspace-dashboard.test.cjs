// Static regression guard for the SAP2000 V2 task-based workspace.
// Run: node structural-platform/tests/sap2000-workspace-dashboard.test.cjs
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const files=[
 'structural-platform/engineering/structural_engine/sap2000_v2/panel.html',
 'structural-platform/frontend/vue/public/sap2000-api/26.2.0/index.html',
 'docs/sap2000-api/26.2.0/index.html',
];
for(const file of files){
 const html=fs.readFileSync(path.join(root,file),'utf8');
 const has=(text)=>assert.ok(html.includes(text),file+' missing '+text);
 for(const tab of ['model','forces','design','reports'])has('data-workspace="'+tab+'"');
 for(const id of ['design-dashboard-run','design-dashboard-body','design-total','design-passed','design-failed','design-pending','report-dashboard-summary','report-dashboard-detailed','design-summary-dialog','design-summary-content'])has('id="'+id+'"');
 has('window.renderDesignDashboard?.(null,null)');
 has('window.activateWorkspace?.(\'forces\')');
 has('renderDesignDashboard(results,reportJob)');
 has("const state=fail?'FAIL':complete?'PASS':'REVIEW_REQUIRED'");
 has('!e.group.incomplete&&!e.governing.reference');
 has('e.governing.result?.member_compliance?.status===\'PASS\'');
 has('activateWorkspace(\'design\')');
 has('function openSummaryReport()');
 has("document.querySelector('#workspace-tabs').addEventListener('keydown'");
 assert.equal((html.match(/id="design-dashboard-body"/g)||[]).length,1,file+' duplicate summary table');
}
console.log('SAP2000 V2 workspace dashboard static checks passed for all 3 build targets.');
