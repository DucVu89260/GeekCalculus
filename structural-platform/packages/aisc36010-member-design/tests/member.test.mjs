import test from 'node:test';
import assert from 'node:assert/strict';
import { designSymmetricIH,designSymmetricIHBatch,auditMemberInput,applyDbMaterial,applyGitReferenceMaterial,listGitReferenceMaterials,cbF11,PACKAGE_CONTRACT } from '../dist/index.mjs';
const close=(a,b,tolerance=1e-6)=>assert.ok(
 Number.isFinite(a)&&Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(a),Math.abs(b)),
 `Expected ${a} to match independent reference ${b}`);
const fixture=()=>({
 method:'LRFD',
 section:{h_mm:800,bf_mm:250,tw_mm:24,tf_mm:16,fabrication:'BUILT_UP',web_attachment:'WELDED'},
 material:{fy_mpa:345,fu_mpa:450,e_mpa:200000},
 member:{lx_mm:4000,ly_mm:4000,lz_mm:4000,lb_mm:1000,kx:1,ky:1,kz:1,g_mpa:77200},
 forces:{axial_kN:-300,moment_x_kNm:250,moment_y_kNm:40,shear_y_kN:60,shear_x_kN:0,torsion_kNm:0},
 assessment:{scope:'GROSS_MEMBER',force_source:'MANUAL'},
 analysis:{method:'DIRECT',forces_method:'LRFD'},
 moment_diagram:{mode:'CONSERVATIVE'},
 tension_field_action:{enabled:false},
});
test('release candidate is edition-pinned and does not certify a SAP model',async()=>{
 const input=fixture();
 assert.equal(PACKAGE_CONTRACT.edition,'ANSI/AISC 360-10 (2010)');
 const audit=auditMemberInput(input);assert.equal(audit.status,'READY_FOR_MEMBER_STRENGTH');
 const result=await designSymmetricIH(input);
 assert.equal(result.review.status,'READY_FOR_MEMBER_STRENGTH');
 assert.equal(result.acceptance.status,'REVIEW_REQUIRED');
 assert.equal(result.acceptance.structural_model_status,'NOT_VERIFIED');
 assert.notEqual(result.section_properties.geometry_hash.length,0);
});
test('independent welded I/H shape formulas match Section Properties A, Ix, Iy, Zx, Zy (SI-mm)',async()=>{
 const input=fixture(),{h_mm:d,bf_mm:b,tw_mm:t,tf_mm:f}=input.section;
 const r=await designSymmetricIH(input);assert.ok(r.section_properties?.canonical);
 const p=r.section_properties.canonical,h=d-2*f;
 close(p.area_mm2,2*b*f+h*t);
 close(p.ix_mm4,(b*d**3-(b-t)*h**3)/12);
 close(p.iy_mm4,(2*f*b**3+h*t**3)/12);
 close(p.sx_mm3,2*p.ix_mm4/d);
 close(p.sy_mm3,2*p.iy_mm4/b);
 close(p.zx_mm3,b*f*(d-f)+t*h*h/4);
 close(p.zy_mm3,f*b*b/2+h*t*t/4);
 close(p.rx_mm,Math.sqrt(p.ix_mm4/p.area_mm2));
 close(p.ry_mm,Math.sqrt(p.iy_mm4/p.area_mm2));
});
test('independent AISC E3-1..4 and F2-1 when Lb < Lp (both LRFD and ASD)',async()=>{
 const i=fixture(),r=await designSymmetricIH(i),p=r.section_properties.canonical;
 const feX=Math.PI**2*200000/(4000/p.rx_mm)**2;
 const feY=Math.PI**2*200000/(4000/p.ry_mm)**2;
 const fcr=Fe=>345/Fe<=2.25?Math.pow(.658,345/Fe)*345:.877*Fe;
 const e3Nominal=p.area_mm2*fcr(Math.min(feX,feY))/1000;
 const e3=r.member_strength.limit_states.compression;
 close(e3.trace.fex_mpa,feX);close(e3.trace.fey_mpa,feY);
 assert.ok(e3.trace.fez_mpa>=Math.min(feX,feY),
  'independent E4 torsion has not been verified not to control');
 close(e3.nominal,e3Nominal);
 close(e3.available,.9*e3Nominal);
 const lp=1.76*p.ry_mm*Math.sqrt(200000/345);
 assert.ok(i.member.lb_mm<lp);
 const mp=345*p.zx_mm3/1e6, f2=r.member_strength.limit_states.major_flexure;
 assert.equal(f2.clause,'F2');close(f2.nominal,mp);close(f2.available,.9*mp);
 const asd=structuredClone(i);asd.method='ASD';asd.analysis.forces_method='ASD';
 const rr=await designSymmetricIH(asd);
 close(rr.member_strength.limit_states.compression.nominal,e3Nominal);
 close(rr.member_strength.limit_states.compression.available,e3Nominal/1.67);
 close(rr.member_strength.limit_states.major_flexure.available,mp/1.67);
 assert.ok(rr.member_strength.limit_states.interaction.nominal>r.member_strength.limit_states.interaction.nominal);
});
test('F6 minor weak bending has the correct plastic ceiling 1.6 Fy Sy',async()=>{
 const r=await designSymmetricIH(fixture()),p=r.section_properties.canonical;
 const expected=Math.min(345*p.zy_mm3,1.6*345*p.sy_mm3)/1e6;
 close(r.member_strength.limit_states.minor_flexure.nominal,expected);
 close(r.member_strength.limit_states.minor_flexure.available,.9*expected);
});
test('AISC Design Examples V14.0 F.1-2B Cb F1-1 reproduces middle and end segments',()=>{
 const make=(mmax,ma,mb,mc)=>cbF11({mode:'QUARTER_POINTS',ends_braced:true,
  same_case:true,segment_maximum_confirmed:true,mmax,ma,mb,mc}).value;
 close(make(1,.972,1,.972),1.01,.005);
 close(make(.889,.306,.556,.750),1.46,.005);
 close(cbF11({mode:'CONSERVATIVE'}).value,1);
});
test('input contract blocks missing simultaneous forces, unbounded braces, invalid Fy, implicit Cb',async()=>{
 for(const mutation of [
  x=>delete x.forces.shear_y_kN,
  x=>delete x.member.ly_mm,
  x=>x.material.fu_mpa=300,
  x=>delete x.moment_diagram,
  x=>x.section.fabrication='ROLLED',
 ]){
  const x=fixture();mutation(x);
  const audit=auditMemberInput(x);assert.equal(audit.status,'INPUT_REQUIRED');
  assert.ok(audit.blockers.length>=1);
  const r=await designSymmetricIH(x);assert.equal(r.status,'INPUT_REQUIRED');
  assert.equal(r.member_strength,null);
 }
});
test('separate analysis/geometry/loads contract does not let section PASS imply verified model',async()=>{
 const x=fixture();x.member.kx=1.15;
 const report=await designSymmetricIH(x);
 assert.equal(report.review.status,'REVIEW_REQUIRED');
 assert.ok(report.review.limitations.some(w=>w.code==='DIRECT_ANALYSIS_K_UNITY_NOT_CONFIRMED'));
 assert.equal(report.status,'REVIEW_REQUIRED');
 assert.equal(report.acceptance.status,'REVIEW_REQUIRED');
});

test('dist/ can run outside the repository without SAP, browser or Laravel dependencies',async()=>{
 const {mkdtempSync,copyFileSync,readFileSync,rmSync} = await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {pathToFileURL,fileURLToPath}=await import('node:url');
 const {createHash}=await import('node:crypto');
 const here=fileURLToPath(new URL('../dist/',import.meta.url));
 const temp=mkdtempSync(join(tmpdir(),'gc-aisc36010-'));
 try{
  copyFileSync(join(here,'index.mjs'),join(temp,'index.mjs'));
  const lib=await import(pathToFileURL(join(temp,'index.mjs')).href+'?isolation=1');
  assert.equal(lib.PACKAGE_CONTRACT.edition,'ANSI/AISC 360-10 (2010)');
  const out=await lib.designSymmetricIH(fixture());
  assert.ok(out.member_strength?.limit_states.major_flexure.nominal>0);
  assert.equal(out.acceptance.structural_model_status,'NOT_VERIFIED');
  const manifest=JSON.parse(readFileSync(join(here,'manifest.json'),'utf8'));
  const digest=createHash('sha256').update(readFileSync(join(temp,'index.mjs'))).digest('hex');
  assert.equal(manifest.bundle_sha256,digest);
  assert.equal(manifest.release_status,'NOT_CERTIFIED_FOR_CONSTRUCTION');
 }finally{rmSync(temp,{recursive:true,force:true})}
});

test('AISC F2-2 and F2-4 LTB branches independently interpolate and cap Mp',async()=>{
 const input=fixture(),base=await designSymmetricIH(input),p=base.section_properties.canonical;
 const fy=345,e=200000,sx=p.sx_mm3,zx=p.zx_mm3,ho=input.section.h_mm-input.section.tf_mm;
 const rts=Math.sqrt(Math.sqrt(p.iy_mm4*p.warping_constant_cw_mm6)/sx);
 const q=p.torsion_constant_j_mm4/(sx*ho);
 const lp=1.76*p.ry_mm*Math.sqrt(e/fy),fl=.7*fy;
 const lr=1.95*rts*e/fl*Math.sqrt(q+Math.sqrt(q*q+6.76*(fl/e)**2));
 assert.ok(lr>lp);
 const mp=fy*zx,mr=fl*sx;
 const branch=structuredClone(input);branch.member.lb_mm=(lp+lr)/2;
 const mid=(await designSymmetricIH(branch)).member_strength.limit_states.major_flexure;
 assert.equal(mid.status,'CALCULATED');assert.equal(mid.trace.ltb_clause,'F2-2');
 const expectedInelastic=Math.min(mp,mp-(mp-mr)*(branch.member.lb_mm-lp)/(lr-lp))/1e6;
 close(mid.nominal,expectedInelastic);
 branch.member.lb_mm=lr*1.5;
 const elastic=(await designSymmetricIH(branch)).member_strength.limit_states.major_flexure;
 assert.equal(elastic.status,'CALCULATED');assert.match(elastic.trace.ltb_clause,/F2-3/);
 const sq=(branch.member.lb_mm/rts)**2;
 const fcr=Math.PI**2*e/sq*Math.sqrt(1+.078*q*sq);
 const expectedElastic=Math.min(mp,fcr*sx)/1e6;
 close(elastic.nominal,expectedElastic);
 assert.ok(elastic.nominal<mid.nominal);
});
test('AISC G2 gross welded web shear and H1-1b interaction match independent arithmetic',async()=>{
 const r=await designSymmetricIH(fixture()),lim=r.member_strength.limit_states;
 const expectedVn=.6*345*800*24/1000;
 assert.equal(lim.shear_web.status,'CALCULATED');
 close(lim.shear_web.nominal,expectedVn);
 close(lim.shear_web.available,.9*expectedVn);
 const p=lim.compression.available, mx=lim.major_flexure.available,my=lim.minor_flexure.available;
 assert.ok(300/p<.2);
 const expected=300/(2*p)+250/mx+40/my;
 close(lim.interaction.nominal,expected);
 close(lim.interaction.nominal,.39496144628889296,1e-5);
});
test('AISC V14.0 worked F.1-2B evaluates published F2-2 yielding/LTB strength (imperial)',()=>{
 // This is an independent equation benchmark using published W18×50 catalogue
 // inputs; the BUILT_UP-only package must NOT pretend to support rolled fillets.
 const Fy=50,Sx=88.9,Mp=5050,lb=11.7,lp=5.83,lr=16.9,cb=1.01;
 const mn=Math.min(Mp,cb*(Mp-(Mp-.7*Fy*Sx)*(lb-lp)/(lr-lp)));
 close(mn/12,339,0.006);
 close(.9*mn/12,305,0.006);
 close(mn/12/1.67,203,0.006);
});

test('AISC Chapter C input evidence checklist cannot be mistaken for SAP verification',async()=>{
 const input=fixture();
 const preliminary=auditMemberInput(input);
 for(const key of ['second_order_global_confirmed','member_p_delta_confirmed',
  'imperfections_confirmed','reduced_stiffness_confirmed','all_loads_confirmed',
  'bracing_confirmed','analysis_evidence'])
  assert.ok(preliminary.analysis_missing.includes(key));
 for(const k of ['second_order_global_confirmed','member_p_delta_confirmed',
  'imperfections_confirmed','reduced_stiffness_confirmed','all_loads_confirmed','bracing_confirmed'])
  input.analysis[k]=true;
 input.analysis.evidence='Fixture-only external analytical declarations';
 assert.deepEqual(auditMemberInput(input).analysis_missing,[]);
 const report=await designSymmetricIH(input);
 assert.equal(report.acceptance.status,'REVIEW_REQUIRED');
 assert.equal(report.acceptance.structural_model_status,'NOT_VERIFIED');
});

test('AISC Design Examples V14.1 E.3 BUILT-UP slender flanges: independent source benchmark',async()=>{
 // AISC V14.1 Example E.3: PL 3/8 x 10-1/2 flanges, PL 1/4 x 7-1/4 web;
 // d=8 in, pinned both axes, L=15 ft, Fy=50ksi,E=29000ksi,G=11200ksi.
 // Published Fe,y=65.9ksi, Fe,z=71.2ksi, kc=.743, Qs=.977,
 // Fcr=35.8ksi, Pn=347kip, phiPn=312kip, Pn/Omega=208kip.
 const ksi=6.894757293168361,kip=4.4482216152605,inch=25.4;
 const i=fixture();
 i.section={h_mm:8*inch,bf_mm:10.5*inch,tw_mm:.25*inch,tf_mm:.375*inch,
  fabrication:'BUILT_UP',web_attachment:'WELDED'};
 i.material={fy_mpa:50*ksi,fu_mpa:65*ksi,e_mpa:200000};
 i.member={kx:1,ky:1,kz:1,lx_mm:180*inch,ly_mm:180*inch,
  lz_mm:180*inch,lb_mm:180*inch,g_mpa:77200};
 i.forces={axial_kN:-240*kip,moment_x_kNm:0,moment_y_kNm:0,
  shear_x_kN:0,shear_y_kN:0,torsion_kNm:0};
 const r=await designSymmetricIH(i);
 assert.equal(r.member_strength.limit_states.compression.status,'CALCULATED');
 assert.equal(r.member_strength.classification.axialWeb,'NONSLENDER');
 assert.equal(r.member_strength.classification.axialFlange,'SLENDER');
 const c=r.member_strength.limit_states.compression;
 close(r.member_strength.classification.kc,.743,.005);
 close(c.trace.qs,.977,.003);
 close(c.trace.qa,1);
 close(c.trace.fey_mpa/ksi,65.9,.005);
 close(c.trace.fez_mpa/ksi,71.2,.025);
 close(c.trace.governing_fcr_mpa/ksi,35.8,.005);
 close(c.nominal/kip,347,.007);
 close(c.available/kip,312,.007);
 const asd=structuredClone(i);asd.method='ASD';asd.analysis.forces_method='ASD';
 asd.forces.axial_kN=-160*kip;
 const ar=await designSymmetricIH(asd);
 close(ar.member_strength.limit_states.compression.available/kip,208,.007);
 assert.equal(ar.acceptance.status,'REVIEW_REQUIRED');
});

test('Member package inherits Fy/Fu/E/G from a Laravel DB material snapshot, not client fields',async()=>{
 const input=fixture();
 const nu=200000/(2*77200)-1
 const row={
  material_id:31,code:'steel-test-aisc',category:'steel',
  source_kind:'MATERIAL_LIBRARY_DB',material_checksum:'a'.repeat(64),
  material_updated_at:'2026-12-15T00:00:00+07:00',
  material:{fy_mpa:345,fu_mpa:450,e_mpa:200000},
  member:{g_mpa:77200},poisson_ratio:nu,
  source:'Certified test grade',review_required:false,
 };
 const m=applyDbMaterial({...input,material:{fy_mpa:100,fu_mpa:200,e_mpa:100000},member:{...input.member,g_mpa:1000}},row);
 assert.deepEqual(m.material,{fy_mpa:345,fu_mpa:450,e_mpa:200000});
 close(m.member.g_mpa,77200);
 assert.equal(m.material_reference.material_id,31);
 assert.equal(auditMemberInput(m).notes.some(x=>x.code==='MANUAL_MATERIAL_PREVIEW_ONLY'),false);
 const result=await designSymmetricIH(m);
 assert.equal(result.acceptance.structural_model_status,'NOT_VERIFIED');
 assert.equal(result.member_strength.limit_states.compression.status,'CALCULATED');
 assert.throws(()=>applyDbMaterial(input,{...row,member:{g_mpa:76923}}),/inconsistent/);
 assert.throws(()=>applyDbMaterial(input,{...row,material_checksum:'invalid'}),/resolved steel material/);
 const illustrative=applyDbMaterial(input,{...row,review_required:true});
 assert.equal(auditMemberInput(illustrative).status,'REVIEW_REQUIRED');
});

test('temporary Git material catalogue supplies Fy/Fu/E/G and never certifies a member design',async()=>{
 const list=listGitReferenceMaterials();
 assert.equal(list.length,2);
 assert.equal(list.every(x=>x.source_kind==='GIT_REFERENCE'&&x.review_required===true),true);
 const common=fixture(),input=applyGitReferenceMaterial(common,'A992_G50_AISC2010_REF');
 assert.equal(input.material.fy_mpa,345);
 assert.equal(input.material.fu_mpa,450);
 assert.equal(input.material.e_mpa,200000);
 assert.equal(input.member.g_mpa,77200);
 assert.equal(auditMemberInput(input).status,'REVIEW_REQUIRED');
 const check=await designSymmetricIH(input);
 assert.equal(check.acceptance.status,'REVIEW_REQUIRED');
 assert.equal(check.acceptance.structural_model_status,'NOT_VERIFIED');
 const altered=structuredClone(input);altered.material.fy_mpa=500;
 const audit=auditMemberInput(altered);
 assert.equal(audit.status,'INPUT_REQUIRED');
 assert.ok(audit.blockers.some(x=>x.code==='GIT_REFERENCE_TAMPER_OR_INPUT_MISMATCH'));
 assert.throws(()=>applyGitReferenceMaterial(common,'NOT_IN_GIT'),/not found/);
});
test('multi-combination I/H batch evaluates simultaneous station vectors without artificial envelopes',async()=>{
 const base=applyGitReferenceMaterial(fixture(),'A992_G50_AISC2010_REF');
 const f1={...base.forces,axial_kN:-130,moment_x_kNm:80,moment_y_kNm:10};
 const f2={...base.forces,axial_kN:-420,moment_x_kNm:520,moment_y_kNm:100};
 const checks=[
  {frame_id:'FR-01',combination:'COMBO-1',station_mm:1000,step_type:'',step_num:0,forces:f1},
  {frame_id:'FR-01',combination:'COMBO-2',station_mm:1500,step_type:'',step_num:0,forces:f2},
 ];
 const output=await designSymmetricIHBatch({memberInput:base,cases:checks});
 assert.equal(output.evaluated_cases,2);
 assert.equal(output.checked_simultaneous_vectors,true);
 assert.equal(output.governing.combination,'COMBO-2');
 assert.equal(output.governing.station_mm,1500);
 assert.equal(output.governing.provenance_verified,false);
 assert.equal(output.acceptance.structural_model_status,'NOT_VERIFIED');
 assert.equal(output.cases[0].result.section_properties.geometry_hash,output.cases[1].result.section_properties.geometry_hash);
 assert.deepEqual(output.cases[0].result.member_strength.limit_states.interaction.trace,
  (await designSymmetricIH({...base,forces:f1})).member_strength.limit_states.interaction.trace);
 assert.equal((await designSymmetricIHBatch({memberInput:base,cases:[
  checks[0],{...checks[0],combination:'COMBO-1'}
 ]})).status,'INPUT_REQUIRED');
 assert.equal((await designSymmetricIHBatch({memberInput:base,cases:[
  {...checks[0],forces:{...f1,shear_y_kN:undefined}}
 ]})).status,'INPUT_REQUIRED');
});

test('Member Compliance refuses G2.2 stiffener-credit PASS without actual attachment dimensions',async()=>{
 const base=applyGitReferenceMaterial(fixture(),'A992_G50_AISC2010_REF');
 base.section={...base.section,h_mm:960,tw_mm:8};
 base.forces={...base.forces,axial_kN:-50,moment_x_kNm:0,moment_y_kNm:0,shear_y_kN:600};
 base.stiffeners={spacing_mm:650,thickness_mm:10,width_mm:100,
   layout:'PAIRED',orientation:'PERPENDICULAR_RECTANGULAR_PLATE',
   attachment_details_verified:true,fy_mpa:345};
 const legacy=await designSymmetricIH(base);
 assert.equal(legacy.member_strength.limit_states.shear_web.trace.stiffeners_used_for_kv,true);
 assert.equal(legacy.member_strength.limit_states.stiffeners.trace.attachment_review_basis,'ENGINEER_DECLARATION_ONLY');
 assert.ok(legacy.member_strength.member_compliance.blockers.some(x=>x.key==='stiffener_attachment'));
 base.stiffeners.attachment_details={
   method:'CONTINUOUS_FILLET_WELD',stopped_short_tension_flange:false,
   web_weld_continuity_confirmed:true,
 };
 const detailed=await designSymmetricIH(base);
 assert.equal(detailed.member_strength.limit_states.stiffeners.trace.attachment_review_basis,'DIMENSIONAL_G2_2_CHECK');
 assert.equal(detailed.member_strength.limit_states.stiffeners.trace.attachment_checks.status,'PASS');
 assert.ok(!detailed.member_strength.member_compliance.blockers.some(x=>x.key==='stiffener_attachment'));
 assert.equal(detailed.acceptance.status,'REVIEW_REQUIRED');
 base.stiffeners.attachment_details={
   method:'INTERMITTENT_FILLET_WELD',stopped_short_tension_flange:false,
   clear_weld_spacing_mm:140,
 };
 const bad=await designSymmetricIH(base);
 assert.notEqual(bad.member_strength.limit_states.stiffeners.status,'CALCULATED');
 assert.equal(bad.member_strength.limit_states.shear_web.trace.stiffeners_used_for_kv,false);
});

test('Full I/H tension member cannot PASS on D2 gross yielding without net section and D3 shear lag',async()=>{
 const m=applyGitReferenceMaterial(fixture(),'A992_G50_AISC2010_REF');
 m.forces={...m.forces,axial_kN:400,moment_x_kNm:0,moment_y_kNm:0,
   shear_x_kN:0,shear_y_kN:0};
 const r=await designSymmetricIH(m);
 assert.equal(r.member_strength.limit_states.tension.status,'CALCULATED');
 assert.equal(r.member_strength.limit_states.tension.clause,'D2-1');
 assert.equal(r.member_strength.member_compliance.status,'REVIEW_REQUIRED');
 assert.ok(r.member_strength.member_compliance.blockers.some(x=>x.key==='tension_rupture'));
 assert.equal(r.acceptance.status,'REVIEW_REQUIRED');
});
