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
 const context={URL,locale:'vi',crypto:webcrypto,window:{addEventListener(k,f){context[k]=f}},find,
  location:{origin,href:origin+'/GeekCalculus/hi.html'},sapComponentMode:false,clearTimeout(){},setTimeout(){},
  document:{querySelector(){return {click(){}}}},latest:{input:'draft'},sharedRequestSequence:0,verifiedResult:null,
  sapComponentPacket:null,sapComponentEdited:false,confirm:()=>context.accept,updateInputs(){},run(){context.ran=true}}
 vm.runInNewContext(code,context)
 context.prepareSapPacket=async data=>({packet:data.packet,input:'reviewed'})
 find('sap-source').onclick()
 const nonce=new URL(frame.url).searchParams.get('ih_session')
 const event={origin,source:frame.contentWindow,data:{nonce,type:'gc-ih-v2-select',packet:{method:'ASD',source:{case:'C1',frame:'F1',station_m:0}}}}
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
test('confirmation before applying a reviewed station, including x=0',async()=>{
 const {context,event,dialog}=popup()
 await context.message(event);assert.ok(dialog.open);assert.equal(context.latest.input,'draft')
 context.accept=true;await context.message(event)
 assert.equal(context.latest.input,'reviewed');assert.equal(context.latest.method,'ASD');assert.ok(context.ran);assert.equal(dialog.open,false)
})
test('close during validation invalidates in-flight result',async()=>{
 const {context,event,dialog}=popup();context.accept=true
 const work=context.message(event);dialog.close();await work;assert.equal(context.latest.input,'draft')
})
test('embedded panel hides Reports, returns only eligible packets to its parent',()=>{
 const sent=[],reports={style:{}},parent={postMessage:(data,to)=>sent.push({data,to})}
 const nonce='a'.repeat(32)
 const ctx={URLSearchParams,location:{origin,search:'?ih_session='+nonce},window:{parent,frameElement:{id:'sap-v2-frame'}},ui:v=>v,$:()=>({}),document:{querySelector:()=>reports}}
 vm.runInNewContext(panel.slice(panel.indexOf('const ihSession='),panel.indexOf("$('steel-station-close').onclick")),ctx)
 assert.ok(reports.hidden);assert.equal(sent[0].data.type,'gc-ih-v2-ready')
 ctx.launchComponent({source:{station_reference:true}});assert.equal(sent.length,1)
 ctx.launchComponent({source:{frame:'1'}});assert.equal(sent[1].data.nonce,nonce);assert.equal(sent[1].to,origin)
 assert.equal(sent[1].data.type,'gc-ih-v2-select')
})
