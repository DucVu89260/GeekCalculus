/**
 * Published teaching-example benchmark ONLY — AISC Night School 40, Session 4
 * (March 10, 2026) and Session 6 (March 24, 2026).
 *
 * Scope: numerical replay of explicitly cited intermediate checkpoints.
 * Not a generalized Crane Beam designer, and NOT a permit to publish member
 * PASS for a user-provided design. S4: W36x441 + two L6x6x3/4, 40 ft runway.
 * S6: fatigue checks on the SAME assembly with 1,000,000 cycles.
 *
 * US units here follow the published slides (kip, kip-ft, in, ksi).
 */
export const NIGHT_SCHOOL_CRANE_REFERENCE=Object.freeze({
  name:'AISC Night School 40 — Crane Runway / Fatigue benchmark',
  editions:{session4:'March 10 2026, Session 4',session6:'March 24 2026, Session 6'},
  sources:{
    session4:'Handout_NS40_4 Industrial Structure Design_Design_crane_runway_structures_2 per.pdf',
    session6:'Handout_NS40_6 Industrial Structure Design_fatigue_inspect_maint_2per.pdf'
  },
  grade:'W36x441 (A992) with two L6x6x3/4 (A572)',span_ft:40,fy_ksi:50,
  crane_class:'CMAA E',cycles:1_000_000,
  section:{a_in2:146.9,ix_in4:35830,iy_top_in4:2828,iy_bottom_in4:999,
    sx_top_in3:2025,sx_bottom_in3:1690,sy_top_in3:236,sy_bottom_in3:118,
    q_major_in3:114.2,q_minor_in3:86.6,tw_in:1.36,k_in:3.39,rail_depth_in:6},
  wheel:{max_kip:62,min_kip:22,impact_fraction:.25,
    crane_dead_kip:26.7,crane_lift_kip:35.3,lateral_kip:6.5},
  session4:{lbearing_in:12,max_vertical_deflection_in:.48,max_lateral_deflection_in:1.2,
    m_ltb_nominal_kipft:6581,mu_major_lrfd_kipft:3530,ma_major_asd_kipft:2427,
    mu_minor_top_lrfd_kipft:356,ma_minor_top_asd_kipft:223,
    major_design_phi:.9,major_design_omega:1.67},
  session6:{max_wheel_moment_kipft:1770,min_wheel_moment_kipft:627,
    dead_moment_kipft:121,minor_bottom_lateral_moment_kipft:36.8,
    v_major_cyclic_kip:194,v_minor_cyclic_kip:12.2,
    effective_weld_lines:1.5,weld_size_in:.25,
    top_flange_stress_ranges_ksi:[14.8,17.1,13.8],
    top_flange_categories:['A','A','B'],
    top_flange_thresholds_ksi:[24,24,16],
    spectrum:[{range_ksi:28,cycles:5000},{range_ksi:18,cycles:420000},
      {range_ksi:14,cycles:420000},{range_ksi:10,cycles:420000}]
  }
});
const positive=(v,key)=>{if(!Number.isFinite(v)||v<=0)throw Error(key+' must be positive and finite');return v};
export const AISC_FATIGUE_CATEGORY=Object.freeze({
  A:{cf:25,fth_ksi:24},B:{cf:12,fth_ksi:16},C:{cf:4.4,fth_ksi:10},
  D:{cf:2.2,fth_ksi:7},E:{cf:1.1,fth_ksi:4.5}
});
/** AISC 360 Appendix 3 Eq A-3-1, plain material & welded detail categories. */
export function fatigueAllowableRangeKsi({cf,cycles,fth_ksi}){
  positive(cf,'Cf');positive(cycles,'cycles');positive(fth_ksi,'FTH');
  return Math.max(1000*Math.cbrt(cf/cycles),fth_ksi);
}
/** AISC 360 Appendix 3 Eq A-3-2, fillet weld throat shear category F. */
export function weldThroatAllowableRangeKsi({cycles}){
  positive(cycles,'cycles');
  return Math.max(100*Math.pow(1.5/cycles,1/6),8);
}
/** Miner damage from constant-amplitude S-N inversion; use only if Cf is
 * appropriate to the selected detail category. Does not use a threshold
 * to fabricate infinite life when SOME histogram bins exceed it. */
export function minerSpectrumDamage({cf,spectrum}){
  positive(cf,'Cf');
  if(!Array.isArray(spectrum)||!spectrum.length)throw Error('Nonempty spectrum required');
  let cycles=0,third=0,damage=0;
  for(const bin of spectrum){
    const ni=positive(bin.cycles,'cycle bin'),stress=positive(bin.range_ksi,'stress range');
    cycles+=ni;third+=ni*stress**3;
    damage+=ni*stress**3/(1e9*cf);
  }
  return {cycles,equivalent_range_ksi:Math.cbrt(third/cycles),damage,unused_fraction:1-damage,
    status:'PUBLISHED_SPECTRUM_REPLAY_ONLY'};
}
export function checkAiscNightSchoolCraneExample(){
  const r=NIGHT_SCHOOL_CRANE_REFERENCE,{section:s,wheel:w,session4:a,session6:f}=r;
  // S4 slide 17, 42, 60–65, 79–83; E/F load position factors are example only.
  const verticalImpact=w.max_kip*w.impact_fraction;
  const localWebYieldNominalKip=r.fy_ksi*s.tw_in*(5*s.k_in+a.lbearing_in);
  const majorLtbAvailableLrfd=a.m_ltb_nominal_kipft*a.major_design_phi;
  const majorLtbAvailableAsd=a.m_ltb_nominal_kipft/a.major_design_omega;
  const lateralEffectiveTop=w.lateral_kip*(1+(s.rail_depth_in+2.44/2)/(38.9-2.44));
  const lateralEffectiveBottom=w.lateral_kip*(s.rail_depth_in+2.44/2)/(38.9-2.44);
  // S6 slides 76–79: D is in max stress but EXCLUDED from cyclic stress range.
  const bottomPeakStressKsi=(f.dead_moment_kipft+f.max_wheel_moment_kipft)*12/s.sx_bottom_in3
    +(f.minor_bottom_lateral_moment_kipft/2)*12/s.sy_bottom_in3;
  const bottomCyclicStressKsi=f.max_wheel_moment_kipft*12/s.sx_bottom_in3
    +(f.minor_bottom_lateral_moment_kipft/2)*12/s.sy_bottom_in3;
  const bottomFatigueAllowable=fatigueAllowableRangeKsi({...AISC_FATIGUE_CATEGORY.A,cycles:r.cycles});
  // S6 slide 100–104: weld q = qv+2qh (lateral reversal), then divide by
  // effective weld lines before fillet throat area. Stress given in ksi.
  const qVertical=f.v_major_cyclic_kip*s.q_major_in3/s.ix_in4;
  const qLateral=f.v_minor_cyclic_kip*s.q_minor_in3/s.iy_top_in4;
  const weldRange=(qVertical+2*qLateral)/(f.effective_weld_lines*.707*f.weld_size_in);
  const topFlange=f.top_flange_stress_ranges_ksi.map((applied,i)=>{
    const key=f.top_flange_categories[i],cat=AISC_FATIGUE_CATEGORY[key];
    return {point:'ABC'[i],category:key,applied_ksi:applied,
      threshold_ksi:f.top_flange_thresholds_ksi[i],
      allowable_ksi:fatigueAllowableRangeKsi({...cat,cycles:r.cycles}),
      benchmark_ratio:applied/fatigueAllowableRangeKsi({...cat,cycles:r.cycles})};
  });
  const miner=minerSpectrumDamage({cf:AISC_FATIGUE_CATEGORY.B.cf,spectrum:f.spectrum});
  return {
    source:'AISC_NIGHT_SCHOOL_40_2026_HANDOUTS',scope:'PUBLISHED_EXAMPLE_REPLAY_ONLY',
    engineering_status:'REVIEW_REQUIRED',
    strength:{
      impact_per_wheel_kip:verticalImpact,
      wheel_lateral_top_effective_kip:lateralEffectiveTop,
      wheel_lateral_bottom_effective_kip:lateralEffectiveBottom,
      web_yielding_nominal_kip:localWebYieldNominalKip,
      web_yielding_lrfd_kip:localWebYieldNominalKip,
      web_yielding_asd_kip:localWebYieldNominalKip/1.5,
      ltb_lrfd_kipft:majorLtbAvailableLrfd,
      ltb_asd_kipft:majorLtbAvailableAsd,
      dc_ltb_lrfd:a.mu_major_lrfd_kipft/majorLtbAvailableLrfd,
      dc_ltb_asd:a.ma_major_asd_kipft/majorLtbAvailableAsd
    },
    fatigue:{
      peak_bottom_stress_ksi:bottomPeakStressKsi,
      cyclic_bottom_stress_ksi:bottomCyclicStressKsi,
      bottom_category:'A',bottom_allowable_ksi:bottomFatigueAllowable,
      bottom_demand_capacity:bottomCyclicStressKsi/bottomFatigueAllowable,
      top_flange:topFlange,
      weld_q_vertical_kip_per_in:qVertical,weld_q_lateral_kip_per_in:qLateral,
      weld_reversing_range_ksi:weldRange,
      weld_allowable_ksi:weldThroatAllowableRangeKsi({cycles:r.cycles}),
      miner_example2:miner
    },
    blockers:[
      'Strength and fatigue are published teaching example checks, not outputs for the user geometry.',
      'Asymmetric section, detail geometry, stress signs and load path must be confirmed independently.',
      'Web crippling/sidesway, flange local bending, bracing capacity, connection and weld fatigue need full code review.',
      'Crane cyclic loads must be distinguished from impact and permanent dead load.',
      'No claim that 2026 handout cites AISC 360-10 uniformly; fatigue session explicitly illustrates AISC 360-22.'
    ]
  };
}
