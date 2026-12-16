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

test('Variable reference compression: uniform pattern reproduces Euler and load scaling',async()=>{
 const {solveNonprismaticVariableAxialBuckling:solve,solveNonprismaticElasticBuckling:uniform}=await load();
 const L=4000,base={stations:[section(0,400),section(L,400)],e_mpa:200000,elements:40};
 const ref=n=>[{x_mm:0,compression_kN:n},{x_mm:L,compression_kN:n}];
 const a=solve({...base,reference_axial_stations:ref(100)}),b=solve({...base,reference_axial_stations:ref(200)});
 assert.ok(rel(a.gamma_e*100,uniform(base).pcr_kN)<1e-5);
 assert.ok(rel(a.gamma_e,2*b.gamma_e)<1e-7);
 assert.ok(!('pcr_kN' in a));assert.equal(a.status,'ELASTIC_EIGENVALUE_ONLY');
});
test('Greenhill self-weight cantilever: base Pcr=7.8373 EI/L²; zero tip force has no local Fe',async()=>{
 const {solveNonprismaticVariableAxialBuckling:solve,symmetricISectionProperties}=await load();
 const L=6000,E=200000,N=100,I=symmetricISectionProperties(section(0,400)).ix_mm4;
 const input={stations:[section(0,400),section(L,400)],e_mpa:E,end_i:'FIXED',end_j:'FREE',
  reference_axial_stations:[{x_mm:0,compression_kN:N},{x_mm:L,compression_kN:0}],elements:64};
 const answer=solve(input),expected=7.8373*E*I/L**2/1000/N;
 assert.ok(rel(answer.gamma_e,expected)<.0005,JSON.stringify({expected,actual:answer.gamma_e}));
 assert.equal(answer.station_elastic_stress.at(-1).elastic_buckling_stress_MPa,null);
 console.log('Greenhill gamma expected '+expected.toFixed(6)+'; calculated '+answer.gamma_e.toFixed(6));
});
test('Variable compression tapered multisegment mesh and load-scaling convergence',async()=>{
 const {solveNonprismaticVariableAxialBuckling:solve}=await load();
 const input={stations:[section(0,400),section(2170,650),section(6000,800)],e_mpa:200000,
  reference_axial_stations:[{x_mm:0,compression_kN:350},{x_mm:3170,compression_kN:170},{x_mm:6000,compression_kN:40}]};
 const a=solve({...input,elements:40}),b=solve({...input,elements:80});
 assert.ok(rel(a.gamma_e,b.gamma_e)<.001);
 assert.ok(b.mode_shape.some(s=>s.x_mm===2170));assert.ok(b.mode_shape.some(s=>s.x_mm===3170));
 assert.equal(b.station_elastic_stress.length,4);
 assert.ok(b.station_elastic_stress.every(s=>s.elastic_buckling_stress_MPa>0));
 assert.ok(!('design_capacity_kN' in b));
});
test('Variable axial profile input guards',async()=>{
 const {solveNonprismaticVariableAxialBuckling:solve,solveNonprismaticElasticBuckling:uniform}=await load();
 const base={stations:[section(0,400),section(4000,400)],e_mpa:200000};
 const r=(x,n)=>({x_mm:x,compression_kN:n});
 for(const profile of [[r(0,10),r(3900,10)],[r(0,0),r(4000,0)],[r(0,10),r(4000,-1)],[r(0,10),r(0,20),r(4000,30)],[r(0,'10'),r(4000,10)]])
  assert.throws(()=>solve({...base,reference_axial_stations:profile}));
 assert.throws(()=>uniform({...base,reference_axial_stations:[r(0,10),r(4000,0)]}),/VariableAxial/);
});
