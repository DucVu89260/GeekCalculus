import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {DECK_LRFD_METHOD,DECK_LRFD_NOTE,DECK_PHI,DECK_PHI_REFERENCES} from '../lrfdResistanceFactors.js'
import {qualifiedBareDeckFlexure} from '../stageStrengthChecks.js'
import {aisiG2UnstiffenedWebShear} from '../aisiDeckShear.js'
import {aciOneWayShear,aciPunchingShear} from '../sdiServiceLimitStates.js'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {sdiPrequalifiedPositiveMoment,sdiNegativeMomentTopRebar} from '../sdiCompositeMoment.js'
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t,`${a} vs ${b}`)
test('DeckSlab explicitly uses LRFD, with distinct strength versus serviceability actions',()=>{
 assert.equal(DECK_LRFD_METHOD,'LRFD')
 assert.match(DECK_LRFD_NOTE,/factored load effects Mu, Vu/)
 assert.match(DECK_LRFD_NOTE,/unfactored service loads/)
 const here=dirname(fileURLToPath(import.meta.url))
 const page=readFileSync(resolve(here,'../../components/DeckSlabView.vue'),'utf8')
 const panel=readFileSync(resolve(here,'../../components/DeckAutomaticResistancePanel.vue'),'utf8')
 assert.match(page,/Design Method · LRFD/)
 assert.match(page,/DECK_LRFD_NOTE/)
 assert.match(panel,/case-specific φ from Table G5-5/)
})
test('LRFD resistance factors have distinct qualified limit-state sources',()=>{
 assert.deepEqual(DECK_PHI,{aisiNonBoxFlexure:.90,aisiShearUnstiffened:.90,
   sdiPrequalifiedCompositeFlexure:.85,aciTensionControlledFlexure:.90,
   aciConcreteShear:.75})
 for(const key of Object.keys(DECK_PHI))assert.ok(DECK_PHI_REFERENCES[key])
 assert.ok(DECK_PHI_REFERENCES.aisiWebCrippling.includes('G5-5'))
})
test('AISI bending qualified effective width is reduced only once by phi 0.90',()=>{
 const x=qualifiedBareDeckFlexure({confirmed:true,sourceReference:'Manufacturer approved test / design table',
  FyMPa:300,effectiveSPositiveMm3PerM:20000,effectiveSNegativeMm3PerM:18000})
 assert.equal(x.status,'QUALIFIED_INPUT')
 near(x.positiveMomentKnMPerM,.9*300*20000/1e6)
 near(x.negativeMomentKnMPerM,.9*300*18000/1e6)
})
test('AISI S3-22 shear phi=0.90 only when B4 verified; otherwise no usable capacity',()=>{
 const a={webFlatMm:50,tMm:1,FyMPa:300,pitchMm:200,webAngleDeg:90,aisib4Verified:true}
 const x=aisiG2UnstiffenedWebShear(a)
 near(x.availableKnPerM,.90*x.nominalKnPerM)
 assert.equal(aisiG2UnstiffenedWebShear({...a,aisib4Verified:false}).availableKnPerM,null)
})
test('ACI one-way and punching phi=0.75, not ASD safety factors',()=>{
 const v=aciOneWayShear({fcMPa:30,sectionWidthMm:1000,depthMm:100,
  AsMm2M:400,VuKnPerM:20,solidConcreteWidthVerified:true})
 near(v.phi,.75)
 const p=aciPunchingShear({fcMPa:30,depthMm:100,perimeterMm:1800,vuKn:80,
  criticalPerimeterVerified:true,loadLocationVerified:true})
 near(p.phi,.75)
})
test('SDI prequalified positive phi=.85 and tension-controlled ACI negative phi=.90',()=>{
 const profile={...deckProfileDefaults},geometry=deckProfileGeometry(profile)
 const x=sdiPrequalifiedPositiveMoment(geometry,profile,{qualifiedK:true,
  qualifiedProfile:true,K:.8,FyMPa:275,fcMPa:30,
  sourceReference:'Manufacturer verified embossment qualification'})
 assert.equal(x.status,'QUALIFIED_PREQUALIFIED_SECTION')
 near(x.phi,.85)
 near(x.availableKnMPerM,.85*x.nominalKnMPerM)
 const neg=sdiNegativeMomentTopRebar(profile,{fcMPa:30,rebarFyMPa:420,
  barDiameterMm:10,barSpacingMm:200,topCoverMm:25,
  continuityVerified:true,developmentVerified:true})
 assert.equal(neg.status,'TENSION_CONTROLLED_FLEXURE')
 near(neg.phi,.90)
 near(neg.availableKnMPerM,.9*neg.nominalKnMPerM)
})
