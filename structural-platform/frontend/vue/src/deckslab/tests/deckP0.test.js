import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults as profile,deckProfileGeometry} from '../deckProfileGeometry.js'
import {memberBending,wetSag,serviceSag,slabStiffness} from '../deckStageChecks.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {serviceDefaultLoads,constructionDefaultLoads} from '../stageLoadCases.js'
import {defaultDesignFactors} from '../designStageActions.js'
import {deckPositionDcMap,buildDeckStageSummary} from '../deckDesignReport.js'
import {compositeServiceFlexureSummary,compositePositiveStrength} from '../compositeServiceDesign.js'

const spans=Array(6).fill(2.25)
const geometry=deckProfileGeometry(profile)
function envelope(stage){
 return designDeckComboEnvelope({stage,spansM:spans,
  dead:{steel:geometry.steel.weightKnM2,concrete:geometry.concrete.wetWeightKnM2,reinforcement:.066},
  factors:defaultDesignFactors[stage],loads:stage==='service'?{...serviceDefaultLoads,col:.5,mell:18}:constructionDefaultLoads})
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
for(const nominalThicknessMm of [.95,1.15])test('H50W1000 '+nominalThicknessMm+' mm: F2 / F3 / F4 and transformed stiffness',()=>{
 const p={...profile,nominalThicknessMm},g=deckProfileGeometry(p)
 close(g.designThicknessMm,nominalThicknessMm-.04)
 for(const sign of ['positive','negative']){
  assert.equal(memberBending(g,p,sign,{}).available,undefined)
  const low=memberBending(g,p,sign,{Fcre:100,Mcrd:10})
  close(low.Fn,100)
  const braced=memberBending(g,p,sign,{braced:true,Mcrd:1})
  assert.equal(braced.mode,'F4')
  close(braced.available,.9*braced.F4)
  const local=memberBending(g,p,sign,{braced:true,f4Exempt:true})
  assert.equal(local.mode,'F3')
  assert.ok(local.F3<=local.F2)
 }
 const k=slabStiffness(g,p,24)
 assert.ok(k.Iu>k.Icr&&k.meanEI>k.crackedEI)
})
test('Wet concrete all bays, clear span, 19 mm ceiling and level-pour feedback',()=>{
 const opts={spans:[3],EI:200,bearing:150,fixed:.1,wetLoad:3,gamma:24}
 const {C09,C10}=wetSag(opts)
 close(C09.governing.peakMm,1000*5*3.1*3**4/(384*200))
 close(C09.governing.allowableMm,2850/180)
 assert.ok(C10.extra>0&&C10.governing.ratio>C09.governing.ratio)
 assert.equal(wetSag({...opts,spans:[5]}).C09.governing.allowableMm,19)
 assert.equal(wetSag({...opts,EI:.1}).C10.status,'REVIEW_REQUIRED')
})
test('Patterned live load and sustained increment use unfactored EI',()=>{
 const opts={spans:[3],EI:1000,live:18,dead:4,sustained:.25,xi:2}
 const {S06,S07,S08}=serviceSag(opts)
 close(S07.governing.peakMm/S06.governing.peakMm,22/18)
 close(S08.governing.peakMm/S06.governing.peakMm,(22+2*(4+18*.25))/18)
 assert.equal(serviceSag({...opts,sustained:2}).S08,undefined)
 assert.notEqual(serviceSag({...opts,spans}).S06.governing.caseId,'P111111')
})
test('Sign, station and governing location follow the same case',()=>{
 const e=envelope('construction'),cap={flexureQualified:true,phiMplus:8,phiMminus:4,phiV:25,shearQualified:true}
 const m=deckPositionDcMap(e,cap)
 assert.ok(m.spans[0].peak.plus.ratio>m.spans[0].points[1].plus.ratio)
 close(Math.max(...m.spans.map(s=>s.peak.plus.ratio)),e.governing.Mmax.value/8)
 const r=buildDeckStageSummary('construction',e,cap).rows
 close(r[7].ratio,Math.max(r[0].ratio,r[1].ratio))
 assert.equal(r[5].demand,null)
})
test('Historical K and unconfirmed cylinder cannot qualify, tested route reports both strengths',()=>{
 const input={K:1,fcMPa:24,FyMPa:350,qualifiedProfile:true,qualifiedK:true,
  sourceReference:'ASC 2WH-36',confirmedConcrete:true}
 const run=input=>compositePositiveStrength({geometry,profile,input})
 assert.equal(run(input).status,'REVIEW_REQUIRED')
 assert.equal(run({...input,sourceReference:'Project',confirmedConcrete:false}).status,'REVIEW_REQUIRED')
 const e=envelope('service')
 const composite=compositeServiceFlexureSummary({geometry,profile,envelope:e,method:'testedShearBond',
  input:{...input,sourceReference:'Test A',qualified:true,matchingGeometry:true,matchingMaterial:true,
   matchingShearSpan:true,matchingAnchorage:true,testedVtKnPerM:50}})
 const rows=buildDeckStageSummary('service',e,{composite}).rows
 close(rows[1].resistance,37.5)
 for(const row of rows.slice(0,2)){
  assert.ok(row.resistance>0)
  close(row.ratio,row.demand/row.resistance)
  assert.ok(row.caseId.includes(':P'))
 }
})
