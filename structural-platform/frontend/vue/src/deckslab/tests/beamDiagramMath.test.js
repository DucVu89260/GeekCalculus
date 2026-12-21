import test from 'node:test'
import assert from 'node:assert/strict'
import {solveDeckBeam} from '../beamAnalysis.js'
import {sampleBeamDiagrams,sectionAtGlobalX} from '../beamDiagramMath.js'
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`expected ${a} ≈ ${b}`)
test('exact M/V values at arbitrary locations on simple beam',()=>{
 const r=solveDeckBeam({spansM:[4],loadsKnM:[2]})
 const at=sectionAtGlobalX(r,1.234)
 close(at.MKnM,4*1.234-1.234**2)
 close(at.VKn,4-2*1.234)
 close(at.NKn,0)
 close(sectionAtGlobalX(r,2).MKnM,4)
 close(sectionAtGlobalX(r,0).VKn,4)
 close(sectionAtGlobalX(r,4).VKn,-4)
})
test('support continuity of bending and jump of shear for two-span beam',()=>{
 const r=solveDeckBeam({spansM:[3,3],loadsKnM:[2,2]})
 const left=sectionAtGlobalX(r,3,'left'),right=sectionAtGlobalX(r,3,'right')
 close(left.MKnM,right.MKnM)
 close(left.VKn-right.VKn,-r.reactionsKn[1])
 assert.equal(left.spanNumber,1)
 assert.equal(right.spanNumber,2)
 close(left.shearOther,right.VKn)
 close(right.shearOther,left.VKn)
})
test('diagram data samples each span without artificially joining shear across a support',()=>{
 const r=solveDeckBeam({spansM:[2,3,4],loadsKnM:[2,1,4]})
 const plot=sampleBeamDiagrams(r,60)
 assert.equal(plot.spans.length,3)
 assert.equal(plot.spans[0].points.length,61)
 close(plot.spans[0].points.at(-1).xM,plot.spans[1].points[0].xM)
 const Mleft=plot.spans[0].points.at(-1).MKnM
 const Mright=plot.spans[1].points[0].MKnM
 close(Mleft,Mright)
 assert.ok(Math.abs(plot.spans[0].points.at(-1).VKn-plot.spans[1].points[0].VKn)>1e-6)
 close(plot.totalLengthM,9)
})
test('one to six spans lookup stays finite and matches solver end values',()=>{
 for(let n=1;n<=6;n++){
  const lengths=Array.from({length:n},(_,i)=>2+i*.35)
  const loads=Array.from({length:n},(_,i)=>1+i*.2)
  const r=solveDeckBeam({spansM:lengths,loadsKnM:loads})
  let x=0
  r.spans.forEach((s)=>{
   close(sectionAtGlobalX(r,x,'right').MKnM,s.MstartKnM)
   x+=s.lengthM
   close(sectionAtGlobalX(r,x,'left').MKnM,s.MendKnM)
  })
 }
})
test('invalid station, invalid chart density rejected',()=>{
 const r=solveDeckBeam({spansM:[2],loadsKnM:[2]})
 assert.throws(()=>sectionAtGlobalX(r,-.1))
 assert.throws(()=>sectionAtGlobalX(r,2.1))
 assert.throws(()=>sampleBeamDiagrams(r,1))
})
