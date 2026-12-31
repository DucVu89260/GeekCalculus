import test from 'node:test'
import assert from 'node:assert/strict'
import {example} from './deckCompleteChecks.test.js'
import {deckCompleteChecks} from '../deckCompleteChecks.js'
import {studDetailing,studLayout,studMomentStrength} from '../shearStud.js'
import {buildDeckReport,deckReportHtml} from '../deckCalculationReport.js'
const near=(a,b,rel=1e-6)=>assert.ok(Math.abs(a-b)<=rel*Math.max(1,Math.abs(b)),`${a} != ${b}`)
const by=(input,id)=>deckCompleteChecks(input).rows.find(r=>r.id===id)
const AWS={shearStudMaterialCode:'AWS_TYPE_B'},emb={kMethod:'embossment',embossmentType:1,embossmentHeightMm:1.5,embossmentL1Mm:35,embossmentS1Mm:35}

test('studs sit in valleys: the spacing is rounded up to a multiple of the pitch',()=>{
 const p={pitchMm:300,shearStudDiameterMm:19,shearStudHeightMm:120,shearStudSpacingMm:500}
 assert.equal(studLayout(p).spacingMm,600);near(studLayout(p).perM,1000/600)
 assert.equal(studLayout({...p,shearStudSpacingMm:100}).spacingMm,300)
 assert.equal(studLayout({...p,pitchMm:1000/3,shearStudSpacingMm:333.333}).ribs,1)
 near(studLayout({...p,shearStudsPerRib:2}).perM,2000/600)
 assert.equal(studLayout({...p,shearStudSpacingMm:null}),null)
})
test('hand calculation of SDI C-2017 Eqs. A4-4 to A4-10',()=>{
 const geometry={gross:{areaMm2M:1500,centroidYmm:25},segments:[{kind:'top',area:200},{kind:'web',area:150},{kind:'bottom',area:150}]}
 const profile={slabTotalDepthMm:150,pitchMm:1000/3},layout={d:19,perM:1}
 const r=studMomentStrength({geometry,profile,layout,fcMPa:25,EcMPa:23500,FyMPa:345,FuMPa:450,MnoKnM:40})
 near(r.aMm,1500*345/21250);near(r.MnuKnM,.5175*(125-r.aMm/2))
 near(r.FTkN,345*(1500-225-450)/1000) // 284.6 kN/m
 near(r.QnKn,.5*283.5287*Math.sqrt(25*23500)/1000,1e-5) // 108.7 kN
 near(r.Nsu,r.FTkN/r.QnKn);near(r.MnKnM,40+(r.MnuKnM-40)/r.Nsu)
 near(studMomentStrength({geometry,profile,layout:{d:19,perM:3},fcMPa:25,EcMPa:23500,FyMPa:345,FuMPa:450,MnoKnM:40}).MnKnM,r.MnuKnM)
 // The shank strength bounds Qn for high strength concrete.
 const high=studMomentStrength({geometry,profile,layout,fcMPa:42,EcMPa:30500,FyMPa:345,FuMPa:450,MnoKnM:40});near(high.QnKn,high.QsteelKn)
})
test('S11 lies between no studs and full anchorage and never changes S1',()=>{
 const at=x=>example({profile:{...AWS,...x},service:emb}),s1=by(at({}),'S1'),few=by(at({shearStudSpacingMm:900}),'S11'),many=by(at({shearStudSpacingMm:300,shearStudsPerRib:2}),'S11')
 assert.ok(few.capacity>s1.capacity&&few.capacity<many.capacity);near(many.capacity,.85*many.data.MnuKnM)
 near(by(at({shearStudSpacingMm:300}),'S1').capacity,s1.capacity)
})
test('S11 conditions: bolt grade, stud size, weak concrete, no studs',()=>{
 const f=(p,service={})=>by(example({profile:{...AWS,...p},service:{...emb,...service}}),'S11')
 assert.ok(f({shearStudMaterialCode:'5.6'}).conditions.includes('STUD_MATERIAL'))
 assert.ok(f({shearStudDiameterMm:16}).conditions.includes('STUD_DIAMETER'));assert.ok(!f({shearStudDiameterMm:22}).conditions.includes('STUD_DIAMETER'))
 assert.ok(f({},{fcMPa:20}).conditions.includes('MECHANICS_S11'))
 for(const id of ['S11','S12'])assert.equal(by(example({profile:{shearStudSpacingMm:null}}),id).status,'NOT_APPLICABLE')
})
test('S12 stud detailing limits',()=>{
 const p={slabTotalDepthMm:160,deckDepthMm:75,pitchMm:300,topFlatMm:130,bottomFlatMm:110,shearStudDiameterMm:19,shearStudHeightMm:120,shearStudSpacingMm:300}
 const v=q=>Object.fromEntries(studDetailing(q,studLayout(q)).map(x=>[x.id,x.ratio]))
 near(v(p).PROJECTION,113/120);near(v(p).COVER,13/40);near(v(p).RIB,50/140);near(v(p).MAX_SPACING,300/914)
 assert.ok(v({...p,shearStudHeightMm:100}).PROJECTION>1);assert.ok(v({...p,shearStudHeightMm:160}).COVER>1)
})
test('S2 from K: Vt equals the uniform-load shear at K My, tested Vt stays Appendix 3',()=>{
 for(const service of [emb,{...emb,fcMPa:20}]){
  const i=example({service}),s1=by(i,'S1'),s2=by(i,'S2');assert.ok(s2.ratio>0)
  near(s2.ratio,s1.demand/(.75*s2.data.Mbond));near(s2.data.Vt,4*s2.data.Mbond/2.25);assert.ok(s2.basis.includes('BOND_FROM_K'))
 }
 const t=by(example({service:{compositeMethod:'testedShearBond',testedVtKnPerM:80}}),'S2');near(t.capacity,60);assert.ok(!t.data.fromK)
})
test('report shows S2, S11 and S12 in both languages, S10 stays before S11',()=>{
 for(const shores of [0,1])for(const fcMPa of [20,24]){
  const i=example({profile:AWS,shores,service:{...emb,fcMPa}}),r=deckCompleteChecks(i),ids=r.service.rows.map(x=>x.id)
  assert.deepEqual(ids.slice(-6,-3),shores?['S10','S11','S12']:['S9','S11','S12'])
  for(const locale of ['vi','en']){const h=deckReportHtml(buildDeckReport(i,r,{locale}),x=>x);assert.doesNotMatch(h,/NaN|undefined|Infinity/);assert.match(h,/S11\./);assert.match(h,/N_\{su\}/)}
 }
})
