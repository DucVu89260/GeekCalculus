import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {defaultDesignFactors} from '../designStageActions.js'
import {serviceDefaultLoads} from '../stageLoadCases.js'
import {classifyCompositePositiveSection,qualifiedSdiShearBond,compositePositiveStrength,
 compositeNegativeSupportChecks,compositeServiceFlexureSummary} from '../compositeServiceDesign.js'
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`)
const profile={...deckProfileDefaults},geo=deckProfileGeometry(profile)
const E=designDeckComboEnvelope({stage:'service',
 spansM:[2.5,2.5,2.5],dead:{steel:.082,concrete:2.52,reinforcement:.052},
 loads:{...serviceDefaultLoads,col:1,mell:3},
 factors:defaultDesignFactors.service})
const input={FyMPa:275,fcMPa:30,K:.85,qualifiedK:true,qualifiedProfile:true,
 sourceReference:'Qualified prequalification test of real deck profile'}
test('SDI positive section classification matches A2 under/overreinforced ratios',()=>{
 const r=classifyCompositePositiveSection(geo,profile,{fcMPa:30,FyMPa:275})
 assert.equal(r.status,'CALCULATED')
 close(r.compressionRatio,geo.gross.areaMm2M*275/(.85*30*r.dMm*1000*r.beta1))
 close(r.balancedRatio,.003*(profile.slabTotalDepthMm-profile.deckDepthMm)/
 ((275/profile.steelModulusMpa+.003)*r.dMm))
 assert.equal(classifyCompositePositiveSection(geo,{...profile,slabTotalDepthMm:90},{fcMPa:30,FyMPa:275}).status,'REVIEW_REQUIRED')
})
test('SDI A2 qualified positive method requires K source, and does not invent strength',()=>{
 const ok=compositePositiveStrength({geometry:geo,profile,method:'prequalified',input})
 assert.equal(ok.status,'RESISTANCE_AVAILABLE')
 close(ok.phiMomentKnMPerM,.85*.85*ok.details.MyKnMPerM)
 assert.equal(compositePositiveStrength({geometry:geo,profile,method:'prequalified',input:{...input,qualifiedK:false}}).status,'REVIEW_REQUIRED')
})
test('SDI A3-1 tested nominal bond Vt is reduced exactly once by phi_v=.75',()=>{
 const args={testedVtKnPerM:18,sourceReference:'T-CD specimen and profile report',
 qualified:true,matchingGeometry:true,matchingMaterial:true,matchingShearSpan:true,matchingAnchorage:true}
 const bond=qualifiedSdiShearBond(args)
 assert.equal(bond.status,'QUALIFIED_TEST_INPUT')
 close(bond.availableKnPerM,13.5)
 assert.equal(qualifiedSdiShearBond({...args,matchingShearSpan:false}).status,'REVIEW_REQUIRED')
 const ok=compositePositiveStrength({geometry:geo,profile,method:'testedShearBond',input:{...input,...args}})
 assert.equal(ok.status,'RESISTANCE_AVAILABLE')
 close(ok.phiMomentKnMPerM,.85*ok.nominalKnMPerM)
 close(ok.bond.availableKnPerM,13.5)
})
test('A2 K prequalification and A3 bond are alternate, not additive, and unqualified Vt blocks D/C',()=>{
 const a=compositeServiceFlexureSummary({envelope:E,geometry:geo,profile,method:'prequalified',
 input,topCoverMm:25,rebarFyMPa:420})
 assert.equal(a.comparisons[1].status,'NOT_APPLICABLE_ALTERNATE_PREQUALIFIED')
 const b=compositeServiceFlexureSummary({envelope:E,geometry:geo,profile,method:'testedShearBond',
 input,topCoverMm:25,rebarFyMPa:420})
 assert.equal(b.comparisons[1].status,'REVIEW_REQUIRED')
})
test('Every negative internal support receives its own LRFD governing combo and rebar verification',()=>{
 assert.equal(E.status,'ENVELOPE_ANALYSIS')
 const absent=compositeNegativeSupportChecks({envelope:E,profile,fcMPa:30,rebarFyMPa:420,topCoverMm:25})
 assert.deepEqual(absent.supports.map(s=>s.support),[2,3])
 assert.ok(absent.supports.every(x=>x.status==='REVIEW_REQUIRED'))
 const complete=compositeNegativeSupportChecks({envelope:E,profile,fcMPa:30,rebarFyMPa:420,topCoverMm:25,
 designationBySupport:{'2':'D10A200','3':'D12A150'},
 continuityBySupport:{'2':true,'3':true},anchorageBySupport:{'2':true,'3':true}})
 assert.equal(complete.supports.length,2)
 assert.ok(complete.supports.every(x=>x.caseId&&x.comboId&&Number.isFinite(x.MuKnMPerM)))
 assert.ok(complete.supports.every(x=>x.status==='SECTION_SCREEN'))
 assert.ok(complete.supports[1].AsMm2M>complete.supports[0].AsMm2M)
 assert.ok(complete.supports.every(x=>x.ratio>=0))
 const mixed=compositeNegativeSupportChecks({envelope:E,profile,fcMPa:30,rebarFyMPa:420,topCoverMm:25,
 designationBySupport:{'2':'D10A200','3':'D12A150'},
 continuityBySupport:{'2':true,'3':true},anchorageBySupport:{'2':true,'3':false}})
 assert.equal(mixed.supports[1].status,'REVIEW_REQUIRED')
})
test('Service summary returns only screened governing ratio and never final approval',()=>{
 const r=compositeServiceFlexureSummary({envelope:E,geometry:geo,profile,method:'prequalified',input,
 topCoverMm:25,rebarFyMPa:420,
 designationBySupport:{'2':'D10A200','3':'D10A200'},
 continuityBySupport:{'2':true,'3':true},anchorageBySupport:{'2':true,'3':true}})
 assert.equal(r.canApproveFinalDeckDesign,false)
 assert.equal(r.comparisons.length,4)
 assert.ok(r.comparisons.filter(x=>x.status==='SECTION_SCREEN').length===2)
 assert.ok(Number.isFinite(r.governing.ratio))
})
test('SDI C-2017 f\'c cap 42 MPa, beta1 bounds and temperature steel minimum',async()=>{
 const {sdiBeta1,sdiStrengthFc}=await import('../lrfdResistanceFactors.js')
 const {sdiPrequalifiedPositiveMoment}=await import('../sdiCompositeMoment.js')
 const {sdiTemperatureSteelMm2M}=await import('../sdiServiceLimitStates.js')
 const {deckProfileDefaults:p,deckProfileGeometry}=await import('../deckProfileGeometry.js')
 const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`)
 near(sdiBeta1(4*6.894757),.85);near(sdiBeta1(6*6.894757),.75);near(sdiBeta1(8*6.894757),.65)
 for(let fc=20;fc<=80;fc++)assert.ok(sdiBeta1(fc)<=.85&&sdiBeta1(fc)>=.65)
 assert.equal(sdiStrengthFc(60),42)
 const at=fcMPa=>sdiPrequalifiedPositiveMoment(deckProfileGeometry(p),p,{K:1,FyMPa:350,fcMPa,
  qualifiedK:true,qualifiedProfile:true,sourceReference:'Test report'}).availableKnMPerM
 near(at(60),at(42));assert.ok(at(42)>at(30))
 near(sdiTemperatureSteelMm2M(110),82.5)      // 0.00075 * 1000 * 110
 near(sdiTemperatureSteelMm2M(50),59.27,.01)  // mesh floor governs
})
