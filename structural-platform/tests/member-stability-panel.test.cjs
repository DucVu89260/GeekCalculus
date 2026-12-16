'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(__dirname,'../frontend/vue/public/nonprismatic-member-panel.mjs'));
class Node {
 constructor(){this.value='';this.checked=false;this.disabled=false;this.children=[];this.textContent='';this.handlers={};}
 append(...nodes){this.children.push(...nodes)}
 prepend(...nodes){this.children.unshift(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(type,fn){this.handlers[type]=fn}
 matches(selector){return selector==='input[type=checkbox]'&&this.checkbox}
}
class Host extends Node {
 set innerHTML(value){
  this.nodes=new Map();
  for(const m of value.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)){
   const n=new Node();n.checkbox=m[0].includes('type="checkbox"');
   n.value=m[0].match(/\bvalue="([^"]*)"/)?.[1]||'';
   if(m[1]==='select')n.value=value.slice(m.index).match(/<option value="([^"]+)"/)?.[1]||'';
   this.nodes.set(m[2],n);
  }
 }
 querySelector(selector){return this.nodes.get(selector.slice(1))}
}
const setup=async(crane=false)=>{
 const {mountElasticMemberPanel}=await import(url);
 global.document={createElement:()=>new Node()};
 const host=new Host(),g={h_mm:500,bf_mm:200,tf_mm:12,tw_mm:8};
 let eligible=true,e=200000;
 const panel=mountElasticMemberPanel(host,{crane,getGeometry:()=>({...g}),getMaterial:()=>({e_mpa:e,g_mpa:77200}),getMethod:()=>'ASD',isEligible:()=>eligible});
 const n=id=>host.querySelector('#'+id);
 const input=(id,value)=>{n(id).value=String(value);n('elastic-current-fields').handlers.input({target:n(id)})};
 const confirm=id=>{n(id).checked=true;n('elastic-current-fields').handlers.input({target:n(id)})};
 const click=id=>n(id).onclick();
 return {host,panel,g,n,input,confirm,click,setEligible:v=>eligible=v,setE:v=>e=v};
};
test('Common panel: actual length required; uniform, variable and LTB current result, stale invalidation and source isolation',async()=>{
 const u=await setup();
 await u.click('dg25-copy-current');
 assert.equal(u.n('dg25-L').value,'','No silent use of effective length');
 u.input('dg25-L',6000);
 await u.click('dg25-run-eigen');assert.match(u.n('dg25-output').textContent,/Confirm/);
 u.confirm('elastic-geometry-confirmed');await u.click('dg25-run-eigen');
 const I=200*12**3/6+200*12*(500-12)**2/2+8*(500-24)**3/12;
 const expected=Math.PI**2*200000*I/6000**2/1000;
 assert.match(u.n('dg25-output').textContent,/ELASTIC_EIGENVALUE_ONLY/);
 const actual=Number(u.n('dg25-output').textContent.match(/Pcr = ([\d.]+)/)[1]);
 assert.ok(Math.abs(actual/expected-1)<.0001);
 assert.equal(u.n('elastic-download').disabled,false);
 const before=u.n('dg25-output').textContent;
 await u.click('ltb-benchmark');
 assert.equal(u.n('dg25-output').textContent,before);
 assert.match(u.n('elastic-benchmark-output').textContent,/Published verification/);
 u.input('dg25-axial-profile','0:100; 6000:100');
 assert.equal(u.n('elastic-download').disabled,true);
 u.confirm('elastic-geometry-confirmed');u.confirm('elastic-axial-confirmed');
 await u.click('dg25-run-variable');
 const gamma=Number(u.n('dg25-output').textContent.match(/γe = ([\d.]+)/)[1]);
 assert.ok(Math.abs(gamma/(expected/100)-1)<.0001);
 assert.equal(u.n('elastic-stations').hidden,false);
 u.input('ltb-moment-stations','0:100; 6000:100');
 u.confirm('elastic-geometry-confirmed');u.confirm('ltb-reference-confirmed');
 await u.click('ltb-run');
 assert.match(u.n('dg25-output').textContent,/ELASTIC_LTB_ONLY \/ REVIEW_REQUIRED/);
 assert.match(u.n('dg25-output').textContent,/259\.137/);
 assert.equal(u.n('elastic-stations').hidden,false);
 u.input('dg25-L',7000);
 assert.equal(u.n('elastic-download').disabled,true);
 assert.equal(u.n('elastic-stations').hidden,true);
 assert.equal(u.n('ltb-reference-confirmed').checked,false);
});
test('Crane gate: equal flanges, calculated current geometry; reject changed/tapered section, preserve benchmark access',async()=>{
 const {isEqualFlangeGeometry,assertPrismaticCraneGeometry}=await import(url);
 const d={depth:500,top_flange_width:200,bottom_flange_width:200,top_flange_thickness:12,bottom_flange_thickness:12,web_thickness:8};
 assert.equal(isEqualFlangeGeometry(d),true);
 assert.equal(isEqualFlangeGeometry({...d,bottom_flange_width:201}),false);
 assert.equal(isEqualFlangeGeometry({...d,bottom_flange_thickness:16}),false);
 assert.equal(isEqualFlangeGeometry({...d,depth:24}),false);
 assert.equal(isEqualFlangeGeometry({...d,web_thickness:'8'}),false);
 const u=await setup(true);u.setEligible(false);u.panel.refreshEligibility();
 assert.equal(u.n('elastic-current-fields').disabled,true);
 await u.click('dg25-run-eigen');assert.match(u.n('dg25-output').textContent,/outside/);
 await u.click('dg25-run-example53');assert.match(u.n('elastic-benchmark-output').textContent,/Example 5.3/);
 u.setEligible(true);u.panel.refreshEligibility();
 await u.click('dg25-copy-current');
 assert.equal(u.n('dg25-hi').readOnly,true);
 u.input('dg25-L',6000);u.confirm('elastic-geometry-confirmed');
 await u.click('dg25-run-eigen');assert.match(u.n('dg25-output').textContent,/Pcr =/);
 u.input('dg25-hj',550);u.confirm('elastic-geometry-confirmed');
 await u.click('dg25-run-eigen');assert.match(u.n('dg25-output').textContent,/constant equal-flange section/);
 assert.throws(()=>assertPrismaticCraneGeometry([{...u.g,h_mm:550}],u.g));
 u.panel.invalidate();assert.equal(u.n('elastic-download').disabled,true);
});
