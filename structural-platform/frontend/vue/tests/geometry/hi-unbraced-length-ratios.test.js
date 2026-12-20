import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {calculateIH36010} from '../../../../standards/aisc360-10-verified-hi.mjs';

// Execute the actual standalone input adapter and JSON migration, with a minimal
// DOM-shaped adapter. Browser end-to-end remains a separate verification gate.
const html=readFileSync(new URL('../../public/hi-doubly-symmetric-aisc360-10.html',import.meta.url),'utf8');
const extract=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start);return html.slice(start,end)};
const memberKeys=['length_input_mode','frame_length_mm','ratio_major','ratio_minor','ratio_ltb','lx_mm','ly_mm','lb_mm','lz_mm'];
function harness(){
 const nodes=Object.fromEntries(memberKeys.map(key=>[key,{_value:'',get value(){return this._value},set value(v){this._value=String(v)},readOnly:false}]));
 const status={textContent:''};
 const context=vm.createContext({structuredClone,document:{querySelector(selector){return nodes[selector.match(/data-key="([^"]+)"/)[1]]}},find:()=>status,sapComponentPacket:null});
 const source=extract('const fixture = {','const STANDARD_LABEL')+
  extract('// Length adapter.','function syncAnalysisUi(){')+
  extract('function sanitizeImportedInput(source){',"find('file').addEventListener");
 vm.runInContext(source,context);
 const call=(name,...args)=>{context.args=args;return vm.runInContext(name+'(...args)',context)};
 const fixture=structuredClone(vm.runInContext('fixture',context));
 function update(m){for(const key of memberKeys)nodes[key].value=m[key]??'';call('syncLengthUi')}
 const read=()=>Object.fromEntries(memberKeys.map(k=>[k,k==='length_input_mode'?nodes[k].value:call('lengthValue',nodes[k])]));
 return {nodes,fixture,update,read,call,context,status}
}
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`Expected ${a} near ${b}`);
test('SAP screenshot ratios including >1 resolve against Frame Object L, not Lx',()=>{
 const h=harness(),m={length_input_mode:'RATIO',frame_length_mm:1950,ratio_major:5.5778,ratio_minor:.6667,ratio_ltb:.6667,lz_mm:2600};
 h.update(m);let r=h.read();h.call('validateLengthInputs',r);
 near(r.lx_mm,10876.71);near(r.ly_mm,1300.065);near(r.lb_mm,1300.065);assert.equal(r.lz_mm,2600);
 assert.equal(h.nodes.lx_mm.readOnly,true);assert.equal(h.nodes.ratio_major.readOnly,false);
 h.nodes.frame_length_mm.value=3900;h.call('syncLengthUi');r=h.read();near(r.lx_mm,21753.42);near(r.ly_mm,2600.13);assert.equal(r.lz_mm,2600);
});
test('ratio and absolute input modes retain same dimensions; independent Lz is never overwritten',()=>{
 const h=harness();h.update(h.fixture.member);assert.equal(h.read().lb_mm,5500);
 h.nodes.length_input_mode.value='ABSOLUTE';h.call('syncLengthUi');
 assert.equal(h.nodes.lx_mm.readOnly,false);assert.equal(h.nodes.ratio_major.readOnly,true);
 h.nodes.ly_mm.value=2500;h.call('syncLengthUi');assert.equal(h.nodes.ratio_minor.value,'0.208');near(h.read().ratio_minor,2500/12000);
 h.nodes.length_input_mode.value='RATIO';h.call('syncLengthUi');
 near(h.read().ly_mm,2500);assert.equal(h.read().lz_mm,12000);
});
test('blank, zero/ProgDet, negative and nonfinite ratios or length fail closed',()=>{
 for(const v of [null,0,-1,NaN,Infinity]){
  const h=harness(),m={...h.fixture.member,ratio_major:v};h.update(m);assert.equal(h.read().lx_mm,null);
  assert.throws(()=>h.call('validateLengthInputs',h.read()),/positive Unbraced Length Ratio/);
 }
 for(const v of [null,0,-1,NaN,Infinity]){
  const h=harness(),m={...h.fixture.member,frame_length_mm:v};h.update(m);
  assert.throws(()=>h.call('validateLengthInputs',h.read()),/Frame Object length/);
 }
 const h=harness();h.update({...h.fixture.member,lz_mm:null});assert.throws(()=>h.call('validateLengthInputs',h.read()),/lz_mm/);
 assert.equal(h.call('ratioProduct',1e308,2),null);
});
test('legacy JSON retains absolute lengths and no invented Frame Object or missing Ly/Lz',()=>{
 const h=harness(),old=structuredClone(h.fixture);
 for(const key of ['length_input_mode','frame_length_mm','ratio_major','ratio_minor','ratio_ltb'])delete old.member[key];
 let imported=h.call('sanitizeImportedInput',old);assert.equal(imported.member.length_input_mode,'ABSOLUTE');assert.equal(imported.member.frame_length_mm,null);
 h.update(imported.member);assert.equal(h.read().ratio_major,null);assert.equal(h.read().lx_mm,12000);assert.equal(h.read().lb_mm,5500);
 delete old.member.ly_mm;delete old.member.lz_mm;imported=h.call('sanitizeImportedInput',old);assert.equal(imported.member.ly_mm,null);assert.equal(imported.member.lz_mm,null);
 h.update(imported.member);assert.throws(()=>h.call('validateLengthInputs',h.read()),/ly_mm/);
});
test('new exports retain ratio metadata and reject contradictory values and non-unit K',()=>{
 const h=harness(),data=structuredClone(h.fixture);
 const valid=h.call('sanitizeImportedInput',data);assert.equal(valid.member.frame_length_mm,12000);assert.equal(valid.member.ratio_ltb,5500/12000);
 data.member.lb_mm=999;assert.throws(()=>h.call('sanitizeImportedInput',data),/do not agree/);
 data.member.lb_mm=5500;data.member.ky=.7;assert.throws(()=>h.call('sanitizeImportedInput',data),/only Kx/);
});
test('SAP packet uses original reviewed I–J length in metres, no guessed frame length or raw overwrite default',()=>{
 const h=harness(),m={length_input_mode:'ABSOLUTE',frame_length_mm:null,lx_mm:10800,ly_mm:1300,lb_mm:2600,lz_mm:5200};
 h.call('applySapFrameReference',m,{value:1.95,unit:'m'});assert.equal(m.frame_length_mm,1950);assert.equal(m.length_input_mode,'RATIO');
 near(m.ratio_major,10800/1950);near(m.ratio_minor,2/3);near(m.ratio_ltb,4/3);assert.equal(m.lz_mm,5200);
 h.context.sapComponentPacket={source:{length:{value:1.95,unit:'m'}}};h.update(m);assert.equal(h.nodes.frame_length_mm.readOnly,true);
 const old={length_input_mode:'ABSOLUTE',frame_length_mm:null,lx_mm:10800};
 h.call('applySapFrameReference',old,{value:1950,unit:'mm'});assert.equal(old.frame_length_mm,null);
});
test('E3/E4/F2 see the exact resolved lengths; ASD/LRFD resistance unchanged from manual representation',()=>{
 const h=harness(),m={...h.fixture.member,frame_length_mm:2000,ratio_major:2.5,ratio_minor:2,ratio_ltb:1.5,lz_mm:6000};
 h.update(m);const resolved={...m,...h.read()};h.call('validateLengthInputs',resolved);
 const p={area_mm2:12000,ix_mm4:1.5e9,iy_mm4:5e7,sx_mm3:3.75e6,sy_mm3:4e5,zx_mm3:4e6,zy_mm3:6e5,rx_mm:Math.sqrt(1.5e9/12000),ry_mm:Math.sqrt(5e7/12000),torsion_constant_j_mm4:5e5,warping_constant_cw_mm6:2.9e12};
 const factors=JSON.parse(readFileSync(new URL('../../../../standards/aisc360-10-strength-factors.json',import.meta.url),'utf8')).factors;
 const lib={availableStrength:(n,method,key)=>method==='LRFD'?n*factors[key].phi:n/factors[key].omega};
 const sample={method:'LRFD',material:{e_mpa:200000,fy_mpa:345},section:{h_mm:800,bf_mm:250,tf_mm:16,tw_mm:24,fabrication:'BUILT_UP',web_attachment:'WELDED'},forces:{axial_kN:-120,moment_x_kNm:140,moment_y_kNm:20,shear_x_kN:0,shear_y_kN:0,torsion_kNm:0},moment_diagram:{mode:'CONSERVATIVE'},holes:{pattern:'STRAIGHT',top_flange_count:0,bottom_flange_count:0,web_count:0,critical_path_confirmed:true}};
 const manual={kx:1,ky:1,kz:1,lx_mm:5000,ly_mm:4000,lb_mm:3000,lz_mm:6000,g_mpa:77200};
 for(const method of ['LRFD','ASD']){
  const a=calculateIH36010({...sample,method,member:resolved},p,lib),b=calculateIH36010({...sample,method,member:manual},p,lib);
  const comp=a.limit_states.compression,major=a.limit_states.major_flexure;
  near(comp.trace.fex_mpa,Math.PI**2*200000/(5000/p.rx_mm)**2);
  near(comp.trace.fey_mpa,Math.PI**2*200000/(4000/p.ry_mm)**2);
  near(comp.trace.fez_mpa,(Math.PI**2*200000*2.9e12/6000**2+77200*5e5)/(1.55e9));
  assert.equal(major.trace.lb_mm,3000);
  for(const key of ['compression','major_flexure','interaction'])assert.equal(a.limit_states[key].available,b.limit_states[key].available);
  assert.equal(a.overall_status,b.overall_status);
 }
});
test('standalone inline scripts parse, readInputs invokes resolution and validation, and SAP receiver adopts reference length',()=>{
 for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(match[1],{importModuleDynamically:()=>{}});
 assert.match(html,/function readInputs\(\)\{\s*syncLengthUi\(\)/);
 assert.match(html,/validateLengthInputs\(next.member\)/);
 assert.match(html,/applySapFrameReference\(input.member,packet.source.length\)/);
});
