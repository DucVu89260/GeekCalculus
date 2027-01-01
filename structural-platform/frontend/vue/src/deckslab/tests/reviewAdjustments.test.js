import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
import {aisiDeckWebCrippling,webCripplingUpperBoundN} from '../aisiDeckWebCrippling.js'
import {coverItems,detailingWarnings} from '../detailingWarnings.js'
import {defaultDesignFactors} from '../designStageActions.js'

const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,`${a} vs ${b}`)
const run=input=>{const c=deckCompleteChecks(input);return {c,row:id=>c.rows.find(r=>r.id===id),html:l=>deckReportHtml(buildDeckReport(input,c,{locale:l}),x=>x)}}
const shored=(service={},profile={})=>example({shores:1,mell:3,profile,service:{K:.8,...service}})

test('S10 passes with the reduced phi and says why, on screen and in the conclusion',()=>{
 let hit=null
 for(const d of [10,12,14,16])for(const s of [100,150,200]){const r=run(shored({topBarDiameterMm:d,topBarSpacingMm:s},{slabTotalDepthMm:110})),x=r.row('S10');if(x.data?.reduced&&x.status==='OK')hit??={...r,x}}
 assert.ok(hit);assert.equal(hit.x.reasonCode,'EARLY_REDUCED_PHI')
 assert.ok(hit.x.data.reduced.epsilonT<hit.x.data.reduced.limit&&hit.x.data.reduced.phi<.9)
 assert.match(hit.html('vi'),/Khi tháo cột chống \(S10\): Đạt/);assert.match(hit.html('en'),/At shore removal \(S10\): OK/)
})
test('S10 is not concluded when one of its parts has no result',()=>{
 const x=run(shored({topBarDiameterMm:null})).row('S10')
 assert.equal(x.status,'INPUT_REQUIRED');assert.equal(x.reasonCode,'EARLY_INPUT');assert.ok(x.data.missing.includes('S3'))
})
test('C9 limits the fastener spacing to 400 mm also when the deck counts as unfastened',()=>{
 for(const deckFastenedToSupport of [true,false])for(const [s,status] of [[400,'OK'],[401,'NG'],[500,'NG']]){
  const x=run(example({profile:{deckFastenedToSupport,fastenerSpacingMm:s}})).row('C9');assert.equal(x.status,status);near(x.ratio,s/400)
 }
 assert.equal(run(example({profile:{fastenerSpacingMm:null}})).row('C9').status,'INPUT_REQUIRED')
})
test('factors below LRFD never give a plain OK',()=>{
 const input=example({mell:3,service:{K:.8}}),f=structuredClone(defaultDesignFactors)
 assert.equal(run({...input,factors:f}).c.service.summary.status,'OK')
 const key=Object.keys(f.service).find(k=>f.service[k]>1);f.service[key]=1
 const r=run({...input,factors:f})
 assert.equal(r.c.service.summary.status,'OK_LOW_FACTORS');assert.equal(r.c.construction.summary.status==='OK_LOW_FACTORS',false)
 assert.match(r.html('vi'),/Không dùng làm kết luận đạt theo tiêu chuẩn/)
})
test('S9 covers cover, topping and room for bars, for one span too',()=>{
 for(const spansM of [[2],[2,2]]){const x=run(example({spansM,service:{K:.8,topCoverMm:5}})).row('S9');assert.equal(x.status,'NG');near(x.ratio,4)}
 const fit=coverItems({slabDepthMm:110,deckDepthMm:50,topCoverMm:25,topBarMm:25,tempBarMm:12})
 near(fit[2].ratio,62/60);near(coverItems({slabDepthMm:160,deckDepthMm:50,topCoverMm:25,topBarMm:10,tempBarMm:8,tempBarDepthMm:20})[1].capacity,16)
})
test('input warnings name slab, cover and stud problems and are silent for the defaults',()=>{
 const profile=example().profile,base={profile:{...profile,slabTotalDepthMm:160,deckDepthMm:50,shearStudHeightMm:120,shearStudDiameterMm:19,shearStudSpacingMm:300},topCoverMm:25,topBarMm:10,tempBarMm:8}
 const ids=(p={},o={})=>detailingWarnings({...base,...o,profile:{...base.profile,...p}}).map(x=>x.id)
 assert.deepEqual(ids(),[])
 assert.deepEqual(ids({slabTotalDepthMm:90}),['TOPPING','BARS_FIT','STUD_COVER'])
 assert.deepEqual(ids({shearStudHeightMm:80}),['STUD_PROJECTION']);assert.deepEqual(ids({shearStudSpacingMm:500}),['STUD_SPACING'])
 assert.deepEqual(ids({},{topCoverMm:10}),['COVER'])
})
test('distribution bar spacing is advice and keeps S7 OK',()=>{
 const x=run(example({service:{K:.8,tempBarDiameterMm:12,tempBarSpacingMm:600}})).row('S7')
 assert.equal(x.status,'OK');assert.equal(x.reasonCode,'TEMP_SPACING_ADVICE')
})
test('the strip model never exceeds Eq. G5-1 evaluated with the actual input',()=>{
 const g={tMm:1,FyMPa:300,webFlatMm:60,bearingMm:60,insideRadiusMm:3,webAngleDeg:70,loadCase:'EOF',fastened:false}
 near(webCripplingUpperBoundN(g),aisiDeckWebCrippling({...g,pitchMm:300}).PnPerWebN)
 let used=0
 for(const t of [.7,1.15,1.5])for(const R of [25,35]){
  const r=run(example({profile:{insideRadiusMm:R,nominalThicknessMm:t}}))
  for(const x of r.c.rows.filter(x=>['C4','C5'].includes(x.id))){const s=x.data?.strip;if(s?.boundN){used++;near(x.data.PnPerWebN,Math.min(s.stripN,s.boundN));assert.ok(r.html('en').includes('P_{G5}'))}}
 }
 assert.ok(used>0)
})
