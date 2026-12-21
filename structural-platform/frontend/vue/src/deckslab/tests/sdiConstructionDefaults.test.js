import test from 'node:test'
import assert from 'node:assert/strict'
import { SDI_CONSTRUCTION_DEFAULTS as d, SDI_CONSTRUCTION_SOURCE } from '../sdiConstructionDefaults.js'
const close=(x,y)=>assert.ok(Math.abs(x-y)<=0.002,`Expected ${x} ~ ${y}`)
test('SDI construction default: 20 psf when placing wet concrete',()=>{
  close(d.wetConcreteUniformKnM2,20*0.04788025898)
})
test('SDI construction default: 50 psf on bare deck prior to concrete',()=>{
  close(d.bareDeckUniformKnM2,50*0.04788025898)
})
test('SDI worker concentrated construction action: 150 lb/ft width, on one metre strip',()=>{
  close(d.workerPointKnPerMeterStrip,150*4.448221615/1000*(1/0.3048))
})
test('SDI optional heavy reference: 75 psf',()=>{
  close(d.heavyUniformReferenceKnM2,75*0.04788025898)
  assert.match(SDI_CONSTRUCTION_SOURCE,/FDDM2/)
})
