import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {aisiDeckEffectivePair} from '../aisiDeckEffectiveWidth.js'
import {constructionResistanceCandidates,deckWebSpacingAtHoggingSupport} from '../constructionResistanceCandidates.js'
const dir=dirname(fileURLToPath(import.meta.url))
const source=path=>readFileSync(resolve(dir,'../../components/'+path),'utf8')
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`)
test('steel deck and shear stud inputs are owned once by Section 01 profile',()=>{
 const panel=source('DeckProfilePanel.vue')
 const verify=source('DeckAutomaticResistancePanel.vue')
 for(const field of ['insideRadiusMm','fastenerSpacingMm','deckFastenedToSupport','fasteningConnectionVerified',
   'shearStudDiameterMm','shearStudHeightMm','shearStudSpacingMm']){
  assert.ok(Object.hasOwn(deckProfileDefaults,field))
  assert.ok(panel.includes(field))
 }
 assert.match(panel,/Shear Studs · Geometry/)
 assert.match(panel,/type==='checkbox'\?Boolean\(value\)/)
 assert.doesNotMatch(verify,/v-model="form\.fastened"/)
 assert.doesNotMatch(verify,/v-model="form\.connectionVerified"/)
 assert.doesNotMatch(verify,/@input="num\('insideRadiusMm'/)
 assert.doesNotMatch(verify,/@input="num\('fastenerSpacingMm'/)
 assert.match(verify,/props\.profile\.insideRadiusMm/)
 assert.match(verify,/props\.profile\.fasteningConnectionVerified/)
})
test('EWM local nominal moment is Fy × effective S, not envelope Mu or Vu',()=>{
 const profile={...deckProfileDefaults,steelFyMPa:355}
 const geo=deckProfileGeometry(profile)
 const ewm=aisiDeckEffectivePair(geo,profile,{FyMPa:355,EMPa:profile.steelModulusMpa,nu:profile.steelPoissonRatio})
 const r=constructionResistanceCandidates(profile,ewm,null)
 assert.equal(r.status,'PRELIMINARY_LOCAL_ONLY')
 close(r.nominalMinusKnMPerM,355*ewm.negative.effectiveSectionModulusMm3M/1e6)
 close(r.localPhiMinusKnMPerM,.9*r.nominalMinusKnMPerM)
 close(r.nominalPlusKnMPerM,355*ewm.positive.effectiveSectionModulusMm3M/1e6)
 assert.equal(r.qualifiedG2ShearKnPerM,null)
})
test('verified shear candidate only comes from qualified G2 solver',()=>{
 const p={...deckProfileDefaults},g=deckProfileGeometry(p)
 const s=aisiDeckEffectivePair(g,p,{FyMPa:p.steelFyMPa})
 assert.equal(constructionResistanceCandidates(p,s,{status:'REVIEW_REQUIRED',availableKnPerM:100}).qualifiedG2ShearKnPerM,null)
 close(constructionResistanceCandidates(p,s,{status:'QUALIFIED_G2_SCREEN',availableKnPerM:12.7}).qualifiedG2ShearKnPerM,12.7)
})
test('H3 compression web spacing derives from steel deck bottom flat and invalid profile is gated',()=>{
 const r=deckWebSpacingAtHoggingSupport(deckProfileDefaults)
 assert.equal(r.status,'GEOMETRIC_ESTIMATE')
 close(r.spacingMm,deckProfileDefaults.bottomFlatMm)
 assert.equal(r.below254Mm,true)
 assert.equal(deckWebSpacingAtHoggingSupport({pitchMm:200,bottomFlatMm:150,topFlatMm:70}).status,'INVALID_GEOMETRY')
 const ui=source('DeckAutomaticResistancePanel.vue')
 assert.match(ui,/adjacentWebSpacingMm:webSpacing\.value\.spacingMm/)
 assert.match(ui,/nominalLocalMomentKnMPerM:qualifiedLocalMoment\.value/)
 assert.doesNotMatch(ui,/@input="num\('adjacentWebSpacingMm'/)
 assert.doesNotMatch(ui,/@input="num\('nominalLocalMoment'/)
 assert.match(ui,/capacities.*NOT Mu\/Vu/s)
})
