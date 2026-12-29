const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'engineering/structural_engine/sap2000_v2/panel.html'),'utf8').replaceAll('\r\n','\n');
const hosted=fs.readFileSync(path.join(root,'frontend/vue/public/sap2000-api/26.2.0/index.html'),'utf8').replaceAll('\r\n','\n');
const cut=html=>html.slice(html.indexOf('/* Design method of SAP combinations.'),html.indexOf('function tableRow(body,values)'));
const code=cut(source);
const item=(name,method,extra={})=>({name,method,suggested:null,envelope:false,factors:[{D:1}],clauses:{},reasons:[],amplified_asd:false,fingerprint:'f-'+name,...extra});
const items=()=>[item('U1','LRFD'),item('U-ENV','LRFD',{envelope:true}),item('S1','ASD'),item('SLS','SERVICE'),item('D+L','REVIEW',{suggested:'ASD'}),item('X','REVIEW')];

function panel({data=items(),store={},fail=null,patterns=['WX'],rows=null}={}){
 const element=()=>({value:'',textContent:'',children:[],classList:{add(){},remove(){},toggle(){}},replaceChildren(){this.children=[]},append(...c){this.children.push(...c)},setAttribute(){}});
 const definitions={data},nodes={},$=id=>nodes[id]??=element(),calls=[],files=[];
 const context={$,ui:(vi,en)=>en,document:{createElement:element},chosen:new Set(),caseAnchor:null,caseKey:c=>JSON.stringify([c.kind,c.name]),
  renderCases(){},message(){},run:f=>f(),localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}},
  model:{model:'m.sdb',pid:7},cases:data.map(i=>({name:i.name,kind:'combination'})).concat({name:'DEAD',kind:'case'}),
  download:(content,name)=>files.push([name,content]),
  api:async(url,payload)=>{calls.push([url,payload]);
   if(url==='/load-combinations'){if(fail)throw Error(fail);return {model:'m.sdb',pid:7,data:definitions.data,basis:'ASCE 7-10',design_method:'LRFD',wind_patterns:patterns}}
   if(url==='/connection-export')return 'csv';
   return {model:'m.sdb',rows:rows||[0,4].map((station,i)=>({record_id:'r'+i,frame:'F1',case_kind:'combination',output_case:'S1',step_type:'',step_num:0,station})),missing_results:[]}}};
 vm.createContext(context);vm.runInContext(code,context);
 return {context,$,calls,files,store,definitions,picked:()=>[...context.chosen].map(k=>JSON.parse(k)[1]),load:()=>context.loadComboInfo(context.model),
  choose(method){$('design-basis').value=method;$('design-basis').onchange()}};
}

test('hosted panel carries the same design-method code',()=>{assert.ok(code.length>1000);assert.equal(cut(hosted),code)});
test('method selection picks only confirmed simultaneous combinations',async()=>{
 const p=panel();await p.load();
 p.choose('LRFD');assert.deepEqual(p.picked(),['U1']);
 p.choose('ASD');assert.deepEqual(p.picked(),['S1']);
 assert.match(p.$('combo-basis-status').textContent,/SAP Steel Design is set to LRFD/);
 p.$('combo-accept').onclick();assert.deepEqual(p.picked(),['S1','D+L']);
});
test('a confirmation persists per model and expires with the definition',async()=>{
 const p=panel();await p.load();p.context.saveComboMethod(['X'],()=>'LRFD');
 const same=panel({store:p.store});await same.load();assert.equal(same.context.comboMethod('X'),'LRFD');
 const changed=panel({store:p.store,data:[item('X','REVIEW',{fingerprint:'new'})]});await changed.load();assert.equal(changed.context.comboMethod('X'),null);
});
test('a method is stated only when every output has it',async()=>{
 const p=panel();await p.load();const c=name=>({name,kind:'combination'});
 assert.equal(p.context.uniformMethod([c('U1'),c('U-ENV')]),'LRFD');
 for(const outputs of [[],[c('U1'),c('S1')],[c('SLS')],[c('X')],[c('U1'),{name:'DEAD',kind:'case'}]])assert.equal(p.context.uniformMethod(outputs),null);
});
test('end export requests ends only and labels I and J',async()=>{
 const p=panel();await p.load();p.choose('ASD');await p.$('ends-json').onclick();await p.$('ends-csv').onclick();
 assert.equal(p.calls.find(([url])=>url==='/frame-forces')[1].stations,'ends');
 const [name,data]=p.files[0];assert.equal(name,'sap2000-forces-ASD-ends.json');
 assert.deepEqual(Array.from(data.rows,r=>r.end),['I','J']);assert.equal(data.design_method,'ASD');
 assert.equal(p.calls.find(([url])=>url==='/connection-export')[1].design_method,'ASD');
});
test('an older connector leaves manual selection usable',async()=>{
 const p=panel({fail:'Not Found'});await p.load();p.context.renderComboBasis();
 assert.equal(p.$('design-basis').disabled,true);assert.match(p.$('combo-basis-status').textContent,/update the connector/);
 assert.equal(p.context.comboTag('U1'),'');
});
test('forces are refused when a selected combination changed after recognition',async()=>{
 for(const format of ['json','csv']){
  const p=panel();await p.load();p.choose('LRFD');
  p.definitions.data=items().map(i=>i.name==='U1'?{...i,method:'REVIEW',fingerprint:'edited'}:i);
  await assert.rejects(p.$('ends-'+format).onclick(),/U1.*Reconnect/);assert.equal(p.files.length,0);
 }
 const p=panel();await p.load();p.choose('LRFD');
 p.definitions.data=items().map(i=>i.name==='S1'?{...i,fingerprint:'edited'}:i);
 await p.$('ends-json').onclick();assert.equal(p.files.length,1);
});
test('a confirmation is not stored when the definition could not be fully read',async()=>{
 const data=[item('MS','REVIEW',{complete:false})],p=panel({data});await p.load();
 p.context.saveComboMethod(['MS'],()=>'LRFD');assert.equal(p.context.comboMethod('MS'),'LRFD');
 const next=panel({data,store:p.store});await next.load();assert.equal(next.context.comboMethod('MS'),null);
 const forged=panel({data,store:{'sap2000-combo-method:m.sdb':JSON.stringify({MS:{method:'LRFD',fingerprint:'f-MS'}})}});
 await forged.load();assert.equal(forged.context.comboMethod('MS'),null);
});
test('a design check names combinations that are not confirmed for its method',async()=>{
 const p=panel();await p.load();const rows=names=>names.map(output_case=>({case_kind:'combination',output_case}));
 p.context.checkForceMethods([...rows(['U1','U-ENV']),{case_kind:'case',output_case:'DEAD'}],'LRFD');
 for(const name of ['S1','SLS','D+L'])assert.throws(()=>p.context.checkForceMethods(rows(['U1',name]),'LRFD'),error=>error.message.includes(name+' (')&&!error.message.includes('U1'));
 p.context.saveComboMethod(['X'],()=>'SKIP');assert.throws(()=>p.context.checkForceMethods(rows(['X']),'LRFD'),/X \(Skip\)/);
 assert.deepEqual(Array.from(p.context.forceMethods(rows(['U1','D+L']))),['LRFD',null]);
 assert.deepEqual({...p.context.comboMethodMap([{name:'U1',kind:'combination'},{name:'D+L',kind:'combination'},{name:'DEAD',kind:'case'}])},{U1:'LRFD','D+L':null});
 const old=panel({fail:'Not Found'});await old.load();old.context.checkForceMethods(rows(['U1']),'ASD');
 assert.equal(old.context.comboMethodMap([]),null);assert.equal(vm.runInContext('oldConnector',old.context),true);
});

const wind=(name,method,extra={})=>item(name,method,{factors:[{D:1.2,W:1}],...extra});
test('combinations with wind wait for the return period, per model and wind pattern set',async()=>{
 const data=[item('U1','LRFD'),wind('U-W','LRFD'),wind('U-WENV','LRFD',{envelope:true}),wind('A-W','ASD'),wind('SLS-W','SERVICE')];
 const p=panel({data});await p.load();p.choose('LRFD');
 assert.deepEqual(p.picked(),['U1']);assert.equal(p.context.comboMethod('SLS-W'),'SERVICE');assert.equal(p.context.comboMethod('A-W'),null);
 assert.equal(p.$('wind-basis').hidden,false);assert.match(p.$('wind-status').textContent,/Confirm the return period/);assert.match(p.context.comboTag('U-W'),/LRFD · Wind period not confirmed/);
 assert.throws(()=>p.context.checkForceMethods([{case_kind:'combination',output_case:'U-W'}],'LRFD'),/U-W \(Wind period not confirmed\)/);
 const set=value=>{p.$('wind-period').value=value;p.$('wind-period').onchange()};
 set('700');assert.deepEqual(p.picked(),['U1','U-W']);assert.equal(p.$('wind-status').textContent,'');
 set('OTHER');assert.deepEqual(p.picked(),['U1']);assert.match(p.$('wind-status').textContent,/1.6 times too low/);
 set('700');const same=panel({data,store:p.store});await same.load();assert.equal(same.context.comboMethod('U-W'),'LRFD');
 const changed=panel({data,store:p.store,patterns:['WX','WY']});await changed.load();assert.equal(changed.context.comboMethod('U-W'),null);
 const none=panel();await none.load();none.context.renderComboBasis();assert.equal(none.$('wind-basis').hidden,true);
});
test('a user-confirmed combination with wind also waits for the return period',async()=>{
 const p=panel({data:[wind('Q','REVIEW')]});await p.load();p.context.saveComboMethod(['Q'],()=>'LRFD');
 assert.equal(p.context.comboBase('Q'),'LRFD');assert.equal(p.context.comboMethod('Q'),null);assert.equal(p.$('combo-review-list').children[0].children[2].value,'LRFD');
});
test('editions are reported without choosing between shared factors',async()=>{
 const e=(name,...editions)=>item(name,'LRFD',{editions:{LRFD:editions}}),all=['7-10','7-16','7-22'];
 const text=async data=>{const p=panel({data});await p.load();p.context.renderComboBasis();return p.$('combo-basis-status').textContent};
 assert.match(await text([e('A',...all)]),/fit ASCE 7-10 \/ 7-16 \/ 7-22; they do not identify one edition/);
 assert.match(await text([e('A',...all),e('B','7-22')]),/Edition from the factors: ASCE 7-22/);
 assert.match(await text([e('A',...all),e('B','7-22'),e('C','7-10','7-16')]),/several ASCE 7 editions: 7-10\/7-16\/7-22 \(1\), 7-22 \(1\), 7-10\/7-16 \(1\)/);
 const p=panel({data:[e('B','7-22')]});await p.load();assert.match(p.context.comboTag('B'),/LRFD · ASCE 7-22/);
});
test('column base export keeps end I only and reports an offset',async()=>{
 const rows=['F1','F2'].flatMap(frame=>[frame==='F2'?.3:0,2,4].filter(x=>x!==2).map(station=>({record_id:frame+station,frame,case_kind:'combination',output_case:'S1',step_type:'',step_num:0,station})));
 const messages=[],p=panel({rows});p.context.message=text=>messages.push(text);await p.load();p.choose('ASD');p.$('ends-location').value='COLUMN_BASE';
 await p.$('ends-json').onclick();await p.$('ends-csv').onclick();
 const [name,data]=p.files[0];assert.equal(name,'sap2000-forces-ASD-column-base-I.json');assert.equal(data.location,'COLUMN_BASE');
 assert.deepEqual(Array.from(data.rows,r=>[r.frame,r.station,r.end].join()),['F1,0,I','F2,0.3,I']);
 const sent=p.calls.find(([url])=>url==='/connection-export')[1].dataset.rows;assert.deepEqual(Array.from(sent,r=>r.record_id),['F10','F20.3']);assert.ok(!('end' in sent[0]));
 assert.match(messages.at(-1),/Frame F2 has an End Length Offset/);
});
