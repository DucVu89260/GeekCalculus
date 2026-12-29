import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {cbF11,calculateIH36010} from '../../../../standards/aisc360-10-verified-hi.mjs';

const html=readFileSync(new URL('../../public/hi-doubly-symmetric-aisc360-10.html',import.meta.url),'utf8');
const report=readFileSync(new URL('../../public/hi-aisc-report.mjs',import.meta.url),'utf8');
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
 assert.match(r.rows.find(x=>x[0]==='MA')[1],/1 000[.]000 +mm/);
 assert.match(r.rows.find(x=>x[0]==='MB')[1],/2 000[.]000 +mm/);
 assert.match(r.rows.find(x=>x[0]==='MC')[1],/3 000[.]000 +mm.*-50/);
 assert.equal(r.rows.find(x=>x[0]==='MC')[2],'50.000 kN·m');
 assert.match(r.rows.find(x=>x[0]==='Substitution')[1],/12.5 × 100.*3 × 50.*4 × 0.*3 × 50/);
 assert.equal(r.rows.at(-1)[2],r.cb.value.toFixed(3));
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
  near(result.assumptions.cb,25/11);assert.equal(rows.at(-1)[2],result.limit_states.major_flexure.trace.cb.toFixed(3));
 }
 assert.match(report,/'F1-1'/);assert.match(html,/renderCbCalculation\(result,input\)/);
});

test('F1-1 stays with LTB in 04, never in 03 or page headers, and edits clear the previous calculation',()=>{
 const h=harness();
 for(const [diagram,expected] of [[valid,'2.273'],[{mode:'CONSERVATIVE'},'>1.000<'],[{...valid,ma:105},'REVIEW_REQUIRED']]){
  h.call('renderCbCalculation',h.evaluate(diagram).result,{member:{lb_mm:4000}});
  const trace=h.find('cb-calculation-body').innerHTML;
  assert.ok(trace.includes(expected));
  assert.match(trace,/4 000[.]000 .*mm/);
  if(expected==='REVIEW_REQUIRED')assert.ok(!trace.includes('2.273'))
 }
 assert.match(html,/function renderPrimaryPending[^]*?find\('cb-calculation-body'\).textContent=/);
 assert.doesNotMatch(html,/#cb-summary|id="cb-summary|cb1-note|Packet Cb/);
 assert.doesNotMatch(report,/cbLabel|#cb-summary/);
 const summary=html.slice(html.indexOf('id="calculation-results"'),html.indexOf('id="design-calculation"'))
 assert.doesNotMatch(summary,/\bCb\b|cb-calculation/)
 const order=['id="design-calculation"','id="resolved-lengths"','id="flow-classification"','id="flow-axial"','id="flow-limits"','id="cb-calculation-body"','id="flow-ltb"','id="flow-strength"']
 const print=["Section properties'","Classification of cross section","Compressive strength (Chapter E)","Tensile strength (Chapter D)","Flexural strength about x axis","'F1-1'","Lateral-torsional buckling'","Flexural strength about y axis","Combined axial force and flexure"]
 for(const [list,source] of [[order,html],[print,report]])for(const [i,key] of list.entries())assert.ok(source.indexOf(key)>(i?source.indexOf(list[i-1]):-1),key)
});
test('MD remains reserved and cannot influence F1-1, Mmax stays independent',()=>{
 const h=harness();h.call('setCbInputs',valid);h.find('cb-md').value='100000';
 assert.match(html,/id="cb-md" type="number" disabled/)
 const diagram=h.call('readCbDiagram');assert.equal(diagram.mmax,100);assert.equal(diagram.md,undefined);near(h.evaluate(diagram).cb.value,25/11)
});
test('resolved lengths use major, minor, LTB then independent torsion for ratios and manual entry',()=>{
 const h=harness(),m={length_input_mode:'RATIO',frame_length_mm:2000,lx_mm:6000,ly_mm:1000,lb_mm:1500,lz_mm:5000,ratio_major:3,ratio_minor:.5,ratio_ltb:.75}
 h.context.lengthField=k=>({value:String(m[k]??'')})
 h.call('renderLengths')
 const value=()=>h.find('resolved-lengths').innerHTML.replace(/<[^>]+>/g,' ')
 assert.match(value(),/Lx.*2 000[.]000 × 3.*6 000[.]000 +mm.*Ly.*1 000[.]000 +mm.*Lb.*1 500[.]000 +mm.*Lz.*5 000[.]000 +mm/)
 m.length_input_mode='ABSOLUTE';m.lb_mm=2600;h.call('renderLengths');assert.match(value(),/2 600[.]000 +mm/);assert.doesNotMatch(value(),/×|1 500[.]000 +mm/)
 m.lb_mm=null;h.call('renderLengths');assert.doesNotMatch(value(),/2 600[.]000 +mm|NaN/)
});
test('elastic inputs link to the actual frame geometry, with independent end and real length overrides',async()=>{
 const {linkedMemberDimensions}=await import('../../public/nonprismatic-member-panel.mjs')
 const section={h_mm:600,bf_mm:220,tf_mm:14,tw_mm:8}
 let d=linkedMemberDimensions(section,12000)
 assert.deepEqual(d,{'dg25-hi':600,'dg25-hj':600,'dg25-bf':220,'dg25-tf':14,'dg25-tw':8,'dg25-L':12000})
 section.h_mm=900;section.bf_mm=250;d=linkedMemberDimensions(section,6000)
 assert.equal(d['dg25-hj'],900);assert.equal(d['dg25-L'],6000)
 d=linkedMemberDimensions(section,6000,{ends:true,hI:300,hJ:800,length:true,L:15000})
 assert.equal(d['dg25-hi'],300);assert.equal(d['dg25-hj'],800);assert.equal(d['dg25-L'],15000);assert.equal(d['dg25-bf'],250)
 assert.ok(!Number.isFinite(linkedMemberDimensions(section,NaN)['dg25-L']))
 assert.match(html,/inputHost:byId\('stability-fields'\)/)
 assert.match(html,/getFrameLength:\(\)=>read\('frame_length_mm'\)/)
 assert.match(html,/ih-model-loaded.*resetMember/)
 assert.match(html,/geekcalculus-sap2000:\/\/launch\/26\.2\.0/)
})
test('mounted input panel drives Pcr from the parent and invalidates on frame replacement',async()=>{
 const {mountElasticMemberPanel}=await import('../../public/nonprismatic-member-panel.mjs')
 const node=()=>({value:'',defaultValue:'',children:[],addEventListener(){},insertAdjacentHTML(){},append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c},querySelectorAll(){return []},querySelector(){return node()},setAttribute(){},closest(){return node()}})
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}
 const host={...node(),prepend(){},querySelector:q=>get(q.slice(1))}
 globalThis.document={createElement:node};globalThis.MutationObserver=class{observe(){}}
 try{
  let L=6000,completed=0
  const section={h_mm:600,bf_mm:220,tf_mm:14,tw_mm:8}
  const panel=mountElasticMemberPanel(host,{inputHost:node(),getFrameLength:()=>L,getGeometry:()=>section,getMaterial:()=>({e_mpa:200000,g_mpa:77200}),getMethod:()=>'LRFD',isEligible:()=>true,showResult:()=>completed++})
  assert.equal(get('dg25-hi').value,'600');assert.equal(get('dg25-L').value,'6000')
  assert.equal(get('dg25-copy-current').hidden,true)
  for(const [id,val] of Object.entries({'dg25-axis':'major','dg25-end-i':'PINNED','dg25-end-j':'PINNED','dg25-elements':'24'}))get(id).value=val
  get('elastic-geometry-confirmed').checked=true
  await get('dg25-run-eigen').onclick()
  assert.equal(completed,1,get('dg25-output').textContent)
  const ix=(220*600**3-(220-8)*(600-28)**3)/12
  const expected=Math.PI**2*200000*ix/6000**2/1000
  const actual=Number(get('dg25-output').textContent.match(/Pcr = ([.\d]+)/)[1])
  assert.ok(Math.abs(actual/expected-1)<1e-5)
  L=12000;section.h_mm=750;panel.syncMember()
  assert.equal(get('dg25-hj').value,'750');assert.equal(get('dg25-L').value,'12000')
  assert.equal(get('elastic-geometry-confirmed').checked,false)
  assert.equal(get('elastic-result-summary').children.length,0)
  assert.equal(get('elastic-download').disabled,true)
 }finally{delete globalThis.document;delete globalThis.MutationObserver}
})

test('three decimals for section forces preserve exact values until explicitly edited',()=>{
 const h=harness(),events={},node={addEventListener:(name,fn)=>events[name]=fn}
 for(const [value,text] of [[204.1872390451571,'204.187'],[907.4904249224019,'907.490'],
  [.0018556955646055445,'0.002'],[.0013199651365606358,'0.001'],[-37.678623000246645,'-37.679'],
  [-.00001,'0.000'],[.0003599617892396627,'0.000']]){
  h.call('writeForceDisplay',node,value)
  assert.equal(node.value,text)
  events.blur()
  assert.equal(h.call('readForceDisplay',node),value)
 }
 events.input()
 assert.equal(h.call('readForceDisplay',node),0)
 node.value='12.123456';events.input();events.blur()
 assert.equal(node.value,'12.123')
 assert.equal(h.call('readForceDisplay',node),12.123456)
 node.value='';events.input();events.blur()
 assert.equal(h.call('readForceDisplay',node),null)
 assert.match(html,/node.type==='number'\|\|forceDisplay.has\(node\)\)writeForceDisplay\(node,value\)/)
 assert.match(html,/value=readForceDisplay\(node\)/)
})
test('Cb station label and all five moments use three decimals without changing Cb inputs',()=>{
 const h=harness()
 const d={...valid,mmax:937.4258456471996,ma:688.1305158675792,mb:801.6804123797307,mc:920.7501066342138}
 h.call('setCbInputs',d)
 for(const key of ['mmax','ma','mb','mc']){
  assert.equal(h.find('cb-'+key).value,d[key].toFixed(3))
  assert.equal(h.call('readCbDiagram')[key],d[key])
 }
 const source={frame:'47',case:'0.9D',step:'',step_num:0,start_m:2.614373690553431,end_m:5.228747381106862,samples:[{},{},{},{},{value:931.1944763665756}]}
 assert.equal(h.call('cbSourceText',{source}),'47 · 0.9D · 0 · 2.614–5.229 m')
 d.source={...source,start_m:0,end_m:4}
 h.context.sapComponentPacket={source:{frame:'47',case:'0.9D',step_type:'',step_num:0,station_m:1},input:{moment_diagram:d}}
 h.call('setCbInputs',d,true)
 assert.equal(h.find('cb-md').value,'931.194')
 assert.equal(h.call('readCbDiagram').source.samples[4].value,931.1944763665756)
})

test('Section Properties starts collapsed and stays under user control during refresh',()=>{
 assert.match(html,/<details class="card shared-section" id="shared-section" aria-labelledby="shared-section-heading">\s*<summary class="cardhead">/)
 assert.doesNotMatch(html,/find\('shared-section'\)\.open\s*=/)
 assert.match(html,/\.field span em,[^{]+\{font-size:15px;font-weight:700/)
})

test('I/H design summary pairs signed demands with decimal D/C and highlight overloads',()=>{
 const body={},method={},ctx=vm.createContext({find:id=>id==="summary-method"?method:body,safe:String,sourceMarkup:()=>'',format:v=>ctx.threeDecimals(v)})
 for(const [from,to] of [['threeDecimals','displayInputNumber'],['unitText','renderMemberCompliance'],['summaryForces','renderAiscPrimary']])
  vm.runInContext(html.slice(html.indexOf('function '+from+'('),html.indexOf('function '+to+'(')),ctx)
 const forces=Object.freeze({axial_kN:-1200,moment_x_kNm:-67,moment_y_kNm:0.386,shear_y_kN:74,shear_x_kN:-8})
 const row={status:'CALCULATED',available:100,nominal:120,unit:'kN'}
 const limit_states={major_flexure:row,minor_flexure:row,compression:row,tension:row,shear_web:row,shear_flange:{status:'REVIEW_REQUIRED'},interaction:{...row,nominal:.91277}}
 assert.match(html,/Available<\/span> <span id="summary-method"/)
 for(const mode of ['LRFD','ASD']){
  ctx.renderGrossDesignSummary({mode,limit_states},{forces})
  assert.equal(method.textContent,'('+mode+')')
 }
 const rows=body.innerHTML.split('</tr>')
 assert.match(rows[0],/Mx.*-67\.000.*kN·m.*dc-value">0\.670/)
 assert.match(rows[1],/My.*0\.386.*dc-value">0\.004/)
 assert.match(rows[2],/-1 200\.000.*dc-over">12\.000/)
 assert.match(rows[6],/dc-value">0\.913/)
 assert.match(rows[3],/dc-value">0\.000/)
 assert.doesNotMatch(body.innerHTML,/dc-gauge|<svg|stroke-dasharray/)
 assert.match(rows[4],/Vy.*74\.000/)
 assert.match(rows[5],/Vx.*-8\.000/)
 assert.doesNotMatch(rows[5],/dc-gauge/)
 assert.match(rows[6],/-1 200\.000.*-67\.000.*0\.386.*dc-value">0\.913/)
 assert.doesNotMatch(body.innerHTML,/>[^<]*%/)
 assert.match(html,/scope="col">Design forces/)
 assert.equal(ctx.designRatio(null),'—')
})

test('Limit State Checks separate capacities, label the method and show decimal D/C without gauges',()=>{
 const body={},method={},ctx=vm.createContext({find:id=>id==='checks-method'?method:body,safe:String,sourceMarkup:()=>'',format:v=>ctx.threeDecimals(v)})
 for(const [from,to] of [['function threeDecimals','function displayInputNumber'],['function unitText','function renderMemberCompliance'],['function methodSuffix','function renderGrossDesignSummary'],[' const demand={compression:Math.max(0,-input.forces'," find('bars').innerHTML=calculated"]]){
  const start=html.indexOf(from)
  vm.runInContext(html.slice(start,html.indexOf(to,start)),ctx)
  if(from==='function methodSuffix'){
   ctx.input={forces:{moment_x_kNm:-806.354}}
   ctx.ratio=1.324
   ctx.limits={major_flexure:{status:'CALCULATED',nominal:870.939,available:783.845,unit:'kN·m'},stiffeners:{status:'NOT_REQUIRED',reason:'omission permitted'},interaction:{status:'CALCULATED',unit:'ratio',nominal:1.324,available:1}}
   ctx.result={mode:'ASD',limit_states:ctx.limits}
  }
 }
 assert.equal(method.textContent,'(ASD)')
 const rows=body.innerHTML.split('</tr>')
 assert.match(rows[0],/806\.354.*870\.939.*783\.845.*dc-over">1\.029/)
 assert.doesNotMatch(body.innerHTML,/dc-gauge|<svg/)
 assert.match(rows[1],/NOT_REQUIRED.*omission permitted/)
 assert.doesNotMatch(rows[1],/dc-gauge/)
 assert.match(rows[2],/dc-over">1\.324/)
})

import {designActions,expandSteps} from '../../public/hi-design-steps.mjs'
test('I/H nonzero action floor is sign preserving and independent of Cb ordinates',()=>{
 const raw=Object.freeze({axial_kN:-.0002,moment_x_kNm:.0001,moment_y_kNm:0,shear_x_kN:-.001,shear_y_kN:.0012,torsion_kNm:-1e-9,moment_25_kNm:.0004})
 const {forces,changes}=designActions(raw)
 assert.deepEqual(forces,{...raw,axial_kN:-.001,moment_x_kNm:.001,torsion_kNm:-.001})
 assert.equal(changes.length,3)
 assert.deepEqual(designActions(forces).changes,[])
 assert.deepEqual(designActions({torsion_kNm:null}).forces,{torsion_kNm:null})
})

test('H1150 worksheet reproduces E7, F4, F6, G2 and H1 in both methods',async()=>{
 const {calculateIH36010,FORMULAS}=await import('../../public/aisc360-10-verified-hi.mjs')
 const {calculateHISectionProperties}=await import('../../public/hi-section-properties-core.mjs')
 const {factors}=JSON.parse(readFileSync(new URL('../../../../standards/aisc360-10-strength-factors.json',import.meta.url)))
 const lib={availableStrength(n,mode,key){return mode==='LRFD'?n*factors[key].phi:n/factors[key].omega}}
 const section={h_mm:1150,bf_mm:300,tf_mm:16,tw_mm:12,fabrication:'BUILT_UP',web_attachment:'WELDED'}
 const {canonical}=await calculateHISectionProperties(section,{})
 const tables={}
 const ctx=vm.createContext({safe:String,withUnits:String,sourceMarkup:r=>r.clause,cbNumber:n=>n.toFixed(3),find:id=>tables[id]??={}})
 vm.runInContext(html.slice(html.indexOf('function memberSteps('),html.indexOf('function summaryForces(')),ctx)
 for(const method of ['LRFD','ASD']){
  const input={section,method,material:{fy_mpa:345,e_mpa:200000,fu_mpa:450},
   member:{kx:1,ky:1,kz:1,lx_mm:22000,ly_mm:2332,lz_mm:2332,lb_mm:2332,g_mpa:77200},
   assessment:{scope:'GROSS_MEMBER',force_source:'MANUAL'},
   forces:{axial_kN:-.005,moment_x_kNm:-2628.388,moment_y_kNm:.002,shear_x_kN:-.005,shear_y_kN:562.697,torsion_kNm:0},
   moment_diagram:{mode:'QUARTER_POINTS',same_case:true,ends_braced:true,segment_maximum_confirmed:true,mmax:2628.388,ma:1647.442,mb:1973.759,mc:2300.736}}
  const result=calculateIH36010(input,canonical,lib)
  ctx.renderMemberSteps(result,FORMULAS,input,canonical,expandSteps)
  const text=Object.values(tables).map(t=>t.innerHTML).join(' ')
  assert.doesNotMatch(text,/NaN|undefined|Infinity/)
  for(const v of ['549.051','213.542','4914.877','72.356','3790.343','3144.413','3110.730','260.077','1440.410',method])assert.ok(text.includes(v),v)
  if(method==='LRFD')assert.equal(result.limit_states.interaction.nominal.toFixed(3),'0.939')
 }
})
