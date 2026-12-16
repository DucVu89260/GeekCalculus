'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const load=()=>import(pathToFileURL(path.resolve(__dirname,'../frontend/vue/public/dg25-example52-compression.mjs')).href);
const near=(actual,expected,relative,label)=>assert.ok(Math.abs(actual-expected)/expected<relative,label+': '+actual+' != '+expected);
test('DG25 first-edition Example 5.2 compression: Pe, Q, nominal strength and governing limit',async()=>{
 const {calculateDG25Example52Compression}=await load();
 const result=await calculateDG25Example52Compression({elements:96});
 assert.equal(result.status,'REVIEW_REQUIRED');
 const a=result.planes;
 near(a.in_plane.elastic_pe_kip,3980,.025,'in-plane Pe');
 near(a.out_of_plane_lower.elastic_pe_kip,318,.025,'lower out-of-plane Pe');
 near(a.out_of_plane_upper.elastic_pe_kip,883,.025,'upper out-of-plane Pe');
 near(a.in_plane.critical.Pn_kip,168,.025,'in-plane Pn');
 near(a.out_of_plane_lower.critical.Pn_kip,139,.025,'lower out-of-plane Pn');
 near(a.out_of_plane_upper.critical.Pn_kip,158,.025,'upper out-of-plane Pn');
 near(a.in_plane.critical.Q,.615,.02,'in-plane critical Q');
 near(a.out_of_plane_lower.critical.Q,.632,.02,'lower out-of-plane Q');
 near(a.out_of_plane_upper.critical.Q,.572,.02,'upper out-of-plane Q');
 assert.equal(a.in_plane.critical.h_in,131*.125,'DG25 in-plane critical where h/tw=131');
 assert.equal(a.out_of_plane_lower.critical.h_in,131*.125,'DG25 lower critical where h/tw=131');
 assert.equal(result.governing,'out_of_plane_lower');
 near(result.design_utilization.LRFD,.0903,.03,'LRFD D/C');
 near(result.design_utilization.ASD,.0901,.03,'ASD D/C');
 console.log(JSON.stringify({Pex:a.in_plane.elastic_pe_kip,PeyLower:a.out_of_plane_lower.elastic_pe_kip,
 PeyUpper:a.out_of_plane_upper.elastic_pe_kip,PnMajor:a.in_plane.critical.Pn_kip,
 PnLower:a.out_of_plane_lower.critical.Pn_kip,PnUpper:a.out_of_plane_upper.critical.Pn_kip,
 QMajor:a.in_plane.critical.Q,QLower:a.out_of_plane_lower.critical.Q,QUpper:a.out_of_plane_upper.critical.Q,
 DC_LRFD:result.design_utilization.LRFD,DC_ASD:result.design_utilization.ASD}));
});
test('DG25 fixed first-edition example rejects invalid mesh and does not issue member PASS',async()=>{
 const {calculateDG25Example52Compression}=await load();
 await assert.rejects(()=>calculateDG25Example52Compression({elements:4}),/Mesh elements/);
 const result=await calculateDG25Example52Compression({elements:48});
 assert.notEqual(result.status,'PASS');assert.equal(result.scope,'PUBLISHED_WORKED_EXAMPLE_ONLY');
 assert.ok(result.blockers.length>=2);
});
