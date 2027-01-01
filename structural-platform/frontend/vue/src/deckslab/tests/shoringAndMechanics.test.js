import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {shoringModel} from '../shoring.js'
import {solveDeckBeam} from '../beamAnalysis.js'
import {envelopeDeckStage,patternMasks} from '../loadPatternEnvelope.js'
import {uniformDeflections} from '../deckServiceStiffness.js'
import {elasticCompositeMoment,webStripStrength} from '../mechanicsStrength.js'
import {deckProfileDefaults,deckProfileGeometry} from '../deckProfileGeometry.js'
import {sdiEmbossmentFactor,minimumEmbossmentK,H50W1000_EMBOSSMENT} from '../sdiEmbossmentFactor.js'
import {bearingIllustrationSvg} from '../bearingIllustration.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
const near=(a,b,rel=1e-6)=>assert.ok(Math.abs(a-b)<=rel*Math.max(1,Math.abs(b)),`${a} != ${b}`)
const byId=(r,id)=>r.rows.find(x=>x.id===id)

test('one midspan shore: two-span beam, shore reaction 5/8 of the slab weight',()=>{
 const m=shoringModel({spansM:[4],count:1,supportWidthMm:150})
 assert.deepEqual(m.segmentsM,[2,2]);assert.deepEqual(m.supportNames,['S1','T1','S2']);assert.deepEqual(m.spanNames,['1.1','1.2'])
 const r=solveDeckBeam({spansM:m.segmentsM,loadsKnM:[5,5]})
 near(r.reactionsKn[1],5/8*5*4);near(r.MminKnM,-5*2*2/8);near(r.MmaxKnM,9/128*5*4)
 assert.deepEqual(shoringModel({spansM:[3,6],count:2,supportWidthMm:150}).supports.map(s=>[s.name,s.xM]),[['S1',0],['T1',1],['T2',2],['S2',3],['T3',5],['T4',7],['S3',9]])
 assert.throws(()=>shoringModel({spansM:[3],count:3}));assert.throws(()=>shoringModel({spansM:[3],shoreWidthMm:0}))
})
test('releasing the shore reactions deflects the span as the uniform slab weight does',()=>{
 // One shore: P L^3/48. Two shores: at the load a = L/3, P a^2 (3L - 4a)/6 per EI.
 const L=4,w=5,EI=500,R1=solveDeckBeam({spansM:[2,2],loadsKnM:[w,w]}).reactionsKn[1]
 near(R1*L**3/48/EI*1000,uniformDeflections([L],w,EI)[0],1e-5)
 const a=L/3,R2=solveDeckBeam({spansM:[a,a,a],loadsKnM:[w,w,w]}).reactionsKn[1]
 near(R2*a*a*(3*L-4*a)/6,w*a*(L**3-2*L*a*a+a**3)/24)
})
test('reduced load patterns give the exhaustive extremes for 7 to 9 spans',()=>{
 for(const n of [7,8,9]){
  const spansM=Array.from({length:n},(_,i)=>[1,1.5,1.2][i%3]),design={status:'SUPPORTED',parts:[{key:'D_DECK',designKnM2:1},{key:'D_CONCRETE',designKnM2:6}]}
  const e=envelopeDeckStage({spansM,stage:'construction',selected:'wet',design});assert.ok(e.patternCount<=n+3)
  let hi=-1e9,lo=1e9,V=0;const R=Array(n+1).fill(0)
  for(let m=0;m<1<<n;m++){const r=solveDeckBeam({spansM,loadsKnM:spansM.map((_,i)=>1+(m>>i&1?6:0))})
   hi=Math.max(hi,r.MmaxKnM);lo=Math.min(lo,r.MminKnM);V=Math.max(V,r.VmaxAbsKn);r.reactionsKn.forEach((x,i)=>{R[i]=Math.max(R[i],x)})}
  near(e.governing.Mmax.value,hi,1e-9);near(e.governing.Mmin.value,lo,1e-9);near(Math.abs(e.governing.Vabs.value),V,1e-9)
  R.forEach((x,i)=>near(Math.max(...e.cases.map(c=>c.solution.reactionsKn[i])),x,1e-9))
 }
 assert.equal(patternMasks(6).length,64)
})
test('shores give every construction check a lower D/C and add the removal check',()=>{
 const spansM=Array(6).fill(2.25),free=deckCompleteChecks(example({spansM})),one=deckCompleteChecks(example({spansM,shores:1}))
 for(const id of ['C1','C2','C8'])assert.ok(byId(one,id).ratio<byId(free,id).ratio,id)
 for(const s of [1,2])for(const spans of [[2.25],[3,3],spansM])for(const x of deckCompleteChecks(example({spansM:spans,shores:s})).rows)assert.ok(x.status==='NOT_APPLICABLE'||x.ratio>0,`${x.id} ${x.status}`)
 const single=deckCompleteChecks(example({spansM:[3],shores:1}))
 assert.ok(byId(single,'C5').ratio>0);assert.equal(byId(single,'C5').supportName,'T1')
 assert.equal(byId(single,'C5').data.bearingFullMm,100);assert.equal(byId(single,'C4').data.bearingFullMm,150)
 near(byId(single,'C8').data.clearMm,1500-125)
 assert.equal(byId(free,'S10'),undefined)
})
test('shore removal: 75% f\'c and slab weight on the permanent span, hand calculation',()=>{
 const input=example({spansM:[3],shores:1}),r=deckCompleteChecks(input),s=byId(r,'S10'),D=input.dead.steel+input.dead.concrete+input.dead.reinforcement
 assert.equal(s.data.fcEarly,18);near(s.data.parts.find(p=>p.id==='S1').demand,Math.max(1.4*D,1.2*D+1.6*.96)*9/8)
 near(s.ratio,Math.max(...s.data.parts.map(p=>p.ratio)));assert.ok(s.basis.includes('SHORE_REMOVAL'))
 // The slab weight joins the sustained load only when the slab was shored.
 near(byId(r,'S6').data.qSus-byId(deckCompleteChecks(example({spansM:[3]})),'S6').data.qSus,D)
 const T=r.construction.data.shores;assert.equal(T.length,1);near(T[0].slabKn,5/8*D*3)
})
test('elastic composite moment: internal forces balance and equal M',()=>{
 for(const p of [{},{deckDepthMm:75,slabTotalDepthMm:110},{nominalThicknessMm:3.04,slabTotalDepthMm:90}]){
  const profile={...deckProfileDefaults,...p},g=deckProfileGeometry(profile),m=elasticCompositeMoment(g,profile,{fcMPa:18,FyMPa:345})
  const M=1e7,s=z=>M*(z-m.y)/m.Icr // steel stress at depth z
  let N=0,Mi=0;const n=4000
  for(let i=0;i<n;i++){const z=(i+.5)*m.depth/n,c=1000*m.depth/n*s(z)/m.n;N+=c;Mi+=c*(z-m.y)}
  N+=m.As*s(m.d);Mi+=M/m.Icr*(m.Is+m.As*(m.d-m.y)**2)
  assert.ok(Math.abs(N)<1e-3*Math.abs(m.As*s(m.d)));near(Mi,M,1e-5)
  near(m.steelKnM*1e6*(m.H-m.y)/m.Icr,345);near(m.concreteKnM*1e6*m.y/m.Icr/m.n,.85*18)
  if(m.y>m.hc)assert.equal(m.depth,m.hc)
 }
})
test('outside SDI limits S1 keeps a D/C from mechanics, never above the SDI-type value',()=>{
 const run=(profile,service={})=>byId(deckCompleteChecks(example({profile,service})),'S1')
 const base=run({});
 for(const [r,code] of [[run({},{fcMPa:18}),'FC_BELOW_SDI'],[run({steelFyMPa:220}),'FY_BELOW_SDI'],[run({topFlatMm:125,bottomFlatMm:125}),'APP2_LIMITS'],[run({slabTotalDepthMm:95}),'TOPPING'],
  [run({},{kMethod:'embossment',...H50W1000_EMBOSSMENT,embossmentL1Mm:25}),'EMBOSSMENT_FACTOR']]){
  assert.equal(r.reasonCode,code);assert.ok(r.data.mech&&r.data.interface.tauMPa>0);assert.ok(['OK','NG'].includes(r.status))
  for(const c of ['MECHANICS_S1','BOND_STRESS'])assert.ok(r.conditions.includes(c),code)
  assert.ok(r.capacity<=base.capacity*1.02,`${code} ${r.capacity} ${base.capacity}`)
 }
 assert.equal(base.data.mech,null)
})
test('web strip: eccentric yield and pin-ended buckling',()=>{
 const r=webStripStrength({tMm:1,FyMPa:350,EMPa:203000,webMm:60,bearingMm:150,radiusMm:2,webAngleDeg:90})
 near(r.yieldN,350*150/16);near(r.bucklingN,Math.PI**2*203000*150/(12*.91*3600));near(r.PnPerWebN,Math.min(r.yieldN,r.bucklingN))
 const x=byId(deckCompleteChecks(example({profile:{insideRadiusMm:25}})),'C5')
 assert.equal(x.reasonCode,'G5_LIMITS');assert.ok(x.ratio>0&&x.conditions.includes('WEB_STRIP'))
})
test('the H50W1000 preset is a permitted embossment with the smallest type 1 K and stays marked as assumed',()=>{
 const g=deckProfileGeometry(deckProfileDefaults),e=sdiEmbossmentFactor(deckProfileDefaults,g,H50W1000_EMBOSSMENT)
 assert.equal(e.status,'COMPUTED');near(e.ps,12);near(e.K,1.4/1.55);assert.ok(e.K>=minimumEmbossmentK(deckProfileDefaults,g).K)
 const s=f=>byId(deckCompleteChecks(example({service:{kMethod:'embossment',...H50W1000_EMBOSSMENT,...f}})),'S1')
 assert.ok(s({}).conditions.includes('EMBOSSMENT_ASSUMED'));assert.ok(!s({embossmentAssumed:false}).conditions.includes('EMBOSSMENT_ASSUMED'))
})
test('wide-support drawing states the counted bearing length, also in the report',()=>{
 const input={...example({profile:{nominalThicknessMm:.75}}),supportWidthMm:400},c=deckCompleteChecks(input),d=c.construction.data.bearing
 assert.equal(d.bearingFullMm,400);assert.ok(d.bearingMm<400)
 for(const locale of ['vi','en']){
  const svg=bearingIllustrationSvg(d,locale);assert.ok(svg.includes(`${d.bearingMm.toFixed(0)} mm`)&&svg.includes('400'));assert.doesNotMatch(svg,/NaN|undefined/)
  assert.ok(deckReportHtml(buildDeckReport(input,c,{locale}),x=>x).includes(svg))
 }
})
test('S1 inside the SDI limits is never above the elastic strength of the cracked section',()=>{
 const s=(slabTotalDepthMm,nominalThicknessMm,fcMPa)=>deckCompleteChecks(example({profile:{slabTotalDepthMm,nominalThicknessMm},service:{K:.887,fcMPa}})).rows.find(r=>r.id==='S1')
 // 110 mm slab, 1.5 mm deck: the concrete stress governs. 160 mm, 1.15 mm: the deck does, equal to SDI K My.
 const thin=s(110,1.5,24),e=thin.data.elastic
 assert.equal(e.governs,'CONCRETE');assert.ok(Math.abs(thin.capacity-.65*.85*24*e.n*e.Icr/e.y/1e6)<1e-9);assert.ok(thin.capacity<thin.data.sdiKnM)
 const usual=s(160,1.15,24);assert.ok(Math.abs(usual.capacity/usual.data.sdiKnM-1)<1e-6)
 // No jump of the concrete limit at f'c = 21 MPa.
 assert.ok(Math.abs(s(110,1.5,21).capacity/s(110,1.5,20.99).capacity-1)<.05)
})
