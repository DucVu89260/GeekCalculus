'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const corePath=path.resolve(__dirname,'../standards/aisc-dg25-example53-ltb.mjs');
const load=()=>import(pathToFileURL(corePath).href);
const near=(actual,expected,precision,label)=>{
 assert.ok(Math.abs(actual-expected)<=precision,label+': actual '+actual+' vs DG25 '+expected+' tolerance '+precision);
};
test('DG25 2010 Example 5.3 LRFD lower segment deep-end benchmark',async()=>{
 const {calculateDG25Example53LowerLTB,DG25_EXAMPLE_53_LOWER}=await load();
 const x=calculateDG25Example53LowerLTB({...DG25_EXAMPLE_53_LOWER,method:'LRFD',moment_mid_kipin:560,moment_deep_kipin:1120});
 assert.equal(x.source.example,'5.3, lower unbraced segment: LTB at deeper end');
 assert.equal(x.status,'BENCHMARK_SUBCASE_ONLY');
 assert.equal(x.member_design_status,'REVIEW_REQUIRED');
 // Source: AISC DG25 1st ed, Example 5.3, p. 65–70 (rounded printed values).
 near(x.intermediate.web_slenderness,156,.01,'deep-end h/tw');
 near(x.intermediate.a_w,1.63,.01,'a_w');
 near(x.intermediate.r_pg,.976,.001,'R_pg');
 near(x.intermediate.rt_derived_mid_in,1.58,.015,'DG25 Eq 5.4-11 r_t');
 near(x.intermediate.fe_ltb_cb1_ksi,88.2,.15,'Fe LTB Cb=1 ksi');
 near(x.intermediate.fmid_ksi,19.5,.1,'mid stress ksi');
 near(x.intermediate.f2_ksi,30.3,.1,'deep-end stress ksi');
 near(x.intermediate.cb_stress,1.47,.01,'DG25 stress-based Cb');
 near(x.intermediate.ltb_upper_cap_kipin,1990,3,'Rpg Rpc Myc upper limit');
 near(x.result.mn_ltb_kipin,1990,3,'DG25 Mn LTB kip-in');
 near(x.result.dc_ltb,.625,.002,'DG25 LRFD deep-end LTB D/C');
 near(x.intermediate.kc,.35,.0001,'DG25 Eq 5.4-24 kc min');
 near(x.intermediate.lambda_pf,8.73,.02,'compact flange limit');
 near(x.intermediate.lambda_rf,15.4,.10,'slender flange limit');
 near(x.result.mn_flb_kipin,1690,7,'DG25 deep-end FLB Mn kip-in');
 near(x.result.dc_flb,.736,.003,'DG25 LRFD deep-end FLB D/C');
 near(x.result.mn_tfr_kipin,1950,4,'DG25 tension flange rupture nominal Mn');
 assert.ok(x.result.dc_tfr<x.result.dc_flb,'TFR should not control over FLB');
 assert.equal(x.result.governing_known_limit_state,'FLB');
 console.log('DG25 Example 5.3 LRFD: Fe='+x.intermediate.fe_ltb_cb1_ksi.toFixed(3)+
 ' ksi, Cb='+x.intermediate.cb_stress.toFixed(4)+', Rpg='+x.intermediate.r_pg.toFixed(4)+
 ', Mn='+x.result.mn_ltb_kipin.toFixed(1)+' kip-in, D/C(LTB)='+x.result.dc_ltb.toFixed(4)+', D/C(FLB)='+x.result.dc_flb.toFixed(4));
});
test('DG25 2010 Example 5.3 ASD lower segment deep-end benchmark',async()=>{
 const {calculateDG25Example53LowerLTB,DG25_EXAMPLE_53_LOWER}=await load();
 const x=calculateDG25Example53LowerLTB({...DG25_EXAMPLE_53_LOWER,method:'ASD',moment_mid_kipin:375,moment_deep_kipin:750});
 near(x.intermediate.cb_stress,1.47,.01,'ASD Cb');
 near(x.result.mn_ltb_kipin,1990,3,'ASD nominal strength');
 near(x.result.dc_ltb,.629,.002,'DG25 ASD deep-end LTB D/C');
 near(x.result.mn_flb_kipin,1690,7,'DG25 ASD FLB Mn');
 near(x.result.dc_flb,.741,.003,'DG25 ASD deep-end FLB D/C');
 near(x.result.mn_tfr_kipin,1950,4,'DG25 ASD tension flange rupture nominal Mn');
 assert.ok(x.result.dc_tfr<x.result.dc_flb);
 assert.equal(x.result.governing_known_limit_state,'FLB');
});
test('reject unsupported tapered geometry/assumptions and false whole-member certification',async()=>{
 const {calculateDG25Example53LowerLTB,DG25_EXAMPLE_53_LOWER}=await load();
 const base={...DG25_EXAMPLE_53_LOWER,method:'LRFD',moment_mid_kipin:560,moment_deep_kipin:1120};
 for(const [patch,pattern] of [
  [{scope:'DG25_2022_GENERAL_TAPER'},/Only the explicitly/],
  [{pure_depth_taper_confirmed:false},/Confirm second-order/],
  [{second_order_confirmed:false},/Confirm second-order/],
  [{applicable_bracing_confirmed:false},/Confirm second-order/],
  [{j_mid_in4:.02},/requires J=0/],
  [{depth_mid_in:12},/rt does not match/],
  [{rpc_deep:1.1},/requires Rpc=1/],
  [{fy_ksi:5},/not slender/],
  [{tension_flange_net_area_in2:2},/Net area cannot exceed/],
  [{moment_mid_kipin:0},/must be positive/],
  [{moment_mid_kipin:1500},/increasing moment/],
 ])assert.throws(()=>calculateDG25Example53LowerLTB({...base,...patch}),pattern);
 const x=calculateDG25Example53LowerLTB(base);
 assert.ok(x.blockers.length>=3);
 assert.notEqual(x.member_design_status,'PASS');
});

test('DG25 example calculation is numerically invariant at the explicit SAP kN-m-MPa boundary',async()=>{
 const {calculateDG25Example53LowerLTB,calculateDG25Example53FromSI,toDG25Example53SI,DG25_EXAMPLE_53_LOWER}=await load();
 const us={...DG25_EXAMPLE_53_LOWER,method:'LRFD',moment_mid_kipin:560,moment_deep_kipin:1120};
 const si=toDG25Example53SI(us),a=calculateDG25Example53LowerLTB(us),b=calculateDG25Example53FromSI(si);
 assert.equal(si.units,'MPa_mm_kN_m');
 near(b.result_si.mn_ltb_kNm,a.result.mn_ltb_kipin*.1129848290276167,1e-7,'LTB unit conversion');
 near(b.result_si.mn_flb_kNm,a.result.mn_flb_kipin*.1129848290276167,1e-7,'FLB unit conversion');
 near(b.result_si.dc_flb,a.result.dc_flb,1e-10,'LRFD FLB D/C unit invariance');
 near(b.result_si.dc_ltb,a.result.dc_ltb,1e-10,'LRFD LTB D/C unit invariance');
 assert.equal(b.member_design_status,'REVIEW_REQUIRED');
 assert.throws(()=>calculateDG25Example53FromSI({...si,units:'kN_mm_ksi'}),/Expected explicit/);
});
