import test from 'node:test'
import assert from 'node:assert/strict'
import {solveDeckBeam,quickDeckMoments} from '../beamAnalysis.js'
import {ASCE_EXAMPLE,FDDM2_REFERENCES,EXACT_EQUAL_SPAN_HOGGING_COEFFICIENTS} from '../benchmarkReferences.js'

const close=(actual,expected,tol=1e-8)=>
  assert.ok(Math.abs(actual-expected)<=tol,`actual ${actual} differs from reference ${expected}`)
const beam=(lengths,loads)=>solveDeckBeam({spansM:lengths,loadsKnM:loads})

test('ASCE7-16 numeric floor slab scenario: 1.2D + 1.6L, 1m strip',()=>{
  const e=ASCE_EXAMPLE
  const w=e.loadFactors.dead*e.deadKnM2+e.loadFactors.live*e.liveKnM2
  close(w*e.stripWidthM,e.wUltimateKnM)
  const r=beam(e.spansM,[w])
  close(r.MmaxKnM,e.expectedMplusKnM)
  close(r.MminKnM,0)
  close(r.VmaxAbsKn,e.expectedShearKn)
  r.reactionsKn.forEach((v,i)=>close(v,e.expectedSupportReactionsKn[i]))
  close(r.equilibrium.residualKn,0)
  close(r.NKn,0)
})

test('1–6 equal spans, uniform gravity: independently derived three-moment support values',()=>{
  for(let count=1;count<=6;count++){
    const q=2.3,L=3.2,scale=q*L*L
    const r=beam(Array(count).fill(L),Array(count).fill(q))
    const expected=[0,...EXACT_EQUAL_SPAN_HOGGING_COEFFICIENTS[count].map(c=>c*scale),0]
    for(let i=0;i<count;i++){
      close(r.spans[i].MstartKnM,expected[i],1e-8)
      close(r.spans[i].MendKnM,expected[i+1],1e-8)
      close(r.spans[i].VstartKn+(r.spans[i].VendKn*-1),q*L,1e-8)
    }
    close(r.equilibrium.appliedKn,q*L*count,1e-8)
    close(r.equilibrium.residualKn,0,1e-8)
  }
})

function independentlySolvedSupportMoments(L,w){
  // Clapeyron three-moment equation for uniform E·I and no settlement.
  // L_i M_{i-1}+2(L_i+L_{i+1})M_i+L_{i+1}M_{i+1}
  //  = -(w_i L_i^3 + w_{i+1} L_{i+1}^3)/4
  const n=L.length
  const matrix=Array.from({length:n-1},()=>Array(n-1).fill(0))
  const rhs=Array(n-1).fill(0)
  for(let i=0;i<n-1;i++){
    matrix[i][i]=2*(L[i]+L[i+1])
    if(i>0)matrix[i][i-1]=L[i]
    if(i<n-2)matrix[i][i+1]=L[i+1]
    rhs[i]=-(w[i]*L[i]**3+w[i+1]*L[i+1]**3)/4
  }
  for(let k=0;k<n-1;k++){
    const d=matrix[k][k]
    if(k<n-2){
      const multiplier=matrix[k+1][k]/d
      matrix[k+1][k]=0
      matrix[k+1][k+1]-=multiplier*matrix[k][k+1]
      rhs[k+1]-=multiplier*rhs[k]
    }
  }
  const m=Array(n-1).fill(0)
  for(let k=n-2;k>=0;k--)
    m[k]=(rhs[k]-(k<n-2?matrix[k][k+1]*m[k+1]:0))/matrix[k][k]
  return [0,...m,0]
}
test('3–6 unequal spans and unequal UDL: compare full nodal moments to independent Clapeyron formula',()=>{
  for(let count=3;count<=6;count++){
    const lengths=[2.1,3.2,2.7,4.1,3.8,2.4].slice(0,count)
    const loads=[1.2,0.9,3.4,1.6,0,2.2].slice(0,count)
    const reference=independentlySolvedSupportMoments(lengths,loads)
    const result=beam(lengths,loads)
    result.spans.forEach((span,i)=>{
      close(span.MstartKnM,reference[i],1e-7)
      close(span.MendKnM,reference[i+1],1e-7)
    })
    close(result.equilibrium.residualKn,0,1e-7)
  }
})

test('SDI tabulated construction unshored limits are retained as source data, not inferred solver capacities',()=>{
  const row=FDDM2_REFERENCES.find(x=>x.id==='FDDM2-UNSHORED-1.5X6-20GA')
  assert.equal(row.type,'DATA-SDI')
  close(row.referenceSpansFeet[0],5+11/12)
  assert.ok(row.referenceSpansFeet[1]>row.referenceSpansFeet[0])
  assert.ok(row.referenceSpansFeet[2]>row.referenceSpansFeet[1])
})
test('FDDM2 LRFD superimposed load table values: 6K and 6L reference inputs remain distinct from M/V solver',()=>{
  const row6k=FDDM2_REFERENCES.find(x=>x.id==='FDDM2-SERVICE-TABLE-6K-22GA')
  const row6l=FDDM2_REFERENCES.find(x=>x.id==='FDDM2-SERVICE-TABLE-6L-22GA')
  assert.equal(row6k.allowableFactoredSuperimposedPsf,315)
  assert.equal(row6l.allowableFactoredSuperimposedPsf,273)
  assert.equal(row6k.slabDeadPsf,45)
  assert.equal(row6l.slabDeadPsf,57)
  // Independent illustrative ASCE combination of *superimposed* loads:
  // this is a table screening example, NOT a structural verification of deck capacity.
  const passDemand=1.2*20+1.6*150
  const failDemand=1.2*60+1.6*170
  close(passDemand,264)
  close(failDemand,344)
  assert.ok(passDemand<=row6k.allowableFactoredSuperimposedPsf)
  assert.ok(failDemand>row6k.allowableFactoredSuperimposedPsf)
})
test('quick SDI coefficients correctly refuse 4–6 spans and unequal span geometry',()=>{
  for(let n=4;n<=6;n++)
    assert.equal(quickDeckMoments({spansM:Array(n).fill(2),loadsKnM:Array(n).fill(1)}).status,'NOT_APPLICABLE')
  assert.equal(quickDeckMoments({spansM:[2,3],loadsKnM:[1,1]}).status,'NOT_APPLICABLE')
})
