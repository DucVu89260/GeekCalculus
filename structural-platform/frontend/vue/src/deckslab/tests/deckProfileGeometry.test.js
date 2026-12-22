import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {calculateDeckSlab} from '../calculateDeckSlab.js'
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`expected ${a} ≈ ${b}`)
test('profile geometry yields finite gross section, wet concrete volume and steel mass',()=>{
 const g=deckProfileGeometry(deckProfileDefaults)
 assert.ok(g.gross.areaMm2M>1000 && g.gross.inertiaCm4M>0)
 assert.ok(g.concrete.volumeFactor>0 && g.concrete.volumeFactor<1)
 approx(g.concrete.wetWeightKnM2,24*g.concrete.volumeM3M2)
 approx(g.steel.weightKnM2,g.steel.massKgM2*9.80665/1000)
 approx(g.gross.inertiaCm4M,g.gross.inertiaMm4M/1e4)
})
test('flat equivalent steel area scales linearly with thickness',()=>{
 const a=deckProfileGeometry({...deckProfileDefaults,nominalThicknessMm:.84})
 const b=deckProfileGeometry({...deckProfileDefaults,nominalThicknessMm:1.64})
 approx(b.gross.areaMm2M,2*a.gross.areaMm2M)
})
test('profile must reject invalid flats, slab depth and thickness',()=>{
 assert.throws(()=>deckProfileGeometry({...deckProfileDefaults,topFlatMm:250}),/Invalid deck geometry/)
 assert.throws(()=>deckProfileGeometry({...deckProfileDefaults,slabTotalDepthMm:30}),/Invalid deck geometry/)
 assert.throws(()=>deckProfileGeometry({...deckProfileDefaults,nominalThicknessMm:20}),/Invalid deck geometry/)
})
test('MEDL decomposition includes separate extra dead load without hiding deck steel weight',()=>{
 const g=deckProfileGeometry(deckProfileDefaults)
 const percent=.02,misc=(g.steel.weightKnM2+g.concrete.wetWeightKnM2)*percent
 const res=calculateDeckSlab({
   spanM:2.5,totalDepthMm:deckProfileDefaults.slabTotalDepthMm,deckDepthMm:deckProfileDefaults.deckDepthMm,
   concreteUnitWeight:deckProfileDefaults.concreteUnitWeightKnM3,
   concreteVolumeFactor:g.concrete.volumeFactor,deckWeight:g.steel.weightKnM2,additionalDead:misc,
   constructionLive:1,pointConstruction:0,superimposedDead:1,serviceLive:3,method:'LRFD',
 })
 approx(res.construction.deadLoad,(g.steel.weightKnM2+g.concrete.wetWeightKnM2)*(1+percent))
 approx(res.service.dead,res.construction.deadLoad+1)
 assert.equal(res.overall,'REVIEW_REQUIRED')
})
