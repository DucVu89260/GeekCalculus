import test from 'node:test';
import assert from 'node:assert/strict';
import { designSymmetricIH,auditMemberInput,cbF11,PACKAGE_CONTRACT } from '../dist/index.mjs';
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
