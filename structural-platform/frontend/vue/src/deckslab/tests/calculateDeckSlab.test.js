import test from 'node:test'
import assert from 'node:assert/strict'
import {calculateDeckSlab} from '../calculateDeckSlab.js'
const base={
 spanM:2.5,totalDepthMm:130,deckDepthMm:50,
 concreteUnitWeight:24,concreteVolumeFactor:.88,deckWeight:.12,
 constructionLive:1,pointConstruction:2.2,superimposedDead:1,serviceLive:3,
 deckModulusMpa:203000,deckInertiaCm4:100,
 deckMomentCapacity:100,deckShearCapacity:100,
 slabMomentCapacity:100,slabShearCapacity:100,
 slabEffectiveModulusMpa:25000,slabEffectiveInertiaCm4:1000,
 serviceLiveDeflectionRatio:360,method:'LRFD'
}
test('construction concrete volume load and independent live alternatives',()=>{
 const r=calculateDeckSlab(base)
 assert.ok(Math.abs(r.construction.concreteWeight-(24*.13*.88))<1e-9)
 const d=1.6*r.construction.concreteWeight+1.2*.12
 assert.ok(Math.abs(r.construction.uniform.q-(d+1.4))<1e-9)
 assert.ok(Math.abs(r.construction.concentrated.M-(d*2.5**2/8+1.4*2.2*2.5/4))<1e-9)
 assert.equal(r.construction.deflectionLimitMm,Math.min(2500/180,19))
})
test('service uses separate LRFD demands',()=>{
 const r=calculateDeckSlab(base),q=1.2*(r.construction.concreteWeight+.12+1)+1.6*3
 assert.ok(Math.abs(r.service.q-q)<1e-9)
 assert.ok(Math.abs(r.service.M-q*2.5**2/8)<1e-9)
})
test('missing manufacturer resistance must not pass',()=>{
 const r=calculateDeckSlab({...base,deckMomentCapacity:null,slabMomentCapacity:null})
 assert.equal(r.construction.bending.status,'REVIEW_REQUIRED')
 assert.equal(r.service.bending.status,'REVIEW_REQUIRED')
 assert.equal(r.overall,'REVIEW_REQUIRED')
})
test('insufficient resistance yields FAIL',()=>{
 const r=calculateDeckSlab({...base,slabMomentCapacity:0.01})
 assert.equal(r.service.bending.status,'FAIL')
 assert.equal(r.overall,'FAIL')
})
test('reject invalid geometry and negative loads',()=>{
 assert.throws(()=>calculateDeckSlab({...base,totalDepthMm:30}),/Invalid geometry/)
 assert.throws(()=>calculateDeckSlab({...base,serviceLive:-1}),/Negative load/)
})
test('ASD is unfactored and remains less than LRFD for positive loads',()=>{
 const a=calculateDeckSlab({...base,method:'ASD'}),l=calculateDeckSlab(base)
 assert.ok(a.service.M<l.service.M)
 assert.ok(a.construction.uniform.M<l.construction.uniform.M)
})
