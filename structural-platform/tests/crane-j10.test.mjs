import test from 'node:test'
import assert from 'node:assert/strict'
import { webLocalYieldingJ102 as check } from '../frontend/vue/src/components/crane-j10.mjs'

// Independent arithmetic benchmarks from AISC 360-10 §J10.2, Eq. J10-2/J10-3.
// Fy=345MPa, tw=8mm, k=16mm, lb=100mm => Rn=496.8kN / 386.4kN.
const base = { fywMpa:345, twMm:8, kMm:16, bearingMm:100, depthMm:600, requiredKn:150 }
test('J10-2 > d: ASD nominal and available strength', () => {
  const v=check({...base,endDistanceMm:601,method:'ASD'})
  assert.equal(v.equation,'J10-2')
  assert.ok(Math.abs(v.nominalKn-496.8)<1e-10)
  assert.ok(Math.abs(v.availableKn-331.2)<1e-10)
  assert.ok(Math.abs(v.utilization-150/331.2)<1e-10)
})
test('J10-3 <= d: LRFD phi=1.00', () => {
  const v=check({...base,endDistanceMm:600,method:'LRFD'})
  assert.equal(v.equation,'J10-3')
  assert.ok(Math.abs(v.nominalKn-386.4)<1e-10)
  assert.equal(v.availableKn,v.nominalKn)
})
test('At d the end branch applies; just above d interior applies',()=>{
  assert.equal(check({...base,endDistanceMm:600,method:'ASD'}).equation,'J10-3')
  assert.equal(check({...base,endDistanceMm:600.001,method:'ASD'}).equation,'J10-2')
})
test('End bearing length must be at least k',()=>{
  assert.throws(()=>check({...base,bearingMm:10,endDistanceMm:20,method:'ASD'}),RangeError)
})
test('Invalid method / nonfinite input rejected',()=>{
  assert.throws(()=>check({...base,endDistanceMm:1000,method:'unknown'}),RangeError)
  assert.throws(()=>check({...base,endDistanceMm:1000,method:'ASD',kMm:NaN}),RangeError)
  assert.throws(()=>check({...base,endDistanceMm:-1,method:'ASD'}),RangeError)
})
test('ASD and LRFD resistances retain independent force requirements',()=>{
  const asd=check({...base,endDistanceMm:700,method:'ASD'})
  const lrfd=check({...base,endDistanceMm:700,method:'LRFD',requiredKn:220})
  assert.ok(Math.abs(lrfd.availableKn/asd.availableKn-1.5)<1e-10)
  assert.ok(Math.abs(lrfd.utilization-220/lrfd.availableKn)<1e-10)
})
