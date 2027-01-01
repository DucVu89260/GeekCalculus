import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml,DECK_STANDARDS} from '../deckCalculationReport.js'
import {REPORT_TEXT_TABLES,sectionNote} from '../deckReportText.js'
import {deckDesignSectionInventory} from '../deckDesignSectionInventory.js'

const accents=/[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i
const html=(input,locale,meta)=>{const c=deckCompleteChecks(input);return deckReportHtml(buildDeckReport(input,c,{locale,meta}),tex=>`<i>${tex.replace(/</g,'&lt;')}</i>`)}
const full=()=>example({service:{K:.8,concreteClass:'B30',tempBarDiameterMm:6,tempBarSpacingMm:200}})

test('English report has no Vietnamese and the Vietnamese report is translated',()=>{
 assert.doesNotMatch(html(full(),'en'),accents)
 const vi=html(full(),'vi')
 assert.match(vi,/Thuyết minh tính toán/)
 for(const phrase of ['Positive flexure','Input data','Not OK','Conclusion','Support S','Span L'])assert.ok(!vi.includes(phrase),phrase)
})
test('all dictionary entries exist in both languages',()=>{
 for(const [name,t] of Object.entries(REPORT_TEXT_TABLES))for(const [k,[vi,en]] of Object.entries(t)){
  assert.ok(vi&&en,`${name}.${k}`);assert.doesNotMatch(en,accents,`${name}.${k}`)
 }
})
test('every code emitted by the checks has wording',()=>{
 const cases=[full(),example(),example({shores:1}),example({shores:2,spansM:[3]}),example({profile:{steelFyMPa:560}}),example({profile:{insideRadiusMm:25}}),example({spansM:[2]}),example({service:{K:.8,fcMPa:18}}),example({service:{K:.8,topBarDiameterMm:16,topBarSpacingMm:75}}),
  example({profile:{deckFastenedToSupport:true}}),example({service:{compositeMethod:'testedShearBond',testedVtKnPerM:80}}),example({mell:60,service:{K:.8}})]
 for(const input of cases){
  const r=deckCompleteChecks(input),T=REPORT_TEXT_TABLES
  for(const x of r.rows){assert.ok(T.CHECKS[x.id]&&T.STATUS[x.status]);if(x.reasonCode)assert.ok(T.REASONS[x.reasonCode],x.reasonCode);for(const c of x.conditions)assert.ok(T.CONDITIONS[c],c)}
  for(const e of r.exclusions)assert.ok(T.EXCLUSIONS[e])
  for(const locale of ['vi','en'])assert.doesNotMatch(html(input,locale),/undefined|NaN|\[object/)
 }
})
test('report states standards, exclusions, clauses and the D/C from the engine',()=>{
 const input=full(),c=deckCompleteChecks(input),out=html(input,'en')
 for(const s of DECK_STANDARDS)assert.ok(out.includes(s.replace('&','&amp;')))
 for(const s of ['Line loads, moving loads','S-P: dead + concentrated load P','Eq. 2.4.5','C-POINT','Diaphragm action'])assert.ok(out.includes(s),s)
 for(const s of ['pt. 2.4.5','C-POINT','2.19'])assert.ok(html(input,'vi').includes(s),s)
 for(const locale of ['vi','en'])assert.doesNotMatch(html(input,locale),/gián tiếp|indirect source/)
 for(const r of c.rows.filter(x=>Number.isFinite(x.ratio))){assert.ok(out.includes(r.clause));assert.ok(out.includes(r.ratio.toFixed(3)),r.id)}
 assert.match(out,/Design assumptions:/);assert.doesNotMatch(out,/Documents needed|documents pending/)
})
test('user text is escaped',()=>{
 const input=full();input.forms.service.positiveSource='<img src=x onerror=alert(1)>'
 const out=html(input,'en',{project:'<script>x</script>'})
 assert.doesNotMatch(out,/<img|<script/)
})
test('M and V diagrams carry the extreme values at every span and support',()=>{
 for(const extra of [{},{spansM:[2]},{shores:2,spansM:[3,3]}]){
  const input=example(extra),svgs=buildDeckReport(input,deckCompleteChecks(input),{locale:'vi'}).sections.flatMap(s=>s.blocks).filter(b=>b.type==='svg'&&b.svg.includes('M (kN·m/m)'))
  assert.equal(svgs.length,2)
  ;['construction','service'].forEach((stage,k)=>{
   const e=input.envelopes[stage],n=e.spansM.length,values=[...svgs[k].svg.matchAll(/paint-order:stroke">(-?[\d.]+)</g)].map(m=>m[1])
   assert.equal(values.length,2*n+2*(n-1)+4*n)
   for(const p of e.perSpan)for(const key of ['Mmax','Vmax','Vmin'])assert.ok(values.includes(p[key].value.toFixed(2)),`${stage} ${key} span ${p.span}`)
   for(const key of ['Mmin','Vmax','Vmin'])if(n>1)assert.ok(values.includes(e.governing[key].value.toFixed(2)),`${stage} ${key}`)
  })
 }
})
test('the report explains why distortional buckling does not apply to deck and where web crippling and bond are',()=>{
 assert.match(html(full(),'vi'),/Không áp dụng cho tôn sàn/);assert.match(html(full(),'en'),/Not applicable to floor deck/)
 const input=full(),ids=deckDesignSectionInventory(input.geometry,input.profile).rows.filter(r=>r.value===null).map(r=>r.id)
 for(const id of ids)for(const locale of ['vi','en'])assert.ok(sectionNote(locale,id).length>40,id)
})
test('report and calculation agree: ratios, results, conclusion and both languages',()=>{
 const blocks=d=>d.sections.flatMap(s=>s.blocks.flat()).filter(b=>b?.type==='check')
 for(const slabTotalDepthMm of [110,160])for(const fcMPa of [18,24])for(const bar of [[10,200],[12,100]])for(const mell of [3,18]){
  const input=example({mell,profile:{slabTotalDepthMm},service:{K:.887,fcMPa,topBarDiameterMm:bar[0],topBarSpacingMm:bar[1]}}),c=deckCompleteChecks(input)
  const [vi,en]=['vi','en'].map(locale=>buildDeckReport(input,c,{locale})),end=JSON.stringify(vi.sections.at(-1).blocks)
  blocks(vi).forEach((b,i)=>{
   const r=c.rows.find(x=>x.id===b.id),tex=b.equations.map(e=>e.tex)
   assert.deepEqual(tex,blocks(en)[i].equations.map(e=>e.tex))
   if(Number.isFinite(r.ratio)){assert.ok(tex.join(' ').includes(r.ratio.toFixed(3)),`${r.id} ${r.ratio}`);assert.equal(r.status==='NG',r.ratio>1,r.id)}
  })
  // The conclusion lists exactly the checks that are not OK, and the verdict names them.
  for(const r of c.rows)assert.equal(end.includes(`"${r.id} (`),['NG','PROVISION'].includes(r.status),r.id)
  for(const id of c.overall.decidedBy)assert.ok(vi.verdict.text.includes(id))
  assert.equal(c.overall.decidedBy.length===0,['OK','OK_LOW_FACTORS'].includes(c.overall.status))
 }
})
test('C4 carries the end bearing notes, with a warning below 19 mm',()=>{
 const run=(w,endBearingMm,locale='vi')=>html({...example({construction:{endBearingMm}}),supportWidthMm:w},locale)
 const half=run(150,null),entered=run(150,150),narrow=run(30,null),en=run(150,null,'en')
 for(const s of ['không ấn định nửa bề rộng cánh','Giả thiết thiết kế','Bản vẽ phải ghi','hẹp hơn 38 mm','thiên về an toàn'])assert.ok(half.includes(s),s)
 assert.ok(!half.includes('đang dùng nhỏ hơn 19 mm')&&narrow.includes('đang dùng nhỏ hơn 19 mm'))
 assert.ok(entered.includes('do kỹ sư nhập theo cấu tạo')&&!entered.includes('hẹp hơn 38 mm'))
 assert.ok(en.includes('Neither standard sets half'));assert.equal(half.match(/class="notes"/g).length,1)
})
