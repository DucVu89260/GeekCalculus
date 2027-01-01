import test from 'node:test'
import assert from 'node:assert/strict'
import {deckProfileDefaults} from '../deckProfileGeometry.js'
import {applyDeckProfile} from '../deckProfileLibrary.js'
import {embossmentPreset,webFlatWidthMm} from '../sdiEmbossmentFactor.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {example} from './deckCompleteChecks.test.js'

/**
 * [demand, capacity] from a separate script that shares no code with the app:
 * three-moment equation, own effective-width iteration and slice integration,
 * code equations typed again from AISI S100-16, SDI C-2017 and ACI 318-19.
 * Six 2.25 m spans, nominal deck 1.15 mm, slab depth of the defaults, supports 150 mm.
 */
const REFERENCE={
 TL_H50W1000:{C1:[4.0975,5.91761],C2:[4.04916,5.18486],C3:[10.51405,56.03338],C4:[8.42635,13.74005],C5:[18.32067,38.92832],C6:[.79848,1],C7:[.8913,1],C8:[5.67959,11.66667],
  S1:[4.47903,34.18619],S3:[5.72743,17.07896],S4:[13.85892,115.71062],S5:[.15385,6.25],S6:[.25718,9.375],S11:[4.47903,43.48429]},
 GB_H75W870:{C1:[3.83616,10.7952],C2:[3.73697,7.18044],C3:[9.79877,77.71572],C4:[7.90881,16.16921],C5:[16.91164,47.74534],C6:[.53209,1],C7:[.62019,1],C8:[2.3676,11.66667],
  S1:[4.33012,31.55145],S3:[5.52389,16.99737],S4:[13.34081,109.92634],S5:[.16414,6.25],S6:[.27438,9.375],S11:[4.33012,42.42594]},
}
const run=(id,service={})=>{
 const profile={...applyDeckProfile({...deckProfileDefaults,shearStudMaterialCode:'AWS_TYPE_B',shearStudSpacingMm:500},id),nominalThicknessMm:1.15}
 const input=example({spansM:Array(6).fill(2.25),profile,service:{kMethod:'embossment',...embossmentPreset(profile.deckDepthMm),...service}})
 return {input,rows:Object.fromEntries(deckCompleteChecks(input).rows.map(r=>[r.id,r]))}
}
for(const [id,reference] of Object.entries(REFERENCE))test(`${id}: demand and capacity match the independent calculation`,()=>{
 const {rows}=run(id)
 for(const [key,[demand,capacity]] of Object.entries(reference)){
  assert.ok(Math.abs(rows[key].demand/demand-1)<2e-3,`${key} demand ${rows[key].demand} != ${demand}`)
  assert.ok(Math.abs(rows[key].capacity/capacity-1)<2e-3,`${key} capacity ${rows[key].capacity} != ${capacity}`)
 }
})
test('wet concrete weight equals slab area less the deck void',()=>{
 for(const id of Object.keys(REFERENCE)){
  const {input:{profile:p,geometry}}=run(id),{pitchMm:s,topFlatMm:wt,bottomFlatMm:wb}=p
  // Concrete ends at the deck; stiffeners change the void by less than 1 %.
  const plain=p.slabTotalDepthMm-p.deckDepthMm+p.deckDepthMm*(wb+s-wt)/2/s
  assert.ok(Math.abs(geometry.concrete.volumeM3M2*1000/plain-1)<.01,`${id}: ${geometry.concrete.volumeM3M2*1000} vs ${plain}`)
 }
})
test('web shear and web crippling use the flat web between the bends',()=>{
 const {input,rows}=run('TL_H50W1000'),flat=webFlatWidthMm(input.profile,input.geometry)
 assert.ok(flat<input.geometry.webLengthMm)
 for(const k of ['C3','C4','C5'])assert.equal(rows[k].data.webMm,flat)
})
test('top bar spacing is limited by crack control, ACI 318-19 Table 24.3.2',()=>{
 // fy = 500: fs = 333.3 MPa, 380*0.84-2.5*25 = 256.7 and 300*0.84 = 252 mm.
 const {rows:{S8}}=run('TL_H50W1000',{topBarDiameterMm:16,topBarSpacingMm:300,rebarFyMPa:500})
 assert.ok(Math.abs(S8.data.sMax-252)<.01);assert.equal(S8.status,'NG');assert.ok(Math.abs(S8.ratio-300/252)<1e-4)
 // Thick cover makes the first expression govern: 380*280/280-2.5*50 = 255 mm.
 assert.ok(Math.abs(run('TL_H50W1000',{rebarFyMPa:420,topCoverMm:50}).rows.S8.data.sMax-255)<.01)
})
