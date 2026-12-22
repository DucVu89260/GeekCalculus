import test from 'node:test'
import assert from 'node:assert/strict'
import { crackedSteelTransformedSlabSection } from '../crackedCompositeSection.js'

const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}, tolerance ${tol}`)

// Published engineering example: Seattle Municipal Tower structural calculation
// W2-36 FormLok, slab h=4 in, cover=2 in, A_s=.557 in²/ft,
// d_c=2.97 in, E_s=29500 ksi, E_c=3644 ksi, I_sf=.434 in⁴/ft.
// Source https://govtribe.com/file/government-file/smt-44-50-spu-ti-schedule-3-calculation-package-final-dot-pdf-1
test('SDI C-2017 Appendix 5: independent Seattle W2 cracked NA and Icr',()=>{
 const r=crackedSteelTransformedSlabSection({
  steelAreaPerWidth:.557,fullSteelInertiaPerWidth:.434,
  stripWidth:12,deckCentroidDepth:2.97,concreteCover:2,
  steelModulus:29500,concreteModulus:3644
 })
 assert.equal(r.status,'COMPUTED')
 near(r.modularRatio,8.0955,.002)
 near(r.neutralAxisFromTop,1.16,.01) // source rounded to 2 decimals
 near(r.crackedInertiaTransformedToSteel,3.03,.02) // source rounded
})
test('NA outside topping explicitly refuses thin top-rectangle method',()=>{
 const r=crackedSteelTransformedSlabSection({
  steelAreaPerWidth:.557,fullSteelInertiaPerWidth:.434,
  stripWidth:12,deckCentroidDepth:2.97,concreteCover:.5,
  steelModulus:29500,concreteModulus:3644
 })
 assert.equal(r.status,'OUTSIDE_TOPPING')
})
test('invalid geometry and materials cannot silently pass',()=>{
 assert.throws(()=>crackedSteelTransformedSlabSection({
  steelAreaPerWidth:.557,fullSteelInertiaPerWidth:.434,
  stripWidth:12,deckCentroidDepth:2.97,concreteCover:2,
  steelModulus:29500,concreteModulus:0
 }))
})
// Values from SDI FDDM2 Table 1, bare deck properties and available strength.
// Crucial: S_p, S_n are *effective* design properties and cannot be reconstructed
// by multiplying gross thin-wall S_top/S_bottom by a guessed factor.
const FDDM2=[
 {id:'1.5x6/20',Sp:.2098,Sn:.2244,ASDplus:5025,ASDminus:5375,LRFDplus:7553,LRFDminus:8078},
 {id:'2x12/20',Sp:.3246,Sn:.3295,ASDplus:7775,ASDminus:7892,LRFDplus:11686,LRFDminus:11862},
 {id:'3x12/20',Sp:.5246,Sn:.5734,ASDplus:12565,ASDminus:13734,LRFDplus:18886,LRFDminus:20642},
]
test('SDI FDDM2 Table 1: effective Sp/Sn predict independent ASD/LRFD flexural strengths',()=>{
 for(const item of FDDM2) {
  const FyPsi=40000,phi=.90,omega=1.67
  // Each reference S is in in³/ft. Strength = S * Fy, in-lb/ft.
  near(item.Sp*FyPsi/omega,item.ASDplus,1)
  near(item.Sn*FyPsi/omega,item.ASDminus,1)
  near(item.Sp*FyPsi*phi,item.LRFDplus,1)
  near(item.Sn*FyPsi*phi,item.LRFDminus,1)
 }
})
test('positive/negative effective section properties must remain separate',()=>{
 for(const r of FDDM2) assert.notEqual(r.Sp,r.Sn)
})
