import test from 'node:test';
import assert from 'node:assert/strict';
import {
 applyGitReferenceMaterial,designSymmetricIH,
 renderIHMemberReport,reportModel,FORMULAS
} from '../dist/index.mjs';

function fixture(){
 return applyGitReferenceMaterial({
  method:'LRFD',
  section:{h_mm:800,bf_mm:250,tw_mm:24,tf_mm:16,fabrication:'BUILT_UP',web_attachment:'WELDED'},
  material:{fy_mpa:1,fu_mpa:1,e_mpa:1},
  member:{lx_mm:4000,ly_mm:4000,lz_mm:4000,lb_mm:1000,kx:1,ky:1,kz:1,g_mpa:1},
  forces:{axial_kN:-300,moment_x_kNm:250,moment_y_kNm:40,shear_x_kN:0,shear_y_kN:60,torsion_kNm:0},
  assessment:{scope:'GROSS_MEMBER',force_source:'MANUAL'},
  analysis:{method:'DIRECT',forces_method:'LRFD'},
  moment_diagram:{mode:'CONSERVATIVE'},
  tension_field_action:{enabled:false}
 },'A992_G50_AISC2010_REF');
}
const build=async()=>{const input=fixture(),r=await designSymmetricIH(input);
 assert.ok(r.member_strength);
 assert.ok(r.section_properties?.canonical);
 return {input, result:r.member_strength,canonical:r.section_properties.canonical};
};

test('A4 Summary and Detailed reports render the SAME AISC member engine result, not new capacities',async()=>{
 const data=await build();
 const meta={project:'Test facility',member:'B-201',preparedBy:'Engineer A',checkedBy:'Engineer B',revision:'R0'};
 const summary=renderIHMemberReport({...data,meta,mode:'summary',locale:'en'});
 const detail=renderIHMemberReport({...data,meta,mode:'detailed',locale:'en'});
 assert.match(summary,/<!doctype html>/i);
 assert.match(summary,/<style>/);
 assert.match(summary,/@page\{size:A4/);
 assert.match(summary,/Print \/ Save as PDF/);
 assert.match(summary,/Test facility/);
 assert.match(summary,/B-201/);
 assert.match(summary,/ANSI\/AISC 360-10/);
 assert.match(summary,/GIT_REFERENCE/);
 assert.match(summary,/A992_G50_AISC2010_REF/);
 assert.match(summary,/REVIEW_REQUIRED/);
 assert.match(summary,/NOT validate the full structural model/);
 assert.match(detail,/Detailed Calculations/);
 assert.match(detail,/Substitution \/ intermediate results/);
 assert.match(detail,/SECTION PROPERTIES/);
 assert.match(detail,/Fcr/);
 assert.match(detail,/Detailed Calculations/);
 assert.ok(detail.length>summary.length+1200);
 for(const value of [
  data.result.limit_states.compression.nominal,
  data.result.limit_states.major_flexure.nominal,
  data.result.limit_states.shear_web.nominal
 ])assert.ok(value>0);
 assert.equal(reportModel({...data,meta}).overall,'REVIEW_REQUIRED');
 assert.equal(reportModel({...data,meta}).numericStatus,data.result.member_compliance.status);
});
test('report is language-switchable, printable and input-escaped',async()=>{
 const data=await build();
 const unsafe='<img src=x onerror=alert(1)>';
 const html=renderIHMemberReport({...data,mode:'detailed',locale:'vi',
  meta:{project:unsafe,member:'C1"><script>alert(2)</script>',preparedBy:unsafe}});
 assert.match(html,/THUYẾT MINH KIỂM TRA CẤU KIỆN THÉP/);
 assert.match(html,/CẦN THẨM TRA KỸ THUẬT/);
 assert.match(html,/In \/ Lưu PDF/);
 assert.doesNotMatch(html,/<img src=x onerror=alert\(1\)>/);
 assert.doesNotMatch(html,/<script>alert\(2\)<\/script>/);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
 assert.match(html,/window.print\(\)/);
});
test('report fails closed if no matched AISC-360-10 current canonical and result',async()=>{
 const data=await build();
 assert.throws(()=>renderIHMemberReport({...data,result:null}),/AISC360-10/);
 assert.throws(()=>renderIHMemberReport({...data,canonical:null}),/AISC360-10/);
 assert.throws(()=>renderIHMemberReport({...data,mode:'unsupported'}),/mode/);
 assert.throws(()=>renderIHMemberReport({...data,locale:'cn'}),/language/);
});
test('AISC source equations are referenced, not re-derived in the report',async()=>{
 const data=await build();
 const html=renderIHMemberReport({...data,mode:'detailed'});
 assert.equal(FORMULAS['E3-1'].expression,'Pn = Fcr Ag');
 assert.ok(html.includes(FORMULAS['E3-1'].expression));
 assert.ok(html.includes('F2-1')||html.includes('F2'));
 assert.ok(html.includes('G2-1'));
});
test('definite FAIL and unresolved REVIEW blockers remain separate',async()=>{
 const data=await build();
 const altered=structuredClone(data);
 altered.result.member_compliance.status='FAIL';
 altered.result.member_compliance.blockers.push({key:'missing_cert',reason:'Unverified source certificate'});
 altered.result.limit_states.major_flexure.available=50;
 const html=renderIHMemberReport({...altered,mode:'summary'});
 assert.match(html,/class="flag fail">FAIL/);
 assert.match(html,/Unverified source certificate/);
 assert.match(html,/member resistance calculation reference/i);
 assert.ok(reportModel(altered).blockers.length>0);
});
