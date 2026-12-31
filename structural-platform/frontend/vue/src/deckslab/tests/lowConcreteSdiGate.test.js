import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {sdiPrequalifiedPositiveMoment} from '../sdiCompositeMoment.js'
import {compositePositiveStrength} from '../compositeServiceDesign.js'
const p={...deckProfileDefaults},g=deckProfileGeometry(p)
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
