/**
 * AISC Design Guide 25 (first edition, 2010/2011), Example 5.3:
 * auditable LOWER UNBRACED LENGTH, DEEP-END flexural LTB benchmark.
 *
 * This is NOT a general tapered member design implementation. It implements
 * a restricted published worked-example subcase and returns NOT_VERIFIED for
 * entire member design: no in-plane/out-of-plane member stability analysis,
 * global elastic buckling, shear, flange local buckling or combined-force check.
 *
 * Units follow the printed worked example: ksi, in., kip-in.
 * No SAP2000, browser, or database dependency.
 *
 * Reference: AISC DG25 (1st ed.) Example 5.3, pages 64–70;
 * Sections 5.4.1–5.4.7; equations 5.4-1, 5.4-2, 5.4-6, 5.4-10, 5.4-19, 5.4-22, 5.4-30.
 * The second edition (2022) has a different basis (AISC 360-16), and
 * MUST be independently verified before assigning that edition label.
 */
const number=(value,name)=>{if(typeof value!=='number'||!Number.isFinite(value))throw Error(name+' must be finite');return value};
const positive=(value,name)=>{number(value,name);if(value<=0)throw Error(name+' must be positive');return value};
const within=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));

export const DG25_FIRST_EDITION_SCOPE=Object.freeze({
 publication:'AISC Design Guide 25 – Frame Design Using Web-Tapered Members',
 edition:'first_edition_2010',
 specificationBasis:'AISC_360_05',
 example:'5.3, lower unbraced segment: LTB at deeper end',
 status:'BENCHMARK_SUBCASE_ONLY'
});

/**
 * Worked-example-compatible formulas.
 * Inputs are deliberately explicit: a tapered member's elastic LTB result
 * must NOT be inferred from a prismatic Cb or an arbitrary midspan section.
 */
export function calculateDG25Example53LowerLTB(input){
 if(input?.scope!=='DG25_2010_EXAMPLE_5_3_LOWER_LTB')
  throw Error('Only the explicitly declared DG25 first-edition Example 5.3 LTB subcase is supported.');
 const {fy_ksi,fu_ksi,e_ksi,lb_in,rt_mid_in,ho_mid_in,depth_mid_in,j_mid_in4,
        sxc_mid_in3,sxc_deep_in3,myc_deep_kipin,myc_flb_deep_kipin,
        tension_flange_gross_area_in2,tension_flange_net_area_in2,
        depth_deep_in,web_thickness_in,flange_width_in,flange_thickness_in,
        moment_mid_kipin,moment_deep_kipin,method,
        rpc_deep,second_order_confirmed,web_slender_somewhere_confirmed,
        pure_depth_taper_confirmed,linear_moment_to_zero_confirmed,
        applicable_bracing_confirmed}=input;
 if(!['LRFD','ASD'].includes(method))throw Error('Choose LRFD or ASD.');
 for(const [key,value] of Object.entries({
  fy_ksi,fu_ksi,e_ksi,lb_in,rt_mid_in,ho_mid_in,depth_mid_in,sxc_mid_in3,
  sxc_deep_in3,myc_deep_kipin,myc_flb_deep_kipin,
  tension_flange_gross_area_in2,tension_flange_net_area_in2,depth_deep_in,web_thickness_in,
  flange_width_in,flange_thickness_in,moment_mid_kipin,moment_deep_kipin,
  rpc_deep}))positive(value,key);
 if(!Number.isFinite(j_mid_in4)||j_mid_in4!==0)throw Error('Example subcase requires J=0 due to slender web in unbraced length.');
 if(![second_order_confirmed,web_slender_somewhere_confirmed,pure_depth_taper_confirmed,linear_moment_to_zero_confirmed,applicable_bracing_confirmed].every(v=>v===true))
  throw Error('Confirm second-order forces, web slenderness, linear depth/moment and bracing; no generic tapered extrapolation.');
 if(rpc_deep!==1)throw Error('Example top slender-web case requires Rpc=1.');
 if(moment_mid_kipin>moment_deep_kipin)throw Error('Example requires increasing moment to deep end.');
 if(fu_ksi<fy_ksi)throw Error('Fu must not be smaller than Fy.');
 // Independently cross-check the printed r_t of DG25 Eq. 5.4-11
 // against the middle section's reported rounded geometric dimensions.
 const dMid=depth_mid_in+2*flange_thickness_in;
 const aMid=depth_mid_in*web_thickness_in/(flange_width_in*flange_thickness_in);
 const rtFromGeometry=flange_width_in/Math.sqrt(
  12*(ho_mid_in/dMid+aMid*depth_mid_in**2/(6*ho_mid_in*dMid))
 );
 if(Math.abs(rtFromGeometry-rt_mid_in)>.025)
  throw Error('Middle-section rt does not match DG25 Eq. 5.4-11. Confirm ho, depth and flange geometry.');
 const flangeSlenderness=flange_width_in/(2*flange_thickness_in);
 const webSlenderness=depth_deep_in/web_thickness_in;
 const webLambdaR=5.70*Math.sqrt(e_ksi/fy_ksi);
 if(!(webSlenderness>webLambdaR))throw Error('Deep-end web is not slender; this benchmark branch is not applicable.');
 const aw=within((depth_deep_in*web_thickness_in)/(flange_width_in*flange_thickness_in),0,10);
 const rpgRaw=1-aw/(1200+300*aw)*(webSlenderness-webLambdaR);
 const rpg=Math.min(1,rpgRaw);
 if(!(rpg>0&&rpg<=1))throw Error('Invalid Rpg for stated example applicability.');
 const feLtbCb1=Math.PI**2*e_ksi/((lb_in/rt_mid_in)**2);
 const fyOverFe=fy_ksi/feLtbCb1;
 const flOverFy=.7;
 if(!(feLtbCb1/fy_ksi>flOverFy&&feLtbCb1/fy_ksi<8.2))
  throw Error('DG25 Eq 5.4-19 branch is not applicable for supplied Fe/Fy.');
 const f0=0;
 const fmid=moment_mid_kipin/sxc_mid_in3;
 const f2=moment_deep_kipin/sxc_deep_in3;
 if(!(fmid>f2/2))throw Error('Example f1=2 fmid-f2 condition is not met.');
 const f1=Math.max(f0,2*fmid-f2);
 const ratio=f1/f2;
 const cb=Math.min(2.3,1.75-1.05*ratio+.3*ratio*ratio);
 // Eq. 5.4-19, as illustrated in DG25 2010 Example 5.3.
 const transition=(Math.PI/(feLtbCb1/fy_ksi)-1.1)/(Math.PI/flOverFy-1.1);
 const ltbRaw=cb*rpg*rpc_deep*myc_deep_kipin*(1-(1-flOverFy/rpc_deep)*transition);
 const nominalLtb=Math.min(ltbRaw,rpg*rpc_deep*myc_deep_kipin);
 const capacity=method==='LRFD'?.9*nominalLtb:nominalLtb/1.67;
 const utilization=moment_deep_kipin/capacity;
 // DG25 2010 Eq. 5.4-22: deep-end noncompact compression flange,
 // with slender-web reduction from Eq. 5.4-6.
 const kc=within(4/Math.sqrt(webSlenderness),.35,.76);
 const fl=flOverFy*fy_ksi;
 const lambdaPf=.38*Math.sqrt(e_ksi/fy_ksi);
 const lambdaRf=.95*Math.sqrt(kc*e_ksi/fl);
 if(!(lambdaPf<flangeSlenderness&&flangeSlenderness<lambdaRf))
  throw Error('Example deep-end flange must be noncompact for Eq. 5.4-22.');
 const flbInterpolation=(flangeSlenderness-lambdaPf)/(lambdaRf-lambdaPf);
 const nominalFlb=rpg*(rpc_deep*myc_flb_deep_kipin-(rpc_deep*myc_flb_deep_kipin-fl*sxc_deep_in3)*flbInterpolation);
 const flbCapacity=method==='LRFD'?.9*nominalFlb:nominalFlb/1.67;
 const flbUtilization=moment_deep_kipin/flbCapacity;
 // DG25 first edition Eq. 5.4-30 (tension flange rupture at the brace holes).
 // Net area and hole geometry have been taken from the explicit worked example;
 // generic member net-section/connection layout is NOT inferred from SAP.
 if(tension_flange_net_area_in2>tension_flange_gross_area_in2)
  throw Error('Net area cannot exceed gross tension flange area.');
 const yt=fy_ksi/fu_ksi<=.8?1:1.1;
 const tensionRuptureApplies=fu_ksi*tension_flange_net_area_in2<yt*fy_ksi*tension_flange_gross_area_in2;
 if(!tensionRuptureApplies)throw Error('Example 5.3 requires applicable tension flange rupture at brace holes.');
 const nominalTfr=fu_ksi*tension_flange_net_area_in2/tension_flange_gross_area_in2*sxc_deep_in3;
 const tfrCapacity=method==='LRFD'?.9*nominalTfr:nominalTfr/1.67;
 const tfrUtilization=moment_deep_kipin/tfrCapacity;
 const scored={LTB:utilization,FLB:flbUtilization,TFR:tfrUtilization};
 const governingKnown=Object.entries(scored).sort((a,b)=>b[1]-a[1])[0][0];
 return {
  schema:'geekcalculus-dg25-first-edition-example53-ltb-1',
  source:DG25_FIRST_EDITION_SCOPE,
  status:'BENCHMARK_SUBCASE_ONLY',
  unit_system:'ksi_in_kip-in',
  method,
  inputs:{
   deep_end:structuredClone(input),
   verified_assumptions:['linear depth-only taper','linear moment to zero at small end','web slender somewhere along Lb','J=0','end bracing declared','second-order moment provided']
  },
  intermediate:{
   web_slenderness:webSlenderness,lambda_rw:webLambdaR,flange_slenderness:flangeSlenderness,
   a_w:aw,r_pg:rpg,rt_derived_mid_in:rtFromGeometry,fe_ltb_cb1_ksi:feLtbCb1,
   kc,fl_ksi:fl,lambda_pf:lambdaPf,lambda_rf:lambdaRf,flb_interpolation:flbInterpolation,
   yt,tension_rupture_applies:tensionRuptureApplies,
   f0_ksi:f0,fmid_ksi:fmid,f1_ksi:f1,f2_ksi:f2,
   cb_stress:cb,fe_over_fy:feLtbCb1/fy_ksi,fl_over_fy:flOverFy,
   ltb_raw_kipin:ltbRaw,ltb_upper_cap_kipin:rpg*rpc_deep*myc_deep_kipin
  },
  result:{mn_ltb_kipin:nominalLtb,mc_ltb_kipin:capacity,dc_ltb:utilization,
   mn_flb_kipin:nominalFlb,mc_flb_kipin:flbCapacity,dc_flb:flbUtilization,
   mn_tfr_kipin:nominalTfr,mc_tfr_kipin:tfrCapacity,dc_tfr:tfrUtilization,
   governing_known_limit_state:governingKnown,dc_governing_known:Math.max(utilization,flbUtilization,tfrUtilization)},
  member_design_status:'REVIEW_REQUIRED',
  blockers:[
   'Example 5.3 lower-segment LTB only, not a general Design Guide 25 strength evaluation.',
   'Elastic LTB for arbitrary geometry and bracing requires an independently verified eigenvalue/elastic buckling analysis.',
   'Only deep-end FLB is assessed; no all-station flange buckling, axial, shear, combined strength, full-member stability or connection checks.',
   'DG25 first edition is based on an earlier AISC specification than DG25 second edition (2022).'
  ]
 };
}

/** Reproducible exact publication example data, not a user member load case. */
export const DG25_EXAMPLE_53_LOWER=Object.freeze({
 scope:'DG25_2010_EXAMPLE_5_3_LOWER_LTB',
 fy_ksi:55,fu_ksi:70,e_ksi:29000,lb_in:90,
 rt_mid_in:1.58,ho_mid_in:16.1,depth_mid_in:15.8,j_mid_in4:0,
 sxc_mid_in3:28.7,sxc_deep_in3:37,myc_deep_kipin:2040,myc_flb_deep_kipin:2030,
 tension_flange_gross_area_in2:1.50,tension_flange_net_area_in2:1.13,
 depth_deep_in:19.5,web_thickness_in:.125,flange_width_in:6,flange_thickness_in:.25,
 rpc_deep:1,
 second_order_confirmed:true,web_slender_somewhere_confirmed:true,
 pure_depth_taper_confirmed:true,linear_moment_to_zero_confirmed:true,
 applicable_bracing_confirmed:true
});

// Input/output unit boundary for future SAP2000 adapter integration.
// SI inputs are mm, MPa, kN·m; the benchmark internal arithmetic is in the
// printed first-edition US units. No change to underlying SAP model units.
const DG25_UNITS=Object.freeze({
 ksiToMPa:6.894757293168361,
 inToMM:25.4,
 kipInToKNm:0.1129848290276167
});
const DG25_CONVERT_FIELDS=Object.freeze({
 mpa:['fy_ksi','fu_ksi','e_ksi'],
 mm:['lb_in','rt_mid_in','ho_mid_in','depth_mid_in','depth_deep_in','web_thickness_in','flange_width_in','flange_thickness_in'],
 mm2:['tension_flange_gross_area_in2','tension_flange_net_area_in2'],
 mm3:['sxc_mid_in3','sxc_deep_in3'],
 mm4:['j_mid_in4'],
 knm:['myc_deep_kipin','myc_flb_deep_kipin','moment_mid_kipin','moment_deep_kipin']
});
const DG25_FACTORS={
 mpa:DG25_UNITS.ksiToMPa,
 mm:DG25_UNITS.inToMM,
 mm2:DG25_UNITS.inToMM**2,
 mm3:DG25_UNITS.inToMM**3,
 mm4:DG25_UNITS.inToMM**4,
 knm:DG25_UNITS.kipInToKNm
};
export function toDG25Example53SI(us){
 const output={...us};
 for(const [unit,fields] of Object.entries(DG25_CONVERT_FIELDS)){
  for(const name of fields){const newName=name.replace('_ksi','_mpa').replace('_in4','_mm4').replace('_in3','_mm3').replace('_in2','_mm2').replace('_in','_mm').replace('_kipin','_knm');output[newName]=number(us[name],name)*DG25_FACTORS[unit];delete output[name];}
 }
 output.units='MPa_mm_kN_m';
 return output;
}
export function calculateDG25Example53FromSI(si){
 if(si?.units!=='MPa_mm_kN_m')throw Error('Expected explicit MPa, mm and kN·m source units.');
 const us={...si};
 for(const [unit,fields] of Object.entries(DG25_CONVERT_FIELDS)){
  for(const name of fields){const newName=name.replace('_ksi','_mpa').replace('_in4','_mm4').replace('_in3','_mm3').replace('_in2','_mm2').replace('_in','_mm').replace('_kipin','_knm');us[name]=number(si[newName],newName)/DG25_FACTORS[unit];delete us[newName];}
 }
 delete us.units;
 const answer=calculateDG25Example53LowerLTB(us);
 return {...answer,source_units:'MPa_mm_kN_m',
   result_si:{mn_ltb_kNm:answer.result.mn_ltb_kipin*DG25_UNITS.kipInToKNm,
     mn_flb_kNm:answer.result.mn_flb_kipin*DG25_UNITS.kipInToKNm,
     mn_tfr_kNm:answer.result.mn_tfr_kipin*DG25_UNITS.kipInToKNm,
     dc_ltb:answer.result.dc_ltb,dc_flb:answer.result.dc_flb,dc_tfr:answer.result.dc_tfr,
     governing_known_limit_state:answer.result.governing_known_limit_state}};
}
