import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults,deckProfileGeometry,designBaseThicknessMm} from '../deckProfileGeometry.js'
import {extendedDeckProperties} from '../extendedDeckProperties.js'
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`)
test('H50W1000 baseline 3 pitches, 50 mm deck depth, base steel thickness 1.11 mm',()=>{
 const p=deckProfileDefaults
 assert.equal(p.name,'H50W1000')
 near(p.pitchMm*3,1000)
 near(p.deckDepthMm,50)
 near(designBaseThicknessMm(p),1.11)
 const g=deckProfileGeometry(p)
 near(g.designThicknessMm,1.11)
 assert.ok(g.concrete.volumeM3M2>0)
})
test('coating deduction changes gross area linearly, keeps concrete geometry independent',()=>{
 const a=deckProfileGeometry({...deckProfileDefaults,coatingDeductionMm:.04})
 const b=deckProfileGeometry({...deckProfileDefaults,coatingDeductionMm:.14})
 near(b.gross.areaMm2M/a.gross.areaMm2M,1.01/1.11)
 near(a.concrete.volumeM3M2,b.concrete.volumeM3M2)
})
test('invalid coating deduction is rejected',()=>{
 assert.throws(()=>designBaseThicknessMm({...deckProfileDefaults,coatingDeductionMm:1.15}))
 assert.throws(()=>deckProfileGeometry({...deckProfileDefaults,coatingDeductionMm:-1}))
})
test('extended geometry: positive bending and torsion tensors, symmetric pitch Ixy=0',()=>{
 const g=deckProfileGeometry(deckProfileDefaults)
 const e=extendedDeckProperties(g,deckProfileDefaults)
 assert.ok(e.steelFlexure.plasticModulusGrossMm3M>0)
 assert.ok(e.steelFlexure.torsionJThinwallMm4M>0)
 assert.ok(e.pitchLocal.IyyMm4M>0 && e.pitchLocal.I2Mm4M>0)
 near(e.pitchLocal.IxyMm4M,0,1e-6)
 assert.ok(e.steelFlexure.plasticNeutralAxisMm>=0)
 assert.ok(e.steelFlexure.plasticNeutralAxisMm<=deckProfileDefaults.deckDepthMm)
 assert.equal(e.status.effectiveInertia,'REVIEW_REQUIRED')
 assert.equal(e.status.compositeShearBond,'REVIEW_REQUIRED')
})
test('gross Zx and J scale linearly and cubically with t in otherwise identical geometry',()=>{
 const a={...deckProfileDefaults,nominalThicknessMm:.84}
 const b={...deckProfileDefaults,nominalThicknessMm:1.64}
 const ga=deckProfileGeometry(a),gb=deckProfileGeometry(b)
 const ea=extendedDeckProperties(ga,a),eb=extendedDeckProperties(gb,b)
 near(eb.steelFlexure.plasticModulusGrossMm3M/ea.steelFlexure.plasticModulusGrossMm3M,2)
 near(eb.steelFlexure.torsionJThinwallMm4M/ea.steelFlexure.torsionJThinwallMm4M,8)
})
