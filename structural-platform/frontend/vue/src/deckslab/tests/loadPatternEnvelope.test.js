import test from 'node:test'
import assert from 'node:assert/strict'
import {envelopeDeckStage,inspectEnvelopeAtX} from '../loadPatternEnvelope.js'
import {screenDeckResistance} from '../deckResistanceScreen.js'
import {calculateFactoredStageLoad,defaultDesignFactors as F} from '../designStageActions.js'
import {constructionDefaultLoads as C,serviceDefaultLoads as S} from '../stageLoadCases.js'
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`)
const d={steel:0,concrete:0,reinforcement:0}
function build(spans,stage,selected,dead,loads,factors){
 const design=calculateFactoredStageLoad(stage,selected,dead,loads,factors)
 return envelopeDeckStage({spansM:spans,stage,selected,design})
}
test('2 equal spans: alternating load increases positive bending above all-span UDL',()=>{
 const e=build([1,1],'service','live',d,{...S,col:0,otherDead:0,mell:1},F.service)
 assert.equal(e.caseCount,4)
 const q=1.6
 close(e.governing.Mmin.value,-q/8)
 close(e.governing.Mmax.value,49*q/512)
 assert.ok(e.governing.Mmax.value>9*q/128)
 close(e.permanentKnM,0)
 close(e.patternVariableKnM,q)
 assert.equal(e.governing.Mmax.activeSpans.filter(Boolean).length,1)
})
test('1–6 spans: 2^n independent masks, checked global equilibrium and per-span force extrema',()=>{
 for(let n=1;n<=6;n++){
  const spans=Array.from({length:n},(_,i)=>1.4+.3*i)
  const e=build(spans,'service','serviceTotal',{steel:.1,concrete:1.2,reinforcement:.04},
    {...S,col:.4,otherDead:.3,mell:2.5},F.service)
  assert.equal(e.caseCount,2**n)
  for(const c of e.cases){
   close(c.solution.equilibrium.residualKn,0,1e-7)
   assert.equal(c.loadsKnM.length,n)
  }
  assert.equal(e.perSpan.length,n)
  assert.ok(e.governing.Mmax.value>=e.governing.Mmin.value)
  assert.ok(e.governing.Vmax.value>=e.governing.Vmin.value)
 }
})
test('construction wet: fresh concrete and construction live switch together while steel deck stays on all spans',()=>{
 const e=build([2,2],'construction','wet',
   {steel:.082,concrete:2.52,reinforcement:.052},C,F.construction)
 close(e.permanentKnM,1.2*.082)
 close(e.patternVariableKnM,1.6*2.52+1.2*.052+1.4*.96)
 assert.equal(e.caseCount,4)
 close(e.cases[0].loadsKnM[0],1.2*.082)
 close(e.cases[0].loadsKnM[1],1.2*.082)
 close(e.cases.at(-1).loadsKnM[0],e.permanentKnM+e.patternVariableKnM)
})
test('construction bare: no wet concrete, 2^n pre-pour alternate patterns',()=>{
 const e=build([2,2,2],'construction','bare',
   {steel:.082,concrete:2.52,reinforcement:.052},C,F.construction)
 assert.equal(e.caseCount,8)
 close(e.patternVariableKnM,1.4*2.4)
 close(e.permanentKnM,1.2*.082)
})
test('station inspection retains separate left/right shear at internal support',()=>{
 const e=build([2,2],'service','live',d,{...S,mell:1},F.service)
 const l=inspectEnvelopeAtX(e,2,'left'),r=inspectEnvelopeAtX(e,2,'right')
 close(l.Mmin.M,r.Mmin.M)
 assert.notEqual(l.Vmin.V,r.Vmin.V)
})
test('zero live load yields exactly one all-permanent case',()=>{
 const e=build([2,3,4],'service','serviceTotal',{steel:.1,concrete:1,reinforcement:0},
  {...S,mell:0},F.service)
 assert.equal(e.caseCount,1)
})
test('D/C gate rejects missing source/values, returns screening-only for verified values',()=>{
 const e=build([2.5],'service','serviceTotal',{steel:.1,concrete:1,reinforcement:0},
  {...S,col:0,mell:2},F.service)
 assert.equal(screenDeckResistance(e,{}).status,'REVIEW_REQUIRED')
 assert.equal(screenDeckResistance(e,{confirmed:true,sourceReference:'',momentPositiveKnMPerM:10,momentNegativeKnMPerM:10,shearKnPerM:10}).status,'REVIEW_REQUIRED')
 const check=screenDeckResistance(e,{
  confirmed:true,sourceReference:'SDI qualified capacity, example only',
  momentPositiveKnMPerM:100,momentNegativeKnMPerM:100,shearKnPerM:100,
 })
 assert.equal(check.status,'SCREENING_ONLY')
 assert.equal(check.passesNumericalScreen,true)
 assert.equal(check.checks.length,3)
 assert.ok(check.checks.every(c=>Number.isFinite(c.ratio)&&c.ratio>=0))
})
test('source-gated resistance detects governing exceedance without calling it a code failure',()=>{
 const e=build([2.5],'service','live',d,{...S,mell:3},F.service)
 const c=screenDeckResistance(e,{
  confirmed:true,sourceReference:'Verified manufacturer source - illustrative',
  momentPositiveKnMPerM:.1,momentNegativeKnMPerM:100,shearKnPerM:100,
 })
 assert.equal(c.status,'SCREENING_ONLY')
 assert.equal(c.passesNumericalScreen,false)
 assert.equal(c.governing.key,'M_PLUS')
 assert.ok(c.governing.ratio>1)
})
