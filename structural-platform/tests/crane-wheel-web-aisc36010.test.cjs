'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const load=()=>import('../standards/aisc360-10-crane-wheel-web.mjs');
const input={method:'ASD',d_mm:400,tw_mm:8,tf_mm:12,k_mm:16,bearing_mm:100,end_distance_mm:401,fyw_mpa:345,e_mpa:200000,demand_kN:150,concentric_single_wheel:true};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,JSON.stringify({actual:a,expected:b}));
test('AISC 360-10 J10.2 / J10.3 independent Decimal reference, ASD/LRFD',async()=>{
 const {checkCraneWheelWeb:check}=await load();
 const a=check(input),b=check({...input,method:'LRFD'});
 assert.equal(a.local_yielding.equation,'J10-2');assert.equal(a.local_crippling.equation,'J10-4');
 near(a.local_yielding.nominal_kN,496.8);near(a.local_yielding.available_kN,331.2);
 near(a.local_crippling.nominal_kN,733.532513595);near(a.local_crippling.available_kN,366.766256797);
 near(b.local_yielding.available_kN,496.8);near(b.local_crippling.available_kN,550.149385196);
 near(a.local_yielding.ratio,150/331.2);near(b.local_yielding.ratio,150/496.8);
 assert.equal(a.status,'REVIEW_REQUIRED');assert.equal(b.status,'REVIEW_REQUIRED');
});
test('Exact end distance and bearing length branch boundaries',async()=>{
 const {checkCraneWheelWeb:check}=await load();
 const a=check({...input,end_distance_mm:400});assert.equal(a.local_yielding.equation,'J10-3');near(a.local_yielding.nominal_kN,386.4);
 assert.equal(check({...input,end_distance_mm:200}).local_crippling.equation,'J10-4');
 const b=check({...input,end_distance_mm:199,bearing_mm:80});
 assert.equal(b.local_crippling.equation,'J10-5a');near(b.local_crippling.nominal_kN,345.501299708);
 const c=check({...input,end_distance_mm:199,bearing_mm:100});
 assert.equal(c.local_crippling.equation,'J10-5b');near(c.local_crippling.nominal_kN,373.854575827);
 assert.equal(c.governing,'J10.3');
});
test('Input barriers, nonconcentric loads, and explicit exceeded resistance',async()=>{
 const {checkCraneWheelWeb:check}=await load();
 for(const bad of [{end_distance_mm:''},{end_distance_mm:-1},{k_mm:11},{bearing_mm:0},{fyw_mpa:0},{demand_kN:'150'},{method:'AUTO'},{concentric_single_wheel:false}])
  assert.throws(()=>check({...input,...bad}));
 const a=check({...input,demand_kN:1000});
 assert.equal(a.local_yielding.status,'EXCEEDS_SCOPED_RESISTANCE');
 assert.equal(a.status,'REVIEW_REQUIRED');
});
