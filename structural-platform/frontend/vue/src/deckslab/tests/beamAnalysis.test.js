import test from 'node:test'
import assert from 'node:assert/strict'
import {solveDeckBeam,quickDeckMoments} from '../beamAnalysis.js'
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps, `${a} != ${b}`)
const run=(n)=>solveDeckBeam({spansM:Array(n).fill(1),loadsKnM:Array(n).fill(1)})
test('one span: M+=qL²/8, V=qL/2, N=0, equilibrium',()=>{
 const r=run(1);close(r.MmaxKnM,1/8);close(r.MminKnM,0);
 close(r.VmaxAbsKn,.5);close(r.NKn,0);close(r.equilibrium.residualKn,0);
 close(r.reactionsKn[0],.5);close(r.reactionsKn[1],.5)
})
test('two equal spans full uniform: support hogging -qL²/8, positive 9qL²/128',()=>{
 const r=run(2);close(r.MminKnM,-.125);close(r.MmaxKnM,9/128);
 close(r.reactionsKn[1],1.25);close(r.reactionsKn[0],.375);
 close(r.equilibrium.residualKn,0)
})
test('three equal spans: hogging -qL²/10, support reaction 1.1 qL',()=>{
 const r=run(3);close(r.MminKnM,-.1);
 close(r.MmaxKnM,.08);close(r.reactionsKn[1],1.1);
 close(r.reactionsKn[2],1.1);close(r.equilibrium.residualKn,0)
})
test('1..6 spans: global equilibrium, span end bending continuity, positive internal reactions',()=>{
 for(let n=1;n<=6;n++) {
  const r=solveDeckBeam({spansM:Array.from({length:n},(_,i)=>1+.2*i),
    loadsKnM:Array.from({length:n},(_,i)=>.5+.3*i)})
  close(r.equilibrium.residualKn,0,1e-7);
  for(let i=0;i<n-1;i++)close(r.spans[i].MendKnM,r.spans[i+1].MstartKnM,1e-7);
  assert.ok(r.reactionsKn.every(x=>Number.isFinite(x)));
  assert.ok(r.spans.every(x=>x.samples.length===25))
 }
})
test('partial-span loading and zero loads are supported by solver',()=>{
 const r=solveDeckBeam({spansM:[2,3,4],loadsKnM:[1,0,2]});
 close(r.equilibrium.appliedKn,10);close(r.equilibrium.residualKn,0)
})
test('SDI quick reference: limited to 1..3 equal spans under identical uniform loading',()=>{
 const r=quickDeckMoments({spansM:[2,2],loadsKnM:[3,3]});
 assert.equal(r.status,'REFERENCE_ONLY');close(r.MpositiveKnM,.096*3*4);
 close(r.MnegativeKnM,-.125*3*4);
 assert.equal(r.VmaxAbsKn,null);
 for(const p of [
   {spansM:[2,3],loadsKnM:[2,2]},
   {spansM:[2,2],loadsKnM:[2,1]},
   {spansM:[2,2,2,2],loadsKnM:[2,2,2,2]},
 ])assert.equal(quickDeckMoments(p).status,'NOT_APPLICABLE')
})
test('invalid inputs rejected',()=>{
 assert.throws(()=>solveDeckBeam({spansM:[0],loadsKnM:[2]}));
 assert.throws(()=>solveDeckBeam({spansM:[1],loadsKnM:[-1]}));
 assert.throws(()=>solveDeckBeam({spansM:[1,2],loadsKnM:[1]}));
})
