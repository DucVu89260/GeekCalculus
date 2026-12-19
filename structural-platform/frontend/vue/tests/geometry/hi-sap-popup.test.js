import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {webcrypto} from 'node:crypto'
import vm from 'node:vm'
const read=name=>readFileSync(new URL('../../public/'+name,import.meta.url),'utf8')
const html=read('hi-doubly-symmetric-aisc360-10.html')
const panel=read('sap2000-api/26.2.0/index.html')
const code=html.slice(html.indexOf('const sapDialog='),html.indexOf('function initialiseSapComponent(){'))
const origin='https://ducvu89260.github.io'
function popup(){
 const nodes={},find=id=>nodes[id]??={setAttribute(k,v){this[k]=v}}
 const dialog=find('sap-guide'),frame=find('sap-v2-frame')
 Object.assign(dialog,{showModal(){this.open=true},close(){this.open=false;this.onclose()},addEventListener(k,f){this['on'+k]=f}})
 frame.contentWindow={location:{replace(url){frame.url=url}}}
 const context={URL,structuredClone,locale:'vi',crypto:webcrypto,window:{addEventListener(k,f){context[k]=f}},find,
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
 const ctx={model,dataset:responses['/frame-forces'],inIH:true,ihSession:'session',location:{origin},window:{parent:{postMessage:(data,to)=>sent.push({data,to})}},workflowState:()=>({connected:true,cases:1,ready:true}),busy:false,
 workflowSelectedCases:()=>[{name:'C1'}],workflowSignature:()=>1,run:f=>f(),ui:(vi,en)=>en,message(){},$:()=>({}),v2SelectedGroups:[],api:async path=>responses[path],updateWorkflowHandoff(){}}
 vm.runInNewContext(panel.match(/function soleComponentSession[^]*?\n}/)[0]+'\n'+panel.match(/async function prepareWorkflowData[^]*?\n}/)[0],ctx)
 await ctx.prepareWorkflowData('design')
 assert.equal(sent.length,1);assert.equal(sent[0].to,origin);assert.equal(sent[0].data.type,'gc-ih-v2-data')
 assert.equal(sent[0].data.dataset,responses['/frame-forces']);assert.equal(sent[0].data.packet,undefined)
 responses['/frame-forces'].pid=44
 await assert.rejects(ctx.prepareWorkflowData('design'))
 assert.equal(sent.length,1)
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
 find('sap-lz').value='6';find('sap-row').selectedIndex=1;find('sap-row').onchange()
 assert.equal(find('sap-lz').value,'6')
 assert.match(find('sap-vector').textContent,/M3 = 90/)
 const values={method:'ASD',basis:'CONSERVATIVE',major:6,minor:3,ltb:3,lz:6}
 const packet=validateComponentPacket(context.stationPacket(review,0,values))
 assert.equal(packet.source.station_m,0);assert.equal(packet.input.forces.axial_kN,-22)
 assert.equal(packet.input.forces.moment_x_kNm,23);assert.equal(packet.input.forces.moment_y_kNm,-11)
 assert.equal(packet.input.member.ly_mm,3000);assert.equal(packet.method,'ASD')
 assert.equal(context.stationPacket(review,1,values).input.forces.moment_x_kNm,90)
 assert.throws(()=>context.stationPacket(review,0,{...values,lz:NaN}))
 job.cases[0].concurrency='envelope';assert.throws(()=>context.stationPacket(review,0,values))
})
