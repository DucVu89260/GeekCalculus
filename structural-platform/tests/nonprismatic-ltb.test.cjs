'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const load=()=>import('../frontend/vue/public/nonprismatic-ltb.mjs');
const near=(a,b,t)=>assert.ok(Math.abs(a-b)/Math.abs(b)<t,JSON.stringify({actual:a,expected:b,tolerance:t}));
const s=(x,h)=>({x_mm:x,h_mm:h,bf_mm:200,tf_mm:12,tw_mm:8});
const L=6000,E=200000,G=77200;
const base={stations:[s(0,500),s(L,500)],moment_stations:[{x_mm:0,moment_kNm:100},{x_mm:L,moment_kNm:100}],e_mpa:E,g_mpa:G,element_count:64,reference_confirmed:true};
test('Fork prismatic constant moment matches exact Vlasov Mcr, no design resistance',async()=>{
 const {solveNonprismaticLTB:solve}=await load();
 // Independent analytic thin-walled section values; same idealized geometry model.
 // Derive with explicit dimensions rather than production section calculator.
 const iy=2*12*200**3/12+476*8**3/12,j=(2*200*12**3+488*8**3)/3,cw=12*200**3*488**2/24;
 const expected=Math.PI/L*Math.sqrt(E*iy*(G*j+Math.PI**2*E*cw/L**2))/1e6;
 const a=solve(base);
 near(a.critical_moment_max_kNm,expected,.0001);near(a.gamma_e,expected/100,.0001);
 assert.equal(a.member_design_status,'REVIEW_REQUIRED');assert.equal(a.status,'ELASTIC_LTB_ONLY');
 assert.ok(!('nominal_strength_kNm' in a));assert.ok(a.mode_residual<1e-3);
 assert.equal(a.mode_shape[0].lateral_relative,0);assert.equal(a.mode_shape.at(-1).twist_relative,0);
});
test('Signed reverse-curvature moment matches independent 64-term Fourier Ritz SVD',async()=>{
 const {solveNonprismaticLTB:solve}=await load();
 const r=solve({...base,moment_stations:[{x_mm:0,moment_kNm:100},{x_mm:L,moment_kNm:-100}]});
 // Independent numpy/scipy Gauss-256, 64 sine functions: 7.084405695734897.
 near(r.gamma_e,7.084405695734897,.0002);
 const neg=solve({...base,moment_stations:[{x_mm:0,moment_kNm:-200},{x_mm:L,moment_kNm:200}]});
 near(neg.gamma_e,r.gamma_e/2,.0001);
});
function published(L,P=1,height=0){
 const w=(x,h)=>({x_mm:x,h_mm:h,bf_mm:150,tf_mm:10.7,tw_mm:7.1});
 return {stations:[w(0,240),w(L/2,300),w(L,240)],e_mpa:210000,g_mpa:210000/2.6,
 moment_stations:[{x_mm:0,moment_kNm:0},{x_mm:L/2,moment_kNm:P*L/4000},{x_mm:L,moment_kNm:0}],
 point_loads:[{x_mm:L/2,force_kN:P,height_mm:height}],element_count:64,reference_confirmed:true};
}
test('Published WTB1 and WTB3: tapered point loads, both shear centre and eccentric',async()=>{
 const {solveNonprismaticLTB:solve}=await load();
 // Applied Sciences 2025 15(13) 7572, Tables 1,3,5. Printed values independently
 // published from Ritz and ABAQUS; P_ref=1 kN so gamma=P_cr in kN.
 for(const [L,expected] of [[6000,[[48.3,48.3],[69.9,68.5],[100.4,99.6]]],[8000,[[27.3,27.3],[36.9,36.5],[49.5,49.3]]]]){
  const outputs=[-144.65,0,144.65].map(height=>solve(published(L,1,height)));
  outputs.forEach((r,i)=>{near(r.gamma_e,expected[i][0],.03);near(r.gamma_e,expected[i][1],.03);});
  assert.ok(outputs[0].gamma_e<outputs[1].gamma_e&&outputs[1].gamma_e<outputs[2].gamma_e);
  near(solve(published(L,2,-144.65)).gamma_e,outputs[0].gamma_e/2,.0001);
  const uniform=solve({...published(L),point_loads:[],moment_stations:[{x_mm:0,moment_kNm:1},{x_mm:L,moment_kNm:1}]});
  near(uniform.gamma_e,L===6000?76.2:53.7,.01);
  const udl=solve({...published(L),point_loads:[],moment_stations:Array.from({length:33},(_,i)=>{
   const x=i*L/32;return {x_mm:x,moment_kNm:x*(L-x)/2/1e6};
  })});
  near(udl.gamma_e,L===6000?19.3:7.6,.01);
 }
});
test('Mesh refinement and exact stations; ideal fork brace increases critical load',async()=>{
 const {solveNonprismaticLTB:solve}=await load();
 const a=solve({...published(L),element_count:32}),b=solve({...published(L),element_count:128});
 near(a.gamma_e,b.gamma_e,.001);
 assert.ok(b.mode_shape.some(r=>r.x_mm===L/2));
 const fork=solve({...base,braces:[{x_mm:L/2,type:'FORK'}]});
 const raw=solve(base);
 const half=solve({...base,stations:[s(0,500),s(L/2,500)],moment_stations:[{x_mm:0,moment_kNm:100},{x_mm:L/2,moment_kNm:100}]});
 near(fork.gamma_e,half.gamma_e,.0002);assert.ok(fork.gamma_e>raw.gamma_e);
 const at=fork.mode_shape.find(r=>r.x_mm===L/2);assert.equal(at.lateral_relative,0);assert.equal(at.twist_relative,0);
});
test('Cantilever ideal FIXED–FREE, load reversal and distributed height terms',async()=>{
 const {solveNonprismaticLTB:solve}=await load();
 const a=solve({...base,end_i:'FIXED',end_j:'FREE'}),b=solve({...base,end_i:'FREE',end_j:'FIXED'});
 // Independent 12-term polynomial Ritz: eliminate lateral curvature, solve torsion energy eigenproblem.
 near(a.gamma_e,1.2207211900888628,.0002);
 near(a.gamma_e,b.gamma_e,.0001);assert.ok(a.gamma_e<solve(base).gamma_e);
 const q=Array.from({length:17},(_,i)=>{let x=i*L/16;return {x_mm:x,moment_kNm:x*(L-x)/2/1e6};});
 const c={...base,moment_stations:q};
 const height=h=>[{x_mm:0,q_kNm:1,height_mm:h},{x_mm:L,q_kNm:1,height_mm:h}];
 const top=solve({...c,distributed_load_stations:height(-244)}),center=solve(c),bottom=solve({...c,distributed_load_stations:height(244)});
 assert.ok(top.gamma_e<center.gamma_e&&center.gamma_e<bottom.gamma_e);
});
test('Reject unsupported/missing force profiles, geometry and unconfirmed load cases',async()=>{
 const {solveNonprismaticLTB:solve}=await load();
 for(const bad of [
  {reference_confirmed:false},{axial_kN:50},{reference_axial_stations:[]},{g_mpa:0},{element_count:7},
  {end_i:'FREE',end_j:'FORK'},{braces:[{x_mm:3000,type:'FLANGE'}]},
  {stations:[s(0,500),{...s(L,700),bf_mm:220}]},
  {moment_stations:[{x_mm:0,moment_kNm:0},{x_mm:L,moment_kNm:0}]},
  {moment_stations:[{x_mm:0,moment_kNm:100},{x_mm:L-1,moment_kNm:0}]},
  {point_loads:[{x_mm:L+1,force_kN:1,height_mm:0}]},
  {distributed_load_stations:[{x_mm:0,q_kNm:1,height_mm:0},{x_mm:100,q_kNm:1,height_mm:0}]}
 ])assert.throws(()=>solve({...base,...bad}));
});
