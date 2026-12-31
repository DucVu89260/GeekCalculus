import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {webcrypto} from 'node:crypto'
import vm from 'node:vm'
const read=name=>readFileSync(new URL('../../public/'+name,import.meta.url),'utf8')
const html=read('hi-doubly-symmetric-aisc360-10.html')
const panel=read('sap2000-api/26.2.0/index.html')
const code=read('ih-sap-station.js')+html.slice(html.indexOf('const cbFinite='),html.indexOf('function sapCbDiagramEligible'))+html.slice(html.indexOf('const forceDisplay='),html.indexOf('function cbSourceText'))+html.slice(html.indexOf('const sapDialog='),html.indexOf('function initialiseSapComponent(){'))
const origin='https://ducvu89260.github.io'
function popup(){
 const nodes={},find=id=>nodes[id]??={value:'',get valueAsNumber(){return this.value===''?NaN:Number(this.value)},add(){},setAttribute(k,v){this[k]=v}}
 const dialog=find('sap-guide'),frame=find('sap-v2-frame')
 Object.assign(dialog,{showModal(){this.open=true},close(){this.open=false;this.onclose()},addEventListener(k,f){this['on'+k]=f}})
 frame.contentWindow={location:{replace(url){frame.url=url}}}
 const context={URL,structuredClone,Option:class{constructor(label,value){Object.assign(this,{label,value})}},locale:'vi',crypto:webcrypto,window:{addEventListener(k,f){context[k]=f}},find,
  location:{origin,href:origin+'/GeekCalculus/hi.html'},sapComponentMode:false,clearTimeout(){},setTimeout(){},
  document:{querySelector(){return {click(){}}}},latest:{input:'draft'},sharedRequestSequence:0,verifiedResult:null,
  sapComponentPacket:null,sapComponentEdited:false,confirm:()=>context.accept,updateInputs(){},run(){context.ran=true}}
 vm.runInNewContext(code,context)
 context.readSapData=async data=>data
 context.renderReview=context.showSapData;context.showSapData=data=>{context.review=data}
 find('sap-row').focus=()=>{}
 find('sap-source').onclick()
 const nonce=new URL(frame.url).searchParams.get('ih_session')
 const event={origin,source:frame.contentWindow,data:{nonce,type:'gc-ih-v2-data',packet:{method:'ASD',source:{case:'C1',frame:'F1',station_m:0}}}}
 return {context,event,dialog,frame,find}
}
test('V2 loads inside I/H under the project prefix and close preserves draft',()=>{
 const {context,frame,dialog,find}=popup()
 assert.ok(dialog.open)
 assert.match(frame.url,/GeekCalculus\/sap2000-api\/26\.2\.0\/index\.html\?lang=vi&ih_session=[a-f0-9]{32}$/)
 assert.match(find('sap-import').href,/view=embedded$/)
 assert.equal(context.panelBase(origin+'/GeekCalculus/sap2000-api/26.2.0/steel_component/hi.html').pathname,'/GeekCalculus/sap2000-api/26.2.0/')
 find('sap-close').onclick()
 assert.equal(frame.url,'about:blank');assert.equal(context.latest.input,'draft')
})
test('reject wrong frame, wrong origin, stale session and closed popup',async()=>{
 const {context,event,find,dialog}=popup();context.accept=true
 for(const patch of [{source:{}},{origin:'https://example.org'},{data:{...event.data,nonce:'old'}}])await context.message({...event,...patch})
 assert.ok(dialog.open);find('sap-reload').onclick();await context.message(event)
 assert.ok(dialog.open);dialog.close();await context.message(event)
 assert.equal(context.latest.input,'draft')
})
test('receiving data closes the panel, preserves draft and does not calculate',async()=>{
 const {context,event,dialog}=popup()
 await context.message(event)
 assert.equal(context.review,event.data);assert.equal(dialog.open,false)
 assert.equal(context.latest.input,'draft');assert.equal(context.ran,undefined)
})
test('close during validation invalidates in-flight result',async()=>{
 const {context,event,dialog}=popup();context.accept=true
 const work=context.message(event);dialog.close();await work;assert.equal(context.latest.input,'draft')
})
test('Component requires one process and checks both model and PID',()=>{
 const ctx={ui:(vi,en)=>en}
 vm.runInNewContext(panel.match(/function soleComponentSession[^]*?\n}/)[0],ctx)
 const m={pid:12,model:'a',available:true}
 assert.equal(ctx.soleComponentSession([m],m),m)
 for(const list of [[],[m,m],[{...m,pid:22}],[{...m,model:'b'}],[{...m,available:false}]])assert.throws(()=>ctx.soleComponentSession(list,m))
})
test('embedded extraction sends synchronized source data only and skips design',async()=>{
 const sent=[],model={model:'a',pid:12,available:true},selection={...model,frames:['F1']}
 const responses={'/instances':{data:[model]},'/selection':selection,'/snapshot':{...model,members:[{frame:'F1'}]},'/frame-forces':{model:'a',rows:[{frame:'F1'}]},'/position-samples':{model:'a'}}
 const checked=[]
 const ctx={model,checkCombos:async outputs=>{checked.push(outputs)},comboMethodMap:()=>({C1:'ASD'}),dataset:responses['/frame-forces'],inIH:true,ihSession:'session',location:{origin},window:{parent:{postMessage:(data,to)=>sent.push({data,to})}},workflowState:()=>({connected:true,cases:1,ready:true}),busy:false,
 workflowSelectedCases:()=>[{name:'C1'}],workflowSignature:()=>1,run:f=>f(),ui:(vi,en)=>en,message(){},$:()=>({}),v2SelectedGroups:[],api:async path=>responses[path],updateWorkflowHandoff(){}}
 vm.runInNewContext(panel.match(/function soleComponentSession[^]*?\n}/)[0]+'\n'+panel.match(/function reduceIHEnvelopes[^]*?\n}/)[0]+'\n'+panel.match(/async function prepareWorkflowData[^]*?\n}/)[0],ctx)
 await ctx.prepareWorkflowData('design')
 assert.equal(sent.length,1);assert.equal(sent[0].to,origin);assert.equal(sent[0].data.type,'gc-ih-v2-data')
 assert.equal(checked.length,1);assert.equal(sent[0].data.combinationMethods.C1,'ASD')
 assert.equal(sent[0].data.dataset,responses['/frame-forces']);assert.equal(sent[0].data.packet,undefined)
 responses['/frame-forces'].pid=44
 await assert.rejects(ctx.prepareWorkflowData('design'))
 assert.equal(sent.length,1)
 responses['/frame-forces'].pid=12
 responses['/frame-forces'].rows[0].step_type='Max'
 const loads={cases_and_combinations:{'combination:C1':{kind:{data:{ComboType:0}}}}}
 ctx.api=async(path,body)=>body?.groups?.includes('loads')?{...model,model_data:{loads}}:responses[path]
 await ctx.prepareWorkflowData('design')
 assert.equal(sent.at(-1).data.loadReview.loads,loads)
 loads.cases_and_combinations['case:D']={}
 ctx.workflowSelectedCases=()=>[{name:'C1',kind:'combination'}]
 responses['/frame-forces'].rows[0].case_kind='combination'
 const leaves=[{frame:'F1',output_case:'D'}],primary=ctx.api
 ctx.api=async(path,body)=>path==='/frame-forces'&&body.output_cases.some(c=>c.kind==='case'&&c.name==='D')?{...model,rows:leaves}:primary(path,body)
 await ctx.prepareWorkflowData('design')
 assert.equal(sent.at(-1).data.loadReview.branchData.rows,leaves)
 assert.equal(JSON.stringify(sent.at(-1).data.dataset),JSON.stringify(responses['/frame-forces']))
 ctx.api=async(path,body)=>body?.groups?.includes('loads')?{...model,pid:23}:responses[path]
 await assert.rejects(ctx.prepareWorkflowData('design'),/PID mismatch/)
 ctx.api=async(path,body)=>{if(body?.groups?.includes('loads'))throw Error('unsupported');return responses[path]}
 await ctx.prepareWorkflowData('design')
 assert.equal(sent.at(-1).data.loadReview.status,'unavailable')
 assert.match(panel,/component-import #design-workspace > #workflow-design-handoff ~ \*/)
})
import {prepareDesignJob} from '../../public/sap2000-api/26.2.0/design_handoff.mjs'
import {prepareSymmetricComponent,validateComponentPacket} from '../../public/sap-component-bridge.mjs'
test('full signed vector from selected combo and station, no invented Lz or envelope',()=>{
 const {context,find}=popup()
 const snapshot={model:'test',pid:21,units:{system:'kN_m_C'},members:[{frame:'F1',analysis_section:'I',data:{geometry:{length_m:6},materials:{effective_material:'S'}}}],
 sections:{I:{section_type:{key:'i_wide_flange'},i_dimensions_mm:{h:300,bf_top:160,bf_bottom:160,tf_top:10,tf_bottom:10,tw:6}}},
 materials:{S:{normalized:{Fy_MPa:345,Fu_MPa:450}}}}
 const row={frame:'F1',record_id:'a',case_kind:'Combo',output_case:'C1',station:0,element:'1',step_type:'Step',step_num:1,concurrency:'concurrent',P:-22,V2:5,V3:7,M2:-11,M3:23,T:0}
 const dataset={model:'test',units:'kN_m_C',axes:'SAP2000_local_123',rows:[row,{...row,output_case:'C2',record_id:'b',M3:90}]}
 const data={model:'test',pid:21,snapshot,dataset,positions:{model:'test'}}
 context.checkSapData(data);assert.throws(()=>context.checkSapData({...data,pid:42}))
 const job=prepareDesignJob(data),review={job,dataset,prepareSymmetricComponent}
 context.Option=class{constructor(label,value){Object.assign(this,{label,value})}}
 Object.assign(find('sap-row'),{replaceChildren(){},add(){}})
 context.renderReview(review)
 assert.equal(find('sap-row').selectedIndex,0)
 assert.equal(find('sap-reviewed').checked,false)
 find('sap-minor').value='2.5';find('sap-row').selectedIndex=1;find('sap-row').onchange()
 assert.equal(find('sap-lz').value,'2.500')
 assert.match(find('sap-vector').textContent,/M3 = 90/)
 const values={method:'ASD',basis:'CONSERVATIVE',major:6,minor:3,ltb:3,lz:6}
 const packet=validateComponentPacket(context.stationPacket(review,0,values))
 assert.equal(packet.source.station_m,0);assert.equal(packet.input.forces.axial_kN,-22)
 assert.equal(packet.input.forces.moment_x_kNm,23);assert.equal(packet.input.forces.moment_y_kNm,-11)
 assert.equal(packet.input.member.ly_mm,3000);assert.equal(packet.method,'ASD')
 assert.equal(context.stationPacket(review,1,values).input.forces.moment_x_kNm,90)
 assert.throws(()=>context.stationPacket(review,0,{...values,minor:NaN}))
 assert.equal(packet.input.member.lz_mm,3000)
 job.cases[0].concurrency='envelope';assert.throws(()=>context.stationPacket(review,0,values))
})

import {solveNonprismaticElasticBuckling} from '../../public/nonprismatic-eigenbuckling.mjs'
function frame237(depths=[800,300]){
 const {context,find}=popup()
 const report=read('sap-steel-report.mjs')
 vm.runInNewContext(report.slice(report.indexOf('const key='),report.indexOf('export async function calculateReport')).replaceAll('export function','function'),context)
 const L=7.0551130105726125,lb=2.8220452042290454
 const member={frame:'237',section:'RF7',section_type:{key:'nonprismatic'},length:{value:L,unit:'m'},
  material_name:'S',material:{value:{Fy_MPa:345,Fu_MPa:450},unit:'MPa'},material_overwrite:{status:'ok',data:{PropName:'None'}},
  nonprismatic_assignment:{status:'ok',data:{sVarTotalLength:0,sVarRelStartLoc:0}},
  nonprismatic_segments:depths.slice(1).map((_,i)=>({length_type:1,length:1,start_section:'S'+i,end_section:'S'+(i+1)})),
  component_sections:depths.map((h,i)=>({name:'S'+i,material_name:'S',section_type:{key:'i_wide_flange'},geometry:{unit:'mm',value:{h,bf_top:200,bf_bottom:200,tf_top:12,tf_bottom:12,tw:8}}})),
  unbraced_lengths:Object.fromEntries(['major','minor','ltb'].map(k=>[k,{unit:'m'}]))}
 const row={frame:'237',record_id:'1',case_kind:'Combo',output_case:'ASD',step_type:'',step_num:0,station_m:0,element:'237-1',axes:'SAP2000_local_123',concurrency:'concurrent',
  forces:{P:60.08276655,V2:-69.10448,V3:-.02565,T:-.015956,M2:-.228988,M3:119.746642},force_units:{P:'kN',V2:'kN',V3:'kN',M2:'kN·m',M3:'kN·m',T:'kN·m'}}
 const job={schema_version:'sap-steel-handoff-1',standard:'AISC360-10',module:'symmetric_i',members:[member],cases:[row]}
 const dataset={rows:[0,.25,.5,.75,1].map(f=>({...row,station:lb*f,element_station:lb*f,M3:row.forces.M3*(1-f),record_id:String(f)}))}
 const review={job,dataset,prepareSymmetricComponent,stationReferenceMember:context.stationReferenceMember,comboMomentDiagram:context.comboMomentDiagram}
 const values={major:28.770750857115114,minor:lb,ltb:lb,z:'lb',method:'ASD',start:0,basis:'F11'}
 const packet=()=>validateComponentPacket(context.stationPacket(review,0,values))
 return {context,find,review,L,lb,member,row,values,packet}
}
test('recognised method follows the selected combination and a mismatch cannot be applied',async()=>{
 const {context,review,find,row}=frame237()
 review.cbF11=cbF11;row.case_kind='combination'
 find('sap-row').replaceChildren=()=>{}
 context.latest.method='LRFD';context.prepareSapPacket=async({packet})=>({packet,input:packet.input})
 let asked=[];context.confirm=text=>{asked.push(text);return false}
 const show=method=>{context.renderReview({...review,combinationMethods:{[row.output_case]:method}});find('sap-reviewed').checked=true;find('sap-feedback').textContent=''}
 show('ASD');assert.equal(find('sap-method').value,'ASD')
 for(const [known,chosen] of [['ASD','LRFD'],['SERVICE','ASD'],['SKIP','LRFD']]){
  show(known);find('sap-method').value=chosen;await find('sap-apply').onclick()
  assert.match(find('sap-feedback').textContent,new RegExp(known+' ≠ '+chosen));assert.equal(asked.length,0)
 }
 assert.equal(context.sapMethodConflict({combinationMethods:{[row.output_case]:null}},row,'LRFD'),'')
 assert.equal(context.sapRowMethod({combinationMethods:{[row.output_case]:null}},row),'UNCONFIRMED')
 assert.equal(context.sapRowMethod({},row),undefined)
 assert.equal(context.sapRowMethod({originalReview:{combinationMethods:{[row.output_case]:'ASD'}}},row),'ASD')
})
test('237 at I · linked lengths, same-combo M3, station-only status and elastic geometry',()=>{
 const {context,L,lb,packet}=frame237()
 const p=packet(),profile=p.source.profile
 assert.equal(p.input.member.lz_mm,lb*1000);assert.equal(p.input.member.lb_mm,lb*1000)
 assert.equal(p.input.section.h_mm,800);assert.equal(profile.hJ,300)
 assert.equal(p.input.moment_diagram.mb,119.746642/2)
 assert.equal(context.sapInterval(L,lb,0,'AUTO').start,0);assert.equal(context.sapInterval(L,lb,L,'AUTO').start,L-lb)
 assert.equal(context.sapInterval(L,lb,3,'AUTO').start,lb);assert.equal(context.sapInterval(L,L,3,'AUTO').start,0)
 const result={member_compliance:{status:'PASS'}}
 context.restrictStationResult(result,profile);assert.equal(result.overall_status,'REVIEW_REQUIRED')
 const solve=stations=>solveNonprismaticElasticBuckling({stations:stations.map(r=>({...r,bf_mm:200,tw_mm:8,tf_mm:12})),axis:'major',end_i:'PINNED',end_j:'PINNED',elements:24,braces_mm:[],e_mpa:200000}).pcr_kN
 assert.ok(solve(profile.stations)>0)
 assert.ok(solve(profile.stations)<solve(profile.stations.map(r=>({...r,h_mm:800}))))
})
test('I/J order, intermediate depth, prismatic special case, Lz follows L22',()=>{
 const {packet,L,row,values}=frame237([300,800,300])
 row.station_m=L/2;values.basis='CONSERVATIVE';values.minor=4;values.lz=7
 const p=packet();assert.equal(p.input.member.lz_mm,4000)
 assert.equal(p.input.section.h_mm,800);assert.equal(p.source.profile.stations.length,3)
 assert.equal(p.source.profile.variable,true)
 const constant=frame237([500,500]).packet()
 assert.equal(constant.source.profile.variable,false)
 const reversed=frame237([300,800]);reversed.row.station_m=reversed.L/4
 assert.equal(reversed.packet().input.section.h_mm,425)
})
test('partial assignments, incompatible plates, missing material or L22 stop transfer',()=>{
 const {member,packet,values}=frame237()
 member.nonprismatic_assignment.data.sVarRelStartLoc=.1;assert.throws(packet,/partial/)
 member.nonprismatic_assignment.data.sVarRelStartLoc=0
 member.component_sections[1].geometry.value.tw=12;assert.throws(packet,/varying/)
 member.component_sections[1].geometry.value.tw=8
 member.component_sections[1].material_name=null;assert.throws(packet,/material/)
 member.component_sections[1].material_name='S';values.minor=0;assert.throws(packet,/L22/)
})

import {cbF11} from '../../../../standards/aisc360-10-verified-hi.mjs'
test('SAP overwrites API 18/19/20 · Lz follows Minor even when LTB differs',()=>{
 const {context,review,member}=frame237()
 const snapshot={pid:11,model:'test',units:{system:'kN_m_C'},members:[{frame:'237',analysis_section:'I',data:{geometry:{length_m:8},materials:{effective_material:'S'},design_overwrites:[2,.25,.5].map((Value,i)=>({item:18+i,status:'ok',data:{Value,ProgDet:false}}))}}],
 sections:{I:{section_type:{key:'i_wide_flange'},i_dimensions_mm:member.component_sections[0].geometry.value}},materials:{S:{normalized:member.material.value}}}
 const dataset={...review.dataset,rows:review.dataset.rows.map(r=>({...r.forces,...r})),model:'test',units:'kN_m_C',axes:'SAP2000_local_123'}
 const job=prepareDesignJob({snapshot,dataset,referenceLengthConfirmed:true})
 const {major,minor,ltb}=job.members[0].unbraced_lengths
 const p=context.stationPacket({...review,job},0,{major:major.value,minor:minor.value,ltb:ltb.value,basis:'CONSERVATIVE',method:'LRFD'})
 assert.equal(p.input.member.lx_mm,16000);assert.equal(p.input.member.ly_mm,2000)
 assert.equal(p.input.member.lb_mm,4000);assert.equal(p.input.member.lz_mm,2000)
 assert.equal(p.source.Lz.source,'declared_Lz_equals_Ly')
 validateComponentPacket(p);p.input.member.lz_mm=4000
 assert.throws(()=>validateComponentPacket(p),/Lz=Ly/)
 snapshot.members[0].data.design_overwrites[1].data.ProgDet=true
 assert.equal(prepareDesignJob({snapshot,dataset,referenceLengthConfirmed:true}).members[0].unbraced_lengths.minor.value,null)
})
test('brace intervals, regular spacing from either end, exact support, partial bay and explicit max',()=>{
 const {context:{sapInterval:f}}=frame237()
 assert.equal(f(10,4,4,'I','LEFT').start,0)
 assert.equal(f(10,4,4,'I','RIGHT').start,4)
 assert.equal(f(10,4,6,'J','LEFT').start,2)
 assert.equal(f(10,4,6,'J','RIGHT').start,6)
 assert.equal(f(10,4,9,'I'),null);assert.equal(f(10,4,9,'AUTO').start,6)
 assert.equal(f(10,4,5,'CUSTOM','',3).start,3)
 assert.equal(f(10,4,5,'CUSTOM','',0),null)
 assert.equal(f(10,11,0,'AUTO'),null)
})
test('M33 interpolates signed quarters and end without mixing combo, step or envelope',()=>{
 const {review,packet,lb}=frame237()
 const a=review.dataset.rows[0]
 review.dataset.rows=[{...a,M3:-100},{...a,station:lb*.6,element_station:lb*.6,record_id:"mid",M3:140},{...a,station:lb*1.2,element_station:lb*1.2,record_id:"end",M3:20},
  {...a,step_num:2,M3:999},{...a,output_case:'C2',M3:999},{...a,concurrency:'envelope',M3:999}]
 const p=packet(),d=p.input.moment_diagram
 assert.deepEqual([d.ma,d.mb,d.mc,d.md].map(n=>Math.round(n)),[0,100,110,60])
 assert.equal(d.mmax,140);assert.equal(d.source.samples[4].method,'linear')
 assert.ok(Math.abs(cbF11(d).value-1750/(350+400+330))<1e-9)
 review.dataset.rows[2].element='next';assert.throws(packet)
 review.dataset.rows.pop();review.dataset.rows.splice(2);assert.throws(packet)
})
test('M33 renders, switches combo at same x, picks a station and clears confirmation',()=>{
 const {review,context,find,member,lb}=frame237()
 const first=review.dataset.rows
 review.dataset.rows=[...first,...first.map(r=>({...r,record_id:'B'+r.record_id,output_case:'B',M3:-10}))]
 review.job.cases=review.dataset.rows.map(r=>({...r,station_m:r.station,forces:{M3:r.M3},force_units:{M3:'kN·m'}}))
 Object.assign(member.unbraced_lengths.minor,{value:2})
 Object.assign(member.unbraced_lengths.ltb,{value:lb})
 review.cbF11=cbF11;find('sap-row').replaceChildren=()=>{}
 context.renderReview(review)
 assert.match(find('sap-plot').innerHTML,/<svg/)
 assert.match(find('sap-samples').innerHTML,/M4\/4/)
 assert.match(find('sap-cb-preview').textContent,/1[.]667/)
 find('sap-reviewed').checked=true
 find('sap-plot').onclick({target:{closest:()=>({dataset:{row:'2'}})},preventDefault(){}})
 assert.equal(find('sap-row').selectedIndex,2);assert.equal(find('sap-reviewed').checked,false)
 find('sap-series').value=context.sapSeriesKey(review.job.cases[5]);find('sap-series').onchange()
 assert.equal(find('sap-row').selectedIndex,7);assert.match(find('sap-cb-preview').textContent,/Cb ≈ 1[.]000$/)
 assert.equal(find('sap-lz').value,'2.000')
})
test('ambiguous jump and invalid M33 fail closed, conservative option remains available',()=>{
 const {review,packet,values}=frame237()
 const rows=review.dataset.rows
 rows.push({...rows[1],record_id:'jump',M3:-50})
 assert.throws(packet,/M33/)
 rows.pop();rows[2].M3=null
 assert.throws(packet,/M33/)
 values.basis='CONSERVATIVE'
 assert.equal(packet().source.Cb.value,1)
})

import {sapEndRestraint,mountElasticMemberPanel,memberPanelMarkup} from '../../public/nonprismatic-member-panel.mjs'
function example330(){
 const data=frame237([500,1200])
 const {row,L,context,review,member,values}=data
 const xJ=6.480113010572612,split=5.653403159622984
 member.frame=row.frame='330'
 const raw={end_offsets:{status:'ok',data:{Length1:0,Length2:L-xJ,AutoOffset:false,RZ:.5}},
 releases:{status:'ok',data:{II:[false,false,false,false,false,true],JJ:[false,false,false,false,true,false],StartValue:[0,0,0,0,0,0],EndValue:[0,0,0,0,85,0]}}}
 member.ends=context.sapEndData(raw,L)
 review.dataset.rows=[0,3.240056505286306,split,split,xJ].map((x,i)=>({...row,...row.forces,element:i<3?'330-1':'330-2',record_id:String(i+1),station:x,element_station:i<3?x:x-split,M3:100*(1-x/xJ),P:-100}))
 review.job.cases=review.dataset.rows.map(r=>({...r,station_m:r.station,forces:{...row.forces,M3:r.M3,P:r.P}}))
 review.cbF11=cbF11
 values.start=0;values.ltb=xJ;values.pattern='FACES'
 return {...data,xJ,split,raw}
}
test('330 · full precision, clear length stations, no invented joint J force, distinct boundary records',()=>{
 const {find,context,member,review,L,xJ,split,packet}=example330()
 const rows=review.dataset.rows
 const labels=[];Object.assign(find('sap-row'),{replaceChildren(){},add(o){labels.push(o.label)}})
 context.renderReview(review)
 assert.equal(labels.filter(l=>l.includes('5.653 m')).length,2)
 assert.match(labels[0],/^330 — ASD — End-I \/ Offset-start \(0[.]000 m\) — 0 — 330-1 #1$/)
 assert.match(labels.at(-1),/ — Offset-end /)
 assert.match(labels.at(-1),/6\.480 m/)
 assert.equal(context.m33At(rows,L),null)
 assert.equal(context.m33At(rows,split).method,'SAP')
 assert.equal(context.m33At(rows,3*L/4).method,'≈')
 assert.match(find('sap-p-plot').innerHTML,/SAP P \(kN\)/)
 assert.match(find('sap-quarters').innerHTML,/7\.055 m/)
 assert.match(find('sap-quarters').innerHTML,/6\.480 m/)
 assert.equal(member.ends.faces.end,xJ)
 const p=packet()
 assert.equal(p.source.length.value,L)
 assert.equal(p.input.member.lb_mm,1000*xJ)
 assert.equal(p.source.profile.stations.at(-1).x_mm,1000*xJ)
 assert.equal(p.source.trace.axial.split('; ').length,4)
 assert.equal(p.source.trace.pure,false)
 assert.ok(Math.abs(p.input.moment_diagram.ma-75)<1e-8)
 assert.ok(Math.abs(p.source.Cb.value-5/3)<1e-8)
 const mid=context.resolveSapProfile(member,review.job.cases[1],review.stationReferenceMember)
 assert.ok(Math.abs(mid.profile.h-850)<1e-8)
 assert.throws(()=>context.sapSegmentDiagram(review,review.job.cases[0],member,L,0,'I'))
})
test('offset origin is applied once and release flags distinguish axis, springs and unknowns',()=>{
 const {raw,context}=example330()
 raw.end_offsets.data.Length1=.25;raw.end_offsets.data.Length2=.75
 const ends=context.sapEndData(raw,7)
 assert.equal(ends.faces.clear,6)
 assert.equal(sapEndRestraint(ends.releases[0],'major').suggested,'PINNED')
 assert.equal(sapEndRestraint(ends.releases[0],'minor').suggested,'')
 assert.equal(sapEndRestraint(ends.releases[1],'minor').suggested,'')
 assert.match(sapEndRestraint(ends.releases[1],'minor').description,/spring 85/)
 assert.equal(context.sapEndData({},7).faces,null)
 const series=[.25,3.25,6.25].map(station=>({P:0,M2:0,V3:0,T:0,M3:10,station,element:'a',element_station:station-.25}))
 const src={length:{value:7},ends}
 const trace=context.sapTrace(series,src)
 assert.equal(trace.moment,'0:10; 3000:10; 6000:10');assert.equal(trace.pure,true)
 series[1].P=10;assert.equal(context.sapTrace(series,src).axial,'')
 assert.equal(context.sapTrace(series.slice(1),src).moment,'')
})
test('Advanced disabled by default, refreshes reference loads but keeps same-frame restraints',async()=>{
 const {packet}=example330()
 let source=packet().source
 const nodes=new Map()
 function get(id){
  if(!nodes.has(id))nodes.set(id,{id,defaultValue:'',value:'',children:[],addEventListener(k,f){this[k]=f},setAttribute(){},append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},querySelector(){return get('child')},closest(){return get('label-'+id)},insertAdjacentHTML(){}})
  return nodes.get(id)
 }
 const inputs=[]
 for(const [,kind,id,tail] of memberPanelMarkup.matchAll(/<(input|select) id="([^"]+)"([^>]*)>/g)){
  const n=get(id);inputs.push(n);n.tagName=kind.toUpperCase()
  n.type=tail.match(/type="([^"]+)"/)?.[1]
  n.defaultValue=tail.match(/value="([^"]+)"/)?.[1]||''
  if(kind==='select')Object.defineProperty(n,'selectedIndex',{set(){this.value=id==='dg25-axis'?'major':''}})
 }
 get('elastic-current-fields').querySelectorAll=()=>inputs
 const host={prepend(){},querySelector:q=>get(q.slice(1))}
 globalThis.document={getElementById:get,createElement:()=>get(Symbol())};globalThis.MutationObserver=class{observe(){}}
 try{
  const panel=mountElasticMemberPanel(host,{inputHost:get('parent'),getSapSource:()=>source,getProfile:()=>source.profile,getFrameLength:()=>7055,getGeometry:()=>({bf_mm:200,tw_mm:8,tf_mm:12,h_mm:500}),getMaterial:()=>({e_mpa:200000,g_mpa:77200}),getRestraints:()=>[7000,3000,3000,3000],getMethod:()=>'ASD',isEligible:()=>true})
  assert.equal(get('stability-advanced').open,false);assert.equal(get('advanced-ltb').open,false)
  assert.equal(get('dg25-end-i').value,'PINNED');assert.equal(get('dg25-end-j').value,'')
  assert.equal(get('ltb-end-i').value,'')
  assert.equal(get('ltb-run').disabled,true)
  assert.equal(get('dg25-braces').closest().hidden,true)
  assert.match(get('dg25-axial-profile').value,/^0:100/)
  assert.match(get('ltb-moment-stations').value,/^0:100/)
  get('stability-advanced').open=true;get('dg25-end-j').value='PINNED'
  get('elastic-geometry-confirmed').checked=true;get('elastic-axial-confirmed').checked=true
  await get('dg25-run-variable').onclick()
  assert.match(get('dg25-output').textContent,/γe = /)
  source={...source,case:'B',station_m:3,trace:{...source.trace,axial:'0:200; 6480:200'}}
  panel.resetMember()
  assert.equal(get('dg25-end-j').value,'PINNED')
  assert.equal(get('dg25-axial-profile').value,'0:200; 6480:200')
  assert.equal(get('elastic-result-summary').children.length,0)
  assert.equal(get('elastic-geometry-confirmed').checked,false)
  source={...source,trace:{...source.trace,pure:true,axial:''}}
  panel.resetMember()
  get('advanced-ltb').open=true
  get('ltb-end-i').value='FORK';get('ltb-end-j').value='FORK'
  get('elastic-geometry-confirmed').checked=true;get('ltb-reference-confirmed').checked=true
  get('dg25-elements').value='16'
  await get('ltb-run').onclick()
  assert.match(get('dg25-output').textContent,/max .Mcr. = /)
  source={...source,frame:'331'};panel.resetMember()
  assert.equal(get('dg25-end-j').value,'');assert.equal(get('stability-advanced').open,false)
 }finally{delete globalThis.document;delete globalThis.MutationObserver}
})

test('station names use I–J quarters and assigned offsets, not generated rows',()=>{
 const {find,context,review,L}=example330()
 const labels=[]
 Object.assign(find('sap-row'),{replaceChildren(){},add(o){labels.push(o.label)}})
 const base=review.job.cases[0]
 for(const i of [1,2,3,4])review.job.cases.push({...base,station_m:L*i/4,record_id:'position-'+(i+1)})
 review.dataset.rows.push({...review.dataset.rows[0],step_num:99,station:L})
 context.renderReview(review)
 assert.deepEqual(labels.slice(-4).map(l=>l.split(' — ')[2].split(' (')[0]),['1/4L','1/2L','3/4L','End-J'])
 assert.ok(labels.every(l=>!l.includes('position-')))
 assert.match(labels[4],/ — Offset-end /)
 assert.match(labels[2],/330-1/)
 assert.match(labels[3],/330-2/)
})

test('offset stations follow physical faces, never extrema of a truncated export',async()=>{
 const {context,member,raw,L}=example330()
 const set=(i,j,auto=false)=>{
  Object.assign(raw.end_offsets.data,{Length1:i,Length2:j,AutoOffset:auto})
  member.ends=context.sapEndData(raw,L)
 }
 const tag=x=>context.sapStationTag(x,member)
 set(0,0)
 assert.match(tag(0),/^End-I \/ Offset-start/)
 assert.match(tag(L),/^Offset-end \/ End-J/)
 set(.2,.6)
 assert.match(tag(.2),/^Offset-start/)
 assert.match(tag(L-.6),/^Offset-end/)
 assert.doesNotMatch(tag(0)+tag(L)+tag(.4),/Offset/)
 const rows=[0,.2,.4,L-.6,L].map(station=>({frame:'330',station}))
 const dataset={model:'demo',members:[{frame:'330',units_code:6,length:L}],rows}
 const v2Snapshot={model:'demo',members:[{frame:'330',data:{geometry:{length_m:L},assignments:raw}}]}
 const ctx={dataset,v2Snapshot,ui:v=>v,api:async(path,opts)=>({rows:opts.dataset.rows})}
 vm.runInNewContext(panel.slice(panel.indexOf('function memberLookup'),panel.indexOf('function renderPositionNotice')),ctx)
 const request=position=>ctx.requestExtremes({dataset,position})
 assert.deepEqual((await request('offset_start')).rows,[rows[1]])
 assert.deepEqual((await request('offset_end')).rows,[rows[3]])
 dataset.rows=rows.slice(2)
 await assert.rejects(request('offset_start'),/End Length Offset/)
 dataset.rows=rows
 set(0,0)
 assert.deepEqual((await request('offset_end')).rows,[rows[4]])
 set(0,0,true)
 assert.doesNotMatch(tag(L),/Offset/)
 await assert.rejects(request('offset_end'),/End Length Offset/)
 assert.doesNotMatch(panel+html,/release-(start|end)/i)
})

test('330 · bracket all six forces, order primary marks first, never extrapolate to J',()=>{
 const {review,context,find,L,values}=example330()
 const groups=context.sapStationChoices(review.job,review.dataset)
 assert.equal(groups.length,9)
 assert.deepEqual(Array.from(groups.slice(0,6),r=>r.station_m),[0,L/4,L/2,3*L/4,6.480113010572612,L])
 assert.equal(groups[5].concurrency,'missing')
 assert.equal(groups[3].provenance.method,'linear')
 assert.deepEqual(Array.from(groups[3].provenance.source_record_ids),['2','3'])
 assert.equal(Object.keys(groups[3].forces).length,6)
 assert.ok(Math.abs(groups[3].forces.M3-100*(1-3*L/4/6.480113010572612))<1e-9)
 review.job.cases=groups
 const imported=validateComponentPacket(context.stationPacket(review,3,values))
 assert.equal(imported.source.provenance.method,'linear')
 assert.equal(imported.input.forces.moment_x_kNm,groups[3].forces.M3)
 assert.throws(()=>context.stationPacket(review,5,values),/concurrent/)
 const labels=[]
 Object.assign(find('sap-row'),{replaceChildren(){},add(o){labels.push(o.label)}})
 context.renderReview(review)
 assert.match(labels[3],/3\/4L .*≈ 2 → 3/)
 assert.match(find('sap-plot').innerHTML,/M33 \(kN·m\)<\/text>/)
 assert.match(find('sap-plot').innerHTML,/5\.291<\/text>/)
 assert.match(find('sap-plot').innerHTML,/End-J<\/text>/)
 assert.match(find('sap-plot').innerHTML,/polygon/)
})
test('330 · interpolate independently up to and after a jump, use both sides for Mmax',()=>{
 const {context,review,member,packet,xJ,split}=example330()
 const rows=review.dataset.rows
 rows[2].M3=120;rows[3].M3=150
 for(const reverse of [false,true]){
  if(reverse)[rows[2],rows[3]]=[rows[3],rows[2]]
  const d=packet().input.moment_diagram
  assert.equal(d.mmax,150)
  assert.equal(d.source.jumps.length,1)
  assert.ok(Math.abs(d.mc-context.m33At(rows,.75*xJ).value)<1e-8)
  assert.ok(Math.abs(context.m33At(rows,(split+xJ)/2).value-75)<1e-8)
  const segment=(a,b,r)=>context.sapSegmentDiagram(review,r,member,b-a,a,'CUSTOM')
  assert.equal(segment(0,split,review.job.cases[0]).md,120)
  assert.equal(segment(split,xJ,review.job.cases[4]).source.samples[0].value,150)
  assert.throws(()=>segment(2*split-xJ,xJ,review.job.cases[4]),/M2\/4/)
 }
})

test('ElmSta must increase within the source element even when ObjSta increases',()=>{
 const {context,review,member,packet,L}=example330()
 const raw=review.dataset.rows
 for(const bad of [0,-1,undefined]){
  raw[1].element_station=bad
  const choices=context.sapStationChoices(review.job,review.dataset)
  assert.equal(choices[0].concurrency,'concurrent')
  assert.equal(choices[1].concurrency,'missing')
  assert.equal(context.m33At(raw,L/4),null)
  assert.equal(context.sapTrace(raw,member).complete,false)
  assert.throws(packet,/ElmSta/)
 }
})
test('signed six-force mapping and concurrent vectors remain intact through I/H transfer',()=>{
 const {context,review,values}=example330()
 const fields=['axial_kN','shear_y_kN','shear_x_kN','torsion_kNm','moment_y_kNm','moment_x_kNm']
 const keys=['P','V2','V3','T','M2','M3']
 values.basis='CONSERVATIVE'
 for(const [i,r] of review.job.cases.entries()){
  const expected=keys.map((_,k)=>(i+1)*(k+1.25)*(-1)**(i+k))
  r.forces=Object.fromEntries(keys.map((k,j)=>[k,expected[j]]))
  const p=validateComponentPacket(context.stationPacket(review,i,values))
  assert.deepEqual(fields.map(k=>p.input.forces[k]),expected)
  assert.equal(p.source.record_id,r.record_id)
  assert.equal(p.source.station_m,r.station_m)
 }
})

test('column Major overwrite recovers missing I–J geometry from the matching metric force export',()=>{
 const {context}=popup()
 const snapshot={model:'model',units:{system:'kN_m_C'},sections:{},materials:{},members:[{frame:'C',data:{
  design_overwrites:[{item:18,status:'ok',data:{Value:1.5,ProgDet:false}}]}}]}
 const dataset={model:'model',units:'kN_m_C',axes:'SAP2000_local_123',members:[{frame:'C',units_code:6,length:8}],rows:[]}
 const read=()=>prepareDesignJob({snapshot:context.sapLengthSnapshot(snapshot,dataset),dataset,referenceLengthConfirmed:true}).members[0].unbraced_lengths.major.value
 assert.equal(read(),12)
 assert.equal(snapshot.members[0].data.geometry,undefined)
 dataset.members[0].units_code=4;assert.equal(read(),null)
 dataset.members[0].units_code=6;snapshot.members[0].data.design_overwrites[0].data.ProgDet=true
 assert.equal(read(),null)
})
test('Program Determined Major is explicitly confirmed or entered as ratio, preserving separate Ly and Lb',()=>{
 const {context,find,review,member,L,values}=frame237()
 review.cbF11=cbF11
 Object.assign(member.unbraced_lengths.major,{value:null,ProgDet:true,sap_status:'program_determined'})
 member.unbraced_lengths.minor.value=2;member.unbraced_lengths.ltb.value=3
 find('sap-row').replaceChildren=()=>{}
 context.renderReview(review)
 assert.equal(find('sap-major').value,'')
 assert.match(find('sap-major-note').textContent,/Program Determined/)
 assert.ok(find('sap-apply').disabled)
 find('sap-reviewed').checked=true
 find('sap-major-frame').onclick()
 assert.equal(find('sap-reviewed').checked,false)
 assert.equal(find('sap-major').value,(L).toFixed(3))
 assert.equal(context.sapNumeric(find('sap-major')),L)
 find('sap-major-ratio').value='2'
 find('sap-data').oninput({target:{id:'sap-major-ratio'}})
 assert.equal(find('sap-major').value,(2*L).toFixed(3))
 assert.equal(context.sapNumeric(find('sap-major')),2*L)
 assert.equal(find('sap-minor').valueAsNumber,2)
 assert.equal(find('sap-ltb').valueAsNumber,3)
 const packet=context.stationPacket(review,0,{...values,major:2*L,basis:'CONSERVATIVE'})
 assert.equal(packet.input.member.lx_mm,2*L*1000)
 assert.equal(packet.source.unbraced_lengths.major.source,'manual')
 find('sap-major').value='';find('sap-data').oninput({target:{id:'sap-major'}})
 assert.equal(find('sap-major-ratio').value,'')
})
test('Frame 20 Max/Min without simultaneous results stays inspectable but cannot be applied',()=>{
 const {context,find,review,member,values}=frame237()
 member.frame='20';member.length.value=10.5;review.cbF11=cbF11
 member.unbraced_lengths.major.value=21
 const options=[]
 Object.assign(find('sap-row'),{replaceChildren(){options.length=0},add(o){options.push(o)}})
 const make=(step_type,concurrency,M3,id)=>({...review.job.cases[0],frame:'20',step_type,concurrency,record_id:id,station:0,M3,P:2,forces:{...review.job.cases[0].forces,M3,P:2}})
 const max=make('Max','nonconcurrent',90,'1'),min=make('Min','nonconcurrent',-60,'2')
 review.job.cases=review.dataset.rows=[max,min]
 context.renderReview(review)
 assert.equal(find('sap-row').selectedIndex,0)
 assert.equal(options[0].disabled,false)
 assert.match(options[0].label,/Xuất nội lực/)
 assert.match(find('sap-vector').textContent,/M3 = 90/)
 assert.equal(find('sap-major').valueAsNumber,21)
 assert.ok(find('sap-apply').disabled)
 assert.match(find('sap-plot').innerHTML,/M33 = 90/)
 assert.doesNotMatch(find('sap-plot').innerHTML,/M33 = -60/)
 context.selectSapRow(1)
 assert.match(find('sap-vector').textContent,/M3 = -60/)
 assert.throws(()=>context.stationPacket(review,1,{...values,basis:'CONSERVATIVE'}),/concurrent/)
 assert.equal(context.sapCanDesign({...max,concurrency:'concurrent'}),false)
 review.job.cases.push(make('','concurrent',30,'3'))
 context.renderReview(review)
 assert.equal(find('sap-row').selectedIndex,2)
 assert.equal(find('sap-review-warning').hidden,true)
 assert.equal(find('sap-design-fields').hidden,false)
})

test('166 · full ratios do not resolve Max 0, inspect raw extrema only on the selected element side',()=>{
 const {context,review,member,find,values}=frame237()
 find('sap-row').replaceChildren=()=>{}
 member.frame='166';member.length.value=10.5;review.cbF11=cbF11
 for(const k of ['major','minor','ltb'])Object.assign(member.unbraced_lengths[k],{value:10.5,sap_ratio:1,sap_status:'provided'})
 const output_case='WY2+'
 const sample=(record_id,element,step_type,M3)=>({...review.job.cases[0],frame:'166',output_case,case_kind:'combination',record_id,element,station:1.009,station_m:1.009,step_type,step_num:0,concurrency:'nonconcurrent',M3,P:-5,forces:{...review.job.cases[0].forces,M3,P:-5}})
 const a=sample('4','166-1','Max',91.1234567),b=sample('5','166-2','Min',-76)
 review.job.cases=[a,b]
 review.dataset.rows=[a,b,{...b,frame:'167'},{...b,output_case:'Other'}]
 review.loadReview={loads:{cases_and_combinations:{'combination:WY2+':{kind:{data:{ComboType:0}},components:{data:{CName:['D','W']}}}}}}
 context.renderReview(review)
 assert.match(find('sap-force-source').textContent,/Linear Additive.*D, W/)
 assert.equal(find('sap-extrema').innerHTML,'')
 assert.equal(find('sap-apply').disabled,true)
 assert.throws(()=>context.stationPacket(review,0,values),/concurrent/)
 review.dataset.rows.push(sample('43','166-1','Min',-45))
 const info=context.sapForceReview(review,a)
 assert.match(info.table,/91[.]123.*-45[.]000/)
 assert.doesNotMatch(info.table,/-76/)
 assert.equal(info.data.records.length,3)
 assert.equal(info.data.records[0].M3,91.1234567)
 assert.equal(info.data.unbraced_lengths.major.sap_ratio,1)
})

const reduceIH=vm.runInNewContext('('+panel.match(/function reduceIHEnvelopes[^]*?\n}/)[0]+')')
function envelopeRow(id,step_type,station,M3){
 return {frame:'166',case_kind:'combination',output_case:'WY2+',record_id:String(id),element:'166-1',
  station,element_station:station,step_type,step_num:0,concurrency:'nonconcurrent',P:-10,V2:0,V3:2,T:-3,M2:1,M3}
}
test('166 · signed frame extrema use original values, no cross-station design vector or synthetic quarter',()=>{
 const {context,find}=popup()
 const rows=[envelopeRow(1,'Max',0,-12),envelopeRow(2,'Max',2,-8),envelopeRow(3,'Max',5,-7.123455),
  envelopeRow(4,'Max',5,-7.123454),envelopeRow(5,'Min',0,-20),envelopeRow(6,'Min',2,-44),envelopeRow(7,'Min',5,-23)]
 rows[3].element='166-2';rows[2].P=-6;rows[6].V3=-11
 const dataset={model:'a',units:'kN_m_C',axes:'SAP2000_local_123',rows}
 const before=structuredClone(dataset)
 const result=reduceIH(dataset,{model:'a',data:[{method:'linear',rows:[envelopeRow('position-2','Max',2.625,900)]}]})
 assert.deepEqual(dataset,before)
 assert.equal(result.positions.data.length,0)
 assert.equal(result.dataset.rows.length,6)
 const envelope=new Map(result.envelope.index),limits=envelope.get('4').group.limits
 assert.equal(limits.M3.max.value,-7.123454)
 assert.equal(limits.M3.max.element,'166-2')
 assert.equal(limits.M3.min.value,-44)
 assert.equal(limits.V3.min.record_id,'7')
 assert.equal(limits.T.max.ties,4)
 assert.equal(limits.P.max.record_id,'3')
 const snapshot={model:'a',pid:1,units:{system:'kN_m_C'},members:[{frame:'166',data:{geometry:{length_m:10.5}}}],sections:{},materials:{}}
 const source=context.sapReviewDataset({...result,snapshot,model:'a',pid:1})
 const job=prepareDesignJob({...result,dataset:source,snapshot})
 job.cases=context.sapStationChoices(job,source)
 const review={job,dataset:source,envelope,groups:new Map([[context.sapEnvelopeKey(rows[0]),envelope.get('4').group]])}
 const options=[]
 Object.assign(find('sap-row'),{replaceChildren(){},add(o){options.push(o)}})
 context.renderReview(review)
 assert.equal(options.length,7)
 const mid=job.cases.findIndex(r=>r.record_id==='2')
 assert.ok(mid>=0&&!options[mid].disabled)
 assert.ok(find('sap-plot').innerHTML.includes('data-row="'+mid+'"'))
 find('sap-plot').onclick({target:{closest:()=>({dataset:{row:String(mid)}})},preventDefault(){}})
 assert.equal(find('sap-row').selectedIndex,mid)
 assert.match(find('sap-selected-force').textContent,/M3 = -8[.]000/)
 const one=context.sapReviewCsv(review,job.cases[mid],true)
 assert.equal(one.split('\r\n').length,2)
 assert.match(one,/"Max",0,2,"166-1",2,"2","nonconcurrent",-10,0,2,-3,1,-8$/)
 const all=context.sapReviewCsv(review,job.cases[mid],false)
 assert.equal(all.split('\r\n').length,8)
 assert.match(all,/-7[.]123454/)
 assert.match(all,/"Min"/)
 assert.ok(options.some(o=>o.label.includes('M3 Max')))
 assert.match(find('sap-governing').innerHTML,/-7[.]123 .*5[.]000 m/)
 assert.equal(context.sapSeriesRows(review.dataset,job.cases[0]).length,4)
 assert.ok(job.cases.every(r=>!context.sapCanDesign(r)))
 assert.equal(job.cases.find(r=>r.record_id==='4').forces.P,-10)
 const i=job.cases.findIndex(r=>r.record_id==='6')
 find('sap-governing').onclick({target:{closest:()=>({dataset:{station:String(i)}})}})
 assert.equal(find('sap-row').selectedIndex,i)
 assert.match(find('sap-vector').textContent,/M3 = -44[.]000/)
 assert.equal(find('sap-apply').disabled,true)
})
test('one-sided Max stays one-sided, other steps, frames, cases and simultaneous inputs remain independent',()=>{
 const a=envelopeRow(1,'Max',0,-2),b={...a,record_id:'2',step_num:1,M3:24},c={...a,record_id:'3',frame:'20',M3:99},
 d={...a,record_id:'4',output_case:'Other',M3:123},e={...a,record_id:'5',step_type:'Step',concurrency:'concurrent',M3:300}
 const result=reduceIH({rows:[a,b,c,d,e]},{data:[{rows:[{...e,record_id:'position-1'}]},{source_record_ids:['1'],rows:[e]}]})
 const index=new Map(result.envelope.index)
 assert.equal(index.get('1').group.limits.M3.max.value,-2)
 assert.equal(index.get('1').group.limits.M3.min,undefined)
 assert.equal(index.size,4)
 assert.equal(result.dataset.rows.at(-1),e)
 assert.equal(result.positions.data.length,1)
 assert.equal(result.positions.data[0].rows[0].record_id,'position-1')
 assert.equal(reduceIH({rows:[e]},{}).envelope,undefined)
})

test('Linear Additive parent with active CR Envelope explains the restriction from SAP metadata only',()=>{
 const {context}=popup()
 const name='1.2D+1.2MEDL+1.2COLL+0.5LR+1CR+1WX2+'
 const row={...envelopeRow('1','Max',0,14),output_case:name,station_m:0}
 const components={CName:['D','MEDL','COLL','LR','CR','WX2+'],CNameType:[0,0,0,0,1,0],SF:[1.2,1.2,1.2,.5,1,1]}
 const catalog={['combination:'+name]:{kind:{data:{ComboType:0}},components:{data:components}},
  'combination:CR':{kind:{data:{ComboType:1}}}}
 const review={job:{members:[]},dataset:{rows:[row]},loadReview:{loads:{cases_and_combinations:catalog}}}
 const audit=()=>context.sapForceReview(review,row)
 assert.match(audit().label,/Linear Additive.*→ CR [(]Envelope[)]/)
 assert.equal(context.sapCanDesign(row),false)
 components.SF[4]=0
 assert.equal(audit().data.envelope_paths.length,0)
 components.SF[4]=1
 catalog['combination:CR'].kind.data.ComboType=0
 assert.equal(audit().data.envelope_paths.length,0)
 delete catalog['combination:CR']
 assert.equal(audit().data.envelope_paths.length,0)
})

test('166 · 39 original stations per branch remain selectable and exportable after reduction',()=>{
 const {context,find}=popup()
 const rows=['Max','Min'].flatMap((branch,j)=>Array.from({length:39},(_,i)=>
  envelopeRow(39*j+i+1,branch,i*10.5/38,(j?-1:1)*(10+i))))
 const snapshot={model:'a',pid:1,units:{system:'kN_m_C'},members:[{frame:'166',data:{geometry:{length_m:10.5}}}],sections:{},materials:{}}
 const result=reduceIH({model:'a',units:'kN_m_C',axes:'SAP2000_local_123',rows},{model:'a'})
 assert.ok(result.dataset.rows.length<39)
 const dataset=context.sapReviewDataset({...result,snapshot,model:'a',pid:1})
 const job=prepareDesignJob({dataset,snapshot,positions:result.positions})
 job.cases=context.sapStationChoices(job,dataset)
 const review={job,dataset,envelope:new Map(result.envelope.index)}
 const options=[]
 Object.assign(find('sap-row'),{replaceChildren(){},add(o){options.push(o)}})
 context.renderReview(review)
 assert.equal(options.filter(o=>!o.disabled).length,78)
 assert.match(find('sap-source-counts').textContent,/78 bản ghi gốc · 0 đồng thời · 78 chỉ tra cứu/)
 for(const plot of ['sap-plot','sap-p-plot'])assert.equal(find(plot).innerHTML.match(/data-row=/g).length,39)
 const mid=job.cases.findIndex(r=>r.station_m===5.25&&r.step_type==='Max')
 context.selectSapRow(mid)
 assert.match(find('sap-selected-force').textContent,/M3 = 29[.]000/)
 find('sap-series').value=context.sapSeriesKey(job.cases.find(r=>r.step_type==='Min'))
 find('sap-series').onchange()
 assert.match(find('sap-selected-force').textContent,/5[.]250 m.*M3 = -29[.]000/)
 assert.equal(context.sapReviewCsv(review,job.cases[mid],false).split('\r\n').length,79)
 assert.throws(()=>context.stationPacket(review,mid,{}),/concurrent/)
})

function frame244Branch(){
 const data=frame237(),{context,find,member,review,row}=data
 const frame='244',name='1.2D+1.2MEDL+1.2COLL+1.6LR+1CR'
 member.frame=frame;member.length.value=6;review.cbF11=cbF11
 for(const x of Object.values(member.unbraced_lengths))Object.assign(x,{value:6,sap_ratio:1,sap_status:'provided'})
 member.ends=context.sapEndData({end_offsets:{status:'ok',data:{Length1:0,Length2:.6,AutoOffset:false}}},6)
 const combo=(type,CName,CNameType,SF)=>({kind:{data:{ComboType:type}},components:{data:{CName,CNameType,SF}}})
 const catalog={['combination:'+name]:combo(0,['D','LR_EN','CR_ENVE'],[0,1,1],[1.2,1.6,1]),
  'combination:LR_EN':combo(1,['R1','R2'],[0,0],[1,1]),'combination:CR_ENVE':combo(1,['C1','C2'],[0,0],[1,1])}
 const cases=['D','R1','R2','C1','C2']
 for(const n of cases)catalog['case:'+n]={type:{data:{CaseType:1}}}
 const stations=[0,2.7,5.4,5.4,5.4]
 const raw=[],leaves=[]
 const keys=['P','V2','V3','T','M2','M3']
 for(const [i,x] of stations.entries()){
  const base={frame,station:x,element:i<3?'244-1':'244-2',element_station:i<3?x:0,step_num:0}
  const vectors=cases.map((n,j)=>({...base,P:[-30,-20,-60,-1,-7][j],V2:10*j,V3:0,T:0,M2:0,
    M3:[-100,-150,-10,i===4?-1352.005:-10,-200][j],record_id:n+i,step_type:'',concurrency:'concurrent',output_case:n,case_kind:'case'}))
  leaves.push(...vectors)
  for(const step of ['Min','Max']){
   const f=step==='Min'?Math.min:Math.max
   const forces=Object.fromEntries(keys.map(k=>[k,1.2*vectors[0][k]+1.6*f(vectors[1][k],vectors[2][k])+f(vectors[3][k],vectors[4][k])]))
   raw.push({...base,...forces,record_id:String((step==='Min'?6:1)+i),step_type:step,concurrency:'nonconcurrent',output_case:name,case_kind:'combination'})
  }
 }
 review.dataset.rows=raw
 review.job.cases=raw.map(r=>({...row,...r,station_m:r.station,forces:Object.fromEntries(keys.map(k=>[k,r[k]]))}))
 review.loadReview={loads:{cases_and_combinations:catalog},branchData:{rows:[...structuredClone(raw),...leaves]}}
 const options=[]
 Object.assign(find('sap-row'),{replaceChildren(){options.length=0},add(o){options.push(o)}})
 find('sap-component-choice').value='M3'
 context.showSapData=context.renderReview;context.renderReview(review);context.selectSapRow(8)
 return {...data,options,leaves,catalog}
}
test('244 · M3 Min resolves two envelopes at offset end, applies a complete branch and keeps it along the frame',()=>{
 const {context,review,find,options}=frame244Branch()
 assert.ok(find('sap-apply').disabled)
 const resolved=context.resolveIHBranch(review,review.job.cases[8],'M3')
 assert.equal(resolved.series[4].M3,-1712.005)
 assert.equal(resolved.series[4].P,-69)
 assert.notEqual(resolved.series[4].P,review.job.cases[8].forces.P)
 assert.equal(resolved.series[0].M3,-370)
 assert.notEqual(resolved.series[0].M3,review.dataset.rows[0].M3)
 find('sap-resolve').onclick()
 assert.equal(find('sap-branch-error').textContent,'')
 assert.match(options[find('sap-row').selectedIndex].label,/LR_EN → R1.*CR_ENVE → C1/)
 assert.equal(find('sap-basis').value,'CONSERVATIVE')
 assert.equal(find('sap-apply').disabled,false)
 const current=vm.runInContext('sapReview',context)
 const p=validateComponentPacket(context.stationPacket(current,find('sap-row').selectedIndex,{method:'LRFD',major:6,minor:6,ltb:6,basis:'CONSERVATIVE'}))
 assert.equal(p.input.forces.moment_x_kNm,-1712.005)
 assert.equal(p.input.forces.axial_kN,-69)
 assert.equal(p.input.member.lb_mm,6000)
 assert.equal(p.source.branch.selected,'10')
 assert.equal(p.source.station_m,5.4)
})
test('branch verification rejects changed results, wrong side and non-simultaneous leaf, handles negative factors',()=>{
 const {context,review,leaves,catalog}=frame244Branch()
 const resolve=()=>context.resolveIHBranch(review,review.job.cases[8],'M3')
 leaves[0].concurrency='nonconcurrent';assert.throws(resolve);leaves[0].concurrency='concurrent'
 leaves[0].element='244-2';assert.throws(resolve);leaves[0].element='244-1'
 catalog['combination:LR_EN'].components.data.SF[0]=-1;assert.throws(resolve)
 catalog['combination:LR_EN'].components.data.SF[0]=1
 review.loadReview.branchData.rows[0].M3-=2;assert.throws(resolve)
})
test('1/1/1 full column: I/J/Auto/custom anchors, and switching FACES restores SAP Lb',()=>{
 const {context,member,review,L,find,xJ}=example330()
 for(const x of Object.values(member.unbraced_lengths))Object.assign(x,{value:L,sap_ratio:1,sap_status:'provided'})
 find('sap-row').replaceChildren=()=>{}
 context.renderReview(review)
 assert.equal(find('sap-basis').value,'CONSERVATIVE')
 find('sap-basis').value='F11';find('sap-pattern').value='FACES';context.resetSapReview()
 assert.equal(context.sapNumeric(find('sap-ltb')),xJ)
 assert.equal(find('sap-apply').disabled,false)
 find('sap-pattern').value='AUTO';context.resetSapReview()
 assert.equal(context.sapNumeric(find('sap-ltb')),L)
 assert.equal(find('sap-apply').disabled,true)
 member.length.value=xJ;member.ends=context.sapEndData(null,xJ)
 for(const x of Object.values(member.unbraced_lengths))x.value=xJ
 context.renderReview(review)
 for(const pattern of ['AUTO','I','J','CUSTOM']){
  find('sap-pattern').value=pattern
  find('sap-data').oninput({target:{id:'sap-pattern'}})
  assert.equal(context.sapNumeric(find('sap-start')),0)
  assert.equal(find('sap-apply').disabled,false,pattern)
 }
})
test('numeric fields render a decimal point and spaced thousands without losing source precision',()=>{
 const {context}=popup(),events={},node={type:'number',tagName:'INPUT',addEventListener:(k,fn)=>events[k]=fn}
 context.writeForceDisplay(node,-1712.005432)
 assert.equal(node.value,'-1 712.005')
 assert.equal(context.readForceDisplay(node),-1712.005432)
 assert.equal(context.sapNum(2345678.9),'2 345 678.900')
 node.value='12 345,6789';events.input();events.blur()
 assert.equal(node.value,'12 345.679')
 assert.equal(context.readForceDisplay(node),12345.6789)
 assert.ok(Number.isNaN(context.displayInputNumber('1 2.34')))
})
test('116 · M2 Max at 11.350 uses the chosen CR branch and concurrent static D with a named step',()=>{
 const {context,review,find,member}=frame244Branch()
 const name='ASD_D+COL+0.75CR+0.45WX1-',frame='116'
 member.frame=frame;member.length.value=12;member.ends=context.sapEndData(null,12)
 const combo=(ComboType,CName,CNameType,SF)=>({kind:{data:{ComboType}},components:{data:{CName,CNameType,SF}}})
 const catalog={['combination:'+name]:combo(0,['D','COLL','CR_ENVE','WX1-'],[0,0,1,0],[1,1,.75,.45]),
  'combination:CR_ENVE':combo(1,['CR1','CR2'],[0,0],[1,1])}
 const raw=[],leaves=[],keys=['P','V2','V3','T','M2','M3']
 for(const [i,station] of [0,6,6.89,6.89,11.35,11.35,12].entries()){
  const base={frame,station,element:'116-'+(i<3?1:i<5?2:3),element_station:station-(i<3?0:i<5?6.89:11.35),step_num:0,V2:0,V3:0,T:0,M3:0}
  for(const [output_case,M2,P] of [['D',2,-20],['COLL',1,-2],['CR1',3,-4],['CR2',1,8],['WX1-',.167/.45,0]]){
   catalog['case:'+output_case]={type:{status:'ok',data:{CaseType:2,SubType:1}},geometric_nonlinearity:{data:{NLGeomType:1}}}
   leaves.push({...base,output_case,M2,P,case_kind:'case',record_id:output_case+i,step_type:'Last Step',concurrency:'concurrent'})
  }
  for(const step_type of ['Max','Min'])raw.push({...base,record_id:String(i+(step_type==='Max'?1:8)),output_case:name,
    case_kind:'combination',step_type,concurrency:'nonconcurrent',M2:step_type==='Max'?5.417:3.917,P:step_type==='Max'?-16:-25})
 }
 review.dataset.rows=raw
 review.job.cases=raw.map(r=>({...review.job.cases[0],...r,station_m:r.station,forces:Object.fromEntries(keys.map(k=>[k,r[k]]))}))
 review.loadReview={loads:{cases_and_combinations:catalog},branchData:{rows:[...structuredClone(raw),...leaves]}}
 context.renderReview(review);context.selectSapRow(10)
 find('sap-component-choice').value='M2'
 find('sap-resolve').onclick()
 assert.equal(find('sap-branch-error').textContent,'')
 const current=vm.runInContext('sapReview',context)
 const selected=current.job.cases[find('sap-row').selectedIndex]
 assert.equal(selected.station_m,11.35)
 assert.equal(selected.element,'116-3')
 assert.equal(selected.forces.M2,5.417)
 assert.equal(selected.forces.P,-25)
 assert.match(selected.output_case,/CR_ENVE → CR1/)
 const d=leaves.filter(r=>r.output_case==='D')
 for(const r of d){
  r.step_type='Step';r.step_num=2
  review.loadReview.branchData.rows.push({...r,record_id:r.record_id+'first',step_num:1,M2:0})
 }
 const resolve=()=>context.resolveIHBranch(review,review.job.cases[10],'M2')
 assert.equal(resolve().trace.finalSteps[0].step,2)
 raw[1].T=.5
 assert.throws(resolve,/Max|Min|đường bao|envelope/)

})
test('static case metadata, single state and paired identical extrema are checked independently',()=>{
 const {context,review,catalog}=frame244Branch()
 const resolve=()=>context.resolveIHBranch(review,review.job.cases[8],'M3')
 const rows=review.loadReview.branchData.rows,ds=rows.filter(r=>r.output_case==='D')
 const data=catalog['case:D'].type.data
 data.CaseType=5;assert.throws(resolve,/CaseType = 5/)
 delete data.CaseType;data.LoadCaseType='1'
 ds[0].step_num=1;assert.throws(resolve,/Step|step|bước/)
 ds[0].step_num=0
 ds.forEach(r=>r.step_type='Max')
 assert.throws(resolve,/Max\/Min/)
 rows.push(...ds.map(r=>({...r,step_type:'Min',record_id:r.record_id+'min'})))
 assert.equal(resolve().series[4].M3,-1712.005)
 rows.at(-1).T+=.000001
 assert.throws(resolve,/Max/)
 rows.splice(0,rows.length,...rows.filter(r=>r.output_case!=='D'))
 assert.throws(resolve,/D .*0 records/)
})
test('116 · show invalid LTB beside Apply, confirm end anchor, require verified mapping and preserve SAP geometry',async()=>{
 const {context,review,find,member,row}=frame237()
 member.length.value=12;row.station_m=11.35
 member.nonprismatic_assignment=null
 for(const [k,x] of Object.entries(member.unbraced_lengths))x.value=k==='major'?11.352:6.888
 review.cbF11=cbF11
 review.dataset.rows=[0,6,6.89,11.35,12].map((station,i)=>({...review.dataset.rows[0],station,element_station:station,record_id:String(i+1),M3:100+station}))
 find('sap-row').replaceChildren=()=>{}
 context.renderReview(review)
 find('sap-pattern').value='CUSTOM'
 context.writeForceDisplay(find('sap-start'),6.888)
 context.resetSapReview()
 assert.equal(find('sap-apply').disabled,true)
 assert.match(find('sap-feedback').textContent,/13.776.*4.462 ≤ x₀ ≤ 5.112/)
 assert.match(find('sap-feedback').textContent,/ánh xạ/)
 assert.equal(find('sap-end-anchor').hidden,false)
 find('sap-end-anchor').onclick()
 assert.equal(find('sap-start').value,'5.112')
 assert.equal(find('sap-apply').disabled,true)
 find('sap-full-map').checked=true
 context.resetSapReview()
 assert.equal(find('sap-feedback').textContent,'')
 assert.equal(find('sap-apply').disabled,false)
 assert.match(find('sap-terms').textContent,/M33/)
 assert.equal(find('sap-reviewed').checked,false)
 const v={method:'ASD',major:11.352,minor:6.888,ltb:6.888,start:context.sapNumeric(find('sap-start')),basis:'F11',pattern:'CUSTOM'}
 assert.throws(()=>context.stationPacket(review,0,v),/ánh xạ/)
 const p=validateComponentPacket(context.stationPacket(review,0,{...v,fullConfirmed:true}))
 assert.equal(p.source.profile.reference.assignment_source,'manual_full_clear')
 assert.equal(p.input.member.lb_mm,6888)
 assert.equal(member.nonprismatic_assignment,null)
 let confirmation=''
 context.prepareSapPacket=async({packet})=>({packet:validateComponentPacket(packet),input:packet.input})
 context.confirm=message=>{confirmation=message;return false}
 find('sap-method').value='ASD'
 find('sap-reviewed').checked=true
 await find('sap-apply').onclick()
 assert.equal(find('sap-feedback').textContent,'')
 assert.match(confirmation,/11.350 m/)
 assert.equal(context.latest.input,'draft')
})
test('partial nonprismatic property maps object coordinates to the parent and clips segment stations',()=>{
 const {context,review,member,row}=frame237([900,500,300])
 member.length.value=12
 row.station_m=11.35
 const data=member.nonprismatic_assignment.data
 Object.assign(data,{sVarRelStartLoc:.25,sVarTotalLength:24})
 const resolve=()=>context.resolveSapProfile(member,row,review.stationReferenceMember,true)
 const {profile}=resolve()
 assert.equal(profile.hI,700);assert.equal(profile.hJ,400)
 assert.equal(profile.stations[1].x_mm,6000)
 assert.ok(Math.abs(profile.h-(500-200*5.35/12))<1e-6)
 assert.equal(profile.reference.property_start_m,6)
 assert.equal(data.sVarRelStartLoc,.25)
 data.sVarRelStartLoc=.7;assert.throws(resolve,/partial/)
})
function sc21(){
 const data=frame237([300,800,800]),{member,review,row,context}=data
 member.section='SC2-1';member.length.value=12
 member.nonprismatic_segments.forEach((s,i)=>Object.assign(s,{length_type:2,length:i?1.2:10.8,EI33_variation:2,EI22_variation:1}))
 for(const item of member.component_sections)Object.assign(item.geometry.value,{bf_top:300,bf_bottom:300})
 for(const len of Object.values(member.unbraced_lengths))len.value=12
 review.cbF11=cbF11
 review.job.cases=[0,6,11.35,12].map((station_m,i)=>({...row,record_id:String(i+1),station_m,forces:{...row.forces,M3:120-10*station_m,P:-2*station_m}}))
 review.dataset.rows=review.job.cases.map(r=>({...r,...r.forces,station:r.station_m,element_station:r.station_m}))
 data.find('sap-row').replaceChildren=()=>{}
 data.profile=x=>context.resolveSapProfile(member,{...row,station_m:x},review.stationReferenceMember).profile
 return data
}
test('SC2-1 · absolute lengths scale only in the derived layout, clipped offsets, mixed weights and N segments',()=>{
 const {member,profile,context}=sc21(),original=structuredClone(member)
 assert.equal(profile(11.35).segment,2)
 assert.equal(profile(11.35).h,800)
 assert.equal(profile(10.8).h,800)
 assert.ok(Math.abs(profile(6).h-577.777777778)<1e-8)
 assert.deepEqual(member,original)
 member.ends=context.sapEndData({end_offsets:{status:'ok',data:{Length1:.2,Length2:.4}}},12)
 const scaled=profile(11.35)
 assert.ok(Math.abs(scaled.scale-.95)<1e-12)
 assert.ok(Math.abs(scaled.parts[0].to-10.46)<1e-12)
 assert.equal(scaled.h,800)
 assert.deepEqual(member.nonprismatic_segments,original.nonprismatic_segments)
 member.ends=null
 const [a,b]=member.nonprismatic_segments
 member.nonprismatic_segments=[{...a,length:2},...Array.from({length:4},(_,i)=>({...b,length_type:1,length:i+1}))]
 assert.equal(profile(3.5).parts.length,5)
 assert.equal(profile(3.5).segment,3)
 assert.equal(profile(9).parts.at(-1).to,12)
})
test('SC2-1 · x interpolation, geometry/M33/P selection, unchanged raw records, full precision transfer',()=>{
 const {review,find,context,values}=sc21()
 const before=JSON.stringify([review.job,review.dataset])
 context.renderReview(review)
 assert.match(find('sap-elevation').innerHTML,/Parabolic/)
 find('sap-x').value='8.1'
 find('sap-x-go').onclick()
 assert.equal(find('sap-x-message').textContent,'')
 const current=vm.runInContext('sapReview',context)
 const p=validateComponentPacket(context.stationPacket(current,find('sap-row').selectedIndex,{...values,ltb:12,start:0,major:12,minor:12}))
 assert.ok(Math.abs(p.input.section.h_mm-675)<1e-9)
 assert.equal(p.input.forces.moment_x_kNm,39)
 assert.equal(p.input.forces.axial_kN,-16.2)
 assert.equal(p.source.provenance.method,'linear')
 assert.equal(JSON.stringify([review.job,review.dataset]),before)
 for(const [i,id] of ['sap-elevation','sap-plot','sap-p-plot'].entries()){
  find(id).onclick({target:{closest:()=>({dataset:{row:String(i)}})},preventDefault(){}})
  assert.equal(find('sap-row').selectedIndex,i)
  for(const name of ['sap-elevation','sap-plot','sap-p-plot'])assert.ok(find(name).innerHTML.includes('x = '+review.job.cases[i].station_m.toFixed(3)))
 }
 assert.match(find('sap-map-info').textContent,/800.000/)
 find('sap-x').value='13';find('sap-x-go').onclick()
 assert.ok(find('sap-x-message').textContent)
})
test('stepped plates · same station retains I/J forces and plate dimensions, unknown side is blocked',()=>{
 const {review,member,context,values}=sc21()
 const s=structuredClone(member.component_sections[1]);s.name='thick';s.geometry.value.tw=10
 member.nonprismatic_segments[1].start_section=s.name
 member.component_sections[2].geometry.value.tw=10;member.component_sections.push(s)
 const a=review.job.cases[0]
 review.job.cases=[0,10.8,10.8,12].map((station_m,i)=>({...a,station_m,record_id:String(i),element:i<2?'L':'R',forces:{...a.forces,V2:20+i}}))
 review.dataset.rows=review.job.cases.map(r=>({...r,...r.forces,station:r.station_m}))
 const packet=i=>validateComponentPacket(context.stationPacket(review,i,{...values,basis:'CONSERVATIVE'}))
 assert.equal(packet(1).input.section.tw_mm,8);assert.equal(packet(2).input.section.tw_mm,10)
 assert.equal(packet(1).input.forces.shear_y_kN,21);assert.equal(packet(2).input.forces.shear_y_kN,22)
 assert.equal(packet(2).source.profile.stepped,true)
 review.job.cases[1].element=null
 assert.throws(()=>packet(1),/phần tử|element/)
})
test('SAP I/H · null PropName with confirmed common steel retains raw metadata and exact strengths',()=>{
 const {context,member,packet}=frame237()
 member.material_overwrite.data.PropName=null
 member.component_sections[1].material_name=null
 const raw={data:{materials:{effective_material_basis:'section material(s); no overwrite',library_materials:['S']}}}
 const snapshot={sections:{S1:{geometry:{data:{MatPropName:' S '}}}},materials:{S:{normalized:{Fy_MPa:345,Fu_MPa:450}}}}
 member.steelEvidence=context.sapSteelEvidence(member,raw,snapshot)
 const before=JSON.stringify(member)
 const p=packet()
 assert.equal(p.source.steel.source,'SAP_sections')
 assert.equal(p.input.material.fy_mpa,345)
 assert.equal(p.source.steel.raw_overwrite.data.PropName,null)
 assert.equal(JSON.stringify(member),before)
})
test('SAP I/H · unknown overwrite requires review, differing grades and absent strengths stay blocked',()=>{
 const {context,member,values,packet}=frame237()
 member.material_overwrite={status:'unavailable',data:null}
 assert.throws(packet,/SAP material/)
 values.steelConfirmed=true
 assert.equal(packet().source.steel.source,'user_confirmed')
 member.component_sections[1].material_name='S2'
 assert.throws(packet,/S1 = S2/)
 member.material_overwrite={status:'ok',data:{PropName:'S'}}
 assert.equal(packet().source.steel.source,'SAP_overwrite')
 member.material_overwrite.data.PropName='S2'
 assert.throws(packet,/Overwrite S2/)
 member.material_overwrite.data.PropName='S'
 member.material.value.Fu_MPa=null
 assert.throws(packet,/Fy, Fu/)
})
test('unresolved parent with one known SAP library grade needs confirmation before transfer',()=>{
 const {context,member,values,packet}=frame237()
 member.material_name=null;member.material.value=null
 member.steelEvidence=context.sapSteelEvidence(member,{data:{materials:{library_materials:['S']}}},{sections:{},materials:{S:{normalized:{Fy_MPa:355,Fu_MPa:510}}}})
 assert.throws(packet,/SAP material/)
 values.steelConfirmed=true
 const p=packet()
 assert.equal(p.input.material.fy_mpa,355)
 assert.equal(p.input.material.fu_mpa,510)
 assert.equal(p.source.material,'S')
 assert.equal(member.material.value,null)
})
test('5.225 m · offer J interval independently from missing SAP material confirmation',()=>{
 const {context,member,review,find,row}=frame237()
 member.length.value=5.225;row.station_m=5.225;review.cbF11=cbF11
 member.material_overwrite.data.PropName=null
 for(const [k,v] of Object.entries(member.unbraced_lengths))v.value=k==='ltb'?3.013:5.225
 review.dataset.rows=[0,2.212,4,5.225].map((station,i)=>({...review.dataset.rows[0],station,element_station:station,record_id:String(i+1),M3:100+station}))
 find('sap-row').replaceChildren=()=>{}
 context.renderReview(review)
 find('sap-pattern').value='I';context.resetSapReview()
 assert.equal(find('sap-apply').disabled,true)
 assert.match(find('sap-end-anchor').textContent,/2.212.*5.225/)
 find('sap-end-anchor').onclick()
 assert.equal(find('sap-pattern').value,'J')
 assert.equal(find('sap-apply').disabled,true)
 assert.equal(find('sap-steel-confirm').hidden,false)
 find('sap-steel-ok').checked=true;context.resetSapReview()
 assert.equal(find('sap-feedback').textContent,'')
 assert.equal(find('sap-apply').disabled,false)
 assert.equal(find('sap-ltb').value,'3.013')
})
function rf4Face(offset=.6){
 const data=frame237([1000,1200]),{context,review,row,member,find,values}=data
 member.section='RF4'
 member.length.value=5.4+offset
 member.ends=context.sapEndData({end_offsets:{status:'ok',data:{Length1:0,Length2:offset,AutoOffset:false}}},member.length.value)
 for(const v of Object.values(member.unbraced_lengths))v.value=3
 const points=[[0,'beam',0,0],[2.7,'beam',2.7,27],[5.4,'stub',0,999],[5.4,'beam',5.4,54],[5.4,'stub',0,-555]]
 review.dataset.rows=points.map(([station,element,element_station,M3],i)=>({...row,...row.forces,station,element,element_station,M3,P:-i,record_id:String(i+1)}))
 review.job.cases=review.dataset.rows.map(r=>({...r,station_m:r.station,forces:{...row.forces,M3:r.M3,P:r.P}}))
 review.cbF11=cbF11
 Object.assign(values,{ltb:3,start:2.4,pattern:'J'})
 find('sap-row').replaceChildren=()=>{}
 return data
}
test('RF4 · J and Offset-end are inclusive and M33 is taken from the interior element only',()=>{
 for(const offset of [0,.6]){
  const {review,context,values,find}=rf4Face(offset)
  for(const reverse of [false,true]){
   if(reverse)review.dataset.rows.reverse()
   const before=JSON.stringify(review.dataset)
   const p=validateComponentPacket(context.stationPacket(review,3,values)),d=p.input.moment_diagram
   assert.equal(p.input.section.h_mm,1200)
   assert.equal(p.input.forces.axial_kN,-3)
   assert.equal(d.md,54);assert.equal(d.mmax,54)
   assert.equal(d.source.boundaries[0].record_id,'4')
   assert.ok(Math.abs(d.ma-31.5)<1e-9)
   assert.ok(Math.abs(d.mb-39)<1e-9)
   assert.ok(Math.abs(d.mc-46.5)<1e-9)
   assert.equal(JSON.stringify(review.dataset),before)
  }
  context.renderReview(review,3)
  assert.equal(find('sap-apply').disabled,false)
  assert.match(find('sap-span').textContent,/2.400.*5.400/)
  assert.match(find('sap-cb-preview').textContent,/beam #4/)
  find('sap-x').selectPlotStation(5.399757)
  assert.equal(find('sap-row').selectedIndex,3)
  assert.equal(find('sap-x-message').textContent,'')
  assert.match(find('sap-map-info').textContent,/1 200.000 mm$/)
 }
})
test('RF4 · mirrored I face, unresolved endpoint and internal jumps remain distinct',()=>{
 const {review,context,member}=rf4Face(0)
 const rows=review.dataset.rows
 for(const r of rows){r.station=5.4-r.station;r.element_station=r.station}
 const first={...review.job.cases[3],station_m:0}
 const check=()=>context.sapSegmentDiagram(review,first,member,3,0,'I')
 assert.equal(check().source.samples[0].value,54)
 rows[1].element='unknown'
 assert.throws(check,/ElmSta/)
})
test('RF4 · use the entire inward row and show its ID before confirmation, preserve the original export',()=>{
 const {review,context,values,find}=rf4Face()
 assert.throws(()=>context.stationPacket(review,2,values),/LTB/)
 context.renderReview(review,2)
 assert.equal(find('sap-row').selectedIndex,3)
 assert.equal(find('sap-reviewed').checked,false)
 assert.match(find('sap-span').textContent,/#3 → beam #4/)
 const p=context.stationPacket(review,find('sap-row').selectedIndex,values)
 assert.equal(p.source.record_id,'4')
 assert.equal(p.input.forces.moment_x_kNm,54)
 assert.equal(p.input.forces.axial_kN,-3)
 assert.equal(p.input.moment_diagram.md,54)
 assert.equal(p.input.moment_diagram.source.boundaries[0].record_id,'4')
 assert.equal(review.job.cases[2].forces.M3,999)
})

test('SC2-1 · frame I–J controls all ratios, Lx can exceed L, Lz follows Ly and faces restore Lb',()=>{
 const {context:c,member:m,review,find,values}=sc21()
 m.ends=c.sapEndData({end_offsets:{status:'ok',data:{Length1:0,Length2:0}}},12)
 for(const [key,v] of Object.entries({major:13,minor:6.89,ltb:6.89}))
  Object.assign(m.unbraced_lengths[key],{value:v,sap_ratio:v/12,sap_status:'provided'})
 const raw=structuredClone(m)
 c.renderReview(review)
 const edit=(id,x)=>{find('sap-'+id).value=x;c.find('sap-data').oninput({target:{id:'sap-'+id}})}
 assert.equal(find('sap-major-ratio').value,'1.083')
 assert.equal(c.sapNumeric(find('sap-major-ratio')),13/12)
 assert.equal(find('sap-major').value,'13.000')
 edit('major-ratio','1.25')
 assert.equal(find('sap-major').value,'15.000')
 edit('major','13')
 edit('minor-ratio','0.5')
 assert.equal(find('sap-lz').value,'6.000')
 edit('minor','6.89')
 assert.equal(find('sap-minor-ratio').value,'0.574')
 edit('ltb-ratio','0.75')
 assert.equal(find('sap-ltb').value,'9.000')
 edit('ltb','6.89')
 edit('pattern','FACES')
 assert.equal(find('sap-ltb-ratio').readOnly,true)
 assert.equal(find('sap-ltb-ratio').value,'1.000')
 edit('pattern','AUTO')
 assert.equal(c.sapNumeric(find('sap-ltb')),6.89)
 assert.equal(c.sapNumeric(find('sap-ltb-ratio')),6.89/12)
 const v={...values,basis:'CONSERVATIVE'}
 for(const k of ['major','minor','ltb'])v[k]=c.sapNumeric(find('sap-'+k))
 const p=validateComponentPacket(c.stationPacket(review,2,v))
 assert.deepEqual(['lx_mm','ly_mm','lb_mm','lz_mm'].map(k=>Math.round(p.input.member[k])),[13000,6890,6890,6890])
 assert.equal(p.input.section.h_mm,800)
 assert.deepEqual(structuredClone(m),raw)
})
test('SC2-1 · expose raw Absolute deficit, require confirmed complete lengths and preserve source',()=>{
 const {context:c,member:m,review,find,values}=sc21()
 m.nonprismatic_segments[1].length=1
 const raw=structuredClone(m)
 c.renderReview(review)
 assert.equal(find('sap-apply').disabled,true)
 assert.match(find('sap-feedback').textContent,/10.800.*1.000.*11.800.*12.000/)
 const v={...values,major:13,minor:6.89,ltb:6.89,basis:'CONSERVATIVE'}
 assert.throws(()=>c.stationPacket(review,2,v),/Absolute/)
 for(const absoluteLengths of ['12','10.8; 1','-1; 13','10.8; NaN'])
  assert.throws(()=>c.stationPacket(review,2,{...v,absoluteLengths}),/Lclear/)
 find('sap-abs-lengths').value='10.8; 1.2'
 find('sap-abs-ok').checked=true
 c.resetSapReview()
 assert.equal(find('sap-apply').disabled,false,find('sap-feedback').textContent)
 const packet=validateComponentPacket(c.stationPacket(review,2,{...v,absoluteLengths:c.sapAbsInput()}))
 assert.equal(packet.input.section.h_mm,800)
 assert.equal(packet.source.profile.reference.assignment_source,'manual_absolute_full_clear')
 assert.equal(packet.source.profile.manual_absolute.original_segments[1].length,1)
 assert.deepEqual(structuredClone(m),raw)
 assert.equal(c.sapForceReview(review,review.job.cases[2]).data.nonprismatic_segments[1].length,1)
 m.nonprismatic_assignment.data={sVarTotalLength:15,sVarRelStartLoc:.1}
 assert.throws(()=>c.stationPacket(review,2,{...v,absoluteLengths:'10.8;1.2'}),/Absolute/)
})

test('SC2-1 · 17.460 m assignment and 12 m clear span require confirmation, no retyping',()=>{
 const {context:c,find,review,member:m,values}=sc21()
 m.nonprismatic_assignment.data.sVarTotalLength=17.46
 const raw=structuredClone(m)
 c.renderReview(review)
 assert.equal(find('sap-abs-entry').hidden,true)
 assert.match(find('sap-abs-info').textContent,/10\.800 \+ 1\.200 = 12\.000 m.*17\.460/)
 assert.equal(find('sap-apply').disabled,true)
 const v={...values,major:13,minor:6.89,ltb:6.89,basis:'CONSERVATIVE'}
 assert.throws(()=>c.stationPacket(review,2,v),/xác nhận/)
 find('sap-abs-ok').checked=true
 c.resetSapReview()
 assert.equal(find('sap-apply').disabled,false,find('sap-feedback').textContent)
 const packet=validateComponentPacket(c.stationPacket(review,2,{...v,absoluteLengths:c.sapAbsInput()}))
 assert.equal(packet.source.profile.reference.assignment_source,'confirmed_sap_segments_full_clear')
 assert.equal(packet.source.profile.manual_absolute.original_assignment.data.sVarTotalLength,17.46)
 assert.equal(packet.source.profile.parts[0].to,10.8)
 assert.equal(packet.input.section.h_mm,800)
 assert.equal(packet.input.member.lx_mm,13000)
 assert.deepEqual(structuredClone(m),raw)
 m.nonprismatic_assignment.data.sVarRelStartLoc=.1
 assert.throws(()=>c.stationPacket(review,2,{...v,absoluteLengths:true}),/Absolute/)
})
test('SC2-1 · single input mode, original precision on toggle and SAP reset',()=>{
 const {context:c,find,review,member:m}=sc21()
 m.unbraced_lengths.major.value=13
 m.unbraced_lengths.minor.value=m.unbraced_lengths.ltb.value=6.89
 c.renderReview(review)
 const edit=(id,value)=>{find(id).value=value;find('sap-data').oninput({target:{id}})}
 assert.equal(find('sap-major-ratio').hidden,true)
 edit('sap-length-mode','RATIO')
 assert.equal(find('sap-major').hidden,true)
 assert.equal(find('sap-major-ratio').hidden,false)
 assert.equal(find('sap-major-derived').textContent,'13.000 m')
 edit('sap-length-mode','M')
 assert.equal(c.sapNumeric(find('sap-major')),13)
 edit('sap-major','15')
 assert.equal(find('sap-major-derived').textContent,'Ratio 1.250')
 find('sap-restore-lengths').onclick()
 assert.equal(c.sapNumeric(find('sap-major')),13)
 assert.equal(c.sapNumeric(find('sap-major-ratio')),13/12)
 assert.equal(find('sap-lz').value,'6.890')
})
