import test from 'node:test'
import assert from 'node:assert/strict'
import {
 G2010_EQUATIONS,g2Kv2010,g2Cv2010,g2Nominal2010,g2StiffenerMinimum2010,g2StiffenerAttachment2010,
 g3Nominal2010,g3Ist2_2010,g3StiffenerSlenderness2010,g3RequiredBoundaryIst2010,g7IFlange2010,
} from '../../../../standards/aisc360-10-ih-shear-formulas.mjs'
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b)),`expected ${a} ≈ ${b}`)
test('the original 2010 G2-3/-4/-5 boundaries are equation-by-equation',()=>{
 assert.equal(G2010_EQUATIONS['G2-1'],'Vn=0.6 Fy (d tw) Cv')
 const e=200000,fy=345,kv=5,base={e_mpa:e,fy_mpa:fy,kv}
 const low=1.10*Math.sqrt(kv*e/fy),high=1.37*Math.sqrt(kv*e/fy)
 const atLow=g2Cv2010({...base,h_mm:low*10,tw_mm:10})
 assert.equal(atLow.clause,'G2-3');near(atLow.cv,1)
 const middle=g2Cv2010({...base,h_mm:(low+high)*5,tw_mm:10})
 assert.equal(middle.clause,'G2-4');near(middle.cv,2*low/(low+high))
 const atHigh=g2Cv2010({...base,h_mm:high*10,tw_mm:10})
 assert.equal(atHigh.clause,'G2-4');near(atHigh.cv,low/high)
 const elastic=g2Cv2010({...base,h_mm:(high+15)*10,tw_mm:10})
 assert.equal(elastic.clause,'G2-5')
 near(elastic.cv,1.51*kv*e/(fy*(high+15)**2))
})
test('G2-1 uses d*tw not clear h*tw, with separate rolled G2.1a factors',()=>{
 const cv=g2Cv2010({h_mm:770,tw_mm:8,e_mpa:200000,fy_mpa:345,kv:5})
 const vn=g2Nominal2010({d_mm:800,tw_mm:8,fy_mpa:345,cv:cv.cv})
 near(vn.aw_mm2,6400)
 near(vn.vn_kN,.6*345*800*8*cv.cv/1000)
 const rolled=g2Cv2010({h_mm:450,tw_mm:10,e_mpa:200000,fy_mpa:345,fabrication:'ROLLED'})
 assert.equal(rolled.clause,'G2-2')
 assert.equal(rolled.factor_key,'SHEAR_ROLLED_G21A')
 assert.equal(rolled.cv,1)
})
test('G2-6 kv and G2-7/-8 plate stiffener inertia use exact thresholds',()=>{
 const a=750,h=770,tw=8,lambda=h/tw
 const actual=g2Kv2010({h_mm:h,tw_mm:tw,a_mm:a,stiffened:true})
 near(actual.kv,5+5/(a/h)**2)
 const minimum=g2StiffenerMinimum2010({a_mm:a,h_mm:h,tw_mm:tw})
 near(minimum.ist_required_mm4,a*tw**3*Math.max(.5,2.5/(a/h)**2-2))
 assert.equal(g2Kv2010({h_mm:h,tw_mm:tw}).kv,5)
 assert.throws(()=>g2Kv2010({h_mm:780,tw_mm:3}),/h\/tw<260/)
 assert.equal(g2Kv2010({h_mm:h,tw_mm:tw,a_mm:3.01*h,stiffened:true}).kv,5)
 assert.equal(g2Kv2010({h_mm:h,tw_mm:tw,a_mm:(260/lambda)**2*h+1,stiffened:true}).kv,5)
})
test('G3-1/G3-2 and G3-5 are independent source equations',()=>{
 const e=200000,fy=345,d=800,tw=8,h=770,a=750
 const kv=g2Kv2010({h_mm:h,tw_mm:tw,a_mm:a,stiffened:true}).kv
 const cv=g2Cv2010({h_mm:h,tw_mm:tw,e_mpa:e,fy_mpa:fy,kv}).cv
 const g3=g3Nominal2010({fy_mpa:fy,e_mpa:e,d_mm:d,tw_mm:tw,h_mm:h,a_mm:a,kv,cv})
 const expected=0.6*fy*d*tw/1000*(cv+(1-cv)/(1.15*Math.sqrt(1+(a/h)**2)))
 near(g3.vn_kN,expected)
 assert.equal(g3.clause,'G3-2')
 const ist2=g3Ist2_2010({h_mm:h,fyw_mpa:fy,fyst_mpa:250,e_mpa:e})
 near(ist2.rho_st,345/250)
 near(ist2.ist2_mm4,h**4*(345/250)**1.3/40*(fy/e)**1.5)
})
test('G7 weak axis: bf*tf for each flange, b=bf/2 only for slenderness; LRFD and ASD',()=>{
 const b=300,tf=20,fy=345
 const r=g7IFlange2010({bf_mm:b,tf_mm:tf,fy_mpa:fy,e_mpa:200000})
 near(r.aw_per_flange_mm2,6000)
 near(r.vn_per_flange_kN,1242)
 near(r.vn_total_kN,2484)
 near(.90*r.vn_total_kN,2235.6)
 near(r.vn_total_kN/1.67,2484/1.67)
 assert.equal(r.clause,'G7/G2-1')
 assert.equal(r.cv,1)
})

test('2010 G3-3/G3-4 stiffener dimension and adjacent-panel interpolation',()=>{
 const check=g3StiffenerSlenderness2010({b_mm:80,t_mm:10,e_mpa:200000,fyst_mpa:345})
 near(check.ratio,8)
 near(check.limit,.56*Math.sqrt(200000/345))
 assert.equal(check.passes,true)
 assert.equal(g3StiffenerSlenderness2010({
   verified_ratio:30,e_mpa:200000,fyst_mpa:345,
 }).passes,false)
 const r=g3RequiredBoundaryIst2010({ist1_mm4:100,ist2_mm4:400,
   vr_kN:150,vc1_kN:100,vc2_kN:200})
 near(r.interpolation_ratio,.5)
 near(r.required_mm4,250)
 const noIncrease=g3RequiredBoundaryIst2010({
   ist1_mm4:100,ist2_mm4:400,vr_kN:0,vc1_kN:100,vc2_kN:200,
 })
 near(noIncrease.required_mm4,100)
 assert.throws(()=>g3RequiredBoundaryIst2010({
   ist1_mm4:100,ist2_mm4:400,vr_kN:220,vc1_kN:100,vc2_kN:200,
 }),/exceeds Vc2/)
 assert.throws(()=>g3RequiredBoundaryIst2010({
   ist1_mm4:100,ist2_mm4:400,vr_kN:150,vc1_kN:200,vc2_kN:200,
 }),/Vc2>Vc1/)
})

test('OFFICIAL AISC Design Examples V14.0 G.6: W21x48 weak-axis shear, two full flanges',()=>{
 const inch=25.4,ksi=6.894757293168361;
 const r=g7IFlange2010({bf_mm:8.14*inch,tf_mm:.430*inch,fy_mpa:50*ksi,e_mpa:29000*ksi})
 // G.6: Aw=2(8.14)(0.430)=7.00 in²; b=bf/2 only for b/tf.
 near(r.lambda,(8.14/2)/.430,1e-10)
 near(r.aw_per_flange_mm2/(inch**2),8.14*.430,1e-10)
 near(r.vn_total_kN/4.4482216152605,210,.003)
 near(.9*r.vn_total_kN/4.4482216152605,189,.003)
 near(r.vn_total_kN/1.67/4.4482216152605,126,.003)
});

test('AISC360-10 G2.2 actual weld/bolt details enforce 4tw–6tw, 305mm, min(16tw,250mm)',()=>{
 const welded={method:'CONTINUOUS_FILLET_WELD',stopped_short_tension_flange:false,
  web_weld_continuity_confirmed:true,compression_flange_attached:true};
 const check=(details,layout='PAIRED')=>g2StiffenerAttachment2010({tw_mm:8,layout,details});
 assert.equal(check(welded).status,'PASS');
 assert.equal(check({...welded,stopped_short_tension_flange:true,
  bearing_reaction_transmitted:false,weld_termination_distance_mm:32}).status,'PASS');
 assert.equal(check({...welded,stopped_short_tension_flange:true,
  bearing_reaction_transmitted:false,weld_termination_distance_mm:48}).status,'PASS');
 assert.equal(check({...welded,stopped_short_tension_flange:true,
  bearing_reaction_transmitted:false,weld_termination_distance_mm:49}).status,'REVIEW_REQUIRED');
 assert.equal(check({...welded,stopped_short_tension_flange:true,
  bearing_reaction_transmitted:true,weld_termination_distance_mm:40}).status,'REVIEW_REQUIRED');
 assert.equal(check({...welded,compression_flange_attached:false},'SINGLE_PLATE').status,'REVIEW_REQUIRED');
 assert.equal(check({...welded,compression_flange_attached:false},'SINGLE_ANGLE').status,'REVIEW_REQUIRED');
 assert.equal(check({method:'BOLTED',stopped_short_tension_flange:false,
  compression_flange_attached:true,bolt_pitch_mm:305}).status,'PASS');
 assert.equal(check({method:'BOLTED',stopped_short_tension_flange:false,bolt_pitch_mm:305.01}).status,'REVIEW_REQUIRED');
 assert.equal(check({method:'INTERMITTENT_FILLET_WELD',stopped_short_tension_flange:false,
  clear_weld_spacing_mm:128}).status,'PASS');
 assert.equal(check({method:'INTERMITTENT_FILLET_WELD',stopped_short_tension_flange:false,
  clear_weld_spacing_mm:128.001}).status,'REVIEW_REQUIRED');
 assert.equal(check(null).status,'INPUT_REQUIRED');
});
