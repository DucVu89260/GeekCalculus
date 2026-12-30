import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {aisiDeckEffectivePair} from '../aisiDeckEffectiveWidth.js'
const dir=dirname(fileURLToPath(import.meta.url))
const source=path=>readFileSync(resolve(dir,'../../components/'+path),'utf8')
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`)
test('steel deck and shear stud inputs are owned once by Section 01 profile',()=>{
 const panel=source('DeckProfilePanel.vue')
 const verify=source('DeckAutomaticResistancePanel.vue')
 for(const field of ['insideRadiusMm','fastenerSpacingMm','deckFastenedToSupport',
   'shearStudDiameterMm','shearStudHeightMm','shearStudSpacingMm']){
  assert.ok(Object.hasOwn(deckProfileDefaults,field))
  assert.ok(panel.includes(field))
 }
 assert.match(panel,/Shear Studs ·/)
 assert.match(panel,/type==='checkbox'\?Boolean\(value\)/)
 assert.doesNotMatch(verify,/v-model="form\.fastened"/)
 assert.doesNotMatch(verify,/v-model="form\.connectionVerified"/)
 assert.doesNotMatch(verify,/@input="num\('insideRadiusMm'/)
 assert.doesNotMatch(verify,/@input="num\('fastenerSpacingMm'/)
 assert.match(verify,/profile\.insideRadiusMm/)
})
test('EWM strength is phi x Fy x effective S, not the envelope Mu',()=>{
 const profile={...deckProfileDefaults,steelFyMPa:355}
 const ewm=aisiDeckEffectivePair(deckProfileGeometry(profile),profile,{FyMPa:355,EMPa:profile.steelModulusMpa,nu:profile.steelPoissonRatio})
 for(const side of ['positive','negative'])close(ewm[side].phiMlocalKnMPerM,.9*355*ewm[side].effectiveSectionModulusMm3M/1e6)
})
test('the design panel shows the shared calculation and has no code-check confirmations',()=>{
 const ui=source('DeckAutomaticResistancePanel.vue')
 assert.match(ui,/props\.calculation\?\.\[props\.stage\]/)
 assert.doesNotMatch(ui,/globalFlexureVerified|distortionalVerified|aisiB4Verified|interiorCompressionFlangeBraced|REVIEW_REQUIRED/)
})
