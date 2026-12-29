import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {calculateIH36010,FORMULAS} from '../../../../standards/aisc360-10-verified-hi.mjs'
import {glossary} from '../../public/hi-report-math.mjs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const html=read('../../public/hi-doubly-symmetric-aisc360-10.html'),report=read('../../public/hi-report.mjs')
const steps=vm.runInNewContext(html.slice(html.indexOf('function memberSteps('),html.indexOf('function renderMemberSteps('))+';memberSteps',{cbNumber:x=>String(x)})
test('five sections follow navigation order and contain a single stability workspace',()=>{
 const ids=['input-card','calculation-results','shared-section','design-calculation','symbols-section']
 assert.deepEqual([...html.matchAll(/class="outline-link" href="#([^"]+)"/g)].map(x=>x[1]),ids)
 let index=-1
 for(const id of ids){const i=html.indexOf('id="'+id+'"');assert.ok(i>index);index=i}
 assert.equal(html.split('id="elastic-member-host"').length,2)
 assert.ok(html.indexOf('id="elastic-member-host"')>html.indexOf('id="design-calculation"'))
 assert.doesNotMatch(html,/id="aisc-review-formulas"/)
 assert.match(html,/<th>Expression<\/th><th>Result<\/th><th>Clause<\/th>/)
 // The legacy comparison keeps its layout; AISC 360-10 has its own report.
 const marks=["inputs(t('01","details(t('02 · Design Summary","grid(t('03 · Section properties","add('h2',t('04","details(t('05"]
 assert.ok(marks.every((v,i)=>report.indexOf(v)>(i?report.indexOf(marks[i-1]):-1)))
 assert.match(html,/if\(!isAiscMode\(\)\)\{showLegacyReport\(latest\.method\);return\}/)
 assert.match(html,/elastic:readElasticReport\(\)/)
})
const factors=JSON.parse(read('../../../../standards/aisc360-10-strength-factors.json')).factors
const lib={availableStrength:(n,m,k)=>m==='LRFD'?n*factors[k].phi:n/factors[k].omega}
const props={area_mm2:12000,ix_mm4:1.5e9,iy_mm4:5e7,sx_mm3:3.75e6,sy_mm3:4e5,zx_mm3:4e6,zy_mm3:6e5,rx_mm:353.5533906,ry_mm:64.5497224,torsion_constant_j_mm4:5e5,warping_constant_cw_mm6:2.9e12}
function sample(method,tw,tf,mode='CONSERVATIVE'){
 return calculateIH36010({method,material:{fy_mpa:345,e_mpa:200000},section:{h_mm:800,bf_mm:250,tf_mm:tf,tw_mm:tw,fabrication:'BUILT_UP',web_attachment:'WELDED'},member:{kx:1,ky:1,kz:1,lx_mm:5000,ly_mm:4000,lz_mm:4000,lb_mm:6000,g_mpa:77200},forces:{axial_kN:-120,moment_x_kNm:100,moment_y_kNm:20,shear_x_kN:0,shear_y_kN:0,torsion_kNm:0},moment_diagram:{mode},holes:{pattern:'STRAIGHT',top_flange_count:0,bottom_flange_count:0,web_count:0,critical_path_confirmed:true}},props,lib)
}
for(const method of ['LRFD','ASD'])test(method+' uses active F2–F5 traces and exact kernel results',()=>{
 for(const [chapter,tw,tf] of [['F2',24,16],['F3',24,8],['F4',7,16],['F5',5,16]]){
  const r=sample(method,tw,tf),g=steps(r,FORMULAS)
  assert.equal(r.classification.flexureChapter,chapter)
  const trace=r.limit_states.major_flexure.trace
  assert.equal(g.strength.find(x=>x[0]==='Lp')[2],trace.lp_mm+' mm')
  assert.equal(g.strength.find(x=>x[0]==='η')[2],String(r.limit_states.interaction.nominal))
  assert.equal(g.axial.find(x=>x[0]==='Fe,z')[2],r.limit_states.compression.trace.fez_mpa+' MPa')
  for(const row of [...g.classification,...g.axial,...g.strength]){
   assert.equal(row.length,4);assert.doesNotMatch(row.join(' '),/undefined|NaN/)
  }
 }
})
test('incomplete Cb does not display a previous LTB resistance or interaction',()=>{
 const g=steps(sample('LRFD',24,16,'UNCONFIRMED'),FORMULAS)
 assert.ok(g.strength.some(x=>x[2]==='REVIEW_REQUIRED'&&x[3]==='F1-1'))
 assert.ok(!g.strength.some(x=>x[0]==='Mn · LTB'||x[0]==='η'))
})
test('shared glossary renders Cb and elastic notation in AISC mode',()=>{
 const el=()=>({children:[],append(...items){this.children.push(...items)},createTHead(){return el()},createTBody(){return this},insertRow(){const row=el();this.append(row);return row},insertCell(){return this.insertRow()},setAttribute(){}})
 const doc={createElement:el,createElementNS:el};globalThis.document=doc
 try{
 const table=glossary(doc,true,(en,vi)=>vi),content=JSON.stringify(table)
 assert.match(content,/Hệ số điều chỉnh ổn định uốn xoắn/);assert.match(content,/Mô men tới hạn đàn hồi/)
 }finally{delete globalThis.document}
})

test('Steel Design opens I/H in place and retains the same workspace on re-entry',()=>{
 const menu=read('../../src/components/SteelComponentMenu.vue')
 const handler=menu.slice(menu.indexOf('function openDesignStandard'),menu.indexOf('onMounted(() =>')).replaceAll('import.meta.env.BASE_URL','"/GeekCalculus/"')
 const calls=[]
 const ctx={member:{value:false},selectedId:{value:'symmetric_i'},standardsDialogOpen:{value:true},
  ihSource:{value:''},memberOpen:{value:false},props:{locale:'vi'},nextTick:f=>f(),
  ihFrame:{value:{scrollIntoView:()=>calls.push('scroll'),focus:()=>calls.push('focus')}}}
 vm.runInNewContext(handler,ctx)
 ctx.openDesignStandard('aisc360-10')
 assert.equal(ctx.ihSource.value,'/GeekCalculus/hi-doubly-symmetric-aisc360-10.html?view=component&lang=vi')
 assert.equal(ctx.memberOpen.value,true)
 assert.equal(ctx.standardsDialogOpen.value,false)
 assert.deepEqual(calls,['scroll','focus'])
 ctx.props.locale='en'
 ctx.openDesignStandard('aisc360-10')
 assert.match(ctx.ihSource.value,/lang=vi$/)
 assert.match(menu,/<iframe v-if="ihSource" v-show="selectedId === 'symmetric_i' && memberOpen"/)
})
test('I/H inline outline opens section properties and scrolls only the component',()=>{
 let click,scroll
 const target={tagName:'DETAILS',open:false,getBoundingClientRect:()=>({top:345})}
 const link={addEventListener:(_,fn)=>{click=fn},getAttribute:()=>'#shared-section'}
 const start=html.indexOf("document.querySelectorAll('.outline-tree a').forEach(a=>a.addEventListener('click',e=>")
 const ctx={inlineIH:true,window:{scrollY:100,scrollTo:args=>{scroll=args.top}},getComputedStyle:()=>({scrollMarginTop:'70px'}),
  document:{querySelectorAll:()=>[link],getElementById:id=>id==='shared-section'?target:null}}
 vm.runInNewContext(html.slice(start,html.indexOf('let ticking',start)),ctx)
 click({preventDefault(){}})
 assert.equal(target.open,true)
 assert.equal(scroll,375)
 assert.match(html,/\.ih-inline \.sidenav\{position:sticky;top:0/)
 assert.match(html,/\.ih-inline \.outline-tree\{display:flex;overflow-x:auto/)
})

test('Crane Beam links directly to the embedded I/H workspace on the Steel Design page',()=>{
 const menu=read('../../src/components/SteelComponentMenu.vue')
 const crane=read('../../src/components/CraneBeamWorkspace.vue')
 const href=crane.match(/const hiHref = `(.+)`/)[1].replace('${home}','https://example.org/GeekCalculus/')
 const url=new URL(href)
 assert.equal(url.hash,'#/modules/steel')
 const init=menu.slice(menu.indexOf('onMounted(() =>'),menu.indexOf('const text ='))
 const choices=[],selectedId={value:''}
 for(const search of ['', '?component=crane-beam&standard=aisc360-10',url.search]){
  vm.runInNewContext(init,{window:{location:{search}},URLSearchParams,selectedId,onMounted:f=>f(),openDesignStandard:code=>choices.push([selectedId.value,code])})
 }
 assert.deepEqual(choices,[['symmetric_i','aisc360-10']])
})

test('Vietnamese page text translates whole words only, never parts of a status code',()=>{
 const source=html.slice(html.indexOf('const HI_TRANSLATIONS'),html.indexOf('function localizePage('))
 const translate=vm.runInNewContext(source.replace(/let locale[^]*?const originalText/,"let locale='vi'\nconst originalText")+';translateText',{WeakMap})
 assert.equal(translate('NOT_REQUIRED'),'NOT_REQUIRED')
 assert.equal(translate('MINOR_FLEXURE'),'MINOR_FLEXURE')
 assert.equal(translate('Result'),'Kết quả')
})
