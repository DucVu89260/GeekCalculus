import test from 'node:test'
import assert from 'node:assert/strict'
import {solveDeckBeam} from '../beamAnalysis.js'
import {beamForceExtrema} from '../beamForceExtrema.js'
import {sampleBeamDiagrams,sectionAtGlobalX} from '../beamDiagramMath.js'
import {inspectEnvelopeAtX} from '../loadPatternEnvelope.js'
import {designDeckComboEnvelope} from '../namedLoadCombos.js'
import {calculateFactoredStageLoad,defaultDesignFactors as F} from '../designStageActions.js'
import {constructionDefaultLoads as C} from '../stageLoadCases.js'
import {deckElasticDeflection} from '../sdiServiceLimitStates.js'
import {deckSupportReactionEnvelope} from '../aisiDeckWebCrippling.js'
import {aisiConstructionInteraction} from '../aisiConstructionInteractions.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {deckMessage} from '../deckMessages.js'
import {example} from './deckCompleteChecks.test.js'

const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps*Math.max(1,Math.abs(b)),`${a} != ${b}`)
const dead={steel:.082,concrete:2.52,reinforcement:.052}
const construction=(spansM,loads=C)=>designDeckComboEnvelope({stage:'construction',dead,loads,spansM,factors:F.construction})

/**
 * Independent oracle: three-moment equation (not the stiffness method), then statics.
 * Returns support moments, left shears and support reactions.
 */
function threeMoment(spans,w,point){
 const n=spans.length,A=[],r=[]
 const load=i=>{ // 6·(area·centroid)/L of the simple-span moment diagram, about left and right ends
  const L=spans[i],u=w[i]*L**3/4
  if(point?.span!==i+1)return [u,u]
  const P=point.PKn,a=point.aM,b=L-a
  return [u+P*b*(L*L-b*b)/L,u+P*a*(L*L-a*a)/L] // [used at left support, used at right support]
 }
 for(let j=1;j<n;j++){
  const row=Array(n-1).fill(0)
  if(j>1)row[j-2]=spans[j-1]
  row[j-1]=2*(spans[j-1]+spans[j])
  if(j<n-1)row[j]=spans[j]
  A.push(row);r.push(-load(j-1)[1]-load(j)[0])
 }
 for(let i=1;i<n-1;i++){const k=A[i][i-1]/A[i-1][i-1];for(let c=0;c<n-1;c++)A[i][c]-=k*A[i-1][c];r[i]-=k*r[i-1]}
 const inner=Array(n-1).fill(0)
 for(let i=n-2;i>=0;i--)inner[i]=(r[i]-(i<n-2?A[i][i+1]*inner[i+1]:0))/A[i][i]
 const M=[0,...inner,0],R=Array(n+1).fill(0)
 const V=spans.map((L,i)=>{
  const P=point?.span===i+1?point.PKn:0,left=w[i]*L/2+(P?P*(L-point.aM)/L:0)+(M[i+1]-M[i])/L
  R[i]+=left;R[i+1]+=w[i]*L+P-left
  return left
 })
 return {M,V,R}
}

test('simple span: M = Pab/L at the load, PL/4 at midspan, reactions by statics',()=>{
 for(const a of [.4,1.25,2]){
  const r=solveDeckBeam({spansM:[2.5],loadsKnM:[0],pointLoad:{span:1,PKn:3,aM:a}})
  near(r.MmaxKnM,3*a*(2.5-a)/2.5);near(r.reactionsKn[0],3*(2.5-a)/2.5);near(r.reactionsKn[1],3*a/2.5)
  near(beamForceExtrema(r).Mmax.globalXM,a)
 }
})
test('two equal spans, P at midspan of one: M_B = -3PL/32, reactions 13P/32, 22P/32, -3P/32',()=>{
 const P=3.2,L=2,r=solveDeckBeam({spansM:[L,L],loadsKnM:[0,0],pointLoad:{span:1,PKn:P,aM:L/2}})
 near(r.MminKnM,-3*P*L/32);near(r.MmaxKnM,13*P*L/64)
 ;[13,22,-3].forEach((k,i)=>near(r.reactionsKn[i],k*P/32))
})
test('P just inside a support goes to that support without bending, and the shear beside it is P',()=>{
 for(const aM of [0,2]){
  const r=solveDeckBeam({spansM:[2,2],loadsKnM:[0,0],pointLoad:{span:1,PKn:3,aM}}),e=beamForceExtrema(r)
  near(r.reactionsKn[aM?1:0],3);near(e.Mmax.value,0);near(e.Mmin.value,0);near(Math.abs(e.Vabs.value),3)
 }
})
test('unequal spans with uniform and point load match the three-moment equation',()=>{
 const spansM=[2,3.1,2.4,1.7],loadsKnM=[4,1,3,2]
 for(let span=1;span<=4;span++)for(const k of [0,.15,.5,.9,1]){
  const pointLoad={span,PKn:3.066,aM:spansM[span-1]*k}
  const r=solveDeckBeam({spansM,loadsKnM,pointLoad}),o=threeMoment(spansM,loadsKnM,pointLoad)
  r.spans.forEach((s,i)=>{near(s.MstartKnM,o.M[i],1e-8);near(s.MendKnM,o.M[i+1],1e-8);near(s.VstartKn,o.V[i],1e-8)})
  r.reactionsKn.forEach((x,i)=>near(x,o.R[i],1e-8));near(r.equilibrium.residualKn,0,1e-8)
 }
})
test('C-POINT factors: 1.6 wet + 1.2 deck and mesh + 1.4P, without the 0.96 kN/m² uniform load',()=>{
 const d=calculateFactoredStageLoad('construction','point',dead,C,F.construction)
 near(d.designKnM2,1.2*.082+1.6*2.52+1.2*.052);near(d.pointLoad.designKn,1.4*2.19)
 assert.ok(!d.parts.some(p=>p.key==='L_CONST'))
})
test('single span: C-POINT governs M+ and V by hand calculation',()=>{
 const L=2.25,q=1.2*.134+1.6*2.52,P=1.4*2.19,e=construction([L])
 near(e.governing.Mmax.value,q*L*L/8+P*L/4);near(e.governing.Vabs.value,q*L/2+P)
 assert.equal(e.governing.Mmax.comboId,'C-POINT');near(e.governing.Mmax.globalXM,L/2)
})
test('three spans: every governing action and reaction equals an exhaustive three-moment search',()=>{
 const spansM=[2.5,2.5,2.5],e=construction(spansM),P=1.4*2.19,perm=1.2*.082,wet=1.6*2.52+1.2*.052
 const best={Mmax:-9,Mmin:9,Vmax:-9,Vmin:9},R=[0,0,0,0]
 const visit=(w,p)=>{
  const o=threeMoment(spansM,w,p)
  o.R.forEach((x,i)=>{R[i]=Math.max(R[i],x)})
  spansM.forEach((L,i)=>{
   const a=p?.span===i+1?p.aM:null,Q=a===null?0:p.PKn
   const M=x=>o.M[i]+o.V[i]*x-w[i]*x*x/2-(a!==null&&x>a?Q*(x-a):0)
   for(let j=0;j<=2000;j++){const m=M(L*j/2000);best.Mmax=Math.max(best.Mmax,m);best.Mmin=Math.min(best.Mmin,m)}
   best.Vmax=Math.max(best.Vmax,o.V[i]);best.Vmin=Math.min(best.Vmin,o.V[i]-w[i]*L-Q)
  })
 }
 for(let mask=0;mask<8;mask++){
  const on=spansM.map((_,i)=>mask>>i&1)
  visit(on.map(k=>perm+k*(wet+1.4*.96)));visit(on.map(k=>perm+k*1.4*2.4))
  for(let s=1;s<=3;s++)for(let j=0;j<=20;j++)visit(on.map(k=>perm+k*wet),{span:s,PKn:P,aM:2.5*j/20})
 }
 for(const k of Object.keys(best))near(e.governing[k].value,best[k],1e-5)
 deckSupportReactionEnvelope(e).supports.forEach((s,i)=>near(s.reactionKn,R[i],1e-8))
 assert.equal(e.governing.Mmax.comboId,'C-POINT')
})
test('H2 interaction with P equals a dense search on both sides of the load',()=>{
 const e=construction([2.2,2.8]),cap={p:5,n:4.5,v:20}
 const r=aisiConstructionInteraction({envelope:e,momentPlusAvailable:cap.p,momentMinusAvailable:cap.n,shearAvailable:cap.v,
  globalFlexureVerified:true,localFlexureVerified:true,distortionalVerified:true,shearVerified:true})
 let worst=0
 for(const c of e.cases)for(const s of c.solution.spans){
  const P=s.pointLoad?.PKn??0,a=s.pointLoad?.aM??0
  for(let j=0;j<=400;j++){const x=s.lengthM*j/400,M=s.MstartKnM+s.VstartKn*x-s.uniformLoadKnM*x*x/2-P*Math.max(0,x-a)
   for(const past of [x>a,x>=a])worst=Math.max(worst,Math.hypot(M/(M>=0?cap.p:cap.n),(s.VstartKn-s.uniformLoadKnM*x-(past?P:0))/cap.v))}
 }
 near(r.governing.ratio,worst,1e-4);assert.ok(r.governing.ratio>=worst-1e-9)
})
test('diagrams show the shear jump P and the envelope covers every listed case',()=>{
 const r=solveDeckBeam({spansM:[2,2],loadsKnM:[1,1],pointLoad:{span:2,PKn:3,aM:.7}})
 const at=sampleBeamDiagrams(r,20).spans[1].points.filter(p=>Math.abs(p.localXM-.7)<1e-12)
 assert.equal(at.length,2);near(at[0].VKn-at[1].VKn,3);near(at[0].MKnM,at[1].MKnM)
 near(sectionAtGlobalX(r,4).VKn,r.spans[1].VendKn)
 const e=construction([2,2]),x=inspectEnvelopeAtX(e,1)
 for(const c of e.listedCases){const s=sectionAtGlobalX(c.solution,1);assert.ok(s.MKnM<=x.Mmax.M+1e-9&&s.MKnM>=x.Mmin.M-1e-9)}
 for(const k of ['Mmax','Mmin','Vmax','Vmin'])assert.ok(e.listedCases.some(c=>c.caseId===e.governing[k].caseId))
})
test('P = 0 removes C-POINT and is flagged; invalid P stays blocked, point-load deflection is PL^3/48EI',()=>{
 assert.deepEqual(construction([2,2],{...C,point:0}).combinations.map(c=>c.id),['C-WET','C-BARE'])
 const input=example();assert.ok(!deckCompleteChecks(input).warnings.includes('CONSTRUCTION_LOAD_LOW'))
 input.loads.construction.point=0;assert.ok(deckCompleteChecks(input).warnings.includes('CONSTRUCTION_LOAD_LOW'))
 assert.throws(()=>construction([2],{...C,point:NaN}))
 assert.throws(()=>solveDeckBeam({spansM:[2],loadsKnM:[0],pointLoad:{span:1,PKn:1,aM:3}}))
 const analysis=solveDeckBeam({spansM:[2],loadsKnM:[0],pointLoad:{span:1,PKn:1,aM:1}})
 assert.ok(Math.abs(deckElasticDeflection({analysis,EIknM2:100}).spans[0].peakMm-1000*8/48/100)<1e-6)
})
test('placement text is translated',()=>{
 assert.equal(deckMessage('vi','Span 1 + Span 3; P at 0.55L of span 3'),'Nhịp 1 + Nhịp 3; P tại 0.55L của nhịp 3')
 assert.equal(deckMessage('vi','No variable spans; P at 0.50L of span 1'),'Không nhịp nào có hoạt tải; P tại 0.50L của nhịp 1')
})
