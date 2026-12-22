import test from 'node:test'
import assert from 'node:assert/strict'
import { solveDeckBeam } from '../beamAnalysis.js'
import { beamForceExtrema } from '../beamForceExtrema.js'
const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`)
test('simple span extrema have analytic locations, max and min',()=>{
 const a=beamForceExtrema(solveDeckBeam({spansM:[4],loadsKnM:[2]}))
 near(a.Mmax.value,4);near(a.Mmax.globalXM,2);
 near(a.Mmin.value,0);
 near(a.Vmax.value,4);near(a.Vmax.globalXM,0);
 near(a.Vmin.value,-4);near(a.Vmin.globalXM,4);
 near(a.Vabs.value,4)
})
test('2 equal spans: negative support moment, shear extrema on opposite support sides',()=>{
 const result=solveDeckBeam({spansM:[3,3],loadsKnM:[2,2]})
 const a=beamForceExtrema(result)
 near(a.Mmin.value,-2*9/8)
 near(a.Mmin.globalXM,3)
 near(a.Mmax.value,2*9*9/128)
 assert.ok(a.Vmax.value>0 && a.Vmin.value<0)
 assert.ok(a.Vmax.globalXM>=0 && a.Vmax.globalXM<=6)
 assert.ok(a.Vmin.globalXM>=0 && a.Vmin.globalXM<=6)
})
test('1–6 spans and nonuniform loads: extrema bound exact force at all stations',()=>{
 for(let n=1;n<=6;n++){
  const spans=Array.from({length:n},(_,i)=>2+i*.31)
  const loads=Array.from({length:n},(_,i)=>i%3===2?0:1.5+.2*i)
  const result=solveDeckBeam({spansM:spans,loadsKnM:loads})
  const a=beamForceExtrema(result)
  let start=0
  result.spans.forEach(s=>{
    for(let j=0;j<=100;j++){
      const x=s.lengthM*j/100
      const M=s.MstartKnM+s.VstartKn*x-s.uniformLoadKnM*x*x/2
      const V=s.VstartKn-s.uniformLoadKnM*x
      assert.ok(M<=a.Mmax.value+1e-8 && M>=a.Mmin.value-1e-8)
      assert.ok(V<=a.Vmax.value+1e-8 && V>=a.Vmin.value-1e-8)
    }
    start+=s.lengthM
  })
 })
})
test('zero load extrema all zero',()=>{
 const a=beamForceExtrema(solveDeckBeam({spansM:[2,3],loadsKnM:[0,0]}))
 for(const key of ['Mmax','Mmin','Vmax','Vmin','Vabs'])near(a[key].value,0)
})
