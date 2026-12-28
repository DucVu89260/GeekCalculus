import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {ASC_K_REFERENCE_PROFILES,K_REFERENCE_SOURCE,K_REFERENCE_VALID_THROUGH,
 trial150mmKReference,kipInPerFtToKnMPerM,matchesPublishedReferenceName} from '../qualifiedKReferenceFixtures.js'
import {deckProfileDefaults} from '../deckProfileGeometry.js'
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} !== ${b}`)
test('ASC ER-329 names and Type 1/Type 2 K=1 are independently sourced, never generic H50W1000',()=>{
 assert.deepEqual(ASC_K_REFERENCE_PROFILES.map(x=>[x.name,x.embossmentType,x.K]),[
  ['2WH-36','Type 1',1],['3WxH-36','Type 2',1],
  ['BH-36','Type 1',1],['NH-32','Type 2',1]])
 assert.match(K_REFERENCE_SOURCE,/ER_0329\.pdf/)
 assert.equal(K_REFERENCE_VALID_THROUGH,'2026-02-28')
 assert.equal(ASC_K_REFERENCE_PROFILES.some(r=>matchesPublishedReferenceName(deckProfileDefaults,r)),false)
})
test('EXACT 150mm slab trial computes topping for each catalogued profile without qualified strength',()=>{
 const m=Object.fromEntries(ASC_K_REFERENCE_PROFILES.map(r=>[r.name,trial150mmKReference(r)]))
 approx(m['2WH-36'].toppingMm,150-53.975)
 approx(m['3WxH-36'].toppingMm,73.8)
 approx(m['BH-36'].toppingMm,111.9)
 approx(m['NH-32'].toppingMm,73.8)
 assert.ok(Object.values(m).every(x=>x.status==='REFERENCE_GEOMETRY_ONLY'))
 assert.ok(Object.values(m).every(x=>!x.canPopulateCapacity&&!x.canVerifyCurrentProfile))
 assert.ok(Object.values(m).every(x=>x.slabDepthMm===150))
})
test('independent ASC published 6-inch 20ga strengths converted exactly, not mislabeled 150mm',()=>{
 const a=trial150mmKReference(ASC_K_REFERENCE_PROFILES[0])
 const b=trial150mmKReference(ASC_K_REFERENCE_PROFILES[2])
 approx(a.reference6in.publishedPhiMnKnMPerM,82.7*.1129848290276167/.3048)
 approx(b.reference6in.publishedPhiMnKnMPerM,78.1*.1129848290276167/.3048)
 approx(kipInPerFtToKnMPerM(82.7),30.65566063,1e-6)
 assert.equal(a.slabDepthMm,150)
 assert.equal(a.reference6in.slabDepthMm,152.4)
 assert.equal(a.reference6in.gauge,20)
 assert.equal(b.reference6in.gauge,20)
 approx(a.reference6in.baseSteelThicknessMm,.0359*25.4)
})
test('nonqualifying topping or missing profile inputs are refused',()=>{
 assert.equal(trial150mmKReference(ASC_K_REFERENCE_PROFILES[1],{slabDepthMm:120}).status,'TOPPING_NOT_APPLICABLE')
 assert.equal(trial150mmKReference(null).status,'INVALID_INPUT')
})
test('K table is on Service stage and reference selection does not certify current profile',()=>{
 const dir=resolve(dirname(fileURLToPath(import.meta.url)),'../../components')
 const ui=readFileSync(resolve(dir,'DeckAutomaticResistancePanel.vue'),'utf8')
 const table=readFileSync(resolve(dir,'DeckQualifiedKReferenceTable.vue'),'utf8')
 assert.match(ui,/<DeckQualifiedKReferenceTable v-if="!construction"/)
 assert.match(ui,/form\.qualifiedK=false/)
 assert.match(ui,/form\.qualifiedProfile=false/)
 assert.match(table,/Use reference K/)
 assert.match(table,/:selectedReferenceId===r.id/)
 assert.match(table,/@update:model-value="slabDepth=\$event"/)
 assert.match(table,/Trial topping/)
 assert.match(table,/152\.400 mm \(6 in\)/)
 assert.match(table,/validity ended/)
})
