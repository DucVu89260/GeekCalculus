import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {cbF11,calculateIH36010} from '../../../../standards/aisc360-10-verified-hi.mjs';

const html=readFileSync(new URL('../../public/hi-doubly-symmetric-aisc360-10.html',import.meta.url),'utf8');
const report=readFileSync(new URL('../../public/hi-report.mjs',import.meta.url),'utf8');
const start=html.indexOf('// Cb UI adapter:'),end=html.indexOf('function syncAnalysisUi(){',start);
assert.ok(start>=0&&end>start);
const valid={mode:'QUARTER_POINTS',mmax:100,ma:50,mb:0,mc:-50,ends_braced:true,same_case:true,segment_maximum_confirmed:true,case_label:'ULS1'};
function harness(){
 const nodes=new Map(), option={disabled:true};
 function find(id){if(!nodes.has(id))nodes.set(id,{id,value:'',checked:false,classList:{toggle(){}},querySelector(){return option}});return nodes.get(id)}
 const context=vm.createContext({structuredClone,find,sapComponentPacket:null,sapComponentEdited:false,
  lengthField:()=>({value:'4000'}),lengthValue:n=>n.value.trim()===''?null:Number(n.value),
  validLengthNumber:n=>Number.isFinite(n)&&n>0,safe:s=>String(s).replaceAll('<','&lt;')});
 vm.runInContext(html.slice(start,end),context);
 const call=(name,...args)=>{context.args=args;return vm.runInContext(name+'(...args)',context)};
 const evaluate=(d,mx=100)=>{
  const diagram=call('validateCbAgainstDemand',d,mx),cb=cbF11(diagram),
   result={assumptions:{cb:cb.value,cb_basis:cb.source,cb_diagram:diagram},limit_states:{major_flexure:{reason:cb.reason}}};
  return {diagram,cb,rows:call('cbCalculationRows',result,{member:{lb_mm:4000}}),result};
 };
 return {find,call,context,evaluate,option};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);
test('F1-1 UI and arithmetic show the actual Lb positions, signed inputs and absolute substitution',()=>{
 const h=harness();h.call('setCbInputs',valid);
 const d=h.call('readCbDiagram'),r=h.evaluate(d);
 near(r.cb.value,25/11);
 assert.match(r.rows.find(x=>x[0]==='MA')[1],/1000 mm/);
 assert.match(r.rows.find(x=>x[0]==='MB')[1],/2000 mm/);
 assert.match(r.rows.find(x=>x[0]==='MC')[1],/3000 mm.*-50/);
 assert.equal(r.rows.find(x=>x[0]==='MC')[2],'50 kN·m');
 assert.match(r.rows.find(x=>x[0]==='Substitution')[1],/12.5 × 100.*3 × 50.*4 × 0.*3 × 50/);
 near(Number(r.rows.at(-1)[2]),r.cb.value);
 h.call('renderCbCalculation',r.result,{member:{lb_mm:4000}});
 assert.match(h.find('cb-calculation-body').innerHTML,/id="cb-calculation-table"/);
 assert.match(h.find('cb-calculation-body').innerHTML,/ULS1/);
});
test('uniform, linearly varying, reversed and zero diagrams preserve the F1-1 hand results',()=>{
 const h=harness();
 for(const [d,cb,mx] of [[{ma:100,mb:100,mc:100},1,100],[{ma:75,mb:50,mc:25},12.5/7.5,100],[{mmax:-100,ma:-50,mb:0,mc:50},25/11,-100],[{mmax:0,ma:0,mb:0,mc:0},1,0]]){
  h.call('setCbInputs',{...valid,...d});near(h.evaluate(h.call('readCbDiagram'),mx).cb.value,cb)
 }
});
test('missing data, absent confirmations and inconsistent Mmax never credit gradient',()=>{
 const h=harness();h.call('setCbInputs',{...valid,ma:null});
 let r=h.evaluate(h.call('readCbDiagram'));assert.equal(r.cb.value,null);assert.match(r.rows.at(-1)[1],/all four/);
 for(const key of ['ends_braced','same_case','segment_maximum_confirmed']){
  h.call('setCbInputs',{...valid,[key]:false});assert.equal(h.evaluate(h.call('readCbDiagram')).cb.value,null)
 }
 h.call('setCbInputs',valid);r=h.evaluate(h.call('readCbDiagram'),-101);assert.equal(r.cb.value,null);assert.match(r.rows.at(-1)[1],/smaller than the magnitude of Mx/);
 h.call('setCbInputs',{...valid,mc:-101});assert.equal(h.evaluate(h.call('readCbDiagram')).cb.value,null);
});
test('conservative and unbraced-free-end options show the basis for Cb = 1',()=>{
 const h=harness();h.call('setCbInputs',{mode:'CONSERVATIVE'});
 assert.match(h.evaluate(h.call('readCbDiagram')).rows.at(-1)[1],/Conservative/);
 h.find('cb-mode').value='CANTILEVER';assert.equal(h.evaluate(h.call('readCbDiagram')).cb.value,null);
 h.find('cb-free-end').checked=true;
 const r=h.evaluate(h.call('readCbDiagram'));assert.equal(r.cb.value,1);assert.match(r.rows.at(-1)[1],/unbraced free end/);
});
test('editing inputs clears confirmations; a legacy JSON cannot restore unreviewed Cb credit',()=>{
 const h=harness();h.call('setCbInputs',valid);
 h.call('invalidateCbReview',h.find('cb-case-confirm'));assert.equal(h.find('cb-ends').checked,true);
 h.call('invalidateCbReview',h.find('cb-ma'));assert.equal(h.find('cb-ends').checked,false);assert.equal(h.find('cb-max-confirm').checked,false);
 assert.equal(h.evaluate(h.call('readCbDiagram')).cb.value,null);
 const imported=h.call('cbManualImport',valid);assert.equal(imported.ma,50);assert.equal(imported.same_case,false);
 assert.equal(h.call('cbManualImport',undefined).mode,'CONSERVATIVE');
 assert.equal(h.call('cbManualImport',{mode:'QUARTER_POINTS',is_unbraced_cantilever:true}).mode,'UNCONFIRMED');
});
test('SAP diagram must match frame, combination, step, segment length and current station',()=>{
 const h=harness(),source={frame:'F1',case:'ULS1',step_type:'Step',step_num:2,station_m:1},
  d={...valid,source:{frame:'F1',case:'ULS1',step:'Step',step_num:2,start_m:0,end_m:4}};
 const packet={source,input:{moment_diagram:d}};h.context.sapComponentPacket=packet;
 assert.ok(h.call('sapCbDiagramEligible',packet,4000));assert.equal(h.call('sapCbDiagramEligible',packet,3000),false);
 for(const [key,value] of [['frame','F2'],['case','ULS2'],['step_type','Max'],['step_num',3],['station_m',5]])assert.equal(h.call('sapCbDiagramEligible',{...packet,source:{...source,[key]:value}},4000),false);
 h.call('setCbInputs',d,true);assert.equal(h.find('cb-mode').value,'SAP_IMPORTED');assert.equal(h.find('cb-ma').readOnly,true);
 near(h.evaluate(h.call('readCbDiagram')).cb.value,25/11);
 h.context.sapComponentEdited=true;h.call('invalidateCbReview',h.find('cb-ma'));
 assert.equal(h.find('cb-mode').value,'QUARTER_POINTS');assert.equal(h.evaluate(h.call('readCbDiagram')).cb.value,null);
});
test('primary report Cb is the actual shared member result in both ASD and LRFD',()=>{
 const h=harness();
 const props={area_mm2:12000,ix_mm4:1.5e9,iy_mm4:5e7,sx_mm3:3.75e6,sy_mm3:4e5,zx_mm3:4e6,zy_mm3:6e5,rx_mm:353.5533906,ry_mm:64.5497224,torsion_constant_j_mm4:5e5,warping_constant_cw_mm6:2.9e12};
 const factors=JSON.parse(readFileSync(new URL('../../../../standards/aisc360-10-strength-factors.json',import.meta.url),'utf8')).factors;
 const lib={availableStrength:(n,method,key)=>method==='LRFD'?n*factors[key].phi:n/factors[key].omega};
 for(const method of ['ASD','LRFD']){
  const input={method,material:{fy_mpa:345,e_mpa:200000},section:{h_mm:800,bf_mm:250,tf_mm:16,tw_mm:24,fabrication:'BUILT_UP',web_attachment:'WELDED'},member:{kx:1,ky:1,kz:1,lx_mm:5000,ly_mm:4000,lz_mm:4000,lb_mm:4000,g_mpa:77200},forces:{axial_kN:-120,moment_x_kNm:100,moment_y_kNm:20,shear_x_kN:0,shear_y_kN:0,torsion_kNm:0},moment_diagram:valid,holes:{pattern:'STRAIGHT',top_flange_count:0,bottom_flange_count:0,web_count:0,critical_path_confirmed:true}};
  const result=calculateIH36010(input,props,lib),rows=h.call('cbCalculationRows',result,input);
  near(result.assumptions.cb,25/11);near(Number(rows.at(-1)[2]),result.limit_states.major_flexure.trace.cb);
 }
 assert.match(report,/#cb-calculation-table/);assert.match(html,/renderCbCalculation\(result,input\)/);
});

test('summary stays consistent with F1-1 and drops stale results on review or edits',()=>{
 const h=harness();
 for(const [diagram,expected] of [[valid,'Cb = 2.27272727'],[{mode:'CONSERVATIVE'},'Cb = 1'],[{...valid,ma:105},'Cb · Review required']]){
  const result=h.evaluate(diagram).result;
  h.call('renderCbCalculation',result,{member:{lb_mm:4000}});
  assert.equal(h.find('cb-summary-value').textContent,expected);
  assert.match(h.find('cb-summary-basis').textContent,/Lb = 4000 mm/);
 }
 assert.match(html,/function renderPrimaryPending[^]*?find\('cb-summary-value'\).textContent='Cb = —'/);
 assert.match(html,/href="#cb-calculation"/);
 assert.match(report,/aisc \? document.querySelector\('#cb-summary-value'\)/);
 assert.match(report,/\[mode,method,status,cbLabel\]/);
});
