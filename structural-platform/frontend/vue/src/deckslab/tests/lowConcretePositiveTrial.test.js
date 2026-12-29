import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {trialPositiveFlexure} from '../sdiLowStrengthTrial.js'
import {sdiPrequalifiedPositiveMoment} from '../sdiCompositeMoment.js'
import {compositePositiveStrength} from '../compositeServiceDesign.js'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const p={...deckProfileDefaults},g=deckProfileGeometry(p)
const run=(fcMPa,K=1,opts={})=>trialPositiveFlexure({
 geometry:g,profile:p,fcMPa,K,FyMPa:p.steelFyMPa,
 demandKnMPerM:12, ...opts
})
test('B20 f_c=16 and B22.5 f_c=18 are numerically evaluated, not replaced by 21 MPa',()=>{
 for(const fc of [16,18]){
  const r=run(fc)
  assert.equal(r.fcMPa,fc)
  assert.equal(r.status,'TRIAL_ONLY_OUTSIDE_OR_UNVERIFIED_SCOPE')
  assert.equal(r.codeQualified,false)
  assert.equal(r.concreteWithinSDI,false)
  assert.ok(r.trialPhiMnKnMPerM>0)
  assert.ok(r.trialRatio>0)
  assert.ok(Math.abs(r.trialRatio-12/r.trialPhiMnKnMPerM)<1e-10)
 }
})
test('SDI qualified positive flexure remains NOT_APPLICABLE below 21 MPa',()=>{
 for(const fcMPa of [16,18]){
  const r=sdiPrequalifiedPositiveMoment(g,p,{K:1,FyMPa:p.steelFyMPa,fcMPa,
   qualifiedK:true,qualifiedProfile:true,sourceReference:'hypothetical-test'})
  assert.equal(r.status,'NOT_APPLICABLE')
  assert.equal(compositePositiveStrength({geometry:g,profile:p,method:'prequalified',
   input:{K:1,FyMPa:p.steelFyMPa,fcMPa,qualifiedK:true,qualifiedProfile:true,
    sourceReference:'hypothetical-test'}}).status,'REVIEW_REQUIRED')
 }
})
test('missing K must not silently become 1; changing K raises demand/capacity trial ratio',()=>{
 assert.equal(run(16,null).status,'INPUT_REQUIRED')
 assert.equal(run(18,1.1).status,'INPUT_REQUIRED')
 const a=run(18,1),b=run(18,.8)
 assert.ok(b.trialRatio>a.trialRatio)
 assert.ok(Math.abs(b.trialRatio/a.trialRatio-1.25)<1e-8)
})
test('concrete strength effect and 21MPa gate follow entered numeric f_c, not a fictitious clamp',()=>{
 const a=run(16),b=run(18),c=run(21)
 assert.ok(a.EcMPa<b.EcMPa&&b.EcMPa<c.EcMPa)
 assert.equal(a.concreteWithinSDI,false)
 assert.equal(c.concreteWithinSDI,true)
 assert.equal(c.codeQualified,false)
 const verified=run(24,1,{confirmedConcrete:true,qualifiedK:true,qualifiedProfile:true,
  sourceReference:'verified hypothetical reference'})
 assert.equal(verified.codeQualified,true)
 assert.ok(verified.trialRatio>0)
})
test('UI isolates trial and does not substitute preview capacity for certified report',()=>{
 const ui=readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'../../components/DeckAutomaticResistancePanel.vue'),'utf8')
 assert.match(ui,/06\.2\.1T · Positive Flexure Trial/)
 assert.match(ui,/trialPositiveFlexure\(/)
 assert.match(ui,/NON-CODE PREVIEW/)
 assert.match(ui,/positiveTrial:positiveTrial\.value/)
 assert.match(ui,/phiMplus:design\?\.positiveStrength\?\.phiMomentKnMPerM/)
 assert.match(ui,/positiveQualified:design\?\.positiveStrength\?\.status==='RESISTANCE_AVAILABLE'/)
})
