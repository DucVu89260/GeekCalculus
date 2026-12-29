import test from 'node:test'
import assert from 'node:assert/strict'
import {qualifiedBareDeckFlexure,checkDeckStageStrength} from '../stageStrengthChecks.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {constructionDefaultLoads as C,serviceDefaultLoads as S} from '../stageLoadCases.js'
import {defaultDesignFactors as F} from '../designStageActions.js'
const d={steel:.082,concrete:2.52,reinforcement:.052}
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}`)
const env=stage=>designDeckComboEnvelope({stage,dead:d,loads:stage==='construction'?C:S,spansM:[2.5,2.5,2.5],factors:F[stage]})
const cubicInToMm3PerM=16387.064/0.3048
const psiToMPa=0.006894757293168
test('FDDM2 Table 1 2×12 20 ga: qualified Sp/Sn generate published LRFD moments (11,686 / 11,862 in-lb/ft)',()=>{
 const props={confirmed:true,sourceReference:'SDI FDDM2 Table 1, 2x12 20ga Fy=40ksi',
   FyMPa:40000*psiToMPa,
   effectiveSPositiveMm3PerM:.3246*cubicInToMm3PerM,
   effectiveSNegativeMm3PerM:.3295*cubicInToMm3PerM}
 const r=qualifiedBareDeckFlexure(props)
 assert.equal(r.status,'QUALIFIED_INPUT')
 const conv=1/(.112984829/.3048/1000)
 close(r.positiveMomentKnMPerM*conv,11686,1)
 close(r.negativeMomentKnMPerM*conv,11862,1)
})
test('No automatic construction pass if effective properties not independently verified',()=>{
 const r=checkDeckStageStrength({stage:'construction',envelope:env('construction'),bareSteel:{}})
 assert.equal(r.status,'REVIEW_REQUIRED')
 assert.equal(r.canApproveDesign,false)
 // The point load is part of the demands (C-POINT); it carries no ratio and approves nothing.
 const point=r.checks.find(c=>c.key==='POINT_LOAD')
 assert.equal(point.status,'INCLUDED');assert.equal(point.ratio,undefined)
 assert.ok(r.checks.filter(c=>c!==point).every(c=>c.status==='REVIEW_REQUIRED'))
})
test('Construction flexure screening uses separate Sp/Sn, shear and support crippling remain independently gated',()=>{
 const r=checkDeckStageStrength({stage:'construction',envelope:env('construction'),
  bareSteel:{confirmed:true,sourceReference:'Certified manufacturer design effective property table 20 ga',
   FyMPa:280,effectiveSPositiveMm3PerM:23000,effectiveSNegativeMm3PerM:18000}})
 assert.equal(r.status,'PARTIAL_STRENGTH_SCREEN')
 assert.equal(r.checks.find(c=>c.key==='M_PLUS').status,'SCREENING_ONLY')
 assert.equal(r.checks.find(c=>c.key==='M_MINUS').status,'SCREENING_ONLY')
 assert.equal(r.checks.find(c=>c.key==='V').status,'REVIEW_REQUIRED')
 assert.equal(r.checks.find(c=>c.key==='WEB_CRIPPLING').status,'REVIEW_REQUIRED')
 assert.equal(r.canApproveDesign,false)
})
test('Service composite requires source-confirmed capacities and verified top rebar for negative moment',()=>{
 const base={confirmed:true,sourceReference:'Qualified deck-slab composite test table',
   positiveMomentKnMPerM:20,negativeMomentKnMPerM:15,shearKnPerM:18,
   negativeMomentRebarVerified:false}
 let r=checkDeckStageStrength({stage:'service',envelope:env('service'),serviceResistances:base})
 assert.equal(r.status,'PARTIAL_STRENGTH_SCREEN')
 assert.equal(r.checks.find(c=>c.key==='M_PLUS').status,'SCREENING_ONLY')
 assert.equal(r.checks.find(c=>c.key==='M_MINUS').status,'REVIEW_REQUIRED')
 assert.equal(r.checks.find(c=>c.key==='SHEAR_BOND').status,'REVIEW_REQUIRED')
 r=checkDeckStageStrength({stage:'service',envelope:env('service'),
   serviceResistances:{...base,negativeMomentRebarVerified:true}})
 assert.equal(r.checks.find(c=>c.key==='M_MINUS').status,'SCREENING_ONLY')
 assert.equal(r.canApproveDesign,false)
})
test('Reject unqualified gross steel modulus as bare deck available flexural strength',()=>{
 const r=qualifiedBareDeckFlexure({confirmed:false,sourceReference:'gross only',
  FyMPa:275,effectiveSPositiveMm3PerM:50000,effectiveSNegativeMm3PerM:50000})
 assert.equal(r.status,'REVIEW_REQUIRED')
})
