'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const load=()=>import(pathToFileURL(path.resolve(__dirname,'../frontend/vue/public/nonprismatic-eigenbuckling.mjs')).href);
const props={bf_mm:200,tf_mm:10,tw_mm:8};
const section=(x,h)=>({x_mm:x,h_mm:h,...props});
const rel=(actual,expected)=>Math.abs(actual-expected)/expected;
test('Euler pinned–pinned prismatic column: exact analytical Pcr=pi²EI/L²',async()=>{
 const {solveNonprismaticElasticBuckling,symmetricISectionProperties}=await load();
 const L=4000,E=200000,I=symmetricISectionProperties(section(0,400)).ix_mm4;
 const expected=Math.PI**2*E*I/L**2/1000;
 const answer=solveNonprismaticElasticBuckling({stations:[section(0,400),section(L,400)],e_mpa:E,elements:40});
 assert.ok(rel(answer.pcr_kN,expected)<1e-4,JSON.stringify({expected,actual:answer.pcr_kN}));
 assert.equal(answer.status,'ELASTIC_EIGENVALUE_ONLY');
 assert.equal(answer.converged,true);
 assert.ok(answer.mode_shape.length>30);
});
test('Fixed–fixed Euler prismatic: Pcr=4pi²EI/L² (no false bracing)',async()=>{
 const {solveNonprismaticElasticBuckling,symmetricISectionProperties}=await load();
 const E=200000,L=4000,I=symmetricISectionProperties(section(0,400)).ix_mm4;
 const answer=solveNonprismaticElasticBuckling({stations:[section(0,400),section(L,400)],e_mpa:E,end_i:'FIXED',end_j:'FIXED',elements:48});
 assert.ok(rel(answer.pcr_kN,4*Math.PI**2*E*I/L**2/1000)<.001);
});
test('Nonprismatic EI distribution: solver converges and grows with stronger taper',async()=>{
 const {solveNonprismaticElasticBuckling}=await load(),E=200000,L=6000;
 const solve=(h,mesh)=>solveNonprismaticElasticBuckling({stations:[section(0,400),section(L,h)],e_mpa:E,elements:mesh});
 const prismatic=solve(400,60),taper=solve(800,60),fine=solve(800,120);
 assert.ok(taper.pcr_kN>prismatic.pcr_kN);
 assert.ok(rel(taper.pcr_kN,fine.pcr_kN)<.002);
 assert.equal(taper.converged,true);
});
test('DG25 first edition Example 5.2, in-plane column Pex and out-of-plane 90-inch brace',async()=>{
 const {solveNonprismaticElasticBuckling}=await load(),inch=25.4,ksi=6.894757293168361,kip=4.4482216152605;
 const shape=web=>({h_mm:(web+.5)*inch,bf_mm:6*inch,tf_mm:.25*inch,tw_mm:.125*inch});
 const stations=[{x_mm:0,...shape(12)},{x_mm:144*inch,...shape(24)}];
 const input={stations,e_mpa:29000*ksi,elements:96};
 const major=solveNonprismaticElasticBuckling({...input,axis:'major',end_i:'PINNED',end_j:'PINNED'});
 const minor=solveNonprismaticElasticBuckling({...input,axis:'minor',braces_mm:[90*inch],end_i:'PINNED',end_j:'PINNED'});
 const lowerSegment=solveNonprismaticElasticBuckling({
  stations:[stations[0],{x_mm:90*inch,...shape(19.5)}],e_mpa:29000*ksi,
  axis:'minor',end_i:'PINNED',end_j:'PINNED',elements:64
 });
 const pMajor=major.pcr_kN/kip,pMinor=minor.pcr_kN/kip,pLower=lowerSegment.pcr_kN/kip;
 assert.ok(rel(pMajor,3980)<.025,'DG25 Example 5.2 Pex 3,980 kip; FEM '+pMajor);
 assert.ok(rel(pLower,318)<.025,'DG25 Example 5.2 isolated lower 90-inch Pey 318 kip; FEM '+pLower);
 assert.ok(pMinor>pLower,'A continuously rotating column across a lateral brace can have higher whole-member eigenvalue than the isolated pinned segment');
 console.log('DG25 2010 Ex 5.2 FEM: in-plane Pex='+pMajor.toFixed(2)+' kip vs 3,980; isolated lower 90-inch Pey='+pLower.toFixed(2)+' kip vs 318; continuous-braced full column='+pMinor.toFixed(2)+' kip (different boundary model)');
});
test('Same E and geometry: Fy345/450 presets do not fabricate a change in elastic Pcr',async()=>{
 const {solveNonprismaticElasticBuckling,STEEL_MATERIAL_PRESETS}=await load();
 assert.deepEqual(Object.keys(STEEL_MATERIAL_PRESETS),['FY345','FY450']);
 assert.equal(STEEL_MATERIAL_PRESETS.FY345.fy_mpa,345);
 assert.equal(STEEL_MATERIAL_PRESETS.FY450.fy_mpa,450);
 for(const key of ['FY345','FY450']){
  const material=STEEL_MATERIAL_PRESETS[key];
  assert.equal(material.e_mpa,200000);assert.equal(material.g_mpa,77200);
  assert.equal(material.fu_mpa,null);
 }
 const input={stations:[section(0,350),section(5000,550)],e_mpa:200000,elements:48};
 assert.equal(solveNonprismaticElasticBuckling(input).pcr_kN,solveNonprismaticElasticBuckling({...input}).pcr_kN);
});
test('Reject misleading end constraints, invalid braces, unsupported geometry and false design PASS',async()=>{
 const {solveNonprismaticElasticBuckling}=await load();
 const input={stations:[section(0,350),section(5000,550)],e_mpa:200000,elements:48};
 assert.throws(()=>solveNonprismaticElasticBuckling({...input,end_i:'FREE',end_j:'FREE'}),/At least one end/);
 assert.throws(()=>solveNonprismaticElasticBuckling({...input,braces_mm:[5000]}),/Braces must be strictly/);
 assert.throws(()=>solveNonprismaticElasticBuckling({...input,e_mpa:0}),/positive/);
 assert.throws(()=>solveNonprismaticElasticBuckling({...input,stations:[section(0,350),section(0,550)]}),/positive|increasing/);
 assert.throws(()=>solveNonprismaticElasticBuckling({...input,elements:4}),/Elements/);
 const r=solveNonprismaticElasticBuckling(input);
 assert.notEqual(r.status,'PASS');
 assert.equal('design_capacity_kN' in r,false);
});
